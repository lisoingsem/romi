import assert from "node:assert/strict";
import test from "node:test";

import {
  containsKhmer,
  escapeCsv,
  normalizeKhmerName,
  parseBatch,
  romanizeName,
} from "../app/romanizer.ts";

test("normalizes whitespace and converts known name components", () => {
  assert.equal(normalizeKhmerName("  សុខ   វិសាល  "), "សុខ វិសាល");
  assert.deepEqual(romanizeName("សុខ វិសាល"), {
    input: "សុខ វិសាល",
    output: "Sok Visal",
    source: "reference",
    recognizedParts: 2,
    totalParts: 2,
    alternatives: [],
  });
});

test("lets an approved full-name spelling override the preview", () => {
  const result = romanizeName("សុវណ្ណ ដារ៉ា", { "សុវណ្ណ ដារ៉ា": "Sovann Darah" });
  assert.equal(result.output, "Sovann Darah");
  assert.equal(result.source, "approved");
});

test("uses the verified spelling for the reported name", () => {
  assert.deepEqual(romanizeName("សែម លីស៊ុង"), {
    input: "សែម លីស៊ុង",
    output: "Sem Lisoing",
    source: "verified",
    recognizedParts: 2,
    totalParts: 2,
    alternatives: [],
  });
});

test("fixes the reported name and offers its documented alternative", () => {
  assert.deepEqual(romanizeName("សៀង លក្ខិណា"), {
    input: "សៀង លក្ខិណា",
    output: "Sieng Leakhena",
    source: "reference",
    recognizedParts: 2,
    totalParts: 2,
    alternatives: ["Seang Leakhena"],
  });
});

test("uses contextual rules instead of character-by-character fallback", () => {
  const result = romanizeName("កុមារ");
  assert.equal(result.output, "Komear");
  assert.equal(result.source, "preview");
});

test("uses SEM for the documented Khmer family name", () => {
  assert.equal(romanizeName("សែម").output, "Sem");
});

test("detects Khmer, caps batches, and emits safe CSV", () => {
  assert.equal(containsKhmer("Sok Visal"), false);
  assert.equal(containsKhmer("សុខ Visal"), true);
  assert.equal(parseBatch(Array.from({ length: 105 }, () => "សុខ").join("\n")).length, 100);
  assert.equal(escapeCsv('Sok "V"'), '"Sok ""V"""');
});
