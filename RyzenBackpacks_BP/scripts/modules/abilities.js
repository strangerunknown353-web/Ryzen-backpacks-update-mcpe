import { world, system, BlockPermutation } from "@minecraft/server";
import { DYNAMIC_PROPS } from "./data/constants.js";
import { getTierByItemId, tierDisplayName } from "./data/tierConfig.js";
import {
  openBackpackAt, depositAll, refillSlot, consumeOne, readSlot, EQUIP_SLOTS, storeWholeStack,
} from "./inventory/backpackInventory.js";
import { abilityFlair } from "./effects.js";
import { getSettings, forgetPlayer } from "./settings.js";

/*
 * Backpack abilities. A backpack's ability is active while it's anywhere in
 * the player's inventory (or off-hand) and hasn't been switched off from its
 * menu. Several of the same backpack don't stack.
 *
 * Runs every 10 ticks (0.5s). Auto-stash only ever pulls from the MAIN
 * inventory - your hotbar is never touched.
 */

const INTERVAL = 10;
let tick = 0;

// ---------- what to stash ----------
const MINER_ITEMS = new Set(
  [
    "cobblestone", "cobbled_deepslate", "deepslate", "stone", "andesite", "diorite", "granite", "tuff",
    "netherrack", "blackstone", "basalt", "calcite", "gravel", "flint", "coal", "diamond", "emerald",
    "lapis_lazuli", "redstone", "quartz", "raw_iron", "raw_gold", "raw_copper", "amethyst_shard",
    "ancient_debris", "gold_nugget", "iron_nugget",
  ].map((n) => `minecraft:${n}`)
);
const isMinerItem = (id) => MINER_ITEMS.has(id) || /^minecraft:(deepslate_|nether_)?\w*_ore$/.test(id);

const FARMER_ITEMS = new Set(
  [
    "wheat", "wheat_seeds", "carrot", "potato", "poisonous_potato", "beetroot", "beetroot_seeds",
    "melon_slice", "melon_seeds", "pumpkin", "pumpkin_seeds", "sugar_cane", "cocoa_beans", "nether_wart",
    "sweet_berries", "glow_berries", "bamboo", "cactus", "egg", "feather", "kelp", "apple",
    "torchflower_seeds", "pitcher_pod", "hay_block",
  ].map((n) => `minecraft:${n}`)
);
const isFarmerItem = (id) => FARMER_ITEMS.has(id);

// ---------- crops the Farmer replants: block -> [growth state, max, seed item, soil] ----------
const CROPS = {
  "minecraft:wheat": ["growth", 7, "minecraft:wheat_seeds", "minecraft:farmland"],
  "minecraft:carrots": ["growth", 7, "minecraft:carrot", "minecraft:farmland"],
  "minecraft:potatoes": ["growth", 7, "minecraft:potato", "minecraft:farmland"],
  "minecraft:beetroot": ["growth", 7, "minecraft:beetroot_seeds", "minecraft:farmland"],
  "minecraft:nether_wart": ["age", 3, "minecraft:nether_wart", "minecraft:soul_sand"],
};

// ---------- helpers ----------
/** Map of tierId -> slot (inventory index, "Chest" or "Offhand") for every carried backpack with its ability on. */
function activeAbilities(player) {
  const active = new Map();
  if (!getSettings(player).abilities) return active;
  const container = player.getComponent("minecraft:inventory")?.container;
  if (!container) return active;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (!s) continue;
    const tier = getTierByItemId(s.typeId);
    if (tier?.ability && !active.has(tier.id) && s.getDynamicProperty(DYNAMIC_PROPS.ABILITY_OFF) !== true) {
      active.set(tier.id, i);
    }
  }
  for (const slot of EQUIP_SLOTS) {
    const s = readSlot(player, slot); // worn on the back, or in the off-hand
    const tier = s && getTierByItemId(s.typeId);
    if (tier?.ability && !active.has(tier.id) && s.getDynamicProperty(DYNAMIC_PROPS.ABILITY_OFF) !== true) {
      active.set(tier.id, slot);
    }
  }
  return active;
}

/** Adds an effect unless the player already has an equal/stronger one. */
function effect(player, id, duration, amplifier = 0) {
  try {
    const existing = player.getEffect(id);
    if (existing && (existing.amplifier > amplifier || existing.duration > duration)) return;
    player.addEffect(id, duration, { amplifier, showParticles: false });
  } catch {}
}

function sessionFor(player, active, tierId) {
  const slot = active.get(tierId);
  if (slot === undefined) return null;
  return openBackpackAt(player, slot, { refresh: false });
}

const FACING = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"];
const lastSafe = new Map(); // playerId -> {location, dimension}
const voidCooldown = new Map(); // playerId -> tick
const lastMobCount = new Map();
const firstSeen = new Map(); // entity id -> tick (magnet pickup delay)

const loggedErrors = new Set();
const lastActive = new Map(); // playerId -> Set of tier ids active last tick
const lastNotified = new Map(); // `${playerId}:${tierId}` -> tick
const secondWindAt = new Map(); // playerId -> tick

/** Tells the player when a backpack ability switches on, so it's obvious it's working. */
function announce(player, active) {
  const before = lastActive.get(player.id) ?? new Set();
  const now = new Set(active.keys());
  lastActive.set(player.id, now);
  if (!getSettings(player).notify) return;
  for (const tierId of now) {
    if (before.has(tierId)) continue;
    const key = `${player.id}:${tierId}`;
    if (tick - (lastNotified.get(key) ?? -Infinity) < 1200) continue; // max once a minute per backpack
    lastNotified.set(key, tick);
    const slot = active.get(tierId);
    const tier = getTierByItemId(readSlot(player, slot)?.typeId ?? "");
    if (!tier?.ability) continue;
    player.sendMessage(`§9[Ability] ${tierDisplayName(tier)}§9: §f${tier.ability.name} §aON§7 - ${tier.ability.desc}`);
    abilityFlair(player, "toggle");
  }
}

/** Every backpack the player carries (worn first), for overflow pickup. */
function carriedBackpackSlots(player) {
  const slots = [];
  for (const slot of EQUIP_SLOTS) {
    const s = readSlot(player, slot);
    if (s && getTierByItemId(s.typeId)) slots.push(slot);
  }
  const container = player.getComponent("minecraft:inventory").container;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s && getTierByItemId(s.typeId)) slots.push(i);
  }
  return slots;
}

function inventoryFull(container) {
  for (let i = 0; i < container.size; i++) if (!container.getItem(i)) return false;
  return true;
}

/**
 * Overflow pickup (every backpack): when your inventory is full, items you
 * walk over go into a backpack you're carrying instead of staying on the ground.
 */
function overflowPickup(player) {
  const container = player.getComponent("minecraft:inventory").container;
  if (!inventoryFull(container)) return;
  const items = player.dimension.getEntities({ location: player.location, maxDistance: 2.5, type: "minecraft:item" });
  if (items.length === 0) return;
  const slots = carriedBackpackSlots(player);
  if (slots.length === 0) return;
  for (const e of items) {
    if (!firstSeen.has(e.id)) firstSeen.set(e.id, tick);
    if (tick - firstSeen.get(e.id) < 20) continue; // give the game the first chance to pick it up
    const stack = e.getComponent("minecraft:item")?.itemStack;
    if (!stack) continue;
    for (const slot of slots) {
      const owner = readSlot(player, slot)?.getDynamicProperty(DYNAMIC_PROPS.OWNER_ID);
      if (typeof owner === "string" && owner !== player.id) continue;
      const session = openBackpackAt(player, slot, { refresh: false });
      if (session && storeWholeStack(session, stack)) {
        e.remove();
        abilityFlair(player, "stash");
        if (getSettings(player).hud) {
          try {
            player.onScreenDisplay.setActionBar(`§8+${stack.amount} into your ${tierDisplayName(session.tier)} §8(inventory full)`);
          } catch {}
        }
        break;
      }
    }
  }
}

// ---------- the loop ----------
system.runInterval(() => {
  tick += INTERVAL;
  for (const player of world.getPlayers()) {
    try {
      tickPlayer(player);
    } catch (e) {
      // Log every distinct error once so problems show up in the content log.
      const msg = `${e}`;
      if (!loggedErrors.has(msg)) {
        loggedErrors.add(msg);
        console.warn(`[RyzenBackpacks] ability error: ${msg}\n${e?.stack ?? ""}`);
      }
    }
  }
  if (tick % 600 === 0) {
    for (const [id, t] of firstSeen) if (tick - t > 600) firstSeen.delete(id);
  }
}, INTERVAL);

function tickPlayer(player) {
  if (getSettings(player).overflow) overflowPickup(player);
  const active = activeAbilities(player);
  announce(player, active);
  if (active.size === 0) return;
  const hud = [];
  const slow = tick % 40 === 0; // every 2s

  // Miner / Farmer: auto-stash matching items from anywhere in the inventory
  // EXCEPT the slot you're holding. (Bedrock puts picked-up items in the hotbar
  // first, so v3.0.0's main-inventory-only stash almost never triggered.)
  if (tick % 20 === 0) {
    for (const [tierId, filter] of [["miner", isMinerItem], ["farmer", isFarmerItem]]) {
      if (!active.has(tierId)) continue;
      const session = sessionFor(player, active, tierId);
      if (!session) continue;
      const r = depositAll(session, { filter, includeHotbar: true, skipSlots: [player.selectedSlotIndex] });
      if (r.moved > 0) {
        abilityFlair(player, "stash");
        hud.push(`§8+${r.moved} stashed`);
      }
    }
  }
  if (slow && active.has("miner")) effect(player, "haste", 100);
  if (active.has("redstone") && player.isSprinting) effect(player, "speed", 60);

  // ---- main-tier abilities ----
  const health = player.getComponent("minecraft:health");
  const hp = health ? health.currentValue / health.effectiveMax : 1;
  if (active.has("leather") && !player.isOnGround && player.getVelocity().y < -0.7) {
    effect(player, "slow_falling", 30); // Soft Landing
    if (tick % 20 === 0) abilityFlair(player, "petals", player.location);
  }
  if (active.has("copper") && player.isSprinting) effect(player, "jump_boost", 60); // Spring Step
  if (active.has("iron") && hp < 0.5) effect(player, "resistance", 60); // Ironclad
  if (active.has("gold") && hp <= 0.3 && hp > 0) {
    const ready = tick - (secondWindAt.get(player.id) ?? -Infinity) >= 900;
    if (ready) {
      secondWindAt.set(player.id, tick);
      effect(player, "regeneration", 100, 1); // Second Wind
      abilityFlair(player, "secondwind");
      player.sendMessage("§eSecond Wind! §7Your Gold Backpack is healing you. §8(45s cooldown)");
    }
  }
  if (slow && active.has("diamond")) effect(player, "resistance", 100); // Diamond Skin
  if (active.has("netherite")) {
    if (slow) effect(player, "resistance", 100);
    if (player.getComponent("minecraft:onfire")) effect(player, "fire_resistance", 100);
  }

  // Quiver: keep a stack of arrows in the inventory while holding a bow/crossbow.
  if (active.has("quiver")) {
    const container = player.getComponent("minecraft:inventory").container;
    const held = container.getItem(player.selectedSlotIndex)?.typeId;
    if (held === "minecraft:bow" || held === "minecraft:crossbow") {
      let arrows = 0;
      let empty = -1;
      for (let i = 0; i < container.size; i++) {
        const st = container.getItem(i);
        if (!st) {
          if (empty < 0 && i >= 9) empty = i;
        } else if (/arrow$/.test(st.typeId)) arrows += st.amount;
      }
      if (arrows === 0 && empty >= 0) {
        const session = sessionFor(player, active, "quiver");
        const n = session && (refillSlot(session, empty, "minecraft:arrow") || refillSlot(session, empty, "minecraft:spectral_arrow"));
        if (n) {
          abilityFlair(player, "refill");
          hud.push(`§6Quiver: +${n} arrows`);
        }
      }
    }
  }

  // Explorer: HUD + night vision underground or at night.
  if (active.has("explorer")) {
    const { x, y, z } = player.location;
    const yaw = player.getRotation().y;
    const facing = FACING[Math.round((((yaw % 360) + 360) % 360) / 45) % 8];
    hud.unshift(`§2${Math.floor(x)} ${Math.floor(y)} ${Math.floor(z)} §7| §f${facing}`);
    const time = world.getTimeOfDay();
    const dark = y < 50 || (time > 13000 && time < 23000) || player.dimension.id !== "minecraft:overworld";
    if (dark && slow) effect(player, "night_vision", 400);
  }

  // Ocean: conduit power in water.
  if (active.has("ocean") && player.isInWater) effect(player, "conduit_power", 100);

  // Nether: fire resistance when burning or in the Nether.
  if (active.has("nether")) {
    const burning = !!player.getComponent("minecraft:onfire");
    if (burning || player.dimension.id === "minecraft:nether") effect(player, "fire_resistance", 100);
  }

  // Cherry: sneak while falling to glide.
  if (active.has("cherry") && player.isSneaking && !player.isOnGround && player.getVelocity().y < -0.25) {
    effect(player, "slow_falling", 30);
    if (tick % 20 === 0) abilityFlair(player, "petals", player.location);
  }

  // Emerald: hero of the village near villagers.
  if (active.has("emerald") && slow) {
    const villagers = player.dimension.getEntities({ location: player.location, maxDistance: 10, type: "minecraft:villager_v2" });
    if (villagers.length > 0) effect(player, "village_hero", 100);
  }

  // Sculk: hostile mob warning.
  if (active.has("sculk") && tick % 20 === 0) {
    const mobs = player.dimension.getEntities({ location: player.location, maxDistance: 16, families: ["monster"] });
    const n = mobs.length;
    if (n > 0) hud.push(`§3Sculk: §c${n} hostile${n === 1 ? "" : "s"} nearby`);
    if (n > (lastMobCount.get(player.id) ?? 0)) abilityFlair(player, "sculk");
    lastMobCount.set(player.id, n);
  }

  // End: void saver.
  if (active.has("end")) {
    const inEnd = player.dimension.id === "minecraft:the_end";
    const safe = lastSafe.get(player.id);
    if (inEnd && player.isOnGround && player.location.y > 0) {
      lastSafe.set(player.id, { ...player.location });
    } else if (inEnd && player.location.y < -10 && safe) {
      const ready = tick - (voidCooldown.get(player.id) ?? -Infinity) >= 1200;
      if (ready) {
        voidCooldown.set(player.id, tick);
        player.teleport(safe, { dimension: player.dimension });
        effect(player, "slow_falling", 100);
        system.run(() => abilityFlair(player, "void"));
        player.sendMessage("§3Your End Backpack pulled you out of the void! §8(60s cooldown)");
      }
    }
  }

  // Magic: magnet.
  if (active.has("magic") && !(player.isSneaking && getSettings(player).magnetSneak)) {
    const near = player.dimension.getEntities({ location: player.location, maxDistance: 7 });
    let pulled = 0;
    for (const e of near) {
      if (e.typeId !== "minecraft:item" && e.typeId !== "minecraft:xp_orb") continue;
      if (!firstSeen.has(e.id)) firstSeen.set(e.id, tick);
      if (tick - firstSeen.get(e.id) < 30) continue; // let freshly-dropped items fall first
      try {
        e.teleport(player.location);
        pulled++;
      } catch {}
    }
    if (pulled > 0 && tick % 20 === 0) abilityFlair(player, "magnet");
  }

  if (hud.length > 0 && getSettings(player).hud) {
    try {
      player.onScreenDisplay.setActionBar(hud.join("  §8|  "));
    } catch {}
  }
}

// ---------- event-driven abilities ----------

// Builder: refill the hand when a placed block stack runs out.
world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
  const typeId = block.typeId;
  system.run(() => {
    try {
      const container = player.getComponent("minecraft:inventory").container;
      const slot = player.selectedSlotIndex;
      if (container.getItem(slot)) return;
      const active = activeAbilities(player);
      const session = sessionFor(player, active, "builder");
      if (session && refillSlot(session, slot, typeId) > 0) abilityFlair(player, "refill");
    } catch {}
  });
});

// Farmer: replant fully-grown crops.
world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation, dimension }) => {
  const crop = CROPS[brokenBlockPermutation.type.id];
  if (!crop) return;
  const [state, max, seed, soil] = crop;
  if (brokenBlockPermutation.getState(state) !== max) return;
  const location = { ...block.location };

  system.runTimeout(() => {
    try {
      const active = activeAbilities(player);
      if (!active.has("farmer")) return;
      const here = dimension.getBlock(location);
      const below = dimension.getBlock({ x: location.x, y: location.y - 1, z: location.z });
      if (!here?.isAir || below?.typeId !== soil) return;
      if (!takeSeed(player, active, seed)) return;
      here.setPermutation(BlockPermutation.resolve(brokenBlockPermutation.type.id));
      abilityFlair(player, "replant", { x: location.x + 0.5, y: location.y + 0.3, z: location.z + 0.5 });
    } catch {}
  }, 2);
});

/** Uses one seed from the player's inventory, else from the Farmer backpack. */
function takeSeed(player, active, seed) {
  const container = player.getComponent("minecraft:inventory").container;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s && s.typeId === seed && !s.nameTag) {
      if (s.amount > 1) {
        s.amount -= 1;
        container.setItem(i, s);
      } else container.setItem(i, undefined);
      return true;
    }
  }
  const session = sessionFor(player, active, "farmer");
  return !!session && consumeOne(session, seed);
}

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  lastSafe.delete(playerId);
  voidCooldown.delete(playerId);
  lastMobCount.delete(playerId);
  lastActive.delete(playerId);
  secondWindAt.delete(playerId);
  forgetPlayer(playerId);
});

export { activeAbilities };
