import assert from "node:assert/strict";
import { LegacyConsoleWriterRuntime } from "../ui/legacy_console_writer_runtime.ts";
import {
  legacyBookTextRuntime,
  legacyLookTextRuntime,
  legacySearchFoundLineRuntime
} from "../ui/legacy_look_text_runtime.ts";

const rune = (text: string) => [...text].map((ch) => String.fromCharCode(ch.charCodeAt(0) | 0x80)).join("");
const written = (fn: (w: LegacyConsoleWriterRuntime) => void, args: { plural?: boolean; speaksGargish?: boolean } = {}) => {
  const writer = new LegacyConsoleWriterRuntime(args);
  fn(writer);
  return writer.output;
};

// CON_putch plural markers, as they appear in look.lzd.
assert.equal(written((w) => w.puts("arrow\\s")), "arrows", "the plural flag starts set");
assert.equal(written((w) => w.puts("arrow\\s"), { plural: false }), "arrow");
assert.equal(written((w) => w.puts("torch\\es")), "torches");
assert.equal(written((w) => w.puts("loa/f\\ves of bread")), "loaves of bread");
assert.equal(written((w) => w.puts("loa/f\\ves of bread"), { plural: false }), "loaf of bread");
assert.equal(written((w) => w.puts("bit\\s of blood moss"), { plural: false }), "bit of blood moss");

// CON_printf: numbers set the plural flag; widths and zero padding.
assert.equal(written((w) => w.printf("%d arrow\\s", 1)), "1 arrow");
assert.equal(written((w) => w.printf("%d arrow\\s", 0)), "0 arrows");
assert.equal(written((w) => w.printf("12:%02d", 5)), "12:05");
assert.equal(written((w) => w.printf("%d", 0xfffb)), "-5", "%d is a signed 16-bit int");
assert.equal(written((w) => w.printf("[%-3d]", 7)), "[7  ]");
assert.equal(written((w) => w.printf("%s!", "bit\\s"), { plural: false }), "bit!", "%s goes through CON_puts");

// Rune text: '<' and '>' switch font, "%\\" and "%^" print the rune glyphs for EE and EA.
assert.equal(written((w) => w.printf("<S%\\KI] A PRESENT>")), `${rune("S\\KI]")} ${rune("A")} ${rune("PRESENT")}`);
assert.equal(written((w) => w.printf("<D%^D>")), rune("D^D"));
assert.equal(written((w) => w.puts("^a")), "\u0001", "^x prints control glyph x & 0x1f");

// '&' hides Gargish translations from those who do not speak it.
assert.equal(written((w) => w.printf("<inmanilem>&\nHealer&")), rune("inmanilem"));
assert.equal(written((w) => w.printf("<inmanilem>&\nHealer&"), { speaksGargish: true }), `${rune("inmanilem")}\nHealer`);
assert.equal(written((w) => w.printf("A page.*Next page.")), "A page.Next page.", "'*' only waits for a key");
assert.equal(written((w) => w.printf("Go to Iolo's @hut and ask")), "Go to Iolo's hut and ask", "'@' only recolours");

// BOOK.DAT: a u16 offset per quality, then NUL-terminated texts.
const bookDat = Uint8Array.from([4, 0, 10, 0, ...[..."Dairy\0"].map((c) => c.charCodeAt(0)), ...[..."Inn\0"].map((c) => c.charCodeAt(0))]);
assert.equal(legacyBookTextRuntime(bookDat, 1), "Dairy");
assert.equal(legacyBookTextRuntime(bookDat, 2), "Inn");
assert.equal(legacyBookTextRuntime(bookDat, 0), "");
assert.equal(legacyBookTextRuntime(bookDat, 9), "");
assert.equal(legacyBookTextRuntime(null, 1), "");

// C_27A1_0C67 Look.
const entries = [
  { tileId: 0x100, text: "sword" },
  { tileId: 0x101, text: "arrow\\s" },
  { tileId: 0x102, text: "gold coin\\s" },
  { tileId: 0x103, text: "torch\\es" },
  { tileId: 0x104, text: "loa/f\\ves of bread" },
  { tileId: 0x105, text: "grass" },
  { tileId: 0x106, text: "clock" },
  { tileId: 0x107, text: "sign" },
  { tileId: 0x108, text: "chest" },
  { tileId: 0x109, text: "shield" },
  { tileId: 0x10a, text: "cow" },
  { tileId: 0x10b, text: "secret door" }
];
const tileFlags2 = new Uint8Array(0x800);
for (const tile of [0x100, 0x103, 0x104, 0x106, 0x107, 0x108, 0x109, 0x10a]) tileFlags2[tile] = 0x40;
const ctx = { entries, tileFlags2 };
const noon = { hour: 12, minute: 0 };
const sword = { type: 0x02b, tileId: 0x100, amount: 0, status: 0 };
const arrows = { type: 0x037, tileId: 0x101, amount: 12, status: 0 };
const object = (obj: typeof sword, extra: Partial<{ weight: number; readableTexts: string[] | null; time: typeof noon; search: null | { secretDoor: true } | { found: typeof sword[] } }> = {}) => ({
  kind: "object" as const, object: obj, weight: 0, readableTexts: null, time: noon, search: null, ...extra
});
const look = (input: Parameters<typeof legacyLookTextRuntime>[0], extra: { plural?: boolean } = {}) => legacyLookTextRuntime(input, { ...ctx, ...extra }).lines;

assert.deepEqual(look({ kind: "darkness" }), ["Thou dost see darkness."]);
assert.deepEqual(look({ kind: "map", tileId: 0x105, withinReach: false }), ["Thou dost see grass."]);
assert.deepEqual(
  look({ kind: "map", tileId: 0x105, withinReach: true }),
  ["Thou dost see grass.", "", "Searching here, you find nothing."]
);
assert.deepEqual(
  look(object(sword, { weight: 30 })),
  ["Thou dost see a sword. It weighs 3.0 stones and can do 15 points of damage."]
);
assert.deepEqual(
  look(object(arrows, { weight: 12 })),
  ["Thou dost see 12 arrows. They weigh 1.2 stones."]
);
assert.deepEqual(
  look(object({ type: 0x037, tileId: 0x101, amount: 1, status: 0 }, { weight: 1 })),
  ["Thou dost see 1 arrow. It weighs 0.1 stones."],
  "the stones count sets the plural flag but 'stones' carries no marker"
);
assert.deepEqual(
  look(object({ type: 0x00d, tileId: 0x109, amount: 0, status: 0 }, { weight: 25 })),
  ["Thou dost see a shield. It weighs 2.5 stones, can do 4 points of damage and can absorb 2 points of damage."]
);
assert.deepEqual(
  look(object({ type: 0x00d, tileId: 0x109, amount: 0, status: 0 })),
  ["Thou dost see a shield. It can do 4 points of damage and can absorb 2 points of damage."]
);
assert.deepEqual(
  look(object({ type: 0x001, tileId: 0x109, amount: 0, status: 0 })),
  ["Thou dost see a shield and can absorb 1 point of damage."],
  "armour without weight or damage reads as the original prints it"
);
assert.deepEqual(look(object({ ...sword, type: 0x0dd }, { weight: 255 })), ["Thou dost see a sword. It can do 90 points of damage."], "255 hides the weight");
const clock = { type: 0x09f, tileId: 0x106, amount: 0, status: 0 };
assert.deepEqual(look(object(clock, { time: { hour: 13, minute: 5 } })), ["Thou dost see a clock", "", "The time is 1:05 P.M."]);
assert.deepEqual(look(object(clock, { time: { hour: 0, minute: 7 } })), ["Thou dost see a clock", "", "The time is 12:07 A.M."]);
assert.deepEqual(look(object(clock, { time: { hour: 9, minute: 30 } })), ["Thou dost see a clock", "", "The time is 9:30 A.M."]);
assert.deepEqual(look(object(clock, { time: noon })), ["Thou dost see a clock", "", "The time is 12:00 P.M."]);
const sundial = { ...clock, type: 0x0eb };
assert.deepEqual(look(object(sundial, { time: { hour: 4, minute: 59 } })), ["Thou dost see a clock."], "sundials need daylight");
assert.deepEqual(look(object(sundial, { time: { hour: 19, minute: 59 } }))[2], "The time is 7:59 P.M.");
const sign = { type: 0x14c, tileId: 0x107, amount: 0x0100, status: 0 };
assert.deepEqual(look(object(sign, { readableTexts: ["Dairy"] })), ["Thou dost see a sign:", "", "Dairy"]);
assert.deepEqual(
  look(object(sign, { readableTexts: ["Left", "Right"] })),
  ["Thou dost see a sign:", "", "Left", "", "Right"],
  "only the first text gets the colon"
);
assert.deepEqual(
  look(object(sign, { readableTexts: [], search: { found: [] } })),
  ["Thou dost see a sign", "", "Searching here, you find nothing."],
  "a blank sign prints no period and is searched"
);
assert.deepEqual(
  look(object(sign, { readableTexts: ["Dairy"], search: { found: [sword] } })),
  ["Thou dost see a sign:", "", "Dairy"],
  "reading replaces the search"
);
const chest = { type: 0x062, tileId: 0x108, amount: 0, status: 0 };
assert.deepEqual(
  look(object(chest, { search: { found: [sword, arrows] } })),
  ["Thou dost see a chest.", "", "Searching here, you find a sword and 12 arrows."]
);
assert.deepEqual(
  look(object({ type: 0x14e, tileId: 0x10b, amount: 0, status: 0 }, { search: { secretDoor: true } })),
  ["Thou dost see secret door.", "", "Searching here, you find a secret door."]
);
const cow = { type: 0x17a, tileId: 0x10a, amount: 0, status: 0 };
assert.deepEqual(look({ kind: "actor", object: cow }), ["Thou dost see a cow"]);
assert.deepEqual(look({ kind: "actor", object: cow, partyName: "Dupre" }), ["Thou dost see Dupre"]);
assert.equal(legacyLookTextRuntime(object(arrows, { weight: 11 }), ctx).plural, false, "the plural flag carries to later text");

// The search line alone, as Use reports it.
assert.equal(legacySearchFoundLineRuntime([], entries, tileFlags2), "Searching here, you find nothing.");
assert.equal(legacySearchFoundLineRuntime([sword], entries, tileFlags2), "Searching here, you find a sword.");
assert.equal(
  legacySearchFoundLineRuntime([arrows, { ...arrows, amount: 0x0301 }, sword], entries, tileFlags2),
  "Searching here, you find 12 arrows, 1 arrow and a sword.",
  "the quantity is the low byte of Amount"
);
assert.equal(
  legacySearchFoundLineRuntime([{ type: 0x058, tileId: 0x102, amount: 300, status: 0 }], entries, tileFlags2),
  "Searching here, you find 300 gold coins.",
  "gold counts its whole Amount"
);
assert.equal(
  legacySearchFoundLineRuntime([{ type: 0x05a, tileId: 0x103, amount: 2, status: 0x80 }], entries, tileFlags2),
  "Searching here, you find a torches.",
  "a lit torch takes the article and keeps the console's plural flag"
);
assert.equal(
  legacySearchFoundLineRuntime([{ type: 0x080, tileId: 0x104, amount: 1, status: 0 }], entries, tileFlags2),
  "Searching here, you find 1 loaf of bread."
);

console.log("legacy_look_text_runtime_test: ok");
