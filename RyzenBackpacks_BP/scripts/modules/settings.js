/**
 * Per-player settings, saved on the player (so they follow them between
 * sessions on the same world).
 */
const KEY = "rb_settings";

export const SETTING_DEFS = [
  { key: "sounds", label: "Backpack sounds", def: true },
  { key: "particles", label: "Particle effects", def: true },
  { key: "hud", label: "On-screen ability info (coords, mob warnings, stash count)", def: true },
  { key: "abilities", label: "Backpack abilities (master switch)", def: true },
  { key: "overflow", label: "Overflow pickup: items go into your backpack when your inventory is full", def: true },
  { key: "notify", label: "Tell me in chat when a backpack ability turns on", def: true },
  { key: "magnetSneak", label: "Sneaking pauses the Magic Backpack magnet", def: true },
];

const cache = new Map();

export function getSettings(player) {
  let s = cache.get(player.id);
  if (!s) {
    s = Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d.def]));
    try {
      const raw = player.getDynamicProperty(KEY);
      if (typeof raw === "string") Object.assign(s, JSON.parse(raw));
    } catch {}
    cache.set(player.id, s);
  }
  return s;
}

export function saveSettings(player, values) {
  const s = { ...getSettings(player), ...values };
  cache.set(player.id, s);
  try {
    player.setDynamicProperty(KEY, JSON.stringify(s));
  } catch {}
}

export function forgetPlayer(playerId) {
  cache.delete(playerId);
}
