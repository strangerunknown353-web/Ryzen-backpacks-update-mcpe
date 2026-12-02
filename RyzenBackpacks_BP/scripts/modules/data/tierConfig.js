/**
 * Single source of truth for the backpack tiers at runtime.
 * (Item JSON, recipes, textures and lang are generated/kept in sync by tools/sync_tiers.py.)
 * `color` is the § colour code used for the tier's name in menus/tooltips.
 */
/**
 * Passive abilities, active while the backpack is anywhere in your inventory
 * (or off-hand) and switched on. Logic lives in modules/abilities.js.
 */
export const ABILITIES = {
  leather:  { name: "Soft Landing",   desc: "Long falls slow down before you hit the ground - no more fall damage." },
  copper:   { name: "Spring Step",    desc: "Jump Boost I while sprinting." },
  iron:     { name: "Ironclad",       desc: "Resistance I while you're below half health." },
  gold:     { name: "Second Wind",    desc: "Regeneration II when you drop to 30% health (45s cooldown)." },
  diamond:  { name: "Diamond Skin",   desc: "Resistance I all the time." },
  netherite:{ name: "Netherite Core", desc: "Resistance I, plus Fire Resistance while burning." },
  miner:    { name: "Ore Stash",      desc: "Ores, stone and gems go straight into the backpack. Haste I." },
  farmer:   { name: "Harvester",      desc: "Crops and seeds go into the backpack. Harvested crops replant themselves." },
  builder:  { name: "Block Refill",   desc: "When the block in your hand runs out, it refills from the backpack." },
  explorer: { name: "Navigator",      desc: "Shows coordinates + facing. Night vision underground and at night." },
  ocean:    { name: "Tidecaller",     desc: "Conduit Power while in water: breathe, see and mine underwater." },
  nether:   { name: "Flameguard",     desc: "Fire Resistance while burning or in the Nether." },
  sculk:    { name: "Warden Sense",   desc: "Warns you about hostile mobs within 16 blocks." },
  cherry:   { name: "Petal Glide",    desc: "Sneak while falling to float down gently." },
  redstone: { name: "Overclock",      desc: "Speed I while sprinting." },
  emerald:  { name: "Trader's Charm", desc: "Hero of the Village near villagers: cheaper trades." },
  end:      { name: "Void Saver",     desc: "Falling into the End void pulls you back to safety (60s cooldown)." },
  quiver:   { name: "Auto-Nock",      desc: "Holding a bow or crossbow with no arrows? A stack is pulled from the quiver." },
  magic:    { name: "Magnet",         desc: "Pulls nearby items and XP to you. Sneak to pause." },
};

const chest = { item: "minecraft:chest", count: 1 };
const four = (item) => ({ item, count: 4 });

/*
 * kind:
 *   "main"   - the upgrade ladder. `upgrade` = what it costs to upgrade the
 *              previous main tier into this one, keeping all contents.
 *   "themed" - crafted only; gets a themed ability in step 3.
 *   shared   - contents live on the PLAYER (like an ender chest): every Ender
 *              Backpack you own opens the same storage.
 */
export const TIERS = [
  { id: "pouch",     name: "Belt",      capacity: 5,  color: "§f", kind: "main", noun: "Pouch", wearable: false },
  { id: "leather",   name: "Leather",   capacity: 9,  color: "§f", kind: "main", upgrade: [four("minecraft:leather"), chest] },
  { id: "copper",    name: "Copper",    capacity: 12, color: "§6", kind: "main", upgrade: [four("minecraft:copper_ingot"), chest] },
  { id: "iron",      name: "Iron",      capacity: 15, color: "§7", kind: "main", upgrade: [four("minecraft:iron_ingot"), chest] },
  { id: "gold",      name: "Gold",      capacity: 18, color: "§e", kind: "main", upgrade: [four("minecraft:gold_ingot"), chest] },
  { id: "diamond",   name: "Diamond",   capacity: 30, color: "§b", kind: "main", upgrade: [four("minecraft:diamond"), chest] },
  { id: "netherite", name: "Netherite", capacity: 36, color: "§4", kind: "main", upgrade: [{ item: "minecraft:netherite_ingot", count: 2 }, chest] },
  { id: "end",       name: "End",       capacity: 45, color: "§3", kind: "main", upgrade: [four("minecraft:shulker_shell"), { item: "minecraft:ender_chest", count: 1 }] },
  { id: "magic",     name: "Magic",     capacity: 54, color: "§5", kind: "main", upgrade: [four("minecraft:amethyst_block"), { item: "minecraft:nether_star", count: 1 }] },

  { id: "cherry",    name: "Cherry",    capacity: 18, color: "§d", kind: "themed" },
  { id: "farmer",    name: "Farmer",    capacity: 20, color: "§a", kind: "themed" },
  { id: "explorer",  name: "Explorer",  capacity: 22, color: "§2", kind: "themed" },
  { id: "miner",     name: "Miner",     capacity: 24, color: "§8", kind: "themed" },
  { id: "redstone",  name: "Redstone",  capacity: 24, color: "§c", kind: "themed" },
  { id: "builder",   name: "Builder",   capacity: 27, color: "§c", kind: "themed" },
  { id: "ocean",     name: "Ocean",     capacity: 27, color: "§9", kind: "themed" },
  { id: "emerald",   name: "Emerald",   capacity: 33, color: "§a", kind: "themed" },
  { id: "nether",    name: "Nether",    capacity: 36, color: "§4", kind: "themed" },
  { id: "sculk",     name: "Sculk",     capacity: 48, color: "§3", kind: "themed" },
  { id: "ender",     name: "Ender",     capacity: 27, color: "§2", kind: "themed", shared: true },

  { id: "quiver",    name: "Quiver",    capacity: 6,  color: "§6", kind: "special", noun: "", wearable: false,
    accepts: /^minecraft:(spectral_)?arrow$/, acceptsText: "Quivers only hold arrows." },
].map((t) => ({
  wearable: true,
  noun: "Backpack",
  ...t,
  itemId: t.id === "pouch" || t.id === "quiver" ? `ryzenbackpacks:${t.id === "pouch" ? "belt_pouch" : "quiver"}` : `ryzenbackpacks:${t.id}_backpack`,
  ability: ABILITIES[t.id],
}));

const MAIN = TIERS.filter((t) => t.kind === "main");

/** The tier this one upgrades into (keeping its contents), or undefined. */
export function nextUpgrade(tier) {
  const i = MAIN.indexOf(tier);
  return i >= 0 ? MAIN[i + 1] : undefined;
}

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
  return `${tier.color}${tier.name}${tier.noun ? ` ${tier.noun}` : ""}`;
}
