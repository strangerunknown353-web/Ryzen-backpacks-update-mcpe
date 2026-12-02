import { system } from "@minecraft/server";

/**
 * form.show() with a retry when the player is "busy" (chat or another
 * screen still closing) — without this, the menu sometimes silently
 * fails to appear when the backpack is used right after closing chat.
 */
export async function showForm(player, form, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const response = await form.show(player);
    if (response.cancelationReason !== "UserBusy") return response;
    await new Promise((resolve) => system.runTimeout(resolve, 5));
  }
  return { canceled: true, cancelationReason: "UserBusy" };
}
