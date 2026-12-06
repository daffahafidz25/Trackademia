"""Runtime settings, read from environment variables (see .env.example)."""

import os
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Tiny .env reader (KEY=VALUE per line) so no extra dependency is needed; real env vars win."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BASE_DIR / ".env")


def _list(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


def _sqlite_url(url: str) -> str:
    """A relative SQLite path (sqlite:///./trackademia.db) is resolved against backend/, not the process cwd —
    otherwise starting uvicorn from the repo root silently creates a second, empty database."""
    prefix = "sqlite:///"
    if url.startswith(prefix) and url[len(prefix) :] not in ("", ":memory:") and not Path(url[len(prefix) :]).is_absolute():
        return prefix + str((BASE_DIR / url[len(prefix) :]).resolve())
    return url


def _database_url(url: str) -> str:
    """Accept the URL exactly as hosts hand it out. Render/Railway/Heroku give `postgres://…` or `postgresql://…`;
    SQLAlchemy needs the driver named (`postgresql+psycopg://…`, psycopg 3 from requirements.txt)."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return _sqlite_url(url)


def _file_storage(value: str, database_url: str) -> str:
    """FILE_STORAGE if set ("disk" / "db"), else disk next to SQLite and db next to a hosted database."""
    value = value.strip().lower()
    if value in ("disk", "db"):
        return value
    return "disk" if _database_url(database_url).startswith("sqlite") else "db"


def _path(value: str) -> Path:
    p = Path(value)
    return p if p.is_absolute() else (BASE_DIR / p).resolve()


@dataclass(frozen=True)
class Settings:
    database_url: str = _database_url(os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'trackademia.db'}"))
    upload_dir: Path = _path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
    cors_origins: list[str] = field(default_factory=lambda: _list(os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")))
    #: label of the active semester — files are stored under Academic Tracker/<semester>/<matkul>
    semester: str = os.getenv("SEMESTER", "Semester 3")
    #: maximum size of one uploaded file (MB). On Vercel keep it ≤ 4: the platform rejects request bodies over ~4.5 MB.
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "25"))
    #: where upload bytes live: "disk" (UPLOAD_DIR) or "db" (table file_blobs — for hosts without a persistent disk).
    #: Default: disk with SQLite (local development), db with any other database (e.g. Neon on Vercel).
    file_storage: str = _file_storage(os.getenv("FILE_STORAGE", ""), os.getenv("DATABASE_URL", "sqlite://"))
    #: seed demo data (user Nadia + contoh jadwal & file) on first start
    seed_demo: bool = os.getenv("SEED_DEMO", "1") == "1"

    # ── SSO UI (CAS) ──
    #: endpoint CAS SSO UI (cas2 = membawa atribut nama, npm, dll.)
    sso_cas_url: str = os.getenv("SSO_CAS_URL", "https://sso.ui.ac.id/cas2").rstrip("/")
    #: URL publik backend ini (dipakai membentuk `service` CAS: <BACKEND_URL>/api/auth/callback)
    backend_url: str = os.getenv("BACKEND_URL", "http://localhost:8000").rstrip("/")
    #: URL front-end; user dikembalikan ke sini setelah login
    frontend_url: str = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    #: kunci penanda tangan cookie sesi — WAJIB diganti di production (string acak panjang)
    secret_key: str = os.getenv("SECRET_KEY", "dev-only-change-me")
    session_days: int = int(os.getenv("SESSION_DAYS", "7"))
    #: cookie lintas domain (front-end & backend beda situs) butuh COOKIE_SAMESITE=none + COOKIE_SECURE=1
    cookie_samesite: str = os.getenv("COOKIE_SAMESITE", "lax")
    cookie_secure: bool = os.getenv("COOKIE_SECURE", "0") == "1"
    #: 1 = request tanpa login dianggap akun demo (mode dev lama); set 0 di production
    allow_demo_user: bool = os.getenv("ALLOW_DEMO_USER", "1") == "1"

    # ── Semester (dipakai jadwal, ekspor .ics, dan Google Calendar) ──
    #: Senin minggu ke-1 perkuliahan
    semester_start: date = date.fromisoformat(os.getenv("SEMESTER_START", "2026-08-24"))
    semester_weeks: int = int(os.getenv("SEMESTER_WEEKS", "16"))

    # ── Google Drive & Calendar (OAuth 2.0) ──
    #: dari Google Cloud Console → Credentials → OAuth client ID (Web application)
    google_client_id: str = os.getenv("GOOGLE_CLIENT_ID", "")
    google_client_secret: str = os.getenv("GOOGLE_CLIENT_SECRET", "")
    #: harus didaftarkan PERSIS sama di "Authorized redirect URIs"
    google_redirect_uri: str = os.getenv("GOOGLE_REDIRECT_URI", "")
    #: drive.file = hanya file/folder yang dibuat Trackademia (tidak bisa membaca isi Drive lain)
    google_drive_scope: str = os.getenv("GOOGLE_DRIVE_SCOPE", "https://www.googleapis.com/auth/drive.file")
    #: calendar.app.created = hanya kalender yang dibuat Trackademia (kalender pribadi tidak disentuh)
    google_calendar_scope: str = os.getenv("GOOGLE_CALENDAR_SCOPE", "https://www.googleapis.com/auth/calendar.app.created")

    @property
    def google_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def google_callback_url(self) -> str:
        return self.google_redirect_uri or f"{self.backend_url}/api/google/callback"


settings = Settings()
