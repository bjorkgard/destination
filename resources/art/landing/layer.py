"""Cuts the pieces of the landing page's moving layer (T18) from the renders of scene.py, and encodes them.

Run from anywhere, with avifenc, avifdec and magick installed, and numpy and Pillow in Python:

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
        --python-exit-code 1 --python resources/art/landing/scene.py -- layer final <renders>
    python3 resources/art/landing/layer.py <renders>

It writes public/landing/<game>/layer/<still>-<width>-<piece>.avif, nine for each size of the stills, and the
game's layer.json with the place of each piece, its outline and its roll, in pixels of that size, the version
that every address of a piece carries, and the piece that tells how large the objects are drawn. The table is
the lowest piece. Each of the others is the difference between what lies there already and the next render, so
all of them at rest give the still.

Two renders also differ by noise, all over the picture. So a piece only holds what hangs together with its
object, and where no later piece lies, every render first takes its pixels from the last one.

Every size is cut, laid and measured on its own. Every file is decoded again and laid, and compared with the
renders. The text area of the table is measured as in encode.py. Nothing is written unless every limit is met
for all four sizes. The files are then moved one by one, so a run broken off at that point is repaired by a
new one.
"""

import json
import re
import sys
import tempfile
from hashlib import sha256
from pathlib import Path
from shutil import move

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True  # so that the import leaves no folder in the repository
import encode as site

OUTPUT = site.OUTPUT / "layer"

CARDS = ("ferry-card", "tram-card")
# The piece whose outline tells the page how large the objects are drawn in each size.
MEASURE = "tram-card"
PIECES = ("ferry-card-shadow", "ferry-card", "tram-card-shadow", "tram-card", "tram-1", "tram-2", "tram-3", "tram-4")

# In levels of 8 bits: the largest difference, as a mean of 3 x 3 pixels, that counts as render noise.
NOISE = 3
# How many levels the lossless picture may be off, in a shadow and at the rim of an object, for an even alpha. An
# exact one turns noise in near black into hard specks, which are seen when the piece moves.
SLACK, RIM_SLACK = 1, 2
DARK = 40  # the level of the brightest channel under which wood is in a card's shadow
RIM = 2  # pixels round a card that the denoiser has mixed with it
CLEAR = 2  # pixels round each piece, so that a browser that scales it meets no cut edge
# At 60 the alpha of a shadow is much smaller and passes. Its colour does not pass at 60, and at 1280 not at the
# quality of the still either, so it has a little more.
SHADOW_ALPHA_QUALITY, ALPHA_QUALITY = 60, 90
SHADOW_MORE_QUALITY = 5

# How far the pieces at rest may be from the render: levels, and shares of what encoding does to the still.
MAX_MEAN, MAX_HIGH, MAX_ENCODED, MIN_SHARPNESS = 1, 4, 1.5, 0.9
MAX_BYTES = {2560: 550_000}  # for the files of one size, by its width
MAX_BYTES_OTHERS = 400_000


def read(path, mode="RGB"):
    return np.asarray(Image.open(path).convert(mode)).astype(np.float64)


def read_mask(path, shape):
    raw = site.run("magick", path, "-colorspace", "Gray", "-depth", 16, "-endian", "LSB", "gray:-")
    mask = np.frombuffer(raw, "<u2").reshape(shape) / 65535
    # Scaling leaves a faint tail round the object. Less than one level is no alpha, and would draw noise into the piece.
    return np.where(mask < 1 / 255, 0, mask)


def scale(source, target, width, height):
    """As encode.py does it. The masks go the same way, so that they fit the scaled pictures."""
    site.run("magick", source, "-alpha", "off", "-strip", "-filter", "Lanczos", "-resize", f"{width}x{height}!", target)
    return target


def scale_places(places, factor):
    """The pool, outlines and rolls of scene.py in pixels of a smaller picture."""
    if isinstance(places, dict):
        return {name: scale_places(value, factor) for name, value in places.items()}
    if isinstance(places, list):
        return [scale_places(value, factor) for value in places]
    return round(places * factor, 1)


def over(piece, place, ground):
    """As a browser does it: in the stored sRGB values, ending in 8 bits."""
    laid = ground.copy()
    part = laid[place["top"] : place["top"] + place["height"], place["left"] : place["left"] + place["width"]]
    alpha = piece[:, :, 3:] / 255
    part[:] = np.round(part * (1 - alpha) + piece[:, :, :3] * alpha)
    return laid


def least_alpha(target, laid, slack):
    """The least alpha for which some colour from 0 to 255 takes what is laid to within slack of the target."""
    way = np.sign(target - laid) * np.maximum(np.abs(target - laid) - slack, 0)
    return np.clip(np.where(way > 0, way / np.maximum(255 - laid, 1), -way / np.maximum(laid, 1)).max(axis=2), 0, 1)


def smooth(values):
    """The mean of each pixel and its eight neighbours."""
    wide = np.pad(values, 1, mode="edge")
    return sum(np.roll(wide, (down, across), (0, 1)) for down in (-1, 0, 1) for across in (-1, 0, 1))[1:-1, 1:-1] / 9


def shadow_alpha(target, laid, dark):
    """The alpha that takes what is laid nearest to the target with one dark colour."""
    way = dark - laid
    return np.clip(((target - laid) * way).sum(axis=2) / np.maximum((way**2).sum(axis=2), 1), 0, 1)


def fill(colour, alpha):
    """Spreads the colours of the piece into the clear area, so that the encoder meets no step there."""
    known = (alpha > 0)[:, :, None].astype(float)
    levels = [(colour * known, known)]
    while max(levels[-1][0].shape[:2]) > 1:
        c, k = (np.pad(v, ((0, v.shape[0] % 2), (0, v.shape[1] % 2), (0, 0))) for v in levels[-1])
        c, k = (v[0::2, 0::2] + v[1::2, 0::2] + v[0::2, 1::2] + v[1::2, 1::2] for v in (c, k))
        levels.append((c / np.maximum(k, 1), np.minimum(k, 1)))
    spread = levels[-1][0]
    for c, k in reversed(levels[:-1]):
        spread = spread.repeat(2, 0).repeat(2, 1)[: c.shape[0], : c.shape[1]]
        spread = c + spread * (1 - k)
    return spread


def reach(target, before, mask, rolls):
    """Where an object lies and where its shadow falls: all that gets darker and hangs together with the object."""
    # The object is left out of the mean, or noise beside it would count as its shadow. Light that it throws on
    # other things is not its own, and stays where it is when the object moves.
    changed = smooth(np.where(mask > 0, 0, (before - target).max(axis=2))) > NOISE
    if rolls:
        # What a tram takes from the dark of a card's shadow is a black speck when it rolls out on lit wood.
        changed &= before.max(axis=2) > DARK
    changed |= mask > 0
    found, last = mask > 0, 0
    while found.sum() > last:
        last = found.sum()
        found = grow(found, 8) & changed
    return found


def settle(renders, areas):
    """Each render with the pixels of the last one wherever no later piece lies, so that noise is in no piece."""
    settled = [renders[-1]]
    for render, area in zip(renders[-2::-1], areas[::-1]):
        settled.insert(0, np.where(area[:, :, None], render, settled[0]))
    return settled


def cut(target, laid, mask, area, has_shadow):
    """An object takes its alpha from its mask, a shadow from how dark it is. The colour is what then gives the target."""
    # The mask is in linear light and a browser blends the stored values, so a light rim over dark needs a little more.
    least = np.where(area, least_alpha(target, laid, RIM_SLACK), 0)
    shade = 0
    if has_shadow:
        dark = np.percentile(target[area & (mask == 0)], 10, axis=0)
        # As in reach(): a tram takes no shadow with it from the dark of a card's.
        shaded = area & (laid.max(axis=2) > DARK) if mask.any() else area
        shade = np.where(shaded, shadow_alpha(target, laid, dark), 0)
        least = np.where(area & (mask == 0), least_alpha(target, laid, SLACK), least)
    # What is laid shows through both the edge of the object and the shadow beside it.
    alpha = np.maximum(1 - (1 - mask) * (1 - shade), least)
    alpha = np.ceil(alpha * 255 - 1e-6) / 255
    colour = np.clip((target - laid * (1 - alpha[:, :, None])) / np.maximum(alpha, 1 / 255)[:, :, None], 0, 255)
    rows, columns = np.where(alpha > 0)
    top, bottom, left, right = rows.min() - CLEAR, rows.max() + 1 + CLEAR, columns.min() - CLEAR, columns.max() + 1 + CLEAR
    if top < 0 or left < 0 or bottom > mask.shape[0] or right > mask.shape[1]:
        sys.exit("STOP: a piece reaches the edge of the picture")
    alpha, colour = alpha[top:bottom, left:right], colour[top:bottom, left:right]
    piece = np.dstack([np.round(fill(colour, alpha)), np.round(alpha * 255)])
    return piece, {"left": int(left), "top": int(top), "width": int(right - left), "height": int(bottom - top)}


def encode_piece(source, target, quality, alpha_quality):
    """As encode.py does it, and with alpha."""
    site.run("avifenc", "-q", quality, "--qalpha", alpha_quality, "-s", 4, "-d", 10, "-y", 444, "--cicp", "1/13/6",
             "--ignore-exif", "--ignore-xmp", "--ignore-profile", source, target)


def decoded(path, mode="RGB"):
    target = path.with_suffix(".decoded.png")
    site.run("avifdec", "-d", 8, path, target)
    return read(target, mode)


def grow(area, steps):
    """Four neighbours and eight neighbours in turn, which is close to round."""
    for step in range(steps):
        wide = np.pad(area, 1)
        grown = wide.copy()
        shifts = [(0, 1), (0, -1), (1, 0), (-1, 0)] + ([(1, 1), (1, -1), (-1, 1), (-1, -1)] if step % 2 else [])
        for shift in shifts:
            grown |= np.roll(wide, shift, (0, 1))
        area = grown[1:-1, 1:-1]
    return area


def areas_of(mask, target, before):
    """The object's edge, its inside, and its shadow."""
    body = mask >= 0.5
    edge = grow(body, 4) & grow(~body, 4)
    return {"edge": edge, "inside": body & ~edge, "shadow": ~body & ~edge & (np.abs(target - before).max(axis=2) > 4)}


def sharpness(picture, area):
    grey = picture @ np.array([0.2126, 0.7152, 0.0722])
    edges = -4 * grey
    for shift in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        edges += np.roll(grey, shift, (0, 1))
    return edges[area].var()


def compare(title, target, plain, coded, plainly_coded, areas):
    """Prints how far the pieces are from the target, and gives what is wrong. The last picture is the target itself encoded."""
    faults = []
    for part, area in areas.items():
        if not area.any():
            continue
        lossless, encoded, baseline = (np.abs(picture - target)[area] for picture in (plain, coded, plainly_coded))
        mean, high, share = lossless.mean(), np.percentile(lossless, 99.9), encoded.mean() / baseline.mean()
        sharp = sharpness(coded, area) / sharpness(plainly_coded, area) if part == "inside" else None
        passed = mean <= MAX_MEAN and high <= MAX_HIGH and share <= MAX_ENCODED and (sharp is None or sharp >= MIN_SHARPNESS)
        print(f"  {'PASS' if passed else 'FAIL'}  {title:<19}{part:<8}{area.sum():>8}{mean:>8.3f}{high:>7.1f}{encoded.mean():>9.3f}{share:>7.2f}"
              + (f"{sharp:>8.3f}" if sharp else ""))
        if not passed:
            faults.append(f"{title}, {part}")
    return faults


def check_text(table, zone, width, height):
    """The rules of encode.py for the text area. Gives what is wrong."""
    brightest, average = site.text_area(table, zone, width, height)
    colour = site.luminance(site.evening("table"))
    text, away = site.contrast(site.luminance(site.evening("ink")), brightest), site.contrast(colour, average)
    side, bound = ("lighter", site.MAX_LIGHTER) if average > colour else ("darker", site.MAX_DARKER)
    passed = text >= site.MIN_TEXT_CONTRAST and away <= bound
    print(f"  {'PASS' if passed else 'FAIL'}  text {text:.2f}:1 on the brightest pixel, at least {site.MIN_TEXT_CONTRAST}. "
          f"Its area is {away:.2f}:1 {side} than the table, at most {bound}")
    return [] if passed else ["the text area"]


def make(size, most, zone, renders, places, folder):
    """Leaves the files of one size in the folder. Gives its part of layer.json, and what is wrong."""
    still, width, height = size
    title = f"{still}-{width}"
    print(f"\n{still}, {width} x {height}. Lossless mean at most {MAX_MEAN} and 99.9% at most {MAX_HIGH} levels, encoded at most "
          f"{MAX_ENCODED} of the still's own loss, sharpness at least {MIN_SHARPNESS}")
    print(f"        {'piece':<19}{'part':<8}{'pixels':>8}{'mean':>8}{'99.9%':>7}{'encoded':>9}{'share':>7}{'sharp':>8}")

    def scaled(name):
        return scale(renders / f"{still}-{name}.png", folder / f"{name}.png", width, height)

    whole = scaled(PIECES[-1])
    quality = site.encode_within(whole, folder / "whole.avif", most)

    raw = [read(scaled(name)) for name in ("table", *PIECES)]
    masks = {name: read_mask(scaled(f"{name}-mask"), (height, width)) for name in PIECES if not name.endswith("-shadow")}
    areas = []
    for name, before, target in zip(PIECES, raw, raw[1:]):
        if name in CARDS:
            areas.append(grow(masks[name] > 0, RIM))
        else:
            # What is left is a card's shadow, which lies still, or a tram.
            is_tram = not name.endswith("-shadow")
            areas.append(reach(target, before, masks[name.removesuffix("-shadow")], rolls=is_tram))
    settled = settle(raw, areas)
    for name, target, render in zip(PIECES, settled, raw):
        # Nothing but noise may be settled.
        off = np.abs(target - render)
        if off.mean() > MAX_MEAN or np.percentile(off, 99.9) > MAX_HIGH:
            sys.exit(f"STOP: {title}: what {name} changes is not all in its piece. Nothing was written.")

    def save(picture, name):
        Image.fromarray(picture.astype(np.uint8)).save(folder / name)
        return folder / name

    table = folder / f"{title}-table.avif"
    site.encode_within(save(settled[0], "table.png"), table, most)
    before = plain = settled[0]
    coded = decoded(table)
    pieces, faults, seen = {"table": {"left": 0, "top": 0, "width": width, "height": height}}, check_text(table, zone, width, height), []
    for name, target, area in zip(PIECES, settled[1:], areas):
        only_shadow = name.endswith("-shadow")
        mask = np.zeros((height, width)) if only_shadow else masks[name]
        piece, place = cut(target, plain, mask, area, name not in CARDS)

        file = folder / f"{title}-{name}.avif"
        qualities = (quality + SHADOW_MORE_QUALITY, SHADOW_ALPHA_QUALITY) if only_shadow else (quality, ALPHA_QUALITY)
        encode_piece(save(piece, "piece.png"), file, *qualities)
        site.encode(save(target, "target.png"), folder / "target.avif", quality)

        parts = areas_of(mask, target, before)
        changed = np.logical_or.reduce(list(parts.values()))
        # The measure must see a layer that is wrong: this piece left out.
        if np.percentile(np.abs(plain - target)[changed], 99.9) <= MAX_HIGH:
            sys.exit(f"STOP: {title}: the measure does not see that {name} is left out. Nothing was written.")
        plain, coded = over(piece, place, plain), over(decoded(file, "RGBA"), place, coded)
        faults += compare(name, target, plain, coded, decoded(folder / "target.avif"), parts)
        pieces[name] = place | places["objects"].get(name, {})
        seen.append(parts)
        before = target

    edge, inside, shadow = (np.logical_or.reduce([parts[part] for parts in seen]) for part in ("edge", "inside", "shadow"))
    parts = {"edge": edge, "inside": inside & ~edge, "shadow": shadow & ~edge & ~inside, "rest": ~(edge | inside | shadow)}
    faults += compare("the whole", before, plain, coded, decoded(folder / "whole.avif"), parts)

    files = {name: folder / f"{title}-{name}.avif" for name in pieces}
    faults += [f"{file.name} has metadata" for file in files.values() if site.has_metadata(file)]
    sizes = {name: file.stat().st_size for name, file in files.items()}
    total, limit = sum(sizes.values()), MAX_BYTES.get(width, MAX_BYTES_OTHERS)
    print(f"  {'PASS' if total <= limit else 'FAIL'}  {total / 1000:.1f} KB, at most {limit / 1000:.0f}, quality {quality}: "
          + ", ".join(f"{name} {size / 1000:.1f}" for name, size in sizes.items()))
    if total > limit:
        faults.append(f"{total / 1000:.1f} KB")
    return {"size": [width, height], "pool": places["pool"], "pieces": pieces}, [f"{title}: {fault}" for fault in faults]


def write_layer(sizes):
    """The version is made as in encode.py. A point stays on one line, as the repository formats it."""
    version = sha256(b"".join(file.read_bytes() for file in sorted(OUTPUT.glob("*.avif")))).hexdigest()[:8]
    text = json.dumps({"version": version, "measure": MEASURE, "sizes": sizes}, indent=4)
    text = re.sub(r"\[\s+([-.\d]+),\s+([-.\d]+)\s+\]", r"[\1, \2]", text)
    (site.SCENE / "layer.json").write_text(text + "\n")


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: layer.py <folder with the renders of scene.py>")
    renders = Path(sys.argv[1])
    if not (renders / "places.json").is_file():
        sys.exit(f"STOP: {renders / 'places.json'} is missing. Run scene.py with the mode layer first.")
    known = json.loads((renders / "places.json").read_text())
    crops = json.loads((site.SCENE / "crops.json").read_text())
    for still, size in site.SOURCES.items():
        for name in ("table", *PIECES):
            site.check_source(renders / f"{still}-{name}.png", size)

    sizes, faults = {}, []
    with tempfile.TemporaryDirectory() as temporary:
        for still, width, height, most in site.STILLS:
            places = scale_places(known[still], width / site.SOURCES[still][0])
            sizes[f"{still}-{width}"], wrong = make((still, width, height), most, crops[still]["text"], renders, places, Path(temporary))
            faults += wrong
        if faults:
            sys.exit("STOP: nothing was written.\n  " + "\n  ".join(faults))
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for size, layer in sizes.items():
            for name in layer["pieces"]:
                move(Path(temporary) / f"{size}-{name}.avif", OUTPUT / f"{size}-{name}.avif")
    write_layer(sizes)


if __name__ == "__main__":
    main()
