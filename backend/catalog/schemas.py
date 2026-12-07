"""Mata kuliah, tipe dokumen, jenis pertemuan."""

from typing import Annotated

from pydantic import Field

from core.schemas import Label, Model, Tone, opt_text

Sks = Annotated[int | None, Field(ge=1, le=8)]


class CourseOut(Model):
    key: str
    name: str
    tone: str
    full_name: str | None = None
    code: str | None = None
    sks: int | None = None
    lecturer: str | None = None
    klass: str | None = None
    room: str | None = None
    is_default: bool = False


class CourseIn(Model):
    #: optional client-proposed slug (lets the UI select the new matkul immediately)
    key: Annotated[str | None, Field(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")] = None
    name: Label
    tone: Tone
    full_name: opt_text(120) = None
    code: opt_text(32) = None
    sks: Sks = None
    lecturer: opt_text(120) = None
    klass: opt_text(48) = None
    room: opt_text(64) = None


class CoursePatch(Model):
    name: Label | None = None
    tone: Tone | None = None
    full_name: opt_text(120) = None
    code: opt_text(32) = None
    sks: Sks = None
    lecturer: opt_text(120) = None
    klass: opt_text(48) = None
    room: opt_text(64) = None


class DocTypeOut(Model):
    name: str
    tone: str
    is_default: bool = False


class DocTypeIn(Model):
    name: Label
    tone: Tone


class ClassTypeOut(Model):
    name: str
    is_default: bool = False


class ClassTypeIn(Model):
    name: Label
