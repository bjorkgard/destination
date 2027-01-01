"""The 3D objects on the board of Four Fevers (T62, T64, T80): fevers, the ground under three pieces, pawns, a station,
the markers of the two tracks, the vials of the cures, and a plane, a boat and a helicopter in eight directions.

Run from anywhere, on a Mac with Blender 5.2.3 in /Applications, and numpy and Pillow for python3:

    python3 -I resources/art/four-fevers/objects.py <folder for the pictures>

It starts Blender on itself. There each of the 71 objects of objects_models.py is rendered alone on clear ground, and its
shadow as a picture of its own that only darkens. Then it packs them into one sheet, checks it and writes the files that
the game reads, in resources/games/four-fevers/:

    objects.avif, objects.webp    the same sheet
    objects.json                  what lies where. For each object, and for its shadow:
        cell      left, top, width and height on the sheet, in pixels
        covers    what the cell covers of the board: left, top, right and bottom from the point where the object stands
        body      the object itself, measured in the same way

Lengths on the board are in the units of map.json, for a piece that is alone in its city. A marker and a vial have the size
that they have in their place. A vehicle is 40 units long, and its point is its own middle and not its foot. Number 0 points to
the right, and each next one is turned 45 degrees clockwise.

With --contrast instead of a folder it only measures how today's objects stand out, without Blender and in some seconds. Any
other word that begins with a dash stops it.

In the folder it writes objects.png, the sheet without loss, and large.png, every object on the board's colour. When a check
fails it stops, the files of the game stay as they were, and only the folder has something new. SOURCES.md has the numbers.
"""

import io
import json
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

# Python -I does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

try:
    import bpy
except ImportError:
    from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
GAME = ROOT / 'resources/games/four-fevers'
PAGE = ROOT / 'resources/js/games/four-fevers'
BLENDER = Path('/Applications/Blender.app/Contents/MacOS/Blender')
LIMITS = {'avif': 195_500, 'webp': 331_000}

FEVERS = ('ember', 'glass', 'moss', 'static')
STATES = ('', '-cured')
BODIES, SEATS = 3, 4
VEHICLES, DIRECTIONS = ('plane', 'boat', 'helicopter'), 8
NAMES = (
    *(f'{fever}{state}-{body}' for state in STATES for fever in FEVERS for body in range(BODIES)),
    *(f'{fever}{state}-ground' for state in STATES for fever in FEVERS),
    *(f'pawn-{seat}' for seat in range(SEATS)),
    'station',
    'marker-outbreaks',
    'marker-rate',
    *(f'vial-{fever}{fill}' for fill in ('', '-full') for fever in FEVERS),
    *(f'{vehicle}-{direction}' for vehicle in VEHICLES for direction in range(DIRECTIONS)),
)

# --- In Blender ---------------------------------------------------------------------------

# The part of the board in each render, in its units: left, top, right and bottom from the point where the object stands.
VIEW = (-90, -100, 150, 100)
DENSITY = 5  # pixels of the render for each unit
SAMPLES = 128
# The eye leans 40 degrees and has no perspective. The board is drawn out as much as that makes it lower, so that the map
# keeps its shape.
LEAN = math.radians(40)
STRETCH = 1 / math.sin(LEAN)
# How far each body is turned, and the room that an object fills.
TURNS = {'ember': (0.4, 2.1, 4.0), 'glass': (0.3, 2.6, 4.4), 'moss': (0.2, 2.3, 4.5), 'static': (-0.22, 0.20, -0.05)}
PIECE_ROOM, PLAYER_ROOM, GROUND_ROOM = (60, 63), (44, 55), (102, 64)
# A marker lies in its place on the board, with its top 6 units over that. A vial stands in its own.
MARKER_ROOMS, VIAL_ROOM = {'outbreaks': (28, 38.3), 'rate': (29, 35)}, (26, 60)
# How long a vehicle is, in every direction.
VEHICLE_LENGTH = 40


def turned(parts, direction):
    """A vehicle that points to the right, made one unit long and turned clockwise by eighths. Its point in the picture is its
    own middle, since the page turns it round that: half its length, and the middle of its height in the mean of all eight."""
    from mathutils import Matrix

    points = np.array([tuple(vertex.co) for part in parts for vertex in part.data.vertices])
    back, front = points[:, 0].min(), points[:, 0].max()
    x, y, z = ((points - [(back + front) / 2, 0, 0]) / (front - back)).T
    angles = [-number * math.tau / DIRECTIONS for number in range(DIRECTIONS)]
    heights = [x * math.sin(angle) + y * math.cos(angle) + z * math.cos(LEAN) for angle in angles]
    middle = np.mean([(height.min() + height.max()) / 2 for height in heights])
    turn = Matrix.Translation((0, -middle, 0)) @ Matrix.Rotation(angles[direction], 4, 'Z')
    for part in parts:
        part.data.transform(turn @ Matrix.Scale(1 / (front - back), 4) @ Matrix.Translation((-(back + front) / 2, 0, 0)))
    return parts


def model(name, materials):
    """The parts of an object, how far it is turned and the room that it fills."""
    import objects_models as models

    if name.startswith('vial'):
        return models.vial(materials, name.split('-')[1], name.endswith('full')), 0, VIAL_ROOM
    kind, *state, which = name.split('-') if name != 'station' else (name, None)
    if kind == 'marker':
        return (models.marker_outbreaks if which == 'outbreaks' else models.marker_rate)(materials), 0, MARKER_ROOMS[which]
    if kind == 'station':
        return models.station(materials), 0.16, PLAYER_ROOM
    if kind == 'pawn':
        return models.pawn(materials, int(which)), 0, PLAYER_ROOM
    if kind in VEHICLES:
        return turned(models.VEHICLES[kind](materials), int(which)), 0, None
    end = ' cured' if state else ''
    if which == 'ground':
        return models.ground(materials, kind, 6, end), 0, GROUND_ROOM
    return models.FEVERS[kind](materials, 11 + int(which) * 7, end), TURNS[kind][int(which)], PIECE_ROOM


def is_soot(part):
    return part.name.split('.')[0] == 'soot'


def seen_box(parts, turn, scale):
    """Where the object lies in the picture: left, top, right and bottom in units of the board."""
    points = np.concatenate([[tuple(vertex.co) for vertex in part.data.vertices] for part in parts if not is_soot(part)])
    x, y, z = (points[points[:, 2] * scale[2] > -0.002] * scale).T
    across = x * math.cos(turn) - y * math.sin(turn)
    down = -(z * math.cos(LEAN) + (x * math.sin(turn) + y * math.cos(turn)) * math.sin(LEAN))
    return [float(value * 100) for value in (across.min(), down.min(), across.max(), down.max())]


def scale_to_fill(name, parts, turn, room):
    if name.startswith(VEHICLES):
        # Drawn out like the board, so that it is as long in each direction. Its height is not.
        across = VEHICLE_LENGTH / 100
        return across, across * STRETCH, across
    left, top, right, bottom = seen_box(parts, turn, (1, 1, 1))
    if not name.endswith('ground') and not name.startswith('marker'):
        return (min(room[0] / (right - left), room[1] / (bottom - top)),) * 3
    # The ground and the markers are drawn out like the board, so its depth is found by trying.
    across = deep = room[0] / (right - left)
    for _ in range(30):
        _, top, _, bottom = seen_box(parts, turn, (across, deep, min(across, deep)))
        deep *= room[1] / (bottom - top)
    return across, deep, min(across, deep)


def set_up(models):
    """The board, the lamp to the top left, the sky and the eye."""
    from mathutils import Vector

    scene = bpy.context.scene

    def put(name, data):
        thing = bpy.data.objects.new(name, data)
        scene.collection.objects.link(thing)
        return thing

    board = models.material('board', (0.012, 0.034, 0.040, 1), 0.8, Specular_IOR_Level=0.15)
    corners = [(-12, -12, 0), (12, -12, 0), (12, 12, 0), (-12, 12, 0)]
    table = models.add('table', models.raw(corners, [(0, 1, 2, 3)]), [board])
    scene.collection.objects.link(table)

    light = bpy.data.lights.new('lamp', 'SPOT')
    light.energy, light.color = 10500 * STRETCH, (1.0, 0.80, 0.56)
    light.spot_size, light.spot_blend, light.shadow_soft_size = math.radians(84), 1, 0.7
    lamp = put('lamp', light)
    lamp.location = (-9.0, 3.0 * STRETCH, 10.0)
    lamp.rotation_euler = (Vector((0.6, -0.1, 0)) - lamp.location).to_track_quat('-Z', 'Y').to_euler()

    scene.world = bpy.data.worlds.new('sky')
    scene.world.use_nodes = True
    tree = scene.world.node_tree
    tree.nodes.clear()
    place, split, ramp, sky, out = (
        tree.nodes.new(f'ShaderNode{kind}') for kind in ('TexCoord', 'SeparateXYZ', 'ValToRGB', 'Background', 'OutputWorld')
    )
    tree.links.new(place.outputs['Generated'], split.inputs[0])
    tree.links.new(split.outputs['Z'], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], sky.inputs['Color'])
    tree.links.new(sky.outputs[0], out.inputs['Surface'])
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.05, 0.05, 0.07, 1), (0.42, 0.50, 0.66, 1)
    sky.inputs['Strength'].default_value = 0.42

    left, top, right, bottom = VIEW
    lens = bpy.data.cameras.new('eye')
    lens.type, lens.ortho_scale, lens.clip_end = 'ORTHO', max(right - left, bottom - top) / 100, 100
    back = Vector((0, -math.cos(LEAN), math.sin(LEAN)))
    scene.camera = put('eye', lens)
    scene.camera.location = Vector(((left + right) / 200, -(top + bottom) / 200 * STRETCH, 0)) + back * 30
    scene.camera.rotation_euler = back.to_track_quat('Z', 'Y').to_euler()

    scene.render.engine = 'CYCLES'
    cycles = bpy.context.preferences.addons['cycles'].preferences
    cycles.compute_device_type = 'METAL'
    cycles.get_devices()
    for device in cycles.devices:
        device.use = True
    scene.cycles.device, scene.cycles.samples, scene.cycles.seed = 'GPU', SAMPLES, 3
    scene.cycles.max_bounces, scene.cycles.transmission_bounces, scene.cycles.transparent_max_bounces = 10, 8, 8
    scene.cycles.sample_clamp_indirect = 4
    # Blender lists glowing surfaces as lamps in an order that varies, and the graphics card does not smooth the grain
    # in the same way each time. Without the two, a second run gives nearly the same pixels.
    scene.cycles.use_light_tree = False
    for material in bpy.data.materials:
        material.cycles.emission_sampling = 'NONE'
    scene.cycles.use_denoising, scene.cycles.denoiser, scene.cycles.denoising_use_gpu = True, 'OPENIMAGEDENOISE', False
    scene.render.use_persistent_data = True
    scene.render.resolution_x, scene.render.resolution_y = (right - left) * DENSITY, (bottom - top) * DENSITY
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    return table, board


def render(work):
    from mathutils import Matrix

    import objects_models as models

    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = models.materials()
    plain = models.material('plain', (0.25, 0.25, 0.25, 1), 1, Specular_IOR_Level=0)
    table, board = set_up(models)
    # The vials stand on the dark blue of their place, and that shows through the glass.
    under_glass = models.material('under glass', models.lin('#0c1c42'), 0.8, Specular_IOR_Level=0.15)
    scene = bpy.context.scene

    def shoot(target, file_format, mode, depth):
        settings = scene.render.image_settings
        settings.file_format, settings.color_mode, settings.color_depth = file_format, mode, depth
        scene.render.filepath = str(target)
        bpy.ops.render.render(write_still=True)

    def light_on_the_board():
        """How much light a plain board gets, as numbers and not as a picture."""
        table.data.materials[0] = plain
        table.is_holdout = scene.render.film_transparent = False
        shoot(work / 'light.exr', 'OPEN_EXR', 'RGB', '32')
        picture = bpy.data.images.load(scene.render.filepath)
        values = np.empty(len(picture.pixels), np.float32)
        picture.pixels.foreach_get(values)
        values = values.reshape(picture.size[1], picture.size[0], -1)[::-1, :, :3]
        bpy.data.images.remove(picture)
        return values @ np.array([0.2126, 0.7152, 0.0722], np.float32)

    empty, boxes = light_on_the_board(), {}
    for name in NAMES:
        parts, turn, room = model(name, materials)
        scale = scale_to_fill(name, parts, turn, room)
        boxes[name] = seen_box(parts, turn, scale)
        for part in parts:
            scene.collection.objects.link(part)
            part.matrix_world = Matrix.Rotation(turn, 4, 'Z') @ Matrix.Diagonal((*scale, 1))
            part.visible_camera = not is_soot(part)
        # The board is there for polish and glass to show, and cuts off what is under it.
        table.data.materials[0] = under_glass if name.startswith('vial') else board
        table.is_holdout = scene.render.film_transparent = True
        shoot(work / f'{name}.png', 'PNG', 'RGBA', '8')
        # Soot darkens the board, so it belongs to the shadow.
        for part in parts:
            part.visible_camera = is_soot(part)
        np.save(work / f'{name}.npy', np.clip(1 - light_on_the_board() / np.maximum(empty, 1e-6), 0, 1))
        for part in parts:
            bpy.data.objects.remove(part)
    (work / 'boxes.json').write_text(json.dumps(boxes))


# --- The sheet ----------------------------------------------------------------------------

WIDTH = 1440
MARGIN = 2  # clear pixels round each cell
# Pixels of the sheet for each unit. The largest piece gets a cell of about 160 pixels. Shadows are soft and need fewer.
# A vehicle is never drawn larger than one pixel to a unit, so 2 is enough for a screen with two pixels to a point.
SHARP, SHARP_GROUND, SHARP_VEHICLE, SHARP_SHADOW = 2.45, 2.0, 2.0, 1.0
GRAIN = 0.05  # what darkens less than this is grain, and no shadow
SQUARE, LEAST_SHADOW = 2, 0.03  # units, and how dark a square of the shadow must be to be in its cell
MOST_OFF = 0.15  # how much of a cell may differ from its render, by the loss of the packing
# How much more light a fever gets than it had in the render, to stand out from the map. More than this would be seen.
LIFTS = {'glass-cured': 1.07, 'static-cured': 1.15}


def stop(problems):
    if problems:
        sys.exit('STOP:\n  ' + '\n  '.join(problems))


def linear(values):
    return np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)


def encoded(values):
    return np.where(values <= 0.0031308, values * 12.92, 1.055 * np.maximum(values, 0) ** (1 / 2.4) - 0.055)


def seen(rows, columns, size):
    """The box round all rows and columns that show something, each so many units wide: left, top, right and bottom."""
    down, across = np.flatnonzero(rows), np.flatnonzero(columns)
    if not len(down) or not len(across):
        return None
    edges = across[0], down[0], across[-1] + 1, down[-1] + 1
    return [float(edge * size + VIEW[index % 2]) for index, edge in enumerate(edges)]


def object_box(cover):
    """A row or a column of the render counts when all of it covers at least three quarters of a pixel."""
    return seen(cover.sum(1) > 0.75, cover.sum(0) > 0.75, 1 / DENSITY)


def shadow_box(shadow):
    """In whole squares of the board, each by its mean. A stray pixel is no shadow, and a soft edge differs a little from
    run to run. The limit lies where no square comes near it, so two runs give the same box."""
    squares = means(shadow, SQUARE) > LEAST_SHADOW
    return seen(squares.any(1), squares.any(0), SQUARE)


def means(picture, size):
    """The mean of each square of so many units of a render."""
    side = size * DENSITY
    height, width = picture.shape[:2]
    return picture.reshape(height // side, side, width // side, side, -1).mean((1, 3)).squeeze()


def cut(picture, box, sharp):
    """The part of a render inside the box, scaled to whole pixels with a margin, and what that covers of the board."""
    left, top, right, bottom = box
    size = [round(length * sharp) + 2 * MARGIN for length in (right - left, bottom - top)]
    start = left - MARGIN / sharp, top - MARGIN / sharp
    covers = [*start, start[0] + size[0] / sharp, start[1] + size[1] / sharp]
    source = [(edge - VIEW[index % 2]) * DENSITY for index, edge in enumerate(covers)]
    # The colours are averaged by how much they cover, so that no dark edge comes along.
    layers = np.dstack([picture[..., :3] * picture[..., 3:], picture[..., 3]]).astype(np.float32)
    small = [np.asarray(Image.fromarray(layers[..., i]).resize(size, Image.Resampling.LANCZOS, box=source)) for i in range(4)]
    cell = np.clip(np.dstack(small), 0, 1)
    cell[..., :3] = np.clip(cell[..., :3] / np.maximum(cell[..., 3:], 1e-4), 0, 1)
    return cell, covers


def cells_of(work):
    """All cells by the name of the object and its part, what each covers, the box of each body, and each render in small to
    compare with."""
    boxes, cells, bodies, renders, problems = json.loads((work / 'boxes.json').read_text()), {}, {}, {}, []
    for name in NAMES:
        picture = np.asarray(Image.open(work / f'{name}.png').convert('RGBA')) / 255
        lift = LIFTS.get(name.rpartition('-')[0], 1) if not name.endswith('ground') else 1
        picture[..., :3] = encoded(np.clip(linear(picture[..., :3]) * lift, 0, 1))
        shadow = np.clip((np.load(work / f'{name}.npy') - GRAIN) / (1 - GRAIN), 0, 1)
        drawn, area = object_box(picture[..., 3]), shadow_box(shadow)
        if not drawn or not area:
            problems.append(f'{name}: the render of the {"shadow" if drawn else "object"} is empty')
            continue
        # The model is as large as its points say. Only a drop or the tip of a thorn is too thin to be seen.
        left, top, right, bottom = boxes[name]
        if max(drawn[0] - left, drawn[1] - top, right - drawn[2], bottom - drawn[3]) > 4:
            problems.append(f'{name}: a part of the model is not in the render')
        if any(abs(edge - limit) < SQUARE for edge, limit in zip(area, VIEW)):
            problems.append(f'{name}: the shadow reaches the edge of the render')
        bodies[name] = [*map(min, boxes[name][:2], drawn[:2]), *map(max, boxes[name][2:], drawn[2:])]
        dark = np.dstack([np.zeros((*shadow.shape, 3)), shadow])
        sharp_object = SHARP_GROUND if name.endswith('ground') else SHARP_VEHICLE if name.startswith(VEHICLES) else SHARP
        for part, whole, box, sharp in (
            ('object', picture, bodies[name], sharp_object),
            ('shadow', dark, area, SHARP_SHADOW),
        ):
            cells[name, part] = cut(whole, box, sharp)
            renders[name, part] = means(np.dstack([whole[..., :3] * whole[..., 3:], whole[..., 3]]), 1)
    stop(problems)
    return cells, bodies, renders


def pack(cells):
    """The highest first, from left to right in rows. Gives the place of each cell, and the height of the sheet."""
    places, x, y, row = {}, 0, 0, 0
    for key, (cell, _) in sorted(cells.items(), key=lambda item: (-item[1][0].shape[0], item[0])):
        height, width = cell.shape[:2]
        if x + width > WIDTH:
            x, y, row = 0, y + row, 0
        places[key] = [x, y, width, height]
        x, row = x + width, max(row, height)
    return places, y + row + (y + row) % 2


def with_colour_round(sheet):
    """The colour of each object goes on into what is clear, so that packing the file leaves no seam at its edge."""
    is_known = sheet[..., 3] > 0.02
    colours = sheet[..., :3] * is_known[..., None]
    for _ in range(10):
        total, count = np.zeros_like(colours), np.zeros(is_known.shape)
        for step in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            total += np.roll(colours, step, (0, 1))
            count += np.roll(is_known, step, (0, 1))
        is_new = ~is_known & (count > 0)
        colours[is_new] = total[is_new] / count[is_new][:, None]
        is_known |= is_new
    return np.dstack([colours, sheet[..., 3]])


def part_of(sheet, place):
    x, y, width, height = place
    return sheet[y : y + height, x : x + width]


def encode(sheet, kind):
    """The file at the highest quality that fits its limit."""
    options = {'avif': {'speed': 2}, 'webp': {'method': 6, 'alpha_quality': 80}}[kind]

    def at(quality):
        Image.fromarray(sheet).save(file := io.BytesIO(), kind, quality=quality, **options)
        return file.getvalue()

    # Below 50 the thin parts smear.
    low, high, content = 50, 100, at(50)
    if len(content) > LIMITS[kind]:
        stop([f'objects.{kind} has {len(content):,} bytes at quality {low}, limit {LIMITS[kind]:,}'])
    while high - low > 1:
        middle = (low + high) // 2
        if len(trial := at(middle)) <= LIMITS[kind]:
            low, content = middle, trial
        else:
            high = middle
    print(f'objects.{kind}: quality {low}, {len(content):,} of {LIMITS[kind]:,} bytes')
    return content


def file_problems(kind, content, size, objects, renders):
    """Decodes the file again and looks at every cell, and at the place that objects.json gives it."""
    file = f'objects.{kind}'
    picture = Image.open(io.BytesIO(content))
    if kept := {'exif', 'xmp', 'icc_profile'} & {key for key, value in picture.info.items() if value}:
        yield f'{file} has metadata: {", ".join(sorted(kept))}'
    if picture.size != size:
        yield f'{file} decodes to another size'
        return
    decoded = np.asarray(picture.convert('RGBA')) / 255
    used = np.zeros(decoded.shape[:2], int)
    reach = max(map(abs, VIEW))
    left, top, right, bottom = (edge + reach for edge in VIEW)
    for (name, part), render in renders.items():
        entry = objects[name]['shadow'] if part == 'shadow' else objects[name]
        part_of(used, entry['cell'])[:] += 1
        cover = part_of(decoded, entry['cell'])[..., 3]
        if max(cover[0].max(), cover[-1].max(), cover[:, 0].max(), cover[:, -1].max()) > 0.14:
            yield f'{file}: the {part} of {name} is cut off'
        # As the page puts it on the board, against the render with the same name.
        off = np.abs(drawn_at(decoded, entry, 1, reach)[top:bottom, left:right] - render).sum() / render.sum()
        if off > MOST_OFF:
            yield f'{file}: the {part} of {name} is not what was rendered, or not in its place: {off:.0%} differs'
    if used.max() > 1:
        yield f'{file}: cells lie on each other'


# --- How the objects stand out ------------------------------------------------------------

# How large a piece is beside its largest, where there are three of it and the ground is broken, at each scale of the board:
# 1366 px wide, and on a phone. There a single piece stands for all three.
MAPS = {0.65: 0.73, 0.3125: 1.0}
# How large a vehicle is on each of the two: 40 and 28 px, whatever the scale.
VEHICLE_SCALES = {0.65: 1.0, 0.3125: 0.7}


def constant(file, pattern):
    """A number from the code of the page, as in map.py."""
    found = re.search(pattern, (PAGE / file).read_text())
    if not found:
        sys.exit(f'STOP: {pattern} is not in {file} any more. Read it here in the same way.')
    return float(found[1])


def side(name, index):
    """The left, top, right or bottom of a place in a city, in units from its middle."""
    return constant('lib/city-picture.ts', rf'{name}\[{r"[^,]+, " * index}(-?\d+)')


# Where the picture of the board begins, in the units of map.json.
LEFT = int(constant('lib/map-view.ts', r'BOARD: BoardPart = [^}]*left: (-?\d+)'))
CLOSE_SCALE = constant('lib/map-view.ts', r'CLOSE_SCALE = ([\d.]+)')
DISC = constant('lib/city-picture.ts', r'DISC = (\d+)')
# The least radius of the disc in pixels, how wide its line is in the far and the close view, and how that grows with the scale.
LEAST_RADIUS = constant('components/world-map.tsx', r'Math\.max\(DISC \* scale, ([\d.]+)\)')
FAR_LINE = constant('components/world-map.tsx', r'edge = scale < CLOSE_SCALE \? ([\d.]+)')
CLOSE_LINE = constant('components/world-map.tsx', r'edge = scale < CLOSE_SCALE \? [\d.]+ : ([\d.]+) \*')
LINE_GROWTH = constant('components/world-map.tsx', r'edge = [^;]*Math\.max\(1, ([\d.]+) \* scale\)')
# How many of these lines the light circle, the dark one and the colour reach past the radius.
LIGHT_LINE = constant('components/world-map.tsx', r'r=\{radius \+ ([\d.]+) \* edge\}\s+className="fill-board-line')
DARK_LINE = constant('components/world-map.tsx', r'r=\{radius \+ ([\d.]+) \* edge\}\s+className="fill-\(--color-print\)')
COLOUR_INSIDE = constant('components/world-map.tsx', r'r=\{radius - ([\d.]+) \* edge\}\s+fill=')
# Where a piece that is alone has its lower middle, and what stands beside the disc in the far and the close view.
PIECE = r'SINGLES: Sides\[\]\[\] = \[\s*\['
PIECE_FOOT = ((side(PIECE, 0) + side(PIECE, 2)) / 2, side(PIECE, 3))
FAR_INNER = constant('lib/city-picture.ts', r'inner = scale < CLOSE_SCALE \? ([\d.]+)')
CLOSE_INNER = constant('lib/city-picture.ts', r'inner = scale < CLOSE_SCALE \? [\d.]+ : ([\d.]+)')
# How far over its place the page writes the number of a marker, and what the largest number covers round that: half its width
# and half its height, in units.
RISE = constant('components/board-places.tsx', r'RISE = ([\d.]+)')
NUMBER, LEAST_NUMBER = (6, 8), 4.5
GOAL, GOAL_IN_THE_SHADE = 3.0, 2.62
# Some cannot reach the goal without another look, as SOURCES.md tells. None may have less than this to the map.
LEAST = 1.75


def luminance(colours):
    return linear(colours) @ np.array([0.2126, 0.7152, 0.0722])


def contrast(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def drawn_at(sheet, entry, scale, reach):
    """A part of the sheet as the page draws it, in a square that reaches so many pixels from where the object stands.
    The colours are multiplied by how much they cover."""
    cell = part_of(sheet, entry['cell'])
    layers = np.dstack([cell[..., :3] * cell[..., 3:], cell[..., 3]]).astype(np.float32)
    left, top, right, bottom = entry['covers']
    dense = np.array([cell.shape[1] / (right - left), cell.shape[0] / (bottom - top)])
    pad = math.ceil(reach / scale * dense.max()) + max(cell.shape)
    foot, half = pad - np.array([left, top]) * dense, reach / scale * dense
    box = (*(foot - half), *(foot + half))
    size = (2 * reach, 2 * reach)
    return np.dstack(
        [np.asarray(Image.fromarray(np.pad(layers[..., i], pad)).resize(size, Image.Resampling.BILINEAR, box=box)) for i in range(4)]
    )


def outline(cover):
    """The outermost pixels of an object, and those that lie just outside it."""
    is_in = cover >= 0.5

    def near(mask):
        padded = np.pad(mask, 1)
        return padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]

    return is_in & near(~is_in), ~is_in & near(is_in)


def css_colour(token):
    css = (ROOT / 'resources/css/app.css').read_text()
    block = re.search(r'\n    \.four-fevers \{(.*?)\n    \}', css, re.S)[1]
    return np.array([*bytes.fromhex(re.search(rf'--color-{token}: #(\w{{6}});', block)[1])]) / 255


def veil(token):
    """What lies over the map and lets some of it through: a colour and how much it covers."""
    css = (ROOT / 'resources/css/app.css').read_text()
    *colour, opacity = re.search(rf'--color-{token}: rgb\((\d+) (\d+) (\d+) / ([\d.]+)\);', css).groups()
    return np.array(colour, float) / 255, float(opacity)


def drawn_board():
    return np.asarray(Image.open(GAME / 'map-large.webp').convert('RGB')) / 255


def extremes(pixels):
    light = luminance(pixels)
    return [pixels[light.argmin()], np.median(pixels, axis=0), pixels[light.argmax()]]


def map_colours():
    """The darkest, the middle and the lightest pixel of the board within 34 units of a city."""
    drawing = drawn_board()
    down, across = np.mgrid[: drawing.shape[0], : drawing.shape[1]] / 2
    is_near = np.zeros(down.shape, bool)
    for city in json.loads((GAME / 'map.json').read_text())['cities']:
        is_near |= (across + LEFT - city['x']) ** 2 + (down - city['y']) ** 2 < 34**2
    return extremes(drawing[is_near])


def place_colours(name):
    """What a marker or a vial stands on: its printed place, over the darkest, the middle and the lightest pixel of the board
    there, and the places that have a colour of their own."""
    kind, _, which = name.partition('-')
    place = 'fevers' if kind == 'vial' else which
    left, top, width, height = (
        int(constant('lib/board-places.ts', rf'\b{place}: {{[^}}]*\b{length}: (-?\d+)')) for length in ('x', 'y', 'width', 'height')
    )
    drawing = drawn_board()[2 * top : 2 * (top + height), 2 * (left - LEFT) : 2 * (left - LEFT + width)]
    colour, opacity = veil('place')
    grounds = [pixel * (1 - opacity) + colour * opacity for pixel in extremes(drawing.reshape(-1, 3))]
    if which == 'outbreaks':
        grounds.append(css_colour('loss'))
    if which == 'rate':
        # The page mixes them in another colour space, which gives nearly the same.
        part = constant('components/board-places.tsx', r'var\(--color-print-infection\)_(\d+)%,var\(--color-print\)') / 100
        grounds.append(css_colour('print-infection') * part + css_colour('print') * (1 - part))
    return grounds


def player_foot(scale):
    """The lower middle of what stands to the right of a disc."""
    inner = FAR_INNER if scale < CLOSE_SCALE else CLOSE_INNER
    return (inner + side('right: ', 2)) / 2, side('right: ', 3)


def with_disc(colour, fever, foot, scale, reach):
    """The board in this colour with the disc of a city, as Disc in world-map.tsx, round where an object stands."""
    down, across = np.mgrid[: 2 * reach, : 2 * reach] + 0.5 - reach
    away = np.hypot(across + foot[0] * scale, down + foot[1] * scale)
    ground = np.ones((2 * reach, 2 * reach, 3)) * colour
    radius = max(DISC * scale, LEAST_RADIUS)
    edge = FAR_LINE if scale < CLOSE_SCALE else CLOSE_LINE * max(1, LINE_GROWTH * scale)
    for reaches, token in (
        (radius + LIGHT_LINE * edge, 'board-line'),
        (radius + DARK_LINE * edge, 'print'),
        (radius - COLOUR_INSIDE * edge, f'fever-{fever}'),
    ):
        ground[away < reaches] = css_colour(token)
    return ground


def with_edge(ground, cover):
    """The ground with the dark edge that the page draws round an object: a pixel wide, as ObjectEdge in world-map.tsx."""
    padded = np.pad(cover, 1)
    near = np.max([np.roll(padded, (down, across), (0, 1))[1:-1, 1:-1] for down in (-1, 0, 1) for across in (-1, 0, 1)], axis=0)[..., None]
    return css_colour('print') * near + ground * (1 - near)


def outline_contrast(piece, ground, down):
    """The mean light of the outline against that of its edge and the ground beside it, plain and with the lamp down, and how much of the
    outline reaches the goal by itself. One side of a solid thing is lit and the other is not, so no single pixel counts."""
    edge, beside = outline(piece[..., 3])
    # A pixel on the outline is partly empty. What is measured is the object's own colour.
    own = piece[edge][:, :3] / piece[edge][:, 3:]
    around = with_edge(ground, piece[..., 3])[beside]
    lights = luminance(own)
    low, high = luminance(around).mean(), lights.mean()
    share = np.mean([contrast(light, low) >= GOAL for light in lights])
    colour, opacity = down
    shaded = [luminance(part * (1 - opacity) + colour * opacity).mean() for part in (own, around)]
    return contrast(high, low), contrast(*shaded), share


def contrasts(sheet, objects):
    """For each object, the lowest on the map and on its own broken ground, or in its place on the board."""
    colours, down = map_colours(), veil('shade-down')
    for name in NAMES:
        if name.startswith(('marker', 'vial')):
            # A board that is too small for its places does not show them, so there is no far view.
            scale = max(MAPS)
            piece = drawn_at(sheet, objects[name], scale, math.ceil(scale * 110))
            found = [outline_contrast(piece, np.ones(piece[..., :3].shape) * colour, down) for colour in place_colours(name)]
            yield name, scale, 'place', *(min(values) for values in zip(*found))
            continue
        for scale, crowded in MAPS.items():
            reach = math.ceil(scale * 110)
            is_vehicle = name.startswith(VEHICLES)
            piece = drawn_at(sheet, objects[name], VEHICLE_SCALES[scale] if is_vehicle else scale, reach)
            across, low = PIECE_FOOT if name.split('-')[0] in FEVERS else player_foot(scale)
            # From the middle of the city to the point where the object stands.
            foot = (0, 0) if is_vehicle else (across, low - objects[name]['body'][3])
            grounds = [ground for colour in colours for ground in (colour, *(with_disc(colour, fever, foot, scale, reach) for fever in FEVERS))]
            found = [outline_contrast(piece, ground, down) for ground in grounds]
            yield name, scale, 'map', *(min(values) for values in zip(*found))
            fever, _, body = name.rpartition('-')
            if f'{fever}-ground' in objects and body != 'ground':
                under = objects[f'{fever}-ground']
                ground = css_colour('land') * np.ones((2 * reach, 2 * reach, 3))
                for entry in (under['shadow'], under):
                    layer = drawn_at(sheet, entry, scale, reach)
                    ground = layer[..., :3] + ground * (1 - layer[..., 3:])
                yield name, scale, 'ground', *outline_contrast(drawn_at(sheet, objects[name], scale * crowded, reach), ground, down)


def number_contrasts(sheet, objects):
    """The darkest and the lightest pixel of the top of each marker, where its number stands, against the number."""
    number = luminance(css_colour('print'))
    for name in NAMES:
        if name.startswith('marker'):
            cell, (left, top, right, _) = part_of(sheet, objects[name]['cell']), objects[name]['covers']
            unit = cell.shape[1] / (right - left)
            x, y = -left * unit, (-RISE - top) * unit
            across, up = (reach * unit for reach in NUMBER)
            under = cell[round(y - up) : round(y + up), round(x - across) : round(x + across), :3]
            yield name, *(contrast(light, number) for light in (luminance(under).min(), luminance(under).max()))


def report_contrasts(sheet, objects):
    problems = []
    print(f'Contrast of the outline to its edge, plain (goal {GOAL}) and with the lamp down (goal {GOAL_IN_THE_SHADE}), and how much reaches {GOAL}')
    for name, scale, place, plain, dim, share in contrasts(sheet, objects):
        missed = ' '.join(word for word, is_low in (('plain', plain < GOAL), ('down', dim < GOAL_IN_THE_SHADE)) if is_low)
        print(f'  {name:16} {place:6} at {scale}: {plain:5.2f} {dim:5.2f} {share:5.0%}  {missed and "below the goal: " + missed}')
        # Broken ground is no sign of its own: the three pieces, or their number, say that there are three.
        if plain < LEAST and place != 'ground' and not name.endswith('ground'):
            problems.append(f'{name} has {plain:.2f}:1 to the {place} at {scale}, and may not have less than {LEAST}')
    for name, dark, light in number_contrasts(sheet, objects):
        print(f'  {name:16} number: {dark:.2f} on the darkest pixel under it, {light:.2f} on the lightest')
        if min(dark, light) < LEAST_NUMBER:
            problems.append(f'the number on {name} has {min(dark, light):.2f}:1, and may not have less than {LEAST_NUMBER}')
    stop(problems)


# --- All of it ----------------------------------------------------------------------------


def as_json(value, depth=1):
    """As the formatter of the project writes it: objects on lines of their own, and lists on one."""
    if not isinstance(value, dict):
        return json.dumps(value)
    inside = ',\n'.join(f'{"    " * depth}"{key}": {as_json(part, depth + 1)}' for key, part in value.items())
    return f'{{\n{inside}\n{"    " * (depth - 1)}}}'


def rounded(lengths):
    return [int(length) if length == int(length) else length for length in (round(length, 2) for length in lengths)]


def on_board(sheet, objects):
    """Every object with its shadow, twice as large as at scale 1."""
    columns, reach = 8, 160
    rows = math.ceil(len(NAMES) / columns)
    picture = np.ones((rows * 2 * reach, columns * 2 * reach, 3)) * css_colour('land')
    for index, name in enumerate(NAMES):
        tile = part_of(picture, [index % columns * 2 * reach, index // columns * 2 * reach, 2 * reach, 2 * reach])
        for entry in (objects[name]['shadow'], objects[name]):
            layer = drawn_at(sheet, entry, 2, reach)
            tile[:] = layer[..., :3] + tile * (1 - layer[..., 3:])
    return Image.fromarray((np.clip(picture, 0, 1) * 255).round().astype(np.uint8))


def main():
    if len(sys.argv) != 2:
        sys.exit('STOP: give one folder for the pictures, or --contrast')
    if sys.argv[1].startswith('-') and sys.argv[1] != '--contrast':
        sys.exit(f'STOP: {sys.argv[1]} is not known. Give one folder for the pictures, or --contrast')
    if sys.argv[1] == '--contrast':
        for kind in LIMITS:
            print(f'objects.{kind}')
            sheet = np.asarray(Image.open(GAME / f'objects.{kind}').convert('RGBA')) / 255
            report_contrasts(sheet, json.loads((GAME / 'objects.json').read_text())['objects'])
        return
    if not BLENDER.is_file():
        sys.exit(f'STOP: {BLENDER} is missing')
    folder = Path(sys.argv[1]).resolve()
    folder.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as work:
        command = [
            BLENDER,
            '--background',
            '--factory-startup',
            '--python-exit-code',
            '1',
            '--python',
            Path(__file__).resolve(),
            '--',
            work,
        ]
        done = subprocess.run([*map(str, command)], capture_output=True, text=True, timeout=7200)
        if done.returncode or not Path(work, 'boxes.json').is_file():
            sys.exit(f'STOP: Blender failed\n{done.stdout[-2000:]}{done.stderr[-2000:]}')
        cells, bodies, renders = cells_of(Path(work))

    places, height = pack(cells)
    sheet = np.zeros((height, WIDTH, 4))
    for key, place in places.items():
        part_of(sheet, place)[:] = cells[key][0]
    sheet = (with_colour_round(sheet) * 255).round().astype(np.uint8)
    objects = {
        name: {
            'cell': places[name, 'object'],
            'covers': rounded(cells[name, 'object'][1]),
            'body': rounded(bodies[name]),
            'shadow': {'cell': places[name, 'shadow'], 'covers': rounded(cells[name, 'shadow'][1])},
        }
        for name in NAMES
    }
    Image.fromarray(sheet).save(folder / 'objects.png')
    on_board(sheet / 255, objects).save(folder / 'large.png')

    files = {kind: encode(sheet, kind) for kind in LIMITS}
    stop([problem for kind, content in files.items() for problem in file_problems(kind, content, (WIDTH, height), objects, renders)])
    report_contrasts(sheet / 255, objects)

    for kind, content in files.items():
        (GAME / f'objects.{kind}').write_bytes(content)
    (GAME / 'objects.json').write_text(as_json({'width': WIDTH, 'height': height, 'objects': objects}) + '\n')
    print(f'{len(places)} cells of {len(NAMES)} objects on {WIDTH} x {height} px pass. The pictures are in {folder}')


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        render(Path(sys.argv[-1]))
    else:
        main()
