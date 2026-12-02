import { ItemStack } from "@minecraft/server";
import { DYNAMIC_PROPS } from "./data/constants.js";
import { playSound } from "./effects.js";

/*
 * Backpack Lock: put a lock on a backpack from its menu and only you can open
 * it (handy on servers/realms). Unlocking gives the lock back. Ender
 * Backpacks don't need locks - their storage is already personal.
 */
export const LOCK_ITEM = "ryzenbackpacks:backpack_lock";

export function lockOwner(session) {
  const id = session.getFlag(DYNAMIC_PROPS.OWNER_ID);
  return typeof id === "string" ? { id, name: session.getFlag(DYNAMIC_PROPS.OWNER_NAME) ?? "someone" } : null;
}

/** False (with a message) if this player may not open the backpack. */
export function canOpen(player, session) {
  const owner = lockOwner(session);
  if (!owner || owner.id === player.id) return true;
  playSound(player, "random.door_close", 1.4);
  player.sendMessage(`§cThis backpack is locked by §f${owner.name}§c.`);
  return false;
}

function countLocks(container) {
  let n = 0;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s?.typeId === LOCK_ITEM) n += s.amount;
  }
  return n;
}

export function hasLockItem(player) {
  return countLocks(player.getComponent("minecraft:inventory").container) > 0;
}

export function lockBackpack(player, session) {
  if (session.tier.shared || lockOwner(session)) return false;
  return !!session.transact((contents, container, found) => {
    for (let i = 0; i < container.size; i++) {
      const s = container.getItem(i);
      if (s?.typeId !== LOCK_ITEM) continue;
      if (s.amount > 1) {
        s.amount -= 1;
        container.setItem(i, s);
      } else container.setItem(i, undefined);
      found.stack.setDynamicProperty(DYNAMIC_PROPS.OWNER_ID, player.id);
      found.stack.setDynamicProperty(DYNAMIC_PROPS.OWNER_NAME, player.name);
      return true;
    }
    return false;
  });
}

export function unlockBackpack(player, session) {
  const owner = lockOwner(session);
  if (!owner || owner.id !== player.id) return false;
  return !!session.transact((contents, container, found) => {
    found.stack.setDynamicProperty(DYNAMIC_PROPS.OWNER_ID, undefined);
    found.stack.setDynamicProperty(DYNAMIC_PROPS.OWNER_NAME, undefined);
    const left = container.addItem(new ItemStack(LOCK_ITEM, 1));
    if (left) player.dimension.spawnItem(left, player.location);
    return true;
  });
}
