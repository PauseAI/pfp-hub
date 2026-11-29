#!/usr/bin/env python3
"""Red and blue per screenful, measured on the full-page screenshots of scripts/check.py, which runs it.

Usage: scripts/color_balance.py [shots_dir] [max_ratio]
  shots_dir  default: /tmp/pfp-hub-messaging-prototype-shots
  max_ratio  default: 3 (a screenful fails when one color has more than this many times the pixels of the other)

Each screenshot is cut into screenfuls (1440x900 or 390x844, every half screen down the page). The prototype's ink
bar scrolls away; the hub's top bar below it is sticky, so a screenful further down holds that bar with its ribbon
in place of what it covers, and its pixels count there too. Counted: strongly red and strongly blue pixels (the hub's
two colors, their hover shades and anti-aliased edges; pale tints don't count). Not counted: Discord's blurple
(#5865F2, hue 235 degrees; the hub's blue is 222), the brand color of the Discord button. A screenful with little
color of either (under 0.05% of its pixels) passes. Not checked, as no screens of the hub: the emails, which look as
its emails do on main (a red line on top, blue buttons), and the site's root. Prints the worst screenful of every
screenshot; exit 1 if any fails. Needs numpy and Pillow.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/pfp-hub-messaging-prototype-shots")
MAX_RATIO = float(sys.argv[2]) if len(sys.argv) > 2 else 3.0
QUIET = 0.0005  # share of a screenful's pixels below which its color doesn't matter
# In the name of a screenshot that is no screen of the hub: an email, which looks as the hub's do on main (a red line,
# blue buttons), and the site's root, the prototype's own list of states.
NOT_THE_HUBS = ("-emails-", "-root.")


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


def top_bar(img, red, blue):
    """The rows of the sticky top bar, from below the prototype's ink bar down to the end of its ribbon; None on a
    page without it (an email, the site's root)."""
    w = red.shape[1]
    rows = np.where(red[:, w // 4] & blue[:, 3 * w // 4])[0]
    rows = rows[rows < 400]
    if not len(rows):
        return None
    if (np.diff(rows) > 1).any():  # the ribbon alone: not a red button beside a blue one further down
        rows = rows[: int(np.argmax(np.diff(rows) > 1)) + 1]
    ink = np.where(img[:, 1].max(axis=1) > 40)[0]  # the first row that is not the ink bar's
    return (int(ink[0]) if len(ink) else 0), int(rows.max()) + 1


def main():
    files = sorted(f for f in SHOTS.glob("*.png") if not any(part in f.name for part in NOT_THE_HUBS))
    if not files:
        sys.exit(f"No screenshots in {SHOTS}")
    failed = 0
    for f in files:
        img = np.asarray(Image.open(f).convert("RGB"))
        h, w, _ = img.shape
        vh = {780: 1688, 390: 844}.get(w, 900)  # a phone screenshot may be at device scale 2
        red, blue = masks(img)
        r_rows, b_rows = red.sum(axis=1), blue.sum(axis=1)
        bar = top_bar(img, red, blue)
        starts = list(range(0, max(h - vh, 0) + 1, vh // 2))
        if starts[-1] + vh < h:
            starts.append(h - vh)
        worst = None
        for s in starts:
            if s and bar:  # scrolled: the sticky top bar covers the top of the screenful
                top, end = bar
                rr = r_rows[top:end].sum() + r_rows[s + end - top : s + vh].sum()
                bb = b_rows[top:end].sum() + b_rows[s + end - top : s + vh].sum()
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
