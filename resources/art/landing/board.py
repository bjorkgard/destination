"""Draws the printed game board and the ticket for the landing page scene (T17).

Run from the project root, on macOS with Google Chrome in /Applications:

    python3 resources/art/landing/board.py <folder for the pictures>

It writes board.png (4096 x 2731) and ticket.png (2048 x 1024, clear outside the paper and in the punched hole).
Everything is our own drawing. Land, stations, routes and colours are read from the game's own files.
A point of the game board (1200 x 800) is at ((x + 45) * 4096 / 1290, (y + 30) * 4096 / 1290) pixels in board.png.
"""

import json
import math
import random
import re
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

BOARD_SIZE = (4096, 2731)
TICKET_SIZE = (2048, 1024)

PAPER = '#f3e9d2'
INK = '#3a2a22'
WATER = '#6fa5b6'

# The printed frame, in board units. The map fills it, and the paper is bare outside.
LEFT, TOP, RIGHT, BOTTOM = -25, -10, 1225, 810

# A harbour basin between Eriksberg and Lindholmen, in place of this corner of the coast in land.ts.
BASIN_AT = (412, 318)
BASIN = [(450, 322), (442, 284), (420, 270), (388, 278), (380, 304), (382, 330)]

STATION_GAP = 14
CAR_GAP = 3.5
CAR_HEIGHT = 14
PARALLEL_SHIFT = 9.5

GAME_MAP = json.loads((ROOT / 'resources/maps/goteborg.json').read_text())
STATIONS = {station['id']: (station['x'], station['y']) for station in GAME_MAP['stations']}
CSS = (ROOT / 'resources/css/app.css').read_text()
COLOURS = dict(re.findall(r'--color-type-(\w+): (#[0-9a-f]{6});', CSS))


# --- Shapes -----------------------------------------------------------------


def read_shapes(name):
    """The polygons and ellipses of one list in land.ts, as lists of corners."""
    source = (ROOT / 'resources/js/lib/land.ts').read_text()
    block = re.search(rf'export const {name}: BoardShape\[\] = \[\n(.*?)\n\];', source, re.S)[1]
    shapes = []

    for kind, body in re.findall(r'^    (polygon|ellipse)\((.*?)\),(?=\n    \w|\Z)', block, re.S | re.M):
        if kind == 'ellipse':
            x, y, rx, ry = map(float, body.split(','))
            turns = [math.tau * step / 12 for step in range(12)]
            shapes.append([(x + rx * math.cos(turn), y + ry * math.sin(turn)) for turn in turns])
        else:
            corners = re.findall(r"at\((\d+), (\d+)\)|'([a-z-]+)'", body)
            # A decimal or negative at() does not match above, and would be dropped without a word.
            assert len(corners) == len(re.findall(r"at\(|'[^']*'", body)), f'{name} in land.ts has a new form'
            shapes.append([STATIONS[station] if station else (float(x), float(y)) for x, y, station in corners])

    assert len(shapes) == len(re.findall(r'polygon\(|ellipse\(', block)), f'{name} in land.ts has a new form'
    assert all(len(shape) > 2 for shape in shapes), f'{name} in land.ts has a new form'

    return shapes


def past_frame(corners):
    """Leads the corners on the edge of the game board out past the printed frame."""
    moved = []

    for index, (x, y) in enumerate(corners):
        out = (1300 if x >= 1200 else x, -90 if y <= 0 else 890 if y >= 800 else y)
        neighbours = [corners[index - 1], corners[(index + 1) % len(corners)]]
        # The coast stays straight on its way out, so the old corner is kept on the side it comes from.
        inner = [0 < nx < 1200 and 0 < ny < 800 for nx, ny in neighbours]
        moved += [(x, y)] if out == (x, y) else [(x, y)] * inner[0] + [out] + [(x, y)] * inner[1]

    return moved


def hand_drawn(corners, rng, wobble):
    """A smooth closed line through the corners, with the small bays of a drawn coast."""
    points = []
    count = len(corners)
    phases = [(rng.uniform(0, math.tau), rng.uniform(0.09, 0.3)) for _ in range(4)]
    travelled = 0

    for index in range(count):
        before, start, end, after = (corners[(index + step) % count] for step in (-1, 0, 1, 2))
        length = math.dist(start, end)
        steps = max(2, round(length / 4))

        for step in range(steps):
            t = step / steps
            x, y = (
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
                for a, b, c, d in zip(before, start, end, after)
            )
            swing = sum(math.sin(phase + pace * (travelled + length * t)) for phase, pace in phases)
            swing *= wobble / 2 * min(1, 6 * t, 6 * (1 - t))
            points.append((x - (end[1] - start[1]) / length * swing, y + (end[0] - start[0]) / length * swing))

        travelled += length

    return points


def path(points, closed=True):
    return 'M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in points) + ('Z' if closed else '')


def is_inside(point, polygon):
    x, y = point
    inside = False

    for (x1, y1), (x2, y2) in zip(polygon, polygon[1:] + polygon[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside

    return inside


def distance_to_line(point, start, end):
    (px, py), (ax, ay), (bx, by) = point, start, end
    length = (bx - ax) ** 2 + (by - ay) ** 2
    t = max(0, min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / length))

    return math.dist(point, (ax + t * (bx - ax), ay + t * (by - ay)))


# --- Things on the map --------------------------------------------------------


WALLS = ['#f1dcae', '#eccf9b', '#f4e6cb', '#e6c3a0']
ROOFS = ['#b9694b', '#c07a55', '#a85c46', '#8c7f7a']
LEAVES = ['#8fa36c', '#7d9665', '#a3ab72', '#6f8a63']


def house(x, y, rng, walls=WALLS, side='#cfae8a', roofs=ROOFS, windows=''):
    """Windows is more attributes for the windows, which else have the colour of the line around them."""
    width, depth, height = rng.uniform(9, 14), rng.uniform(5, 7), rng.uniform(6, 10)
    wall = rng.choice(walls)
    roof = rng.choice(roofs)
    x -= width / 2
    lift = 5

    return (
        f'<path d="M{x} {y}v{-height}h{width}v{height}Z" fill="{wall}"/>'
        f'<path d="M{x + width} {y}v{-height}l{depth / 2} {-lift}l{depth / 2} {lift - 2}v{height - 1}Z" fill="{side}"/>'
        f'<path d="M{x - 1} {y - height}l{depth / 2} {-lift}h{width}l{-depth / 2 + 1} {lift}Z" fill="{roof}"/>'
        f'<path d="M{x + width * 0.25} {y - height + 2.5}v2.5M{x + width * 0.5} {y - height + 2.5}v2.5'
        f'M{x + width * 0.75} {y - height + 2.5}v2.5" stroke-width="1.1"{windows}/>'
    )


def tree(x, y, rng, leaves=LEAVES):
    size = rng.uniform(4, 6.5)
    leaf = rng.choice(leaves)
    crown = [
        (x + math.cos(turn) * size * rng.uniform(0.85, 1.1), y - size * 1.5 + math.sin(turn) * size * rng.uniform(0.85, 1.1))
        for turn in (math.tau * step / 9 for step in range(9))
    ]

    return (
        f'<path d="M{x} {y}v{-size}" stroke-width="1.2"/><path d="{path(crown)}" fill="{leaf}"/>'
        f'<path d="M{x + size * 0.2} {y - size * 0.8}q{size * 0.6} {-size * 0.2} {size * 0.5} {-size * 0.8}" fill="none"/>'
    )


def sailing_boat(x, y, size, sail, hull='#a8653f', jib='#f7efdc'):
    return (
        f'<g transform="translate({x} {y}) scale({size})">'
        f'<path d="M-13 0h26q-3 7-8 7h-11q-5 0-7-7Z" fill="{hull}"/>'
        f'<path d="M1-2V-31Q13-15 14-3Z" fill="{sail}"/><path d="M-2-3V-26Q-10-12-11-3Z" fill="{jib}"/>'
        '<path d="M0 0V-33M-20 9q5-3 10 0t10 0t10 0t10 0" fill="none"/></g>'
    )


def steamer(x, y, hull='#3f6b6a', cabin='#f7efdc', bridge_deck='#e9d6ae', funnel='#b9523c', windows=''):
    return (
        f'<g transform="translate({x} {y})">'
        f'<path d="M-24-6H25L19 5H-20Z" fill="{hull}"/><path d="M-16-6v-6h30v6Z" fill="{cabin}"/><path d="M-10-12v-5h18v5Z" fill="{bridge_deck}"/>'
        f'<path d="M-3-17v-9h6v9Z" fill="{funnel}"/><path d="M-12-9H11M17-6V-22M-18-6V-20" stroke-width="1.1"{windows}/></g>'
    )


def bridge(pier='#d9ccb4', leg_light='#efe4cd', leg_shade='#b9a68c', road_top='#d8c8ab', road_side='#a9523c', beam='#d2c0a2', foot='#cbbb9e', towers=(0.3, 0.77)):
    """The Älvsborg bridge over the mouth of the river, seen from above at an angle, so that its outline is clear."""
    start, end = (158, 346), (352, 494)
    tower_height, clearance, deck_depth = 76, 26, 7

    def deck(t):
        return (
            start[0] + (end[0] - start[0]) * t,
            start[1] + (end[1] - start[1]) * t - 9 * math.sin(math.pi * t),
        )

    def cable(t):
        """The height of the cable over the deck."""
        first, second = towers

        if t < first:
            return tower_height * (t / first) ** 1.35
        if t > second:
            return tower_height * ((1 - t) / (1 - second)) ** 1.35

        middle = (first + second) / 2

        return 7 + (tower_height - 7) * ((t - middle) / (second - middle)) ** 2

    steps = [step / 80 for step in range(81)]
    road = [deck(t) for t in steps]
    # The far side of the bridge, up and to the right of the near side.
    far = (9, -7)
    parts = []

    for t in (0.06, 0.15, 0.24, 0.88, 0.96):
        x, y = deck(t)
        parts.append(f'<path d="M{x - 2} {y}v{clearance * 0.75}h7v{-clearance * 0.75}Z" fill="{pier}"/>')

    def cable_line(dx, dy):
        return path([(deck(t)[0] + dx, deck(t)[1] + dy - cable(t)) for t in steps], closed=False)

    def hangers(dx, dy):
        return ''.join(
            f'M{deck(t)[0] + dx:.1f} {deck(t)[1] + dy:.1f}v{-cable(t):.1f}' for t in (step / 40 for step in range(3, 38))
        )

    def leg(t, dx, dy):
        x, y = deck(t)
        x, y = x + dx, y + dy

        return (
            f'<path d="M{x - 4.5} {y + clearance}L{x - 3} {y - tower_height - 3}h6L{x + 4.5} {y + clearance}Z" fill="{leg_light}"/>'
            f'<path d="M{x + 1} {y + clearance}V{y - tower_height - 3}h2L{x + 4.5} {y + clearance}Z" fill="{leg_shade}" stroke="none"/>'
        )

    parts.append(f'<path d="{cable_line(*far)}" fill="none" stroke-width="1.6"/>')
    parts.append(f'<path d="{hangers(*far)}" stroke-width="0.5"/>')
    parts += [leg(t, *far) for t in towers]
    parts.append(f'<path d="{path(road + [(x + far[0], y + far[1]) for x, y in reversed(road)])}" fill="{road_top}"/>')
    parts.append(f'<path d="{path(road + [(x, y + deck_depth) for x, y in reversed(road)])}" fill="{road_side}"/>')

    for t in towers:
        x, y = deck(t)

        for height in (tower_height - 3, tower_height * 0.55):
            parts.append(
                f'<path d="M{x} {y - height}l{far[0]} {far[1]}v6l{-far[0]} {-far[1]}Z" fill="{beam}"/>'
            )

        # Its foot in the water.
        parts.append(f'<ellipse cx="{x + 4}" cy="{y + clearance - 2}" rx="15" ry="6" fill="{foot}"/>')
        parts.append(leg(t, 0, 0))

    parts.append(f'<path d="{hangers(0, 0)}" stroke-width="0.8"/>')
    parts.append(f'<path d="{cable_line(0, 0)}" fill="none" stroke-width="2.6"/>')

    return ''.join(parts)


def routes():
    parts = []

    for route in GAME_MAP['routes']:
        (x1, y1), (x2, y2) = STATIONS[route['from']], STATIONS[route['to']]
        length = math.dist((x1, y1), (x2, y2))
        side = 0 if route['parallel'] is None else -1 if route['id'].endswith('-a') else 1
        shift = side * PARALLEL_SHIFT / length
        angle = math.degrees(math.atan2(y2 - y1, x2 - x1))
        colour = COLOURS[route['type'] or 'any']
        car = (length - 2 * STATION_GAP - CAR_GAP * (route['length'] - 1)) / route['length']
        slots = ''.join(
            f'<rect x="{index * (car + CAR_GAP):.2f}" y="{-CAR_HEIGHT / 2}" width="{car:.2f}" height="{CAR_HEIGHT}" rx="2.5"/>'
            for index in range(route['length'])
        )
        parts.append(
            f'<g transform="translate({x1 - (y2 - y1) * shift:.2f} {y1 + (x2 - x1) * shift:.2f}) rotate({angle:.2f}) translate({STATION_GAP} 0)">'
            f'<g fill="{PAPER}" stroke="{PAPER}" stroke-width="4">{slots}</g>'
            f'<g fill="{colour}" stroke="{INK}" stroke-width="1.1">{slots}</g></g>'
        )

    return ''.join(parts)


# --- Paper and paint ----------------------------------------------------------


def stain(name, seed, frequency, colour, strength, cut):
    """A filter that fills its area with uneven paint. The noise is centred on 0.5, and cut is where the paint starts."""
    red, green, blue = (int(colour[start : start + 2], 16) / 255 for start in (1, 3, 5))

    return (
        f'<filter id="{name}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">'
        f'<feTurbulence type="fractalNoise" baseFrequency="{frequency}" numOctaves="5" seed="{seed}"/>'
        f'<feColorMatrix values="0 0 0 0 {red} 0 0 0 0 {green} 0 0 0 0 {blue} {strength} 0 0 0 {-strength * cut}"/>'
        '<feComposite in2="SourceAlpha" operator="in"/></filter>'
    )


DEFS = (
    # Fibres, in every sheet of paper.
    stain('fibre', 3, 0.9, '#5a3f22', 0.9, 0.42)
    + stain('light', 11, 0.012, '#fffaf0', 2.4, 0.5)
    + stain('ochre', 5, 0.009, '#cf9c50', 1.8, 0.47)
    + stain('sage', 23, 0.008, '#8fa06a', 2.6, 0.5)
    + stain('deep', 8, 0.011, '#2f6f86', 2.6, 0.46)
    # Lines drawn with a pen.
    + '<filter id="fine-pen" x="-0.05" y="-0.05" width="1.1" height="1.1"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4"/>'
    '<feDisplacementMap in="SourceGraphic" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter>'
    '<filter id="pen" x="-0.05" y="-0.05" width="1.1" height="1.1"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="4"/>'
    '<feDisplacementMap in="SourceGraphic" scale="1.8" xChannelSelector="R" yChannelSelector="G"/></filter>'
    # Watercolour is darkest where it dried, along its edge.
    '<filter id="wash" x="-0.05" y="-0.05" width="1.1" height="1.1" color-interpolation-filters="sRGB">'
    '<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="9"/>'
    '<feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G" result="shape"/>'
    '<feGaussianBlur stdDeviation="4" result="soft"/>'
    '<feComposite in="shape" in2="soft" operator="arithmetic" k1="-0.55" k2="1.1"/></filter>'
    '<filter id="blur"><feGaussianBlur stdDeviation="7"/></filter>'
)


def board():
    rng = random.Random(17)
    shapes = read_shapes('LAND')
    corner = shapes[0].index(BASIN_AT)
    shapes[0][corner : corner + 1] = BASIN
    land = [hand_drawn(past_frame(shape), rng, 1.6) for shape in shapes]
    parks = [hand_drawn(shape, rng, 2) for shape in read_shapes('PARKS')]
    lines = [(STATIONS[route['from']], STATIONS[route['to']]) for route in GAME_MAP['routes']]
    coast = ''.join(path(shape) for shape in land)
    green = ''.join(path(shape) for shape in parks)
    frame = f'x="{LEFT}" y="{TOP}" width="{RIGHT - LEFT}" height="{BOTTOM - TOP}"'

    def is_free(point, space):
        return (
            LEFT + 16 < point[0] < RIGHT - 16
            and TOP + 24 < point[1] < BOTTOM - 10
            and all(math.dist(point, station) > 22 + space for station in STATIONS.values())
            and all(distance_to_line(point, *line) > 15 + space for line in lines)
        )

    drawn = []
    ripples = []

    for _ in range(9000):
        point = (rng.uniform(LEFT, RIGHT), rng.uniform(TOP, BOTTOM))
        x, y = point
        ground = (x, y - 6)
        is_land = any(is_inside(ground, shape) for shape in land)

        if not is_land:
            if is_free(point, 0) and all(math.dist(point, other) > 34 for other in ripples):
                ripples.append(point)
            continue

        near_shore = min(math.dist(ground, corner) for shape in land for corner in shape) < 12
        near_bridge = 115 < x < 375 and 250 < y < 530

        if near_shore or near_bridge or not is_free(ground, 3):
            continue

        in_park = any(is_inside(point, shape) for shape in parks)
        in_town = rng.random() < 1.15 - math.dist(point, (680, 420)) / 420
        spacing = 17 if in_town else 14 if in_park else 25

        if all(math.dist(point, other[:2]) > spacing for other in drawn):
            drawn.append((x, y, house if in_town and not in_park else tree))

    scenery = ''.join(draw(x, y, rng) for x, y, draw in sorted(drawn, key=lambda item: item[1]))
    waves = ''.join(f'M{x - 7:.1f} {y:.1f}q3.5-3.5 7 0t7 0' for x, y in ripples)
    rings = ''.join(
        f'<g transform="translate({x} {y})"><circle r="15.5" fill="{PAPER}"/><circle r="13.5" fill="{INK}"/><circle r="9" fill="#fbf5e6"/></g>'
        for x, y in STATIONS.values()
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{BOARD_SIZE[0]}" height="{BOARD_SIZE[1]}" viewBox="-45 -30 1290 {1290 * BOARD_SIZE[1] / BOARD_SIZE[0]}">
<defs>{DEFS}<clipPath id="frame"><rect {frame} rx="10"/></clipPath><clipPath id="land"><path d="{coast}"/></clipPath></defs>
<rect x="-45" y="-30" width="1290" height="861" fill="{PAPER}"/>
<g clip-path="url(#frame)">
<rect {frame} fill="{WATER}"/><rect {frame} filter="url(#deep)" opacity="0.75"/><rect {frame} filter="url(#light)" opacity="0.35"/>
<path d="{coast}" fill="none" stroke="#dcebe4" stroke-width="12" filter="url(#blur)" opacity="0.6"/>
<path d="{waves}" fill="none" stroke="#25566b" stroke-width="1.1" stroke-linecap="round" opacity="0.6"/>
<path d="{coast}" fill="#f1e4c6"/><path d="{coast}" fill="#e2cb98" filter="url(#wash)" opacity="0.7"/>
<g clip-path="url(#land)"><rect {frame} filter="url(#ochre)" opacity="0.6"/><rect {frame} filter="url(#sage)" opacity="0.75"/>
<path d="{green}" fill="#93ab72" filter="url(#wash)"/></g>
<path d="{coast}" fill="none" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round" filter="url(#pen)"/>
<g stroke="{INK}" stroke-width="0.7" stroke-linejoin="round" stroke-linecap="round" filter="url(#pen)">{scenery}</g>
<g stroke="{INK}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" filter="url(#pen)">{bridge()}{sailing_boat(60, 470, 1.15, '#d98a5a')}{sailing_boat(125, 560, 0.85, '#f7efdc')}{sailing_boat(20, 610, 0.8, '#e2b65c')}{steamer(473, 372)}</g>
{routes()}{rings}
</g>
<g fill="none" stroke="{INK}"><rect {frame} rx="10" stroke-width="2.4"/><rect x="{LEFT - 6}" y="{TOP - 6}" width="{RIGHT - LEFT + 12}" height="{BOTTOM - TOP + 12}" rx="14" stroke-width="0.9"/></g>
<rect x="-45" y="-30" width="1290" height="861" filter="url(#fibre)" opacity="0.32"/>
</svg>'''


# --- Ticket -------------------------------------------------------------------


def rosette(cx, cy, radius, waves, depth):
    """The turned line of an old banknote: many waves around a circle, each a little further on."""
    lines = []

    for ring in range(9):
        turns = [math.tau * step / 360 for step in range(360)]
        lines.append(
            path(
                [
                    (
                        cx + math.cos(turn) * radius * (1 - depth + depth * math.cos(waves * turn + ring * math.tau / 9)),
                        cy + math.sin(turn) * radius * (1 - depth + depth * math.cos(waves * turn + ring * math.tau / 9)),
                    )
                    for turn in turns
                ]
            )
        )

    return ''.join(lines)


def ticket():
    red, brown = '#a2452f', '#5b4030'
    width, height = 1000, 480
    # Small round bites along the two short edges, as if torn from a roll.
    bites = 16
    bite = height / bites
    right = ''.join(f'v{bite / 4}a{bite / 4} {bite / 4} 0 0 0 0 {bite / 2}v{bite / 4}' for _ in range(bites))
    left = ''.join(f'v{-bite / 4}a{bite / 4} {bite / 4} 0 0 0 0 {-bite / 2}v{-bite / 4}' for _ in range(bites))
    # The punched hole turns the other way round, so it is empty.
    sheet = f'M12 16H{width + 12}{right}H12{left}ZM838 335a27 27 0 1 0 54 0a27 27 0 1 0-54 0Z'

    band = ''.join(
        path([(58 + step * 2, y + 7 * math.sin(step * 0.21 + phase)) for step in range(325)], closed=False)
        for y in (104, 408)
        for phase in (0, math.tau / 3, 2 * math.tau / 3)
    )
    corners = ''.join(
        f'<path transform="translate({x} {y}) scale({sx} {sy})" d="M0 34Q2 2 34 0M8 34Q10 10 34 8M0 0m14 14a6 6 0 1 0 .1 0"/>'
        for x, y, sx, sy in ((58, 58, 1, 1), (708, 58, -1, 1), (58, 454, 1, -1), (708, 454, -1, -1))
    )
    # A small tram with open platforms, like the one on card 1.
    windows = ''.join(f'<path d="M{x} 232v-24q10-10 20 0v24Z" fill="#f1dfb6"/>' for x in (322, 350, 378, 406, 434))
    tram = (
        f'<g stroke="{brown}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none">'
        '<path d="M268 192Q290 178 312 178H464Q486 178 508 192Z" fill="#a2452f"/><path d="M322 178v-10h132v10M392 168L330 136"/>'
        f'<path d="M312 194h152v84H312Z" fill="#d9a441"/>{windows}<path d="M320 244h136v24H320Z"/>'
        '<path d="M276 194v84M500 194v84M276 240h36M464 240h36M286 240v38M298 240v38M476 240v38M488 240v38"/>'
        '<path d="M264 278h248v10H264Z" fill="#a2452f"/>'
        '<g fill="#e7cf9d"><circle cx="350" cy="300" r="15"/><circle cx="426" cy="300" r="15"/></g>'
        '<circle cx="350" cy="300" r="4"/><circle cx="426" cy="300" r="4"/><path d="M216 316H560M232 323H544"/></g>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{TICKET_SIZE[0]}" height="{TICKET_SIZE[1]}" viewBox="0 0 1024 512">
<defs>{DEFS}<clipPath id="sheet"><path d="{sheet}"/></clipPath></defs>
<g clip-path="url(#sheet)">
<rect width="1024" height="512" fill="#e9d5a8"/><rect width="1024" height="512" filter="url(#ochre)" opacity="0.7"/><rect width="1024" height="512" filter="url(#light)" opacity="0.5"/>
<g fill="none" stroke="{red}" filter="url(#fine-pen)">
<g stroke-width="0.8" opacity="0.6"><path d="{rosette(388, 250, 150, 18, 0.16)}{rosette(388, 250, 98, 12, 0.3)}"/><path d="{rosette(138, 256, 52, 10, 0.3)}{rosette(638, 256, 52, 10, 0.3)}"/><path d="{rosette(866, 160, 74, 12, 0.24)}{rosette(866, 160, 38, 8, 0.35)}"/></g>
<path d="{band}" stroke-width="1.5"/>
<rect x="36" y="40" width="694" height="432" rx="6" stroke-width="5"/><rect x="46" y="50" width="674" height="412" rx="4" stroke-width="1.6"/>
<rect x="778" y="40" width="210" height="432" rx="6" stroke-width="5"/><rect x="788" y="50" width="190" height="412" rx="4" stroke-width="1.6"/>
<g stroke-width="2.4">{corners}</g>
<path d="M800 254H966M800 260H966M800 414H966M800 424H966M800 434H966" stroke-width="1.8"/>
</g>
<ellipse cx="388" cy="250" rx="140" ry="92" fill="#ecdab0" opacity="0.88"/>
<g filter="url(#fine-pen)">{tram}</g>
<path d="M754 22V490" stroke="{brown}" stroke-width="3.4" stroke-dasharray="1 9" stroke-linecap="round"/>
<path d="M604 0L598 512" stroke="#7a5832" stroke-width="1.6" opacity="0.45"/><path d="M607 0L601 512" stroke="#fff6df" stroke-width="2.4" opacity="0.6"/>
<path d="{sheet}" fill="none" stroke="#7a5832" stroke-width="16" filter="url(#blur)" opacity="0.6"/>
<rect width="1024" height="512" filter="url(#fibre)" opacity="0.4"/>
</g></svg>'''


# --- Files --------------------------------------------------------------------


def render(svg, size, target):
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / 'print.html'
        source.write_text(
            f'<!doctype html><meta charset="utf-8"><style>body{{margin:0;overflow:hidden}}svg{{display:block}}</style>{svg}'
        )
        target.unlink(missing_ok=True)
        # A profile of its own keeps it away from a Chrome that is already open.
        chrome = subprocess.run(
            [
                CHROME,
                '--headless=new',
                '--disable-gpu',
                '--hide-scrollbars',
                '--force-device-scale-factor=1',
                '--force-color-profile=srgb',
                '--default-background-color=00000000',
                f'--user-data-dir={folder}/profile',
                f'--window-size={size[0]},{size[1]}',
                f'--screenshot={target}',
                source.as_uri(),
            ],
            capture_output=True,
            text=True,
            timeout=300,
        )

    # Chrome sometimes fails while it closes, after the picture is written. So the picture is checked, not the exit status.
    picture = target.read_bytes() if target.exists() else b''

    if not picture.endswith(b'IEND\xaeB`\x82'):
        sys.exit(f'Chrome did not finish {target.name}:\n{chrome.stderr}')

    drawn = struct.unpack('>II', picture[16:24])
    assert drawn == size, f'{target.name} is {drawn}, not {size}'
    print(f'{target} {drawn[0]} x {drawn[1]}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    folder = Path(sys.argv[1]).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    render(board(), BOARD_SIZE, folder / 'board.png')
    render(ticket(), TICKET_SIZE, folder / 'ticket.png')
