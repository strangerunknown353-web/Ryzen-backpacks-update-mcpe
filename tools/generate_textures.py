"""Generates the v3 themed backpack textures from the Diamond backpack art
(so they match the original style): recolours the body, keeps the buckle,
straps and outline, and adds a small chunky-pixel emblem per theme.

    python3 tools/generate_textures.py
"""
import colorsys, pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEX = ROOT / "RyzenBackpacks_RP/textures/items"
BASE = TEX / "diamond_backpack.png"

# name: (target hue 0-1, saturation multiplier, value multiplier)
THEMES = {
    "emerald":  (0.38, 1.00, 0.95),
    "ocean":    (0.56, 0.85, 0.80),
    "nether":   (0.97, 0.85, 0.50),
    "sculk":    (0.60, 0.95, 0.30),
    "cherry":   (0.93, 0.55, 1.05),
    "redstone": (0.00, 1.10, 0.85),
    "ender":    (0.44, 0.75, 0.55),
}

P = 9  # emblem "pixel" size, matches the art's chunkiness at 226px
OUT = (20, 14, 18, 255)

def blocks(draw, ox, oy, rows, palette):
    """Draws a pixel-art emblem; rows are strings, '.' = transparent, '#' = outline."""
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == ".":
                continue
            col = OUT if ch == "#" else palette[ch]
            draw.rectangle([ox + x * P, oy + y * P, ox + x * P + P - 1, oy + y * P + P - 1], fill=col)

EMBLEMS = {
    "emerald": (["..##..", ".#ab#.", "#abbc#", "#bbcc#", ".#cc#.", "..##.."],
                {"a": (170, 255, 190, 255), "b": (40, 200, 90, 255), "c": (15, 120, 55, 255)}),
    "ocean": (["..#...", ".#a#..", "#aab#.", "#abbb#", "#bbbc#", ".#cc#."],
              {"a": (200, 255, 245, 255), "b": (60, 190, 200, 255), "c": (25, 110, 140, 255)}),
    "nether": (["..#...", ".#a#.#", ".#ab#a", "#abbab", "#bccb#", ".#cc#."],
               {"a": (255, 240, 120, 255), "b": (255, 150, 30, 255), "c": (210, 60, 20, 255)}),
    "sculk": (["#####.", "#abba#", "#bccb#", "#bccb#", "#abba#", "######"],
              {"a": (40, 70, 80, 255), "b": (20, 160, 170, 255), "c": (170, 255, 250, 255)}),
    "cherry": ([".####.", "#aaaa#", "#abba#", "#abba#", "#aaaa#", ".####."],
               {"a": (255, 190, 220, 255), "b": (255, 240, 120, 255)}),
    "redstone": (["..##..", ".#aa#.", "#abba#", "#abba#", ".#bb#.", "..##.."],
                 {"a": (255, 90, 70, 255), "b": (170, 10, 10, 255)}),
    "ender": ([".####.", "#aaaa#", "#acca#", "#abba#", "#aaaa#", ".####."],
              {"a": (60, 200, 150, 255), "b": (10, 40, 35, 255), "c": (160, 255, 220, 255)}),
}

def recolour(img, hue, sat_mul, val_mul):
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            # Body = saturated cyan; buckle/straps/outline are grey or dark -> untouched.
            if s > 0.25 and 0.40 < h < 0.62:
                nr, ng, nb = colorsys.hsv_to_rgb(hue, min(1, s * sat_mul), min(1, v * val_mul))
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return img

def main():
    base = Image.open(BASE).convert("RGBA")
    for name, (hue, sm, vm) in THEMES.items():
        img = recolour(base.copy(), hue, sm, vm)
        rows, pal = EMBLEMS[name]
        blocks(ImageDraw.Draw(img), img.width - 6 * P - 14, img.height - 6 * P - 40, rows, pal)
        img.save(TEX / f"{name}_backpack.png")
        print("wrote", f"{name}_backpack.png")

if __name__ == "__main__":
    main()
