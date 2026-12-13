"""The Zürich city map's Bahnhofbrücke over the Limmat, modelled in Blender: writes src/c9_zurich2_bridge.js (ZH2_BRG).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely numpy pillow   (once: Blender 5.3 as a Python
                                                                                              module, ~400 MB, and shapely)
    /tmp/bpy/bin/python tools/zh2_bridge.py [--render DIR] [--views a,b] [--samples N] [--blend FILE]
  or, with Blender installed (and shapely in its Python):
    blender -b -P tools/zh2_bridge.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) into DIR, on a patch of the terrain model as the game lays it with the Limmat's
water; --blend FILE saves the scene.

The bridge of 1950-1952 from Central to the Bahnhofquai: a concrete slab on four rows of piers, the two carriageways with the
tram tracks between them, a raised pavement on each side behind a granite kerb, a concrete parapet with a steel railing of
flat bars along both edges, three pairs of tall lamps, the road's markings.

Measured, from open data only (a Google Earth view and two photos were looked at for what is there, nothing measured from them):
- the outline, where the deck meets the banks (its two ends) and the tram tracks: OpenStreetMap (the bridge's man_made=bridge
  way 300869313, its nodes on the Bahnhofquai's quay; the tracks' ways 27410059, 217192009 and 53275981), from
  data/zurich/osm-route.json.gz;
- the kerbs, the railings, the lane lines, the tram zone's edge lines, the arrows, BUS and the bicycle, the lamps: SWISSIMAGE 10 cm
  (2025), rectified along the bridge's axis (AXIS: s metres along it from the east end towards the west, t across it, positive
  to the south) and read off at 5 cm (tools/zh2_ortho.py); in LAYOUT as lines t = a + b (s - s0) and points;
- the deck's height: the terrain model (src/c9_zurich2_dem.js), which tools/zh2_terrain.js's BRIDGES raised to a plane between
  the banks: fitted back to that plane (DECK_FIT), so the road is where the car drove before.
Designed (no data says it): the slab's thickness, the fascia, the piers' shape and how many (four, five spans, as the photos
show), the abutments, the parapet and the railing, the lamps' heads, the kerbstones, the expansion joints, where people walk.

How it sits in the game (c9_zurich2.js, zh2Bridge): the terrain model's 2 m grid had the river raised to a deck there (BRIDGES):
its points under the span go down to the river bed (low), and the deck is a lid (gen.dem.lid, as the wall at Central's: c_world's
terrainAt takes the higher of the grid and a lid), so a car drives on it as it did on the raised ground and the Limmat runs on
under it (water: one more of LIMMAT's polygons). The road, the pavements and the markings are laid in zh2City's ground layers
(lay: asphalt and walk, mark with a colour per triangle), so they look like the streets round them; OpenStreetMap's layers give
way to them (cut), and its walls and zh2Walls' steps of the grid there go (zone). The slab, piers, abutments, kerbs, parapets,
railings and lamps are the shells (MAT.vc). Colliders: the railings and the lamps.

Frame: the map's (x east, y up, z south, metres; tools/zurich2/frame.json). In Blender (x, -z, y), Z up.

ZH2_BRG = { o: [x, y, z] (m), pal: ['#rrggbb', ...],
  shells: [{ v: base64 Int16 x, y, z in cm from o, i: base64 Uint16 triangles, c: base64 Uint8 palette per triangle, cast: 0|1 }],
  kits: {}, put: {}, cast: [] (as ZH2_WALL's: zh2KitMeshes builds it),
  low: [[grid index, height in cm], ...] (the terrain model's points lowered: the game takes the lower of this and its own),
  lid: base64 Int16 [x, y, z] in cm from o, three per triangle (the deck at the road's height, for the car: gen.dem.lid),
  lay: { layer: as lid } (laid in zh2City's ground layers at these heights: asphalt the road, walk the pavements),
  mark: { v: as lid, c: base64 Uint8 palette per triangle } (laid in zh2City's mark layer),
  cut: base64 Int16 [x, z] in cm from o, three per triangle (OpenStreetMap's layers give way there),
  zone: the same, every triangle of the grid that was changed (OpenStreetMap's walls there and zh2Walls' steps go),
  water: [[x, z] in cm] (the Limmat under the span: one more of LIMMAT's polygons),
  box: [[x, z, hx, hz, yaw, y0, y1] in cm and 1e-4 rad] (colliders),
  spots: [[x, y, z in cm, facing x, z * 100]] (where people walk on the pavements) }
"""
import sys, os, math, re, gzip, base64, struct, json, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_bridge.js'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
OSM = os.path.join(ROOT, 'data', 'zurich', 'osm-route.json.gz')

import shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, GeometryCollection, box as sbox
from shapely.ops import unary_union
import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- the bridge's frame (SWISSIMAGE rectified along it)
# s: metres along the bridge from its east end (Central) towards the west (the Bahnhofquai); t: across, positive to the south
AXIS = dict(p0=(-88.49590512, -425.02052861), u=(-0.99657857, -0.08265085))
U = AXIS['u']; V = (U[1], -U[0])  # V: square to it, pointing south (+z)
P0 = AXIS['p0']
def X(s, t): return (P0[0] + U[0] * s + V[0] * t, P0[1] + U[1] * s + V[1] * t)
def ST(x, z): dx, dz = x - P0[0], z - P0[1]; return (dx * U[0] + dz * U[1], dx * V[0] + dz * V[1])
def lin(a, b, s0=0.0): return lambda s: a + b * (s - s0)

# ---------------------------------------------------------------- what is built
# the deck's ends: the east abutment's face (square to the axis, on Central's quay), the west one on the Bahnhofquai's quay wall
# (OpenStreetMap's two nodes of the bridge's outline there: (-152.77, -445.64) and (-146.8, -414.51))
EAST = 2.3
WN, WS = ST(-152.77, -445.64), ST(-146.80, -414.51)
def WEST(t): return WN[0] + (WS[0] - WN[0]) * (t - WN[1]) / (WS[1] - WN[1])
# lines along the bridge (SWISSIMAGE 2025): t = a + b (s - s0)
LAYOUT = dict(
    railN=lin(-14.45, -0.0073, 7),   # the north railing (the parapet's middle)
    kerbN=lin(-8.45, -0.0167, 7),    # the north kerb (the road's edge)
    laneW=lin(-5.10, -0.030, 7),     # the westbound lanes' dashed line
    tramN=lin(-2.05, -0.022, 7),     # the tram zone's north edge (solid; broken over the first 8 m)
    tramS=lin(3.45, -0.024, 21),     # its south edge (solid; it curves in from Central: TRAM_S_EAST)
    laneE=lin(6.65, -0.020, 7),      # the eastbound lanes' line (white dashes, then the bus lane's yellow ones)
    kerbS=lin(9.25, -0.025, 21),     # the south kerb
    railS=lin(14.62, 0.0, 0),        # the south railing
)
TRAM_S_EAST = [(-0.7, 6.4), (3.0, 5.3), (6.0, 4.6), (10.0, 4.0), (14.0, 3.6), (21.0, 3.45)]  # the tram zone's south edge curving in from Central
KERB_S_EAST = [(-0.7, 12.6), (1.0, 11.95), (4.0, 10.75), (9.0, 9.85), (14.0, 9.45), (21.0, 9.25)]  # the south kerb flaring out to Central's quay
RAIL_S_EAST = [(-1.2, 18.0), (3.5, 16.6), (8.5, 15.1), (14.0, 14.7), (21.0, 14.62)]          # and the south railing
GLOBUS = dict(s=51.4, t=14.3)  # the Globus Provisorium's north face (the city model's building over the river): the south pavement runs along it
EXT = 6.0  # what is laid runs on this far past both ends, onto the quays (past the grid's triangles the bridge changed)
BACK = 2.9 # the grid is lowered this far behind the abutments' faces too, so its slope down to the river bed is inside them
PAR = dict(w=0.34, h=0.22)         # the parapet: width, height over the pavement
RAIL = dict(h=1.10, post=2.0, bar=0.14, bw=0.035, bt=0.014, top=0.075, topt=0.05, low=0.10)  # the railing: height over the pavement, post and bar spacing, bar width and thickness, the handrail's width and depth, the bottom rail's height over the parapet
PAVE = 0.10   # the pavements over the road (the kerb's face shows 7 cm with the layers' lifts)
SLAB = dict(edge=0.85, mid=0.95, fascia=0.42, drip=0.06)  # the slab's depth under the road at its edge and in the middle; the fascia band; its drip
BED = -0.3    # the river bed (the terrain model's, and LIMMAT's: water at 0, bed 0.3)
PIERS = dict(n=4, w=1.25, inset=2.2, nose=1.0, foot=-1.6)  # four rows: thickness, set in from the deck's edges, the noses' length, how deep they go
ABUT = dict(w=6.0, foot=-1.6, se=-5.4)  # how far back into the quay (past the grid's slope, BACK), how deep; the east one's south
# side runs back along the deck's flaring edge to se, where the bastion's wall at the bridge's south-east corner starts (tools/zh2_quay.py)
LAMPS = [(16.0, 'N'), (37.5, 'N'), (58.5, 'N'), (16.0, 'S'), (37.5, 'S'), (59.2, 'S')]  # along the kerbs (SWISSIMAGE: their heads' shadows and tops)
LAMP = dict(h=9.6, r=0.11, arm=0.95, inset=0.75)  # the pole's height over the pavement, its radius at the foot, the head's arm each way, how far from the kerb
JOINT = 0.32  # the expansion joints over both abutments: their width

# the road's markings (SWISSIMAGE 2025): dashes (s0, s1, on, off) along a line; arrows; BUS and a bicycle in the eastbound bus lane
DASH = 3.0; GAP = 3.0; WLINE = 0.15; WLINE_EDGE = 0.20
ARROWS_MERGE = [((19.5, 3.9), (15.3, 6.2)), ((31.0, 3.6), (26.3, 6.25))]  # tail, head: the eastbound inner lane merging right
ARROWS_AHEAD = [((56.8, -8.0), (62.5, -8.0))]                               # the westbound bus lane at the west end
BUS = dict(s=31.4, t=7.65, h=1.6, w=0.55, gap=0.25)   # the letters' height along the lane, width across it
BIKE = dict(s=34.8, t=7.6, r=0.32)

# ---- the palette (a colour per triangle) ----
PAL = ['#cfcbc1',  # 0 parapet, fascia's top band (pale concrete)
       '#aca89f',  # 1 the slab's edge under the fascia
       '#9a968d',  # 2 soffit
       '#a5a197',  # 3 piers
       '#7b786f',  # 4 piers and abutments at the water (wet, dark)
       '#b3aea2',  # 5 abutments (stone)
       '#9ea4a7',  # 6 railing steel
       '#bdb8ac',  # 7 kerbstones (granite)
       '#a9adaf',  # 8 lamp poles
       '#e6e4dc',  # 9 lamp heads
       '#fff1cf',  # 10 their glass
       '#3b3e40',  # 11 joints' steel, drip groove
       '#8a8780',  # 12 parapet's inner face (shaded)
       ]
PARAPET, EDGE, SOFFIT, PIER, WET, ABUTC, STEEL, KERB, POLE, HEAD, GLASS, DARK, PARIN = range(13)
MPAL = ['#ecebe4', '#f0c43a', '#8e9194', '#4a4b4d', '#5d6063']  # marks: white, yellow (ZH2C.zebra), rail steel (ZH2C.rail), the rails' groove, joints
WHITE, YELLOW, RAILC, GROOVE, JOINTC = range(5)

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
    return dict(g=g, cs=cs, x0=x0, z0=z0, nx=nx, nz=nz, E0=num('E0'), N0=num('N0'), Y0=num('Y0'))

def terrain(D, g):
    """terrainAt (c_world) over the grid g: the cell cut along its diagonal"""
    cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    def at(x, z):
        fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        hA, hB, hC, hD = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i + 1], g[(j + 1) * nx + i]
        return hA + u * (hC - hD) + v * (hD - hA) if v > u else hA + u * (hB - hA) + v * (hC - hB)
    return at

DECK_FIT = None
def deck_fit(D):
    """the plane BRIDGES raised the river to (y = a + b s + c t), fitted to the grid's points over the river under the road"""
    global DECK_FIT
    g = D['g']; cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']; rows = []
    for j in range(D['nz']):
        for i in range(nx):
            x, z = x0 + i * cs, z0 + j * cs; s, t = ST(x, z)
            if 8 < s < 52 and abs(t) < 10 and g[j * nx + i] == g[j * nx + i]: rows.append((s, t, g[j * nx + i]))
    n = len(rows); Ss = sum(r[0] for r in rows); St = sum(r[1] for r in rows); Sy = sum(r[2] for r in rows)
    Sss = sum(r[0] ** 2 for r in rows); Stt = sum(r[1] ** 2 for r in rows); Sst = sum(r[0] * r[1] for r in rows)
    Ssy = sum(r[0] * r[2] for r in rows); Sty = sum(r[1] * r[2] for r in rows)
    import numpy as np
    A = np.array([[n, Ss, St], [Ss, Sss, Sst], [St, Sst, Stt]]); B = np.array([Sy, Ssy, Sty]); a, b, c = np.linalg.solve(A, B)
    res = max(abs(a + b * r[0] + c * r[1] - r[2]) for r in rows)
    DECK_FIT = (float(a), float(b), float(c)); print('  deck: y = %.3f %+.5f s %+.5f t over %d points, off by %.3f m at most' % (a, b, c, n, res))

def plane(s, t): a, b, c = DECK_FIT; return a + b * s + c * t

# ---------------------------------------------------------------- outlines in (s, t)
def tline(name):
    """a line as a function of s, with its measured bend at Central"""
    L = LAYOUT[name]; pts = {'tramS': TRAM_S_EAST, 'kerbS': KERB_S_EAST, 'railS': RAIL_S_EAST}.get(name)
    if not pts: return L
    def f(s):
        if s >= pts[-1][0]: return L(s)
        if s <= pts[0][0]: return pts[0][1] + (pts[1][1] - pts[0][1]) / (pts[1][0] - pts[0][0]) * (s - pts[0][0])
        for (sa, ta), (sb, tb) in zip(pts, pts[1:]):
            if sa <= s <= sb:
                w = (s - sa) / (sb - sa); return ta + (tb - ta) * w
        return L(s)
    return f
RN, KN, LW, TN, TS, LE, KS, RS = [tline(k) for k in ('railN', 'kerbN', 'laneW', 'tramN', 'tramS', 'laneE', 'kerbS', 'railS')]

S0 = EAST - EXT
def S1(t): return WEST(t) + EXT

def band(f_lo, f_hi, s0=None, s1f=None):
    """the region between two lines t = f_lo(s) .. f_hi(s), from s0 to s1f(t) (the west end follows its line); every 0.5 m
    where the lines bend (by Central), every 4 m where they run straight"""
    s0 = S0 if s0 is None else s0; s1f = s1f or S1
    lo, hi = [], []; s = s0
    smax = max(s1f(f_lo(60)), s1f(f_hi(60))) + 1
    while True:
        lo.append((s, f_lo(s))); hi.append((s, f_hi(s)))
        if s >= smax: break
        s = min(smax, s + (0.5 if s < 22 else 4.0))
    P = Polygon(lo + hi[::-1]).buffer(0)
    # the west end: cut along the line s1f
    tA, tB = -40, 40; west = Polygon([(s1f(tA), tA), (s1f(tB), tB), (200, tB), (200, tA)])
    return P.difference(west)

def south_edge(s):
    """the deck's south edge: the railing's outer face, then the Globus Provisorium's front"""
    return GLOBUS['t'] if s >= GLOBUS['s'] else RS(s) + PAR['w'] / 2

DRAWN = None
def outlines():
    global DRAWN
    north_out = lambda s: RN(s) - PAR['w'] / 2
    DRAWN = band(north_out, south_edge)
    return DRAWN

def to_xz(geom):
    """a polygon in (s, t) to one in (x, z)"""
    if geom.is_empty: return geom
    if isinstance(geom, Polygon):
        return Polygon([X(*p) for p in geom.exterior.coords], [[X(*p) for p in r.coords] for r in geom.interiors])
    return unary_union([to_xz(g) for g in polys(geom)])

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

def on_span(p):
    """(s, t) over the river, where the deck is its plane"""
    return EAST + 0.3 < p[0] < WEST(p[1]) - 0.3

def split(tri, m, xz=False):
    """a triangle cut until no side is longer than m, but where it lies over the river (the plane: no need)"""
    a, b, c = tri; l0, l1, l2 = math.dist(a, b), math.dist(b, c), math.dist(c, a); lm = max(l0, l1, l2)
    if lm <= m or all(on_span(ST(*p) if xz else p) for p in tri): return [tri]
    mid = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    if lm == l0: e = mid(a, b); return split((a, e, c), m, xz) + split((e, b, c), m, xz)
    if lm == l1: e = mid(b, c); return split((a, b, e), m, xz) + split((a, e, c), m, xz)
    e = mid(c, a); return split((a, b, e), m, xz) + split((e, b, c), m, xz)

# ---------------------------------------------------------------- the grid: what is lowered
def grid_work(D):
    """the grid's points that go down to the river bed: under the deck from a little behind one abutment's face to a little
    behind the other's (BACK: the slope down from the quay is then inside the abutment), and beside the deck over the river
    wherever BRIDGES raised it (its band ran 15 m either side of its own line, a few degrees off the bridge's axis)"""
    g = D['g']; cs, x0, z0, nx, nz = D['cs'], D['x0'], D['z0'], D['nx'], D['nz']
    P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    drawn_xz = to_xz(DRAWN); prep = shapely.prepared.prep(drawn_xz.buffer(0.01))
    river = lambda s, t: EAST + 0.3 < s < WEST(t) - 0.3
    low, behind = set(), set()
    for j in range(nz):
        for i in range(nx):
            x, z = P(i, j); s, t = ST(x, z); h = g[j * nx + i]
            if h != h: continue
            if prep.contains(Point(x, z)) and EAST - BACK < s < WEST(t) + BACK and h > BED + 0.01:
                low.add((i, j))
                if not river(s, t): behind.add((i, j))
            elif river(s, t) and abs(t) <= 20 and h > 0.3: low.add((i, j))
    # a changed triangle reaching onto a quay beside the deck would slope down into the river there: the points behind the
    # abutments' faces in it stay
    def changed():
        tris = {}
        for (i, j) in low:
            for a, b in ((-1, -1), (0, -1), (-1, 0), (0, 0)):
                A, Bc, C, Dd = (i + a, j + b), (i + a + 1, j + b), (i + a + 1, j + b + 1), (i + a, j + b + 1)
                for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                    if (i, j) in q: tris[(i + a, j + b, k)] = q
        return tris
    while True:
        tris = changed(); back = set()
        for q in tris.values():
            if prep.contains(Polygon([P(*p) for p in q])): continue
            for p in q:
                if p in low: continue
                x, z = P(*p); s, t = ST(x, z); h = g[p[1] * nx + p[0]]
                if h == h and h > 0.3 and not river(s, t): back |= {r for r in q if r in behind}
        back &= low
        if not back: break
        low -= back; print('  kept %d points by the quays' % len(back))
    return changed(), low

# ---------------------------------------------------------------- building blocks (game frame in, Blender out)
def B(p): return Vector((p[0], -p[2], p[1]))

def newell(pts):
    n = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1])
    return n

class Mesh:
    """faces in the game's frame; each wound to look towards want (a direction) or away from a point (out)"""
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
        """a box from its 8 corners: bottom 4 then top 4, each anticlockwise; faces: which of bottom, top and the four sides"""
        ctr = [sum(p[k] for p in c8) / 8 for k in range(3)]
        Q = ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
        for n in faces:
            q = Q[n]; s.face([c8[k] for k in q], top if (top is not None and n == 1) else m, out=ctr)
    def cyl(s, x, z, r0, r1, y0, y1, m, n=8, caps=True):
        ring = lambda r: [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        a0, a1 = ring(r0), ring(r1)
        for k in range(n):
            p, q, pp, qq = a0[k], a0[(k + 1) % n], a1[k], a1[(k + 1) % n]
            s.face([(p[0], y0, p[1]), (q[0], y0, q[1]), (qq[0], y1, qq[1]), (pp[0], y1, pp[1])], m, out=(x, (y0 + y1) / 2, z))
        if caps: s.face([(p[0], y1, p[1]) for p in a1], m, want=(0, 1, 0))
    def done(s):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=0.0004); return s.bm

def P3(s, t, y): x, z = X(s, t); return (x, y, z)

# kits (local frame: x along, y up, z across; placed by put, stretched up by sy): what repeats along the railings
KITS, PUT, KIT_CAST = {}, {}, set()
def kit(name, cast=False):
    def deco(f):
        M = Mesh(); f(M); KITS[name] = M.done(); PUT[name] = []
        if cast: KIT_CAST.add(name)
        return f
    return deco

def put(name, x, y, z, ux, uz, sx=1.0, sy=1.0):
    """a kit at (x, y, z), its local x along (ux, uz)"""
    PUT[name].append((x, y, z, math.atan2(-uz, ux), sx, sy))

def kbox(M, x0, x1, y0, y1, z0, z1, m, faces=(0, 1, 2, 3, 4, 5)):
    M.boxp([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], m, faces=faces)

@kit('bar')
def _(M):  # a flat bar of the railing, 1 m tall (stretched), its wide side square to the railing
    a, b = RAIL['bt'] / 2, RAIL['bw'] / 2; kbox(M, -a, a, 0, 1, -b, b, STEEL, faces=(2, 3, 4, 5))

@kit('post', cast=True)
def _(M):  # a post of the railing, 1 m tall (stretched)
    w = 0.035; kbox(M, -w, w, 0, 1, -w, w, STEEL, faces=(2, 3, 4, 5))

def strip_st(M, f_t, s0, s1, w0, w1, y_of, m, step=1.0, want=(0, 1, 0)):
    """a band along the bridge from s0 to s1 between t = f_t(s) + w0 and f_t(s) + w1, at heights y_of(s, t)"""
    n = max(1, math.ceil((s1 - s0) / step))
    for k in range(n):
        sa, sb = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        ta, tb = f_t(sa), f_t(sb)
        M.face([P3(sa, ta + w0, y_of(sa, ta + w0)), P3(sb, tb + w0, y_of(sb, tb + w0)), P3(sb, tb + w1, y_of(sb, tb + w1)), P3(sa, ta + w1, y_of(sa, ta + w1))], m, want=want)

def wall_st(M, f_t, s0, s1, ylo, yhi, m, side, step=1.0):
    """an upright face along t = f_t(s) from ylo(s) to yhi(s), facing side (+1: to +t)"""
    n = max(1, math.ceil((s1 - s0) / step))
    for k in range(n):
        sa, sb = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        ta, tb = f_t(sa), f_t(sb); xa, za = X(sa, ta); xb, zb = X(sb, tb)
        nx, nz = V[0] * side, V[1] * side
        M.face([(xa, ylo(sa), za), (xb, ylo(sb), zb), (xb, yhi(sb), zb), (xa, yhi(sa), za)], m, want=(nx, 0, nz))

# ---------------------------------------------------------------- the deck: slab, kerbs, parapets, railings
BOX, SPOTS = [], []

def collider(s0, s1, t0, t1, y0, y1):
    """a box over s0..s1, t0..t1 (the axis's frame) between y0 and y1"""
    x, z = X((s0 + s1) / 2, (t0 + t1) / 2)
    BOX.append((x, z, abs(t1 - t0) / 2, abs(s1 - s0) / 2, math.atan2(U[0], U[1]), y0, y1))  # the game's addBox: hx across (t), hz along its yaw (s)

def road_y(s, t): return plane(s, t)
def pave_y(s, t): return plane(s, t) + PAVE

def slab(M):
    """the slab over the river: its soffit, and along both edges under the fascia (the parapet's outer face, parapets()) the
    slab's edge with a drip groove"""
    span = band(lambda s: RN(s) - PAR['w'] / 2, south_edge, s0=EAST - 0.2, s1f=lambda t: WEST(t) + 0.2)
    for pg in polys(span):
        for tri in tris2d(pg):
            for q in split(tuple(tri), 3.0):
                M.face([P3(p[0], p[1], road_y(*p) - SLAB['edge']) for p in q], SOFFIT, want=(0, -1, 0))
    for side, f, s0, s1 in ((-1, lambda s: RN(s) - PAR['w'] / 2, EAST - 0.2, WEST(RN(0)) + 0.2), (1, lambda s: RS(s) + PAR['w'] / 2, EAST - 0.2, GLOBUS['s'])):
        y_fb = lambda s, f=f: road_y(s, f(s)) - SLAB['fascia'] + 0.15   # the fascia's foot (parapets() draws it from there up)
        y_bot = lambda s, f=f: road_y(s, f(s)) - SLAB['edge']
        wall_st(M, lambda s, f=f: f(s) - side * SLAB['drip'], s0, s1, y_bot, lambda s, f=f: y_fb(s) - 0.05, EDGE, side)
        strip_st(M, f, s0, s1, 0, -side * SLAB['drip'], lambda s, t, f=f: y_fb(s) - 0.05, DARK, want=(0, -1, 0))
        wall_st(M, f, s0, s1, lambda s, f=f: y_fb(s) - 0.05, y_fb, DARK, side)

def parapets(M, Md):
    """the parapets (an upstand on the deck's edge) and on them the railings: posts, a handrail, a bottom rail, flat bars"""
    runs = [(-1, RN, 0.3, WEST(RN(0)) + 0.2), (1, RS, ABUT['se'] + 0.25, GLOBUS['s'])]  # the south one on to the bastion's railing
    for side, f, s0, s1 in runs:
        tin = lambda s, f=f: f(s) - side * PAR['w'] / 2; tout = lambda s, f=f: f(s) + side * PAR['w'] / 2
        y_top = lambda s, f=f: pave_y(s, f(s)) + PAR['h']
        strip_st(M, tin, s0, s1, 0, side * PAR['w'], lambda s, t: y_top(s), PARAPET, step=1.0)       # its top
        wall_st(M, tin, s0, s1, lambda s, f=f: pave_y(s, f(s)) - 0.02, y_top, PARIN, -side)        # its inner face
        wall_st(M, tout, s0, s1, lambda s, f=f: road_y(s, f(s)) - SLAB['fascia'] + 0.15, y_top, PARAPET, side)  # its outer face (the fascia's top band, as slab() draws it over the river)
        for s_end, d in ((s0, -1), (s1, 1)):  # its ends
            M.face([P3(s_end, tin(s_end), pave_y(s_end, f(s_end)) - 0.02), P3(s_end, tout(s_end), pave_y(s_end, f(s_end)) - 0.02), P3(s_end, tout(s_end), y_top(s_end)), P3(s_end, tin(s_end), y_top(s_end))], PARAPET, want=(U[0] * d, 0, U[1] * d))
        # colliders: the parapet and the railing, in pieces of at most 6 m
        n = max(1, math.ceil((s1 - s0) / 6))
        for k in range(n):
            sa, sb = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n; sm = (sa + sb) / 2
            collider(sa, sb, f(sm) - PAR['w'] / 2, f(sm) + PAR['w'] / 2, road_y(sm, f(sm)) - 0.5, pave_y(sm, f(sm)) + RAIL['h'] + 0.2)
        # the railing: in the parapet's middle
        L = s1 - s0; npost = max(1, round(L / RAIL['post'])); sp = L / npost
        yb = lambda s, f=f: y_top(s) + RAIL['low']; yt = lambda s, f=f: pave_y(s, f(s)) + RAIL['h']
        for k in range(npost + 1):  # posts (a kit, KITS['post'])
            sp_ = s0 + k * sp; x, z = X(sp_, f(sp_)); put('post', x, y_top(sp_), z, U[0], U[1], 1.0, yt(sp_) - RAIL['topt'] - y_top(sp_))
        # the handrail and the bottom rail: flat bars along it
        hw, ht = RAIL['top'] / 2, RAIL['topt']
        strip_st(M, f, s0, s1, -hw, hw, lambda s, t: yt(s), STEEL, step=2.0)
        strip_st(M, f, s0, s1, -hw, hw, lambda s, t: yt(s) - ht, STEEL, step=2.0, want=(0, -1, 0))
        for sd in (-1, 1):
            wall_st(M, lambda s, sd=sd: f(s) + sd * hw, s0, s1, lambda s: yt(s) - ht, yt, STEEL, sd, step=2.0)
            wall_st(Md, lambda s, sd=sd: f(s) + sd * 0.02, s0, s1, lambda s: yb(s), lambda s: yb(s) + 0.05, STEEL, sd, step=2.0)
        # the flat bars, square to the railing, between the bottom rail and the handrail (a kit, KITS['bar'])
        nb = max(1, round(L / RAIL['bar']))
        for k in range(nb):
            sb_ = s0 + (k + 0.5) * L / nb; x, z = X(sb_, f(sb_)); y0, y1 = yb(sb_) + 0.05, yt(sb_) - ht
            put('bar', x, y0, z, U[0], U[1], 1.0, y1 - y0)

def kerbs(M):
    """granite kerbstones along both kerbs: their tops flush with the pavements, their faces down to the road"""
    for side, f, s1f in ((-1, KN, lambda: WEST(KN(40)) + EXT), (1, KS, lambda: min(WEST(KS(40)) + EXT, 200))):
        s0, s1 = S0, s1f(); w = 0.24
        strip_st(M, f, s0, s1, 0, side * w, lambda s, t: pave_y(s, t) + 0.062, KERB, step=1.0)  # the top (the walk layer lies 6 cm over its heights)
        wall_st(M, f, s0, s1, lambda s, f=f: road_y(s, f(s)) + 0.07, lambda s, f=f: pave_y(s, f(s)) + 0.062, KERB, -side, step=1.0)

def joints(marks):
    """the expansion joints over both abutments: steel strips across the whole deck"""
    for f_s in (lambda t: EAST, WEST):
        t0, t1 = RN(f_s(-14)) + PAR['w'] / 2, south_edge(f_s(14)) - (PAR['w'] / 2 if f_s(14) < GLOBUS['s'] else 0)
        n = 16
        for k in range(n):
            ta, tb = t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n
            sa, sb = f_s(ta), f_s(tb)
            on_pave = lambda t: t < KN(f_s(t)) or t > KS(f_s(t))
            q = [(sa - JOINT / 2, ta), (sa + JOINT / 2, ta), (sb + JOINT / 2, tb), (sb - JOINT / 2, tb)]
            mark_quad(marks, q, JOINTC, pave=on_pave((ta + tb) / 2))

# ---------------------------------------------------------------- the piers and abutments
def pier_line(k):
    """the k-th of PIERS['n'] rows (1..n): its line from the north to the south edge, evenly between the abutments' faces"""
    f = k / (PIERS['n'] + 1)
    tA, tB = RN(30) + PIERS['inset'], RS(30) - PIERS['inset']
    return (EAST + (WEST(tA) - EAST) * f, tA), (EAST + (WEST(tB) - EAST) * f, tB)

def piers(M):
    for k in range(1, PIERS['n'] + 1):
        (sA, tA), (sB, tB) = pier_line(k)
        L = math.hypot(sB - sA, tB - tA); us, ut = (sB - sA) / L, (tB - tA) / L; ns, nt = ut, -us  # along the pier, across it
        hw, nose = PIERS['w'] / 2, PIERS['nose']
        # its plan: a long block with a pointed nose at each end (up- and downstream)

        ring = [(sA - us * nose, tA - ut * nose), (sA + ns * hw, tA + nt * hw), (sB + ns * hw, tB + nt * hw), (sB + us * nose, tB + ut * nose), (sB - ns * hw, tB - nt * hw), (sA - ns * hw, tA - nt * hw)]
        ytop = lambda s, t: road_y(s, t) - (SLAB['mid'] if abs(t) < 1 else SLAB['edge']) - 0.0
        foot = PIERS['foot']
        m = len(ring)
        for q in range(m):
            a, b = ring[q], ring[(q + 1) % m]
            ya, yb = ytop(*a) + 0.02, ytop(*b) + 0.02
            # the wet band at the water: darker up to 0.5 m over it
            M.face([P3(a[0], a[1], foot), P3(b[0], b[1], foot), P3(b[0], b[1], 0.5), P3(a[0], a[1], 0.5)], WET, out=P3(sA + us * L / 2, tA + ut * L / 2, 0))
            M.face([P3(a[0], a[1], 0.5), P3(b[0], b[1], 0.5), P3(b[0], b[1], yb), P3(a[0], a[1], ya)], PIER, out=P3(sA + us * L / 2, tA + ut * L / 2, 0))

def abutments(M):
    """the abutments: a stone face under each end of the slab, from below the river bed to the soffit, and its sides"""
    for d, f_s in ((1, lambda t: EAST), (-1, WEST)):
        t0, t1 = RN(f_s(-14)) - PAR['w'] / 2, (RS(f_s(14)) + PAR['w'] / 2) if f_s(14) < GLOBUS['s'] else GLOBUS['t']
        n = 12; foot = ABUT['foot']
        for k in range(n):
            ta, tb = t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n; sa, sb = f_s(ta), f_s(tb)
            ya, yb = road_y(sa, ta) - SLAB['edge'], road_y(sb, tb) - SLAB['edge']
            M.face([P3(sa, ta, foot), P3(sb, tb, foot), P3(sb, tb, 0.5), P3(sa, ta, 0.5)], WET, want=(U[0] * d, 0, U[1] * d))
            M.face([P3(sa, ta, 0.5), P3(sb, tb, 0.5), P3(sb, tb, yb), P3(sa, ta, ya)], ABUTC, want=(U[0] * d, 0, U[1] * d))
        # its sides, back into the quay (ABUT w deep); the east one's along the deck's edges (the south one flares out towards
        # Central, back to the bastion, ABUT se), up under the slab's fascia and behind it under the parapet's outer face
        for t, sd in ((t0, -1), (t1, 1)):
            s = f_s(t)
            if d == -1:
                y = road_y(s, t) - SLAB['edge']; s2 = s - d * ABUT['w']
                M.face([P3(s, t, foot), P3(s2, t, foot), P3(s2, t, y), P3(s, t, y)], ABUTC, want=(V[0] * sd, 0, V[1] * sd))
                continue
            edge = (lambda q: RN(q) - PAR['w'] / 2) if sd == -1 else south_edge
            s2 = ABUT['se'] if sd == 1 else s - ABUT['w']
            top = lambda q: road_y(q, edge(q)) - (SLAB['edge'] if q >= EAST - 0.2 else SLAB['fascia'] - 0.15)
            if sd == -1: top = lambda q: road_y(q, edge(q)) - SLAB['edge']
            wall_st(M, edge, s2, s, lambda q: foot, top, ABUTC, sd, step=0.5)

# ---------------------------------------------------------------- the lamps
def lamps(M):
    for s, side in LAMPS:
        t = (KN(s) - LAMP['inset']) if side == 'N' else (KS(s) + LAMP['inset'])
        y0 = pave_y(s, t) + 0.06; y1 = y0 + LAMP['h']; x, z = X(s, t)
        M.cyl(x, z, LAMP['r'] + 0.05, LAMP['r'] + 0.05, y0 - 0.05, y0 + 0.35, POLE, n=8)  # its foot
        M.cyl(x, z, LAMP['r'], LAMP['r'] * 0.55, y0 + 0.35, y1, POLE, n=8)
        # the head: a short arm along the road each way, a flat luminaire at each end, tipped a little down over the road
        a = LAMP['arm']; tw = 0.06
        c8 = [P3(s + p, t + q, y1 - 0.05) for p, q in ((-a, -tw), (a, -tw), (a, tw), (-a, tw))] + [P3(s + p, t + q, y1 + 0.03) for p, q in ((-a, -tw), (a, -tw), (a, tw), (-a, tw))]
        M.boxp(c8, POLE)
        for e in (-1, 1):
            sc = s + e * (a + 0.25); L2, W2 = 0.42, 0.2
            toward = 1 if side == 'N' else -1  # leaning towards the road
            ya, yb = y1 + 0.02, y1 + 0.16
            c8 = [P3(sc + p, t + q, ya - 0.04 * q * toward) for p, q in ((-L2, -W2), (L2, -W2), (L2, W2), (-L2, W2))] + \
                 [P3(sc + p, t + q, yb - 0.04 * q * toward) for p, q in ((-L2, -W2), (L2, -W2), (L2, W2), (-L2, W2))]
            M.boxp(c8, HEAD, faces=(1, 2, 3, 4, 5))
            M.face([P3(sc + p, t + q, ya - 0.04 * q * toward - 0.005) for p, q in ((-L2 + 0.05, -W2 + 0.04), (L2 - 0.05, -W2 + 0.04), (L2 - 0.05, W2 - 0.04), (-L2 + 0.05, W2 - 0.04))], GLASS, want=(0, -1, 0))
        collider(s - 0.2, s + 0.2, t - 0.2, t + 0.2, y0 - 0.2, y0 + 4)

# ---------------------------------------------------------------- the ground layers and the marks
LAY = {'asphalt': [], 'walk': []}; MARKS = []  # MARKS: (palette, [(x, y, z) x3])

def lay_region(k, geom, yf):
    for pg in polys(geom):
        for t in tris2d(pg):
            for q in split(tuple(t), 2.2):
                LAY[k].append([(X(*p)[0], yf(*p), X(*p)[1]) for p in q])

def mark_quad(marks, q, c, pave=False):
    """a quad (s, t) of marking paint, laid as two triangles at the road's (or a pavement's) height"""
    yf = pave_y if pave else road_y
    for tri in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
        marks.append((c, [(X(*p)[0], yf(*p), X(*p)[1]) for p in tri]))

def mark_seg(marks, a, b, w, c):
    """a line of paint from a to b (s, t), w wide"""
    L = math.dist(a, b)
    if L < 1e-6: return
    ns, nt = -(b[1] - a[1]) / L * w / 2, (b[0] - a[0]) / L * w / 2
    mark_quad(marks, [(a[0] + ns, a[1] + nt), (b[0] + ns, b[1] + nt), (b[0] - ns, b[1] - nt), (a[0] - ns, a[1] - nt)], c)

def mark_line(marks, f, s0, s1, w, c, on=None, off=None, step=1.0):
    """paint along t = f(s): solid, or dashes on m long every on + off m"""
    if on is None:
        n = max(1, math.ceil((s1 - s0) / step))
        for k in range(n):
            sa, sb = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n; mark_seg(marks, (sa, f(sa)), (sb, f(sb)), w, c)
        return
    s = s0
    while s < s1:
        e = min(s + on, s1); mark_seg(marks, (s, f(s)), (e, f(e)), w, c); s += on + off

def arrow(marks, tail, head, c, w=0.2):
    """an arrow from tail to head (s, t): a shaft and a head 1.1 m long, 0.9 m wide"""
    L = math.dist(tail, head); us, ut = (head[0] - tail[0]) / L, (head[1] - tail[1]) / L; ns, nt = -ut, us
    hl, hw = 1.1, 0.45; base = (head[0] - us * hl, head[1] - ut * hl)
    mark_seg(marks, tail, base, w, c)
    for tri in ((head, (base[0] + ns * hw, base[1] + nt * hw), (base[0] - ns * hw, base[1] - nt * hw)),):
        marks.append((c, [(X(*p)[0], road_y(*p), X(*p)[1]) for p in tri]))

GLYPH = {'B': [[(0, 0), (0, 1)], [(0, 1), (0.7, 1), (0.85, 0.88), (0.85, 0.62), (0.7, 0.52), (0, 0.52)], [(0.7, 0.52), (0.9, 0.42), (0.9, 0.12), (0.72, 0), (0, 0)]],
         'U': [[(0, 1), (0, 0.18), (0.18, 0), (0.72, 0), (0.9, 0.18), (0.9, 1)]],
         'S': [[(0.9, 0.85), (0.72, 1), (0.18, 1), (0, 0.85), (0, 0.62), (0.18, 0.52), (0.72, 0.48), (0.9, 0.38), (0.9, 0.15), (0.72, 0), (0.18, 0), (0, 0.15)]]}

def text(marks, word, s0, t0, h, w, gap, c):
    """letters painted for a driver heading east (towards -s): their tops towards -s, read from north (-t) to south (+t)"""
    k = 0; n = len(word); t_start = t0 - (n * w + (n - 1) * gap) / 2
    for ch in word:
        tl = t_start + k * (w + gap)
        for stroke in GLYPH[ch]:
            pts = [(s0 + h / 2 - gy * h, tl + gx * w / 0.9) for gx, gy in stroke]
            for a, b in zip(pts, pts[1:]): mark_seg(marks, a, b, 0.12, c)
        k += 1

def bike(marks, s, t, r, c):
    """a bicycle for a rider heading east: two wheels along the lane, the frame between them"""
    for ws in (s - 0.55, s + 0.55):
        n = 12; pts = [(ws + r * math.cos(2 * math.pi * q / n), t + r * math.sin(2 * math.pi * q / n)) for q in range(n + 1)]
        for a, b in zip(pts, pts[1:]): mark_seg(marks, a, b, 0.07, c)
    for a, b in (((s + 0.55, t), (s, t - 0.05)), ((s, t - 0.05), (s - 0.55, t)), ((s, t - 0.05), (s - 0.15, t - 0.45)), ((s - 0.15, t - 0.45), (s - 0.45, t - 0.42)), ((s + 0.55, t), (s + 0.3, t - 0.45)), ((s + 0.3, t - 0.45), (s - 0.15, t - 0.45))):
        mark_seg(marks, a, b, 0.07, c)

def rails(marks, tracks):
    """the tram tracks (OpenStreetMap's lines): two grooved rails a metre apart, laid in the road (mark layer)"""
    clip = DRAWN
    for line in tracks:
        L = LineString(line)
        for sd in (-0.5, 0.5):
            r = L.offset_curve(sd)
            r = r.intersection(clip) if not r.is_empty else r
            for g in ([r] if isinstance(r, LineString) else getattr(r, 'geoms', [])):
                pts = list(g.coords)
                for a, b in zip(pts, pts[1:]):
                    n = max(1, math.ceil(math.dist(a, b) / 1.5))
                    for q in range(n):
                        p0 = (a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n); p1 = (a[0] + (b[0] - a[0]) * (q + 1) / n, a[1] + (b[1] - a[1]) * (q + 1) / n)
                        mark_seg(marks, p0, p1, 0.11, RAILC)
                        L2 = math.dist(p0, p1); ns, nt = -(p1[1] - p0[1]) / L2, (p1[0] - p0[0]) / L2; o = 0.07 * (1 if sd > 0 else -1)
                        mark_seg(marks, (p0[0] + ns * o, p0[1] + nt * o), (p1[0] + ns * o, p1[1] + nt * o), 0.035, GROOVE)

def read_tracks():
    """the tram tracks on and next to the bridge (OpenStreetMap), in (s, t)"""
    J = json.load(gzip.open(OSM, 'rt', encoding='utf-8')); el = J['elements']
    E0, N0 = 2683500, 1247500
    def lv95(lat, lon):
        p = (lat * 3600 - 169028.66) / 10000; l = (lon * 3600 - 26782.5) / 10000
        return (2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3 - E0,
                N0 - (1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3))
    nodes = {e['id']: e for e in el if e['type'] == 'node'}; out = []
    for wid in (27410058, 27410059, 28127891, 217192008, 217192009, 217192012, 53275981):
        for e in el:
            if e['type'] == 'way' and e['id'] == wid:
                out.append([ST(*lv95(nodes[n]['lat'], nodes[n]['lon'])) for n in e['nodes'] if n in nodes])
    return out

def zebras(marks):
    """the marked crossings by Central that reach onto what is laid here (OpenStreetMap's, src/c9_zurich2_osm.js's cross): their
    yellow bars as zh2City paints them (every metre along the crossing, 3.2 m long across it, half a metre wide, on the road
    only), clipped to what is laid here, so they join the part OpenStreetMap's layers still draw"""
    t = open(os.path.join(ROOT, 'src', 'c9_zurich2_osm.js'), encoding='utf-8').read()
    cross = json.loads(re.search(r'\ncross:(\[\[.*?\]\]),\n', t, re.S).group(1))
    road = band(KN, KS).intersection(DRAWN)
    for a in cross:
        p0, p1 = (a[0] / 10, a[1] / 10), (a[2] / 10, a[3] / 10); L = math.dist(p0, p1); ux, uz = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
        q = 0.25
        while q < L:
            x, z = p0[0] + ux * q, p0[1] + uz * q; q += 1.0
            if not road.contains(Point(*ST(x, z))): continue
            a_, b_ = (x - uz * 1.6, z + ux * 1.6), (x + uz * 1.6, z - ux * 1.6); w = 0.25
            bar = Polygon([ST(a_[0] - ux * w, a_[1] - uz * w), ST(b_[0] - ux * w, b_[1] - uz * w), ST(b_[0] + ux * w, b_[1] + uz * w), ST(a_[0] + ux * w, a_[1] + uz * w)]).intersection(DRAWN)
            for pg in polys(bar):
                for tri in tris2d(pg): marks.append((YELLOW, [(X(*p)[0], road_y(*p), X(*p)[1]) for p in tri]))

def markings():
    M = MARKS; sW = lambda f: WEST(f(40))
    zebras(M)
    # the lane lines
    mark_line(M, LW, 1.0, sW(LW) + 1.0, WLINE, WHITE, DASH, GAP)
    mark_line(M, TN, 0.5, 8.0, WLINE_EDGE, WHITE, 1.0, 1.0); mark_line(M, TN, 8.0, sW(TN) + 2.0, WLINE_EDGE, WHITE)
    mark_line(M, TS, -0.7, sW(TS) + 2.0, WLINE_EDGE, WHITE)
    mark_line(M, LE, 1.0, 29.0, WLINE, WHITE, DASH, GAP); mark_line(M, LE, 29.0, 57.5, WLINE, YELLOW, DASH, GAP)
    for t, h in ARROWS_MERGE: arrow(M, t, h, WHITE)
    for t, h in ARROWS_AHEAD: arrow(M, t, h, WHITE)
    text(M, 'BUS', BUS['s'], BUS['t'], BUS['h'], BUS['w'], BUS['gap'], YELLOW)
    bike(M, BIKE['s'], BIKE['t'], BIKE['r'], YELLOW)
    rails(M, read_tracks()); joints(M)

def surfaces():
    """the road (asphalt) between the kerbs, the pavements (walk) behind them, out to the parapets' inner faces"""
    road = band(KN, KS).intersection(DRAWN)
    north = band(lambda s: RN(s) + PAR['w'] / 2, KN).intersection(DRAWN)
    south = band(KS, lambda s: (south_edge(s) - PAR['w']) if s < GLOBUS['s'] else GLOBUS['t']).intersection(DRAWN)
    lay_region('asphalt', road, road_y); lay_region('walk', unary_union([north, south]), pave_y)
    # under the parapets: the deck's ground for the car (the lid covers all of DRAWN)
    return road, north, south

def people_spots(rnd):
    """where people walk along the pavements: in the middle of each, every few metres"""
    for f0, f1 in ((lambda s: RN(s) + PAR['w'] / 2, KN), (KS, lambda s: RS(s) - PAR['w'] / 2)):
        s = 4.0
        while s < 56:
            t = (f0(s) + f1(s)) / 2 + rnd.uniform(-1.2, 1.2); d = rnd.choice((-1, 1))
            x, z = X(s, t); SPOTS.append((x, pave_y(s, t) + 0.06, z, U[0] * d, U[1] * d)); s += rnd.uniform(3.5, 7.0)

# ---------------------------------------------------------------- the lid (for the car)
def lid_tris(D, tris):
    """the deck at the road's height over every triangle of the grid that changed and over what is laid: the car drives on it"""
    cs, x0, z0 = D['cs'], D['x0'], D['z0']
    P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    zone = unary_union([Polygon([P(*p) for p in q]) for q in tris.values()])
    region = to_xz(DRAWN)  # every changed triangle is in it or over the river (grid_work)
    out = []
    at0 = terrain(D, D['g'])
    for pg in polys(region):
        for t in tris2d(pg):
            for q in split(tuple(t), 2.2, xz=True):
                out.append([(p[0], lid_y(p[0], p[1], at0), p[1]) for p in q])
    return out, region, zone

def lid_y(x, z, at0):
    """the road's height: the deck's plane over the river, the quays' own (never lower than the plane) past its ends"""
    s, t = ST(x, z); y = plane(s, t)
    if EAST + 0.3 < s < WEST(t) - 0.3: return y
    h = at0(x, z); return max(y, h) if h == h else y

# ---------------------------------------------------------------- main
def main():
    D = read_dem(DEM); deck_fit(D); outlines()
    at0 = terrain(D, D['g'])
    # past the ends the road lies on the quays' own ground (never under the plane)
    global road_y, pave_y
    _ry = lambda s, t: lid_y(*X(s, t), at0)
    road_y = _ry; pave_y = lambda s, t: _ry(s, t) + PAVE
    tris, low = grid_work(D)
    print('  grid: %d points lowered to the river bed, %d triangles changed' % (len(low), len(tris)))
    M, Md = Mesh(), Mesh()  # what casts shadows; the railings' bars (no shadows)
    slab(M); parapets(M, Md); kerbs(M); piers(M); abutments(M); lamps(M)
    surfaces(); markings()
    people_spots(random.Random(6171))
    lid, region, zone = lid_tris(D, tris)
    print('  laid: asphalt %d, walk %d, marks %d; lid %d; colliders %d; spots %d' % (len(LAY['asphalt']), len(LAY['walk']), len(MARKS), len(lid), len(BOX), len(SPOTS)))
    g2 = list(D['g'])
    for (i, j) in low: g2[j * D['nx'] + i] = BED
    export([(M.done(), 1), (Md.done(), 0)], D, low, lid, region, tris)
    if opt.get('render') or opt.get('blend'):
        sc = scene([M.bm, Md.bm], D, g2)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'): render(sc, opt['render'])

# ---------------------------------------------------------------- export
def tris_of(bm, conv, q):
    """triangles of a bmesh as (verts, index, colour per triangle), vertices welded per face (flat shading in the game)"""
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

O = (-120, 0, -425)
def export(shells, D, low, lid, region, tris):
    o = O
    b64 = lambda b: base64.b64encode(b).decode(); cm = lambda v: int(round(v * 100))
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': sorted(KIT_CAST), 'put': {}}
    ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
        # at most 65536 vertices a shell (Uint16 index): split by triangles
        start = 0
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
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, name
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        rows = []
        for x, y, z, yaw, sx, sy in PUT[name]:
            rows += [int(round((x - o[0]) * 100)), int(round((y - o[1]) * 100)), int(round((z - o[2]) * 100)), int(round(yaw * 1e4)), int(round(sx * 100)), int(round(sy * 1000))]
        out['put'][name] = b64(struct.pack('<%dh' % len(rows), *rows))
        ntri += len(C) * len(PUT[name]); print('  %-8s %5d tris x %4d' % (name, len(C), len(PUT[name])))
    nx = D['nx']
    pack3 = lambda tl: b64(struct.pack('<%dh' % (9 * len(tl)), *[cm(c) - cm(oo) for t in tl for p in t for c, oo in zip(p, o)]))
    out['low'] = sorted([j * nx + i, cm(BED)] for (i, j) in low)
    out['lid'] = pack3(lid)
    out['lay'] = {k: pack3(v) for k, v in LAY.items() if v}
    out['mark'] = {'pal': MPAL, 'v': pack3([t for c, t in MARKS]), 'c': b64(bytes(c for c, t in MARKS))}
    cut = []
    for pg in polys(region):
        for t in tris2d(pg): cut.append(t)
    pack2 = lambda tl: b64(struct.pack('<%dh' % (6 * len(tl)), *[c for t in tl for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    out['cut'] = pack2(cut)
    P = lambda i, j: (D['x0'] + i * D['cs'], D['z0'] + j * D['cs'])
    out['zone'] = pack2([[P(*p) for p in q] for q in tris.values()])
    # the Limmat under the span: between the abutments' faces, out past the deck's edges to LIMMAT's two polygons
    wat = [X(EAST + 0.5, -20.0), X(WEST(-20.0) - 0.5, -20.0), X(WEST(20.0) - 0.5, 20.0), X(EAST + 0.5, 20.0)]
    out['water'] = [[cm(x), cm(z)] for x, z in wat]
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in BOX]
    out['spots'] = [[cm(x), cm(y), cm(z), int(round(fx * 100)), int(round(fz * 100))] for x, y, z, fx, fz in SPOTS]
    print('triangles', ntri, '+ laid', sum(len(v) for v in LAY.values()), '+ marks', len(MARKS), '+ lid', len(lid), '; cut', len(cut), 'zone', len(tris))
    head = ('// The Zürich city map\'s Bahnhofbrücke over the Limmat, generated by tools/zh2_bridge.py in Blender from OpenStreetMap (the\n'
            '// outline, the tram tracks), SWISSIMAGE 10 cm (kerbs, railings, markings, lamps) and the terrain model (the deck\'s height).\n'
            '// Do not edit by hand. Format: see the tool\'s header. Data © OpenStreetMap contributors (ODbL), © swisstopo.\n')
    js = head + 'const ZH2_BRG = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, D, g2):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    extra = {'ground': '#7d8a5a', 'asphalt': '#5d5f62', 'walk': '#8b8c8d', 'water': '#3f7f92'}
    allc = PAL + MPAL + list(extra.values())
    for hx in allc:
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin_ = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin_ + (1,); bs.inputs['Roughness'].default_value = 0.85
        if hx == extra['water']: bs.inputs['Roughness'].default_value = 0.15
        mats.append(m)
    MK = len(PAL); EX = {k: len(PAL) + len(MPAL) + i for i, k in enumerate(extra)}
    def obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
    for k, bm in enumerate(shells): obj('shell%d' % k, bm.copy())
    # the kits: each once, every placement a linked duplicate (the game's transform: a turn about the vertical by yaw, x and y stretched)
    kc = bpy.data.collections.new('kits'); sc.collection.children.link(kc)
    for name, bm in KITS.items():
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        for n, (x, y, z, yaw, sx, sy) in enumerate(PUT.get(name, [])):
            ob = bpy.data.objects.new('%s.%d' % (name, n), me); kc.objects.link(ob)
            ob.location = (x, -z, y); ob.rotation_euler = (0, 0, yaw); ob.scale = (sx, 1, sy)
    gb = bmesh.new(); Vd = {}; cs = D['cs']
    xs = range(-200, -40, 2); zs = range(-480, -370, 2)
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
    for p in ((-200, -480), (-40, -480), (-40, -370), (-200, -370)): wb.verts.new(B((p[0], 0.0, p[1])))
    f = wb.faces.new(wb.verts[:]); f.material_index = EX['water']; f.normal_update()
    if f.normal.z < 0: f.normal_flip()
    obj('water', wb)
    lb = bmesh.new()
    for k, ts in LAY.items():
        for t in ts:
            try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + (0.09 if k == 'asphalt' else 0.06), p[2]))) for p in t]); f.material_index = EX[k]; f.normal_update()
            except ValueError: continue
            if f.normal.z < 0: f.normal_flip()
    for c, t in MARKS:
        try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + 0.12, p[2]))) for p in t]); f.material_index = MK + c; f.normal_update()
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
    os.makedirs(out, exist_ok=True)
    G = lambda x, y, z: (x, -z, y)
    views = {  # eye and target in the map's frame, lens
        'upstream': (G(-110, 6, -372), G(-118, 1.5, -428), 24),
        'top': (G(-118, 75, -426), G(-118, 0, -427), 24),
        'deck': (G(-82, 4.5, -421), G(-150, 2.5, -431), 22),
        'south': (G(-100, 4.6, -414), G(-150, 3, -418), 24),
        'under': (G(-120, 0.8, -400), G(-122, 1.2, -430), 20),
        'down': (G(-120, 14, -470), G(-120, 2, -430), 24),
    }
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

if __name__ == '__main__': main()
