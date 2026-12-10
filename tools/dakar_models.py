# Dakar Dunes' models, made in Blender: every prop of the map (c7_desert.js) built here, its ambient occlusion baked
# into its vertices, and written as compact data to src/c7_desert_models.js. The game puts them where the old
# primitives stood (c7_desert.js runs the old builders muted and places these instead), so nothing moves.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/dakar_models.py -- [--only name,name] [--preview dir]
#
# Models are authored in the game's own frame: x across (a builder's v), y up, z forward (its u, towards the road).
# n is the size the old primitive had: positions are divided by it, so the old builder's matrix (its sizes in its
# scale) places the model. A colour is '#rrggbb', or '@slot' (the colour the old builder chose: a team's, a rug's,
# the stage's rock), '@slot*k' a shade of it. ground: the height (game y) of the sand the bake puts under it.
import bpy, bmesh, math, random, sys, os, json, base64, struct
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ONLY = set(ARGS[ARGS.index('--only') + 1].split(',')) if '--only' in ARGS else None
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None
TAU = math.tau

# ------------------------------------------------------------------ geometry kit (game coordinates)
def T(t=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
    """three's mkMat: translate, rotate Y then X then Z (Euler 'YXZ'), scale."""
    rx, ry, rz = r
    R = Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
    S = Matrix.Diagonal((s[0], s[1], s[2], 1))
    return Matrix.Translation(Vector(t)) @ R @ S

class Mdl:
    def __init__(s, name, n=(1, 1, 1), ground=0.0):
        s.name, s.n, s.ground = name, n, ground
        s.V, s.F, s.FM, s.pal = [], [], [], []
    def mi(s, spec):
        if spec not in s.pal: s.pal.append(spec)
        return s.pal.index(spec)
    def add(s, VF, spec, M=None):
        V, F = VF; o = len(s.V); m = s.mi(spec)
        for v in V: s.V.append((M @ Vector(v)) if M is not None else Vector(v))
        for f in F: s.F.append([o + i for i in f]); s.FM.append(m)
        return s
    def addfm(s, V, F, FM, M=None):  # faces with their own colour specs
        o = len(s.V)
        for v in V: s.V.append((M @ Vector(v)) if M is not None else Vector(v))
        for f, spec in zip(F, FM): s.F.append([o + i for i in f]); s.FM.append(s.mi(spec))

def from_bm(bm):
    bm.verts.index_update(); V = [tuple(v.co) for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); return V, F

def box(sx, sy, sz, ch=0.0, y0=False):
    """a box sx by sy by sz centred on the origin (y0: its bottom at y 0), its edges chamfered by ch."""
    bm = bmesh.new(); r = bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy + (sy / 2 if y0 else 0), v.co.z * sz))
    if ch > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(ch, sx / 2.2, sy / 2.2, sz / 2.2), segments=1, affect='EDGES', profile=0.5)
    return from_bm(bm)

def cyl(r0, r1, h, seg=8, caps=True, y0=0.0):
    V, F = [], []
    for y, r in ((y0, r0), (y0 + h, r1)):
        for k in range(seg): a = TAU * k / seg; V.append((math.sin(a) * r, y, math.cos(a) * r))
    for k in range(seg): F.append([k, (k + 1) % seg, seg + (k + 1) % seg, seg + k])
    if caps: F.append(list(range(seg))[::-1]); F.append(list(range(seg, 2 * seg)))
    return V, F

def lathe(prof, seg=12, caps=(True, True)):
    """prof: [(r, y)] from bottom to top, revolved about y."""
    V, F = [], []
    for r, y in prof:
        for k in range(seg): a = TAU * k / seg; V.append((math.sin(a) * r, y, math.cos(a) * r))
    n = len(prof)
    for j in range(n - 1):
        for k in range(seg): F.append([j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k])
    if caps[0] and prof[0][0] > 1e-4: F.append(list(range(seg))[::-1])
    if caps[1] and prof[-1][0] > 1e-4: F.append(list(range((n - 1) * seg, n * seg)))
    return V, F

def loft(rings, caps=True):
    """closed rings of equal length (lists of points), joined in order, capped."""
    V, F = [], []; K = len(rings[0])
    for r in rings: V.extend(r)
    for j in range(len(rings) - 1):
        for k in range(K): F.append([j * K + k, j * K + (k + 1) % K, (j + 1) * K + (k + 1) % K, (j + 1) * K + k])
    if caps: F.append(list(range(K))[::-1]); F.append(list(range((len(rings) - 1) * K, len(rings) * K)))
    return V, F

def ring(c, rx, ry, k=8, axis='z', a0=0.0):
    """an ellipse of k points round c, in the plane across axis (z: an x-y ring)."""
    out = []
    for i in range(k):
        a = a0 + TAU * i / k; u, v = math.cos(a) * rx, math.sin(a) * ry
        if axis == 'z': out.append((c[0] + u, c[1] + v, c[2]))
        elif axis == 'x': out.append((c[0], c[1] + v, c[2] + u))
        else: out.append((c[0] + u, c[1], c[2] + v))
    return out

def tube(path, radii, seg=6, caps=True):
    """a tube along a polyline, radii per point, its rings kept square to the path (parallel transport)."""
    P = [Vector(p) for p in path]; n = len(P)
    tg = [(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized() for i in range(n)]
    up = Vector((0, 1, 0)) if abs(tg[0].y) < 0.9 else Vector((1, 0, 0))
    nx = tg[0].cross(up).normalized(); rings = []
    for i in range(n):
        if i: nx = (nx - tg[i] * nx.dot(tg[i])).normalized()
        ny = tg[i].cross(nx).normalized(); r = radii[i] if hasattr(radii, '__len__') else radii
        rings.append([tuple(P[i] + (nx * math.cos(TAU * k / seg) + ny * math.sin(TAU * k / seg)) * r) for k in range(seg)])
    return loft(rings, caps)

def ico(rx, ry, rz, sub=1, noise=0.0, rng=None, flat=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        d = 1 + (rng.uniform(-noise, noise) if rng and noise else 0)
        v.co = Vector((v.co.x * rx * d, v.co.y * ry * d, v.co.z * rz * d))
        if flat is not None and v.co.y < flat: v.co.y = flat
    return from_bm(bm)

def sheet(fn, nu, nv, th=0.04, specs=None):
    """a solid sheet: fn(u, v) -> point (u, v in 0..1) on its top, th thick downwards along y. specs(i, j) -> colour spec
    of the top cell (i, j) (the rest takes specs' value at the edge)."""
    top = [[Vector(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    V = [tuple(p) for row in top for p in row] + ([tuple(p - Vector((0, th, 0))) for row in top for p in row] if th else [])
    W = (nv + 1); off = (nu + 1) * W; F, FS = [], []
    sp = specs or (lambda i, j: None)
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = i * W + j, (i + 1) * W + j, (i + 1) * W + j + 1, i * W + j + 1
            F.append([a, d, c, b]); FS.append(sp(i, j))
            if th: F.append([off + a, off + b, off + c, off + d]); FS.append(sp(i, j))
    if not th: return V, F, FS   # a single-sided leaf, seen from above
    for i in range(nu):  # edges
        for j in (0, nv):
            a, b = i * W + j, (i + 1) * W + j
            F.append([a, b, off + b, off + a] if j == 0 else [b, a, off + a, off + b]); FS.append(sp(i, min(j, nv - 1)))
    for j in range(nv):
        for i in (0, nu):
            a, b = i * W + j, i * W + j + 1
            F.append([b, a, off + a, off + b] if i == 0 else [a, b, off + b, off + a]); FS.append(sp(min(i, nu - 1), j))
    return V, F, FS

def prism(outline, y0, y1):
    """an outline [(x, z)] (counter-clockwise from above) extruded from y0 to y1."""
    n = len(outline); V = [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline]
    F = [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)] + [list(range(n)), list(range(n, 2 * n))[::-1]]
    return V, F

def strut(a, b, th, rot=0.0):
    """a square bar of thickness th from a to b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    q = d.to_track_quat('Y', 'Z'); M = Matrix.Translation(a) @ q.to_matrix().to_4x4() @ Matrix.Rotation(rot, 4, 'Y')
    V, F = box(th, L, th, y0=True); return [tuple(M @ Vector(v)) for v in V], F

def wheel(r, w, seg=12, lugs=0, hub=None):
    """a tyre about x (its axle), centred, w wide; lugs: tread blocks round it."""
    prof = [(r * 0.64, -w / 2), (r, -w * 0.4), (r, w * 0.4), (r * 0.64, w / 2)]
    V, F = lathe(prof, seg, caps=(True, True)); M = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    out = ([tuple(M @ Vector(v)) for v in V], F); parts = [out]
    if lugs:
        for k in range(lugs):
            a = TAU * (k + 0.5) / lugs
            for sd in (-1, 1):
                Vb, Fb = box(w * 0.36, r * 0.1, r * 0.22)
                Mb = Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((sd * w * 0.2, r * 1.02, (0.06 * r) * sd))
                parts.append(([tuple(Mb @ Vector(v)) for v in Vb], Fb))
    return parts

# ------------------------------------------------------------------ the models
# A browser game: each model keeps to a budget. The many small things (ripples, rocks, pebbles, shrubs, ruts) have no
# more triangles than the primitives they replace; the few big props (trucks, tents, camels, cars) about twice.
MODELS = {}
def model(fn):
    MODELS[fn.__name__[2:]] = fn; return fn

DK = dict(sand='#e2b77a', sand2='#d4a364', mud='#c9a06a', mud2='#b8905c', cloth='#3a2e26', cloth2='#4a3a2e', camel='#c09060', white='#f1ede4', rust='#8a4a2a', wood='#6a5040', wood2='#6a4a30')

def tyre(M, at, r, w, rot=(0, 0, 0), seg=6, c='#1c1c1c', hub='#a8aaa8'):
    """a wheel: a seg-sided prism about x, its caps (the hubs) in hub's colour. 20 triangles at six sides."""
    V, F = cyl(r, r, w, seg, caps=True, y0=-w / 2); Rz = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    V = [tuple(Rz @ Vector(v)) for v in V]; FS = [c] * seg + [hub, hub]
    M.addfm(V, F, FS, T(at, rot))

def hull(lo, hi, top_in=0.0, front_rake=0.0):
    """an 8-cornered block from lo to hi (x, y, z), its top drawn in by top_in on x, its front top raked back."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0 + top_in, y1, z0), (x1 - top_in, y1, z0), (x1 - top_in, y1, z1 - front_rake), (x0 + top_in, y1, z1 - front_rake)]
    return V, [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]

@model
def m_tent():
    """a Bedouin tent (nominal 9 wide along x, 5 deep along z, open to +z): a sagging roof of dark woven goat hair in
    lengthwise strips over its poles, the back wall dropped to the sand, side curtains, guy ropes, a rug with cushions."""
    M = Mdl('tent', n=(9, 1, 5), ground=0.1)
    rows = [(-2.5, 1.45), (0.0, 2.05), (2.5, 1.75)]
    def roof(u, v):
        x = -4.7 + 9.4 * u; z = -2.6 + 5.3 * v
        zz = [r[0] for r in rows]; hh = [r[1] for r in rows]
        L = lambda i, t: math.prod((t - zz[j]) / (zz[i] - zz[j]) for j in range(3) if j != i)
        h = sum(hh[i] * L(i, z) for i in range(3))
        sag = 0.18 if int(round(u * 6)) % 2 else 0.0   # between the poles the cloth hangs lower
        return (x, 0.1 + h - sag, z)
    V, F, FS = sheet(roof, 6, 5, 0.05, lambda i, j: '@cloth*1.45' if j in (1, 3) else '@cloth')
    M.addfm(V, F, FS)
    M.add(box(9.4, 1.35, 0.05, y0=True), '@cloth*0.7', T((0, 0.05, -2.62), (-0.12, 0, 0)))
    for sx in (-1, 1): M.add(box(0.06, 1.35, 2.5, y0=True), '#8a3a2a', T((sx * 4.66, 0.05, -1.3)))
    for x in (-4.5, -1.5, 1.5, 4.5): M.add(cyl(0.05, 0.05, 1.7, 4, caps=False, y0=-0.2), '#5a4232', T((x, 0.1, 2.5)))
    for x in (-4.5, 4.5):
        for z, sz in ((2.6, 1), (-2.6, -1)): M.add(strut(roof((x + 4.7) / 9.4, (z + 2.6) / 5.3), (x * 1.1, 0.05, z + sz * 1.7), 0.03), '#b8a58a')
    M.add(box(6.3, 0.04, 2.4, y0=True), '@rug*0.55', T((0, 0.1, 3.9)))
    M.add(box(5.8, 0.05, 1.9, y0=True), '@rug', T((0, 0.1, 3.9)))
    for k, x in enumerate((-2.0, 0.0, 2.0)): M.add(box(0.9, 0.34, 0.6, y0=True), f'@c{k}', T((x, 0.12, 3.1), (0, 0.15 * (k - 1), 0)))
    M.add(cyl(0.34, 0.34, 0.04, 6, y0=0.0), '#c8a050', T((0.9, 0.15, 4.2)))
    return M

def camel_body(M, sit, saddle):
    C, C2, C3 = '#c39566', '#a87a4e', '#8a6440'
    by = 0.62 if sit else 1.55
    rings = []
    for z, rx, ry, hump in ((-1.05, 0.2, 0.24, 0), (-0.75, 0.46, 0.46, 0.1), (-0.2, 0.55, 0.52, 0.55), (0.35, 0.52, 0.5, 0.2), (0.75, 0.46, 0.46, 0.02), (1.0, 0.3, 0.34, 0)):
        cy_ = by + hump * 0.25; r = ring((0, cy_, z), rx, ry + hump * 0.25, 7, 'z', a0=math.pi / 2)
        rings.append([(x, y if y <= cy_ else cy_ + (y - cy_) * (1 + hump * 0.55), zz) for x, y, zz in r])
    M.add(loft(rings), C)
    hy = by + (0.98 if sit else 0.72)
    M.add(tube([(0, by + 0.15, 0.85), (0, by + 0.1, 1.25), (0, hy - 0.1, 1.6), (0, hy, 1.66)], [0.2, 0.16, 0.13, 0.12], 5), C)
    M.add(hull((-0.12, hy - 0.08, 1.6), (0.12, hy + 0.16, 2.12), 0.03, 0.12), C)           # head, the muzzle sloping
    M.add(box(0.18, 0.1, 0.12), C3, T((0, hy - 0.02, 2.1)))
    M.add(tube([(0, by + 0.15, -1.02), (0, by - 0.45, -1.12)], [0.05, 0.02], 3), C2)
    if not sit:
        for lz, front in ((0.6, True), (-0.7, False)):
            for sx in (-1, 1):
                x = sx * 0.28
                M.add(tube([(x, by - 0.12, lz), (x, 0.72, lz + (0.04 if front else -0.1)), (x, 0.0, lz + 0.03)], [0.13, 0.075, 0.06], 4), C if front else C2)
    else:
        for lz in (0.55, -0.55):
            for sx in (-1, 1): M.add(ico(0.16, 0.12, 0.42, 1), C2, T((sx * 0.5, 0.12, lz + sx * 0.05)))
    if saddle:
        def bl(u, v):
            a = -1.15 + 2.3 * v; z = -0.5 + 0.8 * u
            return (math.sin(a) * 0.58, by + 0.18 + math.cos(a) * 0.62 + 0.42 * math.cos(a) ** 4, z)
        V, F, FS = sheet(bl, 2, 5, 0.03, lambda i, j: '#e3b23c' if j in (0, 4) else ('#2f4a6f' if j == 2 else '#a8322c'))
        M.addfm(V, F, FS)

@model
def m_camel():
    M = Mdl('camel'); camel_body(M, False, False); return M
@model
def m_camelS():
    M = Mdl('camelS'); camel_body(M, False, True); return M
@model
def m_camelSit():
    M = Mdl('camelSit'); camel_body(M, True, False); return M
@model
def m_camelSitS():
    M = Mdl('camelSitS'); camel_body(M, True, True); return M

@model
def m_gazebo():
    """a rally team's pop-up gazebo (5 by 5): white legs, a pyramid canopy in the team's colour with a deeper valance,
    a trestle bench with a toolbox, stacked tyres, a jerrycan."""
    M = Mdl('gazebo', ground=0.05)
    for sx in (-1, 1):
        for sz in (-1, 1): M.add(box(0.07, 2.62, 0.07, y0=True), '#d8d8d6', T((sx * 2.4, 0.0, sz * 2.4)))
    for k in range(4): M.add(box(5.1, 0.34, 0.04, y0=True), '@team*0.8', Matrix.Rotation(k * math.pi / 2, 4, 'Y') @ T((0, 2.46, 2.55)))
    ap = Vector((0, 3.55, 0)); E = [Vector((-2.58, 2.8, -2.58)), Vector((2.58, 2.8, -2.58)), Vector((2.58, 2.8, 2.58)), Vector((-2.58, 2.8, 2.58))]
    V = [tuple(e) for e in E] + [tuple(ap)] + [tuple(e - Vector((0, 0.06, 0))) for e in E]
    F = [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [5, 6, 7, 8], [0, 1, 6, 5], [1, 2, 7, 6], [2, 3, 8, 7], [3, 0, 5, 8]]
    M.addfm(V, F, ['@team', '@team*0.92', '@team', '@team*0.92', '@team*0.6', '#f1ede4', '#f1ede4', '#f1ede4', '#f1ede4'])
    M.add(box(0.8, 0.06, 3.0, y0=True), '#8a8d8f', T((0, 0.86, -1.6)))
    for sz in (-1, 1): M.add(box(0.7, 0.86, 0.06, y0=True), '#5a5d60', T((0, 0, -1.6 + sz * 1.3)))
    M.add(box(0.45, 0.28, 0.7, y0=True), '#c8261c', T((0.05, 0.92, -2.3)))
    for k, n in enumerate((2, 3, 2)):
        V, F = cyl(0.36, 0.36, 0.25 * n, 6, y0=0.0); M.addfm(V, F, ['#1e1e1e'] * 6 + ['#3a3a3a', '#3a3a3a'], T((-1.4 + k * 0.8, 0.0, 1.0)))
    M.add(box(0.18, 0.46, 0.34, y0=True), '#2f6a3a', T((2.0, 0.0, 1.9)))
    return M

@model
def m_truck():
    """a Dakar race truck: a cab-over in the team's colour with a raked dark screen, grille, lamps, a light bar and
    mirrors; a tall box body with ribs, a rear door and a ladder, two spares on its roof; six wheels."""
    M = Mdl('truck', ground=0.05)
    M.add(box(1.3, 0.3, 8.2, y0=True), '#262626', T((0, 0.85, 0.2)))
    M.add(hull((-1.25, 1.25, 2.2), (1.25, 3.42, 4.25), 0.03, 0.3), '@cab')
    M.add(hull((-1.12, 2.35, 4.17), (1.12, 3.25, 4.23), 0.0, 0.24), '#25313a')
    for sx in (-1, 1):
        M.add(box(0.03, 0.75, 1.1), '#25313a', T((sx * 1.255, 2.85, 3.35)))
        M.add(box(0.06, 0.4, 0.22), '#1a1a1a', T((sx * 1.55, 2.85, 4.05)))
    M.add(box(2.2, 0.75, 0.05), '#1a1a1a', T((0, 1.85, 4.26)))
    for sx in (-1, 1): M.add(box(0.36, 0.18, 0.06), '#e8e4d0', T((sx * 0.85, 1.48, 4.27)))
    M.add(box(2.6, 0.32, 0.3), '#2a2a2a', T((0, 1.15, 4.4)))
    M.add(box(2.1, 0.16, 0.22), '#f2d68a', T((0, 3.52, 3.85)))
    M.add(cyl(0.09, 0.09, 1.6, 5, caps=False, y0=0), '#3a3a3a', T((1.1, 1.3, 2.05)))
    M.add(box(2.5, 2.4, 5.6, y0=True), '@body', T((0, 1.3, -1.0)))
    for sx in (-1, 1):
        for z in (-2.6, 0.6): M.add(box(0.05, 2.3, 0.12), '@body*0.78', T((sx * 1.27, 2.5, z)))
    M.add(box(2.2, 2.1, 0.04, y0=True), '@body*0.7', T((0, 1.4, -3.82)))
    for sx in (-1, 1): M.add(box(0.05, 2.6, 0.05, y0=True), '#5a5a5a', T((0.9 + sx * 0.2, 1.2, -3.9)))
    M.add(box(2.3, 0.06, 4.8, y0=True), '#4a4a4a', T((0, 3.7, -1.0)))
    for z in (-2.2, 0.1): tyre(M, (0, 4.01, z), 0.62, 0.5, (0, 0, math.pi / 2))
    for z in (3.0, -0.6, -2.4):
        for sx in (-1, 1): tyre(M, (sx * 1.15, 0.62, z), 0.62, 0.5)
    for sx in (-1, 1): M.add(box(0.5, 0.5, 0.04, y0=True), '#1a1a1a', T((sx * 1.1, 0.2, -3.1)))
    return M

@model
def m_car4x4():
    """a desert 4x4: a boxy body with flared arches, round lamps in a dark grille, a bumper, a snorkel, a roof rack
    with jerrycans and a spare. Body in the colour the builder chose."""
    M = Mdl('car4x4', ground=0.05)
    M.add(box(1.78, 0.62, 4.3, y0=True), '@body', T((0, 0.38, 0.0)))
    M.add(hull((-0.85, 0.99, 0.6), (0.85, 1.14, 2.1), 0.05, 0.1), '@body')
    for sx in (-1, 1):
        for z in (1.35, -1.35): M.add(box(0.12, 0.2, 1.0, y0=True), '#2a2a2a', T((sx * 0.92, 0.72, z)))
    M.add(hull((-0.86, 0.98, -2.05), (0.86, 1.9, 0.58), 0.06, 0.2), '@body')
    M.add(hull((-0.78, 1.08, 0.52), (0.78, 1.82, 0.62), 0.04, 0.18), '#25313a')
    for sx in (-1, 1): M.add(box(0.02, 0.6, 2.25), '#25313a', T((sx * 0.86, 1.5, -0.8)))
    M.add(box(1.2, 0.36, 0.04), '#1e1e1e', T((0, 0.8, 2.16)))
    for sx in (-1, 1): M.add(box(0.2, 0.2, 0.05), '#efe8d2', T((sx * 0.62, 0.82, 2.17)))
    M.add(box(1.9, 0.18, 0.2), '#2a2a2a', T((0, 0.42, 2.22)))
    M.add(strut((0.92, 0.95, 1.1), (0.92, 1.95, 0.5), 0.07), '#2a2a2a')
    M.add(box(1.6, 0.08, 2.2, y0=True), '#2a2a2a', T((0, 1.95, -0.85)))
    M.add(box(0.74, 0.45, 0.16, y0=True), '#2f6a3a', T((-0.3, 2.0, -0.2)))
    tyre(M, (0.15, 2.15, -1.35), 0.36, 0.24, (0, 0, math.pi / 2))
    for z in (1.35, -1.35):
        for sx in (-1, 1): tyre(M, (sx * 0.85, 0.38, z), 0.38, 0.28, hub='#c8c8c0')
    return M

# ---- the fort, the oasis' houses
def wall_seg(seed):
    rng = random.Random(seed); M = Mdl('wall%d' % seed, n=(1, 4, 2.55), ground=0.3)
    zs = [-1.275 + 2.55 * k / 3 for k in range(4)]
    top = [4.0 * rng.uniform(0.82, 1.0) for _ in zs]
    if seed == 2: top[1] *= 0.72
    rings = [[(-0.5, 0.0, z), (0.5, 0.0, z), (0.47, 0.75, z), (0.39, h, z), (0.0, h + 0.12, z), (-0.39, h, z), (-0.47, 0.75, z)] for z, h in zip(zs, top)]
    V, F = loft(rings); FS = ['@c*0.84' if max(V[i][1] for i in f) <= 0.8 else '@c' for f in F]
    M.addfm(V, F, FS); return M
@model
def m_wall0(): return wall_seg(0)
@model
def m_wall1(): return wall_seg(1)
@model
def m_wall2(): return wall_seg(2)

@model
def m_tower():
    """a fort's corner tower (4 square, 7 high): its walls lean in, a parapet with Sahel merlons, toron beams, slits."""
    M = Mdl('tower', n=(4, 7, 4), ground=0.3)
    sq = lambda h, y: [(-h, y, -h), (h, y, -h), (h, y, h), (-h, y, h)]
    M.add(loft([sq(2.2, 0), sq(2.05, 3.5), sq(1.9, 7.0)]), DK['mud'])
    M.add(loft([sq(2.02, 6.9), sq(2.02, 7.35)]), DK['mud2'])
    for k in range(4):
        R_ = Matrix.Rotation(k * math.pi / 2, 4, 'Y')
        for q in (-1.3, 0, 1.3):
            V = [(q - 0.32, 7.3, 1.82), (q + 0.32, 7.3, 1.82), (q + 0.32, 7.3, 2.02), (q - 0.32, 7.3, 2.02), (q, 8.1, 1.92)]
            M.add((V, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [3, 2, 1, 0]]), DK['mud2'], R_)
        for y in (2.6, 5.2):
            for q in (-0.9, 0.9): M.add(box(0.12, 0.12, 0.6), '#6a4a30', R_ @ T((q, y, 2.1 - (y - 2.6) * 0.05)))
        M.add(box(0.14, 0.9, 0.1), '#2a2018', R_ @ T((0, 4.6, 2.0 - 0.04)))
    M.add(box(1.0, 1.9, 0.1, y0=True), '#5a3a24', T((0, 0.3, 2.19)))
    return M

@model
def m_adobe():
    """an oasis house of mud brick (6 by 3.2 by 5.2, facing +z): a parapet with rounded pinnacles at the corners,
    wooden spouts, a dark wooden door, small windows."""
    M = Mdl('adobe', n=(6, 3.2, 5.2), ground=0.2)
    M.add(box(6.0, 3.2, 5.2, ch=0.08, y0=True), '@c')
    for (sx, sz, ln, rot) in ((0, 2.48, 6.0, 0), (0, -2.48, 6.0, 0), (2.88, 0, 5.2, 1), (-2.88, 0, 5.2, 1)):
        M.add(box(ln if not rot else 0.24, 0.42, 0.24 if not rot else ln, y0=True), '@c*0.92', T((sx, 3.2, sz)))
    for sx in (-1, 1):
        for sz in (-1, 1): M.add(lathe([(0.32, 0), (0.3, 0.4), (0.18, 0.75), (0.0, 0.9)], 6), '@c*0.92', T((sx * 2.85, 3.2, sz * 2.45)))
    for x in (-1.6, 1.6): M.add(box(0.14, 0.14, 0.7), '#6a4a30', T((x, 3.0, 2.8)))
    M.add(box(1.1, 2.0, 0.08, y0=True), '#5a3a24', T((0.6, 0.2, 2.62)))
    M.add(box(1.3, 0.12, 0.12), '#6a4a30', T((0.6, 2.26, 2.64)))
    for x in (-1.6,): M.add(box(0.7, 0.6, 0.06), '#2a2018', T((x, 1.9, 2.62)))
    for sx in (-1, 1): M.add(box(0.06, 0.5, 0.6), '#2a2018', T((sx * 3.02, 2.0, 0.6)))
    return M

# ---- the sand: rocks, pebbles, shrubs, mounds, ripples, ruts, a dead acacia
def rock(seed, flat_top=None):
    rng = random.Random(seed); M = Mdl('rock%d' % seed, ground=-0.35)
    V, F = ico(1.0, 0.85, 1.0, 1, 0.16, rng, flat=-0.55)
    if flat_top: V = [(x, min(y, flat_top), z) for x, y, z in V]
    sx, sz = rng.uniform(0.85, 1.15), rng.uniform(0.85, 1.15)
    M.add(([(x * sx, y, z * sz) for x, y, z in V], F), '@c'); return M
@model
def m_rock0(): return rock(0)

@model
def m_rock1(): return rock(1, 0.55)
@model
def m_rock2(): return rock(2)
@model
def m_pebble():
    M = Mdl('pebble', ground=-0.3); M.add(ico(1.0, 0.7, 1.0, 0, 0.22, random.Random(9), flat=-0.4), '@c'); return M

@model
def m_shrub():
    """a dry desert shrub: woody twigs from the sand under one dusty tuft of leaves."""
    M = Mdl('shrub', ground=0.0); rng = random.Random(11)
    V, F = ico(0.95, 0.62, 0.95, 1, 0.3, rng); M.add(([(x, y if y > 0 else y * 0.35, z) for x, y, z in V], F), '@c', T((0, 0.22, 0)))
    return M

@model
def m_mound():
    """a drift of sand: a low dome with a steep lee side and a sharp crest."""
    M = Mdl('mound', ground=None); rng = random.Random(21)
    V, F = ico(1.0, 1.0, 1.0, 1, 0.05, rng)
    V = [(x, y * (1.25 if z > 0.1 and y > 0 else 0.9), z * (0.8 if z > 0 else 1.1)) for x, y, z in V]
    M.add((V, F), '@c'); return M

@model
def m_ripple():
    """a wind ripple in the sand (in its box: x along it, y up, z across): a gentle windward slope, a steep lee."""
    M = Mdl('ripple', ground=None); V, F = [], []
    for k in range(3):
        x = -0.5 + k / 2; t = 1 - (2 * x) ** 2; bend = 0.22 * t; h = max(0.02, t ** 0.6)
        V += [(x, 0.0, -0.5 * (0.4 + 0.6 * t) + bend), (x, h, 0.18 * t + bend), (x, 0.0, 0.5 * (0.3 + 0.7 * t) + bend)]
    for k in range(2):
        a = k * 3; F += [[a, a + 1, a + 4, a + 3], [a + 1, a + 2, a + 5, a + 4]]
    M.addfm(V, F, ['@c*1.06', '@c*0.86'] * 2); return M

@model
def m_rut():
    """a wheel rut (in its box: x across it, z along): a groove between two low berms."""
    M = Mdl('rut', ground=None); prof = [(-0.5, 0.0), (-0.3, 1.0), (-0.12, 0.15), (0.12, 0.15), (0.3, 1.0), (0.5, 0.0)]
    V = [(x, y, z) for z in (-0.5, 0.5) for (x, y) in prof]; n = len(prof)
    F = [[k, k + 1, n + k + 1, n + k] for k in range(n - 1)]
    M.addfm(V, F, ['@c*1.08', '@c*0.92', '@c*0.78', '@c*0.92', '@c*1.08']); return M

@model
def m_acacia():
    """a dead acacia: a leaning trunk forking into bare branches that spread flat like an umbrella."""
    M = Mdl('acacia', ground=0.2); rng = random.Random(31)
    M.add(tube([(0, -0.2, 0), (0.15, 0.8, 0.05), (0.3, 1.7, 0.0)], [0.17, 0.13, 0.1], 4, caps=False), '#6a5444')
    for k in range(3):
        a = TAU * k / 3 + rng.uniform(-0.3, 0.3); r = rng.uniform(1.4, 2.1); h = rng.uniform(2.4, 2.9)
        mid = (0.3 + math.sin(a) * r * 0.45, 1.7 + (h - 1.7) * 0.75, math.cos(a) * r * 0.45)
        M.add(tube([(0.3, 1.6, 0), mid, (0.3 + math.sin(a) * r, h, math.cos(a) * r)], [0.08, 0.05, 0.02], 3, caps=False), '#5e4838')
    return M

# ---- poles, hulks, flags, the well, a campfire
@model
def m_tpole():
    """a wooden telegraph pole (8 m, 0.3 of it in the sand) with its cross-arm and glass insulators."""
    M = Mdl('tpole', ground=0.3)
    M.add(cyl(0.15, 0.11, 8.0, 5, caps=False, y0=0), '#7a5a3e')
    M.add(box(1.9, 0.13, 0.13), '#6a4a30', T((0, 7.5, 0)))
    for x in (-0.8, -0.3, 0.8): M.add(box(0.08, 0.14, 0.08, y0=True), '#6f9a8a', T((x, 7.57, 0)))
    return M

@model
def m_hulk():
    """an old saloon rusting in the sand (in the old box: 1.8 by 0.9 by 4.2, half of it buried): no wheels, empty
    windows, what is left of its paint on the bonnet, sand banked against one side."""
    M = Mdl('hulk', n=(1.8, 0.9, 4.2), ground=0.45)
    M.add(box(1.72, 0.66, 4.1, y0=True), DK['rust'], T((0, 0.25, 0)))
    M.add(box(1.6, 0.1, 1.2, y0=True), '#7a8a8e', T((0, 0.9, 1.3)))
    M.add(hull((-0.8, 0.9, -1.4), (0.8, 1.42, 0.7), 0.1, 0.35), '#6a3a22')
    for sx in (-1, 1):
        M.add(box(0.02, 0.36, 1.6), '#1e1814', T((sx * 0.79, 1.12, -0.4)))
        for z in (1.35, -1.3): M.add(box(0.04, 0.4, 0.8), '#1e1814', T((sx * 0.85, 0.5, z)))
    M.add(box(1.8, 0.14, 0.12), '#8a8a80', T((0, 0.55, 2.08)))
    M.add(ico(1.1, 0.55, 1.9, 1, 0.08, random.Random(4)), DK['sand'], T((0.95, 0.4, -0.2)))
    return M

@model
def m_waypoint():
    """a waypoint flag: a two-tone pole in an old tyre, a flag in the wind."""
    M = Mdl('waypoint', ground=0.2)
    for k in range(2): M.add(cyl(0.05, 0.05, 1.9, 4, caps=False, y0=k * 1.9), '#262626' if k == 0 else '#f1ede4')
    tyre(M, (0, 0.12, 0), 0.34, 0.2, (0, 0, math.pi / 2), hub='#2a2a2a')
    V, F, _ = sheet(lambda u, v: (0.04 + 0.9 * u, 2.9 + 0.68 * v, 0.07 * math.sin(u * 5.5) * u), 2, 1, 0.03)
    M.add((V, F), '@flag'); return M

@model
def m_well():
    """a well: a round wall of mud and stone, water down in it, two posts and a beam, a pulley, a rope and a bucket."""
    M = Mdl('well', ground=0.0)
    prof = [(0.9, 0.25), (0.9, 1.0), (1.05, 1.08), (1.25, 1.0), (1.22, -0.2)]
    V, F = lathe(prof, 12, caps=(False, False)); M.addfm(V, F, [DK['mud'] if (i // 12) % 2 == 0 else DK['mud2'] for i in range(len(F))])
    M.add(cyl(0.9, 0.9, 0.02, 12, y0=0.3), '#33454c')
    for sx in (-1, 1): M.add(box(0.16, 2.6, 0.16, y0=True), '#6a4a30', T((sx * 1.05, 0.2, 0)))
    M.add(box(2.4, 0.14, 0.14), '#6a4a30', T((0, 2.62, 0)))
    M.add(cyl(0.16, 0.16, 0.08, 8, y0=-0.04), '#4a3424', T((0, 2.45, 0), (0, 0, math.pi / 2)))
    M.add(strut((0, 2.4, 0.12), (0.2, 1.15, 0.6), 0.02), '#b8a58a')
    M.add(lathe([(0.11, 0), (0.15, 0.25), (0.15, 0.27)], 7, caps=(True, False)), '#5a5a58', T((0.25, 1.06, 0.95)))
    return M

@model
def m_fire():
    """a campfire: a ring of six stones, crossed logs, embers and two tongues of flame."""
    M = Mdl('fire', ground=0.0); rng = random.Random(41)
    for k in range(6):
        a = k / 6 * TAU; M.add(ico(0.25, 0.2, 0.25, 0, 0.2, rng), '#6a5a4a', T((math.sin(a) * 0.7, -0.05, math.cos(a) * 0.7)))
    M.add(cyl(0.5, 0.45, 0.06, 8, y0=0), '#2e2622')
    for k in range(3): M.add(strut((math.sin(k * 2.1) * 0.5, 0.06, math.cos(k * 2.1) * 0.5), (-math.sin(k * 2.1) * 0.25, 0.35, -math.cos(k * 2.1) * 0.25), 0.1), '#4a3020')
    M.add(cyl(0.22, 0.0, 0.85, 5, y0=0.05), '#e8742c'); M.add(cyl(0.13, 0.0, 0.55, 5, y0=0.05), '#f2c040', T((0.05, 0, 0.04)))
    return M

# ---- the arches, the rug lines
@model
def m_pillar():
    """a start/finish arch's leg (in the old box, 1.2 by 6.4 by 1.2): a lattice truss on a plate with sandbags."""
    M = Mdl('pillar', n=(1.2, 6.4, 1.2), ground=0.2); h = 0.42
    for sx in (-1, 1):
        for sz in (-1, 1): M.add(box(0.09, 6.4, 0.09, y0=True), '@c', T((sx * h, 0, sz * h)))
    for k in range(4):
        R_ = Matrix.Rotation(k * math.pi / 2, 4, 'Y')
        for q in range(8):
            y0 = 0.4 + q * 0.75; a, b = (-h, y0, h), (h, y0 + 0.75, h)
            if q % 2: a, b = (h, y0, h), (-h, y0 + 0.75, h)
            M.add(strut(a, b, 0.045), '@c', R_)
    M.add(box(1.5, 0.1, 1.5, y0=True), '#3a3a3a', T((0, 0.2, 0)))
    for k in range(4):
        a = k * math.pi / 2 + 0.785; M.add(box(0.55, 0.22, 0.32, ch=0.06, y0=True), '#c8b48a', T((math.sin(a) * 0.62, 0.28, math.cos(a) * 0.62), (0, a, 0)))
    M.add(box(1.0, 0.3, 1.0, ch=0.04, y0=True), '#e8742c', T((0, 6.15, 0)))
    return M

@model
def m_banner():
    """the arch's banner (in the old box, 14 by 1.2 by 0.5): orange cloth on a frame, chequered bands top and bottom."""
    M = Mdl('banner', n=(14, 1.2, 0.5), ground=None)
    M.add(box(14.0, 1.2, 0.36, y0=True), '@c')
    for zz in (-0.19, 0.19):
        for y0 in (0.03, 1.02):
            M.add(box(14.0, 0.15, 0.02, y0=True), '#f1ede4', T((0, y0, zz)))
            for k in range(28):
                M.add(box(0.25, 0.075, 0.03, y0=True), '#1f2a33', T((-6.875 + k * 0.5, y0 + (0.075 if k % 2 else 0), zz)))
    M.add(box(14.2, 0.1, 0.5, y0=True), '#2a2a2a', T((0, 1.2, 0)))
    return M

@model
def m_rugline():
    """rugs airing on a line between two posts (along z): each folded over the rope, its fringe hanging."""
    M = Mdl('rugline', ground=0.0)
    for z in (-3, 3): M.add(cyl(0.06, 0.05, 2.3, 5, y0=0), '#6a4a30', T((0, 0, z)))
    pts = [(0, 2.15 - 0.12 * math.sin(math.pi * k / 6), -3 + k) for k in range(7)]
    for a, b in zip(pts, pts[1:]): M.add(strut(a, b, 0.02), '#b8a58a')
    for q in range(4):
        z = -2.2 + q * 1.5; y = 2.15 - 0.12 * math.sin(math.pi * (z + 3) / 6)
        for sx in (-1, 1):
            M.add(box(0.03, 1.15, 1.25), f'@r{q}', T((sx * 0.12, y - 0.58, z), (0, 0, sx * 0.2)))
            M.add(box(0.035, 0.08, 1.25), '#e8dcc0', T((sx * 0.235, y - 1.14, z), (0, 0, sx * 0.2)))
    return M

# ---- the oasis' palms and reeds
@model
def m_palmseg():
    """a date palm's trunk, one segment (in the old cylinder: radius 1, height 1, but drawn 1.7 times as thick: the
    old trunk read as a stick from a replay's low camera): the stubs of old leaf bases in a staggered pattern."""
    M = Mdl('palmseg', ground=None)
    V, F = lathe([(1.7, 0.0), (1.86, 0.5), (1.62, 1.0)], 6, caps=(False, False))
    M.addfm(V, F, ['@c' if (i % 6 + i // 6) % 2 else '@c*0.78' for i in range(len(F))]); return M

@model
def m_palmcrown():
    """a date palm's crown (scaled by the palm's size, its origin on the trunk's top): a boot of leaf bases, seven broad
    fronds folded along their spine that rise and arch over, each with a top and an underside so they read from below
    as well as from above, two dead fronds hanging as a skirt, and a cluster of dates."""
    M = Mdl('palmcrown', ground=None); rng = random.Random(51)
    M.up = ('@c', '#8a7a52'); M.down = ('@c*0.9', '#7a6a48')
    M.add(lathe([(0.32, -0.6), (0.48, -0.15), (0.5, 0.15), (0.2, 0.45)], 6, caps=(False, True)), '#6e5a3a')
    def frond(a, L, W, up, droop, top, under, segs=3, y0=0.35):
        pts = []
        for i in range(segs + 1):
            u = i / segs; d = 0.25 + u * L; y = y0 + up * d - droop * d * d / L
            w = W * math.sin(math.pi * (0.12 + 0.82 * u)) * (1 - 0.35 * u)
            ca, sa = math.cos(a), math.sin(a)
            sp = (sa * d, y, ca * d); fold = 0.32 * w
            pts.append([(sp[0] + ca * w, y - fold, sp[2] - sa * w), sp, (sp[0] - ca * w, y - fold, sp[2] + sa * w)])
        V, F, FS = [], [], []
        for row in pts: V.extend(row)
        off = len(V); V += [(x, y - 0.035, z) for x, y, z in V]
        for i in range(segs):
            for j in range(2):
                q = [i * 3 + j, i * 3 + j + 1, (i + 1) * 3 + j + 1, (i + 1) * 3 + j]
                F.append(q); FS.append(top); F.append([off + k for k in q[::-1]]); FS.append(under)
        M.addfm(V, F, FS)
    for k in range(7):
        a = TAU * k / 7 + rng.uniform(-0.12, 0.12)
        frond(a, rng.uniform(2.7, 3.3), rng.uniform(0.5, 0.6), 0.55 if k % 2 else 0.25, rng.uniform(0.6, 0.8), '@c', '@c*0.9')
    for k in range(2):
        a = TAU * k / 2 + 0.7
        frond(a, 1.9, 0.3, -0.2, 0.9, '#8a7a52', '#7a6a48', segs=2, y0=-0.05)
    V, F = ico(0.2, 0.32, 0.2, 1, 0.12, rng); M.add((V, F), '#c46a2a', T((0.4, -0.25, 0.35)))
    return M

@model
def m_reed():
    """a clump of reeds by the water (in the old cone: radius 1, height 1): blades fanning up, one with a seed head."""
    M = Mdl('reed', ground=None)
    for k in range(3):
        a = TAU * k / 3; tip = (math.sin(a) * 0.55, 1.0, math.cos(a) * 0.55)
        M.add(([(math.sin(a + 1.6) * 0.25, 0, math.cos(a + 1.6) * 0.25), (math.sin(a - 1.6) * 0.25, 0, math.cos(a - 1.6) * 0.25), tip, (0, 0.1, 0)], [[0, 1, 2], [1, 3, 2], [3, 0, 2]]), '@c')
    M.add(cyl(0.12, 0.12, 0.25, 5, y0=0.78), '#6a4a2a')
    return M


# ---- the airliner half buried under the jump (SETPIECES.wreckJump): each piece in its own section's frame, z the nose,
# x the starboard wing, y up, built on the same rings, planforms and places as before, so it stays inside the hollow
# (nothing more than 3.5 m over its floor) and under the flight of a car that clears the gap
WK = dict(white='#eeebe4', belly='#b9b6ae', stripe='#e8742c', navy='#1f2a33', glass='#26313a', metal='#c3c6c4', dark='#2a2b2c', soot='#4a4440', inside='#3a3630', insul='#d8c070', R=2.0)
def wk_pt(g, a):
    z, r = g[0], g[1]; y = g[2] if len(g) > 2 else 0; x = g[3] if len(g) > 3 else 0; sx = g[4] if len(g) > 4 else 1
    return (x + math.sin(a) * r * sx, y + math.cos(a) * r, z)
def wk_band(a):
    a = abs(((a + math.pi) % TAU) - math.pi) / math.pi
    return WK['white'] if a < 0.56 else WK['stripe'] if a < 0.62 else WK['navy'] if a < 0.65 else WK['belly']
def wk_skin(M, rings, seg=24, torn=None, rng=None):
    """the fuselage through rings [z, r, y, x], in livery bands by angle; torn: (index of the open end, direction): its
    last ring cut in a jagged line"""
    pts = [[wk_pt(g, TAU * k / seg) for k in range(seg)] for g in rings]
    if torn is not None:
        i, d = torn
        pts[i] = [(x, y, z + d * (rng.uniform(0.1, 0.7) if k % 2 else rng.uniform(-0.15, 0.15))) for k, (x, y, z) in enumerate(pts[i])]
    V = [p for r in pts for p in r]; F, FS = [], []
    for j in range(len(rings) - 1):
        for k in range(seg):
            F.append([j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k]); FS.append(wk_band(TAU * (k + 0.5) / seg))
    M.addfm(V, F, FS)
def wk_inside(M, z, d, r):
    """an open end, seen into: the dark inside, two frames, the cabin floor, cables and insulation hanging out"""
    M.add(cyl(r * 0.94, r * 0.94, 0.05, 16, y0=0), WK['inside'], T((0, 0, z - d * 1.2), (math.pi / 2, 0, 0)))
    for q in (0.3, 0.8):
        for k in range(10):
            a0, a1 = TAU * k / 10, TAU * (k + 1) / 10
            M.add(strut(wk_pt([z - d * q, r * 0.95], a0), wk_pt([z - d * q, r * 0.95], a1), 0.08), WK['metal'])
    M.add(box(r * 1.7, 0.08, 1.2), '#4a4642', T((0, -0.55, z - d * 0.6)))
    for k, a in enumerate((0.6, 1.9, 3.6, 4.9)):
        p = wk_pt([z - d * 0.1, r * 0.85], a); q = (p[0] * 0.8, p[1] - 0.6, z + d * 0.5)
        M.add(strut(p, q, 0.04), WK['insul'] if k % 2 else '#8a8a88')
def wk_windows(M, z0, z1, r, skip=()):
    z = z0
    while z < z1:
        if not any(abs(z - s) < 0.7 for s in skip):
            for sd in (-1, 1):
                a = sd * 0.44 * math.pi; x, y, _ = wk_pt([z, r * 1.003], a)
                M.add(box(0.06, 0.4, 0.28, ch=0.0), WK['glass'], T((x, y, z), (0, 0, -a)))
        z += 0.95
def wk_door(M, z, sd, r):
    a = sd * 0.47 * math.pi; x, y, _ = wk_pt([z, r * 1.006], a)
    M.add(box(0.04, 1.9, 0.95), '#d9d5cc', T((x, y - 0.1, z), (0, 0, -a)))
    M.add(box(0.05, 0.28, 0.24), WK['glass'], T((x, y + 0.5, z), (0, 0, -a)))
def wk_wing(M, root, tip, x0, x1, y0, y1, th0, th1, axis='x', spec=None, flap=True, broken=None, rng=None):
    """a wing (or the fin, axis 'y'): root and tip chords [lead, trail] at spans x0, x1; an aerofoil section (round
    nose, thin tail), a flap strip along the trailing edge; broken: its tip end torn ragged"""
    P_ = (lambda x, y, z: (x, y, z)) if axis == 'x' else (lambda x, y, z: (y, x, z))
    prof = [(0.0, 0.0), (0.04, 0.5), (0.2, 0.62), (0.55, 0.42), (1.0, 0.04), (0.55, -0.3), (0.2, -0.38), (0.04, -0.3)]
    rings = []
    for t, (x, y, lead, trail, th) in enumerate(((x0, y0, root[0], root[1], th0), (x1, y1, tip[0], tip[1], th1))):
        c = lead - trail; r = []
        for k, (u, v) in enumerate(prof):
            xx = x + (rng.uniform(-0.5, 0.5) if (broken and t == 1 and k % 2) else 0)
            r.append(P_(xx, y + v * th, lead - u * c))
        rings.append(r)
    V, F = loft(rings); M.add((V, F), spec or WK['metal'])
    if flap:
        for t in (0.25, 0.75):
            x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t; lead = root[0] + (tip[0] - root[0]) * t; trail = root[1] + (tip[1] - root[1]) * t; th = th0 + (th1 - th0) * t
            M.add(box(abs(x1 - x0) * 0.42, 0.03, (lead - trail) * 0.22) if axis == 'x' else box(0.03, abs(x1 - x0) * 0.42, (lead - trail) * 0.22), '#9a9d9c', T(P_(x, y + th * 0.18, trail + (lead - trail) * 0.12)))
def wk_engine(M, x, y, z):
    """an engine: a nacelle round a dark fan with blades and a spinner, its pylon above"""
    prof = [(0.5, z - 1.9), (0.82, z - 1.2), (1.0, z + 0.6), (0.95, z + 2.0), (0.86, z + 1.9)]
    V, F = lathe([(r, zz) for r, zz in prof], 16, caps=(True, False))
    Rx = Matrix.Rotation(math.pi / 2, 4, 'X')
    M.add(([tuple(Matrix.Translation((x, y, 0)) @ Rx @ Vector((vx, vy, vz))) for vx, vy, vz in V], F), WK['metal'])
    M.add(cyl(0.84, 0.84, 0.05, 16, y0=0), WK['dark'], T((x, y, z + 1.7), (math.pi / 2, 0, 0)))
    for k in range(12):
        a = TAU * k / 12; M.add(box(0.08, 0.7, 0.03), '#5a5c5c', T((x + math.sin(a) * 0.42, y + math.cos(a) * 0.42, z + 1.62), (0, 0, -a + 0.3)))
    M.add(cyl(0.22, 0.0, 0.35, 8, y0=0), '#d8d8d4', T((x, y, z + 1.62), (math.pi / 2, 0, 0)))
    M.add(box(0.28, 0.9, 2.6), WK['belly'], T((x, y + 0.55 + 0.45, z - 0.4)))

@model
def m_wkFront():
    """the front section: nose to just behind the wings, its windscreen framed, windows, doors, the wings (the
    starboard one planted in the trench wall, the port one broken off), the port engine, the torn end"""
    M = Mdl('wkFront', ground=None); rng = random.Random(61); r = WK['R']
    fr = [[18.4, 0.05, -0.15], [18.2, 0.42, -0.11], [18.0, 0.7, -0.08], [17.65, 1.0, -0.05], [17.3, 1.25, -0.03], [16.8, 1.48, -0.01], [16.3, 1.68, 0], [15.0, 1.92, 0], [13.4, r, 0], [9.0, r, 0], [4.0, r, 0], [0.0, r, 0], [-3.2, r, 0]]
    wk_skin(M, fr, 24, torn=(len(fr) - 1, -1), rng=rng)
    # the cockpit: four panes in a navy frame, the side windows behind them
    for k in range(4):
        a0, a1 = (-0.24 + 0.12 * k) * math.pi + 0.01, (-0.24 + 0.12 * (k + 1)) * math.pi - 0.01
        q = [wk_pt([17.25, 1.32, 0.05], a0), wk_pt([17.25, 1.32, 0.05], a1), wk_pt([16.3, 1.73, 0.04], a1), wk_pt([16.3, 1.73, 0.04], a0)]
        M.add((q + [(x * 0.97, y - 0.03, z) for x, y, z in q], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]), WK['glass'])
    for sd in (-1, 1):
        for q in (0, 1):
            a = sd * (0.33 + 0.06 * q) * math.pi; x, y, _ = wk_pt([16.0 - q * 0.55, 1.86], a)
            M.add(box(0.06, 0.32, 0.42), WK['glass'], T((x, y, 16.0 - q * 0.55), (0, 0, -a)))
    wk_windows(M, -2.2, 12.6, r, skip=(-1.6,)); wk_door(M, 14.2, -1, r); wk_door(M, 14.2, 1, r); wk_door(M, -1.6, 1, r)
    wk_inside(M, -3.2, -1, r)
    wk_wing(M, [3.2, -3.6], [-3.4, -5.3], 1.6, 15.5, -1.15, 0.3, 0.55, 0.16, rng=rng)
    wk_wing(M, [3.2, -3.6], [-0.4, -4.6], -1.6, -8.2, -1.15, -0.45, 0.55, 0.34, broken=True, rng=rng)
    M.add(box(0.5, 0.25, 1.2), WK['metal'], T((7.0, -0.95, -4.6)))   # a flap track fairing
    wk_engine(M, -5.6, -2.3, 1.6)
    return M

@model
def m_wkTail():
    """the tail section on its side: windows, a door, the torn end, the fin in the orange livery with its white sun,
    the tailplanes (one whole in the sand, one snapped short), the APU's exhaust"""
    M = Mdl('wkTail', ground=None); rng = random.Random(62); r = WK['R']
    tr = [[-3.4, r], [-6.0, r], [-9.2, r], [-10.6, 1.92, 0.08], [-12.0, 1.78, 0.22], [-13.3, 1.56, 0.42], [-14.6, 1.32, 0.62], [-15.8, 1.06, 0.82], [-16.9, 0.78, 1.02], [-17.7, 0.54, 1.15], [-18.4, 0.3, 1.28]]
    wk_skin(M, tr, 24, torn=(0, 1), rng=rng)
    wk_windows(M, -8.6, -3.6, r); wk_door(M, -10.6, -1, r)
    wk_inside(M, -3.4, 1, r)
    wk_wing(M, [-11.6, -16.4], [-15.9, -18.2], 1.6, 6.0, 0, 0, 0.5, 0.18, axis='y', spec=WK['stripe'], flap=False)
    for sd in (-1, 1):
        M.add(cyl(0.75, 0.75, 0.02, 14, y0=0), WK['white'], T((sd * 0.2, 4.0, -15.6), (0, 0, sd * math.pi / 2)))
        M.add(cyl(0.45, 0.45, 0.02, 12, y0=0), WK['stripe'], T((sd * 0.215, 4.0, -15.6), (0, 0, sd * math.pi / 2)))
    wk_wing(M, [-14.6, -17.2], [-16.8, -18.0], -0.9, -5.6, 0.75, 1.15, 0.3, 0.1, spec=WK['white'], flap=False)
    wk_wing(M, [-14.6, -17.2], [-15.6, -17.6], 0.9, 2.6, 0.75, 0.87, 0.3, 0.22, spec=WK['white'], flap=False, broken=True, rng=rng)
    M.add(cyl(0.22, 0.18, 0.6, 8, y0=0), WK['dark'], T((0, 1.28, -18.3), (-math.pi / 2, 0, 0)))
    return M

@model
def m_wkWing():
    """the port wing's outer half, thrown onto the hollow's floor: its root torn, soot along it"""
    M = Mdl('wkWing', ground=None); rng = random.Random(63)
    wk_wing(M, [-2.6, -4.5], [0, -3.4], 7.4, 0, 0.4, 0, 0.16, 0.34, broken=True, rng=rng)   # its torn root at x 0
    M.add(box(0.4, 0.45, 3.6), WK['soot'], T((0, 0.2, -1.7)))
    M.add(box(0.12, 0.08, 1.6), WK['stripe'], T((7.2, 0.42, -2.6)))   # its navigation light's fairing
    return M

@model
def m_wkEngine():
    """the starboard engine, torn off and half sunk in the sand"""
    M = Mdl('wkEngine', ground=None); wk_engine(M, 0, 0, 0); return M

@model
def m_wkPanel():
    """a torn skin panel (in the old box: x, z across it, y 0 to 1 its thickness): bent, one corner ripped"""
    M = Mdl('wkPanel', ground=None)
    V, F, _ = sheet(lambda u, v: (-0.5 + u, 1.0 + 0.6 * math.sin(math.pi * u) * 0.5, -0.5 + v * (1 - 0.35 * u * v)), 3, 2, 1.0)
    M.add((V, F), '@c'); return M

@model
def m_wkChunk():
    """a crumpled lump of wreckage (in the old dodecahedron: radius 1)"""
    M = Mdl('wkChunk', ground=None); M.add(ico(1.0, 0.8, 1.0, 1, 0.35, random.Random(64)), '@c'); return M

@model
def m_wkWheel():
    """a main-gear wheel (in the old cylinder: radius 1, y 0 to 1)"""
    M = Mdl('wkWheel', ground=None)
    V, F = lathe([(0.55, 0.0), (0.92, 0.04), (1.0, 0.25), (1.0, 0.75), (0.92, 0.96), (0.55, 1.0)], 12, caps=(True, True))
    M.addfm(V, F, [WK['dark']] * (len(F) - 2) + ['#9a9d9c', '#9a9d9c']); return M

# ------------------------------------------------------------------ bake and write
R_G2B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))

def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 96
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = d.type == 'METAL'
        sc.cycles.device = 'GPU'
    except Exception: pass
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    sc.world.light_settings.distance = 1.2   # the AO's reach (m)

def to_object(M):
    me = bpy.data.meshes.new(M.name)
    me.from_pydata([tuple(R_G2B @ Vector(v)) for v in M.V], [], M.F)
    for p, m in zip(me.polygons, M.FM): p.material_index = m
    me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    up, down = getattr(M, 'up', ()), getattr(M, 'down', ())   # open sheets: tops turned to the sky, undersides to the ground
    for f in bm.faces:
        spec = M.pal[f.material_index]
        if (spec in up and f.normal.z < 0) or (spec in down and f.normal.z > 0): f.normal_flip()
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for k, spec in enumerate(M.pal):
        mat = bpy.data.materials.get(spec) or bpy.data.materials.new(spec); me.materials.append(mat)
    o = bpy.data.objects.new(M.name, me); bpy.context.scene.collection.objects.link(o)
    return o

def bake(o, ground):
    pl = None
    if ground is not None:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, ground)); pl = bpy.context.object
    ca = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    if pl: bpy.data.objects.remove(pl)
    return [d.color[0] for d in ca.data]

def b64(arr, fmt):
    return base64.b64encode(struct.pack('<%d%s' % (len(arr), fmt), *arr)).decode()

def export(M, o, ao):
    me = o.data; n = M.n
    P = [(R_G2B.transposed() @ v.co) for v in me.vertices]   # back to game coordinates
    P = [Vector((p.x / n[0], p.y / n[1], p.z / n[2])) for p in P]
    lo = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P))); hi = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
    c = (lo + hi) / 2; e = Vector((max((hi - lo).x / 2, 1e-4), max((hi - lo).y / 2, 1e-4), max((hi - lo).z / 2, 1e-4)))
    parts = []
    for k, spec in enumerate(M.pal):
        vmap, pos, aos, idx = {}, [], [], []
        for p in me.polygons:
            if p.material_index != k: continue
            for vi in p.vertices:
                if vi not in vmap:
                    vmap[vi] = len(vmap); q = P[vi]
                    pos += [round((q.x - c.x) / e.x * 32767), round((q.y - c.y) / e.y * 32767), round((q.z - c.z) / e.z * 32767)]
                    aos.append(max(0, min(255, round(min(1.0, ao[vi] / 0.78) * 255))))
                idx.append(vmap[vi])
        if idx: parts.append([spec, b64(pos, 'h'), b64(aos, 'B'), b64(idx, 'H')])
    tris = sum(len(p[3]) for p in parts)
    return {'b': [round(v, 5) for v in (c.x, c.y, c.z, e.x, e.y, e.z)], 'p': parts}, len(me.polygons)

def preview(o, M, path):
    """a quick look from the game camera's angle (high, behind) and a three-quarter view."""
    sc = bpy.context.scene
    for mat in o.data.materials:
        mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']; spec = mat.name
        h = spec.split('*')[0]
        if h.startswith('@'): h = {'@cloth': '#3a2e26', '@rug': '#a8322c', '@c0': '#c8642c', '@c1': '#2f4a6f', '@c2': '#e3b23c', '@team': '#2f6fb0', '@cab': '#e3b23c', '@body': '#c8382c'}.get(h, '#888888')
        k = float(spec.split('*')[1]) if '*' in spec else 1
        rgb = [int(h[i:i + 2], 16) / 255 * k for i in (1, 3, 5)]
        b.inputs['Base Color'].default_value = [x ** 2.2 for x in rgb] + [1]; b.inputs['Roughness'].default_value = 0.8
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0)); pl = bpy.context.object
    pm = bpy.data.materials.new('sand'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.75, 0.48, 0.2, 1); pl.data.materials.append(pm)
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(40), 0, math.radians(30))); sun = bpy.context.object; sun.data.energy = 4
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    d = max(o.dimensions) or 1
    for tag, loc in (('top', (0, d * 0.9, d * 2.0)), ('34', (-d * 1.3, -d * 1.5, d * 0.9))):
        bpy.ops.object.camera_add(location=loc); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 40
        cam.rotation_euler = (Vector((0, 0, d * 0.15)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = 640, 480; sc.cycles.samples = 24
        sc.render.filepath = os.path.join(path, f'{M.name}_{tag}.png'); bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)
    for x in (pl, sun): bpy.data.objects.remove(x)

def main():
    out_js = os.path.join(ROOT, 'src', 'c7_desert_models.js')
    old = {}
    if ONLY and os.path.exists(out_js):  # keep the models not rebuilt
        txt = open(out_js).read(); old = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
    data = dict(old); report = []
    for name, fn in MODELS.items():
        if ONLY and name not in ONLY: continue
        setup_scene(); M = fn(); o = to_object(M)
        ao = bake(o, None if M.ground is None else -M.ground * 0 + M.ground)
        d, tris = export(M, o, ao); d['n'] = list(M.n); data[name] = d; report.append((name, tris))
        if PREVIEW:
            os.makedirs(PREVIEW, exist_ok=True); preview(o, M, PREVIEW)
        print('MODEL', name, tris)
    with open(out_js, 'w') as f:
        f.write('// Dakar Dunes\' models, made in Blender by tools/dakar_models.py (how to run it is in its header). Generated:\n')
        f.write('// do not edit. Per model: b, the box its positions are quantised in; n, the old primitive\'s size; p, its parts\n')
        f.write('// [colour, positions (int16), ambient occlusion (uint8), triangles (uint16)], base64. Placed by dkPut (c7_desert).\n')
        f.write('const DKM_RAW = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('WROTE', out_js, sum(t for _, t in report), 'tris in', len(report), 'models')

main()
