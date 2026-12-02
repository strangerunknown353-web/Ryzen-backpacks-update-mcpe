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
const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 0xffffffff).toString(36)}`;

/**
 * Starts a session for the backpack the player is holding.
 * Returns null if the held item isn't (or is no longer) a backpack.
 */
export function openHeldBackpack(player) {
  const container = inventoryOf(player);
  const slot = player.selectedSlotIndex;
  const held = container.getItem(slot);
  if (!held) return null;
  const tier = getTierByItemId(held.typeId);
  if (!tier) return null;

  if (typeof held.getDynamicProperty(DYNAMIC_PROPS.ID) !== "string") {
    held.setDynamicProperty(DYNAMIC_PROPS.ID, newId());
    container.setItem(slot, held);
  }
  const session = new BackpackSession(player, held.getDynamicProperty(DYNAMIC_PROPS.ID), tier, slot);
  session.transact(() => {}); // normalises old v2 data + refreshes the tooltip
  return session;
}

export class BackpackSession {
  constructor(player, id, tier, slot) {
    this.player = player;
    this.id = id;
    this.tier = tier;
    this.lastSlot = slot;
  }

  /** Finds the backpack in the player's inventory right now. */
  locate() {
    const container = inventoryOf(this.player);
    const isOurs = (s) => s && s.typeId === this.tier.itemId && s.getDynamicProperty(DYNAMIC_PROPS.ID) === this.id;

    let stack = container.getItem(this.lastSlot);
    if (isOurs(stack)) return { container, slot: this.lastSlot, stack };
    for (let i = 0; i < container.size; i++) {
      stack = container.getItem(i);
      if (isOurs(stack)) {
        this.lastSlot = i;
        return { container, slot: i, stack };
      }
    }
    return null;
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
    const result = mutate(contents, found.container);
    this.write(found.stack, contents);
    found.container.setItem(found.slot, found.stack);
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
  const result = session.transact((contents, container) => storeInto(contents, container, inventorySlot)) ?? {
    moved: 0,
    reason: "missing",
  };
  if (!quiet && result.reason && result.reason !== "missing") session.player.sendMessage(`§c${result.reason}`);
  return result;
}

function storeInto(contents, container, inventorySlot) {
  const stack = container.getItem(inventorySlot);
  if (!stack) return { moved: 0 };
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
export function depositAll(session, { includeHotbar = false } = {}) {
  return (
    session.transact((contents, container) => {
      let moved = 0;
      let skipped = 0;
      let full = false;
      for (let i = includeHotbar ? 0 : 9; i < container.size; i++) {
        const stack = container.getItem(i);
        if (!stack || (includeHotbar && i === session.lastSlot)) continue;
        if (whyCantStore(stack)) {
          skipped++;
          continue;
        }
        const r = storeInto(contents, container, i);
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
  container.setItem(found.slot, upgraded);
  session.tier = status.next;
  return true;
}
