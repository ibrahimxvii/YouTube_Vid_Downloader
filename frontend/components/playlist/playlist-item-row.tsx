"use client";

import { AlertCircle } from "lucide-react";
import { useState } from "react";
import { formatDuration } from "@/lib/format";
import type { PlaylistItem } from "@/lib/types";

interface PlaylistItemRowProps {
  item: PlaylistItem;
  selected: boolean;
  onToggle: (videoId: string) => void;
}

export function PlaylistItemRow({ item, selected, onToggle }: PlaylistItemRowProps) {
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const isAvailable = item.status === "available";
  const showThumbnail = Boolean(item.thumbnail_url) && !thumbnailFailed;

  return (
    <label
      className={`flex items-center gap-3 rounded-xl px-2 py-2 transition-colors ${
        isAvailable ? "cursor-pointer hover:bg-surface-raised" : "cursor-not-allowed opacity-50"
      }`}
    >
      <input
        type="checkbox"
        checked={selected}
        disabled={!isAvailable}
        onChange={() => onToggle(item.video_id)}
        className="h-4 w-4 shrink-0 rounded border-border-strong bg-surface accent-[var(--accent)]"
      />

      <span className="w-5 shrink-0 text-center text-xs tabular-nums text-text-tertiary">
        {item.index + 1}
      </span>

      <span className="relative aspect-video w-16 shrink-0 overflow-hidden rounded border border-border bg-surface-raised">
        {showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.thumbnail_url ?? undefined}
            alt=""
            className="h-full w-full object-cover"
            onError={() => setThumbnailFailed(true)}
          />
        ) : null}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-text-primary" title={item.title}>
          {item.title}
        </span>
        {!isAvailable && (
          <span className="flex items-center gap-1 text-xs text-danger">
            <AlertCircle className="h-3 w-3" />
            {item.unavailable_reason ?? "Unavailable"}
          </span>
        )}
      </span>

      <span className="shrink-0 text-xs tabular-nums text-text-tertiary">
        {formatDuration(item.duration_seconds)}
      </span>
    </label>
  );
}
