import type {
  ApiErrorPayload,
  BatchEventPayload,
  BatchItemsResponse,
  BatchStatusResponse,
  CreateBatchResponse,
  CreateDownloadResponse,
  JobStatusResponse,
  MetadataResponse,
  PlaylistMetadataResponse,
} from "./types";
import { ApiError } from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function parseErrorResponse(response: Response): Promise<never> {
  let payload: ApiErrorPayload | null = null;
  try {
    payload = await response.json();
  } catch {
    // response body wasn't JSON; fall through to generic error below
  }

  if (payload?.error) {
    throw new ApiError(payload.error.code, payload.error.message);
  }

  throw new ApiError(
    "network_error",
    `Request failed with status ${response.status}. Please try again.`
  );
}

export async function fetchMetadata(url: string): Promise<MetadataResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/metadata`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Could not reach the server. Check your connection and try again."
    );
  }

  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

export async function createDownloadJob(
  mediaReference: string,
  formatId: string
): Promise<CreateDownloadResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/downloads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_reference: mediaReference, format_id: formatId }),
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Could not reach the server. Check your connection and try again."
    );
  }

  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Could not reach the server. Check your connection and try again."
    );
  }

  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

async function getJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new ApiError(
      "network_error",
      "Could not reach the server. Check your connection and try again."
    );
  }

  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

export async function fetchPlaylistMetadata(url: string): Promise<PlaylistMetadataResponse> {
  return postJson("/api/playlists/metadata", { url });
}

export async function createBatch(
  playlistReference: string,
  qualityId: string,
  videoIds: string[]
): Promise<CreateBatchResponse> {
  return postJson("/api/batches", {
    playlist_reference: playlistReference,
    quality_id: qualityId,
    video_ids: videoIds,
  });
}

export async function getBatchStatus(batchId: string): Promise<BatchStatusResponse> {
  return getJson(`/api/batches/${batchId}`);
}

export async function getBatchItems(batchId: string): Promise<BatchItemsResponse> {
  return getJson(`/api/batches/${batchId}/items`);
}

export async function cancelBatch(batchId: string): Promise<BatchStatusResponse> {
  return postJson(`/api/batches/${batchId}/cancel`, {});
}

export async function retryBatchItem(
  batchId: string,
  videoId: string
): Promise<{ job_id: string; status: string }> {
  return postJson(`/api/batches/${batchId}/items/${videoId}/retry`, {});
}

export function getArchiveUrl(batchId: string): string {
  return `${API_BASE_URL}/api/batches/${batchId}/archive`;
}

const BATCH_TERMINAL_STATUSES = new Set([
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
]);

/**
 * Subscribes to real batch progress (aggregate + per-item) via SSE, falling
 * back to polling if the stream can't be established or drops. Returns an
 * unsubscribe function.
 */
export function subscribeToBatchEvents(
  batchId: string,
  onUpdate: (payload: BatchEventPayload) => void,
  onError?: (error: ApiError) => void
): () => void {
  let cancelled = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let eventSource: EventSource | null = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const poll = async () => {
    if (cancelled) return;
    try {
      const [batch, itemsResponse] = await Promise.all([
        getBatchStatus(batchId),
        getBatchItems(batchId),
      ]);
      if (cancelled) return;
      onUpdate({ batch, items: itemsResponse.items });
      if (!BATCH_TERMINAL_STATUSES.has(batch.status)) {
        pollTimer = setTimeout(poll, 1500);
      }
    } catch (err) {
      if (cancelled) return;
      onError?.(err instanceof ApiError ? err : new ApiError("network_error", "Lost connection to the server."));
    }
  };

  try {
    eventSource = new EventSource(`${API_BASE_URL}/api/batches/${batchId}/events`);

    eventSource.onmessage = (event) => {
      if (cancelled) return;
      try {
        const payload = JSON.parse(event.data) as BatchEventPayload;
        onUpdate(payload);
        if (BATCH_TERMINAL_STATUSES.has(payload.batch.status)) {
          eventSource?.close();
        }
      } catch {
        // ignore malformed frame, next one will arrive shortly
      }
    };

    eventSource.onerror = () => {
      if (cancelled) return;
      eventSource?.close();
      eventSource = null;
      poll();
    };
  } catch {
    poll();
  }

  return () => {
    cancelled = true;
    stopPolling();
    eventSource?.close();
  };
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/api/downloads/${jobId}`);
  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

export async function cancelJob(jobId: string): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/api/downloads/${jobId}`, {
    method: "DELETE",
  });
  if (!response.ok) return parseErrorResponse(response);
  return response.json();
}

export function getDownloadFileUrl(jobId: string): string {
  return `${API_BASE_URL}/api/downloads/${jobId}/file`;
}

const TERMINAL_STATUSES = new Set(["completed", "failed", "cancelled", "expired"]);

/**
 * Subscribes to real job progress via SSE, falling back to polling the status
 * endpoint if the EventSource connection cannot be established or drops. Returns
 * an unsubscribe function.
 */
export function subscribeToJobEvents(
  jobId: string,
  onUpdate: (job: JobStatusResponse) => void,
  onError?: (error: ApiError) => void
): () => void {
  let cancelled = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let eventSource: EventSource | null = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const poll = async () => {
    if (cancelled) return;
    try {
      const job = await getJobStatus(jobId);
      if (cancelled) return;
      onUpdate(job);
      if (!TERMINAL_STATUSES.has(job.status)) {
        pollTimer = setTimeout(poll, 1500);
      }
    } catch (err) {
      if (cancelled) return;
      onError?.(err instanceof ApiError ? err : new ApiError("network_error", "Lost connection to the server."));
    }
  };

  try {
    eventSource = new EventSource(`${API_BASE_URL}/api/downloads/${jobId}/events`);

    eventSource.onmessage = (event) => {
      if (cancelled) return;
      try {
        const job = JSON.parse(event.data) as JobStatusResponse;
        onUpdate(job);
        if (TERMINAL_STATUSES.has(job.status)) {
          eventSource?.close();
        }
      } catch {
        // ignore malformed frame, next one will arrive shortly
      }
    };

    eventSource.onerror = () => {
      if (cancelled) return;
      eventSource?.close();
      eventSource = null;
      // Fall back to polling if the stream drops before completion.
      poll();
    };
  } catch {
    poll();
  }

  return () => {
    cancelled = true;
    stopPolling();
    eventSource?.close();
  };
}
