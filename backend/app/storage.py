"""Where uploaded file bytes live.

- **disk** (local development): `UPLOAD_DIR/<user>/<semester>/<matkul>/<id>_<name>`; `FileItem.storage_path` = that path.
- **db** (serverless hosting such as Vercel, which has no permanent disk): table `file_blobs`;
  `FileItem.storage_path` = `"db:<file id>"`.

Everything else (My File, task attachments, preview/download, Google Drive copy) goes through this module, so both
modes behave the same.
"""

from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import Session

from .config import settings
from .models import FileBlob, FileItem

DB_PREFIX = "db:"


def save(db: Session, item: FileItem, data: bytes, disk_path: Path) -> str:
    """Store the bytes of `item` (already added & flushed) and return the value for `storage_path`."""
    if settings.file_storage == "db":
        db.add(FileBlob(file_id=item.id, data=data))
        return DB_PREFIX + item.id
    disk_path.parent.mkdir(parents=True, exist_ok=True)
    disk_path.write_bytes(data)
    return str(disk_path)


def read(db: Session, item: FileItem) -> bytes | None:
    """The stored bytes, or None for demo rows / missing files."""
    if not item.storage_path:
        return None
    if item.storage_path.startswith(DB_PREFIX):
        blob = db.get(FileBlob, item.id)
        return blob.data if blob else None
    path = Path(item.storage_path)
    return path.read_bytes() if path.exists() else None


def has_bytes(db: Session, item: FileItem) -> bool:
    if not item.storage_path:
        return False
    if item.storage_path.startswith(DB_PREFIX):
        return db.get(FileBlob, item.id) is not None
    return Path(item.storage_path).exists()


def remove(db: Session, item: FileItem) -> None:
    """Forget the bytes (the FileItem row itself is deleted by the caller)."""
    if not item.storage_path:
        return
    if item.storage_path.startswith(DB_PREFIX):
        db.execute(delete(FileBlob).where(FileBlob.file_id == item.id))
    else:
        Path(item.storage_path).unlink(missing_ok=True)


def discard_disk(paths: list[str]) -> None:
    """Undo disk writes after a failed upload (db mode rolls back with the transaction)."""
    for p in paths:
        if not p.startswith(DB_PREFIX):
            Path(p).unlink(missing_ok=True)
