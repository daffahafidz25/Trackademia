"""Who is calling the API.

A logged-in student has a Django session (set by the SSO UI callback, see accounts/api.py). Without one the API
answers 401 — except in development (ALLOW_DEMO_USER=1), where the request runs as the demo account "Nadia Rahma"
so the front-end works without SSO.
"""

from django.conf import settings
from django.http import HttpRequest
from ninja.errors import HttpError

from accounts.models import User


class ApiAuth:
    """Ninja auth callback: returns the User, which Ninja stores in `request.auth`."""

    def __call__(self, request: HttpRequest) -> User:
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            return user
        if not settings.ALLOW_DEMO_USER:
            raise HttpError(401, "Belum login. Silakan masuk dengan SSO UI.")
        from accounts.onboarding import demo_user  # imported lazily: it pulls in every feature's models

        return demo_user()


def me(request: HttpRequest) -> User:
    """The current user inside an endpoint (typed shortcut for `request.auth`)."""
    return request.auth  # type: ignore[attr-defined]
