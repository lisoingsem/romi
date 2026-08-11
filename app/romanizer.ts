import { romanizeKhmerWithRules } from "./khmeroma.ts";

export type RomanizationSource = "approved" | "verified" | "reference" | "model" | "preview";

export type RomanizationResult = {
  input: string;
  output: string;
  source: RomanizationSource;
  recognizedParts: number;
  totalParts: number;
  alternatives: string[];
};

type ReferenceSpelling = { primary: string; alternatives?: string[] };

// Spellings observed in Cambodian public records and established usage. Some
// Khmer components legitimately appear with more than one Latin spelling.
const REFERENCE_SPELLINGS: Record<string, ReferenceSpelling> = {
  "សៀង": { primary: "Sieng", alternatives: ["Seang"] },
  "លក្ខិណា": { primary: "Leakhena" },
  "សែម": { primary: "Sem" },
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

export function romanizeName(
  rawInput: string,
  corrections: Record<string, string> = {},
): RomanizationResult {
  const input = normalizeKhmerName(rawInput);
  if (!input) {
    return { input: "", output: "", source: "preview", recognizedParts: 0, totalParts: 0, alternatives: [] };
  }

  if (corrections[input]) {
    return {
      input,
      output: corrections[input],
      source: "approved",
      recognizedParts: input.split(" ").length,
      totalParts: input.split(" ").length,
      alternatives: [],
    };
  }

  if (VERIFIED_FULL_NAMES[input]) {
    return {
      input,
      output: VERIFIED_FULL_NAMES[input],
      source: "verified",
      recognizedParts: input.split(" ").length,
      totalParts: input.split(" ").length,
      alternatives: [],
    };
  }

  const parts = input.split(" ");
  let recognizedParts = 0;
  const candidates = parts.map((part) => {
    if (REFERENCE_SPELLINGS[part]) {
      recognizedParts += 1;
      const spelling = REFERENCE_SPELLINGS[part];
      return [spelling.primary, ...(spelling.alternatives ?? [])];
    }
    if (NAME_DICTIONARY[part]) {
      recognizedParts += 1;
      return [NAME_DICTIONARY[part]];
    }
    return [titleCase(romanizeKhmerWithRules(part))];
  });

  const output = candidates.map(([primary]) => primary).join(" ");
  const alternatives = candidates.flatMap((partCandidates, partIndex) =>
    partCandidates.slice(1).map((alternative) =>
      candidates.map(([primary], index) => index === partIndex ? alternative : primary).join(" "),
    ),
  ).filter((alternative) => alternative !== output).slice(0, 3);

  return {
    input,
    output,
    source: recognizedParts === parts.length ? "reference" : "preview",
    recognizedParts,
    totalParts: parts.length,
    alternatives,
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
