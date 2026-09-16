import { Archive, Loader2, RotateCcw, X } from "lucide-react";
import { getArchiveUrl } from "@/lib/api-client";
import type { BatchItemStatus, BatchStatusResponse } from "@/lib/types";
import { BatchItemRow } from "./batch-item-row";

interface BatchProgressViewProps {
  batch: BatchStatusResponse;
  items: BatchItemStatus[];
  isActive: boolean;
  onCancel: () => void;
  isCancelling: boolean;
  onRetry: (videoId: string) => void;
  retryingIds: Set<string>;
  onReset: () => void;
}

export function BatchProgressView({
  batch,
  items,
  isActive,
  onCancel,
  isCancelling,
  onRetry,
  retryingIds,
  onReset,
}: BatchProgressViewProps) {
  const hasCompleted = batch.completed_count > 0;

  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-medium text-text-primary" aria-live="polite">
            {isActive && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />}
            {summaryLabel(batch, isActive)}
          </span>
          <span className="text-sm tabular-nums text-text-secondary">
            {Math.round(batch.overall_progress_percent)}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={summaryLabel(batch, isActive)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(batch.overall_progress_percent)}
          className="h-2 w-full overflow-hidden rounded-full bg-surface-raised"
        >
          <div
            className="h-full rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)] transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(batch.overall_progress_percent, 2)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-tertiary">
          <span>{batch.completed_count} completed</span>
          {batch.active_count > 0 && <span>{batch.active_count} downloading</span>}
          {batch.queued_count > 0 && <span>{batch.queued_count} queued</span>}
          {batch.failed_count > 0 && <span className="text-danger">{batch.failed_count} failed</span>}
          {batch.cancelled_count > 0 && <span>{batch.cancelled_count} cancelled</span>}
        </div>
      </div>

      <div className="max-h-96 divide-y divide-border overflow-y-auto rounded-xl border border-border">
        {items.map((item, index) => (
          <div key={item.job_id || item.video_id} className="stagger-item" style={{ "--stagger-index": Math.min(index, 10) } as React.CSSProperties}>
            <BatchItemRow item={item} onRetry={onRetry} isRetrying={retryingIds.has(item.video_id)} />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        {hasCompleted && (
          <a
            href={getArchiveUrl(batch.batch_id)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-[0_0_20px_var(--accent-glow)] transition-all duration-200 hover:bg-accent-hover active:scale-[0.97]"
          >
            <Archive className="h-4 w-4" />
            Download {batch.completed_count} of {batch.total_items} as ZIP
          </a>
        )}

        {isActive ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={isCancelling}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border-strong px-4 py-2.5 text-sm font-medium text-text-secondary transition-all duration-200 hover:border-danger hover:text-danger active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100"
          >
            <X className="h-4 w-4" />
            {isCancelling ? "Cancelling..." : "Cancel batch"}
          </button>
        ) : (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border-strong px-4 py-2.5 text-sm font-medium text-text-secondary transition-all duration-200 hover:border-text-tertiary hover:text-text-primary active:scale-[0.97]"
          >
            <RotateCcw className="h-4 w-4" />
            Start another
          </button>
        )}
      </div>
    </div>
  );
}

function summaryLabel(batch: BatchStatusResponse, isActive: boolean): string {
  if (isActive) return "Downloading playlist items";
  switch (batch.status) {
    case "completed":
      return "All items downloaded";
    case "completed_with_errors":
      return "Finished with some errors";
    case "failed":
      return "Batch failed";
    case "cancelled":
      return "Batch cancelled";
    default:
      return "Processing";
  }
}
