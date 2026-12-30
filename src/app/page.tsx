"use client";

import { useState, useSyncExternalStore } from "react";
import { formatListing, type ListingResult, type Platform, type Tone } from "@/lib/listing";

const FREE_LIMIT = 3;
const STORAGE_KEY = "listingcraft_free_used";
const CHECKOUT_URL = process.env.NEXT_PUBLIC_CHECKOUT_URL?.trim() || "";
const checkoutReady = /^https?:\/\//.test(CHECKOUT_URL);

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

export default function Home() {
  const [platform, setPlatform] = useState<Platform>("etsy");
  const [productName, setProductName] = useState("");
  const [details, setDetails] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState<Tone>("warm-handmade");
  const [language, setLanguage] = useState("English");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ListingResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const storedUsedCount = useSyncExternalStore(subscribeUsedCount, readUsedCount, () => 0);
  const [usedCount, setUsedCount] = useState<number | null>(null);
  const currentUsed = usedCount ?? storedUsedCount;

  const remaining = Math.max(0, FREE_LIMIT - currentUsed);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!productName.trim()) {
      setError("Please enter a product name.");
      return;
    }
    if (checkoutReady && remaining <= 0) {
      setError("You've used all 3 free listings. Upgrade to Pro for unlimited listings.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          productName,
          details,
          audience,
          tone,
          language,
        }),
      });
      const data = (await res.json()) as ListingResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate listing.");
      }
      setResult(data);
      if (checkoutReady) {
        const nextCount = currentUsed + 1;
        setUsedCount(nextCount);
        window.localStorage.setItem(STORAGE_KEY, String(nextCount));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setError("Copy failed. Select the text and copy it manually.");
    }
  }

  function fillExample() {
    setPlatform("etsy");
    setProductName("Speckled Ceramic Pour-Over Coffee Dripper");
    setDetails(
      "Wheel-thrown stoneware, matte cream glaze, fits standard V60 #02 paper filters, dishwasher safe, 4.5 inch diameter",
    );
    setAudience("specialty coffee lovers and minimalist kitchen owners");
    setTone("warm-handmade");
    setLanguage("English");
  }

  const titleMax = platform === "etsy" ? 140 : 70;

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
            Generate character-compliant titles, all 13 Etsy tags, benefit-driven bullets,
            and meta SEO copy — ready to paste straight into your shop.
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
                <button
                  type="button"
                  onClick={fillExample}
                  className="text-xs text-orange-600 hover:text-orange-700 font-medium"
                >
                  Load example
                </button>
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
                      onClick={() => setPlatform(p)}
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

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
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
                  onChange={(e) => setDetails(e.target.value)}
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
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="e.g. Father's Day shoppers, minimalist EDC fans"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Tone
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as Tone)}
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
                    onChange={(e) => setLanguage(e.target.value)}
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
                {loading ? "Crafting listing..." : "Generate Listing"}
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
              {!result ? (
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
                    <p className="text-sm font-medium text-stone-700">Ready to paste</p>
                    <button
                      type="button"
                      onClick={() => copyText("all", formatListing(result))}
                      className="text-xs text-orange-600 hover:text-orange-700 font-medium"
                    >
                      {copiedKey === "all" ? "Copied listing!" : "Copy entire listing"}
                    </button>
                  </div>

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
                        onClick={() => copyText("title", result.title)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium"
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
                        onClick={() =>
                          copyText(
                            "bullets",
                            result.bullets.map((b) => `• ${b}`).join("\n"),
                          )
                        }
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium"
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
                        onClick={() => copyText("desc", result.description)}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium"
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
                        onClick={() => copyText("tags", result.tags.join(", "))}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium"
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
                    <li>• Bulk CSV export (coming next)</li>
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
