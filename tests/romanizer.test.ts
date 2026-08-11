import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  romanizeWithModelData,
  type BrowserCrfModel,
} from "../app/modelRomanizer.ts";

import {
  containsKhmer,
  escapeCsv,
  normalizeKhmerName,
  parseBatch,
  romanizeName,
} from "../app/romanizer.ts";

const model = JSON.parse(readFileSync(
  new URL("../public/models/khnlp-romanizer.json", import.meta.url),
  "utf8",
)) as BrowserCrfModel;

test("normalizes whitespace without using predefined names", () => {
  assert.equal(normalizeKhmerName("  សុខ   វិសាល  "), "សុខ វិសាល");
  assert.deepEqual(romanizeName("សុខ វិសាល"), {
    input: "សុខ វិសាល",
    output: "",
    source: "unavailable",
  });
});

test("lets a device-approved personal spelling override the model", () => {
  const result = romanizeName("សុវណ្ណ ដារ៉ា", { "សុវណ្ណ ដារ៉ា": "Sovann Darah" });
  assert.equal(result.output, "Sovann Darah");
  assert.equal(result.source, "approved");
});

test("runs the exported CADT CRF model for arbitrary names", () => {
  assert.equal(model.format, "romi-khnlp-crf-v1");
  assert.ok(Object.keys(model.state).length > 1_000);
  assert.equal(romanizeWithModelData(model, "សុខ វិសាល"), "Sok Visal");
  assert.equal(romanizeWithModelData(model, "កុមារ"), "Komar");
  assert.equal(romanizeWithModelData(model, "កក់ថន តុលា"), "Korkkthorn Tola");
});

test("the model fixes the reported example without a dictionary entry", () => {
  assert.equal(romanizeWithModelData(model, "សៀង លក្ខិណា"), "Sieng Leakhena");
});

test("detects Khmer, caps batches, and emits safe CSV", () => {
  assert.equal(containsKhmer("Sok Visal"), false);
  assert.equal(containsKhmer("សុខ Visal"), true);
  assert.equal(parseBatch(Array.from({ length: 105 }, () => "សុខ").join("\n")).length, 100);
  assert.equal(escapeCsv('Sok "V"'), '"Sok ""V"""');
});
