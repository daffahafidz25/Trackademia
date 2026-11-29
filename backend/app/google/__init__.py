"""Google Drive & Calendar integration (OAuth 2.0, REST via httpx)."""

from contextlib import contextmanager
from collections.abc import Iterator

from sqlalchemy.orm import Session

from ..config import settings
from ..models import GoogleAccount, User
from .client import GoogleClient, has_scope


def account_of(db: Session, user: User) -> GoogleAccount | None:
    return db.query(GoogleAccount).filter_by(user_id=user.id).one_or_none()


@contextmanager
def client_for(db: Session, user: User, scope: str) -> Iterator[GoogleClient | None]:
    """Yield an authenticated client when the user granted `scope`, else None (feature simply stays local)."""
    acct = account_of(db, user) if settings.google_configured else None
    if not has_scope(acct, scope):
        yield None
        return
    with GoogleClient(db, acct) as g:  # type: ignore[arg-type]
        yield g
