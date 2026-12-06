"""Catalogue rules shared by the API, the admin and other features."""

import re
import unicodedata

from django.db.models import Max, Model
from ninja.errors import HttpError

from accounts.models import User

from .models import ClassType, Course, DocType


def slugify_key(text: str) -> str:
    """"Sistem Operasi" → "sistem-operasi" (ASCII only, so it is safe in URLs and Drive folder keys)."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def unique_course_key(user: User, proposed: str | None, name: str) -> str:
    """The client's key when free, else "c-<slug of name>", suffixed until unused."""
    taken = set(Course.objects.filter(user=user).values_list("key", flat=True))
    key = proposed if proposed and proposed not in taken else f"c-{slugify_key(name) or 'matkul'}"
    while key in taken:
        key += "-2"
    return key


def name_taken(model: type[Model], user: User, name: str, exclude_id: int | None = None) -> bool:
    """Case-insensitive duplicate check ("basis data" = "Basis Data")."""
    qs = model.objects.filter(user=user, name__iexact=name)
    if exclude_id is not None:
        qs = qs.exclude(id=exclude_id)
    return qs.exists()


def next_position(model: type[Model], user: User) -> int:
    """New custom labels go after the defaults."""
    return (model.objects.filter(user=user).aggregate(m=Max("position"))["m"] or 0) + 1


def course_by_key(user: User, key: str) -> Course:
    course = Course.objects.filter(user=user, key=key).first()
    if course is None:
        raise HttpError(404, f"Mata kuliah “{key}” tidak ditemukan.")
    return course


def require_doc_type(user: User, name: str) -> None:
    if not DocType.objects.filter(user=user, name=name).exists():
        raise HttpError(404, f"Tipe dokumen “{name}” tidak ditemukan.")


def require_class_type(user: User, name: str) -> None:
    if not ClassType.objects.filter(user=user, name=name).exists():
        raise HttpError(404, f"Jenis pertemuan “{name}” tidak ditemukan.")


def course_usage(course: Course) -> int:
    """How many jadwal, files and tasks still point at this course."""
    return course.sessions.count() + course.files.count() + course.tasks.count()
