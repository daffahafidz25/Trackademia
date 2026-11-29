import warnings

import pytest
from sqlalchemy.orm import sessionmaker

warnings.filterwarnings("ignore", category=DeprecationWarning)

from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.db import Base, get_db, make_engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client(tmp_path):
    """Fresh SQLite DB + upload folder per test, with the demo account seeded on first request."""
    engine = make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def _db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    old_upload = settings.upload_dir
    old_google = (settings.google_client_id, settings.google_client_secret)
    object.__setattr__(settings, "upload_dir", tmp_path / "uploads")
    # tests never use the real Google credentials from backend/.env (the `google` fixture sets fake ones)
    object.__setattr__(settings, "google_client_id", "")
    object.__setattr__(settings, "google_client_secret", "")
    app.dependency_overrides[get_db] = _db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    object.__setattr__(settings, "upload_dir", old_upload)
    object.__setattr__(settings, "google_client_id", old_google[0])
    object.__setattr__(settings, "google_client_secret", old_google[1])
    engine.dispose()
