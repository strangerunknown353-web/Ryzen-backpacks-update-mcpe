import { ItemStack, BlockTypes } from "@minecraft/server";

/** "minecraft:cooked_beef" -> "Cooked Beef" (plain text, used where translation isn't possible, e.g. lore). */
export function prettyItemName(typeId) {
  return typeId
    .replace(/^[^:]+:/, "")
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const locCache = new Map();
function localizationKey(typeId) {
  if (!locCache.has(typeId)) {
    let key = null;
    try {
      key = new ItemStack(typeId, 1).localizationKey ?? null;
    } catch {}
    locCache.set(typeId, key);
  }
  return locCache.get(typeId);
}

const maxDurabilityCache = new Map();
function maxDurability(typeId) {
  if (!maxDurabilityCache.has(typeId)) {
    let max = 0;
    try {
      max = new ItemStack(typeId, 1).getComponent("minecraft:durability")?.maxDurability ?? 0;
    } catch {}
    maxDurabilityCache.set(typeId, max);
  }
  return maxDurabilityCache.get(typeId);
}

/**
 * Button label for a stored entry, as a RawMessage so the item's real
 * name shows in the player's own language (v2 showed raw ids like
 * "cooked beef x3").
 */
export function slotLabel(entry) {
  if (!entry) return "§8(empty)";
  const parts = [];
  if (entry.name) {
    parts.push({ text: `§o${entry.name}§r` });
  } else {
    const key = localizationKey(entry.typeId);
    parts.push(key ? { translate: key } : { text: prettyItemName(entry.typeId) });
  }
  let suffix = ` §8x${entry.amount}`;
  if (entry.enchants?.length) suffix += " §d*";
  if (entry.damage) {
    const max = maxDurability(entry.typeId);
    if (max > 0) {
      const pct = Math.max(0, Math.round(((max - entry.damage) / max) * 100));
      suffix += ` ${pct > 50 ? "§a" : pct > 20 ? "§6" : "§c"}${pct}%`;
    }
  }
  parts.push({ text: suffix });
  return { rawtext: parts };
}

/** Same for a live ItemStack (store menu). */
export function stackLabel(stack) {
  return slotLabel({
    typeId: stack.typeId,
    amount: stack.amount,
    name: stack.nameTag,
    damage: stack.getComponent("minecraft:durability")?.damage,
  });
}

/*
 * Icons. Best effort: vanilla texture file names don't always match item
 * ids, so the common mismatches are mapped by hand. Anything unmapped
 * falls back to textures/items/<id> or textures/blocks/<id>; a wrong
 * guess just shows no icon — the label text is always right.
 */
const ITEM_ICONS = {
  beef: "beef_raw", cooked_beef: "beef_cooked", porkchop: "porkchop_raw", cooked_porkchop: "porkchop_cooked",
  chicken: "chicken_raw", cooked_chicken: "chicken_cooked", mutton: "mutton_raw", cooked_mutton: "mutton_cooked",
  rabbit: "rabbit_raw", cooked_rabbit: "rabbit_cooked", cod: "fish_raw", cooked_cod: "fish_cooked",
  salmon: "fish_salmon_raw", cooked_salmon: "fish_salmon_cooked", tropical_fish: "fish_clownfish", pufferfish: "fish_pufferfish",
  golden_apple: "apple_golden", enchanted_golden_apple: "apple_golden", golden_carrot: "carrot_golden",
  baked_potato: "potato_baked", poisonous_potato: "potato_poisonous", melon_slice: "melon",
  wheat_seeds: "seeds_wheat", pumpkin_seeds: "seeds_pumpkin", melon_seeds: "seeds_melon", beetroot_seeds: "seeds_beetroot",
  sugar_cane: "reeds", bow: "bow_standby", crossbow: "crossbow_standby", fishing_rod: "fishing_rod_uncast",
  lapis_lazuli: "dye_powder_blue", bone_meal: "dye_powder_white", ink_sac: "dye_powder_black", cocoa_beans: "dye_powder_brown",
  redstone: "redstone_dust", book: "book_normal", enchanted_book: "book_enchanted", writable_book: "book_writable",
  slime_ball: "slimeball", totem_of_undying: "totem", clock: "clock_item", compass: "compass_item", recovery_compass: "recovery_compass_item",
  map: "map_empty", empty_map: "map_empty", bucket: "bucket_empty", water_bucket: "bucket_water", lava_bucket: "bucket_lava",
  milk_bucket: "bucket_milk", powder_snow_bucket: "bucket_powder_snow", glass_bottle: "potion_bottle_empty",
  potion: "potion_bottle_drinkable", splash_potion: "potion_bottle_splash", lingering_potion: "potion_bottle_lingering",
  experience_bottle: "experience_bottle", ender_eye: "ender_eye", fire_charge: "fireball", glistering_melon_slice: "melon_speckled",
  oak_door: "door_wood", iron_door: "door_iron", cake: "cake", wooden_door: "door_wood", spyglass: "spyglass",
  armadillo_scute: "armadillo_scute", turtle_scute: "turtle_shell_piece", nautilus_shell: "nautilus",
  carrot_on_a_stick: "carrot_on_a_stick", flower_pot: "flower_pot", hopper: "hopper", cauldron: "cauldron",
  brewing_stand: "brewing_stand", chain: "chain", campfire: "campfire", lantern: "lantern", soul_lantern: "soul_lantern",
};
for (const mat of ["pickaxe", "axe", "shovel", "hoe", "sword"]) {
  ITEM_ICONS[`wooden_${mat}`] = `wood_${mat}`;
  ITEM_ICONS[`golden_${mat}`] = `gold_${mat}`;
}
for (const piece of ["helmet", "chestplate", "leggings", "boots"]) ITEM_ICONS[`golden_${piece}`] = `gold_${piece}`;

const BLOCK_ICONS = {
  grass_block: "grass_side_carried", oak_log: "log_oak", spruce_log: "log_spruce", birch_log: "log_birch",
  jungle_log: "log_jungle", acacia_log: "log_acacia", dark_oak_log: "log_big_oak", oak_planks: "planks_oak",
  spruce_planks: "planks_spruce", birch_planks: "planks_birch", jungle_planks: "planks_jungle",
  acacia_planks: "planks_acacia", dark_oak_planks: "planks_big_oak", andesite: "stone_andesite",
  diorite: "stone_diorite", granite: "stone_granite", polished_andesite: "stone_andesite_smooth",
  polished_diorite: "stone_diorite_smooth", polished_granite: "stone_granite_smooth", crafting_table: "crafting_table_front",
  furnace: "furnace_front_off", tnt: "tnt_side", ancient_debris: "ancient_debris_side", bricks: "brick",
  stone_bricks: "stonebrick", sandstone: "sandstone_normal", red_sandstone: "red_sandstone_normal",
  oak_sapling: "sapling_oak", cactus: "cactus_side", pumpkin: "pumpkin_side", melon_block: "melon_side",
  hay_block: "hay_block_side", torch: "torch_on", snow: "snow", bone_block: "bone_block_side",
  quartz_block: "quartz_block_side", deepslate: "deepslate/deepslate", cobbled_deepslate: "deepslate/cobbled_deepslate",
  smooth_stone: "stone_slab_top", mossy_cobblestone: "cobblestone_mossy", basalt: "basalt_side",
  crimson_stem: "huge_fungus/crimson_log_side", warped_stem: "huge_fungus/warped_stem_side",
  mangrove_log: "mangrove_log_side", cherry_log: "cherry_log_side", mud: "mud", packed_ice: "ice_packed",
  blue_ice: "blue_ice", end_stone: "end_stone", sea_lantern: "sea_lantern", slime: "slime", honey_block: "honey_side",
};
const COLORS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "silver", "cyan", "purple", "blue", "brown", "green", "red", "black"];
for (const c of COLORS) {
  BLOCK_ICONS[`${c === "silver" ? "light_gray" : c}_wool`] = `wool_colored_${c}`;
  BLOCK_ICONS[`${c === "silver" ? "light_gray" : c}_concrete`] = `concrete_${c}`;
}

export function slotIcon(entry) {
  if (!entry) return undefined;
  const [ns, name] = entry.typeId.includes(":") ? entry.typeId.split(":") : ["minecraft", entry.typeId];
  if (ns !== "minecraft") return undefined; // other addons' items: no reliable path
  if (ITEM_ICONS[name]) return `textures/items/${ITEM_ICONS[name]}`;
  if (BLOCK_ICONS[name]) return `textures/blocks/${BLOCK_ICONS[name]}`;
  let isBlock = false;
  try {
    isBlock = !!BlockTypes.get(entry.typeId);
  } catch {}
  return isBlock ? `textures/blocks/${name}` : `textures/items/${name}`;
}
