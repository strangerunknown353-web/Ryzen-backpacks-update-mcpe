# Changelog

## 3.0.0 (in progress)

### Step 1: Core overhaul
**Bug fixes**
- **Fixed item loss and duplication.** v2 found the backpack again using a snapshot of its contents. After the first change in a menu session it could no longer find it: storing an item then *deleted* the item, and taking one *duplicated* it. Each backpack now gets a permanent ID and is found by that ID on every action. Your inventory is only changed after the backpack has been found.
- Old v2 backpacks keep their items. v2 wiped the contents whenever the slot count didn't match; v3 never throws items away.
- Items whose extra data can't be saved (shulker boxes, bundles, filled maps, written books, banners, fireworks, tipped arrows, etc.) are now refused with a message. v2 silently destroyed that data.
- Every item is test-rebuilt before it's accepted, so nothing comes back out different.
- Spam-clicking can no longer open two menus at once. The menu retries if the game is busy, for example just after closing chat.

**Improvements**
- Menus show real, translated item names, item icons, a durability %, and a `*` for enchanted items.
- Only filled slots are listed (no more wall of "(empty)" buttons). A fill bar shows how full the backpack is.
- Matching stacks merge automatically when you store items.
- New actions: **Deposit Inventory** (keeps your hotbar), **Take All**, **Take Some...** (slider), **Sort & Merge**.
- **Sneak + use** the backpack to quick-deposit without opening the menu.
- The backpack's tooltip shows slots used and its top items.
- Also saved now: dyed leather colour, potion type, keep-on-death, item lock, can-place-on / can-destroy.
- Rarity-coloured names; the Magic backpack glints; backpacks don't despawn when dropped.
- New sounds for opening, closing, moving and sorting.
