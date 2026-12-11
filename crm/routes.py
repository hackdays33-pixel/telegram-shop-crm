"""REST API CRM."""
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.db import get_session
from app.models import ORDER_STATUSES, STATUS_UA, TAG_UA, PAYMENT_UA, Broadcast, Category, Customer, Order, Product, PromoCode
from app.notify import send_telegram
from app.services import (
    ShopError, create_order, customer_ltv, dashboard, get_or_create_customer, load_order, set_status, set_ttn, status_message,
)


def require_auth(authorization: str = Header(default="")):
    if settings.crm_password and authorization != f"Bearer {settings.crm_password}":
        raise HTTPException(401, "Потрібен пароль CRM")


router = APIRouter(prefix="/api")
api = APIRouter(prefix="/api", dependencies=[Depends(require_auth)])


# ---------- Схеми ----------
class StatusIn(BaseModel):
    status: str


class TtnIn(BaseModel):
    ttn: str


class ProductIn(BaseModel):
    name: str
    sku: str
    price: float = Field(ge=0)
    stock: int = Field(ge=0, default=0)
    category_id: int | None = None
    description: str = ""
    image_url: str = ""
    is_active: bool = True


class ProductPatch(BaseModel):
    name: str | None = None
    price: float | None = Field(default=None, ge=0)
    stock: int | None = Field(default=None, ge=0)
    category_id: int | None = None
    description: str | None = None
    image_url: str | None = None
    is_active: bool | None = None


class CustomerPatch(BaseModel):
    tag: str | None = None
    notes: str | None = None
    phone: str | None = None
    full_name: str | None = None


class PromoIn(BaseModel):
    code: str
    percent: int = Field(ge=1, le=90)
    is_active: bool = True


class BroadcastIn(BaseModel):
    text: str = Field(min_length=1)
    audience: str = "all"


class OrderItemIn(BaseModel):
    product_id: int
    qty: int = Field(ge=1)


class OrderIn(BaseModel):
    full_name: str
    phone: str
    tg_id: int | None = None
    city: str
    np_branch: str
    payment_method: str = "cod"
    promo_code: str = ""
    comment: str = ""
    items: list[OrderItemIn]


# ---------- Серіалізація ----------
def product_dict(p: Product):
    return {"id": p.id, "name": p.name, "sku": p.sku, "price": p.price, "stock": p.stock, "category_id": p.category_id,
            "category": p.category.name if p.category else None, "description": p.description,
            "image_url": p.image_url, "is_active": p.is_active}


def order_dict(o: Order):
    return {
        "id": o.id, "status": o.status, "status_ua": STATUS_UA[o.status], "payment_method": o.payment_method,
        "payment_ua": PAYMENT_UA[o.payment_method], "payment_status": o.payment_status, "city": o.city,
        "np_branch": o.np_branch, "ttn": o.ttn, "promo_code": o.promo_code, "discount": o.discount, "total": o.total,
        "comment": o.comment, "created_at": o.created_at.isoformat(timespec="minutes"),
        "customer": {"id": o.customer.id, "full_name": o.customer.full_name, "phone": o.customer.phone,
                     "username": o.customer.username, "tag": o.customer.tag} if o.customer else None,
        "items": [{"product_id": i.product_id, "name": i.name, "price": i.price, "qty": i.qty} for i in o.items],
    }


# ---------- Ендпоінти ----------
@router.post("/login")
def login(body: dict):
    ok = not settings.crm_password or body.get("password") == settings.crm_password
    if not ok:
        raise HTTPException(401, "Невірний пароль")
    return {"ok": True, "auth_required": bool(settings.crm_password)}


@router.get("/health")
def health():
    return {"ok": True, "shop": settings.shop_name, "bot": bool(settings.bot_token), "auth_required": bool(settings.crm_password)}


@api.get("/dashboard")
def get_dashboard(s: Session = Depends(get_session)):
    return dashboard(s)


@api.get("/orders")
def list_orders(status: str | None = None, s: Session = Depends(get_session)):
    q = select(Order).options(selectinload(Order.items), selectinload(Order.customer)).order_by(Order.id.desc())
    if status:
        q = q.where(Order.status == status)
    return [order_dict(o) for o in s.scalars(q).all()]


@api.post("/orders", status_code=201)
def new_order(body: OrderIn, s: Session = Depends(get_session)):
    try:
        c = get_or_create_customer(s, body.tg_id, body.full_name, "", body.phone)
        o = create_order(s, c, {i.product_id: i.qty for i in body.items}, city=body.city, np_branch=body.np_branch,
                         payment_method=body.payment_method, promo_code=body.promo_code, comment=body.comment)
        s.commit()
    except ShopError as e:
        s.rollback()
        raise HTTPException(400, str(e))
    return order_dict(load_order(s, o.id))


def _order_or_404(s, oid):
    o = load_order(s, oid)
    if not o:
        raise HTTPException(404, "Замовлення не знайдено")
    return o


@api.get("/orders/{oid}")
def get_order(oid: int, s: Session = Depends(get_session)):
    return order_dict(_order_or_404(s, oid))


@api.api_route("/orders/{oid}/status", methods=["POST", "PATCH"])
def change_status(oid: int, body: StatusIn, bg: BackgroundTasks, s: Session = Depends(get_session)):
    o = _order_or_404(s, oid)
    try:
        set_status(s, o, body.status)
        s.commit()
    except ShopError as e:
        s.rollback()
        raise HTTPException(400, str(e))
    bg.add_task(send_telegram, o.customer.tg_id, status_message(o))
    return order_dict(o)


@api.api_route("/orders/{oid}/ttn", methods=["POST", "PATCH"])
def change_ttn(oid: int, body: TtnIn, bg: BackgroundTasks, s: Session = Depends(get_session)):
    o = _order_or_404(s, oid)
    try:
        set_ttn(s, o, body.ttn)
        s.commit()
    except ShopError as e:
        s.rollback()
        raise HTTPException(400, str(e))
    bg.add_task(send_telegram, o.customer.tg_id, status_message(o))
    return order_dict(o)


@api.get("/categories")
def categories(s: Session = Depends(get_session)):
    return [{"id": c.id, "name": c.name, "emoji": c.emoji} for c in s.scalars(select(Category).order_by(Category.id))]


@api.get("/products")
def list_products(s: Session = Depends(get_session)):
    return [product_dict(p) for p in s.scalars(select(Product).options(selectinload(Product.category)).order_by(Product.id))]


@api.post("/products", status_code=201)
def add_product(body: ProductIn, s: Session = Depends(get_session)):
    if s.scalar(select(Product).where(Product.sku == body.sku)):
        raise HTTPException(400, "Такий артикул уже існує")
    p = Product(**body.model_dump())
    s.add(p)
    s.commit()
    s.refresh(p)
    return product_dict(p)


@api.patch("/products/{pid}")
def edit_product(pid: int, body: ProductPatch, s: Session = Depends(get_session)):
    p = s.get(Product, pid)
    if not p:
        raise HTTPException(404, "Товар не знайдено")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    s.commit()
    s.refresh(p)
    return product_dict(p)


@api.delete("/products/{pid}")
def delete_product(pid: int, s: Session = Depends(get_session)):
    p = s.get(Product, pid)
    if not p:
        raise HTTPException(404, "Товар не знайдено")
    p.is_active = False  # м'яке видалення: історія замовлень зберігається
    s.commit()
    return {"ok": True}


@api.get("/customers")
def list_customers(tag: str | None = None, s: Session = Depends(get_session)):
    q = select(Customer).order_by(Customer.id)
    if tag:
        q = q.where(Customer.tag == tag)
    out = []
    for c in s.scalars(q):
        cnt = s.scalar(select(func.count(Order.id)).where(Order.customer_id == c.id, Order.status != "canceled")) or 0
        out.append({"id": c.id, "tg_id": c.tg_id, "username": c.username, "full_name": c.full_name, "phone": c.phone,
                    "tag": c.tag, "tag_ua": TAG_UA.get(c.tag, c.tag), "notes": c.notes, "orders_count": cnt,
                    "ltv": customer_ltv(s, c.id), "created_at": c.created_at.isoformat(timespec="minutes")})
    return sorted(out, key=lambda x: -x["ltv"])


@api.patch("/customers/{cid}")
def edit_customer(cid: int, body: CustomerPatch, s: Session = Depends(get_session)):
    c = s.get(Customer, cid)
    if not c:
        raise HTTPException(404, "Клієнта не знайдено")
    data = body.model_dump(exclude_unset=True)
    if "tag" in data and data["tag"] not in TAG_UA:
        raise HTTPException(400, "Тег: new / regular / vip")
    for k, v in data.items():
        setattr(c, k, v)
    s.commit()
    return {"ok": True}


@api.get("/promos")
def list_promos(s: Session = Depends(get_session)):
    return [{"id": p.id, "code": p.code, "percent": p.percent, "is_active": p.is_active, "uses": p.uses}
            for p in s.scalars(select(PromoCode).order_by(PromoCode.id))]


@api.post("/promos", status_code=201)
def add_promo(body: PromoIn, s: Session = Depends(get_session)):
    code = body.code.strip().upper()
    if s.scalar(select(PromoCode).where(PromoCode.code == code)):
        raise HTTPException(400, "Промокод уже існує")
    p = PromoCode(code=code, percent=body.percent, is_active=body.is_active)
    s.add(p)
    s.commit()
    return {"id": p.id, "code": p.code, "percent": p.percent, "is_active": p.is_active, "uses": 0}


@api.patch("/promos/{pid}")
def toggle_promo(pid: int, body: dict, s: Session = Depends(get_session)):
    p = s.get(PromoCode, pid)
    if not p:
        raise HTTPException(404, "Не знайдено")
    if "is_active" in body:
        p.is_active = bool(body["is_active"])
    if "percent" in body:
        p.percent = int(body["percent"])
    s.commit()
    return {"ok": True}


@api.get("/broadcasts")
def list_broadcasts(s: Session = Depends(get_session)):
    return [{"id": b.id, "text": b.text, "audience": b.audience, "sent_count": b.sent_count,
             "created_at": b.created_at.isoformat(timespec="minutes")}
            for b in s.scalars(select(Broadcast).order_by(Broadcast.id.desc()))]


@api.post("/broadcasts", status_code=201)
async def send_broadcast(body: BroadcastIn, s: Session = Depends(get_session)):
    if body.audience not in ("all", "vip", "regular"):
        raise HTTPException(400, "Аудиторія: all / vip / regular")
    q = select(Customer).where(Customer.tg_id.is_not(None))
    if body.audience != "all":
        q = q.where(Customer.tag == body.audience)
    recipients = [c.tg_id for c in s.scalars(q)]
    sent = 0
    for tg in recipients:
        sent += await send_telegram(tg, body.text)
    b = Broadcast(text=body.text, audience=body.audience, sent_count=sent)
    s.add(b)
    s.commit()
    return {"id": b.id, "recipients": len(recipients), "sent_count": sent}


@api.get("/meta")
def meta():
    return {"statuses": {k: STATUS_UA[k] for k in ORDER_STATUSES}, "payments": PAYMENT_UA, "tags": TAG_UA}
