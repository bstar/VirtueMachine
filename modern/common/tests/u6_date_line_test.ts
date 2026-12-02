import assert from "node:assert/strict";
import { u6DateLineRuntime, u6WindNameRuntime } from "../u6_date_line.ts";

assert.equal(u6DateLineRuntime({ date_m: 7, date_d: 4, date_y: 161, wind_dir: -1 }), " 7-04-0161 Wind:C ");
assert.equal(u6DateLineRuntime({ date_m: 12, date_d: 18, date_y: 161, wind_dir: 2 }), "12-18-0161 Wind:E ");
assert.equal(u6DateLineRuntime({ date_m: 1, date_d: 1, date_y: 1, wind_dir: 7 }), " 1-01-0001 Wind:NW");
assert.deepEqual([undefined, 8, "x", 0.5].map(u6WindNameRuntime), ["C ", "C ", "C ", "C "]);

console.log("u6_date_line_test: ok");
