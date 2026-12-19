/**
 * The spells (seg_1944): their names, words of power, reagents and circles,
 * and Cast's rules (C_1944_4926): which spells a spellbook holds, how many
 * casts the reagents carried allow, and what stops a cast.
 *
 * A spell's number is its circle less one times sixteen plus its place in
 * the circle (SPELL_00..SPELL_89); each circle has ten.
 */

/** OBJ_039: a spellbook, readied to cast; its quality the spell last chosen. */
export const U6_OBJ_SPELLBOOK = 0x039;
/** OBJ_03A: a spell written in a spellbook, its number in the quality (0xff: every spell). */
export const U6_OBJ_SPELL = 0x03a;
/** OBJ_081: food, as Create Food gives it. */
export const U6_OBJ_FOOD = 0x081;

/** A spellbook's spell of quality 0xff: the book holds every spell. */
const ALL_SPELLS = 0xff;

/** SpellName (D_0C24), by spell number; "" between circles. */
const NAMES: readonly (readonly string[])[] = [
  ["Create Food", "Detect Magic", "Detect Trap", "Dispel Magic", "Douse", "Harm", "Heal", "Help", "Ignite", "Light"],
  ["Infravision", "Magic Arrow", "Poison", "Reappear", "Sleep", "Telekinesis", "Trap", "Unlock Magic", "Untrap", "Vanish"],
  ["Curse", "Dispel Field", "Fireball", "Great Light", "Lock", "Mass Awaken", "Mass Sleep", "Peer", "Protection", "Repel Undead"],
  ["Animate", "Conjure", "Disable", "Fire Field", "Great Heal", "Locate", "Mass Dispel", "Poison Field", "Sleep Field", "Wind Change"],
  ["Energy Field", "Explosion", "Insect Swarm", "Invisibility", "Lightning", "Paralyze", "Pickpocket", "Reveal", "Seance", "X-ray"],
  ["Charm", "Clone", "Confuse", "Flame Wind", "Hail Storm", "Mass Protect", "Negate Magic", "Poison Wind", "Replicate", "Web"],
  ["Chain Bolt", "Enchant", "Energy Wind", "Fear", "Gate Travel", "Kill", "Mass Curse", "Mass Invis", "Wing Strike", "Wizard Eye"],
  ["Armageddon", "Death Wind", "Eclipse", "Mass Charm", "Mass Kill", "Resurrect", "Slime", "Summon", "Time Stop", "Tremor"]
];

/** SpellCode (D_0AF0): each spell's words of power, a letter each into `WORDS`. */
const CODES: readonly (readonly string[])[] = [
  ["IMY", "WO", "WJ", "AJO", "AF", "AM", "IM", "KL", "IF", "IL"],
  ["QL", "OJ", "INP", "IY", "IZ", "OPY", "IJ", "EP", "AJ", "AY"],
  ["AS", "AG", "PF", "VL", "AP", "AVZ", "VZ", "VWY", "IS", "AXC"],
  ["OY", "KX", "AVM", "IFG", "VM", "IW", "VAJO", "ING", "IZG", "RH"],
  ["ISG", "VPF", "KBX", "SL", "OG", "AXP", "PY", "ASL", "KMC", "WY"],
  ["AXE", "IQX", "VQ", "FH", "KDY", "VIS", "AO", "NH", "IQY", "IDP"],
  ["VOG", "IOY", "GH", "QC", "VRP", "IC", "VAS", "VSL", "KOX", "POW"],
  ["VCBM", "CH", "VAL", "VAXE", "VC", "IMC", "VRX", "KXC", "AT", "VPY"]
];

/** D_0BF0: the words of power, A to Z. */
const WORDS: readonly string[] = [
  "An", "Bet", "Corp", "Des", "Ex", "Flam", "Grav", "Hur", "In", "Jux", "Kal", "Lor", "Mani",
  "Nox", "Ort", "Por", "Quas", "Rel", "Sanct", "Tym", "Uus", "Vas", "Wis", "Xen", "Ylem", "Zu"
];

/** The reagents' bits (REAGENT_MR..REAGENT_SA). */
export const U6_REAGENT = Object.freeze({ MR: 0x01, NS: 0x02, BP: 0x04, BM: 0x08, SS: 0x10, GA: 0x20, GS: 0x40, SA: 0x80 });
const { MR, NS, BP, BM, SS, GA, GS, SA } = U6_REAGENT;

/**
 * ReagType (D_0D34): each reagent bit's object, from the lowest: mandrake
 * root, nightshade, black pearl, blood moss, spider silk, garlic, ginseng,
 * sulfurous ash.
 */
export const U6_REAGENT_TYPES: readonly number[] = Object.freeze([0x045, 0x046, 0x041, 0x042, 0x047, 0x043, 0x044, 0x048]);

/** Reagents_needed (D_0D44), by spell number. */
const REAGENTS: readonly (readonly number[])[] = [
  [GS | GA | MR, SA | NS, SA | NS, GS | GA, GA | BP, SS | NS, GS | SS, 0, SA | BP, SA],
  [SA | NS, SA | BP, BM | BP | NS, SS | BM | BP, SS | BP | NS, BM | BP | MR, SS | NS, SA | BM, SA | BM, GA | BM | BP],
  [SA | GA | NS, SA | BP, SA | BP, SA | MR, SA | GA | BM, GS | GA, GS | SS | NS, NS | MR, SA | GS | GA, SA | GA],
  [SA | BM | MR, SS | MR, SS | NS | MR, SA | SS | BP, GS | SS | MR, NS, SS | BP | NS, GS | SS | BP, GS | GA, SA | BM],
  [SS | BP | MR, SA | BM | BP | MR, SA | SS | BM, BM | NS, SA | BP | MR, SA | SS | BP | NS, SS | BM | NS, SS | NS | MR, SA | SS | BM | NS | MR, SA | MR],
  [SS | BP | NS, SA | GS | SS | BM | NS | MR, NS | MR, SA | BM | MR, BM | BP | MR, SA | GS | GA | MR, SA | GA | MR, SA | BM | NS, SA | GS | SS | BM | NS, SS],
  [SA | BM | BP | MR, SA | SS | MR, SA | BM | NS | MR, GA | NS | MR, SA | BP | MR, SA | BP | NS, SA | GA | NS | MR, BM | BP | NS | MR, SA | SS | BM | MR, SA | SS | BM | BP | NS | MR],
  [0, SA | BM | NS | MR, SA | GA | BM | NS | MR, SS | BP | NS | MR, SA | BP | NS | MR, SA | GS | GA | SS | BM | MR, BM | NS | MR, GA | SS | BM | MR, GA | BM | MR, SA | BM | MR]
];

/** SPELL_07: Help, which needs no reagents and is always cast once. */
export const U6_SPELL_HELP = 0x07;
/** SPELL_70: Armageddon, likewise. */
export const U6_SPELL_ARMAGEDDON = 0x70;

/** Whether a number names a spell (circle 1..8, place 0..9). */
export function u6IsSpellRuntime(spell: number): boolean {
  return Number.isInteger(spell) && spell >= 0 && spell < 0x80 && (spell & 0xf) < 10;
}

/** MK_CIRCLE: a spell's circle, 1 to 8; what it costs in magic points, and the level it asks. */
export function u6SpellCircleRuntime(spell: number): number {
  return (spell >> 4) + 1;
}

/** SpellName. */
export function u6SpellNameRuntime(spell: number): string {
  return NAMES[spell >> 4]?.[spell & 0xf] ?? "";
}

/** The words of power Cast prints, from SpellCode: "In Mani Ylem". */
export function u6SpellWordsRuntime(spell: number): string {
  return [...(CODES[spell >> 4]?.[spell & 0xf] ?? "")].map((ch) => WORDS[ch.charCodeAt(0) - 65]).join(" ");
}

/** Reagents_needed: the spell's reagent bits. */
export function u6SpellReagentsRuntime(spell: number): number {
  return REAGENTS[spell >> 4]?.[spell & 0xf] ?? 0;
}

/**
 * SPELL_RefreshList (C_1944_0321): the spells the readied spellbooks hold,
 * by the qualities of the spells in each, in spell order. A spell of quality
 * 0xff holds every one.
 */
export function u6SpellbookSpellsRuntime(books: readonly (readonly number[])[]): number[] {
  const all = books.some((spells) => spells.some((qual) => (qual & 0xff) === ALL_SPELLS));
  const held = new Set<number>();
  for (const spells of books) for (const qual of spells) held.add(qual & 0xff);
  const out: number[] = [];
  for (let spell = 0; spell < 0x80; spell += 1) {
    if (u6IsSpellRuntime(spell) && (all || held.has(spell))) out.push(spell);
  }
  return out;
}

/**
 * PrintSpellQuantity (C_1944_0639): how many times the reagents carried
 * allow the spell, at most 99; `count` gives how many of a reagent the
 * caster carries (C_1944_02BE: those of quality 0). Help and Armageddon are
 * always 1; any other spell that needs no reagent is not counted (null).
 */
export function u6SpellCastsRuntime(spell: number, count: (type: number) => number): number | null {
  const mask = u6SpellReagentsRuntime(spell);
  if (spell === U6_SPELL_HELP || spell === U6_SPELL_ARMAGEDDON) return 1;
  if (mask === 0) return null;
  let most = 99;
  U6_REAGENT_TYPES.forEach((type, bit) => {
    if ((mask >> bit) & 1) most = Math.min(most, count(type));
  });
  return most;
}

/** The reagent objects a cast takes (TakeReagents, C_1944_06EF): one of each the spell needs. */
export function u6SpellReagentTypesRuntime(spell: number): number[] {
  const mask = u6SpellReagentsRuntime(spell);
  return U6_REAGENT_TYPES.filter((_, bit) => (mask >> bit) & 1);
}

/** What stops a cast (C_1944_4926), in its order: its text, or null to cast. */
export function u6CastRefusalRuntime(spell: number, caster: { level: number; magic: number }, casts: number | null): string | null {
  const circle = u6SpellCircleRuntime(spell);
  if (caster.level < circle) return "\n\nYour level is not high enough.\n";
  if (caster.magic < circle) return "\n\nNot enough magic points.\n";
  // D_EBBE & 0x7f: a spell that needs no reagent was never counted, and reads 0.
  if (((casts ?? 0) & 0x7f) === 0) return "\n\nNo Reagents.\n";
  return null;
}

/** What Cast prints once a spell is chosen: its name and its words of power. */
export function u6CastHeadingRuntime(spell: number): string {
  return `${u6SpellNameRuntime(spell)}\n"${u6SpellWordsRuntime(spell)}"`;
}

/** SubMov after a cast: three points a circle, and ten. */
export function u6CastMovePointsRuntime(spell: number): number {
  return u6SpellCircleRuntime(spell) * 3 + 10;
}
