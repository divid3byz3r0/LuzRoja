"""Free Telegram Bot API notifications for platform admins.

Configure with TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_IDS (comma-separated
chat ids). The feature is a no-op when either value is missing.
"""
from __future__ import annotations

import html
import logging
import threading

import requests
from flask import current_app

logger = logging.getLogger(__name__)

TELEGRAM_API_BASE = "https://api.telegram.org"
MAX_TEXT_PREVIEW = 500


def _escape(value, max_len: int = 300) -> str:
    text = str(value or "").strip()
    if len(text) > max_len:
        text = text[: max_len - 1] + "…"
    return html.escape(text, quote=False)


def _admin_url(path: str = "/admin") -> str:
    base = (current_app.config.get("FRONTEND_URL") or "").rstrip("/")
    return f"{base}{path}" if base else path


def _send_text(token: str, chat_id: str, text: str, timeout: float) -> bool:
    url = f"{TELEGRAM_API_BASE}/bot{token}/sendMessage"
    try:
        response = requests.post(
            url,
            json={
                "chat_id": chat_id,
                "text": text,
                "parse_mode": "HTML",
                "disable_web_page_preview": True,
            },
            timeout=timeout,
        )
        if not response.ok:
            logger.warning(
                "Telegram sendMessage failed for chat %s: HTTP %s %s",
                chat_id,
                response.status_code,
                (response.text or "")[:200],
            )
            return False
        return True
    except Exception as exc:  # Never break request handling or leak the bot token.
        logger.warning("Telegram notification failed for chat %s: %s", chat_id, exc.__class__.__name__)
        return False


def _deliver(token: str, chat_ids: tuple[str, ...], text: str, timeout: float) -> None:
    for chat_id in chat_ids:
        _send_text(token, chat_id, text, timeout)


def notify_admins(text: str) -> None:
    """Send an HTML-formatted alert to configured admin chats (best-effort)."""
    token = (current_app.config.get("TELEGRAM_BOT_TOKEN") or "").strip()
    chat_ids = tuple(str(cid).strip() for cid in (current_app.config.get("TELEGRAM_ADMIN_CHAT_IDS") or []) if str(cid).strip())
    if not token or not chat_ids:
        return
    timeout = float(current_app.config.get("TELEGRAM_TIMEOUT_SECONDS", 4))
    if current_app.config.get("TESTING"):
        _deliver(token, chat_ids, text, timeout)
        return
    # Fire-and-forget so Telegram outages/slowness never block user requests.
    thread = threading.Thread(target=_deliver, args=(token, chat_ids, text, timeout), daemon=True)
    thread.start()


def notify_contact_message(message) -> None:
    if message.category == "account_deletion":
        title = "🗑️ <b>Account deletion request</b>"
    elif message.category == "premium":
        title = "💎 <b>Premium inquiry</b>"
    else:
        title = "📩 <b>New contact message</b>"
    url = _admin_url("/admin")
    text = "\n".join(
        [
            title,
            f"Category: <b>{_escape(message.category, 40)}</b>",
            f"From: {_escape(message.name, 120)} ({_escape(message.email, 320)})",
            f"Message: {_escape(message.message, MAX_TEXT_PREVIEW)}",
            f'<a href="{_escape(url, 500)}">Open admin contact inbox</a>',
        ]
    )
    notify_admins(text)


def notify_report(report) -> None:
    lines = [
        "🚩 <b>New content report</b>",
        f"Target: <b>{_escape(report.target_type, 20)}</b> <code>{_escape(report.target_id, 60)}</code>",
        f"Reason: <b>{_escape(report.reason, 80)}</b>",
    ]
    if report.details:
        lines.append(f"Details: {_escape(report.details, MAX_TEXT_PREVIEW)}")
    if report.reporter_name or report.reporter_email:
        reporter = " / ".join(x for x in (report.reporter_name, report.reporter_email) if x)
        lines.append(f"Reporter: {_escape(reporter, 200)}")
    lines.append(f'<a href="{_escape(_admin_url("/admin"), 500)}">Open admin reports queue</a>')
    notify_admins("\n".join(lines))


def notify_verification_ready(request, model) -> None:
    text = "\n".join(
        [
            "🪪 <b>Verification ready for review</b>",
            f"Model: {_escape(getattr(model, 'display_name', ''), 120)} ({_escape(getattr(model, 'email', ''), 320)})",
            f"Reference code: <code>{_escape(request.reference_code, 20)}</code>",
            "Photo with code uploaded. Documents remain private in the admin panel.",
            f'<a href="{_escape(_admin_url("/admin"), 500)}">Open verification queue</a>',
        ]
    )
    notify_admins(text)


def notify_ad_submitted(ad, model) -> None:
    location = ""
    city = getattr(getattr(ad, "city", None), "name_en", None)
    country = getattr(getattr(ad, "country", None), "name_en", None)
    if city and country:
        location = f"{city}, {country}"
    else:
        location = country or city or ""
    lines = [
        "📝 <b>Ad submitted for review</b>",
        f"Title: {_escape(ad.title, 160)}",
        f"Model: {_escape(getattr(model, 'display_name', ''), 120)} ({_escape(getattr(model, 'email', ''), 320)})",
    ]
    if location:
        lines.append(f"Location: {_escape(location, 160)}")
    lines.append(f'<a href="{_escape(_admin_url("/admin"), 500)}">Open pending ads</a>')
    notify_admins("\n".join(lines))


def notify_daily_digest() -> None:
    """Send one daily summary alert with pending queues and recent referral signups."""
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import func

    from app.extensions import db
    from app.models.ad import Ad
    from app.models.comment import Comment
    from app.models.contact_message import ContactMessage
    from app.models.media import Media
    from app.models.model import Model
    from app.models.report import Report
    from app.models.verification_request import VerificationRequest

    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=24)

    def count(model, *conditions) -> int:
        return int(db.session.scalar(db.select(func.count()).select_from(model).where(*conditions)) or 0)

    pending_ads = count(Ad, Ad.status == "pending_review")
    pending_media = count(Media, Media.status == "pending", Media.processing_status == "processed")
    pending_comments = count(Comment, Comment.status == "pending")
    pending_verifications = count(VerificationRequest, VerificationRequest.status == "pending")
    open_reports = count(Report, Report.status == "open")
    new_messages = count(ContactMessage, ContactMessage.status == "new")
    referral_signups_24h = count(
        Model,
        Model.referred_by_model_id.is_not(None),
        Model.created_at >= since,
    )

    text = "\n".join(
        [
            "📊 <b>Luz Roja daily digest</b>",
            f"Pending ads: <b>{pending_ads}</b>",
            f"Pending media: <b>{pending_media}</b>",
            f"Pending comments: <b>{pending_comments}</b>",
            f"Pending verifications: <b>{pending_verifications}</b>",
            f"Open reports: <b>{open_reports}</b>",
            f"New contact messages: <b>{new_messages}</b>",
            f"Referral signups (24h): <b>{referral_signups_24h}</b>",
            f'<a href="{_escape(_admin_url("/admin"), 500)}">Open admin panel</a>',
        ]
    )
    notify_admins(text)


def send_test_message() -> dict:
    """Send a test alert synchronously; used by the Flask CLI."""
    token = (current_app.config.get("TELEGRAM_BOT_TOKEN") or "").strip()
    chat_ids = [str(cid).strip() for cid in (current_app.config.get("TELEGRAM_ADMIN_CHAT_IDS") or []) if str(cid).strip()]
    if not token or not chat_ids:
        return {"configured": False, "sent": 0, "failed": 0}
    timeout = float(current_app.config.get("TELEGRAM_TIMEOUT_SECONDS", 4))
    text = "✅ <b>Luz Roja</b> Telegram notifications are configured correctly."
    sent = 0
    failed = 0
    for chat_id in chat_ids:
        if _send_text(token, chat_id, text, timeout):
            sent += 1
        else:
            failed += 1
    return {"configured": True, "sent": sent, "failed": failed}


def fetch_recent_chat_ids() -> list[dict]:
    """Read recent getUpdates entries so admins can discover their chat id."""
    token = (current_app.config.get("TELEGRAM_BOT_TOKEN") or "").strip()
    if not token:
        raise RuntimeError("TELEGRAM_BOT_TOKEN is not configured")
    url = f"{TELEGRAM_API_BASE}/bot{token}/getUpdates"
    try:
        response = requests.get(url, params={"limit": 100}, timeout=8)
        data = response.json()
    except Exception as exc:
        raise RuntimeError(f"Telegram getUpdates failed: {exc.__class__.__name__}") from exc
    if not response.ok or not data.get("ok"):
        raise RuntimeError("Telegram getUpdates returned an error; check the bot token")
    seen: dict[str, dict] = {}
    for update in data.get("result", []):
        for key in ("message", "channel_post"):
            message = update.get(key)
            if not message:
                continue
            chat = message.get("chat") or {}
            chat_id = str(chat.get("id", "")).strip()
            if not chat_id:
                continue
            seen[chat_id] = {
                "chat_id": chat_id,
                "type": chat.get("type", "unknown"),
                "title": chat.get("title") or chat.get("username") or chat.get("first_name") or "",
            }
    return list(seen.values())
