from __future__ import annotations

import threading
import time
from collections import defaultdict


class SlidingWindowLimiter:
    """Simple in-memory, thread-safe per-key sliding window rate limiter."""

    def __init__(self) -> None:
        self._hits: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()

    def check(self, key: str, limit: int, window_seconds: int) -> bool:
        now = time.time()
        cutoff = now - window_seconds
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] < cutoff:
                hits.pop(0)
            if len(hits) >= limit:
                return False
            hits.append(now)
            return True


metadata_limiter = SlidingWindowLimiter()
download_limiter = SlidingWindowLimiter()
playlist_limiter = SlidingWindowLimiter()
batch_limiter = SlidingWindowLimiter()
