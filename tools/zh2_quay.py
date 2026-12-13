"""The Zürich city map's quays along the Limmat by the Bahnhofbrücke, modelled in Blender: writes src/c9_zurich2_quay.js (ZH2_QUAY).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely numpy pillow   (once: Blender 5.3 as a Python
                                                                                              module, ~400 MB, and shapely)
    /tmp/bpy/bin/python tools/zh2_quay.py [--render DIR] [--views a,b] [--samples N] [--blend FILE]
  or, with Blender installed (and shapely in its Python):
    blender -b -P tools/zh2_quay.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) on a patch of the terrain model as the game lays it, with the river's water;
--blend FILE saves the scene.

The quay walls on both banks of the Limmat by the Bahnhofbrücke and the promenades on them: on Central's side the
Limmatquai south of the bridge (along the route, by the Polybahn) and the quay north of it past the Hotel Central, and on the
far side the Bahnhofquai north of the bridge (the route runs along it). Each wall: sandstone ashlar in courses from under the
water up to the promenade, dark and wet along the waterline, a coping and a steel railing like the bridge's (flat bars), iron
ladders and, at the little bastion by the bridge's south-east corner, mooring posts. On the promenades: paving from the
railing to the street's kerb, tall lamps like the bridge's, benches facing the river, bins, bollards by the bridge's
north-east corner, people walking.

Measured, from open data only (Google Earth views and photos were looked at for what is there, nothing measured from them):
- the walls' lines: OpenStreetMap's bank of the Limmat (the outer way 148349762 of the river's multipolygon, 1598599), in
  BANKS: each from the bridge's corner along the quay;
- how far each promenade reaches: to the nearest street (OpenStreetMap's car roads, at their widths, src/c9_zurich2_osm.js);
- the heights: the terrain model (src/c9_zurich2_dem.js), as the game has it.
Designed: the ashlar, the coping, the railing (the bridge's), the ladders, the posts, where the lamps, benches, bins and
bollards stand.

How it sits in the game (c9_zurich2.js, zh2Quays): the terrain model's 2 m grid can't hold an upright wall (the banks were
slopes of rock-coloured triangles): its points on the river's side of each wall line and up to BACK m behind it go down to
the river bed (low), and the grid's own triangles there, as they were, are laid back over it as a lid (gen.dem.lid; lid:
each changed triangle's part behind the wall at its old corners' heights), so the ground the car and everything else stands
on is exactly the old one; the river's water reaches the walls (water: a band in front of each, more of LIMMAT's polygons).
The promenades are laid in zh2City's walk layer on the grid's triangles (lay), and OpenStreetMap's layers give way to them
(cut); zh2Walls' steps of the grid there go (zone). Colliders: the railings.
The river between the bridge's south edge and the bastion at its south-east corner, which LIMMAT's polygons leave out and
BRIDGES (tools/zh2_terrain.js) had raised to a deck along the route bending onto Central, goes down to the bed too, with
the points before the east abutment's face that tools/zh2_bridge.py kept (read from src/c9_zurich2_bridge.js: run this
after it), and the water reaches up under the deck's edge (DECK_S).

Frame: the map's (x east, y up, z south, metres). In Blender (x, -z, y), Z up.

ZH2_QUAY = { o: [x, y, z] (m), pal: ['#rrggbb', ...],
  shells: [{ v, i, c, cast }], kits: { name: { v, i, c } }, put: { name: base64 Int16 placements }, cast: [kit names]
    (as ZH2_BRG's: zh2KitMeshes builds it),
  low: [[grid index, height in cm], ...], lid: base64 Int16 [x, y, z] in cm from o, three per triangle,
  lay: { walk, qwalk: as lid } (the promenades; paving under everything else behind the walls, where the old ground showed: a
    layer of zh2City's under all of OpenStreetMap's, so its streets and pavements lie over it), cut: base64 Int16 [x, z] in cm from o, three per triangle, zone: the same (the grid's changed triangles),
  water: [[[x, z] in cm, ...], ...] (polygons), box: [[x, z, hx, hz, yaw, y0, y1] in cm and 1e-4 rad],
  benches: [[x, y, z, yaw] in cm and 1e-4 rad], spots: [[x, y, z in cm, facing x, z * 100]] }
"""
import sys, os, math, re, gzip, base64, struct, json, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_quay.js'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
BRG = os.path.join(ROOT, 'src', 'c9_zurich2_bridge.js')
OSMJS = os.path.join(ROOT, 'src', 'c9_zurich2_osm.js')

import shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, GeometryCollection
from shapely.ops import unary_union
import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- what is built
# the walls' lines, each from the bridge's corner along the quay (OpenStreetMap's bank of the Limmat, way 148349762), and how
# far along it the wall goes (m); pad: a platform inside the walls, level with their tops (the bastion at the bridge's south-east
# corner: the terrain model had the bank's slope there, and the lid followed it down into a hollow)
BANKS = [
    dict(name='central-north', len=132, pts=[(-89.8, -440.6), (-83.1, -446.5), (-82.3, -449.6), (-81.6, -452.5), (-132.5, -590.3)]),
    dict(name='central-south', len=118, pad=[(-84.7, -405.4), (-83.4, -398.8), (-77.7, -397.9), (-76.8, -398.5), (-75.0, -402.0), (-76.0, -406.0), (-84.7, -406.0)],
         pts=[(-84.7, -405.4), (-83.4, -398.8), (-77.7, -397.9), (-76.8, -398.5), (-74.2, -393.8), (-71.9, -387.7),
                                             (-69.7, -379.6), (-68.5, -371.2), (-67.3, -371.2), (-66.5, -341.8), (-72.4, -301.2), (-75.4, -284.0)]),
    dict(name='bahnhofquai', len=104, pts=[(-152.8, -445.6), (-155.7, -461.0), (-165.3, -464.1), (-165.3, -479.6), (-165.6, -495.9), (-167.2, -516.3),
                                          (-169.3, -527.5), (-173.0, -542.2)]),
]
# the Bahnhofbrücke's south edge by Central (its railing's outer face, tools/zh2_bridge.py: RAIL_S_EAST flaring out to the bastion
# at the south-east corner), east to west; and its frame there (AXIS: s along it from the east abutment's line, t to the south)
DECK_S = [(-84.7, -405.4), (-86.4, -405.9), (-90.8, -407.6), (-94.6, -409.1), (-98.2, -410.5), (-103.7, -411.4), (-110.7, -412.0),
          (-119.6, -412.8), (-126.0, -413.3)]
AXIS = dict(p0=(-88.4959, -425.0205), u=(-0.99657857, -0.08265085), end=-3.7, se=-5.4, face=2.3, back=2.9)  # end: the deck's laid end
# on the quay; se: the bastion; face: the east abutment's face (zh2_bridge.py's EAST), back: how far behind it the grid goes down (its BACK)
BED = -0.3          # the river bed (the terrain model's, LIMMAT's)
BACK = 2.9          # the grid is lowered this far behind each wall's face, so its slope down to the bed is under the lid
FRONT = 6.0         # and in front of it (where the grid still stood above the bed), and the water is laid this far out
PROM = dict(max=12.0, min=0.0, under=0.15)  # the promenade: from the wall to the street's kerb (at most max m), under the kerb a little
FOOT = -1.6         # the wall's foot (under the bed)
WET = 0.45          # the wet band over the water
COURSE = dict(h=0.44, l=(0.7, 1.6), gap=0.035, proud=0.03)  # the ashlar: courses, stones' lengths, the joints, how far proud
COPE = dict(w=0.5, over=0.06, t=0.16, rise=0.1)  # the coping: width, overhang over the face, thickness, its top over the promenade
RAIL = dict(h=1.10, post=2.0, bar=0.14, bw=0.035, bt=0.014, top=0.075, topt=0.05, low=0.10, inset=0.2)  # the bridge's railing, inset m from the face
LAMP = dict(h=9.6, r=0.11, arm=0.95, every=26.0, inset=0.9)  # the bridge's lamps, every m along the promenade's street side
BENCH = dict(every=17.0, off=1.5, minw=3.2)  # benches facing the river: every m, off m from the railing, where the promenade is that wide
LADDER = dict(every=42.0, w=0.45)
POSTS = [(-83.0, -398.7), (-80.6, -398.4), (-78.3, -398.0)]  # mooring posts on the little bastion's face by the bridge (south-east)
BOLLARDS = dict(bank='central-north', s=(4.0, 22.0), every=1.6)  # by the bridge's north-east corner, along the promenade's street side

PAL = ['#c9bfa6', '#bdb299', '#d3c9b1', '#b1a68e', '#c4b89c',  # 0-4 sandstone ashlar
       '#8f8676',  # 5 joints (the face behind the stones)
       '#5b574d', '#4c4a43',  # 6, 7 wet stone at the waterline, under the water
       '#d6d0c2',  # 8 coping
       '#9ea4a7',  # 9 railing steel
       '#3a3d40',  # 10 ladders, posts (dark iron)
       '#a9adaf', '#e6e4dc', '#fff1cf',  # 11 lamp poles, 12 lamp heads, 13 their glass
       '#6b6f72', '#8a5a3c',  # 14 bins, 15 bench wood
       '#55595d',  # 16 bench frames, bollards
       '#e8e6df',  # 17 bollards' bands
       ]
STONE, JOINT, WETC, UNDER, COPEC, STEEL, IRON, POLE, HEAD, GLASS, BIN, WOOD, FRAME, BAND = 0, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17

# ---------------------------------------------------------------- the ground: the terrain model's grid
def read_dem(path):
    t = open(path, encoding='utf-8').read()
    num = lambda k: float(re.search(r'\b' + k + r': (-?[\d.]+)', t).group(1))
    cs, x0, z0, nx, nz = num('cs'), num('x0'), num('z0'), int(num('nx')), int(num('nz'))
    rows = base64.b64decode(re.search(r"rows: '([^']*)'", t).group(1)); data = base64.b64decode(re.search(r"data: '([^']*)'", t).group(1))
    g = [float('nan')] * (nx * nz); p = 0
    r16 = lambda u, o: struct.unpack_from('<h', u, o)[0]
    for q in range(0, len(rows), 6):
        j, i0, n = struct.unpack_from('<HHH', rows, q)
        v = r16(data, p); p += 2; g[j * nx + i0] = v / 100
        for k in range(1, n):
            b = data[p]; p += 1
            if b == 128: v += r16(data, p); p += 2
            else: v += b - 256 if b > 127 else b
            g[j * nx + i0 + k] = v / 100
    return dict(g=g, cs=cs, x0=x0, z0=z0, nx=nx, nz=nz)

def terrain(D, g):
    """terrainAt (c_world) over the grid g: the cell cut along its diagonal"""
    cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    def at(x, z):
        fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        hA, hB, hC, hD = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i + 1], g[(j + 1) * nx + i]
        return hA + u * (hC - hD) + v * (hD - hA) if v > u else hA + u * (hB - hA) + v * (hC - hB)
    return at

def grid_tris(D, region):
    """the grid's triangles (as the game splits its cells) that region touches: {(i, j, k): ((i, j) x3)}"""
    cs, x0, z0 = D['cs'], D['x0'], D['z0']; P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    bx0, bz0, bx1, bz1 = region.bounds; prep = shapely.prepared.prep(region); out = {}
    for j in range(int((bz0 - z0) // cs) - 1, int((bz1 - z0) // cs) + 2):
        for i in range(int((bx0 - x0) // cs) - 1, int((bx1 - x0) // cs) + 2):
            A, Bc, C, Dd = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
            for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                if prep.intersects(Polygon([P(*p) for p in q])): out[(i, j, k)] = q
    return out

def on_grid(D, g, geom, tris=None, hf=None):
    """geom laid on the grid's triangles at g's heights (or hf(x, z)'s): [[(x, y, z) x3]], each piece on its triangle"""
    cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']; P = lambda i, j: (x0 + i * cs, z0 + j * cs); out = []
    for key, q in (tris or grid_tris(D, geom)).items():
        T = Polygon([P(*p) for p in q]); part = T.intersection(geom)
        if part.is_empty or part.area < 1e-6: continue
        (xa, za), (xb, zb), (xc, zc) = [P(*p) for p in q]; ha, hb, hc = [g[p[1] * nx + p[0]] for p in q]
        if not (ha == ha and hb == hb and hc == hc): continue
        det = (zb - zc) * (xa - xc) + (xc - xb) * (za - zc)
        def h(x, z):
            l0 = ((zb - zc) * (x - xc) + (xc - xb) * (z - zc)) / det; l1 = ((zc - za) * (x - xc) + (xa - xc) * (z - zc)) / det
            return l0 * ha + l1 * hb + (1 - l0 - l1) * hc
        for pg in polys(part):
            for t in tris2d(pg): out.append([(p[0], hf(*p) if hf else h(*p), p[1]) for p in t])
    return out

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon) and p.area > 1e-6]

def tris2d(poly):
    out = []
    if poly.is_empty: return out
    for t in shapely.constrained_delaunay_triangles(poly).geoms:
        c = list(t.exterior.coords)[:3]
        if abs((c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0])) > 1e-9: out.append(c)
    return out

def read_osm():
    t = open(OSMJS, encoding='utf-8').read()
    def arr(name):
        s = t.index('\n' + name + ':') + len(name) + 2; depth = 0
        for k in range(s, len(t)):
            if t[k] == '[': depth += 1
            elif t[k] == ']':
                depth -= 1
                if depth == 0: return json.loads(t[s:k + 1])
    pl = lambda a: [(a[k] / 10, a[k + 1] / 10) for k in range(0, len(a) - 1, 2)]
    roads = [(r[0], r[1] / 10, pl(r[2])) for r in arr('roads')]
    bld = [pl(b[3]) for b in arr('bld')]
    trees = arr('trees'); trees = [(trees[k] / 10, trees[k + 1] / 10) for k in range(0, len(trees), 3)]
    pts = [(p[0], p[1] / 10, p[2] / 10) for p in arr('pts')]
    return roads, bld, trees, pts

# ---------------------------------------------------------------- a wall's line
class Bank:
    def __init__(s, d, at0):
        s.name = d['name']; P = d['pts']; L = d['len']
        pts = [P[0]]; acc = 0.0
        for a, b in zip(P, P[1:]):
            seg = math.dist(a, b)
            if acc + seg >= L: t = (L - acc) / seg; pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); break
            pts.append(b); acc += seg
        s.P = pts; s.line = LineString(pts); s.L = s.line.length; s.pad = Polygon(d['pad']) if d.get('pad') else None
        # the land's side: where the ground stands higher, a few metres off the middle of the line
        m = s.line.interpolate(s.L / 2); a = s.line.interpolate(s.L / 2 - 1); b = s.line.interpolate(s.L / 2 + 1)
        dx, dz = b.x - a.x, b.y - a.y; n = math.hypot(dx, dz); nl = (-dz / n, dx / n)  # left of the way along it
        s.side = 1 if at0(m.x + nl[0] * 4, m.y + nl[1] * 4) > at0(m.x - nl[0] * 4, m.y - nl[1] * 4) else -1  # 1: the land on the left
    def frame(s, d):
        """at d m along: the point, the direction along, the normal towards the land"""
        d = max(0.0, min(s.L, d)); p = s.line.interpolate(d); a = s.line.interpolate(max(0, d - 0.25)); b = s.line.interpolate(min(s.L, d + 0.25))
        dx, dz = b.x - a.x, b.y - a.y; n = math.hypot(dx, dz) or 1; ux, uz = dx / n, dz / n
        return (p.x, p.y), (ux, uz), (-uz * s.side, ux * s.side)
    def stations(s, step):
        """points every step m, and at every corner (each corner once)"""
        ds = set([0.0, s.L]); acc = 0.0
        for a, b in zip(s.P, s.P[1:]): acc += math.dist(a, b); ds.add(min(acc, s.L))
        d = 0.0
        while d < s.L: ds.add(d); d += step
        return sorted(ds)
    def band(s, w0, w1, ext=0.0):
        """the band from w0 to w1 m towards the land (negative: into the river), its ends ext m past the line's"""
        a, b = s.P[0], s.P[1]; c, e = s.P[-2], s.P[-1]
        def ext_pt(p, q):
            L = math.dist(p, q); return (p[0] + (p[0] - q[0]) / L * ext, p[1] + (p[1] - q[1]) / L * ext)
        line = LineString([ext_pt(a, b)] + s.P[1:-1] + [ext_pt(e, c)])
        side = 'left' if s.side > 0 else 'right'
        o0 = line.offset_curve(w0 * s.side) if w0 else line; o1 = line.offset_curve(w1 * s.side)
        return Polygon(list(o0.coords) + list(o1.coords)[::-1]).buffer(0)

# ---------------------------------------------------------------- building blocks (game frame in, Blender out)
def B(p): return Vector((p[0], -p[2], p[1]))

def newell(pts):
    n = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1])
    return n

class Mesh:
    def __init__(s): s.bm = bmesh.new(); s.n = 0
    def face(s, pts, m, want=None, out=None):
        if out is not None:
            c = [sum(p[k] for p in pts) / len(pts) for k in range(3)]; want = [c[k] - out[k] for k in range(3)]
        if want is not None:
            n = newell(pts)
            if n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0: pts = pts[::-1]
        try: f = s.bm.faces.new([s.bm.verts.new(B(p)) for p in pts])
        except ValueError: return None
        f.material_index = m; s.n += len(pts) - 2; return f
    def boxp(s, c8, m, top=None, faces=(0, 1, 2, 3, 4, 5)):
        ctr = [sum(p[k] for p in c8) / 8 for k in range(3)]
        Q = ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
        for n in faces: s.face([c8[k] for k in Q[n]], top if (top is not None and n == 1) else m, out=ctr)
    def box(s, x, z, ux, uz, a0, a1, b0, b1, y0, y1, m, top=None, faces=(0, 1, 2, 3, 4, 5)):
        """a box at (x, z): a0..a1 along (ux, uz), b0..b1 across (-uz, ux), y0..y1 up"""
        P = lambda a, b, y: (x + ux * a - uz * b, y, z + uz * a + ux * b)
        s.boxp([P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1)], m, top, faces)
    def cyl(s, x, z, r0, r1, y0, y1, m, n=8, caps=True):
        ring = lambda r: [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        a0, a1 = ring(r0), ring(r1)
        for k in range(n):
            p, q, pp, qq = a0[k], a0[(k + 1) % n], a1[k], a1[(k + 1) % n]
            s.face([(p[0], y0, p[1]), (q[0], y0, q[1]), (qq[0], y1, qq[1]), (pp[0], y1, pp[1])], m, out=(x, (y0 + y1) / 2, z))
        if caps: s.face([(p[0], y1, p[1]) for p in a1], m, want=(0, 1, 0))
    def done(s):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=0.0004); return s.bm

KITS, PUT, KIT_CAST = {}, {}, set()
def kit(name, cast=False):
    def deco(f):
        M = Mesh(); f(M); KITS[name] = M.done(); PUT[name] = []
        if cast: KIT_CAST.add(name)
        return f
    return deco

def put(name, x, y, z, ux, uz, sx=1.0, sy=1.0):
    PUT[name].append((x, y, z, math.atan2(-uz, ux), sx, sy))

def kbox(M, x0, x1, y0, y1, z0, z1, m, faces=(0, 1, 2, 3, 4, 5)):
    M.boxp([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], m, faces=faces)

@kit('bar')
def _(M):  # a flat bar of the railing, 1 m tall (stretched), its wide side square to the railing
    a, b = RAIL['bt'] / 2, RAIL['bw'] / 2; kbox(M, -a, a, 0, 1, -b, b, STEEL, faces=(2, 3, 4, 5))

@kit('post', cast=True)
def _(M):  # a post of the railing, 1 m tall (stretched)
    w = 0.035; kbox(M, -w, w, 0, 1, -w, w, STEEL, faces=(2, 3, 4, 5))

def stone_kit(m):
    def f(M):  # an ashlar stone's face, 1 m long (stretched along) and 1 m high (stretched up), proud of the wall (local +z: out of it)
        p = COURSE['proud']
        M.face([(-0.5, 0, p), (0.5, 0, p), (0.5, 1, p), (-0.5, 1, p)], m, want=(0, 0, 1))
        M.face([(-0.5, 1, 0), (0.5, 1, 0), (0.5, 1, p), (-0.5, 1, p)], m, want=(0, 1, 0))
    return f
for _m in range(5): kit('stone%d' % _m)(stone_kit(STONE + _m))

@kit('bench', cast=True)
def _(M):  # a bench 1.8 m along x, its seat facing +z: dark frames, wooden slats, a back
    for x in (-0.75, 0.75): kbox(M, x - 0.04, x + 0.04, 0, 0.44, -0.22, 0.22, FRAME); kbox(M, x - 0.04, x + 0.04, 0.44, 0.86, -0.24, -0.18, FRAME)
    for k in range(4): z = -0.17 + k * 0.11; kbox(M, -0.9, 0.9, 0.42, 0.46, z - 0.045, z + 0.045, WOOD)
    for k in range(2): y = 0.58 + k * 0.17; kbox(M, -0.9, 0.9, y, y + 0.1, -0.25, -0.21, WOOD)

@kit('bin', cast=True)
def _(M):  # a bin on a post
    kbox(M, -0.03, 0.03, 0, 0.9, -0.03, 0.03, FRAME); M.cyl(0, 0.16, 0.2, 0.2, 0.45, 0.95, BIN, n=8)

@kit('bollard', cast=True)
def _(M):  # a bollard 0.8 m, a light band near its top
    M.cyl(0, 0, 0.1, 0.09, 0.0, 0.62, FRAME, n=8, caps=False); M.cyl(0, 0, 0.092, 0.092, 0.62, 0.7, BAND, n=8, caps=False); M.cyl(0, 0, 0.092, 0.07, 0.7, 0.8, FRAME, n=8)

# ---------------------------------------------------------------- the walls
BOX, SPOTS, BENCHES = [], [], []

def collider(x, z, ux, uz, a0, a1, b0, b1, y0, y1):
    """a box over a0..a1 along (ux, uz), b0..b1 across (-uz, ux), y0..y1"""
    cx = x + ux * (a0 + a1) / 2 - uz * (b0 + b1) / 2; cz = z + uz * (a0 + a1) / 2 + ux * (b0 + b1) / 2
    BOX.append((cx, cz, abs(b1 - b0) / 2, abs(a1 - a0) / 2, math.atan2(ux, uz), y0, y1))

def smooth(vals, k):
    out = []
    for i in range(len(vals)):
        w = vals[max(0, i - k): i + k + 1]; out.append(sorted(w)[len(w) // 2])
    return out

def wall(M, Md, bk, at0, rnd):
    """the face from FOOT to the promenade, its stones, the coping and the railing on it; ladders; colliders"""
    st = bk.stations(1.0); F = [bk.frame(d) for d in st]
    # the promenade's height at the wall: the old ground where it stops rising, scanning in from the line (the terrain model's
    # 2 m grid has the bank as a slope, often a few metres behind the wall's real line, which OpenStreetMap has); w0: how far in
    def flat_at(p, n):
        w = 0.0
        while w < 12:
            h = at0(p[0] + n[0] * w, p[1] + n[1] * w); h2 = at0(p[0] + n[0] * (w + 0.5), p[1] + n[1] * (w + 0.5))
            if h > 0.3 and h2 - h < 0.12: return w, h
            w += 0.25
        return w, at0(p[0] + n[0] * w, p[1] + n[1] * w)
    raw = [flat_at(p, n) for p, u, n in F]
    if bk.pad is not None:  # round a platform the walls' tops are all its height, the highest found along it
        on = [i for i, (p, u, n) in enumerate(F) if bk.pad.exterior.distance(Point(p)) < 0.5]; ht = max(raw[i][1] for i in on)
        for i in on: raw[i] = (raw[i][0], ht)
    tops = smooth([h for w, h in raw], 3); w0s = smooth([w for w, h in raw], 3)
    bk.top = lambda d: tops[min(range(len(st)), key=lambda i: abs(st[i] - d))]
    bk.w0 = lambda d: w0s[min(range(len(st)), key=lambda i: abs(st[i] - d))]
    bk.reach = min(10.0, max(w0s) + 1.0)
    # the ground behind the wall (the lid, the promenade): the old ground, but where it was the river or the slope down to it
    # (nearer the line than w0), the promenade's height less 2 cm a metre in; past w0 that falls away at once, so the old ground
    # (the streets) is never raised
    def lid(x, z):
        d = bk.line.project(Point(x, z)); q = bk.line.interpolate(d); w = math.hypot(x - q.x, z - q.y)
        if bk.pad is not None and bk.pad.contains(Point(x, z)): return max(at0(x, z), bk.top(d) - 0.02 * w)
        return max(at0(x, z), bk.top(d) - 0.02 * w - max(0.0, w - bk.w0(d)) * 1.5)
    bk.lid = lid
    yt = [t + COPE['rise'] - COPE['t'] for t in tops]  # the face's top: the coping's underside
    for i in range(len(st) - 1):
        (pa, ua, na), (pb, ub, nb) = F[i], F[i + 1]
        if st[i + 1] - st[i] < 1e-3: continue
        for y0, y1, m in ((FOOT, BED + 0.1, UNDER), (BED + 0.1, WET, WETC), (WET, None, JOINT)):
            ya, yb = (y1 if y1 is not None else yt[i]), (y1 if y1 is not None else yt[i + 1])
            M.face([(pa[0], y0, pa[1]), (pb[0], y0, pb[1]), (pb[0], yb, pb[1]), (pa[0], ya, pa[1])], m, want=(-na[0], 0, -na[1]))
    # the coping: its top, its front and its back edge (along the line, overhanging the face)
    o0, o1 = -COPE['over'], COPE['w'] - COPE['over']
    for i in range(len(st) - 1):
        (pa, ua, na), (pb, ub, nb) = F[i], F[i + 1]
        if st[i + 1] - st[i] < 1e-3: continue
        ta, tb = tops[i] + COPE['rise'], tops[i + 1] + COPE['rise']
        A0, B0 = (pa[0] + na[0] * o0, pa[1] + na[1] * o0), (pb[0] + nb[0] * o0, pb[1] + nb[1] * o0)
        A1, B1 = (pa[0] + na[0] * o1, pa[1] + na[1] * o1), (pb[0] + nb[0] * o1, pb[1] + nb[1] * o1)
        M.face([(A0[0], ta, A0[1]), (B0[0], tb, B0[1]), (B1[0], tb, B1[1]), (A1[0], ta, A1[1])], COPEC, want=(0, 1, 0))
        M.face([(A0[0], ta - COPE['t'], A0[1]), (B0[0], tb - COPE['t'], B0[1]), (B0[0], tb, B0[1]), (A0[0], ta, A0[1])], COPEC, want=(-na[0], 0, -na[1]))
        M.face([(A0[0], ta - COPE['t'], A0[1]), (B0[0], tb - COPE['t'], B0[1]), (pb[0], tb - COPE['t'], pb[1]), (pa[0], ta - COPE['t'], pa[1])], COPEC, want=(0, -1, 0))
        M.face([(A1[0], ta - 0.25, A1[1]), (B1[0], tb - 0.25, B1[1]), (B1[0], tb, B1[1]), (A1[0], ta, A1[1])], COPEC, want=(na[0], 0, na[1]))
    # the wall's ends: square to the line, back into the quay
    for i, sgn in ((0, -1), (len(st) - 1, 1)):
        p, u, n = F[i]; a, b = (p[0] + n[0] * o0, p[1] + n[1] * o0), (p[0] + n[0] * (BACK + 0.5), p[1] + n[1] * (BACK + 0.5))
        M.face([(a[0], FOOT, a[1]), (b[0], FOOT, b[1]), (b[0], tops[i] + COPE['rise'], b[1]), (a[0], tops[i] + COPE['rise'], a[1])], JOINT, want=(u[0] * sgn, 0, u[1] * sgn))
    # the ashlar: courses of stones from the wet band up to the coping, staggered, each clipped to the coping over it (a kit in
    # five shades: its face and its top, proud of the wall; along the line reversed where the river is on its left, so the face
    # looks out over the water)
    for i in range(len(bk.P) - 1):
        a, b = bk.P[i], bk.P[i + 1]; Ls = math.dist(a, b)
        if Ls < 0.4: continue
        ux, uz = (b[0] - a[0]) / Ls, (b[1] - a[1]) / Ls; d0 = bk.line.project(Point(a))
        kx, kz = (-ux, -uz) if bk.side > 0 else (ux, uz)
        ymax = max(bk.top(d0 + q) for q in (0, Ls / 2, Ls)) + COPE['rise'] - COPE['t'] - 0.02; y = WET + 0.02; row = 0
        while y < ymax - 0.12:
            s_ = (rnd.random() * 0.6) if row % 2 else 0.0
            while s_ < Ls - 0.05:
                l = min(rnd.uniform(*COURSE['l']), Ls - s_); m = s_ + l / 2
                h = min(COURSE['h'], bk.top(d0 + m) + COPE['rise'] - COPE['t'] - 0.02 - y)
                if l > 0.15 and h > 0.12:
                    put('stone%d' % rnd.randrange(5), a[0] + ux * m, y, a[1] + uz * m, kx, kz, l - COURSE['gap'], h - COURSE['gap'])
                s_ += l
            y += COURSE['h']; row += 1
    # the railing on the coping, set in from the face
    rail(M, Md, bk, F, st, tops)
    # ladders down the face every LADDER m (not on the first and last few metres)
    d = LADDER['every'] / 2
    while d < bk.L - 6:
        p, u, n = bk.frame(d); w = LADDER['w'] / 2; y1 = bk.top(d) + COPE['rise']
        for e in (-w, w):
            x, z = p[0] + u[0] * e - n[0] * 0.14, p[1] + u[1] * e - n[1] * 0.14
            M.box(x, z, u[0], u[1], -0.025, 0.025, -0.025, 0.025, BED - 0.4, y1 + 0.9, IRON)
        r = BED + 0.1
        while r < y1:
            x, z = p[0] - n[0] * 0.14, p[1] - n[1] * 0.14; M.box(x, z, u[0], u[1], -w, w, -0.015, 0.015, r, r + 0.03, IRON); r += 0.3
        d += LADDER['every']

def rail(M, Md, bk, F, st, tops):
    off = RAIL['inset']; L = bk.L; npost = max(1, round(L / RAIL['post'])); sp = L / npost
    ytop = lambda d: bk.top(d) + COPE['rise']
    for k in range(npost + 1):
        d = min(L, k * sp); p, u, n = bk.frame(d); x, z = p[0] + n[0] * off, p[1] + n[1] * off
        put('post', x, ytop(d), z, u[0], u[1], 1.0, RAIL['h'] - COPE['rise'] - RAIL['topt'])
    nb = max(1, round(L / RAIL['bar']))
    for k in range(nb):
        d = (k + 0.5) * L / nb; p, u, n = bk.frame(d); x, z = p[0] + n[0] * off, p[1] + n[1] * off
        y0 = ytop(d) + RAIL['low'] + 0.05; y1 = bk.top(d) + RAIL['h'] - RAIL['topt']
        put('bar', x, y0, z, u[0], u[1], 1.0, y1 - y0)
    # the handrail and the bottom rail along it
    for i in range(len(st) - 1):
        (pa, ua, na), (pb, ub, nb_) = F[i], F[i + 1]
        if st[i + 1] - st[i] < 1e-3: continue
        A = (pa[0] + na[0] * off, pa[1] + na[1] * off); Bp = (pb[0] + nb_[0] * off, pb[1] + nb_[1] * off)
        hw = RAIL['top'] / 2; ya, yb = tops[i] + RAIL['h'], tops[i + 1] + RAIL['h']
        c8 = [(A[0] - na[0] * hw, ya - RAIL['topt'], A[1] - na[1] * hw), (Bp[0] - nb_[0] * hw, yb - RAIL['topt'], Bp[1] - nb_[1] * hw), (Bp[0] + nb_[0] * hw, yb - RAIL['topt'], Bp[1] + nb_[1] * hw), (A[0] + na[0] * hw, ya - RAIL['topt'], A[1] + na[1] * hw)]
        M.boxp(c8 + [(q[0], q[1] + RAIL['topt'], q[2]) for q in c8], STEEL, faces=(1, 2, 4))
        y0a, y0b = tops[i] + COPE['rise'] + RAIL['low'], tops[i + 1] + COPE['rise'] + RAIL['low']
        Md.face([(A[0], y0a, A[1]), (Bp[0], y0b, Bp[1]), (Bp[0], y0b + 0.05, Bp[1]), (A[0], y0a + 0.05, A[1])], STEEL, want=(-na[0], 0, -na[1]))
        Md.face([(A[0], y0a, A[1]), (Bp[0], y0b, Bp[1]), (Bp[0], y0b + 0.05, Bp[1]), (A[0], y0a + 0.05, A[1])], STEEL, want=(na[0], 0, na[1]))
    # colliders: the coping and the railing, in pieces of at most 4 m along the line
    for i in range(len(bk.P) - 1):
        a, b = bk.P[i], bk.P[i + 1]; Ls = math.dist(a, b)
        if Ls < 0.2: continue
        ux, uz = (b[0] - a[0]) / Ls, (b[1] - a[1]) / Ls; n = max(1, math.ceil(Ls / 4))
        for k in range(n):
            s0, s1 = Ls * k / n, Ls * (k + 1) / n; dm = bk.line.project(Point(a[0] + ux * (s0 + s1) / 2, a[1] + uz * (s0 + s1) / 2))
            t = bk.top(dm); collider(a[0], a[1], ux, uz, s0, s1, *sorted((-0.3 * bk.side, 0.45 * bk.side)), t - 1.0, t + RAIL['h'] + 0.3)

def lamp(M, x, y0, z, ux, uz):
    """the bridge's lamp: a tall pole, a short arm along (ux, uz), a flat luminaire at each end"""
    y1 = y0 + LAMP['h']
    M.cyl(x, z, LAMP['r'] + 0.05, LAMP['r'] + 0.05, y0 - 0.05, y0 + 0.35, POLE, n=8)
    M.cyl(x, z, LAMP['r'], LAMP['r'] * 0.55, y0 + 0.35, y1, POLE, n=8)
    a = LAMP['arm']; M.box(x, z, ux, uz, -a, a, -0.06, 0.06, y1 - 0.05, y1 + 0.03, POLE)
    for e in (-1, 1):
        cx, cz = x + ux * e * (a + 0.25), z + uz * e * (a + 0.25)
        M.box(cx, cz, ux, uz, -0.42, 0.42, -0.2, 0.2, y1 + 0.02, y1 + 0.16, HEAD, faces=(1, 2, 3, 4, 5))
        M.box(cx, cz, ux, uz, -0.37, 0.37, -0.16, 0.16, y1 + 0.015, y1 + 0.02, GLASS, faces=(0,))
    BOX.append((x, z, 0.2, 0.2, 0.0, y0 - 0.2, y0 + 4))

# ---------------------------------------------------------------- the promenades
def promenade(bk, roads, blds):
    """from the wall to the nearest street (or building), at most PROM max m: its width every metre, smoothed (a minimum over
    4 m, then a mean, so a street's corner never cuts into it), and the region"""
    car = unary_union([LineString(p).buffer(w / 2, cap_style=2, join_style=2) for k, w, p in roads if k.split(':')[0] in ('r', 's', 'a') and len(p) > 1]
                      + [Polygon(b).buffer(0) for b in blds if len(b) >= 3])
    prep = shapely.prepared.prep(car)
    st = bk.stations(1.0); W = []
    for d in st:
        p, u, n = bk.frame(d); w = PROM['max']; s = 0.2
        while s < PROM['max']:
            if prep.contains(Point(p[0] + n[0] * s, p[1] + n[1] * s)): w = s; break
            s += 0.1
        W.append(w)
    W2 = [min(W[max(0, i - 2): i + 3]) for i in range(len(W))]; W3 = [sum(W2[max(0, i - 2): i + 3]) / len(W2[max(0, i - 2): i + 3]) for i in range(len(W2))]
    pts_in, pts_out = [], []
    for d, w in zip(st, W3):
        p, u, n = bk.frame(d); w2 = min(PROM['max'], w + PROM['under']) if w < PROM['max'] else w
        pts_in.append(p); pts_out.append((p[0] + n[0] * w2, p[1] + n[1] * w2))
    reg = Polygon(pts_in + pts_out[::-1]).buffer(0)
    bk.prom = dict(st=st, w=W3, car=car)
    return reg

def dress(M, bk, at0, trees, pts, rnd):
    """lamps on the street side, benches facing the river, bins, bollards; people walking"""
    st, W = bk.prom['st'], bk.prom['w']
    wAt = lambda d: W[min(range(len(st)), key=lambda i: abs(st[i] - d))]
    lamps = [(x, z) for k, x, z in pts if k == 'lamp']
    d = LAMP['every'] / 2
    while d < bk.L - 3:
        w = wAt(d); p, u, n = bk.frame(d)
        if w > 2.2:
            off = max(1.2, w - LAMP['inset']); x, z = p[0] + n[0] * off, p[1] + n[1] * off
            if not any(math.dist((x, z), q) < 8 for q in lamps) and not any(math.dist((x, z), t) < 1.6 for t in trees):
                lamp(M, x, bk.lid(x, z) + 0.06, z, u[0], u[1])
        d += LAMP['every']
    d = BENCH['every'] / 3
    while d < bk.L - 4:
        w = wAt(d); p, u, n = bk.frame(d)
        if w >= BENCH['minw']:
            off = RAIL['inset'] + BENCH['off']; x, z = p[0] + n[0] * off, p[1] + n[1] * off
            if not any(math.dist((x, z), t) < 2.0 for t in trees):
                y = bk.lid(x, z) + 0.06; yaw = math.atan2(-n[0], -n[1])  # its seat (local +z) facing the river
                PUT['bench'].append((x, y, z, yaw, 1.0, 1.0)); BENCHES.append((x, y, z, yaw))
                bx, bz = x + u[0] * 1.3, z + u[1] * 1.3; put('bin', bx, bk.lid(bx, bz) + 0.06, bz, u[0], u[1])
        d += BENCH['every']
    if bk.name == BOLLARDS['bank']:
        d = BOLLARDS['s'][0]
        while d < BOLLARDS['s'][1]:
            w = wAt(d); p, u, n = bk.frame(d); off = max(1.0, w - 0.45); x, z = p[0] + n[0] * off, p[1] + n[1] * off
            put('bollard', x, bk.lid(x, z) + 0.06, z, u[0], u[1]); BOX.append((x, z, 0.1, 0.1, 0.0, bk.lid(x, z) - 0.2, bk.lid(x, z) + 0.8)); d += BOLLARDS['every']
    d = rnd.uniform(2, 6)
    while d < bk.L - 2:
        w = wAt(d); p, u, n = bk.frame(d)
        if w > 1.8:
            off = rnd.uniform(RAIL['inset'] + 0.7, max(RAIL['inset'] + 0.8, w - 0.6)); x, z = p[0] + n[0] * off, p[1] + n[1] * off
            sgn = rnd.choice((-1, 1)); SPOTS.append((x, bk.lid(x, z) + 0.06, z, u[0] * sgn, u[1] * sgn))
        d += rnd.uniform(3.0, 7.0)

# ---------------------------------------------------------------- main
def main():
    D = read_dem(DEM); g = D['g']; at0 = terrain(D, g); nx = D['nx']; cs, x0, z0 = D['cs'], D['x0'], D['z0']
    roads, blds, trees, pts = read_osm()
    banks = [Bank(d, at0) for d in BANKS]
    rnd = random.Random(6173)
    M, Md = Mesh(), Mesh()
    low = {}; zone = {}; lidt = []; lay = []; lawn = []; cut = []; water = []
    for bk in banks:
        wall(M, Md, bk, at0, rnd)
        reg = promenade(bk, roads, blds)
        dress(M, bk, at0, trees, pts, rnd)
        # the grid: every point from FRONT m in front of the face to BACK behind it, along the wall, above the bed, goes down
        lowreg = bk.band(-FRONT, BACK, ext=0.0); prep = shapely.prepared.prep(lowreg)
        bx0, bz0, bx1, bz1 = lowreg.bounds; n0 = len(low)
        for j in range(int((bz0 - z0) // cs), int((bz1 - z0) // cs) + 2):
            for i in range(int((bx0 - x0) // cs), int((bx1 - x0) // cs) + 2):
                x, z = x0 + i * cs, z0 + j * cs; h = g[j * nx + i]
                if h == h and h > BED + 0.01 and prep.contains(Point(x, z)): low[(i, j)] = BED
        # the triangles that changed: their part behind the face is the lid (the old ground), laid back exactly
        tris = {}
        for (i, j) in low:
            for a, b in ((-1, -1), (0, -1), (-1, 0), (0, 0)):
                A, Bc, C, Dd = (i + a, j + b), (i + a + 1, j + b), (i + a + 1, j + b + 1), (i + a, j + b + 1)
                for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                    if (i, j) in q: tris[(i + a, j + b, k)] = q
        zone.update(tris)
        land = bk.band(0, max(BACK + 3.2, bk.reach + 0.5), ext=3.0)
        lidt += on_grid(D, g, land, None, bk.lid)
        # the promenade: on the grid's own triangles, in the walk layer; OpenStreetMap's layers give way to it
        lay += on_grid(D, g, reg, None, bk.lid)
        # and under everything else on the changed triangles behind the wall: paving, where the old ground showed (where OpenStreetMap
        # lays nothing it shows; under its streets it doesn't)
        P_ = lambda i, j: (x0 + i * cs, z0 + j * cs)
        zl = land.difference(reg)
        lawn += on_grid(D, g, zl, None, bk.lid)
        cut += [t for pg in polys(reg) for t in tris2d(pg)]
        water.append(bk.band(-FRONT, 0.02, ext=1.0))
        print('  %-14s %5.1f m, top %.2f..%.2f, the old slope up to %.1f m in, %d points lowered, promenade %.0f m2' % (bk.name, bk.L, min(bk.top(d) for d in bk.stations(5)), max(bk.top(d) for d in bk.stations(5)), bk.reach - 1, len(low) - n0, reg.area))
    # the river between the bridge's south edge, the bastion at its south-east corner and LIMMAT's polygon south of it: BRIDGES
    # (tools/zh2_terrain.js) had raised it to a deck along the route, which bends there onto Central, and LIMMAT's polygon leaves
    # the bridge's band out; down to the bed (from a little under the deck's edge: inside the abutment, zh2_bridge.py's ABUT se),
    # and the water up under the edge
    landall = unary_union([bk.band(0.0, 40.0, ext=3.0) for bk in banks])
    def under(m): return Polygon([(x, z - m) for x, z in DECK_S] + [(DECK_S[-1][0], -398.0), (DECK_S[0][0], -398.0)]).difference(landall)
    # and under the deck from BACK behind the east abutment's face to the span (zh2_bridge.py kept points there beside the quay,
    # which slope out before the face)
    p0, u = AXIS['p0'], AXIS['u']; v = (u[1], -u[0]); XS = lambda s_, t_: (p0[0] + u[0] * s_ + v[0] * t_, p0[1] + u[1] * s_ + v[1] * t_)
    bt = open(BRG, encoding='utf-8').read(); BD = json.loads(bt[bt.index('= {') + 2:bt.rindex('}') + 1]); bo = BD['o']
    bb = base64.b64decode(BD['lid']); bv = struct.unpack('<%dh' % (len(bb) // 2), bb)
    deck = unary_union([Polygon([(bo[0] + bv[k + q] / 100, bo[2] + bv[k + q + 2] / 100) for q in (0, 3, 6)]).buffer(0.01) for k in range(0, len(bv), 9)])
    abut = deck.intersection(Polygon([XS(AXIS['face'] - AXIS['back'], -40), XS(AXIS['face'] + 1.0, -40), XS(AXIS['face'] + 1.0, 40), XS(AXIS['face'] - AXIS['back'], 40)]))
    fl = under(0.6).union(abut); prep = shapely.prepared.prep(fl); bx0, bz0, bx1, bz1 = fl.bounds; n0 = len(low); fz = set()
    for j in range(int((bz0 - z0) // cs), int((bz1 - z0) // cs) + 2):
        for i in range(int((bx0 - x0) // cs), int((bx1 - x0) // cs) + 2):
            x, z = x0 + i * cs, z0 + j * cs; h = g[j * nx + i]
            if h == h and h > BED + 0.01 and prep.contains(Point(x, z)) and (i, j) not in low: low[(i, j)] = BED; fz.add((i, j))
    for (i, j) in fz:
        for a, b in ((-1, -1), (0, -1), (-1, 0), (0, 0)):
            A, Bc, C, Dd = (i + a, j + b), (i + a + 1, j + b), (i + a + 1, j + b + 1), (i + a, j + b + 1)
            for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                if (i, j) in q: zone[(i + a, j + b, k)] = q
    water.append(under(0.3))
    # and the quay's corner between the deck's laid end and the bastion, over a point that went down: a lid at the old ground
    edge_t = lambda s_: LineString(DECK_S).intersection(LineString([XS(s_, 0), XS(s_, 30)])).coords[0]  # where the edge crosses that s
    ST = lambda x, z: ((x - p0[0]) * u[0] + (z - p0[1]) * u[1], (x - p0[0]) * v[0] + (z - p0[1]) * v[1])
    ta, tb = ST(*edge_t(AXIS['end'] + 0.3))[1] - 0.05, ST(*edge_t(AXIS['se']))[1] - 0.05
    corner = Polygon([XS(AXIS['end'] + 0.3, 12.0), XS(AXIS['se'] - 0.5, 12.0), XS(AXIS['se'] - 0.5, tb), XS(AXIS['end'] + 0.3, ta)])
    lidt += on_grid(D, g, corner, None, at0)
    print('  the river by the bridge: %d points lowered, water %.0f m2, the corner\'s lid %.1f m2' % (len(low) - n0, under(0.3).area, corner.area))
    print('  lid %d, laid %d, cut %d, zone %d; stones %d, benches %d, spots %d, colliders %d' % (len(lidt), len(lay), len(cut), len(zone), sum(len(PUT['stone%d' % k]) for k in range(5)), len(PUT['bench']), len(SPOTS), len(BOX)))
    export([(M.done(), 1), (Md.done(), 0)], D, low, lidt, lay, lawn, cut, zone, water)
    if opt.get('render') or opt.get('blend'):
        g2 = list(g)
        for (i, j), h in low.items(): g2[j * nx + i] = h
        sc = scene([M.bm, Md.bm], D, g2, lay)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'): render(sc, opt['render'])

# ---------------------------------------------------------------- export
def tris_of(bm, conv, q):
    tm = bm.copy(); bmesh.ops.triangulate(tm, faces=tm.faces[:]); tm.normal_update(); T = []
    for f in tm.faces:
        fk = (f.material_index, round(f.normal.x, 3), round(f.normal.y, 3), round(f.normal.z, 3))
        t = [tuple(int(round(c * q)) for c in conv(v.co)) for v in f.verts]
        r = t.index(min(t)); T.append((fk, tuple(t[r:] + t[:r])))
    tm.free(); T.sort()
    V = []; I = []; C = []; key = {}
    for fk, t in T:
        if len(set(t)) < 3: continue
        for p in t:
            k = (p, fk)
            if k not in key: key[k] = len(V); V.append(p)
            I.append(key[k])
        C.append(fk[0])
    return V, I, C

O = (-110, 0, -440)
def export(shells, D, low, lidt, lay, lawn, cut, zone, water):
    o = O; b64 = lambda b: base64.b64encode(b).decode(); cm = lambda v: int(round(v * 100))
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': sorted(KIT_CAST), 'put': {}}; ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100); start = 0
        while start < len(C):
            vmap = {}; Vp = []; Ip = []; Cp = []; t = start
            while t < len(C) and len(vmap) < 65000:
                for q in I[3 * t: 3 * t + 3]:
                    if q not in vmap: vmap[q] = len(Vp); Vp.append(V[q])
                    Ip.append(vmap[q])
                Cp.append(C[t]); t += 1
            assert max(abs(c) for v in Vp for c in v) < 32767
            out['shells'].append({'v': b64(struct.pack('<%dh' % (3 * len(Vp)), *[c for v in Vp for c in v])), 'i': b64(struct.pack('<%dH' % len(Ip), *Ip)), 'c': b64(bytes(Cp)), 'cast': cast})
            ntri += len(Cp); print('  shell%s %6d tris, %d verts' % (' (casts)' if cast else '', len(Cp), len(Vp))); start = t
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000)
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        rows = []
        for q in PUT[name]:
            x, y, z, yaw, sx, sy = q[:6]
            rows += [int(round((x - o[0]) * 100)), int(round((y - o[1]) * 100)), int(round((z - o[2]) * 100)), int(round(yaw * 1e4)), int(round(sx * 100)), int(round(sy * 1000))]
        out['put'][name] = b64(struct.pack('<%dh' % len(rows), *rows))
        ntri += len(C) * len(PUT[name]); print('  %-8s %5d tris x %4d' % (name, len(C), len(PUT[name])))
    pack3 = lambda tl: b64(struct.pack('<%dh' % (9 * len(tl)), *[cm(c) - cm(oo) for t in tl for p in t for c, oo in zip(p, o)]))
    pack2 = lambda tl: b64(struct.pack('<%dh' % (6 * len(tl)), *[c for t in tl for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    nx = D['nx']; P = lambda i, j: (D['x0'] + i * D['cs'], D['z0'] + j * D['cs'])
    out['low'] = sorted([j * nx + i, cm(h)] for (i, j), h in low.items())
    out['lid'] = pack3(lidt); out['lay'] = {'walk': pack3(lay), 'qwalk': pack3(lawn)}
    out['cut'] = pack2(cut); out['zone'] = pack2([[P(*p) for p in q] for q in zone.values()])
    out['water'] = [[[cm(x), cm(z)] for x, z in list(pg.exterior.coords)[:-1]] for w in water for pg in polys(w)]
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in BOX]
    out['spots'] = [[cm(x), cm(y), cm(z), int(round(fx * 100)), int(round(fz * 100))] for x, y, z, fx, fz in SPOTS]
    print('triangles', ntri, '+ laid', len(lay), '+ lid', len(lidt))
    head = ('// The Zürich city map\'s quays along the Limmat by the Bahnhofbrücke, generated by tools/zh2_quay.py in Blender from OpenStreetMap\n'
            '// (the walls\' lines on the river\'s bank, the streets) and the terrain model. Do not edit by hand. Format: see the tool\'s\n'
            '// header. Data © OpenStreetMap contributors (ODbL), © swisstopo.\n')
    js = head + 'const ZH2_QUAY = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, D, g2, lay):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []; extra = {'ground': '#7d8a5a', 'walk': '#8b8c8d', 'water': '#2f6466'}
    for hx in PAL + list(extra.values()):
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin_ = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin_ + (1,); bs.inputs['Roughness'].default_value = 0.85
        if hx == extra['water']: bs.inputs['Roughness'].default_value = 0.12
        mats.append(m)
    EX = {k: len(PAL) + i for i, k in enumerate(extra)}
    def obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
    for k, bm in enumerate(shells): obj('shell%d' % k, bm.copy())
    kc = bpy.data.collections.new('kits'); sc.collection.children.link(kc)
    for name, bm in KITS.items():
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        for n, q in enumerate(PUT.get(name, [])):
            x, y, z, yaw, sx, sy = q[:6]
            ob = bpy.data.objects.new('%s.%d' % (name, n), me); kc.objects.link(ob)
            ob.location = (x, -z, y); ob.rotation_euler = (0, 0, yaw); ob.scale = (sx, 1, sy)
    gb = bmesh.new(); Vd = {}; cs = D['cs']
    xs = range(-200, -30, 2); zs = range(-600, -280, 2)
    for x in xs:
        for z in zs:
            i, j = (x - D['x0']) / cs, (z - D['z0']) / cs; y = g2[int(j) * D['nx'] + int(i)]
            if y == y: Vd[(x, z)] = gb.verts.new(B((x, y, z)))
    for x in xs:
        for z in zs:
            A, Bc, C, Dd = (x, z), (x + 2, z), (x + 2, z + 2), (x, z + 2)
            for q in ((A, Bc, C), (A, C, Dd)):
                if all(p in Vd for p in q):
                    try: f = gb.faces.new([Vd[p] for p in q]); f.material_index = EX['ground']
                    except ValueError: pass
    for f in gb.faces:
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
    obj('terrain', gb)
    wb = bmesh.new()
    for p in ((-200, -600), (-30, -600), (-30, -280), (-200, -280)): wb.verts.new(B((p[0], 0.0, p[1])))
    f = wb.faces.new(wb.verts[:]); f.material_index = EX['water']; f.normal_update()
    if f.normal.z < 0: f.normal_flip()
    obj('water', wb)
    lb = bmesh.new()
    for t in lay:
        try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + 0.06, p[2]))) for p in t]); f.material_index = EX['walk']; f.normal_update()
        except ValueError: continue
        if f.normal.z < 0: f.normal_flip()
    obj('layers', lb)
    return sc

def render(sc, out):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.03; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), 0, math.radians(200))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 16)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900; sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True); G = lambda x, y, z: (x, -z, y)
    views = {'north': (G(-120, 8, -500), G(-82, 2, -460), 24), 'south': (G(-105, 7, -345), G(-72, 2, -375), 24),
             'bhq': (G(-130, 7, -500), G(-166, 2, -480), 24), 'corner': (G(-100, 3, -392), G(-78, 2, -398), 20),
             'prom': (G(-66, 4.5, -330), G(-72, 3, -380), 24)}
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

if __name__ == '__main__': main()
