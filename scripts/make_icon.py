"""Write a simple Scribe Manager .ico file."""

from __future__ import annotations

import struct
from pathlib import Path

SIZE = 32
OUT = Path(__file__).resolve().parent / "scribe_manager.ico"


def pixel(x: int, y: int) -> tuple[int, int, int, int]:
    # Deep teal rounded square with a cream page and amber bookmark.
    dx = min(x, SIZE - 1 - x)
    dy = min(y, SIZE - 1 - y)
    if dx + dy < 3:
        return (0, 0, 0, 0)
    if 8 <= x <= 23 and 6 <= y <= 25:
        if 20 <= x <= 23 and 6 <= y <= 14:
            return (194, 65, 12, 255)
        if y in (11, 15, 19) and 11 <= x <= 20:
            return (92, 107, 115, 255)
        return (255, 253, 248, 255)
    return (15, 118, 110, 255)


def main() -> None:
    pixels = [pixel(x, y) for y in range(SIZE - 1, -1, -1) for x in range(SIZE)]
    xor = b"".join(struct.pack("<BBBB", b, g, r, a) for r, g, b, a in pixels)
    and_row = ((SIZE + 31) // 32) * 4
    mask = b"\x00" * (and_row * SIZE)
    dib = struct.pack("<IiiHHIIiiII", 40, SIZE, SIZE * 2, 1, 32, 0, len(xor), 0, 0, 0, 0)
    image = dib + xor + mask
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", SIZE, SIZE, 0, 0, 1, 32, len(image), 22)
    OUT.write_bytes(header + entry + image)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
