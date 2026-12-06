"""manage.py commands: make_admin, seed_demo, send_reminders, storage_report."""

from datetime import UTC, datetime, timedelta
from io import StringIO

import pytest
from django.core.management import CommandError, call_command

from accounts.models import User
from tasks.models import Notification, Task

PDF = b"%PDF-1.4\n<</Type /Page>>\n%%EOF"


def run(*args) -> str:
    out = StringIO()
    call_command(*args, stdout=out)
    return out.getvalue()


def test_make_admin_promote_superuser_and_revoke(db):
    User.objects.create_user("budi.santoso", "Budi")
    assert "staf" in run("make_admin", "budi.santoso")
    u = User.objects.get(username="budi.santoso")
    assert u.is_staff and not u.is_superuser
    run("make_admin", "budi.santoso", "--superuser")
    assert User.objects.get(username="budi.santoso").is_superuser
    assert "dicabut" in run("make_admin", "budi.santoso", "--revoke")
    u = User.objects.get(username="budi.santoso")
    assert not u.is_staff and not u.is_superuser


def test_make_admin_unknown_user(db):
    with pytest.raises(CommandError, match="belum ada"):
        call_command("make_admin", "tidak.ada")


def test_seed_demo_and_reset(db):
    out = run("seed_demo")
    assert "Akun demo siap" in out and "14 jadwal" in out
    nadia = User.objects.get(username="nadia.rahma")
    nadia.courses.filter(key="basdat").update(name="Diubah")
    run("seed_demo")  # idempotent: nothing recreated
    assert nadia.courses.get(key="basdat").name == "Diubah"
    assert "dihapus" in run("seed_demo", "--reset")
    assert User.objects.get(username="nadia.rahma").courses.get(key="basdat").name == "Basis Data"


def test_send_reminders_for_everyone_is_idempotent(client):
    t = client.post("/api/tasks", json={"title": "Esai", "subject": "basdat", "deadline": (datetime.now(UTC) + timedelta(hours=10)).isoformat()}).json()
    Notification.objects.all().delete()
    out = run("send_reminders")
    assert "notifikasi baru" in out
    first = Notification.objects.count()
    assert Notification.objects.filter(message__startswith="Esai: sisa").exists()
    run("send_reminders")
    assert Notification.objects.count() == first
    Task.objects.filter(id=t["id"]).delete()
    assert "0 notifikasi baru" in run("send_reminders", "--user", "tidak.ada")


def test_storage_report_and_cleanup(client, settings):
    client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("bab1.pdf", PDF, "application/pdf"))])
    assert "Semua rapi" in run("storage_report")
    orphan = settings.UPLOAD_DIR / "sisa" / "lama.pdf"
    orphan.parent.mkdir(parents=True)
    orphan.write_bytes(PDF)
    out = run("storage_report")
    assert "yatim" in out and orphan.exists()
    assert "1 file yatim dihapus" in run("storage_report", "--cleanup")
    assert not orphan.exists() and "Semua rapi" in run("storage_report")
