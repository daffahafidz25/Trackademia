"""Round 2 — three new TrackAcademia directions (black, 256 grid) + exploration lockups (<text>, outline later)."""
import math
from pathlib import Path

OUT = Path(__file__).parent / "concepts-r2"
OUT.mkdir(exist_ok=True)
INK = "#0B1530"
T15 = math.tan(math.radians(15))


def svg(body, w=256, h=256):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f'<title>TrackAcademia</title>{body}</svg>\n')


# ── D · "Step A" — the left leg of the A is a staircase: each step a semester climbed
k = 56 / 208  # right leg leans 75° (dx/dy)
inner = lambda y: round(156 - k * (232 - y), 2)
D = (f'<path fill="{INK}" fill-rule="evenodd" d="'
     f'M24 232 V192 H56 V144 H96 V24 H148 L204 232 H156 L{inner(200)} 200 H96 V232 Z '
     f'M96 80 H{inner(80)} L{inner(168)} 168 H96 Z"/>')

# ── E · "Rising Columns" — a campus colonnade whose roof rises 15°, so the columns grow like a chart
roof_bottom = lambda x: 96 - (x - 24) * T15
cols = []
for x in (24, 80, 136, 192):
    t0, t1 = roof_bottom(x) + 16, roof_bottom(x + 32) + 16
    cols.append(f"M{x} 192 V{t0:.2f} L{x + 32} {t1:.2f} V192 Z")
rise = 208 * T15
E = (f'<path fill="{INK}" d="M24 96 V64 L232 {64 - rise:.2f} V{96 - rise:.2f} Z '
     + " ".join(cols) + ' M24 208 H232 V232 H24 Z"/>')

# ── F · "Focus A" — viewfinder brackets lock onto an A: tracking your academic goal
def corner(x, y, sx, sy):
    a, t = 64, 24
    return (f"M{x} {y} H{x + sx * a} V{y + sy * t} H{x + sx * t} V{y + sy * a} H{x} Z")
brackets = " ".join([corner(24, 24, 1, 1), corner(232, 24, -1, 1), corner(24, 232, 1, -1), corner(232, 232, -1, -1)])
F = (f'<path fill="{INK}" d="{brackets}"/>'
     f'<path fill="{INK}" fill-rule="evenodd" d="M128 68 L192.66 180 H63.34 Z M128 112 L149.94 150 H106.06 Z"/>')

marks = {"d-step-a": D, "e-columns": E, "f-focus-a": F}
for name, body in marks.items():
    (OUT / f"{name}-symbol.svg").write_text(svg(body), encoding="utf-8")
    word = (f'<text x="300" y="158" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="84" '
            f'letter-spacing="-3" fill="{INK}">Track<tspan font-weight="400">Academia</tspan></text>')
    (OUT / f"{name}-lockup.svg").write_text(svg(f'<g>{body}</g>{word}', w=1000, h=256), encoding="utf-8")
print("ok")
