from __future__ import annotations

import logging
import shutil

_MP4_COMPATIBLE_VCODEC_PREFIXES = ("avc1", "av01")
_MP4_COMPATIBLE_ACODEC_PREFIXES = ("mp4a",)


class YtdlpLogAdapter:
    """Routes yt-dlp's own log output through a normal Python logger instead of
    letting it write raw progress-bar/status text straight to stdout, which
    would otherwise bypass logging entirely and flood production logs with
    unparseable noise."""

    def __init__(self, logger: logging.Logger) -> None:
        self._logger = logger

    def debug(self, msg: str) -> None:
        if msg.startswith("[debug] "):
            return
        self._logger.debug("yt-dlp: %s", msg)

    def info(self, msg: str) -> None:
        pass  # routine per-fragment info is not useful at production log volume

    def warning(self, msg: str) -> None:
        self._logger.warning("yt-dlp: %s", msg)

    def error(self, msg: str) -> None:
        self._logger.error("yt-dlp: %s", msg)


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


def choose_merge_container(vcodec: str | None, acodec: str | None) -> str:
    """Pick an output container that can hold the given codecs without re-encoding.

    mp4 is preferred for compatibility, but vp9/av1-in-webm + opus audio (yt-dlp's
    common high-quality combo) does not remux cleanly into mp4, so mkv is used as a
    lossless fallback container in that case.
    """

    vcodec = (vcodec or "").lower()
    acodec = (acodec or "").lower()

    video_ok = vcodec == "" or vcodec.startswith(_MP4_COMPATIBLE_VCODEC_PREFIXES)
    audio_ok = acodec == "" or acodec.startswith(_MP4_COMPATIBLE_ACODEC_PREFIXES)

    if video_ok and audio_ok:
        return "mp4"
    return "mkv"
