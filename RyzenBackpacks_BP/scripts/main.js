import { world, system } from "@minecraft/server";
import { getTierByItemId } from "./modules/data/tierConfig.js";
import { openHeldBackpack, depositAll } from "./modules/inventory/backpackInventory.js";
import { openBackpackMenu, reportDeposit } from "./modules/ui/backpackMenu.js";
import { openFlair } from "./modules/effects.js";
import "./modules/abilities.js";
import { ADDON_VERSION } from "./modules/data/constants.js";

/** Players with a backpack menu open — stops double-opening from spam-clicking. */
const openMenus = new Set();

world.afterEvents.itemUse.subscribe((event) => {
  const { source: player, itemStack } = event;
  if (!itemStack || !getTierByItemId(itemStack.typeId)) return; // not one of ours
  if (openMenus.has(player.id)) return;

  const sneaking = player.isSneaking;

  // Deferred via system.run(): showing UI directly inside an event callback
  // is unreliable on some versions.
  system.run(() => {
    let session;
    try {
      session = openHeldBackpack(player);
    } catch (error) {
      console.warn(`[RyzenBackpacks] couldn't read backpack: ${error}`);
    }
    if (!session) return;

    // Sneak + use: quick-deposit the main inventory without opening the menu.
    if (sneaking) {
      reportDeposit(player, depositAll(session));
      return;
    }

    openMenus.add(player.id);
    openFlair(player, session.tier);
    openBackpackMenu(player, session)
      .catch((error) => {
        console.warn(`[RyzenBackpacks] menu failed: ${error}\n${error?.stack ?? ""}`);
        player.sendMessage("§cSomething went wrong in your backpack menu — check the content log.");
      })
      .finally(() => openMenus.delete(player.id));
  });
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => openMenus.delete(playerId));

console.warn(`[RyzenBackpacks] v${ADDON_VERSION} loaded.`);
