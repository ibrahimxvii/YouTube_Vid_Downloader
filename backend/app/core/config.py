from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    frontend_origins: str = "http://localhost:3000"

    download_dir: str = "./storage/downloads"

    max_concurrent_downloads: int = 3
    job_retention_seconds: int = 1800
    metadata_ttl_seconds: int = 900
    download_timeout_seconds: int = 1800

    rate_limit_window_seconds: int = 60
    rate_limit_metadata_per_window: int = 20
    rate_limit_download_per_window: int = 10
    rate_limit_playlist_per_window: int = 10
    rate_limit_batch_per_window: int = 8

    max_playlist_items: int = 50
    max_batch_items: int = 50
    max_retry_attempts: int = 2
    max_archive_total_bytes: int = 2 * 1024 * 1024 * 1024  # 2 GB
    max_request_body_bytes: int = 64 * 1024  # 64 KB - every JSON request body is tiny

    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "info"

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]

    @property
    def download_path(self) -> Path:
        path = Path(self.download_dir).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
