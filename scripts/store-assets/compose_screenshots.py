"""Frames raw web-build captures into store screenshots with a caption.

Usage: python3 scripts/store-assets/compose_screenshots.py RAW_DIR OUT_DIR

RAW_DIR holds {lang}-{viewport}-{n}-{name}.png captures made by capture.js:
430x800 at 3x for phones, 1032x1376 at 2x for the 13-inch iPad. OUT_DIR gets one folder per store size and
language, e.g. iphone-6.9/tr/01.png.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
# Nunito has every Turkish letter (Fredoka lacks ş, ğ and İ).
FONT = os.path.join(ROOT, 'assets', 'fonts', 'Nunito_800ExtraBold.ttf')
BG_TOP = (0x22, 0x30, 0x4A)
BG = (0x0F, 0x15, 0x1F)
TEXT = (0xF4, 0xF1, 0xFA)
ACCENTS = [(0x5B, 0xC0, 0xFF), (0xFF, 0x9E, 0x5E), (0x58, 0xDF, 0xA6), (0xA7, 0x8B, 0xFA),
           (0xF7, 0xA6, 0xD8)]

# store size -> (canvas size, viewport width of the raw capture it uses)
SIZES = {
    'iphone-6.9': ((1320, 2868), 430),
    'iphone-6.5': ((1284, 2778), 430),
    'android-phone': ((1080, 1920), 430),
    'ipad-13': ((2064, 2752), 1032),
}

SHOTS = ['3-play', '4-solved', '1-mode', '6-stats', '5-endless']
CAPTIONS = {
    'tr': [
        ('Her sayı bir', 'dikdörtgenin alanı'),
        ('Bölümü bitir,', 'yıldızları topla'),
        ('Günlük hedefi tut,', 'serini büyüt'),
        ('İlerlemeni', 'takip et'),
        ('Endless:', 'süreye karşı yarış'),
    ],
    'en': [
        ('Every number is', "a rectangle's area"),
        ('Clear levels,', 'earn three stars'),
        ('Hit your daily goal,', 'grow your streak'),
        ('Track your', 'progress'),
        ('Endless:', 'race the clock'),
    ],
}


def gradient(w, h):
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(BG_TOP[i] + (BG[i] - BG_TOP[i]) * t) for i in range(3)))
    return img


def compose(raw, lines, accent, size):
    W, H = size
    img = gradient(W, H).convert('RGBA')
    d = ImageDraw.Draw(img)
    fs = int(min(W * 0.085, H * 0.042))
    f = ImageFont.truetype(FONT, fs)
    top = int(H * 0.06)
    d.text((W / 2, top), lines[0], font=f, fill=TEXT, anchor='ma')
    d.text((W / 2, top + fs * 1.15), lines[1], font=f, fill=accent, anchor='ma')
    cap_bottom = top + fs * 2.7
    # phone-like card holding the capture
    avail_h = H - cap_bottom - H * 0.04
    scale = min(W * 0.84 / raw.width, avail_h / raw.height)
    sw, sh = int(raw.width * scale), int(raw.height * scale)
    shot = raw.resize((sw, sh), Image.LANCZOS)
    x = (W - sw) // 2
    y = int(cap_bottom + (avail_h - sh) / 2)
    r = int(W * 0.05)
    border = int(W * 0.012)
    shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        [x - border, y - border + 20, x + sw + border, y + sh + border + 20], r + border,
        fill=(0, 0, 0, 140))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(30)))
    ImageDraw.Draw(img).rounded_rectangle(
        [x - border, y - border, x + sw + border, y + sh + border], r + border, fill=(0x2C, 0x38, 0x4F))
    mask = Image.new('L', (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw, sh], r, fill=255)
    img.paste(shot, (x, y), mask)
    return img.convert('RGB')


def main():
    raw_dir, out_dir = sys.argv[1], sys.argv[2]
    for lang, captions in CAPTIONS.items():
        for i, (shot, lines) in enumerate(zip(SHOTS, captions)):
            for name, (size, viewport) in SIZES.items():
                path = os.path.join(raw_dir, f'{lang}-{viewport}-{shot}.png')
                if not os.path.exists(path):
                    continue
                raw = Image.open(path).convert('RGB')
                folder = os.path.join(out_dir, name, lang)
                os.makedirs(folder, exist_ok=True)
                compose(raw, lines, ACCENTS[i % len(ACCENTS)], size).save(
                    os.path.join(folder, f'{i + 1:02d}.png'))


if __name__ == '__main__':
    main()
