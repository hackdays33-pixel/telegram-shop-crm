import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["BOT_TOKEN"] = ""
os.environ["CRM_PASSWORD"] = ""

import pytest  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402

from app import db  # noqa: E402
from app.config import settings  # noqa: E402


@pytest.fixture()
def fresh_db():
    """Окрема чиста in-memory БД з демо-даними для кожного тесту."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    db.engine = engine
    db.SessionLocal.configure(bind=engine)
    from app.seed import seed_if_empty

    seed_if_empty()
    yield engine
    db.Base.metadata.drop_all(engine)


@pytest.fixture()
def client(fresh_db):
    from fastapi.testclient import TestClient
    from crm.main import create_app

    settings.crm_password = ""
    return TestClient(create_app())
