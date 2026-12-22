import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import "./globals.css";

// Fonts ship with the site, so a build never depends on Google Fonts being reachable.
const sans = localFont({ src: "../fonts/manrope.woff2", variable: "--font-manrope", weight: "200 800" });
// Only the rupee sign: the main file has no glyph for it.
const rupee = localFont({
  src: "../fonts/manrope-ext.woff2", variable: "--font-rupee", weight: "200 800", preload: false,
  adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+20B9" }],
});
const mono = localFont({ src: "../fonts/jetbrains-mono.woff2", variable: "--font-jetbrains", weight: "100 800", preload: false });
const wordmark = localFont({ src: "../fonts/cormorant-600.woff2", variable: "--font-cormorant", weight: "600" });

export const metadata: Metadata = {
  title: { default: "UK Enterprises", template: "%s · UK Enterprises" },
  description: "A private marketplace for diamonds, gems, pearls and artificial stones. Every stone is checked at our factory before it is listed.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${rupee.variable} ${mono.variable} ${wordmark.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Suspense fallback={<div className="h-14 bg-white" />}><Header /></Suspense>
        <main className="flex flex-1 flex-col"><Suspense>{children}</Suspense></main>
        <Footer />
      </body>
    </html>
  );
}
