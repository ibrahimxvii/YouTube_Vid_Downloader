from __future__ import annotations


class AppError(Exception):
    """Base error carrying an HTTP status, a stable code, and a user-safe message.

    Any internal detail (stack traces, yt-dlp/ffmpeg output, filesystem paths) must
    never be attached here — only what is safe to show directly in the UI.
    """

    status_code: int = 500
    code: str = "internal_error"

    def __init__(self, message: str, *, status_code: int | None = None, code: str | None = None):
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.code = code


class InvalidUrlError(AppError):
    status_code = 400
    code = "invalid_url"


class UnsupportedHostError(AppError):
    status_code = 400
    code = "unsupported_host"


class MetadataExtractionError(AppError):
    status_code = 422
    code = "metadata_extraction_failed"


class MediaReferenceExpiredError(AppError):
    status_code = 410
    code = "media_reference_expired"


class FormatUnavailableError(AppError):
    status_code = 422
    code = "format_unavailable"


class JobNotFoundError(AppError):
    status_code = 404
    code = "job_not_found"


class JobNotReadyError(AppError):
    status_code = 409
    code = "job_not_ready"


class DownloadFailedError(AppError):
    status_code = 502
    code = "download_failed"


class ProcessingFailedError(AppError):
    status_code = 502
    code = "processing_failed"


class TimeoutExceededError(AppError):
    status_code = 504
    code = "timeout_exceeded"


class ServerBusyError(AppError):
    status_code = 503
    code = "server_busy"


class RateLimitedError(AppError):
    status_code = 429
    code = "rate_limited"


class PlaylistExtractionError(AppError):
    status_code = 422
    code = "playlist_extraction_failed"


class PlaylistReferenceExpiredError(AppError):
    status_code = 410
    code = "playlist_reference_expired"


class QualityUnavailableError(AppError):
    status_code = 422
    code = "quality_unavailable"


class NoItemsSelectedError(AppError):
    status_code = 400
    code = "no_items_selected"


class TooManyItemsError(AppError):
    status_code = 400
    code = "too_many_items"


class BatchNotFoundError(AppError):
    status_code = 404
    code = "batch_not_found"


class RetryNotAllowedError(AppError):
    status_code = 409
    code = "retry_not_allowed"


class RetryLimitExceededError(AppError):
    status_code = 409
    code = "retry_limit_exceeded"


class ArchiveNotReadyError(AppError):
    status_code = 409
    code = "archive_not_ready"


class ArchiveTooLargeError(AppError):
    status_code = 413
    code = "archive_too_large"
