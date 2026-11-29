"""Shared dependencies: current user + lookups that 404 with Indonesian messages."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import Course, User
from .seed import DEMO_USER, seed_user

DB = Annotated[Session, Depends(get_db)]


def get_current_user(request: Request, db: DB) -> User:
    """
    User aktif dari cookie sesi (diisi setelah login SSO UI, lihat app/auth.py).
    Tanpa sesi: bila ALLOW_DEMO_USER=1 (default dev) dianggap akun demo “Nadia Rahma”, selain itu 401.
    """
    from .auth import SESSION_COOKIE, read_session_token  # import di sini agar tidak circular

    uid = read_session_token(request.cookies.get(SESSION_COOKIE))
    if uid is not None:
        user = db.get(User, uid)
        if user is not None:
            return user

    if not settings.allow_demo_user:
        raise HTTPException(401, "Belum login. Silakan masuk dengan SSO UI.")

    user = db.scalar(select(User).where(User.username == DEMO_USER["username"]))
    if user is None:
        user = User(**DEMO_USER)
        db.add(user)
        db.flush()
        seed_user(db, user)
    if user.handle is None:  # DB demo lama dibuat sebelum fitur profil ada
        user.handle, user.bio, user.angkatan = DEMO_USER["handle"], DEMO_USER["bio"], DEMO_USER["angkatan"]
        db.commit()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def course_by_key(db: Session, user: User, key: str) -> Course:
    course = db.scalar(select(Course).where(Course.user_id == user.id, Course.key == key))
    if course is None:
        raise HTTPException(404, f"Mata kuliah “{key}” tidak ditemukan.")
    return course
