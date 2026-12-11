import re

from aiogram import Bot, F, Router
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message, ReplyKeyboardRemove

from app.config import settings
from app.db import session_scope
from app.models import PAYMENT_UA
from app.services import ShopError, create_order, get_or_create_customer, load_order, order_text
from bot import cart_store
from bot.handlers.cart import render_cart
from bot.keyboards import admin_order_kb, cancel_kb, cities_kb, ikb, main_menu, phone_kb
from bot.states import Checkout

router = Router()
PHONE_RE = re.compile(r"^\+?3?8?0\d{9}$")


@router.message(Checkout.name, F.text == "❌ Скасувати")
@router.message(Checkout.phone, F.text == "❌ Скасувати")
@router.message(Checkout.city, F.text == "❌ Скасувати")
@router.message(Checkout.branch, F.text == "❌ Скасувати")
async def cancel(m: Message, state: FSMContext):
    await state.clear()
    await m.answer("Оформлення скасовано. Кошик збережено 🛒", reply_markup=main_menu())


@router.callback_query(F.data == "checkout")
async def start_checkout(c: CallbackQuery, state: FSMContext):
    if not cart_store.carts.get(c.from_user.id):
        return await c.answer("Кошик порожній", show_alert=True)
    await state.set_state(Checkout.name)
    await c.message.answer("👤 Введіть <b>ПІБ отримувача</b> (як у паспорті):", reply_markup=cancel_kb())
    await c.answer()


@router.message(Checkout.name)
async def got_name(m: Message, state: FSMContext):
    if len((m.text or "").split()) < 2:
        return await m.answer("Вкажіть прізвище та ім'я, наприклад: Шевченко Олена")
    await state.update_data(name=m.text.strip())
    await state.set_state(Checkout.phone)
    await m.answer("📱 Надішліть номер телефону кнопкою нижче або введіть у форматі +380…", reply_markup=phone_kb())


@router.message(Checkout.phone)
async def got_phone(m: Message, state: FSMContext):
    phone = m.contact.phone_number if m.contact else re.sub(r"[\s()-]", "", m.text or "")
    if not PHONE_RE.match(phone):
        return await m.answer("Невірний номер. Приклад: +380671234567")
    if not phone.startswith("+"):
        phone = "+380" + phone[-9:]
    await state.update_data(phone=phone)
    await state.set_state(Checkout.city)
    await m.answer("🏙 Місто доставки:", reply_markup=cities_kb())


@router.message(Checkout.city)
async def got_city(m: Message, state: FSMContext):
    await state.update_data(city=(m.text or "").strip())
    await state.set_state(Checkout.branch)
    await m.answer("📮 Номер відділення або поштомату Нової Пошти (наприклад: Відділення №12 або Поштомат №5531):",
                   reply_markup=cancel_kb())


@router.message(Checkout.branch)
async def got_branch(m: Message, state: FSMContext):
    t = (m.text or "").strip()
    if t.isdigit():
        t = f"Відділення №{t}"
    await state.update_data(branch=t)
    await state.set_state(Checkout.payment)
    await m.answer("Майже готово!", reply_markup=ReplyKeyboardRemove())
    await m.answer("💳 Оберіть спосіб оплати:", reply_markup=ikb([[("📦 Післяплата Нова Пошта", "pay:cod")], [("💳 Оплата на картку", "pay:card")]]))


@router.callback_query(Checkout.payment, F.data.startswith("pay:"))
async def got_payment(c: CallbackQuery, state: FSMContext):
    pay = c.data.split(":")[1]
    await state.update_data(pay=pay)
    d = await state.get_data()
    cart_text, _ = render_cart(c.from_user.id)
    await state.set_state(Checkout.confirm)
    await c.message.edit_text(
        f"{cart_text}\n\n👤 {d['name']}, {d['phone']}\n🚚 Нова Пошта: {d['city']}, {d['branch']}\n💳 {PAYMENT_UA[pay]}\n\nВсе вірно?",
        reply_markup=ikb([[("✅ Підтвердити замовлення", "confirm")], [("❌ Скасувати", "abort")]]),
    )
    await c.answer()


@router.callback_query(Checkout.confirm, F.data == "abort")
async def abort(c: CallbackQuery, state: FSMContext):
    await state.clear()
    await c.message.edit_text("Оформлення скасовано. Кошик збережено 🛒")
    await c.answer()


@router.callback_query(Checkout.confirm, F.data == "confirm")
async def confirm(c: CallbackQuery, state: FSMContext, bot: Bot):
    d = await state.get_data()
    uid = c.from_user.id
    try:
        with session_scope() as s:
            cust = get_or_create_customer(s, uid, d["name"], c.from_user.username or "", d["phone"])
            o = create_order(s, cust, dict(cart_store.carts.get(uid, {})), city=d["city"], np_branch=d["branch"],
                             payment_method=d["pay"], promo_code=cart_store.promos.get(uid, ""))
            o = load_order(s, o.id)
            client_text, admin_text, oid, total = order_text(o), order_text(o, admin=True), o.id, o.total
    except ShopError as e:
        await state.clear()
        return await c.message.edit_text(f"⚠️ {e}. Оновіть кошик і спробуйте ще раз.")
    await state.clear()
    cart_store.clear(uid)
    extra = ""
    if d["pay"] == "card":
        extra = (f"\n\n💳 Сума до оплати: <b>{total:.0f} ₴</b>\nКартка: <code>{settings.payment_card}</code>\n"
                 f"IBAN: <code>{settings.payment_iban}</code>\nПризначення: замовлення №{oid}. Після оплати надішліть скрін.")
    await c.message.edit_text(f"🎉 Дякуємо! Замовлення прийнято.\n\n{client_text}{extra}\n\nМенеджер підтвердить його найближчим часом.")
    await c.message.answer("Головне меню 👇", reply_markup=main_menu())
    for admin in settings.admin_ids:
        try:
            await bot.send_message(admin, f"🔔 <b>Нове замовлення!</b>\n\n{admin_text}", reply_markup=admin_order_kb(oid))
        except Exception:  # адмін ще не запускав бота
            pass
    await c.answer()
