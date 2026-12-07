from datetime import UTC, datetime, timedelta

PDF = b"%PDF-1.4\n<</Type /Page>>\n%%EOF"


def iso(delta: timedelta) -> str:
    return (datetime.now(UTC) + delta).isoformat()


def new_task(client, **kw):
    body = {"title": "Laporan Praktikum 5", "subject": "fisika", "level": 2, "deadline": iso(timedelta(days=5)), "reminder": True, "subtasks": [{"title": "Olah data"}, {"title": "Tulis laporan"}]} | kw
    r = client.post("/api/tasks", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_task_crud_progress_and_done(client):
    t = new_task(client)
    assert t["progress"] == 0 and t["subject"] == "fisika" and len(t["subtasks"]) == 2 and t["doneAt"] is None
    assert client.post("/api/tasks", json={"title": "   ", "deadline": iso(timedelta(days=1))}).status_code == 422
    assert client.post("/api/tasks", json={"title": "X", "subject": "ngawur", "deadline": iso(timedelta(days=1))}).status_code == 404

    half = client.put(f"/api/tasks/{t['id']}", json={**t, "subtasks": [{"title": "Olah data", "done": True}, {"title": "Tulis laporan"}]}).json()
    assert half["progress"] == 50 and half["doneAt"] is None
    done = client.put(f"/api/tasks/{t['id']}", json={**t, "subtasks": [{"title": "Olah data", "done": True}, {"title": "Tulis laporan", "done": True}]}).json()
    assert done["progress"] == 100 and done["doneAt"]
    msgs = [n["message"] for n in client.get("/api/notifications").json()]
    assert any("ditambahkan" in m for m in msgs) and any("selesai. Kerja bagus" in m for m in msgs)

    assert client.delete("/api/courses/fisika").status_code == 204  # the tugas survives its matkul
    assert any(x["id"] == t["id"] and x["subject"] == "fisika" for x in client.get("/api/tasks").json())
    assert client.delete(f"/api/tasks/{t['id']}").status_code == 204
    assert all(x["id"] != t["id"] for x in client.get("/api/tasks").json())


def test_attachments_land_in_my_file(client):
    t = new_task(client, subject="basdat", title="ERD Perpustakaan")
    r = client.post(f"/api/tasks/{t['id']}/files", files=[("files", ("erd.pdf", PDF, "application/pdf"))])
    assert r.status_code == 201, r.text
    att = r.json()["attachments"]
    assert len(att) == 1 and att[0]["ext"] == "pdf"

    f = next(x for x in client.get("/api/files").json() if x["id"] == att[0]["id"])
    assert f["subject"] == "basdat" and f["type"] == "Tugas" and f["source"] == {"kind": "tugas", "task": "ERD Perpustakaan"} and f["hasContent"]
    assert "Tugas" in [d["name"] for d in client.get("/api/doc-types").json()]

    # renaming the task keeps the My File label in sync
    client.put(f"/api/tasks/{t['id']}", json={**t, "title": "ERD Sistem Perpustakaan"})
    assert next(x for x in client.get("/api/files").json() if x["id"] == att[0]["id"])["source"]["task"] == "ERD Sistem Perpustakaan"

    # deleting the task keeps the file in My File; removing an attachment deletes the file
    t2 = new_task(client, subject="basdat", title="Tugas 2")
    a2 = client.post(f"/api/tasks/{t2['id']}/files", files=[("files", ("x.pdf", PDF, "application/pdf"))]).json()["attachments"][0]
    assert client.delete(f"/api/tasks/{t2['id']}/files/{a2['id']}").json()["attachments"] == []
    assert all(x["id"] != a2["id"] for x in client.get("/api/files").json())
    client.delete(f"/api/tasks/{t['id']}")
    assert any(x["id"] == att[0]["id"] for x in client.get("/api/files").json())

    no_course = new_task(client, subject=None)
    assert client.post(f"/api/tasks/{no_course['id']}/files", files=[("files", ("a.pdf", PDF, "application/pdf"))]).status_code == 400


def test_reminders_and_notifications(client):
    rs = client.get("/api/settings/reminders").json()
    assert rs == {"offsets": [72, 24, 6], "dailyTime": "07:00", "inApp": True, "browser": False}
    saved = client.put("/api/settings/reminders", json={"offsets": [24, 2, 24], "dailyTime": "06:30", "inApp": True, "browser": True}).json()
    assert saved["offsets"] == [24, 2] and saved["dailyTime"] == "06:30"
    assert client.put("/api/settings/reminders", json={"offsets": [0]}).status_code == 422
    assert client.put("/api/settings/reminders", json={"dailyTime": "25:00"}).status_code == 422

    new_task(client, title="Soon", deadline=iso(timedelta(hours=10)))  # inside H-1 window
    new_task(client, title="Late", deadline=iso(timedelta(hours=-3)))
    new_task(client, title="Quiet", deadline=iso(timedelta(hours=10)), reminder=False)
    first = client.get("/api/notifications").json()
    msgs = [n["message"] for n in first]
    assert any(m.startswith("Soon: sisa") and "H-1" in m for m in msgs)
    assert any(m == "Late sudah lewat deadline." for m in msgs)
    assert not any(m.startswith("Quiet:") for m in msgs)
    assert len(client.get("/api/notifications").json()) == len(first)  # idempotent

    assert client.post("/api/notifications", json={"kind": "timer", "message": "Sesi fokus 25 menit selesai."}).status_code == 201
    assert client.post("/api/notifications", json={"kind": "late", "message": "x"}).status_code == 422
    one = client.get("/api/notifications").json()[0]
    assert client.post(f"/api/notifications/{one['id']}/read").status_code == 204
    assert next(n for n in client.get("/api/notifications").json() if n["id"] == one["id"])["read"] is True
    assert client.post("/api/notifications/999999/read").status_code == 404
    assert client.post("/api/notifications/read-all").status_code == 204
    all_n = client.get("/api/notifications").json()
    assert all(n["read"] for n in all_n)
    assert client.delete(f"/api/notifications/{all_n[0]['id']}").status_code == 204
    assert len(client.get("/api/notifications").json()) == len(all_n) - 1


def test_deadline_offset_is_normalised_to_utc(client):
    t = new_task(client, deadline="2026-12-01T09:00:00+07:00")
    assert t["deadline"].startswith("2026-12-01T02:00:00")


def test_optional_description(client):
    # tanpa deskripsi → string kosong
    assert new_task(client)["description"] == ""
    # baris baru dipertahankan, spasi di ujung & baris kosong berlebih dirapikan
    t = new_task(client, description="  Kerjakan bab 2  \r\n\r\n\r\n- pakai template dosen  ")
    assert t["description"] == "Kerjakan bab 2\n\n- pakai template dosen"
    body = {k: t[k] for k in ("title", "subject", "level", "deadline", "reminder", "subtasks")}
    assert client.put(f"/api/tasks/{t['id']}", json=body | {"description": ""}).json()["description"] == ""
    assert client.post("/api/tasks", json=body | {"description": "x" * 2001}).status_code == 422


def test_task_without_subtasks_can_be_marked_done(client):
    """"Tandai selesai": a tugas with no sub-tugas is done when the student says so."""
    body = {"title": "Baca bab 5", "subject": "fisika", "deadline": iso(timedelta(days=2))}
    t = client.post("/api/tasks", json=body).json()
    assert t["progress"] == 0 and t["doneAt"] is None
    done = client.put(f"/api/tasks/{t['id']}", json={**body, "done": True}).json()
    assert done["progress"] == 100 and done["doneAt"] is not None
    assert any("Baca bab 5 selesai" in n["message"] for n in client.get("/api/notifications").json())
    again = client.put(f"/api/tasks/{t['id']}", json={**body, "done": False}).json()
    assert again["progress"] == 0 and again["doneAt"] is None
    # with sub-tugas the checklist decides, the switch is ignored
    sub = client.put(f"/api/tasks/{t['id']}", json={**body, "done": True, "subtasks": [{"title": "Ringkas"}]}).json()
    assert sub["progress"] == 0 and sub["doneAt"] is None
