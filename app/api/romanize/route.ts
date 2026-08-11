import { NextResponse } from "next/server";

const MAX_NAMES = 100;
const MAX_NAME_LENGTH = 80;

export async function POST(request: Request) {
  const serviceUrl = process.env.ROMI_MODEL_API_URL?.replace(/\/$/, "");
  if (!serviceUrl) {
    return NextResponse.json({ error: "Model service is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const names = (body as { names?: unknown })?.names;
  if (
    !Array.isArray(names) ||
    names.length < 1 ||
    names.length > MAX_NAMES ||
    names.some((name) => typeof name !== "string" || !name.trim() || name.length > MAX_NAME_LENGTH)
  ) {
    return NextResponse.json(
      { error: `Send between 1 and ${MAX_NAMES} names; each must be ${MAX_NAME_LENGTH} characters or fewer.` },
      { status: 422 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const upstream = await fetch(`${serviceUrl}/v1/romanize`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ names }),
      signal: controller.signal,
    });
    const responseBody = await upstream.text();
    return new Response(responseBody, {
      status: upstream.status,
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json({ error: "Model service is unavailable." }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}

