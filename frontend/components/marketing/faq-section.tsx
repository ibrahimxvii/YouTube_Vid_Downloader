import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

const FAQ_ITEMS = [
  {
    question: "What links can I paste into ClipForge?",
    answer:
      "Standard youtube.com and youtu.be links: single videos, YouTube Shorts, and public playlists. Private, unlisted-without-access, or deleted content can't be analyzed.",
  },
  {
    question: "Why don't I see every resolution for every video?",
    answer:
      "ClipForge only lists qualities the source actually published for that specific video. Older or lower-effort uploads may simply not have a 4K or even 1080p version available — the app won't invent one.",
  },
  {
    question: "Why does a download keep processing after it hits 100%?",
    answer:
      "Higher qualities are often delivered as separate video and audio streams. Once both finish downloading, ClipForge merges them into a single playable file — that merge step is the final \"processing\" stage you see.",
  },
  {
    question: "What file formats does ClipForge produce?",
    answer:
      "MP4 whenever the selected video and audio codecs support it. When a combination doesn't fit MP4 cleanly (common with very high-quality VP9/Opus streams), ClipForge falls back to MKV so nothing gets lossily re-encoded. Audio-only downloads keep their original container, such as M4A or WebM.",
  },
  {
    question: "Is there a limit on playlist size?",
    answer:
      "Yes. Playlists are analyzed up to a configured item cap to keep extraction fast and the server responsive. If a playlist is larger, ClipForge tells you it's showing a truncated view rather than silently cutting items.",
  },
  {
    question: "How long does a download take?",
    answer:
      "It depends on the video's length, selected quality, and current server load. Formats that require merging take a little longer than direct downloads because of the extra processing step.",
  },
  {
    question: "Can I download any video I want?",
    answer:
      "ClipForge is built for content you own, created, or are otherwise explicitly authorized to download. It does not circumvent DRM, private-video restrictions, or platform access controls.",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="mx-auto max-w-3xl px-4 py-20 sm:px-6 sm:py-28">
      <div className="mb-10 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">Questions</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Frequently asked questions
        </h2>
      </div>

      <div className="flex flex-col gap-3">
        {FAQ_ITEMS.map((item, index) => (
          <Reveal key={item.question} delay={Math.min(index, 5) * 50}>
            <details className="glass-panel group rounded-2xl px-5 py-1 transition-colors duration-300 open:border-accent/30 open:pb-4 hover:border-border-strong">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-medium text-text-primary marker:content-none">
                {item.question}
                <ChevronDown className="h-4 w-4 shrink-0 text-text-tertiary transition-transform duration-200 group-open:rotate-180 group-open:text-accent" />
              </summary>
              <p className="text-sm leading-relaxed text-text-secondary">{item.answer}</p>
            </details>
          </Reveal>
        ))}
      </div>

      <script
        type="application/ld+json"
        // FAQPage structured data mirrors exactly what's rendered above.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ_ITEMS.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: item.answer,
              },
            })),
          }),
        }}
      />
    </section>
  );
}
