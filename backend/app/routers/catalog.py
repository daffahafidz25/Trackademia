"""Mata kuliah (shared), tipe dokumen (My File) and jenis pertemuan (Jadwal)."""

import re
import unicodedata

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, select

from ..deps import DB, CurrentUser, course_by_key
from ..models import ClassSession, ClassType, Course, DocType, FileItem, Task
from ..schemas import ClassTypeIn, ClassTypeOut, CourseIn, CourseOut, CoursePatch, DocTypeIn, DocTypeOut

router = APIRouter(prefix="/api", tags=["katalog"])


def _slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def _name_taken(db: DB, model, user_id: int, name: str, exclude_id: int | None = None) -> bool:
    q = select(model.id).where(model.user_id == user_id, func.lower(model.name) == name.lower())
    if exclude_id is not None:
        q = q.where(model.id != exclude_id)
    return db.scalar(q) is not None


# ───────────────────────────── mata kuliah ─────────────────────────────
@router.get("/courses", response_model=list[CourseOut])
def list_courses(db: DB, user: CurrentUser):
    return db.scalars(select(Course).where(Course.user_id == user.id).order_by(Course.position, Course.id)).all()


@router.post("/courses", response_model=CourseOut, status_code=201)
def create_course(body: CourseIn, db: DB, user: CurrentUser):
    if _name_taken(db, Course, user.id, body.name):
        raise HTTPException(409, f"Mata kuliah “{body.name}” sudah ada.")
    taken = set(db.scalars(select(Course.key).where(Course.user_id == user.id)))
    key = body.key if body.key and body.key not in taken else f"c-{_slug(body.name) or 'matkul'}"
    while key in taken:
        key += "-2"
    position = (db.scalar(select(func.max(Course.position)).where(Course.user_id == user.id)) or 0) + 1
    course = Course(user_id=user.id, key=key, position=position, **body.model_dump(exclude={"key"}))
    db.add(course)
    db.commit()
    return course


@router.patch("/courses/{key}", response_model=CourseOut)
def update_course(key: str, body: CoursePatch, db: DB, user: CurrentUser):
    course = course_by_key(db, user, key)
    data = body.model_dump(exclude_unset=True)
    if "name" in data and _name_taken(db, Course, user.id, data["name"], course.id):
        raise HTTPException(409, f"Mata kuliah “{data['name']}” sudah ada.")
    for k, v in data.items():
        setattr(course, k, v)
    db.commit()
    return course


@router.delete("/courses/{key}", status_code=204)
def delete_course(key: str, db: DB, user: CurrentUser):
    course = course_by_key(db, user, key)
    if course.is_default:
        raise HTTPException(400, "Mata kuliah bawaan tidak bisa dihapus.")
    used = db.scalar(select(func.count()).select_from(ClassSession).where(ClassSession.course_id == course.id))
    used += db.scalar(select(func.count()).select_from(FileItem).where(FileItem.course_id == course.id))
    used += db.scalar(select(func.count()).select_from(Task).where(Task.course_id == course.id))
    if used:
        raise HTTPException(409, "Mata kuliah masih dipakai jadwal, tugas, atau file.")
    db.delete(course)
    db.commit()
    return Response(status_code=204)


# ───────────────────────────── tipe dokumen ─────────────────────────────
@router.get("/doc-types", response_model=list[DocTypeOut])
def list_doc_types(db: DB, user: CurrentUser):
    return db.scalars(select(DocType).where(DocType.user_id == user.id).order_by(DocType.position, DocType.id)).all()


@router.post("/doc-types", response_model=DocTypeOut, status_code=201)
def create_doc_type(body: DocTypeIn, db: DB, user: CurrentUser):
    if _name_taken(db, DocType, user.id, body.name):
        raise HTTPException(409, f"Tipe dokumen “{body.name}” sudah ada.")
    position = (db.scalar(select(func.max(DocType.position)).where(DocType.user_id == user.id)) or 0) + 1
    item = DocType(user_id=user.id, name=body.name, tone=body.tone, position=position)
    db.add(item)
    db.commit()
    return item


@router.delete("/doc-types/{name}", status_code=204)
def delete_doc_type(name: str, db: DB, user: CurrentUser):
    item = db.scalar(select(DocType).where(DocType.user_id == user.id, DocType.name == name))
    if item is None:
        raise HTTPException(404, f"Tipe dokumen “{name}” tidak ditemukan.")
    if item.is_default:
        raise HTTPException(400, "Tipe dokumen bawaan tidak bisa dihapus.")
    if db.scalar(select(func.count()).select_from(FileItem).where(FileItem.user_id == user.id, FileItem.doc_type == name)):
        raise HTTPException(409, "Tipe dokumen masih dipakai file.")
    db.delete(item)
    db.commit()
    return Response(status_code=204)


# ───────────────────────────── jenis pertemuan ─────────────────────────────
@router.get("/class-types", response_model=list[ClassTypeOut])
def list_class_types(db: DB, user: CurrentUser):
    return db.scalars(select(ClassType).where(ClassType.user_id == user.id).order_by(ClassType.position, ClassType.id)).all()


@router.post("/class-types", response_model=ClassTypeOut, status_code=201)
def create_class_type(body: ClassTypeIn, db: DB, user: CurrentUser):
    if _name_taken(db, ClassType, user.id, body.name):
        raise HTTPException(409, f"Jenis pertemuan “{body.name}” sudah ada.")
    position = (db.scalar(select(func.max(ClassType.position)).where(ClassType.user_id == user.id)) or 0) + 1
    item = ClassType(user_id=user.id, name=body.name, position=position)
    db.add(item)
    db.commit()
    return item


@router.delete("/class-types/{name}", status_code=204)
def delete_class_type(name: str, db: DB, user: CurrentUser):
    item = db.scalar(select(ClassType).where(ClassType.user_id == user.id, ClassType.name == name))
    if item is None:
        raise HTTPException(404, f"Jenis pertemuan “{name}” tidak ditemukan.")
    if item.is_default:
        raise HTTPException(400, "Jenis pertemuan bawaan tidak bisa dihapus.")
    if db.scalar(select(func.count()).select_from(ClassSession).where(ClassSession.user_id == user.id, ClassSession.type == name)):
        raise HTTPException(409, "Jenis pertemuan masih dipakai jadwal.")
    db.delete(item)
    db.commit()
    return Response(status_code=204)
