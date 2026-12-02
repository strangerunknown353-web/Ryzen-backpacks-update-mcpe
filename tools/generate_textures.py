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


# ---------------------------------------------------------------------------
# v3 step 4 items: pixel-art icons drawn at 32x32 and scaled up 7x so they sit
# at the same resolution as the painted backpack icons.
# ---------------------------------------------------------------------------
from PIL import ImageFilter

S = 32

def outlined(img):
    """Adds a 1px dark outline around everything drawn."""
    alpha = img.getchannel("A").point(lambda a: 255 if a else 0)
    grown = alpha.filter(ImageFilter.MaxFilter(3))
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(Image.new("RGBA", img.size, OUT), mask=grown)
    out.alpha_composite(img)
    return out

def finish(img, name):
    img = outlined(img).resize((S * 7, S * 7), Image.NEAREST)
    img.save(TEX / f"{name}.png")
    print("wrote", f"{name}.png")

def quiver():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # arrows poking out (shafts + fletching)
    for (x, y, c) in [(15, 4, (230, 230, 230)), (19, 3, (200, 60, 60)), (23, 5, (90, 160, 230))]:
        d.line([(x - 4, y + 10), (x, y + 2)], fill=(150, 110, 60), width=1)
        d.rectangle([x - 1, y, x + 1, y + 3], fill=c)
    # leather tube, diagonal
    tube = [(6, 26), (10, 29), (25, 12), (21, 9)]
    d.polygon(tube, fill=(140, 85, 45))
    d.line([(8, 26), (22, 11)], fill=(175, 115, 65), width=2)   # highlight
    d.line([(10, 28), (24, 13)], fill=(105, 60, 30), width=1)   # shadow
    for t in (0.25, 0.7):  # straps
        x, y = 6 + (21 - 6) * t, 26 + (9 - 26) * t
        d.line([(x, y + 1), (x + 4, y + 4)], fill=(70, 45, 25), width=2)
    d.rectangle([20, 8, 25, 11], fill=(190, 150, 70))  # rim
    finish(img, "quiver")

def lock():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.arc([9, 3, 23, 19], 180, 360, fill=(170, 170, 180), width=3)
    d.line([(9, 11), (9, 15)], fill=(170, 170, 180), width=3)
    d.line([(22, 11), (22, 15)], fill=(170, 170, 180), width=3)
    d.rectangle([6, 14, 25, 28], fill=(220, 170, 40))
    d.rectangle([6, 14, 25, 15], fill=(255, 220, 110))
    d.rectangle([6, 27, 25, 28], fill=(160, 110, 20))
    d.rectangle([14, 18, 17, 21], fill=(40, 30, 20))
    d.rectangle([15, 21, 16, 25], fill=(40, 30, 20))
    finish(img, "backpack_lock")

def sleeping_roll():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([3, 11, 28, 25], radius=6, fill=(185, 45, 45))
    d.rectangle([5, 12, 27, 14], fill=(225, 90, 80))       # highlight
    d.rectangle([5, 22, 27, 24], fill=(130, 25, 30))       # shadow
    d.ellipse([22, 11, 29, 25], fill=(235, 220, 190))      # rolled end
    d.ellipse([24, 14, 27, 22], fill=(185, 45, 45))
    for x in (9, 17):                                      # leather straps
        d.rectangle([x, 10, x + 2, 26], fill=(110, 70, 35))
        d.rectangle([x, 16, x + 2, 18], fill=(200, 170, 80))
    finish(img, "sleeping_roll")

def belt_pouch():
    base = Image.open(TEX / "leather_backpack.png").convert("RGBA")
    w = base.width
    small = base.resize((int(w * 0.68), int(w * 0.68)), Image.LANCZOS)
    img = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # belt behind the pouch
    d.rectangle([0, int(w * 0.40), w - 1, int(w * 0.52)], fill=OUT)
    d.rectangle([0, int(w * 0.42), w - 1, int(w * 0.50)], fill=(95, 60, 30, 255))
    d.rectangle([0, int(w * 0.43), w - 1, int(w * 0.44)], fill=(130, 85, 45, 255))
    img.alpha_composite(small, ((w - small.width) // 2, int(w * 0.26)))
    img.save(TEX / "belt_pouch.png")
    print("wrote belt_pouch.png")

def guide_book():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([7, 4, 26, 28], fill=(235, 225, 200))            # pages
    d.rectangle([5, 3, 24, 27], fill=(120, 70, 40))              # cover
    d.rectangle([5, 3, 7, 27], fill=(85, 45, 25))                # spine
    d.rectangle([8, 4, 23, 5], fill=(155, 95, 55))               # highlight
    # little backpack emblem
    d.rectangle([11, 10, 20, 21], fill=(220, 170, 40))
    d.rectangle([11, 10, 20, 12], fill=(180, 130, 25))
    d.rectangle([14, 14, 17, 16], fill=(200, 200, 205))
    d.rectangle([13, 8, 18, 9], fill=(220, 170, 40))
    finish(img, "backpack_guide")

def step4_items():
    quiver(); lock(); sleeping_roll(); belt_pouch(); guide_book()

if __name__ == "__main__":
    step4_items()
