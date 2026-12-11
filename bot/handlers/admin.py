from aiogram import Bot, F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message

from app.config import settings
from app.db import session_scope
from app.models import STATUS_UA
from app.services import ShopError, dashboard, load_order, money, order_text, set_status, set_ttn, status_message
from bot.keyboards import admin_order_kb
from bot.states import AdminTTN

router = Router()


def is_admin(event) -> bool:
    """Фільтр: дія доступна лише адмінам з ADMIN_IDS."""
    return bool(event.from_user) and event.from_user.id in settings.admin_ids


async def notify_customer(bot: Bot, tg_id, text):
    if tg_id:
        try:
            await bot.send_message(tg_id, text)
        except Exception:
            pass


@router.message(Command("admin"), is_admin)
async def admin_stats(m: Message):
    with session_scope() as s:
        d = dashboard(s)
    br = "\n".join(f"• {STATUS_UA[k]}: {v}" for k, v in d["status_breakdown"].items())
    low = "\n".join(f"⚠️ {p['name']} — {p['stock']} шт." for p in d["low_stock"]) or "—"
    await m.answer(f"📊 <b>Статистика</b>\nВиручка: {money(d['revenue'])}\nЗамовлень: {d['orders_count']}\n"
                   f"Середній чек: {money(d['avg_check'])}\n\n{br}\n\n<b>Закінчуються:</b>\n{low}\n\n"
                   "Команди: /order 12 — картка замовлення, /ttn 12 20450987654321 — додати ТТН")


@router.message(Command("order"), is_admin)
async def admin_order(m: Message):
    parts = (m.text or "").split()
    if len(parts) < 2 or not parts[1].isdigit():
        return await m.answer("Формат: /order 12")
    with session_scope() as s:
        o = load_order(s, int(parts[1]))
        text = order_text(o, admin=True) if o else None
    await m.answer(text or "Не знайдено", reply_markup=admin_order_kb(int(parts[1])) if text else None)


async def _apply_ttn(bot: Bot, oid: int, ttn: str) -> str:
    with session_scope() as s:
        o = load_order(s, oid)
        if not o:
            return "Замовлення не знайдено"
        set_ttn(s, o, ttn)
        tg, msg = o.customer.tg_id, status_message(o)
    await notify_customer(bot, tg, msg)
    return f"✅ ТТН {ttn} додано до №{oid}, клієнта повідомлено."


@router.message(Command("ttn"), is_admin)
async def admin_ttn_cmd(m: Message, bot: Bot):
    parts = (m.text or "").split()
    if len(parts) < 3 or not parts[1].isdigit():
        return await m.answer("Формат: /ttn 12 20450987654321")
    try:
        await m.answer(await _apply_ttn(bot, int(parts[1]), parts[2]))
    except ShopError as e:
        await m.answer(f"⚠️ {e}")


@router.callback_query(F.data.startswith("adm:"), is_admin)
async def admin_action(c: CallbackQuery, state: FSMContext, bot: Bot):
    _, action, oid = c.data.split(":")
    oid = int(oid)
    if action == "ttn":
        await state.set_state(AdminTTN.ttn)
        await state.update_data(oid=oid)
        await c.message.answer(f"Введіть ТТН Нової Пошти для №{oid} (14 цифр):")
        return await c.answer()
    try:
        with session_scope() as s:
            o = load_order(s, oid)
            set_status(s, o, action)
            text, tg, msg = order_text(o, admin=True), o.customer.tg_id, status_message(o)
    except ShopError as e:
        return await c.answer(str(e), show_alert=True)
    await notify_customer(bot, tg, msg)
    await c.message.edit_text(text, reply_markup=admin_order_kb(oid))
    await c.answer(f"Статус: {STATUS_UA[action]}")


@router.message(AdminTTN.ttn, is_admin)
async def admin_ttn_input(m: Message, state: FSMContext, bot: Bot):
    d = await state.get_data()
    try:
        res = await _apply_ttn(bot, d["oid"], m.text or "")
    except ShopError as e:
        return await m.answer(f"⚠️ {e}. Спробуйте ще раз.")
    await state.clear()
    await m.answer(res)
