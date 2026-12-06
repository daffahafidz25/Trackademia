import dj_database_url

from trackademia.settings import BASE_DIR, database_url, file_storage, resolve_path, sqlite_url


def test_relative_sqlite_url_resolves_to_backend_dir():
    # .env memakai sqlite:///./trackademia.db — harus selalu backend/trackademia.db, apa pun folder kerja prosesnya
    assert sqlite_url("sqlite:///./trackademia.db") == f"sqlite:///{(BASE_DIR / 'trackademia.db').resolve().as_posix()}"
    assert sqlite_url("sqlite:///:memory:") == "sqlite:///:memory:"
    assert sqlite_url("postgresql://u@h/db") == "postgresql://u@h/db"


def test_relative_upload_dir_resolves_to_backend_dir():
    assert resolve_path("./uploads") == (BASE_DIR / "uploads").resolve()


def test_hosted_postgres_urls_are_understood():
    # Render / Railway / Heroku / Neon hand out these forms — all must work unchanged as DATABASE_URL
    for url in ("postgres://u:p@h:5432/db", "postgresql://u:p@h/db?sslmode=require"):
        cfg = dj_database_url.parse(url)
        assert cfg["ENGINE"] == "django.db.backends.postgresql" and cfg["USER"] == "u"
    assert dj_database_url.parse("postgresql://u:p@h/db?sslmode=require")["OPTIONS"] == {"sslmode": "require"}


def test_old_sqlalchemy_urls_still_work():
    # DATABASE_URL values written for the FastAPI backend keep working after the switch to Django
    assert database_url("postgresql+psycopg://u:p@h/db?sslmode=require") == "postgresql://u:p@h/db?sslmode=require"
    assert database_url("postgres://u:p@h/db") == "postgres://u:p@h/db"
    assert database_url("sqlite:///./trackademia.db") == sqlite_url("sqlite:///./trackademia.db")


def test_postgres_driver_is_installed():
    import psycopg  # noqa: F401  — Django's postgresql backend uses psycopg 3


def test_storage_mode_defaults():
    assert file_storage("", "sqlite:///./trackademia.db") == "disk"
    assert file_storage("", "postgres://u:p@neon.tech/db") == "db"
    assert file_storage("disk", "postgres://u:p@h/db") == "disk"
    assert file_storage(" DB ", "sqlite://") == "db"
