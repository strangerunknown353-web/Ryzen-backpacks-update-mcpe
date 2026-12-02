import { ItemStack, EnchantmentType } from "@minecraft/server";
import { isBackpackType } from "./tierConfig.js";

/**
 * Converts live ItemStacks to plain JSON-safe objects (and back) for
 * storage in a backpack slot.
 *
 * Captured: type, count, custom name, lore, durability, enchantments,
 * dyed colour, potion type, keep-on-death, lock mode, can-place-on /
 * can-destroy lists.
 *
 * v3 safety net: the script API has no full item serializer, so a few
 * items carry data we can't read (shulker box / bundle contents, map ids,
 * book pages, banner patterns, firework data...). v2 silently destroyed
 * that data. v3 refuses those items with a clear message instead, and
 * also test-rebuilds every item before accepting it, so anything that
 * wouldn't come back out identical is never taken from the player.
 */

const BLOCKED_EXACT = new Set([
  "minecraft:filled_map",
  "minecraft:written_book",
  "minecraft:writable_book",
  "minecraft:banner",
  "minecraft:firework_rocket",
  "minecraft:firework_star",
  "minecraft:suspicious_stew",
  "minecraft:goat_horn",
  "minecraft:lodestone_compass",
  "minecraft:ominous_bottle",
  "minecraft:tipped_arrow",
]);
const BLOCKED_PATTERN = /(shulker_box|bundle)$/;
const POTION_TYPES = new Set(["minecraft:potion", "minecraft:splash_potion", "minecraft:lingering_potion"]);

/**
 * Returns null if the stack can be stored safely, otherwise a short
 * player-facing reason why not.
 */
export function whyCantStore(itemStack) {
  const id = itemStack.typeId;
  if (isBackpackType(id)) return "Backpacks can't go inside other backpacks.";
  if (BLOCKED_EXACT.has(id) || BLOCKED_PATTERN.test(id)) {
    return "That item holds data a backpack can't keep safely (contents/pages/patterns).";
  }

  let data;
  let rebuilt;
  try {
    data = serializeItemStack(itemStack);
    rebuilt = deserializeItemStack(data);
  } catch {
    return "That item can't be stored safely.";
  }
  if (!sameItem(itemStack, rebuilt, data)) return "That item can't be stored without losing data.";
  return null;
}

export function serializeItemStack(itemStack) {
  const data = { typeId: itemStack.typeId, amount: itemStack.amount };

  if (itemStack.nameTag) data.name = itemStack.nameTag;

  const lore = itemStack.getLore();
  if (lore && lore.length > 0) data.lore = lore;

  const durability = itemStack.getComponent("minecraft:durability");
  if (durability && durability.damage > 0) data.damage = durability.damage;

  const enchants = readEnchants(itemStack);
  if (enchants.length > 0) data.enchants = enchants;

  try {
    const dye = itemStack.getComponent("minecraft:dyeable");
    if (dye && dye.color) data.color = { r: dye.color.red, g: dye.color.green, b: dye.color.blue };
  } catch {}

  if (POTION_TYPES.has(itemStack.typeId)) {
    const potion = readPotion(itemStack);
    if (!potion) throw new Error("unreadable potion");
    data.potion = potion;
  }

  try {
    if (itemStack.keepOnDeath) data.keepOnDeath = true;
    if (itemStack.lockMode && itemStack.lockMode !== "none") data.lockMode = itemStack.lockMode;
    const placeOn = itemStack.getCanPlaceOn();
    if (placeOn && placeOn.length) data.canPlaceOn = placeOn;
    const destroy = itemStack.getCanDestroy();
    if (destroy && destroy.length) data.canDestroy = destroy;
  } catch {}

  return data;
}

/** Reconstructs an ItemStack from serializeItemStack()'s output. */
export function deserializeItemStack(data) {
  let itemStack;
  if (data.potion) {
    const opts = { effect: data.potion.effect };
    if (data.potion.liquid) opts.liquid = data.potion.liquid;
    if (data.potion.modifier) opts.modifier = data.potion.modifier;
    itemStack = ItemStack.createPotion(opts);
    itemStack.amount = data.amount;
  } else {
    itemStack = new ItemStack(data.typeId, data.amount);
  }

  if (data.name) itemStack.nameTag = data.name;
  if (data.lore) itemStack.setLore(data.lore);

  if (data.damage) {
    const durability = itemStack.getComponent("minecraft:durability");
    if (durability) durability.damage = Math.min(data.damage, durability.maxDurability);
  }

  if (data.enchants) {
    try {
      const enchantable = itemStack.getComponent("minecraft:enchantable");
      if (enchantable) {
        for (const { id, level } of data.enchants) {
          try {
            enchantable.addEnchantment({ type: new EnchantmentType(id), level });
          } catch {}
        }
      }
    } catch {}
  }

  if (data.color) {
    try {
      const dye = itemStack.getComponent("minecraft:dyeable");
      if (dye) dye.color = { red: data.color.r, green: data.color.g, blue: data.color.b };
    } catch {}
  }

  try {
    if (data.keepOnDeath) itemStack.keepOnDeath = true;
    if (data.lockMode) itemStack.lockMode = data.lockMode;
    if (data.canPlaceOn) itemStack.setCanPlaceOn(data.canPlaceOn);
    if (data.canDestroy) itemStack.setCanDestroy(data.canDestroy);
  } catch {}

  return itemStack;
}

/** Same item apart from amount? (Used for merging stacks.) */
export function stackKey(entry) {
  const { amount, ...rest } = entry;
  return JSON.stringify(rest);
}

const maxCache = new Map();
/** Max stack size for a type (64, 16, 1...). */
export function maxStackOf(typeId) {
  if (!maxCache.has(typeId)) {
    let max = 64;
    try {
      max = new ItemStack(typeId, 1).maxAmount;
    } catch {}
    maxCache.set(typeId, max);
  }
  return maxCache.get(typeId);
}

function readEnchants(itemStack) {
  try {
    const enchantable = itemStack.getComponent("minecraft:enchantable");
    if (!enchantable) return [];
    return enchantable.getEnchantments().map((e) => ({ id: e.type.id, level: e.level }));
  } catch {
    return [];
  }
}

function readPotion(itemStack) {
  try {
    const c = itemStack.getComponent("minecraft:potion");
    if (!c) return null;
    const effect = c.potionEffectType?.id;
    if (!effect) return null;
    const liquid = c.potionLiquidType?.id ?? c.potionDeliveryType?.id;
    const modifier = c.potionModifierType?.id;
    return { effect, ...(liquid ? { liquid } : {}), ...(modifier ? { modifier } : {}) };
  } catch {
    return null;
  }
}

function sameItem(original, rebuilt, data) {
  if (rebuilt.typeId !== original.typeId || rebuilt.amount !== original.amount) return false;
  if ((rebuilt.nameTag ?? "") !== (original.nameTag ?? "")) return false;
  if (readEnchants(rebuilt).length !== readEnchants(original).length) return false;
  if (original.typeId === "minecraft:enchanted_book" && !data.enchants) return false;
  const dmg = (s) => s.getComponent("minecraft:durability")?.damage ?? 0;
  if (dmg(rebuilt) !== dmg(original)) return false;
  if (data.potion && readPotion(rebuilt)?.effect !== data.potion.effect) return false;
  return true;
}
