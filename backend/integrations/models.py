"""Google Drive & Calendar connection of one user, and the Drive folders Trackademia created."""

from django.conf import settings
from django.db import models
from django.utils import timezone


class GoogleAccount(models.Model):
    """Koneksi Google satu user (Drive dan/atau Calendar). Token disimpan terenkripsi (lihat integrations/google/client.py)."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="google_account")
    email = models.CharField(max_length=200)
    #: scope yang sudah diizinkan user, dipisah spasi
    scopes = models.TextField(default="")
    access_token_enc = models.TextField()
    refresh_token_enc = models.TextField(null=True, blank=True)
    expires_at = models.DateTimeField()
    #: kalender sekunder "Trackademia — Jadwal Kuliah"
    calendar_id = models.CharField(max_length=200, null=True, blank=True)
    drive_synced_at = models.DateTimeField(null=True, blank=True)
    calendar_synced_at = models.DateTimeField(null=True, blank=True)
    connected_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "google_accounts"
        verbose_name = "akun Google"
        verbose_name_plural = "akun Google"

    def __str__(self) -> str:
        return f"{self.email} → {self.user}"

    def has_scope(self, scope: str) -> bool:
        return scope in self.scopes.split()


class DriveFolder(models.Model):
    """Folder Drive yang dibuat Trackademia: key "root", "sem:<semester>", atau "course:<semester>:<id>"."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="drive_folders")
    key = models.CharField(max_length=120)
    folder_id = models.CharField(max_length=128)

    class Meta:
        db_table = "drive_folders"
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="uq_drive_folders_user_key")]
        verbose_name = "folder Drive"
        verbose_name_plural = "folder Drive"

    def __str__(self) -> str:
        return self.key
