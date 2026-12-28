"""The Zürich city map's buildings, modelled in Blender: writes src/c9_zurich2_city.js (ZH2_CITY).

    sh data/zurich/fetch.sh                                   (the 3D model, the terrain, the surface model: data/zurich/README.md)
    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely pillow numpy   (once: Blender 5.3 as a module)
    /tmp/bpy/bin/python tools/zh2_city.py [--measure] [--list] [--only id,id] [--cache FILE] [--blend FILE] [--out FILE]

--measure measures the roofs again (the orthophoto, the surface model) and writes tools/zurich2/roofs.json; without it that
file is read, and only a roof it doesn't hold is measured. --list prints the buildings and the look each gets. --only builds
those buildings alone. --blend FILE saves the scene.

Which buildings: every one of Stadt Zürich's 3D model ("Bauten - Kombinierte Darstellung heute", LoD2;
data/zurich/bld-route.gpkg.gz) along the map: FIRST (0-570 m and 860-1040 m of the old route, the ones whose footprints and
colliders src/c9_zurich2_bld.js holds, tools/zh2_buildings.js) and RANGES (the rest of the old route, with its loop over the
Lindenhof; their footprints go into this file). The driven line (tools/zurich2/line.json, a point every 8 m) says how much
detail a building gets: everything within NEAR m of it is modelled in full, the rest (seen from the replay's cameras) lightly.

What each is made of:
  - the shell: the model's walls and roofs (coplanar pieces merged), the foot SINK m under the terrain;
  - the roofs' materials, measured: for each roof plane the median colour of SWISSIMAGE 10 cm (2025 and 2022, without its
    shadows) says what it is (roof_mat): clay tiles in their real brown, beige or red, slate, copper, standing-seam metal,
    gravel, bitumen or sedum; a few are named by hand (LOOK, FACES);
  - the roofs' edges: every edge of every roof plane is classed by what lies beyond it (edge_class: eave, verge, ridge or
    hip, valley, kink, a wall rising from it, a flat roof's rim), and each class has a profile (PROF) which the game runs
    along the edge: an overhang with its gutter, a ridge's cap tiles, a parapet with its coping and the gravel strip inside
    it, lead flashing. Only the class per edge is written, so a whole roofscape costs a byte an edge;
  - what stands on the roofs, where the surface model shows it (swissSURFACE3D less the 3D model's own roofs, bumps()):
    chimneys on the tiles, lift heads and air handling on the flat roofs; roof windows, vents, solar panels, roof terraces
    with railings, plants, tables and parasols, by rule;
  - the dormers of the model get windows in their fronts and metal cheeks;
  - the facades (STYLE, one per kind of house): floors fitted between the ground and the eaves, bays along the wall, windows
    with panes, surrounds, sills, hoods and shutters, balconies, shop fronts with awnings, rusticated ground floors, string
    courses, corner stones, cornices; modern fronts with window bands, fins and slabs.
The looks (LOOK: style, colours) were picked by eye from photos and Google Earth views; nothing was measured from those.
Data © Stadt Zürich (Open Government Data), © swisstopo, © OpenStreetMap contributors (ODbL).

Frame: the map's (x = E - 2683500, z = 1247500 - N, y = H - 406 m); in Blender (x, -z, y), Z up. A kit is modelled in
its own frame: X along the wall, Z up, -Y out of the wall, origin on the wall at the bottom middle (as zh2_eth.py).

ZH2_CITY = {
  pal: [['#rrggbb', cell], ...]: the colours, each with the cell of the game's detail atlas (ZH2DT in src/c9_zurich2.js),
  prof: [[d0, h0, d1, h1, colour, ...], ...]: the edge profiles (cm): strips between two points of the edge's section, d into
        the face from its edge (negative: outwards), h straight up; colour -1: the face's own,
  flat: [the kits that lie on the walls: they cast no shadow],
  kits: { <name>: { v: base64 Int16 x, y, z in mm (x along, y up, z out), i: base64 Uint16 triangles, c: base64 Uint8 palette
          entry per triangle (254, 255: the placement's own two), fit: [x, y, w, h] mm: the pane its fitted cells fill } },
  ch: [ { o: [x, y, z] (m), the shells of the buildings whose middle is in this chunk, as polygons: p: their points (cm
          from o), each as x, y, z less the point before; f: per face its point count, then per point 0 for the next point
          of p, else how far back from that one it is; c: a palette entry per face; e: per face 0, or one number per edge (the
          profile + 1, 0 none; an edge runs from its point to the next); b: per building its number of faces, its flat roofs'
          direction (1/100 rad), its foot and top (dm from o), its shade (1/100);
          put: { <kit>: rows of nine [x, y, z cm from o, yaw 1e-4 rad, sx, sy, sz 1/1000 (stretch along, up, out),
                 shear 1/1000 (up per metre inwards: a roof's slope), colours (A + 4096 B)] },
          run: { <kit>: the same rows, then step cm and n: n placements step apart along the wall }, each row less the one before,
          own: the id of the one building in it when it is modelled by a tool of its own (OWN: the game leaves it out then) } ],
  foot: base64 Int16 per building of RANGES [x0, z0 (m), base dm, top dm (y in the map's frame), n, n points x, z (dm)],
  cut: the openings through them }
Built by zh2CityModel (src/c9_zurich2.js).
"""
import sys, os, math, re, gzip, base64, struct, json, collections, sqlite3, random, time, pickle, types

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
GPKG = opt.get('gpkg', os.path.join(ROOT, 'data', 'zurich', 'raw', 'bld', 'data.gpkg'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
OSM = os.path.join(ROOT, 'src', 'c9_zurich2_osm.js')
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_city.js'))
LINE = os.path.join(HERE, 'zurich2', 'line.json')
ROOFS = os.path.join(HERE, 'zurich2', 'roofs.json')

OLD = [(0, 570), (860, 1040)]           # tools/zh2_buildings.js's ranges: footprints and colliders in src/c9_zurich2_bld.js
# this file's; a third value is ROAD there: west of the Limmat (the Bahnhofquai, the Lindenhof, Bahnhofstrasse) the old
# town's streets are 5-6 m wide and its houses stand at their edges, so only a building within a metre of the line goes
RANGES = [(570, 860), (1040, 2228), (2228, 3672, 1.0)]
# buildings the route drives into, kept though it runs through their footprints: openings cut out of their shells by a
# boolean difference in Blender (by the 3D model's id): along the line from a to b (the map's frame), hw m either side,
# from under the ground to h m over the ground at a and b (arch: the top a half circle of radius hw); a building with an
# opening is a chunk of its own, which the game fades while the car is inside it (zh2CityModel, W.decks)
CUTS = {
    6501: [dict(name='Lindenhofstrasse, the passage under the Amtshaus', a=(-252.0, -245.5), b=(-254.8, -224.0), hw=6.2, h=5.2)],
    3234: [dict(name='the Hauptbahnhof\'s main entrance, through the Südtrakt into the Haupthalle', a=(-320.0, -468.7), b=(-304.6, -515.3), hw=6.0, h=13.5, arch=True),
           # the Haupthalle hollowed out, 3 m inside its walls (it runs across the way in, 44-86 m behind the entrance)
           dict(name='the Haupthalle', a=(-305.0, -515.3), b=(-293.6, -549.8), hw=57.0, h=17.2)],
}
# buildings modelled by a tool of their own, which the game builds in their place: a chunk of its own each (own: its id),
# which the game leaves out when that model is in (its footprint stays, colliders and all)
OWN = {7803: 'the Polybahn\'s Talstation at Central (tools/zh2_talstation.py, src/c9_zurich2_talstation.js)'}
# drawn by hand in the game, so not modelled here (its footprint and colliders stay): the Polybahn's upper station (zh2PuHouse)
HAND = {5335}
REACH, ROAD = 80, 3                     # as tools/zh2_buildings.js
SKIP = ('EO12', 'EO25', 'EO08', 'EO02')
ETH = 3169989
HB = 140889                             # the Hauptbahnhof (one building in the model, the Südtrakt and the Haupthalle with it): sandstone
SINK = 0.6                              # the foot this far under the terrain
CH = 64                                 # chunks (m): each a mesh in the game, so the frusta skip what they don't see
NEAR = 62                               # a building within this of the driven line is modelled in full
FULL = 48                               # a wall whose middle is within this of it gets the full window kits; further, the plain ones
STREET = 3.0                            # a wall whose point 2.5 m out is within this of a street's edge (OSM) has shops or a door on it

import numpy as np
from shapely.geometry import Polygon, Point, box as sbox
from shapely.ops import unary_union
if not opt.get('list'):
    import bpy, bmesh
    from mathutils import Vector, Matrix, geometry as mgeo
E0g = N0g = 0.0

# ---------------------------------------------------------------- the terrain and route
def read_dem(path):
    t = open(path, encoding='utf-8').read()
    num = lambda k: float(re.search(r'\b' + k + r': (-?[\d.]+)', t).group(1))
    cs, x0, z0, nx, nz = num('cs'), num('x0'), num('z0'), int(num('nx')), int(num('nz'))
    E0, N0, Y0 = num('E0'), num('N0'), num('Y0')
    rows = base64.b64decode(re.search(r"rows: '([^']*)'", t).group(1)); data = base64.b64decode(re.search(r"data: '([^']*)'", t).group(1))
    route = json.loads(re.search(r'route: (\[\[.*?\]\])', t, re.S).group(1))
    # the route's old loop over the Lindenhof (loop: the route until 2026-12-12, tools/zh2_terrain.js) spliced back in where
    # it left and rejoined the route: the buildings are chosen and dressed along the old route, as they were (RANGES are its
    # metres), and the loop's stay as scenery
    lm = re.search(r'loop: \{ s0: [\d.]+, s1: [\d.]+, route: (\[\[.*?\]\])', t, re.S)
    if lm:
        lp = json.loads(lm.group(1)); k0 = [q[:2] for q in route].index(lp[0][:2]); k1 = [q[:2] for q in route].index(lp[-1][:2])
        route = route[:k0] + lp + route[k1 + 1:]
    g = [float('nan')] * (nx * nz); p = 0; have = set()
    r16 = lambda u, o: struct.unpack_from('<h', u, o)[0]
    for q in range(0, len(rows), 6):
        j, i0, n = struct.unpack_from('<HHH', rows, q)
        v = r16(data, p); p += 2; g[j * nx + i0] = v / 100; have.add(j * nx + i0)
        for k in range(1, n):
            b = data[p]; p += 1
            if b == 128: v += r16(data, p); p += 2
            else: v += b - 256 if b > 127 else b
            g[j * nx + i0 + k] = v / 100; have.add(j * nx + i0 + k)
    def at(x, z):  # the map's frame, bilinear
        u, w = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(u)), int(math.floor(w)); fu, fw = u - i, w - j
        if i < 0 or j < 0 or i + 1 >= nx or j + 1 >= nz: return float('nan')
        a, b, c, d = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i], g[(j + 1) * nx + i + 1]
        return (a * (1 - fu) + b * fu) * (1 - fw) + (c * (1 - fu) + d * fu) * fw
    def on(x, z):
        i, j = round((x - x0) / cs), round((z - z0) / cs)
        return 0 <= i < nx and 0 <= j < nz and (j * nx + i) in have
    return dict(at=at, on=on, E0=E0, N0=N0, Y0=Y0, route=route)

class Route:
    def __init__(self, R):
        self.segs = []; s = 0
        for a, b in zip(R, R[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1]); self.segs.append((a, b, s, L)); s += L
        self.length = s
    def dist(self, x, z, s0=0, s1=1e9):
        m = 1e9
        for a, b, s, L in self.segs:
            if s + L < s0 or s > s1 or L == 0: continue
            dx, dz = b[0] - a[0], b[1] - a[1]
            t = ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L)
            t = max((s0 - s) / L, min((s1 - s) / L, max(0, min(1, t))))
            m = min(m, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t))
        return m
    def along(self, x, z):
        best = (1e9, 0)
        for a, b, s, L in self.segs:
            if L == 0: continue
            dx, dz = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L)))
            d = math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
            if d < best[0]: best = (d, s + t * L)
        return best[1]

# ---------------------------------------------------------------- the 3D model (GeoPackage: "GP" header, then WKB)
def parse(buf):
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

def newell(ring):
    nx = ny = nz = 0.0
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1])
    return nx, ny, nz

def pip(x, z, poly):
    ins = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: ins = not ins
    return ins

def prep_of(D):
    E0, N0, Y0 = D['E0'], D['N0'], D['Y0']
    def prep(b):
        if 'faces' in b: return b
        poly = [[list(r) for r in f] for f in b['raw']]; allp = [p for f in poly for r in f for p in r]
        c = allp[0]; vol = 0.0
        for f in poly:
            for ring in f:
                for i in range(1, len(ring) - 1):
                    a = [ring[0][k] - c[k] for k in range(3)]; bb = [ring[i][k] - c[k] for k in range(3)]; d = [ring[i + 1][k] - c[k] for k in range(3)]
                    vol += (a[0] * (bb[1] * d[2] - bb[2] * d[1]) - a[1] * (bb[0] * d[2] - bb[2] * d[0]) + a[2] * (bb[0] * d[1] - bb[1] * d[0])) / 6
        if vol < 0:
            for f in poly:
                for ring in f: ring.reverse()
        foot, footA, keep = None, 0, []
        for f in poly:
            n = newell(f[0]); L = math.hypot(*n) or 1
            if n[2] / L < -0.9:
                A = abs(n[2]) / 2
                if A > footA: footA, foot = A, f[0]
                continue
            keep.append(f)
        G = lambda p: (p[0] - E0, p[2] - Y0, N0 - p[1])
        b['faces'] = [[[G(p) for p in ring] for ring in f] for f in keep]
        b['foot'] = [(p[0] - E0, N0 - p[1]) for p in (foot or [p for f in keep for p in f[0]])]
        b['base'] = b['hb'] - Y0
        b['top'] = max(p[1] for f in b['faces'] for r in f for p in r) if b['faces'] else b['base']
        return b
    return prep

def read_buildings(D, route):
    """every building as tools/zh2_buildings.js reads it, in the map's frame: faces (rings of (x, y, z)), footprint
    ((x, z) points), base, top; and which ones each run of ranges takes (OLD, then OLD + RANGES)"""
    E0, N0, Y0 = D['E0'], D['N0'], D['Y0']
    pts = [(a[0] + (b[0] - a[0]) * t / 20, a[1] + (b[1] - a[1]) * t / 20) for a, b, s, L in route.segs for t in range(20)]
    grid = {(int(x // 100) + i, int(z // 100) + j) for x, z in pts for i in range(-4, 5) for j in range(-4, 5)}
    db = sqlite3.connect('file:' + GPKG + '?mode=ro', uri=True)
    B = {}
    for rid, egid, art, hb, geom in db.execute('select id, egid, art, h_boden, geom from "geoz.kombi_lod1_2_heute_3d" order by id'):
        if (geom[3] >> 1) & 7:  # its envelope: far from the route, not read
            e = struct.unpack_from('<4d' if geom[3] & 1 else '>4d', geom, 8)
            if (int(((e[0] + e[1]) / 2 - E0) // 100), int((N0 - (e[2] + e[3]) / 2) // 100)) not in grid: continue
        poly = [[ring[:-1] for ring in f] for f in parse(geom)]
        poly = [f for f in poly if len(f[0]) >= 3]
        if not poly: continue
        p0 = poly[0][0][0]
        if (int((p0[0] - E0) // 100), int((N0 - p0[1]) // 100)) not in grid: continue
        B[rid] = dict(id=rid, egid=egid, art=art, hb=hb, raw=poly)
    prep = prep_of(D)
    walk = []
    for a, bb, s, L in route.segs:
        t = 0
        while t <= L: walk.append((a[0] + (bb[0] - a[0]) * t / L, a[1] + (bb[1] - a[1]) * t / L)); t += 1
    def take(ranges):
        taken, order = set(), []
        for r in ranges:
            s0, s1 = r[:2]; clear = r[2] if len(r) > 2 else ROAD
            for rid, b in B.items():
                if rid in taken or b['art'] in SKIP: continue
                is_eth = b['egid'] == ETH and b['art'] == 'BB07'
                p0 = b['raw'][0][0][0]
                if not is_eth and route.dist(p0[0] - E0, N0 - p0[1], s0, s1) > REACH + 200: continue
                if not is_eth:
                    game = {(p[0] - E0, N0 - p[1]) for f in b['raw'] for r2 in f for p in r2}
                    if min(route.dist(x, z, s0, s1) for x, z in game) > REACH: continue
                    if not any(D['on'](x, z) for x, z in game): continue
                prep(b)
                if not b['faces']: continue
                ft = b['foot']; road = min(route.dist(x, z) for x, z in ft); xs = [q[0] for q in ft]; zs = [q[1] for q in ft]
                x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
                if any(x0 <= x <= x1 and z0 <= z <= z1 and pip(x, z, ft) for x, z in walk): road = 0
                if road < clear and not is_eth and rid not in CUTS: continue
                taken.add(rid); order.append(rid)
        return order
    first = take(OLD); old = set(first)
    keep = lambda r: not (B[r]['egid'] == ETH and B[r]['art'] == 'BB07')
    new = [r for r in take(OLD + RANGES) if r not in old and keep(r)]
    return B, [r for r in first if keep(r)], new, prep

# ---------------------------------------------------------------- OpenStreetMap: names, kinds, streets
def read_osm(path):
    t = open(path, encoding='utf-8').read()
    def arr(key):
        i = t.index('\n' + key + ':[') + len(key) + 2; depth = 0
        for j in range(i, len(t)):
            if t[j] == '[': depth += 1
            elif t[j] == ']':
                depth -= 1
                if depth == 0: return json.loads(t[i:j + 1])
    bld = []
    for b in arr('bld'):
        o = b[3]; pts = [(o[k] / 10, o[k + 1] / 10) for k in range(0, len(o) - 1, 2)]
        bld.append(dict(h=b[0], kind=b[1], roof=b[2], o=pts, name=b[-1] if isinstance(b[-1], str) else ''))
    roads = []
    for r in arr('roads'):
        k = r[0].split(':')[0]
        if k in ('r', 'p', 's', 'f'):
            o = r[2]; roads.append((k, r[1] / 10, [(o[j] / 10, o[j + 1] / 10) for j in range(0, len(o) - 1, 2)]))
    return bld, roads

def osm_at(foot, bld):
    """the OpenStreetMap building most of a footprint's points (on a 3 m grid) lie in: its name and kind"""
    xs = [p[0] for p in foot]; zs = [p[1] for p in foot]; cnt = collections.Counter()
    x = min(xs) + 1.5
    while x < max(xs):
        z = min(zs) + 1.5
        while z < max(zs):
            if pip(x, z, foot):
                for k, b in enumerate(bld):
                    if pip(x, z, b['o']): cnt[k] += 1; break
            z += 3
        x += 3
    if not cnt:
        cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
        for k, b in enumerate(bld):
            if pip(cx, cz, b['o']): return b
        return None
    return bld[cnt.most_common(1)[0][0]]

def street_dist(x, z, roads):
    m = 1e9
    for k, w, pts in roads:
        for a, b in zip(pts, pts[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1
            t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2))
            m = min(m, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - (w / 2 if k != 'f' else 0))
    return m

# ---------------------------------------------------------------- the palette: a colour and the detail atlas's cell for it
PAL = []; PALI = {}
def pal(hx, cell='plain'):
    k = (hx.lower(), cell)
    if k not in PALI:
        PALI[k] = len(PAL); PAL.append([k[0], cell]); assert len(PAL) < 4096
    return PALI[k]
A_, B_ = 254, 255   # kit colours a placement gives: its row's colour bytes
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
hexc = lambda c: '#%02x%02x%02x' % tuple(max(0, min(255, int(round(v)))) for v in c)
def shade(h, k): return hexc([v * k for v in rgb(h)])
def mix(a, b, t): return hexc([x + (y - x) * t for x, y in zip(rgb(a), rgb(b))])

# ---------------------------------------------------------------- the roofs' materials
# the colours a measured roof is drawn in (the nearest of its kind): clay tiles from old beige-brown to new red, slate...
TILE = ['#8f7a62', '#9c8468', '#a98e6e', '#84695a', '#8e6a55', '#9a6f56', '#a87858', '#b0683f', '#b85f40', '#a4553f', '#8c4c3c', '#74584c', '#6a5148', '#7c6656', '#94735c']
SLATE = ['#4c4f55', '#5a5c61', '#686a6e', '#5b544f', '#6b625b', '#7a7672', '#474341']
METAL = ['#8d969c', '#a3acb1', '#b9c0c3', '#7a858d', '#cdd2d2']
GRAVEL = ['#8b8880', '#9a968d', '#a8a49a', '#b7b2a6', '#7c7a75', '#a39684', '#b09a80', '#c6c2b8']
SEDUM = ['#7f8048', '#8a7a48', '#96824c', '#7a6a42', '#8c6a44', '#6f7a42', '#a08a5c']
COPPER = ['#6fa08a', '#7fae98', '#5f8f7c', '#8fb8a4']
MATS = {'tile': (TILE, 'biber'), 'pan': (TILE, 'pan'), 'slate': (SLATE, 'slate'), 'seam': (METAL, 'seam'), 'copper': (COPPER, 'seam'),
        'gravel': (GRAVEL, 'gravel'), 'sedum': (SEDUM, 'sedum'), 'bitu': (GRAVEL + METAL, 'bitu'), 'glass': (['#8fb0ba'], 'glassr'),
        'dark': (['#3a3d42'], 'bitu'), 'lawn': (['#6f9a46'], 'sedum'), 'conc': (GRAVEL, 'conc'), 'deck': (['#a98560', '#927256', '#b39a7c'], 'deck'), 'paver': (['#b9b2a4', '#a8a296', '#c6bfb0'], 'paver')}

def tone(c, kind):
    """a measured colour (hazy, flat light) as the game draws it: the haze's blue taken out, its saturation and contrast up"""
    r, g, b = [v / 255 for v in c]; m = (r + g + b) / 3
    if kind in ('tile', 'pan'): k, bias = 1.75, (0.022, 0.0, -0.03)
    elif kind in ('sedum', 'lawn'): k, bias = 1.9, (0.01, 0.01, -0.035)
    elif kind == 'copper': k, bias = 1.6, (0, 0.02, 0)
    else: k, bias = 1.25, (0.006, 0.0, -0.012)
    m2 = 0.5 + (m - 0.5) * 1.12
    return [max(0.0, min(1.0, m2 + (v - m) * k + d)) * 255 for v, d in zip((r, g, b), bias)]

def drawn(m, h):
    """a roof's measured colour as the game draws it. Tiles: a third of the way to fired clay (under the game's sun the photo's
    beige looked like cardboard); sheet metal darker (it came out white)"""
    return m, mix(h, '#b4522f', 0.34) if m in ('tile', 'pan') else shade(h, 0.84) if m == 'seam' else h

def nearest(c, cols):
    def d(h):
        q = rgb(h); dl = (sum(c) - sum(q)) / 3; dw = ((c[0] - c[2]) - (q[0] - q[2])); dg = ((2 * c[1] - c[0] - c[2]) - (2 * q[1] - q[0] - q[2])) / 2
        return dl * dl * 0.7 + dw * dw + dg * dg
    return min(cols, key=d)

def roof_mat(c, flat):
    """(material, colour) of a roof plane from its measured colour (r, g, b)"""
    r, g, b = c; l = (r + g + b) / 3; warm = r - b
    if not flat:
        if g - r > 9 and l > 85: k = 'copper'
        elif warm >= 17: k = 'tile'
        elif l > 146: k = 'seam'
        elif warm >= 11 and l < 125: k = 'tile'
        else: k = 'slate'
    else:
        if warm >= 25 and l < 124: k = 'sedum'
        elif g - r > 8 and g - b > 8: k = 'sedum'
        elif l > 176: k = 'bitu'
        else: k = 'gravel'
    return k, nearest(tone(c, k), MATS[k][0])

_oc = None
def measure(poly, years=(2025, 2022)):
    """the median colour of the orthophoto inside a polygon (shapely, the map's frame), its shadows and glints left out: the
    mean of the years that show it well (a roof in a taller one's shadow in one year counts half)"""
    global _oc
    if _oc is None: sys.path.insert(0, HERE); import zh2_ortho as _z; _oc = _z
    from PIL import Image, ImageDraw
    x0, z0, x1, z1 = poly.bounds; x0, z0, x1, z1 = math.floor(x0), math.floor(z0), math.ceil(x1), math.ceil(z1); out = []
    for y in years:
        a = _oc.game_window(x0, z0, x1, z1, y); m = Image.new('L', (a.shape[1], a.shape[0])); d = ImageDraw.Draw(m)
        for p in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
            d.polygon([((x - x0) * 10, (z - z0) * 10) for x, z in p.exterior.coords], fill=255)
            for h in p.interiors: d.polygon([((x - x0) * 10, (z - z0) * 10) for x, z in h.coords], fill=0)
        px = a[np.asarray(m) > 0].astype(float)
        if len(px) < 40: continue
        l = px.mean(1); lo, hi = np.percentile(l, [45, 90]); q = np.median(px[(l >= lo) & (l <= hi)], 0); out.append((q, 1.0 if q.mean() > 88 else 0.15))
    if not out: return None
    w = sum(k for _, k in out); return [int(round(sum(q[i] * k for q, k in out) / w)) for i in range(3)]

ROOF = {}      # tools/zurich2/roofs.json: 'c': { 'id:x:z': [r, g, b] }, 'b': { id: [[x, z, w, l, yaw, h, y], ...] }
def roof_colour(rid, tag, poly):
    k = '%d:%s' % (rid, tag); C = ROOF.setdefault('c', {})
    if k not in C: C[k] = measure(poly); ROOF['new'] = True
    return C[k]

# ---- what stands on the roofs: swissSURFACE3D (0.5 m) over the 3D model's own roofs
_ds = {}
def dsm(x0, z0, x1, z1):
    """the surface's height in the map's frame over a box: rows from z0 (north), 0.5 m cells"""
    from PIL import Image
    d = os.path.join(ROOT, 'data', 'zurich', 'raw', 'dsm'); E0, N0 = E0g, N0g
    out = np.full((int(round((z1 - z0) * 2)), int(round((x1 - x0) * 2))), np.nan, np.float32)
    for e in range(int((E0 + x0) // 1000), int((E0 + x1 - 1e-6) // 1000) + 1):
        for n in range(int((N0 - z1) // 1000), int((N0 - z0 - 1e-6) // 1000) + 1):
            if (e, n) not in _ds:
                f = [x for x in os.listdir(d) if '_%d-%d_' % (e, n) in x and x.endswith('.tif')]
                _ds[(e, n)] = np.asarray(Image.open(os.path.join(d, sorted(f)[-1])), np.float32) if f else None
            t = _ds[(e, n)]
            if t is None: continue
            c0, c1 = max(0, int(round((E0 + x0 - e * 1000) * 2))), min(2000, int(round((E0 + x1 - e * 1000) * 2)))
            r0, r1 = max(0, int(round((n * 1000 + 1000 - (N0 - z0)) * 2))), min(2000, int(round((n * 1000 + 1000 - (N0 - z1)) * 2)))
            if c1 <= c0 or r1 <= r0: continue
            ox, oy = int(round((e * 1000 + c0 / 2 - E0 - x0) * 2)), int(round(((N0 - z0) - (n * 1000 + 1000 - r0 / 2)) * 2))
            out[oy: oy + r1 - r0, ox: ox + c1 - c0] = t[r0:r1, c0:c1] - Y0g
    return out

def bumps(b, height):
    """what the surface model shows over the building's own roofs: [x, z, w, l, yaw, h over the roof, the roof's y] each"""
    k = str(b['id']); C = ROOF.setdefault('b', {})
    if k in C: return C[k]
    xs = [p[0] for p in b['foot']]; zs = [p[1] for p in b['foot']]; x0, z0, x1, z1 = math.floor(min(xs)), math.floor(min(zs)), math.ceil(max(xs)), math.ceil(max(zs))
    S = dsm(x0, z0, x1, z1); inner = Polygon(b['foot']).buffer(0).buffer(-0.7); H = np.full(S.shape, np.nan)
    for j in range(S.shape[0]):
        for i in range(S.shape[1]):
            x, z = x0 + (i + 0.5) / 2, z0 + (j + 0.5) / 2
            if inner.is_empty or not inner.contains(Point(x, z)): continue
            hs = [height(x + dx, z + dz) for dx in (-0.35, 0.35) for dz in (-0.35, 0.35)]; hs = [h for h in hs if h is not None]
            if hs: H[j, i] = max(hs)
    D = S - H; on = np.nan_to_num(D, nan=0) > 0.75; seen = np.zeros(on.shape, bool); out = []
    for j, i in zip(*np.nonzero(on)):
        if seen[j, i]: continue
        st = [(j, i)]; seen[j, i] = True; cells = []
        while st:
            a, c = st.pop(); cells.append((a, c))
            for da, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p, q = a + da, c + dc
                if 0 <= p < on.shape[0] and 0 <= q < on.shape[1] and on[p, q] and not seen[p, q]: seen[p, q] = True; st.append((p, q))
        h = float(np.median([D[c] for c in cells])); A = len(cells) / 4
        if h > 9 or A > 400: continue
        g = unary_union([sbox(x0 + c / 2, z0 + a / 2, x0 + c / 2 + 0.5, z0 + a / 2 + 0.5) for a, c in cells]); r = g.minimum_rotated_rectangle
        if r.geom_type != 'Polygon': continue
        q = list(r.exterior.coords); e0 = (q[1][0] - q[0][0], q[1][1] - q[0][1]); e1 = (q[2][0] - q[1][0], q[2][1] - q[1][1]); w, l = math.hypot(*e0), math.hypot(*e1)
        if A < 0.45 * w * l: continue # ragged: a tree, a railing
        yaw = math.atan2(-e0[1], e0[0]); cx, cz = r.centroid.x, r.centroid.y
        out.append([round(cx, 2), round(cz, 2), round(w, 1), round(l, 1), round(yaw, 3), round(h, 2), round(float(np.median([H[c] for c in cells])), 2)])
    C[k] = out; ROOF['new'] = True
    return out

# ---------------------------------------------------------------- the looks
# the kinds of house. win: the window kits (ground floor, first floor, the others, far walls), bay (m), gf and fh: the ground
# floor's and the floors' height (fitted: the floors share what lies between the ground and the eaves), sill over the floor;
# wall and base: the detail cells of the walls and of the ground floor's band; band: string courses (1: over the ground
# floor, 2: every floor); quoin: corner stones; top: the eaves' board; balc: the chance of a column of balconies on a street
STYLE = {
    'old':    dict(win=('wo', 'wo', 'wo', 'wl'), bay=2.35, gf=3.2, fh=2.85, sill=0.85, wall='plaster', base=None, band=0, balc=0.0),
    'villa':  dict(win=('wo', 'wb', 'wo', 'wl'), bay=2.9, gf=3.6, fh=3.3, sill=0.9, wall='plaster', base='rustic', band=1, quoin=True, balc=0.25),
    'jug':    dict(win=('wr', 'wbp', 'wb', 'wl'), bay=2.55, gf=4.1, fh=3.35, sill=0.8, wall='plaster', base='rustic', band=1, quoin=True, balc=0.75, corn=True),
    'stone':  dict(win=('wr', 'wbp', 'wb', 'wl'), bay=3.0, gf=4.3, fh=3.9, sill=0.95, wall='ashlar', base='rustic', band=2, quoin=True, balc=0.0, corn=True),
    'post':   dict(win=('wp', 'wp', 'wp', 'wl'), bay=2.5, gf=3.6, fh=3.2, sill=0.9, wall='plaster', base=None, band=0, balc=0.0),
    'grid':   dict(win=('pm', 'pm', 'pm', 'pm'), bay=1.9, gf=4.0, fh=3.4, sill=0.55, wall='conc', base=None, band=0, fins=True, balc=0.0),
    'band':   dict(win=('pm', 'pm', 'pm', 'pm'), bay=1.5, gf=4.0, fh=3.5, sill=0.95, wall='conc', base=None, band=0, balc=0.0),
    'punch':  dict(win=('pq', 'pq', 'pq', 'pq'), bay=3.0, gf=3.8, fh=3.4, sill=0.8, wall='conc', base=None, band=0, balc=0.0),
    'brick':  dict(win=('wn', 'wn', 'wn', 'wn'), bay=1.75, gf=3.9, fh=3.5, sill=0.7, wall='brick', base=None, band=0, balc=0.0),
    'glass':  dict(win=('pm', 'pm', 'pm', 'pm'), bay=1.5, gf=3.6, fh=3.6, sill=0.15, wall='metal', base=None, band=0, balc=0.0),
    'slat':   dict(win=('pm', 'pm', 'pm', 'pm'), bay=1.5, gf=3.6, fh=3.4, sill=0.9, wall='slat', base=None, band=0, balc=0.0),
    'church': dict(win=('wc', 'wc', 'wc', 'wc'), bay=4.6, gf=0.0, fh=99, sill=2.4, wall='plaster', base=None, band=0, quoin=True, balc=0.0),
    'shed':   dict(win=('wo', 'wo', 'wo', 'wl'), bay=3.6, gf=3.0, fh=3.0, sill=1.0, wall='plaster', base=None, band=0, balc=0.0),
    'plain':  dict(win=(None,) * 4, bay=3.0, gf=3.0, fh=3.0, sill=0.9, wall='plaster', base=None, band=0, balc=0.0),
}
PLASTER = ['#f1ead9', '#ebe0c8', '#e6d5b0', '#f3efe6', '#e9d2c0', '#dcb9a0', '#d7dccb', '#d3dcdd', '#efe3bc', '#dccdb0',
           '#cfc7b8', '#f6f3ec', '#dfc294', '#cf9f82', '#c6cfbd', '#e8d7c6', '#eee2cc', '#e4d2ae', '#f0ece2', '#d9c0b4']
STONES = ['#d9cdb2', '#cfc3a8', '#d6ccb8', '#cabd9f', '#ddd3bd']
MODERN = ['#dedcd6', '#cdcbc4', '#ebe9e3', '#bdbab3', '#d8d2c6', '#f0eee9']
TRIMS = ['#f4f0e6', '#ddd1b8', '#d2c2a2', '#c3bcae', '#ebe3d3']
SHUT = ['#4a6e52', '#3b5a46', '#66805a', '#705240', '#8e9390', '#7e463a', '#4b6679', '#5b6b62', '#a7aaa4']
AWN = ['#a8433a', '#3d5f86', '#4f7a55', '#d9c08a', '#7a5277', '#c97a3e', '#e6dfcf']

# by hand, by the 3D model's id (the names in the comments): st the style, w the walls, t the trim, sh the shutters (0 none),
# gfc the ground floor, r the pitched roofs, f the flat ones (material, colour), d the dormers, sol: solar panels on the flat
# roofs (their share), and what else dress() knows
LOOK = {
    # the start: the GLC, ETZ, ETF, the Gloriarank
    4345: dict(st='grid', w='#c9ccce', t='#8d9296', f=('sedum', '#96824c'), strips=4.2, blocks=3),            # ETH GLC
    3207: dict(st='grid', w='#b9b6ae', t='#d3d0c8', f=('gravel', '#8b8880'), sky=5),                          # ETH ETZ
    1722: dict(st='post', w='#d6d2c6', t='#b9b5aa', f=('gravel', '#9a968d')), 3137: dict(st='post', w='#d6d2c6', t='#b9b5aa', r=('copper', '#6fa08a'), f=('gravel', '#9a968d')), 394: dict(st='post', w='#d6d2c6', r=('copper', '#5f8f7c'), f=('copper', '#6fa08a')),  # ETH ETF
    8224: dict(st='slat', w='#a9603a', t='#5b3a28', f=('gravel', '#a39684'), sol=0.5), 2698: dict(st='slat', w='#a9603a', t='#5b3a28'),  # ASVZ
    3589: dict(st='punch', w='#7f8b97', t='#5d6872', f=('gravel', '#a68b7c')),                                 # UZH GLL
    5838: dict(st='band', w='#8f8c84', t='#6a6862', f=('sedum', '#7a6a42')),                                  # UZH HAH
    3634: dict(st='band', w='#cfccc4', t='#a9a69e', f=('gravel', '#9a968d'), ac=6), 102: dict(st='band', w='#cfccc4'), 4014: dict(st='plain', w='#c77f58', f=('gravel', '#a87a62')),  # UZH GLM
    4463: dict(st='post', w='#e9e6de', t='#c7c2b6', f=('gravel', '#a68b7c'), dots=True), 1146: dict(st='post', w='#dcd8cd', t='#b7b2a5', f=('seam', '#a3acb1')),  # USZ
    6673: dict(st='post', w='#d8d4ca', f=('gravel', '#a8a49a')), 629: dict(st='glass', w='#c2c8cb', r=('seam', '#b9c0c3')),
    2108: dict(st='brick', w='#8d3f36', t='#5a2a26', f=('sedum', '#7a6a42')), 2642: dict(st='band', w='#8d3f36', t='#5a2a26', cell='brick', f=('sedum', '#7f8048'), sky=4), 3171: dict(st='brick', w='#8d3f36', f=('sedum', '#7f8048')),  # Careum
    408: dict(st='band', w='#ccd5db', t='#9fabb4', f=('bitu', '#c6c2b8'), r=('seam', '#b9c0c3')), 1262: dict(st='band', w='#c9d2d8', t='#98a4ad', f=('sedum', '#8a7a48')),  # the Zentrum für Zahnmedizin
    45: dict(st='grid', w='#ddd6cf', t='#c0b8b0', f=('bitu', '#b7b2a6')),                                     # the Careum Hochhaus
    1710: dict(st='stone', w='#eae1ca', t='#d8ccb0', r=('tile', '#84695a'), f=('gravel', '#9a968d')),         # the Schulungszentrum USZ
    # the hospital and the ETH along Rämistrasse
    14: dict(st='stone', w='#cfc5aa', t='#ddd3bb', r=('copper', '#8fb8a4'), f=('gravel', '#a39684'), sky=3), 366: dict(st='stone', w='#cfc5aa', f=('gravel', '#a39684')),  # UZH RAK
    2163: dict(st='post', w='#eeece6', t='#cfccc4', f=('gravel', '#b7b2a6')), 7460: dict(st='grid', w='#efeeea', t='#cfd3d6', f=('gravel', '#7c7a75'), r=('slate', '#686a6e')),  # USZ
    6385: dict(st='shed', w='#d9d2c4'), 6521: dict(st='post', w='#e5d9a8'),
    3803: dict(st='post', w='#e9e0c8', t='#cfc4a6', f=('gravel', '#8b8880'), r=('glass', '#8fb0ba'), awn='#e3c24a'),  # ETH LFW
    3690: dict(st='grid', w='#ece6da', t='#86402e', f=('bitu', '#b7b2a6'), sol=0.35), 321: dict(st='grid', w='#dadbd6', t='#8a4a36', f=('gravel', '#a39684'), r=('seam', '#b9c0c3')), 4539: dict(st='grid', w='#ece6da', t='#86402e', f=('bitu', '#b7b2a6')),  # ETH ML
    2434: dict(st='punch', w='#929ca6', t='#6d7780', f=('gravel', '#a8a49a'), r=('seam', '#a3acb1')), 2680: dict(st='punch', w='#8b97a2', t='#66707a', f=('sedum', '#7f8048')),  # CLA, LEO
    6585: dict(st='villa', w='#ecdcba', t='#c9b48c', sh=0, r=('slate', '#5b544f'), d=('copper', '#6fa08a')),   # TAN
    6914: dict(st='stone', w='#ddd2ba', t='#c9bc9e', r=('slate', '#6b625b')),                                 # the Pfrundhaus
    7315: dict(st='band', w='#c9c4b8', f=('sedum', '#7f8048')), 1329: dict(st='villa', w='#f0ebdf', sh='#4a6e52'), 190: dict(st='villa', w='#f3ecd9', sh='#66805a', r=('tile', '#a87858')),
    # the university
    8145: dict(st='stone', w='#cdc4b0', t='#ddd5c4', r=('tile', '#74584c'), f=('gravel', '#9a968d')), 1726: dict(st='stone', w='#cdc4b0', t='#ddd5c4', r=('tile', '#74584c'), f=('gravel', '#9a968d')), 7364: dict(st='stone', w='#d4cbb8', t='#e2dac9', r=('copper', '#8fb8a4'), f=('copper', '#8fb8a4')),
    7609: dict(st='band', w='#b9b6ad', r=('seam', '#5f7a6c'), f=('gravel', '#8b8880'), sky=4), 3784: dict(st='old', w='#f4f0e6', sh='#4a6e52', r=('tile', '#a98e6e')), 8323: dict(st='old', w='#efe9da', sh='#705240', r=('tile', '#84695a')), 1665: dict(st='band', w='#b7b2a5', f=('lawn', '#6f9a46')),
    7802: dict(st='stone', w='#ead9b4', t='#c9a27e', r=('slate', '#4c4f55'), f=('slate', '#4c4f55'), d=('slate', '#5a5c61')), 6725: dict(st='stone', w='#ddc9a0', f=('gravel', '#8b8880')), 1220: dict(st='stone', w='#ddc9a0', f=('gravel', '#8b8880')),  # the Schulhaus Hirschengraben, its halls
    7344: dict(st='villa', w='#d5cdbb', t='#b9ae98', sh='#6f746c', r=('tile', '#8f7a62'), d=('seam', '#8d969c')), 6474: dict(st='glass', w='#dfe4e2', r=('glass', '#8fb0ba'), f=('glass', '#8fb0ba')), 4109: dict(st='old', w='#e9e0cc', sh='#66805a', r=('tile', '#8f7a62')),  # the Rechberg
    # Seilergraben, Mühlegasse
    600: dict(st='old', w='#f4f1e8', t='#cfc8b8', sh='#77807f', r=('tile', '#8f7a62')), 866: dict(st='old', w='#e8d8bc', sh='#705240', r=('pan', '#a4553f')), 1228: dict(st='old', w='#e6c9b4', sh='#5b6b62'),
    6900: dict(st='punch', w='#e8e6e0', r=('seam', '#b9c0c3'), f=('seam', '#a3acb1')), 1360: dict(st='villa', w='#b35c40', t='#e6dcc6', sh=0, cell='brick', r=('seam', '#a3acb1'), f=('seam', '#b9c0c3')), 5886: dict(st='villa', w='#f3f0e7', t='#d9d2c2', sh=0, r=('tile', '#74584c')),
    7022: dict(st='church', w='#dcd9d0', t='#c4bfb3', r=('slate', '#7d818c')), 4937: dict(st='old', w='#f3efe4', sh='#5b6b62', r=('tile', '#8e6a55')), 1796: dict(st='old', w='#f0ead9', sh='#705240', r=('tile', '#84695a')),
    6560: dict(st='band', w='#c9d2da', t='#93a0ab', r=('seam', '#9fb0c0'), f=('seam', '#a9b9c8')), 521: dict(st='stone', w='#d9cfba', r=('tile', '#6a5148'), f=('seam', '#a3acb1')), 1142: dict(st='stone', w='#d9cfba'),  # the Zentralbibliothek
    6443: dict(st='church', w='#f0ede4', r=('tile', '#9c8468')), 8330: dict(st='church', w='#efece3', r=('tile', '#8f7a62')), 1297: dict(st='church', w='#e6e0d2', r=('copper', '#6fa08a')),  # the Predigerkirche
    3044: dict(st='jug', w='#ece3cc', r=('tile', '#9a6f56')), 7626: dict(st='jug', w='#e6d8b6', r=('tile', '#9a6f56')), 5692: dict(st='jug', w='#efe8d6', r=('tile', '#8e6a55')), 7601: dict(st='jug', w='#e9dcbd', r=('tile', '#9a6f56')), 3444: dict(st='jug', w='#e3d6bd', r=('tile', '#8e6a55')), 8004: dict(st='jug', w='#ece0c4', r=('tile', '#8e6a55')),
    # Zähringerstrasse and Häringstrasse
    6283: dict(st='jug', w='#d9cfb2', r=('slate', '#4c4f55'), d=('copper', '#6fa08a')), 4266: dict(st='jug', w='#b5694e', t='#e0d2b8', cell='brick', r=('tile', '#6a5148')), 3798: dict(st='jug', w='#e2cfa6', r=('tile', '#8c4c3c'), sol=0.25),
    2462: dict(st='jug', w='#e8e2d2', r=('slate', '#4c4f55')), 4540: dict(st='jug', w='#dfe2d0', r=('slate', '#5b544f')), 2509: dict(st='jug', w='#e6dcc2', f=('paver', '#b9b2a4'), green=True), 1425: dict(st='jug', w='#d9ddcc', f=('paver', '#b9b2a4'), green=True), 1173: dict(st='jug', w='#eadfc8', f=('paver', '#b9b2a4'), green=True),
    513: dict(st='old', w='#e9d9b8', sh='#4a6e52'), 1358: dict(st='post', w='#dcdcd2', f=('deck', '#a98560'), green=True), 8043: dict(st='jug', w='#e6ddc8'), 3350: dict(st='jug', w='#d3dac6', f=('gravel', '#a8a49a')),
    339: dict(st='jug', w='#e6e0cf', r=('slate', '#5b544f')), 2907: dict(st='jug', w='#dfe0ce', r=('slate', '#5b544f')), 2690: dict(st='jug', w='#e2d6b8', r=('slate', '#4c4f55'), d=('seam', '#8d969c')), 5837: dict(st='jug', w='#e0c98c', t='#cbb27a', r=('slate', '#4c4f55'), d=('copper', '#6fa08a')),
    7455: dict(st='band', w='#e6e7e6', t='#aab0b4', f=('gravel', '#a8a49a'), sol=0.6), 7313: dict(st='post', w='#ccd3c4', f=('sedum', '#7f8048')), 6438: dict(st='old', w='#ead9b6', sh='#705240', r=('tile', '#a4553f')),
    6754: dict(st='villa', w='#eee7cf', t='#d6cbae', sh=0, r=('tile', '#74584c'), d=('copper', '#6fa08a')), 2233: dict(st='jug', w='#e9e4d8', r=('slate', '#4c4f55')), 3683: dict(st='villa', w='#efe6cd', sh='#4a6e52', r=('tile', '#84695a')),
    962: dict(st='villa', w='#dfb3a4', t='#efe4d6', sh=0, r=('tile', '#84695a')), 1837: dict(st='old', w='#f4f1e9', sh='#5b6b62', r=('tile', '#74584c')), 4734: dict(st='old', w='#f1e8cf', sh='#4a6e52', r=('tile', '#7c6656')),
    3076: dict(st='villa', w='#b9493d', t='#ead9c4', sh=0, r=('tile', '#6a5148'), solar=True), 3034: dict(st='villa', w='#f2eee3', sh='#8e9390', r=('slate', '#5a5c61')), 6399: dict(st='villa', w='#ecdcb4', r=('slate', '#686a6e')), 6318: dict(st='villa', w='#f4f1ea', sh='#4b6679', r=('slate', '#686a6e')),
    # Central, the Limmatquai
    7266: dict(st='jug', w='#dde4cd', t='#f0eee2', sh='#4a6e52', r=('slate', '#7a7672'), f=('gravel', '#a8a49a')), 3285: dict(st='grid', w='#d3d6d4', t='#8d9296'), 7023: dict(st='jug', w='#eee7d6', f=('paver', '#c6bfb0')),
    1291: dict(st='old', w='#d99aa2', sh='#8e9390'), 3071: dict(st='old', w='#7f93ad', t='#e6e4dc', sh=0), 7389: dict(st='old', w='#efe4c6', sh='#3b5a46'), 2716: dict(st='old', w='#e4c2ae', sh='#5b6b62'), 4008: dict(st='old', w='#f0ead8', sh='#4a6e52'),
    # Beatenplatz
    6664: dict(st='band', w='#e6e4de', t='#aeb2b4', f=('gravel', '#a8a49a'), sky=8),                          # the Coop
    5154: dict(st='stone', w='#d8cdb4', r=('slate', '#5a5c61'), f=('gravel', '#a8a49a')), 3588: dict(st='stone', w='#dcd2ba', t='#c9bda2', r=('pan', '#b0683f'), f=('gravel', '#9a968d'), d=('pan', '#a4553f')), 3041: dict(st='stone', w='#d8cdb4', r=('slate', '#686a6e')),
    5479: dict(st='stone', w='#d2c8b0', r=('tile', '#8c4c3c')), 3801: dict(st='stone', w='#d2c8b0', r=('tile', '#a4553f')), 6501: dict(st='stone', w='#d2c8b0', r=('tile', '#8c4c3c')), 2333: dict(st='stone', w='#dad2c0', r=('slate', '#7a7672'), f=('gravel', '#8b8880')), 6869: dict(st='post', w='#dcd8ce', f=('gravel', '#8b8880')),
    6276: dict(st='stone', w='#ddd4c0', r=('tile', '#84695a'), f=('gravel', '#9a968d')), 3722: dict(st='post', w='#e2ddd0', f=('paver', '#c6bfb0'), ac=4),
    3234: dict(st='stone', w='#d6c8a6', t='#c7b994', r=('slate', '#5a5c61')),
}
# roof planes named by hand, where a building has more than one material: the plane that holds the point (x, z)
FACES = {}

def looks(b, o, rnd):
    """the look of a building: LOOK's, or by its roofs, kind, size and OpenStreetMap's name, on its own random numbers"""
    sl = fl = 0.0
    for f in b['faces']:
        n = newell(f[0]); L = math.hypot(*n) or 1; up = n[1] / L
        if up > 0.96: fl += L / 2
        elif up > 0.2: sl += L / 2
    h = b['top'] - b['g0']; name = (o or {}).get('name') or ''; kind = (o or {}).get('kind') or ''
    area = abs(sum(b['foot'][i][0] * b['foot'][i - 1][1] - b['foot'][i - 1][0] * b['foot'][i][1] for i in range(len(b['foot'])))) / 2
    pitched = sl > 0.3 * (sl + fl); pick = lambda a: a[int(rnd.random() * len(a)) % len(a)]
    if 'kirche' in name.lower() or kind == 'church': st, w = 'church', pick(['#f0ece1', '#e8e1d0'])
    elif re.search(r'ETH MM C 78', name): st, w = 'glass', '#e8eef0'
    elif h < 5.5 or b['art'] == 'EO03' and h < 8: st, w = 'shed', pick(PLASTER + MODERN)
    elif pitched and (area > 520 and kind == 'inst' or area > 900): st, w = 'stone', pick(STONES)
    elif pitched and h > 18.5 and area > 130: st, w = 'jug', pick(PLASTER[:4] + PLASTER[6:10] + STONES)
    elif pitched: st, w = ('villa' if area > 170 and rnd.random() < 0.4 else 'old'), pick(PLASTER)
    elif re.search(r'USZ|UZH|ETH|Zentralbibliothek|Schulhaus|Institut|Musikschule', name) or h > 22: st, w = pick(['band', 'post', 'grid']), pick(MODERN)
    else: st, w = 'post', pick(PLASTER + MODERN)
    L = dict(st=st, w=w, t=pick(TRIMS), sh=pick(SHUT) if rnd.random() < 0.65 else 0, awn=pick(AWN), name=name, kind=kind, area=area, h=h, pitched=pitched)
    if st in ('stone', 'jug', 'church', 'post', 'band', 'grid', 'glass'): L['sh'] = 0
    if st in ('stone', 'jug'): L['t'] = mix(w, '#ffffff', 0.42) if rnd.random() < 0.6 else L['t']
    if st in ('grid', 'band', 'post', 'punch', 'glass'): L['t'] = mix(w, '#7d8589', 0.45)
    L.update(LOOK.get(b['id'], {})); return L

# ---------------------------------------------------------------- the neighbours
class Occ:
    """the other buildings (every one of the model's near the route, those of src/c9_zurich2_bld.js too): is a point
    inside one, under its roof?"""
    def __init__(self, B, prep, ids, box):
        self.cell = collections.defaultdict(list); self.prep = prep
        for rid, b in B.items():
            if b['art'] in SKIP or b['art'] == 'EO13': continue
            p = b['raw'][0][0][0]; x, z = p[0] - E0g, N0g - p[1]
            if not (box[0] - 150 < x < box[2] + 150 and box[1] - 150 < z < box[3] + 150): continue
            prep(b)
            if not b['faces']: continue
            xs = [q[0] for q in b['foot']]; zs = [q[1] for q in b['foot']]
            roofs = []
            for f in b['faces']:
                r = f[0]; n = newell(r); L = math.hypot(*n) or 1  # the map's frame is right-handed: roofs face up
                if n[1] / L > 0.15: roofs.append(([(q[0], q[2]) for q in r], r[0], (n[0] / L, n[1] / L, n[2] / L)))
            b['roofs'] = roofs; b['bb'] = (min(xs), min(zs), max(xs), max(zs))
            for i in range(int(min(xs) // 20), int(max(xs) // 20) + 1):
                for j in range(int(min(zs) // 20), int(max(zs) // 20) + 1): self.cell[(i, j)].append(b)
    def height(self, b, x, z):
        best = None
        for poly, p0, n in b['roofs']:
            if not pip(x, z, poly) or abs(n[1]) < 1e-6: continue
            y = p0[1] - (n[0] * (x - p0[0]) + n[2] * (z - p0[2])) / n[1]
            best = y if best is None else max(best, y)
        return best if best is not None else b['top']
    def roof(self, x, z, me):
        """the highest roof of the other buildings over a point, or None"""
        best = None
        for b in self.cell.get((int(x // 20), int(z // 20)), ()):
            if b['id'] == me: continue
            bb = b['bb']
            if bb[0] <= x <= bb[2] and bb[1] <= z <= bb[3] and pip(x, z, b['foot']): h = self.height(b, x, z); best = h if best is None else max(best, h)
        return best
    def covered(self, x, z, y, me):
        for b in self.cell.get((int(x // 20), int(z // 20)), ()):
            if b['id'] == me: continue
            bb = b['bb']
            if not (bb[0] <= x <= bb[2] and bb[1] <= z <= bb[3]) or not pip(x, z, b['foot']): continue
            if y < self.height(b, x, z) - 0.2: return True
        return False

def spans(poly, y):
    xs = []
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > y) != (b[1] > y): xs.append(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
    xs.sort(); return [(xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)]

def inside_rect(poly, t0, t1, y0, y1):
    for y in (y0 + 0.02, (y0 + y1) / 2, y1 - 0.02):
        if not any(a <= t0 and t1 <= b for a, b in spans(poly, y)): return False
    return True

def cutter(c, at):
    """a cut's solid (CUTS) as (verts, faces) in Blender's frame: its section (a rectangle, or one with a half circle on
    top) swept from a to b, from 4 m under the ground to h over it (the ground's at each end)"""
    (ax, az), (bx, bz), hw = c['a'], c['b'], c['hw']; L = math.hypot(bx - ax, bz - az); nx, nz = -(bz - az) / L, (bx - ax) / L
    ga, gb = at(ax, az), at(bx, bz); y0 = min(ga, gb) - 4
    sec = [(-hw, 0, True), (hw, 0, True)]  # (l, height over the ground, at the floor)
    if c.get('arch'):
        top = c['h'] - hw; sec += [(hw * math.cos(math.pi * k / 16), top + hw * math.sin(math.pi * k / 16), False) for k in range(17)]
    else: sec += [(hw, c['h'], False), (-hw, c['h'], False)]
    V = []
    for (x, z, g) in ((ax, az, ga), (bx, bz, gb)):
        for l, y, fl in sec: V.append(Vector((x + nx * l, -(z + nz * l), y0 if fl else g + y)))
    n = len(sec); F = [list(range(n))[::-1], [n + k for k in range(n)]]
    for k in range(n): F.append([k, (k + 1) % n, n + (k + 1) % n, n + k])
    return V, F

def cut_shell(bm, cuts, at):
    """the shell less the cuts' solids (Blender's exact boolean; the shell is open at its foot, hence hole tolerant)"""
    me = bpy.data.meshes.new('shell'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('shell', me); bpy.context.scene.collection.objects.link(ob)
    tools = []
    for c in cuts:
        V, F = cutter(c, at); cb = bmesh.new(); vs = [cb.verts.new(v) for v in V]
        for f in F: cb.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(cb, faces=cb.faces[:]); cm = bpy.data.meshes.new('cut'); cb.to_mesh(cm); cb.free()
        co = bpy.data.objects.new('cut', cm); bpy.context.scene.collection.objects.link(co); tools.append(co)
        md = ob.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.solver = 'EXACT'; md.object = co; md.use_hole_tolerant = True
    dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    out = bmesh.new(); out.from_mesh(m2)
    for o in [ob] + tools: bpy.data.objects.remove(o)
    bpy.data.meshes.remove(m2)
    bmesh.ops.remove_doubles(out, verts=out.verts[:], dist=0.01)
    return out

# ---------------------------------------------------------------- the shell: walls and roofs, and the roofs' edges
class Face:
    """a face of the shell in the map's frame: its ring (counter-clockwise seen from outside), unit normal, area, kind
    (wall, flat, slope, under), palette entry, a profile per edge"""
    __slots__ = ('p', 'n', 'A', 'kind', 'c', 'e', 'mat', 'bb', 'xz', 'cls', 'col', 'y0', 'y1', 'role')
    def __init__(self, p, n, A):
        self.p, self.n, self.A = p, n, A; self.c = 0; self.mat = None; self.col = None; self.role = None
        self.kind = 'under' if n[1] < -0.2 else 'wall' if n[1] < 0.2 else 'flat' if n[1] > 0.96 else 'slope'
        self.xz = [(q[0], q[2]) for q in p]; xs = [q[0] for q in p]; zs = [q[2] for q in p]; self.bb = (min(xs), min(zs), max(xs), max(zs))
        self.y0, self.y1 = min(q[1] for q in p), max(q[1] for q in p); self.e = [0] * len(p); self.cls = [None] * len(p)
    def h(self, x, z):
        """the height of its plane at (x, z)"""
        q, n = self.p[0], self.n; return q[1] - (n[0] * (x - q[0]) + n[2] * (z - q[2])) / n[1]
    def has(self, x, z):
        b = self.bb; return b[0] <= x <= b[2] and b[1] <= z <= b[3] and pip(x, z, self.xz)

# roof planes the model lacks: 6283's roof is open at its corner on Mühlegasse
PATCH = {6283: [[[(43.79, 29.5, -158.35), (41.18, 26.47, -156.26), (41.87, 26.65, -156.09), (44.17, 26.65, -154.79), (45.62, 26.44, -153.73)]]]}
def shell_of(b, at):
    """the building's walls and roofs in a bmesh (Blender's frame), the foot under the ground, coplanar pieces merged; as Faces"""
    bm = bmesh.new(); base = b['base']
    def low(p):
        x, y, z = p
        if y < base + 0.05:
            g = at(x, z); y = (min(base, g) if g == g else base) - SINK
        return Vector((x, -z, y))
    for f in b['faces'] + PATCH.get(b['id'], []):
        rings = [[low(p) for p in r] for r in f]
        if len(rings) == 1:
            try: bm.faces.new([bm.verts.new(p) for p in rings[0]])
            except ValueError: pass
            continue
        allp = [p for r in rings for p in r]
        for t in mgeo.tessellate_polygon(rings):
            q = [allp[i] for i in t]; n = (q[1] - q[0]).cross(q[2] - q[0]); N = Vector((0, 0, 0))
            for i in range(len(rings[0])): N += rings[0][i].cross(rings[0][(i + 1) % len(rings[0])])
            if n.dot(N) < 0: q.reverse()
            try: bm.faces.new([bm.verts.new(p) for p in q])
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
    if b['id'] in CUTS: bm = cut_shell(bm, CUTS[b['id']], at)
    bm.normal_update()
    for f in bm.faces:
        nz = f.normal.z; f.material_index = 1 if nz < 0.2 else (2 if nz > 0.96 else 0)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'})
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-3], context='FACES')
    bm.normal_update(); out = []
    for f in bm.faces:
        n = f.normal; out.append(Face([(v.co.x, v.co.z, -v.co.y) for v in f.verts], (n.x, n.z, -n.y), f.calc_area()))
    bm.free()
    out.sort(key=lambda f: (f.kind, tuple(round(v, 2) for v in min(f.p)), round(f.A, 2)))
    return out

def edge_class(f, roofs, m, o, occ, me):
    """what lies beyond a roof plane's edge at m, o the way out: (class, the plane it joins or None)"""
    qx, qz, ym = m[0] + o[0] * 0.22, m[2] + o[1] * 0.22, m[1]; ext = f.h(qx, qz); best = None; hi = -1e9
    for g in roofs:
        if g is f or not g.has(qx, qz): continue
        hq = g.h(qx, qz); hi = max(hi, hq); dm = abs(g.h(m[0], m[2]) - ym)
        if dm < 0.12 and (best is None or dm < best[0]): best = (dm, g, hq)
    if best and hi < best[2] + 0.3:
        d = best[2] - ext
        if abs(d) < 0.025: return 'none', best[1]
        return ('convex' if d < 0 else 'concave'), best[1]
    if hi > ym + 0.25: return 'wall', None
    hn = occ.roof(qx, qz, me)
    if hn is not None:
        if hn > ym + 0.35: return 'wall', None
        if hn > ym - 0.4: return 'party', None
    if f.kind == 'flat': return 'rim', None
    L = math.hypot(f.n[0], f.n[2]) or 1; k = (o[0] * f.n[0] + o[1] * f.n[2]) / L
    return ('eave' if k > 0.6 else 'top' if k < -0.6 else 'verge'), None

def classify(faces, occ, me):
    """every roof plane's edges classed, an edge split where its class changes along it"""
    roofs = [f for f in faces if f.kind in ('flat', 'slope')]
    for f in roofs:
        P, C = [], []; n = len(f.p)
        for i in range(n):
            a, b = f.p[i], f.p[(i + 1) % n]; d = [b[k] - a[k] for k in range(3)]; L = math.sqrt(sum(v * v for v in d)); lh = math.hypot(d[0], d[2]); P.append(a)
            if L < 0.12 or lh < 0.05: C.append(('none', None)); continue
            o = (-d[2] / lh, d[0] / lh)  # a ring counter-clockwise from above in the map's frame: its inside on the left, so out is to the right
            m0 = [(a[k] + b[k]) / 2 for k in range(3)]
            if f.has(m0[0] + o[0] * 0.03, m0[2] + o[1] * 0.03) and not f.has(m0[0] - o[0] * 0.03, m0[2] - o[1] * 0.03): o = (-o[0], -o[1])
            k = max(1, min(10, int(L / 1.6))); cs = []
            for j in range(k):
                t = (j + 0.5) / k; cs.append(edge_class(f, roofs, [a[q] + d[q] * t for q in range(3)], o, occ, me))
            # one odd sample between two alike is noise
            for j in range(1, k - 1):
                if cs[j - 1][0] == cs[j + 1][0] != cs[j][0]: cs[j] = cs[j - 1]
            C.append(cs[0])
            for j in range(1, k):
                if cs[j][0] != cs[j - 1][0]: P.append(tuple(a[q] + d[q] * j / k for q in range(3))); C.append(cs[j])
        f.p = P; f.cls = C; f.e = [0] * len(P)

# ---- the profiles: a path of (d, h) points (cm) from inside the face outwards and down, a strip between each two: its
# colour (None: the face's own) and the shade at both ends (1/100)
PROF = []; PROFI = {}
def prof(*strips):
    k = tuple(strips)
    if k not in PROFI:
        PROFI[k] = len(PROF) + 1; PROF.append([v for (d0, h0, d1, h1, c, *s) in strips for v in (d0, h0, d1, h1, -1 if c is None else c, *(s or (100, 100)))])
    return PROFI[k]

ZINC, ZINCD, COPED = '#a3a9ab', '#747b7f', '#c9c9c4'
def profiles(f, look, area_b):
    """the profile of each edge of a roof plane, by its class, its material and its size"""
    mat, hx = f.mat, f.col; per = sum(math.hypot(f.p[i][0] - f.p[i - 1][0], f.p[i][2] - f.p[i - 1][2]) for i in range(len(f.p))); wide = 2 * f.A / max(0.1, per)
    small = f.A < 9; steep = f.n[1] < 0.55; tiles = mat in ('tile', 'pan'); metal = mat in ('seam', 'copper', 'glass')
    trimc = pal(ZINC if not metal else shade(hx, 0.9)); st = look['st']
    cap = pal(mix(shade(hx, 0.84), '#cdbb9f', 0.16) if tiles else shade(hx, 1.12) if metal else '#8a9094', 'ridge' if tiles else 'plain')
    zinc, zincd, dark = pal(ZINC), pal(ZINCD), pal('#4b4f52')
    for i, (c, g) in enumerate(f.cls):
        e = 0
        if f.kind == 'slope':
            if c == 'eave':
                if small: e = prof((0, 0, -16, 0, None), (-16, 0, -16, -9, trimc))
                elif steep: e = prof((0, 0, -10, 0, None), (-10, -2, -22, 2, zincd, 80, 80), (-22, 2, -22, -10, zinc), (-22, -10, 0, -14, dark))
                elif metal: e = prof((0, 0, -30, 0, None), (-30, -2, -40, 3, zincd, 80, 80), (-40, 3, -40, -9, zinc), (-40, -9, 0, -14, dark))
                else: e = prof((0, 0, -48, 0, None), (-48, -3, -61, 4, zincd, 75, 75), (-61, 4, -61, -8, zinc), (-61, -8, 0, -16, pal('#7a6a58')))
            elif c in ('verge', 'top'):
                if small: e = prof((0, 0, -12, 0, None), (-12, 0, -12, -8, trimc))
                elif metal: e = prof((5, 0, 5, 5, trimc), (5, 5, -14, 5, trimc), (-14, 5, -14, -12, trimc))
                else: e = prof((0, 0, -7, 0, None), (-7, 0, -7, 4, cap), (-7, 4, -23, 4, cap), (-23, 4, -23, -15, pal(mix(look['t'], '#6b5844', 0.45))))
            elif c == 'convex' and g is not None:
                same = (f.n[0] * g.n[0] + f.n[2] * g.n[2]) / (math.hypot(f.n[0], f.n[2]) * math.hypot(g.n[0], g.n[2]) + 1e-6) > 0.8
                if g.kind == 'flat' or same: e = prof((16, 0, 14, 5, zinc), (14, 5, 0, 7, zinc)) if wide > 0.4 and not (small and same) else 0
                elif wide > 0.45: e = prof((9, 0, 7, 4, cap), (7, 4, 0, 7, cap)) if small else prof((19, 0, 15, 6, cap), (15, 6, 0, 12, cap))
            elif c == 'concave' and g is not None and wide > 0.45:
                e = prof((60, 2, 13, 2, None, 100, 80), (13, 3, 0, 2, zincd)) if not small and g.kind == 'slope' else prof((9, 2, 0, 2, zincd))
            elif c == 'wall' and wide > 0.5: e = prof((90, 2, 13, 2, None, 100, 62), (13, 3, 2, 3, zinc, 85, 70), (2, 3, 0, 15, zinc, 80, 90)) if not small else prof((12, 2, 0, 9, zinc))
            elif c == 'party' and tiles and not small and wide > 0.8: e = prof((13, 0, 12, 13, cap), (12, 13, 0, 15, cap))
        else:
            ga = [] if mat != 'sedum' or wide < 1.6 else [(75, 3, 26, 3, pal('#b3aea2', 'gravel'), 100, 72)]
            ao = ga or [(95, 2, 26, 2, None, 100, 66)]; cop = pal(look.get('cop') or (COPED if st in ('band', 'grid', 'punch', 'glass', 'post', 'slat') else '#b3b2ac'))
            H = 46 if st in ('band', 'grid', 'punch', 'glass', 'slat') and f.A > 60 else 30
            if c in ('rim', 'party'):
                if f.A < 14 or wide < 1.1: e = prof((8, 0, 7, 6, zinc), (7, 6, -8, 6, zinc), (-8, 6, -8, -9, zinc))
                else: e = prof(*ao, (26, 0, 26, H, cop, 70, 88), (26, H, -5, H, cop), (-5, H, -5, -14, cop, 96, 96)) if c == 'rim' else prof(*ao, (26, 0, 26, H - 8, cop, 70, 88), (26, H - 8, 0, H - 8, cop))
            elif c == 'convex': e = prof((22, 0, 20, 9, zinc), (20, 9, 0, 9, zinc)) if wide > 0.8 else 0
            elif c == 'wall' and wide > 0.7: e = prof((150, 2, 14, 2, None, 100, 60), (14, 3, 3, 3, zinc, 80, 66), (3, 3, 0, 18, zinc, 78, 92)) if wide > 1.6 else prof((14, 3, 3, 3, zinc, 85, 70), (3, 3, 0, 18, zinc, 80, 92))
            elif c == 'concave' and wide > 0.7: e = prof((14, 2, 0, 3, zincd))
        f.e[i] = e

# ---------------------------------------------------------------- kits (bmesh, in the kit frame: X along, Z up, -Y out)
KITS = {}; FITS = {}
# the kits that lie flat on a wall or a roof: they cast no shadow
FLAT = {'base', 'plinth', 'band', 'quol', 'quor', 'wo', 'wl', 'wb', 'wbp', 'wr', 'wp', 'pm', 'pq', 'wn', 'shut', 'riser', 'shop', 'shopf', 'smull', 'door', 'dw', 'velux', 'pv', 'strip', 'patch', 'wc', 'oval', 'mull', 'modl', 'dark', 'hatch'}
def kit(name, fit=None):
    bm = bmesh.new(); KITS[name] = bm
    if fit: FITS[name] = [int(round(v * 1000)) for v in fit]
    return bm
def setmat(faces, m):
    for f in faces: f.material_index = m
def box(bm, x0, x1, z0, z1, d0, d1, m, skip='', top=None):
    """a box from x0 to x1 along, z0 to z1 up, d0 to d1 out of the wall; skip: sides left out (b back, d down, u up, l, r,
    f front); top: the upper side's colour"""
    V = [bm.verts.new((x, -d, z)) for d in (d0, d1) for z in (z0, z1) for x in (x0, x1)]
    for k, q in (('b', (1, 0, 2, 3)), ('f', (4, 5, 7, 6)), ('l', (0, 4, 6, 2)), ('r', (5, 1, 3, 7)), ('d', (0, 1, 5, 4)), ('u', (6, 7, 3, 2))):
        if k in skip: continue
        f = bm.faces.new([V[i] for i in q]); f.material_index = top if k == 'u' and top is not None else m
def quad(bm, x0, x1, z0, z1, d, m):
    f = bm.faces.new([bm.verts.new((x, -d, z)) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]); f.material_index = m
def ring(bm, x0, x1, z0, z1, wd, d, m, bottom=True, top=None):
    """a surround round a rectangle, wd wide, d out of the wall: jambs, head (top high) and foot, as boxes without backs"""
    t = top or wd
    box(bm, x0 - wd, x0, z0 - (wd if bottom else 0), z1 + t, 0, d, m, 'bd'); box(bm, x1, x1 + wd, z0 - (wd if bottom else 0), z1 + t, 0, d, m, 'bd')
    box(bm, x0, x1, z1, z1 + t, 0, d, m, 'blr')
    if bottom: box(bm, x0, x1, z0 - wd, z0, 0, d, m, 'blr')
def poly(bm, pts, d, m):
    f = bm.faces.new([bm.verts.new((x, -d, z)) for x, z in pts]); f.material_index = m; f.normal_update()
    if f.normal.y > 0: f.normal_flip()
def prism(bm, pts, d0, d1, m, back=False):
    """a polygon (x, z), counter-clockwise from the front, d0 to d1 out"""
    A = [bm.verts.new((x, -d1, z)) for x, z in pts]; B = [bm.verts.new((x, -d0, z)) for x, z in pts]; n = len(pts)
    bm.faces.new(A).material_index = m
    if back: bm.faces.new(B[::-1]).material_index = m
    for i in range(n): bm.faces.new([A[(i + 1) % n], A[i], B[i], B[(i + 1) % n]]).material_index = m
def sweep(bm, pts, m, x0=0.0, x1=1.0, caps=True):
    """a section (out, up) from the wall's top outwards and down, run from x0 to x1"""
    A = [bm.verts.new((x0, -o, z)) for o, z in pts]; B = [bm.verts.new((x1, -o, z)) for o, z in pts]
    for i in range(len(pts) - 1): bm.faces.new([A[i], A[i + 1], B[i + 1], B[i]]).material_index = m if not isinstance(m, list) else m[i]
    if caps:
        k = m if not isinstance(m, list) else m[0]
        bm.faces.new([bm.verts.new((x0, -o, z)) for o, z in pts][::-1]).material_index = k; bm.faces.new([bm.verts.new((x1, -o, z)) for o, z in pts]).material_index = k
def cyl(bm, r, z0, z1, m, n=8, cx=0.0, cd=0.0, r1=None, top=None):
    """an upright cylinder at (cx, cd out)"""
    r1 = r if r1 is None else r1; P = [(math.cos(2 * math.pi * (k + 0.5) / n), math.sin(2 * math.pi * (k + 0.5) / n)) for k in range(n)]
    A = [bm.verts.new((cx + r * c, -cd + r * s, z0)) for c, s in P]; B = [bm.verts.new((cx + r1 * c, -cd + r1 * s, z1)) for c, s in P]
    for k in range(n): bm.faces.new([A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]]).material_index = m
    if r1 > 0.01: bm.faces.new(B).material_index = m if top is None else top

# the windows' sizes: half width with the surround, the foot and the head over the sill (m), the height at a floor of 3.2 m
KW = {'wo': (0.68, -0.15, 1.72), 'wl': (0.6, -0.1, 1.6), 'wb': (0.85, -0.2, 2.15), 'wbp': (0.9, -0.2, 2.5), 'wr': (0.98, -0.12, 2.75), 'wp': (0.98, -0.12, 1.62),
      'pq': (0.92, -0.1, 1.95), 'wn': (0.5, -0.08, 2.1), 'wc': (0.95, -0.2, 5.6)}
def make_kits():
    white = pal('#ffffff', 'pane'); shopc = pal('#ffffff', 'shopw'); mod = pal('#ffffff', 'panem'); stone = pal('#cfc8ba'); iron = pal('#3c4144'); conc = pal('#c8c6bf', 'conc')
    zinc, zincd, dark = pal(ZINC), pal(ZINCD), pal('#2f3438'); wood = pal('#7b5a3e', 'plain'); fol = pal('#ffffff', 'leaf'); terra = pal('#a8603f')
    # walls
    bm = kit('base'); box(bm, 0, 1, 0, 1, 0, 0.06, A_, 'bd')                                                         # a ground floor's band
    bm = kit('plinth'); box(bm, 0, 1, 0, 1, 0, 0.07, pal('#a9a498', 'ashlar'), 'bd')
    bm = kit('band'); box(bm, 0, 1, 0, 0.2, 0, 0.09, A_, 'b'); box(bm, 0, 1, 0.2, 0.27, 0, 0.14, A_, 'b')              # a string course
    bm = kit('corn'); sweep(bm, [(0, 0.62), (0.55, 0.62), (0.55, 0.5), (0.42, 0.42), (0.3, 0.3), (0.14, 0.24), (0.1, 0.0), (0, 0)], A_)  # the main cornice, its top in sheet metal
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z > 0.9: f.material_index = zinc
    bm = kit('modl'); box(bm, -0.09, 0.09, 0.22, 0.42, 0.08, 0.4, A_, 'bu')
    for nm, s in (('quol', 1), ('quor', -1)):                                                                        # corner stones, 3 m of them
        bm = kit(nm)
        for k in range(6):
            w = 0.52 if k % 2 else 0.34; box(bm, *sorted((0, s * w)), k * 0.5 + 0.015, k * 0.5 + 0.485, 0, 0.05, A_, 'bdlr')
    # windows. The pane is one quad with the atlas's drawing of a window stretched over it (fit)
    w, h = 1.0, 1.55; bm = kit('wo', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.015, white); ring(bm, -w / 2, w / 2, 0, h, 0.12, 0.05, A_, bottom=False); box(bm, -0.66, 0.66, -0.12, 0, 0, 0.14, stone, 'b')
    bm = kit('wl', (-w / 2, 0, w, h)); quad(bm, -0.6, 0.6, -0.1, 1.65, 0.01, A_); quad(bm, -w / 2, w / 2, 0, h, 0.02, white)
    w, h = 1.05, 1.7; bm = kit('wb', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.015, white); ring(bm, -w / 2, w / 2, 0, h, 0.16, 0.07, A_, bottom=False); box(bm, -0.78, 0.78, -0.18, 0, 0, 0.18, A_, 'b')
    box(bm, -0.66, 0.66, h + 0.16, h + 0.3, 0, 0.05, A_, 'bdu'); box(bm, -0.82, 0.82, h + 0.3, h + 0.42, 0, 0.2, A_, 'b')
    bm = kit('wbp', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.015, white); ring(bm, -w / 2, w / 2, 0, h, 0.16, 0.08, A_, bottom=False); box(bm, -0.8, 0.8, -0.18, 0, 0, 0.2, A_, 'b')
    box(bm, -0.85, 0.85, h + 0.2, h + 0.31, 0, 0.2, A_, 'b'); prism(bm, [(-0.85, h + 0.31), (0.85, h + 0.31), (0, h + 0.72)], 0, 0.2, A_)
    w, h = 1.4, 2.3; arch = [(w / 2, 0), (w / 2, h - 0.5)] + [(w / 2 * math.cos(a), h - 0.5 + 0.5 * math.sin(a)) for a in [math.pi * k / 6 for k in range(1, 6)]] + [(-w / 2, h - 0.5), (-w / 2, 0)]
    bm = kit('wr', (-w / 2, 0, w, h)); poly(bm, arch, 0.075, white)                                                    # a ground floor's arched window, in the rustic band
    for k in range(1, len(arch) - 2):
        (x0, z0), (x1, z1) = arch[k], arch[k + 1]; q = lambda x, z: (x * 1.24, (h - 0.5) + (z - h + 0.5) * 1.42); (x2, z2), (x3, z3) = q(x0, z0), q(x1, z1)
        prism(bm, [(x0, z0), (x2, z2), (x3, z3), (x1, z1)], 0.05, 0.12, A_)
    box(bm, -0.13, 0.13, h - 0.04, h + 0.32, 0.05, 0.18, A_, 'b'); box(bm, -0.86, 0.86, -0.12, 0, 0.05, 0.18, A_, 'b')
    w, h = 1.6, 1.45; bm = kit('wp', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.02, mod); ring(bm, -w / 2, w / 2, 0, h, 0.07, 0.06, A_, bottom=False); box(bm, -0.9, 0.9, -0.08, 0, 0, 0.14, zinc, 'b')
    bm = kit('pm', (0, 0, 1, 1)); quad(bm, 0, 1, 0, 1, 0.025, mod)                                                     # a pane of a band or a curtain wall, stretched
    w, h = 1.5, 1.8; bm = kit('pq', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.02, mod); ring(bm, -w / 2, w / 2, 0, h, 0.09, 0.1, A_)
    w, h = 0.85, 2.0; bm = kit('wn', (-w / 2, 0, w, h)); quad(bm, -w / 2, w / 2, 0, h, 0.02, mod); ring(bm, -w / 2, w / 2, 0, h, 0.06, 0.06, A_)
    w, h = 1.5, 5.2; g = [(w / 2, 0), (w / 2, h - 1.3)] + [(w * math.cos(a) - w / 2, h - 1.3 + w * 0.87 * math.sin(a) * 1.0) for a in (0.35, 0.7, 1.047)]; g += [(-x, z) for x, z in g[::-1][1:]]
    bm = kit('wc', (-w / 2, 0, w, h)); poly(bm, g, 0.03, pal('#ffffff', 'gothic'))                                     # a church's pointed window
    for k in range(len(g) - 1):
        (x0, z0), (x1, z1) = g[k], g[k + 1]; q = lambda x, z: (x * 1.2, z if z < h - 1.3 else (h - 1.3) + (z - h + 1.3) * 1.16); prism(bm, [(x0, z0), q(x0, z0), q(x1, z1), (x1, z1)], 0, 0.12, A_)
    box(bm, -0.95, 0.95, -0.16, 0, 0, 0.16, A_, 'b')
    bm = kit('dw', (0, 0, 1, 1)); quad(bm, 0, 1, 0, 1, 0.03, white)                                                    # a dormer's window, stretched
    bm = kit('shut')                                                                                                   # a pair of shutters beside a window
    for s in (-1, 1): box(bm, *sorted((s * 0.63, s * 1.13)), -0.02, 1.57, 0, 0.06, pal('#ffffff', 'louv') if False else B_, 'b')
    bm = kit('mull'); box(bm, -0.035, 0.035, 0, 1, 0, 0.09, A_, 'bdu'); bm = kit('smull'); box(bm, -0.04, 0.04, 0, 1, 0.02, 0.1, iron, 'bdu')
    bm = kit('fin'); box(bm, -0.09, 0.09, 0, 1, 0, 0.42, A_, 'bd'); bm = kit('slab'); box(bm, 0, 1, 0, 0.3, 0, 0.36, A_, 'b')
    bm = kit('dark'); quad(bm, 0, 1, 0, 1, 0.02, dark)
    # the ground floor: shops and doors
    bm = kit('riser'); box(bm, 0, 1, 0, 1, 0, 0.1, pal('#6f6a62', 'ashlar'), 'bd')
    bm = kit('shop', (0, 0, 1, 1)); quad(bm, 0, 1, 0, 1, 0.08, shopc)
    bm = kit('shopf'); box(bm, -0.04, 1.04, 0, 0.42, 0, 0.16, B_, 'b')
    bm = kit('awn'); f = bm.faces.new([bm.verts.new(p) for p in ((0, -0.1, 0), (0, -1.5, -0.62), (1, -1.5, -0.62), (1, -0.1, 0))]); f.material_index = B_
    f = bm.faces.new([bm.verts.new(p) for p in ((0, -1.5, -0.62), (0, -1.5, -0.84), (1, -1.5, -0.84), (1, -1.5, -0.62))]); f.material_index = B_
    for x in (0.0, 1.0):
        p = [bm.verts.new(q) for q in ((x, -0.1, 0), (x, -1.5, -0.62), (x, -0.1, -0.62))]; bm.faces.new(p if x else p[::-1]).material_index = B_
    bm = kit('door', (-0.6, 0, 1.2, 2.4)); quad(bm, -0.6, 0.6, 0, 2.4, 0.075, pal('#ffffff', 'door')); ring(bm, -0.6, 0.6, 0, 2.4, 0.18, 0.13, A_, bottom=False, top=0.26); box(bm, -0.95, 0.95, -0.3, 0.02, 0, 0.55, stone, 'bd')
    # balconies: a slab on two consoles with an iron railing; a post-war one with a panel; a canopy
    bm = kit('balc'); box(bm, -1.15, 1.15, -0.16, 0, 0, 1.05, stone, 'b'); box(bm, -0.9, -0.72, -0.5, -0.16, 0, 0.75, stone, 'bu'); box(bm, 0.72, 0.9, -0.5, -0.16, 0, 0.75, stone, 'bu')
    rail = lambda bm, x0, x1, d, y=0.0: (box(bm, x0, x1, y + 0.98, y + 1.04, d - 0.05, d, iron, ''), box(bm, x0, x1, y + 0.08, y + 0.12, d - 0.04, d, iron, 'd'))
    rail(bm, -1.12, 1.12, 1.02)
    for k in range(15): x = -1.1 + 2.2 * k / 14; quad(bm, x - 0.014, x + 0.014, 0.1, 0.98, 1.0, iron)
    for s in (-1, 1):
        box(bm, *sorted((s * 1.12, s * 1.07)), 0.98, 1.04, 0, 1.0, iron, 'b')
        for k in range(5):
            d = 0.12 + k * 0.2; p = [bm.verts.new((s * 1.1, -d - o, z)) for o, z in ((0, 0.08), (0.028, 0.08), (0.028, 0.98), (0, 0.98))]; bm.faces.new(p if s < 0 else p[::-1]).material_index = iron
    bm = kit('balp'); box(bm, -1.4, 1.4, -0.18, 0, 0, 1.3, conc, 'b'); box(bm, -1.4, 1.4, 0, 0.95, 1.22, 1.3, A_, 'd'); box(bm, -1.4, -1.33, 0, 0.95, 0, 1.22, A_, 'bd'); box(bm, 1.33, 1.4, 0, 0.95, 0, 1.22, A_, 'bd')
    # the roofs. Chimneys: the stack 1 m high and wide from 1.4 m under the roof (stretched), its cap and pots; rendered or brick (A)
    bm = kit('chim'); box(bm, -0.5, 0.5, -1.6, 1.0, -0.5, 0.5, A_, 'du'); box(bm, -0.58, 0.58, 1.0, 1.1, -0.58, 0.58, conc, ''); box(bm, -0.36, 0.36, 1.1, 1.3, -0.3, 0.3, dark, 'du'); box(bm, -0.52, 0.52, 1.3, 1.38, -0.46, 0.46, zinc, '')
    bm = kit('chip'); box(bm, -0.5, 0.5, -1.6, 1.0, -0.5, 0.5, A_, 'du'); box(bm, -0.58, 0.58, 1.0, 1.1, -0.58, 0.58, conc, '')
    for x in (-0.25, 0.25): cyl(bm, 0.15, 1.1, 1.5, terra, 6, x, 0, 0.12, dark)
    # a roof window (it lies on the slope: placed with the roof's shear), a hatch, panels
    bm = kit('velux', (-0.42, -0.62, 0.84, 1.24)); box(bm, -0.5, 0.5, 0.0, 0.1, -0.7, 0.7, zincd, 'd')
    f = bm.faces.new([bm.verts.new(p) for p in ((-0.42, -0.62, 0.115), (0.42, -0.62, 0.115), (0.42, 0.62, 0.115), (-0.42, 0.62, 0.115))]); f.material_index = pal('#ffffff', 'velux')
    bm = kit('pv'); box(bm, 0, 1, 0.08, 0.14, 0, 1, zincd, 'd', pal('#ffffff', 'solar'))                                # panels on a slope, from their lower edge back (d 0 to 1 out)
    bm = kit('pvt'); V = [(0, 0, 0.14), (1, 0, 0.14), (1, 1.05, 0.5), (0, 1.05, 0.5)]; f = bm.faces.new([bm.verts.new(p) for p in V]); f.material_index = pal('#ffffff', 'solar')  # a row of tilted panels on a flat roof (facing out)
    f = bm.faces.new([bm.verts.new(p) for p in ((1, 1.05, 0.0), (0, 1.05, 0.0), (0, 1.05, 0.5), (1, 1.05, 0.5))]); f.material_index = zincd
    bm = kit('pipe'); cyl(bm, 0.07, -0.5, 0.75, zincd, 6); cyl(bm, 0.11, 0.75, 0.85, zinc, 6)
    bm = kit('vent'); cyl(bm, 0.28, 0, 0.55, zinc, 6); cyl(bm, 0.4, 0.55, 0.72, zincd, 6)
    # the plant on flat roofs: a lift's head, an air handling unit with fans, ducts, rooflights
    bm = kit('lift'); box(bm, -0.5, 0.5, 0, 1, -0.5, 0.5, A_, 'du'); box(bm, -0.53, 0.53, 1.0, 1.05, -0.53, 0.53, pal('#b7b4ac', 'bitu'), 'd')
    bm = kit('ac', (-0.5, -0.5, 1, 1)); box(bm, -0.5, 0.5, 0.14, 1, -0.5, 0.5, pal('#d9dcdd', 'grille'), 'du'); f = bm.faces.new([bm.verts.new(p) for p in ((-0.5, -0.5, 1), (0.5, -0.5, 1), (0.5, 0.5, 1), (-0.5, 0.5, 1))]); f.material_index = pal('#ffffff', 'fan'); box(bm, -0.42, 0.42, 0, 0.14, -0.42, 0.42, dark, 'du')
    bm = kit('duct'); box(bm, 0, 1, 0.25, 0.8, -0.28, 0.28, pal('#c4c9cb', 'metal'), ''); box(bm, 0.1, 0.16, 0, 0.25, -0.2, 0.2, dark, 'du'); box(bm, 0.84, 0.9, 0, 0.25, -0.2, 0.2, dark, 'du')
    bm = kit('dome'); box(bm, -0.55, 0.55, 0, 0.3, -0.55, 0.55, pal('#d6d8d6'), 'du'); T = [bm.verts.new((x, y, 0.3)) for x, y in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))]; U = [bm.verts.new((x * 0.55, y * 0.55, 0.52)) for x, y in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))]; gl = pal('#cfe3ea')
    for k in range(4): bm.faces.new([T[k], T[(k + 1) % 4], U[(k + 1) % 4], U[k]]).material_index = gl
    bm.faces.new(U).material_index = gl
    bm = kit('skyl'); gr = pal('#a9c6d0', 'glassr'); box(bm, 0, 1, 0, 0.3, -1.0, 1.0, zinc, 'du'); V = [bm.verts.new(p) for p in ((0, -1, 0.3), (1, -1, 0.3), (1, 0, 0.95), (0, 0, 0.95), (1, 1, 0.3), (0, 1, 0.3))]  # a ridged rooflight, 1 m of it
    for q in ((0, 1, 2, 3), (3, 2, 4, 5)): bm.faces.new([V[i] for i in q]).material_index = gr
    for q in ((0, 3, 5), (1, 4, 2)): bm.faces.new([V[i] for i in q]).material_index = zinc
    # a roof terrace: railing (a metre), planter, table and chairs, a parasol, a lounger
    bm = kit('trail'); box(bm, 0, 1, 1.0, 1.05, -0.025, 0.025, iron, ''); box(bm, 0, 1, 0.5, 0.53, -0.015, 0.015, iron, ''); box(bm, 0, 0.05, 0, 1.0, -0.025, 0.025, iron, 'du')
    bm = kit('plant'); box(bm, -0.5, 0.5, 0, 0.45, -0.25, 0.25, pal('#8d8478'), 'du')
    for x, r, hh in ((-0.3, 0.3, 0.75), (0.02, 0.36, 1.0), (0.32, 0.28, 0.8)): cyl(bm, r, 0.4, 0.4 + hh * 0.55, fol, 6, x, 0, r * 0.9); cyl(bm, r * 0.9, 0.4 + hh * 0.55, 0.4 + hh, fol, 6, x, 0, r * 0.35)
    bm = kit('tabl'); box(bm, -0.6, 0.6, 0.7, 0.76, -0.4, 0.4, pal('#cdb898'), ''); box(bm, -0.05, 0.05, 0, 0.7, -0.05, 0.05, iron, 'du')
    for x, d in ((-0.35, -0.75), (0.35, -0.75), (-0.35, 0.75), (0.35, 0.75)): box(bm, x - 0.2, x + 0.2, 0.42, 0.47, d - 0.2, d + 0.2, pal('#8a6d4f'), 'd'); s = 0.2 if d > 0 else -0.2; box(bm, x - 0.2, x + 0.2, 0.45, 0.88, d + s - 0.02, d + s + 0.02, pal('#8a6d4f'), 'd')
    bm = kit('paras'); cyl(bm, 0.03, 0, 2.2, iron, 5); cyl(bm, 1.45, 2.1, 2.6, B_, 8, 0, 0, 0.04)
    bm = kit('strip'); box(bm, 0, 1, 0, 0.07, 0, 1, A_, 'd')                                                         # a light strip across a planted roof
    bm = kit('patch'); box(bm, 0, 1, 0, 0.045, 0, 1, A_, 'd')

# ---------------------------------------------------------------- the buildings
PUT = collections.defaultdict(list); RUN = collections.defaultdict(list)
C2 = lambda a, bb=0: a | (bb << 12)
def seg_dist(x, z, line):
    m = 1e9
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); m = min(m, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t))
    return m

class Builder:
    def __init__(self, b, L, W, key, rnd):
        self.b, self.L, self.W, self.key, self.rnd = b, L, W, key, rnd; self.at, self.occ, self.roads, self.line = W['at'], W['occ'], W['roads'], W['line']
        self.S = STYLE[L['st']]; self.g0 = b['g0']; self.me = b['id']; self.nwin = 0
        self.near = min(seg_dist(x, z, self.line) for x, z in b['foot'] + [b['mid']]) < NEAR
        self.faces = shell_of(b, self.at); self.roofs = [f for f in self.faces if f.kind in ('flat', 'slope')]
        self.used = []  # what stands on the roofs already: (x, z, r)
        e = max(zip(b['foot'], b['foot'][1:] + b['foot'][:1]), key=lambda s: math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1])); self.yaw = math.atan2(-(e[1][1] - e[0][1]), e[1][0] - e[0][0])
    def put(self, k, p, yaw, sx=1.0, sy=1.0, sz=1.0, sh=0.0, c=0): PUT[(self.key, k)].append((p[0], p[1], p[2], yaw, sx, sy, sz, sh, c))
    def run(self, k, p, yaw, step, n, c=0, sx=1.0, sy=1.0, sz=1.0):
        if n > 0: RUN[(self.key, k)].append((p[0], p[1], p[2], yaw, sx, sy, sz, 0, c, step, n))
    def own(self, x, z):
        h = [f.h(x, z) for f in self.roofs if f.has(x, z)]; return max(h) if h else None
    def cov(self, P, t, y, d=0.45):
        """is a wall's point (t along it, y; d m before it) behind a neighbour's wall or inside this building's own next part?
        That is looked for 1 m further out: the model's eaves stand up to 0.8 m over the walls they shade"""
        x, _, z = P(t, 0, d); a, _, c = P(t, 0, d + 1.0); h = self.own(a, c)
        return h is not None and h > y + 0.1 or self.occ.covered(x, z, y, self.me)

    # ---- the roofs: what each plane is made of
    def materials(self):
        L, b = self.L, self.b; groups = collections.defaultdict(list)
        for f in self.roofs: groups['f' if f.kind == 'flat' else 'r'].append(f)
        self.eave = self.levels()
        for g, fs in groups.items():
            hand = L.get(g)
            if not hand:
                P = [Polygon(f.xz).buffer(0) for f in fs if f.A > 2]; U = unary_union(P).buffer(-0.5) if P else Polygon()
                if U.is_empty and P: U = unary_union(P)
                c = roof_colour(b['id'], g, U) if not U.is_empty and U.area > 3 else None
                hand = roof_mat(c, g == 'f') if c else (('gravel', '#a8a49a') if g == 'f' else ('tile', '#84695a'))
            for f in fs: f.mat, f.col = drawn(*hand)
        # a small flat among pitched roofs: a terrace here and there; the dormers' own roofs
        for f in self.roofs:
            top = f.y0 > self.eave - 0.4
            if L['pitched'] and f.kind == 'slope' and f.A < 9 and L.get('d'): f.mat, f.col = drawn(*L['d'])
            elif L['pitched'] and f.kind == 'flat' and f.A < 6: f.mat, f.col = ('seam', '#8d969c')
            elif self.near and f.kind == 'flat' and 9 < f.A < 90 and L['st'] in ('old', 'jug', 'villa', 'post') and f.y0 > self.g0 + 6 and self.rnd.random() < 0.55:
                f.mat, f.col = [('deck', '#a98560'), ('paver', '#b9b2a4'), ('paver', '#c6bfb0')][int(self.rnd.random() * 3)]; f.role = 'terrace'
            if f.mat in ('deck', 'paver'): f.role = 'terrace'
            if L.get('green') and f.kind == 'flat' and f.A > 9: f.role = 'terrace'
            f.c = pal(f.col, MATS[f.mat][1])
    def levels(self):
        """the height the main walls end at: the median top of the walls that stand on the ground, by their width"""
        W = []
        for f in self.faces:
            if f.kind != 'wall' or f.A < 4 or f.y0 > self.g0 + 1.5: continue
            w = math.hypot(f.bb[2] - f.bb[0], f.bb[3] - f.bb[1]); tops = sorted(q[1] for q in f.p); W.append((tops[-2] if len(tops) > 1 else tops[-1], w))
        if not W: return self.b['top']
        W.sort(); t = sum(w for _, w in W) / 2; s = 0
        for y, w in W:
            s += w
            if s >= t: return y
        return W[-1][0]

    # ---- the walls
    def walls(self):
        L, S, b, g0, rnd = self.L, self.S, self.b, self.g0, self.rnd
        cell = L.get('cell') or S['wall']; wall = pal(L['w'], cell); trim = pal(L['t'] or L['w']); H = self.eave - g0
        attic = pal(shade(L['w'], 0.96), cell); box_ = pal(mix(L['w'], '#aeb3b5', 0.6), 'metal'); under = pal(shade(L['w'], 0.8))
        gf, fh = S['gf'], S['fh']
        if L['st'] == 'church': nf = 1
        elif H < gf + 0.62 * fh: gf, nf = max(2.4, H), 0
        else:
            nf = max(1, int(round((H - gf - 0.1) / fh))); fh = max(0.84 * fh, min(1.18 * fh, (H - gf - 0.1) / nf))
        self.fl = [g0] + [g0 + gf + k * fh for k in range(nf + 12)]; self.gf, self.fh, self.nf = gf, fh, nf
        dorm = pal(mix(L['t'] or L['w'], '#ffffff', 0.3)); cheek = None
        if L.get('d'): cheek = pal(L['d'][1], MATS[L['d'][0]][1])
        rf = next((f for f in sorted(self.roofs, key=lambda f: -f.A) if f.kind == 'slope'), None)
        if cheek is None and rf: cheek = pal(shade(rf.col, 0.9), MATS[rf.mat][1]) if rf.mat != 'glass' else trim
        for f in self.faces:
            if f.kind == 'under': f.c = under; continue
            if f.kind != 'wall': continue
            f.c = wall
            if f.y0 > self.eave - 0.6 and self.L['pitched']:
                # over the eaves: a dormer (its front, its cheeks) or a gable's, a lift head's wall
                if f.A < 12: self.dormer(f, dorm, cheek if cheek is not None else trim); continue
                f.c = attic
            elif f.y0 > g0 + 4 and f.A < 60 and f.y0 > self.eave - 0.6: f.c = box_; self.attic(f); continue
            if f.A >= 3: self.facade(f, wall, trim)
    def frame(self, f):
        """a wall's own frame: its outline as (t along to the right seen from outside, y), its yaw, and the point at (t, y, d out)"""
        nx, nz = f.n[0], f.n[2]; l = math.hypot(nx, nz) or 1; nx /= l; nz /= l; tx, tz = nz, -nx; o = f.p[0]
        poly2 = [((q[0] - o[0]) * tx + (q[2] - o[2]) * tz, q[1]) for q in f.p]
        return poly2, math.atan2(nx, nz), (lambda t, y, d=0.0: (o[0] + tx * t + nx * d, y, o[2] + tz * t + nz * d))
    def dormer(self, f, front, cheek):
        p, yaw, P = self.frame(f); ts = [q[0] for q in p]; ys = [q[1] for q in p]; W, H = max(ts) - min(ts), max(ys) - min(ys)
        # a cheek: a triangle or a sliver against the slope; a front: about as high as it is wide, its foot level
        foot = [q for q in p if q[1] < min(ys) + 0.06]; level = max(q[0] for q in foot) - min(q[0] for q in foot) > 0.7 * W if len(foot) > 1 else False
        if not level or W < 0.7 or H < 0.7: f.c = cheek; return
        f.c = front
        if not self.near: 
            if W > 1 and H > 0.9 and inside_rect(p, min(ts) + 0.2, max(ts) - 0.2, min(ys) + 0.2, min(ys) + 0.8): self.put('dw', P(min(ts) + W * 0.18, min(ys) + 0.2), yaw, W * 0.64, min(1.3, H * 0.62))
            return
        n = max(1, int(round(W / 1.7))) if W > 2.4 else 1; y0 = min(ys) + min(0.35, H * 0.2); m = 0.16
        for h in (min(1.5, H - 0.45), H * 0.55, H * 0.4):
            w = (W - m * (n + 1)) / n
            if h < 0.45 or w < 0.4: continue
            ok = [inside_rect(p, min(ts) + m + k * (w + m), min(ts) + m + k * (w + m) + w, y0, y0 + h) and not self.cov(P, min(ts) + m + k * (w + m) + w / 2, y0 + h * 0.5, 0.3) for k in range(n)]
            if any(ok):
                for k in range(n):
                    if ok[k]: self.put('dw', P(min(ts) + m + k * (w + m), y0), yaw, w, h); self.nwin += 1
                break
    def attic(self, f):
        """a lift's head or a set-back floor on a flat roof: a band of windows if it is long and high enough"""
        p, yaw, P = self.frame(f); ts = [q[0] for q in p]; ys = [q[1] for q in p]; W, H = max(ts) - min(ts), max(ys) - min(ys)
        if not self.near or W < 5 or H < 2.3: return
        n = int((W - 1) / 1.6); w = (W - 1) / n; h = min(1.9, H - 0.8)
        for k in range(n):
            t = min(ts) + 0.5 + k * w
            if inside_rect(p, t, t + w - 0.1, min(ys) + 0.4, min(ys) + 0.4 + h) and not self.cov(P, t + w / 2, min(ys) + 1, 0.4): self.put('pm', P(t, min(ys) + 0.4), yaw, w - 0.1, h); self.nwin += 1

    def facade(self, f, wall, trim):
        L, S, g0, rnd, at = self.L, self.S, self.g0, self.rnd, self.at; st = L['st']
        p, yaw, P = self.frame(f); ts = [q[0] for q in p]; ys = [q[1] for q in p]; t0, t1, zb, zt = min(ts), max(ts), min(ys), max(ys); W = t1 - t0
        def gnd(t): x, _, z = P(t, 0, 0.3); g = at(x, z); return g if g == g else g0
        cov = lambda t, y, d=0.45: self.cov(P, t, y, d)
        mx, _, mz = P((t0 + t1) / 2, 0); near = self.near and seg_dist(mx, mz, self.line) < FULL + W / 4
        ox, _, oz = P((t0 + t1) / 2, 0, 2.5); street = near and street_dist(ox, oz, self.roads) < STREET
        ground = zb < g0 + 1.5; base = None; gl = max(g0, gnd((t0 + t1) / 2)) if ground else zb
        free = lambda y: not cov((t0 + t1) / 2, y) or not cov(t0 + W * 0.2, y) or not cov(t0 + W * 0.8, y)
        if not free(min(zt - 0.5, g0 + 4)) and not free(zt - 0.5): return
        shopst = near and street and L.get('shops', 1700 < self.b['s'] < 3700 and st in ('old', 'jug', 'post', 'band', 'stone') and L['kind'] != 'church')
        # the ground floor's band, the plinth, the string courses, the corner stones
        dgf = 0.0; fl = self.fl
        if ground and near and S.get('base') and W > 1.2:
            for a, c in spans(p, min(zt - 0.1, fl[1] - 0.4)):
                if c - a < 0.8 or cov((a + c) / 2, fl[1] - 0.6): continue
                g = min(gnd(a), gnd(c), gnd((a + c) / 2)) - 0.5
                if min(zt, fl[1]) - g < 1.4: continue  # (the ground is up to the first floor there)
                self.put('base', P(a, g), yaw, c - a, min(zt, fl[1]) - g, c=pal(mix(L['w'], L['t'], 0.55), S['base'])); dgf = 0.05
        elif ground and near and st in ('old', 'church', 'shed', 'post', 'brick') and W > 0.8:
            for a, c in spans(p, g0 + 0.5):
                if c - a < 0.5 or cov((a + c) / 2, g0 + 1.2): continue
                g = min(gnd(a), gnd(c), gnd((a + c) / 2)) - 0.5; top = max(gnd(a), gnd(c)) + 0.55
                if top < zt: self.put('plinth', P(a, g), yaw, c - a, top - g)
        if near and S['band'] and W > 1.2:
            for k in range(1, len(fl) if S['band'] == 2 else 2):
                if fl[k] > zt - 1.5 or fl[k] > self.eave - 1: break
                for a, c in spans(p, fl[k] + 0.1):
                    if c - a > 0.8 and gnd((a + c) / 2) < fl[k] - 0.5 and not cov((a + c) / 2, fl[k]): self.put('band', P(a, fl[k] - 0.14), yaw, c - a, 1.0 if k == 1 else 0.75, c=trim)
        if near and S.get('quoin') and W > 3.5 and zt - gl > 5:
            for nm, t in (('quol', t0), ('quor', t1)):
                s = 0.12 if nm == 'quol' else -0.12; tops = [c2 for a2, c2 in self.vspans(p, t + s)]
                if not tops: continue
                y = max(gl, fl[1] + 0.2 if dgf else gl); n = int((min(max(tops), self.eave) - 0.5 - y) / 3); 
                if n < 1 or cov(t + s * 2, y + 2) or cov(t - s * 3, y + 2, -0.3) and cov(t - s * 3, y + 2, 0.3) : continue
                sy = (min(max(tops), self.eave) - 0.5 - y) / (3 * n)
                for k in range(n): self.put(nm, P(t, y + 3 * sy * k), yaw, 1, sy, c=trim)
        if S['win'][0] is None or W < 1.3: return
        # shops along a street, else a door
        shops = False
        if shopst and ground:
            gt = fl[1] - 0.62
            for a, c in spans(p, g0 + 1.4):
                a += 0.45; c -= 0.45
                if c - a < 2.0: continue
                nu = max(1, int(round((c - a) / (3.9 if st in ('old', 'jug', 'stone') else 5.2)))); w = (c - a) / nu; dr = int(rnd.random() * nu)
                for k in range(nu):
                    u0, u1 = a + k * w + 0.22, a + (k + 1) * w - 0.22; g = max(gnd(u0), gnd(u1), gnd((u0 + u1) / 2)); y0 = g + 0.4
                    if gt - y0 < 1.6 or not inside_rect(p, u0, u1, y0 - 0.1, gt + 0.15) or cov((u0 + u1) / 2, y0 + 1) or cov(u0 + 0.2, y0 + 1) or cov(u1 - 0.2, y0 + 1): continue
                    if k == dr and nu > 1 and u1 - u0 > 1.4 and st in ('old', 'jug', 'stone'):
                        self.put('door', P((u0 + u1) / 2, g), yaw, 1, min(1.15, (gt - g) / 2.65), c=trim); shops = True; continue
                    self.put('riser', P(u0, g - 0.4), yaw, u1 - u0, 0.8); self.put('shop', P(u0, y0), yaw, u1 - u0, gt - y0); self.put('shopf', P(u0, gt), yaw, u1 - u0, c=C2(0, pal(shade(L['awn'], 0.72)) if rnd.random() < 0.5 else pal('#5a554d')))
                    nm = int((u1 - u0) / 1.7)
                    for j in range(1, nm + 1): self.put('smull', P(u0 + (u1 - u0) * j / (nm + 1), y0), yaw, 1.0, gt - y0)
                    if rnd.random() < 0.45: self.put('awn', P(u0 - 0.1, gt + 0.2), yaw, u1 - u0 + 0.2, 1.0, c=C2(0, pal(L['awn'], 'awn')))
                    shops = True
        # the windows, floor by floor on one row of bays
        if st in ('band', 'grid', 'glass', 'slat'): return self.modern(f, p, yaw, P, gnd, cov, near, shops, trim)
        kinds = S['win'] if near else (S['win'][3],) * 4
        bay = S['bay'] if near else max(S['bay'], 2.6)
        if st == 'church': bay = max(4.2, bay)
        n = max(1, int((W - 0.7) / bay)); step = W / n; door = None
        if near and street and ground and not shops and st in ('old', 'jug', 'villa', 'post', 'stone') and W > 4: door = n // 2
        balc = set()
        if near and st in ('jug', 'post', 'villa') and n >= 3 and self.nf >= 2 and rnd.random() < S['balc'] + (0.3 if st == 'post' else 0): balc = {n // 2} if n < 6 or rnd.random() < 0.4 else {1, n - 2}
        c0 = C2(trim); sc = C2(0, pal(L['sh'], 'louv')) if L['sh'] else None; shut = sc is not None and near and st in ('old', 'villa')
        for k in range(len(fl)):
            if k == 0 and (shops or not ground): continue
            nm = kinds[0 if k == 0 else 1 if k == 1 else 2]; hw, z0, z1 = KW[nm]; ys = fl[k] + S['sill'] * (1.15 if k == 0 else 1)
            if ys + 1.0 > zt: break
            if st == 'church' and k > 0: break
            sy = 1.0
            room = (fl[k + 1] if k + 1 < len(fl) else fl[k] + self.fh) - ys - 0.32
            if st == 'church': room = self.eave - ys - 0.9
            sy = max(0.72, min(1.15 if st != 'church' else 1.6, room / z1)) if room < z1 or st in ('stone', 'church') else 1.0
            z1s = z1 * sy; ok = []
            for j in range(n):
                t = t0 + step * (j + 0.5); y = ys
                if k == 0 and j == door:
                    g = gnd(t)
                    if g < fl[1] - 2.6 and inside_rect(p, t - 0.8, t + 0.8, max(g, zb) + 0.05, g + 2.6) and not cov(t, g + 1.2): self.put('door', P(t, g, dgf), yaw, 1, 1, c=trim); ok.append(False); continue
                g = max(gnd(t - hw), gnd(t + hw))
                ok.append(g < ys - 0.3 and inside_rect(p, t - hw, t + hw, ys + z0, ys + z1s + 0.04) and not cov(t, ys + 0.7) and not cov(t - hw + 0.1, ys + 0.7, 0.35) and not cov(t + hw - 0.1, ys + 0.7, 0.35))
            j = 0; d = dgf if k == 0 and nm != 'wr' else 0.0
            if nm == 'wr' and not dgf: d = -0.05
            while j < n:
                if not ok[j]: j += 1; continue
                i = j
                while i + 1 < n and ok[i + 1]: i += 1
                self.run(nm, P(t0 + step * (j + 0.5), ys, d), yaw, step, i - j + 1, c0, 1, sy); self.nwin += i - j + 1
                if shut and (k > 0 or st == 'old') and nm in ('wo', 'wb') and step > 2.1: self.run('shut', P(t0 + step * (j + 0.5), ys), yaw, step, i - j + 1, sc, 1, sy * (1.1 if nm == 'wb' else 1))
                if k >= 1 and k < self.nf + (0 if self.L['pitched'] else 1):
                    for q in range(j, i + 1):
                        if q in balc and not (st != 'post' and k == self.nf - 0 and self.nf > 3 and False): self.put('balp' if st == 'post' else 'balc', P(t0 + step * (q + 0.5), fl[k] + 0.12), yaw, 1, 1, c=C2(pal(mix(L['w'], '#ffffff', 0.3))))
                j = i + 1
    def vspans(self, p, t):
        q = [(b, a) for a, b in p]; return spans(q, t)
    def modern(self, f, p, yaw, P, gnd, cov, near, shops, trim):
        """bands of windows, a grid of fins and slabs, a curtain wall"""
        L, S, fl, st = self.L, self.S, self.fl, self.L['st']; ts = [q[0] for q in p]; t0, t1, zt, zb = min(ts), max(ts), max(q[1] for q in p), min(q[1] for q in p); W = t1 - t0
        bay = S['bay'] if near else S['bay'] * 2; m = 0.35 if st != 'glass' else 0.05; n = max(1, int(round((W - 2 * m) / bay))); w = (W - 2 * m) / n
        if W < 1.6: return
        for k in range(len(fl)):
            if k == 0 and (shops or zb > self.g0 + 1.5): continue
            y = fl[k]; up = (fl[k + 1] if k + 1 < len(fl) else y + self.fh); ys = y + S['sill']; h = up - ys - (0.42 if st in ('band', 'slat') else 0.3 if st == 'grid' else 0.12)
            if y + 1.9 > zt: break
            h = min(h, zt - ys - 0.35)
            if h < 0.6: continue
            ok = []
            for j in range(n):
                a = t0 + m + j * w; ok.append(max(gnd(a), gnd(a + w)) < ys - 0.1 + (0.3 if k == 0 else 0) and inside_rect(p, a, a + w, ys - 0.03, ys + h + 0.03) and not cov(a + w / 2, ys + h * 0.5) and not cov(a + 0.1, ys + h * 0.5) and not cov(a + w - 0.1, ys + h * 0.5))
            j = 0
            while j < n:
                if not ok[j]: j += 1; continue
                i = j
                while i + 1 < n and ok[i + 1]: i += 1
                q = i - j + 1; a = t0 + m + j * w; self.run('pm', P(a + 0.03, ys), yaw, w, q, 0, w - 0.06, h); self.nwin += q
                if near and st in ('band', 'glass', 'slat'): self.run('mull', P(a, ys), yaw, w, q + 1, C2(trim), 1, h)
                if near and st == 'grid': self.run('fin', P(a, y), yaw, w, q + 1, C2(trim), 1, up - y)
                if near and st in ('grid', 'band') and k > 0: self.put('slab', P(a - 0.1, y - 0.2 if st == 'grid' else ys - 0.12), yaw, q * w + 0.2, 1.0 if st == 'grid' else 0.4, 1.0 if st == 'grid' else 0.4, c=C2(trim))
                j = i + 1

    # ---- along the roofs' edges: main cornices under the eaves, railings round terraces
    def cornices(self):
        L, S = self.L, self.S; corn = S.get('corn'); c = pal(L['t'] or L['w'])
        if not self.near: return
        for f in self.roofs:
            n = len(f.p)
            for i in range(n):
                a, b = f.p[i], f.p[(i + 1) % n]; Le = math.hypot(b[0] - a[0], b[2] - a[2]); k = f.cls[i][0]
                if Le < 0.9 or abs(a[1] - b[1]) > 0.06: continue
                o = (-(b[2] - a[2]) / Le, (b[0] - a[0]) / Le); mx, mz = (a[0] + b[0]) / 2, (a[2] + b[2]) / 2
                if f.has(mx + o[0] * 0.05, mz + o[1] * 0.05): o = (-o[0], -o[1])
                yaw = math.atan2(o[0], o[1]); tx, tz = o[1], -o[0]; s = a if (b[0] - a[0]) * tx + (b[2] - a[2]) * tz > 0 else b
                at_ = lambda t, y, d=0.0: (s[0] + tx * t + o[0] * d, y, s[2] + tz * t + o[1] * d)
                if corn and k in ('eave', 'rim') and a[1] > self.g0 + 6 and a[1] > self.eave - 3 and f.A > 14:
                    y = a[1] - (0.66 if k == 'eave' else 0.7); self.put('corn', at_(-0.1, y), yaw, Le + 0.2, 1, c=c)
                    if Le > 1.5: m = int(Le / 0.75); self.run('modl', at_(Le / m / 2, y), yaw, Le / m, m, c)
                if f.role == 'terrace' and k in ('rim', 'eave') and Le > 0.9:
                    m = max(1, int(round(Le / 1.0)))
                    if f.A >= 9: self.run('trail', at_(0, a[1] + 0.28, -0.12), yaw, Le / m, m, 0, Le / m)

    # ---- what stands on the roofs
    def clear(self, x, z, r):
        if any(math.hypot(x - a, z - b) < r + q for a, b, q in self.used): return False
        self.used.append((x, z, r)); return True
    def on(self, f, x, z, r):
        """a disc of radius r lies wholly on the plane, and nothing else of the roof stands over it"""
        if not all(f.has(x + r * math.cos(a), z + r * math.sin(a)) for a in (0, 0.785, 1.571, 2.356, 3.142, 3.927, 4.712, 5.498)): return False
        y = f.h(x, z); return not any(g is not f and g.has(x, z) and g.h(x, z) > y + 0.15 for g in self.roofs)
    def spots(self, f, step, r, jit=0.25):
        """points on a grid along the plane's own direction (its contour, or the building's), those with r m free round them"""
        yaw = self.dirof(f); ux, uz = math.cos(yaw), -math.sin(yaw); vx, vz = math.sin(yaw), math.cos(yaw); out = []
        T = [q[0] * ux + q[1] * uz for q in f.xz]; U = [q[0] * vx + q[1] * vz for q in f.xz]; k = max(0.3, f.n[1]); su = step if isinstance(step, tuple) else (step, step * k)
        nt = max(1, int((max(T) - min(T)) / su[0])); nu = max(1, int((max(U) - min(U)) / su[1]))
        for j in range(nu):
            for i in range(nt):
                t = min(T) + (max(T) - min(T)) * (i + 0.5 + (self.rnd.random() - 0.5) * jit) / nt; u = min(U) + (max(U) - min(U)) * (j + 0.5 + (self.rnd.random() - 0.5) * jit) / nu
                x, z = ux * t + vx * u, uz * t + vz * u
                if self.on(f, x, z, r): out.append((x, z))
        return out
    def dirof(self, f): return self.yaw if f.kind == 'flat' else math.atan2(f.n[0], f.n[2])
    def furniture(self):
        L, S, b, rnd = self.L, self.S, self.b, self.rnd; st = L['st']
        if st == 'church' and b['id'] != 7022: bp = []
        else: bp = bumps(b, self.own) if self.near or b['dline'] < 95 else []
        wallc = pal(mix(L['w'], '#b9a99a', 0.35), 'plaster'); brick = pal('#9c5a44', 'brick'); grey = pal('#b9bdbd', 'metal'); nch = 0; big = [f for f in self.roofs if f.A > 10]
        for x, z, w, l, yaw, h, y in bp:
            f = next((f for f in self.roofs if f.has(x, z) and abs(f.h(x, z) - y) < 1.2), None)
            if f is None or not self.clear(x, z, max(0.5, min(w, l) / 2)): continue
            if f.kind == 'slope' and f.mat in ('tile', 'pan', 'slate'):
                if max(w, l) > 3.4 or f.A < 8: continue
                q = (yaw - self.yaw + math.pi / 4) % (math.pi / 2) - math.pi / 4
                self.put('chip' if rnd.random() < 0.6 else 'chim', (x, f.h(x, z), z), yaw if abs(q) > 0.2 else yaw - q, max(0.55, min(1.6, w - 0.2)), max(0.8, min(2.0, h)), max(0.5, min(1.5, l - 0.2)), c=brick if (b['id'] * 7) % 10 < 4 else wallc); nch += 1
            elif f.kind == 'flat':
                if f.role == 'terrace' and w * l < 5: continue
                if w * l > 4.4 and h > 1 and w > 1.4 and l > 1.4: self.put('lift', (x, f.h(x, z), z), yaw, w - 0.2, min(4.0, h), l - 0.2, c=wallc if rnd.random() < 0.5 else grey); self.used.append((x, z, max(w, l) / 2))
                elif (min(w, l) > 0.9 or h > 1) and rnd.random() < 0.6: self.put('lift', (x, f.h(x, z), z), yaw, max(0.8, min(2.4, w)), max(0.6, min(1.5, h)), max(0.8, min(2.4, l)), c=grey)
                elif min(w, l) > 0.9 or h > 1: self.put('ac', (x, f.h(x, z), z), yaw, max(0.8, min(2.1, w)), max(0.7, min(1.7, h)), max(0.8, min(2.1, l)))
                else: self.put('vent', (x, f.h(x, z), z), yaw, 1, max(0.8, min(2, h / 0.72)), 1)
        if not self.near: return
        for f in self.roofs:
            y = lambda x, z: f.h(x, z); yaw = self.dirof(f)
            if f.kind == 'slope' and f.mat in ('tile', 'pan', 'slate') and f.A > 14 and f.n[1] > 0.55 and f.y0 > self.g0 + 4 and st != 'church':
                tan = math.sqrt(1 - f.n[1] ** 2) / f.n[1]; cs = f.n[1]
                if L.get('solar') and f.A > 40:
                    for x, z in self.spots(f, (3.0, 2.4 * cs), 1.5, 0): self.put('pv', (x - math.cos(yaw) * 1.45, y(x, z), z + math.sin(yaw) * 1.45), yaw, 2.9, 1, 2.2 * cs, tan); self.used.append((x, z, 1.4))
                    continue
                P = self.spots(f, 3.3, 0.85); rnd.shuffle(P); k = int(len(P) * (0.16 if st in ('old', 'jug') else 0.1) + rnd.random())
                for x, z in P[:k]:
                    if self.clear(x, z, 0.9): self.put('velux', (x, y(x, z), z), yaw, 1, 1, cs, tan)
                if not nch and f.A > 34 and rnd.random() < 0.7:
                    for x, z in P[k:]:
                        if self.clear(x, z, 0.8): self.put('chip', (x, y(x, z), z), self.yaw, 0.9 + rnd.random() * 0.4, 1.1, 0.7, c=brick if rnd.random() < 0.4 else wallc); nch += 1; break
                for x, z in P[k + 1:k + 1 + int(f.A / 45 + rnd.random())]:
                    if self.clear(x, z, 0.3): self.put('pipe', (x, y(x, z), z), 0)
            elif f.kind == 'flat' and f.role == 'terrace' and f.A >= 9:
                P = self.spots(f, 1.7, 0.75); rnd.shuffle(P); k = 0
                for x, z in P:
                    r = rnd.random(); lim = 3 + int(f.A / 14)
                    if k >= lim: break
                    if r < 0.62:
                        if self.clear(x, z, 0.7): self.put('plant', (x, y(x, z), z), yaw + (math.pi / 2 if rnd.random() < 0.5 else 0), 1, 0.9 + rnd.random() * 0.5); k += 1
                    elif f.A > 14 and self.on(f, x, z, 1.3) and self.clear(x, z, 1.3):
                        self.put('tabl', (x, y(x, z), z), yaw); k += 1
                        if rnd.random() < 0.6: self.put('paras', (x, y(x, z), z), 0, 1, 1, 1, c=C2(0, pal(['#e9dfca', '#c65b4a', '#efe9dc', '#7d9a6a'][int(rnd.random() * 4)])))
            elif f.kind == 'flat' and f.A > 22 and f.mat not in ('glass', 'copper') and f.y0 > self.g0 + 2.6: self.flatroof(f, y, yaw)
    def flatroof(self, f, y, yaw):
        L, rnd = self.L, self.rnd; ux, uz, vx, vz = math.cos(yaw), -math.sin(yaw), math.sin(yaw), math.cos(yaw)
        if L.get('strips') and f.A > 200:  # light strips across a planted roof
            U = [q[0] * ux + q[1] * uz for q in f.xz]; u = min(U) + 2
            while u < max(U) - 1:
                pr = [((q[0] * vx + q[1] * vz), (q[0] * ux + q[1] * uz)) for q in f.xz]
                for a, c in spans(pr, u):
                    if c - a > 3: self.put('strip', (ux * u + vx * (a + 1), y(ux * u + vx * a, uz * u + vz * a), uz * u + vz * (a + 1)), yaw, 0.32, 1, c - a - 2, c=pal('#d6d3c9'))
                u += L['strips']
        if L.get('sky'):
            P = self.spots(f, 9.0, 2.6, 0); rnd.shuffle(P)
            for x, z in P[:L['sky']]:
                if self.clear(x, z, 2.3): self.put('skyl', (x - ux * 1.9, y(x, z), z - uz * 1.9), yaw, 3.8, 1, 1.1)
        if L.get('sol'):
            P = sorted(self.spots(f, (3.2, 1.75), 1.75, 0), key=lambda q: q[0] * vx + q[1] * vz)
            for x, z in P[:int(len(P) * L['sol'])] if L['sol'] < 1 else P:
                if not any(math.hypot(x - a, z - b_) < 1.4 + q for a, b_, q in self.used): self.put('pvt', (x - ux * 1.55, y(x, z), z - uz * 1.55), yaw, 3.1); self.used.append((x, z, 0.9))
        if L.get('blocks') and f.A > 200:
            P = self.spots(f, 11, 5, 0); rnd.shuffle(P)
            for x, z in P[:L['blocks']]:
                for j in range(5): self.put('pvt', (x - ux * 3.6 + vx * (j * 1.6 - 3.2), y(x, z), z - uz * 3.6 + vz * (j * 1.6 - 3.2)), yaw, 7.2)
                self.used.append((x, z, 5))
        P = self.spots(f, 4.6, 1.3); rnd.shuffle(P); k = min(len(P), int(f.A / 85 + rnd.random() + (L.get('ac', 0) if f.A > 150 else 0)))
        for x, z in P[:k]:
            r = rnd.random()
            if r < 0.3 or L.get('ac') and r < 0.7:
                if self.clear(x, z, 1.1): self.put('ac', (x, y(x, z), z), yaw, 1.4 + rnd.random() * 1.2, 1.1 + rnd.random() * 0.6, 1.2 + rnd.random() * 0.7)
            elif r < 0.62:
                if self.clear(x, z, 0.9): self.put('dome', (x, y(x, z), z), yaw, 1 + rnd.random() * 0.5, 1, 1 + rnd.random() * 0.5)
            elif r < 0.86:
                if self.clear(x, z, 0.5): self.put('vent', (x, y(x, z), z), 0, 0.8 + rnd.random() * 0.5, 0.9 + rnd.random() * 0.7, 1)
            elif self.on(f, x, z, 2.2) and self.clear(x, z, 1.6): self.put('duct', (x - ux * 1.5, y(x, z), z - uz * 1.5), yaw, 3.0)
    def build(self):
        self.materials(); classify(self.faces if self.near or self.b['dline'] < 95 else [], self.occ, self.me)
        for f in self.roofs:
            if f.cls and f.cls[0] is not None: profiles(f, self.L, self.b)
        self.walls(); self.cornices(); self.furniture(); return self.faces

# ---------------------------------------------------------------- export
b64 = lambda b: base64.b64encode(b).decode()
i16 = lambda v: max(-32768, min(32767, int(round(v))))
def tris_of(bm, q):
    """a kit's triangles as (points, index, colour per triangle), points shared within a plane (flat shading)"""
    tm = bm.copy(); bmesh.ops.triangulate(tm, faces=tm.faces[:]); tm.normal_update(); T = []
    for f in tm.faces:
        fk = (f.material_index, round(f.normal.x, 3), round(f.normal.y, 3), round(f.normal.z, 3))
        t = [tuple(int(round(c * q)) for c in (v.co.x, v.co.z, -v.co.y)) for v in f.verts]
        if len(set(t)) < 3: continue
        r = t.index(min(t)); T.append((fk, tuple(t[r:] + t[:r])))
    tm.free(); T.sort(); V, I, C, key = [], [], [], {}
    for fk, t in T:
        for p in t:
            if (p, fk) not in key: key[(p, fk)] = len(V); V.append(p)
            I.append(key[(p, fk)])
        C.append(fk[0])
    return V, I, C

def export(shells, foots, at):
    keys = sorted(set(k for k, *_ in shells) | set(k for k, _ in PUT) | set(k for k, _ in RUN), key=str); used = set(k for _, k in PUT) | set(k for _, k in RUN)
    out = {'pal': PAL, 'prof': PROF, 'flat': sorted(FLAT & used), 'kits': {}, 'ch': []}; ktri = {}
    for name, bm in KITS.items():
        if name not in used: continue
        V, I, C = tris_of(bm, 1000); assert max(C) < 256 and len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, name
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        if name in FITS: out['kits'][name]['fit'] = FITS[name]
        ktri[name] = len(C)
    ntri = nst = 0; nkit = collections.Counter(); byk = collections.defaultdict(list)
    for k, b, B in shells: byk[k].append((b, B))
    for key in keys:
        ys = [q[1] for b, B in byk.get(key, []) for f in B.faces for q in f.p]
        o = [key[0] * CH + CH / 2, round(min(ys), 1) if ys else 20.0, key[1] * CH + CH / 2]; ch = {'o': o}
        if len(key) > 2 and key[2] in OWN: ch['own'] = key[2]
        elif len(key) > 2: ch['fade'] = [[round(v, 2) for v in (*c['a'], *c['b'], c['hw'], min(at(*c['a']), at(*c['b'])) + c['h'])] for c in CUTS[key[2]]]
        P, FF, C, E, BB, vk, nn, last = [], [], [], [], [], {}, 0, (0, 0, 0)
        for b, B in byk.get(key, []):
            nf = 0
            for f in B.faces:
                q, e = [], []
                for p, k in zip(f.p, f.e):
                    v = (i16((p[0] - o[0]) * 100), i16((p[1] - o[1]) * 100), i16((p[2] - o[2]) * 100))
                    if q and v == q[-1]: e[-1] = e[-1] or k; continue
                    q.append(v); e.append(k)
                if len(q) > 1 and q[0] == q[-1]: q.pop(); e.pop()
                if len(q) < 3: continue
                FF.append(len(q))
                for v in q:
                    if v not in vk: vk[v] = nn; nn += 1; FF.append(0); P += [v[j] - last[j] for j in range(3)]; last = v
                    else: FF.append(nn - vk[v])
                C.append(f.c); nf += 1; ntri += len(q) - 2
                if any(e): E += e; nst += sum(2 * len(PROF[k - 1]) // 7 for k in e if k)
                else: E.append(-1)
            BB += [nf, i16(B.yaw * 100)]
        if C: ch.update(p=P, f=FF, c=C, e=E, b=BB)
        for tab, nm, w in ((PUT, 'put', 9), (RUN, 'run', 11)):
            d = {}
            for (k2, kn), rows in sorted(tab.items(), key=lambda q: str(q[0])):
                if k2 != key: continue
                R = []
                for r in rows:
                    x, y, z, yaw, sx, sy, sz, sh, c = r[:9]; yaw = math.atan2(math.sin(yaw), math.cos(yaw))
                    v = [i16((x - o[0]) * 100), i16((y - o[1]) * 100), i16((z - o[2]) * 100), i16(yaw * 1e4), i16(sx * 1000) if abs(sx) < 32 else i16(-sx * 100), i16(sy * 1000) if abs(sy) < 32 else i16(-sy * 100), i16(sz * 1000) if abs(sz) < 32 else i16(-sz * 100), i16(sh * 1000), c]
                    if nm == 'run': v += [i16(r[9] * 1000), r[10]]
                    R.append(v); m = r[10] if nm == 'run' else 1; nkit[kn] += m; ntri += ktri[kn] * m
                R.sort(key=lambda r: (r[3], r[0], r[2], r[1])); a = []; pv = [0] * w
                for r in R: a += [r[i] - pv[i] for i in range(w)]; pv = r
                d[kn] = a
            if d: ch[nm] = d
        out['ch'].append(ch)
    F = []
    for b in foots:
        x0, z0 = round(b['foot'][0][0]), round(b['foot'][0][1]); F += [x0, z0, i16(b['base'] * 10), i16(b['top'] * 10), len(b['foot'])]
        for p in b['foot']: F += [i16((p[0] - x0) * 10), i16((p[1] - z0) * 10)]
    out['foot'] = b64(struct.pack('<%dh' % len(F), *F))
    # the openings, for the colliders: [the building's place in foot, ax, az, bx, bz, hw] (the game leaves the footprint's
    # colliders out inside them and walls their sides where they lie inside the footprint)
    out['cut'] = [[k, *[round(v, 2) for v in (*c['a'], *c['b'], c['hw'])]] for k, b in enumerate(foots) for c in CUTS.get(b['id'], [])]
    print('  '.join('%s %dx%d' % (kn, ktri[kn], m) for kn, m in nkit.most_common()))
    print('chunks', len(keys), 'triangles', ntri, 'and the edges\'', nst, 'colours', len(PAL), 'profiles', len(PROF))
    head = ('// The Zürich city map\'s buildings, generated by tools/zh2_city.py in Blender: %d buildings of Stadt Zürich\'s 3D model (Bauten -\n'
            '// Kombinierte Darstellung heute, LoD2), their walls and roofs with modelled facades, roof edges and roof furniture; the roofs\'\n'
            '// colours measured from SWISSIMAGE 10 cm, what stands on them from swissSURFACE3D. Do not edit by hand. Format: the tool\'s\n'
            '// header. Data © Stadt Zürich (Open Government Data), © swisstopo.\n') % len(shells)
    js = head + 'const ZH2_CITY = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes, gzipped', len(gzip.compress(js.encode())))

# ---------------------------------------------------------------- main
WORK = {}
def one(rid):
    """one building, with the colours and profiles it uses in lists of its own (it may run in a process of its own)"""
    b, L = WORK['B'][rid], WORK['L'][rid]; cx, cz = b['mid']; sv = PAL[:], dict(PALI), PROF[:], dict(PROFI), {k: dict(ROOF.get(k, {})) for k in 'cb'}
    key = (int(math.floor(cx / CH)), int(math.floor(cz / CH))) + ((rid,) if rid in CUTS or rid in OWN else ())  # a building with an opening: a chunk of its own (it fades); one modelled elsewhere (OWN)
    PUT.clear(); RUN.clear(); PROF.clear(); PROFI.clear()
    X = Builder(b, L, WORK['W'], key, random.Random(rid * 104729 + 3)); X.build()
    r = dict(id=rid, key=key, yaw=X.yaw, nwin=X.nwin, faces=[(f.p, f.c, f.e) for f in X.faces], put={k: v for (_, k), v in PUT.items()}, run={k: v for (_, k), v in RUN.items()},
             pal=[tuple(q) for q in PAL], prof=[q[:] for q in PROF], roof={k: {i: v for i, v in ROOF.get(k, {}).items() if i not in sv[4][k]} for k in 'cb'})
    PAL[:] = sv[0]; PALI.clear(); PALI.update(sv[1]); PROF[:] = sv[2]; PROFI.clear(); PROFI.update(sv[3]); PUT.clear(); RUN.clear(); return r

def main():
    global E0g, N0g, Y0g
    t0 = time.time(); D = read_dem(DEM); E0g, N0g, Y0g = D['E0'], D['N0'], D['Y0']; at = D['at']; route = Route(D['route']); line = json.load(open(LINE))
    if os.path.exists(ROOFS) and not opt.get('measure'): ROOF.update(json.load(open(ROOFS)))
    cache = opt.get('cache')  # --cache FILE: the model as read (20 s), kept there for the next run
    if cache and os.path.exists(cache): B, first, new = pickle.load(open(cache, 'rb')); prep = prep_of(D)
    else:
        B, first, new, prep = read_buildings(D, route)
        if cache: pickle.dump((B, first, new), open(cache, 'wb'))
    print('read', round(time.time() - t0, 1), 's'); bld, roads = read_osm(OSM); info = []
    for rid in first + new:
        b = B[rid]
        if b['art'] == 'EO13': continue  # shelters: the tram stops' are the map's own (zh2Stop), the rest OSM's canopies
        ft = b['foot']; cx, cz = sum(p[0] for p in ft) / len(ft), sum(p[1] for p in ft) / len(ft); gs = []
        # the ground floor's level: the terrain's lowest along the footprint (the model's base, h_boden, is the cellar's
        # floor, about 3 m under the street), the base where the terrain doesn't reach
        for (x0, z0), (x1, z1) in zip(ft, ft[1:] + ft[:1]):
            n = max(1, int(math.hypot(x1 - x0, z1 - z0) / 2))
            for k in range(n): g = at(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); gs.append(g) if g == g else None
        b['g0'] = max(b['base'], min(gs)) if gs else b['base']; b['mid'] = (cx, cz); b['s'] = route.along(cx, cz); b['dline'] = min(seg_dist(x, z, line) for x, z in ft + [(cx, cz)])
        info.append(b)
    foots = [B[r] for r in new if B[r]['art'] != 'EO13']; only = {int(v) for v in opt['only'].split(',')} if opt.get('only') else None
    L = {b['id']: looks(b, osm_at(b['foot'], bld), random.Random(b['id'] * 7919 + 1)) for b in info}
    # porches, bays and lift shafts the model holds as buildings of their own: they look as the house they lean on
    for b in info:
        if b['id'] in LOOK or L[b['id']]['area'] > 45: continue
        P = Polygon(b['foot']).buffer(0.25); big = [(P.intersection(Polygon(q['foot']).buffer(0)).area, q['id']) for q in info if q is not b and L[q['id']]['area'] > 90 and math.hypot(q['mid'][0] - b['mid'][0], q['mid'][1] - b['mid'][1]) < 70]
        if big and max(big)[0] > 0.4: q = L[max(big)[1]]; L[b['id']].update({k: q.get(k) for k in ('w', 't', 'cell')}, st=q['st'], sh=0, shops=False, f=('seam', '#9aa2a6'))
    print(len(first), 'and', len(new), 'buildings,', len(info), 'modelled', round(time.time() - t0, 1), 's')
    if opt.get('list'):
        for b in sorted(info, key=lambda b: b['s']): q = L[b['id']]; print('%5d %4.0f m %3.0f off %-5s h %4.1f  %-6s %s %s' % (b['id'], b['s'], b['dline'], b['art'], b['top'] - b['g0'], q['st'], q['w'], q['name']))
        return
    make_kits(); KPAL = PAL[:]; xs = [b['mid'][0] for b in info]; zs = [b['mid'][1] for b in info]
    occ = Occ(B, prep, new, (min(xs), min(zs), max(xs), max(zs))); W = dict(at=at, occ=occ, roads=roads, line=line); shells = []; nw = 0
    todo = [b for b in info if b['id'] not in HAND and (not only or b['id'] in only)]
    # the buildings in parallel: each on its own random numbers, its colours and profiles numbered again in the buildings' order
    done = {}; big = lambda b: b['id'] in CUTS; WORK.update(W=W, L=L, B={b['id']: b for b in todo}); jobs = [b['id'] for b in todo if not big(b)]
    for b in todo:
        if big(b): done[b['id']] = one(b['id'])  # (Blender's boolean keeps threads of its own: not in a fork)
    np_ = int(opt.get('jobs', os.cpu_count() or 1))
    if np_ > 1 and len(jobs) > 8:
        import multiprocessing as mp
        with mp.get_context('fork').Pool(np_) as pool:
            for r in pool.imap_unordered(one, jobs, chunksize=2): done[r['id']] = r
    else:
        for i in jobs: done[i] = one(i)
    for b in todo:
        r = done[b['id']]; key = r['key']; used = {f[1] for f in r['faces']} | {s for q in r['prof'] for s in q[4::7]} | {v for d in (r['put'], r['run']) for rows in d.values() for q in rows for v in (q[8] & 4095, q[8] >> 12)}; cm = [pal(*q) if i in used or i < len(KPAL) else 0 for i, q in enumerate(r['pal'])]; col2 = lambda c: C2(cm[c & 4095], cm[c >> 12])
        pm = [0] + [prof(*[(*s[:4], None if s[4] < 0 else cm[s[4]], *s[5:]) for s in (q[k:k + 7] for k in range(0, len(q), 7))]) for q in r['prof']]
        X = types.SimpleNamespace(yaw=r['yaw'], faces=[types.SimpleNamespace(p=f[0], c=cm[f[1]], e=[pm[e] for e in f[2]]) for f in r['faces']])
        for tab, d in ((PUT, r['put']), (RUN, r['run'])):
            for k, rows in d.items(): tab[(key, k)] += [(*q[:8], col2(q[8]), *q[9:]) for q in rows]
        for k in ('c', 'b'): ROOF.setdefault(k, {}).update(r['roof'].get(k, {}))
        if r['roof'].get('c') or r['roof'].get('b'): ROOF['new'] = True
        nw += r['nwin']; shells.append((key, b, X))
    print('windows', nw, round(time.time() - t0, 1), 's')
    if ROOF.pop('new', None) and not only: open(ROOFS, 'w').write(json.dumps(ROOF, separators=(',', ':'), sort_keys=True).replace('],"', '],\n"') + '\n'); print('wrote', ROOFS)
    export(shells, foots, at); print(round(time.time() - t0, 1), 's')
    if opt.get('blend'): blend(shells)

def blend(shells):
    """the scene as a .blend: the shells and kits, a colour each (the edge profiles are run by the game)"""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; mats = []
    for hx, cell in PAL + [['#ff00ff', 'plain']] * (256 - len(PAL)):
        m = bpy.data.materials.new(hx + ' ' + cell); m.diffuse_color = tuple((v / 255) ** 2.2 for v in rgb(hx)) + (1,); m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = m.diffuse_color; mats.append(m)
    for name, bm in KITS.items():
        me = bpy.data.meshes.new('kit_' + name); bm.to_mesh(me); [me.materials.append(m) for m in mats]; ob = bpy.data.objects.new('kit_' + name, me); ob.hide_render = True
    for key, b, X in shells:
        me = bpy.data.meshes.new('b%d' % b['id']); V, F = [], []
        for f in X.faces: F.append(list(range(len(V), len(V) + len(f.p)))); V += [(q[0], -q[2], q[1]) for q in f.p]
        me.from_pydata(V, [], F); [me.materials.append(m) for m in mats]
        for q, f in zip(me.polygons, X.faces): q.material_index = f.c
        sc.collection.objects.link(bpy.data.objects.new(me.name, me))
    def inst(k, x, y, z, yaw, sx, sy, sz, sh):
        me = bpy.data.meshes.get('kit_' + k); ob = bpy.data.objects.new(k, me); c, s = math.cos(yaw), math.sin(yaw)
        ob.matrix_world = Matrix(((c, s, 0, x), (-(-s), -(c) * -1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))) if False else Matrix.Translation((x, -z, y)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix(((sx, 0, 0, 0), (0, sz, 0, 0), (0, sh * sz, sy, 0), (0, 0, 0, 1))); sc.collection.objects.link(ob)
    for (key, k), rows in PUT.items():
        for r in rows: inst(k, *r[:8])
    for (key, k), rows in RUN.items():
        for r in rows:
            for j in range(r[10]): inst(k, r[0] + r[9] * j * math.cos(r[3]), r[1], r[2] - r[9] * j * math.sin(r[3]), *r[3:8])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])

if __name__ == '__main__': main()
