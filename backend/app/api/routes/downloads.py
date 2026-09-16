from __future__ import annotations

import asyncio

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, StreamingResponse

from app.core.config import settings
from app.core.errors import JobNotReadyError, RateLimitedError
from app.core.rate_limit import download_limiter
from app.schemas.downloads import (
    CreateDownloadRequest,
    CreateDownloadResponse,
    JobErrorInfo,
    JobStatusResponse,
)
from app.services import download_service

router = APIRouter(prefix="/api/downloads", tags=["downloads"])


def _job_to_response(job: download_service.Job) -> JobStatusResponse:
    return JobStatusResponse(
        job_id=job.job_id,
        status=job.status,  # type: ignore[arg-type]
        stage=job.stage,  # type: ignore[arg-type]
        progress_percent=job.progress_percent,
        speed_bytes_per_second=job.speed_bytes_per_second,
        eta_seconds=job.eta_seconds,
        downloaded_bytes=job.downloaded_bytes,
        total_bytes=job.total_bytes,
        title=job.title,
        output_filename=job.output_filename,
        output_size_bytes=job.output_size_bytes,
        error=JobErrorInfo(code=job.error.code, message=job.error.message) if job.error else None,
        created_at=download_service.iso(job.created_at),
        updated_at=download_service.iso(job.updated_at),
    )


@router.post("", response_model=CreateDownloadResponse, status_code=202)
def create_download(payload: CreateDownloadRequest, request: Request) -> CreateDownloadResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not download_limiter.check(
        client_ip, settings.rate_limit_download_per_window, settings.rate_limit_window_seconds
    ):
        raise RateLimitedError("Too many download requests. Please wait a moment and try again.")

    job = download_service.create_job(payload.media_reference, payload.format_id)
    return CreateDownloadResponse(job_id=job.job_id, status=job.status)  # type: ignore[arg-type]


@router.get("/{job_id}", response_model=JobStatusResponse)
def get_download_status(job_id: str) -> JobStatusResponse:
    job = download_service.get_job(job_id)
    return _job_to_response(job)


@router.delete("/{job_id}", response_model=JobStatusResponse)
def cancel_download(job_id: str) -> JobStatusResponse:
    job = download_service.cancel_job(job_id)
    return _job_to_response(job)


@router.post("/{job_id}/retry", response_model=CreateDownloadResponse, status_code=202)
def retry_download(job_id: str, request: Request) -> CreateDownloadResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not download_limiter.check(
        client_ip, settings.rate_limit_download_per_window, settings.rate_limit_window_seconds
    ):
        raise RateLimitedError("Too many download requests. Please wait a moment and try again.")

    new_job = download_service.retry_job(job_id)
    return CreateDownloadResponse(job_id=new_job.job_id, status=new_job.status)  # type: ignore[arg-type]


@router.get("/{job_id}/events")
async def stream_download_events(job_id: str) -> StreamingResponse:
    download_service.get_job(job_id)  # validate existence before the stream starts

    async def event_generator():
        last_payload: str | None = None
        while True:
            try:
                job = download_service.get_job(job_id)
            except Exception:  # noqa: BLE001 - job vanished after retention cleanup
                break

            payload = _job_to_response(job).model_dump_json()
            if payload != last_payload:
                yield f"data: {payload}\n\n"
                last_payload = payload

            if download_service.is_terminal_status(job.status):
                break

            await asyncio.sleep(0.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.get("/{job_id}/file")
def download_file(job_id: str) -> FileResponse:
    job = download_service.get_job(job_id)
    if job.status != "completed" or job.output_path is None or not job.output_path.exists():
        raise JobNotReadyError("This file isn't ready for download yet.")

    return FileResponse(
        path=job.output_path,
        filename=job.output_filename or job.output_path.name,
        media_type="application/octet-stream",
        headers={"Cache-Control": "private, no-store"},
    )
