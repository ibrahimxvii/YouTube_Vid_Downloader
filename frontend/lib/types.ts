export type ContentType = "video" | "short";
export type FormatKind = "combined" | "video" | "audio";

export interface FormatOption {
  format_id: string;
  kind: FormatKind;
  label: string;
  ext: string;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  vcodec: string | null;
  acodec: string | null;
  filesize_bytes: number | null;
  filesize_approximate: boolean;
  requires_merge: boolean;
  recommended: boolean;
}

export interface MetadataResponse {
  media_reference: string;
  source_url: string;
  title: string;
  channel: string | null;
  duration_seconds: number | null;
  thumbnail_url: string | null;
  content_type: ContentType;
  formats: FormatOption[];
  expires_at: string;
}

export type JobStatus =
  | "queued"
  | "downloading"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired";

export type JobStage = "queued" | "downloading" | "merging" | "finalizing" | "done" | "error";

export interface JobErrorInfo {
  code: string;
  message: string;
}

export interface JobStatusResponse {
  job_id: string;
  status: JobStatus;
  stage: JobStage;
  progress_percent: number | null;
  speed_bytes_per_second: number | null;
  eta_seconds: number | null;
  downloaded_bytes: number | null;
  total_bytes: number | null;
  title: string | null;
  output_filename: string | null;
  output_size_bytes: number | null;
  error: JobErrorInfo | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDownloadResponse {
  job_id: string;
  status: JobStatus;
}

export type PlaylistItemStatus = "available" | "unavailable";
export type QualityKind = "video" | "audio";

export interface QualityOption {
  id: string;
  label: string;
  height: number | null;
  kind: QualityKind;
  recommended: boolean;
}

export interface PlaylistItem {
  index: number;
  video_id: string;
  title: string;
  duration_seconds: number | null;
  thumbnail_url: string | null;
  status: PlaylistItemStatus;
  unavailable_reason: string | null;
}

export interface PlaylistMetadataResponse {
  playlist_reference: string;
  source_url: string;
  title: string;
  channel: string | null;
  thumbnail_url: string | null;
  total_items: number;
  returned_items: number;
  available_count: number;
  unavailable_count: number;
  truncated: boolean;
  items: PlaylistItem[];
  quality_options: QualityOption[];
  expires_at: string;
}

export type BatchStatus =
  | "queued"
  | "processing"
  | "completed"
  | "completed_with_errors"
  | "failed"
  | "cancelled";

export interface CreateBatchResponse {
  batch_id: string;
  status: BatchStatus;
  item_count: number;
}

export interface BatchStatusResponse {
  batch_id: string;
  status: BatchStatus;
  playlist_title: string;
  total_items: number;
  queued_count: number;
  active_count: number;
  completed_count: number;
  failed_count: number;
  cancelled_count: number;
  overall_progress_percent: number;
  total_duration_seconds: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface BatchItemStatus {
  job_id: string;
  video_id: string;
  index: number;
  title: string | null;
  status: JobStatus;
  stage: JobStage;
  progress_percent: number | null;
  speed_bytes_per_second: number | null;
  eta_seconds: number | null;
  output_filename: string | null;
  output_size_bytes: number | null;
  error: JobErrorInfo | null;
  retry_count: number;
  can_retry: boolean;
}

export interface BatchItemsResponse {
  batch_id: string;
  items: BatchItemStatus[];
}

export interface BatchEventPayload {
  batch: BatchStatusResponse;
  items: BatchItemStatus[];
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "ApiError";
  }
}
