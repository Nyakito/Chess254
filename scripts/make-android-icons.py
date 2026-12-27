"""Android launcher icons and splash screens from the PWA icons.

usage: python3 -I scripts/make-android-icons.py   (run after scripts/make-icons.py)
"""
from pathlib import Path
from PIL import Image, ImageDraw

RES = Path("android/app/src/main/res")
badge = Image.open("public/icons/icon-512.png").convert("RGBA")          # transparent background
maskable = Image.open("public/icons/icon-maskable-512.png").convert("RGBA")  # white, safe-zone padded

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

def fg(size):
    # Adaptive icons: 108dp canvas, only the centred 66dp circle is always visible.
    # In icon-512 the badge reaches 47% of the size from the centre; scale it to 30%.
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    s = round(size * 0.30 / 0.47)
    b = badge.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(b, ((size - s) // 2, (size - s) // 2))
    return canvas

def round_icon(size):
    img = maskable.resize((size, size), Image.LANCZOS)
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask.resize((size, size), Image.LANCZOS))
    return out

for name, k in DENSITIES.items():
    d = RES / f"mipmap-{name}"
    d.mkdir(parents=True, exist_ok=True)
    legacy = round(48 * k)
    maskable.resize((legacy, legacy), Image.LANCZOS).convert("RGB").save(d / "ic_launcher.png", optimize=True)
    round_icon(legacy).save(d / "ic_launcher_round.png", optimize=True)
    fg(round(108 * k)).save(d / "ic_launcher_foreground.png", optimize=True)

# Splash: the badge on the app's dark background, in every orientation folder Capacitor made.
BG = (43, 41, 38, 255)
for folder in RES.glob("drawable*"):
    splash = folder / "splash.png"
    if not splash.exists():
        continue
    w, h = Image.open(splash).size
    canvas = Image.new("RGBA", (w, h), BG)
    s = round(min(w, h) * 0.42)
    canvas.alpha_composite(badge.resize((s, s), Image.LANCZOS), ((w - s) // 2, (h - s) // 2))
    canvas.convert("RGB").save(splash, optimize=True)
print("android icons and splash done")
