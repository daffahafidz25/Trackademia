from pathlib import Path

from django.conf import settings

PDF_2_PAGES = b"%PDF-1.4\n1 0 obj<</Type /Pages /Count 2>>endobj\n2 0 obj<</Type /Page>>endobj\n3 0 obj<</Type /Page>>endobj\n%%EOF"


def test_demo_account_is_seeded(client):
    me = client.get("/api/me").json()
    assert me["name"] == "Nadia Rahma"
    assert len(client.get("/api/courses").json()) == 8
    assert [t["name"] for t in client.get("/api/doc-types").json()] == ["Materi", "Kuis", "Soal Ujian", "Catatan", "Referensi"]
    assert [t["name"] for t in client.get("/api/class-types").json()] == ["Kuliah", "Praktikum", "Kuis", "Asistensi"]
    assert len(client.get("/api/sessions").json()) == 14
    files = client.get("/api/files").json()
    assert len(files) == 17
    assert files[0]["name"] == "UTS-BasDat-2025"  # newest first
    basdat = next(c for c in client.get("/api/courses").json() if c["key"] == "basdat")
    assert basdat == {"key": "basdat", "name": "Basis Data", "tone": "teal", "fullName": "Basis Data", "code": "CSGE602070", "sks": 4, "lecturer": "Dr. Rina Kusumawati", "klass": "Kelas A", "room": None, "isDefault": True}


def test_course_crud_and_rules(client):
    r = client.post("/api/courses", json={"name": "  Sistem   Operasi ", "tone": "rose", "code": "CSGE602055", "sks": 4, "lecturer": "", "key": "c-sistem-operasi"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["key"] == "c-sistem-operasi" and body["name"] == "Sistem Operasi" and body["lecturer"] is None and not body["isDefault"]

    assert client.post("/api/courses", json={"name": "sistem operasi", "tone": "teal"}).status_code == 409
    assert client.post("/api/courses", json={"name": "Warna Aneh", "tone": "pink"}).status_code == 422
    assert client.post("/api/courses", json={"name": "x" * 33, "tone": "teal"}).status_code == 422
    # proposed key already taken → server picks another one
    assert client.post("/api/courses", json={"name": "Jarkom", "tone": "sky", "key": "basdat"}).json()["key"] == "c-jarkom"

    assert client.patch("/api/courses/c-sistem-operasi", json={"klass": "Kelas C"}).json()["klass"] == "Kelas C"
    assert client.patch("/api/courses/c-sistem-operasi", json={"room": "  Gd. A · R. 2.2301 "}).json()["room"] == "Gd. A · R. 2.2301"
    assert client.patch("/api/courses/c-sistem-operasi", json={"room": ""}).json()["room"] is None
    client.post("/api/sessions", json={"subject": "c-sistem-operasi", "type": "Kuliah", "day": 2, "start": 600, "end": 700, "room": "R. 1"})
    assert client.delete("/api/courses/c-jarkom").status_code == 204
    assert client.delete("/api/courses/c-jarkom").status_code == 404  # unused: removed for good
    keys = lambda: {c["key"] for c in client.get("/api/courses").json()}  # noqa: E731
    assert "c-jarkom" not in keys()


def test_deleting_a_matkul_keeps_tugas_and_files(client):
    """Jadwal of a deleted matkul go; tugas & files stay, still pointing at its (now hidden) key."""
    task = client.post("/api/tasks", json={"title": "Laporan", "subject": "basdat", "deadline": "2026-12-20T10:00:00Z", "difficulty": "Sedang"}).json()
    n_files = sum(1 for f in client.get("/api/files").json() if f["subject"] == "basdat")
    assert n_files and any(s["subject"] == "basdat" for s in client.get("/api/sessions").json())

    assert client.delete("/api/courses/basdat").status_code == 204
    assert "basdat" not in {c["key"] for c in client.get("/api/courses").json()}
    assert not any(s["subject"] == "basdat" for s in client.get("/api/sessions").json())
    assert next(t for t in client.get("/api/tasks").json() if t["id"] == task["id"])["subject"] == "basdat"
    assert sum(1 for f in client.get("/api/files").json() if f["subject"] == "basdat") == n_files
    # the name is free again
    assert client.post("/api/courses", json={"name": "Basis Data", "tone": "teal"}).status_code == 201

    assert client.delete("/api/courses").status_code == 204  # hapus semua
    assert client.get("/api/courses").json() == []
    assert client.get("/api/sessions").json() == [] or all(s["subject"] is None for s in client.get("/api/sessions").json())
    assert any(t["id"] == task["id"] for t in client.get("/api/tasks").json())


def test_doc_and_class_types(client):
    assert client.post("/api/doc-types", json={"name": "Tugas Besar", "tone": "indigo"}).status_code == 201
    assert client.post("/api/doc-types", json={"name": "tugas besar", "tone": "indigo"}).status_code == 409
    assert client.delete("/api/doc-types/Materi").status_code == 400
    assert client.delete("/api/doc-types/Tugas Besar").status_code == 204

    assert client.post("/api/class-types", json={"name": "Kelas Pengganti"}).status_code == 201
    client.post("/api/sessions", json={"subject": "kalkulus", "type": "Kelas Pengganti", "day": 5, "start": 480, "end": 580, "room": "R. 2"})
    assert client.delete("/api/class-types/Kelas Pengganti").status_code == 409
    assert client.post("/api/sessions", json={"subject": "kalkulus", "type": "Tidak Ada", "day": 1, "start": 480, "end": 580, "room": "R"}).status_code == 404


def test_upload_download_retag_delete(client):
    r = client.post(
        "/api/files",
        data={"subject": "basdat", "type": "Materi"},
        files=[("files", ("Slide Pertemuan 9.pdf", PDF_2_PAGES, "application/pdf")), ("files", ("catatan kelas.txt", b"# Indexing", "text/plain"))],
    )
    assert r.status_code == 201, r.text
    pdf, note = r.json()
    assert pdf["name"] == "Slide-Pertemuan-9" and pdf["ext"] == "pdf" and pdf["pages"] == 2 and pdf["hasContent"]
    assert pdf["subject"] == "basdat" and pdf["source"] == {"kind": "upload", "task": None}
    assert note["ext"] == "md"

    dl = client.get(f"/api/files/{pdf['id']}/content")
    assert dl.status_code == 200 and dl.content == PDF_2_PAGES
    assert 'filename="Slide-Pertemuan-9.pdf"' in dl.headers["content-disposition"]

    assert client.patch(f"/api/files/{pdf['id']}", json={"type": "Soal Ujian"}).json()["type"] == "Soal Ujian"
    assert client.patch(f"/api/files/{pdf['id']}", json={"type": "Ngawur"}).status_code == 404

    stored = list(Path(settings.UPLOAD_DIR).rglob("*Slide*"))
    assert len(stored) == 1
    assert client.delete(f"/api/files/{pdf['id']}").status_code == 204
    assert not stored[0].exists()
    assert client.get(f"/api/files/{pdf['id']}/content").status_code == 404


def test_upload_validation(client):
    assert client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("virus.exe", b"MZ", "application/octet-stream"))]).status_code == 415
    assert client.post("/api/files", data={"subject": "nope", "type": "Materi"}, files=[("files", ("a.pdf", b"x", "application/pdf"))]).status_code == 404
    seven = [("files", (f"f{i}.pdf", b"x", "application/pdf")) for i in range(7)]
    assert client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=seven).status_code == 400
    # demo rows have no bytes
    demo = client.get("/api/files").json()[0]
    assert client.get(f"/api/files/{demo['id']}/content").status_code == 404


def test_attach_from_task_and_filters(client):
    r = client.post("/api/files/attach", json={"name": "Lampiran-Tugas3-Integral-Parsial", "ext": "pdf", "subject": "kalkulus", "type": "Catatan", "sizeKb": 1180, "pages": 4, "task": "Tugas 3 — Integral Parsial"})
    assert r.status_code == 201
    assert r.json()["source"] == {"kind": "tugas", "task": "Tugas 3 — Integral Parsial"}
    kalkulus = client.get("/api/files", params={"subject": "kalkulus"}).json()
    assert kalkulus[0]["name"] == "Lampiran-Tugas3-Integral-Parsial" and all(f["subject"] == "kalkulus" for f in kalkulus)
    assert all(f["source"]["kind"] == "tugas" for f in client.get("/api/files", params={"source": "tugas"}).json())
    assert [f["name"] for f in client.get("/api/files", params={"q": "elmasri"}).json()] == ["Ref-Elmasri-Navathe-7e"]


def test_sessions_crud_conflicts_and_ics(client):
    base = {"subject": "kalkulus", "type": "Kuliah", "day": 2, "start": 630, "end": 730, "room": "  Gd. A · R. 2.2210 ", "reminder": 30}
    r = client.post("/api/sessions", json=base)
    assert r.status_code == 201, r.text
    s = r.json()
    assert s["room"] == "Gd. A · R. 2.2210" and s["synced"] is True

    assert client.post("/api/sessions", json={**base, "end": 600}).status_code == 422
    assert client.post("/api/sessions", json={**base, "day": 7}).status_code == 422
    assert client.post("/api/sessions", json={**base, "reminder": 7}).status_code == 422

    pairs = client.get("/api/sessions/conflicts").json()
    assert any(s["id"] in (p["a"], p["b"]) for p in pairs)  # bentrok dengan Basis Data Rabu 10:00

    assert client.patch(f"/api/sessions/{s['id']}", json={"start": 800}).status_code == 422  # start > end
    moved = client.patch(f"/api/sessions/{s['id']}", json={"day": 5, "synced": False}).json()
    assert moved["day"] == 5 and moved["synced"] is False
    put = client.put(f"/api/sessions/{s['id']}", json={**base, "subject": "ddp", "type": "Praktikum"}).json()
    assert put["subject"] == "ddp" and put["type"] == "Praktikum"

    ics = client.get("/api/sessions/export.ics")
    assert ics.status_code == 200 and ics.headers["content-type"].startswith("text/calendar")
    text = ics.text
    assert text.count("BEGIN:VEVENT") == 15
    assert "RRULE:FREQ=WEEKLY;UNTIL=20261213T165900Z" in text
    assert "TRIGGER:-PT30M" in text

    assert client.delete(f"/api/sessions/{s['id']}").status_code == 204
    assert client.delete(f"/api/sessions/{s['id']}").status_code == 404


def test_timestamps_are_utc_aware(client):
    """Fresh uploads must not look 7 hours old in the browser (naive SQLite datetimes parsed as local time)."""
    f = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("a.pdf", b"%PDF", "application/pdf"))]).json()[0]
    assert f["createdAt"].endswith(("Z", "+00:00"))
