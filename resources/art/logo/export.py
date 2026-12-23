"""Exports the icons and the lockups from the SVG drawings beside this file.

Run from anywhere, with Google Chrome and ImageMagick 7 (magick) installed. Python needs no packages:

    python3 -I resources/art/logo/export.py [folder]

It writes public/ and docs/images/ in the folder, by default this repository. CHROME is the path of another Chrome or
Chromium binary. Every file is made in a temporary folder and measured, and nothing is replaced unless all pass. They
are then moved one by one, so a run broken off at that point leaves old and new files mixed, and a new run repairs it.
"""

import os
import subprocess
import sys
import tempfile
from pathlib import Path
from shutil import copyfile, move, which

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CHROME = os.environ.get("CHROME") or "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

TIMEOUT = 60  # Seconds for each program.
LIGHT = "#FFC478"  # The light of the lamp, which every drawing has in the middle at five eighths of its height.

# Each picture: its drawing, its side in pixels, and whether it fills the square without transparency.
PICTURES = {
    "favicon-16.png": ("small-mark.svg", 16, False),
    "favicon-32.png": ("small-mark.svg", 32, False),
    "favicon-48.png": ("small-mark.svg", 48, False),
    "apple-touch-icon.png": ("mark-square.svg", 180, True),
    "icon-192.png": ("mark.svg", 192, False),
    "icon-512.png": ("mark.svg", 512, False),
    "icon-maskable-512.png": ("mark-maskable.svg", 512, True),
}
ICO = ["favicon-16.png", "favicon-32.png", "favicon-48.png"]
COPIES = {
    "public/favicon.svg": "small-mark.svg",
    "docs/images/logo-light.svg": "lockup-light.svg",
    "docs/images/logo-dark.svg": "lockup-dark.svg",
}


def stop(problem):
    sys.exit(f"STOP: {problem} Nothing was replaced.")


def run(*command, may_fail=False):
    try:
        done = subprocess.run([str(part) for part in command], capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        stop(f"{command[0]} did not finish within {TIMEOUT} s. Close what slows the computer down and run this again.")
    if done.returncode and not may_fail:
        stop(f"{command[0]} failed with exit code {done.returncode}. Fix this and run again: {done.stderr.strip()[-500:] or 'it gave no reason.'}")
    return done.stdout


def check_tools():
    if not (os.path.isfile(CHROME) and os.access(CHROME, os.X_OK)):
        stop(f"no Chrome at {CHROME}. Install Google Chrome, or set CHROME to the path of a Chrome or Chromium binary.")
    if not which("magick"):
        stop("magick is not installed. Install ImageMagick 7, for example with: brew install imagemagick.")


def photograph(work):
    """Draws every picture on one page, because Chrome does not open a window as small as an icon."""
    images, left = [], 0
    for source, side, _ in PICTURES.values():
        images.append(f'<img src="{(HERE / source).as_uri()}" style="left:{left}px" width="{side}" height="{side}">')
        left += side
    page, sheet = work / "page.html", work / "sheet.png"
    page.write_text(f"<!doctype html><style>img{{position:absolute;top:0}}</style>{''.join(images)}")
    height = max(side for _, side, _ in PICTURES.values())
    run(CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--force-color-profile=srgb",
        "--force-device-scale-factor=1", "--default-background-color=00000000", f"--user-data-dir={work / 'chrome'}",
        f"--window-size={left},{height}", f"--screenshot={sheet}", page.as_uri(),
        # Chrome 159 can draw the picture and then fail as it closes. check() judges the picture itself.
        may_fail=True)
    if not sheet.is_file():
        stop(f"{CHROME} made no picture. Check that it is a current Chrome or Chromium, and run this again.")
    return sheet


def cut(sheet, work):
    left = 0
    for name, (_, side, opaque) in PICTURES.items():
        run("magick", sheet, "-crop", f"{side}x{side}+{left}+0", "+repage", *(["-alpha", "off"] if opaque else []),
            "-strip", "-define", "png:exclude-chunks=date,time", work / name)
        left += side
    # Without the type ImageMagick writes a palette, and the round corners lose their soft edge.
    run("magick", *(work / name for name in ICO), "-type", "TrueColorAlpha", work / "favicon.ico")


def check(work):
    problems = []
    for name, (_, side, opaque) in PICTURES.items():
        spot = f"%[hex:p{{{side // 2},{side * 5 // 8}}}]"
        size, found, solid = run("magick", work / name, "-format", f"%wx%h {spot} %[opaque]", "info:").split()
        if size != f"{side}x{side}":
            problems.append(f"{name}: {size}, not {side}x{side}")
        if f"#{found[:6]}" != LIGHT:
            problems.append(f"{name}: #{found[:6]} where the light {LIGHT} should be")
        if (solid.lower() == "true") != opaque:
            problems.append(f"{name}: {'has' if opaque else 'lacks'} transparent pixels")
    sizes = run("magick", "identify", "-format", "%wx%h ", work / "favicon.ico").split()
    if sizes != ["16x16", "32x32", "48x48"]:
        problems.append(f"favicon.ico: holds {', '.join(sizes)}, not 16x16, 32x32, 48x48")
    else:
        for frame, name in enumerate(ICO):
            if float(run("magick", f"{work / 'favicon.ico'}[{frame}]", work / name, "-metric", "RMSE", "-compare",
                         "-format", "%[distortion]", "info:")):
                problems.append(f"favicon.ico: picture {frame + 1} differs from {name}")
    if 'viewBox="0 0 64 64"' not in (HERE / "small-mark.svg").read_text():
        problems.append("small-mark.svg: the viewBox is not 0 0 64 64")
    if problems:
        stop("the pictures are wrong. Correct the drawing or this script:\n  " + "\n  ".join(problems) + "\n")


def main():
    if len(sys.argv) > 2:
        stop("give at most one folder: python3 -I resources/art/logo/export.py [folder].")
    output = Path(sys.argv[1] if len(sys.argv) == 2 else ROOT)
    check_tools()
    # Chrome's helpers can still be writing to the profile when Chrome has ended.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temporary:
        work = Path(temporary)
        cut(photograph(work), work)
        check(work)
        ready = {f"public/{name}": work / name for name in PICTURES if name not in ICO}
        ready["public/favicon.ico"] = work / "favicon.ico"
        for target, source in COPIES.items():
            ready[target] = work / Path(target).name
            copyfile(HERE / source, ready[target])
        for target, file in ready.items():
            (output / target).parent.mkdir(parents=True, exist_ok=True)
            move(file, output / target)
            print(output / target)


if __name__ == "__main__":
    main()
