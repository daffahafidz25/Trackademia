"""Thumbnails for My File's grid view: a small WebP of the file's first page.

- PDF   → page 1 rendered with pdfium (pypdfium2)
- image → shrunk with Pillow
- docx / pptx / xlsx → Google Drive's own thumbnail, when a copy is in Drive (Python has no faithful Office renderer)

Anything else returns None and the front-end keeps its illustrated paper.
"""

import io
import logging
import re

from integrations.google.client import GoogleClient, GoogleError

WIDTH = 360  # px — the grid card is ~170 css px wide, so this stays sharp on 2x screens
MAX_HEIGHT = 540  # only the top of a very tall image matters
DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"
log = logging.getLogger(__name__)

# Imported lazily: if the native libraries are missing on a host, only thumbnails stop working — never the whole API.
try:
    import pypdfium2 as pdfium
    from PIL import Image, ImageOps
except ImportError as e:  # pragma: no cover - depends on the host
    pdfium = Image = ImageOps = None  # type: ignore[assignment]
    log.warning("Thumbnail nonaktif: %s", e)

AVAILABLE = pdfium is not None


def _webp(img) -> bytes:
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    if img.width > WIDTH:
        img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.Resampling.LANCZOS)
    if img.height > MAX_HEIGHT:
        img = img.crop((0, 0, img.width, MAX_HEIGHT))
    out = io.BytesIO()
    img.save(out, "WEBP", quality=80, method=4)
    return out.getvalue()


def pdf_first_page(data: bytes) -> bytes | None:
    if not AVAILABLE:
        return None
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError:
        return None
    try:
        if len(pdf) == 0:
            return None
        page = pdf[0]
        scale = WIDTH / page.get_width()  # PDF units are 1/72 inch
        img = page.render(scale=scale, may_draw_forms=True).to_pil()
        page.close()
        return _webp(img)
    finally:
        pdf.close()


def pdf_page_count(data: bytes) -> int | None:
    if not AVAILABLE:
        return None
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError:
        return None
    try:
        return len(pdf)
    finally:
        pdf.close()


def image(data: bytes) -> bytes | None:
    if not AVAILABLE:
        return None
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            return _webp(img)
    except (OSError, Image.DecompressionBombError):
        return None


def from_drive(g: GoogleClient, drive_file_id: str) -> bytes | None:
    """Drive makes thumbnails for Office files it stores; ask for a bigger one than its default 220 px."""
    try:
        meta = g.request("GET", f"{DRIVE_FILES_URL}/{drive_file_id}", params={"fields": "thumbnailLink"})
        link = meta.json().get("thumbnailLink") if meta.status_code == 200 else None
        if not link:
            return None
        res = g.request("GET", re.sub(r"=s\d+$", f"=w{WIDTH}", link))
        return image(res.content) if res.status_code == 200 else None
    except GoogleError:
        return None


def render(ext: str, data: bytes) -> bytes | None:
    """Thumbnail from the stored bytes alone (no Google)."""
    if ext == "pdf":
        return pdf_first_page(data)
    if ext == "jpg":
        return image(data)
    return None
