# 🛍 Telegram-бот для продажів + CRM

Готовий магазин у Telegram для фізичних товарів по Україні: каталог, кошик, промокоди, оформлення з **Новою Поштою**, **післяплата** або **оплата на картку** + веб-**CRM** для менеджера (замовлення, ТТН, склад, клієнти, розсилки).

**▶️ Живе демо (працює з телефона):** https://hackdays33-pixel.github.io/telegram-shop-crm/
Оформіть замовлення у вкладці «Telegram-бот» → перейдіть у «CRM-панель» → додайте ТТН → поверніться в бот і побачите повідомлення.

## Можливості

**Бот (aiogram 3)**
- Каталог за категоріями, картка товару з наявністю на складі
- Кошик: +/−, очищення, промокод (`START10`, `VIP15`)
- Оформлення крок за кроком: ПІБ → телефон (кнопка «Поділитися номером») → місто → відділення/поштомат НП → оплата → підтвердження
- Списання залишків, збереження клієнта і замовлення в БД, реквізити для оплати на картку
- Миттєве сповіщення адмінам з кнопками «Підтвердити / Упаковано / Відправлено (ТТН) / Скасувати»
- «Мої замовлення» — статуси і ТТН Нової Пошти
- Команди адміна: `/admin` (статистика), `/order 12`, `/ttn 12 20450987654321`

**CRM (FastAPI)** — адаптивна веб-панель на `http://localhost:8000`
- Дашборд: виручка, кількість замовлень, середній чек, статуси, товари, що закінчуються
- Замовлення: фільтр за статусом, зміна статусу, введення ТТН → клієнт одразу отримує повідомлення в Telegram
- Товари: додавання, ціна/залишок, показ/приховування в боті
- Клієнти: кількість замовлень, LTV, теги Новий / Постійний / VIP, нотатки
- Розсилки (усім / VIP / постійним) і промокоди
- Захист паролем (`CRM_PASSWORD`)

REST API: `/api/dashboard`, `/api/orders`, `/api/orders/{id}/status`, `/api/orders/{id}/ttn`, `/api/products`, `/api/customers`, `/api/promos`, `/api/broadcasts`. Документація Swagger: `/docs`.

## Запуск за 2 хвилини

**1. Токен бота.** Напишіть [@BotFather](https://t.me/BotFather) → `/newbot` → придумайте назву та username → скопіюйте токен.
Свій Telegram ID (для `ADMIN_IDS`) підкаже [@userinfobot](https://t.me/userinfobot).

**2. Налаштування.**
```bash
cp .env.example .env   # і впишіть BOT_TOKEN, ADMIN_IDS, CRM_PASSWORD
```

**3а. Локально (Python 3.11+)**
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

**3б. Docker**
```bash
docker compose up -d --build
```

CRM відкриється на http://localhost:8000, бот почне відповідати в Telegram. При першому запуску база заповнюється демо-товарами — змініть їх у CRM.

## Структура

```
app/     config.py · db.py · models.py · services.py (бізнес-логіка) · notify.py · seed.py
bot/     main.py · keyboards.py · states.py · handlers/ (catalog, cart, checkout, orders, admin)
crm/     main.py · routes.py · static/ (веб-інтерфейс)
docs/    інтерактивне демо для GitHub Pages (HTML/CSS/JS)
tests/   pytest
run.py   єдина точка запуску CRM + бота
```

## Тести

```bash
pytest
```

## Продакшн

- Postgres: `DATABASE_URL=postgresql+psycopg://user:pass@host:5432/shop` (+ `pip install psycopg[binary]`)
- Обов'язково задайте `CRM_PASSWORD` і відкривайте CRM через HTTPS (Nginx/Caddy)
- Кошики зберігаються в пам'яті процесу; для кількох інстансів винесіть їх і FSM у Redis
