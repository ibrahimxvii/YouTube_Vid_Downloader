from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import yt_dlp

from app.core.config import settings
from app.core.errors import MediaReferenceExpiredError, MetadataExtractionError
from app.core.logging import get_logger
from app.schemas.metadata import MetadataResponse
from app.services.format_service import normalize_formats
from app.services.media_processor import YtdlpLogAdapter
from app.services.url_validation import validate_youtube_url

logger = get_logger(__name__)


@dataclass
class CachedMedia:
    media_reference: str
    source_url: str
    title: str
    content_type: str
    expires_at: float
    formats_by_id: dict[str, dict] = field(default_factory=dict)


_cache: dict[str, CachedMedia] = {}
_cache_lock = threading.Lock()


def _ydl_opts() -> dict:
    return {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": YtdlpLogAdapter(logger),
        "skip_download": True,
        "noplaylist": True,
        "extract_flat": False,
        "socket_timeout": 20,
    }


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def extract_metadata(url: str) -> MetadataResponse:
    normalized_url = validate_youtube_url(url)

    try:
        with yt_dlp.YoutubeDL(_ydl_opts()) as ydl:
            info = ydl.extract_info(normalized_url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise MetadataExtractionError(_friendly_extraction_message(str(exc))) from exc
    except Exception as exc:  # noqa: BLE001 - convert any engine failure to a safe message
        raise MetadataExtractionError(
            "Could not retrieve this video. It may be unavailable, restricted, or "
            "temporarily inaccessible. Please verify the URL and try again."
        ) from exc

    if info is None or info.get("_type") == "playlist":
        raise MetadataExtractionError(
            "This link points to a playlist or channel, which isn't supported yet."
        )

    raw_formats = info.get("formats") or []
    formats = normalize_formats(raw_formats)
    if not formats:
        raise MetadataExtractionError(
            "No downloadable video or audio streams were found for this video."
        )

    content_type = "short" if "/shorts/" in normalized_url else "video"
    media_reference = uuid.uuid4().hex
    expires_at = time.time() + settings.metadata_ttl_seconds

    formats_by_id = {f["format_id"]: f for f in raw_formats if f.get("format_id")}

    with _cache_lock:
        _purge_expired_locked()
        _cache[media_reference] = CachedMedia(
            media_reference=media_reference,
            source_url=normalized_url,
            title=info.get("title") or "Untitled video",
            content_type=content_type,
            expires_at=expires_at,
            formats_by_id=formats_by_id,
        )

    return MetadataResponse(
        media_reference=media_reference,
        source_url=normalized_url,
        title=info.get("title") or "Untitled video",
        channel=info.get("channel") or info.get("uploader"),
        duration_seconds=info.get("duration"),
        thumbnail_url=info.get("thumbnail"),
        content_type=content_type,
        formats=formats,
        expires_at=_iso(expires_at),
    )


def get_cached_media(media_reference: str) -> CachedMedia:
    with _cache_lock:
        entry = _cache.get(media_reference)
        if entry is None or entry.expires_at < time.time():
            _cache.pop(media_reference, None)
            raise MediaReferenceExpiredError(
                "This video's details have expired. Please analyze the URL again."
            )
        return entry


def _purge_expired_locked() -> None:
    now = time.time()
    expired = [ref for ref, entry in _cache.items() if entry.expires_at < now]
    for ref in expired:
        _cache.pop(ref, None)


def purge_expired() -> None:
    with _cache_lock:
        _purge_expired_locked()


def _friendly_extraction_message(raw_message: str) -> str:
    lowered = raw_message.lower()
    if "private" in lowered:
        return "This video is private and can't be accessed."
    if "unavailable" in lowered or "removed" in lowered:
        return "This video is unavailable. It may have been removed."
    if "sign in" in lowered or "age" in lowered:
        return "This video requires sign-in or age verification and can't be downloaded here."
    if "copyright" in lowered:
        return "This video is blocked due to a copyright claim."
    if "region" in lowered or "country" in lowered:
        return "This video isn't available in the server's region."
    return (
        "Could not retrieve this video. It may be unavailable, restricted, or "
        "temporarily inaccessible. Please verify the URL and try again."
    )
