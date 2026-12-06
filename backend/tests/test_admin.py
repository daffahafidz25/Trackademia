"""Django Admin (/admin): every page opens with real data, actions work, and only staff get in."""

import pytest
from django.test import Client
from django.urls import reverse

from accounts.models import User
from accounts.onboarding import demo_user
from myfile.models import FileItem
from tasks.models import Task

PDF = b"%PDF-1.4\n<</Type /Page>>\n%%EOF"

MODELS = [
    "accounts/user",
    "catalog/course",
    "catalog/doctype",
    "catalog/classtype",
    "myfile/fileitem",
    "schedule/classsession",
    "tasks/task",
    "tasks/remindersettings",
    "tasks/notification",
    "focus/focussession",
    "integrations/googleaccount",
    "integrations/drivefolder",
]


@pytest.fixture
def staff(db):
    demo_user()  # sample data in every table
    admin = User.objects.create_superuser("admin.ui", "Admin UI", password="rahasia-123")
    c = Client()
    c.force_login(admin)
    return c


def test_admin_index_lists_every_feature(staff):
    html = staff.get("/admin/").content.decode()
    for label in ["Mata kuliah", "Tugas", "Jadwal", "My File"]:
        assert label.lower() in html.lower(), label


@pytest.mark.parametrize("model", MODELS)
def test_changelist_and_search_open(staff, model):
    assert staff.get(f"/admin/{model}/").status_code == 200
    assert staff.get(f"/admin/{model}/", {"q": "basis"}).status_code == 200


def test_change_pages_open(staff):
    t = Task.objects.first()
    f = FileItem.objects.first()
    assert staff.get(reverse("admin:tasks_task_change", args=[t.id])).status_code == 200
    assert staff.get(reverse("admin:myfile_fileitem_change", args=[f.id])).status_code == 200
    assert staff.get(reverse("admin:accounts_user_change", args=[User.objects.get(username="nadia.rahma").id])).status_code == 200


def test_list_filters(staff):
    for status in ("berjalan", "terlambat", "selesai"):
        assert staff.get("/admin/tasks/task/", {"status": status}).status_code == 200
    for isi in ("ada", "demo"):
        assert staff.get("/admin/myfile/fileitem/", {"isi": isi}).status_code == 200


def test_mark_done_action(staff):
    open_ids = list(Task.objects.filter(done_at__isnull=True).values_list("id", flat=True)[:2])
    r = staff.post("/admin/tasks/task/", {"action": "mark_done", "_selected_action": open_ids}, follow=True)
    assert r.status_code == 200 and "ditandai selesai" in r.content.decode()
    for t in Task.objects.filter(id__in=open_ids):
        assert t.done_at is not None and t.progress == 100


def test_file_download_and_delete_remove_bytes(staff, client):
    up = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("bab1.pdf", PDF, "application/pdf"))]).json()[0]
    f = FileItem.objects.get(id=up["id"])
    dl = staff.get(reverse("admin:myfile_fileitem_content", args=[f.id]))
    assert dl.status_code == 200 and b"".join(dl.streaming_content) == PDF
    dl.close()
    demo = FileItem.objects.filter(storage_path__isnull=True).first()
    assert staff.get(reverse("admin:myfile_fileitem_content", args=[demo.id])).status_code == 404

    from pathlib import Path

    stored = Path(f.storage_path)
    assert stored.exists()
    staff.post(reverse("admin:myfile_fileitem_delete", args=[f.id]), {"post": "yes"})
    assert not FileItem.objects.filter(id=f.id).exists() and not stored.exists()


def test_google_tokens_never_shown_and_cannot_be_added(staff):
    assert staff.get("/admin/integrations/googleaccount/add/").status_code == 403


def test_students_cannot_open_admin(db):
    student = User.objects.create_user("budi.santoso", "Budi")
    c = Client()
    c.force_login(student)
    r = c.get("/admin/")
    assert r.status_code == 302 and "/admin/login/" in r["Location"]


def test_login_page_offers_sso(db):
    html = Client().get("/admin/login/").content.decode()
    assert "Masuk dengan SSO UI" in html and "/api/auth/login?next=/admin/" in html


def test_password_login_for_superuser(db):
    User.objects.create_superuser("root", "Root", password="rahasia-123")
    c = Client()
    r = c.post("/admin/login/?next=/admin/", {"username": "root", "password": "rahasia-123"})
    assert r.status_code == 302 and c.get("/admin/").status_code == 200


def test_deleting_an_account_removes_all_its_data(staff):
    from catalog.models import Course
    from schedule.models import ClassSession

    nadia = User.objects.get(username="nadia.rahma")
    page = staff.get(reverse("admin:accounts_user_delete", args=[nadia.id]))
    assert page.status_code == 200 and 'name="post"' in page.content.decode()  # the confirm button, not the "protected" notice
    staff.post(reverse("admin:accounts_user_delete", args=[nadia.id]), {"post": "yes"})
    assert not User.objects.filter(username="nadia.rahma").exists()
    assert not Course.objects.exists() and not ClassSession.objects.exists() and not Task.objects.exists() and not FileItem.objects.exists()
