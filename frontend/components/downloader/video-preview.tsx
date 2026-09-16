"use client";

import { Clapperboard, Film, User } from "lucide-react";
import { useState } from "react";
import { formatDuration } from "@/lib/format";
import type { MetadataResponse } from "@/lib/types";

interface VideoPreviewProps {
  metadata: MetadataResponse;
}

export function VideoPreview({ metadata }: VideoPreviewProps) {
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const showThumbnail = Boolean(metadata.thumbnail_url) && !thumbnailFailed;

  return (
    <div className="flex gap-4 animate-fade-in-up">
      <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl border border-border bg-surface-solid shadow-glass sm:w-48">
        {showThumbnail ? (
          // Thumbnail source is backend-provided (yt-dlp metadata), not user input.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={metadata.thumbnail_url ?? undefined}
            alt=""
            className="h-full w-full object-cover"
            onError={() => setThumbnailFailed(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-text-tertiary">
            <Film className="h-6 w-6" strokeWidth={1.5} />
          </div>
        )}
        {metadata.duration_seconds !== null && (
          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
            {formatDuration(metadata.duration_seconds)}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-text-tertiary">
          <Clapperboard className="h-3 w-3" />
          {metadata.content_type === "short" ? "Short" : "Video"}
        </span>
        <h2 title={metadata.title} className="line-clamp-2 text-[15px] font-medium leading-snug text-text-primary">
          {metadata.title}
        </h2>
        {metadata.channel && (
          <p className="flex items-center gap-1.5 text-sm text-text-secondary">
            <User className="h-3.5 w-3.5" />
            {metadata.channel}
          </p>
        )}
      </div>
    </div>
  );
}
