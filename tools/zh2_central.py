"""The Zürich city map's tram stop at Central, modelled in Blender: writes src/c9_zurich2_central.js (ZH2_CTR).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    sh data/zurich/fetch.sh                                                (once: data/zurich/raw/bld/data.gpkg)
    /tmp/bpy/bin/python tools/zh2_central.py [--render DIR] [--views a,b] [--samples N] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_central.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) into DIR, on a patch of the terrain model; --blend FILE saves the scene.

Measured, from open data only (the user's photos and Google Earth were looked at for what is there, nothing measured):
- the six tram platforms, the traffic islands and the road surface round them: Stadt Zürich's official survey (amtliche
  Vermessung, Bodenbedeckung "Trottoir", "Verkehrsinsel" and "Strasse", data/zurich/av-route.json.gz), their outlines as
  surveyed (SURVEY_IDS; every island and the road within SQUARE), trimmed to keep CLEAR m off the route's centre line;
- the three canopies and the two shelters: Stadt Zürich's 3D model (LoD2, "Bauten - kombinierte Darstellung", objects
  of kind EO13, data/zurich/raw/bld/data.gpkg): their outlines and the heights of their roofs (MODEL_IDS);
- the ground: the terrain model (src/c9_zurich2_dem.js), split into triangles as the game splits it (terrainAt in
  c_world), so every platform stands on the street exactly as the game lays it.
Designed (no data says it): the canopies' build-up (a roof crowned a little over its spine, a white fascia, a pale soffit
with two light lines, a steel beam along the spine on a row of columns), the glass screens and poster boxes along the
spine with benches either side, the departure boards hung from the beam, ticket machines, bins, the stop signs; the
shelters' glass, posts and benches; the platforms' granite kerb and white line, the islands' keep-right posts.

Frame: the map's (x east, y up, z south, metres; tools/zurich2/frame.json). In Blender (x, -z, y), Z up.

ZH2_CTR = { o: [x, y, z] (m), pal: ['#rrggbb', ...],
  shells: [{ v: base64 Int16 x, y, z in cm from o, i: base64 Uint16 triangles, c: base64 Uint8 palette per triangle, cast: 0|1 }],
  kits: { name: { v: base64 Int16 x (along), y (up), z (across) in mm, i, c } }, cast: [kits that cast shadows],
  put: { name: base64 Int16 rows [x, y, z in cm from o, yaw in 1e-4 rad, sx * 100 (along), sy * 1000 (up)] },
  plat: [{ name, top, ring: [x, z, ...] in cm }] (the platforms and islands: the ground under a car rises top m over the
  street inside them), box: [[x, z, hx, hz, yaw, y0, y1] in cm and 1e-4 rad], circ: [[x, z, r, y0, y1] in cm] (colliders),
  roofs: [[x, z, ...] in cm] (the canopies' and shelters' outlines: OpenStreetMap's canopies there give way),
  pave: [[outer, hole, ...]] (rings [x, z, ...] in cm: the square's road surface, the survey's, clipped to SQUARE),
  seats, spots: [[x, y, z in cm, fx, fz in 1/1000]] (where people sit and stand, facing (fx, fz)) }
A kit's local x runs along its yaw (world x = x + lx·cos(yaw) + lz·sin(yaw), z = z - lx·sin(yaw) + lz·cos(yaw)), as the
ETH model's (zh2KitMeshes in c9_zurich2.js builds both).
"""
import sys, os, math, re, gzip, base64, struct, json, sqlite3

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_central.js'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
SURVEY = os.path.join(ROOT, 'data', 'zurich', 'av-route.json.gz')
GPKG = opt.get('gpkg', os.path.join(ROOT, 'data', 'zurich', 'raw', 'bld', 'data.gpkg'))

import bpy, bmesh
from mathutils import Vector, Matrix, geometry

# ---------------------------------------------------------------- what is built, from which objects
# the survey's objects (their "Bodenbedeckung" ids): the platforms, west to east and north, and the islands round them
SURVEY_IDS = {
    'river': 'A10z5ae3097024ea0038',    # between the two tracks by the river, the small shelter on it
    'west': 'A10z5ae308bf24ea0037',     # under the west canopy
    'east': 'A10z5ae3072224ea0036',     # under the east canopy
    'north': 'A10z5ae30a5724ea0039',    # under the north canopy
    'bridge': 'A10z5ae30ad524ea003a',   # towards the Bahnhofbrücke, the long shelter on it
    'outer': 'A10z43686ba700000000',    # the northernmost, along the Bahnhofbrücke's junction
}
# the square: its road surface (the survey's "Strasse", islands and platforms as its holes) is paved within this box (x0, z0,
# x1, z1; from the Limmat's bank to past Zähringerplatz, the Bahnhofbrücke's junction to the Bahnhofquai), and every traffic
# island (the survey's "Verkehrsinsel") wholly inside it is built (raised, with a kerb)
SQUARE = (-92, -458, 25, -340)
PAVE_KIND, ISLE_KIND = 'befestigt.Strasse_Weg.Strasse', 'befestigt.Verkehrsinsel'
# the 3D model's objects (EO13: roofs over open ground): the canopies on their platforms, and the two shelters
CANOPIES = {'west': 5690, 'east': 2703, 'north': 4362}
SHELTERS = {'river': 2467, 'bridge': 6520}

# ---- the palette (a colour per triangle) ----
PAL = ['#8e8d88',  # 0 platform top (asphalt, lighter than the street's)
       '#bdbab0',  # 1 granite kerb
       '#a29f96',  # 2 the kerb's face
       '#ecebe4',  # 3 white line
       '#d2d5d2',  # 4 canopy top (light grey: white clipped in the sun)
       '#e6e8e4',  # 5 fascia
       '#c3c7c9',  # 6 soffit
       '#fff3cf',  # 7 light line
       '#8f979b',  # 8 steel (columns, beam)
       '#7a3529',  # 9 frames, bench frames (rust red)
       '#7d98a3',  # 10 glass
       '#efe8d8',  # 11 poster (lit)
       '#cf4b36',  # 12 poster red
       '#2f6daf',  # 13 poster blue
       '#e7ae2c',  # 14 poster yellow
       '#a87648',  # 15 bench wood
       '#335f8f',  # 16 ticket machine (VBZ blue)
       '#15181b',  # 17 screens, display faces
       '#f2a127',  # 18 display text (amber)
       '#53575a',  # 19 bins, poles
       '#f4f4f0',  # 20 sign white
       '#2f8c43',  # 21 sign green
       '#1f4f9e',  # 22 sign blue
       '#7b7973',  # 23 island top (setts)
       '#3b3f42',  # 24 shelter steel (anthracite)
       '#cfd6d8']  # 25 shelter roof
(TOP, KERB, KFACE, WHITE, CTOP, FASCIA, SOFFIT, LIGHT, STEEL, RUST, GLASS, POSTER, PRED, PBLUE, PYEL, WOOD, VBZ, SCREEN, AMBER,
 BIN, SWHITE, SGREEN, SBLUE, ISLE, ANTH, SROOF) = range(26)

# ---- dimensions (m) ----
LIFT = 0.27       # platform top over the ground (the street's asphalt is laid 0.09 over it: an 18 cm kerb)
ILIFT = 0.21      # an island's top
KERB_W = 0.28     # the granite kerb along a platform's edge
LINE = (0.55, 0.12)  # the white line: its distance in from the edge, its width
FASCIA_H = 0.34   # the canopy's fascia (its roof's top is the model's)
CROWN = 0.12      # the roof rises this much over its spine
BEAM = (0.32, 0.38)  # the beam under the soffit: width, depth
COL_R = 0.13      # column radius
BAY = 7.0         # columns about this far apart along the spine
SCREEN_H = 2.25   # glass screens and poster boxes
HEAD = 2.9        # at least this under a canopy's soffit over its platform's highest point (the 3D model's canopies stand only
                  # 2.4-2.9 m over the terrain model's ground: under the north one's soffit 1.6 m were left)
HEAD_SH = 2.45    # and under a shelter's roof
GRID = 1.0        # inner points of a draped top
CLEAR = 2.0       # a platform or island keeps this far from the route's centre line (the east platform's tip reached over it)

# ---------------------------------------------------------------- the ground, as the game splits it
def read_dem(path):
    t = open(path, encoding='utf-8').read()
    num = lambda k: float(re.search(r'\b' + k + r': (-?[\d.]+)', t).group(1))
    cs, x0, z0, nx, nz = num('cs'), num('x0'), num('z0'), int(num('nx')), int(num('nz'))
    rows = base64.b64decode(re.search(r"rows: '([^']*)'", t).group(1)); data = base64.b64decode(re.search(r"data: '([^']*)'", t).group(1))
    route = json.loads(re.search(r'route: (\[\[.*?\]\])', t, re.S).group(1))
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
    def at(x, z):  # terrainAt (c_world): the cell cut along its diagonal
        fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        hA, hB, hC, hD = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i + 1], g[(j + 1) * nx + i]
        return hA + u * (hC - hD) + v * (hD - hA) if v > u else hA + u * (hB - hA) + v * (hC - hB)
    return dict(at=at, E0=num('E0'), N0=num('N0'), Y0=num('Y0'), route=route)

def read_survey(D):
    J = json.load(gzip.open(SURVEY, 'rt', encoding='utf-8'))
    dx, dz = J['E0'] - D['E0'], D['N0'] - J['N0']
    by, kinds = {}, []
    for e in J['av_bo_boflaeche_a']:
        rings = [clean([(arr[k] / 100 + dx, dz - arr[k + 1] / 100) for k in range(0, len(arr) - 1, 2)]) for arr in e if isinstance(arr, list)]
        by[e[1]] = rings[0]; kinds.append((e[0], e[1], rings))  # the outline, and every ring (outer first, then its holes)
    return by, kinds

def clip_box(r, box):
    """a ring clipped to an axis-aligned box (Sutherland-Hodgman, one side at a time)"""
    for f in (lambda p: p[0] - box[0], lambda p: box[2] - p[0], lambda p: p[1] - box[1], lambda p: box[3] - p[1]):
        out = []
        for i in range(len(r)):
            a, b = r[i - 1], r[i]; fa, fb = f(a), f(b)
            if (fa >= 0) != (fb >= 0): t = fa / (fa - fb); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            if fb >= 0: out.append(b)
        r = out
        if len(r) < 3: return None
    return r

def read_model(D, ids):
    db = sqlite3.connect('file:' + GPKG + '?mode=ro', uri=True); out = {}
    for rid in ids:
        (geom,) = db.execute('select geom from "geoz.kombi_lod1_2_heute_3d" where id = ?', (rid,)).fetchone()
        faces = parse(geom); ys = [p[2] - D['Y0'] for f in faces for r in f for p in r]; top = max(ys)
        ring = next(r for f in faces for r in f[:1] if all(abs(p[2] - D['Y0'] - top) < 0.02 for p in r))
        out[rid] = dict(ring=clean([(p[0] - D['E0'], D['N0'] - p[1]) for p in ring]), top=top, bottom=min(ys))
    return out

def parse(buf):  # a GeoPackage geometry: "GP" header, then WKB (MultiPolygon Z or Polygon Z)
    env = (buf[3] >> 1) & 7; o = [8 + [0, 32, 48, 48, 64][env]]
    def head():
        le = buf[o[0]] == 1; o[0] += 1; t = struct.unpack_from('<I' if le else '>I', buf, o[0])[0]; o[0] += 4; return le, t
    def poly(le):
        f = '<' if le else '>'; nr = struct.unpack_from(f + 'I', buf, o[0])[0]; o[0] += 4; rings = []
        for _ in range(nr):
            n = struct.unpack_from(f + 'I', buf, o[0])[0]; o[0] += 4
            rings.append([struct.unpack_from(f + 'ddd', buf, o[0] + 24 * k) for k in range(n)]); o[0] += 24 * n
        return rings
    le, t = head(); out = []
    if t % 1000 == 6:
        n = struct.unpack_from('<I' if le else '>I', buf, o[0])[0]; o[0] += 4
        for _ in range(n): l2, _t = head(); out.append(poly(l2))
    elif t % 1000 == 3: out.append(poly(le))
    return out

# ---------------------------------------------------------------- plane geometry (x, z)
def clean(r):
    """a ring without its closing point and without points closer than 2 cm to the one before, anticlockwise seen from above
    (from +y: in (x, z), with z south, that is clockwise in the numbers)"""
    out = []
    for p in r:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.02: out.append(p)
    while len(out) > 2 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 0.02: out.pop()
    return out if area(out) < 0 else out[::-1]

def area(r): return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2

def inside(x, z, r):
    c = False
    for i in range(len(r)):
        a, b = r[i], r[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c

def dist(x, z, r):
    m = 1e9
    for i in range(len(r)):
        a, b = r[i], r[(i + 1) % len(r)]; dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1e-9
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); m = min(m, math.hypot(x - a[0] - t * dx, z - a[1] - t * dz))
    return m

def route_line(route, box):
    """the route's centre line as the game draws it (pathCenterline in b_stage: a centripetal Catmull-Rom spline through the
    terrain model's route points, 40 steps a segment), only its segments near box (x0, z0, x1, z1)"""
    n = len(route); pt = lambda i: route[max(0, min(n - 1, i))]; out = []
    near = lambda q: box[0] - 30 < q[0] < box[2] + 30 and box[1] - 30 < q[1] < box[3] + 30
    for s in range(n - 1):
        p0, p1, p2, p3 = pt(s - 1), pt(s), pt(s + 1), pt(s + 2)
        if not (near(p1) or near(p2)): continue
        tj = lambda a, b: math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5 or 1e-3
        t0 = 0; t1 = t0 + tj(p0, p1); t2 = t1 + tj(p1, p2); t3 = t2 + tj(p2, p3); seg = []
        for k in range(41):
            t = t1 + (t2 - t1) * k / 40; q = []
            for c in range(2):
                A1 = (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c]
                A2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c]
                A3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c]
                B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
                B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
                q.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
            seg.append(tuple(q))
        out.append(seg)
    return out

def line_dist(x, z, lines):
    m = 1e9
    for L in lines:
        for a, b in zip(L, L[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2))
            m = min(m, math.hypot(x - a[0] - t * dx, z - a[1] - t * dz))
    return m

def trim(ring, lines, clear):
    """the ring less what lies within clear of the route's centre line: its edges cut every 0.2 m, the points too near dropped and
    the crossings found by halving; None when nothing is left, the ring itself when nothing was near"""
    f = lambda p: line_dist(p[0], p[1], lines) - clear
    if min(f(p) for p in resample(ring, 0.5)) >= 0: return ring
    q = resample(ring, 0.2); out = []
    for i in range(len(q)):
        a, b = q[i], q[(i + 1) % len(q)]; fa, fb = f(a), f(b)
        if fa >= 0: out.append(a)
        if (fa >= 0) != (fb >= 0):
            lo, hi = (a, b) if fa < 0 else (b, a)
            for _ in range(20):
                m = ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2)
                if f(m) < 0: lo = m
                else: hi = m
            out.append(hi)
    out = clean(out)
    k = 0  # the cut points back out where they lie on a straight edge (within 1 cm)
    while k < len(out) and len(out) > 3:
        a, b, c = out[k - 1], out[k], out[(k + 1) % len(out)]; L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1e-9
        if abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L < 0.01 and L < 3: out.pop(k)
        else: k += 1
    return out if len(out) > 2 and abs(area(out)) > 0.5 else None

def resample(r, step, closed=True):
    out = []; n = len(r)
    for i in range(n if closed else n - 1):
        a, b = r[i], r[(i + 1) % n]; L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, math.ceil(L / step))
        for q in range(k): out.append((a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k))
    if not closed: out.append(r[-1])
    return out

def inward(r, k):
    """the unit normal into the ring at its point k (the ring anticlockwise seen from above)"""
    a, b, c = r[k - 1], r[k], r[(k + 1) % len(r)]
    n = [0.0, 0.0]
    for p, q in ((a, b), (b, c)):
        dx, dz = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dz) or 1
        n[0] += dz / L; n[1] -= dx / L  # a normal to the edges either side (which side is inside: tested below)
    L = math.hypot(*n) or 1; n = (n[0] / L, n[1] / L)
    return n if inside(b[0] + n[0] * 0.05, b[1] + n[1] * 0.05, r) else (-n[0], -n[1])

def spine(r, N=80):
    """a long, narrow ring's middle line: its two tips (the points furthest apart), each side from tip to tip at the same
    share of its length, the middle between them; returned as points (x, z, half width, s)"""
    n = len(r); best = (0, 0, 0)
    for i in range(n):
        for j in range(i + 1, n):
            d = math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1])
            if d > best[0]: best = (d, i, j)
    _, i, j = best
    side1 = [r[(i + k) % n] for k in range((j - i) % n + 1)]; side2 = [r[(i - k) % n] for k in range((i - j) % n + 1)]
    def at(side, t):
        L = [0.0]
        for a, b in zip(side, side[1:]): L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        s = t * L[-1]
        for k in range(len(side) - 1):
            if L[k + 1] >= s:
                u = (s - L[k]) / ((L[k + 1] - L[k]) or 1); a, b = side[k], side[k + 1]; return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
        return side[-1]
    out = []; s = 0.0
    for k in range(N + 1):
        p, q = at(side1, k / N), at(side2, k / N); m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
        if out: s += math.hypot(m[0] - out[-1][0], m[1] - out[-1][1])
        out.append((m[0], m[1], dist(m[0], m[1], r), s))
    return out

def along(sp, s):
    """the spine's point at s metres: (x, z, unit direction (ux, uz), half width)"""
    for a, b in zip(sp, sp[1:]):
        if b[3] >= s:
            u = (s - a[3]) / ((b[3] - a[3]) or 1); L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
            return a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, ((b[0] - a[0]) / L, (b[1] - a[1]) / L), a[2] + (b[2] - a[2]) * u
    a, b = sp[-2], sp[-1]; L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return b[0], b[1], ((b[0] - a[0]) / L, (b[1] - a[1]) / L), b[2]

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
    def __init__(s): s.bm = bmesh.new()
    def face(s, pts, m, want=None, out=None):
        if out is not None:
            c = [sum(p[k] for p in pts) / len(pts) for k in range(3)]; want = [c[k] - out[k] for k in range(3)]
        if want is not None:
            n = newell(pts)
            if n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0: pts = pts[::-1]
        f = s.bm.faces.new([s.bm.verts.new(B(p)) for p in pts]); f.material_index = m; return f
    def boxp(s, c8, m, top=None):
        """a box from its 8 corners: bottom 4 then top 4, each anticlockwise"""
        ctr = [sum(p[k] for p in c8) / 8 for k in range(3)]
        for q in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            s.face([c8[k] for k in q], top if (top is not None and q == (4, 5, 6, 7)) else m, out=ctr)
    def box(s, x, z, ux, uz, a0, a1, b0, b1, y0, y1, m, top=None):
        """a box in a frame at (x, z): a0..a1 along (ux, uz), b0..b1 across (-uz, ux), y0..y1 up"""
        P = lambda a, b, y: (x + ux * a - uz * b, y, z + uz * a + ux * b)
        s.boxp([P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1)], m, top)
    def cyl(s, x, z, r, y0, y1, m, n=10, caps=True):
        ring = [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for k in range(n):
            a, b = ring[k], ring[(k + 1) % n]; s.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], m, out=(x, (y0 + y1) / 2, z))
        if caps:
            s.face([(p[0], y1, p[1]) for p in ring], m, want=(0, 1, 0)); s.face([(p[0], y0, p[1]) for p in ring], m, want=(0, -1, 0))
    def done(s):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=0.0004); return s.bm

def drape(M, ring, yf, colour, extra=(), down=False):
    """a ring's inside as triangles over interior points (a GRID lattice, at least 0.45 m from its edge, and extra points),
    each corner at yf(x, z), each triangle coloured by colour(x, z) at its middle; facing up, or down (a soffit)"""
    x0, x1 = min(p[0] for p in ring), max(p[0] for p in ring); z0, z1 = min(p[1] for p in ring), max(p[1] for p in ring)
    pts = list(ring) + [p for p in extra if inside(p[0], p[1], ring) and dist(p[0], p[1], ring) > 0.08]
    gx = math.floor(x0 / GRID) * GRID
    while gx <= x1:
        gz = math.floor(z0 / GRID) * GRID
        while gz <= z1:
            if inside(gx, gz, ring) and dist(gx, gz, ring) > 0.45 and all(math.hypot(gx - p[0], gz - p[1]) > 0.3 for p in extra): pts.append((gx, gz))
            gz += GRID
        gx += GRID
    r = geometry.delaunay_2d_cdt([Vector((p[0], -p[1])) for p in pts], [], [list(range(len(ring)))], 1, 1e-5)
    V = [(v.x, -v.y) for v in r[0]]
    for t in r[2]:
        cx, cz = sum(V[k][0] for k in t) / 3, sum(V[k][1] for k in t) / 3
        if not inside(cx, cz, ring): continue
        M.face([(V[k][0], yf(*V[k]), V[k][1]) for k in t], colour(cx, cz), want=(0, -1 if down else 1, 0))

def skirt(M, ring, ytop, ybot, m):
    """the side of a raised ring, outward, from ybot(x, z) to ytop(x, z)"""
    n = len(ring)
    for k in range(n):
        a, b = ring[k], ring[(k + 1) % n]; cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; nk = inward(ring, k)
        M.face([(a[0], ybot(*a), a[1]), (b[0], ybot(*b), b[1]), (b[0], ytop(*b), b[1]), (a[0], ytop(*a), a[1])], m, out=(cx + nk[0], (ytop(*a) + ybot(*a)) / 2, cz + nk[1]))

def offset_points(ring, d):
    """points d metres in from a ring's edge, where that is d from every other edge too (not at a tip)"""
    out = []
    for k in range(len(ring)):
        n = inward(ring, k); p = (ring[k][0] + n[0] * d, ring[k][1] + n[1] * d)
        if inside(*p, ring) and dist(*p, ring) > d - 0.04: out.append(p)
    return out

def band(M, ring, d, w, yf, m):
    """a line of width w painted d metres in from the edge, as quads just over the top (dropped at the tips)"""
    n = len(ring); pts = []
    for k in range(n):
        nk = inward(ring, k); a = (ring[k][0] + nk[0] * (d - w / 2), ring[k][1] + nk[1] * (d - w / 2)); b = (ring[k][0] + nk[0] * (d + w / 2), ring[k][1] + nk[1] * (d + w / 2))
        ok = inside(*b, ring) and dist(*b, ring) > d + w / 2 - 0.05 and dist(*a, ring) > d - w / 2 - 0.05
        pts.append((a, b, ok))
    for k in range(n):
        a, b = pts[k], pts[(k + 1) % n]
        if not (a[2] and b[2]): continue
        if math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) > 1.2: continue
        q = [a[0], b[0], b[1], a[1]]; M.face([(p[0], yf(*p) + 0.012, p[1]) for p in q], m, want=(0, 1, 0))

# ---------------------------------------------------------------- kits (local frame: x along, y up, z across; Blender (x, -z, y))
KITS, PUT, KIT_CAST = {}, {}, set()
SEATS, SPOTS = [], []  # where people sit (a bench's two places) and stand (along a platform, facing its edge): x, y, z, facing

def kit(name, cast=False):
    def deco(f):
        M = Mesh(); f(M); KITS[name] = M.done(); PUT[name] = []
        if cast: KIT_CAST.add(name)
        return f
    return deco

def seats(x, y, z, u, sd):
    """a bench's two places (it stands along u, its back to the spine, facing out on side sd)"""
    f = (-u[1] * sd, u[0] * sd)
    for a in (-0.45, 0.45): SEATS.append((x + u[0] * a + f[0] * 0.16, y, z + u[1] * a + f[1] * 0.16, f))

def stand_spots(plats, roofs, at, lift):
    """places to stand along every platform, every 2.6 m either side of its spine, between the furniture down its middle and
    the white line, facing the edge (the tracks); none within 0.9 m of a kit or inside a shelter"""
    near = [(q[0], q[2]) for k, v in PUT.items() if k not in ('light', 'column', 'colfoot', 'screen', 'poster') for q in v]
    for ring in plats:
        sp = spine(ring); L = sp[-1][3]; s = 1.6
        while s < L - 1.6:
            x, z, u, hw = along(sp, s); s += 2.6
            if hw < 2.2: continue
            l = 1.3 + (hw - 2.2) * 0.5
            for sd in (-1, 1):
                px, pz = x - u[1] * l * sd, z + u[0] * l * sd
                if any(math.hypot(px - a, pz - b) < 0.9 for a, b in near) or any(inside(px, pz, r) and dist(px, pz, r) < 6 for r in roofs[3:]): continue
                if not inside(px, pz, ring) or dist(px, pz, ring) < LINE[0] + 0.3: continue
                SPOTS.append((px, at(px, pz) + lift, pz, (-u[1] * sd, u[0] * sd)))

def put(name, x, y, z, ux, uz, sx=1.0, sy=1.0):
    """a kit at (x, y, z), its local x along (ux, uz)"""
    PUT[name].append((x, y, z, math.atan2(-uz, ux), sx, sy))

@kit('column', cast=True)
def _(M):  # a round steel column 1 m tall (stretched to its height), a plinth ring at its foot
    M.cyl(0, 0, COL_R, 0.0, 1.0, STEEL, n=12)

@kit('colfoot')
def _(M):
    M.cyl(0, 0, COL_R + 0.07, 0.0, 0.08, STEEL, n=12); M.cyl(0, 0, COL_R + 0.03, 0.08, 0.14, STEEL, n=12, caps=False)

@kit('screen', cast=True)
def _(M):  # a glass screen 1 m along (stretched): a rust-red frame round a pane, raised on two feet
    M.box(0, 0, 1, 0, -0.5, 0.5, -0.04, 0.04, 0.12, 0.18, RUST)
    M.box(0, 0, 1, 0, -0.5, 0.5, -0.04, 0.04, SCREEN_H - 0.07, SCREEN_H, RUST)
    for a in (-0.5, 0.45): M.box(0, 0, 1, 0, a, a + 0.05, -0.045, 0.045, 0.0, SCREEN_H, RUST)
    M.box(0, 0, 1, 0, -0.45, 0.45, -0.012, 0.012, 0.18, SCREEN_H - 0.07, GLASS)

@kit('poster', cast=True)
def _(M):  # a lit poster box, two-sided, 1.3 m along: a rust-red case, the posters set in its faces
    M.box(0, 0, 1, 0, -0.65, 0.65, -0.16, 0.16, 0.0, SCREEN_H, RUST)
    for sd in (-1, 1):
        z = sd * 0.165
        M.face([(-0.56, 0.45, z), (0.56, 0.45, z), (0.56, 2.05, z), (-0.56, 2.05, z)], POSTER, want=(0, 0, sd))
        M.face([(-0.46, 1.25, z * 1.03), (0.46, 1.25, z * 1.03), (0.46, 1.95, z * 1.03), (-0.46, 1.95, z * 1.03)], PRED if sd > 0 else PBLUE, want=(0, 0, sd))
        M.face([(-0.46, 0.55, z * 1.03), (0.1, 0.55, z * 1.03), (0.1, 1.1, z * 1.03), (-0.46, 1.1, z * 1.03)], PYEL, want=(0, 0, sd))

@kit('bench', cast=True)
def _(M):  # a bench 1.8 m along, its seat facing +z: rust-red frames, wooden slats, a back
    for a in (-0.75, 0.75):
        M.box(0, 0, 1, 0, a - 0.03, a + 0.03, -0.05, 0.4, 0.0, 0.42, RUST)
        M.box(0, 0, 1, 0, a - 0.03, a + 0.03, -0.08, -0.02, 0.42, 0.85, RUST)
    for k in range(4): M.box(0, 0, 1, 0, -0.9, 0.9, 0.02 + k * 0.095, 0.1 + k * 0.095, 0.42, 0.46, WOOD)
    for k in range(3): M.box(0, 0, 1, 0, -0.9, 0.9, -0.07, -0.03, 0.52 + k * 0.11, 0.6 + k * 0.11, WOOD)

@kit('ticket', cast=True)
def _(M):  # a ticket machine, its face to +z: VBZ blue, a screen and a slot panel
    M.box(0, 0, 1, 0, -0.33, 0.33, -0.22, 0.22, 0.0, 1.72, VBZ)
    M.box(0, 0, 1, 0, -0.36, 0.36, -0.25, 0.25, 1.72, 1.8, ANTH)
    M.face([(-0.22, 1.12, 0.225), (0.22, 1.12, 0.225), (0.22, 1.5, 0.225), (-0.22, 1.5, 0.225)], SCREEN, want=(0, 0, 1))
    M.face([(-0.22, 0.72, 0.225), (0.22, 0.72, 0.225), (0.22, 1.02, 0.225), (-0.22, 1.02, 0.225)], ANTH, want=(0, 0, 1))
    M.face([(-0.28, 1.58, 0.225), (0.28, 1.58, 0.225), (0.28, 1.66, 0.225), (-0.28, 1.66, 0.225)], SWHITE, want=(0, 0, 1))

@kit('display', cast=True)
def _(M):  # a departure board 1.8 m along, two-sided, hung 0.55 m under its top (the beam) on two rods
    M.box(0, 0, 1, 0, -0.9, 0.9, -0.09, 0.09, -0.95, -0.55, ANTH)
    for a in (-0.6, 0.6): M.box(0, 0, 1, 0, a - 0.02, a + 0.02, -0.02, 0.02, -0.55, 0.0, ANTH)
    for sd in (-1, 1):
        z = sd * 0.092
        M.face([(-0.84, -0.91, z), (0.84, -0.91, z), (0.84, -0.59, z), (-0.84, -0.59, z)], SCREEN, want=(0, 0, sd))
        for k in range(3): M.face([(-0.78, -0.86 + k * 0.095, z * 1.02), (0.5 - 0.25 * (k % 2), -0.86 + k * 0.095, z * 1.02), (0.5 - 0.25 * (k % 2), -0.82 + k * 0.095, z * 1.02), (-0.78, -0.82 + k * 0.095, z * 1.02)], AMBER, want=(0, 0, sd))

@kit('bin')
def _(M):  # a bin on a post
    M.cyl(0, 0, 0.04, 0.0, 0.45, BIN, n=6); M.cyl(0, 0, 0.2, 0.45, 1.0, BIN, n=10)

@kit('stop', cast=True)
def _(M):  # the stop's sign: a pole, the round green H on a white plate, the stop's name in blue under it
    M.cyl(0, 0, 0.045, 0.0, 3.0, BIN, n=8)
    M.box(0, 0, 1, 0, -0.32, 0.32, 0.05, 0.08, 2.35, 2.95, SWHITE)
    disc = [(0.26 * math.cos(2 * math.pi * k / 12), 2.65 + 0.26 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
    for sd, zz in ((1, 0.083), (-1, 0.047)): M.face([(u, v, zz) for u, v in disc], SGREEN, want=(0, 0, sd))
    M.box(0, 0, 1, 0, -0.42, 0.42, 0.05, 0.08, 2.0, 2.3, SBLUE)

@kit('isle', cast=True)
def _(M):  # a keep-right post on a traffic island: white, the blue disc at its top
    M.box(0, 0, 1, 0, -0.09, 0.09, -0.09, 0.09, 0.0, 1.0, SWHITE)
    disc = [(0.22 * math.cos(2 * math.pi * k / 12), 1.2 + 0.22 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
    for sd, zz in ((1, 0.1), (-1, -0.1)): M.face([(u, v, zz) for u, v in disc], SBLUE, want=(0, 0, sd))
    M.box(0, 0, 1, 0, -0.03, 0.03, -0.09, 0.09, 1.0, 1.42, SWHITE)

@kit('light')
def _(M):  # a light line 1 m along (stretched), 0.12 wide, facing down
    M.face([(-0.5, 0, -0.06), (0.5, 0, -0.06), (0.5, 0, 0.06), (-0.5, 0, 0.06)], LIGHT, want=(0, -1, 0))


# ---------------------------------------------------------------- the build
BOX, CIRC = [], []

def collider_box(x, z, ux, uz, hx, hz, y0, y1):  # hx along (ux, uz), hz across
    BOX.append((x, z, hz, hx, math.atan2(ux, uz), y0, y1))  # the game's addBox: hx across, hz along its yaw

def platform(M, ring, at, lift, top_col, edge_col, line=True):
    """a raised platform on the ground: its top (a granite kerb round it), its face down to the ground, its white line"""
    r = resample(ring, 0.5); yt = lambda x, z: at(x, z) + lift
    inner = offset_points(r, KERB_W)
    drape(M, r, yt, lambda x, z: edge_col if dist(x, z, ring) < KERB_W - 0.02 else top_col, extra=inner)
    skirt(M, r, yt, lambda x, z: at(x, z) - 0.08, KFACE)
    if line: band(M, r, LINE[0], LINE[1], yt, WHITE)

def canopy(M, name, C, at, lift):
    """a canopy over its platform: roof, fascia, soffit, beam and light lines, on columns along its spine; returns the spine
    and the columns' places"""
    ring = resample(C['ring'], 0.45); top = C['top']; soff = top - FASCIA_H
    sp = spine(C['ring']); hmax = max(p[2] for p in sp)  # (top: raised in main where it is too low, HEAD)
    crown = lambda x, z: top + CROWN * min(1.0, dist(x, z, ring) / max(0.5, hmax))
    mid = [(p[0], p[1]) for p in sp[2:-2]]
    drape(M, ring, crown, lambda x, z: CTOP, extra=mid)
    drape(M, ring, lambda x, z: soff, lambda x, z: SOFFIT, extra=mid, down=True)
    skirt(M, ring, lambda x, z: top + 0.02, lambda x, z: soff, FASCIA)
    # the columns: where the canopy is at least 1.1 m to either side of its spine, BAY apart, evenly
    L = sp[-1][3]; ok = [p[3] for p in sp if p[2] >= 1.1]; s0, s1 = min(ok) + 1.2, max(ok) - 1.2
    n = max(2, round((s1 - s0) / BAY) + 1); cols = [s0 + (s1 - s0) * k / (n - 1) for k in range(n)]
    yb = soff - BEAM[1]
    # the beam from the first column to the last, a little past each
    seg = [s for s in [cols[0] - 0.8 + k * 0.5 for k in range(int((cols[-1] - cols[0] + 1.6) / 0.5) + 1)]]
    for a, b in zip(seg, seg[1:]):
        xa, za, ua, _ = along(sp, a); xb, zb, ub, _ = along(sp, b)
        w = BEAM[0] / 2; P = lambda x, z, u, sd, y: (x - u[1] * w * sd, y, z + u[0] * w * sd)
        M.boxp([P(xa, za, ua, -1, yb), P(xb, zb, ub, -1, yb), P(xb, zb, ub, 1, yb), P(xa, za, ua, 1, yb), P(xa, za, ua, -1, soff), P(xb, zb, ub, -1, soff), P(xb, zb, ub, 1, soff), P(xa, za, ua, 1, soff)], STEEL)
    for s in cols:
        x, z, u, hw = along(sp, s); y0 = at(x, z) + lift
        put('column', x, y0, z, u[0], u[1], 1.0, yb - y0 + 0.02); put('colfoot', x, y0, z, u[0], u[1])
        CIRC.append((x, z, COL_R + 0.04, y0 - 0.5, soff))
    # two light lines under the soffit, either side of the beam, where the roof is wide enough
    for sd in (-1, 1):
        s = cols[0] - 1.0
        while s < cols[-1] + 1.0:
            x, z, u, hw = along(sp, s + 0.5)
            if hw > 1.0: put('light', x - u[1] * 0.75 * sd, soff - 0.012, z + u[0] * 0.75 * sd, u[0], u[1], 1.0)
            s += 1.0
    return sp, cols, yb

def spine_dress(sp, cols, yb, at, lift, name):
    """along a canopy's spine, between its columns: glass screens with a poster box in their middle, a bench either side,
    a ticket machine in the end bays, a bin by every other column, the departure boards in the middle bay"""
    mid_bay = (len(cols) - 2) // 2
    for k, (a, b) in enumerate(zip(cols, cols[1:])):
        L = b - a; s0, s1 = a + 0.22 * L, b - 0.22 * L; n = max(1, round((s1 - s0) / 1.25)); m = (s1 - s0) / n
        for q in range(n):
            s = s0 + (q + 0.5) * m; x, z, u, hw = along(sp, s); y0 = at(x, z) + lift; sy = min(1.0, (yb - 0.06 - y0) / SCREEN_H)  # under the beam
            if q == n // 2: put('poster', x, y0, z, u[0], u[1], 1.0, sy); collider_box(x, z, u[0], u[1], 0.65, 0.17, y0 - 0.5, y0 + SCREEN_H)
            else: put('screen', x, y0, z, u[0], u[1], m, sy); collider_box(x, z, u[0], u[1], m / 2, 0.06, y0 - 0.5, y0 + SCREEN_H)
        for sd in (-1, 1):  # benches: against the screens, facing out, where the platform is wide enough
            for s in (s0 + 1.1, s1 - 1.1):
                if s1 - s0 < 2.4: continue
                x, z, u, hw = along(sp, s)
                if hw < 1.9: continue
                bx, bz = x - u[1] * 0.42 * sd, z + u[0] * 0.42 * sd; y0 = at(bx, bz) + lift
                put('bench', bx, y0, bz, u[0] * sd, u[1] * sd); seats(bx, y0, bz, u, sd); collider_box(bx + -u[1] * 0.2 * sd, bz + u[0] * 0.2 * sd, u[0], u[1], 0.9, 0.3, y0 - 0.5, y0 + 0.9)
        if k in (0, len(cols) - 2):  # a ticket machine in each end bay, beside the first column in from the tip
            s = a + 0.9 if k == 0 else b - 0.9; sd = 1 if k == 0 else -1
            x, z, u, hw = along(sp, s)
            if hw > 1.4:
                tx, tz = x - u[1] * 0.65 * sd, z + u[0] * 0.65 * sd; y0 = at(tx, tz) + lift
                put('ticket', tx, y0, tz, u[0] * sd, u[1] * sd); collider_box(tx, tz, u[0], u[1], 0.36, 0.25, y0 - 0.5, y0 + 1.8)
        if k == mid_bay:
            x, z, u, hw = along(sp, (a + b) / 2)
            DISPLAYS.append((name, x, z, u))
    for k, s in enumerate(cols):
        if k % 2: continue
        x, z, u, hw = along(sp, s); sd = 1 if (k // 2) % 2 else -1
        bx, bz = x - u[1] * 0.5 * sd + u[0] * 0.6, z + u[0] * 0.5 * sd + u[1] * 0.6; y0 = at(bx, bz) + lift
        put('bin', bx, y0, bz, u[0], u[1]); CIRC.append((bx, bz, 0.22, y0 - 0.5, y0 + 1.0))

DISPLAYS = []

def shelter(M, C, at, lift):
    """a glass shelter on its outline (the 3D model's roof): anthracite posts at its corners and along its long sides, a
    glass roof in an anthracite frame, a glass wall down its middle with a bench either side"""
    r = C['ring']; top = C['top']
    # its long axis: the longest side
    k = max(range(len(r)), key=lambda i: math.hypot(r[(i + 1) % len(r)][0] - r[i][0], r[(i + 1) % len(r)][1] - r[i][1]))
    a, b = r[k], r[(k + 1) % len(r)]; L = math.hypot(b[0] - a[0], b[1] - a[1]); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    cx, cz = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
    W = max(abs((p[0] - cx) * -u[1] + (p[1] - cz) * u[0]) for p in r) * 2; y0 = min(at(p[0], p[1]) for p in r) + lift
    M.box(cx, cz, u[0], u[1], -L / 2, L / 2, -W / 2, W / 2, top - 0.16, top, ANTH, top=SROOF)
    for aa in [-L / 2 + 0.1 + (L - 0.2) * q / max(1, round(L / 2.2)) for q in range(round(L / 2.2) + 1)]:
        for bb in (-W / 2 + 0.08, W / 2 - 0.08):
            px, pz = cx + u[0] * aa - u[1] * bb, cz + u[1] * aa + u[0] * bb
            M.box(px, pz, u[0], u[1], -0.04, 0.04, -0.04, 0.04, y0 - 0.05, top - 0.16, ANTH); CIRC.append((px, pz, 0.08, y0 - 0.5, top))
    M.box(cx, cz, u[0], u[1], -L / 2 + 0.3, L / 2 - 0.3, -0.04, 0.04, y0 + 0.12, y0 + 0.18, ANTH)
    M.box(cx, cz, u[0], u[1], -L / 2 + 0.3, L / 2 - 0.3, -0.04, 0.04, y0 + 2.2, y0 + 2.26, ANTH)
    M.box(cx, cz, u[0], u[1], -L / 2 + 0.3, L / 2 - 0.3, -0.012, 0.012, y0 + 0.18, y0 + 2.2, GLASS)
    collider_box(cx, cz, u[0], u[1], L / 2 - 0.3, 0.06, y0 - 0.5, y0 + 2.3)
    if W > 1.4:
        for sd in (-1, 1):
            for aa in ([0.0] if L < 4.5 else [-L / 4, L / 4]):
                bx, bz = cx + u[0] * aa - u[1] * 0.35 * sd, cz + u[1] * aa + u[0] * 0.35 * sd
                put('bench', bx, y0, bz, u[0] * sd, u[1] * sd); seats(bx, y0, bz, u, sd)

def main():
    D = read_dem(DEM); at = D['at']; sv, kinds = read_survey(D)
    mdl = read_model(D, list(CANOPIES.values()) + list(SHELTERS.values()))
    for rid, head in [(r, HEAD + FASCIA_H) for r in CANOPIES.values()] + [(r, HEAD_SH) for r in SHELTERS.values()]:
        C = mdl[rid]; g = max(at(x, z) for x, z in resample(C['ring'], 1.0)) + LIFT
        if C['top'] < g + head: print('  raised %d by %.2f m' % (rid, g + head - C['top'])); C['top'] = g + head
    route = D['route']
    def route_dist(x, z):
        m = 1e9
        for a, b in zip(route, route[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2))
            m = min(m, math.hypot(x - a[0] - t * dx, z - a[1] - t * dz))
        return m
    inbox = lambda r: all(SQUARE[0] < x < SQUARE[2] and SQUARE[1] < z < SQUARE[3] for x, z in r)
    plats = {k: sv[v] for k, v in SURVEY_IDS.items()}; isles = [rs[0] for kd, i, rs in kinds if kd == ISLE_KIND and inbox(rs[0])]
    pave = []  # the road surface in the box, its holes (the islands and platforms) kept
    for kd, i, rs in kinds:
        if kd != PAVE_KIND: continue
        q = [clip_box(r, SQUARE) for r in rs]
        if q[0] and abs(area(q[0])) > 1: pave.append([clean(q[0])] + [clean(h) for h in q[1:] if h and abs(area(h)) > 0.2])
    print('  pave: %d polygons, %.0f m2; islands: %d' % (len(pave), sum(abs(area(p[0])) - sum(abs(area(h)) for h in p[1:]) for p in pave), len(isles)))
    # none of them on the route's own line (the survey's east platform reaches over it at its tip, where the trace cuts the corner)
    xs = [p[0] for r in list(plats.values()) + isles for p in r]; zs = [p[1] for r in list(plats.values()) + isles for p in r]
    lines = route_line(route, (min(xs), min(zs), max(xs), max(zs)))
    for k in list(plats):
        r = trim(plats[k], lines, CLEAR)
        if r is not plats[k]: print('  trimmed', k, '%.1f -> %.1f m2' % (abs(area(plats[k])), abs(area(r or [(0, 0)] * 3))))
        if r: plats[k] = r
        else: del plats[k]
    isles = [r for r in (trim(r, lines, CLEAR) for r in isles) if r]
    ground = Mesh(); roofs = Mesh()
    out_plat = []
    for name, ring in plats.items():
        platform(ground, ring, at, LIFT, TOP, KERB); out_plat.append((name, LIFT, ring))
    for ring in isles:
        if abs(area(ring)) < 0.5: continue  # a sliver (the survey's islands along a kerb)
        platform(ground, ring, at, ILIFT, ISLE, KERB, line=False); out_plat.append(('isle', ILIFT, ring))
        cx, cz = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
        if abs(area(ring)) > 3 and route_dist(cx, cz) > 6 and inside(cx, cz, ring) and dist(cx, cz, ring) > 0.35:
            y0 = at(cx, cz) + ILIFT; put('isle', cx, y0, cz, 1, 0); CIRC.append((cx, cz, 0.15, y0 - 0.5, y0 + 1.5))
    roof_out = []
    for name, rid in CANOPIES.items():
        sp, cols, yb = canopy(roofs, name, mdl[rid], at, LIFT); roof_out.append(mdl[rid]['ring'])
        spine_dress(sp, cols, yb, at, LIFT, name)
        y = mdl[rid]['top'] - FASCIA_H - BEAM[1]
        for nm, x, z, u in [d for d in DISPLAYS if d[0] == name]: put('display', x, y, z, u[0], u[1])
    for name, rid in SHELTERS.items():
        shelter(roofs, mdl[rid], at, LIFT); roof_out.append(mdl[rid]['ring'])
    # the stop signs: one on every platform, 3 m in from its tip nearest the start of the route's pass (west first), where it is wide enough
    for name, ring in plats.items():
        sp = spine(ring)
        for s in [p[3] for p in sp if p[2] >= 0.9][:1]:
            x, z, u, hw = along(sp, s + 1.5); y0 = at(x, z) + LIFT
            put('stop', x, y0, z, u[0], u[1]); CIRC.append((x, z, 0.1, y0 - 0.5, y0 + 3))
        # the platforms without a canopy: a bin and a ticket machine at their widest
        if name not in CANOPIES:
            w = max(sp, key=lambda p: p[2])
            x, z, u, hw = along(sp, w[3] + (4.5 if name in SHELTERS else 0.0))
            if hw > 1.1:
                y0 = at(x, z) + LIFT; put('ticket', x, y0, z, -u[1], u[0]); collider_box(x, z, -u[1], u[0], 0.36, 0.25, y0 - 0.5, y0 + 1.8)
                bx, bz = x + u[0] * 1.2, z + u[1] * 1.2; put('bin', bx, at(bx, bz) + LIFT, bz, u[0], u[1]); CIRC.append((bx, bz, 0.22, y0 - 0.5, y0 + 1.0))
    stand_spots(list(plats.values()), [resample(r, 0.5) for r in roof_out], at, LIFT)
    print('  people: %d seats, %d places to stand' % (len(SEATS), len(SPOTS)))
    export([(ground.done(), 0), (roofs.done(), 1)], out_plat, roof_out, pave)
    if opt.get('render') or opt.get('blend'):
        sc = scene([ground.bm, roofs.bm], at)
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
        for p in t:
            k = (p, fk)
            if k not in key: key[k] = len(V); V.append(p)
            I.append(key[k])
        C.append(fk[0])
    return V, I, C

O = None
def export(shells, plats, roofs, pave):
    global O
    xs = [p[0] for _, _, r in plats for p in r]; zs = [p[1] for _, _, r in plats for p in r]
    O = (round((min(xs) + max(xs)) / 2), 0, round((min(zs) + max(zs)) / 2)); o = O
    b64 = lambda b: base64.b64encode(b).decode()
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': sorted(KIT_CAST), 'put': {}}
    ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767
        out['shells'].append({'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C)), 'cast': cast})
        ntri += len(C); print('  shell%s %6d tris' % (' (casts)' if cast else '', len(C)))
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
    cm = lambda v: int(round(v * 100))
    out['plat'] = [{'name': n, 'top': t, 'ring': [cm(c) for p in r for c in p]} for n, t, r in plats]
    out['roofs'] = [[cm(c) for p in r for c in p] for r in roofs]
    out['pave'] = [[[cm(c) for p in r for c in p] for r in poly] for poly in pave]
    out['seats'], out['spots'] = ([[cm(x), cm(y), cm(z), int(round(f[0] * 1000)), int(round(f[1] * 1000))] for x, y, z, f in L] for L in (SEATS, SPOTS))
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in BOX]
    out['circ'] = [[cm(x), cm(z), cm(r), cm(y0), cm(y1)] for x, z, r, y0, y1 in CIRC]
    print('triangles', ntri, 'colliders', len(BOX), '+', len(CIRC))
    head = ('// The Zürich city map\'s tram stop at Central, generated by tools/zh2_central.py in Blender from Stadt Zürich\'s official\n'
            '// survey (the platforms\' and islands\' outlines), its 3D model (the canopies\' and shelters\' outlines and heights) and the\n'
            '// terrain model. Do not edit by hand. Format: see the tool\'s header. Data © Stadt Zürich (Open Government Data), © swisstopo.\n')
    js = head + 'const ZH2_CTR = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, at):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    for hx in PAL + ['#5b5d60']:
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,); bs.inputs['Roughness'].default_value = 0.15 if hx == PAL[GLASS] else 0.8
        if hx in (PAL[LIGHT], PAL[AMBER]): bs.inputs['Emission Color'].default_value = lin + (1,); bs.inputs['Emission Strength'].default_value = 3.0
        mats.append(m)
    def obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
    for k, bm in enumerate(shells): obj('shell%d' % k, bm.copy())
    # the street round it: the terrain model's ground, as the game splits it
    g = bmesh.new(); xs = range(int(O[0]) - 60, int(O[0]) + 62, 2); zs = range(int(O[2]) - 60, int(O[2]) + 62, 2); V = {}
    for x in xs:
        for z in zs:
            y = at(x, z)
            if y == y: V[(x, z)] = g.verts.new(B((x, y + 0.09, z)))
    for x in xs:
        for z in zs:
            q = [(x, z), (x + 2, z), (x + 2, z + 2), (x, z + 2)]
            if all(p in V for p in q):
                f = g.faces.new([V[p] for p in q[::-1]]); f.material_index = len(PAL)
    obj('street', g)
    kitc = bpy.data.collections.new('kits'); sc.collection.children.link(kitc)
    K = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))   # kit mesh (Blender) -> game local
    G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game -> Blender
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        for i, (x, y, z, yaw, sx, sy) in enumerate(PUT[name]):
            ob = bpy.data.objects.new('%s.%d' % (name, i), me)
            ob.matrix_world = G2B @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Diagonal((sx, sy, 1, 1)) @ K
            kitc.objects.link(ob)
    return sc

def render(sc, out):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.03; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(40), 0, math.radians(200))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 24)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000; sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True)
    G = lambda x, y, z: (x, -z, y)
    views = {  # eye and target in the map's frame, lens
        'top': (G(-40, 70, -380), G(-40, 0, -402), 32),
        'south': (G(-30, 22, -335), G(-42, 2, -400), 35),
        'under': (G(-44, 3.4, -373), G(-47, 3, -392), 22),
        'north': (G(-35, 12, -445), G(-30, 3, -420), 30),
    }
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

if __name__ == '__main__': main()
