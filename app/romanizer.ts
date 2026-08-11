export type RomanizationSource = "approved" | "model" | "unavailable";

export type RomanizationResult = {
  input: string;
  output: string;
  source: RomanizationSource;
};

/**
 * Normalizes Khmer text by applying Unicode NFC normalization, removing zero-width
 * and non-printable format characters (\u200B-\u200D, \uFEFF), and collapsing whitespace.
 */
export function normalizeKhmerName(value: string): string {
  if (!value) return "";
  return value
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .replace(/[\t\n\r ]+/g, " ");
}

/**
 * Checks if the text contains any Khmer script characters (\u1780 - \u17FF).
 */
export function containsKhmer(value: string): boolean {
  return /[\u1780-\u17ff]/u.test(value);
}

/**
 * Look up whether a device-local approved spelling overrides the CRF model.
 */
export function lookupApprovedSpelling(
  rawInput: string,
  corrections: Record<string, string> = {},
): RomanizationResult {
  const input = normalizeKhmerName(rawInput);
  if (!input) {
    return { input: "", output: "", source: "unavailable" };
  }

  if (corrections[input]) {
    return {
      input,
      output: corrections[input],
      source: "approved",
    };
  }
  return { input, output: "", source: "unavailable" };
}

// Alias for backwards compatibility with existing consumers and tests
export const romanizeName = lookupApprovedSpelling;

/**
 * Generates alternative common Cambodian Latin spelling variations for a given primary romanization.
 */
export function getSpellingAlternatives(primaryOutput: string): string[] {
  if (!primaryOutput || !primaryOutput.trim()) return [];
  const suggestions = new Set<string>();

  const rules: Array<{ from: RegExp; to: string[] }> = [
    { from: /ah$/i, to: ["eah", "a"] },
    { from: /areah$/i, to: ["arah", "ara"] },
    { from: /arah$/i, to: ["areah", "ara"] },
    { from: /ung$/i, to: ["oung", "ong"] },
    { from: /oung$/i, to: ["ung", "ong"] },
    { from: /ong$/i, to: ["ung", "oung"] },
    { from: /ey$/i, to: ["ei"] },
    { from: /ei$/i, to: ["ey"] },
    { from: /ann\b/i, to: ["an"] },
    { from: /an\b/i, to: ["ann"] },
    { from: /\bly\b/i, to: ["li"] },
    { from: /\bli\b/i, to: ["ly"] },
  ];

  rules.forEach((rule) => {
    if (rule.from.test(primaryOutput)) {
      rule.to.forEach((replacement) => {
        const alt = primaryOutput.replace(rule.from, replacement);
        if (alt !== primaryOutput) suggestions.add(alt);
      });
    }
  });

  return Array.from(suggestions).slice(0, 4);
}

/**
 * Splits input lines into distinct normalized Khmer names, capped at maxCount (default 100).
 */
export function parseBatchNames(value: string, maxCount = 100): string[] {
  if (!value) return [];
  return value
    .split(/\r?\n/)
    .map(normalizeKhmerName)
    .filter(Boolean)
    .slice(0, maxCount);
}

// Alias for backwards compatibility
export const parseBatch = parseBatchNames;

/**
 * Escapes values for safe CSV file generation.
 */
export function escapeCsvField(value: string): string {
  return `"${(value ?? "").replace(/"/g, '""')}"`;
}

// Alias for backwards compatibility
export const escapeCsv = escapeCsvField;

/**
 * Safely reads JSON values from localStorage without throwing DOMExceptions.
 */
export function safeGetStorage<T>(key: string, defaultValue: T): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return defaultValue;
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

/**
 * Safely writes JSON values to localStorage without throwing DOMExceptions.
 */
export function safeSetStorage<T>(key: string, value: T): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
