from __future__ import annotations

from fastapi import APIRouter, Request

from app.core.config import settings
from app.core.errors import RateLimitedError
from app.core.rate_limit import metadata_limiter
from app.schemas.metadata import MetadataRequest, MetadataResponse
from app.services.extractor import extract_metadata

router = APIRouter(prefix="/api/metadata", tags=["metadata"])


@router.post("", response_model=MetadataResponse)
def post_metadata(payload: MetadataRequest, request: Request) -> MetadataResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not metadata_limiter.check(
        client_ip, settings.rate_limit_metadata_per_window, settings.rate_limit_window_seconds
    ):
        raise RateLimitedError("Too many requests. Please wait a moment and try again.")

    return extract_metadata(payload.url)
