"""Django settings for the Trackademia backend.

Every value comes from environment variables (or `backend/.env` locally — see `.env.example`), so the same code runs
on a laptop (SQLite + files on disk) and on Vercel + Neon (Postgres + files in the database).
"""

import os
from datetime import date
from pathlib import Path

import dj_database_url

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


def env(key: str, default: str = "") -> str:
    return os.getenv(key, default)


def env_bool(key: str, default: bool) -> bool:
    return os.getenv(key, "1" if default else "0").strip().lower() in ("1", "true", "yes", "on")


def env_list(key: str, default: str) -> list[str]:
    return [v.strip() for v in os.getenv(key, default).split(",") if v.strip()]


def sqlite_url(url: str) -> str:
    """A relative SQLite path (sqlite:///./trackademia.db) is resolved against backend/, not the process cwd —
    otherwise starting the server from the repo root silently creates a second, empty database."""
    prefix = "sqlite:///"
    path = url[len(prefix) :] if url.startswith(prefix) else ""
    if path and path != ":memory:" and not Path(path).is_absolute():
        return prefix + str((BASE_DIR / path).resolve()).replace("\\", "/")
    return url


def database_url(url: str) -> str:
    """SQLAlchemy-style URLs from the old backend (postgresql+psycopg://…) → the plain scheme dj-database-url knows."""
    scheme, sep, rest = url.partition("://")
    if sep and scheme.startswith(("postgresql+", "postgres+")):
        return f"postgresql://{rest}"
    return sqlite_url(url)


def file_storage(value: str, database_url: str) -> str:
    """FILE_STORAGE if set ("disk" / "db"), else disk next to SQLite and db next to a hosted database."""
    value = value.strip().lower()
    if value in ("disk", "db"):
        return value
    return "disk" if database_url.startswith("sqlite") else "db"


def resolve_path(value: str) -> Path:
    p = Path(value)
    return p if p.is_absolute() else (BASE_DIR / p).resolve()


# ───────────────────────────── Django core ─────────────────────────────
#: signs session cookies, Google OAuth state, and derives the key that encrypts Google tokens — WAJIB diganti di produksi
SECRET_KEY = env("SECRET_KEY", "dev-only-change-me")
DEBUG = env_bool("DEBUG", False)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "*")
USE_X_FORWARDED_HOST = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    # Trackademia — one Django app per feature area
    "core",
    "accounts",
    "catalog",
    "myfile",
    "schedule",
    "tasks",
    "focus",
    "integrations",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "trackademia.urls"
WSGI_APPLICATION = "trackademia.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# ───────────────────────────── database ─────────────────────────────
DATABASE_URL = database_url(env("DATABASE_URL", f"sqlite:///{BASE_DIR / 'trackademia.db'}"))
DATABASES = {
    # postgres:// and postgresql:// from Neon/Render/Railway work as-is (Django uses psycopg 3).
    # Hosted Postgres closes idle connections: keep one for a minute and health-check it before reuse.
    "default": dj_database_url.parse(DATABASE_URL, conn_max_age=0 if DATABASE_URL.startswith("sqlite") else 60, conn_health_checks=True),
}
if not DATABASE_URL.startswith("sqlite"):
    # Neon's pooled endpoint (PgBouncer, transaction mode) cannot keep server-side cursors open between queries
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True
DEFAULT_AUTO_FIELD = "django.db.models.AutoField"

# ───────────────────────────── auth & sessions ─────────────────────────────
AUTH_USER_MODEL = "accounts.User"
SESSION_DAYS = int(env("SESSION_DAYS", "7"))
SESSION_COOKIE_NAME = "trackademia_session"
SESSION_COOKIE_AGE = SESSION_DAYS * 86400
#: cookie lintas domain (front-end & backend beda situs) butuh COOKIE_SAMESITE=none + COOKIE_SECURE=1
SESSION_COOKIE_SAMESITE = env("COOKIE_SAMESITE", "lax").capitalize()
SESSION_COOKIE_SECURE = env_bool("COOKIE_SECURE", False)
CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE
#: 1 = request tanpa login dianggap akun demo "Nadia Rahma" (mode dev); set 0 di produksi
ALLOW_DEMO_USER = env_bool("ALLOW_DEMO_USER", True)
#: isi data contoh (jadwal, file, tugas) untuk akun demo
SEED_DEMO = env_bool("SEED_DEMO", True)

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]

# ───────────────────────────── addresses & CORS ─────────────────────────────
#: URL publik backend (membentuk `service` CAS: <BACKEND_URL>/api/auth/callback). Dengan proxy Vercel = FRONTEND_URL.
BACKEND_URL = env("BACKEND_URL", "http://localhost:8000").rstrip("/")
#: URL front-end; user dikembalikan ke sini setelah login
FRONTEND_URL = env("FRONTEND_URL", "http://localhost:3000").rstrip("/")
CORS_ALLOWED_ORIGINS = list(dict.fromkeys([*env_list("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"), FRONTEND_URL]))
CORS_ALLOW_CREDENTIALS = True
#: the web app reads the file name of .ics / .csv downloads
CORS_EXPOSE_HEADERS = ["Content-Disposition"]
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys([*CORS_ALLOWED_ORIGINS, BACKEND_URL]))

# ───────────────────────────── SSO UI (CAS) ─────────────────────────────
SSO_CAS_URL = env("SSO_CAS_URL", "https://sso.ui.ac.id/cas2").rstrip("/") or "https://sso.ui.ac.id/cas2"

# ───────────────────────────── My File ─────────────────────────────
UPLOAD_DIR = resolve_path(env("UPLOAD_DIR", str(BASE_DIR / "uploads")))
#: maksimal ukuran satu file (MB). Di Vercel ≤ 4: platform menolak body > ~4,5 MB.
MAX_UPLOAD_MB = int(env("MAX_UPLOAD_MB", "25"))
#: tempat isi file: "disk" (UPLOAD_DIR) atau "db" (tabel file_blobs — untuk hosting tanpa disk permanen)
FILE_STORAGE = file_storage(env("FILE_STORAGE"), DATABASE_URL)
# Django keeps uploads up to this size in memory before spilling to a temp file; the API checks MAX_UPLOAD_MB itself
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = None

# ───────────────────────────── semester ─────────────────────────────
#: label semester bila profil belum punya angkatan
SEMESTER = env("SEMESTER", "Semester 3")
#: Senin minggu ke-1 perkuliahan (jadwal, ekspor .ics, Google Calendar)
SEMESTER_START = date.fromisoformat(env("SEMESTER_START", "2026-08-24"))
SEMESTER_WEEKS = int(env("SEMESTER_WEEKS", "16"))

# ───────────────────────────── Google Drive & Calendar ─────────────────────────────
GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = env("GOOGLE_CLIENT_SECRET")
#: harus didaftarkan PERSIS sama di "Authorized redirect URIs" (kosong = <BACKEND_URL>/api/google/callback)
GOOGLE_REDIRECT_URI = env("GOOGLE_REDIRECT_URI")
#: drive.file = hanya file/folder yang dibuat Trackademia
GOOGLE_DRIVE_SCOPE = env("GOOGLE_DRIVE_SCOPE", "https://www.googleapis.com/auth/drive.file")
#: calendar.app.created = hanya kalender yang dibuat Trackademia
GOOGLE_CALENDAR_SCOPE = env("GOOGLE_CALENDAR_SCOPE", "https://www.googleapis.com/auth/calendar.app.created")

# ───────────────────────────── deploy ─────────────────────────────
#: jalankan `migrate` sendiri saat server pertama hidup (Vercel tidak punya langkah release). Lokal: pakai manage.py.
AUTO_MIGRATE = env_bool("AUTO_MIGRATE", not DATABASE_URL.startswith("sqlite"))

# ───────────────────────────── i18n & static ─────────────────────────────
LANGUAGE_CODE = "id"
TIME_ZONE = "Asia/Jakarta"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
# serve the admin's CSS/JS straight from the installed apps — no collectstatic step needed on Vercel.
# STATIC_ROOT is only used when someone does run `collectstatic` (then WhiteNoise serves the collected copy).
_collected = BASE_DIR / "staticfiles"
STATIC_ROOT = _collected if _collected.exists() else None
WHITENOISE_USE_FINDERS = True
WHITENOISE_AUTOREFRESH = DEBUG

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", "INFO")},
}
