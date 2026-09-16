from __future__ import annotations

from fastapi import APIRouter, Request

from app.core.config import settings
from app.core.errors import RateLimitedError
from app.core.rate_limit import playlist_limiter
from app.schemas.playlist import PlaylistMetadataRequest, PlaylistMetadataResponse
from app.services.playlist_extractor import extract_playlist_metadata

router = APIRouter(prefix="/api/playlists", tags=["playlists"])


@router.post("/metadata", response_model=PlaylistMetadataResponse)
def post_playlist_metadata(payload: PlaylistMetadataRequest, request: Request) -> PlaylistMetadataResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not playlist_limiter.check(
        client_ip, settings.rate_limit_playlist_per_window, settings.rate_limit_window_seconds
    ):
        raise RateLimitedError("Too many requests. Please wait a moment and try again.")

    return extract_playlist_metadata(payload.url)
