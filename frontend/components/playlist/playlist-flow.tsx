"use client";

import { Download, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cancelBatch as apiCancelBatch,
  createBatch,
  getBatchItems,
  getBatchStatus,
  retryBatchItem,
  subscribeToBatchEvents,
} from "@/lib/api-client";
import { formatDuration } from "@/lib/format";
import { clearPersistedBatchId, setPersistedBatchId } from "@/lib/storage";
import {
  ApiError,
  type BatchItemStatus,
  type BatchStatusResponse,
  type PlaylistMetadataResponse,
} from "@/lib/types";
import { ErrorState } from "../downloader/error-state";
import { BatchProgressView } from "./batch-progress-view";
import { PlaylistHeader } from "./playlist-header";
import { PlaylistItemList } from "./playlist-item-list";
import { QualityTierSelector } from "./quality-tier-selector";

type Phase = "selecting" | "creating" | "active" | "done";

const TERMINAL_BATCH_STATUSES = new Set(["completed", "completed_with_errors", "failed", "cancelled"]);

interface PlaylistFlowProps {
  playlist: PlaylistMetadataResponse | null;
  resumeBatchId: string | null;
  onReset: () => void;
}

export function PlaylistFlow({ playlist, resumeBatchId, onReset }: PlaylistFlowProps) {
  const [phase, setPhase] = useState<Phase>(resumeBatchId ? "active" : "selecting");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (!playlist) return new Set();
    return new Set(playlist.items.filter((i) => i.status === "available").map((i) => i.video_id));
  });
  const [qualityId, setQualityId] = useState<string | null>(
    () => playlist?.quality_options.find((q) => q.recommended)?.id ?? playlist?.quality_options[0]?.id ?? null
  );
  const [batch, setBatch] = useState<BatchStatusResponse | null>(null);
  const [items, setItems] = useState<BatchItemStatus[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(new Set());

  const unsubscribeRef = useRef<(() => void) | null>(null);

  const stopWatching = () => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
  };

  useEffect(() => stopWatching, []);

  const watchBatch = (batchId: string) => {
    stopWatching();
    unsubscribeRef.current = subscribeToBatchEvents(
      batchId,
      (payload) => {
        setBatch(payload.batch);
        setItems(payload.items);
        if (TERMINAL_BATCH_STATUSES.has(payload.batch.status)) {
          setPhase("done");
        }
      },
      (streamErr) => setError(streamErr)
    );
  };

  useEffect(() => {
    if (!resumeBatchId) return;

    (async () => {
      try {
        const [status, itemsResp] = await Promise.all([
          getBatchStatus(resumeBatchId),
          getBatchItems(resumeBatchId),
        ]);
        setBatch(status);
        setItems(itemsResp.items);
        const terminal = TERMINAL_BATCH_STATUSES.has(status.status);
        setPhase(terminal ? "done" : "active");
        if (!terminal) watchBatch(resumeBatchId);
      } catch (err) {
        clearPersistedBatchId();
        setError(
          err instanceof ApiError ? err : new ApiError("unknown_error", "Could not resume the previous batch.")
        );
        setPhase("selecting");
      }
    })();
    // Intentionally runs once for the resumed batch id this component was mounted with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeBatchId]);

  const toggleItem = (videoId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      return next;
    });
  };

  const selectMany = (videoIds: string[]) => {
    setSelectedIds((prev) => new Set([...prev, ...videoIds]));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleStartBatch = async () => {
    if (!playlist || !qualityId || selectedIds.size === 0 || isCreating) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await createBatch(playlist.playlist_reference, qualityId, Array.from(selectedIds));
      setPersistedBatchId(created.batch_id);
      setBatch({
        batch_id: created.batch_id,
        status: created.status,
        playlist_title: playlist.title,
        total_items: created.item_count,
        queued_count: created.item_count,
        active_count: 0,
        completed_count: 0,
        failed_count: 0,
        cancelled_count: 0,
        overall_progress_percent: 0,
        total_duration_seconds: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        completed_at: null,
      });
      setItems([]);
      setPhase("active");
      watchBatch(created.batch_id);
    } catch (err) {
      setError(
        err instanceof ApiError ? err : new ApiError("unknown_error", "Could not start the batch download.")
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleCancel = async () => {
    if (!batch || isCancelling) return;
    setIsCancelling(true);
    try {
      await apiCancelBatch(batch.batch_id);
    } catch {
      // the stream will reflect the true final state regardless
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRetry = async (videoId: string) => {
    if (!batch) return;
    setRetryingIds((prev) => new Set(prev).add(videoId));
    try {
      await retryBatchItem(batch.batch_id, videoId);
      setPhase("active");
      watchBatch(batch.batch_id);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("unknown_error", "Could not retry this item."));
    } finally {
      setRetryingIds((prev) => {
        const next = new Set(prev);
        next.delete(videoId);
        return next;
      });
    }
  };

  const handleReset = () => {
    stopWatching();
    clearPersistedBatchId();
    onReset();
  };

  if (error && phase === "selecting" && !playlist) {
    return <ErrorState message={error.message} onRetry={onReset} retryLabel="Back to URL" />;
  }

  if (phase === "active" || phase === "done") {
    if (!batch) {
      return (
        <div className="flex items-center gap-2 py-8 text-sm text-text-tertiary">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading batch...
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-5">
        {error && <ErrorState message={error.message} />}
        <BatchProgressView
          batch={batch}
          items={items}
          isActive={phase === "active"}
          onCancel={handleCancel}
          isCancelling={isCancelling}
          onRetry={handleRetry}
          retryingIds={retryingIds}
          onReset={handleReset}
        />
      </div>
    );
  }

  if (!playlist) return null;

  const totalSelectedDuration = playlist.items
    .filter((i) => selectedIds.has(i.video_id))
    .reduce((sum, i) => sum + (i.duration_seconds ?? 0), 0);

  return (
    <div className="flex flex-col gap-5">
      <PlaylistHeader playlist={playlist} selectedCount={selectedIds.size} onBack={onReset} />

      {error && <ErrorState message={error.message} />}

      <PlaylistItemList
        items={playlist.items}
        selectedIds={selectedIds}
        onToggle={toggleItem}
        onSelectMany={selectMany}
        onClear={clearSelection}
        disabled={isCreating}
      />

      {playlist.quality_options.length > 0 && (
        <QualityTierSelector
          options={playlist.quality_options}
          selectedId={qualityId}
          onSelect={setQualityId}
          disabled={isCreating}
        />
      )}

      <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
        <p className="text-xs text-text-tertiary">
          {selectedIds.size} item{selectedIds.size === 1 ? "" : "s"} selected
          {totalSelectedDuration > 0 ? ` · ~${formatDuration(totalSelectedDuration)} total` : ""}
        </p>
        <button
          type="button"
          onClick={handleStartBatch}
          disabled={selectedIds.size === 0 || !qualityId || isCreating}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-[0_0_20px_var(--accent-glow)] transition-all duration-200 hover:bg-accent-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
        >
          {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Download {selectedIds.size || ""}
        </button>
      </div>
    </div>
  );
}
