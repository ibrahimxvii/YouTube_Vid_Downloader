from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

JobStatus = Literal[
    "queued",
    "downloading",
    "processing",
    "completed",
    "failed",
    "cancelled",
    "expired",
]

JobStage = Literal["queued", "downloading", "merging", "finalizing", "done", "error"]


class CreateDownloadRequest(BaseModel):
    media_reference: str = Field(..., min_length=1, max_length=128)
    format_id: str = Field(..., min_length=1, max_length=64)


class CreateDownloadResponse(BaseModel):
    job_id: str
    status: JobStatus


class JobErrorInfo(BaseModel):
    code: str
    message: str


class JobStatusResponse(BaseModel):
    job_id: str
    status: JobStatus
    stage: JobStage
    progress_percent: float | None = None
    speed_bytes_per_second: float | None = None
    eta_seconds: float | None = None
    downloaded_bytes: int | None = None
    total_bytes: int | None = None
    title: str | None = None
    output_filename: str | None = None
    output_size_bytes: int | None = None
    error: JobErrorInfo | None = None
    created_at: str
    updated_at: str
