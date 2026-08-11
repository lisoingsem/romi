/*
 * Context-aware Khmer romanization fallback.
 *
 * This is a TypeScript port of the empirical rules in NICT's `khmeroma.py`
 * by Chenchen Ding (2016), distributed under the MIT License:
 * https://www2.nict.go.jp/astrec-att/member/mutiyama/ALT/khmeroma.zip
 *
 * It is a phonetic fallback, not an authority for a person's official name.
 */

type Series = "A" | "O";

const CON: Record<string, string> = {
  "ក": "K", "ខ": "KH", "គ": "K", "ឃ": "KH", "ង": "NG",
  "ច": "CH", "ឆ": "CHH", "ជ": "CH", "ឈ": "CHH", "ញ": "NH",
  "ដ": "D", "ឋ": "TH", "ឌ": "D", "ឍ": "TH", "ណ": "N",
  "ត": "T", "ថ": "TH", "ទ": "T", "ធ": "TH", "ន": "N",
  "ប": "B", "ផ": "PH", "ព": "P", "ភ": "PH", "ម": "M",
  "យ": "Y", "រ": "R", "ល": "L", "វ": "V", "ឝ": "SH",
  "ឞ": "SS", "ស": "S", "ហ": "H", "ឡ": "L", "អ": "@",
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  "ឥ": "I", "ឦ": "I", "ឧ": "OU", "ឨ": "OUK", "ឩ": "OU",
  "ឪ": "OR", "ឫ": "RI", "ឬ": "RI", "ឭ": "LI", "ឮ": "LI",
  "ឯ": "E", "ឰ": "AI", "ឱ": "OR", "ឲ": "OR", "ឳ": "OR",
};

const VOWELS: Record<string, Record<Series, string>> = {
  "@": { A: "A", O: "OR" },
  "ា": { A: "A", O: "EA" }, "ិ": { A: "E", O: "I" },
  "ី": { A: "EI", O: "I" }, "ឹ": { A: "OE", O: "OE" },
  "ឺ": { A: "EU", O: "EU" }, "ុ": { A: "O", O: "U" },
  "ូ": { A: "O", O: "OU" }, "ួ": { A: "UO", O: "UO" },
  "ើ": { A: "OEU", O: "EU" }, "ឿ": { A: "OEUR", O: "OEUR" },
  "ៀ": { A: "IE", O: "IE" }, "េ": { A: "E", O: "E" },
  "ែ": { A: "E", O: "E" }, "ៃ": { A: "AI", O: "AI" },
  "ោ": { A: "OR", O: "OR" }, "ៅ": { A: "AO", O: "EOU" },
  "ំ": { A: "AM", O: "AM" }, "ះ": { A: "AS", O: "AS" },
  "ៈ": { A: "AK", O: "EAK" }, "័": { A: "OA", O: "OA" },
};

const A_SERIES = new Set([
  "ក", "ខ", "ច", "ឆ", "ដ", "ឋ", "ណ", "ត", "ថ", "ប", "ផ",
  "ឝ", "ឞ", "ស", "ហ", "ឡ", "អ", "៉",
]);
const DEPENDENT = new Set(Array.from({ length: 29 }, (_, index) => String.fromCodePoint(0x17b6 + index)));
const MUTING = new Set(["៌", "៍", "៎", "៏"]);
const ANUVIS = new Set(["ំ", "ះ"]);
const SHIFTERS = new Set(["៉", "៊"]);
const BANTOC = "់";
const COENG = "្";

function cleanKhmer(value: string): string {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\ufeff\ufffe]/g, "")
    .replace(/ឣ/g, "អ")
    .replace(/ឤ/g, "អា");
}

function addDummyVowels(value: string): string[] {
  const input = Array.from(value);
  const output: string[] = [];
  input.forEach((character, index) => {
    output.push(character);
    if (CON[character] && !DEPENDENT.has(input[index + 1] ?? "")) output.push("@");
  });
  return output;
}

function isBetweenConsonants(chars: string[], index: number): boolean {
  return index > 0 && index + 1 < chars.length && Boolean(CON[chars[index - 1]]) && Boolean(CON[chars[index + 1]]);
}

function isRealVowel(chars: string[], index: number): boolean {
  return index >= 0 && index < chars.length && chars[index] !== "@" && Boolean(VOWELS[chars[index]]);
}

function isEnding(chars: string[], index: number): boolean {
  return index === chars.length - 1 || chars[index + 1] === " ";
}

function seriesAt(chars: string[], index: number): Series {
  return index > 0 && A_SERIES.has(chars[index - 1]) ? "A" : "O";
}

function basicRules(chars: string[]): string[] {
  return chars.map((character, index) => {
    if (CON[character]) return CON[character];
    if (INDEPENDENT_VOWELS[character]) return INDEPENDENT_VOWELS[character];
    if (VOWELS[character]) return VOWELS[character][seriesAt(chars, index)];
    return character === " " ? "_" : "@";
  });
}

function applyGeneralRules(chars: string[], result: string[]): string[] {
  chars.forEach((character, index) => {
    const next = chars[index + 1];
    const muted = MUTING.has(next);
    const hasBantoc = next === BANTOC;
    const isBToP = character === "ប" && next === "៉";
    const followsHCoeng = index >= 2 && chars[index - 2] === "ហ" && chars[index - 1] === COENG;

    if (muted) result[index] = "@";
    else if (hasBantoc) result[index] = (result[index][0] + result[index]).slice(-Math.max(2, result[index].length));
    else if (isBToP) {
      result[index] = "P";
      result[index + 1] = "OR";
    } else if (followsHCoeng) {
      result[index - 2] = "@";
      if (result[index] === "K") result[index] = "G";
      else if (result[index] === "S") result[index] = "Z";
      else if (result[index] === "V") result[index] = "F";
    }
  });

  chars.forEach((character, index) => {
    const betweenConsonants = isBetweenConsonants(chars, index);
    const vowelConsonantConsonantVowel = betweenConsonants && isRealVowel(chars, index - 2) && isRealVowel(chars, index + 2);
    const noVowel = !betweenConsonants || vowelConsonantConsonantVowel;
    const beforeVowel = index + 1 < chars.length && Boolean(VOWELS[chars[index + 1]]);
    const afterVowel = index > 0 && Boolean(VOWELS[chars[index - 1]]);

    if (character === "@" && noVowel) result[index] = "@";
    else if (ANUVIS.has(character) && afterVowel) result[index] = result[index].slice(1);
    else if (SHIFTERS.has(character)) {
      if (betweenConsonants) result[index] = "OR";
      else if (beforeVowel) result[index] = "@";
    }
  });

  return result;
}

function applyEmpiricalRules(chars: string[], result: string[]): string[] {
  applyGeneralRules(chars, result);

  chars.forEach((character, index) => {
    const next = chars[index + 1];
    const nextResult = result[index + 1];
    const followsCoeng = index >= 2 && chars[index - 1] === COENG;

    if (next === BANTOC && result[index] === "SS") result[index] = "S";
    if (index + 2 < chars.length && nextResult === "@" && result[index].slice(-2) === result[index + 2].repeat(2)) {
      result[index] = result[index].slice(0, -1);
    }
    if (next === "@" && character === "ខ" && result[index] === "KH") result[index] = "K";
    if (character === "ំ" && result[index] === "M" && nextResult === "NG") result[index] = "@";

    if (followsCoeng) {
      if (["K", "NH", "D", "T", "Y", "S"].includes(result[index])) result[index] = "@";
      if (result[index] === `${result[index - 2]}H`) {
        result[index - 2] = result[index];
        result[index] = "@";
      }
      if (result[index - 2] === "B" && result[index] === "R") result[index - 2] = "P";
      if (result[index - 2] === "B" && result[index] === "L") result[index - 2] = "P";
      if (result[index - 2] === "D" && result[index] === "TH") {
        result[index - 2] = "TH";
        result[index] = "@";
      }
      if (result[index - 2] === "T" && result[index] === "N") {
        result[index - 2] = "TH";
        result[index] = "@";
      }
      if (isEnding(chars, index + 1) && result[index] === "R" && result[index + 1] === "@") result[index] = "@";
    }

    if (index > 0 && result[index - 1] === "R" && character === "ី") result[index] = "EY";
    if (index > 0 && result[index - 1] === "R" && character === "ើ") result[index] = "OEU";
    if (index > 0 && result[index - 1] === "R" && result[index] === "EY" && isEnding(chars, index)) result[index] = "Y";

    if (result[index].endsWith("I") && isEnding(chars, index)) result[index] = `${result[index].slice(0, -1)}Y`;
    if (index > 0 && result[index - 1] === "Y" && result[index] === "Y") result[index] = "I";

    if (result[index] === "EA" && chars[index + 2] === BANTOC) result[index] = "A";
    if (result[index] === "EA" && isEnding(chars, index) && index > 0) {
      if (["N", "L", "R", "Y", "V"].includes(result[index - 1])) result[index] = "A";
      if (result[index - 1] === "@" && Boolean(CON[chars[index - 1]])) result[index] = "A";
    }
  });

  return result;
}

export function romanizeKhmerWithRules(value: string): string {
  const clean = cleanKhmer(value);
  if (!clean) return "";
  const chars = addDummyVowels(clean);
  const output = applyEmpiricalRules(chars, basicRules(chars))
    .join("")
    .replace(/[@\t]/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return output || clean;
}
