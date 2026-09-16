from __future__ import annotations

import asyncio
import json
import re

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, StreamingResponse

from app.core.config import settings
from app.core.errors import RateLimitedError
from app.core.rate_limit import batch_limiter
from app.schemas.batch import (
    BatchItemsResponse,
    BatchItemStatus,
    BatchStatusResponse,
    CreateBatchRequest,
    CreateBatchResponse,
)
from app.schemas.downloads import JobErrorInfo
from app.services import archive_service, batch_service, download_service

router = APIRouter(prefix="/api/batches", tags=["batches"])

_BATCH_TERMINAL_STATUSES = {"completed", "completed_with_errors", "failed", "cancelled"}


def _item_status(video_id: str, job: download_service.Job | None) -> BatchItemStatus:
    if job is None:
        return BatchItemStatus(
            job_id="",
            video_id=video_id,
            index=-1,
            status="expired",
            stage="error",
            error=JobErrorInfo(code="job_not_found", message="This item's job could not be found."),
        )

    return BatchItemStatus(
        job_id=job.job_id,
        video_id=video_id,
        index=job.playlist_index if job.playlist_index is not None else -1,
        title=job.title,
        status=job.status,  # type: ignore[arg-type]
        stage=job.stage,  # type: ignore[arg-type]
        progress_percent=job.progress_percent,
        speed_bytes_per_second=job.speed_bytes_per_second,
        eta_seconds=job.eta_seconds,
        output_filename=job.output_filename,
        output_size_bytes=job.output_size_bytes,
        error=JobErrorInfo(code=job.error.code, message=job.error.message) if job.error else None,
        retry_count=job.retry_count,
        can_retry=job.status == "failed" and job.retry_count < settings.max_retry_attempts,
    )


def _batch_to_response(batch: batch_service.Batch) -> BatchStatusResponse:
    summary = batch_service.compute_summary(batch)
    return BatchStatusResponse(
        batch_id=batch.batch_id,
        status=summary["status"],  # type: ignore[arg-type]
        playlist_title=batch.playlist_title,
        total_items=batch.total_items,
        queued_count=summary["queued_count"],
        active_count=summary["active_count"],
        completed_count=summary["completed_count"],
        failed_count=summary["failed_count"],
        cancelled_count=summary["cancelled_count"],
        overall_progress_percent=summary["overall_progress_percent"],
        total_duration_seconds=batch.total_duration_seconds,
        created_at=batch_service.iso(batch.created_at),
        updated_at=batch_service.iso(batch.updated_at),
        completed_at=batch_service.iso(batch.completed_at) if batch.completed_at else None,
    )


def _items_response(batch: batch_service.Batch) -> BatchItemsResponse:
    items = [
        _item_status(video_id, download_service.get_job_or_none(batch.item_job_ids[video_id]))
        for video_id in batch.item_order
    ]
    return BatchItemsResponse(batch_id=batch.batch_id, items=items)


def _safe_archive_filename(title: str) -> str:
    cleaned = re.sub(r"[^\w\s.\-()]", "", title, flags=re.UNICODE).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return (cleaned or "clipforge-playlist")[:80].rstrip(" .")


@router.post("", response_model=CreateBatchResponse, status_code=202)
def create_batch(payload: CreateBatchRequest, request: Request) -> CreateBatchResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not batch_limiter.check(
        client_ip, settings.rate_limit_batch_per_window, settings.rate_limit_window_seconds
    ):
        raise RateLimitedError("Too many requests. Please wait a moment and try again.")

    batch = batch_service.create_batch(payload.playlist_reference, payload.quality_id, payload.video_ids)
    summary = batch_service.compute_summary(batch)
    return CreateBatchResponse(
        batch_id=batch.batch_id, status=summary["status"], item_count=batch.total_items  # type: ignore[arg-type]
    )


@router.get("/{batch_id}", response_model=BatchStatusResponse)
def get_batch(batch_id: str) -> BatchStatusResponse:
    batch = batch_service.get_batch(batch_id)
    return _batch_to_response(batch)


@router.get("/{batch_id}/items", response_model=BatchItemsResponse)
def get_batch_items(batch_id: str) -> BatchItemsResponse:
    batch = batch_service.get_batch(batch_id)
    return _items_response(batch)


@router.post("/{batch_id}/cancel", response_model=BatchStatusResponse)
def cancel_batch(batch_id: str) -> BatchStatusResponse:
    batch = batch_service.cancel_batch(batch_id)
    return _batch_to_response(batch)


@router.post("/{batch_id}/items/{video_id}/retry", status_code=202)
def retry_batch_item(batch_id: str, video_id: str) -> dict:
    new_job = batch_service.retry_item(batch_id, video_id)
    return {"job_id": new_job.job_id, "status": new_job.status}


@router.get("/{batch_id}/events")
async def stream_batch_events(batch_id: str) -> StreamingResponse:
    batch_service.get_batch(batch_id)  # validate existence before the stream starts

    async def event_generator():
        last_payload: str | None = None
        while True:
            try:
                batch = batch_service.get_batch(batch_id)
            except Exception:  # noqa: BLE001 - batch vanished after retention cleanup
                break

            status_payload = _batch_to_response(batch)
            items_payload = _items_response(batch)
            combined = {
                "batch": status_payload.model_dump(),
                "items": [item.model_dump() for item in items_payload.items],
            }
            payload = json.dumps(combined)

            if payload != last_payload:
                yield f"data: {payload}\n\n"
                last_payload = payload

            if status_payload.status in _BATCH_TERMINAL_STATUSES:
                break

            await asyncio.sleep(0.75)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.get("/{batch_id}/archive")
def download_archive(batch_id: str) -> FileResponse:
    batch = batch_service.get_batch(batch_id)
    archive_path = archive_service.get_or_build_archive(batch)
    filename = f"{_safe_archive_filename(batch.playlist_title)}.zip"
    return FileResponse(
        path=archive_path,
        filename=filename,
        media_type="application/zip",
        headers={"Cache-Control": "private, no-store"},
    )
