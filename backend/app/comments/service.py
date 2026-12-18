"""Comment business logic.

Rules:
- Guest comments are untrusted input.
- Store new guest comments as pending moderation status.
- Public reads should return approved comments only.
- Add rate limiting/sanitization at the edge (middleware/proxy) and in service validation.
"""
from __future__ import annotations

import re

_TAG_RE = re.compile(r"<[^>]+>")


def sanitize_comment_body(body: str) -> str:
    # Minimal placeholder sanitization; replace with a robust sanitizer before production.
    cleaned = _TAG_RE.sub("", body or "").strip()
    return re.sub(r"\s+", " ", cleaned)
