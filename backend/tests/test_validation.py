"""Uploads are checked by content, not only by name: a renamed .exe or a broken file never gets stored."""

import pytest

from myfile.validation import check_content, ext_of, looks_like

PDF = b"%PDF-1.7\n..."
PNG = b"\x89PNG\r\n\x1a\n...."
JPG = b"\xff\xd8\xff\xe0...."
ZIP = b"PK\x03\x04...."
OLE = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1..."


@pytest.mark.parametrize(("name", "kind"), [("a.PDF", "pdf"), ("b.jpeg", "jpg"), ("c.png", "jpg"), ("d.doc", "docx"), ("e.csv", "xlsx"), ("f.txt", "md")])
def test_extension_kinds(name, kind):
    assert ext_of(name) == kind


@pytest.mark.parametrize("name", ["virus.exe", "skrip.js", "tanpa-ekstensi", "arsip.zip"])
def test_unsupported_extensions(name):
    with pytest.raises(Exception) as e:
        ext_of(name)
    assert e.value.status_code == 415


@pytest.mark.parametrize(("raw", "data"), [("pdf", PDF), ("png", PNG), ("jpg", JPG), ("jpeg", JPG), ("docx", ZIP), ("pptx", ZIP), ("xlsx", ZIP), ("doc", OLE), ("xls", OLE), ("md", "# Catatan ✓".encode()), ("csv", b"a,b\n1,2")])
def test_real_files_pass(raw, data):
    assert looks_like(raw, data)


@pytest.mark.parametrize(("raw", "data"), [("pdf", b"MZ\x90\x00"), ("png", JPG), ("docx", PDF), ("jpg", b"GIF89a"), ("md", b"\x00\x01binary"), ("txt", b"\xff\xfe\xfa")])
def test_fakes_fail(raw, data):
    assert not looks_like(raw, data)


def test_text_cut_inside_a_multibyte_character_is_still_text():
    data = b"a" * 4095 + "é".encode()  # the 4 KB window ends in the middle of "é"
    assert looks_like("md", data)


def test_empty_file_refused():
    with pytest.raises(Exception) as e:
        check_content("kosong.pdf", b"")
    assert e.value.status_code == 415


def test_upload_endpoint_refuses_disguised_and_empty_files(client):
    r = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("tugas.pdf", b"MZ\x90\x00 bukan pdf", "application/pdf"))])
    assert r.status_code == 415 and "bukan file PDF" in r.json()["detail"]
    r = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("kosong.txt", b"", "text/plain"))])
    assert r.status_code == 415 and "kosong" in r.json()["detail"]
    # a bad file in a batch stores nothing at all
    before = len(client.get("/api/files").json())
    batch = [("files", ("ok.pdf", PDF, "application/pdf")), ("files", ("palsu.docx", PDF, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))]
    assert client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=batch).status_code == 415
    assert len(client.get("/api/files").json()) == before


def test_errors_use_the_detail_shape(client):
    """The front-end reads `detail` (string) and `detail[0].msg` (validation) — same as the old FastAPI backend."""
    assert isinstance(client.post("/api/courses", json={"name": "sistem", "tone": "pink"}).json()["detail"], list)
    assert isinstance(client.delete("/api/courses/tidak-ada").json()["detail"], str)
