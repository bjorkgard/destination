"""Draws the printed map under the routes of Destination Göteborg (T82), encodes it and measures it.

Run from anywhere, on macOS with Google Chrome in /Applications, with avifenc, avifdec, cwebp and dwebp installed,
and numpy and Pillow for Python:

    python3 -I resources/art/destination-goteborg/board.py [folder for map.png and map-with-routes.png]

It writes resources/js/games/destination-goteborg/board-<1275|2550>.<avif|webp>, each at the highest quality that
fits its limit. Every file is decoded again and measured along all routes and under the names of the areas, as it is
and in the shade of a choice. Nothing is moved there unless all four pass. They are then moved one by one, so a run
broken off at that point leaves old and new files mixed, and a new run repairs it.

The picture shows the 1200 x 800 units of the map and 75 more units of land on its right, without routes, stations and
names. The page draws the sign, the table of points and the frame, and the picture leaves their places free. It also
leaves three places free on the right for the cards.

Shores, stations, names, colours and the places of the routes are read from the game's own files, so run it again
when one of them changes.
"""

import base64
import hashlib
import math
import random
import re
import sys
import tempfile
from pathlib import Path
from shutil import move

import numpy as np
from PIL import Image, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUTPUT = ROOT / 'resources/js/games/destination-goteborg'
FONT = HERE.parent / 'landing/work/familjen-grotesk-700.woff2'
FONT_SHA256 = 'e1ebaed103ed999431a836736057a12e8e2d2b1e97d79c751cd1cb75776d5bee'
PAPER_TILE = ROOT / 'public/materials/paper.webp'
INPUTS = (ROOT / 'resources/maps/goteborg.json', ROOT / 'resources/js/lib/land.ts')

# Python -I does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path[:0] = [str(HERE.parent / 'landing'), str(HERE.parent / 'materials')]
import board as landing
from encode import contrast, encode_within, has_metadata
from make import decode

# Width, height and the most bytes of the AVIF. A WebP may have 25% more.
FILES = ((1275, 800, 150_000), (2550, 1600, 350_000))
WIDTH, HEIGHT = 1275, 800
# The part with stations and water. On the right of it is only land.
MAP_WIDTH = 1200
# Of a route and its strip, and of the names.
MIN_CONTRAST, MIN_TEXT_CONTRAST = 3, 4.5
# Another decoder, such as the one of the test, rounds a little differently.
MARGIN = 0.04
# The pixels that a strip is compared with, in units from the line of its route: from its edge in the detail view.
STRIP_EDGE, MEASURED = 7.5, 16
VIEWS = ((False, 'as it is'), (True, 'shaded'))


def board_colours():
    """The colours of the board without its picture, and what lies over it while a player chooses: its colour and how
    much of it. From .goteborg-board in app.css."""
    block = re.search(r'^    \.goteborg-board \{\n(.*?)^    \}$', landing.CSS, re.M | re.S)

    def value(name, form):
        found = re.search(rf'^ +--color-{name}: {form};$', block[1], re.M) if block else None
        if not found:
            sys.exit(f'STOP: --color-{name} under .goteborg-board in app.css is missing or has a new form. Read it here in the same way.')

        return found.groups()

    colours = [value(name, '(#[0-9a-f]{6})')[0] for name in ('land', 'sea', 'strip', 'on-board', 'name-edge', 'copper')]
    *shade, strength = value('shade-down', r'rgb\((\d+) (\d+) (\d+) / (0?\.\d+)\)')

    return *colours, tuple(map(int, shade)), float(strength)


LAND, SEA, STRIP, INK, PALE, COPPER, SHADE, SHADED = board_colours()
# The pens and the thin wash of the drawings.
SEPIA, DARK_SEPIA, WASH = '#6b4a30', '#4a3323', '#a9825a'
# The greys of the masks along the routes: how much is left there of lines and drawings, and of the shadows of the coast.
LINES_LEFT, SHADOWS_LEFT = '#303030', '#808080'

STATIONS, ROUTES = landing.STATIONS, landing.GAME_MAP['routes']
# As STATION_GAP in resources/js/lib/game.ts.
STATION_GAP = 19
# No drawn thing comes closer than this. A little more than the 15 and 22 of the rule, for the wobble of the pen.
ROUTE_SPACE, STATION_SPACE = 18, 23
NAME_SIZE = 16

# --- Calm ground --------------------------------------------------------------


def parallel_shift():
    """How far each of two parallel routes stands to its side, from board-view.ts."""
    view = (ROOT / 'resources/js/games/destination-goteborg/lib/board-view.ts').read_text()
    found = re.search(r'^export const PARALLEL_SHIFT = (\d+(?:\.\d+)?);$', view, re.M)
    if not found:
        sys.exit('STOP: PARALLEL_SHIFT in board-view.ts has a new form. Read it here in the same way.')

    return float(found[1])


PARALLEL_SHIFT = parallel_shift()


def route_line(route):
    """Where the game draws a route, as routeLine in resources/js/lib/game.ts."""
    (x1, y1), (x2, y2) = STATIONS[route['from']], STATIONS[route['to']]
    side = 0 if route['parallel'] is None else -1 if route['id'].endswith('-a') else 1
    dx, dy = (part * side * PARALLEL_SHIFT / math.dist((x1, y1), (x2, y2)) for part in (x2 - x1, y2 - y1))

    return (x1 - dy, y1 + dx), (x2 - dy, y2 + dx)


def distances(line, scale=1):
    """How far the centre of every pixel is from a line, in units, for a picture of this many pixels per unit."""
    (x1, y1), (x2, y2) = line
    y, x = np.ogrid[0 : HEIGHT * scale, 0 : WIDTH * scale]
    x, y = (x + 0.5) / scale - x1, (y + 0.5) / scale - y1
    dx, dy = x2 - x1, y2 - y1
    along = np.clip((x * dx + y * dy) / (dx**2 + dy**2), 0, 1)

    return np.hypot(x - along * dx, y - along * dy)


def name_lines():
    """Every line of every station name: its text, left end and baseline, from NAME_PLACES in board-shapes.tsx."""
    source = (ROOT / 'resources/js/components/game/board-shapes.tsx').read_text()
    places = re.findall(r"^    '?([a-z-]+)'?: \['(start|middle|end)', (-?[\d.]+), (-?[\d.]+)\],$", source, re.M)
    broken = re.findall(r"'([a-z-]+)'", re.search(r'TWO_LINE_NAMES = \[(.*?)\]', source, re.S)[1])
    names = {station['id']: station['name'] for station in landing.GAME_MAP['stations']}
    assert {place[0] for place in places} == set(names), 'NAME_PLACES in board-shapes.tsx has a new form'
    font = ImageFont.truetype(FONT, NAME_SIZE)
    lines = []

    for station, anchor, dx, dy in places:
        x, y = STATIONS[station][0] + float(dx), STATIONS[station][1] + float(dy)
        texts = names[station].rsplit(' ', 1) if station in broken else [names[station]]

        for index, text in enumerate(texts):
            width = font.getlength(text)
            lines.append((text, x - width * {'start': 0, 'middle': 0.5, 'end': 1}[anchor], y + 18 * index, width))

    return lines


# Where a pin stands beside its station, as table-design.md section 7 says. Pins stand there in the detail view, and
# above the station in the overview: PIN_PLACES in board-shapes.tsx.
PINS_BESIDE = {
    (0, 20): ('saltholmen', 'vasaplatsen', 'kortedala-torg', 'molndal'),
    (20, 0): ('chalmers',),
    (-20, 0): ('mariaplan', 'varmfrontsgatan'),
    (-15, -15): ('drottningtorget', 'korsvagen', 'angered'),
    (15, -15): ('klippan', 'jarntorget'),
    (-15, 15): ('axel-dahlstroms-torg', 'sankt-sigfrids-plan'),
    (15, 15): ('aspero', 'eriksberg', 'hjalmar-brantingsplatsen', 'stenpiren', 'brunnsparken'),
}
# Pins keep their size in pixels, so in units they are largest at the smallest scale of the detail view.
PIN_RADIUS, SMALLEST_SCALE = 12, 0.75


def area_names():
    """The names of the areas, which the game writes itself: lines, middle, size, space after a letter in em and
    whether they lean, from AREA_NAMES and AREA_LETTERS in board-shapes.tsx."""
    source = (ROOT / 'resources/js/components/game/board-shapes.tsx').read_text()

    def rows(name, form):
        block = re.search(rf'^const {name}\b[^=]*= [\[{{]\n(.*?)^[\]}}];$', source, re.M | re.S)
        found = [re.fullmatch(form, line) for line in block[1].splitlines()] if block else []
        if not found or not all(found):
            sys.exit(f'STOP: {name} in board-shapes.tsx has a new form. Read it here in the same way.')

        return [row.groups() for row in found]

    letters = {
        kind: (int(size), float(spacing), leaning is not None)
        for kind, size, spacing, leaning in rows('AREA_LETTERS', r" {4}(\w+): \{ fontSize: (\d+), letterSpacing: '([\d.]+)em'(, fontStyle: 'italic')? \},")
    }

    return [
        (re.findall(r"'([^']+)'", lines), int(x), int(y), *letters[kind])
        for lines, x, y, kind in rows('AREA_NAMES', rf" {{4}}\[\[('.+')\], (\d+), (\d+), '({'|'.join(letters)})'\],")
    ]


def area_boxes():
    """The box of every area name, as wide as the widest letters of Instrument Sans in these names, on average, and 3
    units free around them."""
    boxes = []

    for lines, x, y, size, spacing, _ in area_names():
        half_width = max(len(line) * size * ((0.72 if line.isupper() else 0.59) + spacing) for line in lines) / 2 + 3
        half_height = 9 * (len(lines) - 1) + 0.65 * size + 3
        boxes.append((lines[-1], x - half_width, y - half_height, x + half_width, y + half_height))

    return boxes


class Ground:
    """What may still be drawn on, one point for each square unit of the picture."""

    def __init__(self):
        self.taken = np.zeros((HEIGHT, WIDTH), bool)

        for route in ROUTES:
            self.taken |= distances(route_line(route)) < ROUTE_SPACE

        for x, y in STATIONS.values():
            self.round(x, y, STATION_SPACE)
            self.round(x, y - 20 / SMALLEST_SCALE, PIN_RADIUS / SMALLEST_SCALE)

        for (dx, dy), stations in PINS_BESIDE.items():
            for x, y in map(STATIONS.get, stations):
                self.round(x + dx / SMALLEST_SCALE, y + dy / SMALLEST_SCALE, PIN_RADIUS / SMALLEST_SCALE)

        for _, x, y, width in name_lines():
            self.take(x - 4, y - 15, x + width + 4, y + 7)

        for _, *box in area_boxes():
            self.take(*box)

    def round(self, x, y, radius):
        down, across = np.ogrid[0:HEIGHT, 0:WIDTH]
        self.taken |= np.hypot(across + 0.5 - x, down + 0.5 - y) < radius

    def cut(self, left, top, right, bottom):
        return self.taken[max(0, math.floor(top)) : math.ceil(bottom), max(0, math.floor(left)) : math.ceil(right)]

    def is_free(self, *box):
        return not self.cut(*box).any()

    def take(self, *box):
        self.cut(*box)[:] = True

    def claim(self, name, *boxes):
        """The place of a thing that is not strewn. It stops when the map data has moved a route or a name there."""
        if not all(self.is_free(*box) for box in boxes):
            sys.exit(f'STOP: {name} stands in the way of a route, a station, a pin or a name. Move it.')
        for box in boxes:
            self.take(*box)


# --- Shores -------------------------------------------------------------------


# The harbour basin of Hisingen between Lindholmen and Eriksberg, drawn in the place of the corner landing.BASIN_AT.
BASIN = [(446, 334), (432, 318), (410, 312), (390, 322), (380, 344)]

# Bare rocks between the islands with stations: the middle, half the width and half the height.
ISLETS = ((172, 742, 17, 10), (200, 700, 9, 6), (24, 688, 13, 9), (122, 750, 6, 4), (22, 628, 8, 6), (208, 778, 8, 5), (112, 792, 9, 5))
LAKE = [(978, 491.6), (1000, 480.5), (1040, 478), (1078, 486.7), (1092, 501.6), (1070, 515.2), (1034, 517.7), (1012, 526.4), (986, 520.2), (972, 505.3)]


def shores(rng):
    """The drawn coasts, with the islands of the stations and the islets last, and the parks."""
    shapes = landing.read_shapes('LAND')
    corner = shapes[0].index(landing.BASIN_AT)
    shapes[0][corner : corner + 1] = BASIN
    land = [landing.hand_drawn(landing.past_frame(shape), rng, 1.6) for shape in shapes]

    for x, y, rx, ry in ISLETS:
        turns = [math.tau * step / 8 for step in range(8)]
        rock = [(x + rx * math.cos(turn) * rng.uniform(0.75, 1.1), y + ry * math.sin(turn) * rng.uniform(0.75, 1.1)) for turn in turns]
        land.append(landing.hand_drawn(rock, rng, 0.8))

    parks = []

    for shape in landing.read_shapes('PARKS'):
        # Smaller, because the curve bulges out from a straight side, and routes run close to Slottsskogen.
        # At 0.76 it still lies under one.
        x, y = (sum(axis) / len(shape) for axis in zip(*shape))
        parks.append(landing.hand_drawn([(x + (a - x) * 0.7, y + (b - y) * 0.7) for a, b in shape], rng, 1.5))

    return land, parks


def check_shores(land, parks):
    """The rules of resources/js/lib/land.test.ts, for the drawn curves. They leave its straight lines."""

    def is_on(point, shapes):
        return any(landing.is_inside(point, shape) for shape in shapes)

    def samples(route):
        """Every 2 units along the drawn part of a route, leaving out the island a station stands on."""
        start, end = route_line(route)
        length = math.dist(start, end)
        steps = [(STATION_GAP + 2 * step) / length for step in range(int((length - 2 * STATION_GAP) / 2) + 1)]
        points = [tuple(a + (b - a) * step for a, b in zip(start, end)) for step in steps]
        islands = [shape for shape in land[2:] if any(landing.is_inside(STATIONS[route[side]], shape) for side in ('from', 'to'))]

        return [point for point in points if not is_on(point, islands)]

    def from_shore(point):
        return min(landing.distance_to_line(point, a, b) for shape in land for a, b in zip(shape, shape[1:] + shape[:1]) if a != b)

    problems = []
    along_shore = ('klippan-jarntorget', 'kungssten-klippan', 'saltholmen-kungssten-b', 'lundbystrand-hjalmar-brantingsplatsen',
                   'lindholmen-lundbystrand')
    landings = {route[side] for route in ROUTES if route['type'] == 'ferry' for side in ('from', 'to')}

    for route in ROUTES:
        points = samples(route)

        if route['type'] == 'ferry' and any(is_on(point, land) for point in points):
            problems.append(f'land covers the ferry {route["id"]}')
        if route['id'] in along_shore and not all(is_on(point, land) for point in points):
            problems.append(f'water lies under {route["id"]}')
        # Its cars start beside Saltholmen, which is on the shore.
        if route['id'] == 'saltholmen-kungssten-a' and any(not is_on(point, land) and from_shore(point) > 7 for point in points):
            problems.append(f'{route["id"]} is too far out in the water')
        if any(is_on(point, parks) for point in points):
            problems.append(f'a park lies under {route["id"]}')

    problems += [f'{name} stands in the water' for name, point in STATIONS.items() if name not in landings and not is_on(point, land)]

    if problems:
        sys.exit('STOP: the drawn shore does not fit the map.\n  ' + '\n  '.join(problems))


# --- Things on the map --------------------------------------------------------


COMPASS = (72, 470)
# The middle of the foot, half the width and the height. None stands at the right, where cards will lie on the board.
HILLS = ((150, 52, 40, 26), (254, 62, 38, 26), (187, 294, 34, 22), (420, 100, 32, 20), (470, 54, 40, 25), (804, 742, 40, 24), (838, 767, 28, 16))
# Broad rises under everything, also under the routes, so they are only light and shade: the middle, and half the width and height.
RISES = (
    (190, 90, 90, 50), (470, 130, 100, 50), (690, 90, 70, 60), (300, 340, 80, 40), (560, 250, 70, 34), (960, 100, 80, 46), (1120, 120, 60, 60),
    (940, 250, 60, 40), (1120, 400, 70, 60), (780, 420, 70, 40), (500, 480, 80, 34), (640, 560, 90, 40), (330, 670, 60, 50), (560, 700, 100, 50),
    (780, 610, 80, 44), (960, 620, 70, 50), (740, 760, 110, 34), (430, 780, 70, 26), (1130, 620, 60, 50),
)
# Thin broken borders between the districts.
BORDERS = (
    'M722 60C760 120 720 180 770 215S900 190 940 200 1090 190 1275 170M640 390C700 400 720 370 800 372S980 330 1275 350'
    'M600 800C610 720 560 700 600 640S720 640 830 690 940 720 960 800M330 0C350 60 300 80 330 160S240 190 100 170'
)


def hill(x, y, half_width, height):
    """A rise seen from the side, with three strokes on the far side."""
    strokes = ''.join(
        f'M{x + half_width * across:.1f} {y - height * up:.1f}l{half_width * wide:.1f} {height * down:.1f}'
        for across, up, wide, down in ((0, 0.9, 0.2, 0.5), (0.18, 0.7, 0.18, 0.4), (0.36, 0.5, 0.16, 0.3))
    )

    return (
        f'<path d="M{x - half_width} {y}C{x - half_width * 0.6:.1f} {y - height * 0.3:.1f} {x - half_width * 0.4:.1f} {y - height} {x - half_width * 0.1:.1f} {y - height}'
        f'S{x + half_width * 0.55:.1f} {y - height * 0.35:.1f} {x + half_width} {y}" fill="none"/><path d="{strokes}" stroke-width="0.8"/>'
    )


def tram(x, y, size, facing=1):
    return (
        f'<g transform="translate({x} {y}) scale({size * facing} {size})"><path d="M-30 0V-17q0-5 5-5H25q5 0 5 5V0Z" fill="{WASH}" fill-opacity="0.35"/>'
        f'<path d="M-26-18h9v8h-9zM-14-18h9v8h-9zM-2-18h9v8h-9zM10-18h9v8h-9z" fill="{PALE}" fill-opacity="0.6"/>'
        '<path d="M-30-6H30M-14 0a5 5 0 1 0-10 0M24 0a5 5 0 1 0-10 0M-8-22L0-31 9-24M-8-31H9M-38 5H38" fill="none"/></g>'
    )


def crane(x, y, size):
    """A gantry crane of a shipyard: two legs, a lattice beam, the cab of the driver and a crate on the hook."""
    return (
        f'<g transform="translate({x} {y}) scale({size})"><path d="M-23 0L-15-46H-11L-3 0H-7L-13-38-19 0ZM15 0L19-46H23L31 0H27L21-38 19 0Z" fill="{WASH}" fill-opacity="0.45"/>'
        f'<path d="M-36-54H46V-46H-36Z" fill="{WASH}" fill-opacity="0.35"/><path d="M-2-46h9v8h-9Z" fill="{PALE}" fill-opacity="0.7"/>'
        '<path d="M-36-46l8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8" fill="none" stroke-width="0.7"/>'
        f'<path d="M-4-54v-6h10v6Z" fill="{WASH}" fill-opacity="0.5"/><path d="M12-46V-24M12-24l-6 5M12-24l6 5M-17-14H-9M20-14H28M-30 0H38" fill="none"/>'
        f'<path d="M5-19H19V-10H5Z" fill="{WASH}" fill-opacity="0.6"/></g>'
    )


def lighthouse(x, y, size):
    return (
        f'<g transform="translate({x} {y}) scale({size})"><path d="M-18 4q6-9 18-8t20 8Z" fill="{WASH}" fill-opacity="0.4"/><path d="M-7-3L-4-38H4L7-3Z" fill="{PALE}" fill-opacity="0.7"/>'
        f'<path d="M-6-14H6L5-24H-5Z" fill="{WASH}" fill-opacity="0.6"/>'
        '<path d="M-6-38H6M-4-38v-8H4v8M-5-46L0-52 5-46Z M8-43l16-5M8-41l16 3M-8-43l-16-5M-8-41l-16 3" fill="none"/></g>'
    )


def compass(x, y, radius):
    turns = [math.tau * step / 48 for step in range(48)]
    marks = ''.join(
        f'M{math.sin(turn) * (radius - 4):.2f} {-math.cos(turn) * (radius - 4):.2f}L{math.sin(turn) * radius:.2f} {-math.cos(turn) * radius:.2f}'
        for turn in turns
    )
    parts = [
        f'<circle r="{radius}" fill="{SEA}" fill-opacity="0.55"/><circle r="{radius}" fill="none" stroke-width="1.6"/>',
        f'<circle r="{radius - 4}" fill="none" stroke-width="0.8"/><circle r="{radius * 0.5}" fill="none" stroke-width="0.8"/>',
        f'<path d="{marks}" stroke-width="0.9"/>',
    ]

    # The points between go under the four large ones.
    for first, reach, waist in ((45, 0.74, 0.2), (0, 1.12, 0.2)):
        for turn in range(first, 360, 90):
            tip, side = radius * reach, radius * waist * math.sqrt(0.5)
            light, dark = (COPPER, '#7d3a14') if turn == 0 else ('#8a6a48', DARK_SEPIA)
            parts.append(
                f'<g transform="rotate({turn})" stroke="{INK}" stroke-width="0.6"><path d="M0 0L{-side} {-side}L0 {-tip}Z" fill="{light}"/>'
                f'<path d="M0 0L{side} {-side}L0 {-tip}Z" fill="{dark}"/></g>'
            )

    return (
        f'<g transform="translate({x} {y})">{"".join(parts)}<circle r="3" fill="{SEA}"/>'
        f'<text y="{-radius * 1.12 - 3}" text-anchor="middle" font-size="16" fill="{INK}" stroke="none">N</text></g>'
    )


def strewn_waves(ground, land, rng):
    """Waves on the water wherever nothing else is. Another width here would move them all."""
    waves = []

    for _ in range(9000):
        x, y = rng.uniform(10, MAP_WIDTH - 10), rng.uniform(8, HEIGHT - 6)
        near = ((-14, 0), (14, 0), (0, -10), (0, 10), (0, 0))

        if ground.is_free(x - 9, y - 6, x + 9, y + 5) and not any(landing.is_inside((x + dx, y + dy), shape) for dx, dy in near for shape in land):
            ground.take(x - 24, y - 15, x + 24, y + 15)
            waves.append(f'M{x - 8:.1f} {y:.1f}q4-3 8 0t8 0')

    return ''.join(waves)


# --- The picture --------------------------------------------------------------


def data_address(path, kind):
    return f'data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}'


def board():
    rng = random.Random(27)
    land, parks = shores(rng)
    check_shores(land, parks)
    lake = landing.path(landing.hand_drawn(LAKE, rng, 1.6))
    ground = Ground()

    # Both are drawn by the page: SIGN in board-view.ts and PointsTable in board-ground.tsx. Move them together.
    ground.claim('the sign', (10, 68, 222, 200))
    ground.claim('the table of points', (6, 248, 152, 400))
    ground.claim('the compass rose', (22, 410, 122, 530))
    ground.claim('the place of the cards deck', (1084, 283, 1272, 405))
    # From 1084 in all rows. In the upper ones the first 4 units are the free edge of the name Örgryte, whose letters end at 1082.
    ground.claim('the place of the trips deck', (1088, 411, 1272, 434), (1084, 434, 1272, 533))
    ground.claim('the place of the open cards', (966, 537, 1275, 800))
    boats, sights = [], []

    for name, x, y, size in (('off Eriksberg', 212, 548, 0.8), ('in the river', 745, 46, 0.55), ('at sea', 36, 232, 0.6), ('by the islands', 34, 604, 0.6)):
        ground.claim(f'the sailing boat {name}', (x - 21 * size, y - 34 * size, x + 21 * size, y + 11 * size))
        boats.append(landing.sailing_boat(x, y, size, '#d9c9a4', '#9a7a58', '#efe6d0'))

    ground.claim('the steamer', (401, 387, 450, 419))
    boats.append(landing.steamer(425, 413, '#7f9aa6', '#e8dcc0', '#cdbb95', '#9a6a44'))

    # The bridge. This box and the matrix of its drawing below both place it, so move them together.
    # Its road crosses the ferry to Klippan, so it cannot be claimed. The mask below dims it there.
    ground.take(162, 380, 332, 560)

    for name, x, y, size, facing in (('on Hisingen', 610, 62, 0.8, 1), ('at Angered', 1160, 60, 0.75, -1), ('in Frölunda', 736, 734, 0.66, 1)):
        ground.claim(f'the tram {name}', (x - 39 * size, y - 32 * size, x + 39 * size, y + 6 * size))
        sights.append(tram(x, y, size, facing))

    ground.claim('the crane', (195, 314, 266, 369))
    sights.append(crane(226, 368, 0.85))
    ground.claim('the lighthouse', (162, 715, 194, 752))
    sights.append(lighthouse(178, 749, 0.65))
    ground.claim('a hill', *((x - half_width, y - height - 1, x + half_width, y + 1) for x, y, half_width, height in HILLS))
    sights += [hill(*place) for place in HILLS]

    waves = strewn_waves(ground, land, rng)
    coast = ''.join(landing.path(shape) for shape in land)
    # Only Slottsskogen. The other one lies round the lake, where cards will lie on the board.
    green = landing.path(parks[0])
    lit_side = far_side = ''

    for x, y, rx, ry in RISES:
        turns = [math.tau * step / 9 for step in range(9)]
        rough = [(math.cos(turn) * rx * rng.uniform(0.5, 1.1), math.sin(turn) * ry * rng.uniform(0.5, 1.1)) for turn in turns]
        lit_side += landing.path([(x - 6 + a * 0.8, y - 9 + b * 0.8) for a, b in rough])
        far_side += landing.path([(x + 7 + a, y + 13 + b) for a, b in rough])

    whole = f'width="{WIDTH}" height="{HEIGHT}"'
    lines = [route_line(route) for route in ROUTES]
    corridors = ''.join(f'M{x1:.1f} {y1:.1f}L{x2:.1f} {y2:.1f}' for (x1, y1), (x2, y2) in lines)
    dots = ''.join(f'M{x} {y}h0' for x, y in STATIONS.values())
    names = ''.join(
        f'<rect x="{x - 3:.1f}" y="{y - 14}" width="{width + 6:.1f}" height="20" rx="6"/>' for _, x, y, width in name_lines()
    )
    # 5 units larger than the measured boxes, because their edges are soft.
    areas = ''.join(
        f'<rect x="{left - 5:.1f}" y="{top - 5:.1f}" width="{right - left + 10:.1f}" height="{bottom - top + 10:.1f}" rx="6"/>' for _, left, top, right, bottom in area_boxes()
    )
    turns = [math.tau * step / 32 for step in range(32)]
    winds = ''.join(f'M{COMPASS[0]} {COMPASS[1]}l{900 * math.cos(turn):.1f} {900 * math.sin(turn):.1f}' for turn in turns)
    shallows = ''.join(
        f'<path d="{coast}" fill="none" stroke="#7f9fb0" stroke-width="{width}" stroke-linejoin="round" opacity="{opacity}"/>'
        for width, opacity in ((44, 0.1), (28, 0.14), (14, 0.2))
    )

    def quiet(name, left, wider, softness):
        """A mask that leaves this much of what is drawn along the routes, and nothing under the names."""
        return (
            f'<mask id="{name}"><rect {whole} fill="#fff"/><g filter="url(#{softness})" stroke="{left}" stroke-linecap="round">'
            f'<path d="{corridors}" stroke-width="{44 + wider}"/><path d="{dots}" stroke-width="{52 + wider}"/><g stroke="none">{names}{areas}</g></g></mask>'
        )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="2550" height="1600" viewBox="0 0 {WIDTH} {HEIGHT}">
<defs><style>@font-face{{font-family:Sign;src:url({data_address(FONT, 'font/woff2')})}}text{{font-family:Sign}}</style>{landing.DEFS}
{landing.stain('brown', 31, 0.007, '#a5713a', 2.3, 0.5)}{landing.stain('pale', 12, 0.006, '#fff3d2', 2.4, 0.5)}{landing.stain('rust', 52, 0.011, '#8a5a30', 2.2, 0.55)}
{landing.stain('cold', 8, 0.009, '#8fb0c2', 2.3, 0.5)}{landing.stain('mist', 63, 0.006, '#e6eef0', 2.3, 0.5)}
<filter id="soft"><feGaussianBlur stdDeviation="2.5"/></filter><filter id="inner"><feGaussianBlur stdDeviation="9"/></filter><filter id="broad"><feGaussianBlur stdDeviation="12"/></filter>
<clipPath id="land"><path d="{coast}"/></clipPath><mask id="water"><rect {whole} fill="#fff"/><path d="{coast}" fill="#000"/></mask>
{quiet('quiet', LINES_LEFT, 0, 'soft')}{quiet('calm', SHADOWS_LEFT, 20, 'inner')}</defs>
<rect {whole} fill="{SEA}"/><rect {whole} filter="url(#cold)" opacity="0.5"/><rect {whole} filter="url(#mist)" opacity="0.5"/>
<g mask="url(#calm)"><g mask="url(#water)"><path d="{winds}" stroke="#5d7c8c" stroke-width="0.6" opacity="0.35"/></g>{shallows}
<path d="{coast}" fill="{DARK_SEPIA}" transform="translate(2 4)" filter="url(#inner)" opacity="0.4"/></g>
<path d="{waves}" fill="none" stroke="#5d7c8c" opacity="0.55"/>
<path d="{coast}" fill="{LAND}"/>
<g clip-path="url(#land)"><rect {whole} filter="url(#brown)" opacity="0.34"/><rect {whole} filter="url(#pale)" opacity="0.5"/><rect {whole} filter="url(#rust)" opacity="0.2"/>
<g filter="url(#broad)"><path d="{far_side}" fill="#7d5128" opacity="0.2"/><path d="{lit_side}" fill="#fff4d6" opacity="0.35"/></g>
<path d="{green}" fill="#a9a466" filter="url(#wash)" opacity="0.5"/>
<g mask="url(#calm)"><path d="{coast}" fill="none" stroke="#8a5a30" stroke-width="16" filter="url(#inner)" opacity="0.6"/></g>
<g fill="{PALE}" filter="url(#inner)" opacity="0.65">{areas}</g></g>
<path d="{lake}" fill="{SEA}"/>
<g mask="url(#quiet)" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="{BORDERS}" clip-path="url(#land)" stroke="#8a6238" stroke-width="1.3" stroke-dasharray="1 4 7 4" filter="url(#pen)" opacity="0.7"/>
<path d="{lake}" stroke="{SEPIA}" stroke-width="1.6" filter="url(#pen)"/>
<path d="{coast}" stroke="{DARK_SEPIA}" stroke-width="2" filter="url(#pen)"/>
<g stroke="{SEPIA}" stroke-width="1.1" filter="url(#fine-pen)" opacity="0.62">{''.join(sights)}</g>
<g stroke="{DARK_SEPIA}" stroke-width="1.2" opacity="0.75">{''.join(boats)}</g>
<g stroke="{DARK_SEPIA}" stroke-width="1.5" transform="matrix(0.686 0.187 0 0.68 78.6 143.2)" opacity="0.5">
{landing.bridge('#c9b48c', '#e3d3ae', '#b39a70', '#d8c49a', '#a5713a', '#c4ad80', '#b8a078', (0.27, 0.63))}</g></g>
<g stroke="{DARK_SEPIA}" stroke-width="1.2" stroke-linejoin="round" opacity="0.85">{compass(*COMPASS, 40)}</g>
</svg>'''


def with_grain(picture):
    """Lays the paper tile over the picture, as large as on a sheet of the platform: 1024 pixels on 512 units."""
    tile = np.asarray(Image.open(PAPER_TILE).convert('L'), float)
    grain = np.tile(tile / np.median(tile), (2, 3))[: picture.height, : picture.width, None]

    return Image.fromarray(np.clip(np.rint(np.asarray(picture, float) * grain), 0, 255).astype(np.uint8))



def routes_and_names():
    """The routes, stations, names and area names in the look of T82, to look at together with the picture."""
    parts = []

    for route in ROUTES:
        start, end = route_line(route)
        length = math.dist(start, end) - 2 * STATION_GAP
        car = (length - 4 * (route['length'] - 1)) / route['length']
        angle = math.degrees(math.atan2(end[1] - start[1], end[0] - start[0]))
        slots = ''.join(f'<rect x="{index * (car + 4):.2f}" y="-5.5" width="{car:.2f}" height="11" rx="2"/>' for index in range(route['length']))
        strip = f'<rect y="-5.5" width="{length:.2f}" height="11" rx="2" fill="{STRIP}" stroke="{STRIP}" stroke-width="4"/>'
        parts.append(
            f'<g transform="translate({start[0]:.2f} {start[1]:.2f}) rotate({angle:.2f}) translate({STATION_GAP} 0)" fill="{colour_of(route)}">{strip}{slots}</g>'
        )

    parts += [
        f'<circle cx="{x}" cy="{y}" r="13.5" fill="{STRIP}"/><circle cx="{x}" cy="{y}" r="11" fill="{COPPER}"/>'
        for x, y in STATIONS.values()
    ]
    parts += [f'<text x="{x:.1f}" y="{y}">{text}</text>' for text, x, y, _ in name_lines()]
    parts += [
        f'<text x="{x}" y="{y + 6 - 9 * (len(lines) - 1) + 18 * index}" text-anchor="middle" '
        f'style="font-size:{size}px;letter-spacing:{spacing}em;font-style:{"italic" if leans else "normal"}">{line}</text>'
        for lines, x, y, size, spacing, leans in area_names()
        for index, line in enumerate(lines)
    ]

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="2550" height="1600" viewBox="0 0 {WIDTH} {HEIGHT}">'
        f'<style>@font-face{{font-family:Sign;src:url({data_address(FONT, "font/woff2")})}}text{{font:{NAME_SIZE}px Sign;fill:{INK};'
        f'stroke:{PALE};stroke-width:5px;stroke-linejoin:round;paint-order:stroke}}</style>{"".join(parts)}</svg>'
    )


# --- Files --------------------------------------------------------------------


def colour_of(route):
    return landing.COLOURS[route['type'] or 'any']


def hex_light(colour, is_shaded):
    """The luminance of a colour on the board."""
    return light(np.array([[int(colour[start : start + 2], 16) for start in (1, 3, 5)]]), is_shaded)[0]


def light(pixels, is_shaded):
    """The luminance of every pixel, as it is or in the shade of a choice."""
    # Every level of red, green and blue.
    levels = np.arange(256)[:, None].repeat(3, axis=1) / 255
    if is_shaded:
        levels = levels * (1 - SHADED) + np.multiply(SHADE, SHADED / 255)

    return np.where(levels <= 0.04045, levels / 12.92, ((levels + 0.055) / 1.055) ** 2.4)[pixels, range(3)] @ (0.2126, 0.7152, 0.0722)


def beside_strips(scale):
    """The pixels beside the strip of every route."""
    return [
        (route['id'], np.flatnonzero((away >= STRIP_EDGE) & (away <= MEASURED)))
        for route in ROUTES
        for away in [distances(route_line(route), scale)]
    ]


def under_areas(scale):
    """The pixels under every area name."""
    places = []

    for name, left, top, right, bottom in area_boxes():
        box = np.zeros((HEIGHT * scale, WIDTH * scale), bool)
        box[math.floor(top * scale) : math.ceil(bottom * scale), math.floor(left * scale) : math.ceil(right * scale)] = True
        places.append((name, np.flatnonzero(box)))

    return places


def least_contrast(colour, pixels, places, is_shaded):
    """The lowest contrast of a dark colour with the darkest pixel of each place, and where that is."""
    ground = light(pixels, is_shaded).ravel()

    return min((contrast(hex_light(colour, is_shaded), ground[place].min()), name) for name, place in places)


def main():
    if len(sys.argv) > 2:
        sys.exit(__doc__)
    if not FONT.is_file() or hashlib.sha256(FONT.read_bytes()).hexdigest() != FONT_SHA256:
        sys.exit(f'STOP: {FONT} is missing or another version. Source: resources/art/landing/SOURCES.md')

    size = FILES[-1][:2]
    targets, rows, problems = [], [], []

    def check(what, measured, least):
        if measured < least + MARGIN:
            problems.append(f'{what} has {measured:.2f}:1, at least {least + MARGIN:.2f}')

    for is_shaded, view in VIEWS:
        strip = hex_light(STRIP, is_shaded)
        colour, name = min((contrast(hex_light(colour_of(route), is_shaded), strip), route['type'] or 'any') for route in ROUTES)
        edge = contrast(hex_light(INK, is_shaded), hex_light(PALE, is_shaded))
        print(f'{view}: routes on their strip {colour:.2f} ({name}), names on their pale edge {edge:.2f}')
        check(f'{view}: the route colour {name} on its strip', colour, MIN_CONTRAST)
        check(f'{view}: a name on its pale edge', edge, MIN_TEXT_CONTRAST)

    with tempfile.TemporaryDirectory() as temporary:
        folder = Path(sys.argv[1]).resolve() if len(sys.argv) == 2 else Path(temporary)
        folder.mkdir(parents=True, exist_ok=True)
        landing.render(board(), size, Path(temporary) / 'drawn.png')
        picture = with_grain(Image.open(Path(temporary) / 'drawn.png').convert('RGB'))
        picture.save(folder / 'map.png')

        if len(sys.argv) == 2:
            landing.render(routes_and_names(), size, Path(temporary) / 'routes.png')
            routes = Image.open(Path(temporary) / 'routes.png')
            Image.alpha_composite(picture.convert('RGBA'), routes).convert('RGB').save(folder / 'map-with-routes.png')

        for width, height, most in FILES:
            source = Path(temporary) / f'{width}.png'
            picture.resize((width, height), Image.LANCZOS).save(source)
            strips, areas = beside_strips(width // WIDTH), under_areas(width // WIDTH)

            for suffix, limit in (('.avif', most), ('.webp', most * 5 // 4)):
                target = Path(temporary) / f'board-{width}{suffix}'
                quality = encode_within(source, target, limit)
                pixels, size = decode(target), target.stat().st_size

                if pixels.shape != (height, width, 3):
                    sys.exit(f'STOP: {target.name} does not decode to {width} x {height}. Nothing was written.')

                for is_shaded, view in VIEWS:
                    route, area = (least_contrast(colour, pixels, places, is_shaded) for colour, places in ((STRIP, strips), (INK, areas)))
                    rows.append(f'{target.name:<17}{size:>9,}{limit:>9,}{quality:>9}  {view:<9}{area[0]:>6.2f} {area[1]:<12}{route[0]:>6.2f} {route[1]}')
                    check(f'{target.name}, {view}: the strip of {route[1]} against the map', route[0], MIN_CONTRAST)
                    check(f'{target.name}, {view}: {area[1]} against the map', area[0], MIN_TEXT_CONTRAST)

                targets.append(target)

                if has_metadata(target):
                    problems.append(f'{target.name}: has metadata')

        print(f'{"file":<17}{"bytes":>9}{"limit":>9}{"quality":>9}  {"light":<9}{"names of areas":<19}{"strips of routes"}', *rows, sep='\n')

        for path in INPUTS:
            print(f'{path.name}: {hashlib.sha256(path.read_bytes()).hexdigest()}')
        if problems:
            sys.exit('STOP: nothing was written.\n  ' + '\n  '.join(problems))
        # One by one: a run broken off here leaves a mix, which a new run repairs.
        for target in targets:
            move(target, OUTPUT / target.name)


if __name__ == '__main__':
    main()
