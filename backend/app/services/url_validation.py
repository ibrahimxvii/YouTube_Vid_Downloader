from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

from app.core.errors import InvalidUrlError, UnsupportedHostError

_ALLOWED_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
    "youtu.be",
    "www.youtu.be",
}

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,20}$")
_PLAYLIST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,64}$")


def looks_like_playlist_url(raw_url: str) -> bool:
    """Cheap classification used to route an input URL to the right endpoint.

    Not authoritative - validate_playlist_url()/validate_youtube_url() remain the
    source of truth for what is actually accepted.
    """

    try:
        parsed = urlparse(raw_url.strip())
    except ValueError:
        return False

    if parsed.netloc.lower() not in _ALLOWED_HOSTS:
        return False

    query = parse_qs(parsed.query)
    has_list = bool(query.get("list"))
    has_video = bool(query.get("v"))
    is_playlist_path = parsed.path.rstrip("/") == "/playlist"

    return is_playlist_path or (has_list and not has_video)


def _extract_video_id(parsed) -> str | None:
    host = parsed.netloc.lower()
    path = parsed.path

    if host in {"youtu.be", "www.youtu.be"}:
        candidate = path.strip("/").split("/")[0]
        return candidate or None

    if "/shorts/" in path:
        candidate = path.split("/shorts/", 1)[1].split("/")[0]
        return candidate or None

    if path in {"/watch", "/watch/"}:
        from urllib.parse import parse_qs

        query = parse_qs(parsed.query)
        values = query.get("v")
        return values[0] if values else None

    if path.startswith("/live/"):
        candidate = path.split("/live/", 1)[1].split("/")[0]
        return candidate or None

    return None


def validate_youtube_url(raw_url: str) -> str:
    """Validate an incoming URL, returning a normalized https URL.

    Raises InvalidUrlError for malformed input and UnsupportedHostError for
    hosts/paths outside the supported single-video and Shorts scope.
    """

    raw_url = raw_url.strip()
    if not raw_url:
        raise InvalidUrlError("Please enter a video URL.")

    try:
        parsed = urlparse(raw_url)
    except ValueError as exc:
        raise InvalidUrlError("That doesn't look like a valid URL.") from exc

    if parsed.scheme not in {"http", "https"}:
        raise InvalidUrlError("The URL must start with http:// or https://.")

    host = parsed.netloc.lower()
    if host.startswith("www."):
        pass  # normalized below via membership check on the full host set

    if host not in _ALLOWED_HOSTS:
        raise UnsupportedHostError(
            "Only youtube.com and youtu.be links are supported right now."
        )

    video_id = _extract_video_id(parsed)
    if not video_id or not _VIDEO_ID_RE.match(video_id):
        raise UnsupportedHostError(
            "This link isn't a single video or Shorts URL. Paste a playlist link "
            "to analyze a playlist instead."
        )

    if host in {"youtu.be", "www.youtu.be"}:
        return f"https://www.youtube.com/watch?v={video_id}"

    if "/shorts/" in parsed.path:
        return f"https://www.youtube.com/shorts/{video_id}"

    return f"https://www.youtube.com/watch?v={video_id}"


def validate_playlist_url(raw_url: str) -> tuple[str, str]:
    """Validate a playlist URL, returning (normalized_url, playlist_id)."""

    raw_url = raw_url.strip()
    if not raw_url:
        raise InvalidUrlError("Please enter a playlist URL.")

    try:
        parsed = urlparse(raw_url)
    except ValueError as exc:
        raise InvalidUrlError("That doesn't look like a valid URL.") from exc

    if parsed.scheme not in {"http", "https"}:
        raise InvalidUrlError("The URL must start with http:// or https://.")

    if parsed.netloc.lower() not in _ALLOWED_HOSTS:
        raise UnsupportedHostError(
            "Only youtube.com playlist links are supported right now."
        )

    playlist_id = (parse_qs(parsed.query).get("list") or [None])[0]
    if not playlist_id or not _PLAYLIST_ID_RE.match(playlist_id):
        raise UnsupportedHostError(
            "This doesn't look like a playlist link. Paste a video link to "
            "analyze a single video instead."
        )

    return f"https://www.youtube.com/playlist?list={playlist_id}", playlist_id
