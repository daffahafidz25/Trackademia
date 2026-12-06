"""Trackademia API — jalankan: `uvicorn app.main:app --reload` (lihat README)."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import auth
from .config import settings
from .db import Base, engine, ensure_columns
from .deps import CurrentUser
from .routers import catalog, dashboard, files, google, profile, schedule, tasks, productivity
from .schemas import UserOut


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(engine)
    ensure_columns(engine)
    if settings.file_storage == "disk":
        settings.upload_dir.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="Trackademia API",
    version="0.1.0",
    description="Backend Trackademia: mata kuliah, My File (upload & tagging), dan Jadwal Kuliah. Login lewat SSO UI (CAS).",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    # CORS_ORIGINS (comma-separated) plus FRONTEND_URL, so the deployed site is always allowed
    allow_origins=list(dict.fromkeys([*settings.cors_origins, settings.frontend_url])),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # the web app reads the file name of .ics / .csv downloads
    expose_headers=["Content-Disposition"],
)

app.include_router(auth.router)
app.include_router(catalog.router)
app.include_router(files.router)
app.include_router(schedule.router)
app.include_router(profile.router)
app.include_router(google.router)
app.include_router(tasks.router)
app.include_router(dashboard.router)
app.include_router(productivity.router)


@app.get("/api/health", tags=["sistem"])
def health():
    # maxUploadMb lets the web app refuse oversized files before sending them
    return {"status": "ok", "maxUploadMb": settings.max_upload_mb}


@app.get("/api/me", response_model=UserOut, tags=["sistem"])
def me(user: CurrentUser):
    return user
