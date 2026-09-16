from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

PlaylistItemStatus = Literal["available", "unavailable"]
QualityKind = Literal["video", "audio"]


class PlaylistMetadataRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=2048)


class QualityOption(BaseModel):
    id: str
    label: str
    height: int | None = None
    kind: QualityKind
    recommended: bool = False


class PlaylistItem(BaseModel):
    index: int
    video_id: str
    title: str
    duration_seconds: float | None = None
    thumbnail_url: str | None = None
    status: PlaylistItemStatus
    unavailable_reason: str | None = None


class PlaylistMetadataResponse(BaseModel):
    playlist_reference: str
    source_url: str
    title: str
    channel: str | None = None
    thumbnail_url: str | None = None
    total_items: int
    returned_items: int
    available_count: int
    unavailable_count: int
    truncated: bool
    items: list[PlaylistItem]
    quality_options: list[QualityOption]
    expires_at: str
