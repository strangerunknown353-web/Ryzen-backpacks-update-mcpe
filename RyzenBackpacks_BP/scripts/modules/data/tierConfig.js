/**
 * Single source of truth for the backpack tiers at runtime.
 * `color` is the § colour code used for the tier's name in menus/tooltips.
 */
export const TIERS = [
  { id: "leather",   name: "Leather",   itemId: "ryzenbackpacks:leather_backpack",   order: 1,  capacity: 9,  color: "§f" },
  { id: "copper",    name: "Copper",    itemId: "ryzenbackpacks:copper_backpack",    order: 2,  capacity: 12, color: "§6" },
  { id: "iron",      name: "Iron",      itemId: "ryzenbackpacks:iron_backpack",      order: 3,  capacity: 15, color: "§7" },
  { id: "gold",      name: "Gold",      itemId: "ryzenbackpacks:gold_backpack",      order: 4,  capacity: 18, color: "§e" },
  { id: "farmer",    name: "Farmer",    itemId: "ryzenbackpacks:farmer_backpack",    order: 5,  capacity: 20, color: "§a" },
  { id: "explorer",  name: "Explorer",  itemId: "ryzenbackpacks:explorer_backpack",  order: 6,  capacity: 22, color: "§2" },
  { id: "miner",     name: "Miner",     itemId: "ryzenbackpacks:miner_backpack",     order: 7,  capacity: 24, color: "§8" },
  { id: "builder",   name: "Builder",   itemId: "ryzenbackpacks:builder_backpack",   order: 8,  capacity: 27, color: "§c" },
  { id: "diamond",   name: "Diamond",   itemId: "ryzenbackpacks:diamond_backpack",   order: 9,  capacity: 30, color: "§b" },
  { id: "netherite", name: "Netherite", itemId: "ryzenbackpacks:netherite_backpack", order: 10, capacity: 36, color: "§4" },
  { id: "end",       name: "End",       itemId: "ryzenbackpacks:end_backpack",       order: 11, capacity: 45, color: "§3" },
  { id: "magic",     name: "Magic",     itemId: "ryzenbackpacks:magic_backpack",     order: 12, capacity: 54, color: "§d" },
];

const BY_ITEM_ID = new Map(TIERS.map((t) => [t.itemId, t]));

/** Quick lookup by item identifier. */
export function getTierByItemId(itemId) {
  return BY_ITEM_ID.get(itemId);
}

export function isBackpackType(itemId) {
  return BY_ITEM_ID.has(itemId);
}

/** "§bDiamond Backpack" */
export function tierDisplayName(tier) {
  return `${tier.color}${tier.name} Backpack`;
}
