"""Profil user: setup pertama setelah login SSO UI + ubah profil."""

from fastapi import APIRouter, HTTPException
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..deps import DB, CurrentUser
from ..models import User
from ..schemas import Handle, HandleCheck, ProfileIn, UserOut

router = APIRouter(prefix="/api/profile", tags=["profil"])

_handle_adapter = TypeAdapter(Handle)


def _taken(db: DB, handle: str, exclude_id: int) -> bool:
    return db.scalar(select(User.id).where(User.handle == handle, User.id != exclude_id)) is not None


@router.get("", response_model=UserOut)
def get_profile(user: CurrentUser):
    return user


@router.get("/handle-available", response_model=HandleCheck)
def handle_available(handle: str, db: DB, user: CurrentUser):
    """Cek username untuk umpan balik langsung di form (aturan format sama dengan saat simpan)."""
    try:
        clean = _handle_adapter.validate_python(handle)
    except ValidationError as e:
        msg = e.errors()[0]["msg"].replace("Value error, ", "")
        return HandleCheck(handle=handle, available=False, reason=msg)
    if _taken(db, clean, user.id):
        return HandleCheck(handle=clean, available=False, reason=f"@{clean} sudah dipakai.")
    return HandleCheck(handle=clean, available=True)


@router.put("", response_model=UserOut)
def save_profile(body: ProfileIn, db: DB, user: CurrentUser):
    """Simpan profil (dipakai untuk setup pertama maupun edit). Username SSO tidak berubah."""
    if _taken(db, body.handle, user.id):
        raise HTTPException(409, f"Username @{body.handle} sudah dipakai. Coba yang lain.")
    user.name = body.name
    user.handle = body.handle
    user.bio = body.bio
    user.major = body.major or ""
    user.angkatan = body.angkatan
    try:
        db.commit()
    except IntegrityError:  # dua orang rebutan username yang sama di waktu bersamaan
        db.rollback()
        raise HTTPException(409, f"Username @{body.handle} sudah dipakai. Coba yang lain.")
    return user
