import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

const body = Geist({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ClipForge — Download authorized YouTube video and audio",
    template: "%s — ClipForge",
  },
  description:
    "ClipForge analyzes a YouTube video or playlist link, shows the real available qualities, and downloads the file you choose. Real format detection, real progress, no simulated downloads.",
  keywords: [
    "youtube downloader",
    "video quality selector",
    "youtube playlist downloader",
    "audio video merge",
    "download video formats",
  ],
  authors: [{ name: "ClipForge" }],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "ClipForge",
    title: "ClipForge — Download authorized YouTube video and audio",
    description:
      "Analyze a video or playlist link, see the real available qualities, and download the file you choose.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ClipForge — Download authorized YouTube video and audio",
    description:
      "Analyze a video or playlist link, see the real available qualities, and download the file you choose.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#08090b",
  colorScheme: "dark",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "ClipForge",
      url: SITE_URL,
      description:
        "A media utility for analyzing and downloading authorized YouTube video and audio in supported formats.",
    },
    {
      "@type": "SoftwareApplication",
      name: "ClipForge",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      url: SITE_URL,
      description:
        "Analyzes a YouTube video or playlist URL, detects real available formats, and downloads the selected quality with live progress.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-bg text-text-primary">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <div className="ambient-field" aria-hidden="true" />
        <div className="grain-overlay" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
