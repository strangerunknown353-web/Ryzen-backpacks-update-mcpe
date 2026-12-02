# Ryzen Backpacks (Minecraft Bedrock add-on)

Held backpacks with real per-slot storage, in 19 types, plus a Belt Pouch, Quiver, Backpack Lock and Sleeping Roll. Version **3.0.0** is in development. See [CHANGELOG.md](CHANGELOG.md).

- `RyzenBackpacks_BP/`: behaviour pack (items, recipes, scripts)
- `RyzenBackpacks_RP/`: resource pack (textures, names)
- `python3 tools/generate_textures.py` / `tools/generate_model.py`: icons and the 3D backpack model
- `python3 tools/sync_tiers.py`: regenerates item/recipe/lang/texture entries
- `python3 tools/build.py`: builds `dist/*.mcaddon` and `dist/*.mcpack`

## 3.0.0 roadmap
1. Core overhaul: bug fixes, safer storage, better UI ✅
2. New backpacks and content-keeping upgrades ✅
3. Backpack abilities, sounds and effects ✅
4. Wearable 3D backpack, animations, new items, settings ✅
5. Polish, guide, promo images, release files
