import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { TIERS, tierDisplayName, nextUpgrade } from "./data/tierConfig.js";
import { RECIPES } from "./data/recipes.generated.js";
import { ADDON_VERSION } from "./data/constants.js";
import { showForm } from "./ui/forms.js";
import { openSettings } from "./ui/backpackMenu.js";
import { playSound } from "./effects.js";

/*
 * Backpack Guide: an in-game book (crafted from a book + string, and given
 * free on first join) explaining every backpack, ability and item.
 */
export const GUIDE_ITEM = "ryzenbackpacks:backpack_guide";
const WELCOMED = "rb_welcomed_v3";
const iconOf = (itemId) => `textures/items/${itemId.split(":")[1]}`;
const prettyId = (id) => id.split(":")[1].replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const EXTRA_ITEMS = [
  { id: "ryzenbackpacks:backpack_lock", name: "§6Backpack Lock", text: "Open a backpack's menu and tap §6Lock§r. Only you can open it after that. Tap §6Unlock§r to get the lock back." },
  { id: "ryzenbackpacks:sleeping_roll", name: "§cSleeping Roll", text: "Use it at night in the Overworld, with no monsters within 8 blocks, to rest and skip to morning. In multiplayer it follows the 'players sleeping percentage' game rule. Players in beds count too." },
  { id: GUIDE_ITEM, name: "§eBackpack Guide", text: "This book! Use it any time." },
];

export async function openGuide(player) {
  playSound(player, "item.book.page_turn", 1.0);
  while (true) {
    const form = new ActionFormData()
      .title("§l§6Ryzen Backpacks Guide")
      .body(`§7Version ${ADDON_VERSION}\n§7Everything you need to know about backpacks.`);
    const pages = [
      ["§2Getting Started", "textures/items/leather_backpack", gettingStarted],
      ["§9Backpacks", "textures/items/diamond_backpack", backpackList],
      ["§5Abilities", "textures/items/magic_backpack", abilities],
      ["§6Other Items", "textures/items/backpack_lock", items],
      ["§3Controls & Tips", "textures/items/explorer_backpack", tips],
      ["§7Settings", "textures/ui/settings_glyph_color_2x", openSettings],
    ];
    for (const [label, icon] of pages) form.button(label, icon);
    form.button("§cClose", "textures/ui/cancel");
    const r = await showForm(player, form);
    if (r.canceled || r.selection >= pages.length) return;
    await pages[r.selection][2](player);
  }
}

async function textPage(player, title, body) {
  const form = new ActionFormData().title(title).body(body).button("§l« Back", "textures/ui/arrow_left");
  await showForm(player, form);
}

const gettingStarted = (player) =>
  textPage(
    player,
    "§lGetting Started",
    [
      "§61. Craft a backpack.§r Start with a §fBelt Pouch§r (5 leather + string) or a §fLeather Backpack§r (leather, string and a chest).",
      "",
      "§62. Open it.§r Tap it in your hand, or §fdouble-sneak§r while wearing it.",
      "",
      "§63. Store items.§r Use §a+ Store Item§r or §aDeposit Inventory§r (your hotbar is never touched). Matching stacks merge on their own.",
      "",
      "§64. Wear it.§r Backpacks go in your §fchestplate slot§r and show on your back. Abilities work worn, in your inventory, or in your off-hand.",
      "",
      "§65. Upgrade it.§r The §bUpgrade§r button turns it into the next tier and §lkeeps everything inside§r.",
      "",
      "§8Some items can't go in backpacks because their extra data would be lost: shulker boxes, bundles, maps, written books, banners, fireworks and tipped arrows.",
    ].join("\n")
  );

async function backpackList(player) {
  while (true) {
    const form = new ActionFormData().title("§lBackpacks").body("§7Tap one for details.");
    for (const t of TIERS) form.button(`${tierDisplayName(t)}\n§8${t.capacity} slots${t.ability ? ` - ${t.ability.name}` : ""}`, iconOf(t.itemId));
    form.button("§l« Back", "textures/ui/arrow_left");
    const r = await showForm(player, form);
    if (r.canceled || r.selection >= TIERS.length) return;
    await tierPage(player, TIERS[r.selection]);
  }
}

function tierPage(player, t) {
  const next = nextUpgrade(t);
  const from = TIERS.find((x) => nextUpgrade(x) === t);
  const lines = [
    `§7Slots: §f${t.capacity}`,
    `§7Recipe: §f${RECIPES[t.itemId] ?? "?"}`,
  ];
  if (t.shared) lines.push("", "§3Shared storage:§r every Ender Backpack you own opens the same items, which are stored on you. Other players have their own.");
  if (t.accepts) lines.push("", `§6${t.acceptsText}`);
  if (t.ability) lines.push("", `§9Ability - ${t.ability.name}:§r ${t.ability.desc}`);
  if (from) lines.push("", `§bUpgrade from ${tierDisplayName(from)}§b:§r ${t.upgrade.map((c) => `${c.count}x ${prettyId(c.item)}`).join(", ")}`);
  if (next) lines.push(`§bUpgrades into:§r ${tierDisplayName(next)}`);
  lines.push("", t.wearable ? "§8Wearable in the chestplate slot." : "§8Not wearable - keep it in your inventory.");
  return textPage(player, `§l${tierDisplayName(t)}`, lines.join("\n"));
}

const abilities = (player) =>
  textPage(
    player,
    "§lAbilities",
    "§7Abilities work while the backpack is anywhere in your inventory, worn, or in your off-hand. You get a chat message when one turns on, and every backpack menu shows §aActive now§7. Switch each one on or off from its menu. Auto-stash never touches the item in your hand.\n\n" +
      "§fEvery backpack §9Overflow Pickup§r: when your inventory is full, items you walk over go into your backpack.\n\n" +
      TIERS.filter((t) => t.ability).map((t) => `${tierDisplayName(t)} §9${t.ability.name}\n§r${t.ability.desc}`).join("\n\n")
  );

async function items(player) {
  const list = [
    ...TIERS.filter((t) => t.kind !== "themed" && !t.upgrade && t.id !== "leather").map((t) => ({
      id: t.itemId,
      name: tierDisplayName(t),
      text: `${t.capacity} slots. ${t.ability ? `${t.ability.desc} ` : ""}${t.acceptsText ?? ""}`,
    })),
    ...EXTRA_ITEMS,
  ];
  while (true) {
    const form = new ActionFormData().title("§lOther Items");
    for (const it of list) form.button(it.name, iconOf(it.id));
    form.button("§l« Back", "textures/ui/arrow_left");
    const r = await showForm(player, form);
    if (r.canceled || r.selection >= list.length) return;
    const it = list[r.selection];
    await textPage(player, `§l${it.name}`, `${it.text}\n\n§7Recipe: §f${RECIPES[it.id] ?? "?"}`);
  }
}

const tips = (player) =>
  textPage(
    player,
    "§lControls & Tips",
    [
      "§fTap§r a backpack: wear it (or open it, if you can't wear it).",
      "§fDouble-sneak§r: open the backpack you're wearing, or the one in your hand.",
      "§fSneak + tap§r: quick-deposit your main inventory.",
      "§fTake Some...§r: take part of a stack with a slider.",
      "§fSearch§r: find items in a big backpack.",
      "§fSort & Merge§r: tidy up and combine partial stacks.",
      "",
      "§7Dropped backpacks never despawn.",
      "§7Backpacks can't go inside other backpacks.",
    ].join("\n")
  );

// ---- use the book ----
world.afterEvents.itemUse.subscribe(({ source: player, itemStack }) => {
  if (itemStack?.typeId !== GUIDE_ITEM) return;
  system.run(() => openGuide(player).catch((e) => console.warn(`[RyzenBackpacks] guide: ${e}`)));
});

// ---- join message: first time = welcome + free guide, afterwards a one-line version check ----
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  const first = !player.getDynamicProperty(WELCOMED);
  system.runTimeout(() => {
    try {
      if (!first) {
        player.sendMessage(`§6[Ryzen Backpacks] §fv${ADDON_VERSION} §aactive§7 - backpack abilities are on. Use a Backpack Guide for help.`);
        return;
      }
      player.setDynamicProperty(WELCOMED, true);
      player.sendMessage(
        `§6§lRyzen Backpacks ${ADDON_VERSION}§r§7 is installed! Here's a §eBackpack Guide§7 - use it to learn about all 19 backpacks, abilities and items.`
      );
      const left = player.getComponent("minecraft:inventory").container.addItem(new ItemStack(GUIDE_ITEM, 1));
      if (left) player.dimension.spawnItem(left, player.location);
      playSound(player, "random.levelup", 1.4, 0.5);
    } catch {}
  }, 60);
});
