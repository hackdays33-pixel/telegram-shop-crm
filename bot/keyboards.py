from aiogram.types import InlineKeyboardButton as IB, InlineKeyboardMarkup, KeyboardButton as KB, ReplyKeyboardMarkup

BTN_CATALOG = "🛍 Каталог"
BTN_CART = "🛒 Кошик"
BTN_ORDERS = "📦 Мої замовлення"
BTN_HELP = "💬 Підтримка"


def main_menu() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(keyboard=[[KB(text=BTN_CATALOG), KB(text=BTN_CART)], [KB(text=BTN_ORDERS), KB(text=BTN_HELP)]],
                               resize_keyboard=True)


def ikb(rows) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[IB(text=t, callback_data=d) for t, d in row] for row in rows])


def phone_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(keyboard=[[KB(text="📲 Поділитися номером", request_contact=True)], [KB(text="❌ Скасувати")]],
                               resize_keyboard=True, one_time_keyboard=True)


def cancel_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(keyboard=[[KB(text="❌ Скасувати")]], resize_keyboard=True)


def cities_kb() -> ReplyKeyboardMarkup:
    c = ["Київ", "Львів", "Одеса", "Дніпро", "Харків", "Вінниця"]
    return ReplyKeyboardMarkup(keyboard=[[KB(text=x) for x in c[i:i + 3]] for i in range(0, 6, 3)] + [[KB(text="❌ Скасувати")]],
                               resize_keyboard=True)


def admin_order_kb(order_id: int):
    return ikb([
        [("✅ Підтвердити", f"adm:confirmed:{order_id}"), ("📦 Упаковано", f"adm:packed:{order_id}")],
        [("🚚 Відправлено (ТТН)", f"adm:ttn:{order_id}"), ("❌ Скасувати", f"adm:canceled:{order_id}")],
    ])
