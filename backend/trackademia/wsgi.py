"""WSGI entrypoint (Vercel, gunicorn). `app` is the name Vercel looks for."""

import os
import sys
from pathlib import Path

# The repository root is the working directory on Vercel; the Django project lives in backend/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "trackademia.settings")

from django.core.wsgi import get_wsgi_application  # noqa: E402

application = get_wsgi_application()

from trackademia.startup import migrate_once  # noqa: E402

migrate_once()
app = application
