import { NextResponse } from "next/server";
import {
  buildDemoListing,
  buildPrompts,
  type GenerateRequest,
  type ListingResult,
  type Platform,
  type Tone,
} from "@/lib/listing";

function fitToLimit(text: string, limit: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= limit) return trimmed;
  const cut = trimmed.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > limit * 0.5 ? cut.slice(0, lastSpace) : cut).trim();
}

function normalizeTags(tags: string[], platform: Platform): string[] {
  const limit = platform === "etsy" ? 20 : 25;
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of tags) {
    const tag = fitToLimit(raw.toLowerCase(), limit);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      normalized.push(tag);
    }
  }
  return normalized;
}

const VALID_PLATFORMS: Platform[] = ["etsy", "shopify"];
const VALID_TONES: Tone[] = [
  "warm-handmade",
  "minimal-luxury",
  "conversion-focused",
  "playful",
];

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<GenerateRequest>;

    const productName = (body.productName ?? "").trim();
    const details = (body.details ?? "").trim();
    if (!productName) {
      return NextResponse.json(
        { error: "Please enter a product name." },
        { status: 400 },
      );
    }

    const input: GenerateRequest = {
      platform: VALID_PLATFORMS.includes(body.platform as Platform)
        ? (body.platform as Platform)
        : "etsy",
      productName,
      details,
      audience: (body.audience ?? "").trim(),
      tone: VALID_TONES.includes(body.tone as Tone)
        ? (body.tone as Tone)
        : "warm-handmade",
      language: (body.language ?? "English").trim() || "English",
    };

    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(buildDemoListing(input));
    }

    const baseUrl = (
      process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
    ).replace(/\/$/, "");
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
    const { system, user } = buildPrompts(input);

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return NextResponse.json(
        { error: `AI provider error (${upstream.status}): ${errText.slice(0, 200)}` },
        { status: 502 },
      );
    }

    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      return NextResponse.json(
        { error: "Empty response from AI provider." },
        { status: 502 },
      );
    }

    const parsed = JSON.parse(rawContent) as ListingResult;
    return NextResponse.json({
      title: fitToLimit(String(parsed.title ?? ""), input.platform === "etsy" ? 140 : 70),
      bullets: Array.isArray(parsed.bullets) ? parsed.bullets.map(String) : [],
      description: String(parsed.description ?? ""),
      tags: normalizeTags(
        Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
        input.platform,
      ),
      metaTitle: fitToLimit(String(parsed.metaTitle ?? ""), 60),
      metaDescription: fitToLimit(String(parsed.metaDescription ?? ""), 155),
      demo: false,
    } satisfies ListingResult);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
