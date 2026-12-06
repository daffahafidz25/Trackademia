"""Upload bytes stored in the database (FILE_STORAGE=db — Vercel + Neon) behave exactly like files on disk."""
import pytest


PDF = b"%PDF-1.4\n1 0 obj<</Type /Page>>endobj\n%%EOF"


@pytest.fixture
def db_storage(client, settings):
    settings.FILE_STORAGE = "db"
    return client


def upload(client, name="Ringkasan Bab 3.pdf", data=PDF, mime="application/pdf"):
    r = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", (name, data, mime))])
    assert r.status_code == 201, r.text
    return r.json()[0]


def test_upload_download_delete_in_database(db_storage, tmp_path):
    from myfile.models import FileBlob

    f = upload(db_storage)
    assert f["hasContent"] is True
    # nothing was written to the upload folder
    assert not (tmp_path / "uploads").exists() or not any((tmp_path / "uploads").rglob("*.*"))
    assert FileBlob.objects.filter(file_id=f["id"]).exists()

    dl = db_storage.get(f"/api/files/{f['id']}/content")
    assert dl.status_code == 200 and dl.content == PDF
    assert dl.headers["content-type"].startswith("application/pdf")
    assert "attachment" in dl.headers["content-disposition"]
    inline = db_storage.get(f"/api/files/{f['id']}/content?inline=true")
    assert inline.headers["content-disposition"].startswith("inline")
    # the PDF preview is an <iframe> on the front-end: framing allowed only for the app's own origins
    assert "x-frame-options" not in inline.headers
    assert "frame-ancestors 'self' http://localhost:3000" in inline.headers["content-security-policy"]
    assert dl.headers["x-frame-options"] == "DENY"  # plain downloads (and everything else) stay unframeable

    assert db_storage.delete(f"/api/files/{f['id']}").status_code == 204
    assert db_storage.get(f"/api/files/{f['id']}/content").status_code == 404
    assert not FileBlob.objects.filter(file_id=f["id"]).exists()


def test_non_ascii_file_name_header(db_storage):
    f = upload(db_storage, name="Catatan Résumé.md", data=b"# halo", mime="text/markdown")
    cd = db_storage.get(f"/api/files/{f['id']}/content").headers["content-disposition"]
    assert "filename*=utf-8''" in cd and "R%C3%A9sum%C3%A9" in cd


def test_task_attachment_in_database(db_storage):
    t = db_storage.post("/api/tasks", json={"title": "Laporan", "subject": "fisika", "deadline": "2030-01-01T10:00:00Z"}).json()
    r = db_storage.post(f"/api/tasks/{t['id']}/files", files=[("files", ("data.pdf", PDF, "application/pdf"))])
    assert r.status_code in (200, 201), r.text
    att = r.json()["attachments"][0]
    assert db_storage.get(f"/api/files/{att['id']}/content").content == PDF


def test_upload_limit_is_announced_and_enforced(db_storage, settings):
    assert db_storage.get("/api/health").json()["maxUploadMb"] == settings.MAX_UPLOAD_MB
    settings.MAX_UPLOAD_MB = 1
    assert db_storage.get("/api/health").json()["maxUploadMb"] == 1
    r = db_storage.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("besar.pdf", b"%PDF" + b"0" * (1024 * 1024 + 10), "application/pdf"))])
    assert r.status_code == 413 and "1 MB" in r.json()["detail"]

