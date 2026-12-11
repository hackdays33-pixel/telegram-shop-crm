"""Єдина точка запуску: CRM (FastAPI) + Telegram-бот (якщо задано BOT_TOKEN)."""
import asyncio
import logging

import uvicorn

from app.config import settings
from app.seed import seed_if_empty


async def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if seed_if_empty():
        logging.info("Базу заповнено демо-даними")
    from crm.main import app

    server = uvicorn.Server(uvicorn.Config(app, host=settings.crm_host, port=settings.crm_port, log_level="info"))
    tasks = [server.serve()]
    if settings.bot_token:
        from bot.main import run_bot

        tasks.append(run_bot())
    else:
        logging.warning("BOT_TOKEN не задано — запускаю лише CRM")
    logging.info("CRM: http://localhost:%s", settings.crm_port)
    await asyncio.gather(*tasks)


if __name__ == "__main__":
    asyncio.run(main())
