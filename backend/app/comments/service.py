"""Comment business logic and basic guest rate limiting."""
from __future__ import annotations

import re
import threading
import time
from collections import defaultdict, deque

from werkzeug.exceptions import TooManyRequests

_TAG_RE = re.compile(r"<[^>]+>")

# In-memory sliding-window rate limiter for guest comments.
# NOTE: suitable for single/small process MVP; move to Redis/Flask-Limiter
# when running multiple workers in production.
_GUEST_WINDOW_SECONDS = 60
_GUEST_MAX_PER_WINDOW = 10
_lock = threading.Lock()
_guest_hits: dict[str, deque[float]] = defaultdict(deque)


def sanitize_comment_body(body: str) -> str:
    """Minimal sanitization placeholder: strip HTML tags and normalize space."""
    cleaned = _TAG_RE.sub("", body or "").strip()
    return re.sub(r"\s+", " ", cleaned)


def reset_rate_limiter() -> None:
    with _lock:
        _guest_hits.clear()


def enforce_guest_comment_rate_limit(client_key: str) -> None:
    now = time.monotonic()
    with _lock:
        hits = _guest_hits[client_key]
        cutoff = now - _GUEST_WINDOW_SECONDS
        while hits and hits[0] < cutoff:
            hits.popleft()
        if len(hits) >= _GUEST_MAX_PER_WINDOW:
            raise TooManyRequests("Too many comments. Please try again later.")
        hits.append(now)
