from app.config import BASE_DIR, _path, _sqlite_url


def test_relative_sqlite_url_resolves_to_backend_dir():
    # .env memakai sqlite:///./trackademia.db — harus selalu backend/trackademia.db, apa pun folder kerja prosesnya
    assert _sqlite_url("sqlite:///./trackademia.db") == f"sqlite:///{(BASE_DIR / 'trackademia.db').resolve()}"
    assert _sqlite_url("sqlite:///:memory:") == "sqlite:///:memory:"
    assert _sqlite_url("postgresql://u@h/db") == "postgresql://u@h/db"


def test_relative_upload_dir_resolves_to_backend_dir():
    assert _path("./uploads") == (BASE_DIR / "uploads").resolve()
