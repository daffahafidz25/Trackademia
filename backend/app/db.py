"""SQLAlchemy engine/session. SQLite locally; any SQLAlchemy URL (e.g. PostgreSQL) via DATABASE_URL."""

from collections.abc import Iterator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str) -> Engine:
    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        engine = create_engine(url, connect_args={"check_same_thread": False})
    else:
        # hosted Postgres closes idle connections; check each one before use and recycle them every 5 minutes
        engine = create_engine(url, pool_pre_ping=True, pool_recycle=300)
    if is_sqlite:

        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _record):  # enforce ON DELETE CASCADE in SQLite
            dbapi_conn.execute("PRAGMA foreign_keys=ON")

    return engine


engine = make_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_columns(eng: Engine) -> None:
    """
    Migrasi ringan tanpa Alembic: `create_all` hanya membuat tabel BARU, jadi kolom yang ditambahkan ke model
    setelah database terlanjur dibuat (mis. profil user) ditambahkan di sini lewat ALTER TABLE.
    Hanya menambah kolom (nullable) — tidak pernah menghapus/mengubah. Kalau tim pindah ke Alembic, hapus fungsi ini.
    """
    insp = inspect(eng)
    with eng.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in have:
                    continue
                ddl = col.type.compile(dialect=eng.dialect)
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {ddl}'))
                if col.unique:  # SQLite tidak bisa ADD COLUMN ... UNIQUE, jadi pakai unique index terpisah
                    conn.execute(text(f'CREATE UNIQUE INDEX IF NOT EXISTS "uq_{table.name}_{col.name}" ON "{table.name}" ("{col.name}")'))
