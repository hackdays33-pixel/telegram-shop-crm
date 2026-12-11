"""Початкові дані: каталог гаджетів, промокоди, клієнти, замовлення."""
from datetime import datetime, timedelta

from sqlalchemy import select

from app.db import init_db, session_scope
from app.models import Category, Customer, Order, OrderItem, Product, PromoCode

CATEGORIES = [("Павербанки", "🔋"), ("Зарядки", "⚡"), ("Навушники", "🎧"), ("Кабелі", "🔌"), ("Рюкзаки", "🎒"), ("Аксесуари", "📱")]

PRODUCTS = [
    ("Павербанки", "Павербанк Baseus 20000 mAh 65W", "PB-BAS-20K", 1899, 14, "Заряджає ноутбук, смартфон і навушники одночасно. PD 65W, дисплей заряду."),
    ("Павербанки", "Павербанк Anker 10000 mAh MagSafe", "PB-ANK-10K", 1599, 4, "Магнітний бездротовий павербанк 15W для iPhone, підставка в комплекті."),
    ("Павербанки", "Павербанк Xiaomi 30000 mAh 18W", "PB-XMI-30K", 1249, 22, "Велика ємність на 6–7 зарядок смартфона. Три виходи."),
    ("Зарядки", "Зарядка GaN Ugreen Nexode 65W", "CH-UGR-65", 1349, 18, "3 порти (2×USB-C + USB-A), компактна GaN-технологія, заряджає MacBook."),
    ("Зарядки", "Зарядка Baseus GaN 30W USB-C", "CH-BAS-30", 599, 35, "Швидка зарядка PD 30W для смартфонів, крихітний розмір."),
    ("Зарядки", "Бездротова станція 3-в-1 15W", "CH-WL-3IN1", 1199, 3, "Телефон, годинник і навушники на одній підставці."),
    ("Навушники", "TWS-навушники Soundcore Liberty 4 NC", "EB-SND-L4", 2999, 9, "Активне шумозаглушення до −98.5%, 50 годин роботи."),
    ("Навушники", "TWS-навушники QCY T13 ANC", "EB-QCY-T13", 899, 27, "ANC, 4 мікрофони, кодек AAC, доступна ціна."),
    ("Навушники", "Навушники JBL Tune 520BT", "EB-JBL-520", 1799, 6, "Накладні бездротові, 57 годин, JBL Pure Bass."),
    ("Кабелі", "Кабель USB-C → USB-C 100W 2 м", "CB-CC-100", 349, 60, "Нейлонове обплетення, E-Marker, швидка зарядка ноутбуків."),
    ("Кабелі", "Кабель USB-C → Lightning 1 м (MFi)", "CB-CL-1M", 449, 2, "Сертифікат MFi, швидка зарядка iPhone 20W+."),
    ("Рюкзаки", "Рюкзак міський Xiaomi Commuter 15.6\"", "BG-XMI-COM", 1499, 11, "Водовідштовхувальний, відділення для ноутбука 15.6\"."),
    ("Рюкзаки", "Рюкзак-антизлодій Bange USB 17\"", "BG-BNG-17", 1899, 7, "Прихована блискавка, USB-порт для павербанка, 30 л."),
    ("Аксесуари", "Автотримач магнітний MagSafe 15W", "AC-CAR-MS", 799, 15, "Бездротова зарядка в авто, кріплення на дефлектор."),
    ("Аксесуари", "Розумний трекер AirTag-сумісний", "AC-TAG-01", 499, 40, "Працює з мережею «Локатор» Apple, батарея до 1 року."),
]

PROMOS = [("START10", 10), ("VIP15", 15)]

CUSTOMERS = [
    (100001, "olena_k", "Олена Коваленко", "+380671234567", "vip", "Купує подарунки для колег. Любить швидку доставку."),
    (100002, "andrii_dev", "Андрій Шевчук", "+380931112233", "regular", ""),
    (100003, "mariia_lviv", "Марія Бондар", "+380501234890", "new", "Просила дзвонити після 18:00."),
    (100004, "taras_ua", "Тарас Мельник", "+380979876543", "regular", ""),
]

# (customer_idx, [(sku, qty)], city, branch, pay, status, ttn, promo, days_ago)
ORDERS = [
    (0, [("PB-BAS-20K", 1), ("CB-CC-100", 2)], "Київ", "Відділення №12", "card", "delivered", "20450912345678", "", 12),
    (0, [("EB-SND-L4", 2)], "Київ", "Поштомат №5531", "card", "delivered", "20450923456789", "VIP15", 8),
    (0, [("BG-BNG-17", 1), ("CH-UGR-65", 1), ("AC-CAR-MS", 1)], "Київ", "Відділення №12", "cod", "shipped", "20450934567890", "", 2),
    (1, [("CH-UGR-65", 1)], "Львів", "Відділення №3", "cod", "delivered", "20450945678901", "", 9),
    (1, [("EB-QCY-T13", 1), ("CB-CC-100", 1)], "Львів", "Відділення №3", "card", "confirmed", "", "START10", 1),
    (2, [("AC-TAG-01", 2)], "Одеса", "Поштомат №7720", "cod", "new", "", "", 0),
    (3, [("PB-XMI-30K", 1)], "Дніпро", "Відділення №21", "cod", "delivered", "20450956789012", "", 6),
    (3, [("EB-JBL-520", 1)], "Дніпро", "Відділення №21", "cod", "packed", "", "", 1),
    (3, [("CH-BAS-30", 1)], "Дніпро", "Відділення №21", "card", "canceled", "", "", 4),
]


def seed_if_empty() -> bool:
    init_db()
    with session_scope() as s:
        if s.scalar(select(Product.id).limit(1)):
            return False
        cats = {}
        for name, emoji in CATEGORIES:
            cats[name] = Category(name=name, emoji=emoji)
            s.add(cats[name])
        prods = {}
        for cat, name, sku, price, stock, desc in PRODUCTS:
            prods[sku] = Product(name=name, sku=sku, price=price, stock=stock, category=cats[cat], description=desc)
            s.add(prods[sku])
        for code, pct in PROMOS:
            s.add(PromoCode(code=code, percent=pct))
        custs = []
        for tg, un, fn, ph, tag, notes in CUSTOMERS:
            c = Customer(tg_id=tg, username=un, full_name=fn, phone=ph, tag=tag, notes=notes,
                         created_at=datetime.now() - timedelta(days=30))
            custs.append(c)
            s.add(c)
        s.flush()
        for ci, items, city, br, pay, st, ttn, promo, ago in ORDERS:
            o = Order(customer=custs[ci], city=city, np_branch=br, payment_method=pay, status=st, ttn=ttn,
                      promo_code=promo, created_at=datetime.now() - timedelta(days=ago, hours=3),
                      payment_status="paid" if pay == "card" or st == "delivered" else "unpaid")
            sub = 0
            for sku, q in items:
                p = prods[sku]
                o.items.append(OrderItem(product_id=p.id, name=p.name, price=p.price, qty=q))
                sub += p.price * q
            pct = dict(PROMOS).get(promo, 0)
            o.discount = round(sub * pct / 100)
            o.total = sub - o.discount
            s.add(o)
    return True


if __name__ == "__main__":
    print("Дані додано" if seed_if_empty() else "БД вже заповнена")
