"use client";

import { ArrowLeft, ListVideo } from "lucide-react";
import { useState } from "react";
import type { PlaylistMetadataResponse } from "@/lib/types";

interface PlaylistHeaderProps {
  playlist: PlaylistMetadataResponse;
  selectedCount: number;
  onBack: () => void;
}

export function PlaylistHeader({ playlist, selectedCount, onBack }: PlaylistHeaderProps) {
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const showThumbnail = Boolean(playlist.thumbnail_url) && !thumbnailFailed;

  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-text-tertiary transition-colors hover:text-text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to URL
      </button>

      <div className="flex gap-4">
        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border border-border bg-surface-solid shadow-glass sm:w-36">
          {showThumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={playlist.thumbnail_url ?? undefined}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setThumbnailFailed(true)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-text-tertiary">
              <ListVideo className="h-5 w-5" strokeWidth={1.5} />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-text-tertiary">
            <ListVideo className="h-3 w-3" />
            Playlist
          </span>
          <h2 title={playlist.title} className="line-clamp-2 text-[15px] font-medium leading-snug text-text-primary">
            {playlist.title}
          </h2>
          {playlist.channel && <p className="text-sm text-text-secondary">{playlist.channel}</p>}
          <p className="text-xs text-text-tertiary">
            {playlist.available_count} available
            {playlist.unavailable_count > 0 ? ` · ${playlist.unavailable_count} unavailable` : ""}
            {playlist.truncated ? ` · showing first ${playlist.returned_items} of ${playlist.total_items}` : ""}
            {" · "}
            {selectedCount} selected
          </p>
        </div>
      </div>
    </div>
  );
}
