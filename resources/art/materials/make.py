"""Makes the wood, felt and paper tiles of the platform (T17) from their scans.

Run from anywhere, with avifenc, avifdec, cwebp and dwebp installed, and numpy and Pillow for Python:

    python3 -I resources/art/materials/make.py

The scans lie in resources/art/landing/work/, which is not in git. SOURCES.md says where each one comes from.
It writes public/materials/<wood|felt|paper>.<avif|webp>, 1024 x 1024 greys that lie over a flat colour of
app.css. Every file is decoded again and measured. Nothing is moved there unless all six pass. They are then
moved one by one, so a run broken off at that point leaves old and new files mixed, and a new run repairs it.

A tile that fails on contrast needs a narrower range of greys in TILES. The limit does not move.
"""

import hashlib
import re
import sys
import tempfile
from math import sqrt
from pathlib import Path
from shutil import move
from typing import NamedTuple

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WORK = HERE.parent / "landing/work"
OUTPUT = ROOT / "public/materials"

# Python -I does not look beside the script, and a cache folder would end up in git.
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "landing"))
from encode import contrast, has_metadata, luminance, run  # noqa: E402

SIZE, MAX_BYTES = 1024, 33_000
# The part of the scan that is folded over the opposite edge, in pixels of the tile.
BORDER = 128
# Takes away what is too fine for the limit in bytes.
BLUR = 0.9
# A browser rounds each blend step to whole levels, which can cost some hundredths of contrast.
MARGIN = 0.04
# The jump at the edges, as a share of the difference between lines half a tile apart, which have nothing in common.
# The tiles are seamless until the encoder, which does not know that the edges meet, leaves 0.39 to 0.78.
MAX_SEAM = 0.8

# The scans are larger than Pillow's guard against hostile pictures allows. Their SHA-256 is checked first.
Image.MAX_IMAGE_PIXELS = None


class Tile(NamedTuple):
    scan: str
    source: str
    sha256: str
    crop: tuple  # Left, top and side, in pixels of the scan.
    even: int  # Light differences larger than this many pixels of the tile are taken away.
    along: float  # How much of what runs across the grain is taken away.
    greys: tuple  # The darkest, the middle and the lightest that the grain is bent towards.
    quality: dict
    blend: str
    ground: str
    lamp: str | None  # The lamp never falls on a sheet.
    texts: dict  # Each text on it, and the contrast that it needs.


TILES = {
    "wood": Tile(
        "wood_table_worn_diff_8k.jpg", "https://polyhaven.com/a/wood_table_worn",
        "ddd429aed0fa613c2047b5986e91adf330764628eee3980b3661f55330350ebd",
        crop=(4950, 2400, 2800), even=30, along=0.65, greys=(118.7608, 138, 164), quality={"avif": 53, "webp": 44},
        blend="soft-light", ground="table", lamp="lamp-wood", texts={"ink": 4.5},
    ),
    "felt": Tile(
        "tiles/caban/caban_diff_4k.jpg", "https://polyhaven.com/a/caban",
        "67be333d15ea41dab1fb0956476e6feb7dd78c276e6f91d1f89f2a2e16b56e7e",
        crop=(300, 300, 1400), even=24, along=0, greys=(84, 109, 123.3697), quality={"avif": 48, "webp": 31},
        blend="soft-light", ground="felt", lamp="lamp-felt", texts={"on-felt": 4.5, "on-felt-soft": 4.5},
    ),
    "paper": Tile(
        "tiles/Paper001/Paper001_2K-JPG_Color.jpg", "https://ambientcg.com/a/Paper001",
        "1ec1da7815c3e53e02f7f6f4c68b091dddd5d089ba9aa40ccebb7685e3032804",
        crop=(300, 20, 1024), even=24, along=0, greys=(119, 124, 128), quality={"avif": 79, "webp": 89},
        blend="hard-light", ground="sheet", lamp=None,
        texts={"ink": 4.5, "ink-soft": 4.5, "link": 4.5, "success": 4.5, "danger-text": 4.5, "line": 3},
    ),
}


def check_scans():
    for tile in TILES.values():
        path = WORK / tile.scan
        if not path.is_file():
            sys.exit(f"STOP: {path} is missing. Source: {tile.source}")
        if hashlib.sha256(path.read_bytes()).hexdigest() != tile.sha256:
            sys.exit(f"STOP: {path} is not the file that the tile was made from. Source: {tile.source}")


def token(name, look):
    """The red, green and blue of a token from 0 to 255, and its opacity."""
    css = (ROOT / "resources/css/app.css").read_text()
    selector = {"day": ":root", "evening": r"\.dark"}[look]
    found = re.search(rf"^{selector} \{{[^}}]*?--{name}:\s*([^;]+);", css, re.MULTILINE)
    light = re.search(r"--lamp-light:\s*([^;]+);", css)
    if not found or not light:
        sys.exit(f"STOP: no --{name} for the {look} or no --lamp-light in resources/css/app.css.")
    value = found[1].replace("var(--lamp-light)", light[1])
    if re.fullmatch(r"#[0-9a-f]{6}", value):
        return tuple(bytes.fromhex(value[1:])), 1.0
    parts = re.fullmatch(r"rgb\((\d+) (\d+) (\d+) / ([\d.]+)\)", value)
    if not parts:
        sys.exit(f"STOP: --{name} is {value}. Write it as #rrggbb or rgb(r g b / a).")
    return tuple(int(part) for part in parts.groups()[:3]), float(parts[4])


def smooth(grey, across, down):
    """A Gaussian blur that goes round the edges, so that a seamless tile stays seamless."""
    fx, fy = np.fft.rfftfreq(grey.shape[1]), np.fft.fftfreq(grey.shape[0])[:, None]
    keep = np.exp(-2 * np.pi**2 * ((fx * across) ** 2 + (fy * down) ** 2))
    return np.fft.irfft2(np.fft.rfft2(grey) * keep, grey.shape)


def flatten(grey, even, along):
    """Takes away light differences and makes the grain equally strong everywhere."""
    grey = grey - smooth(grey, even, even)
    if along:
        # Stains and wear that run across the grain are damped, the bands that follow it stay.
        fx, fy = np.fft.rfftfreq(grey.shape[1]), np.fft.fftfreq(grey.shape[0])[:, None]
        with np.errstate(divide="ignore", invalid="ignore"):
            follows = np.nan_to_num(1 / (1 + (fx / (np.abs(fy) * 0.45)) ** 2))
        grey = np.fft.irfft2(np.fft.rfft2(grey) * (1 - along * (1 - follows)), grey.shape)
    strength = np.sqrt(smooth(grey**2, even * 1.5, even * 1.5))
    return grey / np.maximum(strength, strength.mean() * 0.4)


def close(grey):
    """Folds the border over the opposite edge. The weights keep the grain as strong in the fold as beside it."""
    ramp = np.sin(np.linspace(0, np.pi / 2, BORDER + 2)[1:-1])[:, None]
    for _ in range(2):
        body = grey[:SIZE].copy()
        body[:BORDER] = body[:BORDER] * ramp + grey[SIZE:] * ramp[::-1]
        grey = body.T
    return grey


def make(tile):
    left, top, side = tile.crop
    side += round(side * BORDER / SIZE)
    scan = Image.open(WORK / tile.scan).convert("L").crop((left, top, left + side, top + side))
    grey = np.asarray(scan.resize((SIZE + BORDER,) * 2, Image.LANCZOS), float)
    # The first round runs on the open crop, where its edges are wrong. A mirrored edge keeps the wrong part out.
    pad = 256
    grey = flatten(np.pad(grey, pad, mode="symmetric"), tile.even, tile.along)[pad:-pad, pad:-pad]
    grey = smooth(flatten(close(grey), tile.even, tile.along), BLUR, BLUR)
    grain = (grey - np.median(grey)) / grey.std()
    # Bent softly, so that no single fibre decides the contrast of the whole tile.
    low, middle, high = tile.greys
    grey = middle + np.where(grain < 0, middle - low, high - middle) * np.tanh(grain / 1.9)
    return Image.fromarray(np.clip(np.rint(grey), 0, 255).astype(np.uint8))


def encode(source, target, quality):
    if target.suffix == ".avif":
        # One channel, so that it is exactly grey. 1/13/6 is sRGB.
        run("avifenc", "-q", quality, "-s", 4, "-d", 10, "-y", 400, "--cicp", "1/13/6",
            "--ignore-exif", "--ignore-xmp", "--ignore-profile", source, target)
    else:
        run("cwebp", "-quiet", "-q", quality, "-m", 6, "-metadata", "none", source, "-o", target)


def decode(path):
    decoded = path.with_name(path.name + ".png")
    if path.suffix == ".avif":
        run("avifdec", "-d", 8, path, decoded)
    else:
        run("dwebp", "-quiet", path, "-o", decoded)
    return np.asarray(Image.open(decoded).convert("RGB"), int)


def blended(blend, ground, grey):
    """One channel from 0 to 1, with the formulas of W3C Compositing and Blending Level 1."""
    if blend == "hard-light":
        return ground * 2 * grey if grey <= 0.5 else ground + (2 * grey - 1) * (1 - ground)
    if grey <= 0.5:
        return ground - (1 - 2 * grey) * ground * (1 - ground)
    lift = ((16 * ground - 12) * ground + 4) * ground if ground <= 0.25 else sqrt(ground)
    return ground + (2 * grey - 1) * (lift - ground)


def least_contrast(tile, colours):
    """The room above what the text needs on the worst pixel, its contrast, and where that is."""
    measured = []
    for look in ("day", "evening"):
        ground = token(tile.ground, look)[0]
        lights = {"no lamp": ((0, 0, 0), 0.0)}
        if tile.lamp:
            lights |= {"lit centre": token(tile.lamp, look), "shaded edge": token(f"{tile.lamp}-shade", look)}
        for light, (cover, opacity) in lights.items():
            under = [
                luminance([c * opacity + 255 * blended(tile.blend, g / 255, t / 255) * (1 - opacity)
                           for c, g, t in zip(cover, ground, colour)])
                for colour in colours
            ]
            for text, needed in tile.texts.items():
                letters = luminance(token(text, look)[0])
                lowest = min(contrast(letters, value) for value in under)
                measured.append((lowest - needed, lowest, f"{text}, {look}, {light}"))
    return min(measured)


def seam(grey):
    """The jump at the edges beside the difference between lines half a tile apart, for the worse direction."""
    return max(
        np.abs(lines[0] - lines[-1]).mean() / np.abs(lines[:SIZE // 2] - lines[SIZE // 2:]).mean()
        for lines in (grey, grey.T)
    )


def main():
    check_scans()
    rows, problems = [], []
    with tempfile.TemporaryDirectory() as temporary:
        for name, tile in TILES.items():
            source = Path(temporary) / f"{name}.png"
            make(tile).save(source)
            for kind, quality in tile.quality.items():
                target = Path(temporary) / f"{name}.{kind}"
                encode(source, target, quality)
                pixels, size = decode(target), target.stat().st_size
                if pixels.shape != (SIZE, SIZE, 3):
                    sys.exit(f"STOP: {target.name} does not decode to {SIZE} x {SIZE}. Nothing was written.")
                grey = pixels[..., 0]
                jump = seam(grey)
                room, lowest, where = least_contrast(tile, np.unique(pixels.reshape(-1, 3), axis=0).tolist())
                rows.append((target, f"{size:>7}{grey.min():>5}{grey.max():>5}{jump:>6.2f}{lowest:>10.3f}  {where}"))
                if size > MAX_BYTES:
                    problems.append(f"{target.name}: {size} bytes, at most {MAX_BYTES}")
                # WebP rounds a few greys one level off in one channel.
                if np.ptp(pixels, axis=2).max() > (kind == "webp"):
                    problems.append(f"{target.name}: is not grey")
                if jump > MAX_SEAM:
                    problems.append(f"{target.name}: the seam is {jump:.2f}, at most {MAX_SEAM}")
                if room < MARGIN:
                    problems.append(f"{target.name}: {where} has {lowest:.3f}:1, at least {lowest - room + MARGIN:.2f}")
                if has_metadata(target):
                    problems.append(f"{target.name}: has metadata")

        print(f"{'file':<12}{'bytes':>7}{'min':>5}{'max':>5}{'seam':>6}{'contrast':>10}  lowest for")
        for target, row in rows:
            print(f"{target.name:<12}{row}")
        if problems:
            sys.exit("STOP: nothing was written.\n  " + "\n  ".join(problems))
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for target, _ in rows:
            move(target, OUTPUT / target.name)


if __name__ == "__main__":
    main()
