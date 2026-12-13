"""The Zürich city map's Polybahn valley station at Central and the little square before it, modelled in Blender: writes
src/c9_zurich2_talstation.js (ZH2_TAL).

    sh data/zurich/fetch.sh                                   (the 3D model and the terrain, see data/zurich/README.md)
    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely   (once: Blender 5.3 as a Python module)
    /tmp/bpy/bin/python tools/zh2_talstation.py [--render DIR] [--samples N] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_talstation.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) into DIR; --blend FILE saves the scene (the shell, each kit once, every
placement a linked duplicate of its kit). The tool rebuilds the file byte for byte.

What it is: the house of 1888 on Central's east side whose ground floor is the Polybahn's valley station (Stadt Zürich's
3D model, building 7803, EGID 140004): its cars come in at the first floor from the truss over Seilergraben (zh2Polybahn
in src/c9_zurich2.js draws the truss, the portal in the east face and the cars). From open data only (photos and a
Google Earth view were looked at for what is there, nothing measured from them):
  - the shell: the city's model (LoD2: walls, the mansard, the stair tower rising over it, the roof's top), as it is,
    read from data/zurich/raw/bld/data.gpkg (tools/zh2_city.py's source); its footprint's jogs are the west front's
    pilasters, so the bays and window axes come from it (WEST);
  - the ground: the terrain model (src/c9_zurich2_dem.js), as the game has it;
  - the square: from the west front to the street's kerb (OpenStreetMap's carriageways at their widths), its trees,
    bicycle stand, fountain and ticket machine OpenStreetMap's (zh2City places those).
Designed (after photos): white plaster over a rusticated sandstone ground floor of round-arched openings, the Polybahn's
way in under the middle one; a string course; three floors of windows in stone surrounds (hoods on the first, keystones
on the third); the main cornice with modillions; dormers on the mansard; on the north front, towards the bridge, three
large advertising panels (plain colours, no lettering or logos: the real ones are brands') either side of the stair
tower, glazed behind a screen of upright steel fins; the square paved in stone slabs, iron grates round its trees, a ring
bench round the northern one, bicycle stands with bicycles along the front, bins.

How it sits in the game (zh2Talstation in src/c9_zurich2.js): the city model's chunk of building 7803 (tools/zh2_city.py's
OWN) is left out and this one built in its place; its footprint stays the collider it was (zh2CityModel). The square is
laid in zh2City's paving layer on the terrain's own triangles (lay), OpenStreetMap's layers give way to it (cut), and its
benches, stands and bins are colliders (box, circ). People stand on it (spots) on their own random numbers.

Frame: the map's (x east, y up, z south, metres). In Blender (x, -z, y), Z up. A kit is modelled in its own frame: x along
the wall, y up, z out of it, the origin on the wall's face at its foot.

ZH2_TAL = { o: [x, y, z] (m), pal: ['#rrggbb', ...],
  shells: [{ v, i, c, cast }], kits: { name: { v, i, c } }, put: { name: base64 Int16 placements }, cast: [kit names]
    (as ZH2_BRG's: zh2KitMeshes builds it), city: 7803 (the city model's building it replaces),
  door: [x, y, z, yaw 1e-4 rad] (the way in: the sign over it, cm), lay: base64 Int16 [x, y, z] in cm from o, three per
  triangle (the square), cut: base64 Int16 [x, z] in cm from o, three per triangle, zone: the same (none),
  box: [[x, z, hx, hz, yaw, y0, y1] in cm and 1e-4 rad], circ: [[x, z, r] in cm], spots: [[x, y, z in cm, facing x, z * 100]] }
Data © Stadt Zürich (Open Government Data), © swisstopo, © OpenStreetMap contributors (ODbL).
"""
import sys, os, math, re, gzip, base64, struct, json, random, sqlite3

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_talstation.js'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
OSMJS = os.path.join(ROOT, 'src', 'c9_zurich2_osm.js')
GPKG = opt.get('gpkg', os.path.join(ROOT, 'data', 'zurich', 'raw', 'bld', 'data.gpkg'))

import shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import unary_union
import bpy, bmesh
from mathutils import Vector

# the route's traced line (src/c9_zurich2_dem.js), read with tools/zh2_city.py's own reader, as tools/zh2_hb.py does: nothing
# solid and nobody stands within CORRIDOR m of it (zh2City's corridor: the stage's half-width, 5 m, and 1.2 m more), where the
# game leaves OpenStreetMap's trees out too (the square's northern one)
CITY = os.path.join(HERE, 'zh2_city.py')
def from_city(names):
    import ast
    tree = ast.parse(open(CITY, encoding='utf-8').read())
    body = [n for n in tree.body if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in names)
            or (isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in names for t in n.targets))]
    ns = {'math': math, 're': re, 'base64': base64, 'struct': struct, 'json': json, 'Vector': Vector}
    exec(compile(ast.Module(body=body, type_ignores=[]), CITY, 'exec'), ns); return ns
CT = from_city({'read_dem', 'Route'})
ROUTE = CT['Route'](CT['read_dem'](os.path.join(ROOT, 'src', 'c9_zurich2_dem.js'))['route'])
CORRIDOR = 6.3

# ---------------------------------------------------------------- what is built
CITY_ID = 7803                         # the city model's building (EGID 140004)
E0, N0, Y0 = 2683500, 1247500, 406     # the map's frame (tools/zurich2/frame.json)
# the floors (the map's y): the rusticated ground floor to GF, its string course, three floors, the main cornice under the eaves
GF = 8.2; BAND = 0.36
FLOORS = [('w1', 9.25, 2.2), ('w2', 13.1, 2.05), ('w3', 16.9, 1.75)]  # kit, sill's top, height
WIN_W = 1.24
SPRING = 6.35                          # the ground floor's arches: where they spring, their opening's width
ARCH_W = 1.5
CORNICE = 0.66                         # the main cornice's height under the wall's top
COURSE = 0.5                           # the rustication's courses
DORMER = 0.3                           # the dormers' fronts this far out from the wall's line (the mansard's foot is 0.2-0.3 m out)
# the fronts: footprint vertices from..to (as the ring runs), the axes (along the front's own direction: z on the west and east
# fronts, x on the north), what stands where
WEST = dict(axes=[-384.68, -387.29, -390.30, -393.30, -395.90], door=-390.30, top=20.12)
NORTH = dict(arches=[-13.4, 8.9], kiosk=(-11.1, 7.05, 7.25), tower=(-5.79, 0.83, 7.2, 24.5, -399.63), top=20.12,
             ads=[(-15.0, -6.6, 8.9, 19.25, 'A'), (1.6, 10.2, 13.45, 19.25, 'B'), (1.6, 10.2, 8.9, 12.95, 'C')],
             dormers=[-13.3, -9.1, 3.3, 6.3, 9.0])
EAST = dict(axes=[-385.6, -388.6, -391.6, -394.6, -397.6], portal=(-389.6, -383.2, 7.7, 14.0), top=20.41,
            dormers=[-386.0, -391.1, -394.2, -397.2])
# the square: a rough outline from the west front to the street's middle (OpenStreetMap's carriageways are taken out of it)
SQUARE = [(-15.85, -398.8), (-17.8, -397.6), (-19.9, -394.4), (-21.9, -395.3), (-25.9, -396.1), (-29.7, -385.5), (-31.6, -377.4),
          (-29.0, -373.2), (-22.0, -370.6), (-14.5, -370.6), (-14.5, -382.4), (-15.9, -382.4)]  # (up to the houses' walls: their footprints are taken out)
STANDS = dict(z=(-380.8, -373.6), x=-17.35, every=0.9)   # bicycle stands along the front of Limmatquai 142, south of the station
RING = dict(tree=(-23.8, -376.0), r=1.25)               # the ring bench round the southern tree (the northern one is in the corridor)

PAL = ['#ebe7de',  # 0 plaster (white)
       '#ddd7cb',  # 1 plaster, the party wall
       '#c9bba0',  # 2 sandstone: surrounds, bands, cornice
       '#b5a78c',  # 3 sandstone in shade: the rustication, the arches' rings
       '#a39579',  # 4 sandstone, darker: plinth, keystones
       '#2d3a43',  # 5 glass
       '#f3f1eb',  # 6 window frames
       '#565b60',  # 7 slate (the mansard)
       '#7f8487',  # 8 the roof's top, zinc
       '#8b8e8e',  # 9 flat roofs
       '#262b30',  # 10 the doors, the way in
       '#1d3d86',  # 11 advertising A (deep blue)
       '#4a77d1',  # 12 A's lighter field
       '#c42030',  # 13 B (red)
       '#f2eee6',  # 14 B's white field
       '#1b1c1f',  # 15 C (black)
       '#b9bdc1',  # 16 C's silver band
       '#3d4246',  # 17 steel: the tower's fins, the panels' frames, grates
       '#7b8a85',  # 18 zinc flashing (dormers' tops)
       '#8c5b3b',  # 19 wood (the ring bench)
       '#2a2c2d',  # 20 iron (grates, stands)
       '#a7a6a1',  # 21 granite
       '#3a5a7c',  # 22 a bicycle's frame (blue)
       '#9e2b25',  # 23 a bicycle's frame (red)
       '#1f2021',  # 24 tyres
       '#4b5d4a',  # 25 bins (green)
       ]
WALL, PARTY, SAND, RUST, DARKS, GLASS, FRAME, SLATE, ZINC, FLAT, DOOR = range(11)
ADA, ADA2, ADB, ADB2, ADC, ADC2, STEEL, FLASH, WOOD, IRON, GRAN, BIKE1, BIKE2, TYRE, BIN = range(11, 26)

# ---------------------------------------------------------------- the terrain model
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

def terrain(D):
    g, cs, x0, z0, nx = D['g'], D['cs'], D['x0'], D['z0'], D['nx']
    def at(x, z):
        fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        hA, hB, hC, hD = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i + 1], g[(j + 1) * nx + i]
        return hA + u * (hC - hD) + v * (hD - hA) if v > u else hA + u * (hB - hA) + v * (hC - hB)
    return at

def on_grid(D, geom):
    """geom laid on the grid's triangles (as the game splits its cells) at their heights: [[(x, y, z) x3]]"""
    g, cs, x0, z0, nx = D['g'], D['cs'], D['x0'], D['z0'], D['nx']; P = lambda i, j: (x0 + i * cs, z0 + j * cs); out = []
    bx0, bz0, bx1, bz1 = geom.bounds
    for j in range(int((bz0 - z0) // cs) - 1, int((bz1 - z0) // cs) + 2):
        for i in range(int((bx0 - x0) // cs) - 1, int((bx1 - x0) // cs) + 2):
            for q in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))):
                T = Polygon([P(*p) for p in q]); part = T.intersection(geom)
                if part.is_empty or part.area < 1e-6: continue
                (xa, za), (xb, zb), (xc, zc) = [P(*p) for p in q]; ha, hb, hc = [g[p[1] * nx + p[0]] for p in q]
                det = (zb - zc) * (xa - xc) + (xc - xb) * (za - zc)
                def h(x, z):
                    l0 = ((zb - zc) * (x - xc) + (xc - xb) * (z - zc)) / det; l1 = ((zc - za) * (x - xc) + (xa - xc) * (z - zc)) / det
                    return l0 * ha + l1 * hb + (1 - l0 - l1) * hc
                for pg in polys(part):
                    for t in tris2d(pg): out.append([(p[0], h(*p), p[1]) for p in t])
    return out

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon) and p.area > 1e-6]

def tris2d(poly):
    out = []
    for t in shapely.constrained_delaunay_triangles(poly).geoms:
        c = list(t.exterior.coords)[:3]
        if abs((c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0])) > 1e-9: out.append(c)
    out.sort(); return out

# ---------------------------------------------------------------- the city's model of the building
def parse(buf):
    """a GeoPackage geometry (a polyhedral surface or a multi-polygon, Z): its polygons' rings"""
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

def newell(pts):
    n = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1])
    return n

def read_building():
    db = sqlite3.connect('file:' + GPKG + '?mode=ro', uri=True)
    geom = db.execute('select geom from "geoz.kombi_lod1_2_heute_3d" where id=?', (CITY_ID,)).fetchone()[0]
    faces, foot = [], None
    for f in parse(geom):
        ring = [(p[0] - E0, p[2] - Y0, N0 - p[1]) for p in f[0][:-1]]
        if max(p[1] for p in ring) < 0.3: foot = [(p[0], p[2]) for p in ring]; continue  # the ground face: the footprint
        faces.append(ring)
    return faces, foot

# ---------------------------------------------------------------- OpenStreetMap: the streets round the square
def read_osm():
    t = open(OSMJS, encoding='utf-8').read()
    def arr(k):
        m = re.search(r'\n' + k + r':(\[.*?\])(,\n[a-z]+:|\};)', t, re.S); return json.loads(m.group(1))
    pl = lambda a: [(a[i] / 10, a[i + 1] / 10) for i in range(0, len(a), 2)]
    roads = [(r[0], r[1] / 10, pl(r[2])) for r in arr('roads')]
    trees = arr('trees'); trees = [(trees[k] / 10, trees[k + 1] / 10) for k in range(0, len(trees), 3)]
    blds = [pl(b[3]) for b in arr('bld')]
    return roads, trees, blds

# ---------------------------------------------------------------- building blocks (game frame in, Blender out)
def B(p): return Vector((p[0], -p[2], p[1]))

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
    def boxp(s, c8, m, faces=(0, 1, 2, 3, 4, 5)):
        ctr = [sum(p[k] for p in c8) / 8 for k in range(3)]
        Q = ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
        for n in faces: s.face([c8[k] for k in Q[n]], m, out=ctr)
    def box(s, x, z, ux, uz, a0, a1, b0, b1, y0, y1, m, faces=(0, 1, 2, 3, 4, 5)):
        """a box at (x, z): a0..a1 along (ux, uz), b0..b1 out of the wall (-uz, ux), y0..y1 up"""
        P = lambda a, b, y: (x + ux * a - uz * b, y, z + uz * a + ux * b)
        s.boxp([P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1)], m, faces)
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
    """kit name at (x, y, z), its local x along (ux, uz) and its local z out to (-uz, ux)"""
    PUT[name].append((x, y, z, math.atan2(-uz, ux), sx, sy))

def kbox(M, x0, x1, y0, y1, z0, z1, m, faces=(0, 1, 2, 3, 4, 5)):
    M.boxp([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], m, faces=faces)

FRONT = (0, 1, 2, 3, 4)  # a box on the wall: no back face (index 5 is the side x0; faces: bottom, top, z0, x1, z1, x0)

def kface(M, pts, m):  # a face in the kit's frame, facing out (+z)
    M.face(pts, m, want=(0, 0, 1))

# --- the windows: glass just proud of the wall, the casements' frames, a stone surround round the opening, a sill
def window(M, w, h, hood=False, key=False):
    g = 0.014; kface(M, [(-w / 2, 0, g), (w / 2, 0, g), (w / 2, h, g), (-w / 2, h, g)], GLASS)
    f = 0.06
    for x0, x1, y0, y1 in ((-w / 2, -w / 2 + f, 0, h), (w / 2 - f, w / 2, 0, h), (-w / 2, w / 2, h - f, h), (-w / 2, w / 2, 0, f),
                           (-0.03, 0.03, 0, h), (-w / 2, w / 2, h * 0.7, h * 0.7 + 0.05)):
        kbox(M, x0, x1, y0, y1, g, 0.05, FRAME, faces=(0, 1, 3, 4, 5))
    s = 0.15; d = 0.085  # the surround: a band round the opening, its reveal
    for x0, x1, y0, y1 in ((-w / 2 - s, -w / 2, -0.02, h + s), (w / 2, w / 2 + s, -0.02, h + s), (-w / 2, w / 2, h, h + s)):
        kbox(M, x0, x1, y0, y1, 0, d, SAND, faces=(0, 1, 3, 4, 5))
    kbox(M, -w / 2 - 0.22, w / 2 + 0.22, -0.16, 0.0, 0, 0.17, SAND, faces=(0, 1, 3, 4, 5))  # the sill
    for sd in (-1, 1): kbox(M, sd * (w / 2 + 0.03) - 0.07, sd * (w / 2 + 0.03) + 0.07, -0.42, -0.16, 0, 0.12, SAND, faces=(0, 3, 4, 5))  # its consoles
    if hood:  # a straight cornice on consoles over the first floor's
        kbox(M, -w / 2 - 0.34, w / 2 + 0.34, h + s + 0.2, h + s + 0.36, 0, 0.26, SAND, faces=(0, 1, 3, 4, 5))
        kbox(M, -w / 2 - 0.26, w / 2 + 0.26, h + s, h + s + 0.2, 0, 0.12, SAND, faces=(0, 1, 3, 4, 5))
        for sd in (-1, 1): kbox(M, sd * (w / 2 + 0.08) - 0.07, sd * (w / 2 + 0.08) + 0.07, h - 0.3, h + s + 0.2, 0.085, 0.2, SAND, faces=(0, 3, 4, 5))
    if key: kbox(M, -0.13, 0.13, h - 0.05, h + s + 0.12, 0, 0.13, DARKS, faces=(0, 1, 3, 4, 5))

@kit('w1')
def _(M): window(M, WIN_W, FLOORS[0][2], hood=True)
@kit('w2')
def _(M): window(M, WIN_W, FLOORS[1][2])
@kit('w3')
def _(M): window(M, WIN_W - 0.06, FLOORS[2][2], key=True)
@kit('w0')
def _(M): window(M, 1.0, 1.25, key=True)  # the east front's ground floor

# --- the ground floor's arches: below the spring (stretched up from the ground: sy is the spring's height over it) and the head
R0 = ARCH_W / 2; RW = 0.3
@kit('archlow')
def _(M):
    g = 0.014; w = ARCH_W
    kface(M, [(-w / 2, 0, g), (w / 2, 0, g), (w / 2, 1, g), (-w / 2, 1, g)], GLASS)
    for x0, x1 in ((-w / 2, -w / 2 + 0.07), (w / 2 - 0.07, w / 2), (-0.03, 0.03)): kbox(M, x0, x1, 0, 1, g, 0.05, FRAME, faces=(1, 3, 4, 5))
    for sd in (-1, 1): kbox(M, sd * w / 2, sd * (w / 2 + RW), 0, 1, 0, 0.1, RUST, faces=(1, 3, 4, 5))
@kit('doorlow')
def _(M):  # the way in: dark doors, glazed above
    g = 0.014; w = ARCH_W
    kface(M, [(-w / 2, 0, g), (w / 2, 0, g), (w / 2, 1, g), (-w / 2, 1, g)], DOOR)
    for x0, x1 in ((-w / 2, -w / 2 + 0.07), (w / 2 - 0.07, w / 2), (-0.035, 0.035)): kbox(M, x0, x1, 0, 1, g, 0.06, STEEL, faces=(1, 3, 4, 5))
    for sd in (-1, 1): kbox(M, sd * w / 2, sd * (w / 2 + RW), 0, 1, 0, 0.1, RUST, faces=(1, 3, 4, 5))
def archtop(M, fill):
    g = 0.014; n = 9
    pts = [(R0 * math.cos(math.pi * k / n), R0 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    kface(M, [(x, y, g) for x, y in pts], fill)
    kbox(M, -R0, R0, -0.04, 0.04, g, 0.05, FRAME, faces=(0, 1, 3, 4, 5))  # the transom at the spring
    for k in range(n):  # the voussoirs: a ring RW wide, proud of the wall; the keystone in the middle
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n; d = 0.1 if k != n // 2 else 0.17; r1 = R0 + RW + (0.12 if k == n // 2 else 0)
        P = lambda r, a, z: (r * math.cos(a), r * math.sin(a), z)
        kface(M, [P(R0, a0, d), P(r1, a0, d), P(r1, a1, d), P(R0, a1, d)], RUST if k % 2 else SAND if k != n // 2 else DARKS)
        M.face([P(R0, a0, 0), P(R0, a1, 0), P(R0, a1, d), P(R0, a0, d)], RUST, out=(0, 0, 0.05))  # its soffit (the reveal)
        M.face([P(r1, a0, 0), P(r1, a1, 0), P(r1, a1, d), P(r1, a0, d)], RUST, want=(math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2), 0))
@kit('archtop', cast=True)
def _(M): archtop(M, GLASS)
@kit('doortop', cast=True)
def _(M): archtop(M, GLASS)

# --- the rustication: a course of stones 1 m along (stretched), COURSE high, its top and bottom edges chamfered (the joints)
@kit('rust')
def _(M):
    h = COURSE; c = 0.05; d = 0.06
    kface(M, [(-0.5, c, d), (0.5, c, d), (0.5, h - c, d), (-0.5, h - c, d)], RUST)
    M.face([(-0.5, h - c, d), (0.5, h - c, d), (0.5, h, 0.0), (-0.5, h, 0.0)], SAND, want=(0, 1, 1))
    M.face([(-0.5, 0, 0.0), (0.5, 0, 0.0), (0.5, c, d), (-0.5, c, d)], DARKS, want=(0, -1, 1))
@kit('plinth', cast=True)
def _(M):  # the plinth: 1 m along, 1 m up (stretched: from under the ground to its top), a chamfered top
    kface(M, [(-0.5, 0, 0.12), (0.5, 0, 0.12), (0.5, 0.92, 0.12), (-0.5, 0.92, 0.12)], DARKS)
    M.face([(-0.5, 0.92, 0.12), (0.5, 0.92, 0.12), (0.5, 1, 0), (-0.5, 1, 0)], SAND, want=(0, 1, 1))
# --- the string course over the ground floor and the main cornice (1 m along, stretched): profiles stepping out
def profile(M, prof, m):
    """a moulding 1 m along x: the profile (y, z) runs from the wall's foot out and up and back to the wall; its ends capped"""
    for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
        if abs(y1 - y0) < 1e-6 and abs(z1 - z0) < 1e-6: continue
        M.face([(-0.5, y0, z0), (0.5, y0, z0), (0.5, y1, z1), (-0.5, y1, z1)], m, want=(0, -(z1 - z0), y1 - y0))
    for x in (-0.5, 0.5): M.face([(x, y, z) for y, z in prof], m, want=(x, 0, 0))
@kit('band', cast=True)
def _(M):
    profile(M, [(0, 0), (0.0, 0.1), (0.14, 0.1), (0.2, 0.18), (BAND - 0.05, 0.18), (BAND, 0.06), (BAND, 0.0)], SAND)
@kit('cornice', cast=True)
def _(M):
    H = CORNICE
    profile(M, [(0, 0), (0.0, 0.12), (0.14, 0.12), (0.18, 0.2), (0.34, 0.2), (0.38, 0.5), (0.52, 0.58), (H, 0.58), (H, 0.0)], SAND)
@kit('mod', cast=True)
def _(M):  # a modillion under the cornice's corona
    kbox(M, -0.07, 0.07, 0.2, 0.37, 0.2, 0.5, DARKS, faces=(0, 3, 4, 5))
# --- the dormers on the mansard: front, cheeks and a segmental zinc top; its window
@kit('dormer', cast=True)
def _(M):
    w, h, d = 1.5, 1.95, 1.5
    kbox(M, -w / 2, w / 2, 0, h, -d, 0, SLATE, faces=(0, 2, 3, 5))  # the cheeks and the bottom, slate
    kface(M, [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)], WALL)
    g = 0.02; ww, wh = 0.86, 1.28
    kface(M, [(-ww / 2, 0.32, g), (ww / 2, 0.32, g), (ww / 2, 0.32 + wh, g), (-ww / 2, 0.32 + wh, g)], GLASS)
    for x0, x1, y0, y1 in ((-ww / 2 - 0.12, -ww / 2, 0.2, 0.32 + wh + 0.1), (ww / 2, ww / 2 + 0.12, 0.2, 0.32 + wh + 0.1), (-ww / 2, ww / 2, 0.32 + wh, 0.32 + wh + 0.1),
                           (-ww / 2 - 0.12, ww / 2 + 0.12, 0.2, 0.32), (-0.025, 0.025, 0.32, 0.32 + wh)):
        kbox(M, x0, x1, y0, y1, 0, 0.06, FRAME, faces=(0, 1, 3, 4, 5))
    n = 6; r = w / 2 + 0.12; top = h; rise = 0.38  # the segmental top: a curved roof over the front, back into the slope
    arc = [(-r + 2 * r * k / n, top + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]
    for (x0, y0), (x1, y1) in zip(arc, arc[1:]): M.face([(x0, y0, 0.12), (x1, y1, 0.12), (x1, y1, -d), (x0, y0, -d)], FLASH, want=(0, 1, 0))
    kface(M, [(x, y, 0.0) for x, y in arc], WALL)  # the gable under the top
# --- the stair tower's screen: an upright steel fin (stretched up)
@kit('fin', cast=True)
def _(M): kbox(M, -0.025, 0.025, 0, 1, 0, 0.22, STEEL, faces=(1, 2, 3, 4, 5))

# --- the square: tree grates, the ring bench, bicycle stands and bicycles, bins
@kit('grate')
def _(M):  # an iron grate 1.6 m square round a tree, flush with the paving, its frame of granite
    a = 0.8; b = 0.62; y = 0.07
    for x0, x1, z0, z1 in ((-a, a, -a, -b), (-a, a, b, a), (-a, -b, -b, b), (b, a, -b, b)): M.face([(x0, y + 0.02, z0), (x1, y + 0.02, z0), (x1, y + 0.02, z1), (x0, y + 0.02, z1)], GRAN, want=(0, 1, 0))
    M.face([(-b, y, -b), (b, y, -b), (b, y, b), (-b, y, b)], IRON, want=(0, 1, 0))
@kit('ring', cast=True)
def _(M):  # a ring bench round a tree, 8 sides, its seat facing out
    n = 8; r0, r1 = RING['r'], RING['r'] + 0.48
    P = lambda r, k, y: (r * math.cos(2 * math.pi * k / n + math.pi / 8), y, r * math.sin(2 * math.pi * k / n + math.pi / 8))
    for k in range(n):
        M.face([P(r0, k, 0.45), P(r1, k, 0.45), P(r1, k + 1, 0.45), P(r0, k + 1, 0.45)], WOOD, want=(0, 1, 0))
        M.face([P(r1, k, 0.38), P(r1, k + 1, 0.38), P(r1, k + 1, 0.45), P(r1, k, 0.45)], WOOD, out=(0, 0.4, 0))
        M.face([P(r0, k, 0.45), P(r0, k + 1, 0.45), P(r0, k + 1, 0.9), P(r0, k, 0.9)], WOOD, out=(0, 0.6, 0))  # the back, round the trunk
        a = 2 * math.pi * k / n + math.pi / 8; x, z = (r0 + r1) / 2 * math.cos(a), (r0 + r1) / 2 * math.sin(a)
        M.box(x, z, -math.sin(a), math.cos(a), -0.04, 0.04, -0.15, 0.15, 0, 0.38, IRON, faces=(1, 2, 3, 4, 5))
@kit('stand', cast=True)
def _(M):  # a bicycle stand: an inverted U of steel tube, 0.75 m long, 0.8 high
    t = 0.025
    for x in (-0.36, 0.36): kbox(M, x - t, x + t, 0, 0.72, -t, t, IRON, faces=(1, 2, 3, 4, 5))
    kbox(M, -0.36 - t, 0.36 + t, 0.72, 0.78, -t, t, IRON)
def bike(M, m):  # a bicycle across x (its wheels 0.66 apart, at z), leaning on its stand
    for x in (-0.53, 0.53):  # the wheels: a tyre as a ring of 10 flat segments in the x-y plane
        n = 10; r = 0.34
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p0, p1 = (x + r * math.cos(a0), r + r * math.sin(a0)), (x + r * math.cos(a1), r + r * math.sin(a1))
            q0, q1 = (x + (r - 0.04) * math.cos(a0), r + (r - 0.04) * math.sin(a0)), (x + (r - 0.04) * math.cos(a1), r + (r - 0.04) * math.sin(a1))
            for sz in (-0.02, 0.02): M.face([(p0[0], p0[1], sz), (p1[0], p1[1], sz), (q1[0], q1[1], sz), (q0[0], q0[1], sz)], TYRE, want=(0, 0, sz))
    def tube(a, b, w=0.035):
        dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy); nx, ny = -dy / L * w, dx / L * w
        for sz in (-w, w): M.face([(a[0] - nx, a[1] - ny, sz), (b[0] - nx, b[1] - ny, sz), (b[0] + nx, b[1] + ny, sz), (a[0] + nx, a[1] + ny, sz)], m, want=(0, 0, sz))
        for s_ in (-1, 1): M.face([(a[0] + s_ * nx, a[1] + s_ * ny, -w), (b[0] + s_ * nx, b[1] + s_ * ny, -w), (b[0] + s_ * nx, b[1] + s_ * ny, w), (a[0] + s_ * nx, a[1] + s_ * ny, w)], m, want=(s_ * nx, s_ * ny, 0))
    hub_r, hub_f, bb, seat, head = (-0.53, 0.34), (0.53, 0.34), (-0.05, 0.3), (-0.22, 0.86), (0.4, 0.9)
    for a, b in ((hub_r, bb), (bb, seat), (seat, hub_r), (seat, head), (bb, head), (head, hub_f)): tube(a, b)
    kbox(M, -0.32, -0.12, 0.86, 0.92, -0.06, 0.06, TYRE)  # the saddle
    kbox(M, 0.36, 0.44, 0.9, 1.02, -0.28, 0.28, STEEL)  # the handlebar
@kit('bike1', cast=True)
def _(M): bike(M, BIKE1)
@kit('bike2', cast=True)
def _(M): bike(M, BIKE2)
@kit('bin', cast=True)
def _(M):
    kbox(M, -0.03, 0.03, 0, 0.9, -0.03, 0.03, IRON); M.cyl(0, 0.16, 0.2, 0.2, 0.45, 0.95, BIN, n=8)

# ---------------------------------------------------------------- the building
BOX, CIRC, SPOTS = [], [], []

def collider(x, z, ux, uz, a0, a1, b0, b1, y0, y1):
    cx = x + ux * (a0 + a1) / 2 - uz * (b0 + b1) / 2; cz = z + uz * (a0 + a1) / 2 + ux * (b0 + b1) / 2
    BOX.append((cx, cz, abs(b1 - b0) / 2, abs(a1 - a0) / 2, math.atan2(ux, uz), y0, y1))

def classify(ring):
    n = newell(ring); L = math.sqrt(sum(c * c for c in n)) or 1; ny = n[1] / L
    if ny > 0.985: return FLAT
    if ny > 0.6: return ZINC
    if ny > 0.1: return SLATE
    if n[2] / L > 0.9 and max(p[2] for p in ring) > -384.2: return PARTY  # the south wall against Limmatquai 142 and its neighbour
    return WALL

class Front:
    """a front: the footprint's edges from vertex i0 to i1 (as the ring runs), each with its outward normal and its kit
    direction u (kits' local +z out of the wall); positions along it by the front's own axis (x or z)"""
    def __init__(s, foot, i0, i1, axis):
        poly = Polygon(foot); s.edges = []; s.axis = axis; n = len(foot); i = i0
        while i != i1:
            a, b = foot[i % n], foot[(i + 1) % n]; L = math.dist(a, b); i = (i + 1) % n
            if L < 0.05: continue
            dx, dz = (b[0] - a[0]) / L, (b[1] - a[1]) / L; nx, nz = dz, -dx
            m = ((a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + nz * 0.05)
            if poly.contains(Point(m)): nx, nz = -nx, -nz
            s.edges.append(dict(a=a, b=b, L=L, n=(nx, nz), u=(nz, -nx)))
        s.main = [e for e in s.edges if e['L'] > 0.3]  # the faces (the jogs' sides are left plain)
    def key(s, p): return p[0] if s.axis == 'x' else p[1]
    def at(s, t):
        """the point on the front at t (along its axis), the edge it lies on"""
        best = None
        for e in s.main:
            ka, kb = s.key(e['a']), s.key(e['b'])
            if min(ka, kb) - 1e-6 <= t <= max(ka, kb) + 1e-6 and abs(kb - ka) > 1e-6:
                f = (t - ka) / (kb - ka); p = (e['a'][0] + (e['b'][0] - e['a'][0]) * f, e['a'][1] + (e['b'][1] - e['a'][1]) * f)
                if best is None or e['L'] > best[1]['L']: best = (p, e)
        return best
    def runs(s, y, gaps):
        """along every face at height y: the stretches clear of gaps ([(t0, t1, y0, y1)] by the front's axis): (point, u, len)"""
        out = []
        for e in s.main:
            ka, kb = s.key(e['a']), s.key(e['b']); lo, hi = min(ka, kb), max(ka, kb); iv = [(lo, hi)]
            for t0, t1, y0, y1 in gaps:
                if not (y0 <= y <= y1): continue
                nxt = []
                for a, b in iv:
                    if t1 <= a or t0 >= b: nxt.append((a, b)); continue
                    if t0 > a: nxt.append((a, t0))
                    if t1 < b: nxt.append((t1, b))
                iv = nxt
            for a, b in iv:
                if b - a < 0.12: continue
                f0, f1 = (a - ka) / (kb - ka), (b - ka) / (kb - ka); fm = (f0 + f1) / 2
                p = (e['a'][0] + (e['b'][0] - e['a'][0]) * fm, e['a'][1] + (e['b'][1] - e['a'][1]) * fm)
                out.append((p, e['u'], (b - a) / abs(kb - ka) * e['L']))
        return out

def facade(F, at, top, gaps, arches, door, windows, dormers, rust_to=GF, plinth=True):
    """the kits on a front: plinth, rustication between the openings, the arches, the string course, the windows, the main
    cornice and its modillions, the dormers"""
    ground = lambda p: at(*p)
    # the plinth: from under the ground to 0.6 m over it, under the openings too (their sills)
    if plinth:
        dg = [(door - R0 - RW, door + R0 + RW, -5, 30)] if door is not None else []
        for p, u, L in F.runs(GF - 1, [g for g in gaps if g[3] < GF + 1 and g[2] < 3.0] + dg):
            g0 = ground(p); put('plinth', p[0], g0 - 0.5, p[1], u[0], u[1], L, 1.1)
    # the courses: from the plinth's top to the string course, round the arches (their rings: the opening's half width plus the
    # ring, its chord where the course is in the head)
    lo = min(ground(e['a']) for e in F.main) + 0.6
    y = lo
    agaps = []
    for t in arches + ([door] if door is not None else []):
        for k in range(40):
            yy = lo + k * COURSE
            if yy > GF: break
            yc = yy + COURSE / 2; h = yc - SPRING; R = R0 + RW + 0.02
            w = R if h <= 0 else (math.sqrt(max(0.0, R * R - h * h)) if h < R else -1)
            if w > 0: agaps.append((t - w, t + w, yy - 1e-6, yy + 1e-6))
    while y + COURSE <= GF + 1e-6:
        for p, u, L in F.runs(y, gaps + agaps):
            g0 = ground(p)
            if y + COURSE < g0 + 0.6: continue
            put('rust', p[0], y, p[1], u[0], u[1], L, 1.0)
        y += COURSE
    # the arches: from the ground to the spring, the head over it
    for t in arches + ([door] if door is not None else []):
        r = F.at(t)
        if not r: continue
        p, e = r; g0 = ground(p); u = e['u']; dn = 'door' if t == door else 'arch'
        put(dn + 'low', p[0], g0, p[1], u[0], u[1], 1.0, SPRING - g0); put(dn + 'top', p[0], SPRING, p[1], u[0], u[1])
    # the string course over the ground floor, the main cornice and its modillions under the eaves
    for p, u, L in F.runs(GF + 0.1, [g for g in gaps if g[2] <= GF + 0.2 <= g[3] and g[1] - g[0] > 1.5]):
        put('band', p[0], GF, p[1], u[0], u[1], L + 0.02, 1.0)
    for p, u, L in F.runs(top - 0.3, []):
        put('cornice', p[0], top - CORNICE, p[1], u[0], u[1], L + 0.02, 1.0)
        n = max(1, int(L / 0.55))
        for k in range(n):
            f = (k + 0.5) / n - 0.5; put('mod', p[0] + u[0] * f * L, top - CORNICE, p[1] + u[1] * f * L, u[0], u[1])
    # the windows on the three floors
    for t, floors in windows:
        r = F.at(t)
        if not r: continue
        p, e = r; u = e['u']
        for name, y0, h in FLOORS:
            if name in floors and not any(g[0] < t < g[1] and g[2] < y0 + h and g[3] > y0 for g in gaps): put(name, p[0], y0, p[1], u[0], u[1])
    # the dormers: their front DORMER m out from the wall's line (the mansard's foot overhangs it), on the cornice
    for t in dormers:
        r = F.at(t)
        if not r: continue
        p, e = r; u = e['u']; n = e['n']
        put('dormer', p[0] + n[0] * DORMER, top + 0.06, p[1] + n[1] * DORMER, u[0], u[1])

def building(M, faces, foot, at):
    for ring in faces:
        M.face(ring, classify(ring), want=tuple(newell(ring)))
    n = len(foot); idx = lambda p: min(range(n), key=lambda k: math.dist(foot[k], p))
    iW0, iW1 = idx((-15.92, -382.37)), idx((-15.82, -398.76)); iN1 = idx((10.8, -399.51)); iE1 = idx((11.98, -383.51))
    west, north, east = Front(foot, iW0, iW1, 'z'), Front(foot, iW1, iN1, 'x'), Front(foot, iN1, iE1, 'z')
    W, N, E = WEST, NORTH, EAST
    # the west front: an arch in every bay, the way in under the middle one, windows over each, a dormer over each
    facade(west, at, W['top'], [], [t for t in W['axes'] if t != W['door']], W['door'], [(t, ('w1', 'w2', 'w3')) for t in W['axes']], W['axes'])
    # the north front: arches either side of the shop's pavilion (the city model's building 2753, before it), the advertising
    # panels and the stair tower over it
    k0, k1, ky = N['kiosk']; tx0, tx1, ty0, ty1, tz = N['tower']
    ngaps = [(k0, k1, -5, ky)] + [(a0, a1, b0 - 0.2, b1 + 0.2) for a0, a1, b0, b1, _ in N['ads']] + [(tx0, tx1, ty0, 30)]
    facade(north, at, N['top'], ngaps, N['arches'], None, [], N['dormers'])
    # the panels: a steel frame round a coloured field, a lighter field and a band in it (no lettering)
    for a0, a1, b0, b1, kind in N['ads']:
        (p0, e0), (p1, e1) = north.at(a0), north.at(a1); u = e0['u']; L = math.dist(p0, p1); c = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        col, col2 = {'A': (ADA, ADA2), 'B': (ADB, ADB2), 'C': (ADC, ADC2)}[kind]
        M.box(c[0], c[1], u[0], u[1], -L / 2, L / 2, 0.0, 0.16, b0, b1, STEEL, faces=(0, 1, 2, 3, 4))
        M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.12, L / 2 - 0.12, 0.16, 0.17, b0 + 0.12, b1 - 0.12, col, faces=(4,))
        H = b1 - b0
        if kind == 'A': M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.6, L / 2 - 0.6, 0.17, 0.18, b0 + H * 0.12, b0 + H * 0.42, col2, faces=(4,))
        if kind == 'B': M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.12, -L / 2 + L * 0.42, 0.17, 0.18, b0 + 0.12, b1 - 0.12, col2, faces=(4,))
        if kind == 'C': M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.12, L / 2 - 0.12, 0.17, 0.18, b0 + H * 0.4, b0 + H * 0.55, col2, faces=(4,))
    # the stair tower: proud of the north front on the pavilion's roof, glazed behind upright fins, a floor band every storey
    (pa, ea), (pb, eb) = north.at(tx0), north.at(tx1); u = ea['u']; L = math.dist(pa, pb); c = ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)
    nrm = ea['n']; dep = abs((tz - c[1]))  # out to the model's roof over it
    M.box(c[0], c[1], u[0], u[1], -L / 2 - 0.04, L / 2 + 0.04, -0.05, dep, ty0, ty1, WALL, faces=(0, 1, 3, 4, 5))
    M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.5, L / 2 - 0.5, dep, dep + 0.01, ty0 + 0.5, ty1 - 0.4, GLASS, faces=(4,))
    for yb in (GF, 12.3, 16.1, 19.9):
        M.box(c[0], c[1], u[0], u[1], -L / 2 + 0.5, L / 2 - 0.5, dep, dep + 0.08, yb, yb + 0.3, WALL, faces=(0, 1, 3, 4, 5))
    nf = int((L - 1.0) / 0.32)
    for k in range(nf + 1):
        f = -L / 2 + 0.5 + k * (L - 1.0) / nf; x, z = c[0] + u[0] * f + nrm[0] * dep, c[1] + u[1] * f + nrm[1] * dep
        put('fin', x, ty0 + 0.5, z, u[0], u[1], 1.0, ty1 - ty0 - 0.9)
    M.box(c[0], c[1], u[0], u[1], -L / 2 - 0.05, L / 2 + 0.05, -0.05, dep + 0.12, ty1, ty1 + 0.18, ZINC)  # its coping
    # the east front, on Seilergraben: small windows in the ground floor, the truss's portal at the first floor (zh2Polybahn's)
    z0, z1, py0, py1 = E['portal']
    egaps = [(z0, z1, py0, py1)] + [(t - 0.72, t + 0.72, 5.8, 7.6) for t in E['axes']]
    facade(east, at, E['top'], egaps, [], None, [(t, ('w1', 'w2', 'w3')) for t in E['axes']], E['dormers'])
    for t in E['axes']:
        r = east.at(t)
        if r: p, e = r; put('w0', p[0], 6.1, p[1], e['u'][0], e['u'][1])
    # the way in: where the sign goes (zh2Polybahn), and what the square sees of it
    p, e = west.at(W['door']); n_ = e['n']
    return dict(door=(p[0] + n_[0] * 0.2, SPRING + R0 + RW + 0.25, p[1] + n_[1] * 0.2, math.atan2(n_[0], n_[1])))

# ---------------------------------------------------------------- the square
def square(D, at, roads, trees, foot, blds):
    rough = Polygon(SQUARE)
    streets = unary_union([LineString(p).buffer(w / 2, cap_style=2, join_style=2) for k, w, p in roads if k.split(':')[0] in ('r', 's') and len(p) > 1])
    houses = unary_union([Polygon(b).buffer(0) for b in blds if len(b) > 2 and Polygon(b).buffer(0).intersects(rough)])
    sq = rough.difference(streets).difference(Polygon(foot).buffer(0.02)).difference(houses.buffer(0.02))
    sq = max(polys(sq), key=lambda g: g.area).buffer(0)
    lay = on_grid(D, sq)
    cut = [t for pg in polys(sq) for t in tris2d(pg)]
    rnd = random.Random(6175)
    # the trees' grates (where the game plants them: out of the corridor), the ring bench round the southern one
    clear = lambda x, z, r=0.0: ROUTE.dist(x, z) > CORRIDOR + r
    for x, z in trees:
        if sq.contains(Point(x, z)) and clear(x, z, 0.1): put('grate', x, at(x, z), z, 1.0, 0.0)
    assert clear(*RING['tree'], RING['r'] + 0.5), 'the ring bench is in the corridor'
    rx, rz = RING['tree']; put('ring', rx, at(rx, rz), rz, 1.0, 0.0)
    CIRC.append((rx, rz, RING['r'] + 0.5))
    for k in range(8):
        a = 2 * math.pi * k / 8 + math.pi / 8 + math.pi / 8; r = RING['r'] + 0.85
        if rnd.random() < 0.45 and clear(rx + r * math.cos(a), rz + r * math.sin(a), 0.3): SPOTS.append((rx + r * math.cos(a), at(rx + r * math.cos(a), rz + r * math.sin(a)) + 0.05, rz + r * math.sin(a), math.cos(a), math.sin(a)))
    # the bicycle stands along the front south of the station, a bicycle in most
    z = STANDS['z'][0]; x0 = STANDS['x']
    while z <= STANDS['z'][1] + 1e-6:
        y = at(x0, z); put('stand', x0, y, z, -1.0, 0.0)  # across the pavement (its tube along x)
        collider(x0, z, 1.0, 0.0, -0.4, 0.4, -0.05, 0.05, y - 0.2, y + 0.9)
        if rnd.random() < 0.75:
            put('bike1' if rnd.random() < 0.5 else 'bike2', x0 - 0.05, y, z + 0.22, -1.0, 0.0)
        z += STANDS['every']
    # bins by the way in and by the stands
    for x, z in ((-17.0, -392.35), (-17.0, -381.6)):
        put('bin', x, at(x, z), z, 0.0, 1.0); CIRC.append((x, z, 0.22))
    # people: waiting by the way in, crossing the square
    for k in range(14):
        x, z = rnd.uniform(-26, -17.5), rnd.uniform(-397, -372)
        if not sq.buffer(-0.8).contains(Point(x, z)) or not clear(x, z, 0.3) or math.dist((x, z), RING['tree']) < RING['r'] + 1.0 or (abs(x - x0) < 1.2 and STANDS['z'][0] - 1 < z < STANDS['z'][1] + 1): continue
        a = rnd.uniform(0, 2 * math.pi); SPOTS.append((x, at(x, z) + 0.05, z, math.cos(a), math.sin(a)))
    return sq, lay, cut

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

O = (-5, 0, -390)
def export(shells, info, lay, cut):
    o = O; b64 = lambda b: base64.b64encode(b).decode(); cm = lambda v: int(round(v * 100))
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': sorted(KIT_CAST), 'put': {}, 'city': CITY_ID}; ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767
        out['shells'].append({'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C)), 'cast': cast})
        ntri += len(C); print('  shell%s %6d tris, %d verts' % (' (casts)' if cast else '', len(C), len(V)))
    for name in sorted(KITS):
        bm = KITS[name]
        if not PUT.get(name): continue
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000)
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        rows = []
        for x, y, z, yaw, sx, sy in sorted(PUT[name]):
            rows += [cm(x - o[0]), cm(y - o[1]), cm(z - o[2]), int(round(yaw * 1e4)), cm(sx), int(round(sy * 1000))]
        out['put'][name] = b64(struct.pack('<%dh' % len(rows), *rows))
        ntri += len(C) * len(PUT[name]); print('  %-8s %5d tris x %4d' % (name, len(C), len(PUT[name])))
    pack3 = lambda tl: b64(struct.pack('<%dh' % (9 * len(tl)), *[cm(c) - cm(oo) for t in tl for p in t for c, oo in zip(p, o)]))
    pack2 = lambda tl: b64(struct.pack('<%dh' % (6 * len(tl)), *[c for t in tl for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    x, y, z, yaw = info['door']; out['door'] = [cm(x), cm(y), cm(z), int(round(yaw * 1e4))]
    out['lay'] = pack3(lay); out['cut'] = pack2(cut); out['zone'] = ''
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in BOX]
    out['circ'] = [[cm(x), cm(z), cm(r)] for x, z, r in CIRC]
    out['spots'] = [[cm(x), cm(y), cm(z), int(round(fx * 100)), int(round(fz * 100))] for x, y, z, fx, fz in SPOTS]
    print('triangles', ntri, '+ laid', len(lay), '; colliders', len(BOX), '+', len(CIRC), '; spots', len(SPOTS))
    head = ('// The Zürich city map\'s Polybahn valley station at Central and the little square before it, generated by\n'
            '// tools/zh2_talstation.py in Blender from Stadt Zürich\'s 3D model (its shell), the terrain model and OpenStreetMap. Do not\n'
            '// edit by hand. Format: see the tool\'s header. Data © Stadt Zürich (Open Government Data), © swisstopo, © OpenStreetMap contributors (ODbL).\n')
    js = head + 'const ZH2_TAL = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, D, lay):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []; extra = {'ground': '#7d8a5a', 'paving': '#a9a59c', 'street': '#55575a'}
    for hx in PAL + list(extra.values()):
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin_ = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin_ + (1,); bs.inputs['Roughness'].default_value = 0.8
        if hx == PAL[GLASS]: bs.inputs['Roughness'].default_value = 0.1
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
        for n, (x, y, z, yaw, sx, sy) in enumerate(PUT.get(name, [])):
            ob = bpy.data.objects.new('%s.%d' % (name, n), me); kc.objects.link(ob)
            ob.location = (x, -z, y); ob.rotation_euler = (0, 0, yaw); ob.scale = (sx, 1, sy)
    gb = bmesh.new(); Vd = {}; cs = D['cs']; g = D['g']
    xs = range(-60, 40, 2); zs = range(-430, -340, 2)
    for x in xs:
        for z in zs:
            i, j = (x - D['x0']) / cs, (z - D['z0']) / cs; y = g[int(j) * D['nx'] + int(i)]
            if y == y: Vd[(x, z)] = gb.verts.new(B((x, y, z)))
    for x in xs:
        for z in zs:
            A, Bc, C, Dd = (x, z), (x + 2, z), (x + 2, z + 2), (x, z + 2)
            for q in ((A, Bc, C), (A, C, Dd)):
                if all(p in Vd for p in q):
                    try: f = gb.faces.new([Vd[p] for p in q]); f.material_index = EX['street']
                    except ValueError: pass
    for f in gb.faces:
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
    obj('terrain', gb)
    lb = bmesh.new()
    for t in lay:
        try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + 0.06, p[2]))) for p in t]); f.material_index = EX['paving']; f.normal_update()
        except ValueError: continue
        if f.normal.z < 0: f.normal_flip()
    obj('square', lb)
    return sc

def render(sc, out):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.03; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(45), 0, math.radians(235))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 16)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900; sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True); G = lambda x, y, z: (x, -z, y)
    views = {'west': (G(-48, 9, -388), G(-14, 11, -389), 30), 'north': (G(-14, 10, -430), G(-2, 13, -399), 30),
             'square': (G(-36, 12, -366), G(-20, 3, -386), 28), 'east': (G(32, 12, -400), G(11, 12, -391), 30),
             'door': (G(-30, 4, -392), G(-16, 5, -390), 22)}
    for name, (eye, look, lens) in views.items():
        co.location = eye; d = Vector(look) - Vector(eye); co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', name)

# ---------------------------------------------------------------- main
def main():
    D = read_dem(DEM); at = terrain(D)
    faces, foot = read_building(); roads, trees, blds = read_osm()
    print('  the city model\'s building %d: %d faces, a footprint of %d points' % (CITY_ID, len(faces), len(foot)))
    M, Md = Mesh(), Mesh()
    info = building(M, faces, foot, at)
    sq, lay, cut = square(D, at, roads, trees, foot, blds)
    print('  the square: %.0f m2, %d triangles laid' % (sq.area, len(lay)))
    export([(M.done(), 1)], info, lay, cut)
    if opt.get('render') or opt.get('blend'):
        sc = scene([M.bm], D, lay)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'): render(sc, opt['render'])

if __name__ == '__main__':
    main()
