"""The Zürich city map's buildings from the turn onto Rämistrasse to the finish, modelled in Blender: writes
src/c9_zurich2_city.js (ZH2_CITY).

    sh data/zurich/fetch.sh                                   (the 3D model and the terrain, see data/zurich/README.md)
    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_city.py [--render DIR] [--blend FILE] [--list]
  or, with Blender installed:
    blender -b -P tools/zh2_city.py -- [--render DIR] [--blend FILE]

--list prints the buildings it takes and the look each gets, and stops (plain python3 will do, no Blender needed).
--render DIR renders previews (Cycles, CPU) of a few stretches; --views a,b only those. --blend FILE saves the scene.

Which buildings: Stadt Zürich's 3D model ("Bauten - Kombinierte Darstellung heute", LoD2; data/zurich/bld-route.gpkg.gz),
every building within REACH m of the route between RANGES (metres along it: the old route, with its loop over the
Lindenhof, read_dem) that tools/zh2_buildings.js does not already put into src/c9_zurich2_bld.js (its ranges, OLD): the
same choice as that tool makes (the ranges taken in order, the same kinds skipped, none within ROAD m of the route line
or with the route through its footprint), so the two files never hold one building twice. From 570 m (Rämistrasse past
the ETH) to 860 m, and from 1040 m (the ETH ML) to the finish on the Bahnhofbrücke (2228 m).

What Blender makes of each (the city's model is walls and roofs, nothing on them):
  - the shell: the model's walls and roofs as they are (coplanar pieces merged), the foot taken SINK m under the
    terrain model, so no building floats on the slopes of the Niederdorf and Seilergraben; the ground faces go;
  - a look per building (looks()): its kind from its roofs (pitched: the old town's plastered houses; flat: blocks,
    modern ones with window bands, the university's and hospital's sandstone and white) and from the OpenStreetMap
    building it stands on; a plaster colour, a roof colour (clay tiles, slate, copper; gravel or sedum on flat roofs),
    shutters or none, all on the building's own random numbers;
  - 3D facades as kits placed on the walls (the ETH tool's way, tools/zh2_eth.py): windows (glass set back in a frame, a
    sill, a surround, shutters) in runs along each floor, evenly in bays of the look's width, only where the whole window
    is on the wall, above the ground and not against a neighbour (old town houses stand wall to wall); shop fronts on
    the ground floor of walls on a street; a plinth along the foot; a cornice or eaves under each roof edge, a coping on
    flat roofs' parapets; on pitched roofs chimneys and, on the old town's, dormers; on flat roofs plant boxes.
  - colliders and footprints are the game's (zh2CityModel in src/c9_zurich2.js): the footprint (the model's largest
    ground face) goes into the file.
Colours are a palette (PAL), a colour per triangle. Data © Stadt Zürich (Open Government Data).

Frame: the map's (x = E - 2683500, z = 1247500 - N, y = H - 406 m); in Blender (x, -z, y), Z up. A kit is modelled in
its own frame: X along the wall, Z up, -Y out of the wall, origin on the wall at the bottom middle (as zh2_eth.py).

ZH2_CITY = { pal: ['#rrggbb', ...], flat: [the kits that lie on the walls: they cast no shadow], kits: { <name>: { v: base64 Int16 x, y, z in mm (x along, y up, z out), i: base64
  Uint16 triangles, c: base64 Uint8 palette per triangle } },
  ch: [ { o: [x, y, z] (m), the shells of the buildings whose middle is in this chunk, as polygons: p: their points (cm
          from o), each as x, y, z less the point before; f: per face its point count, then per point 0 for the next point
          of p, else how far back from that one it is (a point used before); c: a palette entry per face;
          put: { <kit>: [x, y, z cm from o, yaw 1e-4 rad, sx cm (stretch along), sy 1/1000 (up), colours (A + 256 B)] },
          own: the id of the one building in it when it is modelled by a tool of its own (OWN: the game leaves it out then),
          run: { <kit>: [x, y, z cm from o, yaw 1e-4 rad, step cm, n, colours] } (n placements step apart along the wall):
          rows of seven, each written less the row before } ],
  foot: base64 Int16 per building [x0, z0 (m), base dm, top dm (y in the map's frame), n, n points x, z (dm from x0, z0)] }
Built by zh2CityModel (src/c9_zurich2.js).
"""
import sys, os, math, re, gzip, base64, struct, json, collections, sqlite3, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
GPKG = opt.get('gpkg', os.path.join(ROOT, 'data', 'zurich', 'raw', 'bld', 'data.gpkg'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
OSM = os.path.join(ROOT, 'src', 'c9_zurich2_osm.js')
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_city.js'))

OLD = [(0, 570), (860, 1040)]           # tools/zh2_buildings.js's ranges (src/c9_zurich2_bld.js)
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
REACH, ROAD = 80, 3                     # as tools/zh2_buildings.js
SKIP = ('EO12', 'EO25', 'EO08', 'EO02')
ETH = 3169989
HB = 140889                             # the Hauptbahnhof (one building in the model, the Südtrakt and the Haupthalle with it): sandstone
SINK = 0.6                              # the foot this far under the terrain
CH = 64                                 # chunks (m): each a mesh in the game, so the frusta skip what they don't see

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

def read_buildings(D, route):
    """every building as tools/zh2_buildings.js reads it, in the map's frame: faces (rings of (x, y, z)), footprint
    ((x, z) points), base, top; and which ones each run of ranges takes (OLD, then OLD + RANGES)"""
    E0, N0, Y0 = D['E0'], D['N0'], D['Y0']
    db = sqlite3.connect('file:' + GPKG + '?mode=ro', uri=True)
    rows = db.execute('select id, egid, art, h_boden, geom from "geoz.kombi_lod1_2_heute_3d" order by id').fetchall()
    B = {}
    for rid, egid, art, hb, geom in rows:
        poly = [[ring[:-1] for ring in f] for f in parse(geom)]
        poly = [f for f in poly if len(f[0]) >= 3]
        if not poly: continue
        B[rid] = dict(id=rid, egid=egid, art=art, hb=hb, raw=poly)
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
    def take(ranges):
        taken, order = set(), []
        for r in ranges:
            s0, s1 = r[:2]; clear = r[2] if len(r) > 2 else ROAD
            for rid, b in B.items():
                if rid in taken or b['art'] in SKIP: continue
                is_eth = b['egid'] == ETH and b['art'] == 'BB07'
                p0 = b['raw'][0][0][0]
                if not is_eth and route.dist(p0[0] - E0, N0 - p0[1], s0, s1) > REACH + 200: continue
                game = [(p[0] - E0, N0 - p[1]) for f in b['raw'] for r in f for p in r]
                if not is_eth:
                    if min(route.dist(x, z, s0, s1) for x, z in game) > REACH: continue
                    if not any(D['on'](x, z) for x, z in game): continue
                prep(b)
                if not b['faces']: continue
                ft = b['foot']; road = min(route.dist(x, z) for x, z in ft)
                for a, bb, s, L in route.segs:
                    t = 0
                    while t <= L:
                        if pip(a[0] + (bb[0] - a[0]) * t / L, a[1] + (bb[1] - a[1]) * t / L, ft): road = 0
                        t += 1
                if road < clear and not is_eth and rid not in CUTS: continue
                taken.add(rid); order.append(rid)
        return order
    old = set(take(OLD)); new = [r for r in take(OLD + RANGES) if r not in old and not (B[r]['egid'] == ETH and B[r]['art'] == 'BB07')]
    return B, new, prep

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

# ---------------------------------------------------------------- the palette (a colour per triangle; A and B: the placement's own)
PAL = ['#2f3a44',  # 0 glass
       '#ece9e1',  # 1 window frames
       '#cfc8b8',  # 2 sills, stone
       '#8f8a80',  # 3 plinth
       '#3a3d40',  # 4 dark: doors, shop interiors
       '#4a5a64',  # 5 shop glass
       '#5d6266',  # 6 metal: shop frames, modern frames
       '#b9b5ac',  # 7 copings
       '#6b5444',  # 8 soffits (timber under the eaves)
       '#9a8f84',  # 9 roof plant
       '#7f878c',  # 10 roof plant, metal
       '#a9b4b8',  # 11 skylights
       '#d9d4c8',  # 12 modern mullions, light
       '#e6e1d6',  # 13 church trim
       ]
GLASS, FRAME, SILL, PLINTH, DARK, SHOPGL, METAL, COPING, SOFFIT, PLANT, PLANTM, SKY, MULL, CTRIM = range(14)
def pal(hx):
    if hx not in PAL: PAL.append(hx)
    return PAL.index(hx)
A_, B_ = 254, 255   # kit colours a placement gives: its row's colour bytes
# the looks' colours
PLASTER = ['#efe3c8', '#e8d6b0', '#e2c79a', '#f0e8da', '#e6c2b0', '#d9a98f', '#cfd6c4', '#c9d3d6', '#e9dfb8', '#d8c6a6',
           '#bfb5a6', '#f2efe8', '#d6b38c', '#c48f76', '#b8c3b0', '#e4d0c0', '#e9d9c4', '#dcc8a8']
TRIMS = ['#f1ece2', '#d9ccb2', '#cdbb9a', '#b8b1a4', '#e8dfcf']
MODERN = ['#dcdad4', '#c8c6c0', '#e9e7e1', '#b6b3ad', '#a9aeb2', '#d6d0c4', '#efede8']
SANDST = ['#d8c9ab', '#cbbb9c', '#d2c6b0', '#c4b495']
SHUT = ['#3f6b4a', '#2f5038', '#5a7a48', '#6b4a33', '#8a8e8c', '#7a3a2e', '#3d5a6e']
TILE = ['#9a5a44', '#8c4f3c', '#a4644a', '#7f5446', '#93604f', '#86533f']
SLATE = ['#5a5c60', '#4f5257', '#64666a']
COPPER = '#6f9b87'
FLATR = ['#a29e95', '#9a978f', '#8c8a84', '#aaa69c']
SEDUM = ['#7d8d58', '#8a9564', '#6f8250']
AWN = ['#7a2a2a', '#2e4a6e', '#3e5a3a', '#c8b27a', '#5a3a5a', '#8a6a3a']

# ---------------------------------------------------------------- the looks
# per look: window kit, bay (m), ground floor height and floor height (m), sill over the floor, what tops the walls
STYLE = {
    'old':    dict(win='wo', bay=2.5, gf=3.3, fh=2.95, sill=0.85, top='eave'),
    'burger': dict(win='wb', bay=3.0, gf=4.0, fh=3.4, sill=0.9, top='cornice'),
    'block':  dict(win='wp', bay=2.8, gf=3.8, fh=3.1, sill=0.9, top='coping'),
    'band':   dict(win='rib', bay=1.5, gf=4.0, fh=3.5, sill=0.95, top='coping'),
    'church': dict(win='wc', bay=4.8, gf=0.0, fh=99, sill=2.2, top='eave'),
    'shed':   dict(win=None, bay=3.0, gf=3.0, fh=3.0, sill=0.9, top='eave'),
    'glass':  dict(win='gl', bay=1.6, gf=0.0, fh=4.2, sill=0.15, top='coping'),
}

def roof_stats(b):
    sl = fl = 0.0; steep = 0.0
    for f in b['faces']:
        r = f[0]; n = newell(r); L = math.hypot(*n) or 1; up = n[1] / L
        if up > 0.96: fl += L / 2
        elif up > 0.2: sl += L / 2
    return sl, fl

def looks(b, o, s, rnd):
    """the look of a building: its style and colours (palette indices), from its roofs, kind, size and OSM's name"""
    sl, fl = roof_stats(b); h = b['top'] - b['g0']; name = (o or {}).get('name') or ''; kind = (o or {}).get('kind') or ''
    xs = [p[0] for p in b['foot']]; zs = [p[1] for p in b['foot']]
    area = abs(sum(b['foot'][i][0] * b['foot'][i - 1][1] - b['foot'][i - 1][0] * b['foot'][i][1] for i in range(len(b['foot'])))) / 2
    pitched = sl > 0.45 * (sl + fl)
    pick = lambda a: a[int(rnd.random() * len(a)) % len(a)]
    L = dict(name=name, kind=kind)
    if b['egid'] == HB:
        L.update(name=name or 'Hauptbahnhof', style='burger', wall=pal('#d6c8a6'), trim=pal('#c7b994'), roof=pal('#5c6066'), shut=0)
    elif 'kirche' in name.lower() or kind == 'church':
        L.update(style='church', wall=pal(pick(['#ece6da', '#e4dccb', '#ded6c6'])), trim=pal('#e6e1d6'), roof=pal(pick(['#7a4e40', '#5d5650'])), shut=0)
    elif re.search(r'ETH MM C 78', name):
        L.update(style='glass', wall=pal('#e8eef0'), trim=pal('#8a9aa2'), roof=pal('#a8c47c'), shut=0)
    elif h < 5.5 or b['art'] in ('EO03',) and h < 8:
        L.update(style='shed', wall=pal(pick(PLASTER + MODERN)), trim=pal(pick(TRIMS)), roof=pal(pick(TILE) if pitched else pick(FLATR)), shut=0)
    elif pitched and (b['art'] in ('BB00',) and (area > 700 or h > 26) or kind == 'inst' and area > 500):
        L.update(style='burger', wall=pal(pick(SANDST + PLASTER[:4])), trim=pal(pick(TRIMS[:3])), roof=pal(pick(SLATE + TILE)), shut=0)
    elif pitched:
        L.update(style='old', wall=pal(pick(PLASTER)), trim=pal(pick(TRIMS)), roof=pal(pick(TILE) if rnd.random() < 0.85 else pick(SLATE)),
                 shut=pal(pick(SHUT)) if rnd.random() < 0.55 else 0)
    elif re.search(r'USZ|UZH|ETH|Zentralbibliothek|Schulhaus|Institut|Musikschule', name) or h > 22:
        sty = 'band' if re.search(r'USZ|ETH|UZH', name) or rnd.random() < 0.5 else 'block'
        L.update(style=sty, wall=pal('#f2f0ea' if 'USZ' in name else pick(MODERN + SANDST[:2])), trim=pal(pick(['#d9d4c8', '#b9b5ac', '#8a9298'])), roof=pal(pick(FLATR + SEDUM)), shut=0)
    else:
        L.update(style='block', wall=pal(pick(PLASTER + MODERN)), trim=pal(pick(TRIMS)), roof=pal(pick(FLATR + SEDUM[:1])), shut=0)
    L['flat'] = L['roof'] if L['style'] == 'glass' else pal(pick(FLATR + SEDUM)) if L['style'] in ('block', 'band') else pal(pick(FLATR))
    L['slate'] = pal(pick(SLATE)); L['awn'] = pal(pick(AWN))
    return L

# ---------------------------------------------------------------- kits (bmesh, in the kit frame: X along, Z up, -Y out)
KITS = {}
def kit(name):
    bm = bmesh.new(); KITS[name] = bm; return bm

def setmat(faces, m):
    for f in faces: f.material_index = m

def box(bm, x0, x1, z0, z1, d0, d1, m):
    """a box from x0 to x1 along, z0 to z1 up, d0 to d1 out of the wall"""
    r = bmesh.ops.create_cube(bm, size=1.0); vs = r['verts']
    for v in vs: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), -((d0 + d1) / 2 + v.co.y * (d1 - d0)), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    fs = list({f for v in vs for f in v.link_faces}); setmat(fs, m)
    bmesh.ops.reverse_faces(bm, faces=fs)
    return fs

def quad(bm, x0, x1, z0, z1, d, m):
    """a flat face on the wall's plane, d out of it, facing out"""
    f = bm.faces.new([bm.verts.new((x0, -d, z0)), bm.verts.new((x0, -d, z1)), bm.verts.new((x1, -d, z1)), bm.verts.new((x1, -d, z0))])
    f.material_index = m; f.normal_update()
    if f.normal.y > 0: f.normal_flip()

def ring(bm, x0, x1, z0, z1, wd, d, m, sides=True, inner=False):
    """a frame round the rectangle (x0..x1, z0..z1), wd wide, d out of the wall: its front, and its sides if sides"""
    o = [(x0 - wd, z0 - wd), (x1 + wd, z0 - wd), (x1 + wd, z1 + wd), (x0 - wd, z1 + wd)]; i = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    for k in range(4):
        a, b = o[k], o[(k + 1) % 4]; c, e = i[(k + 1) % 4], i[k]
        f = bm.faces.new([bm.verts.new((p[0], -d, p[1])) for p in (a, b, c, e)]); f.material_index = m; f.normal_update()
        if f.normal.y > 0: f.normal_flip()
        if sides:
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            for p, q, away in ((a, b, True), (e, c, False))[:2 if inner else 1]:  # the outer side faces away from the middle, the inner one towards it
                g = bm.faces.new([bm.verts.new((p[0], 0, p[1])), bm.verts.new((q[0], 0, q[1])), bm.verts.new((q[0], -d, q[1])), bm.verts.new((p[0], -d, p[1]))]); g.material_index = m; g.normal_update()
                out = ((p[0] + q[0]) / 2 - mx) * g.normal.x + ((p[1] + q[1]) / 2 - mz) * g.normal.z
                if (out < 0) == away: g.normal_flip()

def profile(bm, pts, m, caps=True):
    """a profile (out, up) run along x from 0 to 1 (a kit of unit length, stretched along the wall)"""
    vs = [bm.verts.new((0.0, -o, z)) for o, z in pts]
    f = bm.faces.new(vs); f.material_index = m
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for e in r['geom']:
        if isinstance(e, bmesh.types.BMVert): e.co.x = 1.0
        if isinstance(e, bmesh.types.BMFace): e.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if not caps: bmesh.ops.delete(bm, geom=[q for q in bm.faces if abs(q.normal.x) > 0.99], context='FACES')

def prism(bm, pts, d0, d1, m):
    vs = [bm.verts.new((x, -d0, z)) for x, z in pts]
    f = bm.faces.new(vs); f.material_index = m
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    for v in nv: v.co.y = -d1
    for e in r['geom']:
        if isinstance(e, bmesh.types.BMFace): e.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=list({f for v in nv for f in v.link_faces} | {f}))

def window(bm, w, h, surround=0.0, sd=0.05, sill=0.08, mull=True, frame=FRAME, sillm=SILL, srm=A_):
    """glass on the wall, a frame round it and a cross, a surround (colour A) and a sill"""
    quad(bm, -w / 2, w / 2, 0, h, 0.012, GLASS)
    ring(bm, -w / 2 + 0.06, w / 2 - 0.06, 0.06, h - 0.06, 0.06, 0.03, frame, sides=False)
    if mull:
        quad(bm, -0.03, 0.03, 0.06, h - 0.06, 0.03, frame); quad(bm, -w / 2 + 0.06, w / 2 - 0.06, h * 0.68 - 0.03, h * 0.68 + 0.03, 0.031, frame)
    if surround > 0: ring(bm, -w / 2, w / 2, 0, h, surround, sd, srm)
    if sill > 0: box(bm, -w / 2 - surround - 0.06, w / 2 + surround + 0.06, -sill, 0.0, 0, sd + 0.07, sillm)

def make_kits():
    # the old town's: 1.0 x 1.45, a plain surround in the trim's colour, a stone sill; with shutters (colour B), folded open
    for nm, sh in (('wo', False), ('wos', True)):
        b = kit(nm); window(b, 1.0, 1.45, surround=0.12, sd=0.04)
        if sh:
            for s in (-1, 1):
                x0 = s * (0.5 + 0.12 + 0.02); x1 = x0 + s * 0.52
                box(b, min(x0, x1), max(x0, x1), -0.02, 1.47, 0.0, 0.05, B_)
                for k in (1, 2): quad(b, min(x0, x1) + 0.05, max(x0, x1) - 0.05, 1.47 * k / 3 - 0.015, 1.47 * k / 3 + 0.015, 0.052, DARK)
    # the 19th century's: 1.2 x 1.85, a wider surround, a hood (trim)
    b = kit('wb'); window(b, 1.2, 1.85, surround=0.16, sd=0.06, sill=0.1)
    box(b, -0.86, 0.86, 2.01, 2.2, 0, 0.14, A_)
    # punched, modern: 1.4 x 1.6, metal frame, a metal sill
    b = kit('wp'); window(b, 1.4, 1.6, surround=0.0, sill=0.04, frame=METAL, sillm=METAL, mull=False)
    quad(b, -0.03, 0.03, 0.06, 1.54, 0.03, METAL)
    # far walls: glass and a flat frame
    b = kit('wl'); quad(b, -0.55, 0.55, 0, 1.5, 0.012, GLASS); ring(b, -0.49, 0.49, 0.06, 1.44, 0.06, 0.03, FRAME, sides=False)
    # a church's: tall, arched, a surround in the trim's colour
    b = kit('wc'); r = 0.8; pts = [(-r, 0), (r, 0)] + [(r * math.cos(a), 4.5 - r + r * math.sin(a)) for a in [math.pi * k / 6 for k in range(1, 6)]]
    prism(b, pts, 0.0, 0.02, GLASS)
    for k in range(6):
        a0, a1 = math.pi * k / 6, math.pi * (k + 1) / 6; R2 = r + 0.2
        prism(b, [(r * math.cos(a0), 3.7 + r * math.sin(a0)), (R2 * math.cos(a0), 3.7 + R2 * math.sin(a0)), (R2 * math.cos(a1), 3.7 + R2 * math.sin(a1)), (r * math.cos(a1), 3.7 + r * math.sin(a1))][::-1], 0, 0.08, A_)
    box(b, -r - 0.2, -r, 0, 3.7, 0, 0.08, A_); box(b, r, r + 0.2, 0, 3.7, 0, 0.08, A_); box(b, -r - 0.25, r + 0.25, -0.15, 0, 0, 0.14, A_)
    # a band of windows (unit length, stretched along): glass 1.6 high over a light sill line; mullions apart
    b = kit('rib'); quad(b, 0, 1, 0, 1.6, 0.012, GLASS); quad(b, 0, 1, 1.6, 1.68, 0.03, MULL); box(b, 0, 1, -0.1, 0.0, 0, 0.06, A_)
    b = kit('mull'); box(b, -0.035, 0.035, 0, 1.6, 0.0, 0.07, MULL)
    # glass from floor to floor (the Alumni Pavillon): unit length, unit height
    b = kit('gl'); quad(b, 0, 1, 0, 1, 0.012, GLASS)
    # a shop front (unit length, unit height: stretched to the opening): glass over a riser, a frame on top
    b = kit('shop'); quad(b, 0, 1, 0, 1, 0.02, SHOPGL)
    b = kit('shopf'); box(b, 0, 1, 0, 0.12, 0, 0.08, METAL)      # its head (and the riser's top), unit length
    b = kit('riser'); box(b, 0, 1, 0, 1, 0, 0.05, PLINTH)        # unit length and height
    b = kit('smull'); box(b, -0.04, 0.04, 0, 1, 0.0, 0.08, METAL) # unit height
    # an awning over a shop (unit length, colour B)
    b = kit('awn'); profile(b, [(0, 0), (1.3, -0.55), (1.3, -0.8), (1.26, -0.8), (1.26, -0.6), (0, -0.04)], B_)
    # a door (1.1 x 2.3, dark, a surround in the trim's colour)
    b = kit('door'); quad(b, -0.55, 0.55, 0, 2.3, 0.015, DARK); ring(b, -0.55, 0.55, 0, 2.3, 0.15, 0.06, A_); box(b, -0.75, 0.75, -0.18, 0, 0, 0.35, SILL)
    # along the walls (unit length): the plinth (unit height), a string course, cornice, coping, eaves
    profile(kit('plinth'), [(0, 0), (0.07, 0), (0.07, 1.0), (0, 1.0)], PLINTH)
    profile(kit('band'), [(0, 0), (0.08, 0), (0.12, 0.06), (0.12, 0.2), (0, 0.24)], A_)
    profile(kit('cornice'), [(0, 0), (0.1, 0), (0.1, 0.18), (0.3, 0.3), (0.42, 0.42), (0.42, 0.55), (0, 0.6)], A_)
    profile(kit('coping'), [(0, -0.05), (0.07, -0.05), (0.07, 0.12), (-0.25, 0.12), (-0.25, 0.08)], COPING)
    b = kit('eave'); profile(b, [(0, 0.02), (0.62, -0.5), (0.62, -0.66), (0, -0.16)], B_)
    for f in b.faces:
        f.normal_update()
        if f.normal.z < -0.2: f.material_index = SOFFIT
    # on roofs: a chimney (plastered, colour A, a cap) standing from 1.6 m under its point; a dormer (front in colour A, a
    # window, cheeks and a pitched roof in colour B), its back 3.4 m into the roof; plant boxes on flat roofs (unit size)
    b = kit('chim'); box(b, -0.32, 0.32, -1.6, 1.1, -0.32, 0.32, A_); box(b, -0.4, 0.4, 1.1, 1.22, -0.4, 0.4, COPING)
    b = kit('dorm')
    box(b, -0.8, 0.8, -0.3, 1.5, -3.4, 0.0, A_)
    quad(b, -0.45, 0.45, 0.25, 1.3, 0.01, GLASS); ring(b, -0.39, 0.39, 0.31, 1.24, 0.06, 0.02, FRAME, sides=False)
    roof_pts = [(-0.95, 1.42), (0.0, 2.2), (0.95, 1.42), (0.95, 1.52), (0.0, 2.32), (-0.95, 1.52)]
    vs0 = [b.verts.new((x, 0.12, z)) for x, z in roof_pts]; vs1 = [b.verts.new((x, -3.4, z)) for x, z in roof_pts]  # front at -0.12 out
    for v in vs0: v.co.y = -0.12
    for v in vs1: v.co.y = 3.4
    n = len(roof_pts)
    for k in range(n):
        f = b.faces.new([vs0[k], vs0[(k + 1) % n], vs1[(k + 1) % n], vs1[k]]); f.material_index = B_
    f = b.faces.new(vs0); f.material_index = B_
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    b = kit('rbox'); box(b, -0.5, 0.5, 0, 1, -0.5, 0.5, PLANT)
    b = kit('rvent'); box(b, -0.5, 0.5, 0, 1, -0.5, 0.5, PLANTM)
    b = kit('rsky'); box(b, -0.5, 0.5, 0, 1, -0.5, 0.5, SKY)

def cull(bm):
    """faces never seen: those lying on the wall facing into it, and those facing straight down (a camera that looks down)"""
    bm.normal_update()
    gone = [f for f in bm.faces if (f.normal.y > 0.99 and all(abs(v.co.y) < 0.005 for v in f.verts)) or f.normal.z < -0.99]
    bmesh.ops.delete(bm, geom=gone, context='FACES')

# ---------------------------------------------------------------- the kits' sizes: half width (with surround, shutters), from and to over the sill
KW = {'wo': (0.68, -0.1, 1.6), 'wos': (1.18, -0.1, 1.6), 'wb': (0.9, -0.12, 2.22), 'wp': (0.76, -0.06, 1.62), 'wl': (0.6, 0.0, 1.5),
      'wc': (1.08, -0.16, 4.52)}
WIN_H = {'wo': 1.45, 'wos': 1.45, 'wb': 1.85, 'wp': 1.6, 'wl': 1.5, 'wc': 4.5, 'rib': 1.6}
FLAT = ('wo', 'wos', 'wb', 'wp', 'wl', 'wc', 'rib', 'mull', 'gl', 'shop', 'shopf', 'riser', 'smull', 'door', 'plinth', 'band', 'coping')  # cast no shadow (the game's second mesh per chunk)
NEAR = 42          # walls whose foot is within this of the route get the full kits; further, the plain one (wl)
STREET = 3.0       # a wall whose point 2.5 m out is within this of a street's edge (OSM) has shops or a door on it

PUT = collections.defaultdict(list)   # (chunk, kit) -> rows
RUN = collections.defaultdict(list)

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

def shell_of(b, at, L):
    """the building's walls and roofs in a bmesh (Blender frame), the foot under the ground, coplanar pieces merged, a
    colour per face"""
    bm = bmesh.new(); base = b['base']
    def low(p):
        x, y, z = p
        if y < base + 0.05:
            g = at(x, z); y = (min(base, g) if g == g else base) - SINK
        return Vector((x, -z, y))
    for f in b['faces']:
        rings = [[low(p) for p in r] for r in f]
        if len(rings) == 1:
            try: bm.faces.new([bm.verts.new(p) for p in rings[0]])
            except ValueError: pass
            continue
        allp = [p for r in rings for p in r]
        for t in mgeo.tessellate_polygon(rings):
            try: bm.faces.new([bm.verts.new(allp[i]) for i in t])
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
    if b['id'] in CUTS: bm = cut_shell(bm, CUTS[b['id']], at)
    bm.normal_update()
    for f in bm.faces:
        nz = f.normal.z
        f.material_index = 1 if abs(nz) < 0.2 or nz < -0.2 else (2 if nz > 0.96 else 0)  # walls 1, flat roofs 2, slopes 0
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'})
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-4], context='FACES')
    bm.normal_update()
    return bm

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

def model(b, L, at, occ, roads, route, key, rnd):
    """the facades and the roof's furniture of a building, as placements (PUT, RUN under key, the chunk); its shell"""
    bm = shell_of(b, at, L); S = STYLE[L['style']]; base = b['g0']; me = b['id']
    col = lambda a, bb=0: a | (bb << 8)
    def put(k, p, yaw, sx=1.0, sy=1.0, c=0): PUT[(key, k)].append((p[0], p[1], p[2], yaw, sx, sy, c))
    def run(k, p, yaw, step, n, c=0): RUN[(key, k)].append((p[0], p[1], p[2], yaw, step, n, c))
    nwin = 0
    for f in list(bm.faces):
        if f.material_index != 1 or abs(f.normal.z) > 0.03 or f.calc_area() < 3: continue
        n = Vector((f.normal.x, f.normal.y, 0)).normalized(); tv = Vector((-n.y, n.x, 0)); o = f.verts[0].co
        poly = [((v.co - o).dot(tv), v.co.z) for v in f.verts]
        ts = [p[0] for p in poly]; zs = [p[1] for p in poly]; tmin, tmax, ztop, zbot = min(ts), max(ts), max(zs), min(zs)
        yaw = math.atan2(n.x, -n.y)
        P = lambda t, z, d=0.0: (o.x + tv.x * t + n.x * d, z, -(o.y + tv.y * t + n.y * d))
        def gnd(t):
            x, _, z = P(t, 0); g = at(x, z); return g if g == g else base
        def cov(t, y, d=0.5):
            x, _, z = P(t, 0, d); return occ.covered(x, z, y, me)
        Lw = tmax - tmin
        mx, _, mz = P((tmin + tmax) / 2, 0, 0); near = route.dist(mx, mz) < NEAR
        ox, _, oz = P((tmin + tmax) / 2, 0, 2.5); street = near and street_dist(ox, oz, roads) < STREET
        style = L['style']
        # the plinth along the foot
        if style in ('old', 'burger', 'block', 'church') and zbot < base + 1.0:
            for a, c in spans(poly, base + 0.3):
                if c - a < 0.4: continue
                g0 = min(gnd(a), gnd(c), gnd((a + c) / 2), base) - SINK - 0.2
                put('plinth', P(a, g0), yaw, c - a, base + 0.55 - g0)
        if S['win'] is None or Lw < 1.6: continue
        # shops (or a door) on the ground floor of a wall on a street
        shops = False
        if street and style in ('old', 'burger', 'block', 'band'):
            gtop = base + S['gf'] - 0.55
            for a, c in spans(poly, base + 1.2):
                a += 0.4; c -= 0.4
                if c - a < 2.0: continue
                nu = max(1, int(round((c - a) / (4.5 if style == 'old' else 6.0))))
                w = (c - a) / nu
                for k in range(nu):
                    u0, u1 = a + k * w + 0.25, a + (k + 1) * w - 0.25
                    g = max(gnd(u0), gnd(u1), gnd((u0 + u1) / 2)); y0 = g + 0.45
                    if gtop - y0 < 1.6 or not inside_rect(poly, u0, u1, y0 - 0.1, gtop + 0.15): continue
                    if cov((u0 + u1) / 2, y0 + 1) or cov(u0 + 0.2, y0 + 1) or cov(u1 - 0.2, y0 + 1): continue
                    put('riser', P(u0, g - 0.4), yaw, u1 - u0, 0.85); put('shop', P(u0, y0), yaw, u1 - u0, gtop - y0); put('shopf', P(u0, gtop), yaw, u1 - u0)
                    nm = int((u1 - u0) / 1.9)
                    for j in range(1, nm + 1): put('smull', P(u0 + (u1 - u0) * j / (nm + 1), y0), yaw, 1.0, gtop - y0)
                    if rnd.random() < 0.3: put('awn', P(u0 - 0.1, gtop + 0.2), yaw, u1 - u0 + 0.2, 1.0, col(0, L['awn']))
                    shops = True
        elif near and street and style == 'old':
            tm = (tmin + tmax) / 2; g = gnd(tm)
            if inside_rect(poly, tm - 0.75, tm + 0.75, g, g + 2.5) and not cov(tm, g + 1.2): put('door', P(tm, g), yaw, 1, 1, col(L['trim']))
        # windows in runs along each floor
        if style == 'band' or style == 'glass':
            levels = [base + S['gf'] + k * S['fh'] for k in range(60) if base + S['gf'] + k * S['fh'] + S['sill'] + 1.0 < ztop]
            if not shops and style == 'band': levels = [base] + levels
            for y in levels:
                ys = y + S['sill']
                for a, c in spans(poly, ys + 0.8):
                    a += 0.3; c -= 0.3
                    # free stretches: above the ground, not against a neighbour, within the wall
                    segs, cur = [], None; nstep = max(1, int((c - a) / 1.0)); dt = (c - a) / nstep
                    for k in range(nstep + 1):
                        t = a + k * dt
                        ok = gnd(t) < ys - 0.25 and not cov(t, ys + 0.8) and inside_rect(poly, t - 0.01, t + 0.01, ys - 0.1, ys + (1.7 if style == 'band' else S['fh'] - 0.4))
                        if ok and cur is None: cur = t
                        if not ok and cur is not None: segs.append((cur, t - dt)); cur = None
                    if cur is not None: segs.append((cur, c))
                    for s0, s1 in segs:
                        if s1 - s0 < 1.2: continue
                        if style == 'band':
                            put('rib', P(s0, ys), yaw, s1 - s0, 1.0, col(L['trim'])); nm = int((s1 - s0) / S['bay'])
                            if nm >= 1: run('mull', P(s0 + (s1 - s0) / (nm + 1), ys), yaw, (s1 - s0) / (nm + 1), nm)
                        else:
                            hh = min(S['fh'] - 0.3, ztop - ys - 0.3); put('gl', P(s0, ys), yaw, s1 - s0, hh); nm = int((s1 - s0) / S['bay'])
                            for j in range(1, nm + 1): put('smull', P(s0 + (s1 - s0) * j / (nm + 1), ys), yaw, 1.0, hh)
                        nwin += 1
            continue
        kit_n = S['win'] if near else 'wl'
        if kit_n == 'wo' and L['shut'] and near: kit_n = 'wos'
        hw, k0, k1 = KW[kit_n]
        bay = S['bay'] if kit_n != 'wl' else max(2.4, S['bay'])
        nb = max(1, int(round((Lw - 0.8) / bay))); step = Lw / nb
        if style == 'church': levels = [base + S['sill']]
        else:
            levels = [] if shops else [base + S['sill']]
            levels += [base + S['gf'] + k * S['fh'] + S['sill'] for k in range(40) if base + S['gf'] + k * S['fh'] + S['sill'] + 1.0 < ztop]
        c = col(L['trim'], L['shut'])
        for ys in levels:
            ok = []
            for k in range(nb):
                t = tmin + step * (k + 0.5)
                g = max(gnd(t - hw), gnd(t + hw))
                good = g < ys - 0.35 and inside_rect(poly, t - hw, t + hw, ys + k0 - 0.05, ys + k1 + 0.05) and not cov(t, ys + 0.7) \
                    and not cov(t - hw + 0.1, ys + 0.7, 0.4) and not cov(t + hw - 0.1, ys + 0.7, 0.4)
                ok.append(good)
            k = 0
            while k < nb:
                if not ok[k]: k += 1; continue
                j = k
                while j + 1 < nb and ok[j + 1]: j += 1
                run(kit_n, P(tmin + step * (k + 0.5), ys), yaw, step, j - k + 1, c); nwin += j - k + 1
                k = j + 1
    # the roofs' outer edges: eaves under a slope's foot, a coping (or a cornice) round a flat roof; an edge is outer where
    # just beyond it the building's own roofs are lower (or it ends) and no neighbour stands
    for f in list(bm.faces):
        if f.material_index not in (0, 2): continue
        c0 = f.calc_center_median()
        for e in f.edges:
            v0, v1 = e.verts[0].co, e.verts[1].co
            if abs(v0.z - v1.z) > 0.05: continue
            d = v1 - v0; d.z = 0; Le = d.length
            if Le < 0.8: continue
            out = Vector((d.y, -d.x, 0)) / Le; mid = (v0 + v1) / 2
            if (mid - c0).dot(out) < 0: out = -out
            if f.material_index == 0 and mid.z > c0.z - 0.2: continue  # a slope: only its foot
            ze = mid.z; qx, qz = mid.x + out.x * 0.35, -(mid.y + out.y * 0.35)
            if pip(qx, qz, b['foot']) and occ.height(b, qx, qz) > ze - 1.0: continue
            if occ.covered(qx, qz, ze - 0.3, me): continue
            yaw = math.atan2(out.x, -out.y); tv = Vector((-out.y, out.x, 0))
            s = v0 if (v0 - v1).dot(tv) < 0 else v1
            G = lambda p, t, dz=0.0: (p.x + tv.x * t, p.z + dz, -(p.y + tv.y * t))
            if f.material_index == 0:
                if L['style'] in ('old', 'burger', 'church', 'shed', 'block'): put('eave', G(s, -0.5), yaw, Le + 1.0, 1.0, col(0, L['roof']))
            elif L['style'] == 'burger' and ze - base > 8: put('cornice', G(s, -0.42, -0.6), yaw, Le + 0.84, 1.0, col(L['trim']))
            else: put('coping', G(s, 0.0), yaw, Le, 1.0)
    # the roofs: chimneys and dormers on the slopes, plant on the flat roofs
    cx = sum(p[0] for p in b['foot']) / len(b['foot']); cz = sum(p[1] for p in b['foot']) / len(b['foot'])
    near_b = route.dist(cx, cz) < 60
    dorm = L['style'] == 'old' and rnd.random() < 0.55 and near_b
    for f in list(bm.faces):
        nz = f.normal.z; A = f.calc_area()
        if f.material_index == 0 and L['style'] in ('old', 'burger') and A > 10 and min(v.co.z for v in f.verts) > base + 5:  # not on a shop's lean-to
            tris = [[f.verts[i].co.copy() for i in t] for t in mgeo.tessellate_polygon([[v.co for v in f.verts]])]
            if not tris: continue
            poly2 = [(v.co.x, v.co.y) for v in f.verts]
            nch = A / 55.0; nch = int(nch) + (1 if rnd.random() < nch % 1 else 0)
            for _ in range(nch):
                tri = tris[int(rnd.random() * len(tris)) % len(tris)]; u, w = rnd.random(), rnd.random()
                if u + w > 1: u, w = 1 - u, 1 - w
                p = tri[0] + (tri[1] - tri[0]) * u + (tri[2] - tri[0]) * w
                if not all(pip(p.x + dx, p.y + dy, poly2) for dx, dy in ((0.9, 0), (-0.9, 0), (0, 0.9), (0, -0.9))): continue
                put('chim', (p.x, p.z, -p.y), rnd.random() * 0.2, 1, 1, col(L['wall']))
            # dormers: along the slope's eave (its lowest horizontal edge), 35-60 degrees
            if dorm and 0.5 < nz < 0.82:
                eaves = [e for e in f.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 0.05]
                if not eaves: continue
                e = min(eaves, key=lambda e: e.verts[0].co.z); a, c2 = e.verts[0].co, e.verts[1].co; Le = (c2 - a).length
                if Le < 4.5 or max(v.co.z for v in f.verts) - a.z < 3.2: continue
                nh = Vector((f.normal.x, f.normal.y, 0)).normalized(); up = -nh; yaw = math.atan2(nh.x, -nh.y)
                tan = math.sqrt(max(1e-6, 1 - nz * nz)) / nz  # rise per metre in
                nd = int((Le - 2.4) / 3.3)
                for k in range(nd):
                    q = a + (c2 - a) * ((1.2 + (Le - 2.4) * (k + 0.5) / nd) / Le)
                    q = q + up * 1.5; q.z = a.z + 1.5 * tan
                    if not all(pip(q.x + up.x * s + ux * r, q.y + up.y * s + uy * r, poly2) for s in (0.2, 3.0) for r in (-1.1, 1.1) for ux, uy in [((c2 - a).x / Le, (c2 - a).y / Le)]): continue
                    put('dorm', (q.x, q.z - 0.15, -q.y), yaw, 1, 1, col(L['wall'], L['roof']))
        elif f.material_index == 2 and L['style'] in ('block', 'band', 'burger') and A > 25:
            poly2 = [(v.co.x, v.co.y) for v in f.verts]; z = f.calc_center_median().z
            np_ = A / 140.0; np_ = int(np_) + (1 if rnd.random() < np_ % 1 else 0)
            xs = [p[0] for p in poly2]; ys = [p[1] for p in poly2]
            el = max(f.edges, key=lambda e: e.calc_length()); d = el.verts[1].co - el.verts[0].co; yaw = math.atan2(d.y, d.x)
            for _ in range(np_ * 3):
                if np_ <= 0: break
                x = min(xs) + rnd.random() * (max(xs) - min(xs)); y = min(ys) + rnd.random() * (max(ys) - min(ys))
                if not all(pip(x + dx, y + dy, poly2) for dx, dy in ((1.6, 0), (-1.6, 0), (0, 1.6), (0, -1.6), (0, 0))): continue
                r = rnd.random(); np_ -= 1
                if r < 0.5: put('rbox', (x, z, -y), yaw, 1 + rnd.random() * 2.5, 0.8 + rnd.random() * 1.2)
                elif r < 0.8: put('rvent', (x, z, -y), yaw, 0.5 + rnd.random() * 0.4, 0.6 + rnd.random() * 0.8)
                else: put('rsky', (x, z, -y), yaw, 1.2 + rnd.random() * 2, 0.35)
    # the shell's colours
    for f in bm.faces:
        if f.material_index == 1: f.material_index = L['wall']
        elif f.material_index == 2: f.material_index = L['flat']
        else: f.material_index = L['roof'] if not (f.normal.z < 0.45 and f.calc_center_median().z - base > 22) else L['slate']
    return bm, nwin

# ---------------------------------------------------------------- export
def tris_of(bm, conv, q, weld_pos=False):
    """triangles of a bmesh as (verts, index, colour per triangle), vertices welded per face (flat shading in the game);
    weld_pos: by position only (the shells: the game splits them per triangle)"""
    tm = bm.copy(); bmesh.ops.triangulate(tm, faces=tm.faces[:]); tm.normal_update(); T = []
    for f in tm.faces:
        fk = (f.material_index, round(f.normal.x, 3), round(f.normal.y, 3), round(f.normal.z, 3))
        t = [tuple(int(round(c * q)) for c in conv(v.co)) for v in f.verts]
        if len(set(t)) < 3: continue
        r = t.index(min(t)); T.append((fk, tuple(t[r:] + t[:r])))
    tm.free(); T.sort()
    V = []; I = []; C = []; key = {}
    for fk, t in T:
        for p in t:
            k = p if weld_pos else (p, fk)
            if k not in key: key[k] = len(V); V.append(p)
            I.append(key[k])
        C.append(fk[0])
    return V, I, C

b64 = lambda b: base64.b64encode(b).decode()
i16 = lambda v: max(-32768, min(32767, int(round(v))))
u16s = lambda c: c - 65536 if c > 32767 else c   # two colour bytes in an Int16

def export(shells, foots, info, at):
    keys = sorted(set(k for k, _ in shells) | set(k for k, _ in PUT) | set(k for k, _ in RUN))
    out = {'pal': PAL, 'kits': {}, 'flat': sorted(k for k in FLAT if k in set(k for _, k in PUT) | set(k for _, k in RUN)), 'ch': []}; used = set(k for _, k in PUT) | set(k for _, k in RUN)
    ktri = {}
    for name, bm in KITS.items():
        if name not in used: continue
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000)
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, name
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        ktri[name] = len(C)
    ntri = 0; nkit = collections.Counter()
    byk = collections.defaultdict(list)
    for k, bm in shells: byk[k].append(bm)
    for key in keys:
        o = [key[0] * CH + CH / 2, 0.0, key[1] * CH + CH / 2]
        ys = [v.co.z for bm in byk.get(key, []) for v in bm.verts]
        o[1] = round(min(ys), 1) if ys else 20.0
        ch = {'o': o}
        if len(key) > 2 and key[2] in OWN: ch['own'] = key[2]  # modelled elsewhere (OWN)
        elif len(key) > 2:  # the cuts through it: the game fades the chunk while the car is in one (a and b, the line, hw, and its top: the ground's lower end plus h)
            ch['fade'] = [[round(v, 2) for v in (*c['a'], *c['b'], c['hw'], min(at(*c['a']), at(*c['b'])) + c['h'])] for c in CUTS[key[2]]]
        # the shells as polygons (the game triangulates them): points welded by position, each face its point count,
        # its points and a colour
        V, F, C = [], [], []; vk = {}
        for bm in byk.get(key, []):
            for f in sorted(bm.faces, key=lambda f: (f.material_index, tuple(sorted((round(v.co.x, 2), round(v.co.y, 2), round(v.co.z, 2)) for v in f.verts)))):
                pts = [(int(round((v.co.x - o[0]) * 100)), int(round((v.co.z - o[1]) * 100)), int(round((-v.co.y - o[2]) * 100))) for v in f.verts]
                q = []
                for p in pts:
                    if not q or p != q[-1]: q.append(p)
                if len(q) > 1 and q[0] == q[-1]: q.pop()
                if len(q) < 3: continue
                r = q.index(min(q)); q = q[r:] + q[:r]
                F.append(len(q))
                for p in q:
                    if p not in vk: vk[p] = len(V); V.append(p)
                    F.append(vk[p])
                C.append(f.material_index); ntri += len(q) - 2
        # written delta coded, as plain numbers (they compress far better than base64): p each new point's x, y, z (cm) less
        # the last's; f per face its count, then per point 0 for the next new one, else how far back from it
        if C:
            P, FF, nn, last = [], [], 0, (0, 0, 0); k = 0
            while k < len(F):
                n = F[k]; FF.append(n)
                for i in F[k + 1:k + 1 + n]:
                    if i == nn: FF.append(0); P += [V[i][j] - last[j] for j in range(3)]; last = V[i]; nn += 1
                    else: FF.append(nn - i)
                k += n + 1
            ch['p'] = P; ch['f'] = FF; ch['c'] = C
        for tab, nm in ((PUT, 'put'), (RUN, 'run')):
            d = {}
            for (k2, kn), rows in sorted(tab.items()):
                if k2 != key: continue
                R = []
                for x, y, z, yaw, s1, s2, c in rows:
                    yaw = math.atan2(math.sin(yaw), math.cos(yaw))
                    R.append([i16((x - o[0]) * 100), i16((y - o[1]) * 100), i16((z - o[2]) * 100), i16(yaw * 1e4), i16(s1 * 100), i16(s2 * 1000 if nm == 'put' else s2), c])
                    m = 1 if nm == 'put' else s2; nkit[kn] += m; ntri += ktri[kn] * m
                R.sort(key=lambda r: (r[3], r[0], r[2], r[1], r[4], r[5], r[6])); a = []; pv = [0] * 7
                for r in R: a += [r[i] - pv[i] for i in range(7)]; pv = r
                d[kn] = a
            if d: ch[nm] = d
        out['ch'].append(ch)
    F = []
    for b in foots:
        x0, z0 = round(b['foot'][0][0]), round(b['foot'][0][1])
        F += [x0, z0, i16(b['base'] * 10), i16(b['top'] * 10), len(b['foot'])]
        for p in b['foot']: F += [i16((p[0] - x0) * 10), i16((p[1] - z0) * 10)]
    out['foot'] = b64(struct.pack('<%dh' % len(F), *F))
    # the openings, for the colliders: [the building's place in foot, ax, az, bx, bz, hw] (the game leaves the footprint's
    # colliders out inside them and walls their sides where they lie inside the footprint)
    out['cut'] = [[k, *[round(v, 2) for v in (*c['a'], *c['b'], c['hw'])]] for k, b in enumerate(foots) for c in CUTS.get(b['id'], [])]
    for kn, m in sorted(nkit.items()): print('  %-7s %4d tris x %6d' % (kn, ktri[kn], m))
    print('chunks', len(keys), 'triangles', ntri)
    head = ('// The Zürich city map\'s buildings from the turn onto Rämistrasse to the finish (%s m along the route), generated by\n'
            '// tools/zh2_city.py in Blender from Stadt Zürich\'s 3D building model (Bauten - Kombinierte Darstellung heute, LoD2): %d\n'
            '// buildings, the model\'s walls and roofs with 3D facades (kits placed on them). Do not edit by hand. Format: see the\n'
            '// tool\'s header. Data © Stadt Zürich (Open Government Data).\n') % (', '.join('%d-%d' % r[:2] for r in RANGES), len(foots))
    js = head + 'const ZH2_CITY = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend): chunks baked whole
def bake_scene(shells, keys):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    for hx in PAL:
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,)
        bs.inputs['Roughness'].default_value = 0.15 if hx in (PAL[GLASS], PAL[SHOPGL]) else 0.85
        mats.append(m)
    KT = {}
    for name, bm in KITS.items():
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000); KT[name] = ([(v[0] / 1000, v[1] / 1000, v[2] / 1000) for v in V], I, C)
    for key in keys:
        bm = bmesh.new()
        for k2, sb in shells:
            if k2 == key:
                me = bpy.data.meshes.new('t'); sb.to_mesh(me); bm.from_mesh(me); bpy.data.meshes.remove(me)
        def place(kn, x, y, z, yaw, sx, sy, c):
            V, I, C = KT[kn]; cy, sn = math.cos(yaw), math.sin(yaw); vs = []
            for lx, ly, lz in V:
                lx *= sx; ly *= sy; gx = x + lx * cy + lz * sn; gy = y + ly; gz = z - lx * sn + lz * cy
                vs.append(bm.verts.new((gx, -gz, gy)))
            for t in range(len(C)):
                try: f = bm.faces.new([vs[I[3 * t]], vs[I[3 * t + 1]], vs[I[3 * t + 2]]])
                except ValueError: continue
                m = C[t]; f.material_index = (c & 255) if m == A_ else ((c >> 8) & 255) if m == B_ else m
        for (k2, kn), rows in PUT.items():
            if k2 == key:
                for r in rows: place(kn, *r)
        for (k2, kn), rows in RUN.items():
            if k2 == key:
                for x, y, z, yaw, step, n, c in rows:
                    for j in range(n): place(kn, x + step * j * math.cos(yaw), y, z - step * j * math.sin(yaw), yaw, 1, 1, c)
        me = bpy.data.meshes.new('ch%d_%d' % key); bm.to_mesh(me); bm.free()
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(me.name, me); sc.collection.objects.link(ob)
    return sc

def render(sc, out, views, at):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.7
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.02; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(40), 0, math.radians(150))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 16)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.view_settings.view_transform = 'Standard'
    # the ground: a plane at each view's terrain height
    os.makedirs(out, exist_ok=True)
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

# ---------------------------------------------------------------- main
def main():
    global E0g, N0g
    D = read_dem(DEM); E0g, N0g = D['E0'], D['N0']; at = D['at']; route = Route(D['route'])
    B, new, prep = read_buildings(D, route)
    bld, roads = read_osm(OSM)
    info = []
    for rid in new:
        b = B[rid]
        if b['art'] == 'EO13': continue  # shelters: the tram stops' are the map's own (zh2Stop), the rest OSM's canopies
        xs = [p[0] for p in b['foot']]; zs = [p[1] for p in b['foot']]; cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
        o = osm_at(b['foot'], bld); rnd = random.Random(rid * 7919 + 1)
        # the ground floor's level: the terrain's lowest along the footprint (the model's base, h_boden, is the cellar's
        # floor, about 3 m under the street), the base where the terrain doesn't reach
        gs = []
        for (x0, z0), (x1, z1) in zip(b['foot'], b['foot'][1:] + b['foot'][:1]):
            n = max(1, int(math.hypot(x1 - x0, z1 - z0) / 2))
            for k in range(n): g = at(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); gs.append(g) if g == g else None
        b['g0'] = max(b['base'], min(gs)) if gs else b['base']
        info.append((b, o, route.along(cx, cz), looks(b, o, route.along(cx, cz), rnd), rnd, (cx, cz)))
    print(len(new), 'buildings new to the map,', len(info), 'modelled')
    if opt.get('list'):
        for b, o, s, L, rnd, c in sorted(info, key=lambda q: q[2]):
            print('%5d %4.0f m  %-5s h %4.1f  %-7s %s' % (b['id'], s, b['art'], b['top'] - b['base'], L['style'], L['name']))
        return
    make_kits()
    for bm in KITS.values(): cull(bm)
    xs = [c[0] for *_, c in info]; zs = [c[1] for *_, c in info]
    occ = Occ(B, prep, new, (min(xs), min(zs), max(xs), max(zs)))
    shells, foots = [], []; nwin = 0
    for b, o, s, L, rnd, (cx, cz) in info:
        key = (int(math.floor(cx / CH)), int(math.floor(cz / CH))) + ((b['id'],) if b['id'] in CUTS or b['id'] in OWN else ())  # a building with an opening: a chunk of its own (it fades); one modelled elsewhere (OWN)
        bm, nw = model(b, L, at, occ, roads, route, key, rnd); nwin += nw
        shells.append((key, bm)); foots.append(b)
    print('window runs', nwin)
    export(shells, foots, info, at)
    if opt.get('render') or opt.get('blend'):
        V = {  # name: eye, target (Blender frame: x, -z, y), lens; the targets on the route
            'niederdorf': (1820, 40, 22), 'central': (2120, 70, 20), 'seiler': (1530, 40, 25), 'polyb': (1700, 40, 30), 'usz': (700, 40, 40)}
        views = {}; ks = set()
        for nm, (sm, dist, lens) in V.items():
            if opt.get('views') and nm not in opt['views'].split(','): continue
            for a, bb, s, Ls in route.segs:
                if s <= sm < s + Ls:
                    u = (sm - s) / Ls; x, z = a[0] + (bb[0] - a[0]) * u, a[1] + (bb[1] - a[1]) * u; g = at(x, z); g = g if g == g else 20
                    dx, dz = (bb[0] - a[0]) / Ls, (bb[1] - a[1]) / Ls
                    views[nm] = ((x - dx * dist * 1.1, -(z - dz * dist * 1.1), g + dist * 0.9), (x + dx * 10, -(z + dz * 10), g), lens)
                    for i in range(-1, 2):
                        for j in range(-1, 2): ks.add((int(math.floor(x / CH)) + i, int(math.floor(z / CH)) + j))
        sc = bake_scene(shells, sorted(k for k in ks if any(k == k2 for k2, _ in shells)))
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'): render(sc, opt['render'], views, at)

main()
