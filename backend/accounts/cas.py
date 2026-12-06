"""SSO UI login via the CAS 2.0 protocol.

Flow: /api/auth/login → sso.ui.ac.id/cas2/login → /api/auth/callback?ticket=ST-… →
the server validates the ticket (serviceValidate) → find/create the user → Django session → back to the front-end.
"""

import xml.etree.ElementTree as ET
from urllib.parse import quote

import httpx
from django.conf import settings
from ninja.errors import HttpError

CAS_NS = {"cas": "http://www.yale.edu/tp/cas"}


def service_url() -> str:
    # Must be IDENTICAL at login and at ticket validation, so it is fixed (no query string).
    return f"{settings.BACKEND_URL}/api/auth/callback"


def login_url() -> str:
    return f"{settings.SSO_CAS_URL}/login?service={quote(service_url(), safe='')}"


def logout_url() -> str:
    return f"{settings.SSO_CAS_URL}/logout"


def safe_next(path: str | None, fallback: str = "/dashboard") -> str:
    """Only allow a relative path on the front-end (prevents open redirects)."""
    if path and path.startswith("/") and not path.startswith("//") and "\\" not in path:
        return path
    return fallback


def parse_cas_response(xml_text: str) -> dict | None:
    """{"username", "attributes"} on success, None when the ticket is not valid."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return None
    ok = root.find("cas:authenticationSuccess", CAS_NS)
    if ok is None:
        return None
    username = (ok.findtext("cas:user", default="", namespaces=CAS_NS) or "").strip()
    if not username:
        return None
    attrs: dict[str, str] = {}
    box = ok.find("cas:attributes", CAS_NS)
    if box is not None:
        for el in box:
            attrs[el.tag.split("}")[-1]] = (el.text or "").strip()
    return {"username": username, "attributes": attrs}


def validate_ticket(ticket: str) -> dict | None:
    try:
        res = httpx.get(f"{settings.SSO_CAS_URL}/serviceValidate", params={"ticket": ticket, "service": service_url()}, timeout=10)
    except httpx.HTTPError as e:
        raise HttpError(502, "Tidak bisa menghubungi server SSO UI. Coba lagi sebentar.") from e
    return parse_cas_response(res.text)


def display_name(info: dict) -> str:
    """SSO UI sends names in CAPITALS ("BUDI SANTOSO") — show them as "Budi Santoso"."""
    attrs = info["attributes"]
    name = attrs.get("nama") or attrs.get("ldap_cn") or info["username"]
    return name.title() if name.isupper() else name
