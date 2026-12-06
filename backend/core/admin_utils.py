"""Small display helpers shared by the admin pages of every feature."""

from django.utils.html import format_html

#: palette tone → hex (Design Brief), so the admin shows the same colours as the app
TONE_HEX = {
    "cobalt": "#2563EB",
    "indigo": "#4F46E5",
    "violet": "#7C3AED",
    "sky": "#0284C7",
    "teal": "#0D9488",
    "emerald": "#10B981",
    "amber": "#F59E0B",
    "rose": "#E11D48",
}


def tone_badge(tone: str | None, label: str | None = None) -> str:
    """A rounded colour chip like the ones in the web app."""
    if not tone:
        return "—"
    color = TONE_HEX.get(tone, "#64748B")
    return format_html(
        '<span style="display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:999px;'
        'background:{}1f;color:{};font-weight:600"><span style="width:8px;height:8px;border-radius:50%;background:{}"></span>{}</span>',
        color,
        color,
        color,
        label or tone,
    )


def progress_bar(percent: int) -> str:
    """0–100 as a thin bar with the number next to it."""
    percent = max(0, min(100, int(percent)))
    color = "#10B981" if percent == 100 else "#2563EB"
    return format_html(
        '<div style="display:flex;align-items:center;gap:8px;min-width:120px">'
        '<div style="flex:1;height:6px;border-radius:999px;background:#E2E8F0;overflow:hidden">'
        '<div style="width:{}%;height:100%;background:{}"></div></div><span>{}%</span></div>',
        percent,
        color,
        percent,
    )


def human_size(kb: int) -> str:
    """1536 → "1,5 MB" (Indonesian decimal comma)."""
    if kb < 1024:
        return f"{kb} KB"
    return f"{kb / 1024:.1f} MB".replace(".", ",")
