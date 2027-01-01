#!/usr/bin/env python3
"""Draw assets/icon.png (512x512) for BandMate with PIL.

Teal rounded square, cream letter B, and ascending cream/amber
wave bars (sound wave / band levels) beside it. Drawn at 4x and
downscaled for smooth edges. Run: python3 tools/make-icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

S = 4                      # supersample factor
SIZE = 512 * S
TEAL_TOP = (13, 92, 99)    # deep teal
TEAL_BOTTOM = (18, 138, 138)
CREAM = (250, 243, 224)
AMBER = (240, 178, 84)

img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

# Vertical teal gradient, clipped to a rounded square.
gradient = Image.new("RGB", (1, SIZE))
for y in range(SIZE):
    t = y / (SIZE - 1)
    gradient.putpixel((0, y), tuple(
        round(a + (b - a) * t) for a, b in zip(TEAL_TOP, TEAL_BOTTOM)))
gradient = gradient.resize((SIZE, SIZE))
mask = Image.new("L", (SIZE, SIZE), 0)
ImageDraw.Draw(mask).rounded_rectangle(
    [0, 0, SIZE - 1, SIZE - 1], radius=112 * S, fill=255)
img.paste(gradient, (0, 0), mask)

d = ImageDraw.Draw(img)
# Thin cream inner border.
d.rounded_rectangle([18 * S, 18 * S, SIZE - 18 * S, SIZE - 18 * S],
                    radius=96 * S, outline=CREAM + (90,), width=3 * S)

# Letter B.
font = None
for candidate in (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
):
    if Path(candidate).exists():
        font = ImageFont.truetype(candidate, 300 * S)
        break
if font is None:
    font = ImageFont.load_default(size=300 * S)
d.text((86 * S, 96 * S), "B", font=font, fill=CREAM)

# Ascending wave bars to the right of the B (audio / band levels).
bars = [70, 130, 200, 270]          # heights, px at 1x
bar_w, gap, base_y = 30, 20, 392
x = 302
for i, h in enumerate(bars):
    color = AMBER if i == len(bars) - 1 else CREAM
    d.rounded_rectangle(
        [x * S, (base_y - h) * S, (x + bar_w) * S, base_y * S],
        radius=(bar_w // 2) * S, fill=color)
    x += bar_w + gap

out = Path(__file__).resolve().parent.parent / "assets" / "icon.png"
out.parent.mkdir(parents=True, exist_ok=True)
img.resize((512, 512), Image.LANCZOS).save(out)
print(f"wrote {out} (512x512)")
