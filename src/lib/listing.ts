export type Platform = "etsy" | "shopify";

export type Tone = "warm-handmade" | "minimal-luxury" | "conversion-focused" | "playful";

export interface GenerateRequest {
  platform: Platform;
  productName: string;
  details: string;
  audience?: string;
  tone: Tone;
  language: string;
}

export interface ListingResult {
  title: string;
  bullets: string[];
  description: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
  demo?: boolean;
}

export function buildPrompts(input: GenerateRequest): { system: string; user: string } {
  const isEtsy = input.platform === "etsy";
  const titleLimit = isEtsy ? 140 : 70;
  const tagRule = isEtsy
    ? "Exactly 13 Etsy SEO tags, each 20 characters or fewer, lowercase, multi-word long-tail phrases."
    : "8 to 10 high-intent Shopify SEO tags, each 25 characters or fewer, lowercase.";

  const system = [
    "You are an expert e-commerce copywriter and SEO strategist for Etsy and Shopify sellers.",
    "Return ONLY valid JSON with these exact keys:",
    '{"title": string, "bullets": string[], "description": string, "tags": string[], "metaTitle": string, "metaDescription": string}',
    `Rules:`,
    `- Write everything in ${input.language}.`,
    `- "title": high-converting SEO title, strictly <= ${titleLimit} characters.`,
    `- "bullets": exactly 5 concise benefit-driven bullet points (no leading bullet symbols).`,
    `- "description": engaging product description in 3 short paragraphs (hook & use-case, craftsmanship/specs, gift/care & CTA).`,
    `- "tags": ${tagRule}`,
    `- "metaTitle": <= 60 characters.`,
    `- "metaDescription": <= 155 characters.`,
  ].join("\n");

  const user = [
    `Platform: ${input.platform.toUpperCase()}`,
    `Product: ${input.productName}`,
    `Details / Materials / Specs: ${input.details}`,
    input.audience ? `Target Audience: ${input.audience}` : "",
    `Tone: ${input.tone}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { system, user };
}

export function buildDemoListing(input: GenerateRequest): ListingResult {
  const name = input.productName.trim() || "Handmade Ceramic Mug";
  const audience = input.audience?.trim() || "everyday coffee lovers";
  const isEtsy = input.platform === "etsy";

  const title = isEtsy
    ? `${name} | Handcrafted Gift for ${audience} | Minimalist Home Decor & Everyday Essential`.slice(0, 140)
    : `${name} — Crafted for ${audience}`.slice(0, 70);

  const rawTags = [
    name.toLowerCase().slice(0, 20),
    "handmade gift",
    "minimalist decor",
    "small batch",
    "gift for her",
    "gift for him",
    "housewarming gift",
    "everyday essential",
    "artisan made",
    "modern home",
    "aesthetic gift",
    "boutique find",
    "unique present",
  ];

  const tags = (isEtsy ? rawTags : rawTags.slice(0, 9)).map((t) => t.slice(0, 20));

  return {
    title,
    bullets: [
      `Thoughtfully designed ${name} tailored for ${audience}`,
      "Built for daily durability with a clean, timeless finish that elevates any space",
      "Ready-to-gift presentation — ideal for birthdays, housewarmings, and holidays",
      "Small-batch quality check ensures consistent texture, fit, and finish",
      "Easy care and fast dispatch with protective eco-friendly packaging",
    ],
    description: [
      `Meet the ${name} — made to turn ordinary routines into moments you actually look forward to. Whether you're treating yourself or shopping for ${audience}, this piece balances clean aesthetics with practical everyday use.`,
      `Key details: ${input.details.trim() || "Crafted with carefully selected materials for long-lasting comfort and style."} Every order is inspected by hand before leaving our studio so it arrives looking just as crisp as the photos.`,
      `Looking for a thoughtful gift? Add a gift note at checkout and we'll pack it with care. Tap "Add to Cart" today to reserve yours from our current batch.`,
    ].join("\n\n"),
    tags,
    metaTitle: `${name} | Shop ${isEtsy ? "Handmade" : "Online"}`.slice(0, 60),
    metaDescription: `Discover ${name} crafted for ${audience}. High-converting design, quality materials, and fast shipping.`.slice(
      0,
      155,
    ),
    demo: true,
  };
}
