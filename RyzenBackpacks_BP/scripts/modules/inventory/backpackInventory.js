import { ItemStack } from "@minecraft/server";
import { DYNAMIC_PROPS, PLAYER_PROPS } from "../data/constants.js";
import { writeBackpackData, applyLore, parseContents } from "../data/backpackData.js";
import { getTierByItemId, nextUpgrade } from "../data/tierConfig.js";
import {
  serializeItemStack,
  deserializeItemStack,
  whyCantStore,
  stackKey,
  maxStackOf,
} from "../data/itemSerializer.js";

/*
 * v3 rewrite.
 *
 * v2 found the backpack again by a "signature" of its contents taken once
 * when the menu opened. After the first save the contents (and so the
 * signature) changed, so every later save in the same menu session failed
 * — and storeItem() removed the player's item anyway (item LOST), while
 * takeItem() handed the item out anyway (item DUPLICATED).
 *
 * v3 gives every backpack a permanent id the first time it's opened, finds
 * it by that id on every action, and only touches the player's inventory
 * after the backpack has been found. Every action runs synchronously inside
 * one tick, so nothing can move between "found it" and "saved it".
 */

const inventoryOf = (player) => player.getComponent("minecraft:inventory").container;

/*
 * A backpack can live in an inventory slot (number), or be WORN in the
 * chest slot ("Chest") or held in the off-hand ("Offhand").
 */
export const EQUIP_SLOTS = ["Chest", "Offhand"];

export function readSlot(player, slot) {
  if (typeof slot === "number") return inventoryOf(player).getItem(slot);
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(slot);
  } catch {
    return undefined;
  }
}

export function writeSlot(player, slot, stack) {
  if (typeof slot === "number") inventoryOf(player).setItem(slot, stack);
  else player.getComponent("minecraft:equippable").setEquipment(slot, stack);
}
const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 0xffffffff).toString(36)}`;

/**
 * Starts a session for the backpack the player is holding.
 * Returns null if the held item isn't (or is no longer) a backpack.
 */
export function openHeldBackpack(player) {
  return openBackpackAt(player, player.selectedSlotIndex);
}

/**
 * Session for the backpack in any inventory slot. `refresh` rewrites its
 * stored data/tooltip (done when a player opens it); background abilities
 * pass refresh:false so they don't rewrite items every tick.
 */
export function openBackpackAt(player, slot, { refresh = true } = {}) {
  const stack = readSlot(player, slot);
  if (!stack) return null;
  const tier = getTierByItemId(stack.typeId);
  if (!tier) return null;

  if (typeof stack.getDynamicProperty(DYNAMIC_PROPS.ID) !== "string") {
    stack.setDynamicProperty(DYNAMIC_PROPS.ID, newId());
    writeSlot(player, slot, stack);
  }
  const session = new BackpackSession(player, stack.getDynamicProperty(DYNAMIC_PROPS.ID), tier, slot);
  if (refresh) session.transact(() => {}); // normalises old v2 data + refreshes the tooltip
  return session;
}

export class BackpackSession {
  constructor(player, id, tier, slot) {
    this.player = player;
    this.id = id;
    this.tier = tier;
    this.lastSlot = slot;
  }

  /** Finds the backpack right now: inventory, worn in the chest slot, or off-hand. */
  locate() {
    const container = inventoryOf(this.player);
    const isOurs = (s) => s && s.typeId === this.tier.itemId && s.getDynamicProperty(DYNAMIC_PROPS.ID) === this.id;
    const found = (slot, stack) => {
      this.lastSlot = slot;
      return { container, slot, stack, put: (st) => writeSlot(this.player, slot, st) };
    };

    let stack = readSlot(this.player, this.lastSlot);
    if (isOurs(stack)) return found(this.lastSlot, stack);
    for (let i = 0; i < container.size; i++) {
      stack = container.getItem(i);
      if (isOurs(stack)) return found(i, stack);
    }
    for (const slot of EQUIP_SLOTS) {
      stack = readSlot(this.player, slot);
      if (isOurs(stack)) return found(slot, stack);
    }
    return null;
  }

  /** True while the backpack is worn on the player's back. */
  get worn() {
    return this.locate()?.slot === "Chest";
  }

  /** Reads a dynamic property on the backpack item. */
  getFlag(key) {
    return this.locate()?.stack.getDynamicProperty(key);
  }

  /** Sets a dynamic property on the backpack item (and refreshes its tooltip). */
  setFlag(key, value) {
    return this.transact((contents, container, found) => {
      found.stack.setDynamicProperty(key, value); // transact() saves found.stack afterwards
      return true;
    });
  }

  /** Fresh copy of the contents, or null if the backpack is gone. */
  contents() {
    const found = this.locate();
    return found ? this.read(found.stack) : null;
  }

  /** Ender backpacks keep their contents on the player; all others on the item. */
  read(stack) {
    const raw = this.tier.shared
      ? this.player.getDynamicProperty(PLAYER_PROPS.ENDER)
      : stack.getDynamicProperty(DYNAMIC_PROPS.CONTENTS);
    return parseContents(raw, this.tier.capacity);
  }

  write(stack, contents) {
    if (this.tier.shared) {
      this.player.setDynamicProperty(PLAYER_PROPS.ENDER, JSON.stringify(contents));
      applyLore(stack, contents);
    } else {
      writeBackpackData(stack, contents);
    }
  }

  /**
   * Runs `mutate(contents, container)` against the live backpack and saves
   * the result. `mutate` may change the player's inventory too — it only runs
   * once the backpack has been found, so either both change or neither does.
   * Returns mutate's return value, or undefined if the backpack is missing.
   */
  transact(mutate) {
    const found = this.locate();
    if (!found) {
      this.player.sendMessage("§cYour backpack isn't in your inventory any more.");
      return undefined;
    }
    const contents = this.read(found.stack);
    const result = mutate(contents, found.container, found);
    this.write(found.stack, contents);
    found.put(found.stack);
    return result;
  }
}

/** Adds an entry into contents, topping up matching stacks first. Returns how many didn't fit. */
function insertEntry(contents, entry) {
  let remaining = entry.amount;
  const max = maxStackOf(entry.typeId);
  if (max > 1) {
    const key = stackKey(entry);
    for (const slot of contents) {
      if (remaining <= 0) break;
      if (slot && slot.amount < max && stackKey(slot) === key) {
        const add = Math.min(max - slot.amount, remaining);
        slot.amount += add;
        remaining -= add;
      }
    }
  }
  for (let i = 0; i < contents.length && remaining > 0; i++) {
    if (contents[i] === null) {
      const put = Math.min(max, remaining);
      contents[i] = { ...entry, amount: put };
      remaining -= put;
    }
  }
  return remaining;
}

/**
 * Moves the stack in one of the player's inventory slots into the backpack.
 * Returns { moved, reason }.
 */
export function storeFromSlot(session, inventorySlot, { quiet = false } = {}) {
  const result = session.transact((contents, container) => storeInto(contents, container, inventorySlot, session.tier)) ?? {
    moved: 0,
    reason: "missing",
  };
  if (!quiet && result.reason && result.reason !== "missing") session.player.sendMessage(`§c${result.reason}`);
  return result;
}

function storeInto(contents, container, inventorySlot, tier) {
  const stack = container.getItem(inventorySlot);
  if (!stack) return { moved: 0 };
  if (tier?.accepts && !tier.accepts.test(stack.typeId)) return { moved: 0, reason: tier.acceptsText };
  const reason = whyCantStore(stack);
  if (reason) return { moved: 0, reason };

  const entry = serializeItemStack(stack);
  const left = insertEntry(contents, entry);
  const moved = entry.amount - left;
  if (moved === 0) return { moved: 0, reason: "Your backpack is full." };

  if (left > 0) {
    stack.amount = left;
    container.setItem(inventorySlot, stack);
  } else {
    container.setItem(inventorySlot, undefined);
  }
  return { moved, reason: left > 0 ? "Your backpack is full — only part of that stack fit." : null };
}

/**
 * Deposits everything storable from the main inventory (hotbar is left
 * alone unless includeHotbar). Returns { moved, skipped, full }.
 */
export function depositAll(session, { includeHotbar = false, filter = null, skipSlots = [] } = {}) {
  return (
    session.transact((contents, container) => {
      let moved = 0;
      let skipped = 0;
      let full = false;
      for (let i = includeHotbar ? 0 : 9; i < container.size; i++) {
        const stack = container.getItem(i);
        if (!stack || (includeHotbar && i === session.lastSlot) || skipSlots.includes(i)) continue;
        if (filter && !filter(stack.typeId)) continue;
        if (session.tier.accepts && !session.tier.accepts.test(stack.typeId)) continue;
        if (whyCantStore(stack)) {
          skipped++;
          continue;
        }
        const r = storeInto(contents, container, i, session.tier);
        moved += r.moved;
        if (r.reason) full = true;
      }
      return { moved, skipped, full };
    }) ?? { moved: 0, skipped: 0, full: false }
  );
}

/**
 * Takes up to `amount` (default: all) of a backpack slot into the player's
 * inventory. Whatever doesn't fit stays in the backpack. Returns how many moved.
 */
export function takeFromSlot(session, slotIndex, amount = Infinity) {
  return (
    session.transact((contents, container) => {
      const entry = contents[slotIndex];
      if (!entry) return 0;
      return giveEntry(contents, container, slotIndex, Math.min(amount, entry.amount));
    }) ?? 0
  );
}

function giveEntry(contents, container, slotIndex, amount) {
  const entry = contents[slotIndex];
  const leftover = container.addItem(deserializeItemStack({ ...entry, amount }));
  const given = amount - (leftover ? leftover.amount : 0);
  entry.amount -= given;
  if (entry.amount <= 0) contents[slotIndex] = null;
  return given;
}

/** Takes as much of everything as fits. Returns { moved, left }. */
export function takeAll(session) {
  return (
    session.transact((contents, container) => {
      let moved = 0;
      for (let i = 0; i < contents.length; i++) {
        if (contents[i]) moved += giveEntry(contents, container, i, contents[i].amount);
      }
      return { moved, left: contents.filter((e) => e).length };
    }) ?? { moved: 0, left: 0 }
  );
}

/** Merges partial stacks, sorts by item, and moves empty slots to the end. */
export function sortContents(session) {
  return session.transact((contents) => {
    // Merging only ever reduces the number of stacks, so everything fits.
    const merged = new Array(contents.length).fill(null);
    for (const e of contents) if (e) insertEntry(merged, e);
    const sorted = merged
      .filter((e) => e !== null)
      .sort((a, b) => a.typeId.localeCompare(b.typeId) || b.amount - a.amount);
    contents.fill(null);
    sorted.forEach((e, i) => (contents[i] = e));
    return true;
  });
}

/** Counts how many of each upgrade material the player has. */
export function upgradeStatus(session) {
  const next = nextUpgrade(session.tier);
  if (!next) return null;
  const container = inventoryOf(session.player);
  const have = new Map();
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s) have.set(s.typeId, (have.get(s.typeId) ?? 0) + s.amount);
  }
  const costs = next.upgrade.map((c) => ({ ...c, have: have.get(c.item) ?? 0 }));
  return { next, costs, affordable: costs.every((c) => c.have >= c.count) };
}

/**
 * Upgrades the backpack to the next main tier IN PLACE: takes the
 * materials, swaps the item, and keeps id, contents and custom name.
 * (Upgrading by crafting would wipe the contents, so it's done here.)
 */
export function upgradeBackpack(session) {
  const status = upgradeStatus(session);
  if (!status || !status.affordable) return false;
  const found = session.locate();
  if (!found) return false;
  const { container } = found;

  for (const cost of status.costs) {
    let need = cost.count;
    for (let i = 0; i < container.size && need > 0; i++) {
      const s = container.getItem(i);
      if (!s || s.typeId !== cost.item) continue;
      const take = Math.min(need, s.amount);
      need -= take;
      if (take === s.amount) container.setItem(i, undefined);
      else {
        s.amount -= take;
        container.setItem(i, s);
      }
    }
  }

  const contents = session.read(found.stack);
  const upgraded = new ItemStack(status.next.itemId, 1);
  upgraded.setDynamicProperty(DYNAMIC_PROPS.ID, session.id);
  if (found.stack.nameTag) upgraded.nameTag = found.stack.nameTag;
  writeBackpackData(upgraded, parseContents(JSON.stringify(contents), status.next.capacity));
  found.put(upgraded);
  session.tier = status.next;
  return true;
}

/**
 * Builder ability: puts up to one full stack of `typeId` from the backpack
 * into an EMPTY inventory slot. Returns how many were moved.
 */
export function refillSlot(session, inventorySlot, typeId) {
  return (
    session.transact((contents, container) => {
      if (container.getItem(inventorySlot)) return 0;
      const index = contents.findIndex((e) => e && e.typeId === typeId && !e.name && !e.enchants);
      if (index < 0) return 0;
      const entry = contents[index];
      const n = Math.min(entry.amount, maxStackOf(typeId));
      container.setItem(inventorySlot, deserializeItemStack({ ...entry, amount: n }));
      entry.amount -= n;
      if (entry.amount <= 0) contents[index] = null;
      return n;
    }) ?? 0
  );
}

/** Removes one plain item of `typeId` from the backpack. Returns true if it had one. */
export function consumeOne(session, typeId) {
  return (
    session.transact((contents) => {
      const index = contents.findIndex((e) => e && e.typeId === typeId && !e.name);
      if (index < 0) return false;
      contents[index].amount -= 1;
      if (contents[index].amount <= 0) contents[index] = null;
      return true;
    }) ?? false
  );
}

/**
 * Overflow pickup: stores a whole ItemStack (e.g. one lying on the ground)
 * if ALL of it fits. Returns true if stored.
 */
export function storeWholeStack(session, itemStack) {
  if (whyCantStore(itemStack)) return false;
  if (session.tier.accepts && !session.tier.accepts.test(itemStack.typeId)) return false;
  return !!session.transact((contents) => {
    const trial = contents.map((e) => (e ? { ...e } : null));
    if (insertEntry(trial, serializeItemStack(itemStack)) > 0) return false;
    trial.forEach((e, i) => (contents[i] = e));
    return true;
  });
}
