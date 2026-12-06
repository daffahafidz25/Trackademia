"""Focus Timer history (feeds Focus Analytics and Semester Wrapped)."""

from django.conf import settings
from django.db import models


class FocusSession(models.Model):
    """Completed focus session, idempotent per user and client session UUID."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="focus_sessions")
    #: UUID made by the browser, so a retried request never counts twice
    session_key = models.CharField(max_length=36)
    task = models.ForeignKey("tasks.Task", on_delete=models.SET_NULL, null=True, blank=True, related_name="focus_sessions")
    #: copied at save time so history survives renaming/deleting the task
    task_title = models.CharField("tugas", max_length=200, null=True, blank=True)
    course_name = models.CharField("mata kuliah", max_length=120, null=True, blank=True)
    ended_at = models.DateTimeField("selesai", db_index=True)
    duration_seconds = models.IntegerField("durasi (detik)")

    class Meta:
        db_table = "focus_sessions"
        constraints = [models.UniqueConstraint(fields=["user", "session_key"], name="uq_focus_sessions_user_key")]
        ordering = ["ended_at"]
        verbose_name = "sesi fokus"
        verbose_name_plural = "sesi fokus"

    def __str__(self) -> str:
        return f"{self.duration_seconds // 60} menit — {self.task_title or 'Fokus bebas'}"

    @property
    def minutes(self) -> float:
        return self.duration_seconds / 60
