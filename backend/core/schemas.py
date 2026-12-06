"""Shared request/response building blocks. JSON uses camelCase to match the Next.js front-end."""

import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

#: the 8 curated palette tokens from the Design Brief — custom labels must use one of these
TONES = ("cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose")
Tone = Literal["cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose"]
MAX_NAME = 32


class Model(BaseModel):
    """Base for every API body: snake_case in Python, camelCase on the wire (input accepts both)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


def clean(v: str) -> str:
    """Collapse runs of whitespace and trim."""
    return re.sub(r"\s+", " ", v).strip()


def _label(v: str) -> str:
    v = clean(v)
    if not v:
        raise ValueError("Nama wajib diisi.")
    if len(v) > MAX_NAME:
        raise ValueError(f"Maksimal {MAX_NAME} karakter.")
    return v


def opt_text(max_len: int):
    """Optional free text: trimmed, empty → None, length-checked."""

    def check(v: str | None) -> str | None:
        if v is None:
            return None
        v = clean(v)
        if len(v) > max_len:
            raise ValueError(f"Maksimal {max_len} karakter.")
        return v or None

    return Annotated[str | None, AfterValidator(check)]


#: short user-made name (matkul, tipe dokumen, jenis pertemuan)
Label = Annotated[str, AfterValidator(_label)]
