# Ryzen Backpacks (Minecraft Bedrock add-on)

Held backpacks with real per-slot storage, in 19 types, plus a Belt Pouch, Quiver, Backpack Lock and Sleeping Roll. Version **3.0.0**. Download it from [`release/v3.0.0/`](release/v3.0.0/). See [CHANGELOG.md](CHANGELOG.md).

- `RyzenBackpacks_BP/`: behaviour pack (items, recipes, scripts)
- `RyzenBackpacks_RP/`: resource pack (textures, names)
- `python3 tools/generate_textures.py` / `tools/generate_model.py`: icons and the 3D backpack model
- `python3 tools/sync_tiers.py`: regenerates item/recipe/lang/texture entries
- `bash tests/run.sh`: logic tests (mock script API, no game needed)
- `python3 tools/build.py`: builds `dist/*.mcaddon` and `dist/*.mcpack`

## 3.0.0 roadmap
1. Core overhaul: bug fixes, safer storage, better UI ✅
2. New backpacks and content-keeping upgrades ✅
3. Backpack abilities, sounds and effects ✅
4. Wearable 3D backpack, animations, new items, settings ✅
5. Polish, search, guide, promo images, release files ✅

## Install
1. In your world's settings, **remove the old Ryzen Backpack packs** (v2 / 1.0.4, and any earlier 3.0.0 build) from *both* Behavior Packs and Resource Packs. Optionally delete them from *Settings > Storage* too.
2. Open **`RyzenBackpacks_v3.0.0.mcaddon`** (or import the two `.mcpack` files).
3. Add **Ryzen Backpacks v3.0.0** to the world (Behavior Packs; the Resource Pack is added automatically).
4. Join: chat should say `[Ryzen Backpacks] v3.0.0 active`.

Your existing backpacks and everything in them are kept: the item IDs haven't changed.

## Controls
- **Tap** a backpack: wear it (chestplate slot), or open it.
- **Double-sneak:** open the backpack you're wearing, or the one in your hand.
- **Sneak + tap:** quick-deposit your main inventory (your hotbar is never touched).
