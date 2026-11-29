#!/usr/bin/env python3
"""Writes world/emoji.ts, the standard emoji a reaction is picked from (Spec 10), from Unicode's emoji-test.txt.

Usage: scripts/emoji.py <emoji-test.txt>
  (https://unicode.org/Public/emoji/latest/emoji-test.txt)

Keeps the fully-qualified emoji up to Emoji 15.0 (2022), which phones of the last years draw, without skin tones and
hair styles, in Unicode's groups and order. Flags are left out: a reaction is no flag.
"""

import json
import re
import sys
from pathlib import Path

MAX_VERSION = 15.0
LINE = re.compile(r"^[0-9A-F ]+;\s*fully-qualified\s*#\s*(\S+)\s+E(\d+\.\d+)\s+(.+)$")


def main():
    groups = []
    for line in Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
        if line.startswith("# group: "):
            name = line.removeprefix("# group: ")
            groups.append((name, []))
            continue
        match = LINE.match(line)
        if not match or not groups:
            continue
        emoji, version, name = match.groups()
        if float(version) > MAX_VERSION or "skin tone" in name or ": " in name and "hair" in name:
            continue
        groups[-1][1].append([emoji, name])
    groups = [(name, list_) for name, list_ in groups if list_ and name not in ("Component", "Flags")]
    out = Path(__file__).resolve().parent.parent / "world" / "emoji.ts"
    body = ",\n".join(f"  [{json.dumps(name)}, {json.dumps(list_, ensure_ascii=False)}]" for name, list_ in groups)
    out.write_text(
        "// The standard emoji a reaction is picked from (Spec 10): Unicode's, up to Emoji 15.0, without skin tones and\n"
        "// flags, by group, each with its name. Written by scripts/emoji.py; loaded only once the picker opens.\n\n"
        "export const EMOJI: [group: string, emoji: [emoji: string, name: string][]][] = [\n"
        f"{body},\n]\n",
        encoding="utf-8",
    )
    print(f"{sum(len(list_) for _, list_ in groups)} emoji in {len(groups)} groups: {out}")


if __name__ == "__main__":
    main()
