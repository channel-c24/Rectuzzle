"""Renders Rectuzzle's app icons, splash image and store graphics.

The mark is a tiny solved puzzle in the style of the in-app tile logo
(src/ui/BrandLogo.tsx): a 3x3 board split into three rectangles whose clues
(3, 2, 4) are their areas, drawn as chunky tiles with a darker "thickness"
edge and a slight hand-placed tilt.

Usage (from the repo root, needs Pillow):
    python3 scripts/store-assets/make_icons.py [store-output-dir]

Writes the app icons into assets/ and, when a directory is given, the Play
Store 512x512 icon and 1024x500 feature graphic into it.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = os.path.join(ROOT, 'assets', 'fonts', 'Fredoka_700Bold.ttf')

BG = (0x14, 0x10, 0x24)
BG_TOP = (0x24, 0x1C, 0x42)
TEXT_ON_ACCENT = (0x1A, 0x10, 0x24)
BLUE = '#5BC0FF'
ORANGE = '#FF9E5E'
MINT = '#58DFA6'
SS = 4  # supersampling factor


def hex_rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def shade(rgb, amount):
    return tuple(max(0, min(255, round(c * (1 - amount)))) for c in rgb)


def font(size):
    return ImageFont.truetype(FONT, size)


def gradient(width, height, top, bottom):
    img = Image.new('RGB', (width, height), bottom)
    draw = ImageDraw.Draw(img)
    for y in range(height):
        t = y / max(1, height - 1)
        color = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (width, y)], fill=color)
    return img


# Tiles on a 3x3 board: (col, row, cols, rows, color, clue, clue cell, tilt)
MARK_TILES = [
    (0, 0, 1, 3, BLUE, 3, (0, 1), -3),
    (1, 0, 2, 1, ORANGE, 2, (1, 0), 2.5),
    (1, 1, 2, 2, MINT, 4, (1, 1), -2),
]


def draw_tile(cell, cols, rows, color, clue, clue_cell, tilt, mono=False, letters=None):
    """Returns an RGBA image of one tile (with transparent margin for tilt)."""
    rgb = hex_rgb(color)
    gap = cell * 0.07
    w = cols * cell - gap
    h = rows * cell - gap
    depth = cell * 0.11
    radius = cell * 0.2
    pad = int(cell * 0.6)
    W, H = int(w + 2 * pad), int(h + depth + 2 * pad)
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0 = pad, pad
    face = (255, 255, 255, 255) if mono else rgb + (255,)
    edge = (255, 255, 255, 255) if mono else shade(rgb, 0.35) + (255,)
    if not mono:
        # soft drop shadow
        shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle(
            [x0, y0 + depth * 1.6, x0 + w, y0 + h + depth * 1.6], radius, fill=(0, 0, 0, 110))
        from PIL import ImageFilter
        shadow = shadow.filter(ImageFilter.GaussianBlur(cell * 0.08))
        img = Image.alpha_composite(img, shadow)
        d = ImageDraw.Draw(img)
    d.rounded_rectangle([x0, y0 + depth, x0 + w, y0 + h + depth], radius, fill=edge)
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius, fill=face)
    if not mono:
        # faint cell dividers, like the board
        line = shade(rgb, 0.16) + (255,)
        lw = max(1, int(cell * 0.012))
        for c in range(1, cols):
            x = x0 + c * cell - gap / 2
            d.line([(x, y0 + cell * 0.12), (x, y0 + h - cell * 0.12)], fill=line, width=lw)
        for r in range(1, rows):
            y = y0 + r * cell - gap / 2
            d.line([(x0 + cell * 0.12, y), (x0 + w - cell * 0.12, y)], fill=line, width=lw)
        # top highlight
        hl = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(hl).rounded_rectangle(
            [x0 + cell * 0.08, y0 + cell * 0.06, x0 + w - cell * 0.08, y0 + cell * 0.14],
            cell * 0.05, fill=(255, 255, 255, 60))
        img = Image.alpha_composite(img, hl)
        d = ImageDraw.Draw(img)
    text_color = (0, 0, 0, 0) if mono else TEXT_ON_ACCENT + (255,)
    if letters:
        f = font(int(cell * 0.78))
        for i, ch in enumerate(letters):
            cx = x0 + i * cell + (cell - gap) / 2 + cell * 0.07
            cy = y0 + (cell - gap) / 2 + cell * 0.04
            d.text((cx, cy), ch, font=f, fill=text_color, anchor='mm')
        small = font(int(cell * 0.22))
        d.text((x0 + cell * 0.08, y0 + cell * 0.04), str(clue), font=small,
               fill=shade(rgb, 0.6) + (255,), anchor='la')
    else:
        cc, cr = clue_cell
        cx = x0 + cc * cell + (cell - gap) / 2
        cy = y0 + cr * cell + (cell - gap) / 2 + cell * 0.03
        d.text((cx, cy), str(clue), font=font(int(cell * 0.66)), fill=text_color, anchor='mm')
    if mono:
        # punch the clue out of the white silhouette
        alpha = img.split()[3]
        cut = Image.new('L', img.size, 0)
        cd = ImageDraw.Draw(cut)
        cc, cr = clue_cell
        cx = x0 + cc * cell + (cell - gap) / 2
        cy = y0 + cr * cell + (cell - gap) / 2 + cell * 0.03
        cd.text((cx, cy), str(clue), font=font(int(cell * 0.66)), fill=255, anchor='mm')
        alpha = Image.composite(Image.new('L', img.size, 0), alpha, cut)
        img.putalpha(alpha)
    img = img.rotate(tilt, resample=Image.BICUBIC, expand=False)
    return img, pad


def draw_mark(size, board, mono=False):
    """RGBA canvas of `size` with the 3x3 tile mark of width `board` centered."""
    S = size * SS
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cell = board * SS / 3
    ox = (S - board * SS) / 2
    oy = (S - board * SS) / 2 - cell * 0.05
    for col, row, cols, rows, color, clue, clue_cell, tilt in MARK_TILES:
        tile, pad = draw_tile(cell, cols, rows, color, clue, clue_cell, tilt, mono=mono)
        canvas.alpha_composite(tile, (int(ox + col * cell - pad), int(oy + row * cell - pad)))
    return canvas.resize((size, size), Image.LANCZOS)


def app_icon(size=1024):
    bg = gradient(size, size, BG_TOP, BG).convert('RGBA')
    bg.alpha_composite(draw_mark(size, int(size * 0.62)))
    return bg.convert('RGB')


def feature_graphic(tagline):
    W, H = 1024, 500
    img = gradient(W * SS, H * SS, BG_TOP, BG).convert('RGBA')
    cell = 84 * SS
    words = [('REC', BLUE, -3), ('TUZ', ORANGE, 2), ('ZLE', MINT, -2)]
    tiles = [draw_tile(cell, 3, 1, c, 3, (0, 0), t, letters=w) for w, c, t in words]
    gap = 14 * SS
    total = sum(3 * cell for _ in tiles) + gap * 2
    x = (W * SS - total) / 2
    y = 120 * SS
    for tile, pad in tiles:
        img.alpha_composite(tile, (int(x - pad), int(y - pad)))
        x += 3 * cell + gap
    d = ImageDraw.Draw(img)
    d.text((W * SS / 2, 330 * SS), tagline, font=font(44 * SS), fill=(0xF4, 0xF1, 0xFA, 255),
           anchor='mm')
    return img.resize((W, H), Image.LANCZOS).convert('RGB')


def main():
    assets = os.path.join(ROOT, 'assets')
    icon = app_icon(1024)
    icon.save(os.path.join(assets, 'icon.png'))
    icon.resize((48, 48), Image.LANCZOS).save(os.path.join(assets, 'favicon.png'))
    # Android adaptive icon: 1024 layers, mark kept inside the 66% safe zone.
    gradient(1024, 1024, BG_TOP, BG).save(os.path.join(assets, 'android-icon-background.png'))
    draw_mark(1024, 400).save(os.path.join(assets, 'android-icon-foreground.png'))
    draw_mark(1024, 400, mono=True).save(os.path.join(assets, 'android-icon-monochrome.png'))
    # Splash: transparent mark, shown on the dark splash background.
    draw_mark(1024, 760).save(os.path.join(assets, 'splash-icon.png'))
    if len(sys.argv) > 1:
        out = sys.argv[1]
        os.makedirs(out, exist_ok=True)
        icon.resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'play-icon-512.png'))
        feature_graphic('Split the grid. Solve the puzzle.').save(
            os.path.join(out, 'feature-graphic-en.png'))
        feature_graphic('Izgarayı böl, bulmacayı çöz.').save(
            os.path.join(out, 'feature-graphic-tr.png'))


if __name__ == '__main__':
    main()
