"""Default catalog for every new user, plus the demo data the front-end used to keep in state."""

import uuid
from datetime import timedelta

from sqlalchemy.orm import Session

from .academic import semester_label
from .config import settings
from .models import ClassSession, ClassType, Course, DocType, FileItem, User, utcnow

# key, short name, tone, full name, code, sks, lecturer, class — mirrors SUBJECTS + schedule COURSES
COURSES = [
    ("kalkulus", "Kalkulus", "cobalt", "Kalkulus 2", "CSGE601012", 3, "Dr. Hendra Wijaya", "Kelas B"),
    ("basdat", "Basis Data", "teal", "Basis Data", "CSGE602070", 4, "Dr. Rina Kusumawati", "Kelas A"),
    ("ddp", "DDP", "violet", "Dasar-Dasar Pemrograman 2", "CSGE601021", 4, "Bayu Prasetyo, M.Kom.", "Kelas C"),
    ("fisika", "Fisika Dasar", "amber", "Fisika Dasar 2", "SCFI601002", 3, "Prof. Lestari Anggraini", "Kelas A"),
    ("matdis", "Matdis", "indigo", "Matematika Diskret 2", "CSGE601011", 3, "Dimas Haryanto, Ph.D.", "Kelas B"),
    ("psikologi", "MPKT", "rose", "MPKT", "UIGE600003", 3, "Tim Dosen MPKT", "Kelas 12"),
    ("statistik", "Statistika", "sky", "Statistika & Probabilitas", "CSGE602013", 3, "Maya Puspitasari, M.Si.", "Kelas A"),
    ("english", "B. Inggris", "emerald", "Bahasa Inggris Akademik", "UIGE600010", 2, "Sarah Hutapea, M.A.", "Kelas 07"),
]
#: demo account only (its sample files use these)
DOC_TYPES = [("Materi", "sky"), ("Kuis", "amber"), ("Soal Ujian", "rose"), ("Catatan", "emerald"), ("Referensi", "violet")]
#: every real account starts with just these; the user adds the rest ("+ Tipe baru")
STARTER_DOC_TYPES = [("Materi", "sky"), ("Soal", "rose")]
CLASS_TYPES = ["Kuliah", "Praktikum", "Tutorial", "Asistensi"]


def _t(h: int, m: int = 0) -> int:
    return h * 60 + m


# subject, type, day, start, end, room, reminder, synced, note
SESSIONS = [
    ("kalkulus", "Kuliah", 0, _t(8), _t(9, 40), "Gd. A · R. 2.2301", 15, True, None),
    ("english", "Kuliah", 0, _t(13), _t(14, 40), "Gd. B · R. 3.1104", 15, True, None),
    ("ddp", "Kuliah", 1, _t(8), _t(9, 40), "Auditorium Fasilkom", 15, True, None),
    ("statistik", "Kuliah", 1, _t(10), _t(11, 40), "Gd. A · R. 2.2405", 10, True, None),
    ("ddp", "Praktikum", 1, _t(13), _t(15, 30), "Lab Komputer 1", 30, True, "Bawa laptop, Lab 09 dikumpulkan di akhir sesi."),
    ("matdis", "Kuliah", 2, _t(8), _t(9, 40), "Gd. A · R. 2.2302", 15, True, None),
    ("basdat", "Kuliah", 2, _t(10), _t(11, 40), "Gd. A · R. 2.2301", 15, True, None),
    ("psikologi", "Kuliah", 2, _t(13), _t(15, 30), "Gd. Pusat · R. MPKT 4", 30, True, None),
    ("fisika", "Kuliah", 3, _t(8), _t(9, 40), "Gd. MIPA · R. C101", 30, True, None),
    ("fisika", "Praktikum", 3, _t(13), _t(15), "Lab Fisika Dasar", 30, True, "Modul 5: Optika — jas lab wajib."),
    ("kalkulus", "Tutorial", 3, _t(15, 30), _t(16, 20), "Gd. A · R. 2.2201", 10, False, None),
    ("statistik", "Tutorial", 4, _t(8), _t(9, 40), "Gd. A · R. 2.2405", 10, True, None),
    ("basdat", "Asistensi", 4, _t(9), _t(10, 30), "Lab Komputer 2", 15, False, None),
    ("matdis", "Tutorial", 4, _t(13, 30), _t(14, 20), "Gd. A · R. 2.2302", 10, True, None),
]

# name, ext, subject, type, size_kb, pages, hours ago, source task
FILES = [
    ("UTS-BasDat-2025", "pdf", "basdat", "Soal Ujian", 1840, 6, 2, None),
    ("Materi-Normalisasi-3NF", "pdf", "basdat", "Materi", 3420, 24, 5, None),
    ("Lampiran-ERD-Perpustakaan", "pdf", "basdat", "Catatan", 612, 3, 26, "ERD Sistem Perpustakaan"),
    ("Kuis-2-Limit-Turunan", "docx", "kalkulus", "Kuis", 284, 4, 28, None),
    ("Slide-Integral-Tentu", "pptx", "kalkulus", "Materi", 5120, 32, 4 * 24, None),
    ("Catatan-OOP-Inheritance", "md", "ddp", "Catatan", 46, 2, 4 * 24 + 2, None),
    ("Lab08-Soal-BankAccount", "pdf", "ddp", "Soal Ujian", 402, 5, 5 * 24, "Lab 08 — OOP Bank Account"),
    ("Ref-Elmasri-Navathe-7e", "pdf", "basdat", "Referensi", 18240, 1280, 6 * 24, None),
    ("Laporan-Praktikum-4-Bandul", "docx", "fisika", "Catatan", 920, 9, 6 * 24 + 3, "Laporan Praktikum 4"),
    ("Rumus-Kinematika", "jpg", "fisika", "Catatan", 1310, 1, 7 * 24, None),
    ("UTS-Matdis-2024", "pdf", "matdis", "Soal Ujian", 760, 4, 9 * 24, None),
    ("Materi-Graf-dan-Pohon", "pdf", "matdis", "Materi", 2980, 41, 10 * 24, None),
    ("Kuis-Distribusi-Normal", "pdf", "statistik", "Kuis", 330, 3, 12 * 24, None),
    ("Dataset-Survei-Kelas", "xlsx", "statistik", "Referensi", 148, 1, 12 * 24 + 2, "Tugas Statistika Deskriptif"),
    ("Essay-Draft-Academic-Writing", "docx", "english", "Catatan", 88, 3, 14 * 24, "Essay Argumentative"),
    ("Materi-MPKT-Etika", "pdf", "psikologi", "Materi", 2210, 18, 16 * 24, None),
    ("Ref-Stewart-Calculus", "pdf", "kalkulus", "Referensi", 24800, 1368, 22 * 24, None),
]

# title, subject, level (0 Mudah/1 Sedang/2 Sulit), days from now, hour, subtasks, how many done — demo account only
TASKS = [
    ("Tugas 3 — Integral Parsial", "kalkulus", 1, 1, 23, ["Baca modul integral parsial", "Kerjakan soal 1–5", "Kerjakan soal 6–10", "Scan & kumpulkan"], 2),
    ("ERD Sistem Perpustakaan", "basdat", 2, 2, 17, ["Identifikasi entitas", "Tentukan relasi & kardinalitas", "Gambar ERD", "Review dengan asdos"], 1),
    ("Laporan Praktikum 4", "fisika", 1, 0, 21, ["Olah data bandul", "Tulis pembahasan"], 1),
    ("Lab 09 — Polymorphism", "ddp", 1, -1, 20, ["Baca soal", "Implementasi kelas", "Unit test", "Submit"], 1),
    ("Essay Argumentative", "english", 0, 6, 10, ["Pilih topik", "Outline", "Draft", "Revisi"], 1),
    ("Tugas Statistika Deskriptif", "statistik", 1, -2, 9, ["Hitung ukuran pemusatan", "Buat histogram"], 2),
    ("Kuis Graf & Pohon", "matdis", 0, -3, 9, ["Kerjakan kuis"], 1),
    ("Refleksi Etika MPKT", "psikologi", 0, 3, 23, ["Baca materi etika", "Tulis refleksi 500 kata"], 0),
]

DEMO_USER = {
    "username": "nadia.rahma",
    "name": "Nadia Rahma",
    "major": "Ilmu Komputer · 2025",
    "handle": "nadia",
    "bio": "Mahasiswa Ilmu Komputer. Lagi belajar atur waktu — satu sesi fokus per hari.",
    "angkatan": 2025,
}


def seed_user(db: Session, user: User, demo: bool | None = None) -> None:
    """
    New user setup.
    - Real account (demo=False): NO matkul (they come from the user's own Jadwal / "+ Matkul baru"), doc types
      Materi + Soal, the 4 jenis pertemuan.
    - Demo account (Nadia): sample matkul, all 5 doc types, sample jadwal + file.
    """
    demo = settings.seed_demo if demo is None else demo
    courses: dict[str, Course] = {}
    if demo:
        for i, (key, name, tone, full, code, sks, lect, klass) in enumerate(COURSES):
            c = Course(user_id=user.id, key=key, name=name, tone=tone, full_name=full, code=code, sks=sks, lecturer=lect, klass=klass, is_default=True, position=i)
            db.add(c)
            courses[key] = c
    for i, (name, tone) in enumerate(DOC_TYPES if demo else STARTER_DOC_TYPES):
        db.add(DocType(user_id=user.id, name=name, tone=tone, is_default=True, position=i))
    for i, name in enumerate(CLASS_TYPES):
        db.add(ClassType(user_id=user.id, name=name, is_default=True, position=i))
    db.flush()

    if demo:
        for subj, typ, day, start, end, room, rem, synced, note in SESSIONS:
            db.add(ClassSession(id=str(uuid.uuid4()), user_id=user.id, course_id=courses[subj].id, type=typ, day=day, start=start, end=end, room=room, reminder=rem, synced=synced, note=note))
        seed_demo_tasks(db, user, courses)
        now = utcnow()
        for name, ext, subj, typ, kb, pages, hours, task in FILES:
            db.add(
                FileItem(
                    id=str(uuid.uuid4()),
                    user_id=user.id,
                    course_id=courses[subj].id,
                    doc_type=typ,
                    name=name,
                    ext=ext,
                    size_kb=kb,
                    pages=pages,
                    semester=semester_label(user.angkatan),
                    source_kind="tugas" if task else "upload",
                    source_task=task,
                    created_at=now - timedelta(hours=hours),
                )
            )
    db.commit()


def seed_demo_tasks(db: Session, user: User, courses: dict[str, Course]) -> None:
    from datetime import UTC, datetime

    from .models import Subtask, Task

    today = datetime.now(UTC).astimezone().replace(second=0, microsecond=0)
    for title, subj, level, days, hour, subs, done in TASKS:
        deadline = (today + timedelta(days=days)).replace(hour=hour, minute=59 if hour == 23 else 0).astimezone(UTC)
        t = Task(id=str(uuid.uuid4()), user_id=user.id, course_id=courses[subj].id, title=title, level=level, deadline=deadline, reminder=True)
        t.subtasks = [Subtask(title=x, done=i < done, position=i) for i, x in enumerate(subs)]
        if done == len(subs):
            t.done_at = deadline - timedelta(hours=5)
        db.add(t)
