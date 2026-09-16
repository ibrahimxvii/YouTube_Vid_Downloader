"use client";

import { Download, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cancelJob,
  createDownloadJob,
  fetchMetadata,
  fetchPlaylistMetadata,
  getDownloadFileUrl,
  subscribeToJobEvents,
} from "@/lib/api-client";
import { getPersistedBatchId } from "@/lib/storage";
import { looksLikePlaylistUrl, looksLikeSupportedUrl } from "@/lib/validators";
import {
  ApiError,
  type JobStatusResponse,
  type MetadataResponse,
  type PlaylistMetadataResponse,
} from "@/lib/types";
import { PlaylistFlow } from "../playlist/playlist-flow";
import { DownloadProgress } from "./download-progress";
import { DownloadResult } from "./download-result";
import { ErrorState } from "./error-state";
import { FormatSelector } from "./format-selector";
import { UrlInput } from "./url-input";
import { VideoPreview } from "./video-preview";

type Phase = "idle" | "analyzing" | "ready" | "downloading" | "completed";
type Mode = "single" | "playlist" | null;

export function DownloaderShell() {
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [metadata, setMetadata] = useState<MetadataResponse | null>(null);
  const [selectedFormatId, setSelectedFormatId] = useState<string | null>(null);
  const [job, setJob] = useState<JobStatusResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [isStartingDownload, setIsStartingDownload] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const [mode, setMode] = useState<Mode>(null);
  const [playlistMetadata, setPlaylistMetadata] = useState<PlaylistMetadataResponse | null>(null);
  const [resumeBatchId, setResumeBatchId] = useState<string | null>(null);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      unsubscribeRef.current?.();
    };
  }, []);

  useEffect(() => {
    // localStorage only exists client-side, so a batch resumed from a previous
    // session can only be detected after mount - this is the one legitimate
    // case for setState-in-effect (hydrating from an external browser store).
    const persisted = getPersistedBatchId();
    if (persisted) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode("playlist");
      setResumeBatchId(persisted);
    }
  }, []);

  const stopWatchingJob = () => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
  };

  const handleAnalyze = async () => {
    if (phase === "analyzing") return;

    const trimmed = url.trim();
    const isPlaylist = looksLikePlaylistUrl(trimmed);

    if (!isPlaylist && !looksLikeSupportedUrl(trimmed)) {
      setError(new ApiError("invalid_url", "Enter a valid youtube.com or youtu.be link."));
      return;
    }

    setPhase("analyzing");
    setError(null);

    if (isPlaylist) {
      try {
        const data = await fetchPlaylistMetadata(trimmed);
        setMetadata(null);
        setJob(null);
        setPlaylistMetadata(data);
        setResumeBatchId(null);
        setMode("playlist");
        setPhase("idle");
      } catch (err) {
        setError(err instanceof ApiError ? err : new ApiError("unknown_error", "Something went wrong."));
        setPhase("idle");
      }
      return;
    }

    try {
      const data = await fetchMetadata(trimmed);
      setPlaylistMetadata(null);
      setMode("single");
      setMetadata(data);
      const recommended = data.formats.find((f) => f.recommended) ?? data.formats[0] ?? null;
      setSelectedFormatId(recommended?.format_id ?? null);
      setPhase("ready");
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError("unknown_error", "Something went wrong."));
      setPhase("idle");
    }
  };

  const handleJobUpdate = (updatedJob: JobStatusResponse) => {
    setJob(updatedJob);

    if (updatedJob.status === "completed") {
      stopWatchingJob();
      setPhase("completed");
      return;
    }

    if (["failed", "cancelled", "expired"].includes(updatedJob.status)) {
      stopWatchingJob();
      const message =
        updatedJob.status === "cancelled"
          ? "Download cancelled."
          : (updatedJob.error?.message ?? "The download failed. Please try again.");
      setError(new ApiError(updatedJob.error?.code ?? "download_failed", message));
      setJob(null);
      setPhase("ready");
    }
  };

  const handleStartDownload = async () => {
    if (!metadata || !selectedFormatId || isStartingDownload || phase === "downloading") return;

    setIsStartingDownload(true);
    setError(null);

    try {
      const created = await createDownloadJob(metadata.media_reference, selectedFormatId);
      setJob({
        job_id: created.job_id,
        status: created.status,
        stage: "queued",
        progress_percent: null,
        speed_bytes_per_second: null,
        eta_seconds: null,
        downloaded_bytes: null,
        total_bytes: null,
        title: metadata.title,
        output_filename: null,
        output_size_bytes: null,
        error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      setPhase("downloading");
      unsubscribeRef.current = subscribeToJobEvents(created.job_id, handleJobUpdate, (streamErr) => {
        setError(streamErr);
        setJob(null);
        setPhase("ready");
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err : new ApiError("unknown_error", "Could not start the download.")
      );
    } finally {
      setIsStartingDownload(false);
    }
  };

  const handleCancel = async () => {
    if (!job || isCancelling) return;
    setIsCancelling(true);
    try {
      await cancelJob(job.job_id);
    } catch {
      // The job stream will reflect the true final state regardless.
    } finally {
      setIsCancelling(false);
    }
  };

  const handleReset = () => {
    stopWatchingJob();
    setUrl("");
    setMetadata(null);
    setSelectedFormatId(null);
    setJob(null);
    setError(null);
    setPhase("idle");
    setMode(null);
    setPlaylistMetadata(null);
    setResumeBatchId(null);
  };

  const handleRetry = () => {
    setError(null);
    if (error?.code === "media_reference_expired" || !metadata) {
      handleAnalyze();
    } else {
      handleStartDownload();
    }
  };

  const showFormatStep =
    mode === "single" &&
    metadata !== null &&
    (phase === "ready" || phase === "downloading" || phase === "completed");
  const showPlaylist = mode === "playlist" && (playlistMetadata !== null || resumeBatchId !== null);

  return (
    <div className="glass-panel-elevated rounded-3xl px-5 py-6 text-left sm:px-8 sm:py-8">
      <UrlInput
        value={url}
        onChange={setUrl}
        onSubmit={handleAnalyze}
        isSubmitting={phase === "analyzing"}
        hasError={Boolean(error)}
      />

      {error && (
        <div className="mt-4">
          <ErrorState id="url-error" message={error.message} onRetry={handleRetry} />
        </div>
      )}

      {showPlaylist && (
        <div className="mt-6 border-t border-border pt-6">
          <PlaylistFlow playlist={playlistMetadata} resumeBatchId={resumeBatchId} onReset={handleReset} />
        </div>
      )}

      {showFormatStep && metadata && (
        <div className="mt-6 flex flex-col gap-6 border-t border-border pt-6">
          <VideoPreview metadata={metadata} />

          {phase === "ready" && (
            <>
              <FormatSelector
                formats={metadata.formats}
                selectedFormatId={selectedFormatId}
                onSelect={setSelectedFormatId}
              />
              <button
                type="button"
                onClick={handleStartDownload}
                disabled={!selectedFormatId || isStartingDownload}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-[0_0_20px_var(--accent-glow)] transition-all duration-200 hover:bg-accent-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
              >
                {isStartingDownload ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Start download
              </button>
            </>
          )}

          {phase === "downloading" && job && (
            <DownloadProgress job={job} onCancel={handleCancel} isCancelling={isCancelling} />
          )}

          {phase === "completed" && job && (
            <DownloadResult
              filename={job.output_filename ?? "clipforge-download"}
              sizeBytes={job.output_size_bytes}
              fileUrl={getDownloadFileUrl(job.job_id)}
              onReset={handleReset}
            />
          )}
        </div>
      )}
    </div>
  );
}
