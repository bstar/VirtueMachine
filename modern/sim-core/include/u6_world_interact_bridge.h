#ifndef U6M_U6_WORLD_INTERACT_BRIDGE_H
#define U6M_U6_WORLD_INTERACT_BRIDGE_H

#include <stdint.h>

typedef enum U6WorldInteractVerb {
  U6_WORLD_INTERACT_TAKE = 1,
  U6_WORLD_INTERACT_DROP = 2,
  U6_WORLD_INTERACT_EQUIP = 3,
  U6_WORLD_INTERACT_PUT = 4
} U6WorldInteractVerb;

typedef enum U6WorldInteractCode {
  U6_WORLD_INTERACT_OK = 0,
  U6_WORLD_INTERACT_ERR_BAD_VERB = -1,
  U6_WORLD_INTERACT_ERR_BLOCKED = -2,
  U6_WORLD_INTERACT_ERR_CONTAINER = -3,
  U6_WORLD_INTERACT_ERR_CONTAINER_CYCLE = -4,
  U6_WORLD_INTERACT_ERR_RANGE = -5,
  U6_WORLD_INTERACT_ERR_LOCKED = -6,
  U6_WORLD_INTERACT_ERR_NOT_DOOR = -7,
  /* The object is usable in the original, but its Use handler is not ported yet. */
  U6_WORLD_INTERACT_ERR_USE_UNSUPPORTED = -8
} U6WorldInteractCode;

/* Console results of seg_27a1 Use handlers; the adapter maps them to text. */
typedef enum U6WorldUseMessage {
  U6_WORLD_USE_MSG_NONE = 0,
  U6_WORLD_USE_MSG_OPENED = 1,        /* "opened!" */
  U6_WORLD_USE_MSG_CLOSED = 2,        /* "closed!" */
  U6_WORLD_USE_MSG_LOCKED = 3,        /* "locked" */
  U6_WORLD_USE_MSG_MAGIC_LOCKED = 4,  /* "magically locked!" */
  U6_WORLD_USE_MSG_LIT = 5,           /* "<light> is lit." */
  U6_WORLD_USE_MSG_DOUSED = 6,        /* "<light> is doused." */
  U6_WORLD_USE_MSG_NO_EFFECT = 7,     /* D_0DDC[2] */
  U6_WORLD_USE_MSG_NOT_USABLE = 8,    /* D_0DDC[11] */
  U6_WORLD_USE_MSG_NOT_NOW = 9,       /* "Not now!" */
  U6_WORLD_USE_MSG_OUT_OF_RANGE = 10, /* D_0DDC[3] + "!" */
  U6_WORLD_USE_MSG_LOCK_DONE = 11,    /* "locked!" */
  U6_WORLD_USE_MSG_UNLOCKED = 12,     /* "unlocked!" */
  U6_WORLD_USE_MSG_CANT_LOCK_OPEN = 13, /* "Can't (Un)lock an opened door" */
  U6_WORLD_USE_MSG_KEY_BROKE = 14,    /* "Key broke." */
  U6_WORLD_USE_MSG_TRAP = 15,         /* C_27A1_28A3 springs a trap in place of "opened!" */
  U6_WORLD_USE_MSG_EAT = 16           /* C_27A1_5F43 "You eat the food." */
} U6WorldUseMessage;

typedef struct U6WorldUseInput {
  uint16_t type;
  uint8_t frame;
  uint8_t on_map;          /* coord use is LOCXYZ */
  uint8_t has_top;         /* FindLoc found an object at the target's anchor */
  uint16_t top_type;       /* GetType(FindLoc(x, y, z)) */
  uint8_t top_ignorable;   /* IsTileIg(TILE_FRAME(top)) */
  uint8_t has_trap;        /* FindInvType(obj, OBJ_151, SPELL_16) != -1 */
} U6WorldUseInput;

typedef struct U6WorldUseResult {
  int code;
  uint8_t frame;
  uint8_t message;
  uint8_t search;          /* C_27A1_09A1 prints "Searching here, you find ..." */
  uint8_t spill;           /* the search moves the contents onto the map */
  uint8_t consume;         /* one is used up: SubQuan when QuanType and GetQuan > 1, else DeleteObj */
} U6WorldUseResult;

typedef struct U6WorldInteractInput {
  uint8_t verb;
  uint8_t status;
  uint8_t holder_kind;
  uint8_t owner_matches_actor;
  uint8_t has_container;
  uint8_t chain_accessible;
  uint8_t container_cycle;
  uint8_t enforce_range;
  int32_t actor_x, actor_y, actor_z;
  int32_t anchor_x, anchor_y, anchor_z;
} U6WorldInteractInput;

typedef struct U6WorldInteractResult {
  int code;
  uint8_t status;
  uint8_t holder_kind;
} U6WorldInteractResult;

int u6_world_interact_apply(const U6WorldInteractInput *in, U6WorldInteractResult *out);

/* seg_27a1 C_27A1_2A44 / C_27A1_32FA: normal Use, without keys/spells. */
int u6_world_door_set(uint16_t type, uint8_t frame, uint8_t open,
                      const U6WorldInteractInput *position, uint8_t *out_frame);

/*
 * seg_27a1 Use verb (C_27A1_6179) for world objects whose handlers change the
 * object's own frame: doors (C_27A1_2A44), secret doors (C_27A1_32FA), chests
 * (C_27A1_2BBC), barrels and crates, and light sources (C_27A1_31F6).
 * Chests, barrels and crates then search (C_27A1_09A1): `search` says the
 * "Searching here" line follows and `spill` that the caller moves the contents,
 * except OBJ_150/OBJ_151, onto the container's cell. Opening something trapped
 * opens it with U6_WORLD_USE_MSG_TRAP in place of "opened!": the caller springs
 * the trap (C_27A1_28A3), which needs character stats and the world. Keys and
 * lock picks go through u6_world_use_key.
 */
int u6_world_use(const U6WorldUseInput *use, const U6WorldInteractInput *position,
                 U6WorldUseResult *out);

/* C_27A1_2D8E "On " target of a key (OBJ_040) or lock pick (OBJ_03F). */
typedef struct U6WorldUseKeyInput {
  uint16_t tool_type;
  uint8_t tool_quality;    /* GetQual: a key opens locks of the same nonzero quality */
  uint16_t target_type;
  uint8_t target_frame;
  uint8_t target_quality;
  uint8_t target_on_map;   /* coord use is LOCXYZ: the target must be within one tile */
  uint8_t dex;             /* GetDex of the active character */
  uint8_t roll;            /* OSI_rand(1, 30) for the lock pick test (C_27A1_2D34) */
} U6WorldUseKeyInput;

typedef struct U6WorldUseKeyResult {
  int code;
  uint8_t frame;           /* the target's new frame */
  uint8_t message;
  uint8_t newline;         /* a blank line precedes the message */
  uint8_t tool_broke;      /* one lock pick is used up */
} U6WorldUseKeyResult;

/*
 * seg_27a1 C_27A1_2D8E with the locking branches of C_27A1_2A44 (doors
 * OBJ_129..OBJ_12C) and C_27A1_2BBC (chests): a matching key or a lock pick on
 * a quality-0 lock locks a closed lock and unlocks a locked one; a lock pick
 * breaks first when the dexterity test passes. Magic locks need spells.
 */
int u6_world_use_key(const U6WorldUseKeyInput *key, const U6WorldInteractInput *position,
                     U6WorldUseKeyResult *out);

#endif
