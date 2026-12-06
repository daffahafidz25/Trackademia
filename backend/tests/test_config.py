from app.config import BASE_DIR, _database_url, _path, _sqlite_url


def test_relative_sqlite_url_resolves_to_backend_dir():
    # .env memakai sqlite:///./trackademia.db — harus selalu backend/trackademia.db, apa pun folder kerja prosesnya
    assert _sqlite_url("sqlite:///./trackademia.db") == f"sqlite:///{(BASE_DIR / 'trackademia.db').resolve()}"
    assert _sqlite_url("sqlite:///:memory:") == "sqlite:///:memory:"
    assert _sqlite_url("postgresql://u@h/db") == "postgresql://u@h/db"


def test_relative_upload_dir_resolves_to_backend_dir():
    assert _path("./uploads") == (BASE_DIR / "uploads").resolve()


def test_hosted_postgres_urls_get_the_psycopg_driver():
    # Render / Railway / Heroku hand out these forms — all must work unchanged as DATABASE_URL
    assert _database_url("postgres://u:p@h:5432/db") == "postgresql+psycopg://u:p@h:5432/db"
    assert _database_url("postgresql://u:p@h/db?sslmode=require") == "postgresql+psycopg://u:p@h/db?sslmode=require"
    assert _database_url("postgresql+psycopg://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert _database_url("sqlite:///./trackademia.db") == _sqlite_url("sqlite:///./trackademia.db")


def test_postgres_engine_can_be_built():
    """The driver is installed and the engine options are accepted (no connection is opened)."""
    from app.db import make_engine

    eng = make_engine(_database_url("postgres://u:p@localhost:5432/trackademia"))
    assert eng.dialect.name == "postgresql" and eng.dialect.driver == "psycopg"
    assert eng.pool._pre_ping is True
