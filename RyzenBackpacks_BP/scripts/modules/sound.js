/**
 * Thin wrapper around vanilla sound events — no custom audio files needed.
 * Wrapped defensively: a sound id that doesn't resolve fails silently.
 */
const SOUNDS = {
  open: { id: "armor.equip_leather", pitch: 1.0 },
  close: { id: "armor.equip_leather", pitch: 0.8 },
  itemMoved: { id: "random.pop", pitch: 1.2 },
  sort: { id: "item.book.page_turn", pitch: 1.0 },
  upgrade: { id: "random.levelup", pitch: 1.2 },
  error: { id: "note.bass", pitch: 0.6 },
};

import { getSettings } from "./settings.js";

export function playFeedback(player, key) {
  const sound = SOUNDS[key];
  if (!sound || !getSettings(player).sounds) return;
  try {
    player.playSound(sound.id, { pitch: sound.pitch, volume: 0.8 });
  } catch {}
}
