import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ListingCraft — AI Listing & SEO Generator for Etsy & Shopify Sellers",
  description:
    "Turn rough product notes into high-converting Etsy & Shopify titles, 13 SEO tags, bullet points, and descriptions in 10 seconds.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="min-h-screen bg-stone-50 text-stone-900 antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
