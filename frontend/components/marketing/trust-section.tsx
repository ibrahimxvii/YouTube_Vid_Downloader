import { Check, X } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

const CAPABILITIES = [
  {
    title: "Real format detection",
    description:
      "Every available quality shown comes directly from the source video at the moment you analyze it — never a hardcoded resolution list.",
  },
  {
    title: "Automatic audio/video merging",
    description:
      "High-quality video often ships as separate video and audio streams. ClipForge merges them into one file without re-encoding when possible.",
  },
  {
    title: "Live, honest progress",
    description:
      "Download percentage, speed, and processing stage reflect the actual backend job — it never jumps to 100% before the file is ready.",
  },
  {
    title: "Authorized use only",
    description:
      "ClipForge is built for content you own, created, or otherwise have explicit permission to download. It does not bypass DRM or access restrictions.",
  },
];

const SUPPORTED = ["Public YouTube videos", "YouTube Shorts", "Public playlists (with a per-request item limit)"];
const UNSUPPORTED = [
  "Private, deleted, or region-locked videos",
  "DRM-protected or paywalled content",
  "Platforms other than YouTube",
];

export function TrustSection() {
  return (
    <section id="formats" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">Why it&apos;s reliable</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Built on what the source actually offers
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-text-secondary">
            ClipForge doesn&apos;t assume every video supports every resolution. Formats, merging, and progress are
            all driven by the real state of your request — not by fabricated defaults.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-surface-solid p-5 transition-colors duration-300 hover:border-success/30">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Check className="h-4 w-4 text-success" />
                Supported
              </h3>
              <ul className="space-y-2 text-sm text-text-secondary">
                {SUPPORTED.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-success" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-border bg-surface-solid p-5 transition-colors duration-300 hover:border-danger/30">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
                <X className="h-4 w-4 text-danger" />
                Not supported
              </h3>
              <ul className="space-y-2 text-sm text-text-secondary">
                {UNSUPPORTED.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-danger" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>

        <div className="flex flex-col gap-3">
          {CAPABILITIES.map((cap, index) => (
            <Reveal key={cap.title} delay={index * 80}>
              <div className="glass-panel rounded-2xl p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-border-strong">
                <h3 className="text-[15px] font-semibold text-text-primary">{cap.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{cap.description}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
