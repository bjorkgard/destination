"""Draws the illustrated night map under the routes of Destination Göteborg (T28), encodes it and measures it.

Run from anywhere, on macOS with Google Chrome in /Applications, with avifenc, avifdec, cwebp and dwebp installed,
and numpy and Pillow for Python:

    python3 -I resources/art/destination-goteborg/board.py [folder for map.png and map-with-routes.png]

It writes resources/js/games/destination-goteborg/board-<1200|2400>.<avif|webp>, each at the highest quality that
fits its limit. Every file is decoded again and measured along all routes. Nothing is moved there unless all four
pass. They are then moved one by one, so a run broken off at that point leaves old and new files mixed, and a new
run repairs it. The picture shows exactly the 1200 x 800 units of the board, without routes, stations and names.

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
from encode import contrast, encode_within, has_metadata, luminance
from make import decode

# Width, height and the most bytes of the AVIF. A WebP may have 25% more.
FILES = ((1200, 800, 150_000), (2400, 1600, 350_000))
WIDTH, HEIGHT = 1200, 800
MIN_CONTRAST = 3
# Another decoder, such as the one of the test, rounds a little differently.
MARGIN = 0.04
# The pixels that a route is compared with, in units from its line.
MEASURED = 16
# How much stronger the grain of the paper is here than in the tile, which was made for pale sheets.
GRAIN = 1.5

STATIONS, ROUTES = landing.STATIONS, landing.GAME_MAP['routes']
STATION_GAP = 12
# No drawn thing comes closer than this. A little more than the 15 and 22 of the rule, for the wobble of the pen.
ROUTE_SPACE, STATION_SPACE = 18, 23
NAME_SIZE = 16

# --- Calm ground --------------------------------------------------------------


def route_places():
    """How far each of two parallel routes stands to its side, from board-view.ts, and how much further some routes
    stand, from ROUTE_SHIFTS in game.ts."""
    view = (ROOT / 'resources/js/games/destination-goteborg/lib/board-view.ts').read_text()
    parallel = re.search(r'^export const PARALLEL_SHIFT = (\d+(?:\.\d+)?);$', view, re.M)
    if not parallel:
        sys.exit('STOP: PARALLEL_SHIFT in board-view.ts has a new form. Read it here in the same way.')

    game = (ROOT / 'resources/js/lib/game.ts').read_text()
    block = re.search(r'^export const ROUTE_SHIFTS\b[^=]*= \{\n(.*?)^\};$', game, re.M | re.S)
    rows = [re.fullmatch(r" {4}'([a-z-]+)': (-?\d+(?:\.\d+)?),", line) for line in block[1].splitlines()] if block else []
    if not rows or not all(rows):
        sys.exit('STOP: ROUTE_SHIFTS in game.ts has a new form. Read it here in the same way.')

    moved = {row[1]: float(row[2]) for row in rows}
    unknown = sorted(set(moved) - {route['id'] for route in ROUTES})
    if unknown:
        sys.exit(f'STOP: ROUTE_SHIFTS in game.ts names unknown routes: {", ".join(unknown)}')

    return float(parallel[1]), moved


PARALLEL_SHIFT, ROUTE_SHIFTS = route_places()


def route_line(route):
    """Where the game draws a route, as routeLine in resources/js/lib/game.ts."""
    (x1, y1), (x2, y2) = STATIONS[route['from']], STATIONS[route['to']]
    side = 0 if route['parallel'] is None else -1 if route['id'].endswith('-a') else 1
    shift = side * PARALLEL_SHIFT + ROUTE_SHIFTS.get(route['id'], 0)
    dx, dy = (part * shift / math.dist((x1, y1), (x2, y2)) for part in (x2 - x1, y2 - y1))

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
    places = re.findall(r"^    '?([a-z-]+)'?: \['(start|middle|end)', (-?\d+), (-?\d+)\],$", source, re.M)
    broken = re.findall(r"'([a-z-]+)'", re.search(r'TWO_LINE_NAMES = \[(.*?)\]', source, re.S)[1])
    names = {station['id']: station['name'] for station in landing.GAME_MAP['stations']}
    assert {place[0] for place in places} == set(names), 'NAME_PLACES in board-shapes.tsx has a new form'
    font = ImageFont.truetype(FONT, NAME_SIZE)
    lines = []

    for station, anchor, dx, dy in places:
        x, y = STATIONS[station][0] + int(dx), STATIONS[station][1] + int(dy)
        texts = names[station].rsplit(' ', 1) if station in broken else [names[station]]

        for index, text in enumerate(texts):
            width = font.getlength(text)
            lines.append((text, x - width * {'start': 0, 'middle': 0.5, 'end': 1}[anchor], y + 18 * index, width))

    return lines


# Where a pin stands beside its station, as table-design.md section 7 says. Pins stand there in the detail view, and
# above the station in the overview: PIN_PLACES in board-shapes.tsx.
PINS_BESIDE = {
    (0, 20): ('saltholmen', 'klippan', 'varmfrontsgatan', 'kortedala-torg', 'hjallbo', 'angered'),
    (20, 0): ('lindholmen', 'hjalmar-brantingsplatsen', 'jarntorget', 'gamlestads-torg'),
    (-20, 0): ('lundbystrand', 'stenpiren', 'vasaplatsen', 'linneplatsen'),
    (-15, -15): ('chalmers',),
    (15, 15): ('korsvagen',),
    (15, -15): ('olskrokstorget',),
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



class Ground:
    """What may still be drawn on, one point for each square unit of the board."""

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

        for lines, x, y, size, spacing, _ in area_names():
            # As wide as the widest letters of Instrument Sans in these names, on average, and 3 units free around them.
            half_width = max(len(line) * size * ((0.72 if line.isupper() else 0.59) + spacing) for line in lines) / 2 + 3
            half_height = 9 * (len(lines) - 1) + 0.65 * size + 3
            self.take(x - half_width, y - half_height, x + half_width, y + half_height)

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


# Bare rocks between the islands with stations: the middle, half the width and half the height.
ISLETS = ((172, 742, 17, 10), (196, 692, 9, 6), (24, 688, 13, 9), (140, 712, 6, 4), (22, 628, 8, 6), (208, 778, 8, 5), (112, 792, 9, 5))
LAKE = [(978, 506), (1000, 488), (1040, 484), (1078, 498), (1092, 522), (1070, 544), (1034, 548), (1012, 562), (986, 552), (972, 528)]


def shores(rng):
    """The drawn coasts, with the islands of the stations and the islets last, and the parks."""
    shapes = landing.read_shapes('LAND')
    corner = shapes[0].index(landing.BASIN_AT)
    # One corner more than on the landing page, where the curve swings out over the ferry to Lindholmen.
    shapes[0][corner : corner + 1] = [(517, 388), *landing.BASIN]
    land = [landing.hand_drawn(landing.past_frame(shape), rng, 1.6) for shape in shapes]

    for x, y, rx, ry in ISLETS:
        turns = [math.tau * step / 8 for step in range(8)]
        rock = [(x + rx * math.cos(turn) * rng.uniform(0.75, 1.1), y + ry * math.sin(turn) * rng.uniform(0.75, 1.1)) for turn in turns]
        land.append(landing.hand_drawn(rock, rng, 0.8))

    parks = []

    for shape in landing.read_shapes('PARKS'):
        # Smaller, because the curve bulges out from a straight side, and routes run close to Slottsskogen.
        # At 0.78 it still lies under one.
        x, y = (sum(axis) / len(shape) for axis in zip(*shape))
        parks.append(landing.hand_drawn([(x + (a - x) * 0.75, y + (b - y) * 0.75) for a, b in shape], rng, 1.5))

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
    along_shore = ('klippan-jarntorget', 'kungssten-klippan', 'saltholmen-kungssten-b', 'lundbystrand-hjalmar-brantingsplatsen')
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


SEA, LAND, INK = '#0d1a33', '#182b48', '#a3b6d6'
CREAM, LAMP, SHADE = '#f1e4c6', '#ffcb74', '#060d1d'
WALLS = ['#5b688f', '#75697f', '#6a6690', '#7d6f78']
ROOFS = ['#94534c', '#84485a', '#a0664c', '#4c6189']
LEAVES = ['#2f6657', '#28584f', '#3d7560', '#2b6062']
LIT = f' style="stroke:{LAMP};stroke-width:1.9"'
DARK = ' style="stroke:#26345a"'

COMPASS = (72, 410)
# The middle of the foot, half the width and the height.
HILLS = (
    (150, 215, 44, 30), (196, 238, 34, 22), (150, 52, 40, 26), (300, 70, 46, 30), (346, 84, 32, 20), (470, 54, 40, 25),
    (1160, 302, 34, 26), (1120, 374, 32, 20), (1156, 440, 38, 27), (960, 640, 36, 22), (1140, 636, 48, 32), (1094, 650, 34, 20),
    (664, 663, 30, 16), (1166, 118, 28, 20), (620, 782, 40, 21), (790, 742, 40, 24), (828, 756, 28, 16),
)
# Broad rises under everything, also under the routes, so they are only light and shade: the middle, and half the width and height.
RISES = (
    (190, 90, 90, 50), (470, 130, 100, 50), (690, 90, 70, 60), (300, 340, 80, 40), (560, 250, 70, 34), (960, 100, 80, 46), (1120, 120, 60, 60),
    (940, 250, 60, 40), (1120, 400, 70, 60), (780, 420, 70, 40), (500, 480, 80, 34), (640, 560, 90, 40), (330, 670, 60, 50), (560, 700, 100, 50),
    (780, 610, 80, 44), (960, 620, 70, 50), (740, 760, 110, 34), (430, 780, 70, 26), (1130, 620, 60, 50),
)
# Where people live: the middle of a town, and how far out its last houses stand.
TOWNS = ((680, 420, 330), (400, 250, 150), (640, 150, 170), (400, 690, 210), (960, 180, 190), (620, 700, 190), (980, 390, 130), (780, 590, 130))


def hill(x, y, half_width, height, rng):
    """A rise seen from the side, light where the lamp of the table falls on it and with short strokes on the far side."""
    top = x - half_width * rng.uniform(0.05, 0.2)
    outline = (
        f'M{x - half_width} {y}C{x - half_width * 0.6:.1f} {y - height * 0.3:.1f} {top - half_width * 0.35:.1f} {y - height:.1f} {top:.1f} {y - height}'
        f'S{x + half_width * 0.55:.1f} {y - height * 0.35:.1f} {x + half_width} {y}'
    )
    strokes = []

    for step in range(7):
        t = step / 7
        sx, sy = top + half_width * (0.16 + 0.72 * t), y - height * (0.86 - 0.8 * t)
        strokes.append(f'M{sx:.1f} {sy:.1f}q{2.5 + 2 * t:.1f} {height * 0.12:.1f} {3 + 3 * t:.1f} {height * (0.3 - 0.22 * t):.1f}')

    return (
        f'<path d="{outline}Q{x} {y + 5} {x - half_width} {y}Z" fill="url(#rise)" stroke="none"/>'
        f'<path d="{outline}" fill="none"/><path d="{"".join(strokes)}" fill="none" stroke-width="0.8" opacity="0.7"/>'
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
            light, dark = ('#d98a5a', '#8a4a3c') if turn == 0 else (CREAM, '#5f719b')
            parts.append(
                f'<g transform="rotate({turn})" stroke="{SHADE}" stroke-width="0.6"><path d="M0 0L{-side} {-side}L0 {-tip}Z" fill="{light}"/>'
                f'<path d="M0 0L{side} {-side}L0 {-tip}Z" fill="{dark}"/></g>'
            )

    return (
        f'<g transform="translate({x} {y})">{"".join(parts)}<circle r="3" fill="{SEA}"/>'
        f'<text y="{-radius * 1.12 - 5}" text-anchor="middle" font-size="19" fill="{CREAM}" stroke="none">N</text></g>'
    )


def sign(x, y, width, height):
    """The name of the game on a printed plate, with a piece of tram line under it."""
    notch = 10
    middle = width / 2

    def plate(inset):
        w, h, n = width - inset, height - inset, notch
        return (
            f'M{inset + n} {inset}H{w - n}a{n} {n} 0 0 0 {n} {n}V{h - n}a{n} {n} 0 0 0 {-n} {n}'
            f'H{inset + n}a{n} {n} 0 0 0 {-n} {-n}V{inset + n}a{n} {n} 0 0 0 {n} {-n}Z'
        )

    sleepers = ''.join(f'M{middle - 88 + step * 8} {height - 17.5}v7' for step in range(23))

    return (
        f'<g transform="translate({x} {y})"><path d="{plate(0)}" fill="{SHADE}" stroke="none" opacity="0.55" transform="translate(3 6)"/>'
        f'<path d="{plate(0)}" fill="#22365f" stroke="{CREAM}" stroke-width="2"/><path d="{plate(5)}" fill="none" stroke="{INK}" stroke-width="0.9"/>'
        f'<text x="{middle}" y="29" text-anchor="middle" font-size="19" letter-spacing="3" fill="{INK}" stroke="none">Destination</text>'
        f'<text x="{middle}" y="67" text-anchor="middle" font-size="44" fill="{CREAM}" stroke="none">Göteborg</text>'
        f'<path d="M20 23H{middle - 74}M{middle + 74} 23H{width - 20}" stroke-width="1.2"/>'
        f'<path d="M{middle - 94} {height - 16}h188M{middle - 94} {height - 12}h188{sleepers}" fill="none" stroke-width="1.1"/></g>'
    )


def spruce(x, y, rng):
    height = rng.uniform(13, 18)
    half = height * 0.3
    tiers = ''.join(
        f'<path d="M{x - half * wide:.1f} {y - height * low:.1f}L{x:.1f} {y - height * high:.1f}L{x + half * wide:.1f} {y - height * low:.1f}'
        f'Q{x:.1f} {y - height * low + 2:.1f} {x - half * wide:.1f} {y - height * low:.1f}Z" fill="{colour}"/>'
        for wide, low, high, colour in ((1, 0.12, 0.62, '#1f4a4b'), (0.75, 0.42, 1, '#28605a'))
    )

    return f'<path d="M{x:.1f} {y:.1f}v{-height * 0.2:.1f}" stroke-width="1.2"/>{tiers}'


def strew(ground, land, parks, rng):
    """Houses, trees and waves wherever nothing else is. Houses come first, so that the towns fill up."""
    things, waves, lamps = [], [], []

    def is_on(x, y, shapes):
        return any(landing.is_inside((x, y), shape) for shape in shapes)

    def is_inland(x, y, left, right):
        corners = ((-left, 2), (right, 2), (0, -9), (0, 5))
        return all(is_on(x + dx, y + dy, land) for dx, dy in corners) and not landing.is_inside((x, y), LAKE)

    for _ in range(9000):
        x, y = rng.uniform(9, WIDTH - 15), rng.uniform(17, HEIGHT - 3)
        crowd = max(1.05 - math.dist((x, y), town[:2]) / town[2] for town in TOWNS)

        if rng.random() < crowd and ground.is_free(x - 9, y - 16, x + 15, y + 2) and is_inland(x, y, 9, 15) and not is_on(x, y, parks):
            ground.take(x - 9, y - 11, x + 14, y + 1)
            is_lit = rng.random() < 0.7
            things.append((y, landing.house(x, y, rng, WALLS, '#3a4470', ROOFS, LIT if is_lit else DARK)))
            lamps += [(x, y - 3)] * is_lit

    for _ in range(26000):
        x, y = rng.uniform(4, WIDTH - 4), rng.uniform(4, HEIGHT - 2)

        if not is_on(x, y, land):
            near = ((-16, 0), (16, 0), (0, -12), (0, 12))
            if ground.is_free(x - 9, y - 6, x + 9, y + 5) and not any(is_on(x + dx, y + dy, land) for dx, dy in near):
                waves.append((x, y))
                ground.take(x - 17, y - 10, x + 17, y + 10)
            continue

        # Woods and glades, in soft bands.
        wood = math.sin(x / 41 + 1) + math.sin(y / 33 + x / 57)

        if rng.random() < 1 + 0.5 * wood and ground.is_free(x - 8, y - 19, x + 8, y + 2) and is_inland(x, y, 8, 8):
            ground.take(x - 4, y - 5, x + 4, y + 1)
            things.append((y, spruce(x, y, rng) if wood + rng.uniform(-0.8, 0.8) > 0.6 else landing.tree(x, y, rng, LEAVES)))

    return things, waves, lamps


# --- The picture --------------------------------------------------------------


def data_address(path, kind):
    return f'data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}'


def board():
    rng = random.Random(28)
    land, parks = shores(rng)
    check_shores(land, parks)
    ground = Ground()

    ground.claim('the compass rose', (22, 338, 122, 460))
    ground.claim('the sign', (916, 684, 1172, 788))
    boats = []

    for name, x, y, size, sail in (('a', 40, 300, 1, '#c9805c'), ('b', 206, 548, 0.8, '#d8cba9'), ('c', 40, 520, 0.7, '#d8a95c'),
                                   ('d', 34, 180, 0.7, '#d8cba9'), ('e', 806, 180, 0.55, '#c9805c')):
        ground.claim(f'sailing boat {name}', (x - 21 * size, y - 35 * size, x + 21 * size, y + 11 * size))
        boats.append(landing.sailing_boat(x, y, size, sail, '#7a4a45', '#b9c4d8'))

    for name, x, y, size in (('in the harbour', 462, 363, 0.5), ('at sea', 40, 78, 0.8)):
        ground.claim(f'the steamer {name}', (x - 25 * size, y - 27 * size, x + 26 * size, y + 6 * size))
        steamer = landing.steamer(0, 0, '#2f6d75', '#b9c4d8', '#8fa0bf', '#b9523c', LIT)
        boats.append(f'<g transform="translate({x} {y}) scale({size})">{steamer}</g>')

    # The bridge. This box and the matrix of its drawing below both place it, so move them together.
    # Its road crosses the ferry to Klippan, so it cannot be claimed. The mask below dims it there.
    ground.take(160, 372, 330, 560)
    ground.claim('a hill', *((x - half_width, y - height - 1, x + half_width, y + 3) for x, y, half_width, height in HILLS))
    rises = [(y, hill(x, y, half_width, height, rng)) for x, y, half_width, height in HILLS]

    # A cottage on the two largest islets.
    for x, y in ((170, 747), (196, 696)):
        cottage = landing.house(0, 0, rng, ['#8a4a45'], '#5c3340', ['#4c6189'], LIT)
        rises.append((y, f'<g transform="translate({x} {y}) scale({0.6 if x == 170 else 0.45})">{cottage}</g>'))

    things, waves, lamps = strew(ground, land, parks, rng)
    scenery = ''.join(drawing for _, drawing in sorted(rises + things))
    coast = ''.join(landing.path(shape) for shape in land)
    green = ''.join(landing.path(shape) for shape in parks)
    lit_side = far_side = ''

    for x, y, rx, ry in RISES:
        turns = [math.tau * step / 9 for step in range(9)]
        rough = [(math.cos(turn) * rx * rng.uniform(0.5, 1.1), math.sin(turn) * ry * rng.uniform(0.5, 1.1)) for turn in turns]
        lit_side += landing.path([(x - 6 + a * 0.8, y - 9 + b * 0.8) for a, b in rough])
        far_side += landing.path([(x + 7 + a, y + 13 + b) for a, b in rough])

    lake = landing.path(landing.hand_drawn(LAKE, rng, 1.6))
    whole = f'width="{WIDTH}" height="{HEIGHT}"'
    lines = [route_line(route) for route in ROUTES]
    corridors = ''.join(f'M{x1:.1f} {y1:.1f}L{x2:.1f} {y2:.1f}' for (x1, y1), (x2, y2) in lines)
    dots = ''.join(f'M{x} {y}h0' for x, y in STATIONS.values())
    names = ''.join(
        f'<rect x="{x - 3:.1f}" y="{y - 14}" width="{width + 6:.1f}" height="20" rx="6"/>' for _, x, y, width in name_lines()
    )
    ripples = ''.join(f'M{x - 7:.1f} {y:.1f}q3.5-3.5 7 0t7 0' for x, y in waves)
    glow = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="8"/>' for x, y in lamps)
    turns = [math.tau * step / 32 for step in range(32)]
    winds = ''.join(f'M{COMPASS[0]} {COMPASS[1]}l{1500 * math.cos(turn):.1f} {1500 * math.sin(turn):.1f}' for turn in turns)
    # Lines of water along the coast, each paler than the one inside it. Every mask keeps the outer edge of a wide stroke.
    depths = ((9, 0.6), (18, 0.4), (29, 0.25))
    edges = ''.join(
        f'<mask id="edge{far}"><rect {whole} fill="#fff"/>'
        f'<path d="{coast}" fill="#000" stroke="#000" stroke-width="{2 * far - 1.6}" stroke-linejoin="round"/></mask>'
        for far, _ in depths
    )
    shallows = ''.join(
        f'<path d="{coast}" fill="none" stroke="#5f8fae" stroke-width="{2 * far}" stroke-linejoin="round" mask="url(#edge{far})" opacity="{opacity}"/>'
        for far, opacity in depths
    )

    def quiet(name, left):
        """A mask that leaves this much of what is drawn along the routes."""
        return (
            f'<mask id="{name}"><rect {whole} fill="#fff"/><g filter="url(#soft)" fill="{left}" stroke="{left}" stroke-linecap="round">'
            f'<path d="{corridors}" stroke-width="44"/><path d="{dots}" stroke-width="52"/><g stroke="none">{names}</g></g></mask>'
        )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600" viewBox="0 0 {WIDTH} {HEIGHT}">
<defs><style>@font-face{{font-family:Sign;src:url({data_address(FONT, 'font/woff2')})}}text{{font-family:Sign}}</style>{landing.DEFS}
{landing.stain('teal', 31, 0.007, '#1d5a6b', 2.4, 0.46)}{landing.stain('night', 12, 0.006, '#050b1a', 2.6, 0.48)}
{landing.stain('moss', 41, 0.008, '#2a5c55', 2.6, 0.48)}{landing.stain('dusk', 52, 0.007, '#45386a', 2.4, 0.5)}{landing.stain('pale', 63, 0.011, '#4a6696', 2.2, 0.5)}
<filter id="soft"><feGaussianBlur stdDeviation="2.5"/></filter><filter id="broad"><feGaussianBlur stdDeviation="13"/></filter><filter id="wide"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="cast" x="-0.02" y="-0.02" width="1.04" height="1.04"><feDropShadow dx="1.2" dy="2.4" stdDeviation="1.1" flood-color="{SHADE}" flood-opacity="0.75"/></filter>
<linearGradient id="rise" x1="0.25" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#6b9c98"/><stop offset="0.4" stop-color="#33616c"/><stop offset="1" stop-color="#1c3352" stop-opacity="0"/></linearGradient>
<clipPath id="land"><path d="{coast}"/></clipPath><mask id="water"><rect {whole} fill="#fff"/><path d="{coast}" fill="#000"/></mask>
{edges}{quiet('calm', '#161616')}{quiet('span', '#404040')}{quiet('clear', '#000')}</defs>
<rect {whole} fill="{SEA}"/><rect {whole} filter="url(#teal)" opacity="0.55"/><rect {whole} filter="url(#night)" opacity="0.6"/>
<path d="{coast}" fill="none" stroke="#2c6680" stroke-width="30" filter="url(#wide)" opacity="0.4"/>
<g mask="url(#clear)"><g mask="url(#water)"><path d="{winds}" stroke="{INK}" stroke-width="0.7" opacity="0.22"/></g>{shallows}</g>
<path d="{ripples}" fill="none" stroke="#7fa3c4" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
<path d="{coast}" fill="{SHADE}" transform="translate(3 6)" filter="url(#soft)" opacity="0.7"/>
<path d="{coast}" fill="{LAND}"/><path d="{coast}" fill="#22406a" filter="url(#wash)" opacity="0.3"/>
<g clip-path="url(#land)"><rect {whole} filter="url(#moss)" opacity="0.5"/><rect {whole} filter="url(#dusk)" opacity="0.28"/><rect {whole} filter="url(#pale)" opacity="0.18"/>
<g filter="url(#broad)"><path d="{far_side}" fill="{SHADE}" opacity="0.42"/><path d="{lit_side}" fill="#4d7d90" opacity="0.19"/></g>
<path d="{green}" fill="#1d4d44" filter="url(#wash)" opacity="0.8"/></g>
<path d="{corridors}" fill="none" stroke="{SEA}" stroke-width="46" stroke-linecap="round" filter="url(#blur)" opacity="0.18"/>
<path d="{lake}" fill="#0f2442"/><path d="{lake}" fill="#1f5570" filter="url(#wash)" opacity="0.6"/><path d="{lake}" fill="none" stroke="{INK}" stroke-width="1.3" filter="url(#pen)"/>
<path d="{coast}" fill="none" stroke="{SHADE}" stroke-width="3.4" stroke-linejoin="round" opacity="0.75"/>
<g mask="url(#calm)"><path d="{coast}" fill="none" stroke="{INK}" stroke-width="2" stroke-linejoin="round" filter="url(#pen)"/></g>
<g fill="{LAMP}" filter="url(#blur)" opacity="0.42">{glow}</g>
<g stroke="{INK}" stroke-width="0.75" stroke-linejoin="round" stroke-linecap="round" filter="url(#cast)"><g filter="url(#pen)">{scenery}</g></g>
<g mask="url(#span)"><g stroke="{INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" transform="matrix(0.686 0.187 0 0.68 76.6 143.2)" filter="url(#cast)">
{landing.bridge('#5a6890', '#8a9abb', '#46557f', '#41507a', '#8a4a45', '#6a7aa0', '#34436c', (0.27, 0.63))}</g></g>
<g stroke="{INK}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"><g filter="url(#cast)">{''.join(boats)}</g>{compass(*COMPASS, 44)}{sign(918, 686, 250, 96)}</g>
</svg>'''


def with_grain(picture):
    """Lays the paper tile over the picture, as large as on a sheet of the platform: 1024 pixels on 512 units."""
    tile = np.asarray(Image.open(PAPER_TILE).convert('L'), float)
    grain = np.tile(tile / np.median(tile), (2, 3))[: picture.height, : picture.width, None]

    return Image.fromarray(np.clip(np.rint(np.asarray(picture, float) * (1 + GRAIN * (grain - 1))), 0, 255).astype(np.uint8))



def routes_and_names():
    """Today's routes, stations, names and area names, as in board-shapes.tsx, to look at together with the picture."""
    parts = []

    for route in ROUTES:
        start, end = route_line(route)
        length = math.dist(start, end) - 2 * STATION_GAP
        car = (length - 4 * (route['length'] - 1)) / route['length']
        angle = math.degrees(math.atan2(end[1] - start[1], end[0] - start[0]))
        slots = ''.join(f'<rect x="{index * (car + 4):.2f}" y="-5" width="{car:.2f}" height="10" rx="2"/>' for index in range(route['length']))
        parts.append(
            f'<g transform="translate({start[0]:.2f} {start[1]:.2f}) rotate({angle:.2f}) translate({STATION_GAP} 0)" fill="{colour_of(route)}">{slots}</g>'
        )

    parts += [
        f'<g transform="translate({x} {y})"><circle r="13.5" fill="#fff"/><circle r="12" fill="{SEA}"/><circle r="9" fill="#fff"/></g>'
        for x, y in STATIONS.values()
    ]
    parts += [f'<text x="{x:.1f}" y="{y}">{text}</text>' for text, x, y, _ in name_lines()]
    parts += [
        f'<text x="{x}" y="{y + 6 - 9 * (len(lines) - 1) + 18 * index}" text-anchor="middle" class="area" '
        f'style="font-size:{size}px;letter-spacing:{spacing}em;font-style:{"italic" if leans else "normal"}">{line}</text>'
        for lines, x, y, size, spacing, leans in area_names()
        for index, line in enumerate(lines)
    ]

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600" viewBox="0 0 {WIDTH} {HEIGHT}">'
        f'<style>@font-face{{font-family:Sign;src:url({data_address(FONT, "font/woff2")})}}text{{font:{NAME_SIZE}px Sign;fill:#fff;'
        f'stroke:{SEA};stroke-width:5px;stroke-linejoin:round;paint-order:stroke}}.area{{fill:#ccd9e6;stroke:none}}</style>{"".join(parts)}</svg>'
    )


# --- Files --------------------------------------------------------------------


def colour_of(route):
    return landing.COLOURS[route['type'] or 'any']


def along_routes(scale):
    """The pixels within reach of every route."""
    return [(route, np.flatnonzero(distances(route_line(route), scale) <= MEASURED)) for route in ROUTES]


def least_contrast(pixels, places):
    """The lowest contrast of a route with the lightest pixel along it, and which route that is."""
    levels = np.arange(256) / 255
    light = np.where(levels <= 0.04045, levels / 12.92, ((levels + 0.055) / 1.055) ** 2.4)[pixels] @ (0.2126, 0.7152, 0.0722)
    light = light.ravel()

    return min(
        (contrast(luminance(bytes.fromhex(colour_of(route)[1:])), light[place].max()), route['id']) for route, place in places
    )


def main():
    if len(sys.argv) > 2:
        sys.exit(__doc__)
    if not FONT.is_file() or hashlib.sha256(FONT.read_bytes()).hexdigest() != FONT_SHA256:
        sys.exit(f'STOP: {FONT} is missing or another version. Source: resources/art/landing/SOURCES.md')

    size = FILES[-1][:2]
    rows, problems = [], []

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
            places = along_routes(width // WIDTH)

            for suffix, limit in (('.avif', most), ('.webp', most * 5 // 4)):
                target = Path(temporary) / f'board-{width}{suffix}'
                quality = encode_within(source, target, limit)
                pixels, size = decode(target), target.stat().st_size

                if pixels.shape != (height, width, 3):
                    sys.exit(f'STOP: {target.name} does not decode to {width} x {height}. Nothing was written.')

                lowest, where = least_contrast(pixels, places)
                rows.append((target, f'{size:>9,}{limit:>9,}{quality:>9}{lowest:>10.2f}  {where}'))

                if lowest < MIN_CONTRAST + MARGIN:
                    problems.append(f'{target.name}: {where} has {lowest:.2f}:1 against the map, at least {MIN_CONTRAST + MARGIN:.2f}')
                if has_metadata(target):
                    problems.append(f'{target.name}: has metadata')

        print(f'{"file":<16}{"bytes":>9}{"limit":>9}{"quality":>9}{"contrast":>10}  lowest for')

        for target, row in rows:
            print(f'{target.name:<16}{row}')
        for path in INPUTS:
            print(f'{path.name}: {hashlib.sha256(path.read_bytes()).hexdigest()}')
        if problems:
            sys.exit('STOP: nothing was written.\n  ' + '\n  '.join(problems))
        # One by one: a run broken off here leaves a mix, which a new run repairs.
        for target, _ in rows:
            move(target, OUTPUT / target.name)


if __name__ == '__main__':
    main()
