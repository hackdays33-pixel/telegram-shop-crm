"""Відправка повідомлень у Telegram через Bot API (використовується CRM)."""
import logging

import httpx

from app.config import settings

log = logging.getLogger(__name__)


async def send_telegram(chat_id: int | None, text: str, token: str | None = None) -> bool:
    token = token if token is not None else settings.bot_token
    if not token or not chat_id:
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True},
            )
            return r.status_code == 200
    except httpx.HTTPError as e:  # pragma: no cover
        log.warning("Telegram send failed: %s", e)
        return False
