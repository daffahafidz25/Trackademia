"""Shared dependencies: current user + lookups that 404 with Indonesian messages."""

from typing import Annotated

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Course, User
from .seed import DEMO_USER, seed_user

DB = Annotated[Session, Depends(get_db)]


def get_current_user(db: DB) -> User:
    """
    Belum ada SSO UI (bagian Dewa): semua request dianggap sebagai akun demo "Nadia Rahma".
    Saat SSO siap, ganti fungsi ini untuk membaca sesi/token dan mencari (atau membuat) user berdasarkan username SSO —
    `seed_user` tetap dipakai untuk memberi katalog default ke user baru.
    """
    user = db.scalar(select(User).where(User.username == DEMO_USER["username"]))
    if user is None:
        user = User(**DEMO_USER)
        db.add(user)
        db.flush()
        seed_user(db, user)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def course_by_key(db: Session, user: User, key: str) -> Course:
    course = db.scalar(select(Course).where(Course.user_id == user.id, Course.key == key))
    if course is None:
        raise HTTPException(404, f"Mata kuliah “{key}” tidak ditemukan.")
    return course
