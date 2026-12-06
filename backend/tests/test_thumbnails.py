"""Grid thumbnails: first page of a real PDF / image, 404 when there is nothing real to show."""
import io

import pypdfium2 as pdfium
from PIL import Image

from myfile import thumbnails


def make_pdf(pages=3, size=(595, 842)) -> bytes:
    pdf = pdfium.PdfDocument.new()
    for _ in range(pages):
        pdf.new_page(*size)
    out = io.BytesIO()
    pdf.save(out)
    pdf.close()
    return out.getvalue()


def make_png(w=1200, h=2400) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (w, h), (37, 99, 235)).save(out, "PNG")
    return out.getvalue()


def upload(client, name, data, mime):
    res = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", (name, data, mime))])
    assert res.status_code == 201
    return res.json()[0]


def test_render_pdf_first_page_keeps_a4_ratio():
    img = Image.open(io.BytesIO(thumbnails.render("pdf", make_pdf())))
    assert img.format == "WEBP" and img.width == thumbnails.WIDTH
    assert abs(img.height / img.width - 842 / 595) < 0.02


def test_render_image_is_shrunk_and_cropped():
    img = Image.open(io.BytesIO(thumbnails.render("jpg", make_png())))
    assert img.size == (thumbnails.WIDTH, thumbnails.MAX_HEIGHT)


def test_render_rejects_garbage_and_unknown_types():
    assert thumbnails.render("pdf", b"not a pdf") is None
    assert thumbnails.render("jpg", b"not an image") is None
    assert thumbnails.render("docx", b"PK...") is None  # office files need the Drive copy


def test_exact_pdf_page_count_on_upload(client):
    assert upload(client, "tiga.pdf", make_pdf(3), "application/pdf")["pages"] == 3


def test_thumbnail_endpoint(client):
    f = upload(client, "Modul.pdf", make_pdf(), "application/pdf")
    res = client.get(f"/api/files/{f['id']}/thumbnail")
    assert res.status_code == 200 and res.headers["content-type"] == "image/webp"
    assert "max-age" in res.headers["cache-control"]
    assert Image.open(io.BytesIO(res.content)).width == thumbnails.WIDTH

    img = upload(client, "papan.png", make_png(), "image/png")
    assert client.get(f"/api/files/{img['id']}/thumbnail").status_code == 200


def test_thumbnail_missing_cases(client):
    note = upload(client, "catatan.txt", b"# Indexing", "text/plain")
    assert client.get(f"/api/files/{note['id']}/thumbnail").status_code == 404
    demo = next(f for f in client.get("/api/files").json() if not f["hasContent"])  # seeded demo row, no bytes
    assert client.get(f"/api/files/{demo['id']}/thumbnail").status_code == 404
    assert client.get("/api/files/nope/thumbnail").status_code == 404
