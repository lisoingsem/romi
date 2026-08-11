export type BrowserCrfModel = {
  format: "romi-khnlp-crf-v1";
  labels: string[];
  state: Record<string, Array<[number, number]>>;
  transitions: Array<[number, number, number]>;
};

let modelPromise: Promise<BrowserCrfModel> | null = null;

/**
 * Preprocesses raw Khmer text into CRF sequence features matching upstream khnlp.
 * Normalizes Unicode NFC, cleans zero-width format characters, and inserts consonant boundary tags (@).
 */
function preprocess(value: string): string[] {
  const cleaned = (value ?? "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");

  const input = Array.from(cleaned);
  const sample: string[] = [];

  input.forEach((character, index) => {
    if (character === " ") {
      sample.push("_");
      return;
    }

    sample.push(character);
    const codePoint = character.codePointAt(0) ?? 0;
    const nextCharacter = input[index + 1] ?? character;
    const nextCodePoint = nextCharacter.codePointAt(0) ?? 0;
    const isConsonant = codePoint >= 0x1780 && codePoint <= 0x17a2;
    const nextIsConsonant = nextCodePoint >= 0x1780 && nextCodePoint <= 0x17a2;
    if (isConsonant && (nextIsConsonant || nextCharacter === " ")) sample.push("@");
  });

  return sample;
}

function attributesAt(name: string[], index: number): string[] {
  const character = name[index];
  const attributes = [`char:${character}`];

  if (index > 2) {
    attributes.push(
      `char[-3]:${name[index - 3]}`,
      `char[-3:-2]:${name[index - 3]}${name[index - 2]}`,
      `char[-3:-1]:${name[index - 3]}${name[index - 2]}${name[index - 1]}`,
      `char[-3:0]:${name[index - 3]}${name[index - 2]}${name[index - 1]}${character}`,
    );
  }
  if (index > 1) {
    attributes.push(
      `char[-2]:${name[index - 2]}`,
      `char[-2:-1]:${name[index - 2]}${name[index - 1]}`,
      `char[-2:0]:${name[index - 2]}${name[index - 1]}${character}`,
    );
  }
  if (index > 0) {
    attributes.push(
      `char[-1]:${name[index - 1]}`,
      `char[-1:0]:${name[index - 1]}${character}`,
    );
  } else {
    attributes.push("BOS");
  }

  if (index < name.length - 1) {
    attributes.push(
      `char[+1]:${name[index + 1]}`,
      `char[0:+1]:${character}${name[index + 1]}`,
    );
  } else {
    attributes.push("EOS");
  }
  if (index < name.length - 2) {
    attributes.push(
      `char[+2]:${name[index + 2]}`,
      `char[+1:+2]:${name[index + 1]}${name[index + 2]}`,
      `char[0:+2]:${character}${name[index + 1]}${name[index + 2]}`,
    );
  }
  if (index < name.length - 3) {
    attributes.push(
      `char[+3]:${name[index + 3]}`,
      `char[+2:+3]:${name[index + 2]}${name[index + 3]}`,
      `char[+1:+3]:${name[index + 1]}${name[index + 2]}${name[index + 3]}`,
      `char[0:+3]:${character}${name[index + 1]}${name[index + 2]}${name[index + 3]}`,
    );
  }

  return attributes;
}

function emissions(model: BrowserCrfModel, sample: string[]): number[][] {
  return sample.map((_, index) => {
    const scores = Array(model.labels.length).fill(0) as number[];
    attributesAt(sample, index).forEach((attribute) => {
      model.state[attribute]?.forEach(([labelIndex, weight]) => {
        if (labelIndex >= 0 && labelIndex < scores.length) {
          scores[labelIndex] += weight;
        }
      });
    });
    return scores;
  });
}

function decode(model: BrowserCrfModel, sample: string[]): string[] {
  if (!sample.length) return [];
  const labelCount = model.labels.length;
  const transitionScores = Array.from({ length: labelCount }, () =>
    Array(labelCount).fill(0) as number[]
  );
  model.transitions.forEach(([source, target, weight]) => {
    if (source >= 0 && source < labelCount && target >= 0 && target < labelCount) {
      transitionScores[source][target] = weight;
    }
  });

  const stateScores = emissions(model, sample);
  let previous = [...stateScores[0]];
  const paths: number[][] = [];

  for (let position = 1; position < sample.length; position += 1) {
    const current = Array(labelCount).fill(Number.NEGATIVE_INFINITY) as number[];
    const backPointers = Array(labelCount).fill(0) as number[];
    for (let target = 0; target < labelCount; target += 1) {
      for (let source = 0; source < labelCount; source += 1) {
        const score =
          previous[source] +
          transitionScores[source][target] +
          stateScores[position][target];
        if (score > current[target]) {
          current[target] = score;
          backPointers[target] = source;
        }
      }
    }
    previous = current;
    paths.push(backPointers);
  }

  let labelIndex = previous.reduce(
    (best, score, index) => (score > previous[best] ? index : best),
    0
  );
  const sequence = [labelIndex];
  for (let position = paths.length - 1; position >= 0; position -= 1) {
    labelIndex = paths[position][labelIndex];
    sequence.push(labelIndex);
  }
  sequence.reverse();
  return sequence.map((index) => model.labels[index] ?? "");
}

function displayCase(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Romanizes raw Khmer text using pure trained CADT CRF model Viterbi inference.
 * No predefined dictionaries, hardcoded name lookups, or fallback replacement rules are used.
 */
export function romanizeWithModelData(
  model: BrowserCrfModel,
  rawInput: string
): string {
  if (!rawInput || !rawInput.trim()) return "";

  const sample = preprocess(rawInput);
  const output = decode(model, sample)
    .join("")
    .replaceAll("@", "")
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim();

  return displayCase(output);
}

/**
 * Loads the browser-decodable CRF model json asset.
 * Resets the cached promise on network/parse failure so subsequent calls retry.
 */
async function loadModel(): Promise<BrowserCrfModel> {
  if (!modelPromise) {
    modelPromise = fetch("/models/khnlp-romanizer.json", { cache: "force-cache" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Romanization model could not be loaded");
        }
        const model = (await response.json()) as BrowserCrfModel;
        if (model.format !== "romi-khnlp-crf-v1") {
          throw new Error("Unsupported romanization model");
        }
        return model;
      })
      .catch((error) => {
        modelPromise = null;
        throw error;
      });
  }
  return modelPromise;
}

export async function romanizeWithModel(rawInput: string): Promise<string> {
  if (!rawInput || !rawInput.trim()) return "";
  return romanizeWithModelData(await loadModel(), rawInput);
}
