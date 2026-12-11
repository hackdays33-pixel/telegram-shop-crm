from aiogram import F, Router
from aiogram.types import Message
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db import session_scope
from app.models import Customer, Order
from app.services import order_text
from bot.keyboards import BTN_ORDERS

router = Router()


@router.message(F.text == BTN_ORDERS)
async def my_orders(m: Message):
    with session_scope() as s:
        cust = s.scalar(select(Customer).where(Customer.tg_id == m.from_user.id))
        orders = s.scalars(select(Order).options(selectinload(Order.items)).where(Order.customer_id == cust.id)
                           .order_by(Order.id.desc()).limit(5)).all() if cust else []
        texts = [order_text(o) for o in orders]
    if not texts:
        return await m.answer("У вас ще немає замовлень. Час це виправити 🛍")
    await m.answer("📦 <b>Ваші останні замовлення:</b>\n\n" + "\n\n".join(texts))
