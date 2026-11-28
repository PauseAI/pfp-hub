#!/usr/bin/env python3
"""Red and blue per screenful (Spec 27), measured on the full-page screenshots of scripts/walkthrough.py.

Usage: scripts/color_balance.py [shots_dir] [max_ratio]
  shots_dir  default: /tmp/pfp-hub-walkthrough (`scripts/walkthrough.py --dark` writes /tmp/pfp-hub-walkthrough-dark)
  max_ratio  default: 3 (a screenful fails when one color has more than this many times the pixels of the other)

Each screenshot is cut into screenfuls (1440x900 or 390x844, every half screen down the page). A screenful further
down also holds the sticky top bar with its ribbon, so its pixels count there too. Counted: strongly red and strongly
blue pixels (the hub's two colors, light and dark, their hover shades and anti-aliased edges; pale tints and the dark
mode's dark one don't count). Not counted: Discord's blurple (#5865F2, hue 235 degrees; the hub's blue is 222, and
220 in the dark), the brand color of the Discord button, which the hub keeps as it is. A screenful with little color
of either (under 0.05% of its pixels) passes: the top bar's ribbon is in it anyway. Not checked: the comms strategy's
page, whose colors are those of Matilda's file in its frame (README, People and Resources, 7), and the materials
maker's, whose preview has the colors of the design (README, Materials). Prints the worst screenful of every
screenshot; exit 1 if any fails. Needs numpy and Pillow.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/pfp-hub-walkthrough")
MAX_RATIO = float(sys.argv[2]) if len(sys.argv) > 2 else 3.0
QUIET = 0.0005  # share of a screenful's pixels below which its color doesn't matter
# The ends of the screenshots whose colors are not the hub's: Matilda's file, a design's preview.
NOT_THE_HUBS = ("-resources-comms-strategy.png", "-resources-materials.png")


def masks(img):
    rgb = img.astype(np.float32) / 255
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    strong = (sat >= 0.45) & (mx >= 0.3)
    red = strong & (r == mx) & (g < 0.5 * r) & (b < 0.6 * r)
    blue = strong & (b == mx) & (r < 0.5 * b) & (g < 0.8 * b) & (g > 0.15 * b)
    blurple = (g - r) < 0.18 * (b - r)  # hue over 229 degrees: Discord's blurple, its hover shade and their edges
    return red, blue & ~blurple


def top_bar(red, blue):
    """The height of the sticky top bar, down to the end of its ribbon; None on a page without it (sign-in)."""
    w = red.shape[1]
    rows = np.where(red[:, w // 4] & blue[:, 3 * w // 4])[0]
    rows = rows[rows < 200]
    return int(rows.max()) + 1 if len(rows) else None


def main():
    files = sorted(f for f in SHOTS.glob("*.png") if not f.name.endswith(NOT_THE_HUBS))
    if not files:
        sys.exit(f"No screenshots in {SHOTS}")
    failed = 0
    for f in files:
        img = np.asarray(Image.open(f).convert("RGB"))
        h, w, _ = img.shape
        vh = {780: 1688, 390: 844}.get(w, 900)  # a phone screenshot may be at device scale 2
        red, blue = masks(img)
        r_rows, b_rows = red.sum(axis=1), blue.sum(axis=1)
        bar = top_bar(red, blue)
        starts = list(range(0, max(h - vh, 0) + 1, vh // 2))
        if starts[-1] + vh < h:
            starts.append(h - vh)
        worst = None
        for s in starts:
            if s and bar:  # scrolled: the sticky top bar covers the top of the screenful
                rr = r_rows[:bar].sum() + r_rows[s + bar : s + vh].sum()
                bb = b_rows[:bar].sum() + b_rows[s + bar : s + vh].sum()
            else:
                rr, bb = r_rows[s : s + vh].sum(), b_rows[s : s + vh].sum()
            quiet = rr + bb < QUIET * w * vh
            ratio = max(rr, bb) / max(min(rr, bb), 1)
            if worst is None or (not quiet and ratio > worst[0]) or worst[3]:
                worst = (ratio, rr, bb, quiet, s)
        ratio, rr, bb, quiet, s = worst
        bad = not quiet and ratio > MAX_RATIO
        failed += bad
        more = "red" if rr > bb else "blue"
        print(f"{'FAIL' if bad else 'ok  '} {f.name:44} worst at y={s:5}: red {rr:7} blue {bb:7}  {ratio:5.1f}x {more}{' (quiet)' if quiet else ''}")
    print(f"{failed} of {len(files)} screenshots have a screenful over {MAX_RATIO}x")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
