"""Trackademia logo kit — Step A direction.

Symbol: an A whose left leg is a staircase (each step = a semester climbed); right leg leans at 60°.
Wordmark: Plus Jakarta Sans (OFL) outlined to paths — "Track" 800, "ademia" 500.
Run with the local venv:  .venv\\Scripts\\python build_kit.py
"""
import io
import math
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).parent
KIT = ROOT / "kit"
KIT.mkdir(exist_ok=True)
FONT = str(ROOT / "fonts" / "PlusJakartaSans-Variable-latin.woff2")

NAVY, COBALT, SKY, WHITE = "#0B1530", "#2563EB", "#38BDF8", "#FFFFFF"

# ───────────────────────────── symbol geometry (256 grid) ─────────────────────────────
K = math.tan(math.radians(30))  # right leg leans 60° from horizontal → dx/dy = tan 30°
TOP, BASE = 40, 216
STEM_L, STEM_R, APEX_R = 64, 104, 128
LEG = 52                                   # horizontal thickness of the right leg
OUT_X = lambda y: APEX_R + K * (y - TOP)  # outer edge of right leg
IN_X = lambda y: OUT_X(y) - LEG           # inner edge
BAR_T, BAR_B, CTR_T = 148, 180, 100       # crossbar top/bottom, counter top
f = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")


def body_path():
    outer = (f"M{STEM_L} {BASE} V{TOP} H{APEX_R} L{f(OUT_X(BASE))} {BASE} H{f(IN_X(BASE))} "
             f"L{f(IN_X(BAR_B))} {BAR_B} H{STEM_R} V{BASE} Z")
    counter = f"M{STEM_R} {CTR_T} H{f(IN_X(CTR_T))} L{f(IN_X(BAR_T))} {BAR_T} H{STEM_R} Z"
    return outer + " " + counter


STEPS = "M24 216 V176 H44 V136 H64 V216 Z"


def symbol(body_fill, step_fill, ox=0, oy=0, scale=1.0):
    t = f' transform="translate({f(ox)} {f(oy)}) scale({f(scale)})"' if (ox or oy or scale != 1) else ""
    return (f'<g id="symbol"{t}><path fill="{body_fill}" fill-rule="evenodd" d="{body_path()}"/>'
            f'<path fill="{step_fill}" d="{STEPS}"/></g>')


# small-size cut: one bold step, chunkier counter — reads at 16 px
def symbol_small(fill_body, fill_step):
    out_x = lambda y: 132 + K * (y - 32)
    in_x = lambda y: out_x(y) - 60          # leg 60 wide; meets the stem edge (x=104) at y≈87
    body = (f"M60 228 V32 H132 L{f(out_x(228))} 228 H{f(in_x(228))} L{f(in_x(188))} 188 H104 V228 Z "
            f"M104 96 H{f(in_x(96))} L{f(in_x(148))} 148 H104 Z")
    return (f'<path fill="{fill_body}" fill-rule="evenodd" d="{body}"/>'
            f'<path fill="{fill_step}" d="M12 228 V164 H60 V228 Z"/>')


# ───────────────────────────── wordmark outlines ─────────────────────────────
def _instance(weight):
    src = TTFont(FONT)
    inst = instancer.instantiateVariableFont(src, {"wght": weight})
    inst.flavor = None
    buf = io.BytesIO()
    inst.save(buf)
    data = buf.getvalue()
    return TTFont(io.BytesIO(data)), data


_cache = {}


def run(text, weight, size, x, baseline, track_em=-0.02):
    if weight not in _cache:
        _cache[weight] = _instance(weight)
    font, data = _cache[weight]
    upem = font["head"].unitsPerEm
    hf = hb.Font(hb.Face(data))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hf, buf, {"kern": True, "liga": True})
    gs, order = font.getGlyphSet(), font.getGlyphOrder()
    s = size / upem
    cmds = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(gs, ntos=f)
        gs[order[info.codepoint]].draw(TransformPen(pen, (s, 0, 0, -s, x + pos.x_offset * s, baseline - pos.y_offset * s)))
        cmds.append(pen.getCommands())
        x += pos.x_advance * s + track_em * size
    return " ".join(cmds), x


def cap_ratio():
    font, _ = _cache.get(800) or _instance(800)
    return font["OS/2"].sCapHeight / font["head"].unitsPerEm


def wordmark(x, baseline, size, c1, c2):
    p1, x2 = run("Track", 800, size, x, baseline)
    p2, x3 = run("ademia", 500, size, x2 + 0.01 * size, baseline)
    return f'<g id="wordmark"><path fill="{c1}" d="{p1}"/><path fill="{c2}" d="{p2}"/></g>', x3


def doc(body, w, h, title="Trackademia logo"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}" width="{f(w)}" height="{f(h)}" '
            f'role="img"><title>{title}</title>{body}</svg>\n')


def write(name, content):
    (KIT / name).write_text(content, encoding="utf-8")


# ───────────────────────────── build ─────────────────────────────
SCHEMES = {
    "color": (NAVY, COBALT, NAVY, COBALT),            # light backgrounds
    "reversed": (WHITE, SKY, WHITE, SKY),             # dark backgrounds
    "black": ("#000000",) * 4,
    "white": (WHITE,) * 4,
    "mono-cobalt": (COBALT,) * 4,
}

for scheme, (b, s, w1, w2) in SCHEMES.items():
    write(f"trackademia-symbol-{scheme}.svg", doc(symbol(b, s), 256, 256, "Trackademia symbol"))

    # horizontal lockup: symbol 256 tall; wordmark cap height = 0.46 × symbol ink height (176)
    size = 0.46 * 176 / cap_ratio()
    wm, end = wordmark(272, BASE - 30, size, w1, w2)
    write(f"trackademia-horizontal-{scheme}.svg", doc(symbol(b, s) + wm, end + 24, 256))

    # stacked lockup
    ssize = 0.40 * 176 / cap_ratio()
    _, width = wordmark(0, 0, ssize, w1, w2)
    W = max(width, 256) + 48
    wm2, _ = wordmark((W - width) / 2, 256 + 40 + 0.40 * 176, ssize, w1, w2)
    write(f"trackademia-stacked-{scheme}.svg", doc(symbol(b, s, ox=(W - 256) / 2) + wm2, W, 256 + 40 + 0.40 * 176 + 40))

    # wordmark only
    wm3, end3 = wordmark(8, 100, 120, w1, w2)
    write(f"trackademia-wordmark-{scheme}.svg", doc(wm3, end3 + 8, 128))

write("trackademia-symbol-small.svg", doc(symbol_small(NAVY, COBALT), 256, 256, "Trackademia small symbol"))
write("trackademia-symbol-small-black.svg", doc(symbol_small("#000000", "#000000"), 256, 256, "Trackademia small symbol"))
# app icon: cobalt tile, white body + light-sky steps, symbol ≈ 64 % of tile
icon = (f'<rect width="256" height="256" rx="56" fill="{COBALT}"/>'
        + symbol(WHITE, "#BAE6FD", ox=128 - 0.64 * (24 + OUT_X(BASE)) / 2, oy=128 - 0.64 * 128 - 4, scale=0.64))
write("trackademia-app-icon.svg", doc(icon, 256, 256, "Trackademia app icon"))
# favicon tile: small-size cut on the cobalt tile (readable on light AND dark browser tabs)
sc = 0.68
fav = (f'<rect width="256" height="256" rx="56" fill="{COBALT}"/>'
       f'<g transform="translate({f(128 - sc * 128.6)} {f(128 - sc * 130 - 3)}) scale({sc})">'
       + symbol_small(WHITE, "#BAE6FD") + "</g>")
write("trackademia-favicon-tile.svg", doc(fav, 256, 256, "Trackademia favicon"))
print("kit:", len(list(KIT.glob("*.svg"))), "svg files")
