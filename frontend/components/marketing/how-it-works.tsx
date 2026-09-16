import { ListChecks, Link2, SlidersHorizontal, Download } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

const STEPS = [
  {
    icon: Link2,
    title: "Paste a link",
    description: "Drop in a YouTube video, Shorts, or playlist URL you're authorized to download.",
  },
  {
    icon: ListChecks,
    title: "Formats get detected",
    description:
      "ClipForge asks the source what's actually available for that item — no guessed or hardcoded qualities.",
  },
  {
    icon: SlidersHorizontal,
    title: "Choose your quality",
    description: "Pick a resolution or audio-only output. Video and audio streams merge automatically when needed.",
  },
  {
    icon: Download,
    title: "Track real progress",
    description: "Watch live download and processing progress, then save the finished file securely.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto mb-12 max-w-xl text-center">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">Process</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          How ClipForge works
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-text-secondary">
          Four steps, all backed by real backend processing — nothing simulated along the way.
        </p>
      </div>

      <ol className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flow-line pointer-events-none absolute left-12 right-12 top-[88px] hidden h-px lg:block" aria-hidden="true" />
        {STEPS.map((step, index) => (
          <Reveal key={step.title} as="li" delay={index * 80} className="h-full">
            <div className="glass-panel group relative flex h-full flex-col gap-4 rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-border-strong">
              <span className="font-display text-4xl font-semibold text-white/10" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent transition-transform duration-300 group-hover:scale-110">
                <step.icon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-text-primary">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{step.description}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
