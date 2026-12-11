from aiogram import F, Router
from aiogram.filters import CommandStart
from aiogram.types import CallbackQuery, Message
from sqlalchemy import select

from app.config import settings
from app.db import session_scope
from app.models import Category, Product
from app.services import money
from bot import cart_store
from bot.keyboards import BTN_CATALOG, BTN_HELP, ikb, main_menu

router = Router()


@router.message(CommandStart())
async def start(m: Message):
    await m.answer(
        f"👋 Вітаємо в <b>{settings.shop_name}</b>!\n\nГаджети та аксесуари з доставкою Новою Поштою по всій Україні.\n"
        "Оплата: післяплата або на картку.\n\nОберіть розділ нижче 👇",
        reply_markup=main_menu(),
    )


@router.message(F.text == BTN_HELP)
async def help_(m: Message):
    await m.answer("💬 Напишіть своє питання сюди — менеджер відповість протягом 15 хвилин (9:00–21:00).")


def categories_kb():
    with session_scope() as s:
        cats = s.scalars(select(Category).order_by(Category.id)).all()
        rows = [[(f"{c.emoji} {c.name}", f"cat:{c.id}")] for c in cats]
    return ikb(rows)


@router.message(F.text == BTN_CATALOG)
async def catalog(m: Message):
    await m.answer("🛍 <b>Каталог</b> — оберіть категорію:", reply_markup=categories_kb())


@router.callback_query(F.data == "cats")
async def cats_cb(c: CallbackQuery):
    await c.message.edit_text("🛍 <b>Каталог</b> — оберіть категорію:", reply_markup=categories_kb())
    await c.answer()


@router.callback_query(F.data.startswith("cat:"))
async def category(c: CallbackQuery):
    cid = int(c.data.split(":")[1])
    with session_scope() as s:
        cat = s.get(Category, cid)
        prods = s.scalars(select(Product).where(Product.category_id == cid, Product.is_active).order_by(Product.price)).all()
        rows = [[(f"{p.name} — {money(p.price)}{'' if p.stock else ' (немає)'}", f"prod:{p.id}")] for p in prods]
        title = f"{cat.emoji} <b>{cat.name}</b>" if cat else "Категорія"
    rows.append([("⬅️ До категорій", "cats")])
    await c.message.edit_text(title if prods else f"{title}\n\nПоки що порожньо.", reply_markup=ikb(rows))
    await c.answer()


@router.callback_query(F.data.startswith("prod:"))
async def product(c: CallbackQuery):
    pid = int(c.data.split(":")[1])
    with session_scope() as s:
        p = s.get(Product, pid)
        if not p or not p.is_active:
            return await c.answer("Товар недоступний", show_alert=True)
        stock = "✅ В наявності" if p.stock > 5 else (f"⚠️ Залишилось {p.stock} шт." if p.stock else "❌ Немає в наявності")
        text = f"<b>{p.name}</b>\n\n{p.description}\n\n💰 <b>{money(p.price)}</b>\n{stock}\nАртикул: {p.sku}"
        cat_id = p.category_id
        in_cart = cart_store.carts[c.from_user.id].get(p.id, 0)
        rows = []
        if p.stock:
            rows.append([("➕ Додати в кошик" + (f" ({in_cart})" if in_cart else ""), f"add:{p.id}")])
        rows.append([("🛒 Кошик", "cart"), ("⬅️ Назад", f"cat:{cat_id}")])
    await c.message.edit_text(text, reply_markup=ikb(rows))
    await c.answer()


@router.callback_query(F.data.startswith("add:"))
async def add(c: CallbackQuery):
    pid = int(c.data.split(":")[1])
    with session_scope() as s:
        p = s.get(Product, pid)
        have = cart_store.carts[c.from_user.id].get(pid, 0)
        if not p or p.stock <= have:
            return await c.answer("Більше немає на складі", show_alert=True)
    cart_store.add(c.from_user.id, pid)
    await c.answer("Додано в кошик ✅")
    await product(c)
