"""Labels a student organises everything with: mata kuliah (shared by My File, Jadwal, Tugas), tipe dokumen (My File)
and jenis pertemuan (Jadwal). Every row belongs to one user; custom ones must use one of the 8 palette tones."""

from django.conf import settings
from django.db import models
from django.utils import timezone

TONE_CHOICES = [(t, t.capitalize()) for t in ("cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose")]


class Course(models.Model):
    """Mata kuliah."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="courses")
    #: stable slug used by the front-end (e.g. "basdat", "c-sistem-operasi")
    key = models.CharField(max_length=64)
    name = models.CharField(max_length=64)
    tone = models.CharField(max_length=16, choices=TONE_CHOICES)
    full_name = models.CharField(max_length=120, null=True, blank=True)
    code = models.CharField(max_length=32, null=True, blank=True)
    sks = models.IntegerField(null=True, blank=True)
    lecturer = models.CharField(max_length=120, null=True, blank=True)
    klass = models.CharField("kelas", max_length=48, null=True, blank=True)
    #: ruang kuliah default; jadwal baru untuk matkul ini memakai ruang ini sebagai isian awal
    room = models.CharField("ruang", max_length=64, null=True, blank=True)
    is_default = models.BooleanField(default=False)
    position = models.IntegerField(default=0)
    created_at = models.DateTimeField(default=timezone.now)
    #: set when the student deleted this matkul while tugas or files still point at it: the row stays so those keep
    #: their link, but the matkul is hidden everywhere and they show as "Mata kuliah tidak diketahui"
    deleted_at = models.DateTimeField("dihapus pada", null=True, blank=True)

    class Meta:
        db_table = "courses"
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="uq_courses_user_key")]
        ordering = ["position", "id"]
        verbose_name = "mata kuliah"
        verbose_name_plural = "mata kuliah"

    def __str__(self) -> str:
        return self.full_name or self.name


class DocType(models.Model):
    """Tipe dokumen di My File (Materi, Soal, …, plus buatan user)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="doc_types")
    name = models.CharField(max_length=64)
    tone = models.CharField(max_length=16, choices=TONE_CHOICES)
    is_default = models.BooleanField(default=False)
    position = models.IntegerField(default=0)

    class Meta:
        db_table = "doc_types"
        constraints = [models.UniqueConstraint(fields=["user", "name"], name="uq_doc_types_user_name")]
        ordering = ["position", "id"]
        verbose_name = "tipe dokumen"
        verbose_name_plural = "tipe dokumen"

    def __str__(self) -> str:
        return self.name


class ClassType(models.Model):
    """Jenis pertemuan di Jadwal Kuliah (Kuliah, Praktikum, …, plus buatan user)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="class_types")
    name = models.CharField(max_length=64)
    is_default = models.BooleanField(default=False)
    position = models.IntegerField(default=0)

    class Meta:
        db_table = "class_types"
        constraints = [models.UniqueConstraint(fields=["user", "name"], name="uq_class_types_user_name")]
        ordering = ["position", "id"]
        verbose_name = "jenis pertemuan"
        verbose_name_plural = "jenis pertemuan"

    def __str__(self) -> str:
        return self.name
