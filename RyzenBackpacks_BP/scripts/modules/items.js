import { world, system, WeatherType } from "@minecraft/server";
import { playSound, burst } from "./effects.js";
import { getSettings } from "./settings.js";

/*
 * Sleeping Roll: use it at night to rest anywhere and skip to morning.
 * Respects the playersSleepingPercentage game rule in multiplayer: everyone
 * who's resting on a roll (or in a bed) counts towards it.
 */
export const SLEEPING_ROLL = "ryzenbackpacks:sleeping_roll";
const REST_TICKS = 100; // how long one "rest" counts towards the vote
const resting = new Map(); // playerId -> tick they lay down

const isNight = () => {
  const t = world.getTimeOfDay();
  return t >= 12542 && t <= 23459;
};

world.afterEvents.itemUse.subscribe(({ source: player, itemStack }) => {
  if (itemStack?.typeId !== SLEEPING_ROLL) return;
  system.run(() => rest(player));
});

function rest(player) {
  const bar = (m) => {
    try {
      player.onScreenDisplay.setActionBar(m);
    } catch {}
  };
  if (player.dimension.id !== "minecraft:overworld") return bar("§cYou can't rest here.");
  if (!isNight()) return bar("§eYou can only rest at night.");
  const monsters = player.dimension.getEntities({ location: player.location, maxDistance: 8, families: ["monster"] });
  if (monsters.length > 0) return bar("§cYou may not rest now; there are monsters nearby.");

  resting.set(player.id, system.currentTick);
  playSound(player, "random.fizz", 0.5, 0.3);
  playSound(player, "armor.equip_leather", 0.6);
  try {
    player.camera.fade({
      fadeColor: { red: 0, green: 0, blue: 0.05 },
      fadeTime: { fadeInTime: 0.8, holdTime: 1.5, fadeOutTime: 1.2 },
    });
  } catch {}
  try {
    player.addEffect("slowness", 60, { amplifier: 4, showParticles: false });
  } catch {}
  if (getSettings(player).particles) {
    burst(player.dimension, { ...player.location, y: player.location.y + 0.3 }, "minecraft:note_particle", 3, 0.4);
  }

  const players = world.getPlayers().filter((p) => p.dimension.id === "minecraft:overworld");
  const now = system.currentTick;
  const count = players.filter((p) => now - (resting.get(p.id) ?? -Infinity) <= REST_TICKS || p.isSleeping).length;
  let pct = 100;
  try {
    pct = world.gameRules.playersSleepingPercentage ?? 100;
  } catch {}
  const needed = Math.max(1, Math.ceil((players.length * pct) / 100));

  if (count < needed) {
    world.sendMessage(`§7${player.name} is resting on a sleeping roll (${count}/${needed}).`);
    return;
  }
  system.runTimeout(() => {
    if (!isNight()) return;
    world.setTimeOfDay(0);
    try {
      world.getDimension("overworld").setWeather(WeatherType.Clear);
    } catch {}
    resting.clear();
    for (const p of world.getPlayers()) playSound(p, "random.levelup", 0.6, 0.4);
    world.sendMessage("§eThe night passes peacefully...");
  }, 40);
}

world.afterEvents.playerLeave.subscribe(({ playerId }) => resting.delete(playerId));
