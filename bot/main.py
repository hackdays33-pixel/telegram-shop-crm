"""Точка входу Telegram-бота (aiogram 3)."""
import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage

from app.config import settings
from app.seed import seed_if_empty
from bot.handlers import admin, cart, catalog, checkout, orders


def build_dispatcher() -> Dispatcher:
    dp = Dispatcher(storage=MemoryStorage())
    # admin першим — щоб стан введення ТТН перехоплювався раніше
    dp.include_routers(admin.router, checkout.router, cart.router, catalog.router, orders.router)
    return dp


async def run_bot():
    if not settings.bot_token:
        raise RuntimeError("BOT_TOKEN не задано в .env")
    bot = Bot(settings.bot_token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = build_dispatcher()
    logging.info("Бот запущено")
    await dp.start_polling(bot)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    seed_if_empty()
    asyncio.run(run_bot())
