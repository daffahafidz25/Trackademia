"""My File: documents (uploaded or attached to a task) and, when FILE_STORAGE=db, their bytes."""

from django.conf import settings
from django.db import models
from django.utils import timezone

SOURCE_CHOICES = [("upload", "Upload"), ("tugas", "Lampiran tugas")]
DRIVE_CHOICES = [("synced", "Tersalin"), ("error", "Gagal")]


class FileItem(models.Model):
    """Dokumen di My File. `storage_path` is empty for demo rows that have no real bytes."""

    id = models.CharField(primary_key=True, max_length=36)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="files")
    course = models.ForeignKey("catalog.Course", on_delete=models.PROTECT, related_name="files", verbose_name="mata kuliah")
    #: name of a DocType of the same user (kept as text, like the front-end does)
    doc_type = models.CharField("tipe", max_length=64)
    name = models.CharField(max_length=200)
    ext = models.CharField("format", max_length=8)
    size_kb = models.IntegerField("ukuran (KB)")
    pages = models.IntegerField(default=1)
    semester = models.CharField(max_length=48)
    source_kind = models.CharField("sumber", max_length=16, default="upload", choices=SOURCE_CHOICES)
    source_task = models.CharField("dari tugas", max_length=200, null=True, blank=True)
    #: disk path, or "db:<id>" when the bytes live in FileBlob; empty for demo rows
    storage_path = models.TextField(null=True, blank=True)
    mime = models.CharField(max_length=120, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    # ── salinan di Google Drive (kosong bila Drive belum terhubung) ──
    drive_file_id = models.CharField(max_length=128, null=True, blank=True)
    drive_link = models.TextField(null=True, blank=True)
    drive_status = models.CharField("status Drive", max_length=16, null=True, blank=True, choices=DRIVE_CHOICES)
    #: lampiran dari tugas ini (None = upload biasa / tugas sudah dihapus)
    task = models.ForeignKey("tasks.Task", on_delete=models.SET_NULL, null=True, blank=True, related_name="attachments")

    class Meta:
        db_table = "files"
        ordering = ["-created_at"]
        verbose_name = "file"
        verbose_name_plural = "file"

    def __str__(self) -> str:
        return f"{self.name}.{self.ext}"

    @property
    def filename(self) -> str:
        return f"{self.name}.{self.ext}"

    @property
    def has_content(self) -> bool:
        return bool(self.storage_path)


class FileBlob(models.Model):
    """Isi file upload saat FILE_STORAGE=db (hosting tanpa disk permanen, mis. Vercel). Satu baris per file."""

    file = models.OneToOneField(FileItem, on_delete=models.CASCADE, primary_key=True, related_name="blob")
    data = models.BinaryField()

    class Meta:
        db_table = "file_blobs"
        verbose_name = "isi file"
        verbose_name_plural = "isi file"

    def __str__(self) -> str:
        return f"Isi {self.file_id}"
