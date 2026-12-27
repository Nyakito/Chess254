"""Build the PWA icon set from the badge artwork.

usage: python3 -I scripts/make-icons.py assets/badge-source.jpg public/icons  (then move favicon.ico to public/)
"""
import math
import sys
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
W, H = im.size

# 1. Transparent background: flood-fill the white area connected to the corners.
marker = (255, 0, 255)
work = im.copy()
for corner in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
    ImageDraw.floodfill(work, corner, marker, thresh=60)
alpha = Image.new("L", (W, H), 255)
wp, ap = work.load(), alpha.load()
for y in range(H):
    for x in range(W):
        if wp[x, y] == marker:
            ap[x, y] = 0
# Soften the cut edge slightly so it doesn't look jagged.
alpha = alpha.filter(ImageFilter.GaussianBlur(0.7))
badge = im.convert("RGBA")
badge.putalpha(alpha)
badge = badge.crop(alpha.point(lambda v: 255 if v > 16 else 0).getbbox())
bw, bh = badge.size

# Largest distance from the badge's centre to any visible pixel (for the maskable safe zone).
bp = badge.load()
cx, cy = bw / 2, bh / 2
rmax = 0.0
for y in range(0, bh, 2):
    for x in range(0, bw, 2):
        if bp[x, y][3] > 32:
            rmax = max(rmax, math.hypot(x - cx, y - cy))
print("badge", bw, bh, "rmax", round(rmax))


def fit(size, scale, bg):
    """Badge scaled by `scale` (fraction of canvas height), centred on a square canvas."""
    canvas = Image.new("RGBA", (size, size), bg)
    h = round(size * scale)
    w = round(bw * h / bh)
    b = badge.resize((w, h), Image.LANCZOS)
    canvas.alpha_composite(b, ((size - w) // 2, (size - h) // 2))
    return canvas


def maskable(size, bg):
    # Android's safe zone is a centred circle with radius 40% of the icon.
    k = (0.40 * size * 0.97) / rmax
    canvas = Image.new("RGBA", (size, size), bg)
    w, h = round(bw * k), round(bh * k)
    b = badge.resize((w, h), Image.LANCZOS)
    canvas.alpha_composite(b, ((size - w) // 2, (size - h) // 2))
    return canvas


WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)

fit(192, 0.94, CLEAR).save(f"{out}/icon-192.png", optimize=True)
fit(512, 0.94, CLEAR).save(f"{out}/icon-512.png", optimize=True)
maskable(192, WHITE).convert("RGB").save(f"{out}/icon-maskable-192.png", optimize=True)
maskable(512, WHITE).convert("RGB").save(f"{out}/icon-maskable-512.png", optimize=True)
fit(180, 0.86, WHITE).convert("RGB").save(f"{out}/apple-touch-icon.png", optimize=True)

# 2. Small mark for the browser tab: crown + knight only (the badge text can't be read at 16-32 px).
def crop_box(img, box, thresh):
    """Bounding box of non-white pixels inside `box` of the original image."""
    region = img.crop(box).convert("L").point(lambda v: 255 if v < thresh else 0)
    bx = region.getbbox()
    return (box[0] + bx[0], box[1] + bx[1], box[0] + bx[2], box[1] + bx[3])

orig = Image.open(src).convert("RGBA")
orig.putalpha(Image.open(src).convert("L").point(lambda v: 255))  # opaque
knight_box = crop_box(orig, (250, 215, 400, 420), 90)   # black knight inside the ring
crown_box = crop_box(orig, (180, 0, 460, 175), 235)      # orange crown above the ring
print("knight", knight_box, "crown", crown_box)

def isolate(box, keep):
    """Cut out a region, making pixels transparent unless keep(rgb) is true."""
    part = Image.open(src).convert("RGB").crop(box)
    a = Image.new("L", part.size, 0)
    pp, apx = part.load(), a.load()
    for y in range(part.size[1]):
        for x in range(part.size[0]):
            apx[x, y] = 255 if keep(pp[x, y]) else 0
    a = a.filter(ImageFilter.GaussianBlur(0.6))
    rgba = part.convert("RGBA")
    rgba.putalpha(a)
    return rgba

knight = isolate(knight_box, lambda p: sum(p) < 300)
crown = isolate(crown_box, lambda p: p[0] > 180 and 70 < p[1] < 200 and p[2] < 120)  # orange, not the red ring

def mark(size):
    canvas = Image.new("RGBA", (size * 4, size * 4), CLEAR)  # draw at 4x, then shrink
    S = size * 4
    # cream disc so the black knight stays visible on dark browser tabs
    d = ImageDraw.Draw(canvas)
    d.ellipse((S * 0.11, S * 0.22, S * 0.89 - 1, S - 1), fill=(255, 250, 240, 255))
    ch = round(S * 0.30)
    cw = round(crown.size[0] * ch / crown.size[1])
    c = crown.resize((cw, ch), Image.LANCZOS)
    canvas.alpha_composite(c, ((S - cw) // 2, 0))
    kh = round(S * 0.58)
    kw = round(knight.size[0] * kh / knight.size[1])
    k = knight.resize((kw, kh), Image.LANCZOS)
    canvas.alpha_composite(k, ((S - kw) // 2, round(S * 0.33)))
    return canvas.resize((size, size), Image.LANCZOS)

mark(32).save(f"{out}/favicon-32.png", optimize=True)
mark(16).save(f"{out}/favicon-16.png", optimize=True)
mark(64).save(f"{out}/favicon-64.png", optimize=True)
Image.open(f"{out}/favicon-32.png").save(f"{out}/favicon.ico", sizes=[(16, 16), (32, 32)])
print("done")
