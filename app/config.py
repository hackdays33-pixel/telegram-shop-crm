"""Конфігурація застосунку: читає змінні з .env / оточення."""
import os
from dataclasses import dataclass, field

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # pragma: no cover
    pass


def _ids(raw: str) -> list[int]:
    return [int(x) for x in raw.replace(" ", "").split(",") if x.strip().lstrip("-").isdigit()]


@dataclass
class Settings:
    bot_token: str = field(default_factory=lambda: os.getenv("BOT_TOKEN", "").strip())
    admin_ids: list[int] = field(default_factory=lambda: _ids(os.getenv("ADMIN_IDS", "")))
    crm_password: str = field(default_factory=lambda: os.getenv("CRM_PASSWORD", "").strip())
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./shop.db"))
    shop_name: str = field(default_factory=lambda: os.getenv("SHOP_NAME", "GadgetUA"))
    payment_card: str = field(default_factory=lambda: os.getenv("PAYMENT_CARD", "4441 1111 2222 3333"))
    payment_iban: str = field(default_factory=lambda: os.getenv("PAYMENT_IBAN", "UA213223130000026007233566001"))
    crm_host: str = field(default_factory=lambda: os.getenv("CRM_HOST", "0.0.0.0"))
    crm_port: int = field(default_factory=lambda: int(os.getenv("CRM_PORT", "8000")))


settings = Settings()
