import { DYNAMIC_PROPS } from "./constants.js";
import { getTierByItemId } from "./tierConfig.js";
import { prettyItemName } from "../ui/slotDisplay.js";

/**
 * Reads a backpack ItemStack's stored contents.
 * Returns null if the given ItemStack isn't a registered backpack tier.
 *
 * v3 change: v2 wiped the contents whenever the stored array length didn't
 * match the tier's capacity. v3 never throws items away — it pads with empty
 * slots, and if there are more items than slots they all stay (the backpack
 * just reports as over-full until items are taken out).
 */
export function readBackpackData(itemStack) {
  const tier = getTierByItemId(itemStack.typeId);
  if (!tier) return null;
  return { tier, contents: parseContents(itemStack.getDynamicProperty(DYNAMIC_PROPS.CONTENTS), tier.capacity) };
}

export function parseContents(raw, capacity) {
  let parsed = null;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!Array.isArray(parsed)) return new Array(capacity).fill(null);

  const valid = parsed.map((e) => (e && typeof e.typeId === "string" && e.amount > 0 ? e : null));
  if (valid.length === capacity) return valid;

  // Capacity changed (or old/odd data) — keep every item, then pad.
  const items = valid.filter((e) => e !== null);
  const size = Math.max(capacity, items.length);
  return [...items, ...new Array(size - items.length).fill(null)];
}

/**
 * Writes contents (and refreshes the tooltip lore) onto an ItemStack.
 *
 * IMPORTANT — Bedrock hands out copies of items, not live references. The
 * caller must write this ItemStack back into its inventory slot afterwards.
 */
export function writeBackpackData(itemStack, contents) {
  itemStack.setDynamicProperty(DYNAMIC_PROPS.CONTENTS, JSON.stringify(contents));
  applyLore(itemStack, contents);
  return itemStack;
}

/** Tooltip: fill bar + a short preview of what's inside. */
export function applyLore(itemStack, contents) {
  const tier = getTierByItemId(itemStack.typeId);
  if (!tier) return;
  const filled = contents.filter((e) => e !== null);
  const lore = [`§r§7Slots: ${usageColor(filled.length, tier.capacity)}${filled.length}§7/${tier.capacity}`];
  if (tier.shared) lore.push("§r§3Shared Ender storage");
  const owner = itemStack.getDynamicProperty(DYNAMIC_PROPS.OWNER_NAME);
  if (typeof owner === "string") lore.push(`§r§6Locked: ${truncate(owner, 24)}`);
  if (tier.ability) {
    const off = itemStack.getDynamicProperty(DYNAMIC_PROPS.ABILITY_OFF) === true;
    lore.push(`§r§9${tier.ability.name}${off ? " §8(off)" : ""}`);
  }

  const totals = new Map();
  for (const e of filled) totals.set(e.typeId, (totals.get(e.typeId) ?? 0) + e.amount);
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  for (const [typeId, amount] of top.slice(0, 4)) {
    lore.push(`§r§8- §7${truncate(prettyItemName(typeId), 30)} §8x${amount}`);
  }
  if (top.length > 4) lore.push(`§r§8...and ${top.length - 4} more`);
  try {
    itemStack.setLore(lore);
  } catch {
    // Lore limits differ slightly between versions — never fail a save over a tooltip.
  }
}

export function usageColor(used, capacity) {
  const ratio = used / capacity;
  if (ratio >= 1) return "§c";
  if (ratio >= 0.75) return "§6";
  return "§a";
}

/** "§a||||||||§8||||  " style bar for menus (plain ASCII so every font renders it). */
export function fillBar(used, capacity, width = 20) {
  const n = Math.min(width, Math.round((used / capacity) * width));
  return `${usageColor(used, capacity)}${"|".repeat(n)}§8${"|".repeat(width - n)}§r`;
}

function truncate(s, n) {
  return s.length > n ? `${s.slice(0, n - 1)}.` : s;
}
