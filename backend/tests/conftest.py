"""Shared fixtures.

`client` is an httpx client wired straight into Django's WSGI app (no network), so the tests read like requests a
browser makes: JSON bodies, multipart uploads, cookies kept between calls. Every test gets a fresh database
(pytest-django rolls back) and its own upload folder; the demo account is seeded on the first request.
"""

import httpx
import pytest
from django.core.handlers.wsgi import WSGIHandler
from django.core.signals import request_finished, request_started
from django.db import close_old_connections


@pytest.fixture
def app_settings(settings, tmp_path):
    settings.UPLOAD_DIR = tmp_path / "uploads"
    settings.FILE_STORAGE = "disk"
    settings.ALLOW_DEMO_USER = True
    settings.GOOGLE_CLIENT_ID = ""
    settings.GOOGLE_CLIENT_SECRET = ""
    settings.MAX_UPLOAD_MB = 25
    return settings


@pytest.fixture
def client(db, app_settings):
    # Django closes the DB connection after each request; inside a test that would end the test transaction.
    request_started.disconnect(close_old_connections)
    request_finished.disconnect(close_old_connections)
    try:
        with httpx.Client(transport=httpx.WSGITransport(app=WSGIHandler()), base_url="http://testserver") as c:
            yield c
    finally:
        request_started.connect(close_old_connections)
        request_finished.connect(close_old_connections)
