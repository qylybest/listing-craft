"use client";

import { useState, useSyncExternalStore } from "react";
import {
  BATCH_LIMIT,
  formatListing,
  listingsToCsv,
  inspectBatchNotes,
  type ListingResult,
  type Platform,
  type Tone,
} from "@/lib/listing";

const FREE_LIMIT = 3;
const STORAGE_KEY = "listingcraft_free_used";
const DRAFT_KEY = "listingcraft_draft";
const CHECKOUT_URL = process.env.NEXT_PUBLIC_CHECKOUT_URL?.trim() || "";
const checkoutReady = /^https?:\/\//.test(CHECKOUT_URL);

type SavedDraft = {
  platform: Platform;
  mode: "single" | "batch";
  productName: string;
  details: string;
  audience: string;
  batchText: string;
  tone: Tone;
  language: string;
  result: ListingResult | null;
  batchRows: Array<{ productName: string; result: ListingResult }>;
  sourceKey: string;
};

const EMPTY_DRAFT: SavedDraft = {
  platform: "etsy",
  mode: "single",
  productName: "",
  details: "",
  audience: "",
  batchText: "",
  tone: "warm-handmade",
  language: "English",
  result: null,
  batchRows: [],
  sourceKey: "",
};

function listingSource(draft: SavedDraft): string {
  if (draft.mode === "batch") {
    return JSON.stringify({
      platform: draft.platform,
      mode: draft.mode,
      batchText: draft.batchText,
      tone: draft.tone,
      language: draft.language,
    });
  }
  return JSON.stringify({
    platform: draft.platform,
    mode: draft.mode,
    productName: draft.productName,
    details: draft.details,
    audience: draft.audience,
    tone: draft.tone,
    language: draft.language,
  });
}

let draftCache: { raw: string | null; value: SavedDraft | null } = {
  raw: null,
  value: null,
};

const TONES: Array<{ value: Tone; label: string }> = [
  { value: "warm-handmade", label: "Warm & Handmade" },
  { value: "minimal-luxury", label: "Minimal & Luxury" },
  { value: "conversion-focused", label: "Conversion-Focused" },
  { value: "playful", label: "Playful & Giftable" },
];

const LANGUAGES = ["English", "Chinese", "Spanish", "French", "German", "Japanese"];

function subscribeUsedCount() {
  return () => {};
}

function readUsedCount() {
  const saved = Number(window.localStorage.getItem(STORAGE_KEY) || "0");
  return Number.isNaN(saved) ? 0 : saved;
}

function readDraft(): SavedDraft | null {
  const raw = window.localStorage.getItem(DRAFT_KEY);
  if (raw === draftCache.raw) return draftCache.value;
  if (!raw) {
    draftCache = { raw, value: null };
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    const value: SavedDraft = {
      ...EMPTY_DRAFT,
      ...parsed,
      batchRows: Array.isArray(parsed.batchRows) ? parsed.batchRows : [],
    };
    if ((value.result || value.batchRows.length > 0) && !value.sourceKey) {
      value.sourceKey = listingSource(value);
    }
    draftCache = { raw, value };
    return value;
  } catch {
    draftCache = { raw, value: null };
    return null;
  }
}

function writeDraft(draft: SavedDraft) {
  const raw = JSON.stringify(draft);
  window.localStorage.setItem(DRAFT_KEY, raw);
  draftCache = { raw, value: draft };
}

export default function Home() {
  const storedDraft = useSyncExternalStore(subscribeUsedCount, readDraft, () => null);
  const [liveDraft, setLiveDraft] = useState<SavedDraft | null>(null);
  const draft = liveDraft ?? storedDraft ?? EMPTY_DRAFT;
  const {
    platform,
    mode,
    productName,
    details,
    audience,
    batchText,
    tone,
    language,
    result,
    batchRows,
    sourceKey,
  } = draft;

  const [loading, setLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const storedUsedCount = useSyncExternalStore(subscribeUsedCount, readUsedCount, () => 0);
  const [usedCount, setUsedCount] = useState<number | null>(null);
  const currentUsed = usedCount ?? storedUsedCount;

  const remaining = Math.max(0, FREE_LIMIT - currentUsed);
  const restored = !liveDraft && Boolean(storedDraft);
  const stale =
    Boolean(sourceKey) &&
    sourceKey !== listingSource(draft) &&
    (mode === "batch" ? batchRows.length > 0 : Boolean(result));

  function updateDraft(patch: Partial<SavedDraft>) {
    const next = { ...draft, ...patch };
    setLiveDraft(next);
    writeDraft(next);
  }

  function clearDraft() {
    window.localStorage.removeItem(DRAFT_KEY);
    draftCache = { raw: null, value: null };
    setLiveDraft(EMPTY_DRAFT);
    setError(null);
  }

  async function generateOne(input: {
    productName: string;
    details: string;
    audience: string;
  }): Promise<ListingResult> {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform,
        productName: input.productName,
        details: input.details,
        audience: input.audience,
        tone,
        language,
      }),
    });
    const data = (await res.json()) as ListingResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Failed to generate listing.");
    }
    return data;
  }

  function bumpUsage(count: number) {
    if (!checkoutReady || count <= 0) return;
    const nextCount = currentUsed + count;
    setUsedCount(nextCount);
    window.localStorage.setItem(STORAGE_KEY, String(nextCount));
  }

  function downloadCsv(
    rows: Array<{ productName: string; result: ListingResult }>,
    filename: string,
  ) {
    if (stale) {
      setError("Notes changed. Generate again before you download.");
      return;
    }
    const csv = listingsToCsv(
      rows.map((row) => ({ platform, productName: row.productName, result: row.result })),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (checkoutReady && remaining <= 0) {
      setError("You've used all 3 free listings. Upgrade to Pro for unlimited listings.");
      return;
    }

    if (mode === "batch") {
      const batch = inspectBatchNotes(batchText);
      const products = batch.products;
      if (batch.missingNameLines.length > 0) {
        setError(
          batch.missingNameLines.length === 1
            ? `Line ${batch.missingNameLines[0]} has no product name. Start each line with the product name.`
            : `Lines ${batch.missingNameLines.join(", ")} have no product name. Start each line with the product name.`,
        );
        return;
      }
      if (products.length === 0) {
        setError("Paste at least one product. Use one line per product: name | details | audience");
        return;
      }
      if (products.length > BATCH_LIMIT) {
        setError(
          `This batch has ${products.length} products. Remove ${products.length - BATCH_LIMIT} to stay within ${BATCH_LIMIT}.`,
        );
        return;
      }
      if (checkoutReady && products.length > remaining) {
        setError(`Only ${remaining} free generations left. Reduce the batch or upgrade to Pro.`);
        return;
      }

      setLoading(true);
      setError(null);
      const sourceKey = listingSource(draft);
      updateDraft({ batchRows: [], sourceKey });
      const rows: Array<{ productName: string; result: ListingResult }> = [];
      try {
        for (const [index, product] of products.entries()) {
          setBatchProgress(`Generating ${index + 1} of ${products.length}`);
          const listing = await generateOne(product);
          rows.push({ productName: product.productName, result: listing });
          updateDraft({ batchRows: [...rows], sourceKey });
        }
        bumpUsage(rows.length);
      } catch (err) {
        updateDraft({ batchRows: rows, sourceKey });
        bumpUsage(rows.length);
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setBatchProgress(null);
        setLoading(false);
      }
      return;
    }

    if (!productName.trim()) {
      setError("Please enter a product name.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await generateOne({ productName, details, audience });
      updateDraft({ result: data, sourceKey: listingSource(draft) });
      bumpUsage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(key: string, text: string) {
    if (stale) {
      setError("Notes changed. Generate again before you copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setError("Copy failed. Select the text and copy it manually.");
    }
  }

  function fillExample() {
    updateDraft({
      mode: "single",
      platform: "etsy",
      productName: "Speckled Ceramic Pour-Over Coffee Dripper",
      details:
        "Wheel-thrown stoneware, matte cream glaze, fits standard V60 #02 paper filters, dishwasher safe, 4.5 inch diameter",
      audience: "specialty coffee lovers and minimalist kitchen owners",
      tone: "warm-handmade",
      language: "English",
    });
  }

  function fillBatchExample() {
    updateDraft({
      mode: "batch",
      platform: "etsy",
      batchText: [
        "Speckled Ceramic Pour-Over Coffee Dripper | Wheel-thrown stoneware, matte cream glaze, fits standard V60 #02 paper filters, dishwasher safe, 4.5 inch diameter | specialty coffee lovers",
        "Linen Apron with Front Pocket | Washed linen, adjustable neck strap, front pocket, natural oat color | home bakers and gift shoppers",
      ].join("\n"),
      tone: "warm-handmade",
      language: "English",
    });
  }

  const titleMax = platform === "etsy" ? 140 : 70;
  const batchInspect = mode === "batch" ? inspectBatchNotes(batchText) : { products: [], missingNameLines: [] };
  const batchCount = batchInspect.products.length;
  const missingNameMessage =
    batchInspect.missingNameLines.length === 1
      ? `Line ${batchInspect.missingNameLines[0]} has no product name. Start each line with the product name.`
      : `Lines ${batchInspect.missingNameLines.join(", ")} have no product name. Start each line with the product name.`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-stone-200 bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-16 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold text-lg tracking-tight">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white text-sm font-bold">
              LC
            </span>
            <span>ListingCraft</span>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-sm text-stone-600">
            <a href="#generator" className="hover:text-stone-900">
              Generator
            </a>
            <a href="#pricing" className="hover:text-stone-900">
              Pricing
            </a>
            {checkoutReady ? (
              <a
                href={CHECKOUT_URL}
                className="rounded-lg bg-stone-900 px-3.5 py-2 text-white font-medium hover:bg-stone-800 transition"
              >
                Go Pro — $15/mo
              </a>
            ) : (
              <a
                href="#pricing"
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-stone-700 font-medium hover:bg-stone-50 transition"
              >
                Pro checkout not connected
              </a>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8 text-center">
          <span className="inline-block rounded-full bg-orange-100 text-orange-800 text-xs font-medium px-3 py-1 mb-4">
            Built for Etsy &amp; Shopify Sellers
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-stone-900 max-w-3xl mx-auto">
            Turn rough product notes into SEO-ready listings in 10 seconds
          </h1>
          <p className="mt-4 text-base sm:text-lg text-stone-600 max-w-2xl mx-auto">
            Generate character-compliant titles, Etsy tags within the 20-character limit,
            benefit-driven bullets, and meta SEO copy — ready to paste straight into your shop.
          </p>
        </section>

        {/* Generator Workspace */}
        <section id="generator" className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Input Form */}
            <form
              onSubmit={handleGenerate}
              className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-stone-900">Product Details</h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={clearDraft}
                    className="text-xs text-stone-500 hover:text-stone-700 font-medium"
                  >
                    Clear draft
                  </button>
                  <button
                    type="button"
                    onClick={mode === "batch" ? fillBatchExample : fillExample}
                    className="text-xs text-orange-600 hover:text-orange-700 font-medium"
                  >
                    Load example
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["single", "One product"],
                    ["batch", "Batch CSV"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updateDraft({ mode: value })}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      mode === value
                        ? "border-orange-600 bg-orange-50 text-orange-700"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Platform Toggle */}
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  Platform
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["etsy", "shopify"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        if (p === platform) return;
                        updateDraft({ platform: p, result: null, batchRows: [], sourceKey: "" });
                      }}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition ${
                        platform === p
                          ? "border-orange-600 bg-orange-50 text-orange-700"
                          : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                      }`}
                    >
                      {p} {p === "etsy" ? "(140ch + 13 tags)" : "(70ch + Meta SEO)"}
                    </button>
                  ))}
                </div>
              </div>

              {mode === "batch" ? (
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    One product per line *
                  </label>
                  <textarea
                    rows={8}
                    value={batchText}
                    onChange={(e) => updateDraft({ batchText: e.target.value })}
                    placeholder={"Product name | materials, size, features | audience"}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                    required
                  />
                  <p className={`mt-1.5 text-xs ${batchCount > BATCH_LIMIT || batchInspect.missingNameLines.length > 0 ? "text-red-700" : "text-stone-500"}`}>
                    {batchInspect.missingNameLines.length > 0
                      ? missingNameMessage
                      : batchCount > BATCH_LIMIT
                        ? `${batchCount} products pasted. Remove ${batchCount - BATCH_LIMIT} to stay within ${BATCH_LIMIT}.`
                        : `${batchCount} of ${BATCH_LIMIT} products. Separate fields with | or a tab. The CSV is for review and copy-paste, not an official Etsy or Shopify import file.`}
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1.5">
                      Product Name *
                    </label>
                    <input
                      type="text"
                      value={productName}
                      onChange={(e) => updateDraft({ productName: e.target.value })}
                      placeholder="e.g. Personalized Leather Keychain"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1.5">
                      Materials, Size &amp; Key Features
                    </label>
                    <textarea
                      rows={3}
                      value={details}
                      onChange={(e) => updateDraft({ details: e.target.value })}
                      placeholder="e.g. Full-grain veg-tanned leather, brass clasp, custom initials up to 6 letters, gift box included"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1.5">
                      Target Audience (Optional)
                    </label>
                    <input
                      type="text"
                      value={audience}
                      onChange={(e) => updateDraft({ audience: e.target.value })}
                      placeholder="e.g. Father's Day shoppers, minimalist EDC fans"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Tone
                  </label>
                  <select
                    value={tone}
                    onChange={(e) =>
                      updateDraft({
                        tone: e.target.value as Tone,
                        result: null,
                        batchRows: [],
                        sourceKey: "",
                      })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white focus:border-orange-500 focus:outline-none"
                  >
                    {TONES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Output Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) =>
                      updateDraft({
                        language: e.target.value,
                        result: null,
                        batchRows: [],
                        sourceKey: "",
                      })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white focus:border-orange-500 focus:outline-none"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {restored && (
                <p className="text-xs text-stone-500">
                  Restored the draft saved in this browser. Clear draft to start over.
                </p>
              )}

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition cursor-pointer"
              >
                {loading
                  ? batchProgress || "Crafting listing..."
                  : mode === "batch"
                    ? "Generate batch"
                    : "Generate Listing"}
              </button>

              <p className="text-center text-xs text-stone-500">
                {!checkoutReady
                  ? "Checkout is not connected, so generation is not capped."
                  : remaining > 0
                    ? `${remaining} of ${FREE_LIMIT} free generations left`
                    : "Free limit reached — upgrade to Pro for unlimited listings"}
              </p>
            </form>

            {/* Output Panel */}
            <div className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm min-h-[480px]">
              {mode === "batch" ? (
                batchRows.length === 0 ? (
                  <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center text-stone-400 px-6">
                    <div className="h-12 w-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-500 font-semibold mb-3">
                      CSV
                    </div>
                    <p className="text-sm font-medium text-stone-600">
                      Batch listings will appear here
                    </p>
                    <p className="text-xs text-stone-400 mt-1 max-w-sm">
                      Paste one product per line, then copy a listing or download a review CSV.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-stone-700">
                        {batchRows.length} listing{batchRows.length === 1 ? "" : "s"} ready
                      </p>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() => downloadCsv(batchRows, `listingcraft-${platform}-batch.csv`)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        Download CSV
                      </button>
                    </div>
                    {stale && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        Notes changed. Generate again before you copy or download.
                      </p>
                    )}
                    <p className="text-xs text-stone-500">
                      Review every row before publishing. This file is not an official shop
                      import template.
                    </p>
                    <div className="overflow-x-auto rounded-lg border border-stone-200">
                      <table className="min-w-full text-left text-xs text-stone-700">
                        <thead className="bg-stone-50 text-stone-500">
                          <tr>
                            <th className="px-3 py-2 font-medium">Product</th>
                            <th className="px-3 py-2 font-medium">Copy</th>
                            <th className="px-3 py-2 font-medium">Title</th>
                            <th className="px-3 py-2 font-medium">Tags</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batchRows.map((row, index) => (
                            <tr key={`${row.productName}-${index}`} className="border-t border-stone-100 align-top">
                              <td className="px-3 py-2 font-medium text-stone-900">
                                {row.productName}
                              </td>
                              <td className="px-3 py-2">
                                <button
                                  type="button"
                                  disabled={stale}
                                  onClick={() => copyText(`batch-${index}`, formatListing(row.result))}
                                  className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                                >
                                  {copiedKey === `batch-${index}` ? "Copied!" : "Copy listing"}
                                </button>
                              </td>
                              <td className="px-3 py-2">{row.result.title}</td>
                              <td className="px-3 py-2">{row.result.tags.join(", ")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              ) : !result ? (
                <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center text-stone-400 px-6">
                  <div className="h-12 w-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-500 font-semibold mb-3">
                    SEO
                  </div>
                  <p className="text-sm font-medium text-stone-600">
                    Your optimized listing will appear here
                  </p>
                  <p className="text-xs text-stone-400 mt-1 max-w-sm">
                    Fill in your product details on the left or click &ldquo;Load example&rdquo;
                    to test it immediately.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-stone-700">
                      {stale ? "Notes changed" : "Ready to paste"}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() =>
                          downloadCsv(
                            [{ productName: productName || result.title, result }],
                            `listingcraft-${platform}.csv`,
                          )
                        }
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        Download CSV
                      </button>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() => copyText("all", formatListing(result))}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        {copiedKey === "all" ? "Copied listing!" : "Copy entire listing"}
                      </button>
                    </div>
                  </div>

                  {stale && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
                      Notes changed. Generate again before you copy or download.
                    </div>
                  )}

                  {result.demo && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-800">
                      Demo mode uses only the notes you entered. It does not invent shipping,
                      packaging, or certification claims.{" "}
                      {language === "English" || language === "Chinese"
                        ? `This draft is written in ${language}.`
                        : "This draft skeleton is in English; your product words are kept as written."}{" "}
                      Set <code className="font-mono">OPENAI_API_KEY</code> in{" "}
                      <code className="font-mono">.env.local</code> for live AI generation
                      {language !== "English" ? ` in ${language}` : ""}.
                    </div>
                  )}

                  {/* Title */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        SEO Title ({result.title.length}/{titleMax} chars)
                      </span>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() => copyText("title", result.title)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        {copiedKey === "title" ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <p className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-sm font-medium text-stone-900">
                      {result.title}
                    </p>
                  </div>

                  {/* Bullets */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        5 Key Selling Points
                      </span>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() =>
                          copyText(
                            "bullets",
                            result.bullets.map((b) => `• ${b}`).join("\n"),
                          )
                        }
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        {copiedKey === "bullets" ? "Copied!" : "Copy all"}
                      </button>
                    </div>
                    <ul className="rounded-lg bg-stone-50 border border-stone-200 p-3 space-y-1.5 text-sm text-stone-800 list-disc pl-7">
                      {result.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Description */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        Product Description
                      </span>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() => copyText("desc", result.description)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        {copiedKey === "desc" ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-sm text-stone-800 whitespace-pre-line leading-relaxed">
                      {result.description}
                    </div>
                  </div>

                  {/* Tags */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        SEO Tags ({result.tags.length}
                        {platform === "etsy" ? "/13" : ""}, max {platform === "etsy" ? 20 : 25}{" "}
                        chars)
                      </span>
                      <button
                        type="button"
                        disabled={stale}
                        onClick={() => copyText("tags", result.tags.join(", "))}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium disabled:text-stone-400"
                      >
                        {copiedKey === "tags" ? "Copied!" : "Copy CSV"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs text-orange-800"
                        >
                          {tag} · {tag.length}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Meta SEO */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                        Meta Title ({result.metaTitle.length}/60)
                      </span>
                      <p className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-xs text-stone-800">
                        {result.metaTitle}
                      </p>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                        Meta Description ({result.metaDescription.length}/155)
                      </span>
                      <p className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 text-xs text-stone-800">
                        {result.metaDescription}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-stone-200 bg-white py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-center text-stone-900">
              Simple pricing for busy shop owners
            </h2>
            <p className="text-center text-sm text-stone-600 mt-2">
              Cancel anytime. No contracts, no setup calls.
            </p>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-stone-200 p-6 flex flex-col justify-between">
                <div>
                  <h3 className="font-semibold text-lg">Starter</h3>
                  <p className="mt-2 text-3xl font-bold">$0</p>
                  <ul className="mt-4 space-y-2 text-sm text-stone-600">
                    <li>• {checkoutReady ? "3 free listing generations" : "Generation stays open until checkout is connected"}</li>
                    <li>• Etsy &amp; Shopify SEO templates</li>
                    <li>• 13-tag &amp; character-limit checks</li>
                    <li>• Batch CSV export for up to 20 products</li>
                  </ul>
                </div>
                <a
                  href="#generator"
                  className="mt-6 block text-center rounded-xl border border-stone-300 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
                >
                  Try Free
                </a>
              </div>

              <div className="rounded-2xl border-2 border-orange-600 p-6 flex flex-col justify-between bg-orange-50/30">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-lg">Pro Seller</h3>
                    <span className="rounded-full bg-orange-600 text-white text-xs px-2.5 py-0.5 font-medium">
                      Popular
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-bold">
                    $15 <span className="text-sm font-normal text-stone-500">/ month</span>
                  </p>
                  <ul className="mt-4 space-y-2 text-sm text-stone-700">
                    <li>• Unlimited Etsy &amp; Shopify listings</li>
                    <li>• 6 output languages for international shops</li>
                    <li>• Batch CSV export for up to 20 products</li>
                    <li>• Priority AI model access</li>
                  </ul>
                </div>
                {checkoutReady ? (
                  <a
                    href={CHECKOUT_URL}
                    className="mt-6 block text-center rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
                  >
                    Upgrade to Pro
                  </a>
                ) : (
                  <p className="mt-6 rounded-xl border border-orange-200 bg-white px-3 py-2.5 text-center text-sm text-stone-700">
                    Payment is not connected yet. Set{" "}
                    <code className="font-mono">NEXT_PUBLIC_CHECKOUT_URL</code> to enable Pro
                    checkout.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500">
        © 2026 ListingCraft. Built for independent Etsy &amp; Shopify sellers.
      </footer>
    </div>
  );
}
