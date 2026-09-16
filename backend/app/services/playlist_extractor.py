from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

import yt_dlp

from app.core.config import settings
from app.core.errors import PlaylistExtractionError, PlaylistReferenceExpiredError
from app.core.logging import get_logger
from app.schemas.playlist import PlaylistItem, PlaylistMetadataResponse, QualityOption
from app.services.format_service import derive_quality_tiers
from app.services.media_processor import YtdlpLogAdapter
from app.services.url_validation import validate_playlist_url

logger = get_logger(__name__)

_UNAVAILABLE_TITLES = {"[Private video]", "[Deleted video]", "[Unavailable video]"}
_UNAVAILABLE_AVAILABILITY = {"private", "needs_auth", "premium_only", "subscriber_only"}


@dataclass
class CachedPlaylistItem:
    video_id: str
    title: str
    is_available: bool
    duration_seconds: float | None = None


@dataclass
class CachedPlaylist:
    playlist_reference: str
    source_url: str
    title: str
    expires_at: float
    items: list[CachedPlaylistItem] = field(default_factory=list)
    quality_options: dict[str, QualityOption] = field(default_factory=dict)


_cache: dict[str, CachedPlaylist] = {}
_cache_lock = threading.Lock()


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def _thumbnail_for(entry: dict, video_id: str) -> str | None:
    thumbnails = entry.get("thumbnails") or []
    if thumbnails:
        best = max(thumbnails, key=lambda t: (t.get("width") or 0) * (t.get("height") or 0))
        if best.get("url"):
            return best["url"]
    if entry.get("thumbnail"):
        return entry["thumbnail"]
    # Reliable, publicly documented per-video thumbnail pattern - not fabricated,
    # just avoids depending on flat extraction always including one.
    return f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg"


def _classify_entry(entry: dict) -> tuple[bool, str | None]:
    title = entry.get("title") or ""
    availability = entry.get("availability")

    if title in _UNAVAILABLE_TITLES:
        return False, "This video is no longer available."
    if availability in _UNAVAILABLE_AVAILABILITY:
        return False, "This video is private or restricted."
    if entry.get("id") is None:
        return False, "This item could not be resolved."

    return True, None


def _playlist_ydl_opts() -> dict:
    return {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": YtdlpLogAdapter(logger),
        "skip_download": True,
        "extract_flat": "in_playlist",
        "playlistend": settings.max_playlist_items,
        "socket_timeout": 20,
    }


def _sample_quality_options(video_id: str) -> list[QualityOption]:
    sample_url = f"https://www.youtube.com/watch?v={video_id}"
    try:
        with yt_dlp.YoutubeDL(
            {
                "quiet": True,
                "no_warnings": True,
                "noprogress": True,
                "logger": YtdlpLogAdapter(logger),
                "skip_download": True,
                "socket_timeout": 20,
            }
        ) as ydl:
            info = ydl.extract_info(sample_url, download=False)
    except Exception:  # noqa: BLE001 - sampling is best-effort
        logger.warning("Could not sample formats for playlist item %s", video_id)
        return []

    return derive_quality_tiers(info.get("formats") or [])


def extract_playlist_metadata(url: str) -> PlaylistMetadataResponse:
    normalized_url, _playlist_id = validate_playlist_url(url)

    try:
        with yt_dlp.YoutubeDL(_playlist_ydl_opts()) as ydl:
            info = ydl.extract_info(normalized_url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise PlaylistExtractionError(_friendly_playlist_message(str(exc))) from exc
    except Exception as exc:  # noqa: BLE001
        raise PlaylistExtractionError(
            "Could not retrieve this playlist. It may be private, empty, or "
            "temporarily inaccessible."
        ) from exc

    entries = [e for e in (info.get("entries") or []) if e]
    if not entries:
        raise PlaylistExtractionError("This playlist appears to be empty or inaccessible.")

    reported_total = info.get("playlist_count") or len(entries)
    truncated = reported_total > len(entries)

    items: list[PlaylistItem] = []
    cached_items: list[CachedPlaylistItem] = []
    for index, entry in enumerate(entries):
        video_id = entry.get("id")
        title = entry.get("title") or "Untitled video"
        is_available, reason = _classify_entry(entry)

        items.append(
            PlaylistItem(
                index=index,
                video_id=video_id or f"unknown-{index}",
                title=title,
                duration_seconds=entry.get("duration"),
                thumbnail_url=_thumbnail_for(entry, video_id) if video_id else None,
                status="available" if is_available else "unavailable",
                unavailable_reason=reason,
            )
        )
        if video_id:
            cached_items.append(
                CachedPlaylistItem(
                    video_id=video_id,
                    title=title,
                    is_available=is_available,
                    duration_seconds=entry.get("duration"),
                )
            )

    available_items = [i for i in items if i.status == "available"]

    quality_tiers = []
    if available_items:
        quality_tiers = _sample_quality_options(available_items[0].video_id)
    if not quality_tiers:
        # Sampling failed entirely (e.g. first available item just went private) -
        # fall back to a conservative, honestly-labeled generic set so the batch
        # flow still works; per-item resolution still happens at download time.
        quality_tiers = [
            QualityOption(id="1080p", label="1080p", height=1080, kind="video", recommended=True),
            QualityOption(id="720p", label="720p", height=720, kind="video"),
            QualityOption(id="480p", label="480p", height=480, kind="video"),
            QualityOption(id="audio", label="Audio only", kind="audio"),
        ]

    playlist_reference = uuid.uuid4().hex
    expires_at = time.time() + settings.metadata_ttl_seconds
    title = info.get("title") or "Untitled playlist"

    with _cache_lock:
        _purge_expired_locked()
        _cache[playlist_reference] = CachedPlaylist(
            playlist_reference=playlist_reference,
            source_url=normalized_url,
            title=title,
            expires_at=expires_at,
            items=cached_items,
            quality_options={q.id: q for q in quality_tiers},
        )

    return PlaylistMetadataResponse(
        playlist_reference=playlist_reference,
        source_url=normalized_url,
        title=title,
        channel=info.get("channel") or info.get("uploader"),
        thumbnail_url=items[0].thumbnail_url if items else None,
        total_items=reported_total,
        returned_items=len(items),
        available_count=len(available_items),
        unavailable_count=len(items) - len(available_items),
        truncated=truncated,
        items=items,
        quality_options=quality_tiers,
        expires_at=_iso(expires_at),
    )


def get_cached_playlist(playlist_reference: str) -> CachedPlaylist:
    with _cache_lock:
        entry = _cache.get(playlist_reference)
        if entry is None or entry.expires_at < time.time():
            _cache.pop(playlist_reference, None)
            raise PlaylistReferenceExpiredError(
                "This playlist's details have expired. Please analyze the URL again."
            )
        return entry


def purge_expired() -> None:
    with _cache_lock:
        _purge_expired_locked()


def _purge_expired_locked() -> None:
    now = time.time()
    expired = [ref for ref, entry in _cache.items() if entry.expires_at < now]
    for ref in expired:
        _cache.pop(ref, None)


def _friendly_playlist_message(raw_message: str) -> str:
    lowered = raw_message.lower()
    if "private" in lowered:
        return "This playlist is private and can't be accessed."
    if "unavailable" in lowered or "removed" in lowered or "not exist" in lowered:
        return "This playlist is unavailable. It may have been removed."
    return (
        "Could not retrieve this playlist. It may be private, empty, or "
        "temporarily inaccessible. Please verify the URL and try again."
    )
