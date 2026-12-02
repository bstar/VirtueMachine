#include "u6_world_interact_bridge.h"
#include "u6_objstatus.h"

#define U6_HOLDER_NONE 0u
#define U6_HOLDER_OBJECT 1u
#define U6_HOLDER_NPC 2u

static int in_range(const U6WorldInteractInput *in) {
  int64_t dx = (int64_t)in->actor_x - in->anchor_x;
  int64_t dy = (int64_t)in->actor_y - in->anchor_y;
  return !in->enforce_range || (in->actor_z == in->anchor_z && dx >= -1 && dx <= 1 && dy >= -1 && dy <= 1);
}

int u6_world_door_set(uint16_t type, uint8_t frame, uint8_t open,
                      const U6WorldInteractInput *position, uint8_t *out_frame) {
  if (!position || !out_frame) return U6_WORLD_INTERACT_ERR_NOT_DOOR;
  *out_frame = frame;
  if (!in_range(position)) return U6_WORLD_INTERACT_ERR_RANGE;
  if (type >= 0x129 && type <= 0x12c) {
    if (frame >= 8) return U6_WORLD_INTERACT_ERR_LOCKED;
    if ((frame < 4) != (open != 0)) *out_frame = frame ^ 4;
  } else if (type == 0x14e && frame < 4) {
    *out_frame = open ? (frame | 1) : (frame & 2);
  } else {
    return U6_WORLD_INTERACT_ERR_NOT_DOOR;
  }
  return U6_WORLD_INTERACT_OK;
}

#define U6_OBJ_CANDLE 0x07a
#define U6_OBJ_CHEST 0x062
#define U6_OBJ_CANDELABRA 0x091
#define U6_OBJ_FIREPLACE 0x0a4
#define U6_OBJ_BRAZIER 0x0ce
#define U6_OBJ_CAMPFIRE 0x0fd
#define U6_OBJ_SECRET_DOOR 0x14e
#define U6_OBJ_BARREL 0x0ba
#define U6_OBJ_CRATE 0x0c0

/* C_27A1_6179 dispatches these to C_27A1_5F43. */
static int is_food_type(uint16_t type) {
  switch (type) {
    case 0x05f: case 0x060: case 0x080: case 0x081: case 0x082: case 0x083: case 0x084:
    case 0x085: case 0x087: case 0x0b4: case 0x0b8: case 0x0d1: case 0x0d2: case 0x109:
      return 1;
    default:
      return 0;
  }
}

static int is_door_type(uint16_t type) { /* C_1944_0AA9 */
  return type >= 0x129 && type <= 0x12c;
}

static int use_done(U6WorldUseResult *out, uint8_t frame, uint8_t message) {
  out->code = U6_WORLD_INTERACT_OK;
  out->frame = frame;
  out->message = message;
  return out->code;
}

/*
 * C_27A1_09A1 after a chest/barrel/crate Use. It only prints for an object on
 * the map (it needs the avatar within one tile of the container's cell), and
 * C_27A1_08D3 skips the contents of a container whose frame is still nonzero.
 */
static int use_searched(U6WorldUseResult *out, const U6WorldUseInput *use) {
  if (use->on_map) {
    out->search = 1;
    out->spill = out->frame == 0;
  }
  return out->code;
}

int u6_world_use(const U6WorldUseInput *use, const U6WorldInteractInput *position,
                 U6WorldUseResult *out) {
  uint16_t type;
  uint8_t frame;

  if (!use || !position || !out) return U6_WORLD_INTERACT_ERR_BAD_VERB;
  type = (uint16_t)(use->type & 0x3ffu);
  frame = use->frame;
  out->frame = frame;
  out->message = U6_WORLD_USE_MSG_NONE;
  out->search = 0;
  out->spill = 0;
  out->consume = 0;

  if (!is_food_type(type) && !is_door_type(type) && type != U6_OBJ_SECRET_DOOR && type != U6_OBJ_CHEST
      && type != U6_OBJ_BARREL && type != U6_OBJ_CRATE && type != U6_OBJ_CANDLE && type != U6_OBJ_CANDELABRA && type != U6_OBJ_FIREPLACE
      && type != U6_OBJ_BRAZIER && type != U6_OBJ_CAMPFIRE) {
    out->code = U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED;
    return out->code;
  }
  if (use->on_map && !in_range(position)) {
    out->code = U6_WORLD_INTERACT_ERR_RANGE;
    out->message = U6_WORLD_USE_MSG_OUT_OF_RANGE;
    return out->code;
  }
  /* Something lying or standing on a door keeps it from being used. */
  if (use->has_top && ((is_door_type(type) && !is_door_type(use->top_type) && !use->top_ignorable)
      || (type == U6_OBJ_SECRET_DOOR && use->top_type != U6_OBJ_SECRET_DOOR))) {
    out->code = U6_WORLD_INTERACT_ERR_BLOCKED;
    out->message = U6_WORLD_USE_MSG_NOT_NOW;
    return out->code;
  }

  if (is_door_type(type)) { /* C_27A1_2A44(obj, 0, 0, 0) */
    if (frame < 4) return use_done(out, (uint8_t)(frame ^ 4), U6_WORLD_USE_MSG_CLOSED);
    if (frame < 8) {
      return use_done(out, (uint8_t)(frame ^ 4), use->has_trap ? U6_WORLD_USE_MSG_TRAP : U6_WORLD_USE_MSG_OPENED);
    }
    if (frame < 12) return use_done(out, frame, U6_WORLD_USE_MSG_LOCKED);
    return use_done(out, frame, U6_WORLD_USE_MSG_MAGIC_LOCKED);
  }
  if (type == U6_OBJ_SECRET_DOOR) { /* C_27A1_32FA */
    return use_done(out, (uint8_t)((frame & 1) ? (frame & 2) : (frame | 1)), U6_WORLD_USE_MSG_NONE);
  }
  if (type == U6_OBJ_CHEST) { /* C_27A1_2BBC(obj, 0, 0, 0); only on the map */
    if (!use->on_map) return use_done(out, frame, U6_WORLD_USE_MSG_NOT_USABLE);
    if (frame == 0) return use_done(out, 1, U6_WORLD_USE_MSG_CLOSED);
    if (frame == 1) {
      use_done(out, 0, use->has_trap ? U6_WORLD_USE_MSG_TRAP : U6_WORLD_USE_MSG_OPENED);
      return use_searched(out, use);
    }
    return use_done(out, frame, U6_WORLD_USE_MSG_NO_EFFECT);
  }
  if (is_food_type(type)) { /* C_27A1_5F43 */
    use_done(out, frame, U6_WORLD_USE_MSG_EAT);
    out->consume = 1;
    return out->code;
  }
  if (type == U6_OBJ_BARREL || type == U6_OBJ_CRATE) {
    if (frame == 1) use_done(out, 0, U6_WORLD_USE_MSG_NONE);
    else use_done(out, frame, U6_WORLD_USE_MSG_NOT_USABLE);
    return use_searched(out, use);
  }
  /* Light sources: C_27A1_31F6, except a brazier with frame bit 2. */
  if (type == U6_OBJ_BRAZIER && (frame & 2)) return use_done(out, frame, U6_WORLD_USE_MSG_NOT_USABLE);
  if (frame & 1) return use_done(out, (uint8_t)(frame & 2), U6_WORLD_USE_MSG_DOUSED);
  return use_done(out, (uint8_t)(frame | 1), U6_WORLD_USE_MSG_LIT);
}

#define U6_OBJ_LOCK_PICK 0x03f
#define U6_OBJ_KEY 0x040

static int key_done(U6WorldUseKeyResult *out, int code, uint8_t frame, uint8_t message, uint8_t newline) {
  out->code = code;
  out->frame = frame;
  out->message = message;
  out->newline = newline;
  return code;
}

/* C_27A1_2D34: OSI_rand(1, 30) < (45 - dex) / 2 */
static int lock_pick_breaks(uint8_t dex, uint8_t roll) {
  return (int)roll < (45 - (int)dex) / 2;
}

int u6_world_use_key(const U6WorldUseKeyInput *key, const U6WorldInteractInput *position,
                     U6WorldUseKeyResult *out) {
  uint16_t tool;
  uint16_t type;
  uint8_t frame;
  int fits;

  if (!key || !position || !out) return U6_WORLD_INTERACT_ERR_BAD_VERB;
  tool = (uint16_t)(key->tool_type & 0x3ffu);
  type = (uint16_t)(key->target_type & 0x3ffu);
  frame = key->target_frame;
  out->tool_broke = 0;
  key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_NONE, 0);
  if (tool != U6_OBJ_LOCK_PICK && tool != U6_OBJ_KEY) return key_done(out, U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED, frame, U6_WORLD_USE_MSG_NONE, 0);
  if (key->target_on_map && !in_range(position)) {
    return key_done(out, U6_WORLD_INTERACT_ERR_RANGE, frame, U6_WORLD_USE_MSG_OUT_OF_RANGE, 0);
  }
  if (!is_door_type(type) && type != U6_OBJ_CHEST) return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_NO_EFFECT, 0);
  if (tool == U6_OBJ_LOCK_PICK && lock_pick_breaks(key->dex, key->roll)) {
    out->tool_broke = 1;
    return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_KEY_BROKE, 1);
  }
  fits = tool == U6_OBJ_KEY ? (key->tool_quality != 0 && key->tool_quality == key->target_quality)
                            : key->target_quality == 0;
  if (!fits) return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_NO_EFFECT, 1);
  if (is_door_type(type)) { /* C_27A1_2A44(obj, 1, 0, 0) */
    if (frame < 4) return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_CANT_LOCK_OPEN, 1);
    if (frame < 8) return key_done(out, U6_WORLD_INTERACT_OK, (uint8_t)(frame ^ 0xc), U6_WORLD_USE_MSG_LOCK_DONE, 1);
    if (frame < 12) return key_done(out, U6_WORLD_INTERACT_OK, (uint8_t)(frame ^ 0xc), U6_WORLD_USE_MSG_UNLOCKED, 1);
    return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_MAGIC_LOCKED, 1);
  }
  /* C_27A1_2BBC(obj, 1, 0, 0) */
  if (frame == 1) return key_done(out, U6_WORLD_INTERACT_OK, 2, U6_WORLD_USE_MSG_LOCK_DONE, 1);
  if (frame == 2) return key_done(out, U6_WORLD_INTERACT_OK, 1, U6_WORLD_USE_MSG_UNLOCKED, 1);
  return key_done(out, U6_WORLD_INTERACT_OK, frame, U6_WORLD_USE_MSG_NO_EFFECT, 1);
}

int u6_world_interact_apply(const U6WorldInteractInput *in, U6WorldInteractResult *out) {
  uint8_t use;

  if (in == 0 || out == 0) {
    return U6_WORLD_INTERACT_ERR_BAD_VERB;
  }

  out->code = U6_WORLD_INTERACT_ERR_BAD_VERB;
  out->status = in->status;
  out->holder_kind = in->holder_kind;

  use = u6_obj_status_coord_use(in->status);
  switch (in->verb) {
    case U6_WORLD_INTERACT_TAKE:
      if (use != U6_OBJ_COORD_USE_LOCXYZ && use != U6_OBJ_COORD_USE_CONTAINED) {
        out->code = U6_WORLD_INTERACT_ERR_BLOCKED;
        return out->code;
      }
      if (use == U6_OBJ_COORD_USE_CONTAINED && in->chain_accessible == 0) {
        out->code = U6_WORLD_INTERACT_ERR_CONTAINER;
        return out->code;
      }
      if (!in_range(in)) { out->code = U6_WORLD_INTERACT_ERR_RANGE; return out->code; }
      out->code = U6_WORLD_INTERACT_OK;
      out->status = u6_obj_status_to_inventory(in->status);
      out->holder_kind = U6_HOLDER_NPC;
      return out->code;

    case U6_WORLD_INTERACT_DROP:
      if ((use != U6_OBJ_COORD_USE_INVEN && use != U6_OBJ_COORD_USE_EQUIP)
          || in->holder_kind != U6_HOLDER_NPC
          || in->owner_matches_actor == 0) {
        out->code = U6_WORLD_INTERACT_ERR_BLOCKED;
        return out->code;
      }
      out->code = U6_WORLD_INTERACT_OK;
      out->status = u6_obj_status_to_locxyz(in->status);
      out->holder_kind = U6_HOLDER_NONE;
      return out->code;

    case U6_WORLD_INTERACT_EQUIP:
      if (use != U6_OBJ_COORD_USE_INVEN
          || in->holder_kind != U6_HOLDER_NPC
          || in->owner_matches_actor == 0) {
        out->code = U6_WORLD_INTERACT_ERR_BLOCKED;
        return out->code;
      }
      out->code = U6_WORLD_INTERACT_OK;
      out->status = u6_obj_status_to_equip(in->status);
      out->holder_kind = U6_HOLDER_NPC;
      return out->code;

    case U6_WORLD_INTERACT_PUT:
      if (in->has_container == 0) {
        out->code = U6_WORLD_INTERACT_ERR_CONTAINER;
        return out->code;
      }
      if (in->container_cycle != 0) {
        out->code = U6_WORLD_INTERACT_ERR_CONTAINER_CYCLE;
        return out->code;
      }
      if ((use != U6_OBJ_COORD_USE_INVEN && use != U6_OBJ_COORD_USE_EQUIP)
          || in->holder_kind != U6_HOLDER_NPC
          || in->owner_matches_actor == 0) {
        out->code = U6_WORLD_INTERACT_ERR_BLOCKED;
        return out->code;
      }
      if (!in_range(in)) { out->code = U6_WORLD_INTERACT_ERR_RANGE; return out->code; }
      out->code = U6_WORLD_INTERACT_OK;
      out->status = u6_obj_status_to_contained(in->status);
      out->holder_kind = U6_HOLDER_OBJECT;
      return out->code;

    default:
      out->code = U6_WORLD_INTERACT_ERR_BAD_VERB;
      return out->code;
  }
}
