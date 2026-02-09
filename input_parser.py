#!/usr/bin/env python3
"""Input normalization helpers for URL-based download flows."""

from __future__ import annotations

import re
from urllib.parse import urlparse


_URL_EDGE_CHARS = " \t\r\n\v\f.,!?;:，。！？；：、()（）[]【】{}「」『』《》<>\"'“”‘’"

# Prefer Douyin URLs when multiple links exist in pasted text.
_URL_PATH_CHARS = r"[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]*"

_DOUYIN_URL_PATTERN = re.compile(
    rf"(?:(?:https?://)?(?:v\.douyin\.com|www\.douyin\.com|m\.douyin\.com|douyin\.com)(?::\d+)?(?:/{_URL_PATH_CHARS})?)",
    re.IGNORECASE,
)

# Generic fallback for any HTTP(S) URL.
_GENERIC_URL_PATTERN = re.compile(
    rf"https?://[A-Za-z0-9.-]+(?::\d+)?(?:/{_URL_PATH_CHARS})?",
    re.IGNORECASE,
)


def _strip_url_noise(url: str) -> str:
    return url.strip(_URL_EDGE_CHARS)


def _ensure_scheme(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme:
        return url
    return f"https://{url}"


def _is_http_url(value: str) -> bool:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"}:
        return False

    if not parsed.netloc or any(ch.isspace() for ch in parsed.netloc):
        return False

    host = parsed.hostname
    if not host or any(ch.isspace() for ch in host):
        return False

    return "." in host or host == "localhost"


def extract_url_from_text(text: str) -> str | None:
    """Extract a best-effort downloadable URL from free-form text.

    Strategy:
    1) Prefer Douyin domains when present.
    2) Fallback to first generic HTTP(S) URL.
    3) Trim trailing punctuation noise from copied share text.
    """
    if not text:
        return None

    source = str(text).strip()
    if not source:
        return None

    candidates: list[str] = []

    douyin_match = _DOUYIN_URL_PATTERN.search(source)
    if douyin_match:
        candidates.append(douyin_match.group(0))

    generic_match = _GENERIC_URL_PATTERN.search(source)
    if generic_match:
        candidates.append(generic_match.group(0))

    for candidate in candidates:
        cleaned = _strip_url_noise(candidate)
        normalized = _ensure_scheme(cleaned)
        if _is_http_url(normalized):
            return normalized

    return None


def normalize_user_input_to_url(user_input: str) -> str | None:
    """Normalize user input into a valid HTTP(S) URL if possible.

    Accepts either:
    - a direct URL
    - a share text blob containing an embedded URL
    """
    if user_input is None:
        return None

    raw = str(user_input).strip()
    if not raw:
        return None

    if not re.search(r"\s", raw):
        direct_candidate = _ensure_scheme(_strip_url_noise(raw))
        if _is_http_url(direct_candidate):
            return direct_candidate

    return extract_url_from_text(raw)
