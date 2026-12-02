#include "u6_world_interact_bridge.h"
#include "u6_objstatus.h"

#include <stdio.h>
#include <string.h>

static int fail(const char *msg) {
  fprintf(stderr, "%s\n", msg);
  return 1;
}

int main(void) {
  U6WorldInteractInput in;
  U6WorldInteractResult out;

  memset(&in, 0, sizeof(in));
  {
    uint8_t frame;
    in.enforce_range = 1;
    in.actor_x = 310; in.actor_y = 360; in.actor_z = 0;
    in.anchor_x = 311; in.anchor_y = 360; in.anchor_z = 0;
    if (u6_world_door_set(0x129, 7, 1, &in, &frame) || frame != 3) return fail("closed door should open");
    if (u6_world_door_set(0x129, frame, 1, &in, &frame) || frame != 3) return fail("opening twice must not close door");
    if (u6_world_door_set(0x129, frame, 0, &in, &frame) || frame != 7) return fail("open door should close");
    if (u6_world_door_set(0x129, 8, 1, &in, &frame) != U6_WORLD_INTERACT_ERR_LOCKED || frame != 8) return fail("locked door must stay locked");
    if (u6_world_door_set(0x12c, 12, 1, &in, &frame) != U6_WORLD_INTERACT_ERR_LOCKED) return fail("magic lock must remain locked");
    if (u6_world_door_set(0x14e, 2, 1, &in, &frame) || frame != 3) return fail("secret door should open");
    if (u6_world_door_set(0x14e, 3, 0, &in, &frame) || frame != 2) return fail("secret door should close");
    if (u6_world_door_set(0x12d, 3, 1, &in, &frame) != U6_WORLD_INTERACT_ERR_NOT_DOOR) return fail("decorative frame is not a door");
    in.actor_x = 300;
    if (u6_world_door_set(0x129, 7, 1, &in, &frame) != U6_WORLD_INTERACT_ERR_RANGE) return fail("distant door must reject use");
    in.actor_x = 310; in.actor_z = 1;
    if (u6_world_door_set(0x129, 7, 1, &in, &frame) != U6_WORLD_INTERACT_ERR_RANGE) return fail("door on another floor must reject use");
    memset(&in, 0, sizeof(in));
  }
  in.verb = U6_WORLD_INTERACT_TAKE;
  in.status = u6_obj_status_to_locxyz(0);
  in.holder_kind = 0;
  in.owner_matches_actor = 1;
  in.has_container = 0;
  in.chain_accessible = 1;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) {
    return fail("take should succeed");
  }
  if (!u6_obj_status_is_inventory(out.status) || out.holder_kind != 2) {
    return fail("take output mismatch");
  }

  in.verb = U6_WORLD_INTERACT_EQUIP;
  in.status = out.status;
  in.holder_kind = out.holder_kind;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) {
    return fail("equip should succeed");
  }
  if (!u6_obj_status_is_equip(out.status) || out.holder_kind != 2) {
    return fail("equip output mismatch");
  }

  in.verb = U6_WORLD_INTERACT_PUT;
  in.status = out.status;
  in.holder_kind = out.holder_kind;
  in.has_container = 1;
  in.container_cycle = 0;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) {
    return fail("put should succeed");
  }
  if (!u6_obj_status_is_contained(out.status) || out.holder_kind != 1) {
    return fail("put output mismatch");
  }

  in.verb = U6_WORLD_INTERACT_DROP;
  in.status = out.status;
  in.holder_kind = out.holder_kind;
  in.owner_matches_actor = 1;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_ERR_BLOCKED) {
    return fail("drop should be blocked from contained/object holder");
  }

  in.verb = U6_WORLD_INTERACT_TAKE;
  in.status = u6_obj_status_to_contained(0);
  in.holder_kind = 1;
  in.chain_accessible = 0;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_ERR_CONTAINER) {
    return fail("take from contained should fail when chain inaccessible");
  }
  in.chain_accessible = 1;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) {
    return fail("take from contained should succeed");
  }
  if (!u6_obj_status_is_inventory(out.status) || out.holder_kind != 2) {
    return fail("take contained output mismatch");
  }

  in.verb = U6_WORLD_INTERACT_PUT;
  in.status = out.status;
  in.holder_kind = out.holder_kind;
  in.owner_matches_actor = 1;
  in.has_container = 1;
  in.chain_accessible = 1;
  in.container_cycle = 1;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_ERR_CONTAINER_CYCLE) {
    return fail("put should fail for container cycle");
  }
  in.container_cycle = 0;

  in.verb = U6_WORLD_INTERACT_DROP;
  in.status = out.status;
  in.holder_kind = out.holder_kind;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) {
    return fail("drop from inventory should succeed");
  }
  if (!u6_obj_status_is_locxyz(out.status) || out.holder_kind != 0) {
    return fail("drop output mismatch");
  }

  memset(&in, 0, sizeof(in));
  in.verb = U6_WORLD_INTERACT_TAKE;
  in.chain_accessible = 1;
  in.enforce_range = 1;
  in.actor_x = 10; in.actor_y = 10;
  in.anchor_x = 11; in.anchor_y = 11;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_OK) return fail("diagonal adjacent target should be reachable");
  in.anchor_x = 12;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_ERR_RANGE) return fail("distant target should be rejected");
  in.anchor_x = 10; in.anchor_z = 1;
  if (u6_world_interact_apply(&in, &out) != U6_WORLD_INTERACT_ERR_RANGE) return fail("different floor should be rejected");
  {
    U6WorldUseInput use;
    U6WorldUseResult r;
    memset(&in, 0, sizeof(in));
    memset(&use, 0, sizeof(use));
    in.enforce_range = 1;
    in.actor_x = 100; in.actor_y = 100;
    in.anchor_x = 101; in.anchor_y = 100;
    use.on_map = 1;
#define USE_EXPECT(t, f, code_, frame_, msg_, why) do { \
      use.type = (t); use.frame = (f); u6_world_use(&use, &in, &r); \
      if (r.code != (code_) || r.frame != (frame_) || r.message != (msg_)) return fail(why); \
    } while (0)
    /* Doors toggle like the original Use, without keys. */
    USE_EXPECT(0x129, 1, U6_WORLD_INTERACT_OK, 5, U6_WORLD_USE_MSG_CLOSED, "open door closes");
    USE_EXPECT(0x12a, 6, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_OPENED, "closed door opens");
    USE_EXPECT(0x12b, 9, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_LOCKED, "locked door stays locked");
    USE_EXPECT(0x12c, 13, U6_WORLD_INTERACT_OK, 13, U6_WORLD_USE_MSG_MAGIC_LOCKED, "magic lock stays");
    /* Secret doors toggle bit 0 silently. */
    USE_EXPECT(0x14e, 2, U6_WORLD_INTERACT_OK, 3, U6_WORLD_USE_MSG_NONE, "secret door opens");
    USE_EXPECT(0x14e, 3, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_NONE, "secret door closes");
    /* Chests: frame 0 open, 1 closed, 2/3 locked. */
    USE_EXPECT(0x062, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_CLOSED, "chest closes");
    USE_EXPECT(0x062, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_OPENED, "chest opens");
    USE_EXPECT(0x062, 2, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_NO_EFFECT, "locked chest");
    USE_EXPECT(0x062, 3, U6_WORLD_INTERACT_OK, 3, U6_WORLD_USE_MSG_NO_EFFECT, "magic locked chest");
#define SEARCH_EXPECT(search_, spill_, why) do { \
      if (r.search != (search_) || r.spill != (spill_)) return fail(why); \
    } while (0)
    /* Opening a chest searches it (C_27A1_09A1) and spills the contents. */
    USE_EXPECT(0x062, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_OPENED, "chest opens");
    SEARCH_EXPECT(1, 1, "opened chest spills");
    USE_EXPECT(0x062, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_CLOSED, "chest closes");
    SEARCH_EXPECT(0, 0, "closing a chest does not search");
    USE_EXPECT(0x062, 2, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_NO_EFFECT, "locked chest");
    SEARCH_EXPECT(0, 0, "locked chest does not search");
    /* Food (C_27A1_5F43): "You eat the food." and one is used up; the frame stays. */
    USE_EXPECT(0x081, 0, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_EAT, "meat is eaten");
    if (!r.consume || r.search) return fail("eating uses one up and does not search");
    USE_EXPECT(0x109, 3, U6_WORLD_INTERACT_OK, 3, U6_WORLD_USE_MSG_EAT, "food frame is kept");
    USE_EXPECT(0x086, 0, U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED, 0, U6_WORLD_USE_MSG_NONE, "0x086 is not food");
    use.on_map = 0;
    USE_EXPECT(0x0b4, 0, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_EAT, "carried food is eaten");
    use.on_map = 1;
    USE_EXPECT(0x062, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_CLOSED, "chest closes");
    if (r.consume) return fail("only food is used up");
    /* Barrels and crates: frame 1 opens silently, anything else is "Not usable"; both search. */
    USE_EXPECT(0x0ba, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_NONE, "barrel opens");
    SEARCH_EXPECT(1, 1, "opened barrel spills");
    USE_EXPECT(0x0c0, 0, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_NOT_USABLE, "open crate");
    SEARCH_EXPECT(1, 1, "open crate still searches");
    USE_EXPECT(0x0c0, 2, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_NOT_USABLE, "crate frame 2");
    SEARCH_EXPECT(1, 0, "nonzero frame searches without spilling (C_27A1_08D3)");
    /* A trapped open springs the trap (C_27A1_28A3) in place of "opened!" and still opens. */
    use.has_trap = 1;
    USE_EXPECT(0x062, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_TRAP, "trapped chest");
    SEARCH_EXPECT(1, 1, "a trapped chest is searched after the trap");
    USE_EXPECT(0x12c, 6, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_TRAP, "trapped door");
    USE_EXPECT(0x062, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_CLOSED, "closing a trapped chest is safe");
    USE_EXPECT(0x12c, 2, U6_WORLD_INTERACT_OK, 6, U6_WORLD_USE_MSG_CLOSED, "closing a trapped door is safe");
    use.has_trap = 0;
    /* Light sources toggle bit 0 and keep bit 1. */
    USE_EXPECT(0x0a4, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_LIT, "fireplace lights");
    USE_EXPECT(0x0a4, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_DOUSED, "fireplace douses");
    USE_EXPECT(0x07a, 3, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_DOUSED, "candle keeps bit 1");
    USE_EXPECT(0x091, 2, U6_WORLD_INTERACT_OK, 3, U6_WORLD_USE_MSG_LIT, "candelabra lights");
    USE_EXPECT(0x0fd, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_LIT, "campfire lights");
    USE_EXPECT(0x0ce, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_LIT, "brazier lights");
    USE_EXPECT(0x0ce, 2, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_NOT_USABLE, "brazier bit 2 not usable");
    /* Not yet ported handlers are reported, never guessed. */
    USE_EXPECT(0x12d, 0, U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED, 0, U6_WORLD_USE_MSG_NONE, "doorframe unsupported");
    /* Something on the door: "Not now!"; ignorable tiles and doors do not block. */
    use.has_top = 1; use.top_type = 0x03a;
    USE_EXPECT(0x129, 6, U6_WORLD_INTERACT_ERR_BLOCKED, 6, U6_WORLD_USE_MSG_NOT_NOW, "item on door blocks");
    use.top_ignorable = 1;
    USE_EXPECT(0x129, 6, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_OPENED, "ignorable tile does not block");
    use.top_ignorable = 0; use.top_type = 0x129;
    USE_EXPECT(0x129, 6, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_OPENED, "door on top does not block");
    USE_EXPECT(0x14e, 2, U6_WORLD_INTERACT_ERR_BLOCKED, 2, U6_WORLD_USE_MSG_NOT_NOW, "secret door needs itself on top");
    use.has_top = 0;
    /* Range applies to map objects only. */
    in.anchor_x = 102;
    USE_EXPECT(0x0a4, 0, U6_WORLD_INTERACT_ERR_RANGE, 0, U6_WORLD_USE_MSG_OUT_OF_RANGE, "distant fireplace");
    in.anchor_x = 101; in.anchor_z = 1;
    USE_EXPECT(0x129, 6, U6_WORLD_INTERACT_ERR_RANGE, 6, U6_WORLD_USE_MSG_OUT_OF_RANGE, "door on another floor");
    use.on_map = 0;
    USE_EXPECT(0x07a, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_LIT, "carried candle ignores map range");
    USE_EXPECT(0x062, 1, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_NOT_USABLE, "carried chest not usable");
    USE_EXPECT(0x0ba, 1, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_NONE, "carried barrel opens");
    SEARCH_EXPECT(0, 0, "carried barrel is not searched");
#undef SEARCH_EXPECT
#undef USE_EXPECT
  }
  {
    U6WorldUseKeyInput key;
    U6WorldUseKeyResult r;
    memset(&in, 0, sizeof(in));
    memset(&key, 0, sizeof(key));
    in.enforce_range = 1;
    in.actor_x = 100; in.actor_y = 100;
    in.anchor_x = 101; in.anchor_y = 101;
    key.target_on_map = 1;
    key.dex = 20; key.roll = 30; /* (45 - 20) / 2 = 12: rolls under 12 break a pick */
#define KEY_EXPECT(tool, tq, t, f, q, code_, frame_, msg_, nl_, why) do { \
      key.tool_type = (tool); key.tool_quality = (tq); key.target_type = (t); key.target_frame = (f); key.target_quality = (q); \
      u6_world_use_key(&key, &in, &r); \
      if (r.code != (code_) || r.frame != (frame_) || r.message != (msg_) || r.newline != (nl_)) return fail(why); \
    } while (0)
    /* C_27A1_2A44(obj, 1, 0, 0): a matching key toggles a closed door's lock. */
    KEY_EXPECT(0x040, 7, 0x129, 5, 7, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_LOCK_DONE, 1, "key locks a closed door");
    KEY_EXPECT(0x040, 7, 0x12a, 10, 7, U6_WORLD_INTERACT_OK, 6, U6_WORLD_USE_MSG_UNLOCKED, 1, "key unlocks a locked door");
    KEY_EXPECT(0x040, 7, 0x12b, 1, 7, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_CANT_LOCK_OPEN, 1, "an open door cannot be locked");
    KEY_EXPECT(0x040, 7, 0x12c, 13, 7, U6_WORLD_INTERACT_OK, 13, U6_WORLD_USE_MSG_MAGIC_LOCKED, 1, "keys do not open magic locks");
    KEY_EXPECT(0x040, 6, 0x129, 9, 7, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_NO_EFFECT, 1, "wrong key");
    KEY_EXPECT(0x040, 0, 0x129, 9, 0, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_NO_EFFECT, 1, "a quality-0 key fits nothing");
    /* C_27A1_2BBC(obj, 1, 0, 0) for chests. */
    KEY_EXPECT(0x040, 3, 0x062, 1, 3, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_LOCK_DONE, 1, "key locks a chest");
    KEY_EXPECT(0x040, 3, 0x062, 2, 3, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1, "key unlocks a chest");
    KEY_EXPECT(0x040, 3, 0x062, 0, 3, U6_WORLD_INTERACT_OK, 0, U6_WORLD_USE_MSG_NO_EFFECT, 1, "open chest");
    KEY_EXPECT(0x040, 3, 0x062, 3, 3, U6_WORLD_INTERACT_OK, 3, U6_WORLD_USE_MSG_NO_EFFECT, 1, "magically locked chest");
    /* Lock picks open quality-0 locks only, unless they break. */
    KEY_EXPECT(0x03f, 0, 0x129, 9, 0, U6_WORLD_INTERACT_OK, 5, U6_WORLD_USE_MSG_UNLOCKED, 1, "pick unlocks a plain lock");
    if (r.tool_broke) return fail("a roll of 30 keeps the pick");
    KEY_EXPECT(0x03f, 0, 0x129, 9, 4, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_NO_EFFECT, 1, "picks cannot open keyed locks");
    key.roll = 11;
    KEY_EXPECT(0x03f, 0, 0x129, 9, 0, U6_WORLD_INTERACT_OK, 9, U6_WORLD_USE_MSG_KEY_BROKE, 1, "pick breaks");
    if (!r.tool_broke) return fail("broken pick is used up");
    key.roll = 12;
    KEY_EXPECT(0x03f, 0, 0x062, 2, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1, "roll 12 is not under 12");
    key.roll = 1;
    KEY_EXPECT(0x040, 3, 0x062, 2, 3, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1, "keys never break");
    key.dex = 45;
    KEY_EXPECT(0x03f, 0, 0x062, 2, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1, "dexterity 45 never breaks a pick");
    key.dex = 20; key.roll = 11;
    KEY_EXPECT(0x03f, 0, 0x0ba, 1, 0, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_NO_EFFECT, 0, "not lockable: no roll, no blank line");
    if (r.tool_broke) return fail("picks only break on locks");
    /* Range for map targets; carried chests are in reach. */
    in.anchor_x = 102;
    KEY_EXPECT(0x040, 3, 0x062, 2, 3, U6_WORLD_INTERACT_ERR_RANGE, 2, U6_WORLD_USE_MSG_OUT_OF_RANGE, 0, "distant chest");
    key.target_on_map = 0;
    KEY_EXPECT(0x040, 3, 0x062, 2, 3, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1, "carried chest");
    KEY_EXPECT(0x07a, 3, 0x062, 2, 3, U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED, 2, U6_WORLD_USE_MSG_NONE, 0, "not a key");
#undef KEY_EXPECT
  }
  printf("test_u6_world_interact_bridge: ok\n");
  return 0;
}
