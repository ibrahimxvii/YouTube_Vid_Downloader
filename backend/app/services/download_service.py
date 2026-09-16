from __future__ import annotations

import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

import yt_dlp

from app.core.config import settings
from app.core.errors import (
    DownloadFailedError,
    FormatUnavailableError,
    JobNotFoundError,
    ProcessingFailedError,
    RetryLimitExceededError,
    RetryNotAllowedError,
    ServerBusyError,
)
from app.core.logging import get_logger
from app.services import extractor
from app.services.media_processor import YtdlpLogAdapter, choose_merge_container

logger = get_logger(__name__)

_ACTIVE_STATUSES = {"queued", "downloading", "processing"}
_TERMINAL_STATUSES = {"completed", "failed", "cancelled", "expired"}

_MAX_TRACKED_ACTIVE_JOBS = max(20, settings.max_concurrent_downloads * 5)


class _JobCancelled(Exception):
    pass


@dataclass
class JobError:
    code: str
    message: str


@dataclass
class Job:
    job_id: str
    # Resolved once at creation time so the worker thread never needs to re-fetch
    # or re-validate against a metadata cache that could have expired while the
    # job sat queued behind the concurrency limit.
    source_url: str
    format_selector: str
    status: str = "queued"
    stage: str = "queued"
    progress_percent: float | None = None
    speed_bytes_per_second: float | None = None
    eta_seconds: float | None = None
    downloaded_bytes: int | None = None
    total_bytes: int | None = None
    title: str | None = None
    output_path: Path | None = None
    output_filename: str | None = None
    output_size_bytes: int | None = None
    error: JobError | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    cancel_event: threading.Event = field(default_factory=threading.Event)
    # Internal bookkeeping so progress climbs smoothly across a video+audio merge
    # instead of resetting per file (see _make_progress_hook).
    total_parts: int = 1
    completed_parts: int = 0
    current_filename: str | None = None
    merge_container: str | None = None
    # Single-video path (Master Prompt 1) - kept for traceability/back-compat.
    media_reference: str | None = None
    format_id: str | None = None
    # Batch/playlist path (Master Prompt 2).
    batch_id: str | None = None
    video_id: str | None = None
    playlist_index: int | None = None
    retry_count: int = 0


_jobs: dict[str, Job] = {}
_jobs_lock = threading.Lock()
_retrying_job_ids: set[str] = set()
_download_semaphore = threading.Semaphore(settings.max_concurrent_downloads)
_executor = ThreadPoolExecutor(
    max_workers=max(4, settings.max_concurrent_downloads * 2), thread_name_prefix="dl-job"
)


def _sanitize_filename_component(name: str, max_length: int = 80) -> str:
    name = re.sub(r"[^\w\s.\-()]", "", name, flags=re.UNICODE).strip()
    name = re.sub(r"\s+", " ", name)
    if not name:
        name = "clipforge-download"
    return name[:max_length].rstrip(" .")


def _touch(job: Job) -> None:
    job.updated_at = time.time()


def count_active_jobs() -> int:
    with _jobs_lock:
        return sum(1 for j in _jobs.values() if j.status in _ACTIVE_STATUSES)


def max_tracked_active_jobs() -> int:
    return _MAX_TRACKED_ACTIVE_JOBS


def _resolve_single_video_format(fmt: dict, format_id: str) -> tuple[str, str | None, bool]:
    """Returns (format_selector, merge_container, requires_merge) for a specific
    format_id already known to exist on a specific, already-extracted video."""

    vcodec = fmt.get("vcodec")
    acodec = fmt.get("acodec")
    has_video = bool(vcodec) and vcodec != "none"
    has_audio = bool(acodec) and acodec != "none"
    requires_merge = has_video and not has_audio

    if requires_merge:
        format_selector = f"{format_id}+bestaudio/best"
        merge_container = choose_merge_container(vcodec, None)
    else:
        format_selector = format_id
        merge_container = None

    return format_selector, merge_container, requires_merge


def create_job(media_reference: str, format_id: str) -> Job:
    """Single-video download job (Master Prompt 1 path)."""

    if count_active_jobs() >= _MAX_TRACKED_ACTIVE_JOBS:
        raise ServerBusyError(
            "The server is handling the maximum number of downloads right now. "
            "Please try again shortly."
        )

    cached = extractor.get_cached_media(media_reference)  # raises MediaReferenceExpiredError
    fmt = cached.formats_by_id.get(format_id)
    if fmt is None:
        raise FormatUnavailableError(
            "The selected quality is no longer available for this video. Please "
            "re-analyze the URL."
        )

    format_selector, merge_container, requires_merge = _resolve_single_video_format(fmt, format_id)

    job = Job(
        job_id=uuid.uuid4().hex,
        source_url=cached.source_url,
        format_selector=format_selector,
        title=cached.title,
        media_reference=media_reference,
        format_id=format_id,
        merge_container=merge_container,
    )
    job.total_parts = 2 if requires_merge else 1

    with _jobs_lock:
        _jobs[job.job_id] = job

    logger.info("Job %s created for %r (format %s)", job.job_id, cached.title, format_id)
    _executor.submit(_run_job, job.job_id)
    return job


def create_batch_job(
    *, batch_id: str, video_id: str, index: int, source_url: str, title: str, format_selector: str
) -> Job:
    """Playlist/batch download job (Master Prompt 2 path).

    No merge_container is set - yt-dlp picks the right container automatically
    based on whatever codecs the dynamic format selector actually resolves to
    for this specific item.
    """

    job = Job(
        job_id=uuid.uuid4().hex,
        source_url=source_url,
        format_selector=format_selector,
        title=title,
        batch_id=batch_id,
        video_id=video_id,
        playlist_index=index,
    )
    job.total_parts = 2 if "+" in format_selector else 1

    with _jobs_lock:
        _jobs[job.job_id] = job

    logger.info("Job %s created for batch %s item %s (%r)", job.job_id, batch_id, video_id, title)
    _executor.submit(_run_job, job.job_id)
    return job


def retry_job(job_id: str) -> Job:
    """Create a fresh job re-attempting a failed job's exact download, bounded by
    settings.max_retry_attempts.

    The eligibility check and the "claim" of this retry happen under the same
    lock so two concurrent retry requests for the same failed job can't both
    pass the check and each spin up a duplicate download.
    """

    old = get_job(job_id)

    with _jobs_lock:
        if old.status != "failed":
            raise RetryNotAllowedError("Only failed downloads can be retried.")
        if old.retry_count >= settings.max_retry_attempts:
            raise RetryLimitExceededError(
                "This item has already reached the maximum number of retry attempts."
            )
        if job_id in _retrying_job_ids:
            raise RetryNotAllowedError("This item is already being retried.")
        _retrying_job_ids.add(job_id)

    try:
        new_job = Job(
            job_id=uuid.uuid4().hex,
            source_url=old.source_url,
            format_selector=old.format_selector,
            title=old.title,
            media_reference=old.media_reference,
            format_id=old.format_id,
            merge_container=old.merge_container,
            batch_id=old.batch_id,
            video_id=old.video_id,
            playlist_index=old.playlist_index,
            retry_count=old.retry_count + 1,
        )
        new_job.total_parts = old.total_parts

        with _jobs_lock:
            _jobs[new_job.job_id] = new_job

        logger.info(
            "Job %s retried as %s (attempt %d)", job_id, new_job.job_id, new_job.retry_count
        )
        _executor.submit(_run_job, new_job.job_id)
        return new_job
    finally:
        with _jobs_lock:
            _retrying_job_ids.discard(job_id)


def get_job(job_id: str) -> Job:
    with _jobs_lock:
        job = _jobs.get(job_id)
    if job is None:
        raise JobNotFoundError("This download job could not be found.")
    return job


def get_job_or_none(job_id: str) -> Job | None:
    with _jobs_lock:
        return _jobs.get(job_id)


def cancel_job(job_id: str) -> Job:
    job = get_job(job_id)
    with _jobs_lock:
        if job.status in _TERMINAL_STATUSES:
            return job
        job.cancel_event.set()
    return job


def _find_output_file(job_id: str) -> Path | None:
    candidates = sorted(settings.download_path.glob(f"{job_id}.*"))
    candidates = [p for p in candidates if not p.name.endswith(".part") and p.is_file()]
    return candidates[0] if candidates else None


def _unlink_with_retry(path: Path, attempts: int = 6, delay_seconds: float = 0.3) -> None:
    """Delete a file, retrying briefly.

    On Windows, a file yt-dlp/ffmpeg just wrote to can still be held open for a
    short moment after an exception unwinds out of the download call, causing a
    PermissionError on the first unlink attempt.
    """

    for attempt in range(attempts):
        try:
            path.unlink(missing_ok=True)
            return
        except OSError:
            if attempt == attempts - 1:
                logger.warning("Failed to remove file %s after %d attempts", path, attempts)
                return
            time.sleep(delay_seconds)


def _cleanup_partial_files(job_id: str) -> None:
    for path in settings.download_path.glob(f"{job_id}*"):
        if path.is_file():
            _unlink_with_retry(path)


def sweep_orphaned_files() -> None:
    """Remove files on disk that aren't referenced by any tracked job.

    Safety net for partial files left behind by a crashed worker or a delete that
    exhausted its retries, so temporary media is never retained indefinitely.
    """

    now = time.time()
    with _jobs_lock:
        known_job_ids = set(_jobs.keys())

    for path in settings.download_path.glob("*"):
        if not path.is_file() or path.name in (".gitkeep",):
            continue
        job_id = path.name.split(".", 1)[0]
        if job_id in known_job_ids:
            continue
        try:
            age = now - path.stat().st_mtime
        except OSError:
            continue
        if age > settings.job_retention_seconds:
            _unlink_with_retry(path)


_DOWNLOAD_PHASE_CAP = 92.0
_MERGE_STAGE_PERCENT = 96.0
_SINGLE_PART_DONE_PERCENT = 98.0


def _make_progress_hook(job: Job):
    """Track progress across the whole job, not just the current file.

    A video-only quality selection downloads two files (video, then audio) before
    yt-dlp merges them. Reporting each file's own 0-100% naively would make the
    progress bar jump to 100%, reset, and jump again - misleading the user into
    thinking the job is done twice before it actually is. Instead we blend both
    parts into one monotonically increasing percentage, capped below 100 until
    the output file actually exists.
    """

    def hook(d: dict) -> None:
        if job.cancel_event.is_set():
            raise _JobCancelled()

        status = d.get("status")
        with _jobs_lock:
            if status == "downloading":
                job.status = "downloading"
                job.stage = "downloading"
                downloaded_raw = d.get("downloaded_bytes")
                total_raw = d.get("total_bytes") or d.get("total_bytes_estimate")
                downloaded = int(downloaded_raw) if downloaded_raw is not None else None
                total = int(total_raw) if total_raw is not None else None
                job.downloaded_bytes = downloaded
                job.total_bytes = total
                job.speed_bytes_per_second = d.get("speed")
                job.eta_seconds = d.get("eta")

                part_fraction = min(downloaded / total, 1.0) if total and downloaded else 0.0
                overall_fraction = (job.completed_parts + part_fraction) / job.total_parts
                job.progress_percent = round(min(overall_fraction, 1.0) * _DOWNLOAD_PHASE_CAP, 1)

            elif status == "finished":
                job.completed_parts += 1
                if job.completed_parts >= job.total_parts:
                    job.status = "processing"
                    job.stage = "merging" if job.total_parts > 1 else "finalizing"
                    job.progress_percent = (
                        _MERGE_STAGE_PERCENT if job.total_parts > 1 else _SINGLE_PART_DONE_PERCENT
                    )
                else:
                    # One part (e.g. the video stream) finished; another (audio)
                    # is about to start downloading. Stay in the downloading
                    # status/stage so the UI doesn't flash "processing" early.
                    job.progress_percent = round(
                        job.completed_parts / job.total_parts * _DOWNLOAD_PHASE_CAP, 1
                    )
            _touch(job)

    return hook


def _make_postprocessor_hook(job: Job):
    def hook(d: dict) -> None:
        if job.cancel_event.is_set():
            raise _JobCancelled()
        status = d.get("status")
        with _jobs_lock:
            job.status = "processing"
            if status == "finished":
                job.stage = "finalizing"
                job.progress_percent = _SINGLE_PART_DONE_PERCENT
            else:
                job.stage = "merging" if job.total_parts > 1 else "finalizing"
                job.progress_percent = max(
                    job.progress_percent or 0,
                    _MERGE_STAGE_PERCENT if job.total_parts > 1 else _SINGLE_PART_DONE_PERCENT,
                )
            _touch(job)

    return hook


def _build_ydl_opts(job: Job) -> dict:
    outtmpl = str(settings.download_path / f"{job.job_id}.%(ext)s")

    opts: dict = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": YtdlpLogAdapter(logger),
        "noplaylist": True,
        "format": job.format_selector,
        "outtmpl": outtmpl,
        "progress_hooks": [_make_progress_hook(job)],
        "postprocessor_hooks": [_make_postprocessor_hook(job)],
        "socket_timeout": 20,
        "retries": 3,
        "overwrites": True,
    }

    if job.merge_container:
        opts["merge_output_format"] = job.merge_container

    return opts


def _run_job(job_id: str) -> None:
    job = get_job(job_id)
    timeout_timer: threading.Timer | None = None

    acquired = False
    try:
        while not _download_semaphore.acquire(timeout=1):
            if job.cancel_event.is_set():
                with _jobs_lock:
                    job.status = "cancelled"
                    job.stage = "error"
                    _touch(job)
                return
        acquired = True

        if job.cancel_event.is_set():
            with _jobs_lock:
                job.status = "cancelled"
                job.stage = "error"
                _touch(job)
            return

        with _jobs_lock:
            job.status = "downloading"
            job.stage = "downloading"
            _touch(job)

        opts = _build_ydl_opts(job)

        timeout_timer = threading.Timer(settings.download_timeout_seconds, job.cancel_event.set)
        timeout_timer.daemon = True
        timeout_timer.start()

        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([job.source_url])

        output_path = _find_output_file(job.job_id)
        if output_path is None:
            raise ProcessingFailedError(
                "The download finished but the output file could not be located."
            )

        display_name = _sanitize_filename_component(job.title or "clipforge-download") + output_path.suffix

        with _jobs_lock:
            job.output_path = output_path
            job.output_filename = display_name
            job.output_size_bytes = output_path.stat().st_size
            job.status = "completed"
            job.stage = "done"
            job.progress_percent = 100.0
            _touch(job)

        logger.info("Job %s completed (%d bytes)", job.job_id, job.output_size_bytes)

    except _JobCancelled:
        _cleanup_partial_files(job.job_id)
        with _jobs_lock:
            job.status = "cancelled"
            job.stage = "error"
            _touch(job)
        logger.info("Job %s cancelled", job.job_id)

    except ProcessingFailedError as exc:
        _cleanup_partial_files(job.job_id)
        with _jobs_lock:
            job.status = "failed"
            job.stage = "error"
            job.error = JobError(code=exc.code, message=exc.message)
            _touch(job)

    except yt_dlp.utils.DownloadError as exc:
        logger.warning("Download failed for job %s: %s", job.job_id, exc)
        _cleanup_partial_files(job.job_id)
        with _jobs_lock:
            job.status = "failed"
            job.stage = "error"
            job.error = JobError(
                code=DownloadFailedError.code,
                message=(
                    "The download could not be completed. The video may have become "
                    "unavailable or the selected quality no longer applies."
                ),
            )
            _touch(job)

    except Exception:  # noqa: BLE001 - never leak internals to the client
        logger.exception("Unexpected failure processing job %s", job.job_id)
        _cleanup_partial_files(job.job_id)
        with _jobs_lock:
            job.status = "failed"
            job.stage = "error"
            job.error = JobError(
                code="internal_error",
                message="An unexpected server error interrupted this download.",
            )
            _touch(job)

    finally:
        if timeout_timer is not None:
            timeout_timer.cancel()
        if acquired:
            _download_semaphore.release()


def cleanup_expired_jobs() -> None:
    now = time.time()
    to_remove: list[str] = []

    with _jobs_lock:
        for job_id, job in _jobs.items():
            if job.status in _TERMINAL_STATUSES:
                if now - job.updated_at > settings.job_retention_seconds:
                    to_remove.append(job_id)
            else:
                # Safety net for jobs stuck beyond a reasonable multiple of the
                # configured download timeout (e.g. a worker died silently).
                if now - job.created_at > settings.download_timeout_seconds * 2:
                    job.status = "expired"
                    job.stage = "error"
                    job.error = JobError(code="timeout_exceeded", message="This job timed out.")
                    _touch(job)

        for job_id in to_remove:
            job = _jobs.pop(job_id, None)
            if job and job.output_path:
                _unlink_with_retry(job.output_path)

    sweep_orphaned_files()


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def is_terminal_status(status: str) -> bool:
    return status in _TERMINAL_STATUSES
