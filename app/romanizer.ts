export type RomanizationSource = "approved" | "verified" | "model" | "preview";

export type RomanizationResult = {
  input: string;
  output: string;
  source: RomanizationSource;
  recognizedParts: number;
  totalParts: number;
};

const NAME_DICTIONARY: Record<string, string> = {
  "កញ្ញា": "Kanha",
  "ចន្ទ្រា": "Chantra",
  "ចាន់": "Chan",
  "ដារ៉ា": "Dara",
  "ណារិន": "Narin",
  "បញ្ញា": "Panha",
  "ពេជ្រ": "Pich",
  "មុនី": "Mony",
  "រដ្ឋា": "Ratha",
  "រិទ្ធ": "Rith",
  "រ័ត្ន": "Roth",
  "វណ្ណា": "Vanna",
  "វិបុល": "Vibol",
  "វិសាល": "Visal",
  "សំណាង": "Samnang",
  "សែម": "Sem",
  "ស្រី": "Srey",
  "សុខ": "Sok",
  "សុគន្ធ": "Sokun",
  "សុធា": "Sothea",
  "សុភា": "Sophea",
  "សុភ័ក្ត្រ": "Sopheak",
  "សុភ័ក្រ": "Sopheak",
  "សុវណ្ណ": "Sovann",
  "សេរី": "Serey",
  "ស៊ីណា": "Sina",
};

// Full personal names can have an established Latin spelling that phonetic
// rules and statistical models cannot infer. Keep confirmed full-name pairs
// ahead of every generated result.
const VERIFIED_FULL_NAMES: Record<string, string> = {
  "សែម លីស៊ុង": "Sem Lisoing",
};

// This compact fallback keeps the product useful before the optional CADT CRF
// service is connected. It is intentionally described as a preview in the UI.
const KHMER_FALLBACK: Record<string, string> = {
  "ក": "k", "ខ": "kh", "គ": "k", "ឃ": "kh", "ង": "ng",
  "ច": "ch", "ឆ": "chh", "ជ": "ch", "ឈ": "chh", "ញ": "nh",
  "ដ": "d", "ឋ": "th", "ឌ": "d", "ឍ": "th", "ណ": "n",
  "ត": "t", "ថ": "th", "ទ": "t", "ធ": "th", "ន": "n",
  "ប": "b", "ផ": "ph", "ព": "p", "ភ": "ph", "ម": "m",
  "យ": "y", "រ": "r", "ល": "l", "វ": "v", "ស": "s", "ហ": "h", "ឡ": "l", "អ": "a",
  "ា": "a", "ិ": "i", "ី": "i", "ឹ": "oe", "ឺ": "eu", "ុ": "o", "ូ": "u",
  "ួ": "uo", "ើ": "ae", "ឿ": "oea", "ៀ": "ie", "េ": "e", "ែ": "ai",
  "ៃ": "ai", "ោ": "ao", "ៅ": "ov", "ំ": "m", "ះ": "h", "ៈ": "a",
  "៉": "", "៊": "", "់": "", "៌": "", "៍": "", "៎": "", "៏": "", "័": "o",
  "្": "", "ឥ": "e", "ឦ": "ei", "ឧ": "o", "ឩ": "au", "ឪ": "ov", "ឫ": "rue",
  "ឬ": "rue", "ឭ": "lue", "ឮ": "lue", "ឯ": "ae", "ឰ": "ai", "ឱ": "ao", "ឲ": "ao", "ឳ": "au",
};

export function normalizeKhmerName(value: string): string {
  return value.normalize("NFC").trim().replace(/[\t\n\r ]+/g, " ");
}

export function containsKhmer(value: string): boolean {
  return /[\u1780-\u17ff]/u.test(value);
}

function titleCase(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function fallbackWord(word: string): string {
  const converted = Array.from(word)
    .map((character) => KHMER_FALLBACK[character] ?? (/[\u1780-\u17ff]/u.test(character) ? "" : character))
    .join("")
    .replace(/([aeiou])\1{2,}/g, "$1$1");

  return converted || word;
}

export function romanizeName(
  rawInput: string,
  corrections: Record<string, string> = {},
): RomanizationResult {
  const input = normalizeKhmerName(rawInput);
  if (!input) {
    return { input: "", output: "", source: "preview", recognizedParts: 0, totalParts: 0 };
  }

  if (corrections[input]) {
    return {
      input,
      output: corrections[input],
      source: "approved",
      recognizedParts: input.split(" ").length,
      totalParts: input.split(" ").length,
    };
  }

  if (VERIFIED_FULL_NAMES[input]) {
    return {
      input,
      output: VERIFIED_FULL_NAMES[input],
      source: "verified",
      recognizedParts: input.split(" ").length,
      totalParts: input.split(" ").length,
    };
  }

  const parts = input.split(" ");
  let recognizedParts = 0;
  const output = parts.map((part) => {
    if (NAME_DICTIONARY[part]) {
      recognizedParts += 1;
      return NAME_DICTIONARY[part];
    }
    return titleCase(fallbackWord(part));
  });

  return {
    input,
    output: output.join(" "),
    source: "preview",
    recognizedParts,
    totalParts: parts.length,
  };
}

export function parseBatch(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map(normalizeKhmerName)
    .filter(Boolean)
    .slice(0, 100);
}

export function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
