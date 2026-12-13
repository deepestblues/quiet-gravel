"""Zürich's Flexity tram (VBZ Be 6/8, Alstom Flexity Zürich), modelled in Blender to the measurements of Alstom's data
sheet: writes the game's asset src/c9_zurich2_flexity.js (ZH2_FLEXITY, drawn by zh2Flexity in src/c9_zurich2.js) and
models/zurich/flexity.glb (the same tram, straight, for Blender, three.js or tools/glb2qg.js).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_flexity.py [--render DIR [--views a,b]] [--blend FILE] [--preview FILE.jpg]
  or, with Blender installed:
    blender -b -P tools/zh2_flexity.py -- [--render DIR] [--blend FILE] [--preview FILE.jpg]

--render DIR renders previews (Cycles, CPU) into DIR (VIEWS below: three-quarter views, both sides, the front, the
game's camera, the roof); --preview FILE renders the front three-quarter view alone as a JPEG (models/zurich/flexity.jpg
is one); --blend FILE saves the Blender scene (the straight tram, a material per palette colour; its collection marked as an
asset, so Blender's asset browser lists it). --check DIR renders
the side (doors), the roof and the front orthographically at the data sheet drawing's scale (side_2x.png etc., 14.66 mm
a pixel, the nose at the right as there), to lay over the drawing and compare.

Where the numbers come from: "Flexity Zürich, Datenblatt" (Alstom, 12.2023, flexity-zuerich-fact-sheet-de.pdf), page 2:
its table (42.8 m long, 2.4 m wide, 2 single and 6 double doors, 100 % low floor, entry 350 mm, gauge 1000 mm, three
motor bogies and one trailer bogie) and its dimensioned drawing: the side view with the doors (bogie centres 4885 +
3 x 11030 + 4885 = 42860 mm, wheelbase 1850, wheels 640), the plan (modules 7190, 6420, 4610, 6420, 4610, 6420, 7190
joint to joint) and both end views (3570 mm over the cab's roof, 2400 wide). Everything else was measured off that
drawing in pixels (29.31 mm a pixel on the side view and the plan, 29.26 on the end views; heights from the rails'
top): the doors' and windows' places and sizes, the bellows (0.82 m between two bodies), the skirt over each bogie, the
roof's height (3435 mm; the cab's raised hood 3580), the nose's plan (a superellipse fitted to the plan's outline,
1.5 cm rms) and how it leans back with height, the windscreen, the wrap-round destination display, the lamp housings,
the pantograph's arms. The livery and what the drawing doesn't show (the doorless left side: windows where the doors
are) come from the data sheet's photos: VBZ blue below a white line at the windows' foot, a dark window band, white
above, light grey bellows.

The tram: a one-way tram, its doors on the right only. Modules front to back: the cab A (its bogie 4.885 m behind the
nose), the suspended B, the bogie module C (the pantograph on the first), B, C, B and the rear cab A (the front cab
turned round, red lamps, no wiper). Between them six bellows.

Everything is built from numbers here (bmesh). The body is one cross-section (a rounded underside, the side upright
to the white line, then leaning in by 9 cm to the roof's rounded edge, a flat roof) run along each module; over a bogie
the side stops at the skirt (0.76 m) and the bogie shows under it. The cab's nose is that cross-section swept round
the nose's plan, each row reaching less far forward the higher it is (the rake), the roof rounded over the front; the
cab's hood rises 0.145 m over its last 2 m. Windows, doors, the windscreen, the displays, the lamps and the lettering
are geometry laid a few millimetres over the body (decals with depth), through charts: (u, v) on a surface to a point
and a normal; on the cab one chart runs from the middle of the nose round onto the side (u the arc length round the
plan at that height), so a feature placed by its distance from the nose in the side view stays upright there. The
lettering is Blender's own font (Bfont), so every run makes the same mesh.

Frame: the game's, per part: x left (the doors are on -x, the tram's right), y up from the rail's top, z forward (the
front cab's nose at +z); in Blender (x, -z, y), Z up. Each part's origin is the middle of its two reference points on
the track (the nose's tip or a joint), so a module is placed by putting its two ends on the track.

ZH2_FLEXITY = { pal: ['#rrggbb', ...], len (m), gap (m between bodies), box: { hx, hy } (a module's half width and
  half height, from the rail up),
  parts: { <name>: { v: base64 Int16 x, y, z in mm, n: base64 Int8 normals x, y, z (/127), i: base64 Uint16 triangles,
           c: base64 Uint8 palette index per triangle } },   cabF, susp, bog, cabR, panto (on the first bogie module),
           bellows (at each joint); and each module's displays for each line, <name>@<line> (cabF@6, bog@9 ...): the
           line's square and the lettering, in the module's frame, drawn as a child of it
  train: [[part, a, b, extra?], ...]  front to back, a and b the part's reference points in metres from the nose,
  joints: [d, ...] the joints' distances from the nose, lines: [line, ...] the lines it can show (the first the
  default: the GLB's) }

The displays (LINES): one tram, any of these lines. The line's square, its number and the destination on the front,
rear and side displays are parts of their own (Part.signs), built once per line; the modules themselves are the same for
every line.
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
PAL = ['#2366c4',  # 0 VBZ blue, below the white line
       '#eef1f3',  # 1 white: the body above the window band, the line under it
       '#1d2532',  # 2 the window band (dark: the glazing's surround)
       '#d3d9dd',  # 3 roof
       '#e2e6e9',  # 4 roof covers
       '#4c6175',  # 5 glass
       '#121416',  # 6 black: window rubbers, seams, wipers
       '#2b2e31',  # 7 underframe, bogie frames
       '#3a3f46',  # 8 the modules' ends
       '#5a5e63',  # 9 wheels
       '#101215',  # 10 the displays
       '#be8543',  # 11 the line number's square (line 6: its ochre brown)
       '#f4f2ea',  # 12 lettering (the displays' LEDs)
       '#e4e8eb',  # 13 lamp housings
       '#fff3d2',  # 14 headlights
       '#d22a30',  # 15 tail lights
       '#e0a040',  # 16 indicators
       '#26292c',  # 17 pantograph
       '#d9d2bf',  # 18 insulators
       '#6a737c',  # 19 roof grilles
       '#9aa0a6',  # 20 bellows
       '#4d5258',  # 21 the bellows' folds
       '#33373c',  # 22 bogie skirts
       '#7d5aa6']  # 23 line 9's square (its violet)
(BLUE, WHITE, BAND, ROOF, COVER, GLASS, BLACK, UNDER, ENDS, WHEEL, DISPLAY, LINE, TEXT, LAMPH, HEAD, TAIL, AMBER, PANTO,
 INSUL, GRILLE, BELLOWS, FOLD, SKIRT, LINE9) = range(24)
PAL_NAMES = ['blue', 'white', 'band', 'roof', 'cover', 'glass', 'black', 'under', 'ends', 'wheel', 'display', 'line',
             'text', 'lamp_housing', 'headlight', 'tail_light', 'indicator', 'pantograph', 'insulator', 'grille',
             'bellows', 'fold', 'skirt', 'line_9']

# ---------------------------------------------------------------- the tram's numbers (metres), from the data sheet
LENGTH = 42.86
MODS = [('cabF', 7.19, None), ('susp', 6.42, None), ('bog', 4.61, 'panto'), ('susp', 6.42, None), ('bog', 4.61, None),
        ('susp', 6.42, None), ('cabR', 7.19, None)]   # front to back, joint to joint (a cab: nose to joint)
GAP = 0.82          # between two bodies: the bellows (each body ends 0.41 m short of its joint)
BOGIE_A = 4.885     # a cab's bogie behind its nose; a C module's under its middle (bogies 11.03 m apart)
WHEELBASE, WHEEL_R, GAUGE = 1.85, 0.32, 1.0
CUT = 1.28          # the skirt's opening over a bogie, either way from its centre
W2 = 1.20           # half the width, below the white line
LEAN = 0.09         # the side leans in by this much from the white line to the roof's edge
YB, RB = 0.25, 0.10                   # the underside over the rails, its rounding into the side
Y_SKIRT = 0.76                        # the side's foot over a bogie
Y_BLUE, Y_LINE, Y_BAND = 1.15, 1.21, 2.63   # tops of the blue, the white line, the window band
Y_SEAM = 3.03                         # the side's top: the roof's fairing above it
Y_SH, RSX, RSY = 3.305, 0.125, 0.13   # where the side turns into the roof's edge, its radii: the roof at 3.435
H_SH, HRX, HRY = 3.46, 0.30, 0.12     # the cab's hood: the roof at 3.58
HOOD = (2.00, 1.00)                   # the hood rises between these distances from the nose
FRONT_R = 0.20                        # the round over the front's top
D0, NP, NQ = 2.20, 3.15, 2.25         # the nose's plan: x = W (1 - t^NQ)^(1/NP), t = (D0 - d) / D0, d from the tip
RAKE = [(1.10, 0.0), (1.21, 0.025), (1.55, 0.095), (2.35, 0.225), (3.14, 0.345), (3.46, 0.40)]  # the front set back
SIDE_Y = [0.55, Y_SKIRT, 0.86, 1.065, 1.10, Y_BLUE, Y_LINE, 1.55, 1.95, 2.35, Y_BAND, 2.79, Y_SEAM]   # the side's rows
NOSE_K = 26         # the nose's columns, side to tip
GLASS_Y = (1.26, 2.56)                # side windows and doors: bottom and top
FLEET = '4002'
# the lines it shows (number, destination, the square's colour), the first the default (the GLB's): line 6 down from the
# Zoo past the ETH (the Gloriarank's hairpin); line 9 up Rämistrasse to Hirzenbach (the Tannenstrasse corner); line 6 the
# other way, up Tannenstrasse from Haldenegg to the Zoo (6z: the tram coming towards you before the Polyterrasse's cut)
LINES = {'6': ('6', 'BAHNHOF ENGE', LINE), '9': ('9', 'HIRZENBACH', LINE9), '6z': ('6', 'ZOO', LINE)}
CUR = LINES['6']   # the line being built (build)
DEF = next(iter(LINES))   # the default line
TOP = Y_SH + RSY

# the modules' bodies, in their own frames (z forward, origin halfway between the two reference points)
HALF_A = 7.19 / 2; TIP = HALF_A                       # a cab's nose at z = TIP
Z_S = TIP - D0                                        # where the cab's side ends and the nose begins
def zA(d): return TIP - d                             # a cab's z from the distance to its nose

# ---------------------------------------------------------------- building geometry (game frame in, Blender frame out)
def B(p): return Vector((p[0], -p[2], p[1]))
def G(v): return (v.x, v.z, -v.y)
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def lerp(a, b, t): return a + (b - a) * t
def smooth(t): t = min(1.0, max(0.0, t)); return t * t * (3 - 2 * t)
def norm(v): L = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2) or 1; return (v[0] / L, v[1] / L, v[2] / L)
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

class Part:
    """a bmesh in the game's frame: faces carry a palette index and whether they are shaded smooth"""
    def __init__(s, name): s.name = name; s.bm = bmesh.new(); s.cache = {}; s.sign = None
    def signs(s):  # the part's displays' content (the line's square, the lettering): a part of its own, one per line
        if s.sign is None: s.sign = Part(s.name + '@')
        return s.sign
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

def box(P, x0, x1, y0, y1, z0, z1, m, smooth=False, skip=()):
    c = [P.v((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    ix = lambda i, j, k: c[i * 4 + j * 2 + k]
    for nm, quad, out in [('-x', (ix(0, 0, 0), ix(0, 1, 0), ix(0, 1, 1), ix(0, 0, 1)), (-1, 0, 0)), ('+x', (ix(1, 0, 0), ix(1, 1, 0), ix(1, 1, 1), ix(1, 0, 1)), (1, 0, 0)),
                          ('-y', (ix(0, 0, 0), ix(1, 0, 0), ix(1, 0, 1), ix(0, 0, 1)), (0, -1, 0)), ('+y', (ix(0, 1, 0), ix(1, 1, 0), ix(1, 1, 1), ix(0, 1, 1)), (0, 1, 0)),
                          ('-z', (ix(0, 0, 0), ix(1, 0, 0), ix(1, 1, 0), ix(0, 1, 0)), (0, 0, -1)), ('+z', (ix(0, 0, 1), ix(1, 0, 1), ix(1, 1, 1), ix(0, 1, 1)), (0, 0, 1))]:
        if nm not in skip: P.f(quad, m, out, smooth)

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

def cylinder_x(P, xc, yc, zc, r, w, m, n=16, cap=None):
    """a wheel: a disc of radius r, w thick, its axle along x"""
    ra = [P.v((xc - w / 2, yc + r * math.cos(2 * math.pi * k / n), zc + r * math.sin(2 * math.pi * k / n))) for k in range(n)]
    rb = [P.v((xc + w / 2, yc + r * math.cos(2 * math.pi * k / n), zc + r * math.sin(2 * math.pi * k / n))) for k in range(n)]
    for k in range(n):
        a = 2 * math.pi * (k + 0.5) / n
        P.f((ra[k], ra[(k + 1) % n], rb[(k + 1) % n], rb[k]), m, (0, math.cos(a), math.sin(a)))
    P.f(ra, cap if cap is not None else m, (-1, 0, 0), False); P.f(rb, cap if cap is not None else m, (1, 0, 0), False)

# ---------------------------------------------------------------- the body's shape
def hw(y):
    """the side's half width at height y: upright to the white line, then leaning in"""
    if y <= Y_LINE: return W2
    return W2 - LEAN * min(1.0, (y - Y_LINE) / (H_SH - Y_LINE)) ** 1.5

def d_tip(y):
    """how far the front is set back from the nose's tip at height y (the rake)"""
    if y <= RAKE[0][0]: return 0.0
    for (y0, d0), (y1, d1) in zip(RAKE, RAKE[1:]):
        if y <= y1: return lerp(d0, d1, (y - y0) / (y1 - y0))
    return RAKE[-1][1] + (y - RAKE[-1][0]) * 0.15

def hood(d):
    """the cab's hood, 0 behind it, 1 where it is up, by the distance d from the nose"""
    return smooth((HOOD[0] - d) / (HOOD[0] - HOOD[1]))

def shoulder(h):
    """the roof's edge at hood h: where the side ends, its radii"""
    return lerp(Y_SH, H_SH, h), lerp(RSX, HRX, h), lerp(RSY, HRY, h)

def half_profile(h=0.0):
    """the cross-section's half (x >= 0), from the bottom's middle round to the roof's: (x, y, kind, angle)"""
    ysh, rx, ry = shoulder(h)
    P = [(0.0, YB, 'bot', 0), (W2 - RB, YB, 'bot', 0)]
    for k in (1, 2, 3):
        a = math.radians(-90 + 30 * k); P.append((W2 - RB + RB * math.cos(a), YB + RB + RB * math.sin(a), 'brnd', a))
    for y in SIDE_Y + [ysh]: P.append((hw(y), y, 'side', 0))
    cx = hw(ysh) - rx
    for k in range(1, 7):
        a = math.radians(15 * k); P.append((cx + rx * math.cos(a), ysh + ry * math.sin(a), 'shld', a))
    P += [(cx * 0.5, ysh + ry, 'roof', 0), (0.0, ysh + ry, 'roof', 0)]
    return P

NROWS = len(half_profile())
R_SKIRT = [k for k, r in enumerate(half_profile()) if r[2] == 'side' and abs(r[1] - Y_SKIRT) < 1e-9][0]

def row_depth(row, h):
    """how far forward of Z_S the nose reaches on this row"""
    x, y, kind, a = row
    if kind == 'side': return D0 - d_tip(y)
    if kind == 'brnd': return D0 - RB * (1 - math.cos(a))
    if kind == 'bot': return D0 - RB
    ysh = shoulder(h)[0]
    if kind == 'shld': return D0 - d_tip(ysh) - FRONT_R * (1 - math.cos(a))
    return D0 - d_tip(ysh) - FRONT_R

def se(th):
    """the nose's plan at parameter th (0 the side, pi/2 the tip): (x / W, forward / depth)"""
    return max(0.0, math.cos(th)) ** (2 / NP), max(0.0, math.sin(th)) ** (2 / NQ)

def nose_point(r, th):
    """row r of the cab's cross-section swept round the nose to th; the hood's rise found by a few steps"""
    X, T = se(th); h = 0.0
    for _ in range(5):
        row = half_profile(h)[r]; z = Z_S + row_depth(row, h) * T; h = hood(TIP - z)
    return (row[0] * X, row[1], z)

def body_colour(c, n):
    """a body face's colour, by where it is"""
    if n[1] < -0.7: return UNDER
    if n[1] > 0.55 and c[1] > Y_SH: return ROOF
    if c[1] < Y_BLUE: return BLUE
    if c[1] < Y_LINE: return WHITE
    if c[1] < Y_BAND: return BAND
    return WHITE

def body(P, z0, z1, cuts=(), nose=False):
    """the shell from z0 to z1 (both ends capped), or with nose=True from z0 to the nose's tip; cuts: (za, zb) where
    the side stops at the skirt and a bogie shows under it"""
    zs = sorted(set([z0] + [z for c in cuts for z in c] + ([Z_S] if nose else [z1])))
    cols = [[(x, y, z) for x, y, _, _ in half_profile(0.0)] for z in zs]
    cut = lambda za, zb: any(a - 1e-6 <= za and zb <= b + 1e-6 for a, b in cuts)
    segs = [cut(zs[i], zs[i + 1]) for i in range(len(zs) - 1)]
    if nose:
        for k in range(1, NOSE_K + 1):
            th = math.pi / 2 * (k / NOSE_K) ** 0.85; cols.append([nose_point(r, th) for r in range(NROWS)]); segs.append(False)
    zc_hi = (Z_S - 0.6) if nose else z1 - 0.4
    for sx in (1, -1):
        grid = [[P.vc((sx * x, y, z)) for x, y, z in col] for col in cols]
        for i in range(len(grid) - 1):
            for j in range(NROWS - 1):
                if segs[i] and j < R_SKIRT: continue
                q = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
                cen = [sum(G(v.co)[a] for v in q) / 4 for a in range(3)]
                ax = (0, 1.8, min(zc_hi, max(z0 + 0.4, cen[2])))
                f = P.f(q, WHITE, sub(cen, ax))
                if f: f.normal_update(); f.material_index = body_colour(cen, (f.normal.x, f.normal.z, -f.normal.y))
    ring = lambda col: [P.vc(p) for p in col] + [P.vc((-x, y, z)) for x, y, z in reversed(col[1:-1])]
    # the ends: the cross-section closed by a face (dark: the bellows' side)
    for i, out in ([(0, -1)] if nose else [(0, -1), (len(zs) - 1, 1)]):
        P.f(ring(cols[i]), ENDS, (0, 0, out), False)
    # over a bogie: the underside at the skirt's foot, and the steps down to the full section at its ends
    for i, s in enumerate(segs):
        if not s: continue
        a, b = cols[i], cols[i + 1]; x = a[R_SKIRT][0]; y = Y_SKIRT
        P.f([P.vc((x, y, a[0][2])), P.vc((-x, y, a[0][2])), P.vc((-x, y, b[0][2])), P.vc((x, y, b[0][2]))], UNDER, (0, -1, 0), False)
        for col, out in ((a, 1), (b, -1)):
            low = col[:R_SKIRT + 1]
            pts = [P.vc(p) for p in low] + [P.vc((-x2, y2, z2)) for x2, y2, z2 in reversed(low[1:])]
            P.f(pts, BLUE, (0, 0, out), False)

# ---------------------------------------------------------------- charts: (u, v) on a surface to (point, normal)
# u runs to the right of someone looking at the surface, v up; off is the height over the surface
def side_chart(sx):
    """the side of a straight module at x = sx * hw(v): u = -sx * z"""
    def pt(u, v, off):
        e = 0.01; dx = (hw(v + e) - hw(v - e)) / (2 * e); L = math.hypot(1, dx); nx, ny = 1 / L, -dx / L
        return ((sx * (hw(v) + off * nx), v + off * ny, -sx * u), (sx * nx, ny, 0))
    return pt

_tabs = {}
def nose_table(v):
    """the nose's plan at height v, from the tip round to the side: [(arc length, x, z)]"""
    k = round(v, 4)
    if k in _tabs: return _tabs[k]
    W, D = hw(v), D0 - d_tip(v); n = 500; tab = []; acc = 0.0; p0 = None
    for j in range(n + 1):
        X, T = se(math.pi / 2 * (1 - j / n) ** 1.0); p = (W * X, Z_S + D * T)
        if p0: acc += math.hypot(p[0] - p0[0], p[1] - p0[1])
        tab.append((acc, p[0], p[1])); p0 = p
    _tabs[k] = tab; return tab

def _bisect(tab, key, val):
    lo, hi = 0, len(tab) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if key(tab[mid]) <= val: lo = mid
        else: hi = mid
    return lo, hi

def nose_xz(u, v):
    """the cab's surface at arc u from the nose's middle (+ to +x), height v: (x, z)"""
    tab = nose_table(v); a = abs(u)
    if a >= tab[-1][0]: x, z = hw(v), Z_S - (a - tab[-1][0])
    else:
        lo, hi = _bisect(tab, lambda r: r[0], a); s0, x0, z0 = tab[lo]; s1, x1, z1 = tab[hi]; t = (a - s0) / max(1e-9, s1 - s0)
        x, z = lerp(x0, x1, t), lerp(z0, z1, t)
    return (x if u >= 0 else -x, z)

def cab_chart():
    """the cab seen from the front and round onto its sides: u the arc length round the plan at height v from the
    middle (+ to +x), on past the nose along the side; v the height (the upright part of the front and the sides)"""
    def pos(u, v): x, z = nose_xz(u, v); return (x, v, z)
    def pt(u, v, off):
        p = pos(u, v); e = 0.004
        tu = sub(pos(u + e, v), pos(u - e, v)); tv = sub(pos(u, v + e), pos(u, v - e))
        n = norm(cross(tv, tu))
        if dot(n, (p[0], 0, p[2] - (Z_S - 3.0))) < 0: n = (-n[0], -n[1], -n[2])
        return ((p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off), n)
    return pt

def u_at_d(v, d):
    """the cab chart's |u| at height v of the point d metres behind the nose's tip (as the side view measures)"""
    tab = nose_table(v); z = TIP - d
    if z <= Z_S: return tab[-1][0] + (Z_S - z)
    if z >= tab[0][2]: return 0.0
    lo, hi = _bisect(tab, lambda r: -r[2], -z); s0, _, z0 = tab[lo]; s1, _, z1 = tab[hi]
    return lerp(s0, s1, (z - z0) / (z1 - z0) if z1 != z0 else 0)

def u_at_x(v, x):
    """the cab chart's |u| at height v where the nose is x from the middle (as the end view measures)"""
    tab = nose_table(v)
    if x >= tab[-1][1]: return tab[-1][0]
    lo, hi = _bisect(tab, lambda r: r[1], x); s0, x0, _ = tab[lo]; s1, x1, _ = tab[hi]
    return lerp(s0, s1, (x - x0) / (x1 - x0) if x1 != x0 else 0)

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
    """a rounded rectangle laid over a surface; u0, u1 may be functions of v (an edge that keeps upright on the nose)"""
    U0, U1 = ext(u0), ext(u1)
    rows = rr_rows(v0, v1, r, vstep); width = max(U1(v) - U0(v) for v in rows)
    nc = 1 if not ustep else max(1, math.ceil(width / ustep))
    grid = []
    for v in rows:
        i = min(rr_inset(v, v0, v1, r), (U1(v) - U0(v)) / 2 - 1e-4); a, b = U0(v) + i, U1(v) - i
        grid.append([P.v(ch(lerp(a, b, c / nc), v, off)[0]) for c in range(nc + 1)])
    for j in range(len(rows) - 1):
        for c in range(nc):
            vc = (rows[j] + rows[j + 1]) / 2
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

def bar(P, ch, a, b, w, off, m, steps=1):
    """a flat strip w wide from a to b, (u, v) points, in steps pieces (to follow a curved surface)"""
    du, dv = b[0] - a[0], b[1] - a[1]; L = math.hypot(du, dv) or 1; pu, pv = -dv / L * w / 2, du / L * w / 2
    for s in range(steps):
        p, q = (lerp(a[0], b[0], s / steps), lerp(a[1], b[1], s / steps)), (lerp(a[0], b[0], (s + 1) / steps), lerp(a[1], b[1], (s + 1) / steps))
        quad = [(p[0] + pu, p[1] + pv), (q[0] + pu, q[1] + pv), (q[0] - pu, q[1] - pv), (p[0] - pu, p[1] - pv)]
        P.f([P.v(ch(u, v, off)[0]) for u, v in quad], m, ch((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, off)[1], False)

def vbar(P, ch, uf, v0, v1, w, off, m, step=0.4):
    """an upright strip w wide at u = uf(v) from v0 to v1 (a seam that keeps upright on the nose)"""
    U = ext(uf); n = max(1, math.ceil((v1 - v0) / step))
    for s in range(n):
        va, vb_ = lerp(v0, v1, s / n), lerp(v0, v1, (s + 1) / n)
        q = [(U(va) - w / 2, va), (U(va) + w / 2, va), (U(vb_) + w / 2, vb_), (U(vb_) - w / 2, vb_)]
        P.f([P.v(ch(u, v, off)[0]) for u, v in q], m, ch(U((va + vb_) / 2), (va + vb_) / 2, off)[1], False)

_font = {}
def lettering(text, h, cond=1.0):
    """a line of capitals in Blender's own font as triangles in (u, v), centred on (0, 0), cap height h"""
    k = (text, h, cond)
    if k in _font: return _font[k]
    cu = bpy.data.curves.new('txt', 'FONT'); cu.body = text; cu.size = 1.0; cu.align_x = 'CENTER'; cu.resolution_u = 3
    cu.offset = 0.0; cu.extrude = 0.0; cu.fill_mode = 'FRONT'
    ob = bpy.data.objects.new('txt', cu); bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    ys = [v.co.y for v in bm.verts]; y0, y1 = min(ys), max(ys); s = h / (y1 - y0)
    tris = [[((v.co.x) * s * cond, (v.co.y - (y0 + y1) / 2) * s) for v in f.verts] for f in bm.faces if f.normal.z > 0]
    bm.free(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
    _font[k] = tris; return tris

def letter(P, ch, text, uc, vc, h, off, m, cond=1.0):
    for tri in lettering(text, h, cond):
        vs = [P.v(ch(uc + u, vc + v, off)[0]) for u, v in tri]
        P.f(vs, m, ch(uc, vc, off)[1], False)

def text_width(text, h, cond=1.0):
    us = [u for tri in lettering(text, h, cond) for u, _ in tri]; return max(us) - min(us)

# ---------------------------------------------------------------- windows, doors, displays
def window(P, ch, u0, u1, v0=GLASS_Y[0], v1=GLASS_Y[1], r=0.12, fw=0.04, display=False):
    """a side window: the glass a little over the band, a black rubber round it standing further out; display: the
    line and destination display along the glass's top (the line's square at its left, as the drawing has it)"""
    panel(P, ch, ext(u0), ext(u1), v0, v1, r, 0.007, GLASS, ustep=0.4 if callable(u0) else None)
    frame(P, ch, u0, u1, v0, v1, r, fw, 0.014, BLACK)
    if display:
        U0, U1 = ext(u0), ext(u1); a0 = lambda v: U0(v) + 0.05; a1 = lambda v: U1(v) - 0.05; vd0, vd1 = 2.12, 2.41
        panel(P, ch, a0, a1, vd0, vd1, 0.02, 0.010, DISPLAY, ustep=0.3)
        vm = (vd0 + vd1) / 2; ul = a0(vm) + 0.03
        Q = P.signs(); panel(Q, ch, ul, ul + 0.27, vd0 + 0.03, vd1 - 0.03, 0.02, 0.013, CUR[2])
        letter(Q, ch, CUR[0], ul + 0.135, vm, 0.15, 0.015, WHITE, 0.9)
        letter(Q, ch, CUR[1], (ul + 0.30 + a1(vm)) / 2, vm, 0.085, 0.013, TEXT, 0.85)

def door(P, ch, u0, u1, leaves):
    """a door from the floor to the band's top: its outline, the leaves' windows, the lintel over it"""
    U0, U1 = ext(u0), ext(u1); y0, y1, w = 0.32, GLASS_Y[1], 0.018
    vbar(P, ch, U0, y0, y1, w, 0.004, BLACK); vbar(P, ch, U1, y0, y1, w, 0.004, BLACK)
    bar(P, ch, (U0(y1) - 0.07, y1 + 0.05), (U1(y1) + 0.07, y1 + 0.05), 0.04, 0.008, BLACK, steps=4)   # the lintel
    lw = lambda k: (lambda v: lerp(U0(v), U1(v), k / leaves))
    if leaves == 2: vbar(P, ch, lw(1), y0, y1, w, 0.004, BLACK)
    for k in range(leaves):
        a, b = lw(k), lw(k + 1)
        window(P, ch, (lambda v, a=a: a(v) + 0.10), (lambda v, b=b: b(v) - 0.10), 1.32, 2.47, 0.07, 0.035)
    bar(P, ch, (U0(0.34), 0.34), (U1(0.34), 0.34), 0.035, 0.006, UNDER, steps=4)   # the threshold

def openings(P, sx, items, ch=None):
    """items along a straight module's side: ('w', z0, z1[, display]) a window, ('d1' | 'd2', z0, z1) a door"""
    ch = ch or side_chart(sx)
    for it in items:
        kind, z0, z1 = it[0], it[1], it[2]; u0, u1 = sorted((-sx * z0, -sx * z1))
        if kind == 'w': window(P, ch, u0, u1, display=len(it) > 3 and it[3])
        else: door(P, ch, u0, u1, 2 if kind == 'd2' else 1)

def seams(P, sx, zs_full=(), zs_fair=(), z_line=None, z_skirt=None):
    """a straight module's panel seams: full height, on the roof's fairing only, the fairing's foot along the side,
    the skirt's line over the bogie"""
    ch = side_chart(sx)
    for z in zs_full: vbar(P, ch, -sx * z, YB + 0.02, Y_SH - 0.01, 0.012, 0.003, BLACK)
    for z in zs_fair: vbar(P, ch, -sx * z, Y_SEAM, Y_SH - 0.01, 0.012, 0.003, BLACK)
    if z_line: bar(P, ch, (-sx * z_line[0], Y_SEAM), (-sx * z_line[1], Y_SEAM), 0.012, 0.003, BLACK)
    if z_skirt: bar(P, ch, (-sx * z_skirt[0], Y_SKIRT + 0.012), (-sx * z_skirt[1], Y_SKIRT + 0.012), 0.012, 0.003, BLACK)

# ---------------------------------------------------------------- bogies, roof, pantograph, bellows
def bogie(P, zc):
    """a bogie under the skirt's opening: its frame, a dark skirt either side over the wheels (640 mm)"""
    box(P, -0.80, 0.80, 0.30, 0.70, zc - 1.15, zc + 1.15, UNDER)
    for sx in (1, -1):
        for dz in (-WHEELBASE / 2, WHEELBASE / 2):
            cylinder_x(P, sx * (GAUGE / 2 + 0.035), WHEEL_R, zc + dz, WHEEL_R, 0.10, WHEEL)
            box(P, sx * 0.62 - 0.09, sx * 0.62 + 0.09, 0.22, 0.42, zc + dz - 0.16, zc + dz + 0.16, UNDER)   # axle boxes
        # the skirt over the wheels, set in from the body's side, its lower corners rounded
        x = sx * (W2 - 0.07); r = 0.16; z0, z1 = zc - CUT + 0.04, zc + CUT - 0.04; y0, y1 = 0.20, Y_SKIRT - 0.01
        out = [(z1, y1), (z0, y1)] + [(z0 + r - r * math.cos(math.radians(a)), y0 + r - r * math.sin(math.radians(a))) for a in (0, 30, 60, 90)] \
              + [(z1 - r + r * math.cos(math.radians(a)), y0 + r - r * math.sin(math.radians(a))) for a in (90, 60, 30, 0)]
        P.f([P.v((x, y, z)) for z, y in out], SKIRT, (sx, 0, 0), False)
        P.f([P.v((x - sx * 0.03, y, z)) for z, y in out], SKIRT, (-sx, 0, 0), False)

def roof_kit(P, items):
    """the roof's covers, flush with its top: ('cover', z0, z1, hx) a lighter panel with a seam round it, ('fans', z, n)
    an air-conditioning unit's fans, ('grille', z0, z1, hx) slats, ('seam', z)"""
    ch = top_chart(TOP)
    for it in items:
        k = it[0]
        if k == 'cover':
            _, z0, z1, hx = it; panel(P, ch, -hx, hx, -z1, -z0, 0.06, 0.004, COVER)
            frame(P, ch, -hx, hx, -z1, -z0, 0.06, 0.014, 0.005, BLACK, depth=False)
        elif k == 'fans':
            _, z, n = it
            for j in range(n):
                x = (j - (n - 1) / 2) * 0.62; disc(P, ch, x, -z, 0.25, 0.006, GRILLE, 16); disc(P, ch, x, -z, 0.07, 0.008, BLACK, 8)
                for a in (0, 60, 120): bar(P, ch, (x - 0.23 * math.cos(math.radians(a)), -z - 0.23 * math.sin(math.radians(a))), (x + 0.23 * math.cos(math.radians(a)), -z + 0.23 * math.sin(math.radians(a))), 0.018, 0.007, BLACK)
        elif k == 'grille':
            _, z0, z1, hx = it; panel(P, ch, -hx, hx, -z1, -z0, 0.03, 0.006, GRILLE)
            n = max(2, int((z1 - z0) / 0.09))
            for j in range(1, n): bar(P, ch, (-hx + 0.04, -z0 - (z1 - z0) * j / n), (hx - 0.04, -z0 - (z1 - z0) * j / n), 0.014, 0.008, BLACK)
        elif k == 'seam':
            bar(P, ch, (-0.92, -it[1]), (0.92, -it[1]), 0.014, 0.004, BLACK)

def pantograph():
    """the single-arm pantograph as the drawing has it raised: the lower arm's hinge 0.83 m behind the bogie
    module's middle, just over the roof, the knee 0.91 m ahead of it 4.25 m up, the head 5.45 m up 0.62 m behind it"""
    P = Part('panto'); yr = TOP; zh = -0.83
    for x in (-0.38, 0.38):
        for z in (zh + 0.02, zh + 0.86): tube(P, (x, yr, z), (x, yr + 0.07, z), 0.05, INSUL, 8, True)
    box(P, -0.44, 0.44, yr + 0.07, yr + 0.11, zh - 0.06, zh + 0.10, PANTO); box(P, -0.44, 0.44, yr + 0.07, yr + 0.11, zh + 0.78, zh + 0.94, PANTO)
    for x in (-0.40, 0.40): box(P, x - 0.04, x + 0.04, yr + 0.07, yr + 0.11, zh - 0.06, zh + 0.94, PANTO)
    hinge = (0.0, yr + 0.14, zh); knee = (0.0, 4.25, 0.91); head = (0.0, 5.45, -0.62)
    for x in (-0.34, 0.34): tube(P, (x, hinge[1], hinge[2]), (x * 0.15, knee[1], knee[2]), 0.035, PANTO)   # the lower arm, a narrow frame
    tube(P, (-0.34, hinge[1], hinge[2]), (0.34, hinge[1], hinge[2]), 0.04, PANTO)
    tube(P, (0.0, hinge[1] + 0.02, hinge[2] + 0.35), (0.0, knee[1] - 0.25, knee[2] - 0.45), 0.018, PANTO)  # its push rod
    for x in (-0.05, 0.05): tube(P, (x, knee[1], knee[2]), (x * 5, head[1] - 0.05, head[2]), 0.028, PANTO)  # the upper arm
    for dz in (-0.12, 0.12):  # the head: two collector strips, horns bent down at their ends
        z = head[2] + dz; tube(P, (-0.62, head[1], z), (0.62, head[1], z), 0.03, PANTO)
        for s in (1, -1):
            tube(P, (s * 0.62, head[1], z), (s * 0.80, head[1] - 0.08, z), 0.025, PANTO)
            tube(P, (s * 0.80, head[1] - 0.08, z), (s * 0.88, head[1] - 0.22, z), 0.022, PANTO)
    for x in (-0.25, 0.25): tube(P, (x, head[1] - 0.02, head[2] - 0.12), (x, head[1] - 0.02, head[2] + 0.12), 0.02, PANTO)
    return P

def bellows():
    """the bellows between two bodies (0.82 m): the body's section a little inside, 0.28 to 3.37 m, folded"""
    P = Part('bellows'); L = GAP + 0.06; M = 12; yc = 1.8
    def ring(d):
        y0, y1, rb, rt = 0.28 + d, 3.37 - d, 0.12, 0.22
        half = [(0.0, y0), (hw(y0) - 0.05 - d - rb, y0)]
        half += [(hw(y0) - 0.05 - d - rb + rb * math.cos(math.radians(a)), y0 + rb + rb * math.sin(math.radians(a))) for a in (-60, -30, 0)]
        half += [(hw(y) - 0.05 - d, y) for y in (Y_LINE, Y_BAND, y1 - rt)]
        half += [(hw(y1 - rt) - 0.05 - d - rt + rt * math.cos(math.radians(a)), y1 - rt + rt * math.sin(math.radians(a))) for a in (30, 60, 90)] + [(0.0, y1)]
        return half + [(-x, y) for x, y in reversed(half[1:-1])]
    rings = []
    for j in range(M + 1):
        z = -L / 2 + L * j / M; rings.append([P.v((x, y, z)) for x, y in ring(0.0 if j % 2 == 0 else 0.04)])
    base = ring(0.0); n = len(base)
    for j in range(M):
        for k in range(n):
            k1 = (k + 1) % n; out = ((base[k][0] + base[k1][0]) / 2, (base[k][1] + base[k1][1]) / 2 - yc, 0)
            m = BELLOWS if j % 2 == 0 else FOLD   # the folds: light grey faces, dark between them
            P.f((rings[j][k], rings[j][k1], rings[j + 1][k1], rings[j + 1][k]), m, out, False)
    return P

# ---------------------------------------------------------------- the modules
def cab(name, door_x, lamp, front=True):
    """a cab module (the nose at +z, its joint at -TIP); door_x: the side its door is on (-1 the right); lamp: the
    lamps' colour; front: the driving end (wipers)"""
    P = Part(name); z_end = -(HALF_A - GAP / 2); zb = zA(BOGIE_A)
    body(P, z_end, None, cuts=[(zb - CUT, zb + CUT)], nose=True)
    ch = cab_chart()
    def ud(sx, d0, d1):
        """the cab chart's u range of a feature from d0 to d1 behind the nose, on side sx, as functions of v"""
        if sx > 0: return (lambda v: u_at_d(v, d0)), (lambda v: u_at_d(v, d1))
        return (lambda v: -u_at_d(v, d1)), (lambda v: -u_at_d(v, d0))
    WS = (1.215, 2.635)      # the windscreen and the cab's side window: bottom and top
    for sx in (1, -1):
        # the cab's side window, from the A pillar round onto the side; the passenger windows, the side display in the
        # first; the door (or a window opposite it)
        a, b = ud(sx, 0.50, 1.52); panel(P, ch, a, b, WS[0], WS[1], 0.08, 0.007, GLASS, ustep=0.25, vstep=0.3)
        frame(P, ch, a, b, WS[0], WS[1], 0.08, 0.03, 0.014, BLACK, step=0.25)
        a, b = ud(sx, 3.24, 4.78); window(P, ch, a, b, display=True)
        a, b = ud(sx, 4.95, 6.51); window(P, ch, a, b)
        a, b = ud(sx, 1.84, 2.80)
        if sx == door_x: door(P, ch, a, b, 1)
        else: window(P, ch, (lambda v: a(v) + 0.02), (lambda v: b(v) - 0.02))
        # seams: full height behind the nose's piece and behind the door, the fairing's foot, the skirt's line
        for d, top in ((1.66, Y_SEAM), (2.96, Y_SH - 0.01)):
            u = ud(sx, d, d)[0]; vbar(P, ch, u, YB + 0.02, top, 0.012, 0.003, BLACK)
        for d in (4.87,): vbar(P, ch, ud(sx, d, d)[0], Y_SEAM, Y_SH - 0.01, 0.012, 0.003, BLACK)
        ua, ub = ud(sx, 1.66, 6.78 - 0.01); bar(P, ch, (ua(Y_SEAM), Y_SEAM), (ub(Y_SEAM), Y_SEAM), 0.012, 0.003, BLACK)
        ua, ub = ud(sx, 2.96, 6.78 - 0.01); bar(P, ch, (ua(Y_SKIRT), Y_SKIRT + 0.012), (ub(Y_SKIRT), Y_SKIRT + 0.012), 0.012, 0.003, BLACK)
        # the indicator low on the side by the nose; the fleet number ahead of the door
        u = ud(sx, 1.27, 1.27)[0](0.945); panel(P, ch, u - 0.07, u + 0.07, 0.915, 0.975, 0.03, 0.006, AMBER)
        u = ud(sx, 1.42, 1.42)[0](0.42); letter(P, ch, FLEET, u, 0.42, 0.075, 0.005, WHITE, 0.9)
    # the windscreen: across the front to the A pillars, in a thin black frame
    wa = lambda v: -u_at_d(v, 0.43); wb = lambda v: u_at_d(v, 0.43)
    panel(P, ch, wa, wb, WS[0], WS[1], 0.10, 0.008, GLASS, ustep=0.12, vstep=0.18)
    frame(P, ch, wa, wb, WS[0], WS[1], 0.10, 0.03, 0.014, BLACK, step=0.12)
    if front:  # the wiper, parked diagonally up from the middle (the end view has it so)
        bar(P, ch, (0.09, 1.25), (0.71, 1.84), 0.03, 0.03, BLACK); bar(P, ch, (0.05, 1.23), (0.15, 1.30), 0.05, 0.032, BLACK)
    # the destination display over it, round the front's top corners onto the sides: the line's square, the destination
    da = lambda v: -u_at_d(v, 0.62); db = lambda v: u_at_d(v, 0.62); D = (2.79, 3.44)
    panel(P, ch, da, db, D[0], D[1], 0.10, 0.008, DISPLAY, ustep=0.12, vstep=0.15)
    frame(P, ch, da, db, D[0], D[1], 0.10, 0.025, 0.012, BLACK, step=0.12)
    Q = P.signs(); panel(Q, ch, -0.17, 0.17, 3.17, 3.41, 0.02, 0.012, CUR[2], ustep=0.1)
    letter(Q, ch, CUR[0], 0.0, 3.29, 0.17, 0.014, WHITE, 0.9)
    letter(Q, ch, CUR[1], 0.0, 2.96, 0.12, 0.013, TEXT, 0.85)
    # the lamps: a white housing along each lower corner, round onto the side, three lamps in it
    for s in (1, -1):
        a0, a1 = u_at_x(0.96, 0.19), u_at_d(0.96, 0.83)
        u0, u1 = (a0, a1) if s > 0 else (-a1, -a0)
        panel(P, ch, u0, u1, 0.86, 1.065, 0.10, 0.007, LAMPH, ustep=0.08)
        frame(P, ch, u0, u1, 0.86, 1.065, 0.10, 0.015, 0.009, BLACK, step=0.08, depth=False)
        for x in (0.50, 0.66, 0.82):
            uc = s * u_at_x(0.96, x); disc(P, ch, uc, 0.9625, 0.068, 0.010, BLACK); disc(P, ch, uc, 0.9625, 0.056, 0.012, lamp)
    # the bumper: its seams below the lamps
    ub = u_at_x(0.5, 0.92)
    bar(P, ch, (-ub, 0.80), (ub, 0.80), 0.014, 0.006, BLACK, steps=24)
    for s in (1, -1): bar(P, ch, (s * ub, 0.27), (s * ub, 0.80), 0.014, 0.006, BLACK)
    # the roof behind the hood: an air-conditioning unit, covers
    roof_kit(P, [('cover', zA(3.75), zA(2.05), 0.80), ('fans', zA(2.85), 2), ('cover', zA(6.70), zA(3.90), 0.80),
                 ('grille', zA(5.90), zA(4.60), 0.45), ('seam', zA(4.87))])
    bogie(P, zb)
    return P

def suspended():
    """B: hangs between its neighbours, no bogie; two double doors on the right with a window between them"""
    P = Part('susp'); h = 6.42 / 2 - GAP / 2
    body(P, -h, h)
    for sx in (1, -1):
        if sx == -1: items = [('d2', -2.40, -0.83), ('w', -0.69, 0.69), ('d2', 0.83, 2.40)]
        else: items = [('w', -2.36, -0.87), ('w', -0.69, 0.69), ('w', 0.87, 2.36)]
        openings(P, sx, items); seams(P, sx, zs_fair=(-0.92, 0.92), z_line=(-h + 0.01, h - 0.01))
    roof_kit(P, [('cover', -2.7, 2.7, 0.80), ('fans', -1.0, 2), ('fans', 1.0, 2), ('grille', -0.35, 0.35, 0.55), ('seam', -0.92), ('seam', 0.92)])
    return P

def bogie_module():
    """C: on its bogie; two windows, the side display in the first"""
    P = Part('bog'); h = 4.61 / 2 - GAP / 2
    body(P, -h, h, cuts=[(-CUT, CUT)])
    for sx in (1, -1):
        openings(P, sx, [('w', 0.08, 1.635, True), ('w', -1.635, -0.08)])
        seams(P, sx, zs_fair=(0.0,), z_line=(-h + 0.01, h - 0.01), z_skirt=(-h + 0.01, h - 0.01))
    roof_kit(P, [('cover', -1.82, 1.82, 0.80), ('grille', 0.55, 1.65, 0.50), ('seam', 0.0)])
    bogie(P, 0.0)
    return P

# ---------------------------------------------------------------- the train
TRAIN = []   # (part, a, b, extra): front to back, a and b the reference points (m from the nose)
d = 0.0
for nm, L, extra in MODS: TRAIN.append((nm, round(d, 4), round(d + L, 4), extra)); d += L
assert abs(d - LENGTH) < 1e-6, d
JOINTS = [b for _, _, b, _ in TRAIN[:-1]]

def build(line):
    """the parts showing line: the modules (for the default line only, the first of LINES) and their displays, <name>@<line>"""
    global CUR; CUR = LINES[line]; first = line == next(iter(LINES))
    parts = {}
    parts['cabF'] = cab('cabF', -1, HEAD)
    r = cab('cabR', 1, TAIL, front=False)  # the rear cab: built nose first with its door on the left, then turned round
    for P in (r, r.sign): bmesh.ops.rotate(P.bm, verts=P.bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, 'Z'))
    parts['cabR'] = r
    parts['susp'] = suspended(); parts['bog'] = bogie_module(); parts['panto'] = pantograph(); parts['bellows'] = bellows()
    out = {}
    for nm, P in parts.items():
        if first: out[nm] = P
        else: P.bm.free()
        if P.sign is not None: P.sign.name = nm + '@' + line; out[P.sign.name] = P.sign
    return out

# ---------------------------------------------------------------- Blender meshes, the export
def materials():
    mats = []
    for k, h in enumerate(PAL):
        m = bpy.data.materials.new('flexity_' + PAL_NAMES[k]); m.use_nodes = True
        rgb = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
        bsdf = m.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Base Color'].default_value = (*lin, 1.0)
        bsdf.inputs['Roughness'].default_value = {GLASS: 0.05, BLUE: 0.28, WHITE: 0.28, BAND: 0.2, DISPLAY: 0.1, BELLOWS: 0.8, FOLD: 0.8}.get(k, 0.55)
        if k in (WHEEL, PANTO): bsdf.inputs['Metallic'].default_value = 0.6
        if k in (HEAD, TAIL, AMBER):
            bsdf.inputs['Emission Color'].default_value = (*lin, 1.0); bsdf.inputs['Emission Strength'].default_value = 1.5
        if k == TEXT:
            bsdf.inputs['Emission Color'].default_value = (*lin, 1.0); bsdf.inputs['Emission Strength'].default_value = 0.8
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
        for c in ([extra] if extra else []) + ([nm + '@' + DEF] if nm + '@' + DEF in meshes else []):  # what rides on it: the pantograph, the displays
            ch = bpy.data.objects.new('%d_%s' % (k + 1, c), meshes[c]); ch.parent = ob; col.objects.link(ch); obs.append(ch)
    for k, j in enumerate(JOINTS): put(meshes['bellows'], 'bellows_%d' % (k + 1), LENGTH / 2 - j)
    return obs

# ---------------------------------------------------------------- previews
VIEWS = {  # name: (camera, target, lens mm, or an orthographic scale), the game's frame, the tram centred
    'front34': ((-6.6, 2.6, 28.5), (-0.4, 1.9, 17.0), 32, None),
    'rear34': ((6.0, 3.4, -28.0), (0.4, 1.9, -17.0), 32, None),
    'cab': ((-4.2, 2.3, 26.0), (-0.2, 1.9, 19.0), 35, None),
    'side_doors': ((-60.0, 2.2, 0.0), (0.0, 2.2, 0.0), None, 45.0),
    'side_left': ((60.0, 2.2, 0.0), (0.0, 2.2, 0.0), None, 45.0),
    'front': ((0.0, 2.0, 40.0), (0.0, 2.0, 0.0), 85, None),
    'game': ((-13.0, 19.0, 26.0), (0.0, 1.0, 9.0), 40, None),
    'top': ((0.0, 60.0, 0.001), (0.0, 0.0, 0.0), None, 46.0),
}

def setup_render(samples=48):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs['Color'].default_value = (0.70, 0.76, 0.84, 1); bg.inputs['Strength'].default_value = 0.85
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0; sun.angle = math.radians(4)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(42), math.radians(8), math.radians(-35))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    return co

def render(co, view, path, res=None, spec=None, roll=None):
    pos, tgt, lens, ortho = spec or VIEWS[view]; cam = co.data
    if ortho: cam.type = 'ORTHO'; cam.ortho_scale = ortho
    else: cam.type = 'PERSP'; cam.lens = lens
    co.location = B(pos); d = B(tgt) - B(pos)
    if roll is not None: co.rotation_euler = (0, 0, roll)
    else: co.rotation_euler = (0, 0, math.pi / 2) if view == 'top' else d.to_track_quat('-Z', 'Y').to_euler()
    sc = bpy.context.scene
    if res: sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.image_settings.file_format = 'JPEG' if path.endswith('.jpg') else 'PNG'
    if path.endswith('.jpg'): sc.render.image_settings.quality = 86
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('rendered', path)

def check(co, out):
    """orthographic renders at twice the data sheet drawing's scale (14.655 mm a pixel), framed as its views are: the
    side with the doors (nose at the right, rails at row 382 of 400; the drawing's x 280-1765, rows 0-200), the roof
    (the drawing's plan, x 280-1765, rows 290-410: the tram's left up) and the front (x 40-200, rows 40-200)"""
    S = 0.029310 / 2; os.makedirs(out, exist_ok=True)
    def d2z(x): return LENGTH / 2 - (1752 - x) * 0.02931   # a drawing column on the side view and the plan to game z
    zc = d2z((280 + 1765) / 2)
    render(co, None, os.path.join(out, 'side_2x.png'), (2970, 400), ((-60.0, (191 - 100) * 0.02931, zc), (0.0, (191 - 100) * 0.02931, zc), None, 2970 * S))
    render(co, None, os.path.join(out, 'plan_2x.png'), (2970, 240), ((0.0, 60.0, zc), (0.0, 0.0, zc), None, 2970 * S), roll=-math.pi / 2)
    render(co, None, os.path.join(out, 'front_2x.png'), (320, 320), ((0.0, (191 - 120) * 0.02926, 80.0), (0.0, (191 - 120) * 0.02926, 0.0), None, 320 * 0.02926 / 2))

# ---------------------------------------------------------------- main
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = materials(); parts = {}
    for line in LINES: parts.update(build(line))
    meshes = {nm: to_mesh(P, mats) for nm, P in parts.items()}
    data, tot = {}, 0
    for nm, me in meshes.items():
        data[nm], nv, nt = export_part(me); print('%-8s %6d vertices %6d triangles' % (nm, nv, nt))
    for nm, a, b, extra in TRAIN: tot += len(meshes[nm].polygons) + (len(meshes[extra].polygons) if extra else 0) + (len(meshes[nm + '@' + DEF].polygons) if nm + '@' + DEF in meshes else 0)
    tot += len(JOINTS) * len(meshes['bellows'].polygons); print('the whole tram: %d triangles, %.2f m' % (tot, LENGTH))
    D = {'pal': PAL, 'len': LENGTH, 'gap': GAP, 'box': {'hx': W2, 'hy': 1.8}, 'parts': data,
         'train': [[nm, a, b] + ([extra] if extra else []) for nm, a, b, extra in TRAIN], 'joints': JOINTS, 'lines': list(LINES)}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// Zürich\'s Flexity tram (VBZ Be 6/8), modelled in Blender by tools/zh2_flexity.py to the measurements of\n')
        f.write('// Alstom\'s data sheet: never edit by hand, run the tool. Its header gives the format; zh2Flexity and\n')
        f.write('// zh2FlexityPose (src/c9_zurich2.js) build it and pose it on a track.\n')
        f.write('// %d triangles a tram, %.2f m long.\n' % (tot, LENGTH))
        f.write('const ZH2_FLEXITY = ' + json.dumps(D, separators=(',', ':')) + ';\n')
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')
    obs = assemble(meshes)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    import addon_utils; addon_utils.enable('io_scene_gltf2', default_set=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=False, export_yup=True, export_apply=True, export_texcoords=False)
    print('wrote', GLB, os.path.getsize(GLB), 'bytes')
    if opt.get('blend'):
        col = bpy.data.collections['Flexity']; col.asset_mark()
        col.asset_data.description = "Zürich's Flexity tram (VBZ Be 6/8), 42.86 m, to Alstom's data sheet (tools/zh2_flexity.py)"
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
    if opt.get('render') or opt.get('preview') or opt.get('check'):
        co = setup_render(int(opt.get('samples', 48)))
        if opt.get('preview'): render(co, 'front34', os.path.abspath(opt['preview']), (1280, 720))
        if opt.get('check'): check(co, os.path.abspath(opt['check']))
        if opt.get('render'):
            os.makedirs(opt['render'], exist_ok=True)
            for v in (opt.get('views') or ','.join(VIEWS)).split(','): render(co, v, os.path.join(os.path.abspath(opt['render']), v + '.png'), (1600, 900))

main()
