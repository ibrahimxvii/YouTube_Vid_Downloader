from __future__ import annotations

import uuid
import zipfile
from pathlib import Path

from app.core.config import settings
from app.core.errors import ArchiveNotReadyError, ArchiveTooLargeError
from app.core.logging import get_logger
from app.services import batch_service, download_service

logger = get_logger(__name__)


def _archive_path(batch_id: str) -> Path:
    return settings.download_path / f"batch-{batch_id}.zip"


def _unique_archive_name(filename: str, used: set[str]) -> str:
    # Strip any path separators so an archive entry can never escape the
    # extraction directory (zip-slip style path traversal).
    safe = filename.replace("/", "_").replace("\\", "_").lstrip(". ") or "download"

    if safe not in used:
        used.add(safe)
        return safe

    stem, suffix = Path(safe).stem, Path(safe).suffix
    counter = 1
    candidate = safe
    while candidate in used:
        candidate = f"{stem} ({counter}){suffix}"
        counter += 1
    used.add(candidate)
    return candidate


def _write_archive(archive_path: Path, jobs: list[download_service.Job]) -> None:
    tmp_path = archive_path.with_name(f"{archive_path.stem}.{uuid.uuid4().hex[:8]}.tmp")
    used_names: set[str] = set()

    try:
        with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_STORED) as zf:
            for job in jobs:
                if job.output_path is None or not job.output_path.exists():
                    continue
                name = _unique_archive_name(job.output_filename or job.output_path.name, used_names)
                zf.write(job.output_path, arcname=name)
        tmp_path.replace(archive_path)
    finally:
        tmp_path.unlink(missing_ok=True)


def get_or_build_archive(batch: batch_service.Batch) -> Path:
    """Build (or reuse) a ZIP of every currently-completed item in the batch.

    Never claims the archive is ready until zipfile has finished writing it -
    the file only appears at its final path via an atomic rename.
    """

    completed_jobs = batch_service.list_completed_files(batch)
    if not completed_jobs:
        raise ArchiveNotReadyError("No completed files are available to package yet.")

    total_size = sum(job.output_size_bytes or 0 for job in completed_jobs)
    if total_size > settings.max_archive_total_bytes:
        raise ArchiveTooLargeError(
            "The completed files are too large to package into one archive. "
            "Download the items individually instead."
        )

    archive_path = _archive_path(batch.batch_id)

    needs_build = True
    if archive_path.exists():
        try:
            with zipfile.ZipFile(archive_path) as zf:
                needs_build = len(zf.namelist()) != len(completed_jobs)
        except zipfile.BadZipFile:
            needs_build = True

    if needs_build:
        _write_archive(archive_path, completed_jobs)

    return archive_path
