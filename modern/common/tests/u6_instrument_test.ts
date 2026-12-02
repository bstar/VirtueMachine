import assert from "node:assert/strict";
import { U6_INSTRUMENT_SCALE, u6InstrumentNoteRuntime, u6InstrumentSoundRuntime } from "../u6_instrument.ts";

// seg_27a1 Use: each instrument's MUS_0065 sound.
assert.equal(u6InstrumentSoundRuntime(0x09d), 2);
assert.equal(u6InstrumentSoundRuntime(0x09c), 3);
assert.equal(u6InstrumentSoundRuntime(0x09e), 0x12);
assert.equal(u6InstrumentSoundRuntime(0x099), 0x13);
assert.equal(u6InstrumentSoundRuntime(0x128 | 0x400), 0x14);
assert.equal(u6InstrumentSoundRuntime(0x09b), null);

// D_1CEE: '0' is the high note, then the scale rises from '1'.
assert.equal(u6InstrumentNoteRuntime("0"), 0x1eab);
assert.equal(u6InstrumentNoteRuntime("1"), 0x0c2c);
assert.equal(u6InstrumentNoteRuntime("9"), 0x1b53);
assert.equal(u6InstrumentNoteRuntime("a"), null);
assert.equal(u6InstrumentNoteRuntime("Enter"), null);
assert.equal(U6_INSTRUMENT_SCALE.length, 10);

console.log("u6_instrument_test: ok");
