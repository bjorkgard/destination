"""Draws the board of Four Fevers (T79): the world in blue on a deep sea, as one picture without routes, cities and names.

Run from anywhere, on macOS with Google Chrome in /Applications, after npm run build, with avifenc, avifdec, cwebp and
dwebp installed, and with numpy and Pillow for Python:

    python3 -I resources/art/four-fevers/map.py <folder for the picture>

It writes all files of the board in resources/games/four-fevers/: land.json, with one SVG path for each region in board
units, which the page fills with one blue while there is no picture, and the picture as map-small and map-large, both as
AVIF and WebP. In the folder it writes map.png, the same picture without loss, 2700 x 1800.

The page draws the rest over it, because it depends on the match or on the window: routes, the discs of the cities, names,
and the frame with the title, which a small window has no room for.

Cities, links and the places of the names are read from the game's own files, so run it again when one of them
changes. It stops, and writes nothing, when the world does not fit them, or when one of the four files, decoded again, is
over its limit or too light under a route, a disc or a name. SOURCES.md has the inputs and the last numbers.
"""

import base64
import io
import json
import math
import random
import re
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from shutil import move

import numpy as np
from PIL import Image, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
GAME = ROOT / 'resources/js/games/four-fevers'
MAP_FILE = ROOT / 'resources/games/four-fevers/map.json'
LAND_FILE = ROOT / 'resources/games/four-fevers/land.json'
PAPER_TILE = ROOT / 'public/materials/paper.webp'

# Python -I does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'landing'))
import board as landing
import encode
WORLD = json.loads(MAP_FILE.read_text())
CITIES = {city['id']: city for city in WORLD['cities']}
LINKS = WORLD['links']

# --- Coasts -------------------------------------------------------------------

# Placed by hand round the cities, in board units. The mainland of the old world is one line, broken where two regions
# meet. It starts at the Arctic coast of the Urals and goes west.
OLD_WORLD = {
    'europe': [
        (796, 34), (780, 42), (764, 32), (752, 26), (746, 38), (740, 48), (731, 40), (738, 27), (730, 15), (712, 8), (690, 5), (668, 4),
        (644, 8), (620, 11), (598, 17), (578, 24), (558, 32), (540, 38), (525, 49), (515, 62), (514, 76), (524, 85), (536, 82), (542, 90),
        (536, 103), (539, 118), (532, 132), (535, 146), (525, 160), (523, 176), (522, 190), (514, 203), (502, 213), (490, 210), (487, 220),
        (470, 221), (462, 229), (475, 236), (486, 245), (488, 258), (480, 265), (462, 262), (440, 257), (418, 256), (406, 264), (404, 284),
        (401, 306), (404, 324), (415, 334), (428, 335), (438, 343), (450, 336), (467, 334), (474, 322), (484, 313), (497, 311), (509, 315),
        (521, 322), (534, 324), (548, 321), (556, 311), (566, 309), (574, 322), (582, 336), (590, 348), (594, 358), (589, 367), (598, 367),
        (602, 355), (611, 357), (607, 346), (597, 334), (589, 320), (584, 306), (592, 299), (602, 304), (610, 316), (618, 330), (624, 342),
        (626, 354), (630, 366), (628, 376), (637, 385), (647, 381), (651, 370), (657, 363), (668, 358), (677, 354), (686, 346), (700, 340),
        (716, 335), (732, 333), (744, 328), (751, 316), (752, 300), (756, 284), (764, 272), (772, 267), (775, 276), (783, 274), (784, 264),
        (792, 262),
    ],
    'caucasus': [(792, 262), (799, 274), (802, 288), (800, 300)],
    'africa-and-the-gulf': [
        (800, 300), (790, 312), (778, 317), (764, 322), (752, 333), (742, 340), (727, 342), (717, 351), (714, 363), (723, 372), (737, 374),
        (750, 371), (764, 374), (772, 385), (769, 398), (758, 407), (743, 402), (728, 400), (714, 405), (696, 409), (676, 406), (660, 400),
        (642, 405), (624, 412), (604, 412), (586, 408), (568, 409), (558, 402), (552, 393), (538, 396), (522, 401), (502, 399), (481, 395),
        (462, 389), (445, 384), (433, 385), (423, 396), (413, 412), (416, 432), (425, 451), (436, 470), (443, 488), (440, 506), (446, 522),
        (454, 538), (466, 556), (478, 575), (492, 593), (506, 607), (522, 613), (538, 616), (552, 611), (566, 617), (578, 629), (582, 647),
        (576, 668), (571, 692), (574, 716), (580, 744), (587, 770), (594, 796), (598, 818), (605, 834), (619, 839), (634, 833), (645, 820),
        (655, 803), (662, 787), (673, 772), (686, 755), (695, 741), (707, 728), (714, 713), (720, 698), (732, 684), (748, 671), (760, 658),
        (762, 643), (755, 631), (741, 622), (726, 614), (715, 604), (713, 592), (722, 579), (729, 563), (719, 556), (704, 547), (701, 537),
        (712, 540), (726, 549), (742, 556), (757, 546), (768, 531), (778, 512), (778, 494), (768, 478), (771, 461), (779, 447), (788, 434),
    ],
    'asia-and-the-pacific': [
        (788, 434), (798, 441), (793, 452), (781, 461), (788, 470), (790, 488), (796, 510), (805, 536), (816, 560), (825, 542), (829, 522),
        (831, 505), (838, 496), (850, 493), (863, 491), (872, 502), (876, 521), (886, 532), (896, 527), (905, 540), (911, 558), (916, 578),
        (923, 599), (929, 620), (937, 637), (948, 638), (955, 624), (953, 606), (950, 588), (949, 570), (956, 556), (965, 542), (969, 522),
        (967, 503), (959, 486), (953, 470), (957, 456), (970, 451), (982, 441), (989, 425), (992, 408), (987, 392), (977, 378), (980, 368),
        (972, 358), (982, 354), (990, 344), (987, 328), (977, 313), (980, 301), (994, 292), (1007, 279), (1015, 262), (1019, 243),
        (1011, 224), (1022, 208), (1044, 200), (1066, 196), (1084, 185), (1096, 170), (1110, 158), (1118, 166), (1115, 188), (1122, 211),
        (1131, 224), (1140, 205), (1146, 184), (1145, 166), (1156, 151), (1171, 139), (1186, 124), (1190, 109), (1178, 98), (1186, 82),
        (1170, 68), (1150, 64), (1128, 56), (1106, 61), (1086, 51), (1062, 54), (1040, 43), (1016, 47), (994, 36), (974, 25), (951, 21),
        (928, 11), (909, 9), (893, 20), (881, 34), (867, 29), (860, 42), (856, 62), (848, 60), (846, 40), (836, 28), (822, 32), (810, 27),
        (796, 34),
    ],
}

# Where two regions meet, from the first to the last point on the coast. Each crosses the land routes about halfway.
URALS = [(796, 34), (799, 60), (792, 88), (784, 116), (783, 146), (787, 176), (785, 204), (791, 230), (792, 262)]
KHORASAN = [(800, 300), (809, 314), (816, 332), (813, 354), (811, 376), (802, 396), (797, 416), (788, 434)]

# Each line is an island or a mainland of its own.
SHORES = {
    'americas': {
        'North and South America': [
            (62, 125), (48, 128), (36, 138), (22, 148), (9, 156), (18, 143), (30, 133), (40, 122), (41, 110),
            (28, 101), (12, 98), (10, 88), (24, 82),
            (15, 71), (28, 60), (20, 48), (36, 40), (56, 33), (80, 38), (104, 44), (128, 47), (150, 55), (170, 63), (190, 60), (208, 69),
            (224, 79), (240, 82), (253, 92), (250, 108), (240, 124), (237, 144), (244, 161), (257, 172), (266, 188), (274, 203), (281, 188),
            (278, 171), (289, 158), (291, 140), (285, 124), (298, 112), (312, 117), (322, 133), (332, 150), (343, 168), (351, 187),
            (346, 203), (330, 210), (316, 221), (327, 231), (337, 246), (346, 262), (342, 276), (330, 286), (314, 292), (300, 296),
            (285, 306), (274, 318), (264, 331), (256, 345), (250, 361), (256, 375), (265, 388), (268, 402), (259, 402), (252, 391),
            (243, 385), (234, 392), (228, 402), (225, 415), (227, 429), (238, 440), (250, 453), (262, 462), (270, 451), (283, 452),
            (287, 466), (281, 480), (291, 488), (299, 500), (303, 513), (318, 511), (333, 516), (346, 511), (360, 520), (378, 530),
            (396, 540), (412, 552), (424, 566), (437, 581), (453, 591), (469, 604), (480, 622), (484, 640), (479, 658), (471, 676),
            (466, 696), (458, 714), (448, 731), (436, 747), (424, 765), (417, 785), (406, 802), (397, 817), (392, 833), (380, 842),
            (365, 841), (361, 853), (351, 859), (352, 870), (342, 877), (341, 890), (331, 889), (323, 875), (317, 855), (314, 832),
            (312, 808), (310, 784), (308, 760), (305, 738), (297, 718), (284, 700), (268, 684), (255, 668), (246, 653), (236, 641),
            (239, 625), (249, 613), (268, 607), (286, 600), (300, 588), (308, 572), (304, 556), (293, 543), (281, 535), (269, 520),
            (258, 504), (244, 486), (228, 474), (211, 464), (200, 448), (192, 430), (183, 414), (172, 402), (164, 384), (158, 363),
            (151, 342), (145, 321), (138, 301), (133, 281), (127, 262), (124, 245), (119, 230), (111, 215), (104, 198), (97, 183),
            (90, 167), (82, 152), (74, 137),
        ],
        'Greenland': [
            (352, 22), (376, 11), (400, 15), (414, 25), (410, 42), (402, 58), (398, 78), (387, 96), (377, 116), (367, 129), (358, 117),
            (352, 99), (345, 81), (350, 63), (340, 49), (335, 33),
        ],
        'Ellesmere': [(296, 23), (317, 12), (330, 20), (319, 34), (302, 39)],
        'Baffin': [(268, 62), (288, 57), (304, 68), (318, 82), (331, 98), (325, 108), (309, 100), (296, 93), (281, 84)],
        'Devon': [(238, 42), (260, 36), (268, 47), (249, 55)],
        'Victoria': [(177, 33), (200, 27), (215, 38), (206, 50), (185, 48)],
        'Banks': [(145, 30), (160, 25), (165, 37), (151, 42)],
        'Newfoundland': [(352, 222), (364, 219), (372, 230), (366, 240), (354, 236)],
        'Cuba': [(295, 409), (308, 402), (324, 401), (340, 407), (356, 417), (351, 425), (334, 424), (318, 424), (304, 418)],
        'Hispaniola': [(367, 424), (380, 422), (391, 430), (383, 438), (369, 434)],
        'Jamaica': [(337, 437), (346, 437), (348, 442), (339, 443)],
        'Puerto Rico': [(400, 434), (408, 434), (408, 439), (401, 439)],
        'Falklands': [(376, 873), (385, 871), (387, 877), (378, 879)],
    },
    'europe': {
        'Iceland': [(424, 53), (435, 46), (450, 44), (464, 50), (469, 62), (460, 74), (444, 80), (428, 76), (419, 66)],
        'Ireland': [(430, 146), (442, 151), (448, 165), (446, 182), (440, 196), (424, 203), (408, 200), (412, 187), (404, 176), (410, 160), (420, 152)],
        'Britain': [
            (471, 91), (484, 89), (490, 99), (482, 108), (492, 116), (489, 130), (495, 146), (503, 159), (505, 171), (496, 180), (500, 193),
            (487, 199), (470, 203), (453, 209), (463, 198), (471, 191), (458, 186), (462, 173), (471, 162), (467, 148), (474, 138),
            (465, 128), (469, 115), (460, 108), (464, 97),
        ],
        'Sicily': [(573, 374), (588, 372), (590, 382), (579, 384)],
        'Sardinia': [(554, 351), (562, 351), (563, 364), (555, 366)],
        'Corsica': [(556, 334), (562, 333), (562, 345), (557, 345)],
        'Svalbard': [(500, 14), (514, 8), (522, 15), (512, 24), (503, 22)],
    },
    'africa-and-the-gulf': {
        'Madagascar': [
            (722, 726), (731, 736), (731, 753), (725, 772), (717, 788), (706, 790), (700, 776), (703, 760), (704, 746), (715, 739),
        ],
        'Socotra': [(752, 574), (761, 573), (760, 578), (753, 579)],
    },
    'asia-and-the-pacific': {
        'Novaya Zemlya': [(796, 20), (806, 11), (822, 4), (828, 9), (814, 16), (803, 24)],
        'Severnaya Zemlya': [(966, 8), (978, 6), (984, 13), (972, 16)],
        'New Siberia': [(1062, 34), (1078, 31), (1084, 38), (1070, 42)],
        'Sakhalin': [(1035, 212), (1042, 210), (1044, 226), (1048, 244), (1043, 250), (1037, 236)],
        'Hokkaido': [(1045, 262), (1058, 253), (1072, 262), (1083, 272), (1074, 285), (1060, 290), (1048, 285)],
        'Honshu': [
            (1054, 297), (1066, 300), (1067, 318), (1059, 337), (1047, 350), (1031, 361), (1014, 367), (1002, 370), (1004, 360),
            (1018, 352), (1032, 343), (1044, 330), (1051, 314),
        ],
        'Shikoku': [(1017, 374), (1028, 370), (1030, 376), (1020, 380)],
        'Kyushu': [(996, 374), (1007, 376), (1006, 390), (996, 394), (991, 383)],
        'Taiwan': [(1005, 421), (1011, 424), (1007, 439), (1001, 434)],
        'Luzon': [(1000, 468), (1010, 466), (1013, 482), (1009, 496), (1015, 506), (1002, 504), (998, 486)],
        'Visayas': [(991, 520), (1006, 513), (1017, 524), (1015, 538), (1002, 544), (991, 537)],
        'Mindanao': [(1012, 556), (1026, 547), (1035, 560), (1027, 574), (1015, 569)],
        'Borneo': [
            (972, 610), (984, 597), (998, 586), (1011, 592), (1013, 608), (1008, 625), (1000, 640), (986, 644), (974, 635), (966, 622),
        ],
        'Sumatra': [(890, 618), (904, 624), (917, 640), (930, 656), (938, 672), (934, 685), (922, 677), (908, 659), (897, 640)],
        'Java': [(948, 686), (962, 686), (978, 690), (994, 693), (991, 700), (974, 701), (958, 698), (949, 693)],
        'Sulawesi': [(1030, 608), (1045, 603), (1041, 614), (1049, 627), (1042, 641), (1036, 628), (1029, 641), (1024, 623)],
        'Timor': [(1014, 699), (1026, 694), (1030, 698), (1019, 704)],
        'New Guinea': [
            (1062, 640), (1076, 636), (1086, 648), (1104, 642), (1124, 650), (1142, 660), (1156, 676), (1168, 691), (1150, 689),
            (1134, 680), (1120, 691), (1104, 689), (1094, 674), (1080, 665), (1067, 656),
        ],
        'Solomons': [(1176, 664), (1185, 670), (1190, 678), (1180, 674)],
        'Sri Lanka': [(828, 573), (838, 569), (848, 582), (849, 596), (838, 604), (827, 597), (823, 584)],
        'Australia': [
            (924, 790), (934, 764), (950, 752), (965, 742), (974, 728), (986, 720), (998, 709), (1013, 710), (1012, 724), (1022, 743),
            (1035, 740), (1039, 722), (1044, 702), (1054, 716), (1058, 733), (1070, 745), (1080, 763), (1080, 783), (1070, 802),
            (1060, 820), (1044, 838), (1026, 838), (1011, 829), (1006, 816), (990, 811), (972, 818), (955, 824), (938, 821), (927, 810),
        ],
        'Tasmania': [(1035, 852), (1046, 850), (1044, 862), (1037, 863)],
        'New Zealand, north': [
            (1129, 811), (1139, 817), (1147, 827), (1161, 832), (1155, 845), (1145, 856), (1134, 851), (1128, 839), (1133, 826),
        ],
        'New Zealand, south': [(1127, 859), (1136, 862), (1124, 876), (1109, 889), (1098, 888), (1107, 874)],
    },
}

# Seas inside the mainland. The land routes to Rotterdam, Addis Ababa and Muscat leave no way out of them.
SEAS = {
    'europe': [
        [
            (648, 22), (633, 30), (621, 44), (612, 58), (603, 72), (596, 86), (587, 98), (576, 104), (570, 114), (574, 126), (569, 138),
            (579, 147), (594, 150), (609, 156), (617, 146), (619, 130), (623, 118), (634, 112), (645, 119), (660, 123), (681, 119),
            (702, 109), (715, 97), (711, 85), (698, 77), (684, 71), (674, 62), (669, 48), (664, 36), (657, 26),
        ],
    ],
    'africa-and-the-gulf': [
        [(701, 452), (708, 447), (716, 461), (722, 479), (728, 499), (721, 504), (712, 489), (706, 470)],
        [(747, 432), (755, 435), (753, 449), (750, 464), (745, 474), (741, 463), (744, 447)],
    ],
}


def rough(corners, rng):
    """A drawn coast through the corners: bays, and small notches on top of them. The corners keep their places."""
    strength = min(1, min(max(axis) - min(axis) for axis in zip(*corners)) / 40)
    points = landing.hand_drawn(corners, rng, 1.8 * strength)
    notch = 0.5 * strength

    return [point if point in corners else (point[0] + rng.gauss(0, notch), point[1] + rng.gauss(0, notch)) for point in points]


def coasts(rng):
    """All closed lines of the coast, and the closed lines round the land of each region."""
    corners = [corner for part in OLD_WORLD.values() for corner in part[:-1]]
    line = rough(corners, rng)
    # Turned the other way round, so that a sea is empty also where a browser fills by the direction of a line.
    seas = {region: [against(rough(sea, rng), line) for sea in inside] for region, inside in SEAS.items()}

    def part(name):
        start, end = (line.index(OLD_WORLD[name][index]) for index in (0, -1))
        return line[start : end + 1] if end > start else line[start:] + line[:1]

    islands = {region: [rough(shore, rng) for shore in shores.values()] for region, shores in SHORES.items()}
    mainland = {
        'americas': [],
        'europe': [part('europe') + URALS[-2:0:-1]],
        'africa-and-the-gulf': [part('africa-and-the-gulf') + KHORASAN[-2:0:-1]],
        'asia-and-the-pacific': [part('asia-and-the-pacific') + URALS[1:-1] + part('caucasus') + KHORASAN[1:-1]],
    }

    water = [sea for inside in seas.values() for sea in inside]
    shores = [shore for inside in islands.values() for shore in inside]

    return [line, *water, *shores], {region: mainland[region] + seas.get(region, []) + islands[region] for region in SHORES}


def against(shape, other):
    """The shape, drawn the other way round than the other one."""

    def turns_right(points):
        return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1])) > 0

    return shape[::-1] if turns_right(shape) == turns_right(other) else shape


# --- The world has to fit the game ----------------------------------------------


def read_path(path):
    """The closed lines of a path in land.json. The checks read what the page gets, not what was drawn."""
    return [np.array(re.findall(r'(-?[\d.]+) (-?[\d.]+)', line), float) for line in path.split('Z')[:-1]]


def is_in(points, shapes):
    """Which of the points lie in the shapes, where a shape in another one is a hole."""
    x, y = np.asarray(points, float).T
    inside = np.zeros(len(x), bool)

    for shape in shapes:
        for (x1, y1), (x2, y2) in zip(shape, np.roll(shape, -1, axis=0)):
            if y1 != y2:
                inside ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)

    return inside


def link_lines(link):
    """The lines of a link on the map: two for one that goes over the edge. A point for every half unit."""
    start, end = ((CITIES[link[side]]['x'], CITIES[link[side]]['y']) for side in ('from', 'to'))

    if 'edges' in link:
        bends = [(city, None, tuple(edge)) for city, edge in zip((start, end), link['edges'])]
    else:
        bends = [(start, tuple(link['curve']) if 'curve' in link else None, end)]

    lines = []

    for first, bend, last in bends:
        # A straight line is a curve with its control point in the middle.
        bend = bend or tuple((a + b) / 2 for a, b in zip(first, last))
        count = math.ceil(2 * (math.dist(first, bend) + math.dist(bend, last))) + 1
        t = np.linspace(0, 1, count)[:, None]
        lines.append((1 - t) ** 2 * np.array(first) + 2 * t * (1 - t) * np.array(bend) + t**2 * np.array(last))

    return lines


LEAST_WATER = 20


def longest_water(line, is_land):
    """The length of the longest stretch of a line that no land breaks."""
    longest = stretch = 0

    for index, length in enumerate(np.hypot(*np.diff(line, axis=0).T)):
        stretch = 0 if is_land[index] or is_land[index + 1] else stretch + length
        longest = max(longest, stretch)

    return longest


def world_problems(land):
    """What is wrong with the land of land.json."""
    shapes = {region: read_path(path) for region, path in land.items()}
    everything = [shape for region in shapes.values() for shape in region]
    problems = [
        f'{name} does not lie on the land of {city["region"]}'
        for name, city in CITIES.items()
        if not is_in([(city['x'], city['y'])], shapes[city['region']]).all()
    ]

    for link in LINKS:
        name = f'{link["from"]} to {link["to"]}'

        for line in link_lines(link):
            is_land = is_in(line, everything)

            if link['kind'] == 'land' and not is_land.all():
                x, y = line[np.argmin(is_land)]
                problems.append(f'the land route {name} runs into water at {x:.0f}, {y:.0f}')
            if link['kind'] == 'sea' and (water := longest_water(line, is_land)) < LEAST_WATER:
                problems.append(f'the sea route {name} has {water:.0f} units of open water in one stretch, at least {LEAST_WATER}')

    return problems


# --- Calm ground ----------------------------------------------------------------


def constant(file, pattern):
    """A number from the code of the page."""
    found = re.search(pattern, (GAME / file).read_text())
    if not found:
        sys.exit(f'STOP: {pattern} is not in {file} any more. Read it here in the same way.')

    return float(found[1])


# The board goes on past the map on both sides. A small window shows only the map, without the frame.
LEFT, WIDTH, HEIGHT, MAP_LEFT, MAP_WIDTH = (
    int(constant('lib/map-view.ts', rf'{part}: BoardPart = [^}}]*{side}: (-?\d+)'))
    for part, side in (('BOARD', 'left'), ('BOARD', 'width'), ('BOARD', 'height'), ('MIDDLE', 'left'), ('MIDDLE', 'width'))
)
GAP_BESIDE = constant('lib/map-view.ts', r'NAME_GAP = \{ beside: ([\d.]+)')
GAP_ABOVE = constant('lib/map-view.ts', r'NAME_GAP = \{ beside: [\d.]+, above: ([\d.]+)')
NAME_LINE = constant('lib/city-picture.ts', r'NAME_LINE = (\d+)')
EDGE_UNDER = constant('lib/city-picture.ts', r'EDGE_NAME_GAP = \{ under: (\d+)')
EDGE_OVER = constant('lib/city-picture.ts', r'EDGE_NAME_GAP = \{ under: \d+, over: (\d+)')
BOARD_UNDER = constant('lib/city-picture.ts', r'BOARD_NAME_GAP = \{ under: (\d+)')
BOARD_ABOVE = constant('lib/city-picture.ts', r'BOARD_NAME_GAP = \{ under: \d+, above: (\d+)')
BOARD_INSIDE = constant('lib/city-picture.ts', r'BOARD_NAME_GAP = \{ under: \d+, above: \d+, inside: (\d+)')
# Left, top, right and bottom of what stands in a city, from its middle in board units: its disc, and the most.
DOT, LARGEST = (
    tuple(constant('lib/city-picture.ts', rf'{name}: Sides = \[{r"(?:-?\d+), " * index}(-?\d+)') for index in range(4))
    for name in ('DOT', 'LARGEST')
)
NAME_SIZE = constant('components/world-map.tsx', r'data-layer="names"\s+fontSize=\{(\d+)\}')
OUTLINE = constant('components/world-map.tsx', r'data-layer="names"[^>]*?strokeWidth=\{([\d.]+)\}')

# From the lowest scale with names. They keep their size in pixels, so closer than 1.5 they lie inside these.
SCALES = (constant('lib/map-view.ts', r'NAMES_SCALE = ([\d.]+)'), 0.75, 1, 1.5)
# In units. So far from a route and from the middle of a city the land gets no more light than it needs.
ROUTE_SPACE, CITY_SPACE = 16, 34
# So far from the middle of a route and of a city the coast line stays dark too, and the contrast is measured.
ROUTE_CLEAR, CITY_CLEAR = 5, 33


def name_font():
    """The font of the page, which npm run build puts there."""
    found = sorted((ROOT / 'public/build/assets').glob('familjen-grotesk-600-normal-*.woff2'))
    if not found:
        sys.exit('STOP: public/build has no Familjen Grotesk. Run npm run build first.')

    return found[0]


# Ten times as large, because the widths of a small font are rounded.
FONT = ImageFont.truetype(name_font(), NAME_SIZE * 10)
SWEDISH = json.loads((ROOT / 'lang/sv.json').read_text())


def text_width(text):
    return FONT.getlength(text) / 10


def names_at(scale, is_swedish=False, box=DOT):
    """Each city name where the page draws it: its text, its side, its left end and top in pixels from the start of the
    map, and its width. As CityName in world-map.tsx and namePlace in map-view.ts, for a city whose box is this one."""
    left, top, right, bottom = (part * scale for part in box)

    for city in WORLD['cities']:
        side, push = city['label']['side'], city['label']['push']
        # A city that is not in names.ts has one name in both languages, and none of those is in sv.json.
        name = SWEDISH.get(city['name'], city['name']) if is_swedish else city['name']
        width = text_width(name)
        beside = (top + bottom) / 2 - NAME_LINE * push + (bottom - top) * (0.5 - push) * 0.6
        x = {'e': right + GAP_BESIDE, 'w': left - GAP_BESIDE - width}.get(side, -width * push)
        y = {'n': top - GAP_ABOVE - NAME_LINE, 's': bottom + GAP_ABOVE}.get(side, beside)

        yield name, side, city['x'] * scale + x, city['y'] * scale + y, width


def over_the_edge(left, right):
    """Where each line that goes over an edge of the map gets to these two: its side, that point and the city at its other end."""
    for link in LINKS:
        for (x, y), here, there in zip(link.get('edges', ()), ('from', 'to'), ('to', 'from')):
            city, end = CITIES[link[here]], left if x == 0 else right
            yield x == 0, end, city['y'] + (y - city['y']) * (end - city['x']) / (x - city['x']), CITIES[link[there]]['name']


def edge_names_at(scale, is_swedish=False, is_board=True):
    """The names where a link leaves the board, or the map in a small window: the left end and the middle in pixels, and the
    width. As edgeNamePlaces in city-picture.ts."""
    left, right = (LEFT, LEFT + WIDTH) if is_board else (MAP_LEFT, MAP_LEFT + MAP_WIDTH)
    inside = BOARD_INSIDE if is_board else 2
    ends = list(over_the_edge(left, right))

    for is_left, x, y, name in ends:
        near = [other for side, _, other, _ in ends if side == is_left and abs(other - y) < 100]

        if is_left or (is_board and len(near) == 1):
            middle = y * scale + (BOARD_UNDER if is_board else EDGE_UNDER)
        elif is_board:
            middle = (y - BOARD_ABOVE) * scale if y == min(near) else HEIGHT * scale - inside
        else:
            middle = min(near) * scale - EDGE_OVER - NAME_LINE * sum(other > y for other in near)

        name = SWEDISH.get(name, name) if is_swedish else name
        width = text_width(f'‹ {name}')

        yield x * scale + (inside if is_left else -inside - width), middle, width


def name_boxes():
    """Where any name can stand, in board units, with its outline: from its place beside an empty city to the one beside
    the largest box that a city can have, and all between."""
    boxes = []

    for scale in SCALES:
        for is_swedish in (False, True):
            for near, far in zip(names_at(scale, is_swedish), names_at(scale, is_swedish, LARGEST)):
                lefts, tops, width = (near[2], far[2]), (near[3], far[3]), near[4]
                boxes.append((min(lefts), min(tops), max(lefts) + width, max(tops) + NAME_LINE, scale))
            for left, middle, width in (*edge_names_at(scale, is_swedish), *edge_names_at(scale, is_swedish, is_board=False)):
                boxes.append((left, middle - NAME_LINE / 2, left + width, middle + NAME_LINE / 2, scale))

    return [
        [part / scale for part in (left - OUTLINE / 2, top, right + OUTLINE / 2, bottom)]
        for left, top, right, bottom, scale in boxes
    ]


def from_line(x, y, start, end):
    """The distance of each point from a straight line, as landing.distance_to_line for many points at once."""
    (x1, y1), (x2, y2) = start, end
    along = np.clip(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2), 0, 1)

    return np.hypot(x - x1 - along * (x2 - x1), y - y1 - along * (y2 - y1))


def board_lines(link):
    """The lines of a link as the page draws them. One over the edge goes on to the edge of the board."""
    lines = link_lines(link)

    if 'edges' not in link:
        return lines

    return [
        np.array([line[0], line[0] + (line[-1] - line[0]) * ((LEFT if line[-1][0] == 0 else LEFT + WIDTH) - line[0][0]) / (line[-1][0] - line[0][0])])
        for line in lines
    ]


def room(scale=1, reach=40, kinds=('routes', 'cities', 'names')):
    """How far the middle of each pixel is from the ground that has to stay calm, in units, and at most the reach. Under
    0 it lies on that ground, or on the part of it that belongs to these kinds."""
    free = np.full((HEIGHT * scale, WIDTH * scale), float(reach))

    def cut(left, top, right, bottom, distance):
        """Lowers the room in a part of the map to what the function gives for its pixels."""
        x1, y1 = (max(0, math.floor(part * scale)) for part in (left - LEFT, top))
        x2, y2 = (max(0, math.ceil(part * scale)) for part in (right - LEFT, bottom))
        part = free[y1:y2, x1:x2]
        y, x = np.mgrid[y1 : y1 + part.shape[0], x1 : x1 + part.shape[1]]
        np.minimum(part, distance((x + 0.5) / scale + LEFT, (y + 0.5) / scale), out=part)

    for link, line in ((link, line) for link in LINKS if 'routes' in kinds for line in board_lines(link)):
        corners = line[np.linspace(0, len(line) - 1, 60 if 'curve' in link else 2).astype(int)]

        for (x1, y1), (x2, y2) in zip(corners, corners[1:]):
            far = ROUTE_SPACE + reach
            cut(
                min(x1, x2) - far, min(y1, y2) - far, max(x1, x2) + far, max(y1, y2) + far,
                lambda x, y: from_line(x, y, (x1, y1), (x2, y2)) - ROUTE_SPACE,
            )

    for city in WORLD['cities'] if 'cities' in kinds else ():
        cx, cy, far = city['x'], city['y'], CITY_SPACE + reach
        cut(cx - far, cy - far, cx + far, cy + far, lambda x, y: np.hypot(x - cx, y - cy) - CITY_SPACE)

    for left, top, right, bottom in name_boxes() if 'names' in kinds else ():

        def from_box(x, y):
            aside, over = np.maximum(left - x, x - right), np.maximum(top - y, y - bottom)
            return np.where((aside < 0) & (over < 0), np.maximum(aside, over), np.hypot(np.maximum(aside, 0), np.maximum(over, 0)))

        cut(left - reach, top - reach, right + reach, bottom + reach, from_box)

    return free


# --- What is drawn ----------------------------------------------------------------

SHADE, INK, CREAM = '#060d14', '#a9bbcf', '#dccda6'

# Rises that are only light and shade, so they also run under routes and names: half their width, and points along them.
RISES = (
    (15, [(66, 74), (112, 100), (134, 170), (165, 250), (196, 330), (206, 400), (240, 456), (280, 516)]), (11, [(246, 340), (276, 300), (310, 268)]),
    (15, [(290, 545), (262, 600), (262, 650), (300, 700), (330, 744), (330, 860)]), (18, [(436, 640), (424, 700), (396, 760)]),
    (13, [(370, 560), (330, 600)]), (12, [(530, 60), (552, 34), (600, 22), (640, 14)]), (13, [(548, 288), (584, 272), (622, 282)]),
    (12, [(680, 220), (712, 240), (706, 276), (676, 300)]), (9, [(440, 272), (500, 290)]), (9, [(630, 336), (640, 372)]),
    (13, [(434, 402), (480, 402), (534, 412)]), (16, [(570, 480), (610, 456)]), (12, [(500, 460), (520, 520)]),
    (17, [(660, 470), (672, 530), (662, 580), (664, 640), (640, 720), (634, 800)]), (12, [(560, 560), (600, 600)]),
    (10, [(724, 354), (766, 348), (802, 330)]), (12, [(806, 340), (786, 390), (768, 440)]), (11, [(750, 500), (766, 520)]),
    (13, [(792, 50), (786, 120), (788, 210)]), (15, [(846, 300), (880, 270), (920, 250)]), (20, [(806, 420), (860, 398), (916, 400), (950, 380)]),
    (18, [(870, 238), (910, 200), (960, 186), (1010, 168)]), (17, [(1000, 120), (1050, 110), (1100, 90), (1160, 84)]), (10, [(1126, 140), (1132, 200)]),
    (12, [(972, 260), (960, 300), (972, 340)]), (12, [(952, 440), (958, 520)]), (10, [(796, 470), (808, 530)]), (9, [(900, 480), (930, 560)]),
    (13, [(1050, 716), (1068, 764), (1058, 816)]), (12, [(950, 780), (1000, 770)]), (13, [(1080, 652), (1112, 670), (1156, 684)]),
    (7, [(1062, 306), (1052, 340), (1020, 360)]), (9, [(900, 624), (930, 676)]), (10, [(990, 600), (996, 632)]), (9, [(718, 736), (712, 780)]),
    (9, [(470, 100), (478, 150), (488, 190)]), (9, [(1140, 820), (1144, 846), (1104, 884)]),
)

def tall_ship(x, y, size):
    """A ship with three masts, in no colours of any country."""
    sails = ''.join(
        f'<path d="M{mast - width} {low}Q{mast - width * 0.2} {low - 3} {mast + width * 0.9} {low}Q{mast + width * 1.35} {(low + high) / 2} {mast + width * 0.75} {high}Q{mast} {high - 2} {mast - width * 0.8} {high}Q{mast - width * 0.45} {(low + high) / 2} {mast - width} {low}Z" fill="{colour}"/>'
        for mast, scale in ((-13, 0.8), (0, 1), (13, 0.78))
        for width, low, high, colour in ((8 * scale, -7, -7 - 13 * scale, '#cfc3a2'), (6.4 * scale, -9 - 13 * scale, -9 - 22 * scale, '#e2d7b8'))
    )

    return (
        f'<g transform="translate({x} {y}) scale({size})"><path d="M-13-4V-29M0-4V-35M13-4V-28M22-6L34-13" fill="none" stroke-width="1.5"/>'
        f'<path d="M13-27L34-13M22-6V-7" fill="none" stroke-width="0.8"/>{sails}'
        f'<path d="M-25-9L-24-2Q-22 7-12 7H12Q21 5 26-6L20-4H-17L-18-9Z" fill="#6b4334"/><path d="M-22 0Q0 4 22-1" fill="none" stroke="#c79a5b" stroke-width="1.3"/>'
        '<path d="M-30 9q6-3.4 11 0t11 0t11 0t11 0t11 0" fill="none" stroke-width="1.1"/></g>'
    )


def compass(x, y, radius):
    """A rose with sixteen points and no letters. The copper point is north."""
    parts = [
        f'<circle r="{radius}" fill="#0b1720" fill-opacity="0.6"/><circle r="{radius}" fill="none" stroke-width="1.6"/>',
        f'<circle r="{radius - 3}" fill="none" stroke-width="0.6"/><circle r="{radius - 9}" fill="none" stroke-width="0.9"/>',
    ]
    blocks = ''.join(
        f'<path transform="rotate({turn})" d="M{-(radius - 3) * math.sin(math.pi / 36):.2f} {-(radius - 3) * math.cos(math.pi / 36):.2f}A{radius - 3} {radius - 3} 0 0 1 {(radius - 3) * math.sin(math.pi / 36):.2f} {-(radius - 3) * math.cos(math.pi / 36):.2f}'
        f'L{(radius - 9) * math.sin(math.pi / 36):.2f} {-(radius - 9) * math.cos(math.pi / 36):.2f}A{radius - 9} {radius - 9} 0 0 0 {-(radius - 9) * math.sin(math.pi / 36):.2f} {-(radius - 9) * math.cos(math.pi / 36):.2f}Z"/>'
        for turn in range(0, 360, 20)
    )
    parts.append(f'<g fill="{CREAM}" fill-opacity="0.55" stroke="none">{blocks}</g>')

    # The small points lie under the large ones.
    for turns, reach, waist, light, dark in (
        (range(23, 360, 45), 0.56, 0.1, '#8b9db0', '#3b4d5f'),
        (range(45, 360, 90), 0.74, 0.15, '#b9b08f', '#4c5f72'),
        (range(0, 360, 90), 1.16, 0.17, CREAM, '#6b7787'),
    ):
        for turn in turns:
            tip, side = radius * reach, radius * waist * math.sqrt(0.5)
            pair = ('#cf7f55', '#83432f') if turn == 0 else (light, dark)
            # The lamp stands to the top left, so the lit half changes side as the points go round.
            left, right = pair if math.cos(math.radians(turn - 45)) > 0.01 else pair[::-1]
            parts.append(
                f'<g transform="rotate({turn})" stroke="{SHADE}" stroke-width="0.6"><path d="M0 0L{-side:.2f} {-side:.2f}L0 {-tip:.2f}Z" fill="{left}"/>'
                f'<path d="M0 0L{side:.2f} {-side:.2f}L0 {-tip:.2f}Z" fill="{right}"/></g>'
            )

    return f'<g transform="translate({x} {y})">{"".join(parts)}<circle r="{radius * 0.075:.1f}" fill="#0b1720" stroke-width="1.2"/><circle r="{radius * 0.03:.1f}" fill="{CREAM}" stroke="none"/></g>'


def data_address(picture, kind='image/png'):
    """A file, or a picture as an array, to use inside a drawing."""
    if isinstance(picture, Path):
        content = picture.read_bytes()
    else:
        file = io.BytesIO()
        Image.fromarray(picture).save(file, 'PNG')
        content = file.getvalue()

    return f'data:{kind};base64,{base64.b64encode(content).decode()}'


SIZE = (WIDTH * 2, HEIGHT * 2)
WHOLE = f'x="{LEFT}" y="0" width="{WIDTH}" height="{HEIGHT}"'
# From the deepest to the lightest, and what the light of the relief may add where no name, route or city is.
LAND, LAND_LIFT = (32, 100, 164), (34, 58, 60)
SEA, SEA_LIFT = (12, 29, 70), (12, 26, 48)
# Under a name the coast line is no lighter than the land may be.
COAST_LINE, COAST_CALM = '#97d6f8', '#2b679f'
# Where they stand, and how large they are.
COMPASS = (492, 783, 26)
SHIP = (158, 590, 0.95)


def svg(content):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE[0]}" height="{SIZE[1]}" viewBox="{LEFT} 0 {WIDTH} {HEIGHT}">{content}</svg>'


def enlarged(field):
    """A field with one value for each unit, as large as the picture."""
    return np.asarray(Image.fromarray(field.astype(np.float32)).resize(SIZE, Image.BICUBIC))


def noise(chance, cell):
    """Soft waves between -1 and 1, about as wide as the cell in pixels. They are turned, so that no grid shows."""
    across = math.ceil(math.hypot(*SIZE)) + 4
    count = across // cell + 3
    waves = Image.fromarray(chance.uniform(-1, 1, (count, count)).astype(np.float32)).resize((count * cell, count * cell), Image.BICUBIC)
    left, top = ((count * cell - part) // 2 for part in SIZE)

    return np.asarray(waves.rotate(chance.uniform(10, 80), Image.BICUBIC))[top : top + SIZE[1], left : left + SIZE[0]]


def blurred(field, radius):
    """A field between 0 and 1, made soft over so many units."""
    return np.asarray(Image.fromarray((field * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius * 2)), float) / 255


def ground_picture(land):
    """The land in one blue with its relief, and the sea, which is lighter along the coasts. The lamp stands to the top left."""
    chance = np.random.default_rng(79)
    y, x = np.mgrid[0:HEIGHT, LEFT : LEFT + WIDTH] + 0.5
    rises = np.zeros((HEIGHT, WIDTH))

    for half_width, points in RISES:
        away = np.min([from_line(x, y, *ends) for ends in zip(points, points[1:])], axis=0)
        rises = np.maximum(rises, np.exp(-((away / half_width) ** 2)))

    rises = enlarged(rises)
    # Ridges where the waves cross zero, as water leaves them.
    folds = sum(strength * (1 - 2 * np.abs(noise(chance, cell))) for cell, strength in ((116, 0.5), (58, 0.34), (29, 0.2), (14, 0.1), (7, 0.04)))
    height = folds * (3.4 + 15 * rises) + 9 * rises
    rows, columns = np.gradient(height)
    slope = columns * 0.6 + rows * 0.8
    # Broad light, so that nobody sees where the calm ground begins.
    free = enlarged(np.clip(room() / 30, 0, 1))
    free = blurred(np.clip(free, 0, 1), 9) * np.clip(free * 1.6, 0, 1)
    light = np.clip(slope * 0.9, 0, 1) * (0.26 + 0.74 * free) + 0.34 * free * (0.5 + 0.5 * noise(chance, 230)) + 0.22 * rises * free
    shade = 1 - np.clip(-slope * 0.62, 0, 0.42)
    # The land falls off a little towards the sea.
    inner = np.clip((blurred(land, 5) - 0.5) * 2, 0, 1)
    ground = (np.array(LAND) + np.array(LAND_LIFT) * np.clip(light, 0, 1.15)[..., None]) * (shade * (0.9 + 0.1 * inner))[..., None]

    down, aside = np.mgrid[0 : SIZE[1], 0 : SIZE[0]] / SIZE[0]
    lamp = np.clip(1 - np.hypot(aside - 0.3, down - 0.2) / 0.95, 0, 1)
    shallows = 0.5 * blurred(land, 5) + 0.7 * blurred(land, 16) + 0.5 * blurred(land, 40)
    sea = np.array(SEA) + np.array(SEA_LIFT) * (0.45 * lamp + 1.25 * shallows + 0.12 * noise(chance, 320) + 0.05 * noise(chance, 60))[..., None]
    # The land lies a little over the sea, and its shadow falls away from the lamp.
    cast = blurred(np.roll(land, (9, 6), (0, 1)), 2.2)
    sea *= (1 - 0.42 * cast)[..., None]

    grain = np.asarray(Image.open(PAPER_TILE).convert('L'), float)
    grain = np.tile(grain / np.median(grain) - 1, (2, 3))[: SIZE[1], : SIZE[0]]
    picture = (sea * (1 - land[..., None]) + ground * land[..., None]) * (1 + 0.55 * grain[..., None])

    return np.rint(np.clip(picture, 0, 255)).astype(np.uint8)


def coast_light():
    """Where the coast line may be light: not under a route, the disc of a city or a name. Its land there is dark enough."""
    clear = np.min([room(2, kinds=(kind,)) - beside for kind, (_, beside, _) in MARKS.items()], axis=0)
    # A small file smears the line a little.
    return (np.clip((clear - 3) / 7, 0, 1) * 255).astype(np.uint8)


def drawing(ground, light, coast):
    """The ground, and what is printed on it: the grid of the sea, the coast lines, a compass and a ship."""
    lines = [
        ''.join(f'M{x} 0V{HEIGHT}' for x in range(LEFT + step, LEFT + WIDTH, step))
        + ''.join(f'M{LEFT} {y}H{LEFT + WIDTH}' for y in range(step, HEIGHT, step))
        for step in (25, 150)
    ]

    return svg(f"""<defs><mask id="water"><rect {WHOLE} fill="#fff"/><path d="{coast}" fill="#000" fill-rule="evenodd"/></mask>
<clipPath id="land"><path d="{coast}" clip-rule="evenodd"/></clipPath><mask id="light"><image {WHOLE} href="{data_address(light)}"/></mask>
<filter id="glow" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.4"/></filter>
<filter id="ink" color-interpolation-filters="sRGB"><feColorMatrix values="0.3 0.5 0.2 0 0 0.3 0.5 0.2 0 0 0.3 0.5 0.2 0 0 0 0 0 1 0"/>
<feComponentTransfer><feFuncR type="table" tableValues="0.04 0.24 0.62 0.82"/><feFuncG type="table" tableValues="0.1 0.44 0.82 0.94"/><feFuncB type="table" tableValues="0.26 0.68 0.95 1"/></feComponentTransfer></filter></defs>
<image {WHOLE} href="{data_address(ground)}"/>
<g mask="url(#water)" fill="none" stroke="#86b8ea"><path d="{lines[0]}" stroke-width="0.6" opacity="0.15"/><path d="{lines[1]}" stroke-width="0.8" opacity="0.2"/>
<path d="{coast}" stroke="#5aa9e6" stroke-width="13" stroke-linejoin="round" opacity="0.13"/><path d="{coast}" stroke="#071230" stroke-width="4.4" stroke-linejoin="round" opacity="0.6"/></g>
<g clip-path="url(#land)" mask="url(#light)" fill="none" stroke-linejoin="round"><path d="{coast}" stroke="{COAST_LINE}" stroke-width="6" opacity="0.28" filter="url(#glow)"/></g>
<path d="{coast}" fill="none" stroke="{COAST_CALM}" stroke-width="1.3" stroke-linejoin="round"/>
<path d="{coast}" fill="none" stroke="{COAST_LINE}" stroke-width="1.3" stroke-linejoin="round" mask="url(#light)"/>
<g filter="url(#ink)" opacity="0.8" stroke-linejoin="round" stroke-linecap="round"><g stroke="{INK}" stroke-width="1.1">{tall_ship(*SHIP)}</g><g stroke="{CREAM}">{compass(*COMPASS)}</g></g>""")


def draw(shores, folder):
    """The whole picture, without its files for the page."""
    coast = path_of(shores)
    mask, target = folder / 'land.png', folder / 'map.png'
    landing.render(svg(f'<rect {WHOLE}/><path d="{coast}" fill="#fff" fill-rule="evenodd"/>'), SIZE, mask)
    land = np.asarray(Image.open(mask).convert('L'), float) / 255
    landing.render(drawing(ground_picture(land), coast_light(), coast), SIZE, target)

    return Image.open(target).convert('RGB')


# --- The files for the page ---------------------------------------------------------------

CSS = re.search(r'\n    \.four-fevers \{(.*?)\n    \}', (ROOT / 'resources/css/app.css').read_text(), re.S)[1]
COLOURS = dict(re.findall(r'--color-([\w-]+): (#[0-9a-f]{6});', CSS))

def rgb(colour):
    return np.array(list(bytes.fromhex(colour[1:])), float)


# The name, the width in pixels, and the most bytes of the AVIF. A WebP may have 25% more.
SIZES = (('small', WIDTH, 150_000), ('large', WIDTH * 2, 350_000))

# What is drawn on the picture, how far from its middle or outside its box the picture is measured, in units, and the least
# contrast to the lightest pixel there. A disc has a light line round it, so that its colour needs nothing from the map. The
# lamp adds no light to the board.
MARKS = {
    'routes': ('board-line', ROUTE_CLEAR - ROUTE_SPACE, 3),
    'cities': ('board-line', CITY_CLEAR - CITY_SPACE, 3),
    'names': ('on-board', 0, 4.5),
}


def decode(path):
    target = path.with_name(f'{path.name}.png')
    if path.suffix == '.avif':
        encode.run('avifdec', '-d', 8, path, target)
    else:
        encode.run('dwebp', '-quiet', path, '-o', target)

    return Image.open(target).convert('RGB')


def luminance(colours):
    """As encode.luminance, for the red, green and blue of many pixels."""
    parts = colours / 255
    linear = np.where(parts <= 0.04045, parts / 12.92, ((parts + 0.055) / 1.055) ** 2.4)

    return linear @ np.array((0.2126, 0.7152, 0.0722))


def least_contrasts(pixels, calm):
    """The contrast of each kind of mark to the lightest pixel under it."""
    lowest = {}

    for kind, mask in calm.items():
        mark = encode.luminance(rgb(COLOURS[MARKS[kind][0]]))
        # The same pixel comes back many times.
        seen = np.unique(pixels[mask], axis=0).astype(float)
        # Under 1 when the ground is lighter than the mark.
        lowest[kind] = (mark + 0.05) / (luminance(seen).max() + 0.05)

    return lowest


def encode_all(picture, folder):
    """The four files in the folder, each at the highest quality that fits its limit, and only if all of them are right."""
    jobs = []

    for name, width, limit in SIZES:
        source = folder / f'map-{name}.png'
        picture.resize((width, width * HEIGHT // WIDTH), Image.LANCZOS).save(source)
        jobs += [(source, folder / f'map-{name}{kind}', most) for kind, most in (('.avif', limit), ('.webp', limit * 5 // 4))]

    with ThreadPoolExecutor() as pool:
        qualities = list(pool.map(lambda job: encode.encode_within(*job), jobs))

    calm = {width: {kind: room(width // WIDTH, kinds=(kind,)) < beside for kind, (_, beside, _) in MARKS.items()} for _, width, _ in SIZES}
    problems = []

    for (_, path, limit), quality in zip(jobs, qualities):
        decoded = decode(path)
        if decoded.width not in calm or decoded.height * WIDTH != decoded.width * HEIGHT:
            sys.exit(f'STOP: {path.name} is {decoded.size}. Nothing was written.')
        lowest = least_contrasts(np.asarray(decoded), calm[decoded.width])
        print(f'{path.name:<14}{path.stat().st_size:>8,} of {limit:,} bytes, quality {quality}')
        print('\n'.join(f'    {kind:<8}{contrast:.2f}' for kind, contrast in lowest.items()))
        problems += [
            f'{path.name}: {kind} have {contrast:.2f}:1, at least {MARKS[kind][2]}'
            for kind, contrast in lowest.items()
            if contrast < MARKS[kind][2]
        ]
        if encode.has_metadata(path):
            problems.append(f'{path.name}: has metadata')

    stop_at(problems)

    return [path for _, path, _ in jobs]


def path_of(lines):
    """One path, with coordinates of a tenth of a unit, which is finer than a pixel."""
    return ''.join('M' + 'L'.join(' '.join(f'{part:.1f}'.removesuffix('.0') for part in point) for point in line) + 'Z' for line in lines)


def stop_at(problems):
    if problems:
        sys.exit('STOP: nothing was written.\n  ' + '\n  '.join(problems))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    shores, regions = coasts(random.Random(61))
    land = {region: path_of(lines) for region, lines in regions.items()}
    stop_at(world_problems(land))

    with tempfile.TemporaryDirectory() as temporary:
        picture = draw(shores, Path(temporary))
        # To look at, also when a file is not right.
        folder = Path(sys.argv[1]).resolve()
        folder.mkdir(parents=True, exist_ok=True)
        picture.save(folder / 'map.png')
        files = encode_all(picture, Path(temporary))
        # One by one: a run broken off here leaves a mix, which a new run repairs.
        LAND_FILE.write_text(json.dumps(land, indent=4) + '\n')
        for path in files:
            move(path, LAND_FILE.with_name(path.name))

    print(f'{LAND_FILE} {LAND_FILE.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
