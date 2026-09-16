from __future__ import annotations

from app.schemas.metadata import FormatOption
from app.schemas.playlist import QualityOption

_EXCLUDED_EXTS = {"mhtml"}


def _has_stream(codec: str | None) -> bool:
    return bool(codec) and codec != "none"


def _video_label(height: int | None, fps: float | None) -> str:
    if not height:
        return "Video"
    label = f"{height}p"
    if fps and fps > 32:
        label += str(round(fps))
    return label


def _audio_label(abr: float | None, ext: str) -> str:
    if abr:
        return f"{round(abr)} kbps - {ext.upper()}"
    return f"Audio - {ext.upper()}"


def normalize_formats(raw_formats: list[dict]) -> list[FormatOption]:
    """Turn yt-dlp's raw format dicts into deduplicated, UI-ready FormatOptions.

    Only formats yt-dlp actually reported for this specific video are used —
    nothing here is a hardcoded resolution list.
    """

    combined_or_video: dict[tuple[str, int, int], dict] = {}
    audio_only: dict[tuple[str, str], dict] = {}

    for fmt in raw_formats:
        format_id = fmt.get("format_id")
        ext = fmt.get("ext")
        if not format_id or not ext or ext in _EXCLUDED_EXTS:
            continue

        vcodec = fmt.get("vcodec")
        acodec = fmt.get("acodec")
        has_video = _has_stream(vcodec)
        has_audio = _has_stream(acodec)
        if not has_video and not has_audio:
            continue  # storyboard / metadata-only entries

        tbr = fmt.get("tbr") or fmt.get("vbr") or 0

        if has_video:
            height = fmt.get("height") or 0
            fps_bucket = round(fmt.get("fps") or 0)
            key = (ext, height, fps_bucket)
            existing = combined_or_video.get(key)
            if existing is None or tbr > (existing.get("tbr") or existing.get("vbr") or 0):
                combined_or_video[key] = fmt
        else:
            abr = round(fmt.get("abr") or 0)
            key = (ext, abr)
            existing = audio_only.get(key)
            if existing is None or tbr > (existing.get("tbr") or existing.get("abr") or 0):
                audio_only[key] = fmt

    options: list[FormatOption] = []

    for fmt in combined_or_video.values():
        vcodec = fmt.get("vcodec")
        acodec = fmt.get("acodec")
        has_audio = _has_stream(acodec)
        filesize = fmt.get("filesize")
        filesize_approx = fmt.get("filesize_approx")
        height = fmt.get("height")
        width = fmt.get("width")
        fps = fmt.get("fps")

        options.append(
            FormatOption(
                format_id=str(fmt["format_id"]),
                kind="combined" if has_audio else "video",
                label=_video_label(height, fps),
                ext=fmt["ext"],
                resolution=f"{width}x{height}" if width and height else None,
                width=width,
                height=height,
                fps=fps,
                vcodec=vcodec if vcodec != "none" else None,
                acodec=acodec if acodec and acodec != "none" else None,
                filesize_bytes=filesize or filesize_approx,
                filesize_approximate=bool(filesize_approx and not filesize),
                requires_merge=not has_audio,
            )
        )

    for fmt in audio_only.values():
        acodec = fmt.get("acodec")
        filesize = fmt.get("filesize")
        filesize_approx = fmt.get("filesize_approx")

        options.append(
            FormatOption(
                format_id=str(fmt["format_id"]),
                kind="audio",
                label=_audio_label(fmt.get("abr"), fmt["ext"]),
                ext=fmt["ext"],
                acodec=acodec if acodec != "none" else None,
                filesize_bytes=filesize or filesize_approx,
                filesize_approximate=bool(filesize_approx and not filesize),
                requires_merge=False,
            )
        )

    options.sort(key=_sort_key)
    _mark_recommended(options)
    return options


def _sort_key(option: FormatOption):
    kind_rank = {"combined": 0, "video": 1, "audio": 2}[option.kind]
    height = option.height or 0
    fps = option.fps or 0
    return (kind_rank, -height, -fps, option.ext)


_DEFAULT_MAX_RECOMMENDED_HEIGHT = 1080


def _mark_recommended(options: list[FormatOption]) -> None:
    """Pick a sensible default: highest quality that's still a practical download.

    Options are already sorted best-first, so within a resolution cap we can just
    take the first match. Never default users into a multi-gigabyte 4K/8K download.
    """

    combined = [o for o in options if o.kind == "combined"]
    video = [o for o in options if o.kind == "video"]

    for pool in (combined, video):
        capped = [o for o in pool if (o.height or 0) <= _DEFAULT_MAX_RECOMMENDED_HEIGHT]
        chosen = next((o for o in capped if o.ext == "mp4"), None) or (capped[0] if capped else None)
        if chosen:
            chosen.recommended = True
            return

    # Nothing at or below the cap (unlikely) - fall back to the best available.
    for pool in (combined, video):
        if pool:
            pool[0].recommended = True
            return


_TIER_HEIGHTS = [2160, 1440, 1080, 720, 480, 360, 240, 144]


def derive_quality_tiers(raw_formats: list[dict]) -> list[QualityOption]:
    """Derive a small set of generic quality tiers from a sample video's formats.

    Playlist items rarely share exact format IDs, so playlist quality selection
    works off resolution tiers instead. Tiers are only offered if the sampled
    video actually has a format at that height - not a hardcoded universal list.
    Each job then resolves its own best-available format at/below the chosen
    tier via build_format_selector_for_tier(), so items with different available
    qualities degrade gracefully instead of failing.
    """

    available_heights: set[int] = set()
    has_audio = False

    for fmt in raw_formats:
        vcodec = fmt.get("vcodec")
        acodec = fmt.get("acodec")
        if _has_stream(vcodec) and fmt.get("height"):
            available_heights.add(int(fmt["height"]))
        if _has_stream(acodec):
            has_audio = True

    tiers: list[QualityOption] = [
        QualityOption(id=f"{h}p", label=f"{h}p", height=h, kind="video")
        for h in _TIER_HEIGHTS
        if h in available_heights
    ]

    if not tiers and available_heights:
        for h in sorted(available_heights, reverse=True)[:8]:
            tiers.append(QualityOption(id=f"{h}p", label=f"{h}p", height=h, kind="video"))

    if has_audio:
        tiers.append(QualityOption(id="audio", label="Audio only", kind="audio"))

    _mark_recommended_tier(tiers)
    return tiers


def _mark_recommended_tier(tiers: list[QualityOption]) -> None:
    video_tiers = [t for t in tiers if t.kind == "video"]
    capped = [t for t in video_tiers if (t.height or 0) <= _DEFAULT_MAX_RECOMMENDED_HEIGHT]
    target = capped[0] if capped else (video_tiers[0] if video_tiers else None)
    if target:
        target.recommended = True


def build_format_selector_for_tier(quality_id: str) -> str:
    """Translate a validated quality tier id into a yt-dlp format selector."""

    if quality_id == "audio":
        return "bestaudio/best"

    try:
        height = int(quality_id.rstrip("p"))
    except ValueError:
        height = _DEFAULT_MAX_RECOMMENDED_HEIGHT

    return f"bestvideo[height<={height}]+bestaudio/best[height<={height}]"
