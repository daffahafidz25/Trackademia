"""Bring the database schema up to date when a server instance starts.

Vercel has no "release" step to run `manage.py migrate`, so with AUTO_MIGRATE=1 the first request of every new
instance does it. `--fake-initial` adopts the tables an older Trackademia version already created (same names and
columns) instead of failing on "table already exists". On Postgres an advisory lock makes sure two instances that
start at the same moment do not migrate twice.
"""

import logging
import threading

from django.conf import settings
from django.core.management import call_command
from django.db import connection

log = logging.getLogger("trackademia.startup")
LOCK_ID = 7_202_612  # any constant shared by all instances
_done = False
_guard = threading.Lock()


def migrate_once() -> None:
    global _done
    if _done or not settings.AUTO_MIGRATE:
        return
    with _guard:
        if _done:
            return
        postgres = connection.vendor == "postgresql"
        try:
            if postgres:
                with connection.cursor() as cur:
                    cur.execute("SELECT pg_advisory_lock(%s)", [LOCK_ID])
            call_command("migrate", fake_initial=True, interactive=False, verbosity=0)
            log.info("Database schema is up to date.")
        finally:
            if postgres:
                with connection.cursor() as cur:
                    cur.execute("SELECT pg_advisory_unlock(%s)", [LOCK_ID])
        _done = True
