import { Radio } from "lucide-react";
import { DownloaderShell } from "@/components/downloader/downloader-shell";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { EmberField } from "@/components/marketing/ember-field";
import { FaqSection } from "@/components/marketing/faq-section";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { TrustSection } from "@/components/marketing/trust-section";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="top" className="flex-1">
        <section className="relative overflow-hidden px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
          <EmberField />
          <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
            <span className="glass-panel inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-text-secondary animate-fade-in">
              <Radio className="h-3 w-3 text-accent animate-glow-pulse" />
              Real format detection · Live progress · No simulated downloads
            </span>

            <h1 className="animate-fade-in-up text-4xl font-semibold leading-[1.08] tracking-tight text-text-primary sm:text-6xl">
              Precision-cut downloads,
              <br />
              <span className="text-gradient">straight from the source.</span>
            </h1>

            <p
              className="max-w-xl text-balance text-[16px] leading-relaxed text-text-secondary sm:text-[17px] animate-fade-in-up"
              style={{ animationDelay: "60ms" }}
            >
              Paste a YouTube video, Short, or playlist link. ClipForge detects the qualities that actually
              exist for it and hands you exactly the file you choose — with live progress the whole way.
            </p>

            <div className="w-full animate-fade-in-up" style={{ animationDelay: "120ms" }}>
              <DownloaderShell />
            </div>
          </div>
        </section>

        <HowItWorks />
        <TrustSection />
        <FaqSection />
      </main>
      <SiteFooter />
    </>
  );
}
