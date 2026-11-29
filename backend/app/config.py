"""Runtime settings, read from environment variables (see .env.example)."""

import os
from dataclasses import dataclass, field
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


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'trackademia.db'}")
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
    cors_origins: list[str] = field(default_factory=lambda: _list(os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")))
    #: label of the active semester — files are stored under Academic Tracker/<semester>/<matkul>
    semester: str = os.getenv("SEMESTER", "Semester 3")
    #: maximum size of one uploaded file (MB)
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "25"))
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


settings = Settings()
