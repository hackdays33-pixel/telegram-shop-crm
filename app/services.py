"""Бізнес-логіка, спільна для бота і CRM."""
from collections import Counter
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    ORDER_STATUSES, STATUS_UA, PAYMENT_UA, Customer, Order, OrderItem, Product, PromoCode,
)

# Дозволені переходи статусів
TRANSITIONS = {
    "new": {"confirmed", "canceled"},
    "confirmed": {"packed", "shipped", "canceled"},
    "packed": {"shipped", "canceled"},
    "shipped": {"delivered", "canceled"},
    "delivered": set(),
    "canceled": set(),
}
LOW_STOCK = 5


class ShopError(ValueError):
    pass


def money(v: float) -> str:
    return f"{v:,.0f}".replace(",", " ") + " ₴"


# ---------- Промокоди ----------
def find_promo(s: Session, code: str) -> PromoCode | None:
    if not code:
        return None
    return s.scalar(select(PromoCode).where(func.upper(PromoCode.code) == code.strip().upper(), PromoCode.is_active))


# ---------- Клієнти ----------
def get_or_create_customer(s: Session, tg_id: int | None, full_name: str = "", username: str = "", phone: str = "") -> Customer:
    c = s.scalar(select(Customer).where(Customer.tg_id == tg_id)) if tg_id else None
    if not c:
        c = Customer(tg_id=tg_id, full_name=full_name, username=username or "", phone=phone or "")
        s.add(c)
        s.flush()
    else:
        if full_name:
            c.full_name = full_name
        if phone:
            c.phone = phone
        if username:
            c.username = username
    return c


def customer_ltv(s: Session, customer_id: int) -> float:
    """LTV — сума всіх нескасованих замовлень клієнта."""
    v = s.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(Order.customer_id == customer_id, Order.status != "canceled"))
    return float(v or 0)


def refresh_tag(s: Session, c: Customer):
    n = s.scalar(select(func.count(Order.id)).where(Order.customer_id == c.id, Order.status != "canceled")) or 0
    ltv = customer_ltv(s, c.id)
    if ltv >= 10000 or n >= 5:
        c.tag = "vip"
    elif n >= 2:
        c.tag = "regular"
    elif c.tag not in ("vip", "regular"):
        c.tag = "new"


# ---------- Замовлення ----------
def create_order(s: Session, customer: Customer, items: dict[int, int], *, city: str, np_branch: str,
                 payment_method: str = "cod", promo_code: str = "", comment: str = "") -> Order:
    """items: {product_id: qty}. Перевіряє залишки, списує їх, рахує знижку."""
    if not items:
        raise ShopError("Кошик порожній")
    if payment_method not in PAYMENT_UA:
        raise ShopError("Невідомий спосіб оплати")
    # 1) перевіряємо все до будь-яких змін
    lines = []
    for pid, qty in items.items():
        if qty <= 0:
            continue
        p = s.get(Product, int(pid))
        if not p or not p.is_active:
            raise ShopError("Товар недоступний")
        if p.stock < qty:
            raise ShopError(f"Недостатньо на складі: {p.name} (є {p.stock} шт.)")
        lines.append((p, qty))
    if not lines:
        raise ShopError("Кошик порожній")
    promo = find_promo(s, promo_code)
    # 2) створюємо замовлення і списуємо залишки
    order = Order(city=city, np_branch=np_branch, payment_method=payment_method, comment=comment)
    s.add(order)
    order.customer = customer
    subtotal = 0.0
    for p, qty in lines:
        p.stock -= qty
        order.items.append(OrderItem(product_id=p.id, name=p.name, price=p.price, qty=qty))
        subtotal += p.price * qty
    discount = round(subtotal * promo.percent / 100) if promo else 0
    if promo:
        promo.uses += 1
        order.promo_code = promo.code
    order.discount = discount
    order.total = subtotal - discount
    s.flush()
    refresh_tag(s, customer)
    return order


def set_status(s: Session, order: Order, new_status: str, force: bool = False) -> Order:
    if new_status not in ORDER_STATUSES:
        raise ShopError("Невідомий статус")
    if new_status == order.status:
        return order
    if not force and new_status not in TRANSITIONS[order.status]:
        raise ShopError(f"Не можна змінити «{STATUS_UA[order.status]}» → «{STATUS_UA[new_status]}»")
    if new_status == "canceled":  # повертаємо товар на склад
        for it in order.items:
            p = s.get(Product, it.product_id)
            if p:
                p.stock += it.qty
    if new_status == "delivered" and order.payment_method == "cod":
        order.payment_status = "paid"
    order.status = new_status
    s.flush()
    refresh_tag(s, order.customer)
    return order


def set_ttn(s: Session, order: Order, ttn: str) -> Order:
    ttn = "".join(ch for ch in ttn if ch.isdigit())
    if len(ttn) != 14:
        raise ShopError("ТТН Нової Пошти має містити 14 цифр")
    order.ttn = ttn
    if order.status in ("new", "confirmed", "packed"):
        order.status = "shipped"
    s.flush()
    return order


def load_order(s: Session, order_id: int) -> Order | None:
    return s.scalar(select(Order).options(selectinload(Order.items), selectinload(Order.customer)).where(Order.id == order_id))


# ---------- Тексти ----------
def order_text(o: Order, admin: bool = False) -> str:
    lines = [f"🧾 <b>Замовлення №{o.id}</b> — {STATUS_UA[o.status]}"]
    for it in o.items:
        lines.append(f"• {it.name} × {it.qty} = {money(it.price * it.qty)}")
    if o.discount:
        lines.append(f"🎟 Промокод {o.promo_code}: −{money(o.discount)}")
    lines.append(f"💰 Разом: <b>{money(o.total)}</b>")
    lines.append(f"🚚 Нова Пошта: {o.city}, {o.np_branch}")
    lines.append(f"💳 {PAYMENT_UA[o.payment_method]} ({'оплачено' if o.payment_status == 'paid' else 'не оплачено'})")
    if o.ttn:
        lines.append(f"📦 ТТН: <code>{o.ttn}</code>")
    if admin and o.customer:
        lines.append(f"👤 {o.customer.full_name} {o.customer.phone} @{o.customer.username or '—'}")
        if o.comment:
            lines.append(f"💬 {o.comment}")
    return "\n".join(lines)


def status_message(o: Order) -> str:
    msg = {
        "confirmed": "✅ Ваше замовлення №{id} підтверджено! Готуємо до відправки.",
        "packed": "📦 Замовлення №{id} упаковано і чекає на відправку.",
        "shipped": "🚚 Замовлення №{id} відправлено Новою Поштою!",
        "delivered": "🎉 Замовлення №{id} доставлено. Дякуємо за покупку!",
        "canceled": "❌ Замовлення №{id} скасовано. Якщо це помилка — напишіть нам.",
        "new": "🆕 Замовлення №{id} прийнято.",
    }[o.status].format(id=o.id)
    if o.ttn and o.status == "shipped":
        msg += f"\nТТН: <code>{o.ttn}</code>\nВідстежити: https://novaposhta.ua/tracking/?cargo_number={o.ttn}"
    return msg


# ---------- Аналітика ----------
def dashboard(s: Session, days: int = 30) -> dict:
    orders = s.scalars(select(Order)).all()
    active = [o for o in orders if o.status != "canceled"]
    revenue = sum(o.total for o in active)
    since = datetime.now() - timedelta(days=days)
    by_day = Counter()
    for o in active:
        if o.created_at >= since:
            by_day[o.created_at.strftime("%Y-%m-%d")] += o.total
    low = s.scalars(select(Product).where(Product.is_active, Product.stock <= LOW_STOCK).order_by(Product.stock)).all()
    return {
        "revenue": round(revenue, 2),
        "orders_count": len(orders),
        "active_orders": len(active),
        "avg_check": round(revenue / len(active), 2) if active else 0,
        "status_breakdown": {st: sum(1 for o in orders if o.status == st) for st in ORDER_STATUSES},
        "customers_count": s.scalar(select(func.count(Customer.id))) or 0,
        "revenue_by_day": dict(sorted(by_day.items())),
        "low_stock": [{"id": p.id, "name": p.name, "sku": p.sku, "stock": p.stock} for p in low],
    }
