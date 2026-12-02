#include "u6_world_interact_bridge.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int parse_holder_kind(const char *v) {
  if (v == NULL) {
    return 0;
  }
  if (strcmp(v, "none") == 0) {
    return 0;
  }
  if (strcmp(v, "object") == 0) {
    return 1;
  }
  if (strcmp(v, "npc") == 0) {
    return 2;
  }
  return 0;
}

static const char *holder_kind_name(int k) {
  if (k == 1) {
    return "object";
  }
  if (k == 2) {
    return "npc";
  }
  return "none";
}

static int parse_verb(const char *v) {
  if (v == NULL) {
    return 0;
  }
  if (strcmp(v, "take") == 0) {
    return U6_WORLD_INTERACT_TAKE;
  }
  if (strcmp(v, "drop") == 0) {
    return U6_WORLD_INTERACT_DROP;
  }
  if (strcmp(v, "equip") == 0) {
    return U6_WORLD_INTERACT_EQUIP;
  }
  if (strcmp(v, "put") == 0) {
    return U6_WORLD_INTERACT_PUT;
  }
  return 0;
}

int main(int argc, char **argv) {
  U6WorldInteractInput in;
  U6WorldInteractResult out;

  if (argc == 11 && strcmp(argv[1], "door") == 0) {
    uint8_t frame = (uint8_t)strtoul(argv[3], NULL, 10);
    memset(&in, 0, sizeof(in));
    in.enforce_range = 1;
    in.actor_x = (int32_t)strtol(argv[5], NULL, 10);
    in.actor_y = (int32_t)strtol(argv[6], NULL, 10);
    in.actor_z = (int32_t)strtol(argv[7], NULL, 10);
    in.anchor_x = (int32_t)strtol(argv[8], NULL, 10);
    in.anchor_y = (int32_t)strtol(argv[9], NULL, 10);
    in.anchor_z = (int32_t)strtol(argv[10], NULL, 10);
    int code = u6_world_door_set((uint16_t)strtoul(argv[2], NULL, 10), frame,
                                (uint8_t)strtoul(argv[4], NULL, 10), &in, &frame);
    printf("code=%d frame=%u\n", code, (unsigned)frame);
    return 0;
  }

  /* use <type> <frame> <on_map> <has_top> <top_type> <top_ignorable> <has_trap> <ax> <ay> <az> <tx> <ty> <tz> */
  if (argc == 15 && strcmp(argv[1], "use") == 0) {
    U6WorldUseInput use;
    U6WorldUseResult result;
    memset(&in, 0, sizeof(in));
    memset(&use, 0, sizeof(use));
    use.type = (uint16_t)strtoul(argv[2], NULL, 10);
    use.frame = (uint8_t)strtoul(argv[3], NULL, 10);
    use.on_map = (uint8_t)(strtoul(argv[4], NULL, 10) != 0);
    use.has_top = (uint8_t)(strtoul(argv[5], NULL, 10) != 0);
    use.top_type = (uint16_t)strtoul(argv[6], NULL, 10);
    use.top_ignorable = (uint8_t)(strtoul(argv[7], NULL, 10) != 0);
    use.has_trap = (uint8_t)(strtoul(argv[8], NULL, 10) != 0);
    in.enforce_range = 1;
    in.actor_x = (int32_t)strtol(argv[9], NULL, 10);
    in.actor_y = (int32_t)strtol(argv[10], NULL, 10);
    in.actor_z = (int32_t)strtol(argv[11], NULL, 10);
    in.anchor_x = (int32_t)strtol(argv[12], NULL, 10);
    in.anchor_y = (int32_t)strtol(argv[13], NULL, 10);
    in.anchor_z = (int32_t)strtol(argv[14], NULL, 10);
    u6_world_use(&use, &in, &result);
    printf("code=%d frame=%u message=%u search=%u spill=%u consume=%u\n", result.code, (unsigned)result.frame,
           (unsigned)result.message, (unsigned)result.search, (unsigned)result.spill, (unsigned)result.consume);
    return 0;
  }

  /* usekey <tool_type> <tool_qual> <type> <frame> <qual> <on_map> <dex> <roll> <ax> <ay> <az> <tx> <ty> <tz> */
  if (argc == 16 && strcmp(argv[1], "usekey") == 0) {
    U6WorldUseKeyInput key;
    U6WorldUseKeyResult result;
    memset(&in, 0, sizeof(in));
    memset(&key, 0, sizeof(key));
    key.tool_type = (uint16_t)strtoul(argv[2], NULL, 10);
    key.tool_quality = (uint8_t)strtoul(argv[3], NULL, 10);
    key.target_type = (uint16_t)strtoul(argv[4], NULL, 10);
    key.target_frame = (uint8_t)strtoul(argv[5], NULL, 10);
    key.target_quality = (uint8_t)strtoul(argv[6], NULL, 10);
    key.target_on_map = (uint8_t)(strtoul(argv[7], NULL, 10) != 0);
    key.dex = (uint8_t)strtoul(argv[8], NULL, 10);
    key.roll = (uint8_t)strtoul(argv[9], NULL, 10);
    in.enforce_range = 1;
    in.actor_x = (int32_t)strtol(argv[10], NULL, 10);
    in.actor_y = (int32_t)strtol(argv[11], NULL, 10);
    in.actor_z = (int32_t)strtol(argv[12], NULL, 10);
    in.anchor_x = (int32_t)strtol(argv[13], NULL, 10);
    in.anchor_y = (int32_t)strtol(argv[14], NULL, 10);
    in.anchor_z = (int32_t)strtol(argv[15], NULL, 10);
    u6_world_use_key(&key, &in, &result);
    printf("code=%d frame=%u message=%u newline=%u broke=%u\n", result.code, (unsigned)result.frame,
           (unsigned)result.message, (unsigned)result.newline, (unsigned)result.tool_broke);
    return 0;
  }

  if (argc != 8 && argc != 14) {
    fprintf(stderr, "usage: %s <verb> <status_u8> <holder_kind:none|object|npc> <owner_matches:0|1> <has_container:0|1> <chain_accessible:0|1> <container_cycle:0|1>\n", argv[0]);
    return 2;
  }

  memset(&in, 0, sizeof(in));
  in.verb = (uint8_t)parse_verb(argv[1]);
  in.status = (uint8_t)(strtoul(argv[2], NULL, 0) & 0xffu);
  in.holder_kind = (uint8_t)(parse_holder_kind(argv[3]) & 0xffu);
  in.owner_matches_actor = (uint8_t)((strtoul(argv[4], NULL, 0) != 0) ? 1u : 0u);
  in.has_container = (uint8_t)((strtoul(argv[5], NULL, 0) != 0) ? 1u : 0u);
  in.chain_accessible = (uint8_t)((strtoul(argv[6], NULL, 0) != 0) ? 1u : 0u);
  in.container_cycle = (uint8_t)((strtoul(argv[7], NULL, 0) != 0) ? 1u : 0u);
  if (argc == 14) {
    in.enforce_range = 1;
    in.actor_x = (int32_t)strtol(argv[8], NULL, 10);
    in.actor_y = (int32_t)strtol(argv[9], NULL, 10);
    in.actor_z = (int32_t)strtol(argv[10], NULL, 10);
    in.anchor_x = (int32_t)strtol(argv[11], NULL, 10);
    in.anchor_y = (int32_t)strtol(argv[12], NULL, 10);
    in.anchor_z = (int32_t)strtol(argv[13], NULL, 10);
  }

  out.code = U6_WORLD_INTERACT_ERR_BAD_VERB;
  out.status = in.status;
  out.holder_kind = in.holder_kind;
  (void)u6_world_interact_apply(&in, &out);

  printf("code=%d status=%u holder_kind=%s\n",
         out.code,
         (unsigned)(out.status & 0xffu),
         holder_kind_name(out.holder_kind));
  return 0;
}
