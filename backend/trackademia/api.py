"""The Trackademia REST API (Django Ninja) — every feature app contributes one router under /api.

Interactive docs: /api/docs (Swagger UI) and /api/openapi.json.
"""

from django.conf import settings
from django.http import HttpRequest
from ninja import NinjaAPI, Router

from accounts.api import auth_router, profile_router
from accounts.schemas import UserOut
from catalog.api import router as catalog_router
from core.auth import ApiAuth, me
from focus.api import router as focus_router
from integrations.api import router as google_router
from myfile.api import router as files_router
from schedule.api import router as schedule_router
from tasks.api import router as tasks_router

api = NinjaAPI(
    title="Trackademia API",
    version="2.0.0",
    description="Backend Trackademia (Django): mata kuliah, My File, Jadwal Kuliah, Tugas, Focus Timer, Semester Wrapped, Google Drive & Calendar. Login lewat SSO UI (CAS).",
    auth=ApiAuth(),
    urls_namespace="api",
    docs_url="/docs",
)

system = Router(tags=["sistem"], by_alias=True)


@system.get("/health", auth=None)
def health(request: HttpRequest):
    # maxUploadMb lets the web app refuse oversized files before sending them
    return {"status": "ok", "maxUploadMb": settings.MAX_UPLOAD_MB}


@system.get("/me", response=UserOut)
def current_user(request: HttpRequest):
    return me(request)


api.add_router("", system)
api.add_router("/auth", auth_router)
api.add_router("/profile", profile_router)
api.add_router("", catalog_router)
api.add_router("/files", files_router)
api.add_router("/sessions", schedule_router)
api.add_router("", tasks_router)
api.add_router("", focus_router)
api.add_router("/google", google_router)
