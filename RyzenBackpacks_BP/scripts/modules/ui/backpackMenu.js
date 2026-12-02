import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import {
  storeFromSlot,
  takeFromSlot,
  takeAll,
  depositAll,
  sortContents,
  upgradeStatus,
  upgradeBackpack,
} from "../inventory/backpackInventory.js";
import { fillBar } from "../data/backpackData.js";
import { whyCantStore } from "../data/itemSerializer.js";
import { isBackpackType, tierDisplayName } from "../data/tierConfig.js";
import { slotLabel, slotIcon, stackLabel, prettyItemName } from "./slotDisplay.js";
import { showForm } from "./forms.js";
import { playFeedback } from "../sound.js";
import { DYNAMIC_PROPS } from "../data/constants.js";
import { upgradeFlair, abilityFlair, playSound } from "../effects.js";
import { lockOwner, hasLockItem, lockBackpack, unlockBackpack } from "../lock.js";
import { SETTING_DEFS, getSettings, saveSettings } from "../settings.js";
import { activeAbilities } from "../abilities.js";
import { TIERS } from "../data/tierConfig.js";

/**
 * Main backpack screen. v3: only filled slots are listed (no wall of
 * "(empty)" buttons), real item names + durability/enchant markers, a fill
 * bar, and quick actions. Runs as a loop rather than recursion so long
 * sessions don't build up a deep promise chain.
 */
export async function openBackpackMenu(player, session) {
  while (true) {
    const contents = session.contents();
    if (!contents) {
      player.sendMessage("§cYour backpack isn't in your inventory any more.");
      return;
    }
    const found = session.locate();
    const filled = [];
    contents.forEach((entry, index) => entry && filled.push(index));
    const used = filled.length;
    const cap = session.tier.capacity;

    const actions = [];
    const form = new ActionFormData()
      .title(found.stack.nameTag ? `§l${found.stack.nameTag}` : `§l${tierDisplayName(session.tier)}`)
      .body(
        `${fillBar(used, cap)}\n§7${used}/${cap} slots used\n` +
          (session.tier.shared ? "§3Shared Ender storage - same items in every Ender Backpack you own.\n" : "") +
          (session.tier.ability ? `§9${session.tier.ability.name}: §7${session.tier.ability.desc}\n` : "") +
          activeLine(player) +
          "\n" +
          `§7Tap an item to take the whole stack.\n` +
          (session.tier.wearable
            ? `§8Tap to wear it on your back. Double-sneak opens a worn backpack.\n§8Sneak + tap: quick-deposit.`
            : `§8Sneak + tap: quick-deposit.`)
      );
    const add = (label, icon, action) => {
      icon ? form.button(label, icon) : form.button(label);
      actions.push(action);
    };

    add("§2+ Store Item", "textures/ui/download_backup", "store");
    add("§2Deposit Inventory\n§8(keeps your hotbar)", "textures/ui/inventory_icon", "deposit");
    if (used > 0) {
      add("§6Take All", "textures/ui/move", "takeAll");
      add("§6Take Some...", "textures/ui/arrow_down_small", "takeSome");
      add("§3Search", "textures/ui/magnifyingGlass", "search");
      add("§9Sort & Merge", "textures/ui/refresh_light", "sort");
    }
    if (session.tier.ability) {
      const off = session.getFlag(DYNAMIC_PROPS.ABILITY_OFF) === true;
      add(
        `§9${session.tier.ability.name}: ${off ? "§cOFF" : "§aON"}\n§8tap to switch ${off ? "on" : "off"}`,
        off ? "textures/ui/toggle_off" : "textures/ui/toggle_on",
        "toggleAbility"
      );
    }
    const upgrade = upgradeStatus(session);
    if (upgrade) {
      add(
        `${upgrade.affordable ? "§b" : "§8"}Upgrade to ${upgrade.next.name}\n§8${session.tier.capacity} -> ${upgrade.next.capacity} slots, keeps items`,
        "textures/ui/up_arrow",
        "upgrade"
      );
    }
    if (!session.tier.shared) {
      const owner = lockOwner(session);
      if (owner) add(`§6Unlock\n§8locked by ${owner.name} - returns the lock`, "textures/ui/unLock", "unlock");
      else if (hasLockItem(player)) add("§6Lock\n§8only you will be able to open it", "textures/ui/lock_color", "lock");
      else add("§8Lock\n§8needs a Backpack Lock item", "textures/ui/lock_color", "lockHelp");
    }
    for (const index of filled) add(slotLabel(contents[index]), slotIcon(contents[index]), index);
    add("§7Settings", "textures/ui/settings_glyph_color_2x", "settings");
    add("§cClose", "textures/ui/cancel", "close");

    const response = await showForm(player, form);
    if (response.canceled || actions[response.selection] === "close") {
      playFeedback(player, "close");
      return;
    }

    const action = actions[response.selection];
    if (typeof action === "number") {
      if (takeFromSlot(session, action) > 0) playFeedback(player, "itemMoved");
      else player.sendMessage("§eYour inventory is full.");
    } else if (action === "store") {
      await openStoreMenu(player, session);
    } else if (action === "deposit") {
      reportDeposit(player, depositAll(session));
    } else if (action === "takeAll") {
      const r = takeAll(session);
      if (r.moved > 0) playFeedback(player, "itemMoved");
      if (r.left > 0) player.sendMessage("§eYour inventory is full — some items stayed in the backpack.");
    } else if (action === "takeSome") {
      await openTakeSomeMenu(player, session, contents, filled);
    } else if (action === "sort") {
      sortContents(session);
      playFeedback(player, "sort");
    } else if (action === "search") {
      await openSearch(player, session);
    } else if (action === "lock") {
      if (lockBackpack(player, session)) {
        playSound(player, "random.door_close", 1.2);
        player.sendMessage("§6Backpack locked. Only you can open it now.");
      }
    } else if (action === "lockHelp") {
      player.sendMessage("§7Craft a §6Backpack Lock§7 (3 iron nuggets + 3 iron ingots) to lock this backpack.");
    } else if (action === "unlock") {
      if (unlockBackpack(player, session)) playSound(player, "random.door_open", 1.2);
    } else if (action === "settings") {
      await openSettings(player);
    } else if (action === "toggleAbility") {
      const off = session.getFlag(DYNAMIC_PROPS.ABILITY_OFF) === true;
      session.setFlag(DYNAMIC_PROPS.ABILITY_OFF, !off);
      abilityFlair(player, "toggle");
    } else if (action === "upgrade") {
      await openUpgradeMenu(player, session);
    }
  }
}

async function openUpgradeMenu(player, session) {
  const status = upgradeStatus(session);
  if (!status) return;
  const lines = status.costs.map(
    (c) => `${c.have >= c.count ? "§a" : "§c"}${c.count}x ${prettyItemName(c.item)} §8(you have ${c.have})`
  );
  const form = new ActionFormData()
    .title(`§lUpgrade to ${tierDisplayName(status.next)}`)
    .body(
      `§7Slots: §f${session.tier.capacity} §7-> §a${status.next.capacity}\n` +
        `§7Everything inside is kept, and so is the backpack's name.\n\n§7Materials:\n${lines.join("\n")}`
    );
  form.button(status.affordable ? "§2Upgrade!" : "§8Missing materials", "textures/ui/confirm");
  form.button("§l« Back", "textures/ui/arrow_left");
  const r = await showForm(player, form);
  if (r.canceled || r.selection !== 0) return;
  if (!status.affordable) {
    playFeedback(player, "error");
    player.sendMessage("§cYou don't have all the materials yet.");
    return;
  }
  if (upgradeBackpack(session)) {
    upgradeFlair(player);
    player.sendMessage(`§aUpgraded to ${tierDisplayName(session.tier)}§a! (${session.tier.capacity} slots)`);
  }
}

export function reportDeposit(player, r) {
  if (r.moved > 0) {
    playFeedback(player, "itemMoved");
    player.sendMessage(`§aDeposited ${r.moved} item${r.moved === 1 ? "" : "s"}.`);
  } else if (!r.full) {
    player.sendMessage("§eNothing to deposit (your hotbar is never touched).");
  }
  if (r.full) player.sendMessage("§eYour backpack is full.");
  if (r.skipped > 0) player.sendMessage(`§8${r.skipped} item stack(s) can't go in backpacks and were left alone.`);
}

/** Pick an item from your own inventory to store. */
async function openStoreMenu(player, session) {
  while (true) {
    const container = player.getComponent("minecraft:inventory").container;
    const options = [];
    for (let i = 0; i < container.size; i++) {
      const stack = container.getItem(i);
      if (!stack || isBackpackType(stack.typeId)) continue;
      if (session.tier.accepts && !session.tier.accepts.test(stack.typeId)) continue;
      options.push({ slot: i, stack, blocked: whyCantStore(stack) });
    }
    if (options.length === 0) {
      player.sendMessage("§eYou don't have anything to store.");
      return;
    }

    const form = new ActionFormData()
      .title("§lStore Item")
      .body("§7Tap an item to put it in your backpack.\n§7Matching stacks are merged automatically.");
    form.button("§l« Back", "textures/ui/arrow_left");
    for (const { stack, blocked } of options) {
      const label = blocked ? { rawtext: [{ text: "§8" }, stackLabel(stack), { text: "\n§8(can't be stored)" }] } : stackLabel(stack);
      const icon = slotIcon({ typeId: stack.typeId });
      icon ? form.button(label, icon) : form.button(label);
    }

    const response = await showForm(player, form);
    if (response.canceled || response.selection === 0) return;
    const chosen = options[response.selection - 1];
    const r = storeFromSlot(session, chosen.slot);
    if (r.moved > 0) playFeedback(player, "itemMoved");
    if (r.reason === "missing") return;
  }
}

/** Choose a stack, then how many to take. */
async function openTakeSomeMenu(player, session, contents, filled) {
  const pick = new ActionFormData().title("§lTake Some...").body("§7Which item?");
  pick.button("§l« Back", "textures/ui/arrow_left");
  for (const index of filled) {
    const icon = slotIcon(contents[index]);
    icon ? pick.button(slotLabel(contents[index]), icon) : pick.button(slotLabel(contents[index]));
  }
  const r1 = await showForm(player, pick);
  if (r1.canceled || r1.selection === 0) return;
  const index = filled[r1.selection - 1];
  const entry = contents[index];
  if (entry.amount <= 1) {
    if (takeFromSlot(session, index) > 0) playFeedback(player, "itemMoved");
    return;
  }

  const modal = new ModalFormData()
    .title("§lHow many?")
    .slider({ rawtext: [{ text: "Amount of " }, slotLabel({ ...entry, amount: entry.amount })] }, 1, entry.amount, {
      valueStep: 1,
      defaultValue: Math.ceil(entry.amount / 2),
    });
  const r2 = await showForm(player, modal);
  if (r2.canceled) return;
  const amount = Number(r2.formValues[0]);
  if (takeFromSlot(session, index, amount) > 0) playFeedback(player, "itemMoved");
  else player.sendMessage("§eYour inventory is full.");
}

/** Per-player settings (sounds, particles, HUD, abilities...). */
export async function openSettings(player) {
  const current = getSettings(player);
  const form = new ModalFormData().title("§lBackpack Settings");
  for (const d of SETTING_DEFS) form.toggle(d.label, { defaultValue: current[d.key] });
  const r = await showForm(player, form);
  if (r.canceled) return;
  saveSettings(player, Object.fromEntries(SETTING_DEFS.map((d, i) => [d.key, !!r.formValues[i]])));
  player.sendMessage("§aBackpack settings saved.");
}

/** Search the backpack by item name (English id, custom name, or partial). */
async function openSearch(player, session) {
  const ask = new ModalFormData().title("§lSearch Backpack").textField("Item name", "e.g. diamond, oak, sword");
  const r = await showForm(player, ask);
  if (r.canceled) return;
  const query = String(r.formValues[0] ?? "").trim().toLowerCase();
  if (!query) return;

  while (true) {
    const contents = session.contents();
    if (!contents) return;
    const matches = [];
    contents.forEach((e, i) => {
      if (!e) return;
      const hay = `${e.typeId} ${prettyItemName(e.typeId)} ${e.name ?? ""}`.toLowerCase().replace(/_/g, " ");
      if (hay.includes(query)) matches.push(i);
    });
    const total = matches.reduce((n, i) => n + contents[i].amount, 0);
    const form = new ActionFormData()
      .title(`§lSearch: ${query}`)
      .body(matches.length ? `§7${matches.length} stack(s), ${total} item(s). Tap to take.` : "§cNothing matches.");
    form.button("§l« Back", "textures/ui/arrow_left");
    for (const i of matches) {
      const icon = slotIcon(contents[i]);
      icon ? form.button(slotLabel(contents[i]), icon) : form.button(slotLabel(contents[i]));
    }
    const pick = await showForm(player, form);
    if (pick.canceled || pick.selection === 0) return;
    if (takeFromSlot(session, matches[pick.selection - 1]) > 0) playFeedback(player, "itemMoved");
    else return player.sendMessage("§eYour inventory is full.");
  }
}

/** "Active now: Ore Stash, Magnet" - every ability currently working for this player. */
function activeLine(player) {
  const names = [...activeAbilities(player).keys()]
    .map((id) => TIERS.find((t) => t.id === id)?.ability?.name)
    .filter(Boolean);
  const overflow = getSettings(player).overflow ? "§7 + Overflow pickup" : "";
  return names.length ? `§aActive now: §f${names.join(", ")}${overflow}\n` : `§8No abilities active.${overflow}\n`;
}
