from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import batches, downloads, metadata, playlists
from app.core.config import settings
from app.core.errors import AppError
from app.core.logging import configure_logging, get_logger
from app.core.security_middleware import BodySizeLimitMiddleware, SecurityHeadersMiddleware
from app.services import batch_service, download_service, extractor, playlist_extractor

configure_logging()
logger = get_logger(__name__)

_CLEANUP_INTERVAL_SECONDS = 60


async def _cleanup_loop() -> None:
    while True:
        try:
            download_service.cleanup_expired_jobs()
            extractor.purge_expired()
            playlist_extractor.purge_expired()
            batch_service.cleanup_expired_batches()
        except Exception:  # noqa: BLE001 - the cleanup loop must never die
            logger.exception("Background cleanup pass failed")
        await asyncio.sleep(_CLEANUP_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.download_path.mkdir(parents=True, exist_ok=True)
    task = asyncio.create_task(_cleanup_loop())
    logger.info("ClipForge backend started")
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        logger.info("ClipForge backend shut down")


app = FastAPI(title="ClipForge API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(BodySizeLimitMiddleware)

if not settings.allowed_origins:
    logger.warning(
        "FRONTEND_ORIGINS is empty - no browser origin will be able to call this API."
    )


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "An unexpected server error occurred. Please try again.",
            }
        },
    )


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok"}


app.include_router(metadata.router)
app.include_router(downloads.router)
app.include_router(playlists.router)
app.include_router(batches.router)


if __name__ == "__main__":
    import uvicorn

import utils.transport
import utils.session
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level,
    )
