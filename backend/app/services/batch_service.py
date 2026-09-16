from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

from app.core.config import settings
from app.core.errors import (
    BatchNotFoundError,
    NoItemsSelectedError,
    QualityUnavailableError,
    ServerBusyError,
    TooManyItemsError,
)
from app.core.logging import get_logger
from app.services import download_service, playlist_extractor
from app.services.format_service import build_format_selector_for_tier

logger = get_logger(__name__)

_TERMINAL_JOB_STATUSES = {"completed", "failed", "cancelled", "expired"}
_ACTIVE_JOB_STATUSES = {"downloading", "processing"}


@dataclass
class Batch:
    batch_id: str
    playlist_reference: str
    playlist_title: str
    quality_id: str
    total_items: int
    total_duration_seconds: float | None
    item_job_ids: dict[str, str] = field(default_factory=dict)  # video_id -> current job_id
    item_order: list[str] = field(default_factory=list)  # video_id in selection order
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    completed_at: float | None = None


_batches: dict[str, Batch] = {}
_batches_lock = threading.Lock()


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def create_batch(playlist_reference: str, quality_id: str, video_ids: list[str]) -> Batch:
    if not video_ids:
        raise NoItemsSelectedError("Select at least one item to download.")
    if len(video_ids) > settings.max_batch_items:
        raise TooManyItemsError(
            f"You can select at most {settings.max_batch_items} items in a single batch."
        )

    cached_playlist = playlist_extractor.get_cached_playlist(playlist_reference)
    if quality_id not in cached_playlist.quality_options:
        raise QualityUnavailableError("The selected quality is not available for this playlist.")

    items_by_id = {item.video_id: item for item in cached_playlist.items}
    # Only items that were actually offered as available get processed; a stale
    # or invalid id from the client is silently dropped rather than failing the
    # whole batch, since the frontend only ever offers available items anyway.
    selected = [items_by_id[vid] for vid in video_ids if vid in items_by_id and items_by_id[vid].is_available]

    if not selected:
        raise NoItemsSelectedError("None of the selected items are available to download.")

    if download_service.count_active_jobs() + len(selected) > download_service.max_tracked_active_jobs():
        raise ServerBusyError(
            "The server is handling too many downloads right now. Please try again "
            "shortly, or select fewer items."
        )

    format_selector = build_format_selector_for_tier(quality_id)

    batch_id = uuid.uuid4().hex
    item_job_ids: dict[str, str] = {}
    item_order: list[str] = []
    total_duration = 0.0
    any_duration_known = False

    try:
        for position, item in enumerate(selected):
            job = download_service.create_batch_job(
                batch_id=batch_id,
                video_id=item.video_id,
                index=position,
                source_url=f"https://www.youtube.com/watch?v={item.video_id}",
                title=item.title,
                format_selector=format_selector,
            )
            item_job_ids[item.video_id] = job.job_id
            item_order.append(item.video_id)
            if item.duration_seconds:
                total_duration += item.duration_seconds
                any_duration_known = True
    except Exception:
        # Don't leave orphaned, untracked jobs running if something fails
        # partway through fanning out the batch.
        for job_id in item_job_ids.values():
            download_service.cancel_job(job_id)
        raise

    batch = Batch(
        batch_id=batch_id,
        playlist_reference=playlist_reference,
        playlist_title=cached_playlist.title,
        quality_id=quality_id,
        total_items=len(selected),
        total_duration_seconds=total_duration if any_duration_known else None,
        item_job_ids=item_job_ids,
        item_order=item_order,
    )

    with _batches_lock:
        _batches[batch_id] = batch

    logger.info(
        "Batch %s created for playlist %r: %d item(s) at quality %s",
        batch_id,
        cached_playlist.title,
        len(selected),
        quality_id,
    )
    return batch


def get_batch(batch_id: str) -> Batch:
    with _batches_lock:
        batch = _batches.get(batch_id)
    if batch is None:
        raise BatchNotFoundError("This batch could not be found.")
    return batch


def _item_jobs(batch: Batch) -> list[tuple[str, download_service.Job | None]]:
    return [(video_id, download_service.get_job_or_none(batch.item_job_ids[video_id])) for video_id in batch.item_order]


def cancel_batch(batch_id: str) -> Batch:
    batch = get_batch(batch_id)
    for _video_id, job in _item_jobs(batch):
        if job is not None:
            download_service.cancel_job(job.job_id)
    with _batches_lock:
        batch.updated_at = time.time()
    logger.info("Batch %s cancelled", batch_id)
    return batch


def retry_item(batch_id: str, video_id: str) -> download_service.Job:
    batch = get_batch(batch_id)
    with _batches_lock:
        old_job_id = batch.item_job_ids.get(video_id)
    if old_job_id is None:
        raise BatchNotFoundError("This item is not part of the batch.")

    new_job = download_service.retry_job(old_job_id)  # raises RetryNotAllowed/RetryLimitExceeded

    with _batches_lock:
        batch.item_job_ids[video_id] = new_job.job_id
        batch.updated_at = time.time()
        batch.completed_at = None  # the batch is active again

    return new_job


def compute_summary(batch: Batch) -> dict:
    """Aggregate current job states into batch-level counts, progress, and status.

    Progress is a per-item-equal-weight blend (each item contributes up to 1/N of
    the total: full credit once terminal, fractional credit while downloading) -
    an approximation, not a byte-accurate measure, since not every item's size is
    known ahead of time.
    """

    queued = active = completed = failed = cancelled = 0
    fraction_sum = 0.0

    for _video_id, job in _item_jobs(batch):
        if job is None:
            failed += 1
            fraction_sum += 1.0
            continue

        if job.status == "completed":
            completed += 1
            fraction_sum += 1.0
        elif job.status in ("failed", "expired"):
            failed += 1
            fraction_sum += 1.0
        elif job.status == "cancelled":
            cancelled += 1
            fraction_sum += 1.0
        elif job.status in _ACTIVE_JOB_STATUSES:
            active += 1
            fraction_sum += min(job.progress_percent or 0.0, 100.0) / 100.0
        else:  # queued
            queued += 1

    total = batch.total_items
    overall_progress = round((fraction_sum / total) * 100, 1) if total else 0.0
    all_terminal = (queued + active) == 0

    if all_terminal:
        if completed == total:
            status = "completed"
        elif completed == 0 and cancelled == total:
            status = "cancelled"
        elif completed == 0:
            status = "failed"
        else:
            status = "completed_with_errors"

        with _batches_lock:
            if batch.completed_at is None:
                batch.completed_at = time.time()
    else:
        status = "processing" if (active or completed or failed or cancelled) else "queued"

    return {
        "status": status,
        "queued_count": queued,
        "active_count": active,
        "completed_count": completed,
        "failed_count": failed,
        "cancelled_count": cancelled,
        "overall_progress_percent": overall_progress,
    }


def list_completed_files(batch: Batch) -> list[download_service.Job]:
    jobs = []
    for _video_id, job in _item_jobs(batch):
        if job is not None and job.status == "completed" and job.output_path is not None:
            jobs.append(job)
    return jobs


def cleanup_expired_batches() -> None:
    """Drop batches whose jobs have all been reclaimed by the job-retention sweep,
    so the batch registry doesn't grow without bound."""

    now = time.time()
    with _batches_lock:
        stale = [
            batch_id
            for batch_id, batch in _batches.items()
            if batch.completed_at is not None
            and now - batch.completed_at > settings.job_retention_seconds
        ]
        for batch_id in stale:
            _batches.pop(batch_id, None)


def iso(ts: float) -> str:
    return _iso(ts)
