/**
 * Visual + audio flair: per-tier open sounds, particle bursts, and the
 * sounds/particles abilities use. Everything is vanilla (no custom assets)
 * and wrapped so a missing id on some game version never breaks gameplay.
 */

const OPEN_SOUND = {
  leather: "armor.equip_leather", copper: "armor.equip_chain", iron: "armor.equip_iron",
  gold: "armor.equip_gold", diamond: "armor.equip_diamond", netherite: "armor.equip_netherite",
  end: "random.enderchestopen", magic: "block.enchanting_table.use", ender: "random.enderchestopen",
  farmer: "dig.grass", miner: "armor.equip_chain", builder: "dig.stone", explorer: "item.book.page_turn",
  ocean: "bucket.fill_water", nether: "fire.ignite", sculk: "mob.warden.heartbeat", cherry: "place.cherry_leaves",
  redstone: "random.click", emerald: "random.orb",
};

const TIER_PARTICLE = {
  magic: "minecraft:enchanting_table_particle", end: "minecraft:basic_portal_particle",
  ender: "minecraft:basic_portal_particle", nether: "minecraft:basic_flame_particle",
  ocean: "minecraft:water_splash_particle", farmer: "minecraft:crop_growth_emitter",
  emerald: "minecraft:villager_happy", cherry: "minecraft:cherry_leaves_particle",
  redstone: "minecraft:redstone_wire_dust_particle", sculk: "minecraft:sculk_soul_particle",
  netherite: "minecraft:lava_particle", diamond: "minecraft:villager_happy",
};

import { getSettings } from "./settings.js";

export function playSound(player, id, pitch = 1, volume = 0.8) {
  if (!getSettings(player).sounds) return;
  try {
    player.playSound(id, { pitch, volume });
  } catch {}
}

/** Particle burst around a location (count copies with small random offsets). */
export function burst(dimension, location, particleId, count = 6, spread = 0.5) {
  for (let i = 0; i < count; i++) {
    try {
      dimension.spawnParticle(particleId, {
        x: location.x + (Math.random() - 0.5) * spread * 2,
        y: location.y + Math.random() * spread * 2,
        z: location.z + (Math.random() - 0.5) * spread * 2,
      });
    } catch {
      return; // unknown particle on this version - give up quietly
    }
  }
}

const fx = (player) => getSettings(player).particles;

const chestHeight = (p) => ({ x: p.location.x, y: p.location.y + 1.0, z: p.location.z });

export function openFlair(player, tier) {
  playSound(player, OPEN_SOUND[tier.id] ?? "armor.equip_leather", 1.0);
  playSound(player, "random.chestopen", 1.3, 0.4);
  const particle = TIER_PARTICLE[tier.id];
  if (particle && fx(player)) burst(player.dimension, chestHeight(player), particle, 8, 0.6);
}

export function upgradeFlair(player) {
  playSound(player, "random.levelup", 1.2);
  playSound(player, "random.anvil_use", 1.4, 0.5);
  if (!fx(player)) return;
  burst(player.dimension, chestHeight(player), "minecraft:totem_particle", 20, 0.8);
  burst(player.dimension, chestHeight(player), "minecraft:villager_happy", 10, 0.8);
}

export function abilityFlair(player, kind, location = chestHeight(player)) {
  const d = fx(player) ? player.dimension : { spawnParticle() {} };
  switch (kind) {
    case "stash":
      playSound(player, "random.pop", 1.6, 0.25);
      break;
    case "refill":
      playSound(player, "random.pop", 0.9, 0.5);
      break;
    case "replant":
      burst(d, location, "minecraft:crop_growth_emitter", 1, 0.2);
      playSound(player, "item.bone_meal.use", 1.2, 0.4);
      break;
    case "magnet":
      burst(d, location, "minecraft:endrod", 2, 0.3);
      break;
    case "petals":
      burst(d, location, "minecraft:cherry_leaves_particle", 4, 0.6);
      break;
    case "secondwind":
      playSound(player, "random.totem", 1.4, 0.5);
      burst(d, location, "minecraft:heart_particle", 6, 0.6);
      break;
    case "void":
      playSound(player, "mob.endermen.portal", 1.0, 1.0);
      burst(d, location, "minecraft:basic_portal_particle", 30, 1.0);
      break;
    case "sculk":
      playSound(player, "power.on.sculk_sensor", 1.0, 0.7);
      break;
    case "toggle":
      playSound(player, "random.click", 1.4, 0.6);
      break;
  }
}
