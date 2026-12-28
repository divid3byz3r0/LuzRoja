"""Comment sanitization and validation helpers."""
from __future__ import annotations

import re

import bleach


def sanitize_comment_body(body: str) -> str:
    """Strip all HTML markup and normalize whitespace (comments are plain text)."""
    cleaned = bleach.clean(body or "", tags=[], attributes={}, strip=True)
    # Remove any leftover control characters.
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()
