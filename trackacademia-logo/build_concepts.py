"""Generates the three TrackAcademia concept marks (black, 256 grid) + exploration lockups.

Lockups use <text> (Segoe UI) for exploration only — the final wordmark must be outlined.
"""
import math
from pathlib import Path

OUT = Path(__file__).parent / "concepts"
OUT.mkdir(exist_ok=True)
INK = "#0B1530"


def svg(body, w=256, h=256, title="TrackAcademia"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f'<title>{title}</title>{body}</svg>\n')


def pt(cx, cy, r, deg):
    a = math.radians(deg)
    return round(cx + r * math.cos(a), 2), round(cy + r * math.sin(a), 2)


def annular(cx, cy, ro, ri, a0, a1):
    """Filled ring segment from angle a0 to a1 (degrees, clockwise in SVG coords)."""
    large = 1 if (a1 - a0) % 360 > 180 else 0
    x0, y0 = pt(cx, cy, ro, a0)
    x1, y1 = pt(cx, cy, ro, a1)
    x2, y2 = pt(cx, cy, ri, a1)
    x3, y3 = pt(cx, cy, ri, a0)
    return (f"M{x0} {y0} A{ro} {ro} 0 {large} 1 {x1} {y1} L{x2} {y2} "
            f"A{ri} {ri} 0 {large} 0 {x3} {y3} Z")


# ── A · "Arch" — an academic arch whose crossbar is a progress track (letterform A)
arch = ("M24 232 V128 A104 104 0 0 1 232 128 V232 H184 V128 A56 56 0 0 0 72 128 V232 Z "
        "M72 152 H148 V184 H72 Z M160 152 H184 V184 H160 Z")
A = f'<path fill="{INK}" d="{arch}"/>'

# ── B · "Semester bookmark" — a bookmark (keep your place) sliced into three semesters
B = (f'<path fill="{INK}" d="M64 92 V48 A24 24 0 0 1 88 24 H168 A24 24 0 0 1 192 48 V92 Z"/>'
     f'<path fill="{INK}" d="M64 108 H192 V148 H64 Z"/>'
     f'<path fill="{INK}" d="M64 164 H192 V232 L128 195.05 L64 232 Z"/>')

# ── C · "Milestone ring" — a progress ring split into semesters, closed by a milestone dot
# three semesters fill 3/4 of the ring (top → left); the milestone dot leads the arc in the open quarter
segs = [(-90, -9), (0, 81), (90, 171)]
ring = " ".join(annular(128, 128, 104, 64, a0, a1) for a0, a1 in segs)
dx, dy = pt(128, 128, 84, 222)
C = f'<path fill="{INK}" d="{ring}"/><circle cx="{dx}" cy="{dy}" r="22" fill="{INK}"/>'

marks = {"a-arch": A, "b-bookmark": B, "c-ring": C}
for name, body in marks.items():
    (OUT / f"{name}-symbol.svg").write_text(svg(body), encoding="utf-8")
    word = (f'<text x="300" y="158" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="84" '
            f'letter-spacing="-3" fill="{INK}">Track<tspan font-weight="400">Academia</tspan></text>')
    (OUT / f"{name}-lockup.svg").write_text(svg(f'<g>{body}</g>{word}', w=1000, h=256), encoding="utf-8")
print("ok", [p.name for p in OUT.iterdir()])
