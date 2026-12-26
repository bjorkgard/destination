"""Encodes the landing page stills (T17) as AVIF and WebP, within the limits of the page.

Run from anywhere, with avifenc, avifdec, cwebp, dwebp and magick installed:

    python3 resources/art/landing/encode.py <folder with wide.png and tall.png> <prefix>

wide.png is 2560 x 1440 and tall.png 1080 x 1920, both sRGB. It writes the eight files
public/landing/<game>/<prefix>-<wide-1280|wide-2560|tall-720|tall-1080>.<avif|webp>, each at the highest
quality that fits its limit. Every file is then decoded again and its text area is measured. Nothing
is moved there unless all eight pass. They are then moved one by one, so a run broken off at that
point leaves old and new files mixed, and a new run repairs it. With the prefix table, the files of the
page, it ends by writing their version to the game's stills.json, which every address of a still carries.
GAME below says whose pictures they are. The places in them are in the game's crops.json.
"""

import re
import subprocess
import sys
import tempfile
from collections import Counter
from hashlib import sha256
from json import loads
from math import ceil
from pathlib import Path
from shutil import move

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
# The slug of the game that the pictures belong to. scene.py and layer.py read SCENE and OUTPUT from here.
GAME = "destination-goteborg"
SCENE = ROOT / f"resources/games/{GAME}/landing"
OUTPUT = ROOT / f"public/landing/{GAME}"

SOURCES = {"wide": (2560, 1440), "tall": (1080, 1920)}
# The still, its width and height, and the most bytes of its AVIF. A WebP may have 25% more.
STILLS = (
    ("wide", 1280, 720, 130_000),
    ("wide", 2560, 1440, 260_000),
    ("tall", 720, 1280, 90_000),
    ("tall", 1080, 1920, 160_000),
)
# The least quality, from looking at the dark wood and the card at each step of ten. At AVIF 40 the grain smears.
# At WebP 60 the dark has coloured blotches. The two scales are not the same.
FLOORS = {"avif": 50, "webp": 70}

MIN_TEXT_CONTRAST = 4.5
MAX_DARKER, MAX_LIGHTER = 1.45, 1.15


def run(*command):
    try:
        done = subprocess.run([str(part) for part in command], capture_output=True)
    except FileNotFoundError:
        sys.exit(f"STOP: {command[0]} is not installed.")
    if done.returncode:
        sys.exit(f"STOP: {command[0]} failed. {done.stderr.decode(errors='replace').strip()}")
    return done.stdout


def evening(name):
    """The colour of a token in the evening block of app.css."""
    css = (ROOT / "resources/css/app.css").read_text()
    found = re.search(rf"^\.dark \{{[^}}]*?--{name}: #([0-9a-f]{{6}});", css, re.MULTILINE)
    if not found:
        sys.exit(f"STOP: no evening --{name} in resources/css/app.css.")
    return bytes.fromhex(found[1])


def luminance(colour):
    red, green, blue = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (c / 255 for c in colour))
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def contrast(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def encode(source, target, quality):
    if target.suffix == ".avif":
        # 4:4:4 costs 1 to 5% more than 4:2:0 and keeps the ink lines clean. 1/13/6 is sRGB.
        run("avifenc", "-q", quality, "-s", 4, "-d", 10, "-y", 444, "--cicp", "1/13/6",
            "--ignore-exif", "--ignore-xmp", "--ignore-profile", source, target)
    else:
        run("cwebp", "-quiet", "-q", quality, "-m", 6, "-sharp_yuv", "-metadata", "none", source, "-o", target)
    return target.stat().st_size


def encode_within(source, target, limit):
    """Leaves the file at the highest quality that fits and gives that quality, or stops."""
    low, high = FLOORS[target.suffix[1:]], 100
    size = encode(source, target, low)
    if size > limit:
        sys.exit(f"STOP: {target.name} is {size / 1000:.1f} KB at quality {low}, the least that looks right. "
                 f"The limit is {limit / 1000:.1f} KB. Nothing was written.")
    while high - low > 1:
        middle = (low + high) // 2
        if encode(source, target, middle) <= limit:
            low = middle
        else:
            high = middle
    encode(source, target, low)
    return low


def has_metadata(path):
    if path.suffix == ".webp":
        # A file with nothing but the picture has no extended header.
        return path.read_bytes()[12:16] != b"VP8 "
    info = run("avifdec", "--info", path).decode()
    return any(not re.search(rf"{kind}\s*: Absent", info) for kind in ("ICC Profile", "XMP Metadata", "Exif Metadata"))


def text_area(path, zone, width, height):
    """The luminance of the brightest pixel under the text, and the average."""
    decoded = path.with_name(path.name + ".png")
    if path.suffix == ".avif":
        run("avifdec", path, decoded)
    else:
        run("dwebp", "-quiet", path, "-o", decoded)
    left, top = int(zone[0] * width), int(zone[1] * height)
    right, bottom = ceil(zone[2] * width), ceil(zone[3] * height)
    raw = run("magick", decoded, "-crop", f"{right - left}x{bottom - top}+{left}+{top}", "-depth", 8, "rgb:-")
    if len(raw) != (right - left) * (bottom - top) * 3:
        sys.exit(f"STOP: {path.name} does not decode to {width} x {height}.")
    colours = Counter(zip(raw[0::3], raw[1::3], raw[2::3]))
    values = {colour: luminance(colour) for colour in colours}
    return max(values.values()), sum(values[c] * n for c, n in colours.items()) / colours.total()


def check_source(path, size):
    if not path.is_file():
        sys.exit(f"STOP: {path} is missing.")
    width, height, space = run("magick", "identify", "-format", "%w %h %[colorspace]", path).decode().split()
    if (int(width), int(height)) != size or space != "sRGB":
        sys.exit(f"STOP: {path} is {width} x {height} {space}, expected {size[0]} x {size[1]} sRGB.")
    if run("magick", "identify", "-format", "%[profile:icc]", path).strip():
        sys.exit(f"STOP: {path} has a colour profile. Save it as plain sRGB.")


def write_version():
    """A short hash of the files in the order of their names. Only the version is replaced, the rest is written by hand."""
    files = sorted(OUTPUT.glob("table-*"))
    version = sha256(b"".join(file.read_bytes() for file in files)).hexdigest()[:8]
    stills = SCENE / "stills.json"
    stills.write_text(re.sub(r'(?<="version": ")[0-9a-f]*', version, stills.read_text(), count=1))


def main():
    if len(sys.argv) != 3 or not re.fullmatch(r"(?!-)[a-z0-9-]+(?<!-)", sys.argv[2]):
        sys.exit("Usage: encode.py <folder with wide.png and tall.png> <prefix of a-z, 0-9 and -, not - first or last>")
    folder, prefix = Path(sys.argv[1]), sys.argv[2]
    crops = loads((SCENE / "crops.json").read_text())
    ink, table = luminance(evening("ink")), luminance(evening("table"))
    for still, size in SOURCES.items():
        check_source(folder / f"{still}.png", size)

    rows, problems = [], []
    with tempfile.TemporaryDirectory() as temporary:
        for still, width, height, limit in STILLS:
            source = Path(temporary) / f"{still}-{width}.png"
            run("magick", folder / f"{still}.png", "-alpha", "off", "-strip",
                "-filter", "Lanczos", "-resize", f"{width}x{height}!", source)
            for suffix, most in ((".avif", limit), (".webp", limit * 5 // 4)):
                target = Path(temporary) / f"{prefix}-{still}-{width}{suffix}"
                quality = encode_within(source, target, most)
                brightest, average = text_area(target, crops[still]["text"], width, height)
                text, away = contrast(ink, brightest), contrast(table, average)
                rows.append((target, quality, text))
                if text < MIN_TEXT_CONTRAST:
                    problems.append(f"{target.name}: text has {text:.2f}:1 on the brightest pixel, at least {MIN_TEXT_CONTRAST}")
                if away > (MAX_LIGHTER if average > table else MAX_DARKER):
                    side, bound = ("lighter", MAX_LIGHTER) if average > table else ("darker", MAX_DARKER)
                    problems.append(f"{target.name}: text area is {away:.2f}:1 {side} than the table, at most {bound}")
                if has_metadata(target):
                    problems.append(f"{target.name}: has metadata")

        print(f"{'file':<32}{'size':>10}{'quality':>9}{'contrast':>10}")
        for target, quality, text in rows:
            print(f"{target.name:<32}{target.stat().st_size / 1000:>7.1f} KB{quality:>9}{text:>10.2f}")
        if problems:
            sys.exit("STOP: nothing was written.\n  " + "\n  ".join(problems))
        OUTPUT.mkdir(parents=True, exist_ok=True)
        # One by one: a run broken off here leaves a mix, which a new run repairs.
        for target, _, _ in rows:
            move(target, OUTPUT / target.name)
        if prefix == "table":
            write_version()


if __name__ == "__main__":
    main()
