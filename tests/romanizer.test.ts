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
  escapeCsvField,
  lookupApprovedSpelling,
  normalizeKhmerName,
  parseBatch,
  parseBatchNames,
  romanizeName,
  safeGetStorage,
  safeSetStorage,
} from "../app/romanizer.ts";

const model = JSON.parse(
  readFileSync(
    new URL("../public/models/khnlp-romanizer.json", import.meta.url),
    "utf8"
  )
) as BrowserCrfModel;

test("normalizes whitespace and zero-width format characters", () => {
  assert.equal(normalizeKhmerName("  សុខ \u200B  វិសាល  "), "សុខ វិសាល");
  assert.equal(normalizeKhmerName("\uFEFFសុវណ្ណ \u200Dដារ៉ា"), "សុវណ្ណ ដារ៉ា");
  assert.deepEqual(romanizeName("សុខ វិសាល"), {
    input: "សុខ វិសាល",
    output: "",
    source: "unavailable",
  });
});

test("lets a device-approved personal spelling override the model", () => {
  const result = lookupApprovedSpelling("សុវណ្ណ ដារ៉ា", {
    "សុវណ្ណ ដារ៉ា": "Sovann Darah",
  });
  assert.equal(result.output, "Sovann Darah");
  assert.equal(result.source, "approved");
});

test("runs the pure CADT CRF model for arbitrary names without fallback dictionaries", () => {
  assert.equal(model.format, "romi-khnlp-crf-v1");
  assert.ok(Object.keys(model.state).length > 1_000);
  assert.equal(romanizeWithModelData(model, "សុខ វិសាល"), "Sok Visal");
  assert.equal(romanizeWithModelData(model, "កុមារ"), "Komar");
  assert.equal(romanizeWithModelData(model, "កក់ថន តុលា"), "Korkkthorn Tola");
  assert.equal(romanizeWithModelData(model, "សៀង លក្ខិណា"), "Sieng Leakhena");
});

test("detects Khmer, caps batches, and emits safe CSV", () => {
  assert.equal(containsKhmer("Sok Visal"), false);
  assert.equal(containsKhmer("សុខ Visal"), true);
  assert.equal(
    parseBatch(Array.from({ length: 105 }, () => "សុខ").join("\n")).length,
    100
  );
  assert.equal(
    parseBatchNames(Array.from({ length: 5 }, () => "សុខ").join("\n"), 3).length,
    3
  );
  assert.equal(escapeCsv('Sok "V"'), '"Sok ""V"""');
  assert.equal(escapeCsvField('Sok "V"'), '"Sok ""V"""');
});

test("handles storage functions safely in non-browser environments", () => {
  assert.deepEqual(safeGetStorage("non-existent-key", { fallback: true }), {
    fallback: true,
  });
  assert.equal(safeSetStorage("test-key", "value"), false);
});
