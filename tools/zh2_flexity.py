"""Zürich's Flexity tram (VBZ Be 6/8, the Bombardier/Alstom Flexity 2 of 2020), modelled in Blender: writes the game's
asset src/c9_zurich2_flexity.js (ZH2_FLEXITY, drawn by zh2Flexity in src/c9_zurich2.js) and models/zurich/flexity.glb
(the same tram, straight, for Blender, three.js or tools/glb2qg.js).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_flexity.py [--render DIR] [--blend FILE] [--preview FILE.jpg]
  or, with Blender installed:
    blender -b -P tools/zh2_flexity.py -- [--render DIR] [--blend FILE] [--preview FILE.jpg]

--render DIR renders previews (Cycles, CPU) into DIR: the front three-quarter view, both sides, the front, the game's
camera; --preview FILE renders the front three-quarter view alone as a JPEG (models/zurich/flexity.jpg is one);
--blend FILE saves the Blender scene (the straight tram, a material per palette colour).

The tram, as VBZ runs it: 42.86 m, seven modules, 2.40 m wide, a one-way tram with its doors on the right only (two
single doors, at the cab ends, and six double doors, two in each suspended module), four bogies (wheelbase 1.85 m,
600 mm wheels), one single-arm pantograph. Modules front to back: cab A (its bogie under the back half), suspended B,
bogie module C (the pantograph on it), B, C, B, the rear cab A (the front cab turned round, red lamps). Between the
modules six bellows. Modelled from photos and renders of the tram; the livery is VBZ blue below, a white line, the dark
window band, white above, light grey roof covers.

Everything is built from numbers here (bmesh): the body is one cross-section (a rounded skirt, vertical sides, a rounded
shoulder, a flat roof with a little camber) run along each module; the cab's nose is that cross-section swept round a
superellipse in plan (NOSE_N), raked back above the white line (D_SIDE) and rounded over the top and under the bottom
with the same radii as the sides, its roof raised by LIFT over the cab and easing down behind it. Windows, doors, the
windscreen, the destination display, the lamps and the lettering are geometry laid a few millimetres over the body
(decals with depth): on the flat sides directly, on the nose through its own surface (arc length round the plan). The
lettering is Blender's own font (Bfont), so every run makes the same mesh.

Frame: the game's, per part: x left (the doors are on -x, the tram's right), y up from the rail's top, z forward (the
front cab's nose at +z); in Blender (x, -z, y), Z up. Each part's origin is the middle of its two reference points on
the track (the nose's tip or a joint), so a module is placed by putting its two ends on the track.

ZH2_FLEXITY = { pal: ['#rrggbb', ...], len (m), gap (m between bodies), box: { hx, hy } (a module's half width and
  half height, from the rail up),
  parts: { <name>: { v: base64 Int16 x, y, z in mm, n: base64 Int8 normals x, y, z (/127), i: base64 Uint16 triangles,
           c: base64 Uint8 palette index per triangle } },   cabF, susp, bog, cabR, panto (on the first bogie module),
           bellows (at each joint)
  train: [[part, a, b, extra?], ...]  front to back, a and b the part's reference points in metres from the nose,
  joints: [d, ...] the joints' distances from the nose }
"""
import sys, os, math, base64, struct, json

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_flexity.js'))
GLB = opt.get('glb', os.path.join(ROOT, 'models', 'zurich', 'flexity.glb'))

import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- the palette (sRGB)
PAL = ['#2353c0',  # 0 VBZ blue, below the white line
       '#eef2f4',  # 1 white: the body above the window band, the line under it
       '#3c424a',  # 2 the window band
       '#cdd6dc',  # 3 roof
       '#d9e0e4',  # 4 roof covers
       '#5f7486',  # 5 glass
       '#16181a',  # 6 black: window rubbers, seams, wipers
       '#2b2e31',  # 7 underframe, bogie frames
       '#3a3f46',  # 8 bellows, the modules' ends
       '#5a5e63',  # 9 wheels
       '#1d2227',  # 10 the destination display
       '#2f55d0',  # 11 the line number's square
       '#f4f2ea',  # 12 lettering
       '#c9d1d7',  # 13 lamp housings
       '#fff3d2',  # 14 headlights
       '#d22a30',  # 15 tail lights
       '#e0a040',  # 16 indicators
       '#26292c',  # 17 pantograph
       '#d9d2bf',  # 18 insulators
       '#59606a']  # 19 roof grilles
BLUE, WHITE, BAND, ROOF, COVER, GLASS, BLACK, UNDER, BELLOWS, WHEEL, DISPLAY, LINE, TEXT, LAMPH, HEAD, TAIL, AMBER, PANTO, INSUL, GRILLE = range(20)
PAL_NAMES = ['blue', 'white', 'band', 'roof', 'cover', 'glass', 'black', 'under', 'bellows', 'wheel', 'display', 'line',
             'text', 'lamp_housing', 'headlight', 'tail_light', 'indicator', 'pantograph', 'insulator', 'grille']

# ---------------------------------------------------------------- the tram's numbers (metres)
W2 = 1.20        # half the width
YB = 0.30        # the skirt's foot over the rail
RB = 0.20        # the skirt's rounding
YSH = 3.02       # where the side turns into the roof's shoulder
RS = 0.30        # the shoulder's radius (the roof at YSH + RS)
CAMBER = 0.03    # the roof's camber
Y_BLUE, Y_STRIPE, Y_BAND = 1.12, 1.18, 2.66   # tops of the blue, the white line, the window band
LIFT = 0.25      # the cab's roof, raised over the nose
GAP = 0.40       # between two modules' bodies (the bellows)
LA, LB, LC = 7.20, 5.95, 4.10                 # bodies: cab (to the nose's tip), suspended, bogie module
NOSE_N = 2.8     # the nose's plan: a superellipse of this exponent
D_SIDE = [(YB + RB, 0.99), (Y_BLUE, 1.02), (Y_STRIPE, 1.01), (Y_BAND, 0.83), (YSH + LIFT, 0.73)]  # the nose's depth by height: the rake
NOSE_K = 18      # the nose's columns per quarter
WHEELBASE, WHEEL_R, GAUGE = 1.85, 0.30, 1.0
GLASS_Y = (1.30, 2.53)                        # side windows' glass, bottom and top
TIP = LA / 2 + GAP / 4                        # the cab's tip in its own frame (its origin halfway to its joint)
Z_S = TIP - max(d for _, d in D_SIDE)         # where the cab's side ends and the nose begins
DST = 'FRANKENTAL'                            # the destination on the display
LINE_NO = '13'

# ---------------------------------------------------------------- building geometry (game frame in, Blender frame out)
def B(p): return Vector((p[0], -p[2], p[1]))
def G(v): return (v.x, v.z, -v.y)
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def lerp(a, b, t): return a + (b - a) * t

class Part:
    """a bmesh in the game's frame: faces carry a palette index and whether they are shaded smooth"""
    def __init__(s, name): s.name = name; s.bm = bmesh.new(); s.cache = {}
    def v(s, p): return s.bm.verts.new(B(p))
    def vc(s, p):  # a vertex shared by every face that meets at p (the body's grid, its two halves)
        k = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        if k not in s.cache: s.cache[k] = s.v(p)
        return s.cache[k]
    def f(s, vs, m, out=None, smooth=True):
        q = []
        for v in vs:
            if not q or (v is not q[-1] and (v.co - q[-1].co).length > 1e-7): q.append(v)
        while len(q) > 2 and (q[0] is q[-1] or (q[0].co - q[-1].co).length <= 1e-7): q.pop()
        if len(q) < 3: return None
        try: f = s.bm.faces.new(q)
        except ValueError: return None
        f.material_index = m; f.smooth = smooth
        if out is not None:
            f.normal_update()
            if f.normal.dot(B(out)) < 0: f.normal_flip()
        return f

def box(P, x0, x1, y0, y1, z0, z1, m, smooth=False):
    c = [P.v((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    ix = lambda i, j, k: c[i * 4 + j * 2 + k]
    for quad, out in [((ix(0, 0, 0), ix(0, 1, 0), ix(0, 1, 1), ix(0, 0, 1)), (-1, 0, 0)), ((ix(1, 0, 0), ix(1, 1, 0), ix(1, 1, 1), ix(1, 0, 1)), (1, 0, 0)),
                      ((ix(0, 0, 0), ix(1, 0, 0), ix(1, 0, 1), ix(0, 0, 1)), (0, -1, 0)), ((ix(0, 1, 0), ix(1, 1, 0), ix(1, 1, 1), ix(0, 1, 1)), (0, 1, 0)),
                      ((ix(0, 0, 0), ix(1, 0, 0), ix(1, 1, 0), ix(0, 1, 0)), (0, 0, -1)), ((ix(0, 0, 1), ix(1, 0, 1), ix(1, 1, 1), ix(0, 1, 1)), (0, 0, 1))]:
        P.f(quad, m, out, smooth)

def tube(P, p0, p1, r, m, n=6, caps=False):
    """a round bar from p0 to p1"""
    a, b = Vector(p0), Vector(p1); d = (b - a).normalized()
    u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
    ring = lambda c: [P.v(tuple(c + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r)) for k in range(n)]
    ra, rb = ring(a), ring(b)
    for k in range(n):
        mid = (u * math.cos(2 * math.pi * (k + 0.5) / n) + w * math.sin(2 * math.pi * (k + 0.5) / n))
        P.f((ra[k], ra[(k + 1) % n], rb[(k + 1) % n], rb[k]), m, tuple(mid))
    if caps: P.f(ra, m, tuple(-d), False); P.f(rb, m, tuple(d), False)

def cylinder_x(P, xc, yc, zc, r, w, m, n=14):
    """a wheel: a disc of radius r, w thick, its axle along x"""
    for s0, s1 in [(-w / 2, w / 2)]:
        ra = [P.v((xc + s0, yc + r * math.cos(2 * math.pi * k / n), zc + r * math.sin(2 * math.pi * k / n))) for k in range(n)]
        rb = [P.v((xc + s1, yc + r * math.cos(2 * math.pi * k / n), zc + r * math.sin(2 * math.pi * k / n))) for k in range(n)]
        for k in range(n):
            a = 2 * math.pi * (k + 0.5) / n
            P.f((ra[k], ra[(k + 1) % n], rb[(k + 1) % n], rb[k]), m, (0, math.cos(a), math.sin(a)))
        P.f(ra, m, (-1, 0, 0), False); P.f(rb, m, (1, 0, 0), False)

# ---------------------------------------------------------------- the body
def d_side(y):
    """the nose's depth (past Z_S) at height y, on the vertical part of the front"""
    if y <= D_SIDE[0][0]: return D_SIDE[0][1]
    for (y0, d0), (y1, d1) in zip(D_SIDE, D_SIDE[1:]):
        if y <= y1: return lerp(d0, d1, (y - y0) / (y1 - y0))
    return D_SIDE[-1][1]

def half_profile(lift):
    """the cross-section's half (x >= 0), from the bottom's middle round to the roof's: (x, y, kind, angle)"""
    P = [(0.0, YB, 'bot', 0), (W2 - RB, YB, 'bot', 0)]
    for k in (1, 2, 3):
        a = math.radians(-90 + 30 * k); P.append((W2 - RB + RB * math.cos(a), YB + RB + RB * math.sin(a), 'brnd', a))
    for y in (Y_BLUE, Y_STRIPE, Y_BAND, YSH + lift): P.append((W2, y, 'side', 0))
    for k in range(1, 7):
        a = math.radians(15 * k); P.append((W2 - RS + RS * math.cos(a), YSH + lift + RS * math.sin(a), 'shld', a))
    top = YSH + lift + RS
    P += [(0.45, top + CAMBER * 0.6, 'roof', 0), (0.0, top + CAMBER, 'roof', 0)]
    return P

def nose_depth(row):
    x, y, kind, a = row
    if kind == 'side': return d_side(y)
    if kind == 'brnd': return d_side(YB + RB) - RB * (1 - math.cos(a))
    if kind == 'bot': return d_side(YB + RB) - RB
    if kind == 'shld': return d_side(YSH + LIFT) - RS * (1 - math.cos(a))
    return d_side(YSH + LIFT) - RS

def se(t):  # the superellipse's (cos, sin) at parameter t (0 the side, pi/2 the front's middle)
    e = 2 / NOSE_N
    return max(0.0, math.cos(t)) ** e, max(0.0, math.sin(t)) ** e

def body_colour(c, n):
    """a body face's colour, by where it is"""
    if n[1] < -0.7: return UNDER
    if n[1] > 0.55 and c[1] > YSH: return ROOF
    if c[1] < Y_BLUE: return BLUE
    if c[1] < Y_STRIPE: return WHITE
    if c[1] < Y_BAND: return BAND
    return WHITE

def body(P, z0, z1, nose=False, lift=None):
    """the shell from z0 to z1 (both ends capped), or with nose=True from z0 to Z_S and the nose past it;
    lift(z): the roof's rise along it"""
    lift = lift or (lambda z: 0.0)
    if nose:
        zA, zB = Z_S - 2.2, Z_S - 1.3
        zs = [z0, zA - 1.8] + [lerp(zA, zB, j / 6) for j in range(7)] + [Z_S]
        lf = lambda z: LIFT * (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (z - zA) / (zB - zA))))
    else: zs, lf = [z0, z1], lift
    cols = []
    for z in zs: cols.append([(x, y, z) for x, y, _, _ in half_profile(lf(z))])
    if nose:
        prof = half_profile(LIFT)
        for k in range(1, NOSE_K + 1):
            c, s = se(math.pi / 2 * k / NOSE_K)
            cols.append([(x * c, y, Z_S + nose_depth(r) * s) for r in prof for x, y in [(r[0], r[1])]])
    zc_lo, zc_hi = z0 + 0.4, (Z_S - 0.6) if nose else z1 - 0.4
    for sx in (1, -1):
        grid = [[P.vc((sx * x, y, z)) for x, y, z in col] for col in cols]
        for i in range(len(grid) - 1):
            for j in range(len(grid[i]) - 1):
                q = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
                cen = [sum(G(v.co)[a] for v in q) / 4 for a in range(3)]
                ax = (0, 1.8, min(zc_hi, max(zc_lo, cen[2])))
                f = P.f(q, WHITE, sub(cen, ax))
                if f: f.normal_update(); f.material_index = body_colour(cen, (f.normal.x, f.normal.z, -f.normal.y))
    # the ends: the cross-section closed by a face (dark: the bellows' side)
    for i, out in ([(0, -1)] if nose else [(0, -1), (len(cols) - 1, 1)]):
        ring = [P.vc(p) for p in cols[i]] + [P.vc((-x, y, z)) for x, y, z in reversed(cols[i][1:-1])]
        P.f(ring, BELLOWS, (0, 0, out), False)

# ---------------------------------------------------------------- charts: (u, v) on a surface to the game frame
# u runs to the right of someone looking at the surface, v up; off is the height over the surface
def side_chart(sx):
    """the flat side at x = sx * W2: u = -sx * z"""
    return lambda u, v, off: ((sx * (W2 + off), v, -sx * u), (sx, 0, 0))

_tabs = {}
def nose_table(y, z_s):
    k = (round(y, 4), round(z_s, 4))
    if k in _tabs: return _tabs[k]
    D = d_side(y); n = 600; pts = []
    for j in range(n + 1):
        t = math.pi / 2 * (1 - j / n); c, s = se(t); pts.append((W2 * c, z_s + D * s))
    tab, acc = [(0.0, pts[0][0], pts[0][1])], 0.0
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]): acc += math.hypot(x1 - x0, z1 - z0); tab.append((acc, x1, z1))
    _tabs[k] = tab; return tab

def nose_arc(y, z_s=None): return nose_table(y, Z_S if z_s is None else z_s)[-1][0]

def nose_chart(z_s=None):
    """the nose seen from the front: u the arc length round its plan from the middle (+ to +x), on past the corner
    along the flat side; v the height (the vertical part of the front only)"""
    zs = Z_S if z_s is None else z_s
    def pt(u, v, off):
        tab = nose_table(v, zs); a = abs(u)
        if a >= tab[-1][0]: x, z, nx, nz = W2, zs - (a - tab[-1][0]), 1.0, 0.0
        else:
            lo, hi = 0, len(tab) - 1
            while hi - lo > 1:
                mid = (lo + hi) // 2
                if tab[mid][0] <= a: lo = mid
                else: hi = mid
            s0, x0, z0 = tab[lo]; s1, x1, z1 = tab[hi]; t = (a - s0) / max(1e-9, s1 - s0)
            x, z = lerp(x0, x1, t), lerp(z0, z1, t); tx, tz = x1 - x0, z1 - z0; L = math.hypot(tx, tz) or 1
            nx, nz = -tz / L, tx / L
        if u < 0: x, nx = -x, -nx
        return ((x + nx * off, v, z + nz * off), (nx, 0, nz))
    return pt

def top_chart(y):
    """a flat top at height y: u = x, v = -z"""
    return lambda u, v, off: ((u, y + off, -v), (0, 1, 0))

# ---------------------------------------------------------------- decals with depth: panels, frames, discs, lettering
def rr_rows(v0, v1, r, step, k=4):
    vs = set()
    for j in range(k + 1):
        a = math.pi / 2 * j / k; vs.add(round(v0 + r - r * math.cos(a), 6)); vs.add(round(v1 - r + r * math.cos(a), 6))
    n = max(1, math.ceil((v1 - v0 - 2 * r) / step))
    for j in range(n + 1): vs.add(round(v0 + r + (v1 - v0 - 2 * r) * j / n, 6))
    return sorted(vs)

def rr_inset(v, v0, v1, r):
    d = (v0 + r - v) if v < v0 + r else (v - (v1 - r)) if v > v1 - r else 0
    return r - math.sqrt(max(0.0, r * r - d * d)) if d > 0 else 0.0

def ext(e): return e if callable(e) else (lambda v: e)

def panel(P, ch, u0, u1, v0, v1, r, off, m, ustep=None, vstep=0.5, smooth=True):
    """a rounded rectangle laid over a surface; u0, u1 may be functions of v (a windscreen that follows the nose)"""
    U0, U1 = ext(u0), ext(u1)
    rows = rr_rows(v0, v1, r, vstep); width = max(U1(v) - U0(v) for v in rows)
    nc = 1 if not ustep else max(1, math.ceil(width / ustep))
    grid = []
    for v in rows:
        i = min(rr_inset(v, v0, v1, r), (U1(v) - U0(v)) / 2 - 1e-4); a, b = U0(v) + i, U1(v) - i
        grid.append([P.v(ch(lerp(a, b, c / nc), v, off)[0]) for c in range(nc + 1)])
    for j in range(len(rows) - 1):
        for c in range(nc):
            uc, vc = (U0(rows[j]) + U1(rows[j])) / 2, (rows[j] + rows[j + 1]) / 2
            P.f((grid[j][c], grid[j][c + 1], grid[j + 1][c + 1], grid[j + 1][c]), m, ch(lerp(U0(vc), U1(vc), (c + 0.5) / nc), vc, off)[1], smooth)

def rr_outline(U0, U1, v0, v1, r, step, k=5, counts=None):
    """a rounded rectangle's outline, anticlockwise from its bottom right corner, the straight edges cut every step
    (or into counts[edge] + 1 pieces: an outline to match another's); returns the points and the counts"""
    pts, used = [], []
    cs = [(lambda: (U1(v0 + r) - r, v0 + r), -90), (lambda: (U1(v1 - r) - r, v1 - r), 0),
          (lambda: (U0(v1 - r) + r, v1 - r), 90), (lambda: (U0(v0 + r) + r, v0 + r), 180)]
    for idx, (cen, a0) in enumerate(cs):
        cu, cv = cen()
        for j in range(k + 1):
            a = math.radians(a0 + 90 * j / k); pts.append((cu + r * math.cos(a), cv + r * math.sin(a)))
        ncen, na0 = cs[(idx + 1) % 4]; nu, nv = ncen(); s = (nu + r * math.cos(math.radians(na0)), nv + r * math.sin(math.radians(na0)))
        e = pts[-1]; n = counts[idx] if counts else max(0, math.ceil(math.hypot(s[0] - e[0], s[1] - e[1]) / step) - 1); used.append(n)
        for j in range(1, n + 1):
            t = j / (n + 1); v = lerp(e[1], s[1], t)
            if idx == 0: pts.append((U1(v), v))            # the right edge, up
            elif idx == 2: pts.append((U0(v), v))          # the left edge, down
            else: pts.append((lerp(e[0], s[0], t), v))     # top and bottom
    return pts, used

def frame(P, ch, u0, u1, v0, v1, r, fw, off, m, step=0.5, depth=True):
    """a ring fw wide round a rounded opening, standing off over the surface, its outer edge closed down to it"""
    U0, U1 = ext(u0), ext(u1)
    outer, counts = rr_outline(lambda v: U0(v) - fw, lambda v: U1(v) + fw, v0 - fw, v1 + fw, r + fw, step)
    inner, _ = rr_outline(U0, U1, v0, v1, r, step, counts=counts)
    n = len(inner)
    vi = [P.v(ch(u, v, off)[0]) for u, v in inner]; vo = [P.v(ch(u, v, off)[0]) for u, v in outer]
    for k in range(n):
        k1 = (k + 1) % n; u, v = outer[k]
        P.f((vi[k], vi[k1], vo[k1], vo[k]), m, ch(u, v, off)[1])
    if depth:
        vb = [P.v(ch(u, v, 0.0)[0]) for u, v in outer]
        cu, cv = (U0((v0 + v1) / 2) + U1((v0 + v1) / 2)) / 2, (v0 + v1) / 2
        c3 = ch(cu, cv, off)[0]
        for k in range(n):
            k1 = (k + 1) % n; mid = [(a + b) / 2 for a, b in zip(G(vo[k].co), G(vo[k1].co))]
            P.f((vo[k], vo[k1], vb[k1], vb[k]), m, sub(mid, c3), False)

def disc(P, ch, uc, vc, r, off, m, n=12):
    cen = P.v(ch(uc, vc, off)[0]); rim = [P.v(ch(uc + r * math.cos(2 * math.pi * k / n), vc + r * math.sin(2 * math.pi * k / n), off)[0]) for k in range(n)]
    for k in range(n): P.f((cen, rim[k], rim[(k + 1) % n]), m, ch(uc, vc, off)[1], False)

def bar(P, ch, a, b, w, off, m):
    """a flat strip w wide from a to b, (u, v) points"""
    du, dv = b[0] - a[0], b[1] - a[1]; L = math.hypot(du, dv) or 1; pu, pv = -dv / L * w / 2, du / L * w / 2
    q = [(a[0] + pu, a[1] + pv), (b[0] + pu, b[1] + pv), (b[0] - pu, b[1] - pv), (a[0] - pu, a[1] - pv)]
    P.f([P.v(ch(u, v, off)[0]) for u, v in q], m, ch((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, off)[1], False)

_font = {}
def lettering(text, h, cond=1.0):
    """a line of capitals in Blender's own font as triangles in (u, v), centred on (0, 0), cap height h"""
    k = (text, h, cond)
    if k in _font: return _font[k]
    cu = bpy.data.curves.new('txt', 'FONT'); cu.body = text; cu.size = 1.0; cu.align_x = 'CENTER'; cu.resolution_u = 2; cu.offset = 0.012
    ob = bpy.data.objects.new('txt', cu); bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    ys = [v.co.y for v in bm.verts]; y0, y1 = min(ys), max(ys); s = h / (y1 - y0)
    tris = [[((v.co.x) * s * cond, (v.co.y - (y0 + y1) / 2) * s) for v in f.verts] for f in bm.faces]
    bm.free(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
    _font[k] = tris; return tris

def letter(P, ch, text, uc, vc, h, off, m, cond=1.0):
    for tri in lettering(text, h, cond):
        vs = [P.v(ch(uc + u, vc + v, off)[0]) for u, v in tri]
        P.f(vs, m, ch(uc, vc, off)[1], False)

def window(P, ch, u0, u1, v0=GLASS_Y[0], v1=GLASS_Y[1], r=0.10, fw=0.045, sign=False):
    """a side window: the glass a little over the wall, a black rubber round it standing further out; sign: the line's
    number in the glass's top corner"""
    panel(P, ch, u0 - 0.01, u1 + 0.01, v0 - 0.01, v1 + 0.01, r + 0.01, 0.007, GLASS)
    frame(P, ch, u0, u1, v0, v1, r, fw, 0.014, BLACK)
    if sign:
        a = 0.2; uc, vc = u0 + 0.06 + a / 2, v1 - 0.06 - a / 2
        panel(P, ch, uc - a / 2, uc + a / 2, vc - a / 2, vc + a / 2, 0.015, 0.010, LINE)
        letter(P, ch, LINE_NO, uc, vc, 0.12, 0.012, TEXT, 0.9)

def door(P, ch, u0, u1, leaves, sign=False):
    """a door's outline from the floor to the top of the band, its leaves' windows"""
    y0, y1, w = 0.34, 2.60, 0.018
    for a, b in [((u0, y0), (u0, y1)), ((u1, y0), (u1, y1)), ((u0 - w / 2, y1), (u1 + w / 2, y1))]: bar(P, ch, a, b, w, 0.004, BLACK)
    lw = (u1 - u0) / leaves
    if leaves == 2: bar(P, ch, ((u0 + u1) / 2, y0), ((u0 + u1) / 2, y1), w, 0.004, BLACK)
    for k in range(leaves):
        a, b = u0 + k * lw + 0.13, u0 + (k + 1) * lw - 0.13
        window(P, ch, a, b, 1.30, 2.48, 0.08, 0.04, sign=sign and k == 0)
    bar(P, ch, (u0, 0.355), (u1, 0.355), 0.03, 0.006, UNDER)  # the threshold

# ---------------------------------------------------------------- the modules
def side_openings(P, sx, items):
    """items: ('w', z0, z1[, sign]) a window, ('d1' | 'd2', z0, z1) a single or double door; z along the module"""
    ch = side_chart(sx)
    for it in items:
        kind, z0, z1 = it[0], it[1], it[2]; u0, u1 = sorted((-sx * z0, -sx * z1))
        if kind == 'w': window(P, ch, u0, u1, sign=len(it) > 3 and it[3])
        else: door(P, ch, u0, u1, 2 if kind == 'd2' else 1)

def bogie(P, zc):
    box(P, -0.78, 0.78, 0.22, 0.52, zc - 1.25, zc + 1.25, UNDER)
    for sx in (1, -1):
        for dz in (-WHEELBASE / 2, WHEELBASE / 2): cylinder_x(P, sx * (GAUGE / 2 + 0.06), WHEEL_R, zc + dz, WHEEL_R, 0.11, WHEEL)

def roof_cover(P, z0, z1, seams=(), grille=None, y0=None):
    """an equipment cover on the roof: a long box, rounded over its top edges; seams across it, a dark grille"""
    yb = (y0 or YSH + RS) - 0.04; yt = yb + 0.20; hw, r = 0.78, 0.08
    half = [(0.0, yb), (hw, yb)] + [(hw - r + r * math.cos(math.radians(a)), yt - r + r * math.sin(math.radians(a))) for a in (0, 30, 60, 90)] + [(0.0, yt + 0.006)]
    ring = half + [(-x, y) for x, y in reversed(half[1:-1])]
    ra = [P.v((x, y, z0)) for x, y in ring]; rb = [P.v((x, y, z1)) for x, y in ring]
    n = len(ring)
    for k in range(n):
        k1 = (k + 1) % n; mx, my = (ring[k][0] + ring[k1][0]) / 2, (ring[k][1] + ring[k1][1]) / 2
        if my <= yb + 1e-6 and ring[k][1] <= yb + 1e-6 and ring[k1][1] <= yb + 1e-6: continue  # the bottom: on the roof
        P.f((ra[k], ra[k1], rb[k1], rb[k]), COVER, (mx, my - (yb + 0.05), 0))
    P.f(ra, COVER, (0, 0, -1), False); P.f(rb, COVER, (0, 0, 1), False)
    ch = top_chart(yt + 0.006)
    for z in seams: bar(P, ch, (-hw + 0.1, -z), (hw - 0.1, -z), 0.025, 0.003, BLACK)
    if grille:
        zc, l = grille; panel(P, ch, -0.45, 0.45, -zc - l / 2, -zc + l / 2, 0.04, 0.003, GRILLE)
        for k in range(1, 6): bar(P, ch, (-0.4, -zc - l / 2 + l * k / 6), (0.4, -zc - l / 2 + l * k / 6), 0.012, 0.005, BLACK)

def cab(name, door_x, lamp):
    """the cab module, its nose at +z; door_x: the side its door is on (-1 the right); lamp: the lamps' colour"""
    P = Part(name); z0 = -(LA / 2 - GAP / 4)
    body(P, z0, None, nose=True)
    WS = (1.25, 2.59, 0.12, 0.03)   # the windscreen's glass, bottom and top, its corners, its frame
    # the sides: the cab's side window (as tall as the windscreen, a narrow pillar between them), the door (or a window
    # opposite it), two windows over the bogie
    for sx in (1, -1):
        ch = side_chart(sx); u0, u1 = sorted((-sx * (Z_S - 1.10), -sx * (Z_S - 0.08)))
        window(P, ch, u0, u1, WS[0], WS[1], WS[2], WS[3])
        items = [('d1', TIP - 3.25, TIP - 2.25)] if sx == door_x else [('w', TIP - 3.20, TIP - 2.28)]
        items += [('w', TIP - 5.05, TIP - 3.42, True), ('w', TIP - 6.90, TIP - 5.27)]
        side_openings(P, sx, items)
        u = -sx * (Z_S - 0.32)   # the indicator, low on the side by the nose
        panel(P, ch, u - 0.07, u + 0.07, 0.75, 0.81, 0.03, 0.006, AMBER)
    nc = nose_chart(); arc = lambda v: nose_arc(v)
    # the windscreen: all round the nose to its corners, in a thin black frame
    wa = lambda v: -(arc(v) - 0.06); wb = lambda v: arc(v) - 0.06
    panel(P, nc, lambda v: wa(v) - 0.01, lambda v: wb(v) + 0.01, WS[0] - 0.01, WS[1] + 0.01, WS[2] + 0.01, 0.008, GLASS, ustep=0.1, vstep=0.18)
    frame(P, nc, wa, wb, WS[0], WS[1], WS[2], WS[3], 0.014, BLACK, step=0.1)
    # wipers, parked: a long one rising from the middle, a short one upright at the right
    bar(P, nc, (-0.30, 1.30), (-0.30 + 1.05 * math.cos(math.radians(57)), 1.30 + 1.05 * math.sin(math.radians(57))), 0.03, 0.03, BLACK)
    bar(P, nc, (0.62, 1.30), (0.66, 2.15), 0.025, 0.03, BLACK)
    # the destination display over it, most of the front's white: the line's number in its blue square, the destination
    panel(P, nc, -0.90, 0.90, 2.71, 3.22, 0.06, 0.007, DISPLAY, ustep=0.1, vstep=0.2)
    frame(P, nc, -0.90, 0.90, 2.71, 3.22, 0.06, 0.025, 0.010, BLACK, step=0.1)
    panel(P, nc, -0.13, 0.13, 2.95, 3.17, 0.02, 0.011, LINE, ustep=0.1)
    letter(P, nc, LINE_NO, 0.0, 3.06, 0.15, 0.013, TEXT, 0.9)
    letter(P, nc, DST, 0.0, 2.82, 0.10, 0.012, TEXT, 0.85)
    # the lamps: a light housing round each lower corner, three lamps in it, a white edge
    for s in (1, -1):
        a0, a1 = 0.26, nose_arc(0.69) + 0.20
        u0, u1 = (a0, a1) if s > 0 else (-a1, -a0)
        panel(P, nc, u0, u1, 0.57, 0.81, 0.11, 0.007, LAMPH, ustep=0.08)
        frame(P, nc, u0, u1, 0.57, 0.81, 0.11, 0.02, 0.008, WHITE, step=0.08, depth=False)
        for j in range(3):
            uc = s * (0.46 + 0.17 * j); disc(P, nc, uc, 0.69, 0.066, 0.009, BLACK); disc(P, nc, uc, 0.69, 0.054, 0.011, lamp)
    # the bumper's seam under them
    bar(P, nc, (-nose_arc(0.5) + 0.15, 0.49), (nose_arc(0.5) - 0.15, 0.49), 0.014, 0.004, BLACK)
    # the roof: a cover behind the raised part, a grille in it
    roof_cover(P, z0 + 0.25, Z_S - 2.6, seams=(z0 + 1.6, z0 + 3.0), grille=(z0 + 2.3, 0.7))
    bogie(P, TIP - 5.16)
    return P

def suspended():
    P = Part('susp'); h = LB / 2
    body(P, -h, h)
    for sx in (1, -1):
        if sx == -1: items = [('d2', 0.78, 2.28), ('w', -0.56, 0.56), ('d2', -2.28, -0.78)]
        else: items = [('w', 0.80, 2.26), ('w', -0.56, 0.56), ('w', -2.26, -0.80)]
        side_openings(P, sx, items)
    roof_cover(P, -h + 0.25, h - 0.25, seams=(-1.0, 1.0), grille=(0.0, 0.8))
    return P

def bogie_module():
    P = Part('bog'); h = LC / 2
    body(P, -h, h)
    for sx in (1, -1): side_openings(P, sx, [('w', 0.10, 1.62), ('w', -1.62, -0.10)])
    roof_cover(P, -h + 0.25, h - 0.25, seams=(0.0,))
    bogie(P, 0.0)
    return P

def pantograph():
    """the single-arm pantograph, raised to a contact wire 5.55 m up; its foot on the bogie module's cover"""
    P = Part('panto'); yr = YSH + RS + 0.16 + 0.006; zh = -0.9                   # the cover's top; the hinge's z
    for x in (-0.35, 0.35):
        for z in (zh - 0.3, zh + 0.45): tube(P, (x, yr - 0.02, z), (x, yr + 0.13, z), 0.055, INSUL, 8, True)
    box(P, -0.42, 0.42, yr + 0.13, yr + 0.18, zh - 0.38, zh - 0.22, PANTO); box(P, -0.42, 0.42, yr + 0.13, yr + 0.18, zh + 0.37, zh + 0.53, PANTO)
    for x in (-0.38, 0.38): box(P, x - 0.04, x + 0.04, yr + 0.13, yr + 0.18, zh - 0.38, zh + 0.53, PANTO)
    hinge = (0.0, yr + 0.24, zh); knee = (0.0, 4.35, zh + 1.5); head = (0.0, 5.50, zh + 0.25)
    for x in (-0.32, 0.32): tube(P, (x, hinge[1], hinge[2]), (x * 0.15, knee[1], knee[2]), 0.035, PANTO)   # the lower arm, a narrow frame
    tube(P, (-0.32, hinge[1], hinge[2]), (0.32, hinge[1], hinge[2]), 0.04, PANTO)
    tube(P, (0.0, hinge[1] + 0.05, hinge[2] + 0.25), (0.0, knee[1] - 0.3, knee[2] - 0.2), 0.018, PANTO)  # its push rod
    for x in (-0.05, 0.05): tube(P, (x, knee[1], knee[2]), (x * 5, head[1] - 0.05, head[2]), 0.028, PANTO)  # the upper arm
    for dz in (-0.12, 0.12):  # the head: two collector strips, horns bent down at their ends
        z = head[2] + dz; tube(P, (-0.62, head[1], z), (0.62, head[1], z), 0.03, PANTO)
        for s in (1, -1):
            tube(P, (s * 0.62, head[1], z), (s * 0.82, head[1] - 0.08, z), 0.025, PANTO)
            tube(P, (s * 0.82, head[1] - 0.08, z), (s * 0.9, head[1] - 0.22, z), 0.022, PANTO)
    for x in (-0.25, 0.25): tube(P, (x, head[1] - 0.02, head[2] - 0.12), (x, head[1] - 0.02, head[2] + 0.12), 0.02, PANTO)
    return P

def bellows():
    """the bellows between two modules: a rounded box a little inside the bodies, folded every few centimetres"""
    P = Part('bellows'); L = GAP + 0.12; M = 8; yc = 1.82
    def ring(d):
        hw, y0, y1, r = 1.13 - d, 0.40 + d, 3.24 - d, 0.24 - d
        half = [(0.0, y0), (hw - r, y0)] + [(hw - r + r * math.cos(math.radians(a)), y0 + r + r * math.sin(math.radians(a))) for a in (-60, -30, 0)]
        half += [(hw, y1 - r)] + [(hw - r + r * math.cos(math.radians(a)), y1 - r + r * math.sin(math.radians(a))) for a in (30, 60, 90)] + [(0.0, y1)]
        return half + [(-x, y) for x, y in reversed(half[1:-1])]
    rings = []
    for j in range(M + 1):
        z = -L / 2 + L * j / M; rings.append([P.v((x, y, z)) for x, y in ring(0.0 if j % 2 == 0 else 0.045)])
    base = ring(0.0); n = len(base)
    for j in range(M):
        for k in range(n):
            k1 = (k + 1) % n; out = ((base[k][0] + base[k1][0]) / 2, (base[k][1] + base[k1][1]) / 2 - yc, 0)
            P.f((rings[j][k], rings[j][k1], rings[j + 1][k1], rings[j + 1][k]), BELLOWS, out, False)
    return P

# ---------------------------------------------------------------- the train
D1 = LA + GAP / 2
TRAIN = []   # (part, a, b, extra): front to back, a and b the reference points (m from the nose)
d = 0.0
for nm, L, extra in [('cabF', LA + GAP / 2, None), ('susp', LB + GAP, None), ('bog', LC + GAP, 'panto'), ('susp', LB + GAP, None),
                     ('bog', LC + GAP, None), ('susp', LB + GAP, None), ('cabR', LA + GAP / 2, None)]:
    TRAIN.append((nm, round(d, 4), round(d + L, 4), extra)); d += L
LENGTH = round(d, 4)
JOINTS = [b for _, _, b, _ in TRAIN[:-1]]

def build():
    parts = {}
    parts['cabF'] = cab('cabF', -1, HEAD)
    r = cab('cabR', 1, TAIL)  # the rear cab: built nose first with its door on the left, then turned round
    bmesh.ops.rotate(r.bm, verts=r.bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, 'Z'))
    parts['cabR'] = r
    parts['susp'] = suspended(); parts['bog'] = bogie_module(); parts['panto'] = pantograph(); parts['bellows'] = bellows()
    return parts

# ---------------------------------------------------------------- Blender meshes, the export
def materials():
    mats = []
    for k, h in enumerate(PAL):
        m = bpy.data.materials.new('flexity_' + PAL_NAMES[k]); m.use_nodes = True
        rgb = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
        bsdf = m.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Base Color'].default_value = (*lin, 1.0)
        bsdf.inputs['Roughness'].default_value = {GLASS: 0.06, BLUE: 0.3, WHITE: 0.3, BAND: 0.35, DISPLAY: 0.2}.get(k, 0.55)
        if k in (WHEEL, PANTO): bsdf.inputs['Metallic'].default_value = 0.6
        if k in (HEAD, TAIL, AMBER):
            bsdf.inputs['Emission Color'].default_value = (*lin, 1.0); bsdf.inputs['Emission Strength'].default_value = 1.5
        if k == TEXT:
            bsdf.inputs['Emission Color'].default_value = (*lin, 1.0); bsdf.inputs['Emission Strength'].default_value = 0.6
        mats.append(m)
    return mats

def to_mesh(P, mats):
    bmesh.ops.triangulate(P.bm, faces=P.bm.faces[:])
    # where the nose's roof rows close on its middle, both halves leave the same sliver standing in the plane x = 0
    bmesh.ops.delete(P.bm, geom=[f for f in P.bm.faces if all(abs(v.co.x) < 1e-6 for v in f.verts)], context='FACES')
    smooth = [f.smooth for f in P.bm.faces]
    me = bpy.data.meshes.new(P.name); P.bm.to_mesh(me)
    for m in mats: me.materials.append(m)
    me.set_sharp_from_angle(angle=math.radians(38))
    for p, s in zip(me.polygons, smooth):
        if not s: p.use_smooth = False
    me.update()
    return me

def b64(b): return base64.b64encode(b).decode('ascii')

def export_part(me):
    """the mesh as the game reads it: vertices split by normal and colour, mm, normals /127, a colour per triangle"""
    cn = me.corner_normals; idx = {}; V, N, I, C = [], [], [], []
    for p in me.polygons:
        tri = []
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co; n = cn[li].vector
            g = G(co); gn = (n.x, n.z, -n.y)
            key = (round(g[0] * 1000), round(g[1] * 1000), round(g[2] * 1000), round(gn[0] * 127), round(gn[1] * 127), round(gn[2] * 127), p.material_index)
            if key not in idx: idx[key] = len(V); V.append(key[:3]); N.append(key[3:6])
            tri.append(idx[key])
        I.append(tri); C.append(p.material_index)
    assert len(V) < 65536, (me.name, len(V))
    return {'v': b64(struct.pack('<%dh' % (len(V) * 3), *[c for v in V for c in v])),
            'n': b64(struct.pack('<%db' % (len(N) * 3), *[c for n in N for c in n])),
            'i': b64(struct.pack('<%dH' % (len(I) * 3), *[c for t in I for c in t])),
            'c': b64(bytes(C))}, len(V), len(I)

def assemble(meshes):
    """the straight tram in the scene, its nose at +z (Blender -Y), centred"""
    col = bpy.data.collections.new('Flexity'); bpy.context.scene.collection.children.link(col)
    obs = []
    def put(me, name, zc):
        ob = bpy.data.objects.new(name, me); ob.location = B((0, 0, zc)); col.objects.link(ob); obs.append(ob); return ob
    for k, (nm, a, b, extra) in enumerate(TRAIN):
        zc = LENGTH / 2 - (a + b) / 2; ob = put(meshes[nm], '%d_%s' % (k + 1, nm), zc)
        if extra:
            ch = bpy.data.objects.new('%d_%s' % (k + 1, extra), meshes[extra]); ch.parent = ob; col.objects.link(ch); obs.append(ch)
    for k, j in enumerate(JOINTS): put(meshes['bellows'], 'bellows_%d' % (k + 1), LENGTH / 2 - j)
    return obs

# ---------------------------------------------------------------- previews
VIEWS = {  # name: (camera, target, lens mm, or an orthographic scale)
    'front34': ((-6.6, 2.6, 28.5), (-0.4, 1.9, 17.0), 32, None),
    'rear34': ((-6.0, 3.4, -28.0), (-0.4, 1.9, -17.0), 32, None),
    'side_doors': ((-60.0, 1.9, 0.0), (0.0, 1.9, 0.0), None, 45.0),
    'side_left': ((60.0, 1.9, 0.0), (0.0, 1.9, 0.0), None, 45.0),
    'front': ((0.0, 2.0, 40.0), (0.0, 2.0, 0.0), 85, None),
    'game': ((-13.0, 19.0, 26.0), (0.0, 1.0, 9.0), 40, None),
    'top': ((0.0, 60.0, 0.001), (0.0, 0.0, 0.0), None, 46.0),
}

def setup_render():
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs['Color'].default_value = (0.62, 0.68, 0.82, 1); bg.inputs['Strength'].default_value = 0.9
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.2; sun.angle = math.radians(4)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(42), math.radians(8), math.radians(-35))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    return co

def render(co, view, path, res=None):
    pos, tgt, lens, ortho = VIEWS[view]; cam = co.data
    if ortho: cam.type = 'ORTHO'; cam.ortho_scale = ortho
    else: cam.type = 'PERSP'; cam.lens = lens
    co.location = B(pos); d = B(tgt) - B(pos)
    co.rotation_euler = (0, 0, math.pi / 2) if view == 'top' else d.to_track_quat('-Z', 'Y').to_euler()
    sc = bpy.context.scene
    if res: sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.image_settings.file_format = 'JPEG' if path.endswith('.jpg') else 'PNG'
    if path.endswith('.jpg'): sc.render.image_settings.quality = 86
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('rendered', path)

# ---------------------------------------------------------------- main
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = materials(); parts = build(); meshes = {nm: to_mesh(P, mats) for nm, P in parts.items()}
    data, tot = {}, 0
    for nm, me in meshes.items():
        data[nm], nv, nt = export_part(me); print('%-8s %6d vertices %6d triangles' % (nm, nv, nt))
    for nm, a, b, extra in TRAIN: tot += len(meshes[nm].polygons) + (len(meshes[extra].polygons) if extra else 0)
    tot += len(JOINTS) * len(meshes['bellows'].polygons); print('the whole tram: %d triangles, %.2f m' % (tot, LENGTH))
    D = {'pal': PAL, 'len': LENGTH, 'gap': GAP, 'box': {'hx': W2, 'hy': 1.8}, 'parts': data,
         'train': [[nm, a, b] + ([extra] if extra else []) for nm, a, b, extra in TRAIN], 'joints': JOINTS}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// Zürich\'s Flexity tram (VBZ Be 6/8), modelled in Blender by tools/zh2_flexity.py: never edit by hand, run the\n')
        f.write('// tool. Its header gives the format; zh2Flexity and zh2FlexityPose (src/c9_zurich2.js) build it and pose it on a track.\n')
        f.write('// %d triangles a tram, %.2f m long.\n' % (tot, LENGTH))
        f.write('const ZH2_FLEXITY = ' + json.dumps(D, separators=(',', ':')) + ';\n')
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')
    obs = assemble(meshes)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    import addon_utils; addon_utils.enable('io_scene_gltf2', default_set=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=False, export_yup=True, export_apply=True, export_texcoords=False)
    print('wrote', GLB, os.path.getsize(GLB), 'bytes')
    if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
    if opt.get('render') or opt.get('preview'):
        co = setup_render()
        if opt.get('preview'): render(co, 'front34', os.path.abspath(opt['preview']), (1280, 720))
        if opt.get('render'):
            os.makedirs(opt['render'], exist_ok=True)
            for v in (opt.get('views') or ','.join(VIEWS)).split(','): render(co, v, os.path.join(os.path.abspath(opt['render']), v + '.png'), (1600, 900))

main()
