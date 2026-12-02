import { world, system } from "@minecraft/server";
import { getTierByItemId } from "./modules/data/tierConfig.js";
import { openBackpackAt, depositAll, readSlot } from "./modules/inventory/backpackInventory.js";
import { openBackpackMenu, reportDeposit } from "./modules/ui/backpackMenu.js";
import { openFlair, playSound } from "./modules/effects.js";
import { canOpen } from "./modules/lock.js";
import { ADDON_VERSION } from "./modules/data/constants.js";
import "./modules/abilities.js";
import "./modules/items.js";
import "./modules/guide.js";

/*
 * Opening a backpack:
 *  - Backpacks are wearable in the CHEST slot. Tapping one in your hand
 *    puts it on (shown on your back), like armour.
 *  - DOUBLE-SNEAK (sneak twice quickly) opens the backpack you're wearing,
 *    or the one in your hand.
 *  - Sneak + tap quick-deposits your main inventory into the backpack.
 *  - If the game doesn't equip it (e.g. you're already wearing it), tapping
 *    opens the menu as before.
 */

/** Players with a backpack menu open - stops double-opening. */
const openMenus = new Set();

function startMenu(player, slot) {
  if (openMenus.has(player.id)) return;
  let session;
  try {
    session = openBackpackAt(player, slot);
  } catch (error) {
    console.warn(`[RyzenBackpacks] couldn't read backpack: ${error}`);
  }
  if (!session || !canOpen(player, session)) return;

  openMenus.add(player.id);
  openFlair(player, session.tier);
  openBackpackMenu(player, session)
    .catch((error) => {
      console.warn(`[RyzenBackpacks] menu failed: ${error}\n${error?.stack ?? ""}`);
      player.sendMessage("§cSomething went wrong in your backpack menu - check the content log.");
    })
    .finally(() => openMenus.delete(player.id));
}

world.afterEvents.itemUse.subscribe((event) => {
  const { source: player, itemStack } = event;
  if (!itemStack || !getTierByItemId(itemStack.typeId)) return; // not one of ours
  if (openMenus.has(player.id)) return;
  const sneaking = player.isSneaking;
  const handSlot = player.selectedSlotIndex;

  // Deferred: UI inside an event callback is unreliable, and this lets us see
  // whether the game equipped the backpack.
  system.run(() => {
    const inHand = readSlot(player, handSlot);
    const stillHeld = inHand && getTierByItemId(inHand.typeId);
    const worn = readSlot(player, "Chest");
    const slot = stillHeld ? handSlot : worn && getTierByItemId(worn.typeId) ? "Chest" : null;
    if (slot === null) return;

    if (sneaking) {
      const session = openBackpackAt(player, slot);
      if (session && canOpen(player, session)) reportDeposit(player, depositAll(session));
      return;
    }
    if (!stillHeld) {
      // The game put it on.
      playSound(player, "armor.equip_leather", 0.9);
      try {
        player.onScreenDisplay.setActionBar("§7Backpack worn - §fdouble-sneak§7 to open it");
      } catch {}
      return;
    }
    startMenu(player, slot);
  });
});

// ---- double-sneak detection (polled: works on every input type) ----
const DOUBLE_SNEAK_TICKS = 8;
const sneakState = new Map(); // id -> { was, lastPress }
system.runInterval(() => {
  const now = system.currentTick;
  for (const player of world.getPlayers()) {
    const st = sneakState.get(player.id) ?? { was: false, lastPress: -100 };
    const sneaking = player.isSneaking;
    if (sneaking && !st.was) {
      if (now - st.lastPress <= DOUBLE_SNEAK_TICKS) {
        st.lastPress = -100;
        const worn = readSlot(player, "Chest");
        const held = readSlot(player, player.selectedSlotIndex);
        if (worn && getTierByItemId(worn.typeId)) startMenu(player, "Chest");
        else if (held && getTierByItemId(held.typeId)) startMenu(player, player.selectedSlotIndex);
      } else {
        st.lastPress = now;
      }
    }
    st.was = sneaking;
    sneakState.set(player.id, st);
  }
}, 1);

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  openMenus.delete(playerId);
  sneakState.delete(playerId);
});

console.warn(`[RyzenBackpacks] v${ADDON_VERSION} loaded.`);
