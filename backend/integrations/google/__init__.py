"""Google Drive & Calendar integration (OAuth 2.0, REST via httpx)."""

from collections.abc import Iterator
from contextlib import contextmanager

from ..models import GoogleAccount
from .client import GoogleClient, configured, has_scope


def account_of(user) -> GoogleAccount | None:
    return GoogleAccount.objects.filter(user=user).first()


@contextmanager
def client_for(user, scope: str) -> Iterator[GoogleClient | None]:
    """Yield an authenticated client when the user granted `scope`, else None (the feature simply stays local)."""
    acct = account_of(user) if configured() else None
    if not has_scope(acct, scope):
        yield None
        return
    with GoogleClient(acct) as g:  # type: ignore[arg-type]
        yield g
