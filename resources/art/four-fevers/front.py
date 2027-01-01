"""The picture of the front page of Four Fevers (T73): the open box on dark, worn wood, with part of the board and its pieces.

Run from anywhere, on a Mac with Blender 5.2.3 and Google Chrome in /Applications, and numpy and Pillow for python3:

    python3 -I resources/art/four-fevers/front.py <mode> <folder for the pictures>

    check    no render: whether the objects are in their room in the picture, and nothing lies where the text goes
    try      half size: try-wide.png, 1280 x 720, and try-tall.png, 540 x 960
    final    full size: wide.png, 2560 x 1440, and tall.png, 1080 x 1920

Name wide or tall after the folder to make only that one. Chrome first prints the board: map-large.webp with the routes and
the cities over it, as world-map.tsx draws them and without names. Then the script starts Blender on itself. Each mode checks
that the box and the pieces are in their room, and a render is measured too: text has to be readable on the brightest pixel
where it goes. It stops with an error when a limit is not met.

A square lid.webp beside this script, when there is one, is the drawing on the lid.

The models come from objects_models.py. The wood, the lamp and the colours come from ../landing/scene.py, which also says
where the three files of the wood in ../landing/work come from. Lengths are in metres, for a game as small as the set of that
picture. Places are (right, away) as the camera sees them, from the middle of the objects, and turns are anticlockwise.
"""

import itertools
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent

# Python -I does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path[:0] = [str(HERE), str(HERE.parent / 'landing')]

import objects

try:
    import bpy
except ImportError:
    import board as landing
    import map as world

STILLS = {'wide': (2560, 1440), 'tall': (1080, 1920)}
# File, share of the full size, samples, and the seconds that Blender may take.
MODES = {'check': (None, 1, 0, 300), 'try': ('try-{}.png', 0.5, 128, 600), 'final': ('{}.png', 1, 1024, 7200)}
# Others work on the same computer.
THREADS = 5

# --- The print of the board ---------------------------------------------------------------

# The fever of each region in this match, and the colours of the page.
REGIONS = {'americas': 'ember', 'europe': 'glass', 'africa-and-the-gulf': 'moss', 'asia-and-the-pacific': 'static'}
ROUTE, SEA_DASH = 2.1, '7 4.5'


def printed_board():
    """The board at scale 1, as WorldMap and Disc in world-map.tsx draw it."""
    colour = world.COLOURS
    shapes = dict(re.findall(r"(\w+): '(M[^']+)'", (objects.PAGE / 'components/fever.tsx').read_text()))
    defs, routes, discs = [], [], []
    for fever in objects.FEVERS:
        tone = colour[f'fever-{fever}']
        defs.append(
            f'<radialGradient id="disc-{fever}" cx=".35" cy=".3" r=".9"><stop stop-color="color-mix(in srgb, {tone}, white 34%)"/>'
            f'<stop offset=".55" stop-color="{tone}"/><stop offset="1" stop-color="color-mix(in srgb, {tone}, black 16%)"/></radialGradient>'
            f'<radialGradient id="glow-{fever}"><stop offset=".5" stop-color="{tone}" stop-opacity=".75"/>'
            f'<stop offset="1" stop-color="{tone}" stop-opacity="0"/></radialGradient>'
        )
    for link in world.LINKS:
        dash = f' stroke-dasharray="{SEA_DASH}"' if link['kind'] == 'sea' else ''
        routes += [f'<path d="M{"L".join(f"{x:.1f} {y:.1f}" for x, y in line)}"{dash}/>' for line in world.board_lines(link)]
    radius = objects.DISC
    edge = objects.CLOSE_LINE * max(1, objects.LINE_GROWTH)
    size = 1.24 * radius
    for city in world.CITIES.values():
        fever = REGIONS[city['region']]
        discs.append(
            f'<g transform="translate({city["x"]} {city["y"]})"><circle r="{1.95 * radius}" fill="url(#glow-{fever})"/>'
            f'<circle r="{radius + objects.LIGHT_LINE * edge}" fill="{colour["board-line"]}"/>'
            f'<circle r="{radius + objects.DARK_LINE * edge}" fill="{colour["print"]}"/>'
            f'<circle r="{radius - objects.COLOUR_INSIDE * edge}" fill="url(#disc-{fever})"/>'
            f'<path transform="translate({-size / 2} {-size / 2}) scale({size / 24})" d="{shapes[fever]}" fill="{colour["print"]}"/></g>'
        )
    return world.svg(
        f'<defs>{"".join(defs)}</defs><image {world.WHOLE} href="{world.data_address(objects.GAME / "map-large.webp", "image/webp")}"/>'
        f'<g fill="none" stroke="{colour["print"]}" stroke-width="{ROUTE + 2.6}" opacity=".5">{"".join(routes)}</g>'
        f'<g fill="none" stroke="{colour["board-line"]}" stroke-width="{ROUTE}">{"".join(routes)}</g>{"".join(discs)}'
    )


# --- In Blender ---------------------------------------------------------------------------

# Left, top, right and bottom of what the text needs, as shares of the picture.
TEXT = {'wide': (0, 0, 0.45, 1), 'tall': (0, 0.55, 1, 1)}
# What has to hold the box, the lid and every piece. The page covers the left of the wide picture, and a narrow window crops it.
ROOM = {'wide': (0.52, 0.01, 0.90, 0.99), 'tall': (0.01, 0.01, 0.99, 0.99)}
# Where the player sits: see View in scene.py.
VIEWS = {
    'wide': {'aim': (-0.073, 0.046), 'width': 0.428, 'elevation': 36, 'distance': 0.60, 'edge': -0.40},
    'tall': {'aim': (0.019, -0.094), 'width': 0.210, 'elevation': 37, 'distance': 0.58, 'edge': -0.40},
}
# The lamp of scene.py hangs higher here and less far behind, since it has to reach the front of the lid.
LAMP = {'away': 0.25, 'height': 0.60, 'power': 26, 'cone': 25, 'aim': (0.02, 0.02)}

# One unit of map.json, the middle of the board, its turn and how thick it is.
UNIT, BOARD_AT, BOARD_THICK = 0.000187, (0.041, -0.016, 5), 0.0018
# The box and its lid are square. The lid leans on the near wall of the box, aside to the right.
BOX, BOX_HIGH, BOX_WALL, LID_HIGH, LID_LEAN = 0.090, 0.034, 0.0015, 0.022, 44
BOX_AT = {'wide': (-0.0112, 0.157, 9), 'tall': (-0.022, 0.157, 9)}
LID_ASIDE = {'wide': 0.054, 'tall': 0.063}
# The drawing of the lid, which is square. The lid is plain card while there is none.
LID_PICTURE = HERE / 'lid.webp'
# Name: size, the place in units of map.json, and the turn.
ON_BOARD = {
    'ember-0': (0.025, (213, 308), 20),
    'glass-1': (0.025, (638, 250), 10),
    'moss-1': (0.025, (610, 600), 0),
    'static-1': (0.025, (905, 450), 0),
    'station': (0.026, (750, 400), 10),
    'pawn-0': (0.023, (467, 505), 0),
    'pawn-1': (0.023, (338, 709), 0),
    'pawn-2': (0.023, (845, 655), 0),
    'pawn-3': (0.023, (720, 790), 0),
    'plane': (0.038, (410, 215), 25),
    'boat': (0.038, (490, 800), 160),
}
# The pieces stand closer in the wide picture.
CLOSER = {
    'ember-0': (150, 235),
    'glass-1': (620, 250),
    'moss-1': (545, 600),
    'static-1': (735, 450),
    'station': (235, 445),
    'pawn-0': (455, 430),
    'pawn-2': (705, 625),
    'pawn-3': (635, 845),
    'boat': (455, 805),
}


def stand(name, parts, size=1.0):
    """Puts the parts in the picture as one thing, which can be moved."""
    holder = scene.place_object(name, None)
    for part in parts:
        bpy.context.scene.collection.objects.link(part)
        part.name, part.parent = f'{name} {part.name}', holder
    holder.scale = (size, size, size)
    return holder


def tray(name, wide, high, wall, paint):
    """A square box without its top."""
    half = wide / 2
    walls = [models.box(-half, half, *side, 0, high) for side in ((-half, wall - half), (half - wall, half))]
    walls += [models.box(*side, wall - half, half - wall, 0, high) for side in ((-half, wall - half), (half - wall, half))]
    parts = models.joined([models.box(-half, half, -half, half, 0, wall), *walls])
    return models.bevelled(models.add(name, parts, [paint], False), 0.0003)


def lid_face():
    """Card stock, with the drawing on it when there is one."""
    face = scene.plain_material('card stock', '#e4dfd0', 0.6)
    if LID_PICTURE.is_file():
        drawing = bpy.data.images.load(str(LID_PICTURE))
        if drawing.size[0] != drawing.size[1]:
            sys.exit(f'STOP: {LID_PICTURE} is not square')
        n = scene.Nodes(face)
        stock = tuple(n.shader.inputs['Base Color'].default_value)
        n.surface(Base_Color=n.mix(1.0, n.image(drawing, n.add('ShaderNodeTexCoord', out=2)), stock, 'MULTIPLY'))
    return face


def box_and_lid(still, colour):
    """An open box with a pale tray in it, and the lid that leans on its near wall with its picture side to the player."""
    cover = scene.plain_material('box cover', colour['deck-player'], 0.5)
    liner = tray('tray', BOX - 2 * BOX_WALL - 0.0004, BOX_HIGH - 0.004, 0.001, scene.plain_material('tray', '#d9cfb8', 0.7))
    liner.data.transform(Matrix.Translation((0, 0, BOX_WALL)))
    box = stand('box', [tray('cover', BOX, BOX_HIGH, BOX_WALL, cover), liner])

    half, lean = BOX / 2, math.radians(LID_LEAN)
    face = models.bevelled(models.add('face', models.raw(*models.box(-half, half, -half, half, -0.0004, 0)), [lid_face()], False), 0.0002)
    # The face is turned over with the lid, so the top of the drawing is at the low end of y.
    layer = face.data.uv_layers.new()
    for loop in face.data.loops:
        x, y, _ = face.data.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = (0.5 + x / BOX, 0.5 - y / BOX)
    lid = stand('lid', [tray('cover', BOX, LID_HIGH, BOX_WALL, cover), face])
    # Turned over, on its lower edge, with its open side against the upper edge of the box.
    over = Matrix.Translation((0, half, LID_HIGH)) @ Matrix.Rotation(math.pi, 4, 'X')
    foot = Matrix.Translation((LID_ASIDE[still], -half - BOX_HIGH / math.tan(lean), 0))
    for part in lid.children:
        part.data.transform(foot @ Matrix.Rotation(lean, 4, 'X') @ over)
    for thing in (box, lid):
        scene.put(thing, *BOX_AT[still])
    return box, lid


def card_piles(box, colour):
    """The two decks, in the box."""
    stock = scene.plain_material('card edges', '#e9e4d6', 0.7)
    for name, paint, across, high in (('player', 'back-player', -0.022, 0.024), ('infection', 'back-infection', 0.020, 0.019)):
        back = scene.plain_material(f'{name} back', colour[paint], 0.5)
        for inset, low, thick, top in ((0, 0.0027, high, stock), (0.0022, 0.0027 + high, 0.0001, back)):
            w, d = 0.018 - inset, 0.026 - inset
            pile = scene.slab(f'box {name} cards', -w, -d, w, d, thick, top, stock)
            pile.parent, pile.location = box, (across, 0.010, low)


def model(name, materials):
    if name in models.VEHICLES:
        parts = models.VEHICLES[name](materials)
        low = min(vertex.co.z for part in parts for vertex in part.data.vertices)
        for part in parts:
            part.data.transform(Matrix.Translation((0, 0, -low)))
        return parts
    return objects.model(name, materials)[0]


def lay_out(still, print_file):
    """Puts everything but the table in its place. Gives the things that have to be whole in the picture."""
    colour = dict(re.findall(r'--color-([\w-]+): (#[0-9a-f]{6});', scene.CSS))
    half = (675 * UNIT, 450 * UNIT)
    paper = bpy.data.materials.new('board print')
    n = scene.Nodes(paper)
    drawn = n.image(bpy.data.images.load(str(print_file)), n.add('ShaderNodeTexCoord', out=2))
    n.surface(Base_Color=drawn, Roughness=0.55, Specular_IOR_Level=0.25)
    ground = scene.slab('board', -half[0], -half[1], *half, BOARD_THICK, paper, scene.plain_material('board side', '#8fa3c4', 0.8))
    scene.put(ground, *BOARD_AT)
    box, lid = box_and_lid(still, colour)
    card_piles(box, colour)

    materials, things = models.materials(), [box, lid]
    for name, (size, place, turn) in ON_BOARD.items():
        x, y = CLOSER.get(name, place) if still == 'wide' else place
        things.append(stand(name, model(name, materials), size))
        things[-1].location = ground.matrix_world @ Vector(((x - 600) * UNIT, (450 - y) * UNIT, BOARD_THICK))
        things[-1].rotation_euler.z = scene.CAMERA_TURN + math.radians(turn)
    for material in bpy.data.materials:
        material.cycles.emission_sampling = 'NONE'
    return things


def place_faults(still, eye, things):
    """What is not whole in its room in the picture, and what lies where the text goes."""
    left, top, right, bottom = TEXT[still]
    for thing in things:
        place = scene.place_in_picture(eye, scene.points_of(*(part for part in thing.children if part.type == 'MESH')))
        print(f'  {thing.name} at {[round(share, 3) for share in place]}')
        if not scene.is_within(place, ROOM[still]):
            yield f'{still}: {thing.name} is not within {ROOM[still]}'
    grid = itertools.product(np.linspace(0.002, 0.998, 80), repeat=2)
    seen = {scene.first_seen(eye, left + (right - left) * x, top + (bottom - top) * y) for x, y in grid}
    if seen != {'table'}:
        yield f'{still}: {", ".join(sorted(seen - {"table"}))} where the text goes'


def light_faults(still, path):
    picture = scene.pixels(path)
    height, width, _ = picture.shape
    left, top, right, bottom = TEXT[still]
    area = scene.luminance(picture[int(top * height) : int(bottom * height), int(left * width) : int(right * width)].astype(float))
    least = scene.contrast(scene.luminance(scene.srgb(scene.TEXT_COLOUR)), area.max())
    print(f'  {path.name}: text has {least:.2f}:1 on the brightest pixel under it, and the mean light there is {area.mean():.4f}')
    if least < scene.MIN_TEXT_CONTRAST:
        yield f'{still}: text has {least:.2f}:1, and may not have less than {scene.MIN_TEXT_CONTRAST}'


def render(mode, folder, print_file, stills):
    name, share, samples, _ = MODES[mode]
    scene.INPUTS = {file: source for file, source in scene.INPUTS.items() if scene.WOOD in file}
    scene.check_inputs()
    scene.LAMP = scene.LAMP._replace(**LAMP)
    faults = []
    for still in stills:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        size = [round(side * share) for side in STILLS[still]]
        now, view = bpy.context.scene, scene.View(**VIEWS[still])
        scene.set_up(now, *size, samples)
        now.cycles.use_light_tree = False
        scene.table(view.edge)
        things = lay_out(still, print_file)
        eye = scene.camera(view)
        scene.light(math.radians(view.elevation), [part for thing in things for part in thing.children])
        print(f'PLACES {still}')
        faults += place_faults(still, eye, things)
        if name:
            scene.render(now, folder / name.format(still))
            faults += light_faults(still, folder / name.format(still))
    if faults:
        sys.exit('STOP: ' + '; '.join(faults))


# --- All of it ----------------------------------------------------------------------------


def main():
    mode, folder, *stills = sys.argv[1:] if len(sys.argv) > 2 else ('', '')
    if mode not in MODES or not set(stills) <= set(STILLS):
        sys.exit(f'STOP: give a mode, {", ".join(MODES)}, and a folder. {" or ".join(STILLS)} after it makes only that one')
    folder = Path(folder).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        print_file = Path(work) / 'board.png'
        landing.render(printed_board(), world.SIZE, print_file)
        command = [objects.BLENDER, '--background', '--factory-startup', '--threads', THREADS, '--python-exit-code', 1]
        command += ['--python', Path(__file__).resolve(), '--', mode, folder, print_file, *(stills or STILLS)]
        done = subprocess.run([*map(str, command)], capture_output=True, text=True, timeout=MODES[mode][3])
    told = done.stdout[done.stdout.find('PLACES') :] if 'PLACES' in done.stdout else done.stdout[-3000:]
    print('\n'.join(line for line in told.splitlines() if not line.startswith('Fra:')))
    if done.returncode:
        sys.exit(f'STOP: Blender failed\n{done.stderr[-3000:]}')


if __name__ == '__main__':
    if 'bpy' not in sys.modules:
        main()
    else:
        from mathutils import Matrix, Vector

        import objects_models as models
        import scene

        mode, folder, print_file, *stills = sys.argv[sys.argv.index('--') + 1 :]
        render(mode, Path(folder), Path(print_file), stills)
