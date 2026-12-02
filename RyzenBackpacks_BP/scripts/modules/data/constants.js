export const NAMESPACE = "ryzenbackpacks";
export const ADDON_VERSION = "3.0.0";

/** ItemStack dynamic property keys. */
export const DYNAMIC_PROPS = {
  /** JSON array of serialized slots (null = empty). Unchanged since v2 so old backpacks keep their items. */
  CONTENTS: "rb_contents",
  /** Permanent unique id, assigned the first time a backpack is opened. Used to find the backpack again
   *  after the async menu, no matter which slot it moved to. */
  ID: "rb_id",
  /** true when the player switched this backpack's ability off. */
  ABILITY_OFF: "rb_ability_off",
  /** Set when locked with a Backpack Lock: owner's player id + name. */
  OWNER_ID: "rb_owner_id",
  OWNER_NAME: "rb_owner_name",
};

/** Player dynamic property keys. */
export const PLAYER_PROPS = {
  /** Shared Ender Backpack storage (JSON array, same format as CONTENTS). */
  ENDER: "rb_ender_contents",
};

/** Item tag every backpack carries (see items/*.json). */
export const BACKPACK_TAG = "ryzenbackpacks:backpack";
