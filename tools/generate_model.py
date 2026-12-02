"""Builds the wearable 3D backpack for the resource pack:
geometry, sway animation, render controllers, one attachable per backpack,
and a 64x32 model texture per backpack (colours sampled from its icon).

    python3 tools/generate_model.py
"""
import colorsys, json, pathlib, random, statistics
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
RP = ROOT / "RyzenBackpacks_RP"
import sys; sys.path.insert(0, str(ROOT / "tools"))
from sync_tiers import TIERS  # noqa: E402

GLINT = {t for t, v in TIERS.items() if v[2]}

# (name, origin, size, uv) - box UV. The player's back is +Z.
MAIN = [
    ("main",   [-4, 13, 2.5],   [8, 10, 4], [0, 0]),
    ("pocket", [-3, 14, 6.5],   [6, 5, 2],  [0, 14]),
    ("flap",   [-4.5, 21, 2],   [9, 3, 5],  [24, 0]),
    ("roll",   [-3.5, 12, 3],   [7, 1, 3],  [24, 8]),
    ("buckle", [-1, 20, 6.75],  [2, 2, 1],  [40, 14]),
]
STRAPS = [
    ("strap_l",    [-3.5, 13, -2.6], [1, 10, 1], [52, 0]),
    ("strap_r",    [2.5, 13, -2.6],  [1, 10, 1], [56, 0]),
    ("shoulder_l", [-3.5, 23, -2.6], [1, 1, 5],  [16, 14]),
    ("shoulder_r", [2.5, 23, -2.6],  [1, 1, 5],  [28, 14]),
]

def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

def cube(origin, size, uv):
    return {"origin": origin, "size": size, "uv": uv}

def geometry():
    return {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.ryzenbackpacks.backpack", "texture_width": 64, "texture_height": 32,
                        "visible_bounds_width": 2, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1.5, 0]},
        "bones": [
            {"name": "body", "pivot": [0, 24, 0]},
            {"name": "backpack", "parent": "body", "pivot": [0, 23, 2.5],
             "cubes": [cube(o, s, uv) for _, o, s, uv in MAIN]},
            {"name": "straps", "parent": "body", "pivot": [0, 24, 0],
             "cubes": [cube(o, s, uv) for _, o, s, uv in STRAPS]},
        ]}]}

def animation():
    sway = "math.sin(q.modified_distance_moved * 38.17) * 5.0 * q.modified_move_speed"
    roll = "math.cos(q.modified_distance_moved * 19.08) * 2.5 * q.modified_move_speed"
    bob = "math.abs(math.sin(q.modified_distance_moved * 38.17)) * 0.3 * q.modified_move_speed"
    return {"format_version": "1.8.0", "animations": {
        "animation.ryzenbackpacks.backpack.sway": {"loop": True, "bones": {
            "backpack": {"rotation": [sway, 0, roll], "position": [0, bob, 0]}}},
        # A gentle "breathing" bob while standing still.
        "animation.ryzenbackpacks.backpack.idle": {"loop": True, "bones": {
            "backpack": {"position": [0, "math.sin(q.life_time * 90) * 0.08", 0]}}},
    }}

def render_controllers():
    base = {"geometry": "Geometry.default", "part_visibility": [{"*": "!c.is_first_person"}]}
    return {"format_version": "1.8.0", "render_controllers": {
        "controller.render.ryzenbackpacks.backpack": {**base, "materials": [{"*": "Material.default"}],
                                                      "textures": ["Texture.default"]},
        "controller.render.ryzenbackpacks.backpack_glint": {**base, "materials": [{"*": "Material.enchanted"}],
                                                            "textures": ["Texture.default", "Texture.enchanted"]},
    }}

def attachable(tid):
    ident = f"ryzenbackpacks:{tid}_backpack"
    glint = tid in GLINT
    return {"format_version": "1.10.0", "minecraft:attachable": {"description": {
        "identifier": f"{ident}.player",
        "item": {ident: "query.owner_identifier == 'minecraft:player'"},
        "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"},
        "textures": {"default": f"textures/models/backpacks/{tid}_backpack",
                     "enchanted": "textures/misc/enchanted_item_glint"},
        "geometry": {"default": "geometry.ryzenbackpacks.backpack"},
        "animations": {"sway": "animation.ryzenbackpacks.backpack.sway",
                       "idle": "animation.ryzenbackpacks.backpack.idle"},
        "scripts": {"animate": [{"sway": "q.modified_move_speed > 0.05"}, {"idle": "q.modified_move_speed <= 0.05"}]},
        "render_controllers": ["controller.render.ryzenbackpacks.backpack" + ("_glint" if glint else "")],
    }}}

# ------------------------------------------------------------------ textures
# Hand-picked to match each icon (sampling the icons picked up straps/emblems).
BODY = {
    "leather": (150, 88, 48), "copper": (196, 104, 58), "iron": (172, 172, 178), "gold": (226, 182, 44),
    "diamond": (62, 200, 212), "netherite": (72, 62, 72), "end": (104, 58, 134), "magic": (128, 58, 172),
    "cherry": (226, 142, 176), "farmer": (104, 136, 58), "explorer": (176, 156, 96), "miner": (98, 78, 62),
    "redstone": (192, 34, 34), "builder": (182, 92, 46), "ocean": (56, 112, 164), "emerald": (40, 172, 72),
    "nether": (122, 32, 48), "sculk": (22, 44, 74), "ender": (40, 122, 96),
}

def body_colour(tid):
    if tid in BODY:
        return BODY[tid]
    icon = Image.open(RP / f"textures/items/{tid}_backpack.png").convert("RGBA")
    cols = []
    for r, g, b, a in getattr(icon, "get_flattened_data", icon.getdata)():
        if a < 255:
            continue
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if 0.3 < v < 0.95:
            cols.append((r, g, b, s))
    sat = [c for c in cols if c[3] > 0.3] or cols  # prefer the coloured body over grey buckle
    return tuple(int(statistics.median(c[i] for c in sat)) for i in range(3))

def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c)

def faces(u, v, w, h, d):
    """Box-UV face rectangles: top, bottom, east, north(front), west, south(back)."""
    return {
        "top": (u + d, v, w, d), "bottom": (u + d + w, v, w, d),
        "east": (u, v + d, d, h), "north": (u + d, v + d, w, h),
        "west": (u + d + w, v + d, d, h), "south": (u + 2 * d + w, v + d, w, h),
    }

def paint(draw, rng, rect, colour, edge, noise=10):
    x, y, w, h = rect
    if w <= 0 or h <= 0:
        return
    for px in range(x, x + w):
        for py in range(y, y + h):
            n = rng.randint(-noise, noise)
            draw.point((px, py), fill=tuple(max(0, min(255, c + n)) for c in colour) + (255,))
    if w > 2 and h > 2:
        draw.rectangle([x, y, x + w - 1, y + h - 1], outline=edge + (255,))

def model_texture(tid):
    rng = random.Random(tid)
    body = body_colour(tid)
    dark, light = shade(body, 0.6), shade(body, 1.2)
    strap = shade(body, 0.42) if tid not in ("leather", "farmer", "explorer", "miner") else (70, 45, 25)
    img = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for name, _, (w, h, dd), (u, v) in MAIN + STRAPS:
        w, h, dd = int(w), int(h), int(dd)
        col = {"flap": dark, "pocket": light, "roll": strap, "buckle": (200, 200, 205)}.get(name, body)
        if name.startswith(("strap", "shoulder")):
            col = strap
        for fname, rect in faces(u, v, w, h, dd).items():
            paint(d, rng, rect, col if fname != "bottom" else shade(col, 0.8), shade(col, 0.55),
                  noise=4 if name == "buckle" else 10)
    # stitched seam across the back of the main body
    u, v, w, h, dd = 0, 0, 8, 10, 4
    sx, sy, sw, sh = faces(u, v, w, h, dd)["south"]
    for x in range(sx + 1, sx + sw - 1, 2):
        d.point((x, sy + 4), fill=shade(body, 0.5) + (255,))
    return img

def main():
    dump(RP / "models/entity/ryzen_backpack.geo.json", geometry())
    dump(RP / "animations/ryzen_backpack.animation.json", animation())
    dump(RP / "render_controllers/ryzen_backpack.render_controllers.json", render_controllers())
    tex_dir = RP / "textures/models/backpacks"
    tex_dir.mkdir(parents=True, exist_ok=True)
    for tid in TIERS:
        dump(RP / f"attachables/{tid}_backpack.json", attachable(tid))
        model_texture(tid).save(tex_dir / f"{tid}_backpack.png")
    print(f"Model, animation, render controllers + {len(TIERS)} attachables/textures written.")

if __name__ == "__main__":
    main()
