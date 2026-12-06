"""Settings for pytest: always an in-memory SQLite database, never the DATABASE_URL from .env (which may be Neon)."""

from .settings import *  # noqa: F403

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}
AUTO_MIGRATE = False
ALLOW_DEMO_USER = True
FILE_STORAGE = "disk"
SESSION_COOKIE_SECURE = False
GOOGLE_CLIENT_ID = ""
GOOGLE_CLIENT_SECRET = ""
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # fast hashing for admin-login tests
