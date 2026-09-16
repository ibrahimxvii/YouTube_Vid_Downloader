# ClipForge

A privacy-conscious media utility for analyzing and downloading **authorized** YouTube video, Shorts, and playlist content. ClipForge detects the real formats a source actually offers, merges separate video/audio streams when needed, and reports live, honest download progress — no simulated downloads, no hardcoded quality lists.

ClipForge is not affiliated with, endorsed by, or approved by YouTube or Google. Use it only for content you own, created, or are otherwise explicitly authorized to download.

## Stack

- **Frontend**: Next.js 16 (App Router, Turbopack), TypeScript, Tailwind CSS v4 — `frontend/`
- **Backend**: FastAPI, yt-dlp, FFmpeg — `backend/`
- No database, no auth layer, no external queue — job/batch state lives in-memory in the backend process, matching the app's anonymous, no-account design.

## Project layout

```
backend/
  app/
    main.py              FastAPI app, middleware, lifespan, cleanup loop
    api/routes/           metadata, downloads, playlists, batches
    services/              extraction, download jobs, batches, archives, url validation
    schemas/                Pydantic request/response models
    core/                    config, logging, errors, rate limiting, security headers
  storage/downloads/      temporary + completed output files (gitignored)
  requirements.txt
  .env.example

frontend/
  app/                     pages, layout, SEO metadata, robots.ts, sitemap.ts
  components/
    downloader/            single-video flow (URL input, formats, progress, result)
    playlist/               playlist + batch flow
    marketing/               homepage sections (how it works, trust, FAQ)
    layout/                   header, footer
  lib/                     API client, types, validators, formatting helpers
  .env.local.example
```

## Requirements

- Node.js 20+ and npm
- Python 3.11+
- [FFmpeg](https://ffmpeg.org/) available on `PATH` (used by yt-dlp to merge separate video/audio streams)

## Local development

**Backend**

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows; use `source .venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
cp .env.example .env
python -m app.main
```

The API serves on `http://localhost:8000` by default (health check: `GET /api/health`).

**Frontend**

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

The app serves on `http://localhost:3000` by default.

## Production

**Backend**

```bash
cd backend
pip install -r requirements.txt
python -m app.main
```

`python -m app.main` binds to `HOST`/`PORT` from `.env` via a real Uvicorn entry point (no CLI flags required). Run it behind a reverse proxy that terminates TLS; the app itself is plain HTTP.

**Frontend**

```bash
cd frontend
npm ci
npm run build
npm run start
```

## Environment variables

### Backend (`backend/.env`, see `backend/.env.example`)

No secrets are required — the app has no accounts, no API keys, and no database credentials.

| Variable | Purpose |
|---|---|
| `FRONTEND_ORIGINS` | Comma-separated list of origins allowed by CORS. Set to the real frontend origin(s) in production. |
| `DOWNLOAD_DIR` | Directory for temporary and completed output files. |
| `MAX_CONCURRENT_DOWNLOADS` | Global concurrency cap across single-video and batch jobs. |
| `JOB_RETENTION_SECONDS` | How long a finished job and its file are kept before cleanup. |
| `METADATA_TTL_SECONDS` | How long an analyzed video/playlist reference stays valid for starting a download. |
| `DOWNLOAD_TIMEOUT_SECONDS` | Hard cap on a single download/merge's processing time. |
| `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_METADATA_PER_WINDOW`, `RATE_LIMIT_DOWNLOAD_PER_WINDOW`, `RATE_LIMIT_PLAYLIST_PER_WINDOW`, `RATE_LIMIT_BATCH_PER_WINDOW` | Per-IP sliding-window rate limits per endpoint group. |
| `MAX_PLAYLIST_ITEMS` | Cap on items analyzed per playlist request. |
| `MAX_BATCH_ITEMS` | Cap on items per batch download request. |
| `MAX_RETRY_ATTEMPTS` | Max retries allowed per failed item. |
| `MAX_ARCHIVE_TOTAL_BYTES` | Max combined size of files packaged into a ZIP archive. |
| `MAX_REQUEST_BODY_BYTES` | Hard cap on incoming request body size. |
| `HOST`, `PORT`, `LOG_LEVEL` | Uvicorn bind address/port and log verbosity. |

### Frontend (`frontend/.env.local`, see `frontend/.env.local.example`)

Both variables are intentionally public (`NEXT_PUBLIC_*`) — they're base URLs, not secrets.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Backend API origin the frontend calls. |
| `NEXT_PUBLIC_SITE_URL` | Public site URL used for canonical links, Open Graph tags, and the sitemap. |

## API overview

All routes are prefixed `/api` and return a consistent `{"error": {"code", "message"}}` envelope on failure. Job/file/archive routes are marked `noindex` and are never cached.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/metadata` | Analyze a single video/Shorts URL |
| `POST` | `/api/downloads` | Start a download job |
| `GET` | `/api/downloads/{job_id}` | Poll job status |
| `GET` | `/api/downloads/{job_id}/events` | Live job progress (SSE) |
| `GET` | `/api/downloads/{job_id}/file` | Download the completed file |
| `DELETE` | `/api/downloads/{job_id}` | Cancel a job |
| `POST` | `/api/downloads/{job_id}/retry` | Retry a failed job |
| `POST` | `/api/playlists/metadata` | Analyze a playlist URL |
| `POST` | `/api/batches` | Start a batch download from selected playlist items |
| `GET` | `/api/batches/{batch_id}` | Poll batch status |
| `GET` | `/api/batches/{batch_id}/items` | Poll per-item status |
| `GET` | `/api/batches/{batch_id}/events` | Live batch progress (SSE) |
| `POST` | `/api/batches/{batch_id}/cancel` | Cancel a batch |
| `POST` | `/api/batches/{batch_id}/items/{video_id}/retry` | Retry one failed batch item |
| `GET` | `/api/batches/{batch_id}/archive` | Download a ZIP of completed items |
| `GET` | `/api/health` | Health check |

## Notes on architecture

- Job and batch state is held in-memory in the backend process. Restarting the backend clears in-flight jobs; this is an intentional trade-off for a single-instance, no-database deployment.
- Downloads run through yt-dlp as a Python library (not shelled out), with `noprogress`/`quiet` set and a custom log adapter so all output goes through structured logging instead of raw stdout.
- Output filenames are sanitized; archive entries are sanitized against zip-slip; temporary files are cleaned up on completion, cancellation, and failure, plus a periodic sweep for anything orphaned.
- Concurrency is bounded by a semaphore (`MAX_CONCURRENT_DOWNLOADS`) shared by single-video and batch jobs.

## What's not included

- No user accounts or authentication — job/file access relies on unguessable IDs, appropriate for an anonymous single-instance deployment.
- No persistent database — job history does not survive a backend restart.
- No support for private, DRM-protected, or non-YouTube content.
