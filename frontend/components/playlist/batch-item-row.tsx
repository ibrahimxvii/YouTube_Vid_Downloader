import { AlertTriangle, CheckCircle2, Clock, Download, Loader2, RotateCcw, XCircle } from "lucide-react";
import { getDownloadFileUrl } from "@/lib/api-client";
import { formatBytes, formatSpeed } from "@/lib/format";
import type { BatchItemStatus } from "@/lib/types";

interface BatchItemRowProps {
  item: BatchItemStatus;
  onRetry: (videoId: string) => void;
  isRetrying: boolean;
}

export function BatchItemRow({ item, onRetry, isRetrying }: BatchItemRowProps) {
  return (
    <div className="flex items-center gap-3 px-2 py-2.5">
      <StatusIcon status={item.status} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-text-primary" title={item.title ?? item.video_id}>
          {item.title ?? item.video_id}
        </p>
        <p className="text-xs text-text-tertiary">
          {statusLine(item)}
        </p>
        {item.status === "downloading" && item.progress_percent !== null && (
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${Math.max(item.progress_percent, 3)}%` }}
            />
          </div>
        )}
      </div>

      {item.status === "completed" && (
        <a
          href={getDownloadFileUrl(item.job_id)}
          download={item.output_filename ?? undefined}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-border-strong px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-text-tertiary hover:text-text-primary"
        >
          <Download className="h-3 w-3" aria-hidden="true" />
          Save
        </a>
      )}

      {item.can_retry && (
        <button
          type="button"
          onClick={() => onRetry(item.video_id)}
          disabled={isRetrying}
          aria-label={`Retry ${item.title ?? "download"}`}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-border-strong px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-text-tertiary hover:text-text-primary disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
          {isRetrying ? "Retrying..." : "Retry"}
        </button>
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: BatchItemStatus["status"] }) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />;
    case "failed":
    case "expired":
      return <AlertTriangle className="h-4 w-4 shrink-0 text-danger" />;
    case "cancelled":
      return <XCircle className="h-4 w-4 shrink-0 text-text-tertiary" />;
    case "downloading":
    case "processing":
      return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />;
    default:
      return <Clock className="h-4 w-4 shrink-0 text-text-tertiary" />;
  }
}

function statusLine(item: BatchItemStatus): string {
  switch (item.status) {
    case "queued":
      return "Waiting in queue";
    case "downloading": {
      const speed = formatSpeed(item.speed_bytes_per_second);
      const pct = item.progress_percent !== null ? `${Math.round(item.progress_percent)}%` : "";
      return [pct, speed].filter(Boolean).join(" · ") || "Downloading";
    }
    case "processing":
      return item.stage === "merging" ? "Processing video and audio" : "Finalizing";
    case "completed":
      return formatBytes(item.output_size_bytes);
    case "failed":
      return item.error?.message ?? "This item failed to download.";
    case "cancelled":
      return "Cancelled";
    case "expired":
      return item.error?.message ?? "This item timed out.";
    default:
      return "";
  }
}
