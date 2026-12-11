from aiogram import F, Router
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from app.db import session_scope
from app.models import Product
from app.services import find_promo, money
from bot import cart_store
from bot.keyboards import BTN_CART, cancel_kb, ikb, main_menu
from bot.states import PromoInput

router = Router()


def render_cart(uid: int):
    items = cart_store.carts.get(uid) or {}
    if not items:
        return "🛒 Кошик порожній. Загляньте в каталог 🛍", ikb([[("🛍 Каталог", "cats")]])
    lines, rows, sub = ["🛒 <b>Ваш кошик</b>\n"], [], 0
    with session_scope() as s:
        for pid, q in list(items.items()):
            p = s.get(Product, pid)
            if not p:
                continue
            sub += p.price * q
            lines.append(f"• {p.name}\n   {q} × {money(p.price)} = <b>{money(p.price * q)}</b>")
            rows.append([(f"➖", f"dec:{pid}"), (f"{p.name[:22]} ({q})", f"prod:{pid}"), ("➕", f"inc:{pid}")])
        promo = find_promo(s, cart_store.promos.get(uid, ""))
        disc = round(sub * promo.percent / 100) if promo else 0
        if promo:
            lines.append(f"\n🎟 Промокод <b>{promo.code}</b> −{promo.percent}%: −{money(disc)}")
    lines.append(f"\n💰 До сплати: <b>{money(sub - disc)}</b>")
    rows += [[("🎟 Промокод", "promo"), ("🗑 Очистити", "clear")], [("✅ Оформити замовлення", "checkout")]]
    return "\n".join(lines), ikb(rows)


@router.message(F.text == BTN_CART)
async def cart_msg(m: Message):
    text, kb = render_cart(m.from_user.id)
    await m.answer(text, reply_markup=kb)


@router.callback_query(F.data == "cart")
async def cart_cb(c: CallbackQuery):
    text, kb = render_cart(c.from_user.id)
    await c.message.edit_text(text, reply_markup=kb)
    await c.answer()


@router.callback_query(F.data.regexp(r"^(inc|dec):\d+$"))
async def change_qty(c: CallbackQuery):
    op, pid = c.data.split(":")
    pid = int(pid)
    if op == "inc":
        with session_scope() as s:
            p = s.get(Product, pid)
            if not p or p.stock <= cart_store.carts[c.from_user.id].get(pid, 0):
                return await c.answer("Більше немає на складі", show_alert=True)
    cart_store.add(c.from_user.id, pid, 1 if op == "inc" else -1)
    await cart_cb(c)


@router.callback_query(F.data == "clear")
async def clear(c: CallbackQuery):
    cart_store.clear(c.from_user.id)
    await cart_cb(c)


@router.callback_query(F.data == "promo")
async def promo_ask(c: CallbackQuery, state: FSMContext):
    await state.set_state(PromoInput.code)
    await c.message.answer("Введіть промокод (наприклад, START10):", reply_markup=cancel_kb())
    await c.answer()


@router.message(PromoInput.code)
async def promo_set(m: Message, state: FSMContext):
    await state.clear()
    if m.text == "❌ Скасувати":
        return await m.answer("Скасовано", reply_markup=main_menu())
    with session_scope() as s:
        p = find_promo(s, m.text or "")
        ok = (p.code, p.percent) if p else None
    if not ok:
        return await m.answer("❌ Такого промокоду немає або він неактивний.", reply_markup=main_menu())
    cart_store.promos[m.from_user.id] = ok[0]
    await m.answer(f"✅ Промокод {ok[0]} застосовано: −{ok[1]}%", reply_markup=main_menu())
    text, kb = render_cart(m.from_user.id)
    await m.answer(text, reply_markup=kb)
