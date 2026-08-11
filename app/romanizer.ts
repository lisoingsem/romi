export type RomanizationSource = "approved" | "model" | "unavailable";

export type RomanizationResult = {
  input: string;
  output: string;
  source: RomanizationSource;
};

export function normalizeKhmerName(value: string): string {
  return value.normalize("NFC").trim().replace(/[\t\n\r ]+/g, " ");
}

export function containsKhmer(value: string): boolean {
  return /[\u1780-\u17ff]/u.test(value);
}

export function romanizeName(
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
