# Rämistrasse's models, made in Blender: every prop of the map (c8_zurich.js) and its trams built here, their ambient
# occlusion baked into their vertices, and written as compact data to src/c8_zurich_models.js. The game puts them
# where the old primitives stood (c8_zurich.js runs the old builders muted and places these instead, as Dakar Dunes
# does), so nothing on the map moves. The city's buildings (Stadt Zürich's 3D model), the ETH, the opera, the paving,
# the fallen leaves and the people standing about are not here: they stay as they are.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/zurich_models.py -- [--only name,name] [--preview dir]
#
# The kit (geometry, the bake, the writer) and the frame models are authored in: tools/blender_kit.py. Most models
# are made in their old primitive's own frame (a box's bottom centre, a cylinder's foot, an icosahedron's centre) at
# its size n, so the old builder's matrix places them; n (1, 1, 1) means made in the primitive's unit frame.
import sys, os
sys.dont_write_bytecode = True   # no __pycache__ in tools/
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_kit import *

ZC = dict(stone='#d6c4a0', stone2='#c9b48e', sand='#cbbd9e', iron='#3a3c3f', iron2='#4a4c4f', green='#3f5a54', steel='#7d8486',
          blue='#1f5aa6', white='#f2f2ee', red='#d8282a', glass='#22303a', glass2='#9fc4d0', wood='#7a5a42', wood2='#5a4a3a',
          soil='#5a4636', leaf='#4f6a3a', lamp='#fff1cf', rail='#8f9295')

def nrm(V, f):
    a, b, c = Vector(V[f[0]]), Vector(V[f[1]]), Vector(V[f[2]])
    n = (b - a).cross(c - a); return n.normalized() if n.length > 1e-9 else n

def shade_by_up(V, F, spec, hi=1.1, lo=0.78):
    """colour each face by how far it faces up: lit tops, shaded undersides (a canopy's self shadow)."""
    out = []
    for f in F:
        ny = nrm(V, f).y; cen = sum((Vector(V[i]) for i in f), Vector()) / len(f)
        out.append(f'{spec}*{hi}' if ny > 0.45 else (f'{spec}*{lo}' if ny < -0.25 else spec))
    return out

def poly(M, pts, spec, out):
    """one flat face through pts, wound to face out, its winding kept by the bake (M.keep)."""
    n = Vector()
    for k in range(len(pts)):
        a, b = Vector(pts[k]), Vector(pts[(k + 1) % len(pts)]); n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    if n.dot(Vector(out)) < 0: pts = pts[::-1]
    if not hasattr(M, 'keep'): M.keep = set()
    M.keep.add(spec); M.addfm(list(pts), [list(range(len(pts)))], [spec])

def octa(c, rx, ry, rz, rng=None, j=0.0):
    """an octahedron (8 triangles) round c: a lump of foliage."""
    cx, cy, cz = c; jj = (lambda: rng.uniform(-j, j)) if rng else (lambda: 0.0)
    V = [(cx + rx * (1 + jj()), cy, cz), (cx - rx * (1 + jj()), cy, cz), (cx, cy + ry * (1 + jj()), cz), (cx, cy - ry * 0.7, cz),
         (cx, cy, cz + rz * (1 + jj())), (cx, cy, cz - rz * (1 + jj()))]
    F = [[2, 4, 0], [2, 1, 4], [2, 5, 1], [2, 0, 5], [3, 0, 4], [3, 4, 1], [3, 1, 5], [3, 5, 0]]
    return V, F

def tri_sheet(w, h, nu, nv, fn, colour, th=0.02):
    """a thin cloth (a flag) w wide along x, h tall along y, waving by fn(u, v) -> z; colour(cx, cy) -> spec of each
    triangle by its centre (0..1 from the hoist's foot). Both faces drawn, edges closed."""
    P = [[(u / nu * w, v / nv * h, fn(u / nu, v / nv)) for v in range(nv + 1)] for u in range(nu + 1)]
    V, F, FS = [], [], []
    for side, dz in ((1, th / 2), (-1, -th / 2)):
        o = len(V); V += [(x, y, z + dz) for row in P for (x, y, z) in row]
        for i in range(nu):
            for j in range(nv):
                a, b, c, d = o + i * (nv + 1) + j, o + (i + 1) * (nv + 1) + j, o + (i + 1) * (nv + 1) + j + 1, o + i * (nv + 1) + j + 1
                for t in ((a, b, d), (b, c, d)):   # split along the falling diagonal, so a flag divided along it (Zürich's) is clean
                    cu = sum(((V[k][0] / w) for k in t)) / 3; cv = sum(((V[k][1] / h) for k in t)) / 3
                    F.append(list(t) if side > 0 else [t[0], t[2], t[1]]); FS.append(colour(cu, cv))
    n1 = (nu + 1) * (nv + 1)
    ring_ = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for k in range(len(ring_)):
        (i0, j0), (i1, j1) = ring_[k], ring_[(k + 1) % len(ring_)]
        a, b = i0 * (nv + 1) + j0, i1 * (nv + 1) + j1
        F.append([b, a, n1 + a, n1 + b]); FS.append(colour((i0 + i1) / 2 / nu, (j0 + j1) / 2 / nv))
    return V, F, FS

# ================================================================== trees (c_world's addTree, wrapped for this map)
@model
def m_trunk():
    """a broadleaf's trunk (the old cyl5 at 0.2 x 2.2, as many triangles): tapered, leaning a touch, up into the crown."""
    M = Mdl('trunk', n=(0.2, 2.2, 0.2), ground=0.15)
    M.add(tube([(0, -0.05, 0), (0.08, 2.6, 0.05)], [0.25, 0.1], 5, caps=False), '#5f5246'); return M

def crown(name, seed, k):
    """a crown of foliage in the old icosahedron's frame (as many triangles): lumpy, its underside drawn up, lit on top
    and shaded below."""
    M = Mdl(name, n=(1, 1, 1), ground=-1.9); rng = random.Random(seed)
    V, F = ico(1.0, 1.0, 1.0, 0, 0.16, rng)
    V = [(x, y * (0.72 if y < 0 else 1.04), z) for x, y, z in V]
    M.addfm(V, F, shade_by_up(V, F, '@c', 1.12, 0.74)); return M

@model
def m_crownA(): return crown('crownA', 1, 3)
@model
def m_crownB(): return crown('crownB', 2, 3)

@model
def m_pineTier():
    """a tier of a conifer in the old open cone's unit frame: a star of drooping boughs round a centre."""
    M = Mdl('pineTier', n=(1, 1, 1), ground=-0.3)
    V = [(0, 1.0, 0)]; K = 6
    for k in range(2 * K):
        a = TAU * k / (2 * K); r = 1.0 if k % 2 == 0 else 0.62; V.append((math.sin(a) * r, -0.06 if k % 2 == 0 else 0.1, math.cos(a) * r))
    F = [[0, 1 + k, 1 + (k + 1) % (2 * K)] for k in range(2 * K)]
    M.addfm(V, F, ['@c*1.08' if k % 2 else '@c*0.9' for k in range(2 * K)]); return M

@model
def m_cypress():
    """an Italian cypress (the old open cone at 1.3 x 7.5): a tight flame, fullest a third of the way up."""
    M = Mdl('cypress', n=(1.3, 7.5, 1.3), ground=1.6)
    V, F = lathe([(0.55, -0.2), (1.0, 1.6), (0.92, 3.6), (0.55, 5.6), (0.0, 7.6)], 6, caps=(False, False))
    rng = random.Random(5); V = [(x * (1 + rng.uniform(-0.08, 0.08)), y, z * (1 + rng.uniform(-0.08, 0.08))) for x, y, z in V]
    M.addfm(V, F, shade_by_up(V, F, '@c', 1.12, 0.8)); return M

# ================================================================== the gardens: shrubs, flower beds, hedges, sheds
@model
def m_bush():
    """a garden shrub in autumn, in the old icosahedron's unit frame: a lumpy mound, lit on top."""
    M = Mdl('bush', n=(1, 1, 1), ground=-0.55); rng = random.Random(14)
    V, F = ico(1.0, 0.9, 1.0, 0, 0.22, rng, flat=-0.5); M.addfm(V, F, shade_by_up(V, F, '@c', 1.1, 0.76)); return M

@model
def m_bed():
    """a flower bed (the old box: a unit footprint, 0.25 high from 0.1 under the lawn): a mound of dark soil inside
    a low edging of stones."""
    M = Mdl('bed', n=(1, 0.25, 1), ground=0.1)
    out = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]
    V = [(x, 0.1, z) for x, z in out] + [(x, 0.2, z) for x, z in out] + [(x * 0.86, 0.2, z * 0.8) for x, z in out] + [(0, 0.27, 0)]
    F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 9, 8], [5, 6, 10, 9], [6, 7, 11, 10], [7, 4, 8, 11],
         [8, 9, 12], [9, 10, 12], [10, 11, 12], [11, 8, 12]]
    M.addfm(V, F, ['#a8a090'] * 4 + ['#bdb5a4'] * 4 + [ZC['soil'], '#4e3c2e', ZC['soil'], '#4e3c2e']); return M

@model
def m_bloom():
    """a clump of autumn flowers (the old icosahedron at 0.2 x 0.18): leaves spread low, a head of petals on top."""
    M = Mdl('bloom', n=(0.2, 0.18, 0.2), ground=-0.16)
    for k in range(3):
        a = TAU * k / 3 + 0.3; M.addfm([(0, -0.1, 0), (math.sin(a - 0.5) * 0.26, -0.02, math.cos(a - 0.5) * 0.26), (math.sin(a + 0.5) * 0.26, -0.02, math.cos(a + 0.5) * 0.26)],
                                      [[0, 1, 2]], [ZC['leaf']])
    V = [(0, 0.16, 0)] + [(math.sin(TAU * k / 10) * (0.2 if k % 2 == 0 else 0.1), 0.04 if k % 2 == 0 else 0.08, math.cos(TAU * k / 10) * (0.2 if k % 2 == 0 else 0.1)) for k in range(10)]
    M.addfm(V, [[0, 1 + k, 1 + (k + 1) % 10] for k in range(10)], ['@c', '@c*0.82'] * 5)
    M.up = {ZC['leaf']}; return M

@model
def m_hedge():
    """a clipped hedge (the old box, typically 2.5 long on x, 1.05 high, 0.8 thick): battered sides, a rounded top."""
    M = Mdl('hedge', n=(2.5, 1.05, 0.8), ground=0.0)
    prof = [(-0.42, 0.0), (-0.38, 0.78), (-0.26, 1.02), (0.0, 1.08), (0.26, 1.02), (0.38, 0.78), (0.42, 0.0)]
    V = [(x, y, z) for x in (-1.25, 1.25) for (z, y) in prof]; n = len(prof)
    F = [[k, n + k, n + k + 1, k + 1] for k in range(n - 1)] + [list(range(n))[::-1], list(range(n, 2 * n))]
    M.addfm(V, F, ['@c*0.84', '@c', '@c*1.1', '@c*1.14', '@c*1.04', '@c*0.92', '@c*0.86', '@c*0.86']); return M

@model
def m_shed():
    """a garden shed (the old box at 2.2 x 2.2 x 2.6): board walls, a door with a little window, a felted gable roof
    with eaves."""
    M = Mdl('shed', n=(2.2, 2.2, 2.6), ground=0.1)
    M.add(box(2.1, 2.0, 2.5, y0=True), '@c', T((0, 0.0, 0)))
    for x in (-0.7, 0.0, 0.7): M.add(box(0.04, 1.96, 0.02), '@c*0.8', T((x + 0.33, 1.0, 1.255)))
    M.add(box(0.8, 1.6, 0.04, y0=True), '@c*0.7', T((-0.4, 0.1, 1.26)))
    M.add(box(0.5, 0.4, 0.04), ZC['glass'], T((0.55, 1.35, 1.26)))
    # the roof: two slopes over the gable ends (front and back), its overhang
    for s in (-1, 1):
        M.add(box(1.32, 0.06, 2.9), '#7f5e52', T((s * 0.6, 2.32, 0), (0, 0, -s * 0.52)))
    for z in (-1.25, 1.25): poly(M, [(-1.05, 2.0, z), (1.05, 2.0, z), (0, 2.6, z)], '@c*0.9', (0, 0, z))
    return M

# ================================================================== zhTools: the café terraces, benches, street furniture
@model
def m_sitter():
    """someone sitting (frame: the floor under the chair, facing +z): thighs out level, shins down, a back leaning a
    touch, arms forward to the table, a head with hair."""
    M = Mdl('sitter', ground=0.0)
    for sx in (-1, 1): M.add(tube([(sx * 0.1, 0.5, -0.06), (sx * 0.1, 0.5, 0.38), (sx * 0.1, 0.02, 0.42)], [0.075, 0.065, 0.055], 3, caps=False), '@legs')
    M.add(hull((-0.19, 0.46, -0.16), (0.19, 1.02, 0.08), 0.05), '@cloth', T((0, 0, 0), (-0.08, 0, 0)))
    for sx in (-1, 1): M.add(tube([(sx * 0.22, 0.98, -0.04), (sx * 0.2, 0.76, 0.32)], [0.05, 0.04], 3, caps=False), '@cloth*0.85')
    M.add(ico(0.11, 0.13, 0.11, 0), '@skin', T((0, 1.16, -0.02)))
    M.add(octa((0, 1.22, -0.04), 0.12, 0.08, 0.13), '#3a2e26')
    return M

@model
def m_cafeTable():
    """a bistro table (frame: the old leg's foot, cyl8 at 0.05 x 0.72): a round top with a rim, a column, a cast foot."""
    M = Mdl('cafeTable', n=(0.05, 0.72, 0.05), ground=0.0)
    M.add(cyl(0.24, 0.04, 0.07, 6, caps=False), ZC['iron'])
    M.add(cyl(0.03, 0.03, 0.66, 4, caps=False, y0=0.06), ZC['iron'])
    M.add(cyl(0.42, 0.42, 0.035, 10, caps=True, y0=0.72), '@top')
    return M

@model
def m_chair():
    """a bistro chair (frame: the old seat box, 0.4 x 0.05 x 0.4, facing +z): four splayed legs, a slatted seat, a
    curved back."""
    M = Mdl('chair', n=(0.4, 0.05, 0.4), ground=-0.42)
    M.add(box(0.4, 0.04, 0.4, y0=True), '@c', T((0, 0.0, 0.01)))
    for sx in (-1, 1):   # splayed front legs; the back legs run on up into the back's uprights
        M.add(tube([(sx * 0.17, 0.0, 0.17), (sx * 0.2, -0.42, 0.21)], 0.015, 3, caps=False), ZC['iron'])
        M.add(tube([(sx * 0.2, -0.42, -0.22), (sx * 0.17, 0.0, -0.17), (sx * 0.18, 0.46, -0.26)], 0.015, 3, caps=False), ZC['iron'])
    M.add(box(0.38, 0.14, 0.025), '@c', T((0, 0.38, -0.235), (-0.15, 0, 0))); return M

@model
def m_parasol():
    """a café parasol (frame: the old pole, cyl5 at 0.04 x 2.5): a pole, ribbed canopy panels drooping to a valance."""
    M = Mdl('parasol', n=(0.04, 2.5, 0.04), ground=0.0)
    M.add(cyl(0.035, 0.03, 2.62, 4, caps=False), '#d8d8d4')
    M.add(cyl(0.22, 0.2, 0.06, 4, caps=True), '#4a4c4f')
    K = 8; V = [(0, 2.62, 0)] + [(math.sin(TAU * k / K) * 1.45, 2.12, math.cos(TAU * k / K) * 1.45) for k in range(K)] \
        + [(math.sin(TAU * (k + 0.5) / K) * 1.32, 2.2, math.cos(TAU * (k + 0.5) / K) * 1.32) for k in range(K)] \
        + [(math.sin(TAU * k / K) * 1.45, 1.96, math.cos(TAU * k / K) * 1.45) for k in range(K)]
    F, FS = [], []
    for k in range(K):
        a, b, m = 1 + k, 1 + (k + 1) % K, 1 + K + k
        F += [[0, a, m], [0, m, b]]; FS += ['@c', '@c*0.9']
        F += [[a, 1 + 2 * K + k, 1 + 2 * K + (k + 1) % K, b]]; FS += ['@c*0.82']
    M.addfm(V, F, FS)
    M.addfm([(0, 2.1, 0)] + [(math.sin(TAU * k / K) * 1.4, 2.08, math.cos(TAU * k / K) * 1.4) for k in range(K)],
            [[0, 1 + (k + 1) % K, 1 + k] for k in range(K)], ['@c*0.6'] * K)
    M.add(ico(0.06, 0.06, 0.06, 0), '#d8d8d4', T((0, 2.66, 0)))
    return M

@model
def m_planter():
    """a terrace's planter (the old box, 0.5 x 0.5, about 3 long on z): a wooden trough, soil, clipped box shrubs."""
    M = Mdl('planter', n=(0.5, 0.5, 3.0), ground=0.0); rng = random.Random(8)
    M.add(box(0.5, 0.5, 3.0, y0=True), '#8a7a6a'); M.add(box(0.56, 0.05, 3.06, y0=True), '#6a5a4a', T((0, 0.48, 0)))
    for z in (-1.1, -0.35, 0.4, 1.12): V, F = octa((0, 0.78, z), 0.3, 0.34, 0.42, rng, 0.15); M.addfm(V, F, shade_by_up(V, F, '@g', 1.1, 0.75))
    return M

@model
def m_menuBoard():
    """a café's chalk board (the old box at 0.6 x 1.0 x 0.08, leaning): an A-frame, black slate in a wooden frame."""
    M = Mdl('menuBoard', n=(0.6, 1.0, 0.08), ground=0.0)
    M.add(box(0.6, 1.0, 0.05, y0=True), '#6a4a30'); M.add(box(0.5, 0.78, 0.02, y0=True), '#2a2826', T((0, 0.12, 0.03)))
    M.add(box(0.6, 0.9, 0.04, y0=True), '#6a4a30', T((0, 0, -0.42), (0.3, 0, 0)))
    for y in (0.62, 0.48, 0.34): M.add(box(0.36, 0.02, 0.01), '#e8e2d4', T((0, 0.12 + y, 0.045)))
    return M

@model
def m_awning():
    """one stripe of an awning (the old box at 1.2 along the wall, 0.05, 1.6 out from it, pitched down): canvas with a
    sag and a scalloped valance hanging at its front."""
    M = Mdl('awning', n=(1.2, 0.05, 1.6), ground=None)
    zs = (-0.8, 0.0, 0.8); ys = (0.05, 0.0, 0.05)
    V = [(x, y, z) for (z, y) in zip(zs, ys) for x in (-0.6, 0.6)]
    V += [(x, y - 0.03, z) for (z, y) in zip(zs, ys) for x in (-0.6, 0.6)]
    M.addfm(V, [[0, 2, 3, 1], [2, 4, 5, 3], [6, 7, 9, 8], [8, 9, 11, 10]], ['@c', '@c', '@c*0.86', '@c*0.86']); M.up = {'@c'}; M.down = {'@c*0.86'}
    # the valance: hangs plumb from the front edge (the stripe is pitched 0.38 down, so turned back by it)
    R = Matrix.Rotation(-0.38, 4, 'X'); o = Vector((0, 0.03, 0.8))
    W = [tuple(o + R @ Vector(p)) for p in [(-0.6, 0, 0), (0.6, 0, 0), (0.6, -0.24, 0), (0.0, -0.32, 0), (-0.6, -0.24, 0)]]
    poly(M, W, '@c*0.97', R @ Vector((0, 0, 1))); poly(M, [tuple(Vector(w) - R @ Vector((0, 0, 0.015))) for w in W], '@c*0.74', R @ Vector((0, 0, -1))); return M

@model
def m_grate():
    """a cast-iron tree grate (the old box at 1.4 x 0.04 x 1.4): a frame of rings round the trunk's hole."""
    M = Mdl('grate', n=(1.4, 0.04, 1.4), ground=0.0)
    g = [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7]
    V = [(x, 0.04, z) for z in g for x in g]; F, FS = [], []
    for i in range(5):
        for j in range(5):
            a = i * 6 + j; F.append([a, a + 6, a + 7, a + 1]); FS.append('#2a2c2e' if (i, j) == (2, 2) else ('#4a4c4f' if (i + j) % 2 else '#3a3c3f'))
    M.addfm(V, F, FS); M.up = {'#2a2c2e', '#4a4c4f', '#3a3c3f'}; return M

@model
def m_bench():
    """a Zürich park bench (frame: on the ground, the old seat's place, facing +z): wooden slats on two cast-iron
    sides, seat and back."""
    M = Mdl('bench', ground=0.0)
    for k, z in enumerate((0.16, 0.0, -0.16)): M.add(box(1.8, 0.04, 0.12, y0=True), ZC['wood'] if k != 1 else '#6e5038', T((0, 0.42 - k * 0.01, z)))
    for k, y in enumerate((0.6, 0.8)): M.add(box(1.8, 0.11, 0.035), ZC['wood'], T((0, y, -0.25), (-0.18, 0, 0)))
    for x in (-0.75, 0.75):   # the cast-iron sides: a front leg, a back leg sweeping up into the back's support
        M.add(tube([(x, 0.0, 0.2), (x, 0.42, 0.2)], 0.035, 3, caps=False), ZC['iron'])
        M.add(tube([(x, 0.0, -0.2), (x, 0.42, -0.18), (x, 0.92, -0.32)], 0.035, 3, caps=False), ZC['iron'])
    return M

@model
def m_bin():
    """Zürich's litter bin (the old cyl8 at 0.25 x 0.9): a grey-green drum on a foot, a hooded lid with a slot."""
    M = Mdl('bin', n=(0.25, 0.9, 0.25), ground=0.0)
    M.add(lathe([(0.12, 0.0), (0.2, 0.05), (0.24, 0.12), (0.25, 0.78), (0.27, 0.8), (0.27, 0.88), (0.2, 0.98), (0.0, 1.0)], 7, caps=(False, False)), '#4a5a4e')
    M.add(box(0.26, 0.06, 0.03), '#1e2220', T((0, 0.88, 0.25), (0.5, 0, 0)))
    M.add(box(0.06, 0.04, 0.01), '#e8e2d4', T((0, 0.5, 0.25)))
    return M

@model
def m_litfass():
    """an advertising column (the old cyl8 at 0.6 x 3.0): a plinth, three rings of posters, a cornice and a domed
    green cap with a finial."""
    M = Mdl('litfass', n=(0.6, 3.0, 0.6), ground=0.0); K = 9
    M.add(lathe([(0.66, 0.0), (0.66, 0.22), (0.6, 0.3)], K, caps=(False, False)), '#b8b2a6')
    rows = [(0.3, 1.15), (1.15, 2.0), (2.0, 2.8)]
    for r, (y0, y1) in enumerate(rows):
        V, F = cyl(0.6, 0.6, y1 - y0, K, caps=False, y0=y0)
        M.addfm(V, F, [f'@p{(r + k) % 3}' if (k + r) % 4 else '#f2f2ee' for k in range(K)])
    M.add(lathe([(0.6, 2.8), (0.7, 2.86), (0.72, 2.98), (0.62, 3.02), (0.5, 3.3), (0.22, 3.5), (0.0, 3.55)], K, caps=(True, False)), '#3f5a54')
    M.add(cyl(0.03, 0.0, 0.3, 4, caps=False, y0=3.55), '#c8a050')
    return M

@model
def m_brunnen():
    """a Zürich drinking fountain (frame: the trough's foot, 1.0 x 2.2, facing +z): a stone trough with a moulded
    rim, the water in it, a column with a capital and its spout, the jet falling into the trough."""
    M = Mdl('brunnen', ground=0.1)
    o = [(-0.5, -1.1), (0.5, -1.1), (0.5, 1.1), (-0.5, 1.1)]
    def ch(p, c):  # chamfer the corners of an outline by c
        out = []
        for k in range(len(p)):
            a, b, d = Vector(p[k - 1]), Vector(p[k]), Vector(p[(k + 1) % len(p)])
            out += [tuple(b + (a - b).normalized() * c), tuple(b + (d - b).normalized() * c)]
        return out
    oo = ch(o, 0.12); ii = ch([(x * 0.76, z * 0.9) for x, z in o], 0.08); n = len(oo)
    V = [(x, 0.0, z) for x, z in oo] + [(x, 0.66, z) for x, z in oo] + [(x * 1.04, 0.7, z * 1.02) for x, z in oo] + [(x, 0.7, z) for x, z in ii] + [(x, 0.6, z) for x, z in ii]
    F = [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)] + [[n + k, n + (k + 1) % n, 2 * n + (k + 1) % n, 2 * n + k] for k in range(n)] \
        + [[2 * n + k, 2 * n + (k + 1) % n, 3 * n + (k + 1) % n, 3 * n + k] for k in range(n)] + [[3 * n + k, 3 * n + (k + 1) % n, 4 * n + (k + 1) % n, 4 * n + k] for k in range(n)]
    M.addfm(V, F, ['#b8b2a6'] * n + ['#a9a39a'] * n + ['#c8c2b6'] * n + ['#9a948a'] * n)
    M.addfm([(x, 0.6, z) for x, z in ii], [list(range(n))[::-1]], ['#6f9aae']); M.up = {'#6f9aae'}
    M.add(lathe([(0.2, 0.6), (0.17, 0.7), (0.14, 1.75), (0.2, 1.85), (0.2, 1.95), (0.1, 2.05), (0.0, 2.1)], 6, caps=(False, False)), '#a9a39a', T((0, 0, -0.6)))
    M.add(cyl(0.025, 0.025, 0.3, 4, caps=True), '#8a6a3a', T((0, 1.45, -0.6), (math.pi / 2, 0, 0)))
    M.add(box(0.03, 0.72, 0.03, y0=True), '#cfe4ee', T((0, 0.62, -0.3)))
    return M

@model
def m_tub():
    """a flower tub (frame: the old pot, cyl8 at 0.5 x 0.55): a stone tub with a rim, soil, a clipped shrub, flowers."""
    M = Mdl('tub', n=(0.5, 0.55, 0.5), ground=0.0); rng = random.Random(3)
    M.add(lathe([(0.36, 0.0), (0.44, 0.06), (0.5, 0.48), (0.56, 0.52), (0.56, 0.58), (0.48, 0.58)], 7, caps=(False, False)), '#9a958a')
    M.add(cyl(0.48, 0.48, 0.01, 7, caps=True, y0=0.53), ZC['soil'])
    V, F = octa((0, 0.78, 0), 0.38, 0.3, 0.38, rng, 0.15); M.addfm(V, F, shade_by_up(V, F, '@b', 1.1, 0.75))
    for k in range(4):
        a = TAU * k / 4 + 0.6; c = (math.sin(a) * 0.32, 0.74, math.cos(a) * 0.32)
        V = [(c[0], c[1] + 0.12, c[2])] + [(c[0] + math.sin(TAU * q / 5) * 0.13, c[1], c[2] + math.cos(TAU * q / 5) * 0.13) for q in range(5)]
        M.addfm(V, [[0, 1 + q, 1 + (q + 1) % 5] for q in range(5)], [f'@f{k}'] * 5)
    return M

@model
def m_bollard():
    """a cast-iron bollard (the old cyl8 at 0.1 x 0.8): a foot, a shaft, a ring and a domed head."""
    M = Mdl('bollard', n=(0.1, 0.8, 0.1), ground=0.0)
    M.add(lathe([(0.13, 0.0), (0.11, 0.08), (0.09, 0.62), (0.12, 0.66), (0.12, 0.72), (0.1, 0.76), (0.0, 0.84)], 7, caps=(False, False)), ZC['iron']); return M

@model
def m_bike():
    """a bicycle (frame: on the ground, along z): spoked wheels, a diamond frame in the old frame's colour, a saddle,
    the handlebars."""
    M = Mdl('bike', ground=0.0)
    for z in (-0.55, 0.55):
        Ro = [(0, 0.34 + math.cos(TAU * k / 8) * 0.34, z + math.sin(TAU * k / 8) * 0.34) for k in range(8)]
        Ri = [(0, 0.34 + math.cos(TAU * k / 8) * 0.29, z + math.sin(TAU * k / 8) * 0.29) for k in range(8)]
        for sx in (-1, 1):
            for k in range(8): poly(M, [(sx * 0.015, *Ro[k][1:]), (sx * 0.015, *Ro[(k + 1) % 8][1:]), (sx * 0.015, *Ri[(k + 1) % 8][1:]), (sx * 0.015, *Ri[k][1:])], '#2a2a2a', (sx, 0, 0))
            poly(M, [(sx * 0.005, 0.32, z - 0.29), (sx * 0.005, 0.32, z + 0.29), (sx * 0.005, 0.36, z + 0.29), (sx * 0.005, 0.36, z - 0.29)], '#9a9a9a', (sx, 0, 0))
    bb, seat, head, rear, front = (0, 0.32, -0.05), (0, 0.78, -0.2), (0, 0.8, 0.36), (0, 0.34, -0.55), (0, 0.34, 0.55)
    for a, b in ((bb, seat), (seat, head), (bb, head), (bb, rear), (seat, rear), (head, front)):
        M.add(tube([a, b], 0.02, 3, caps=False), '@frame')
    M.add(hull((-0.06, 0.82, -0.32), (0.06, 0.86, -0.1), 0.02), '#1e1e1e')
    M.add(tube([(-0.24, 0.92, 0.32), (0, 0.9, 0.38), (0.24, 0.92, 0.32)], 0.016, 3, caps=False), '#3a3a3a')
    M.add(tube([head, (0, 0.92, 0.37)], 0.02, 3, caps=False), '@frame')
    return M

# ================================================================== lamps, poles, the Polyterrasse, flags
@model
def m_lampPole():
    """a street lamp's pole (the old cyl5, 0.1 wide, its height stretched): a foot, a fluted shaft, a collar."""
    M = Mdl('lampPole', n=(0.1, 6.0, 0.1), ground=0.2)
    M.add(lathe([(0.2, -0.2), (0.2, 0.3), (0.13, 0.45), (0.09, 0.6), (0.07, 5.7), (0.1, 5.75), (0.1, 5.85), (0.06, 6.0)], 6, caps=(False, True)), '#4a4c4f'); return M

@model
def m_lampHead():
    """a street lamp's lantern (the old box at 0.6 x 0.2 x 0.4): a flat housing, its glowing glass underneath."""
    M = Mdl('lampHead', n=(0.6, 0.2, 0.4), ground=None)
    M.add(hull((-0.32, 0.08, -0.22), (0.32, 0.22, 0.22), 0.08), '#3a3c3f'); M.add(box(0.5, 0.08, 0.32, y0=True), ZC['lamp'], T((0, 0.0, 0)))
    M.add(box(0.12, 0.08, 0.12, y0=True), '#3a3c3f', T((0, 0.22, 0))); return M

@model
def m_tramPole():
    """a tram line's pole (the old cyl5 at 0.13 x 8): a tapered steel mast on a concrete foot, bands, a cap, and the
    bracket the span wire hangs from."""
    M = Mdl('tramPole', n=(0.13, 8.0, 0.13), ground=0.2)
    M.add(lathe([(0.24, 0.0), (0.24, 0.35), (0.11, 0.45), (0.075, 7.6), (0.11, 7.7), (0.0, 7.9)], 5, caps=(False, False)), '#5a5c60')
    M.add(box(0.06, 0.06, 0.5), '#5a5c60', T((0, 7.35, 0.22)))
    M.add(box(0.18, 0.06, 0.06), '#d8d8d4', T((0, 2.8, 0.0)))
    return M

@model
def m_spanLamp():
    """a lamp hung on the span wire (the old box at 0.5 x 0.25 x 0.5): a shallow dish, a glowing bowl below."""
    M = Mdl('spanLamp', n=(0.5, 0.25, 0.5), ground=None)
    M.add(lathe([(0.0, 0.3), (0.08, 0.3), (0.3, 0.08), (0.0, 0.08)], 6, caps=(False, False)), '#e8e4d8')
    M.add(lathe([(0.24, 0.08), (0.0, -0.03)], 6, caps=(False, False)), ZC['lamp']); return M

@model
def m_balustrade():
    """the Polyterrasse's balustrade (the old box at 0.4 x 1.0 x 2.04 along the road): a plinth, turned stone
    balusters and the coping."""
    M = Mdl('balustrade', n=(0.4, 1.0, 2.04), ground=0.0)
    M.add(box(0.42, 0.22, 2.06, y0=True), '#ddd4c2'); M.add(box(0.46, 0.14, 2.06, y0=True), '#ece6d8', T((0, 0.88, 0)))
    for k in range(4):
        z = -0.765 + k * 0.51
        M.add(lathe([(0.07, 0.22), (0.11, 0.46), (0.05, 0.7), (0.08, 0.88)], 4, caps=(False, False)), '#e6ded0', T((0, 0, z), (0, math.pi / 4, 0)))
    return M

@model
def m_pillar():
    """a pillar in the balustrade (the old box at 0.55 x 1.25 x 0.55): panelled, capped, a stone ball on top."""
    M = Mdl('pillar', n=(0.55, 1.25, 0.55), ground=0.0)
    M.add(box(0.55, 1.12, 0.55, y0=True), '#e2d8c4'); M.add(box(0.64, 0.1, 0.64, y0=True), '#ece6d8', T((0, 1.1, 0)))
    for r in range(4): M.add(box(0.3, 0.6, 0.02), '#d6ccb6', Matrix.Rotation(r * math.pi / 2, 4, 'Y') @ T((0, 0.6, 0.28)))
    M.add(ico(0.16, 0.16, 0.16, 1), '#e6ded0', T((0, 1.36, 0))); return M

@model
def m_flagpole():
    """a flagpole (the old cyl5 at 0.07 x 9): a foot, a white shaft, a gilded ball."""
    M = Mdl('flagpole', n=(0.07, 9.0, 0.07), ground=0.0)
    M.add(lathe([(0.14, 0.0), (0.12, 0.3), (0.07, 0.4), (0.045, 8.9)], 5, caps=(False, True)), '#d8d8d4')
    M.add(ico(0.09, 0.09, 0.09, 1), '#c8a050', T((0, 9.0, 0))); return M

def flag(name, colour):
    """a flag (frame: the old red or white box at 1.8 x 1.8 x 0.04, its foot at the middle of the bottom edge): cloth
    waving away from the pole, its hoist on -x."""
    M = Mdl(name, n=(1.8, 1.8, 0.04), ground=None)
    wave = lambda u, v: 0.16 * math.sin(u * 4.2 + v * 0.8) * u
    V, F, FS = tri_sheet(1.8, 1.8, 5, 5, wave, colour, 0.03)
    M.addfm([(x - 0.9, y, z) for x, y, z in V], F, FS); return M

@model
def m_flagCH():
    def c(u, v):
        x, y = u - 0.5, v - 0.5
        return '#ffffff' if (abs(x) < 0.1 and abs(y) < 0.31) or (abs(y) < 0.1 and abs(x) < 0.31) else '#d8282a'
    return flag('flagCH', c)
@model
def m_flagZH():
    return flag('flagZH', lambda u, v: '#ffffff' if v > 1 - u else '#1f6fc0')

# ================================================================== the tram stops
@model
def m_shelter():
    """a VBZ tram shelter (frame: its foot at the kerb side's middle, facing the road on +z, 7 long on x): a glass
    roof on a steel frame, glass at the back and one end, a bench, a lit advertising panel."""
    M = Mdl('shelter', ground=0.0)
    M.add(box(7.1, 0.1, 1.9, y0=True), '#c8cccc', T((0, 2.5, 0))); M.add(box(6.8, 0.04, 1.6, y0=True), ZC['glass2'], T((0, 2.6, 0)))
    M.add(box(7.2, 0.18, 0.08), '#5a5c60', T((0, 2.6, 0.95))); M.add(box(7.2, 0.18, 0.08), '#5a5c60', T((0, 2.6, -0.95)))
    for x in (-3.2, 3.2):
        M.add(box(0.1, 2.5, 0.1, y0=True), '#5a5c60', T((x, 0, -0.6)))
        M.add(box(0.06, 0.06, 1.8), '#5a5c60', T((x, 2.45, 0.0)))
    M.add(box(6.4, 1.9, 0.04, y0=True), ZC['glass2'], T((0, 0.3, -0.85))); M.add(box(6.5, 0.06, 0.08, y0=True), '#5a5c60', T((0, 2.2, -0.85)))
    M.add(box(0.04, 1.9, 1.3, y0=True), ZC['glass2'], T((3.2, 0.3, -0.2)))
    M.add(box(1.3, 1.9, 0.14, y0=True), '#e8eef2', T((-2.4, 0.3, -0.78))); M.add(box(1.16, 1.7, 0.02, y0=True), '#f6e0b0', T((-2.4, 0.4, -0.7)))
    M.add(box(2.6, 0.05, 0.4, y0=True), '#8a8d8f', T((0.6, 0.45, -0.55))); M.add(box(0.05, 0.45, 0.3, y0=True), '#5a5c60', T((-0.6, 0, -0.55)))
    M.add(box(0.05, 0.45, 0.3, y0=True), '#5a5c60', T((1.8, 0, -0.55)))
    return M

@model
def m_ticketMachine():
    """a VBZ ticket machine (the old box at 0.5 x 1.6 x 0.35): a blue cabinet, its screen and keys, a lit top."""
    M = Mdl('ticketMachine', n=(0.5, 1.6, 0.35), ground=0.0)
    M.add(hull((-0.25, 0.0, -0.17), (0.25, 1.6, 0.17), 0.0, 0.08), ZC['blue'])
    M.add(box(0.36, 0.26, 0.02), '#22303a', T((0, 1.18, 0.15), (-0.2, 0, 0)))
    M.add(box(0.3, 0.2, 0.02), '#c8cccc', T((0, 0.88, 0.17)))
    M.add(box(0.12, 0.06, 0.03), '#2a2a2a', T((0.08, 0.55, 0.17)))
    M.add(box(0.52, 0.14, 0.37, y0=True), '#e8eef2', T((0, 1.6, 0))); return M

# ================================================================== the Polybahn's viaduct and stations
PB_SEG = 2.51   # a bay of the viaduct: 1.02 x its length / ceil(length / 2.5), the old builder's numbers (c8_zurich)
@model
def m_pbDeck():
    """a bay of the Polybahn's deck (the old box at 3.0 x 0.4 x one bay): a steel deck with edge beams, sleepers
    across it between the rails."""
    M = Mdl('pbDeck', n=(3.0, 0.4, PB_SEG), ground=None)
    M.add(prism([(-1.5, 0.0), (1.5, 0.0), (1.5, 0.46), (1.36, 0.46), (1.36, 0.3), (-1.36, 0.3), (-1.36, 0.46), (-1.5, 0.46)], -PB_SEG / 2, PB_SEG / 2), '#5f6466', T((0, 0, 0), (-math.pi / 2, 0, 0)))   # the U along z
    for z in (-0.63, 0.63): M.add(box(1.8, 0.08, 0.24, y0=True), '#4a3e34', T((0, 0.3, z)))
    return M

@model
def m_girder():
    """a steel member (the old box's unit frame, its length on z): an I-section."""
    M = Mdl('girder', n=(1, 1, 1), ground=None)
    w, t = 0.5, 0.18
    prof = [(-w, 0), (w, 0), (w, t), (t / 2, t), (t / 2, 1 - t), (w, 1 - t), (w, 1), (-w, 1), (-w, 1 - t), (-t / 2, 1 - t), (-t / 2, t), (-w, t)]
    n = len(prof); V = [(x, y, z) for z in (-0.5, 0.5) for x, y in prof]
    F = [[k, (k + 1) % n, n + (k + 1) % n, n + k][::-1] for k in range(n)]
    M.add((V, F), '#7d8486'); return M

@model
def m_post():
    """a steel post (the old box's unit frame, its length on y): an I-section."""
    M = Mdl('post', n=(1, 1, 1), ground=None)
    w, t = 0.5, 0.2
    prof = [(-w, -w), (w, -w), (w, -w + t), (t / 2, -w + t), (t / 2, w - t), (w, w - t), (w, w), (-w, w), (-w, w - t), (-t / 2, w - t), (-t / 2, -w + t), (-w, -w + t)]
    n = len(prof); V = [(x, y, z) for y in (0, 1) for x, z in prof]
    F = [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)]
    M.add((V, F), '#7d8486'); return M

@model
def m_pbPier():
    """a pier under the viaduct (the old box at 2.2 x its height x 1.0, made at 8 m): a concrete column with
    chamfered edges and a bearing cap."""
    M = Mdl('pbPier', n=(2.2, 8.0, 1.0), ground=0.3)
    M.add(prism([(-0.9, -0.5), (-0.7, -0.6), (0.7, -0.6), (0.9, -0.5), (0.9, 0.5), (0.7, 0.6), (-0.7, 0.6), (-0.9, 0.5)][::-1], 0.0, 7.6), '#8a8d8f')
    M.add(box(2.3, 0.4, 1.3, y0=True), '#9a9d9f', T((0, 7.6, 0))); return M

@model
def m_pbStation():
    """a Polybahn station (the old box at 7 x 4.2 x 8): rendered walls on a stone plinth, tall windows, the doors at
    its ends."""
    M = Mdl('pbStation', n=(7, 4.2, 8), ground=0.0)
    M.add(box(7, 3.98, 8, y0=True), '#e8e2d4'); M.add(box(7.1, 0.6, 8.1, y0=True), '#c9c2b4')
    for sx in (-1, 1):
        for z in (-2.6, -0.9, 0.9, 2.6): M.add(box(0.04, 2.0, 1.0, y0=True), ZC['glass'], T((sx * 3.51, 1.2, z)))
    for sz in (-1, 1):
        M.add(box(2.0, 2.6, 0.04, y0=True), '#3c4a54', T((0, 0.0, sz * 4.01))); M.add(box(2.4, 0.2, 0.3), '#5f6466', T((0, 2.7, sz * 4.1)))
    M.add(box(7.2, 0.25, 8.2, y0=True), '#d6d0c2', T((0, 3.95, 0))); return M

@model
def m_pbRoof():
    """the station's roof (the old gable at 8 x 1.6 x 9): standing-seam metal, its eaves."""
    M = Mdl('pbRoof', n=(8, 1.6, 9), ground=None)
    for s in (-1, 1):
        V = [(s * 4.15, -0.05, -4.6), (s * 4.15, -0.05, 4.6), (0, 1.6, 4.6), (0, 1.6, -4.6)]
        M.addfm(V + [(x, y - 0.12, z) for x, y, z in V], [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], ['#5f6466', '#4f5456', '#5f6466', '#5f6466', '#5f6466', '#5f6466'])
    for z in (-4.55, 4.55): poly(M, [(-4.0, 0, z), (4.0, 0, z), (0, 1.5, z)], '#d8d2c4', (0, 0, z))
    return M

@model
def m_pbCar():
    """the Polybahn's red car (frame: its middle on the track, along z up the slope): three compartments stepped to
    stay level, windows, white roofs, the running gear under them."""
    M = Mdl('pbCar', ground=None)
    slope = 41.5 / math.hypot(127, 80)   # ZH.polybahn's rise over its run (c8_zurich)
    M.add(box(2.2, 0.5, 9, y0=False), '#3a3c3f', T((0, -0.2, 0), (-math.atan(slope), 0, 0)))
    for k in range(3):
        zc = -3 + k * 3; yc = zc * slope
        M.add(box(2.5, 2.6, 3.05, ch=0.06, y0=True), '#d8282a', T((0, yc - 0.1, zc)))
        for sx in (-1, 1): M.add(box(0.03, 0.95, 2.5, y0=True), '#2c3a44', T((sx * 1.26, yc + 1.05, zc)))
        for sz in (-1, 1): M.add(box(2.0, 0.9, 0.03, y0=True), '#2c3a44', T((0, yc + 1.05, zc + sz * 1.53)))
        M.add(box(2.62, 0.16, 3.12, y0=True), '#f2f2ee', T((0, yc + 2.5, zc)))
    for z in (-3.6, 3.6):
        for sx in (-1, 1): M.add(cyl(0.3, 0.3, 0.14, 6, caps=True, y0=-0.07), '#2a2a2a', T((sx * 0.75, -0.2 + z * slope, z), (0, 0, math.pi / 2)))
    return M

# ================================================================== the university's tower, churches
@model
def m_uniTower():
    """the University of Zürich's tower (the old box at 12 x 58 x 12): a sandstone shaft on a rusticated base,
    pilastered corners, windows in pairs up every face, a cornice, a clock, and the copper-roofed lantern."""
    M = Mdl('uniTower', n=(12, 58, 12), ground=0.5)
    M.add(box(12.4, 18, 12.4, y0=True), '#cbbd9e'); M.add(box(12, 40, 12, y0=True), '#d6c8aa', T((0, 18, 0)))
    for r in range(4):
        R = Matrix.Rotation(r * math.pi / 2, 4, 'Y')
        for x in (-5.6, 5.6): M.add(box(0.8, 40, 0.3, y0=True), '#ccbc9a', R @ T((x, 18, 6.05)))
        for y in range(5): M.add(box(12.6, 0.2, 0.2, y0=True), '#bcae90', R @ T((0, 2.6 + y * 3.4, 6.2)))
        for f in range(9):
            for x in (-2.0, 2.0): M.add(box(1.4, 2.4, 0.08, y0=True), '#3d4650', R @ T((x, 20 + f * 3.6, 6.0)))
        M.add(lathe([(1.2, 0), (1.2, 0.1)], 12, caps=(False, True)), '#f2ede2', R @ T((0, 54.8, 6.05)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        M.add(box(2.6, 4, 0.1, y0=True), '#3d4650', R @ T((0, 2.0, 6.25)))
    M.add(box(13.2, 1.0, 13.2, y0=True), '#e2d4b4', T((0, 57.5, 0))); M.add(box(12.4, 0.8, 12.4, y0=True), '#d6c8aa', T((0, 58.5, 0)))
    M.add(lathe([(5.4, 59.3), (4.9, 61.2), (3.6, 63.3), (1.8, 64.6), (1.2, 64.8)], 8, caps=(False, False)), '#6f9a86')
    M.add(cyl(1.2, 1.1, 2.2, 8, caps=False, y0=64.8), '#e2d4b4'); M.add(lathe([(1.6, 67.0), (0.9, 68.2), (0.0, 69.4)], 8, caps=(False, False)), '#6f9a86')
    M.add(cyl(0.06, 0.02, 2.0, 4, caps=False, y0=69.3), '#c8a050')
    return M

@model
def m_churchTower():
    """a church's tower (the old box at 6 wide, made at 36 high): a plain plastered shaft, a string course, louvred
    belfry openings near the top, a clock face."""
    M = Mdl('churchTower', n=(6, 36, 6), ground=0.5)
    M.add(box(6, 36, 6, y0=True), '#e6e0d4'); M.add(box(6.3, 0.5, 6.3, y0=True), '#cfc6b4', T((0, 24, 0))); M.add(box(6.4, 0.6, 6.4, y0=True), '#cfc6b4', T((0, 35.4, 0)))
    for r in range(4):
        R = Matrix.Rotation(r * math.pi / 2, 4, 'Y')
        M.add(box(1.4, 4.0, 0.1, y0=True), '#3a3634', R @ T((0, 28.5, 3.0)))
        M.add(lathe([(1.0, 0), (1.0, 0.1)], 10, caps=(False, True)), '#2e2c2a', R @ T((0, 25.8, 3.02)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        for y in (6, 14): M.add(box(0.8, 1.8, 0.1, y0=True), '#3d4650', R @ T((0, y, 3.0)))
    return M

@model
def m_spire():
    """a church's spire (the old 7-sided cone at 4.4 x 9): an octagonal copper spire with a ball and a cross."""
    M = Mdl('spire', n=(4.4, 9, 4.4), ground=None)
    M.add(lathe([(4.5, 0.0), (3.2, 1.0), (0.4, 8.6), (0.0, 9.0)], 8, caps=(True, False)), '@c')
    M.add(ico(0.25, 0.25, 0.25, 0), '#c8a050', T((0, 9.2, 0)))
    M.add(box(0.08, 1.4, 0.08, y0=True), '#c8a050', T((0, 9.3, 0))); M.add(box(0.7, 0.08, 0.08), '#c8a050', T((0, 10.2, 0))); return M

# ================================================================== the Quaibrücke
QB_SEG = 2.08   # a sample of the road (DS 2 m) x 1.04
@model
def m_qbDeck():
    """a bay of the Quaibrücke's deck (the old box at 17 x 1.2 x one bay): the slab, its moulded fascia and cornice
    both sides, girders underneath."""
    M = Mdl('qbDeck', n=(17, 1.2, QB_SEG), ground=None)
    M.add(box(16.4, 0.7, QB_SEG, y0=True), '#6f7472', T((0, 0.5, 0)))
    for s in (-1, 1):   # the fascia and its cornice, one moulded profile along the bay
        prof = [(8.2, 0.0), (8.55, 0.0), (8.55, 0.55), (8.7, 0.62), (8.7, 0.78), (8.55, 0.82), (8.55, 1.05), (8.7, 1.12), (8.7, 1.22), (8.2, 1.22)]
        n = len(prof); V = [(s * x, y, z) for z in (-QB_SEG / 2, QB_SEG / 2) for x, y in prof]
        M.addfm(V, [[k, k + 1, n + k + 1, n + k] for k in range(n - 1)], ['#8a8d88', '#8a8d88', '#3f5a54', '#3f5a54', '#3f5a54', '#8a8d88', '#9a9c96', '#9a9c96', '#9a9c96'])
    for x in (-4.0, 4.0): M.add(box(0.5, 0.6, QB_SEG, y0=True), '#5e6260', T((x, 0.0, 0)))
    return M

@model
def m_qbRail():
    """a bay of the Quaibrücke's railing (the old box at 0.18 x 1.05 x one bay): green cast iron, a handrail, a
    bottom rail, balusters with rings between them."""
    M = Mdl('qbRail', n=(0.18, 1.05, QB_SEG), ground=None)
    M.add(box(0.14, 0.08, QB_SEG, y0=True), '#3f5a54', T((0, 0.97, 0))); M.add(box(0.1, 0.08, QB_SEG, y0=True), '#3f5a54', T((0, 0.08, 0)))
    for k in range(6):   # balusters: flat bars, both faces
        z = -0.83 + k * 0.33
        for sx in (-1, 1): poly(M, [(sx * 0.012, 0.15, z - 0.025), (sx * 0.012, 0.15, z + 0.025), (sx * 0.012, 0.97, z + 0.025), (sx * 0.012, 0.97, z - 0.025)], '#36504a*1', (sx, 0, 0))
    for sx in (-1, 1):   # a ring between the middle bars
        poly(M, [(sx * 0.014, 0.56 + math.cos(TAU * q / 6) * 0.13, 0.165 + math.sin(TAU * q / 6) * 0.13) for q in range(6)], '#36504a*1', (sx, 0, 0))
    M.add(box(0.2, 1.15, 0.16, y0=True), '#36504a', T((0, 0.0, -1.0)))
    return M

@model
def m_qbLamp():
    """a candelabra on the Quaibrücke (the old cyl5 at 0.1 x 5.5): a cast foot, a ringed column, two arms with glass
    globes and a crown."""
    M = Mdl('qbLamp', n=(0.1, 5.5, 0.1), ground=0.0)
    M.add(lathe([(0.3, 0.0), (0.3, 0.2), (0.14, 0.5), (0.12, 1.1), (0.16, 1.2), (0.07, 1.4), (0.07, 4.6), (0.11, 4.7), (0.0, 4.75)], 6, caps=(False, False)), '#3f5a54')
    for s in (-1, 1):
        M.add(tube([(0, 4.45, 0), (s * 0.4, 4.6, 0), (s * 0.55, 4.9, 0)], 0.035, 3, caps=False), '#3f5a54')
        M.add(ico(0.22, 0.24, 0.22, 0), '#f6eccc', T((s * 0.55, 5.15, 0)))
    M.add(ico(0.26, 0.28, 0.26, 0), '#f6eccc', T((0, 5.2, 0))); M.add(cyl(0.12, 0.0, 0.22, 6, caps=False, y0=5.45), '#3f5a54')
    return M

@model
def m_qbPier():
    """a pier of the Quaibrücke in the Limmat (the old box at 15 x its height x 3.2, made 4 high): dressed stone,
    pointed cutwaters up- and downstream, a cornice under the deck."""
    M = Mdl('qbPier', n=(15, 4.0, 3.2), ground=None)
    M.add(prism([(6.0, 1.6), (8.6, 0.0), (6.0, -1.6), (-6.0, -1.6), (-8.6, 0.0), (-6.0, 1.6)], 0.0, 3.6), '#a9a59c')
    M.add(box(15.4, 0.4, 3.6, y0=True), '#bab6ac', T((0, 3.6, 0)))
    for y in (1.0, 2.2): M.add(box(15.1, 0.06, 3.26, y0=True), '#9a968c', T((0, y, 0)))
    return M

@model
def m_tornBeam():
    """the broken end of the deck (the old box at 0.3 x 1.2 x about 1.7): a torn I-beam, its web ripped at an angle."""
    M = Mdl('tornBeam', n=(0.3, 1.2, 1.7), ground=None)
    for y in (0.0, 1.1): M.add(box(0.3, 0.1, 1.7, y0=True), '#5a5e5c', T((0, y, 0)))
    V = [(0, 0.1, -0.85), (0, 0.1, 0.85), (0, 1.1, 0.55), (0, 1.1, -0.85), (0, 0.6, 0.95)]
    M.add(([(x - 0.03, y, z) for x, y, z in V] + [(x + 0.03, y, z) for x, y, z in V], [[0, 3, 2, 4, 1], [5, 6, 9, 7, 8][::-1], [0, 1, 6, 5], [3, 8, 7, 2], [0, 5, 8, 3], [1, 4, 9, 6], [4, 2, 7, 9]]), '#6a5848')
    return M

@model
def m_swan():
    """a swan on the Limmat (the old icosahedron at 0.5 x 0.35 x 0.8): a full body, tail up, a curved neck, an orange
    bill with its black knob."""
    M = Mdl('swan', n=(0.5, 0.35, 0.8), ground=None)
    rings = [ring((0, 0.0, z), rx, ry, 6, 'z', a0=math.pi / 2) for z, rx, ry in ((-0.75, 0.06, 0.08), (-0.45, 0.38, 0.24), (0.1, 0.5, 0.32), (0.5, 0.32, 0.24), (0.7, 0.12, 0.12))]
    rings[0] = [(x, y + 0.18, z) for x, y, z in rings[0]]
    M.add(loft(rings), '#f6f4ee')
    M.add(tube([(0, 0.15, 0.55), (0, 0.55, 0.62), (0, 0.78, 0.5), (0, 0.82, 0.62)], [0.07, 0.06, 0.055, 0.05], 4, caps=True), '#f6f4ee')
    M.add(cyl(0.035, 0.015, 0.16, 4, caps=True), '#e8742c', T((0, 0.8, 0.66), (math.pi / 2 - 0.3, 0, 0)))
    M.add(ico(0.03, 0.03, 0.03, 0), '#1e1e1e', T((0, 0.84, 0.68)))
    return M

# ================================================================== the trams (SETPIECES.zhTrams): a section in its own frame
def tram_section(name, cab):
    """a section of a VBZ low-floor tram, 2.4 wide, along z from -3.5 (the bellows) to 3.5 (to the nose on a cab):
    a blue skirt over the bogie, white body, a dark window band cut into panes by white pillars, double doors each
    side, a roof with rounded edges and its gear; a cab has the tapered nose, the raked windscreen in a white frame,
    the route display and headlights."""
    M = Mdl(name, ground=-0.1)
    W, z0, z1 = 2.4, -3.5, (3.15 if cab else 3.5)
    zm, L = (z0 + z1) / 2, z1 - z0
    # the body's cross-section: skirt, waist, window band, the cant rail rounding into the roof
    prof = [(-1.15, 0.22), (-1.2, 0.35), (-1.2, 1.3), (-1.2, 2.45), (-1.12, 2.78), (-0.95, 2.88), (0.95, 2.88), (1.12, 2.78), (1.2, 2.45), (1.2, 1.3), (1.2, 0.35), (1.15, 0.22)]
    cols = [ZC['blue'], ZC['blue'], ZC['white'], ZC['white'], '#e8e8e4', '#d8d8d4', '#e8e8e4', ZC['white'], ZC['white'], ZC['blue'], ZC['blue'], '#2a2c2e']
    n = len(prof); V = [(x, y, z) for z in (z0, z1) for x, y in prof]
    F = [[k, n + k, n + (k + 1) % n, (k + 1) % n] for k in range(n)]
    M.addfm(V, F, cols)
    M.addfm(V, [list(range(n)), list(range(n, 2 * n))[::-1]], [ZC['white'], ZC['white']])
    M.add(box(2.1, 0.3, L - 0.6, y0=True), '#3a3c3f', T((0, -0.05, zm)))
    for z in ((z0 + 0.9, z1 - 0.9) if not cab else (z0 + 0.9,)):
        for sx in (-1, 1): M.add(cyl(0.32, 0.32, 0.12, 6, caps=True, y0=-0.06), '#2a2a2a', T((sx * 0.9, 0.28, z), (0, 0, math.pi / 2)))
    # the window band and its pillars, both sides
    for sx in (-1, 1):
        M.add(box(0.02, 0.92, L - 0.5, y0=True), ZC['glass'], T((sx * 1.205, 1.38, zm)))
        for z in [z0 + 0.3 + k * 1.2 for k in range(int((L - 0.5) / 1.2) + 1)]: M.add(box(0.03, 0.92, 0.12, y0=True), ZC['white'], T((sx * 1.215, 1.38, min(z, z1 - 0.3))))
        dz = -1.6 if cab else 0.6
        M.add(box(0.03, 2.0, 1.3, y0=True), '#3c4a54', T((sx * 1.21, 0.36, dz)))
        for k in (-1, 1): M.add(box(0.035, 1.1, 0.5, y0=True), '#5a6a74', T((sx * 1.215, 1.1, dz + k * 0.32)))
        M.add(box(0.04, 2.02, 0.05, y0=True), ZC['white'], T((sx * 1.22, 0.36, dz)))
        M.add(box(0.02, 0.06, L - 0.3, y0=True), '#e3b23c', T((sx * 1.205, 1.18, zm)))
    M.add(box(1.5, 0.38, 2.6, ch=0.08, y0=True), '#b8bab8', T((0, 2.86, -1.2 if cab else -0.4)))
    M.add(box(2.1, 2.3, 0.4, y0=True), '#4a4d50', T((0, 0.45, z0 - 0.2)))
    for k in range(4): M.add(box(2.14, 0.06, 0.42, y0=True), '#3a3c3f', T((0, 0.75 + k * 0.5, z0 - 0.2)))
    if cab:
        zf, wf, yb, ym, yw, yt = 4.3, 0.92, 0.35, 1.3, 1.42, 2.85
        nose = lambda pts, spec, out: poly(M, list(pts), spec + '*1', out)
        for ya, yb2, spec in ((0.22, yb, '#2a2c2e'), (yb, ym, ZC['blue']), (ym, yw, ZC['white'])):
            nose([(-W / 2, ya, z1), (-wf, ya, zf), (-wf, yb2, zf), (-W / 2, yb2, z1)], spec, (-1, 0, 0.4))
            nose([(W / 2, yb2, z1), (wf, yb2, zf), (wf, ya, zf), (W / 2, ya, z1)], spec, (1, 0, 0.4))
            nose([(-wf, ya, zf), (wf, ya, zf), (wf, yb2, zf), (-wf, yb2, zf)], spec, (0, 0, 1))
        nose([(-wf, 0.22, zf), (-W / 2, 0.22, z1), (W / 2, 0.22, z1), (wf, 0.22, zf)], '#2a2c2e', (0, -1, 0))
        gl, gr, tl, tr = (-wf, yw, zf), (wf, yw, zf), (-W / 2 + 0.05, yt, z1 + 0.05), (W / 2 - 0.05, yt, z1 + 0.05)
        nose([gl, gr, tr, tl], ZC['white'], (0, 0.75, 0.66))
        nose([(-W / 2, yw, z1), (-W / 2 + 0.05, yt, z1 + 0.05), (-wf, yw, zf)], ZC['white'], (-1, 0, 0))
        nose([(W / 2, yw, z1), (wf, yw, zf), (W / 2 - 0.05, yt, z1 + 0.05)], ZC['white'], (1, 0, 0))
        quad = lambda a, b, c, d, spec: nose([a, b, c, d], spec, (0, 0.75, 0.66))
        lerp = lambda p, q, u: tuple(p[i] + (q[i] - p[i]) * u for i in range(3))
        def pane(u0, u1, ins, spec):
            a, b, c, d = lerp(gl, tl, u0), lerp(gr, tr, u0), lerp(gr, tr, u1), lerp(gl, tl, u1)
            o = lambda p, s: (p[0] + s * ins, p[1] + 0.016, p[2] + 0.016)
            quad(o(a, 1), o(b, -1), o(c, -1), o(d, 1), spec)
        pane(0.08, 0.74, 0.12, ZC['glass']); pane(0.8, 0.95, 0.22, '#141414'); pane(0.84, 0.91, 0.36, '#f0a830')
        M.add(box(W - 0.1, 0.06, 0.3, y0=True), ZC['white'], T((0, yt, z1 - 0.05)))
        for x in (-0.62, 0.62): M.add(box(0.34, 0.16, 0.04), '#fff6dc', T((x, 0.86, zf - 0.005)))
        M.add(box(1.3, 0.05, 0.04), '#e8e8e2', T((0, 0.52, zf - 0.005)))
        for sx in (-1, 1): M.add(box(0.06, 0.18, 0.12), '#2a2a2a', T((sx * 1.25, 2.1, z1 - 0.2)))
    else:
        M.add(box(0.7, 0.1, 0.5, y0=True), '#3a3836', T((0, 2.9, 2.1)))
        for rx in (0.6, -0.6): M.add(box(0.05, 0.05, 1.8), '#3a3836', T((0, 3.3, 2.1), (rx, 0, 0)))
        M.add(box(1.6, 0.04, 0.12), '#5a5c60', T((0, 3.72, 2.1)))
    return M

@model
def m_tramCab(): return tram_section('tramCab', True)
@model
def m_tramMid(): return tram_section('tramMid', False)

run(os.path.join(ROOT, 'src', 'c8_zurich_models.js'), 'ZHM_RAW', "Rämistrasse's", 'zhPut (c8_zurich)',
    {'@c': '#c47b44', '@legs': '#2f3a4a', '@cloth': '#c8382c', '@skin': '#e0bfa0', '@top': '#e8e2d4', '@g': '#5f8a4a', '@frame': '#c8382c',
     '@p0': '#c8382c', '@p1': '#2f6fb0', '@p2': '#e3b23c', '@b': '#6f7a44', '@f0': '#c8382c', '@f1': '#b8487a', '@f2': '#e3b23c', '@f3': '#8a4ab0'})
