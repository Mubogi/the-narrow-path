"""make_icons.py — renders the game's lamp mark into the PNG icon set the PWA
manifest needs. Pure-Python PNG writer so the build has no image dependencies.

Run: python3 tools/make_icons.py
"""
import os
import struct
import zlib
import math

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'icons')

BG = (11, 17, 32)          # #0b1120 night
FLAME = (255, 217, 138)    # #ffd98a lamp light
FLAME_HOT = (255, 243, 205)
PATH_C = (247, 231, 198)   # pale road


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def shade(px, w, h, size):
    """Draw the mark: rounded night square, a lamp flame, and a narrow road.

    Coordinates are normalised to the icon size so every resolution matches.
    """
    S = float(size)
    cx = S * 0.5

    # flame: teardrop from y=0.16 to y=0.60
    f_top = S * 0.16
    f_bot = S * 0.60
    f_half = S * 0.165

    # road: tapering strip from y=0.58 to y=0.88
    r_top, r_bot = S * 0.58, S * 0.88
    r_top_half, r_bot_half = S * 0.030, S * 0.115

    for y in range(h):
        for x in range(w):
            i = (y * w + x) * 3
            px[i:i + 3] = bytes(BG)

    for y in range(h):
        ny = (y + 0.5)
        for x in range(w):
            nx = (x + 0.5)
            i = (y * w + x) * 3

            # --- flame ---
            if f_top <= ny <= f_bot:
                t = (ny - f_top) / (f_bot - f_top)          # 0 at tip, 1 at base
                # teardrop: narrow at the top, round at the bottom
                half = f_half * math.sin(math.pi * (0.18 + 0.82 * t) * 0.5) ** 1.35
                half = max(half, 1.0)
                dx = abs(nx - cx)
                if dx <= half:
                    # radial falloff gives the glow its soft edge
                    k = dx / half
                    v = max(0.0, 1.0 - k * k)
                    core = max(0.0, 1.0 - abs(k - 0.0) * 2.2) * (1.0 - t * 0.35)
                    col = lerp(FLAME, FLAME_HOT, min(1.0, core))
                    px[i:i + 3] = bytes(lerp(BG, col, 0.35 + 0.65 * v))

            # --- road ---
            if r_top <= ny <= r_bot:
                t = (ny - r_top) / (r_bot - r_top)
                half = r_top_half + (r_bot_half - r_top_half) * (t ** 0.85)
                if abs(nx - cx) <= half:
                    edge = 1.0 - abs(nx - cx) / max(half, 1e-6)
                    px[i:i + 3] = bytes(lerp(BG, PATH_C, 0.30 + 0.55 * edge))

    # vignette: darken the corners so the mark sits in a lit centre
    for y in range(h):
        for x in range(w):
            dx = (x + 0.5 - cx) / (S * 0.5)
            dy = (y + 0.5 - S * 0.5) / (S * 0.5)
            d = min(1.0, (dx * dx + dy * dy) ** 0.5)
            i = (y * w + x) * 3
            k = 1.0 - 0.30 * (d ** 2)
            px[i:i + 3] = bytes(
                [max(0, min(255, int(px[i + c] * k))) for c in range(3)])


def write_png(path, w, h, px):
    raw = b''.join(b'\x00' + px[y * w * 3:(y + 1) * w * 3] for y in range(h))

    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    open(path, 'wb').write(png)


def rounded_mask(w, h, radius, px, bg):
    """Round the corners for maskable-safe icons."""
    r = int(radius)
    for y in range(h):
        for x in range(w):
            inside = True
            if x < r and y < r:
                inside = (x - r) ** 2 + (y - r) ** 2 <= r * r
            elif x >= w - r and y < r:
                inside = (x - (w - r - 1)) ** 2 + (y - r) ** 2 <= r * r
            elif x < r and y >= h - r:
                inside = (x - r) ** 2 + (y - (h - r - 1)) ** 2 <= r * r
            elif x >= w - r and y >= h - r:
                inside = (x - (w - r - 1)) ** 2 + (y - (h - r - 1)) ** 2 <= r * r
            if not inside:
                i = (y * w + x) * 3
                px[i:i + 3] = bytes(bg)


def main():
    os.makedirs(OUT, exist_ok=True)
    # Any-purpose icons (rounded) and one full-bleed maskable icon.
    for size in (32, 48, 96, 144, 180, 192, 256, 384, 512):
        px = bytearray(size * size * 3)
        shade(px, size, size, size)
        if size >= 96:
            rounded_mask(size, size, size * 0.18, px, BG)
        name = 'favicon-32.png' if size == 32 else ('icon-%d.png' % size)
        write_png(os.path.join(OUT, name), size, size, px)

    # Maskable: no rounding, content pulled into the safe zone.
    for size in (192, 512):
        inner = int(size * 0.78)
        sub = bytearray(inner * inner * 3)
        shade(sub, inner, inner, inner)
        px = bytearray(bytes(BG) * (size * size))
        off = (size - inner) // 2
        for y in range(inner):
            src = y * inner * 3
            dst = ((y + off) * size + off) * 3
            px[dst:dst + inner * 3] = sub[src:src + inner * 3]
        write_png(os.path.join(OUT, 'maskable-%d.png' % size), size, size, px)

    print('icons written to', os.path.abspath(OUT))
    for f in sorted(os.listdir(OUT)):
        print('  %-20s %6.1f KB' % (f, os.path.getsize(os.path.join(OUT, f)) / 1024))


main()
