from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.downloads import JobErrorInfo, JobStage
from app.schemas.downloads import JobStatus as ItemJobStatus

BatchStatus = Literal["queued", "processing", "completed", "completed_with_errors", "failed", "cancelled"]


class CreateBatchRequest(BaseModel):
    playlist_reference: str = Field(..., min_length=1, max_length=128)
    quality_id: str = Field(..., min_length=1, max_length=32)
    video_ids: list[str] = Field(..., min_length=1)


class CreateBatchResponse(BaseModel):
    batch_id: str
    status: BatchStatus
    item_count: int


class BatchItemStatus(BaseModel):
    job_id: str
    video_id: str
    index: int
    title: str | None = None
    status: ItemJobStatus
    stage: JobStage
    progress_percent: float | None = None
    speed_bytes_per_second: float | None = None
    eta_seconds: float | None = None
    output_filename: str | None = None
    output_size_bytes: int | None = None
    error: JobErrorInfo | None = None
    retry_count: int = 0
    can_retry: bool = False


class BatchStatusResponse(BaseModel):
    batch_id: str
    status: BatchStatus
    playlist_title: str
    total_items: int
    queued_count: int
    active_count: int
    completed_count: int
    failed_count: int
    cancelled_count: int
    overall_progress_percent: float
    total_duration_seconds: float | None = None
    created_at: str
    updated_at: str
    completed_at: str | None = None


class BatchItemsResponse(BaseModel):
    batch_id: str
    items: list[BatchItemStatus]
