"""/api/courses, /api/doc-types, /api/class-types."""

from django.http import HttpRequest
from ninja import Router
from ninja.errors import HttpError

from core.auth import me
from myfile.models import FileItem
from schedule.models import ClassSession

from .models import ClassType, Course, DocType
from .schemas import ClassTypeIn, ClassTypeOut, CourseIn, CourseOut, CoursePatch, DocTypeIn, DocTypeOut
from .services import active_courses, course_by_key, delete_course, name_taken, next_position, unique_course_key

router = Router(tags=["katalog"], by_alias=True)


# ───────────────────────────── mata kuliah ─────────────────────────────
@router.get("/courses", response=list[CourseOut])
def list_courses(request: HttpRequest):
    return list(active_courses(me(request)))


@router.post("/courses", response={201: CourseOut})
def create_course(request: HttpRequest, body: CourseIn):
    user = me(request)
    if name_taken(Course, user, body.name):
        raise HttpError(409, f"Mata kuliah “{body.name}” sudah ada.")
    course = Course.objects.create(
        user=user,
        key=unique_course_key(user, body.key, body.name),
        position=next_position(Course, user),
        **body.model_dump(exclude={"key"}),
    )
    return 201, course


@router.patch("/courses/{key}", response=CourseOut)
def update_course(request: HttpRequest, key: str, body: CoursePatch):
    user = me(request)
    course = course_by_key(user, key)
    data = body.model_dump(exclude_unset=True)
    if "name" in data and name_taken(Course, user, data["name"], course.id):
        raise HttpError(409, f"Mata kuliah “{data['name']}” sudah ada.")
    for k, v in data.items():
        setattr(course, k, v)
    course.save()
    return course


@router.delete("/courses", response={204: None})
def delete_all_courses(request: HttpRequest):
    """Hapus semua mata kuliah. Jadwal kuliahnya ikut terhapus; tugas & file tetap ada (matkul tidak diketahui)."""
    for course in active_courses(me(request)):
        delete_course(course)
    return 204, None


@router.delete("/courses/{key}", response={204: None})
def remove_course(request: HttpRequest, key: str):
    """Hapus satu mata kuliah. Jadwal kuliahnya ikut terhapus; tugas & file tetap ada (matkul tidak diketahui)."""
    course = course_by_key(me(request), key)
    if course.deleted_at is None:
        delete_course(course)
    return 204, None


# ───────────────────────────── tipe dokumen ─────────────────────────────
@router.get("/doc-types", response=list[DocTypeOut])
def list_doc_types(request: HttpRequest):
    return list(DocType.objects.filter(user=me(request)))


@router.post("/doc-types", response={201: DocTypeOut})
def create_doc_type(request: HttpRequest, body: DocTypeIn):
    user = me(request)
    if name_taken(DocType, user, body.name):
        raise HttpError(409, f"Tipe dokumen “{body.name}” sudah ada.")
    return 201, DocType.objects.create(user=user, name=body.name, tone=body.tone, position=next_position(DocType, user))


@router.delete("/doc-types/{name}", response={204: None})
def delete_doc_type(request: HttpRequest, name: str):
    user = me(request)
    item = DocType.objects.filter(user=user, name=name).first()
    if item is None:
        raise HttpError(404, f"Tipe dokumen “{name}” tidak ditemukan.")
    if item.is_default:
        raise HttpError(400, "Tipe dokumen bawaan tidak bisa dihapus.")
    if FileItem.objects.filter(user=user, doc_type=name).exists():
        raise HttpError(409, "Tipe dokumen masih dipakai file.")
    item.delete()
    return 204, None


# ───────────────────────────── jenis pertemuan ─────────────────────────────
@router.get("/class-types", response=list[ClassTypeOut])
def list_class_types(request: HttpRequest):
    return list(ClassType.objects.filter(user=me(request)))


@router.post("/class-types", response={201: ClassTypeOut})
def create_class_type(request: HttpRequest, body: ClassTypeIn):
    user = me(request)
    if name_taken(ClassType, user, body.name):
        raise HttpError(409, f"Jenis pertemuan “{body.name}” sudah ada.")
    return 201, ClassType.objects.create(user=user, name=body.name, position=next_position(ClassType, user))


@router.delete("/class-types/{name}", response={204: None})
def delete_class_type(request: HttpRequest, name: str):
    user = me(request)
    item = ClassType.objects.filter(user=user, name=name).first()
    if item is None:
        raise HttpError(404, f"Jenis pertemuan “{name}” tidak ditemukan.")
    if item.is_default:
        raise HttpError(400, "Jenis pertemuan bawaan tidak bisa dihapus.")
    if ClassSession.objects.filter(user=user, type=name).exists():
        raise HttpError(409, "Jenis pertemuan masih dipakai jadwal.")
    item.delete()
    return 204, None
