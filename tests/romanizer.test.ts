import assert from "node:assert/strict";
import test from "node:test";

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
