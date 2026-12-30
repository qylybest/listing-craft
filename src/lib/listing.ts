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

export function titleLimit(platform: Platform): number {
  return platform === "etsy" ? 140 : 70;
}

export function tagLimit(platform: Platform): number {
  return platform === "etsy" ? 20 : 25;
}

const TRAILING_WORDS = new Set([
  "and",
  "or",
  "for",
  "with",
  "the",
  "a",
  "an",
  "of",
  "to",
  "in",
  "on",
  "at",
  "by",
  "from",
]);

export function fitToLimit(text: string, limit: number): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= limit) return trimmed;
  const cut = trimmed.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  const parts = (lastSpace > limit * 0.5 ? cut.slice(0, lastSpace) : cut).trim().split(" ");
  while (parts.length > 1 && TRAILING_WORDS.has(parts[parts.length - 1].toLowerCase())) {
    parts.pop();
  }
  return parts.join(" ");
}

function cleanTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
}

function withStop(text: string, stop: string): string {
  return text.trim().replace(/[。．.!?！？]+$/g, "") + stop;
}

export function normalizeTags(tags: string[], platform: Platform): string[] {
  const limit = tagLimit(platform);
  const want = platform === "etsy" ? 13 : 10;
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of tags) {
    const cleaned = cleanTag(raw);
    const tag = cleaned.length <= limit ? cleaned : cleaned.includes(" ") ? "" : fitToLimit(cleaned, limit);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      normalized.push(tag);
    }
    if (normalized.length >= want) break;
  }
  return normalized;
}

export function buildPrompts(input: GenerateRequest): { system: string; user: string } {
  const isEtsy = input.platform === "etsy";
  const titleMax = titleLimit(input.platform);
  const tagRule = isEtsy
    ? "Exactly 13 Etsy SEO tags, each 20 characters or fewer, lowercase, multi-word long-tail phrases."
    : "8 to 10 high-intent Shopify SEO tags, each 25 characters or fewer, lowercase.";

  const system = [
    "You are an expert e-commerce copywriter and SEO strategist for Etsy and Shopify sellers.",
    "Return ONLY valid JSON with these exact keys:",
    '{"title": string, "bullets": string[], "description": string, "tags": string[], "metaTitle": string, "metaDescription": string}',
    `Rules:`,
    `- Write everything in ${input.language}.`,
    `- "title": high-converting SEO title, strictly <= ${titleMax} characters.`,
    `- "bullets": exactly 5 concise benefit-driven bullet points (no leading bullet symbols).`,
    `- "description": engaging product description in 3 short paragraphs (hook & use-case, craftsmanship/specs, gift/care & CTA).`,
    `- "tags": ${tagRule}`,
    `- "metaTitle": <= 60 characters.`,
    `- "metaDescription": <= 155 characters.`,
    `- Use only facts the seller provided. Do not invent materials, sizes, shipping speed, packaging, certifications, or discounts.`,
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

function phrases(text: string): string[] {
  // 「Dishwasher safe? No」会被问号拆开，前半句单独贴出去就和卖家写的相反。
  const joined = text.replace(
    /[?？]\s*(no|nope|nah|不能|不行|不可以|不可|不是|没有|否)(?=$|[\s.。!！,，])/gi,
    " $1",
  );
  return joined
    .split(/[,，、;/|。！？!?]| and | with |(?<!\d)\.(?!\d)/i)
    .map((part) => part.trim().replace(/^[.。]+|[.。]+$/g, ""))
    .filter((part) => part.length >= 2);
}

function negatedPhrase(phrase: string): boolean {
  const text = phrase.trim();
  // 「Dishwasher safe: no」拆成 dishwasher safe，贴出去就和卖家写的相反。
  return /\b(not|no|nope|nah|without|never|cannot|can't)\b/i.test(text) || /(不能|不可|不要|没有|无法|不宜|不行|不可以|不是)/.test(text);
}

function tagCandidates(input: GenerateRequest): string[] {
  const limit = tagLimit(input.platform);
  const out: string[] = [];
  const push = (raw: string) => {
    const cleaned = cleanTag(raw);
    // 超长的多词短语截断后会变成另一个意思，比如 made in small batches 变成 made in small。
    if (cleaned.length >= 2 && cleaned.length <= limit) out.push(cleaned);
  };

  for (const phrase of phrases(input.details)) push(phrase);
  const nameWords = cleanTag(input.productName).split(" ").filter(Boolean);
  // 品名里的否定拆开后，dishwasher safe 会单独变成标签。
  const nameNegated = negatedPhrase(input.productName);
  if (!nameNegated) {
    for (let size = 3; size >= 2; size--) {
      for (let i = 0; i <= nameWords.length - size; i++) {
        const gram = nameWords.slice(i, i + size);
        if (gram.some((word) => TRAILING_WORDS.has(word))) continue;
        push(gram.join(" "));
      }
    }
  }
  for (const phrase of phrases(input.audience || "")) push(phrase);
  push(input.productName);

  for (const phrase of phrases(input.details)) {
    if (negatedPhrase(phrase)) continue;
    const words = cleanTag(phrase).split(" ").filter(Boolean);
    for (let i = 0; i < words.length - 1; i++) {
      const left = words[i];
      const right = words[i + 1];
      const numeric = (word: string) => /^\d+([.-]\d+)?$/.test(word);
      const cjk = (word: string) => /\p{Script=Han}/u.test(word);
      if (left.length < 3 || right.length < 3) continue;
      if (numeric(left) || numeric(right) || (cjk(left) && cjk(right))) continue;
      push(`${left} ${right}`);
    }
  }
  // 说明里的单词拆出来会变成 machine、food、inches 这种贴出去没用的标签。
  if (!nameNegated) {
    for (const word of nameWords) {
      if (word.length >= 4) push(word);
    }
  }
  return out;
}

// 中文草稿里夹着英文受众时，适合home cooks 会粘成一个词，贴出去不好读。
function zhFit(prefix: string, value: string, suffix = ""): string {
  const left = /^[A-Za-z0-9]/.test(value) ? " " : "";
  const right = suffix && /[A-Za-z0-9]$/.test(value) ? " " : "";
  return `${prefix}${left}${value}${right}${suffix}`;
}

function pickTitle(candidates: string[], limit: number): string {
  const cleaned = candidates.map((item) => item.trim()).filter(Boolean);
  for (const candidate of cleaned) {
    if (candidate.length <= limit) return candidate;
  }
  return fitToLimit(cleaned[0] || "", limit);
}

export function buildDemoListing(input: GenerateRequest): ListingResult {
  const name = input.productName.trim() || "Product";
  const details = input.details.trim();
  const audience = input.audience?.trim();
  const facts = phrases(details);
  const titleMax = titleLimit(input.platform);
  const firstFact = facts[0] || "";

  const chinese = /^(chinese|中文|zh)/i.test(input.language);
  const factHasAudience = Boolean(
    audience && firstFact && (chinese ? firstFact.includes(audience) : firstFact.toLowerCase().includes(audience.toLowerCase())),
  );
  const title = pickTitle(
    chinese
      ? [
          audience && firstFact && !factHasAudience ? `${name}，${zhFit("适合", audience)}，${firstFact}` : "",
          firstFact ? `${name}，${firstFact}` : "",
          audience ? `${name}，${zhFit("适合", audience)}` : "",
          name,
        ]
      : [
          audience && firstFact && !factHasAudience ? `${name} for ${audience}, ${firstFact}` : "",
          firstFact ? `${name}, ${firstFact}` : "",
          audience ? `${name} for ${audience}` : "",
          name,
        ],
    titleMax,
  );

  const bullets = (
    chinese
      ? [
          firstFact ? `${name}：${firstFact}` : name,
          facts[1] || (audience ? zhFit("适合", audience) : name),
          facts[2] || (facts.length ? "没有写到的材质、尺寸或保养，发布前请补上" : details ? fitToLimit(details, 90) : "发布前请补上材质、尺寸和保养说明"),
          facts[3] || (audience ? zhFit("给", audience, "的实用选择") : "发布前请核对上面的商品信息"),
          facts[4] || "这份草稿只用了你填写的内容。和店铺不符的句子请改掉。",
        ]
      : [
          firstFact ? `${name}: ${firstFact}` : name,
          facts[1] || (audience ? `Made with ${audience} in mind` : `Listed as ${name}`),
          facts[2] || (facts.length ? "Add materials, size, or care notes that are not listed above" : details ? fitToLimit(details, 90) : "Add materials, size, and care notes before publishing"),
          facts[3] || (audience ? `A practical choice for ${audience}` : "Check the details above before you publish"),
          facts[4] || "This draft only uses the notes you entered. Edit anything that is not true for your shop.",
        ]
  ).map((line) => fitToLimit(line, 120));

  const description = (
    chinese
      ? [
          audience && !details.includes(audience) ? `${name}，${zhFit("适合", audience)}。` : `${name}。`,
          details ? `卖家提供的信息：${withStop(details, "。")}` : "卖家还没有补充材质、尺寸或保养说明。",
          "发布前请核对每一条事实。这份草稿不会添加物流、包装或认证说法。",
        ]
      : [
          audience && !details.toLowerCase().includes(audience.toLowerCase()) ? `${name} is for ${audience}.` : `${name}.`,
          details
            ? `Details from the seller: ${withStop(details, ".")}`
            : "The seller has not added materials, size, or care notes yet.",
          "Please confirm every fact before publishing. This draft does not add shipping, packaging, or certification claims.",
        ]
  ).join("\n\n");

  const tags = normalizeTags(tagCandidates(input), input.platform);
  const metaWithFact = firstFact ? `${name} | ${firstFact}` : name;
  const metaTitle = fitToLimit(metaWithFact.length <= 60 ? metaWithFact : name, 60);
  const metaDescription = fitToLimit(
    details
      ? chinese
        ? `${name}。${details}`
        : `${name}. ${details}`
      : chinese
        ? `${name}。发布前请核对卖家填写的信息。`
        : `${name}. Review the seller notes before publishing.`,
    155,
  );

  return {
    title,
    bullets,
    description,
    tags,
    metaTitle,
    metaDescription,
    demo: true,
  };
}

export function formatListing(result: ListingResult): string {
  return [
    result.title,
    "",
    ...result.bullets.map((bullet) => `• ${bullet}`),
    "",
    result.description,
    "",
    result.tags.join(", "),
    "",
    result.metaTitle,
    result.metaDescription,
  ].join("\n");
}

export interface BatchProduct {
  productName: string;
  details: string;
  audience: string;
}

export const BATCH_LIMIT = 20;

export function parseBatchNotes(text: string): BatchProduct[] {
  return inspectBatchNotes(text).products;
}

export function inspectBatchNotes(text: string): {
  products: BatchProduct[];
  missingNameLines: number[];
} {
  const products: BatchProduct[] = [];
  const missingNameLines: number[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const parts = line.includes("\t") ? line.split("\t") : line.split("|");
    const productName = (parts[0] || "").trim();
    if (!productName) {
      missingNameLines.push(index + 1);
      return;
    }
    products.push({
      productName,
      details: (parts[1] || "").trim(),
      audience: (parts.slice(2).join(" | ") || "").trim(),
    });
  });
  return { products, missingNameLines };
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function listingsToCsv(
  rows: Array<{ platform: Platform; productName: string; result: ListingResult }>,
): string {
  const header = [
    "platform",
    "product_name",
    "title",
    "bullets",
    "description",
    "tags",
    "meta_title",
    "meta_description",
  ];
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [
        row.platform,
        row.productName,
        row.result.title,
        row.result.bullets.join(" | "),
        row.result.description,
        row.result.tags.join(", "),
        row.result.metaTitle,
        row.result.metaDescription,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return `\uFEFF${lines.join("\n")}\n`;
}
