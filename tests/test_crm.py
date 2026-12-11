from sqlalchemy import func, select

from app.config import settings
from app.db import session_scope
from app.models import Customer, Order, Product, PromoCode
from app.services import ShopError, create_order, customer_ltv, dashboard, get_or_create_customer, load_order, set_status, set_ttn
from app.seed import seed_if_empty


def test_seeding(fresh_db):
    with session_scope() as s:
        assert s.scalar(select(func.count(Product.id))) == 15
        assert s.scalar(select(func.count(Customer.id))) == 4
        assert s.scalar(select(func.count(Order.id))) == 9
        assert {p.code for p in s.scalars(select(PromoCode))} == {"START10", "VIP15"}
    assert seed_if_empty() is False  # повторний запуск не дублює дані


def test_products_crud(client):
    r = client.post("/api/products", json={"name": "Павербанк Ugreen 20000", "sku": "PB-UGR-20", "price": 1499, "stock": 8, "category_id": 1})
    assert r.status_code == 201
    pid = r.json()["id"]
    assert client.post("/api/products", json={"name": "Дубль", "sku": "PB-UGR-20", "price": 1}).status_code == 400
    r = client.patch(f"/api/products/{pid}", json={"price": 1399, "stock": 3})
    assert r.json()["price"] == 1399 and r.json()["stock"] == 3
    r = client.patch(f"/api/products/{pid}", json={"is_active": False})
    assert r.json()["is_active"] is False
    assert client.delete(f"/api/products/{pid}").status_code == 200
    names = [p["name"] for p in client.get("/api/products").json()]
    assert "Павербанк Ugreen 20000" in names
    assert client.patch("/api/products/9999", json={"price": 1}).status_code == 404


def test_order_with_promo_and_stock(fresh_db):
    with session_scope() as s:
        p1 = s.scalar(select(Product).where(Product.sku == "PB-BAS-20K"))   # 1899, 14 шт.
        p2 = s.scalar(select(Product).where(Product.sku == "CB-CC-100"))    # 349, 60 шт.
        st1, st2 = p1.stock, p2.stock
        c = get_or_create_customer(s, 555, "Кіпа Дмитро", "dmytro", "+380671234567")
        o = create_order(s, c, {p1.id: 2, p2.id: 1}, city="Київ", np_branch="Відділення №12", payment_method="cod", promo_code="start10")
        subtotal = 1899 * 2 + 349
        assert o.promo_code == "START10"
        assert o.discount == round(subtotal * 0.10)
        assert o.total == subtotal - o.discount
        assert p1.stock == st1 - 2 and p2.stock == st2 - 1
        assert s.scalar(select(PromoCode).where(PromoCode.code == "START10")).uses == 1
        assert o.status == "new" and o.payment_status == "unpaid"


def test_order_insufficient_stock_and_bad_promo(fresh_db):
    with session_scope() as s:
        p = s.scalar(select(Product).where(Product.sku == "CB-CL-1M"))  # 2 шт.
        c = get_or_create_customer(s, 556, "Тест Тестович")
        try:
            create_order(s, c, {p.id: 5}, city="Львів", np_branch="Відділення №1")
            assert False, "мало бути виключення"
        except ShopError as e:
            assert "Недостатньо" in str(e)
    with session_scope() as s:
        p = s.scalar(select(Product).where(Product.sku == "CB-CL-1M"))
        c = get_or_create_customer(s, 556, "Тест Тестович")
        o = create_order(s, c, {p.id: 1}, city="Львів", np_branch="Відділення №1", promo_code="NOPE")
        assert o.discount == 0 and o.total == 449 and o.promo_code == ""


def test_api_order_status_flow_and_ttn(client):
    pid = client.get("/api/products").json()[0]["id"]
    r = client.post("/api/orders", json={"full_name": "Кіпа Дмитро", "phone": "+380671234567", "tg_id": 777,
                                         "city": "Київ", "np_branch": "Поштомат №5531", "payment_method": "card",
                                         "promo_code": "VIP15", "items": [{"product_id": pid, "qty": 1}]})
    assert r.status_code == 201, r.text
    o = r.json()
    assert o["discount"] == round(1899 * 0.15) and o["status"] == "new"
    oid = o["id"]
    # недозволений перехід
    assert client.post(f"/api/orders/{oid}/status", json={"status": "delivered"}).status_code == 400
    assert client.post(f"/api/orders/{oid}/status", json={"status": "confirmed"}).json()["status"] == "confirmed"
    assert client.post(f"/api/orders/{oid}/status", json={"status": "packed"}).json()["status_ua"] == "Упаковано"
    # невірна ТТН
    assert client.post(f"/api/orders/{oid}/ttn", json={"ttn": "123"}).status_code == 400
    r = client.post(f"/api/orders/{oid}/ttn", json={"ttn": "2045 0987 6543 21"})
    assert r.json()["ttn"] == "20450987654321" and r.json()["status"] == "shipped"
    assert client.post(f"/api/orders/{oid}/status", json={"status": "delivered"}).json()["status"] == "delivered"
    assert client.get("/api/orders?status=delivered").json()[0]["id"] == oid


def test_cancel_returns_stock(fresh_db):
    with session_scope() as s:
        p = s.scalar(select(Product).where(Product.sku == "AC-TAG-01"))
        before = p.stock
        c = get_or_create_customer(s, 557, "Петренко Іван")
        o = create_order(s, c, {p.id: 3}, city="Одеса", np_branch="Відділення №7")
        assert p.stock == before - 3
        set_status(s, o, "canceled")
        assert p.stock == before


def test_cod_paid_on_delivery(fresh_db):
    with session_scope() as s:
        p = s.scalar(select(Product).where(Product.sku == "CH-BAS-30"))
        c = get_or_create_customer(s, 558, "Сидоренко Ольга")
        o = create_order(s, c, {p.id: 1}, city="Харків", np_branch="Відділення №2", payment_method="cod")
        set_status(s, o, "confirmed")
        set_ttn(s, o, "20450911112222")
        set_status(s, o, "delivered")
        assert o.payment_status == "paid"


def test_customer_ltv(client):
    with session_scope() as s:
        olena = s.scalar(select(Customer).where(Customer.tg_id == 100001))
        expected = sum(o.total for o in s.scalars(select(Order).where(Order.customer_id == olena.id, Order.status != "canceled")))
        assert customer_ltv(s, olena.id) == expected > 0
        taras = s.scalar(select(Customer).where(Customer.tg_id == 100004))
        # у Тараса одне скасоване замовлення — воно не входить у LTV
        assert customer_ltv(s, taras.id) == 1249 + 1799
    cs = client.get("/api/customers").json()
    assert cs[0]["full_name"] == "Олена Коваленко" and cs[0]["ltv"] == expected
    assert next(c for c in cs if c["full_name"] == "Тарас Мельник")["orders_count"] == 2
    assert client.patch(f"/api/customers/{cs[0]['id']}", json={"tag": "vip", "notes": "Топ-клієнт"}).status_code == 200
    assert client.get("/api/customers?tag=vip").json()[0]["notes"] == "Топ-клієнт"


def test_dashboard(client):
    with session_scope() as s:
        d = dashboard(s)
        active = [o for o in s.scalars(select(Order)) if o.status != "canceled"]
    assert d["orders_count"] == 9 and d["active_orders"] == 8
    assert d["revenue"] == round(sum(o.total for o in active), 2)
    assert d["avg_check"] == round(d["revenue"] / 8, 2)
    assert sum(d["status_breakdown"].values()) == 9 and d["status_breakdown"]["canceled"] == 1
    assert any(p["sku"] == "CB-CL-1M" for p in d["low_stock"])
    api = client.get("/api/dashboard").json()
    assert api["revenue"] == d["revenue"]


def test_promos_and_broadcasts(client):
    assert client.post("/api/promos", json={"code": "bf20", "percent": 20}).json()["code"] == "BF20"
    assert client.post("/api/promos", json={"code": "BF20", "percent": 20}).status_code == 400
    r = client.post("/api/broadcasts", json={"text": "🔥 Знижки!", "audience": "vip"})
    assert r.status_code == 201 and r.json()["recipients"] == 1 and r.json()["sent_count"] == 0  # без токена не шле
    assert client.get("/api/broadcasts").json()[0]["audience"] == "vip"
    assert client.post("/api/broadcasts", json={"text": "x", "audience": "everyone"}).status_code == 400


def test_auth(client):
    settings.crm_password = "secret"
    try:
        assert client.get("/api/orders").status_code == 401
        assert client.get("/api/orders", headers={"Authorization": "Bearer secret"}).status_code == 200
        assert client.post("/api/login", json={"password": "bad"}).status_code == 401
        assert client.get("/api/health").json()["auth_required"] is True
    finally:
        settings.crm_password = ""


def test_web_ui_served(client):
    r = client.get("/")
    assert r.status_code == 200 and "CRM" in r.text
    assert client.get("/static/crm.js").status_code == 200

