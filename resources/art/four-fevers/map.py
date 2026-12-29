"""Draws the world of Four Fevers (T61): the coasts, and the see-through illustration that lies on them.

Run from anywhere, on macOS with Google Chrome in /Applications, after npm run build, with avifenc, avifdec, cwebp and
dwebp installed, and with numpy and Pillow for Python:

    python3 -I resources/art/four-fevers/map.py <folder for the pictures>

It writes resources/games/four-fevers/land.json, with one SVG path for each region in board units. The page fills
them with the colours of the fevers, which chance gives to the regions, so the illustration has no ground of its own.
Beside it lies the illustration as map-1200 and map-2400, both as AVIF and WebP.

In the folder it writes map.png, the illustration, 2400 x 1800 and clear where nothing is drawn, and pictures to look
at: first-look-a.png and first-look-b.png with two draws of the fevers, first-look-phone.png, and plain.png, which is
land.json without the illustration.

Cities, links and the places of the names are read from the game's own files, so run it again when one of them
changes. It stops, and writes nothing, when the world does not fit them, or when one of the four files, decoded again, is
over its limit, hides a fever, a route or a name, or does not end clear. SOURCES.md has the inputs and the last numbers.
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

WIDTH, HEIGHT = 1200, 900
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
        'Hawaii': [(46, 452), (54, 454), (55, 461), (48, 461)],
        'Maui': [(35, 445), (40, 444), (41, 448), (36, 449)],
        'Oahu': [(25, 439), (30, 438), (31, 442), (26, 443)],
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
    """The lines of a link, as linkPaths in map-view.ts: two for one that goes over the edge. A point for every half unit."""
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


CLOSE_SCALE = constant('lib/map-view.ts', r'CLOSE_SCALE = ([\d.]+)')
GAP_BESIDE = constant('lib/map-view.ts', r'NAME_GAP = \{ beside: ([\d.]+)')
GAP_ABOVE = constant('lib/map-view.ts', r'NAME_GAP = \{ beside: [\d.]+, above: ([\d.]+)')
NAME_LINE = constant('lib/city-picture.ts', r'NAME_LINE = (\d+)')
EDGE_NAME_GAP = constant('lib/city-picture.ts', r'EDGE_NAME_GAP = (\d+)')
NAME_SIZE = constant('components/world-map.tsx', r'data-layer="names"\s+fontSize=\{(\d+)\}')
OUTLINE = constant('components/world-map.tsx', r'data-layer="names"[^>]*?strokeWidth=\{([\d.]+)\}')

# The places of a name, and the scales where each is used, as in labelScale in map-view.ts. Names keep their size in
# pixels, so each set is widest at its lowest scale. Closer than 1.5 they all lie inside these.
SCALES = {'0.55': (0.55, 0.5749), '0.60': (0.575, 0.69), '0.70': (0.6901, 0.72), '0.75': (0.7201, 0.75, 1, 1.5)}
# In units. No drawn thing comes closer to a route or the middle of a city.
ROUTE_SPACE, CITY_SPACE = 16, 34


def name_font():
    """The font of the page, which npm run build puts there."""
    found = sorted((ROOT / 'public/build/assets').glob('familjen-grotesk-600-normal-*.woff2'))
    if not found:
        sys.exit('STOP: public/build has no Familjen Grotesk. Run npm run build first.')

    return found[0]


FONT_FILE = name_font()
# Ten times as large, because the widths of a small font are rounded.
FONT = ImageFont.truetype(FONT_FILE, NAME_SIZE * 10)
SWEDISH = json.loads((ROOT / 'lang/sv.json').read_text())


def text_width(text):
    return FONT.getlength(text) / 10


def growth(scale):
    """As in city-picture.ts."""
    return 1 if scale >= CLOSE_SCALE else 1 + 0.35 * min(1, max(0, (scale - 0.4) / 0.14))


def names_at(label_scale, scale, is_swedish=False, is_crowded=False):
    """Each city name where the page draws it: its lines, its left end and top in pixels from the corner of the map, and
    its width. As CityName in world-map.tsx, beside an empty city or one with all four fevers."""
    grown = growth(scale)
    half_width = half_height = 4 * grown

    if is_crowded:
        half_width, half_height = (27, 25) if scale >= CLOSE_SCALE else (14.5 * grown, 13 * grown)

    for city in WORLD['cities']:
        labels = city['labels'] | (city.get('swedishLabels', {}) if is_swedish else {})
        label = labels[label_scale]
        side, push = label['side'], label['push']
        # A city that is not in names.ts has one name in both languages, and none of those is in sv.json.
        name = SWEDISH.get(city['name'], city['name']) if is_swedish else city['name']
        lines = name.rsplit(' ', 1) if label.get('twoLines') else [name]
        width, height = max(map(text_width, lines)), NAME_LINE * len(lines)
        left = {'e': half_width + GAP_BESIDE, 'w': -half_width - GAP_BESIDE - width}.get(side, -width * push)
        top = {'n': -half_height - GAP_ABOVE - height, 's': half_height + GAP_ABOVE}.get(side, -height * push)

        yield lines, side, city['x'] * scale + left, city['y'] * scale + top, width


def edge_names_at(scale, is_swedish=False):
    """The names where a link leaves the map: the text, its left end and middle in pixels, and its width. As
    edgeNamePlaces in city-picture.ts."""
    ends = [
        (*edge, CITIES[link[other]]['name'])
        for link in LINKS
        for edge, other in zip(link.get('edges', ()), ('to', 'from'))
    ]

    for x, y, name in ends:
        near = sorted(other for at, other, _ in ends if at == x and abs(other - y) < 60)
        middle = y * scale + EDGE_NAME_GAP
        if len(near) > 1:
            middle = near[0] * scale - EDGE_NAME_GAP - NAME_LINE * sum(other > y for other in near)

        name = SWEDISH.get(name, name) if is_swedish else name
        text = f'‹ {name}' if x == 0 else f'{name} ›'
        width = text_width(text)

        yield text, 2 if x == 0 else x * scale - 2 - width, middle, width


def name_boxes():
    """Where any name can stand, in board units, with its outline."""
    boxes = []

    for label_scale, scales in SCALES.items():
        for scale in scales:
            for is_swedish in (False, True):
                places = [
                    (left, top, width, NAME_LINE * len(lines))
                    for is_crowded in (False, True)
                    for lines, _, left, top, width in names_at(label_scale, scale, is_swedish, is_crowded)
                ]
                places += [(left, middle - NAME_LINE / 2, width, NAME_LINE) for _, left, middle, width in edge_names_at(scale, is_swedish)]
                boxes += [
                    [part / scale for part in (left - OUTLINE / 2, top, left + width + OUTLINE / 2, top + height)]
                    for left, top, width, height in places
                ]

    return boxes


def from_line(x, y, start, end):
    """The distance of each point from a straight line, as landing.distance_to_line for many points at once."""
    (x1, y1), (x2, y2) = start, end
    along = np.clip(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2), 0, 1)

    return np.hypot(x - x1 - along * (x2 - x1), y - y1 - along * (y2 - y1))


def room(scale=1, reach=40, kinds=('routes', 'cities', 'names')):
    """How far the middle of each pixel is from the ground that has to stay calm, in units, and at most the reach. Under
    0 it lies on that ground, or on the part of it that belongs to these kinds."""
    free = np.full((HEIGHT * scale, WIDTH * scale), float(reach))

    def cut(left, top, right, bottom, distance):
        """Lowers the room in a part of the map to what the function gives for its pixels."""
        x1, y1 = (max(0, math.floor(part * scale)) for part in (left, top))
        x2, y2 = (max(0, math.ceil(part * scale)) for part in (right, bottom))
        part = free[y1:y2, x1:x2]
        y, x = np.mgrid[y1 : y1 + part.shape[0], x1 : x1 + part.shape[1]]
        np.minimum(part, distance((x + 0.5) / scale, (y + 0.5) / scale), out=part)

    for link, line in ((link, line) for link in LINKS if 'routes' in kinds for line in link_lines(link)):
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


# --- Things on the map ------------------------------------------------------------

SHADE, INK, CREAM = '#060d14', '#a9bbcf', '#dccda6'
SPRUCES = (('#20473f', '#39705f'), ('#1c4240', '#33685f'), ('#28503f', '#4a7c62'))
CROWNS = (('#28543c', '#4c8259'), ('#305a38', '#5d8a54'), ('#24504a', '#44796a'))
JUNGLE = (('#1b4f3c', '#3b8560'), ('#235a39', '#4f9058'), ('#17463f', '#2f7868'))
ACACIAS = (('#4e5a32', '#8b9250'), ('#59582f', '#a0935a'))

# Where the ranges run: how large their mountains are, whether snow lies on them, and points along them.
RANGES = (
    (1, True, [(30, 72), (90, 72), (120, 110), (134, 150), (160, 196)]),
    (0.9, True, [(150, 235), (176, 250)]),
    (0.9, True, [(150, 300), (164, 340), (182, 380)]),
    (1.1, True, [(272, 676), (296, 706), (318, 742), (324, 790), (326, 830), (334, 866)]),
    (0.8, True, [(790, 50), (786, 100), (780, 130), (790, 190)]),
    (1, True, [(872, 330), (896, 352), (914, 372)]),
    (1.25, True, [(870, 238), (910, 200), (960, 186), (1000, 168)]),
    (1.05, True, [(1000, 120), (1050, 110), (1090, 92), (1140, 82), (1172, 92)]),
    (0.9, True, [(1124, 150), (1130, 190)]),
    (0.8, False, [(690, 480), (686, 540), (670, 520)]),
    (0.75, False, [(640, 730), (628, 760)]),
    (0.8, True, [(1084, 656), (1112, 670), (1150, 682)]),
    (0.75, False, [(1064, 800), (1048, 828)]),
    (0.8, True, [(546, 26), (590, 24), (612, 24)]),
    (0.8, True, [(1058, 312), (1050, 340)]),
)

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

# What grows where: the middle of an ellipse, and half its width and height.
GROUNDS = (
    ('ice', 372, 66, 58, 74), ('ice', 312, 24, 30, 20), ('ice', 300, 82, 44, 34), ('ice', 200, 40, 90, 22), ('ice', 444, 62, 34, 24),
    ('ice', 812, 12, 26, 16), ('ice', 975, 11, 20, 10), ('ice', 512, 18, 20, 14), ('ice', 1072, 36, 20, 10), ('ice', 930, 14, 60, 20),
    ('spruce', 180, 130, 150, 80), ('spruce', 320, 170, 60, 60), ('spruce', 900, 110, 150, 90), ('spruce', 1060, 130, 130, 80),
    ('spruce', 650, 20, 130, 40), ('spruce', 760, 100, 60, 90), ('spruce', 140, 270, 40, 60), ('spruce', 1050, 270, 40, 30),
    ('crown', 270, 320, 50, 60), ('crown', 600, 200, 160, 90), ('crown', 480, 150, 30, 70), ('crown', 930, 330, 60, 70),
    ('crown', 1040, 340, 50, 60), ('crown', 440, 300, 50, 50), ('crown', 380, 780, 60, 60), ('crown', 1136, 850, 50, 50),
    ('jungle', 390, 610, 110, 110), ('jungle', 280, 470, 50, 60), ('jungle', 590, 620, 60, 60), ('jungle', 920, 510, 60, 80),
    ('jungle', 990, 620, 40, 50), ('jungle', 920, 660, 50, 60), ('jungle', 1040, 620, 30, 40), ('jungle', 1110, 665, 70, 40),
    ('jungle', 970, 704, 50, 20), ('jungle', 1010, 520, 40, 70), ('jungle', 715, 756, 24, 44), ('jungle', 800, 520, 30, 60),
    ('jungle', 1040, 726, 30, 30), ('jungle', 340, 415, 70, 30), ('jungle', 836, 588, 24, 24),
    ('acacia', 670, 600, 70, 90), ('acacia', 640, 730, 60, 90), ('acacia', 500, 560, 60, 40), ('acacia', 1060, 800, 34, 60),
    ('sand', 550, 480, 150, 74), ('sand', 740, 480, 60, 80), ('sand', 1000, 772, 70, 50), ('sand', 180, 380, 34, 60),
    ('sand', 940, 270, 70, 34), ('sand', 780, 350, 60, 50), ('sand', 300, 750, 24, 50),
)


def mountain(x, y, width, has_snow, rng):
    """A peak with its lit side to the left. Its foot fades into the land, whatever colour that has."""
    height = width * rng.uniform(0.78, 0.98)
    half = width / 2
    top = (x + rng.uniform(-0.1, 0.04) * width, y - height)
    left, right = (x - half, y), (x + half, y)
    # The ridge comes down towards the player and parts light from shade.
    ridge = [top, (top[0] + 0.05 * width, y - 0.68 * height), (top[0] - 0.03 * width, y - 0.4 * height), (top[0] + 0.1 * width, y + 0.04 * height)]
    west = [left, (x - 0.34 * width, y - 0.3 * height), (x - 0.23 * width, y - 0.44 * height), top]
    east = [top, (x + 0.16 * width, y - 0.56 * height), (x + 0.29 * width, y - 0.34 * height), right]
    strokes = ''.join(
        f'M{top[0] + width * (0.06 + 0.38 * t):.1f} {y - height * (0.8 - 0.72 * t):.1f}l{width * 0.06:.1f} {height * (0.26 - 0.14 * t):.1f}'
        for t in (0.05, 0.25, 0.45, 0.65, 0.85)
    )
    folds = f'M{x - 0.2 * width:.1f} {y - 0.36 * height:.1f}l{-0.05 * width:.1f} {0.24 * height:.1f}M{x - 0.1 * width:.1f} {y - 0.5 * height:.1f}l{-0.04 * width:.1f} {0.34 * height:.1f}'
    snow = ''

    if has_snow:
        line = [(-0.13, 0.62), (-0.07, 0.68), (-0.02, 0.6), (0.05, 0.7), (0.1, 0.62), (0.15, 0.6)]
        corners = [(top[0] + a * width, y - b * height) for a, b in line]
        snow = (
            f'<path d="{landing.path([top, *corners])}" fill="#dfe8ee" opacity="0.88"/>'
            f'<path d="{landing.path([top, *corners[3:]])}" fill="#7f95ab" opacity="0.85"/>'
        )

    return (
        f'<path d="{landing.path(west + ridge[1:])}" fill="url(#lit)"/><path d="{landing.path(east + ridge[:0:-1])}" fill="url(#dim)"/>{snow}'
        f'<path d="{strokes}" stroke="{SHADE}" stroke-width="0.8" opacity="0.7" fill="none"/>'
        f'<path d="{folds}" stroke="{SHADE}" stroke-width="0.7" opacity="0.4" fill="none"/>'
        f'<path d="{landing.path(west + east[1:], closed=False)}" fill="none" stroke="{INK}" stroke-width="0.9"/>'
    )


def spruce(x, y, rng):
    height = rng.uniform(9, 14.5)
    half = height * rng.uniform(0.26, 0.32)
    dark, light = rng.choice(SPRUCES)
    tiers = ''.join(
        f'<path d="M{x - half * wide:.1f} {y - height * low:.1f}L{x:.1f} {y - height * high:.1f}L{x + half * wide:.1f} {y - height * low:.1f}Z" fill="{dark}"/>'
        f'<path d="M{x - half * wide:.1f} {y - height * low:.1f}L{x:.1f} {y - height * high:.1f}L{x - half * 0.1:.1f} {y - height * low:.1f}Z" fill="{light}"/>'
        for wide, low, high in ((1, 0.1, 0.56), (0.8, 0.34, 0.78), (0.56, 0.58, 1))
    )

    return f'<path d="M{x:.1f} {y:.1f}v{-height * 0.14:.1f}" stroke="#0c1a1c" stroke-width="1.3"/>{tiers}'


def crown(x, y, rng, colours=CROWNS, size=None):
    """A broad tree, light where the lamp falls on it."""
    size = size or rng.uniform(3.4, 5)
    dark, light = rng.choice(colours)
    turns = [math.tau * step / 9 for step in range(9)]
    edge = [size * rng.uniform(0.86, 1.12) for _ in turns]
    middle = y - size * 1.45

    def outline(part, dx, dy):
        return landing.path([(x + dx + math.cos(turn) * r * part, middle + dy + math.sin(turn) * r * part) for turn, r in zip(turns, edge)])

    return (
        f'<path d="M{x:.1f} {y:.1f}v{-size * 0.8:.1f}" stroke="#0c1a1c" stroke-width="1.2"/><path d="{outline(1, 0, 0)}" fill="{dark}"/>'
        f'<path d="{outline(0.62, -size * 0.24, -size * 0.26)}" fill="{light}"/>'
    )


def palm(x, y, rng):
    height, lean = rng.uniform(9, 12), rng.uniform(-3, 3)
    dark, light = rng.choice(JUNGLE)
    top = (x + lean, y - height)
    leaves = ''.join(
        f'<path d="M{top[0]:.1f} {top[1]:.1f}q{dx * 0.5:.1f} {dy - 2.4:.1f} {dx:.1f} {dy:.1f}" stroke="{light if dx < 1 else dark}" stroke-width="1.7" fill="none"/>'
        for dx, dy in ((5.4, 2.6), (4.2, -1.6), (2, 4), (-2.2, 4), (-5.6, 2.4), (-4.4, -1.8), (0.4, -3.4))
    )

    return f'<path d="M{x:.1f} {y:.1f}q{lean * 0.2:.1f} {-height * 0.6:.1f} {lean:.1f} {-height:.1f}" stroke="#6d5a43" stroke-width="1.3" fill="none"/>{leaves}'


def acacia(x, y, rng):
    height, half = rng.uniform(7, 9.5), rng.uniform(5, 7.4)
    dark, light = rng.choice(ACACIAS)
    top = y - height

    return (
        f'<path d="M{x:.1f} {y:.1f}V{top + 1:.1f}M{x:.1f} {y - height * 0.5:.1f}L{x - half * 0.5:.1f} {top:.1f}M{x:.1f} {y - height * 0.45:.1f}L{x + half * 0.5:.1f} {top:.1f}" stroke="#2a2118" stroke-width="1.1" fill="none"/>'
        f'<path d="M{x - half:.1f} {top + 0.8:.1f}Q{x - half * 0.7:.1f} {top - 3.4:.1f} {x:.1f} {top - 3.6:.1f}T{x + half:.1f} {top + 0.8:.1f}Q{x:.1f} {top + 2.2:.1f} {x - half:.1f} {top + 0.8:.1f}Z" fill="{dark}"/>'
        f'<path d="M{x - half * 0.86:.1f} {top - 0.2:.1f}Q{x - half * 0.6:.1f} {top - 2.8:.1f} {x:.1f} {top - 3:.1f}Q{x - half * 0.1:.1f} {top - 0.8:.1f} {x - half * 0.86:.1f} {top - 0.2:.1f}Z" fill="{light}"/>'
    )


def grass(x, y, rng):
    blades = ''.join(f'M{x + step * 1.7:.1f} {y:.1f}q{step * 0.3:.1f} {-2 - rng.random():.1f} {step * 0.9 + rng.uniform(-0.4, 0.4):.1f} {-rng.uniform(2.6, 4.4):.1f}' for step in (-1, 0, 1))
    return f'<path d="{blades}" fill="none" stroke="{rng.choice(("#55735d", "#5f7050", "#4a6b60"))}" stroke-width="0.9"/>'


def dune(x, y, rng):
    """A crescent of sand: the crest, its lit back and the hollow behind it."""
    half = rng.uniform(8, 13)
    height = half * rng.uniform(0.36, 0.5)
    crest = f'M{x - half:.1f} {y:.1f}Q{x - half * 0.35:.1f} {y - height * 1.5:.1f} {x + half * 0.1:.1f} {y - height:.1f}Q{x + half * 0.6:.1f} {y - height * 0.4:.1f} {x + half:.1f} {y:.1f}'
    dots = ''.join(f'M{x + rng.uniform(-1, 0.8) * half:.1f} {y + rng.uniform(1.6, 4):.1f}h0' for _ in range(5))

    return (
        f'<path d="{crest}Q{x + half * 0.3:.1f} {y + 1:.1f} {x - half:.1f} {y:.1f}Z" fill="url(#sand)"/>'
        f'<path d="M{x + half * 0.1:.1f} {y - height:.1f}Q{x + half * 0.6:.1f} {y - height * 0.4:.1f} {x + half:.1f} {y:.1f}Q{x + half * 0.36:.1f} {y + 0.6:.1f} {x + half * 0.02:.1f} {y - 0.3:.1f}Q{x + half * 0.3:.1f} {y - height * 0.4:.1f} {x + half * 0.1:.1f} {y - height:.1f}Z" fill="{SHADE}" opacity="0.5"/>'
        f'<path d="{crest}" fill="none" stroke="#c9a46c" stroke-width="0.9"/><path d="{dots}" stroke="#b08f60" stroke-width="1" opacity="0.7"/>'
    )


def snowfield(x, y, rng):
    """A hummock of ice: a lit side, a blue side and a crack that runs down from it."""
    half = rng.uniform(4, 10)
    rise = half * rng.uniform(0.55, 0.85)
    left, top, right = (x - half, y), (x - half * rng.uniform(0, 0.3), y - rise), (x + half, y)
    shoulder = (x + half * 0.45, y - rise * 0.62)
    fold = (x + half * 0.05, y + 0.6)

    return (
        f'<path d="{landing.path([left, (x - half * 0.6, y - rise * 0.5), top, fold])}" fill="url(#snow)"/>'
        f'<path d="{landing.path([top, shoulder, right, fold])}" fill="url(#melt)"/>'
        f'<path d="{landing.path([left, (x - half * 0.6, y - rise * 0.5), top, shoulder, right], closed=False)}" fill="none" stroke="#dbe7ee" stroke-width="0.8" opacity="0.85"/>'
    )


def iceberg(x, y, size, rng):
    points = [(-1, 0), (-0.8, -0.5), (-0.35, -0.95), (0.05, -0.7), (0.4, -1.15), (0.75, -0.4), (1, 0)]
    outline = [(x + a * size, y + b * size * rng.uniform(0.85, 1.05)) for a, b in points]

    return (
        f'<path d="{landing.path(outline)}" fill="#c4d6e0"/><path d="{landing.path([outline[3], outline[4], outline[5], outline[6], (x + size * 0.2, y)])}" fill="#6d8ba0"/>'
        f'<path d="M{x - size * 1.1:.1f} {y + 1.6:.1f}q{size * 0.55:.1f} 2.4 {size * 1.1:.1f} 0t{size * 1.1:.1f} 0" fill="none" stroke="#7fa3b5" stroke-width="1" opacity="0.7"/>'
    )


def wave(x, y, rng):
    """One to three soft swells, none of them in a row with another."""
    swells = []

    for step in range(rng.choice((1, 2, 2, 3))):
        size = rng.uniform(2.8, 4.2)
        left, top = x + (-5, 1, -9)[step] + rng.uniform(-1.5, 1.5), y + (0, 4.6, 8)[step]
        swells.append(f'M{left - size:.1f} {top:.1f}q{size * 0.5:.1f} {-size * 0.62:.1f} {size:.1f} 0t{size:.1f} 0' + (f't{size:.1f} 0' if step == 0 else ''))

    return f'<path d="{"".join(swells)}" opacity="{rng.uniform(0.3, 0.7):.2f}"/>'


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


def junk(x, y, size):
    """A ship with stiff ribbed sails, for the seas of Asia."""
    sails = ''.join(
        f'<path d="M{mast - 7 * scale} -5L{mast - 5 * scale} {-5 - 20 * scale}Q{mast + 3 * scale} {-7 - 25 * scale} {mast + 7 * scale} {-3 - 16 * scale}L{mast + 8 * scale} -6Z" fill="{colour}"/>'
        f'<path d="M{mast - 6.4 * scale} {-5 - 6 * scale}L{mast + 7.8 * scale} {-5 - 5 * scale}M{mast - 5.8 * scale} {-5 - 13 * scale}L{mast + 7.4 * scale} {-4 - 11 * scale}" fill="none" stroke-width="0.8"/>'
        for mast, scale, colour in ((-10, 0.8, '#a8553c'), (4, 1.1, '#bd6a48'), (17, 0.6, '#a8553c'))
    )

    return (
        f'<g transform="translate({x} {y}) scale({size})">{sails}<path d="M-24-10L-20 0Q-17 6-9 6H11Q20 5 25-6Q12-1-10-2L-17-9Z" fill="#5a4038"/>'
        '<path d="M-27 9q5-3 10 0t10 0t10 0t10 0t10 0" fill="none" stroke-width="1.1"/></g>'
    )


def steamer(x, y, size):
    ship = landing.steamer(0, 0, '#2c5f68', '#c9cfd2', '#93a3b0', '#a8553c')
    smoke = '<path d="M1-29q-5-4-1-8t-3-9q7 2 7 8t3 7q0 3-6 2Z" fill="#8fa1ae" stroke="none" opacity="0.4"/>'
    swell = '<path d="M-29 8q5-3 10 0t10 0t10 0t10 0t10 0t9 0" fill="none"/>'
    return f'<g transform="translate({x} {y}) scale({size})">{smoke}{ship}{swell}</g>'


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


# --- Where the things stand ---------------------------------------------------------


class Ground:
    """What may still be drawn on, one point for each square unit of the map."""

    def __init__(self, land_mask):
        # A little more than the rule asks, for the pen and the soft shadow.
        self.free = room() > 2.5
        # What fades out at the edges of the map would be cut in half.
        self.free[:9] = self.free[-9:] = False
        self.free[:, :9] = self.free[:, -9:] = False
        self.land = land_mask

    @staticmethod
    def cut(left, top, right, bottom):
        return slice(max(0, math.floor(top)), math.ceil(bottom)), slice(max(0, math.floor(left)), math.ceil(right))

    def is_free(self, *box):
        part = self.free[self.cut(*box)]
        return part.size > 0 and bool(part.all()) and box[0] >= 0 and box[1] >= 0 and box[2] <= WIDTH and box[3] <= HEIGHT

    def is_land(self, *box):
        return bool(self.land[self.cut(*box)].all())

    def is_sea(self, *box):
        return not self.land[self.cut(*box)].any()

    def take(self, *box):
        self.free[self.cut(*box)] = False

    def claim(self, name, *box):
        """The place of a thing that is not strewn. It stops when the map data has moved a route or a name there."""
        if not self.is_free(*box) or not self.is_sea(*box):
            sys.exit(f'STOP: {name} stands in the way of a route, a city, a name or the land. Move it.')
        self.take(*box)


COMPASS = (138, 800, 58)
SHIPS = (
    ('the tall ship in the north Pacific', tall_ship, 70, 402, 0.95),
    ('the steamer in the Pacific', steamer, 140, 580, 0.85),
    ('the tall ship in the south Pacific', tall_ship, 262, 772, 0.8),
    ('the tall ship in the south Atlantic', tall_ship, 484, 786, 1),
    ('the steamer in the Indian Ocean', steamer, 806, 868, 0.9),
    ('the large junk', junk, 1132, 374, 1.1),
    ('the small junk', junk, 1106, 500, 0.75),
)


def strew(ground, rng):
    """Mountains, dunes, ice, trees and waves wherever nothing else is, from the largest to the smallest."""
    things, waves = [], []

    def kind_at(x, y):
        """The ground that the point lies deepest in, with uneven borders."""
        depth, kind = max((1 - math.hypot((x - cx) / rx, (y - cy) / ry), kind) for kind, cx, cy, rx, ry in GROUNDS)
        return kind if depth + rng.uniform(-0.12, 0.12) > 0 else None

    def place(x, y, half, height, taken, drawing, depth=2):
        """Draws a thing with its foot at the point, if it has room. Others may stand close behind it."""
        if not ground.is_free(x - half, y - height, x + half + 1, y + depth) or not ground.is_land(x - half * 0.8, y - 3, x + half * 0.8, y + 1):
            return False
        ground.take(x - half * taken, y - height * taken * 0.7, x + half * taken, y + 1)
        things.append((y, drawing()))
        return True

    for size, has_snow, points in RANGES:
        length = sum(math.dist(a, b) for a, b in zip(points, points[1:]))

        for _ in range(int(length * 5)):
            index = rng.randrange(len(points) - 1)
            t = rng.random()
            x, y = (a + (b - a) * t + rng.gauss(0, 9) for a, b in zip(points[index], points[index + 1]))
            width = size * rng.choice((rng.uniform(15, 24), rng.uniform(22, 38)))
            place(x, y, width / 2, width, 0.72, lambda: mountain(x, y, width, has_snow and width > 19, rng))

    for attempt in range(150000):
        x, y = rng.uniform(9, WIDTH - 9), rng.uniform(9, HEIGHT - 9)
        if not ground.free[int(y), int(x)]:
            continue

        if not ground.land[int(y), int(x)]:
            if y < 70 and rng.random() < 0.05 and ground.is_free(x - 9, y - 11, x + 9, y + 5) and ground.is_sea(x - 11, y - 9, x + 11, y + 5):
                ground.take(x - 16, y - 14, x + 16, y + 10)
                things.append((y, iceberg(x, y, rng.uniform(4, 7), rng)))
            elif len(waves) < 420 and ground.is_free(x - 13, y - 6, x + 15, y + 9) and ground.is_sea(x - 20, y - 14, x + 20, y + 14):
                ground.take(x - 17 - rng.uniform(0, 12), y - 13, x + 17 + rng.uniform(0, 12), y + 14)
                waves.append(wave(x, y, rng))
            continue

        kind = kind_at(x, y)
        # Woods grow in groves, with glades between them.
        is_glade = math.sin(x / 13 + 2 * math.sin(y / 29)) + math.sin(y / 11 + 2 * math.sin(x / 31)) < -1.35

        if kind not in ('ice', 'sand') and (is_glade or kind is None or attempt > 110000):
            if rng.random() < 0.02:
                place(x, y, 3.4, 5, 2.4, lambda: grass(x, y, rng))
            continue

        if kind == 'sand':
            place(x, y, 13, 7, 0.9, lambda: dune(x, y, rng), 5)
        elif kind == 'ice' and rng.random() < 0.25:
            place(x, y, 11, 8, 0.8, lambda: snowfield(x, y, rng))
        elif kind == 'spruce':
            place(x, y, 4.6, 15, 0.46, lambda: spruce(x, y, rng))
        elif kind == 'crown':
            place(x, y, 5.6, 13, 0.54, lambda: crown(x, y, rng))
        elif kind == 'acacia':
            place(x, y, 7.8, 14, 0.95, lambda: acacia(x, y, rng))
        elif kind == 'jungle':
            if rng.random() < 0.2:
                place(x, y, 7, 16, 0.55, lambda: palm(x, y, rng))
            else:
                place(x, y, 6.2, 14, 0.5, lambda: crown(x, y, rng, JUNGLE, rng.uniform(3.8, 5.4)))

    return ''.join(drawing for _, drawing in sorted(things)), ''.join(waves)


# --- The picture --------------------------------------------------------------------


def relief(quiet):
    """Light and shade on the rises of the land, as a picture. The lamp stands to the top left."""
    chance = np.random.default_rng(61)
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH] + 0.5
    height, folds = np.zeros((HEIGHT, WIDTH)), np.zeros((HEIGHT, WIDTH))

    for cell, strength in ((54, 0.5), (27, 0.36), (13, 0.2), (7, 0.08)):
        waves = Image.fromarray(chance.uniform(-1, 1, (HEIGHT // cell + 2, WIDTH // cell + 2)))
        waves = np.asarray(waves.resize(((WIDTH // cell + 2) * cell, (HEIGHT // cell + 2) * cell), Image.BICUBIC))
        # Ridges where the waves cross zero, as water leaves them.
        folds += strength * (1 - 2 * np.abs(waves[:HEIGHT, :WIDTH]))

    for half_width, points in RISES:
        away = np.min([from_line(x, y, *ends) for ends in zip(points, points[1:])], axis=0)
        height = np.maximum(height, np.exp(-((away / half_width) ** 2)))

    rows, columns = np.gradient(folds * (2.6 + 12 * height) + 6 * height)
    slope = columns * 0.55 + rows * 0.85
    picture = np.zeros((HEIGHT, WIDTH, 4))
    picture[..., :3] = np.where((slope > 0)[..., None], (196, 212, 224), (4, 9, 14))
    picture[..., 3] = np.where(slope > 0, np.clip(slope * 0.32, 0, 0.36) * quiet, np.clip(-slope * 0.62, 0, 0.6)) * 255

    return np.rint(picture).astype(np.uint8)


SIZE = (WIDTH * 2, HEIGHT * 2)
WHOLE = f'width="{WIDTH}" height="{HEIGHT}"'


def data_address(picture, kind='image/png'):
    """A file, or a picture as an array, to use inside a drawing."""
    if isinstance(picture, Path):
        content = picture.read_bytes()
    else:
        file = io.BytesIO()
        Image.fromarray(picture).save(file, 'PNG')
        content = file.getvalue()

    return f'data:{kind};base64,{base64.b64encode(content).decode()}'


def svg(content, size=SIZE, view=(WIDTH, HEIGHT)):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size[0]}" height="{size[1]}" viewBox="0 0 {view[0]} {view[1]}">{content}</svg>'


def ground_drawing(coast):
    """All that lies flat: water, shade and light on the land, borders and the coast line. It may lie under routes and
    names, so all of it that is light fades out there."""
    free = room()
    # Lines fade out quickly, and broad light slowly, so that nobody sees where the calm ground begins.
    quiet, hushed = np.clip(free / 14, 0, 1), np.clip(free / 30, 0, 1)
    hushed = np.asarray(Image.fromarray((hushed * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))) / 255 * np.clip(free / 18, 0, 1)
    shallows, lit_shallows = (
        ''.join(
            f'<path d="{coast}" fill="none" stroke="{colour}" stroke-width="{2 * far}" stroke-linejoin="round" opacity="{opacity}"/>'
            for far, opacity in zip((46, 31, 18, 8), opacities)
        )
        for colour, opacities in (('#205062', (0.07, 0.09, 0.09, 0.08)), ('#347c8c', (0.07, 0.1, 0.13, 0.2)))
    )
    washes = {
        kind: ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}"/>' for one, x, y, rx, ry in GROUNDS if one == kind)
        for kind in ('ice', 'spruce', 'crown', 'jungle', 'acacia', 'sand')
    }

    borders = landing.path(URALS, closed=False) + landing.path(KHORASAN, closed=False)

    return svg(f"""<defs>{landing.stain('night', 12, 0.005, '#050c12', 2.6, 0.47)}{landing.stain('teal', 31, 0.006, '#1c5262', 2.2, 0.5)}
{landing.stain('dusk', 47, 0.012, SHADE, 2.4, 0.48)}
<filter id="soft" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.6"/></filter><filter id="broad" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="12"/></filter>
<clipPath id="land"><path d="{coast}" clip-rule="evenodd"/></clipPath>
<mask id="water"><rect {WHOLE} fill="#fff"/><path d="{coast}" fill="#000" fill-rule="evenodd"/></mask>
<mask id="edges"><rect {WHOLE} fill="#000"/><rect x="30" y="30" width="{WIDTH - 60}" height="{HEIGHT - 60}" rx="30" fill="#fff" filter="url(#broad)"/></mask>
<mask id="quiet"><image {WHOLE} href="{data_address((quiet * 255).astype(np.uint8))}"/></mask>
<mask id="hushed"><image {WHOLE} href="{data_address((hushed * 255).astype(np.uint8))}"/></mask></defs>
<g mask="url(#edges)"><g mask="url(#water)"><rect {WHOLE} filter="url(#night)" opacity="0.6"/><rect {WHOLE} filter="url(#teal)" opacity="0.28"/>
{shallows}<g mask="url(#hushed)">{lit_shallows}</g>
<path d="{coast}" fill="{SHADE}" fill-rule="evenodd" transform="translate(4 7)" filter="url(#soft)" opacity="0.75"/></g></g>
<g clip-path="url(#land)">
<rect {WHOLE} filter="url(#dusk)" opacity="0.24"/>
<g filter="url(#broad)"><g fill="#04130f" opacity="0.2">{washes['spruce']}{washes['crown']}{washes['jungle']}</g></g>
<image {WHOLE} href="{data_address(relief(quiet))}"/>
<g mask="url(#hushed)"><g filter="url(#broad)"><g fill="#c98f4e" opacity="0.24">{washes['sand']}</g><g fill="#8a8a48" opacity="0.13">{washes['acacia']}</g><g fill="#a9c6d6" opacity="0.5">{washes['ice']}</g></g></g>
<path d="{coast}" fill="none" stroke="{SHADE}" stroke-width="13" filter="url(#soft)" transform="translate(-3 -5)" opacity="0.5"/>
<g mask="url(#quiet)"><path d="{coast}" fill="none" stroke="#b9cbe0" stroke-width="7" filter="url(#soft)" transform="translate(2 3)" opacity="0.3"/></g></g>
<path d="{coast}" fill="none" stroke="{SHADE}" stroke-width="2.8" stroke-linejoin="round" opacity="0.8"/>
<path d="{borders}" fill="none" stroke="{SHADE}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 6" opacity="0.7"/>
<g mask="url(#quiet)"><path d="{coast}" fill="none" stroke="#b4c4d8" stroke-width="1.4" stroke-linejoin="round"/>
<path d="{borders}" fill="none" stroke="{INK}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="0 6" opacity="0.8"/></g>""")


def things_drawing(land_mask, rng):
    """All that is an object. The script measures that none of it comes near routes, cities and names."""
    ground = Ground(land_mask)
    x, y, radius = COMPASS
    ground.claim('the compass rose', x - radius * 1.2, y - radius * 1.2, x + radius * 1.2, y + radius * 1.2)
    ships = []

    for name, draw, x, y, size in SHIPS:
        ground.claim(name, x - 32 * size, y - 38 * size, x + 36 * size, y + 12 * size)
        ships.append(draw(x, y, size))

    scenery, waves = strew(ground, rng)

    return svg(f"""<defs>
<filter id="cast" color-interpolation-filters="sRGB" x="-0.02" y="-0.02" width="1.04" height="1.04"><feDropShadow dx="0.9" dy="1.5" stdDeviation="0.8" flood-color="{SHADE}" flood-opacity="0.7"/></filter>
<linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3ccd2" stop-opacity="0.95"/><stop offset="0.55" stop-color="#8795a0" stop-opacity="0.7"/><stop offset="1" stop-color="#6f7f8c" stop-opacity="0.12"/></linearGradient>
<linearGradient id="dim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26384a" stop-opacity="0.98"/><stop offset="0.6" stop-color="#142430" stop-opacity="0.85"/><stop offset="1" stop-color="{SHADE}" stop-opacity="0.2"/></linearGradient>
<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98d55" stop-opacity="0.75"/><stop offset="1" stop-color="#8a6a42" stop-opacity="0.1"/></linearGradient>
<linearGradient id="snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d5e3eb" stop-opacity="0.85"/><stop offset="1" stop-color="#88a4b6" stop-opacity="0.08"/></linearGradient>
<linearGradient id="melt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d8098" stop-opacity="0.85"/><stop offset="1" stop-color="#38566b" stop-opacity="0.15"/></linearGradient></defs>
<g fill="none" stroke="#7ea3b6" stroke-width="1.2" stroke-linecap="round">{waves}</g>
<g stroke-linejoin="round" stroke-linecap="round"><g filter="url(#cast)">{scenery}</g>
<g stroke="{INK}" stroke-width="1.1" filter="url(#cast)">{''.join(ships)}</g><g stroke="{CREAM}">{compass(*COMPASS)}</g></g>""")


def edge_fade(scale=2):
    """Leaves nothing at the edges of the map, because the board goes on past them without a drawing."""
    y, x = np.mgrid[0 : HEIGHT * scale, 0 : WIDTH * scale] / scale
    aside = np.minimum(np.minimum(x, WIDTH - 1 / scale - x), np.minimum(y, HEIGHT - 1 / scale - y))

    return np.clip(aside / 7, 0, 1)


# How strong the light and the dark of the paper are.
GRAIN = (1.1, 2.2)


def with_grain(picture, land_mask):
    """Lays the paper tile over the drawing as light and shade, since there is no ground under it to change. Its light
    stays away from the calm ground."""
    tile = np.asarray(Image.open(PAPER_TILE).convert('L'), float)
    grain = np.tile(tile / np.median(tile) - 1, (2, 3))[: SIZE[1], : SIZE[0]]
    quiet = np.clip(room(2) / 14, 0, 1)
    strength = np.where(grain > 0, grain * quiet * GRAIN[0], -grain * GRAIN[1])
    # Where the sea has faded out there is no paper either.
    y, x = np.mgrid[0 : SIZE[1], 0 : SIZE[0]] / 2
    aside = np.minimum(np.minimum(x, WIDTH - x), np.minimum(y, HEIGHT - y))
    strength *= np.where(land_mask.repeat(2, 0).repeat(2, 1), 1, np.clip((aside - 12) / 36, 0, 1))
    layer = np.zeros((*grain.shape, 4))
    layer[..., :3] = np.where(grain > 0, 225, 4)[..., None]
    layer[..., 3] = np.clip(strength, 0, 0.5) * 255

    return Image.alpha_composite(picture, Image.fromarray(np.rint(layer).astype(np.uint8)))


def thing_problems(things):
    """Where a drawn thing lies on the ground that has to stay calm. Read from its pixels, not from the plan."""
    seen = np.asarray(things)[..., 3] > 8
    rows, columns = np.nonzero(seen & (room(2) < 0))
    spots = []

    for x, y in zip(columns / 2, rows / 2):
        if all(math.dist((x, y), spot) > 30 for spot in spots):
            spots.append((x, y))

    return [
        f'a drawn thing at {x:.0f}, {y:.0f} is within {ROUTE_SPACE} units of a route, {CITY_SPACE} of a city or under a name'
        for x, y in spots
    ]


# --- Pictures to look at --------------------------------------------------------------

FEVERS = ('ember', 'glass', 'moss', 'static')
CSS = re.search(r'\n    \.four-fevers \{(.*?)\n    \}', (ROOT / 'resources/css/app.css').read_text(), re.S)[1]
COLOURS = dict(re.findall(r'--color-([\w-]+): (#[0-9a-f]{6});', CSS))
DRAWS = {'first-look-a': ('glass', 'static', 'ember', 'moss'), 'first-look-b': ('moss', 'ember', 'static', 'glass')}


def line_path(line):
    """A link with fewer points, since a tenth of them still looks smooth."""
    return landing.path(line[:: max(1, (len(line) - 1) // 60)], closed=False) + f'L{line[-1][0]} {line[-1][1]}'


def table(land, fevers, scale, size, picture=None, has_names=False):
    """The board as the page draws it at this scale, with an empty city everywhere, and enlarged to the size."""
    ground = ''.join(
        f'<path d="{path}" fill="{COLOURS[f"land-{fever}"]}"/>' for path, fever in zip(land.values(), fevers)
    )
    drawing = f'<image {WHOLE} href="{data_address(picture)}"/>' if picture else ''
    lines = {'land': '', 'sea': ''}

    for link in LINKS:
        lines[link['kind']] += ''.join(line_path(line) for line in link_lines(link))

    is_far = scale < 0.5
    dots = ''.join(
        f'<circle cx="{city["x"] * scale}" cy="{city["y"] * scale}" r="{4 * growth(scale)}"/>' for city in WORLD['cities']
    )
    names = ''

    if has_names:
        for texts, side, left, top, width in names_at('0.75', scale):
            anchor, x = {'e': ('start', left), 'w': ('end', left + width)}.get(side, ('middle', left + width / 2))
            names += ''.join(
                f'<text x="{x:.2f}" y="{top + NAME_LINE * (index + 0.5):.2f}" dy="0.33em" text-anchor="{anchor}">{text}</text>'
                for index, text in enumerate(texts)
            )
        names += ''.join(f'<text x="{left:.2f}" y="{middle:.2f}" dy="0.33em">{text}</text>' for text, left, middle, _ in edge_names_at(scale))

    return svg(
        f'<style>@font-face{{font-family:Page;font-weight:600;src:url({data_address(FONT_FILE, "font/woff2")})}}</style>'
        f'<rect width="100%" height="100%" fill="{COLOURS["felt"]}"/><g transform="scale({scale})">{ground}{drawing}'
        f'<g fill="none" stroke="{COLOURS["board-line"]}" stroke-width="{(1.3 if is_far else 2) / scale}"><path d="{lines["land"]}"/>'
        f'<path d="{lines["sea"]}" stroke-dasharray="{" ".join(str(part / scale) for part in ((3, 3) if is_far else (7, 5)))}"/></g></g>'
        f'<g fill="{COLOURS["on-board"]}" stroke="{COLOURS["felt"]}"><g stroke-width="2">{dots}</g>'
        f'<g font-family="Page" font-weight="600" font-size="{NAME_SIZE}" stroke-width="{OUTLINE}" stroke-linejoin="round" paint-order="stroke">{names}</g></g>',
        size,
        (WIDTH * scale, HEIGHT * scale),
    )


# --- The files for the page ---------------------------------------------------------------

# The width in pixels, and the most bytes of the AVIF. A WebP may have 25% more.
WIDTHS = ((WIDTH, 150_000), (WIDTH * 2, 350_000))
# A WebP keeps its transparency without loss, so it gets only each 16th of the 255 levels. An AVIF does best with all.
STEPS = {'.avif': 1, '.webp': 16}
# So much of 255 may be left at the edges of an AVIF. There the sea has the colour of the board, so nobody sees it.
CLEAR = 8


def rgb(colour):
    return np.array(list(bytes.fromhex(colour[1:])), float)


TINTS = {name: rgb(COLOURS[name]) for name in ('felt', *(f'land-{fever}' for fever in FEVERS))}


def lamp(name):
    """The colour and the opacity of a layer of the lamp."""
    light = re.search(r'--lamp-light: ([\d ]+);', (ROOT / 'resources/css/app.css').read_text())[1]
    colour, opacity = re.search(rf'--{name}: rgb\(([\d ]+) / ([\d.]+)\);', CSS.replace('var(--lamp-light)', light)).groups()

    return np.array(colour.split(), float), float(opacity)


LAMPS = {'no lamp': (0, 0), 'lit': lamp('lamp-felt'), 'in the shade': lamp('lamp-felt-shade')}
# What lies on each kind of calm ground, and the least contrast that it needs there.
MARKS = {
    'routes': (['board-line'], 3),
    'cities': ([f'fever-{fever}' for fever in FEVERS], 3),
    'names': (['on-board'], 4.5),
}


def with_calm_alpha(picture, land_mask, step):
    """The picture as it looks, with a transparency that takes little room in a file. The grain in the transparency took
    more bytes than all the colours. So it is made smooth here, in steps, and the colours make up for it. The sea always
    lies on the board, so there the board is painted in and nothing shows through. On land the colours are made for the
    middle of the four tints. Over a single tint they differ from the drawing by half a level of 255."""
    scale = picture.width // WIDTH
    is_land = land_mask.repeat(scale, 0).repeat(scale, 1)
    pixels = np.asarray(picture, float)
    alpha, most = pixels[..., 3], 255 * edge_fade(scale)
    smooth = picture.getchannel('A').filter(ImageFilter.GaussianBlur(1.5 * scale))
    calm = np.where(is_land, np.minimum(np.asarray(smooth, float), most), most)
    calm = np.minimum(np.rint(calm / step) * step, 255)
    tints = np.mean([TINTS[f'land-{fever}'] for fever in FEVERS], axis=0)
    ground = np.where(is_land[..., None], tints, TINTS['felt'])
    colours = ground + (pixels[..., :3] - ground) * (alpha / np.maximum(calm, 1))[..., None]

    return Image.fromarray(np.dstack((np.rint(np.clip(colours, 0, 255)), calm)).astype(np.uint8))


def decode(path):
    """All four channels, unlike the helpers for solid pictures in materials/make.py."""
    target = path.with_name(f'{path.name}.png')
    if path.suffix == '.avif':
        encode.run('avifdec', '-d', 8, path, target)
    else:
        encode.run('dwebp', '-quiet', path, '-o', target)

    return Image.open(target)


def has_metadata(path):
    """Looks for the parts themselves. encode.has_metadata takes any transparent WebP for a file with metadata."""
    if path.suffix == '.avif':
        return encode.has_metadata(path)

    content, at = path.read_bytes(), 12

    while at < len(content):
        if content[at : at + 4] in (b'EXIF', b'XMP ', b'ICCP'):
            return True
        length = int.from_bytes(content[at + 4 : at + 8], 'little')
        at += 8 + length + length % 2

    return False


def luminance(colours):
    """As encode.luminance, for the red, green and blue of many pixels."""
    parts = colours / 255
    linear = np.where(parts <= 0.04045, parts / 12.92, ((parts + 0.055) / 1.055) ** 2.4)

    return linear @ np.array((0.2126, 0.7152, 0.0722))


def least_contrasts(pixels, calm):
    """The lowest contrast of each kind of mark in each light, over the board and all four tints."""
    lowest = {}

    for kind, mask in calm.items():
        # The same pixel comes back many times.
        seen = np.unique(pixels[mask], axis=0).astype(float)
        alpha = seen[:, 3:] / 255
        darkest = min(encode.luminance(rgb(COLOURS[mark])) for mark in MARKS[kind][0])

        for light, (cover, opacity) in LAMPS.items():
            lightest = max(
                luminance((seen[:, :3] * alpha + ground * (1 - alpha)) * (1 - opacity) + np.multiply(cover, opacity)).max()
                for ground in TINTS.values()
            )
            # Under 1 when the ground is lighter than the mark.
            lowest[kind, light] = (darkest + 0.05) / (lightest + 0.05)

    return lowest


def file_problems(path, picture, lowest, land):
    """What is wrong with a decoded file."""
    name, scale = path.name, picture.width // WIDTH
    alpha = np.asarray(picture)[..., 3]
    problems = [
        f'{name}: {kind} have {contrast:.2f}:1 {light}, at least {MARKS[kind][1]}'
        for (kind, light), contrast in lowest.items()
        if contrast < MARKS[kind][1]
    ]
    # A tenth of the units each way is enough to tell.
    x, y = (part.ravel() for part in np.meshgrid(np.arange(5, WIDTH, 10), np.arange(5, HEIGHT, 10)))
    for region, line in land.items():
        inside = is_in(np.column_stack((x, y)), read_path(line))
        if np.median(alpha[y[inside] * scale, x[inside] * scale]) > 127:
            problems.append(f'{name}: hides more than half of the fever on most of {region}')
    if max(alpha[[0, -1]].max(), alpha[:, [0, -1]].max()) > CLEAR:
        problems.append(f'{name}: is not clear at the edges')
    if has_metadata(path):
        problems.append(f'{name}: has metadata')

    return problems


def encode_all(picture, land_mask, land, folder):
    """The four files in the folder, each at the highest quality that fits its limit, and only if all of them are right."""
    jobs = []

    for width, limit in WIDTHS:
        sized = picture.resize((width, width * HEIGHT // WIDTH), Image.LANCZOS)
        for kind, most in (('.avif', limit), ('.webp', limit * 5 // 4)):
            target = folder / f'map-{width}{kind}'
            source = target.with_name(f'{target.name}-source.png')
            with_calm_alpha(sized, land_mask, STEPS[kind]).save(source)
            jobs.append((source, target, most))

    with ThreadPoolExecutor() as pool:
        qualities = list(pool.map(lambda job: encode.encode_within(*job), jobs))

    calm = {width: {kind: room(width // WIDTH, 1, (kind,)) < 0 for kind in MARKS} for width, _ in WIDTHS}
    problems = []

    for (_, path, limit), quality in zip(jobs, qualities):
        decoded = decode(path)
        if decoded.mode != 'RGBA' or decoded.width not in calm or decoded.height * WIDTH != decoded.width * HEIGHT:
            sys.exit(f'STOP: {path.name} is {decoded.size} {decoded.mode}. Nothing was written.')
        lowest = least_contrasts(np.asarray(decoded), calm[decoded.width])
        print(f'{path.name:<14}{path.stat().st_size:>8,} of {limit:,} bytes, quality {quality}')
        print('\n'.join(f'    {kind:<8}{light:<14}{contrast:.2f}' for (kind, light), contrast in lowest.items()))
        problems += file_problems(path, decoded, lowest, land)

    stop_at(problems)

    return [path for _, path, _ in jobs]


# --- Files ----------------------------------------------------------------------------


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

    x, y = np.meshgrid(np.arange(WIDTH) + 0.5, np.arange(HEIGHT) + 0.5)
    land_mask = is_in(np.column_stack((x.ravel(), y.ravel())), [np.array(shore) for shore in shores]).reshape(HEIGHT, WIDTH)

    with tempfile.TemporaryDirectory() as temporary:
        temporary = Path(temporary)
        landing.render(things_drawing(land_mask, random.Random(63)), SIZE, temporary / 'things.png')
        landing.render(ground_drawing(path_of(shores)), SIZE, temporary / 'ground.png')
        ground, things = (Image.open(temporary / name).convert('RGBA') for name in ('ground.png', 'things.png'))
        stop_at(thing_problems(things))
        pixels = np.array(with_grain(Image.alpha_composite(ground, things), land_mask))
        pixels[..., 3] = np.rint(pixels[..., 3] * edge_fade())
        files = encode_all(Image.fromarray(pixels), land_mask, land, temporary)
        # One by one: a run broken off here leaves a mix, which a new run repairs.
        LAND_FILE.write_text(json.dumps(land, indent=4) + '\n')
        for path in files:
            move(path, LAND_FILE.with_name(path.name))

    print(f'{LAND_FILE} {LAND_FILE.stat().st_size:,} bytes')
    folder = Path(sys.argv[1]).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    picture = folder / 'map.png'
    Image.fromarray(pixels).save(picture)

    for name, fevers in DRAWS.items():
        landing.render(table(land, fevers, 0.75, SIZE, picture, has_names=True), SIZE, folder / f'{name}.png')

    fevers, phone = DRAWS['first-look-a'], (750, 563)
    landing.render(table(land, fevers, 375 / WIDTH, phone, picture), phone, folder / 'first-look-phone.png')
    landing.render(table(land, fevers, 0.75, SIZE), SIZE, folder / 'plain.png')


if __name__ == '__main__':
    main()
