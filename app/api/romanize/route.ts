import { NextResponse } from "next/server";
import { normalizeKhmerName } from "../../romanizer";

function isValidOption(input: string, option: string): boolean {
  if (!option || !option.trim()) return false;
  // Reject raw Khmer script in Latin output field
  if (/[\u1780-\u17FF]/.test(option)) return false;
  const inputWords = input.trim().split(/\s+/).filter(Boolean).length;
  const optionWords = option.trim().split(/\s+/).filter(Boolean).length;
  return !(inputWords > 1 && optionWords !== inputWords);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = searchParams.get("text") ?? "";
  if (!text.trim()) return NextResponse.json({ input: "", output: "", options: [], engine: "none" });

  const cleanText = normalizeKhmerName(text);

  // Connect to Local Open-Source Bundle Microservice (uroman + khmer-latin-name-transformer)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`http://127.0.0.1:8766/romanize?text=${encodeURIComponent(cleanText)}`, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data.output && isValidOption(cleanText, data.output.trim())) {
        const opts = Array.isArray(data.options)
          ? data.options.filter((o: string) => isValidOption(cleanText, o)).slice(0, 2)
          : [data.output.trim()];

        return NextResponse.json({
          input: cleanText,
          output: data.output.trim(),
          options: opts,
          engine: data.engine || "uroman-openfst-bundle",
        });
      }
    }
  } catch {
    // Microservice offline
  }

  return NextResponse.json({
    input: cleanText,
    output: "",
    options: [],
    engine: "none",
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    return GET(new Request(`http://localhost/api/romanize?text=${encodeURIComponent(body.text ?? "")}`));
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
