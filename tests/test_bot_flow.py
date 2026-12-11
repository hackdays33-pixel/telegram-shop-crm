"""Наскрізний тест бота: оформлення замовлення через апдейти aiogram без мережі."""
import asyncio
from datetime import datetime

from aiogram import Bot
from aiogram.client.default import DefaultBotProperties
from aiogram.client.session.base import BaseSession
from aiogram.methods import AnswerCallbackQuery, TelegramMethod
from aiogram.types import CallbackQuery, Chat, Contact, Message, Update, User
from sqlalchemy import select

from app.config import settings
from app.db import session_scope
from app.models import Order

USER = User(id=4242, is_bot=False, first_name="Дмитро", username="dmytro")
CHAT = Chat(id=4242, type="private")
ADMIN = 9001


class FakeSession(BaseSession):
    def __init__(self):
        super().__init__()
        self.sent: list[TelegramMethod] = []

    async def make_request(self, bot, method, timeout=None):
        self.sent.append(method)
        if isinstance(method, AnswerCallbackQuery):
            return True
        chat_id = getattr(method, "chat_id", CHAT.id) or CHAT.id
        return Message(message_id=len(self.sent), date=datetime.now(), chat=Chat(id=chat_id, type="private"),
                       text=getattr(method, "text", "") or "")

    async def stream_content(self, *a, **k):  # pragma: no cover
        yield b""

    async def close(self):
        pass


def test_full_checkout_via_bot(fresh_db):
    settings.admin_ids = [ADMIN]
    from bot.main import build_dispatcher

    session = FakeSession()
    bot = Bot("42:TEST", session=session, default=DefaultBotProperties(parse_mode="HTML"))
    dp = build_dispatcher()
    n = iter(range(1, 1000))
    base_msg = Message(message_id=1, date=datetime.now(), chat=CHAT, from_user=USER, text="")

    async def msg(text=None, contact=None):
        m = Message(message_id=next(n), date=datetime.now(), chat=CHAT, from_user=USER, text=text, contact=contact)
        await dp.feed_update(bot, Update(update_id=next(n), message=m))

    async def cb(data):
        c = CallbackQuery(id=str(next(n)), from_user=USER, chat_instance="x", data=data, message=base_msg)
        await dp.feed_update(bot, Update(update_id=next(n), callback_query=c))

    async def flow():
        await msg("/start")
        await msg("🛍 Каталог")
        await cb("cat:1")
        await cb("add:1")
        await cb("add:1")
        await cb("cart")
        await cb("promo")
        await msg("START10")
        await cb("checkout")
        await msg("Кіпа Дмитро")
        await msg(contact=Contact(phone_number="380671234567", first_name="Дмитро", user_id=USER.id))
        await msg("Київ")
        await msg("12")
        await cb("pay:card")
        await cb("confirm")
        await msg("📦 Мої замовлення")

    asyncio.run(flow())
    texts = [getattr(m, "text", "") or "" for m in session.sent]
    assert any("Вітаємо" in t for t in texts)
    assert any("Промокод START10 застосовано" in t for t in texts)
    assert any("Замовлення прийнято" in t and "4441" in t for t in texts)
    assert any(getattr(m, "chat_id", None) == ADMIN and "Нове замовлення" in (m.text or "") for m in session.sent)
    assert "Ваші останні замовлення" in texts[-1]
    with session_scope() as s:
        o = s.scalars(select(Order).order_by(Order.id.desc())).first()
        assert o.customer.tg_id == USER.id and o.customer.phone == "+380671234567"
        assert o.np_branch == "Відділення №12" and o.payment_method == "card"
        assert o.promo_code == "START10" and o.total == 1899 * 2 - round(1899 * 2 * 0.1)


def test_admin_buttons_and_ttn(fresh_db):
    """Адмін підтверджує замовлення кнопкою і додає ТТН — клієнт отримує повідомлення."""
    settings.admin_ids = [ADMIN]
    from bot.handlers import admin, cart, catalog, checkout, orders

    for r in (admin.router, checkout.router, cart.router, catalog.router, orders.router):
        r._parent_router = None  # дозволяємо повторне підключення в тестах
    from bot.main import build_dispatcher

    session = FakeSession()
    bot = Bot("42:TEST", session=session, default=DefaultBotProperties(parse_mode="HTML"))
    dp = build_dispatcher()
    admin_user = User(id=ADMIN, is_bot=False, first_name="Адмін")
    admin_chat = Chat(id=ADMIN, type="private")
    with session_scope() as s:
        o = s.scalars(select(Order).where(Order.status == "new")).first()
        oid, client_tg = o.id, o.customer.tg_id
    base = Message(message_id=1, date=datetime.now(), chat=admin_chat, from_user=admin_user, text="")

    async def flow():
        await dp.feed_update(bot, Update(update_id=1, callback_query=CallbackQuery(
            id="1", from_user=admin_user, chat_instance="x", data=f"adm:confirmed:{oid}", message=base)))
        await dp.feed_update(bot, Update(update_id=2, message=Message(
            message_id=2, date=datetime.now(), chat=admin_chat, from_user=admin_user, text=f"/ttn {oid} 20450987654321")))
        # не-адмін не може міняти статуси
        await dp.feed_update(bot, Update(update_id=3, callback_query=CallbackQuery(
            id="3", from_user=USER, chat_instance="x", data=f"adm:canceled:{oid}", message=base)))

    asyncio.run(flow())
    to_client = [m.text for m in session.sent if getattr(m, "chat_id", None) == client_tg]
    assert any("підтверджено" in t for t in to_client)
    assert any("20450987654321" in t for t in to_client)
    with session_scope() as s:
        o = s.get(Order, oid)
        assert o.status == "shipped" and o.ttn == "20450987654321"
