"""Regenerates every backpack's item JSON, crafting recipe, lang name and
item_texture entry from the table below (mirror of scripts/modules/data/tierConfig.js).

    python3 tools/sync_tiers.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BP, RP = ROOT / "RyzenBackpacks_BP", ROOT / "RyzenBackpacks_RP"

# Non-backpack items: id -> (display name, rarity, glint, stack size, pattern, key, tags)
EXTRA = {
    "belt_pouch": ("Belt Pouch", "common", False, 1, [" S ", "L L", "LLL"],
                   {"S": "minecraft:string", "L": "minecraft:leather"}, ["ryzenbackpacks:backpack", "ryzenbackpacks:tier_pouch"]),
    "quiver": ("Quiver", "uncommon", False, 1, ["LS ", "LAS", "LS "],
               {"L": "minecraft:leather", "S": "minecraft:string", "A": "minecraft:arrow"}, ["ryzenbackpacks:backpack", "ryzenbackpacks:tier_quiver"]),
    "backpack_lock": ("Backpack Lock", "uncommon", False, 16, [" N ", "N N", "III"],
                      {"N": "minecraft:iron_nugget", "I": "minecraft:iron_ingot"}, []),
    "backpack_guide": ("Backpack Guide", "uncommon", True, 1, ["BS"],
                       {"B": "minecraft:book", "S": "minecraft:string"}, []),
    "sleeping_roll": ("Sleeping Roll", "common", False, 1, ["WWW", "LSL"],
                      {"W": {"tag": "minecraft:wool"}, "L": "minecraft:leather", "S": "minecraft:string"}, []),
}

# id: (display name, rarity, glint, corner item F, centre item H)   - pattern FSF / SHS / FSF, S = string
TIERS = {
    "leather":   ("Leather Backpack",   "common",   False, "minecraft:leather",          "minecraft:chest"),
    "copper":    ("Copper Backpack",    "common",   False, "minecraft:copper_ingot",     "minecraft:chest"),
    "iron":      ("Iron Backpack",      "common",   False, "minecraft:iron_ingot",       "minecraft:chest"),
    "gold":      ("Gold Backpack",      "uncommon", False, "minecraft:gold_ingot",       "minecraft:chest"),
    "diamond":   ("Diamond Backpack",   "rare",     False, "minecraft:diamond",          "minecraft:chest"),
    "netherite": ("Netherite Backpack", "rare",     False, "minecraft:netherite_ingot",  "minecraft:chest"),
    "end":       ("End Backpack",       "epic",     False, "minecraft:shulker_shell",    "minecraft:ender_chest"),
    "magic":     ("Magic Backpack",     "epic",     True,  "minecraft:amethyst_block",   "minecraft:nether_star"),
    "cherry":    ("Cherry Backpack",    "uncommon", False, "minecraft:cherry_log",       "minecraft:chest"),
    "farmer":    ("Farmer Backpack",    "uncommon", False, "minecraft:iron_ingot",       "minecraft:hay_block"),
    "explorer":  ("Explorer Backpack",  "uncommon", False, "minecraft:iron_ingot",       "minecraft:compass"),
    "miner":     ("Miner Backpack",     "uncommon", False, "minecraft:iron_ingot",       "minecraft:lantern"),
    "redstone":  ("Redstone Backpack",  "uncommon", False, "minecraft:redstone_block",   "minecraft:chest"),
    "builder":   ("Builder Backpack",   "uncommon", False, "minecraft:iron_ingot",       "minecraft:brick_block"),
    "ocean":     ("Ocean Backpack",     "rare",     False, "minecraft:prismarine_shard", "minecraft:nautilus_shell"),
    "emerald":   ("Emerald Backpack",   "rare",     False, "minecraft:emerald",          "minecraft:chest"),
    "nether":    ("Nether Backpack",    "rare",     False, "minecraft:blaze_rod",        "minecraft:crying_obsidian"),
    "sculk":     ("Sculk Backpack",     "epic",     False, "minecraft:echo_shard",       "minecraft:sculk_catalyst"),
    "ender":     ("Ender Backpack",     "epic",     True,  "minecraft:ender_eye",        "minecraft:ender_chest"),
}

def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

def item_json(ident, icon, rarity, glint, stack, tags, wearable):
    comps = {
        "minecraft:max_stack_size": stack,
        "minecraft:icon": icon,
        "minecraft:display_name": {"value": f"item.{ident}.name"},
        "minecraft:glint": glint,
        "minecraft:rarity": {"value": rarity},
        "minecraft:hand_equipped": False,
        "minecraft:should_despawn": False,
    }
    if wearable:
        # Worn in the chest slot -> rendered on the player's back (see RP attachables).
        comps["minecraft:wearable"] = {"slot": "slot.armor.chest", "protection": 0}
    if tags:
        comps["minecraft:tags"] = {"tags": tags}
    return {"format_version": "1.21.60",
            "minecraft:item": {"description": {"identifier": ident, "menu_category": {"category": "equipment"}},
                               "components": comps}}

def recipe_json(name, ident, pattern, key):
    return {"format_version": "1.21.60", "minecraft:recipe_shaped": {
        "description": {"identifier": f"ryzenbackpacks:{name}_recipe"},
        "tags": ["crafting_table"], "pattern": pattern,
        "key": {k: (v if isinstance(v, dict) else {"item": v}) for k, v in key.items()},
        "unlock": [{"item": "minecraft:string"}], "result": {"item": ident}}}

def pretty(item):
    if isinstance(item, dict):
        return "any " + item["tag"].split(":")[1].replace("_", " ").title()
    return item.split(":")[1].replace("_", " ").title()

def recipe_text(pattern, key):
    counts = {}
    for row in pattern:
        for ch in row:
            if ch != " ":
                counts[ch] = counts.get(ch, 0) + 1
    return ", ".join(f"{n}x {pretty(key[ch])}" for ch, n in counts.items())

def write_recipe_js():
    recipes = {}
    for tid, (_, _, _, corner, centre) in TIERS.items():
        recipes[f"ryzenbackpacks:{tid}_backpack"] = recipe_text(["FSF", "SHS", "FSF"], {"F": corner, "S": "minecraft:string", "H": centre})
    for iid, (_, _, _, _, pattern, key, _) in EXTRA.items():
        recipes[f"ryzenbackpacks:{iid}"] = recipe_text(pattern, key)
    js = "// Generated by tools/sync_tiers.py - do not edit by hand.\nexport const RECIPES = " + json.dumps(recipes, indent=2) + ";\n"
    (BP / "scripts/modules/data/recipes.generated.js").write_text(js, encoding="utf-8")

def main():
    write_recipe_js()
    lang_lines, textures = [], {}
    for tid, (name, rarity, glint, corner, centre) in TIERS.items():
        ident = f"ryzenbackpacks:{tid}_backpack"
        dump(BP / f"items/{tid}_backpack.json", item_json(ident, f"{tid}_backpack", rarity, glint, 1,
             ["ryzenbackpacks:backpack", f"ryzenbackpacks:tier_{tid}"], True))
        dump(BP / f"recipes/{tid}_backpack_recipe.json", recipe_json(f"{tid}_backpack", ident, ["FSF", "SHS", "FSF"],
             {"F": corner, "S": "minecraft:string", "H": centre}))
        lang_lines.append(f"item.{ident}.name={name}")
        textures[f"{tid}_backpack"] = {"textures": f"textures/items/{tid}_backpack"}
    for iid, (name, rarity, glint, stack, pattern, key, tags) in EXTRA.items():
        ident = f"ryzenbackpacks:{iid}"
        dump(BP / f"items/{iid}.json", item_json(ident, iid, rarity, glint, stack, tags, False))
        dump(BP / f"recipes/{iid}_recipe.json", recipe_json(iid, ident, pattern, key))
        lang_lines.append(f"item.{ident}.name={name}")
        textures[iid] = {"textures": f"textures/items/{iid}"}

    lang = RP / "texts/en_US.lang"
    head = lang.read_text(encoding="utf-8").split("## RyzenBackpacks — item")[0]
    lang.write_text(head + "## RyzenBackpacks — item display names (generated by tools/sync_tiers.py)\n" + "\n".join(lang_lines) + "\n", encoding="utf-8")
    dump(RP / "textures/item_texture.json", {"resource_pack_name": "RyzenBackpacks", "texture_name": "atlas.items", "texture_data": textures})
    missing = [t for t in textures if not (RP / f"{textures[t]['textures']}.png").exists()]
    print(f"Synced {len(TIERS)} backpacks + {len(EXTRA)} items." + (f" MISSING TEXTURES: {missing}" if missing else ""))

if __name__ == "__main__":
    main()
