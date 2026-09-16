import { Loader2, X } from "lucide-react";
import { formatEta, formatSpeed } from "@/lib/format";
import type { JobStatusResponse } from "@/lib/types";

interface DownloadProgressProps {
  job: JobStatusResponse;
  onCancel: () => void;
  isCancelling: boolean;
}

const STAGE_LABEL: Record<JobStatusResponse["stage"], string> = {
  queued: "Waiting in queue",
  downloading: "Downloading",
  merging: "Processing video and audio",
  finalizing: "Finalizing",
  done: "Done",
  error: "Stopping",
};

export function DownloadProgress({ job, onCancel, isCancelling }: DownloadProgressProps) {
  const percent = job.progress_percent;
  const isIndeterminate = percent === null;
  const speed = formatSpeed(job.speed_bytes_per_second);
  const eta = formatEta(job.eta_seconds);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-solid p-4 animate-fade-in-up">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium text-text-primary" aria-live="polite">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
          {STAGE_LABEL[job.stage]}
        </span>
        <span className="text-sm tabular-nums text-text-secondary">
          {isIndeterminate ? "" : `${Math.round(percent)}%`}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={STAGE_LABEL[job.stage]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isIndeterminate ? undefined : Math.round(percent)}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-raised"
      >
        {isIndeterminate ? (
          <div className="skeleton h-full w-full" />
        ) : (
          <div
            className="h-full rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)] transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(percent, 3)}%` }}
          />
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-text-tertiary">
        <span>
          {speed}
          {speed && eta ? " · " : ""}
          {eta}
        </span>
        <button
          type="button"
          onClick={onCancel}
          disabled={isCancelling}
          className="inline-flex items-center gap-1 text-text-tertiary transition-colors hover:text-danger active:scale-[0.97] disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          {isCancelling ? "Cancelling..." : "Cancel"}
        </button>
      </div>
    </div>
  );
}
