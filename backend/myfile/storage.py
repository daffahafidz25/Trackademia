"""Where uploaded file bytes live.

- **disk** (local development): `UPLOAD_DIR/<user>/<semester>/<matkul>/<id>_<name>`; `FileItem.storage_path` = that path.
- **db** (serverless hosting such as Vercel, which has no permanent disk): table `file_blobs`;
  `FileItem.storage_path` = `"db:<file id>"`.

Everything else (My File, task attachments, preview/download, thumbnails, Google Drive copy) goes through this
module, so both modes behave the same.
"""

from pathlib import Path

from django.conf import settings

from .models import FileBlob, FileItem

DB_PREFIX = "db:"


def in_db(item: FileItem) -> bool:
    return bool(item.storage_path) and item.storage_path.startswith(DB_PREFIX)


def save(item: FileItem, data: bytes, disk_path: Path) -> str:
    """Store the bytes of `item` (already saved) and return the value for `storage_path`."""
    if settings.FILE_STORAGE == "db":
        FileBlob.objects.create(file=item, data=data)
        return DB_PREFIX + item.id
    disk_path.parent.mkdir(parents=True, exist_ok=True)
    disk_path.write_bytes(data)
    return str(disk_path)


def read(item: FileItem) -> bytes | None:
    """The stored bytes, or None for demo rows / missing files."""
    if not item.storage_path:
        return None
    if in_db(item):
        blob = FileBlob.objects.filter(file_id=item.id).first()
        return bytes(blob.data) if blob else None  # Postgres hands back a memoryview
    path = Path(item.storage_path)
    return path.read_bytes() if path.exists() else None


def has_bytes(item: FileItem) -> bool:
    if not item.storage_path:
        return False
    if in_db(item):
        return FileBlob.objects.filter(file_id=item.id).exists()
    return Path(item.storage_path).exists()


def remove(item: FileItem) -> None:
    """Forget the bytes (the FileItem row itself is deleted by the caller; its blob row cascades)."""
    if item.storage_path and not in_db(item):
        Path(item.storage_path).unlink(missing_ok=True)


def discard_disk(paths: list[str]) -> None:
    """Undo disk writes after a failed upload (db mode rolls back with the transaction)."""
    for p in paths:
        if not p.startswith(DB_PREFIX):
            Path(p).unlink(missing_ok=True)


def size_on_disk() -> int:
    """Bytes currently in UPLOAD_DIR (used by the `storage_report` command)."""
    root = Path(settings.UPLOAD_DIR)
    return sum(p.stat().st_size for p in root.rglob("*") if p.is_file()) if root.exists() else 0
