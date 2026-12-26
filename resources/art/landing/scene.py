"""The landing page still (T17): a game of Destination Göteborg, laid out on dark, worn wood.

Run from the repository root, with Blender 5.2.3:

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
        --python-exit-code 1 --python resources/art/landing/scene.py -- <mode>

    check    no render: the inputs, the places of the objects, and the final stills if they are made
    try      half size: try-wide.png, 1280 x 720, and try-tall.png, 540 x 960
    final    full size: wide.png, 2560 x 1440, and tall.png, 1080 x 1920

The pictures are written to resources/art/landing/work, which git ignores. Every mode first checks
the places against the zones in the game's crops.json (see SCENE in encode.py), and ends by measuring
the pictures. It stops with an error when a limit is not met. Then encode the final stills for the page:

    python3 resources/art/landing/encode.py resources/art/landing/work table

Name tram-card, ferry-card or claimed-tram after `try` to leave that object out, shadow too. Those
pictures are not measured, and have names of their own: try-wide-without-tram-card.png.

The layer that moves on the page (T18) needs the scene as it is built up. `layer <try or final> <folder>`
renders it at that size, and writes to the folder, for each still:

    <still>-table.png          without the two cards and your four trams
    <still>-<piece>.png        everything before, and one more. In this order: ferry-card-shadow,
                               ferry-card, tram-card-shadow, tram-card and tram-1 to tram-4, each tram
                               with its shadow. The last one is the whole still
    <still>-<object>-mask.png  how much of each pixel is that object, 16 bit, linear
    places.json                in pixels of the picture: the outline of each object, how far each tram
                               rolls, and the middle of the lamp's pool of light

These pictures are not measured either. Then make the pieces: see layer.py in this folder.

The inputs are the two card drawings in resources/art/landing/cards, and the wood, the font and the
prints in work. INPUTS says where each one comes from. The ship on the ferry card is read from
node_modules, so run `npm install` first.

Lengths are in metres. The origin is the middle of the tram card, x runs along the table's
near edge and z is up.
"""

import colorsys
import hashlib
import itertools
import json
import math
import re
import sys
import tempfile
from pathlib import Path
from typing import NamedTuple

import bmesh
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector, noise
from mathutils.geometry import convex_hull_2d

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent

# Blender does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from encode import SCENE

WORK = HERE / "work"
WOOD_URL = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/8k/wood_table_worn/"

# file in this folder: (where it comes from, SHA-256)
INPUTS = {
    # Wood Table Worn by Dimitrios Savva and Rico Cilliers, Poly Haven, CC0.
    "work/wood_table_worn_diff_8k.jpg": (
        WOOD_URL + "wood_table_worn_diff_8k.jpg",
        "ddd429aed0fa613c2047b5986e91adf330764628eee3980b3661f55330350ebd",
    ),
    "work/wood_table_worn_rough_8k.jpg": (
        WOOD_URL + "wood_table_worn_rough_8k.jpg",
        "00ba5894211b4676c186e95fa85869fb10205e5cc449e1780da6560cd90cfed2",
    ),
    "work/wood_table_worn_nor_gl_8k.jpg": (
        WOOD_URL + "wood_table_worn_nor_gl_8k.jpg",
        "d85d6f4fc767dd78e65d471a335bdb5ed376272a538c434e0bcca17ff82ac0dc",
    ),
    # Familjen Grotesk Bold, OFL.
    "work/familjen-grotesk-700.woff2": (
        "public/build/assets/familjen-grotesk-700-normal-*.woff2, made by `npm run build`",
        "e1ebaed103ed999431a836736057a12e8e2d2b1e97d79c751cd1cb75776d5bee",
    ),
    # Our own drawings.
    "cards/tram.webp": (
        "git, in this repository",
        "fc3fba5bc5f417f45036f423e5bdfddedc9d468ea205178054097b84e9cf6846",
    ),
    "cards/ferry.webp": (
        "git, in this repository",
        "83fb3d6b8c55376fde2e844ca42b6431550f173ba1269edf1d9e4ed36fa23174",
    ),
    "work/board.png": (
        "`python3 resources/art/landing/board.py resources/art/landing/work`",
        "a4ed362f9234e9aefa6ffe37c5a0329265a43c722bf4006108a650375378a17d",
    ),
    "work/ticket.png": (
        "`python3 resources/art/landing/board.py resources/art/landing/work`",
        "14b8a83808af220f284db475c516a10389cc19cf0911d66425cdb79b3fef523b",
    ),
}
# Lucide's ship, ISC.
SHIP = ROOT / "node_modules/lucide-react/dist/esm/icons/ship.js"

STILLS = {"wide": (2560, 1440), "tall": (1080, 1920)}
# file, share of the full size, samples
MODES = {"try": ("try-{}.png", 0.5, 256), "final": ("{}.png", 1, 1024)}
HIDEABLE = ("tram-card", "ferry-card", "claimed-tram")
# The cards that move on the page, the lowest first, and how far your trams roll, as a share of their length.
LAYER_CARDS = ("ferry-card", "tram-card")
ROLL = 0.25
# This one rolls towards the cards: away from them, its way would cross that of tram-2.
ROLLS_TO_THE_CARDS = "tram-3"

# Pinned render settings.
MASK_SAMPLES = 1024
SEED = 17
DENOISER = "OPENIMAGEDENOISE"
VIEW_TRANSFORM = "Khronos PBR Neutral"
LOOK = "None"
EXPOSURE = 0.0
# Stray lamplight in the lens, added to every pixel, so that no shadow is pure black. It is mostly
# red, because the view transform turns a dark grey black.
VEIL = (0.0034, 0.0016, 0.0010)

# Left, top, right and bottom, as shares of the picture.
ZONES = json.loads((SCENE / "crops.json").read_text())
CSS = (ROOT / "resources/css/app.css").read_text()
# The text and the table as they are in the evening, and the key line.
TEXT_COLOUR, TABLE_COLOUR = (
    re.search(rf"^\.dark \{{[^}}]*?--{name}: (#[0-9a-f]{{6}});", CSS, re.MULTILINE)[1] for name in ("ink", "table")
)
KEY_COLOUR = re.search(r"--color-key: (#[0-9a-f]{6});", CSS)[1]
MIN_TEXT_CONTRAST = 4.5
# How far the text area may be from the table's colour, on each side of it.
MAX_LIGHTER, MAX_DARKER = 1.15, 1.45
# The drawing's own yellow is at 42 degrees. The panels are left, right, top and bottom in
# pixels of the drawing.
YELLOW_HUE, YELLOW_REACH = 42, 6
YELLOW_PANELS = ((240, 830, 1390, 1555), (1060, 1290, 1440, 1570))

DRAWING = (1440, 2016)
CARD_W, CARD_H, CARD_T = 0.080, 0.112, 0.0009
CARD_CORNER = 0.0045
CARD_BOW = 0.0013
CARD_TWIST = 0.0006
# Sets only the focus. The card itself lies at another angle.
FOCUS_TURN = math.radians(20)
SHIP_SIZE = 0.017
BORDER = 0.06
CARD_STOCK = (0.70, 0.69, 0.65)

EDGE_ROUND = 0.006
TABLE_THICK = 0.034
WOOD = "wood_table_worn"
WOOD_SIZE = 0.55
WOOD_PLACE = (0.45, 0.62)
# Colour multiplier, contrast, brightest colour kept, and the span that the roughness fills.
WOOD_TINT = (2.00, 2.98, 14.5)
WOOD_CONTRAST = 1.25
WOOD_CAP = (0.165, 0.057, 0.016)
WOOD_ROUGH = (0.62, 0.80)
# Roughness of the smoothest and the dullest wood, and how deep the grain is.
WOOD_GLOSS = (0.36, 0.62)
WOOD_RELIEF = 0.6
WOOD_SHINE = (1.0, 0.60, 0.46)
# Bare wood where the stain is gone: its pores and its fibres.
BARE_DARK, BARE_PALE = (0.072, 0.039, 0.024), (0.80, 0.44, 0.27)

# The camera is turned from the table, so that its near edge runs down to the right.
CAMERA_TURN = math.radians(15)
F_STOP = 16.0
RIGHT = Vector((math.cos(CAMERA_TURN), math.sin(CAMERA_TURN), 0))
AWAY = Vector((-math.sin(CAMERA_TURN), math.cos(CAMERA_TURN), 0))


class View(NamedTuple):
    """Where the player sits. The aim is the table point in the middle of the picture, and the
    width is how much of the table is seen across it there."""

    aim: tuple
    width: float
    elevation: float
    distance: float
    # Where the table's near edge is. The tall still is all table below the objects.
    edge: float


class Arrangement(NamedTuple):
    """Places are (right, away, turn): metres from the middle of the tram card as the
    camera sees them, and degrees anticlockwise. The board is placed by its bridge."""

    tram: tuple
    ferry: tuple
    board: tuple
    ticket: tuple
    yours: tuple
    wide: View
    tall: View


# Where the two cards, the board, the ticket and your trams lie, with the ferry card behind the tram
# card, and the player's view for each still.
ARRANGEMENT = Arrangement(
    tram=(0, 0, 3),
    ferry=(0.046, 0.019, -20),
    board=(0.034, 0.114, 2),
    ticket=(0.083, -0.029, 78),
    yours=((-0.0395, -0.076, 56), (-0.0165, -0.086, -50), (0.0065, -0.077, 54), (0.0290, -0.084, -58)),
    wide=View(aim=(-0.043, 0.003), width=0.310, elevation=28, distance=0.48, edge=-0.155),
    tall=View(aim=(0.016, -0.091), width=0.168, elevation=34, distance=0.56, edge=-0.32),
)
MIN_TALL_CARD = 0.34

# One unit of the game's map (1200 x 800), and how board.py puts a map point on the print.
UNIT = 0.0003
BOARD_LEFT, BOARD_TOP, BOARD_W, BOARD_H = -45, -30, 1290, 1290 * 2731 / 4096
BOARD_T = 0.0025
BRIDGE_MIDDLE = (258, 395)
# The outline of the Älvsborg bridge in board.py, and three places in the river.
BRIDGE = ((155, 345), (155, 367), (200, 416), (290, 487), (352, 503), (363, 487), (321, 364), (302, 371), (230, 293), (212, 300))
RIVER = ((248, 436), (352, 424), (465, 417))
# The claimed route is one space long, from Mariaplan to Klippan.
STATIONS = {s["id"]: (s["x"], s["y"]) for s in json.loads((ROOT / "resources/maps/goteborg.json").read_text())["stations"]}
CLAIMED = (STATIONS["mariaplan"], STATIONS["klippan"])
TICKET_W, TICKET_H = 0.060, 0.030

# The other player's seat, and yours.
THEIR_SEAT, YOUR_SEAT = 3, 2
SEATS = [re.search(rf"--color-player-{seat}: (#[0-9a-f]{{6}});", CSS)[1] for seat in range(5)]

LAMP_COLOUR = (1.0, 0.82, 0.52)
# Light that has met the shade and the walls is redder.
SPILL_COLOUR = (1.0, 0.76, 0.54)


class Lamp(NamedTuple):
    """One shaded lamp, placed as things on the table are. The spill is what
    leaks round the shade: the same lamp, wide and weak. Its `away` runs along the direction of the
    shadows, not along AWAY."""

    away: float
    height: float
    power: float
    cone: float
    aim: tuple
    spill: float
    spill_cone: float
    spill_aim: tuple


LAMP = Lamp(away=0.42, height=0.505, power=23, cone=14.3, aim=(0.022, -0.015), spill=5, spill_cone=46, spill_aim=(0.07, 0.10))
# On your own trams only.
FILL_COLOUR = (1.0, 0.88, 0.68)
FILL_POWER = 1.6
ROOM_COLOUR = (0.925, 0.905, 0.795)
ROOM_STRENGTH = 0.12


def check_inputs():
    for name, (source, expected) in INPUTS.items():
        path = HERE / name
        if not path.is_file():
            sys.exit(f"STOP: {path} is missing. Source: {source}")
        actual = hashlib.sha256(path.read_bytes()).hexdigest()
        if actual != expected:
            sys.exit(f"STOP: {path} differs. SHA-256 is {actual}, expected {expected}. Source: {source}")


def srgb(colour):
    return np.array([int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def linear(values):
    return np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)


def luminance(values):
    return linear(values) @ np.array([0.2126, 0.7152, 0.0722])


def contrast(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def pixels(path, colorspace="Non-Color"):
    """The stored values, first row at the top."""
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = colorspace
    width, height = image.size
    values = np.empty(width * height * image.channels, dtype=np.float32)
    image.pixels.foreach_get(values)
    values = values.reshape(height, width, image.channels)[::-1, :, :3].copy()
    bpy.data.images.remove(image)
    return values


def panel_places(eye, body):
    """Where the tram's yellow panels are, as shares of the picture from the top left."""
    width, height = DRAWING
    face_w = width / (1 - 2 * BORDER)
    places = []
    for left, right, top, bottom in YELLOW_PANELS:
        for px, py in itertools.product(np.linspace(left, right, 60), np.linspace(top, bottom, 20)):
            x, y = (px - width / 2) / face_w * CARD_W, (height / 2 - py) / face_w * CARD_W
            seen = world_to_camera_view(bpy.context.scene, eye, body.matrix_world @ Vector((x, y, CARD_T + bow(x, y))))
            places.append((seen.x, 1 - seen.y))
    return np.array(places)


def measure(path, panels, zone):
    picture = pixels(path)
    rows, columns = (panels[:, ::-1] * picture.shape[:2]).astype(int).T
    yellow = np.median(picture[rows, columns], axis=0)
    hue = colorsys.rgb_to_hsv(*map(float, yellow))[0] * 360
    height, width, _ = picture.shape
    left, top, right, bottom = zone
    area = luminance(picture[int(top * height) : int(bottom * height), int(left * width) : int(right * width)].astype(np.float64))
    text = contrast(luminance(srgb(TEXT_COLOUR)), area.max())
    table = luminance(srgb(TABLE_COLOUR))
    away, side, most = contrast(table, area.mean()), "darker", MAX_DARKER
    if area.mean() > table:
        side, most = "lighter", MAX_LIGHTER
    black = int((picture.max(axis=2) == 0).sum())
    results = (
        ("text on the brightest pixel", text, text >= MIN_TEXT_CONTRAST, f"at least {MIN_TEXT_CONTRAST}"),
        (f"text area {side} than the table", away, away <= most, f"at most {most}"),
        ("hue of the yellow panels", hue, abs(hue - YELLOW_HUE) <= YELLOW_REACH, f"{YELLOW_HUE} plus or minus {YELLOW_REACH}"),
        ("pure black pixels", black, black == 0, "none"),
    )
    print(f"MEASURED {path.name}, {picture.shape[1]} x {picture.shape[0]}, average luminance {area.mean():.4f}")
    for name, value, passed, limit in results:
        print(f"  {'PASS' if passed else 'FAIL'} {name}: {value:.2f}, limit {limit}")
    return all(passed for _, _, passed, _ in results)


class Nodes:
    """Short names for the shader nodes this scene needs."""

    def __init__(self, owner, shader="Principled BSDF"):
        owner.use_nodes = True
        self.tree = owner.node_tree
        self.shader = self.tree.nodes[shader]

    def add(self, kind, *inputs, out=0, **settings):
        node = self.tree.nodes.new(kind)
        for name, value in settings.items():
            setattr(node, name, value)
        for key, value in enumerate(inputs):
            self.set(node.inputs[key], value)
        return node.outputs[out]

    def set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif value is not None:
            socket.default_value = value

    def surface(self, **inputs):
        for name, value in inputs.items():
            self.set(self.shader.inputs[name.replace("_", " ")], value)

    def math(self, operation, a, b=None):
        return self.add("ShaderNodeMath", a, b, operation=operation)

    def ramp(self, value, start, end, low=0.0, high=1.0):
        return self.add("ShaderNodeMapRange", value, start, end, low, high, interpolation_type="SMOOTHSTEP")

    def noise(self, vector, scale, detail=4.0, stretch=(1, 1, 1), turn=0.0):
        moved = self.add("ShaderNodeMapping", vector, None, (0, 0, turn), stretch)
        return self.add("ShaderNodeTexNoise", moved, None, scale, detail)

    def mix(self, share, a, b, blend="MIX"):
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        node.blend_type = blend
        for name, value in (("Factor_Float", share), ("A_Color", a), ("B_Color", b)):
            self.set(next(s for s in node.inputs if s.identifier == name), value)
        return next(s for s in node.outputs if s.identifier == "Result_Color")

    def image(self, image, vector):
        return self.add("ShaderNodeTexImage", vector, image=image, interpolation="Cubic")

    def bump(self, height, distance, strength=1.0, normal=None):
        node = self.tree.nodes.new("ShaderNodeBump")
        for name, value in (("Strength", strength), ("Distance", distance), ("Height", height), ("Normal", normal)):
            self.set(node.inputs[name], value)
        return node.outputs["Normal"]


def wood_material(edge):
    material = bpy.data.materials.new("dark worn wood")
    n = Nodes(material)

    def load(name, colorspace):
        image = bpy.data.images.load(str(WORK / f"{WOOD}_{name}_8k.jpg"))
        image.colorspace_settings.name = colorspace
        return image

    uv = n.add("ShaderNodeTexCoord", out=2)
    place = n.add("ShaderNodeNewGeometry", out=0)
    y, z = (n.add("ShaderNodeSeparateXYZ", place, out=i) for i in (1, 2))

    # Capped, because the scan holds a few flecks of white and blue paint.
    scan = n.mix(1.0, n.image(load("diff", "sRGB"), uv), (*WOOD_CAP, 1), "DARKEN")
    scan = n.add("ShaderNodeGamma", scan, WOOD_CONTRAST)
    stained = n.mix(1.0, scan, (*WOOD_TINT, 1), "MULTIPLY")

    # Sleeves and hands have worn the stain off the corner of the near edge. It broke away in
    # flakes along the grain. The bare wood under it is grey-brown, with dark pores and gouges.
    near = n.math("MULTIPLY", n.ramp(y, edge + 0.013, edge + 0.003), n.ramp(z, -0.0075, -0.0030))
    flakes = n.math("SUBTRACT", n.noise(place, 420.0, 6.0, (0.10, 1, 1)), 0.5)
    patches = n.math("SUBTRACT", n.noise(place, 34.0, 5.0, (0.7, 1, 1)), 0.5)
    bare = n.math("ADD", near, n.math("MULTIPLY", flakes, 2.4))
    bare = n.math("ADD", bare, n.math("MULTIPLY", patches, 3.2))
    bare = n.math("MULTIPLY", n.ramp(bare, 0.55, 0.80), n.ramp(near, 0.02, 0.3))
    fibres = n.ramp(n.noise(place, 620.0, 7.0, (0.035, 1, 1)), 0.40, 0.62)
    pale = n.mix(fibres, (*BARE_DARK, 1), (*BARE_PALE, 1))
    pale = n.mix(0.5, pale, n.mix(1.0, stained, (5.0, 5.4, 5.0, 1), "MULTIPLY"))
    chips = n.ramp(n.noise(place, 330.0, 4.0, (0.22, 1, 1)), 0.60, 0.65)
    cracks = n.ramp(n.noise(place, 480.0, 3.0, (0.045, 1, 1), 0.04), 0.58, 0.63)
    gouges = n.math("MAXIMUM", chips, cracks)
    gouges = n.math("MULTIPLY", gouges, n.ramp(near, 0.05, 0.5))
    # The front of the table keeps its stain, and is dark with dirt.
    front = n.ramp(z, -0.0030, -0.0095, 0.0, 0.65)
    colour = n.mix(front, stained, (0.012, 0.007, 0.005, 1))
    colour = n.mix(n.math("MULTIPLY", bare, 0.9), colour, pale)
    colour = n.mix(n.math("MULTIPLY", gouges, 0.85), colour, (0.018, 0.010, 0.007, 1))

    # Oiled and handled: worn places shine, open grain is dull, bare wood is dullest.
    gloss = n.ramp(n.image(load("rough", "Non-Color"), uv), *WOOD_ROUGH, *WOOD_GLOSS)
    smears = n.ramp(n.noise(place, 26.0, 4.0), 0.3, 0.75, -0.05, 0.08)
    rough = n.math("ADD", n.math("ADD", gloss, smears), n.math("MULTIPLY", bare, 0.2))

    normal = n.tree.nodes.new("ShaderNodeNormalMap")
    n.set(normal.inputs["Strength"], WOOD_RELIEF)
    n.set(normal.inputs["Color"], n.image(load("nor_gl", "Non-Color"), uv))
    dents = n.ramp(n.noise(place, 75.0, 1.0), 0.70, 0.80)
    dips = n.math("ADD", n.math("MULTIPLY", dents, -0.5), n.math("MULTIPLY", bare, -0.35))
    dips = n.math("SUBTRACT", dips, gouges)
    n.surface(
        Base_Color=colour,
        Roughness=rough,
        Normal=n.bump(dips, 0.0004, 0.8, normal.outputs[0]),
        Specular_IOR_Level=0.56,
        Specular_Tint=(*WOOD_SHINE, 1),
    )
    return material


def edge_damage(x, depth, drop):
    """How far the near edge is broken in at this place, in metres."""
    along = depth - drop
    knocks = max(0.0, noise.noise((x * 26, 3.1, along * 45)) - 0.22) * 0.0050
    chips = max(0.0, noise.noise((x * 95, 6.7, along * 150)) - 0.25) * 0.0028
    splinters = abs(noise.noise((x * 45, 8.3, along * 1100))) * 0.0005
    waves = 0.0009 * noise.noise((x * 7, 1.7, 0))
    return (knocks + chips + splinters + waves) * max(0.0, 1 - depth / 0.013)


def table(edge):
    """One top whose near edge is rounded, knocked and never quite straight."""
    along = np.arange(-0.45, 0.45, 0.0007)
    corner = [(EDGE_ROUND * (1 - math.sin(a)), EDGE_ROUND * (math.cos(a) - 1)) for a in np.linspace(0, math.pi / 2, 20)]
    flat = [(d, 0.0) for d in (1.3, 0.6, 0.3, 0.15, 0.08, 0.05, 0.03, 0.02, *np.arange(0.014, EDGE_ROUND, -0.0005))]
    front = [(0.0, -d) for d in np.linspace(EDGE_ROUND, TABLE_THICK, 24)[1:]]
    profile = flat + corner + front
    vertices, uvs, length = [], [], 0.0
    for row, (depth, drop) in enumerate(profile):
        if row:
            length += math.dist(profile[row - 1], profile[row])
        for x in along:
            broken = edge_damage(x, depth, drop)
            vertices.append((x, edge + depth + broken * 0.7, drop - broken * (0.7 if drop > -EDGE_ROUND else 0)))
            uvs.append((WOOD_PLACE[0] + x / WOOD_SIZE, WOOD_PLACE[1] - length / WOOD_SIZE))
    count = len(along)
    faces = [
        (r * count + c, (r + 1) * count + c, (r + 1) * count + c + 1, r * count + c + 1)
        for r in range(len(profile) - 1)
        for c in range(count - 1)
    ]
    mesh = bpy.data.meshes.new("table")
    mesh.from_pydata(vertices, [], faces)
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    mesh.shade_smooth()
    mesh.materials.append(wood_material(edge))
    place_object("table", mesh)

    # Seen only below the near edge.
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-3, -3, -0.74), (3, -3, -0.74), (3, 3, -0.74), (-3, 3, -0.74)], [], [(0, 1, 2, 3)])
    dark = bpy.data.materials.new("floor")
    Nodes(dark).surface(Base_Color=(0.10, 0.06, 0.04, 1), Roughness=0.7)
    floor.materials.append(dark)
    place_object("floor", floor)


def place_object(name, data):
    thing = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(thing)
    return thing


def card_face(name, drawing):
    """The drawing inside its border. Alpha is the distance to the card's edge, 0 to 1 over 4 mm."""
    art = pixels(HERE / f"cards/{drawing}.webp")
    art_h, art_w, _ = art.shape
    width = round(art_w / (1 - 2 * BORDER))
    height = round(width * CARD_H / CARD_W)
    face = np.ones((height, width, 4), dtype=np.float32)
    face[:, :, :3] = srgb("#fcfcfa")
    left, top = (width - art_w) // 2, (height - art_h) // 2
    face[top : top + art_h, left : left + art_w, :3] = art

    across = np.abs(np.linspace(-CARD_W / 2, CARD_W / 2, width)) - (CARD_W / 2 - CARD_CORNER)
    down = np.abs(np.linspace(-CARD_H / 2, CARD_H / 2, height)) - (CARD_H / 2 - CARD_CORNER)
    outside = np.hypot(np.maximum(across[None, :], 0), np.maximum(down[:, None], 0))
    inside = np.minimum(np.maximum(across[None, :], down[:, None]), 0)
    face[:, :, 3] = np.clip((CARD_CORNER - outside - inside) / 0.004, 0, 1)

    image = bpy.data.images.new(name, width, height, alpha=True)
    image.alpha_mode = "CHANNEL_PACKED"
    image.pixels.foreach_set(face[::-1].ravel())
    image.pack()
    return image


def card_material(name, drawing, wear):
    material = bpy.data.materials.new(name)
    n = Nodes(material)
    uv = n.add("ShaderNodeTexCoord", out=2)
    here = n.add("ShaderNodeTexCoord", out=3)
    # Every card is worn in its own places.
    worn = n.add("ShaderNodeMapping", here, (wear, wear, wear))
    image = card_face(name, drawing)
    printed = n.image(image, uv)
    distance = n.math("MULTIPLY", printed.node.outputs["Alpha"], 4.0)

    # Good card reflects about 70 percent, and handling leaves it yellow in patches.
    grime = n.ramp(n.noise(worn, 42.0, 7.0), 0.35, 0.7, 0.0, 0.8)
    stock = n.mix(grime, (*CARD_STOCK, 1), (0.58, 0.55, 0.46, 1))
    colour = n.mix(1.0, printed, stock, "MULTIPLY")

    # Few worn spots: the four corners, and one or two places along the sides.
    x, y = (n.math("ABSOLUTE", n.add("ShaderNodeSeparateXYZ", here, out=i)) for i in (0, 1))
    corner = n.math("MULTIPLY", n.ramp(x, 0.031, 0.040), n.ramp(y, 0.047, 0.056))
    spots = n.ramp(n.noise(worn, 48.0, 1.0), 0.60, 0.72, 0.0, 0.9)
    ragged = n.ramp(n.noise(worn, 520.0, 6.0), 0.3, 0.75, 0.0, 1.0)
    reach = n.math("MULTIPLY", n.math("ADD", n.math("MULTIPLY", corner, 2.8), spots), ragged)
    bare = n.math("MULTIPLY", n.ramp(n.math("SUBTRACT", reach, distance), -0.45, 0.45), n.ramp(reach, 0.0, 0.1))
    soiled = n.math("MULTIPLY", n.ramp(distance, 2.4, 0.0), 0.35)
    colour = n.mix(soiled, colour, (0.48, 0.41, 0.32, 1))
    colour = n.mix(n.math("MULTIPLY", bare, 0.75), colour, (0.33, 0.25, 0.17, 1))

    tooth = n.math("ADD", n.noise(worn, 1300.0, 4.0), n.math("MULTIPLY", bare, -1.0))
    n.surface(
        Base_Color=colour,
        Roughness=n.ramp(n.noise(worn, 45.0, 4.0), 0.3, 0.7, 0.44, 0.58),
        Specular_IOR_Level=0.15,
        Normal=n.bump(tooth, 0.00010, 0.7),
    )
    return material


def bow(x, y):
    """How far a used card lifts from the table: both ends, and two corners more than the others."""
    across, down = x / (CARD_W / 2), y / (CARD_H / 2)
    return CARD_BOW * down**2 + CARD_TWIST * (1 - across * down)


def card(name="tram card", drawing="tram", wear=0.0):
    outline = []
    for quarter, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        centre = Vector((sx * (CARD_W / 2 - CARD_CORNER), sy * (CARD_H / 2 - CARD_CORNER)))
        for a in np.linspace(0, math.pi / 2, 14):
            angle = quarter * math.pi / 2 + a
            outline.append(centre + CARD_CORNER * Vector((math.cos(angle), math.sin(angle))))
    fine = []
    for start, end in zip(outline, outline[1:] + outline[:1]):
        steps = max(1, round((end - start).length / 0.0006))
        fine += [start.lerp(end, i / steps) for i in range(steps)]
    worn = [p - p.normalized() * 0.00008 * (1 + noise.noise((p.x * 160, p.y * 160, 5.0 + wear))) for p in fine]

    shape = bmesh.new()
    bottom = shape.faces.new([shape.verts.new((p.x, p.y, 0)) for p in worn])
    top = bmesh.ops.extrude_face_region(shape, geom=[bottom])
    bmesh.ops.translate(shape, verts=[v for v in top["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, CARD_T))
    rims = [e for e in shape.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-9]
    bmesh.ops.bevel(shape, geom=rims, offset=0.00022, segments=3, profile=0.6, affect="EDGES")
    for y in np.linspace(-CARD_H / 2, CARD_H / 2, 50)[1:-1]:
        bmesh.ops.bisect_plane(shape, geom=shape.verts[:] + shape.edges[:] + shape.faces[:], plane_co=(0, y, 0), plane_no=(0, 1, 0))
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    layer = shape.loops.layers.uv.new()
    for face in shape.faces:
        for loop in face.loops:
            loop[layer].uv = (loop.vert.co.x / CARD_W + 0.5, loop.vert.co.y / CARD_H + 0.5)
    for vertex in shape.verts:
        vertex.co.z += bow(vertex.co.x, vertex.co.y)
    mesh = bpy.data.meshes.new(name)
    shape.to_mesh(mesh)
    shape.free()
    mesh.materials.append(card_material(name, drawing, wear))
    return place_object(name, mesh)


def card_number(number, body):
    """Set in type, as in the game. The drawing itself never holds a number."""
    curve = bpy.data.curves.new("number", "FONT")
    curve.font = bpy.data.fonts.load(str(WORK / "familjen-grotesk-700.woff2"))
    curve.body = number
    curve.size = 0.021
    print_corner(place_object("number", curve), body)


def ship_symbol(body):
    """The game's own mark for the ferry, drawn with the line width that Lucide gives it."""
    lines = re.findall(r'd: "([^"]+)"', SHIP.read_text())
    with tempfile.TemporaryDirectory() as folder:
        drawing = Path(folder) / "ship.svg"
        paths = "".join(f'<path d="{line}"/>' for line in lines)
        drawing.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{paths}</svg>')
        before = set(bpy.data.objects)
        bpy.ops.import_curve.svg(filepath=str(drawing))
    strokes = [thing for thing in bpy.data.objects if thing not in before]
    if len(strokes) != 5:
        sys.exit(f"STOP: {SHIP} gave {len(strokes)} lines, expected 5")
    across = [corner[0] for stroke in strokes for corner in stroke.bound_box]
    unit = (max(across) - min(across)) / 20
    for stroke in strokes:
        stroke.data.dimensions = "3D"
        stroke.data.bevel_depth = unit
        for spline in stroke.data.splines:
            # Blender closes every path it reads, but these lines are open.
            spline.use_cyclic_u = False
        stroke.scale = [SHIP_SIZE / (24 * unit)] * 3
    with bpy.context.temp_override(active_object=strokes[0], selected_editable_objects=strokes):
        bpy.ops.object.join()
    print_corner(strokes[0], body)


def print_corner(drawn, body):
    """Prints flat curves in the card's top left corner."""
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(drawn.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mesh.transform(drawn.matrix_world)
    bpy.data.objects.remove(drawn)
    left = min(v.co.x for v in mesh.vertices)
    top = max(v.co.y for v in mesh.vertices)
    inset = CARD_W * BORDER + 0.0025
    for vertex in mesh.vertices:
        vertex.co.x += inset - CARD_W / 2 - left
        vertex.co.y += CARD_H / 2 - inset - top
        vertex.co.z = CARD_T + bow(vertex.co.x, vertex.co.y) + 0.00003 + vertex.co.z * 0.01
    ink = bpy.data.materials.new("print")
    Nodes(ink).surface(Base_Color=(*linear(srgb(KEY_COLOUR)), 1), Roughness=0.6, Specular_IOR_Level=0.2)
    mesh.materials.clear()
    mesh.materials.append(ink)
    place_object(f"{body.name} print", mesh).parent = body


def camera(view):
    lens = bpy.data.cameras.new("seated player")
    lens.sensor_fit = "HORIZONTAL"
    lens.sensor_width = 36
    lens.lens = 36 * view.distance / view.width
    eye = place_object("seated player", lens)
    aim = RIGHT * view.aim[0] + AWAY * view.aim[1]
    elevation = math.radians(view.elevation)
    back = -AWAY * math.cos(elevation) + Vector((0, 0, math.sin(elevation)))
    facing = Matrix((RIGHT, back.cross(RIGHT), back)).transposed()
    eye.matrix_world = Matrix.Translation(aim + back * view.distance) @ facing.to_4x4()
    lens.dof.use_dof = True
    lens.dof.aperture_fstop = F_STOP
    lens.dof.aperture_blades = 9
    tram = Matrix.Rotation(FOCUS_TURN, 3, "Z") @ Vector((0, -0.014, CARD_T))
    lens.dof.focus_distance = (eye.matrix_world.translation - tram).dot(back)
    bpy.context.scene.camera = eye
    return eye


def light(elevation, pieces):
    # Shadows fall 1 across to 2 down in the picture, which is longer on the table.
    away = (AWAY * 2 / math.sin(elevation) - RIGHT).normalized()
    for name, colour, power, cone, aim in (
        ("lamp", LAMP_COLOUR, LAMP.power, LAMP.cone, LAMP.aim),
        ("spill", SPILL_COLOUR, LAMP.spill, LAMP.spill_cone, LAMP.spill_aim),
    ):
        lamp = bpy.data.lights.new(name, "SPOT")
        lamp.energy = power
        lamp.color = colour
        lamp.spot_size = math.radians(cone)
        lamp.spot_blend = 1.0
        lamp.shadow_soft_size = 0.022
        bulb = place_object(name, lamp)
        bulb.location = away * LAMP.away + Vector((0, 0, LAMP.height))
        target = RIGHT * aim[0] + AWAY * aim[1]
        bulb.rotation_euler = (target - bulb.location).to_track_quat("-Z", "Y").to_euler()

    # The lamp stands behind your trams, so the sides that face the viewer get almost none of
    # it. A weak light from the viewer's side falls on them alone, and the pool keeps its centre.
    lit = bpy.data.collections.new("pieces")
    for piece in pieces:
        lit.objects.link(piece)
    fill = bpy.data.lights.new("fill", "AREA")
    fill.energy = FILL_POWER
    fill.color = FILL_COLOUR
    fill.size = 0.25
    throw = place_object("fill", fill)
    throw.location = AWAY * -0.42 - RIGHT * 0.10 + Vector((0, 0, 0.42))
    throw.rotation_euler = (AWAY * -0.08 - throw.location).to_track_quat("-Z", "Y").to_euler()
    throw.light_linking.receiver_collection = lit

    # Everything else in the room: weak light from the walls and ceiling, less orange than the lamp.
    world = bpy.data.worlds.new("room")
    n = Nodes(world, "Background")
    up = n.add("ShaderNodeSeparateXYZ", n.add("ShaderNodeTexCoord"), out=2)
    n.surface(Color=(*ROOM_COLOUR, 1), Strength=n.ramp(up, -0.3, 0.9, 0.8 * ROOM_STRENGTH, 1.3 * ROOM_STRENGTH))
    bpy.context.scene.world = world


def points_of(*things):
    bpy.context.view_layer.update()
    return [thing.matrix_world @ corner.co for thing in things for corner in thing.data.vertices]


def place_in_picture(eye, points):
    """Left, top, right and bottom of the points, as shares of the picture."""
    seen = [world_to_camera_view(bpy.context.scene, eye, point) for point in points]
    across, down = [p.x for p in seen], [1 - p.y for p in seen]
    return [min(across), min(down), max(across), max(down)]


def is_within(place, zone):
    return place[0] >= zone[0] and place[1] >= zone[1] and place[2] <= zone[2] and place[3] <= zone[3]


def sheet_material(name, picture):
    """A print on card stock. Alpha in the picture is a hole in the paper."""
    material = bpy.data.materials.new(name)
    n = Nodes(material)
    printed = n.image(bpy.data.images.load(str(WORK / picture)), n.add("ShaderNodeTexCoord", out=2))
    n.surface(
        Base_Color=n.mix(1.0, printed, (0.60, 0.585, 0.55, 1), "MULTIPLY"),
        Alpha=printed.node.outputs["Alpha"],
        Roughness=0.6,
        Specular_IOR_Level=0.15,
    )
    return material


def plain_material(name, colour, roughness):
    material = bpy.data.materials.new(name)
    Nodes(material).surface(Base_Color=(*linear(srgb(colour)), 1), Roughness=roughness)
    return material


def slab(name, left, bottom, right, top, thick, *materials):
    """A flat thing with its print on top. The second material is its sides."""
    mesh = bpy.data.meshes.new(name)
    corners = [(left, bottom), (right, bottom), (right, top), (left, top)]
    mesh.from_pydata(
        [(x, y, z) for z in (thick, 0) for x, y in corners],
        [],
        [(0, 1, 2, 3), *((i + 4, (i + 1) % 4 + 4, (i + 1) % 4, i) for i in range(4)), (7, 6, 5, 4)][: 6 if thick else 1],
    )
    uv = mesh.uv_layers.new()
    for loop, corner in zip(mesh.loops[:4], ((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[loop.index].uv = corner
    for material in materials:
        mesh.materials.append(material)
    for face in mesh.polygons[1:]:
        face.material_index = 1
    return place_object(name, mesh)


def on_board(x, y):
    """A point of the game's map, in the board's own space."""
    return Vector(((x - BRIDGE_MIDDLE[0]) * UNIT, (BRIDGE_MIDDLE[1] - y) * UNIT, BOARD_T))


def board():
    left, top, _ = on_board(BOARD_LEFT, BOARD_TOP)
    right, bottom, _ = on_board(BOARD_LEFT + BOARD_W, BOARD_TOP + BOARD_H)
    print_side = sheet_material("board print", "board.png")
    return slab("board", left, bottom, right, top, BOARD_T, print_side, plain_material("board side", "#8a7a60", 0.8))


def wooden_tram(name, seat):
    """A painted wooden tram with open platforms, as long as a space on the claimed route."""
    shape = bmesh.new()

    def box(size, middle, dark=False, soft=0.0):
        made = bmesh.ops.create_cube(shape, matrix=Matrix.Translation(middle) @ Matrix.Diagonal((*size, 1)))["verts"]
        faces = {face for corner in made for face in corner.link_faces}
        if soft:
            edges = list({edge for corner in made for edge in corner.link_edges})
            faces |= set(bmesh.ops.bevel(shape, geom=edges, offset=soft, segments=3, profile=0.5, affect="EDGES")["faces"])
        for face in faces:
            if face.is_valid:
                face.material_index = int(dark)

    def disc(radius, thick, middle, axis):
        turn = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix().to_4x4()
        place = Matrix.Translation(middle) @ turn
        made = bmesh.ops.create_cone(shape, cap_ends=True, segments=20, radius1=radius, radius2=radius, depth=thick, matrix=place)
        for face in {face for corner in made["verts"] for face in corner.link_faces}:
            face.material_index = 1

    # In thousandths. The dark sill, posts and roof rim are the outline that every piece has.
    for x, y in itertools.product((-5.5, 5.5), (-3.2, 3.2)):
        disc(1.7, 1.4, (x, y, 1.7), (0, 1, 0))
    box((14, 5, 1.6), (0, 0, 1.9), dark=True)
    box((21, 8.0, 0.9), (0, 0, 3.0), dark=True, soft=0.25)
    box((13.5, 7.2, 7.2), (0, 0, 7.0), soft=0.3)
    for side in (-1, 1):
        box((0.9, 7.2, 3.2), (side * 9.7, 0, 5.0), soft=0.3)
        box((0.4, 7.5, 0.4), (side * 9.7, 0, 6.7), dark=True)
        for y in (-3.2, 3.2):
            box((0.7, 0.7, 7.2), (side * 9.7, y, 7.0), dark=True)
            box((0.6, 0.6, 7.2), (side * 6.7, y * 1.09, 7.0), dark=True)
        box((0.3, 2.6, 5.6), (side * 6.75, 0, 6.6), dark=True)
        for x in (-4.6, -1.55, 1.55, 4.6):
            box((2.0, 0.3, 2.7), (x, side * 3.6, 8.5), dark=True)
    box((22, 8.6, 0.7), (0, 0, 10.8), dark=True, soft=0.2)
    box((21.2, 7.8, 1.3), (0, 0, 11.6), soft=0.6)
    box((13.4, 4.6, 0.5), (0, 0, 12.4), dark=True)
    box((13, 4.2, 1.3), (0, 0, 13.1), soft=0.5)
    # The seat's pattern, so that colour is not alone: dots on yours, one wide band on theirs.
    if seat == YOUR_SEAT:
        for x in (-5, -2.5, 0, 2.5, 5):
            disc(0.45, 0.2, (x, 0, 13.75), (0, 0, 1))
            for side in (-1, 1):
                disc(0.5, 0.3, (x, side * 3.6, 5.2), (0, 1, 0))
    else:
        box((3.2, 7.5, 3.4), (0, 0, 5.1), dark=True)
        box((3.2, 8.0, 1.36), (0, 0, 11.6), dark=True, soft=0.6)
        box((3.2, 4.4, 1.36), (0, 0, 13.1), dark=True, soft=0.5)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    mesh = bpy.data.meshes.new(name)
    shape.to_mesh(mesh)
    shape.free()
    mesh.transform(Matrix.Scale(0.001, 4))
    mesh.materials.append(plain_material("painted wood", SEATS[seat], 0.5))
    mesh.materials.append(plain_material("dark paint", KEY_COLOUR, 0.5))
    return place_object(name, mesh)


def put(thing, right, away, turn, up=0.0):
    thing.location = RIGHT * right + AWAY * away + Vector((0, 0, up))
    thing.rotation_euler.z = CAMERA_TURN + math.radians(turn)
    bpy.context.view_layer.update()


def lay_over(thing, below, sag=lambda x, y: 0.0):
    """Tilts and lifts a flat thing until its middle is as low as what lies under it lets it be."""
    corners = [corner.co for corner in thing.data.vertices]
    across, down = (max(abs(corner[i]) for corner in corners) for i in (0, 1))
    points = [(x, y) for x in np.linspace(-across, across, 33) for y in np.linspace(-down, down, 33)]
    needs = []
    for x, y in points:
        start = thing.matrix_world @ Vector((x, y, 0)) + Vector((0, 0, 0.1))
        heights = [0.0]
        for other in below:
            back = other.matrix_world.inverted()
            hit, where, *_ = other.ray_cast(back @ start, back.to_3x3() @ Vector((0, 0, -1)))
            if hit:
                heights.append((other.matrix_world @ where).z)
        needs.append(max(heights) - sag(x, y))
    points, needs = np.array(points), np.array(needs)
    slope, reach = np.zeros(2), 0.2
    for _ in range(4):
        tries = slope + np.array(list(itertools.product(np.linspace(-reach, reach, 21), repeat=2)))
        slope = tries[(needs[:, None] - points @ tries.T).max(axis=0).argmin()]
        reach /= 8
    up = Vector((-slope[0], -slope[1], 1)).normalized()
    lift = float((needs - points @ slope).max()) + 0.0001
    tilt = Vector((0, 0, 1)).rotation_difference(up).to_matrix().to_4x4()
    thing.matrix_world = Matrix.Translation((0, 0, lift)) @ thing.matrix_world @ tilt
    bpy.context.view_layer.update()


def lay_out():
    """Puts everything but the table in its place. Gives the board and your trams."""
    ground = board()
    put(ground, *ARRANGEMENT.board)
    paper = slab("ticket", -TICKET_W / 2, -TICKET_H / 2, TICKET_W / 2, TICKET_H / 2, 0, sheet_material("ticket", "ticket.png"))
    put(paper, *ARRANGEMENT.ticket)
    lay_over(paper, [ground])
    ferry = card("ferry card", "ferry", wear=0.7)
    ship_symbol(ferry)
    put(ferry, *ARRANGEMENT.ferry)
    lay_over(ferry, [ground, paper], bow)
    tram = card()
    card_number("1", tram)
    put(tram, *ARRANGEMENT.tram)
    lay_over(tram, [ground, paper, ferry], bow)

    claimed = wooden_tram("claimed tram", THEIR_SEAT)
    start, end = (ground.matrix_world @ on_board(*station) for station in CLAIMED)
    claimed.location = (start + end) / 2
    claimed.rotation_euler.z = math.atan2(end.y - start.y, end.x - start.x)
    yours = []
    for place in ARRANGEMENT.yours:
        yours.append(wooden_tram("your tram", YOUR_SEAT))
        put(yours[-1], *place)
    return ground, yours


def first_seen(eye, across, down):
    """The name of the thing at one place in the picture."""
    scene = bpy.context.scene
    frame = [eye.matrix_world @ corner for corner in eye.data.view_frame(scene=scene)]
    right_top, right_bottom, left_bottom, left_top = frame
    target = left_top + (right_top - left_top) * across + (left_bottom - left_top) * down
    start = eye.matrix_world.translation
    hit, _, _, _, thing, _ = scene.ray_cast(bpy.context.evaluated_depsgraph_get(), start, target - start)
    return thing.name if hit else "nothing"


def check_places(still, eye, ground, yours):
    """Measures the places in one still, and gives what is wrong."""
    things = bpy.data.objects
    bridge = [ground.matrix_world @ on_board(*point) for point in BRIDGE]
    rects = {
        "tram card": place_in_picture(eye, points_of(things["tram card"])),
        "your trams": place_in_picture(eye, points_of(*yours)),
        "bridge": place_in_picture(eye, bridge),
    }
    zones, faults = ZONES[still], []
    for name, place in rects.items():
        fits = is_within(place, zones["objects"])
        print(f"  {'PASS' if fits else 'FAIL'} {name} at {[round(share, 3) for share in place]}, zone {zones['objects']}")
        if not fits:
            faults.append(f"{name} is outside its zone")

    left, top, right, bottom = zones["text"]
    text = {
        first_seen(eye, left + (right - left) * x, top + (bottom - top) * y)
        for x, y in itertools.product(np.linspace(0.002, 0.998, 120), repeat=2)
    }
    others = text - {"table"}
    print(f"  {'FAIL' if others else 'PASS'} in the text area: {', '.join(sorted(text))}")
    if others:
        faults.append(f"{', '.join(sorted(others))} in the text area")

    def clear(points, name):
        """The share of the points that nothing lies in front of, inside the picture."""
        seen = [place_in_picture(eye, [point])[:2] for point in points]
        return sum(is_within([*spot, *spot], (0, 0, 1, 1)) and first_seen(eye, *spot).startswith(name) for spot in seen) / len(seen)

    middle = sum(bridge, Vector()) / len(bridge)
    river = [ground.matrix_world @ on_board(*point) for point in RIVER]
    claimed = place_in_picture(eye, points_of(things["claimed tram"]))
    limits = [
        ("bridge not covered", clear([point.lerp(middle, 0.1) for point in bridge], "board"), 1),
        ("places in the river seen", clear(river, "board"), 0.6),
        ("tram on the claimed route whole", float(is_within(claimed, (0, 0, 1, 1))), 1),
    ]
    if still == "tall":
        limits.append(("width of the tram card", rects["tram card"][2] - rects["tram card"][0], MIN_TALL_CARD))
    for name, value, least in limits:
        print(f"  {'PASS' if value >= least else 'FAIL'} {name}: {value:.2f}, at least {least}")
        if value < least:
            faults.append(name)
    return faults


def build_still(still):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = STILLS[still]
    view = getattr(ARRANGEMENT, still)
    table(view.edge)
    ground, yours = lay_out()
    eye = camera(view)
    light(math.radians(view.elevation), yours)
    bpy.context.view_layer.update()
    return scene, eye, ground, yours


def hide(name):
    thing = bpy.data.objects[name.replace("-", " ")]
    for part in (thing, *thing.children):
        part.hide_render = True


def grade(scene):
    scene.display_settings.display_device = "sRGB"
    view = scene.view_settings
    view.view_transform = VIEW_TRANSFORM
    view.look = LOOK
    view.exposure = EXPOSURE
    view.gamma = 1.0
    view.use_curve_mapping = True
    view.curve_mapping.black_level = [-light for light in VEIL]
    view.curve_mapping.update()


def set_up(scene, width, height, samples):
    devices = bpy.context.preferences.addons["cycles"].preferences
    devices.compute_device_type = "METAL"
    devices.get_devices()
    for device in devices.devices:
        device.use = device.type == "METAL"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = SEED
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = DENOISER
    grade(scene)
    scene.render.dither_intensity = 1.0
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"


def render(scene, path):
    scene.render.filepath = str(path)
    # So that a render that fails cannot pass on an old picture.
    path.unlink(missing_ok=True)
    bpy.ops.render.render(write_still=True)
    if not path.is_file():
        sys.exit(f"STOP: {path.name} was not rendered")


def layer_objects(yours):
    """What moves on the page, in the order it is laid: each name with the object and what is printed on it."""
    things = {name: bpy.data.objects[name.replace("-", " ")] for name in LAYER_CARDS}
    things |= {f"tram-{number}": tram for number, tram in enumerate(yours, 1)}
    return {name: (thing, *thing.children) for name, thing in things.items()}


def layer_places(eye, objects, width, height):
    def spot(point):
        seen = world_to_camera_view(bpy.context.scene, eye, point)
        return Vector((seen.x * width, (1 - seen.y) * height))

    def rounded(point):
        return [round(value, 1) for value in point]

    places = {}
    for name, (thing, *_) in objects.items():
        corners = [spot(point) for point in points_of(thing)]
        places[name] = {"outline": [rounded(corners[i]) for i in convex_hull_2d(corners)]}
        if name not in LAYER_CARDS:
            # Along its own length, and from the cards but for one. The cards lie round the origin.
            start = thing.matrix_world.translation
            way = thing.matrix_world.to_3x3() @ Vector((thing.dimensions.x * ROLL, 0, 0))
            if (way.dot(start) > 0) == (name == ROLLS_TO_THE_CARDS):
                way = -way
            places[name]["roll"] = rounded(spot(start + way) - spot(start))
    pool = rounded(spot(RIGHT * LAMP.aim[0] + AWAY * LAMP.aim[1]))
    return {"size": [width, height], "pool": pool, "objects": places}


def flat_material(name, value):
    material = bpy.data.materials.new(name)
    n = Nodes(material)
    n.set(n.tree.nodes["Material Output"].inputs["Surface"], n.add("ShaderNodeEmission", (value, value, value, 1)))
    return material


def render_masks(scene, still, folder, objects):
    """The same camera, focus and pixel filter, but the object glows white and all else is black."""
    white, black = flat_material("white", 1), flat_material("black", 0)

    def paint(things, material):
        for slot in (slot for thing in things if thing.type == "MESH" for slot in thing.material_slots):
            slot.material = material

    for thing in bpy.data.objects:
        thing.hide_render |= thing.type == "LIGHT"
    scene.world = None
    scene.view_settings.view_transform = "Raw"
    scene.view_settings.use_curve_mapping = False
    scene.cycles.use_denoising = False
    scene.cycles.samples = MASK_SAMPLES
    scene.render.dither_intensity = 0
    scene.render.image_settings.color_depth = "16"
    paint(bpy.data.objects, black)
    # Backwards, so that each object is seen as when it was laid: whole, without those that came after it.
    for name, parts in reversed(objects.items()):
        paint(parts, white)
        render(scene, folder / f"{still}-{name}-mask.png")
        paint(parts, black)
        for part in parts:
            part.hide_render = True


def render_layer(still, folder, width, height, samples):
    """Gives the places in this still."""
    scene, eye, _, yours = build_still(still)
    objects = layer_objects(yours)
    places = layer_places(eye, objects, width, height)
    set_up(scene, width, height, samples)
    for part in itertools.chain(*objects.values()):
        part.hide_render = True
    render(scene, folder / f"{still}-table.png")
    for name, parts in objects.items():
        for part in parts:
            part.hide_render = False
        if name in LAYER_CARDS:
            # The shadow also where the card hides it, since the card will rise.
            for part in parts:
                part.visible_camera = False
            render(scene, folder / f"{still}-{name}-shadow.png")
            for part in parts:
                part.visible_camera = True
        render(scene, folder / f"{still}-{name}.png")
    render_masks(scene, still, folder, objects)
    return places


def main():
    mode, *hidden = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv[:-1] else [""]
    folder = None
    if mode == "layer":
        if len(hidden) != 2 or hidden[0] not in MODES:
            sys.exit(f"STOP: layer needs a size, {' or '.join(MODES)}, and a folder")
        folder, mode, hidden = Path(hidden[1]).resolve(), hidden[0], []
    if mode not in ("check", *MODES):
        sys.exit(f"STOP: give one mode: check, layer, {', '.join(MODES)}")
    if not set(hidden) <= (set(HIDEABLE) if mode == "try" else set()):
        sys.exit(f"STOP: only try can leave things out, and only {', '.join(HIDEABLE)}")
    check_inputs()

    faults, panels = [], {}
    for still in STILLS:
        print(f"PLACES {still}")
        _, eye, ground, yours = build_still(still)
        faults += [f"{still}: {fault}" for fault in check_places(still, eye, ground, yours)]
        panels[still] = panel_places(eye, bpy.data.objects["tram card"])
    if faults:
        sys.exit(f"STOP: {'; '.join(faults)}")

    name, share, samples = MODES["final" if mode == "check" else mode]
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        places = {still: render_layer(still, folder, *(round(side * share) for side in size), samples) for still, size in STILLS.items()}
        (folder / "places.json").write_text(json.dumps(places, indent=1) + "\n")
        return
    passed = []
    for still, size in STILLS.items():
        target = WORK / name.format("-without-".join([still, *hidden]))
        if mode != "check":
            scene = build_still(still)[0]
            for thing in hidden:
                hide(thing)
            set_up(scene, *(round(side * share) for side in size), samples)
            render(scene, target)
        if hidden:
            print(f"SKIPPED {target.name}: the limits are for the whole picture")
        elif target.is_file():
            passed.append(measure(target, panels[still], ZONES[still]["text"]))
        else:
            print(f"SKIPPED {target.name}: not rendered yet")
    if not all(passed):
        sys.exit("STOP: a limit is not met")


if __name__ == "__main__":
    main()
