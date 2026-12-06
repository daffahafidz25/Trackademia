"""Upload checks: allowed formats, and that the bytes really are what the extension claims.

The extension alone is easy to fake (e.g. `virus.exe` renamed to `tugas.pdf`). Every format Trackademia accepts has a
recognisable signature ("magic bytes") at the start of the file, so a mismatch is refused before anything is stored.
"""

from pathlib import Path

from ninja.errors import HttpError

#: extensions mapped onto the 6 kinds the UI knows
EXT_ALIASES = {"jpeg": "jpg", "png": "jpg", "doc": "docx", "ppt": "pptx", "xls": "xlsx", "csv": "xlsx", "txt": "md"}
ALLOWED = {"pdf", "docx", "pptx", "md", "jpg", "xlsx"}
#: Microsoft Office before 2007 (.doc/.xls/.ppt) — OLE2 compound file
OLE2 = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
#: Office 2007+ (.docx/.xlsx/.pptx) — a ZIP archive
ZIP = b"PK\x03\x04"

SIGNATURES: dict[str, tuple[bytes, ...]] = {
    "pdf": (b"%PDF",),
    "jpg": (b"\xff\xd8\xff",),
    "jpeg": (b"\xff\xd8\xff",),
    "png": (b"\x89PNG\r\n\x1a\n",),
    "docx": (ZIP,),
    "pptx": (ZIP,),
    "xlsx": (ZIP,),
    "doc": (OLE2,),
    "ppt": (OLE2,),
    "xls": (OLE2,),
}
#: plain-text formats: any UTF-8 text without NUL bytes
TEXT = {"md", "txt", "csv"}

LABEL = {"pdf": "PDF", "jpg": "JPG", "jpeg": "JPG", "png": "PNG", "docx": "Word", "doc": "Word", "pptx": "PowerPoint", "ppt": "PowerPoint", "xlsx": "Excel", "xls": "Excel"}


def raw_ext(filename: str) -> str:
    return Path(filename).suffix.lower().lstrip(".")


def ext_of(filename: str) -> str:
    """The UI kind of a file name (".jpeg" → "jpg"), or 415 for formats Trackademia does not store."""
    raw = raw_ext(filename)
    ext = EXT_ALIASES.get(raw, raw)
    if ext not in ALLOWED:
        raise HttpError(415, f"Format “.{raw or '?'}” belum didukung. Pakai PDF, DOCX, PPTX, gambar, catatan, atau spreadsheet.")
    return ext


def looks_like(raw: str, data: bytes) -> bool:
    """Do the first bytes match the format the extension claims?"""
    if raw in TEXT:
        if b"\x00" in data[:4096]:
            return False
        try:
            data[:4096].decode("utf-8")
        except UnicodeDecodeError as e:
            return e.start >= 4090  # a multi-byte character cut by the 4 KB window is still text
        return True
    sigs = SIGNATURES.get(raw)
    return sigs is None or any(data.startswith(s) for s in sigs)


def check_content(filename: str, data: bytes) -> None:
    """415 when the file is empty or its bytes do not match its extension."""
    if not data:
        raise HttpError(415, f"“{filename}” kosong.")
    raw = raw_ext(filename)
    if not looks_like(raw, data):
        kind = LABEL.get(raw, "teks" if raw in TEXT else raw.upper())
        raise HttpError(415, f"Isi “{filename}” bukan file {kind} yang valid. Pastikan file tidak rusak dan ekstensinya benar.")
