"""Switching production from the old FastAPI backend: the Neon tables already exist, so `migrate --fake-initial`
must adopt them without losing a single row, then add only Django's auth columns."""

import pytest
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.db.migrations.recorder import MigrationRecorder

from accounts.models import User

OUR_APPS = ["accounts", "catalog", "myfile", "schedule", "tasks", "focus", "integrations"]


def columns(table: str) -> set[str]:
    with connection.cursor() as cur:
        return {c.name for c in connection.introspection.get_table_description(cur, table)}


@pytest.mark.django_db(transaction=True)
def test_legacy_database_is_adopted_without_data_loss():
    # 1) put the database in the shape the FastAPI backend left it: legacy tables, no Django bookkeeping
    MigrationExecutor(connection).migrate([("admin", None), ("accounts", "0001_initial"), ("catalog", "0001_initial")])
    assert "is_staff" not in columns("users") and "password" not in columns("users")
    with connection.cursor() as cur:
        cur.execute("INSERT INTO users (username, name, major, created_at, bio) VALUES ('lama', 'User Lama', 'Ilmu Komputer', '2026-09-01 00:00:00', '')")
        cur.execute("INSERT INTO courses (user_id, key, name, tone, is_default, position, created_at) SELECT id, 'basdat', 'Basis Data', 'teal', 1, 0, '2026-09-01 00:00:00' FROM users WHERE username='lama'")
    MigrationRecorder(connection).migration_qs.filter(app__in=OUR_APPS).delete()

    # 2) what production runs on the first deploy (AUTO_MIGRATE)
    call_command("migrate", fake_initial=True, interactive=False, verbosity=0)

    assert {"password", "last_login", "is_staff", "is_superuser", "is_active"} <= columns("users")
    u = User.objects.get(username="lama")
    assert (u.name, u.major, u.is_active, u.is_staff) == ("User Lama", "Ilmu Komputer", True, False)
    assert not u.check_password("")  # SSO-only account: no password login
    assert u.courses.get().name == "Basis Data"
    assert not MigrationExecutor(connection).migration_plan(MigrationExecutor(connection).loader.graph.leaf_nodes())

    # 3) while Vercel switches over, the OLD backend may still create users on the migrated database:
    #    its INSERT only knows the legacy columns, so the new auth columns must be filled in by the database
    with connection.cursor() as cur:
        cur.execute("INSERT INTO users (username, name, major, created_at, bio) VALUES ('baru.sso', 'User Baru', '', '2026-12-07 00:00:00', '')")
    baru = User.objects.get(username="baru.sso")
    assert (baru.is_active, baru.is_staff, baru.is_superuser, baru.password) == (True, False, False, "")
    assert not baru.check_password("")


def test_models_and_migrations_are_in_sync(db):
    from io import StringIO

    out = StringIO()
    call_command("makemigrations", "--check", "--dry-run", stdout=out)
    assert "No changes detected" in out.getvalue()
