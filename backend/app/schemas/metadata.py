from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

FormatKind = Literal["combined", "video", "audio"]
ContentType = Literal["video", "short"]


class MetadataRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=2048)


class FormatOption(BaseModel):
    format_id: str
    kind: FormatKind
    label: str
    ext: str
    resolution: str | None = None
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    vcodec: str | None = None
    acodec: str | None = None
    filesize_bytes: int | None = None
    filesize_approximate: bool = False
    requires_merge: bool = False
    recommended: bool = False


class MetadataResponse(BaseModel):
    media_reference: str
    source_url: str
    title: str
    channel: str | None = None
    duration_seconds: float | None = None
    thumbnail_url: str | None = None
    content_type: ContentType
    formats: list[FormatOption]
    expires_at: str
