"""The Zürich city map's main station (Zürich HB), modelled in Blender: writes src/c9_zurich2_hb.js (ZH2_HB).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_hb.py [--render DIR] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_hb.py -- [--render DIR] [--blend FILE]
  the source data, once (it is in git; this is how it was made):
    /tmp/bpy/bin/python tools/zh2_hb.py --cut data/zurich/raw/sb3d/1091-23/swissBUILDINGS3D_3-0_1091-23.gml \
        data/zurich/raw/sb3d/1091-41/swissBUILDINGS3D_3-0_1091-41.gml          (the two tiles' CityGML, see data/zurich/README.md)

--render DIR renders previews (Cycles, CPU) into DIR; --blend FILE saves the Blender scene (the shell, each kit once, every
placement a linked duplicate of its kit).

The shell is swisstopo's swissBUILDINGS3D 3.0 (LoD2, the 2025 survey, tiles 1091-23 and 1091-41), the station's
cityObjectMembers cut out into data/zurich/hb-sb3d.gml.gz (as published, nothing changed; CUT says which): Jakob Friedrich
Wanner's building of 1871 (EGID 140889: the Wannerhalle, the main hall, between the Südtrakt, whose front with the triumphal
arch faces the Bahnhofplatz, and the Nordtrakt; the hall's east front on the Bahnhofquai) and, west of it, the platform hall's roofs (the flat roof, its lanterns over the tracks, the boxes on the
platforms). Data © swisstopo. The look is matched by eye to photographs of the station (Wikimedia Commons), never traced.

On the survey's walls stand kits modelled here in Blender (bmesh), as for the ETH main building (tools/zh2_eth.py): a
placement is kit, position, yaw and a stretch along and up.
  - the sandstone wings: a base course, the rusticated ground floor in courses split round its tall round-arched windows (an
    arcade: stone surrounds, keystones, transoms), a string course, the first floor's windows under pediments on consoles,
    the second floor's under straight hoods, the main cornice with modillions, quoins, and an attic parapet on top;
  - the main hall's walls over the wings: tall round-arched clerestory windows;
  - the triumphal arch on the Bahnhofplatz (PORTAL, one kit): pedestals, four Corinthian columns in two pairs, the deep arch
    with its coffered vault, archivolt and keystone mask, the entablature with modillions, the attic with the clock, garland
    panels and the SBB sign, four statues on the cornice before it, the balustrade with urns, the Helvetia group on its
    plinth (Helvetia between two reclining figures) and three flags; the arched doors and windows of the front's two wings;
  - dormers on the steep roofs; the hall's ridge lanterns glazed;
  - the platform hall: steel columns between the lanterns, glazed lanterns;
  - the Alfred Escher fountain on the Bahnhofplatz (Richard Kissling, 1889; where OpenStreetMap has it, ESCHER): its basin,
    the rock with the allegories, the pedestal and the bronze statue, 9.5 m high; the route's jump flies over it.
The route drives into the station: its finish is a jump over the Bahnhofplatz through the main entrance into the Haupthalle
(zh2Jump in src/c9_zurich2.js). Its openings are tools/zh2_city.py's CUTS for the station (read from that file, with its
terrain reader and cutting solids, so both tools cut the same holes): Wanner's building is cut by them (Blender's exact
boolean), the faces they leave inside it are stone (INSIDE), kits that would stand in them are left out, and the arch is
centred on the route, open, and a little larger than the cut. The street's height G is the terrain model's at the entrance
(src/c9_zurich2_dem.js, 408.3 m); the survey's walls reach down to 405.1 m (FOOT), under it.
Colours are a palette (PAL), a colour per triangle. Statues are kept simple: the game camera sees them from 30 m up.

Frame: the map's (x = E - 2683500, z = 1247500 - N, y = H - 406 m); in Blender (x, -z, y), Z up. A kit is modelled in
its own frame: X along the wall, Z up, -Y out of the wall (Blender's front view), origin on the wall at the bottom middle.

ZH2_HB = { o: [x, y, z], pal: ['#rrggbb', ...], shells: [{ v, i, c }, ...] (each under 65,536 vertices),
  kits: { <name>: { v, i, c } }, put: { <name>: base64 Int16 [x, y, z in cm from o, yaw in 1e-4 rad, sx in cm, sy in 1/1000] },
  foot: [base64 Int16 dm (x, z) pairs, a string per ring] (the feet of the station's buildings, for colliders),
  cut: [[ax, az, bx, bz, hw, top], ...] (the openings, in metres; top: their top's height) }
the same format as ZH2_ETH (tools/zh2_eth.py), plus foot and cut. Built by zh2HbModel (src/c9_zurich2.js), through
zh2KitMeshes, in place of zh2CityModel's station.
"""
import sys, os, math, re, gzip, base64, struct, json, collections

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}; pos = []
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
    elif i == 0 or not argv[i - 1].startswith('--') or argv[i - 1] == '--cut': pos.append(a)
GML = opt.get('gml', os.path.join(ROOT, 'data', 'zurich', 'hb-sb3d.gml.gz'))
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_hb.js'))
E0, N0, H0 = 2683500, 1247500, 406

# ---------------------------------------------------------------- the cut: which of the tiles' members are the station
HIST = '140889'  # EGID of Wanner's building and the main hall
CUT_EGID = {HIST}
# the platform hall west of it: its roofs and lanterns (Offenes Gebaeude, Flugdach, no EGID) and the boxes on the platforms
# (lifts, stairs, kiosks), between these bounds (LV95) and above the tracks; the city's blocks south of the tracks are not in it
CUT_BOX = (2682830, 2683170, 1248000, 1248235)
CUT_KINDS = ('Offenes Gebaeude', 'Flugdach', 'Gebaeude Einzelhaus')
CUT_NOT = {'140888', '2372865', '3169115', '140892', '140893', '2372860', '2372933', '302030043'}  # blocks, the Landesmuseum

def cut(paths):
    pl = re.compile(r'<gml:posList[^>]*>([^<]*)<'); keep = []
    for p in paths:
        buf = []; inm = False
        with open(p, encoding='utf-8') as f:
            for line in f:
                if '<core:cityObjectMember' in line: inm = True; buf = []
                if inm: buf.append(line)
                if inm and '</core:cityObjectMember' in line:
                    inm = False; t = ''.join(buf)
                    if '2683' not in t and '2682' not in t: continue
                    eg = re.search(r'name="EGID">\s*<gen:value>(\d+)', t); eg = eg and eg.group(1)
                    if eg in CUT_EGID: keep.append(t); continue
                    if eg in CUT_NOT: continue
                    oa = re.search(r'name="OBJEKTART">\s*<gen:value>([^<]*)', t)
                    if not oa or oa.group(1) not in CUT_KINDS: continue
                    v = [float(x) for s in pl.findall(t) for x in s.split()]
                    if not v: continue
                    xs, ys, zs = v[0::3], v[1::3], v[2::3]; cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
                    if CUT_BOX[0] < cx < CUT_BOX[1] and CUT_BOX[2] < cy < CUT_BOX[3] and (oa.group(1) != 'Flugdach' or max(zs) > 415):
                        keep.append(t)
    out = os.path.join(ROOT, 'data', 'zurich', 'hb-sb3d.gml.gz')
    with gzip.GzipFile(out, 'wb', mtime=0) as f: f.write(''.join(keep).encode('utf-8'))
    print('cut', len(keep), 'members into', out)

if 'cut' in opt:
    cut([opt['cut']] + [p for p in pos if p != opt['cut']]); sys.exit(0)

import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- the route's openings and the terrain (tools/zh2_city.py)
# The route's finish is a jump through the main entrance into the Haupthalle (zh2Jump in src/c9_zurich2.js): the openings it
# drives through are zh2_city.py's CUTS for the station (its id in Stadt Zürich's model, HB_CITY), read from that file with
# its terrain reader and its cutting solids, so the two tools cut the same holes. The street's height is the terrain
# model's (src/c9_zurich2_dem.js): the survey's walls reach 3 m lower (405.1 m, FOOT), under the street.
CITY = os.path.join(HERE, 'zh2_city.py'); HB_CITY = 3234
def from_city(names):
    import ast
    tree = ast.parse(open(CITY, encoding='utf-8').read())
    body = [n for n in tree.body if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in names)
            or (isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in names for t in n.targets))]
    ns = {'math': math, 're': re, 'base64': base64, 'struct': struct, 'json': json, 'Vector': Vector}
    exec(compile(ast.Module(body=body, type_ignores=[]), CITY, 'exec'), ns); return ns
CT = from_city({'read_dem', 'Route', 'cutter', 'CUTS'})
DEMD = CT['read_dem'](os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')); AT = DEMD['at']; ROUTE = CT['Route'](DEMD['route'])
CUTS = CT['CUTS'].get(HB_CITY)
if not CUTS: sys.exit('tools/zh2_city.py has no CUTS for the station (%d)' % HB_CITY)

# ---------------------------------------------------------------- the palette
PAL = ['#a99b81',  # 0 wall, sandstone (grey-brown)
       '#9a8c73',  # 1 rustication
       '#bbae94',  # 2 trim: surrounds, cornices, courses
       '#2f373e',  # 3 glass
       '#e4dfd3',  # 4 window frames, transoms
       '#4d5358',  # 5 slate
       '#9a978f',  # 6 flat roof
       '#a7bcc2',  # 7 glass roof
       '#6f9b87',  # 8 copper
       '#8e959a',  # 9 zinc
       '#b8ab91',  # 10 columns
       '#8c816d',  # 11 base course
       '#272c31',  # 12 dark: the arch's depth, openings
       '#cfc8b8',  # 13 statues (sandstone figures, lighter)
       '#4e6a5d',  # 14 bronze, weathered
       '#f1eee6',  # 15 clock face, white
       '#d52b1e',  # 16 SBB red, the Swiss flag
       '#5f676d',  # 17 steel
       '#c3c1ba',  # 18 platform roof
       '#b7b1a4',  # 19 concrete
       '#2a5ca8',  # 20 blue (flags)
       '#7d8a8c']  # 21 water
(WALL, RUST, TRIM, GLASS, FRAME, SLATE, FLAT, GROOF, COPPER, ZINC, COL, BASE, DARK, STATUE, BRONZE, CLOCK, RED, STEEL,
 PROOF, CONC, BLUE, WATER) = range(22)

# ---------------------------------------------------------------- the facade's numbers (metres, the map's frame)
FOOT = -0.9      # the survey's walls' foot (405.1 m), under the street
G = round(AT(*CUTS[0]['a']), 2)  # the street at the main entrance (408.3 m): the floors count from it, 14.5 m to the eaves
BAY = 5.3        # a window bay on the outer walls (the arcade's rhythm on the Bahnhofplatz)
BAY_IN = 4.2     # on walls over a lower roof
BASE_TOP = G + 0.6
RUST_TOP = G + 6.2   # the rusticated ground floor's top, the string course over it
COURSE = 0.62
FLOORS = [(G + 0.6, 'gf'), (G + 7.0, 'pn'), (G + 10.9, 'w2')]
FLOORS_IN = [(G + 7.2, 'wc'), (G + 10.9, 'wc')]
FLOORS_HALL = [(FOOT + 12.4, 'hw')]  # over the wings' roofs, on the hall's own walls
WIN = {'gf': (2.9, 4.6, 0.38), 'pn': (1.6, 2.6, 0.3), 'w2': (1.45, 1.6, 0.24), 'wc': (1.4, 2.1, 0.16), 'hw': (3.4, 6.4, 0.4)}
ARCH = {'gf', 'hw'}
TOPS = {'gf': 0.55, 'pn': 1.25, 'w2': 0.5, 'wc': 0.15, 'hw': 0.6}
CORNICE_H = 1.3
MOD = 0.9
PARAPET = 1.0
# the triumphal arch (PORTAL): metres in its own frame, x along the front from its middle, z up from the ground (G)
# The arch is the route's way in: its opening a little wider and higher than the cut through the Südtrakt (CUTS[0]: hw m
# either side, h m high), so the cut's edges hide behind the archivolt; its crown CROWN m over the cut's
CROWN = 0.3
PORTAL = dict(w=23.0, d=1.6, arch_w=2 * (CUTS[0]['hw'] + 0.3), spring=CUTS[0]['h'] + CROWN - CUTS[0]['hw'] - 0.3, ped=3.0,
              col_r=0.55, cols=(7.9, 10.3), col_top=14.6, ent=2.0, attic=4.6, bal=1.0, plinth=1.0)
ESCHER = (47.3771287, 8.5399549)  # OpenStreetMap's "Alfred Escher-Statue" (node 356298160): WGS84
ESCHER_R = 5.2  # its basin's radius (make_escher)

def wgs_lv95(lat, lon):
    """swisstopo's approximate formulas (about 1 m)"""
    p = (lat * 3600 - 169028.66) / 10000; l = (lon * 3600 - 26782.5) / 10000
    E = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    N = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3
    return E, N

# ---------------------------------------------------------------- reading
def read_gml(path):
    op = gzip.open if path.endswith('.gz') else open
    with op(path, 'rt', encoding='utf-8') as f: t = f.read()
    members = []
    for m in re.findall(r'<core:cityObjectMember>.*?</core:cityObjectMember>', t, re.S):
        eg = re.search(r'name="EGID">\s*<gen:value>(\d+)', m); oa = re.search(r'name="OBJEKTART">\s*<gen:value>([^<]*)', m)
        surfs = []
        for kind, body in re.findall(r'<bldg:(RoofSurface|WallSurface|GroundSurface)\b.*?>(.*?)</bldg:\1>', m, re.S):
            for pl in re.findall(r'<gml:exterior>.*?<gml:posList>(.*?)</gml:posList>', body, re.S):
                v = list(map(float, pl.split())); ring = [(v[i] - E0, v[i + 1] - N0, v[i + 2] - H0) for i in range(0, len(v), 3)]  # Blender frame
                if len(ring) > 3: surfs.append((kind, ring[:-1]))
        members.append({'egid': eg and eg.group(1), 'kind': oa and oa.group(1), 'surfs': surfs})
    print('members', len(members), collections.Counter(m['kind'] for m in members))
    return members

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
    bmesh.ops.reverse_faces(bm, faces=fs)  # the mirror (out is -Y) turned it inside out
    return fs

def prism(bm, pts, d0, d1, m):
    """a 2D outline in (x, z) on the wall, pushed out from d0 to d1"""
    vs = [bm.verts.new((x, -d0, z)) for x, z in pts]
    f = bm.faces.new(vs); f.material_index = m
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    for v in nv: v.co.y = -d1
    for e in r['geom']:
        if isinstance(e, bmesh.types.BMFace): e.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=list({f for v in nv for f in v.link_faces} | {f}))

def profile(bm, pts, m, x0=0.0, x1=1.0, caps=True):
    """a cornice's profile, (out, up) points, run along x from x0 to x1 (unit length: stretched along the wall)"""
    vs = [bm.verts.new((x0, -o, z)) for o, z in pts]
    f = bm.faces.new(vs); f.material_index = m
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for e in r['geom']:
        if isinstance(e, bmesh.types.BMVert): e.co.x = x1
        if isinstance(e, bmesh.types.BMFace): e.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if not caps: bmesh.ops.delete(bm, geom=[q for q in bm.faces if abs(q.normal.x) > 0.99], context='FACES')

def arch_pts(r, yc, n=8, x0=0.0):
    return [(x0 + r * math.cos(math.pi * k / n), yc + r * math.sin(math.pi * k / n)) for k in range(n + 1)]

def glass(bm, w, h, arch=False, mull=True, d=0.0):
    """the glass set back in the opening, a frame round it, a mullion and a transom"""
    if arch: prism(bm, [(-w / 2, 0), (w / 2, 0)] + arch_pts(w / 2, h - w / 2), d, d + 0.03, GLASS)
    else: box(bm, -w / 2, w / 2, 0, h, d, d + 0.03, GLASS)
    if not mull: return
    t = 0.08; yt = h - w / 2 if arch else h * 0.64
    box(bm, -t / 2, t / 2, 0, h - (0.1 if arch else 0.04), d + 0.03, d + 0.09, FRAME)
    box(bm, -w / 2, w / 2, yt - t / 2, yt + t / 2, d + 0.03, d + 0.09, FRAME)

def surround(bm, w, h, fw, d, m, arch=False, key=True):
    """a stone surround round a w x h opening, fw wide, standing d out of the wall"""
    if not arch:
        box(bm, -w / 2 - fw, -w / 2, 0, h, 0, d, m); box(bm, w / 2, w / 2 + fw, 0, h, 0, d, m)
        box(bm, -w / 2 - fw, w / 2 + fw, h, h + fw, 0, d, m)
        return
    r = w / 2; yc = h - r
    box(bm, -r - fw, -r, 0, yc, 0, d, m); box(bm, r, r + fw, 0, yc, 0, d, m)
    n = 7
    for k in range(n):
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
        pts = [(r * math.cos(a0), yc + r * math.sin(a0)), ((r + fw) * math.cos(a0), yc + (r + fw) * math.sin(a0)),
               ((r + fw) * math.cos(a1), yc + (r + fw) * math.sin(a1)), (r * math.cos(a1), yc + r * math.sin(a1))]
        prism(bm, pts[::-1], 0, d, m)
    if key: box(bm, -0.24, 0.24, h - 0.08, h + fw + 0.14, 0, d + 0.07, TRIM)

def cyl(bm, r, z0, z1, n, m, r1=None, cx=0.0, cy=0.0, caps=True):
    """a cylinder round the kit frame's Z axis at (cx, cy) (Blender x, y: y is into the wall)"""
    r1 = r if r1 is None else r1
    lo = [bm.verts.new((cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n), z0)) for k in range(n)]
    hi = [bm.verts.new((cx + r1 * math.cos(2 * math.pi * k / n), cy + r1 * math.sin(2 * math.pi * k / n), z1)) for k in range(n)]
    fs = [bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k])) for k in range(n)]
    if caps: fs.append(bm.faces.new(hi)); fs.append(bm.faces.new(lo[::-1]))
    setmat(fs, m); bmesh.ops.recalc_face_normals(bm, faces=fs)
    return fs

def lathe(bm, prof, n, m, cx=0.0, cy=0.0):
    """a profile of (r, z) points spun round Z at (cx, cy): urns, balusters, domes"""
    rings = [[bm.verts.new((cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] for r, z in prof]
    fs = []
    for p, q in zip(rings, rings[1:]): fs += [bm.faces.new((p[k], p[(k + 1) % n], q[(k + 1) % n], q[k])) for k in range(n)]
    fs.append(bm.faces.new(rings[-1])); fs.append(bm.faces.new(rings[0][::-1]))
    setmat(fs, m); bmesh.ops.recalc_face_normals(bm, faces=fs)

def sphere(bm, r, c, m, sub=1):
    res = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in res['verts']: v.co += Vector(c)
    setmat(list({f for v in res['verts'] for f in v.link_faces}), m)

def blob(bm, c, s, m, rot=0.0):
    """a box of size s (x, y, z) centred at c (kit frame: x along, y out, z up), turned rot round Z: the figures' parts"""
    x, y, z = c; sx, sy, sz = s
    r = bmesh.ops.create_cube(bm, size=1.0); vs = r['verts']
    ca, sa = math.cos(rot), math.sin(rot)
    for v in vs:
        px, py, pz = v.co.x * sx, v.co.y * sy, v.co.z * sz
        v.co = Vector((x + px * ca - py * sa, -(y + px * sa + py * ca), z + pz))
    fs = list({f for v in vs for f in v.link_faces}); setmat(fs, m); bmesh.ops.recalc_face_normals(bm, faces=fs)

# ---------------------------------------------------------------- figures (simple: robes as tapered blocks, heads, limbs)
def figure_standing(bm, x, z0, d, m, h=2.6, turn=0.0):
    blob(bm, (x, d, z0 + 0.25), (0.9, 0.9, 0.5), m)                               # plinth
    lathe(bm, [(0.42, z0 + 0.5), (0.36, z0 + 0.5 + h * 0.45), (0.3, z0 + 0.5 + h * 0.72), (0.0, z0 + 0.5 + h * 0.74)], 8, m, cx=x, cy=-d)  # robe
    blob(bm, (x, d, z0 + 0.5 + h * 0.72), (0.78, 0.36, 0.2), m)                   # shoulders
    sphere(bm, 0.17, (x, -d, z0 + 0.5 + h * 0.84), m)                             # head
    blob(bm, (x + 0.42, d + 0.1, z0 + 0.5 + h * 0.55), (0.16, 0.16, h * 0.36), m, turn)  # an arm
    blob(bm, (x - 0.3, d + 0.18, z0 + 0.5 + h * 0.5), (0.4, 0.3, 0.5), m)         # what it holds

def figure_seated(bm, x, z0, d, m, h=3.0, shield=True):
    blob(bm, (x, d, z0 + 0.55), (1.6, 1.3, 1.1), m)                               # the seat, a throne of rock
    blob(bm, (x, d + 0.35, z0 + 1.2), (1.2, 1.0, 0.35), m)                        # lap and knees
    lathe(bm, [(0.5, z0 + 1.1), (0.38, z0 + 1.1 + h * 0.4), (0.0, z0 + 1.1 + h * 0.42)], 8, m, cx=x, cy=-d)
    blob(bm, (x, d, z0 + 1.1 + h * 0.4), (0.9, 0.4, 0.22), m)
    sphere(bm, 0.21, (x, -d, z0 + 1.1 + h * 0.52), m)
    if shield:  # the shield leant against her side, the spear upright
        sb = bmesh.new(); cyl(sb, 0.62, -0.06, 0.06, 12, m); me = bpy.data.meshes.new('t'); sb.to_mesh(me); sb.free()
        vs = add_mesh(bm, me); bmesh.ops.transform(bm, matrix=Matrix.Translation((x + 1.0, -(d + 0.1), z0 + 1.2)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(0.2, 4, 'X'), verts=vs)
        cyl(bm, 0.05, z0 + 0.4, z0 + 1.1 + h * 0.85, 6, m, cx=x - 0.75, cy=-(d + 0.2))

def figure_reclining(bm, x, z0, d, m, s=1.0):
    blob(bm, (x, d, z0 + 0.35), (2.4 * s, 1.1, 0.7), m)                           # the rock it lies on
    blob(bm, (x - 0.35 * s, d + 0.1, z0 + 0.9), (1.7 * s, 0.75, 0.45), m)         # legs under the robe
    blob(bm, (x + 0.55 * s, d + 0.1, z0 + 1.3), (0.6, 0.6, 1.0 * s), m, 0.0)      # the torso, raised
    sphere(bm, 0.19, (x + 0.6 * s, -(d + 0.1), z0 + 2.0 * s), m)
    blob(bm, (x + 0.95 * s, d + 0.2, z0 + 1.0), (0.18, 0.2, 0.8), m)              # the arm it leans on

def urn(bm, x, z0, d, m):
    lathe(bm, [(0.26, z0), (0.26, z0 + 0.12), (0.12, z0 + 0.18), (0.3, z0 + 0.45), (0.32, z0 + 0.62), (0.14, z0 + 0.78),
               (0.2, z0 + 0.84), (0.06, z0 + 1.02)], 8, m, cx=x, cy=-d)

def add_mesh(bm, me):
    """copy a mesh's geometry into bm, returning its new vertices"""
    n0 = len(bm.verts); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bpy.data.meshes.remove(me)
    return bm.verts[n0:]

def flag(bm, x, z0, d, cols, h=7.5):
    cyl(bm, 0.07, z0, z0 + h, 6, STEEL, 0.05, cx=x, cy=-d)
    sphere(bm, 0.12, (x, -d, z0 + h + 0.08), COPPER, 0)
    fw, fh, n = 2.6, 1.7, len(cols)
    for k, c in enumerate(cols):  # stripes down the flag, or one colour; a slight wave
        y0 = z0 + h - 0.15 - fh * (k + 1) / n; y1 = z0 + h - 0.15 - fh * k / n
        for j in range(4):
            a0, a1 = fw * j / 4, fw * (j + 1) / 4
            w0, w1 = 0.18 * math.sin(j * 1.3), 0.18 * math.sin((j + 1) * 1.3)
            for e in (-0.01, 0.01):  # both sides
                vs = [bm.verts.new((x + a0, -(d + w0 + e), y0)), bm.verts.new((x + a1, -(d + w1 + e), y0)), bm.verts.new((x + a1, -(d + w1 + e), y1)), bm.verts.new((x + a0, -(d + w0 + e), y1))]
                f = bm.faces.new(vs if e < 0 else vs[::-1]); f.material_index = c

# ---------------------------------------------------------------- the kits
def make_kits():
    w, h, fw = WIN['gf']; b = kit('gf')  # the arcade: tall arched windows with a transom, shopfront below
    glass(b, w, h, arch=True); surround(b, w, h, fw, 0.22, TRIM, arch=True)
    box(b, -w / 2, w / 2, 2.6, 2.75, 0.03, 0.12, FRAME)
    w, h, fw = WIN['pn']; b = kit('pn')  # first floor: surround, sill on consoles, frieze and a pediment
    glass(b, w, h); surround(b, w, h, fw, 0.18, TRIM)
    box(b, -w / 2 - fw - 0.15, w / 2 + fw + 0.15, -0.22, 0, 0, 0.34, TRIM)
    for s in (-1, 1): box(b, s * (w / 2 + fw) - 0.13, s * (w / 2 + fw) + 0.13, -0.62, -0.22, 0, 0.28, TRIM)
    box(b, -w / 2 - fw - 0.22, w / 2 + fw + 0.22, h + fw, h + fw + 0.22, 0, 0.38, TRIM)
    W = w / 2 + fw + 0.24; prism(b, [(-W, h + fw + 0.22), (W, h + fw + 0.22), (0, h + fw + 0.95)], 0, 0.32, TRIM)
    box(b, -w / 2 - 0.05, w / 2 + 0.05, 0.02, 0.32, 0.0, 0.3, RED)  # flower boxes, geraniums (the photographs: every one)
    w, h, fw = WIN['w2']; b = kit('w2')
    glass(b, w, h); surround(b, w, h, fw, 0.15, TRIM)
    box(b, -w / 2 - fw - 0.1, w / 2 + fw + 0.1, -0.16, 0, 0, 0.26, TRIM)
    box(b, -w / 2 - fw - 0.18, w / 2 + fw + 0.18, h + fw, h + fw + 0.3, 0, 0.34, TRIM)
    w, h, fw = WIN['wc']; b = kit('wc')
    glass(b, w, h); surround(b, w, h, fw, 0.1, TRIM)
    box(b, -w / 2 - fw - 0.05, w / 2 + fw + 0.05, -0.12, 0, 0, 0.18, TRIM)
    w, h, fw = WIN['hw']; b = kit('hw')  # the hall's clerestory
    glass(b, w, h, arch=True); surround(b, w, h, fw, 0.2, TRIM, arch=True)
    box(b, -w / 2 - fw - 0.1, w / 2 + fw + 0.1, -0.2, 0, 0, 0.3, TRIM)
    profile(kit('course'), [(0, 0.04), (0.1, 0.04), (0.14, 0.1), (0.14, COURSE - 0.1), (0.1, COURSE - 0.04), (0, COURSE - 0.04)], RUST, caps=False)
    profile(kit('base'), [(0, 0), (0.32, 0), (0.32, 1.0), (0, 1.0)], BASE)
    profile(kit('basecap'), [(0, 0), (0.36, 0), (0.36, 0.14), (0.2, 0.32), (0, 0.32)], BASE)
    profile(kit('band'), [(0, 0), (0.2, 0), (0.26, 0.08), (0.26, 0.32), (0.34, 0.4), (0.34, 0.52), (0, 0.52)], TRIM)
    profile(kit('cornice'), [(0, 0), (0.12, 0), (0.12, 0.25), (0.22, 0.3), (0.22, 0.42), (0.95, 0.66), (0.95, 0.92),
                             (1.08, 0.99), (1.08, 1.18), (0.92, 1.24), (0, CORNICE_H)], TRIM)
    profile(kit('ccornice'), [(0, 0), (0.1, 0), (0.1, 0.2), (0.4, 0.35), (0.4, 0.6), (0, 0.6)], TRIM)
    profile(kit('parapet'), [(0, 0), (0.42, 0), (0.42, 0.12), (0.34, 0.16), (0.34, PARAPET - 0.18), (0.44, PARAPET - 0.1), (0.44, PARAPET), (0, PARAPET)], TRIM)
    b = kit('mod'); box(b, -0.12, 0.12, -0.18, 0.24, 0.12, 0.9, TRIM)
    for nm, s in (('quoinL', 1), ('quoinR', -1)):
        b = kit(nm); box(b, min(0, s * 1.0), max(0, s * 1.0), 0.03, 0.52, 0, 0.13, RUST); box(b, min(0, s * 0.62), max(0, s * 0.62), 0.6, 1.1, 0, 0.13, RUST)
    b = kit('dormer')  # a dormer: its cheeks run back into the roof (into the wall frame's +Y)
    box(b, -0.85, 0.85, 0, 1.9, -2.2, 0.3, SLATE); box(b, -0.55, 0.55, 0.2, 1.6, 0.3, 0.33, GLASS)
    box(b, -0.62, 0.62, 0.12, 1.68, 0.3, 0.38, TRIM)
    prism(b, [(-1.0, 1.9), (1.0, 1.9), (0, 2.6)], -2.2, 0.36, ZINC)
    b = kit('chimney'); box(b, -0.6, 0.6, 0, 2.2, -0.45, 0.45, WALL); box(b, -0.72, 0.72, 2.2, 2.45, -0.57, 0.57, TRIM)
    b = kit('pcol'); cyl(b, 0.28, 0, 1.0, 8, STEEL); cyl(b, 0.5, 0.0, 0.3, 8, CONC)  # a platform roof's column (stretched up)
    b = kit('pcap'); box(b, -1.6, 1.6, -0.5, 0.0, -0.3, 0.3, STEEL)                  # its head under the roof

def make_portal():
    """the triumphal arch on the Bahnhofplatz: one kit, its origin at the front wall's foot in the middle (z 0 = G)"""
    P = PORTAL; b = kit('portal'); W2 = P['w'] / 2; D = P['d']; r = P['arch_w'] / 2; yc = P['spring']
    ped, ct, ent, att = P['ped'], P['col_top'], P['ent'], P['attic']
    ztop = ct + 1.2 + ent  # entablature's top
    # the block's body: two piers, the spandrel over the arch (with the arch cut out), the arch's vault through its depth
    box(b, -W2, -r - 0.6, 0, ztop, 0, D, WALL); box(b, r + 0.6, W2, 0, ztop, 0, D, WALL)
    prism(b, [(-r - 0.6, yc), (-r - 0.6, ztop), (r + 0.6, ztop), (r + 0.6, yc)] + arch_pts(r, yc, 16), 0, D, WALL)
    box(b, -r - 0.6, -r, 0, yc, 0, D, WALL); box(b, r, r + 0.6, 0, yc, 0, D, WALL)
    # the vault's soffit, coffered: bands of panels (trim) with dark rosettes between ribs, over the arch's depth
    n = 16
    for k in range(n):
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
        p0 = (r * math.cos(a0), yc + r * math.sin(a0)); p1 = (r * math.cos(a1), yc + r * math.sin(a1))
        for j, (e0, e1) in enumerate(((0.0, D * 0.33), (D * 0.33, D * 0.66), (D * 0.66, D))):
            vs = [b.verts.new((p0[0], -e0, p0[1])), b.verts.new((p1[0], -e0, p1[1])), b.verts.new((p1[0], -e1, p1[1])), b.verts.new((p0[0], -e1, p0[1]))]
            f = b.faces.new(vs); f.material_index = CONC if (k + j) % 2 else TRIM
            f.normal_update()
            if f.normal.z > 0 or (abs(p0[0]) > 0.01 and f.normal.x * p0[0] > 0): f.normal_flip()
    for s in (-1, 1):  # the arch's jambs, inside
        vs = [b.verts.new((s * r, 0, 0)), b.verts.new((s * r, -D, 0)), b.verts.new((s * r, -D, yc)), b.verts.new((s * r, 0, yc))]
        f = b.faces.new(vs if s > 0 else vs[::-1]); f.material_index = WALL
    # beyond it the way is open: the cut through the Südtrakt (CUTS) into the hall
    # archivolt and the keystone's mask; the imposts
    for k in range(n):
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n; fw = 0.75
        pts = [(r * math.cos(a0), yc + r * math.sin(a0)), ((r + fw) * math.cos(a0), yc + (r + fw) * math.sin(a0)),
               ((r + fw) * math.cos(a1), yc + (r + fw) * math.sin(a1)), (r * math.cos(a1), yc + r * math.sin(a1))]
        prism(b, pts[::-1], D, D + 0.22, TRIM)
    box(b, -0.55, 0.55, yc + r - 0.2, yc + r + 1.25, D, D + 0.5, TRIM); sphere(b, 0.38, (0, -(D + 0.55), yc + r + 0.55), STATUE)
    for s in (-1, 1): box(b, s * r - 0.75 if s > 0 else -r - 0.05, s * r + 0.05 if s > 0 else -r + 0.75, yc - 0.6, yc, D, D + 0.3, TRIM)
    # spandrel garlands (flat reliefs)
    zg = min(yc + r + 0.2, ct + 1.2 - 1.8)  # under the architrave
    for s in (-1, 1): prism(b, [(s * (r + 0.9), zg), (s * (r + 3.2), zg + 1.0), (s * (r + 3.2), zg + 1.6), (s * (r + 0.9), zg + 0.8)][::s], D, D + 0.12, TRIM)
    # the columns: pedestals, fluted shafts (16 facets), Corinthian capitals, each pair on one pedestal
    for s in (-1, 1):
        c0, c1 = P['cols']
        box(b, s * c0 - 0.9 if s > 0 else -c1 - 0.9, s * c1 + 0.9 if s > 0 else -c0 + 0.9, 0, ped, D, D + 1.7, BASE)
        box(b, s * c0 - 1.0 if s > 0 else -c1 - 1.0, s * c1 + 1.0 if s > 0 else -c0 + 1.0, ped - 0.3, ped, D, D + 1.8, TRIM)
        for cx in (s * c0, s * c1):
            cy = -(D + 0.85)
            cyl(b, 0.85, ped, ped + 0.45, 12, TRIM, 0.72, cx=cx, cy=cy)
            sb = bmesh.new(); shaft(sb, P['col_r'], P['col_r'] * 0.86, ct - ped - 0.45, 16, COL); me = bpy.data.meshes.new('t'); sb.to_mesh(me); sb.free()
            bmesh.ops.transform(b, matrix=Matrix.Translation((cx, cy, ped + 0.45)), verts=add_mesh(b, me))
            cyl(b, 0.56, ct, ct + 0.8, 12, TRIM, 0.82, cx=cx, cy=cy)                         # the capital's bell, leaves
            box(b, cx - 0.92, cx + 0.92, ct + 0.8, ct + 1.2, -cy - 0.92, -cy + 0.92, TRIM)    # its abacus
            # pilasters behind, on the wall
            box(b, cx - 0.55, cx + 0.55, ped, ct + 1.2, D, D + 0.18, WALL)
        # between each pair: a niche with a lamp (a dark panel)
        m = s * (c0 + c1) / 2; box(b, m - 0.5, m + 0.5, ped + 1.5, ped + 6.0, D, D + 0.05, DARK)
    # the entablature over the whole block (breaking forward over the column pairs), the cornice with modillions
    zE = ct + 1.2
    box(b, -W2, W2, zE, zE + 0.8, D, D + 0.2, TRIM)                                    # architrave
    box(b, -W2, W2, zE + 0.8, zE + ent - 0.6, D, D + 0.1, WALL)                        # frieze
    for s in (-1, 1):
        c0, c1 = P['cols']; x0, x1 = sorted((s * (c0 - 1.0), s * (c1 + 1.0)))
        box(b, x0, x1, zE, zE + ent - 0.6, D, D + 1.8, TRIM)
    box(b, -W2 - 0.5, W2 + 0.5, zE + ent - 0.6, zE + ent, D, D + 1.0, TRIM)
    for s in (-1, 1):
        c0, c1 = P['cols']; x0, x1 = sorted((s * (c0 - 1.3), s * (c1 + 1.3)))
        box(b, x0, x1, zE + ent - 0.6, zE + ent, D, D + 2.4, TRIM)
    for k in range(int(P['w'] / 0.9)):
        x = -W2 + 0.45 + k * 0.9
        if not any(abs(abs(x) - (c0 + c1) / 2) < (c1 - c0) / 2 + 1.3 for c0, c1 in [P['cols']]):
            box(b, x - 0.12, x + 0.12, zE + ent - 0.9, zE + ent - 0.6, D, D + 0.9, TRIM)
    # the SBB sign on the frieze: the red logo and its letters
    box(b, -4.6, -2.8, zE + 0.95, zE + 1.75, D + 0.1, D + 0.25, RED)
    box(b, -2.5, 3.6, zE + 1.12, zE + 1.58, D + 0.1, D + 0.2, CLOCK)
    # the attic: set back, with the clock between garland panels; its cornice; statues on the cornice before it
    za = ztop
    box(b, -W2 + 0.6, W2 - 0.6, za, za + att, 0.3, D, WALL)
    box(b, -W2 + 0.4, W2 - 0.4, za + att - 0.6, za + att, 0.3, D + 0.35, TRIM)
    for s in (-1, 1):
        box(b, s * 1.9 if s > 0 else -6.2, s * 6.2 if s > 0 else -1.9, za + 1.2, za + att - 1.2, D, D + 0.12, TRIM)
        for k in range(3): sphere(b, 0.3, (s * (2.6 + 1.3 * k), -(D + 0.15), za + att - 1.6 - 0.35 * (k % 2)), TRIM, 0)
    sb = bmesh.new(); cyl(sb, 1.35, 0.0, 0.2, 24, TRIM); cyl(sb, 1.1, 0.2, 0.26, 24, CLOCK); me = bpy.data.meshes.new('t'); sb.to_mesh(me); sb.free()
    bmesh.ops.transform(b, matrix=Matrix.Translation((0, -D, za + att / 2 - 0.1)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), verts=add_mesh(b, me))
    box(b, -0.05, 0.05, za + att / 2 - 0.1, za + att / 2 + 0.8, D + 0.27, D + 0.31, DARK)                  # hands at ten to two
    box(b, -0.65, 0.0, za + att / 2 - 0.15, za + att / 2 - 0.05, D + 0.27, D + 0.31, DARK)
    for s in (-1, 1):
        for cx in P['cols']: figure_standing(b, s * cx, ztop, D + 1.0, STATUE, h=2.7)
    # the balustrade on the attic, urns on its piers; the plinth in the middle and the Helvetia group on it
    zb = za + att; nb = 0
    for s in (-1, 1):
        x0, x1 = (2.8, W2 - 0.4) if s > 0 else (-W2 + 0.4, -2.8)
        box(b, x0, x1, zb, zb + 0.18, 0.5, D + 0.1, TRIM); box(b, x0, x1, zb + P['bal'] - 0.16, zb + P['bal'], 0.45, D + 0.15, TRIM)
        k = x0 + 0.35
        while k < x1 - 0.3:
            lathe(b, [(0.12, zb + 0.18), (0.16, zb + 0.4), (0.09, zb + 0.75), (0.12, zb + P['bal'] - 0.16)], 6, TRIM, cx=k, cy=-(D - 0.25)); k += 0.42; nb += 1
        for px in ((x0 + 0.3, x1 - 0.3)):
            box(b, px - 0.35, px + 0.35, zb, zb + P['bal'] + 0.1, 0.4, D + 0.25, TRIM); urn(b, px, zb + P['bal'] + 0.1, D - 0.3, STATUE)
    box(b, -2.8, 2.8, zb, zb + P['plinth'], 0.0, D + 0.2, WALL); box(b, -3.0, 3.0, zb + P['plinth'] - 0.2, zb + P['plinth'], -0.1, D + 0.35, TRIM)
    zp = zb + P['plinth']
    figure_seated(b, 0, zp, D - 1.0, STATUE, h=2.8)
    figure_reclining(b, -2.1, zp, D - 1.0, STATUE); figure_reclining(b, 2.1, zp, D - 1.0, STATUE, -1.0)
    # the flags: the canton's, Switzerland's, the city's (blue and white); on the balustrade behind
    print('portal balusters', nb)
    PORTAL['zb'] = zb; PORTAL['zp'] = zp
    # the flags (their own kits: a kit keeps within 32 m of its origin): the canton's, Switzerland's, the city's
    flag(kit('flagZH'), 0, 0, 0, [BLUE, CLOCK]); flag(kit('flagBL'), 0, 0, 0, [BLUE]); b = kit('flagCH'); flag(b, 0, 0, 0, [RED])
    box(b, 1.0, 1.6, 7.35 - 1.25, 7.35 - 0.45, -0.04, 0.04, CLOCK); box(b, 0.9, 1.7, 7.35 - 1.0, 7.35 - 0.7, -0.04, 0.04, CLOCK)

def shaft(bm, r0, r1, h, n, m):
    """a column's shaft with entasis, 0 to h, n flat facets (the flutes, as the light catches them)"""
    rs = [(0, r0), (0.33, r0), (1.0, r1)]
    rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z * h)) for k in range(n)] for z, r in rs]
    fs = []
    for a, b in zip(rings, rings[1:]): fs += [bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])) for k in range(n)]
    setmat(fs, m); bmesh.ops.recalc_face_normals(bm, faces=fs)

def make_escher():
    """the Alfred Escher fountain (1889): a round basin, a rocky base with the allegorical figures and the water's bowls, the
    tall pedestal and the bronze statue, his left hand on his hip; origin at its foot, facing the station (its own -Y)"""
    b = kit('escher')
    lathe(b, [(5.2, 0.0), (5.2, 0.55), (4.9, 0.7), (4.7, 0.7), (4.7, 0.35), (0.0, 0.35)], 32, TRIM)     # the basin's rim
    cyl(b, 4.7, 0.3, 0.5, 32, WATER)
    lathe(b, [(2.6, 0.3), (2.3, 1.6), (1.9, 2.3), (0.0, 2.3)], 10, CONC)                              # the rock
    for k in range(4):  # the allegories round it (bronze), and the bowls they pour into
        a = math.pi / 4 + k * math.pi / 2; cx, cy = 2.3 * math.cos(a), 2.3 * math.sin(a)
        sb = bmesh.new(); figure_reclining(sb, 0, 0.2, 0, BRONZE, 0.75); me = bpy.data.meshes.new('t'); sb.to_mesh(me); sb.free()
        bmesh.ops.transform(b, matrix=Matrix.Translation((cx, cy, 0.4)) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z'), verts=add_mesh(b, me))
    lathe(b, [(1.3, 2.3), (1.3, 2.7), (1.0, 2.9), (0.9, 5.6), (1.15, 5.8), (1.15, 6.1), (0.0, 6.1)], 12, TRIM)  # the pedestal
    sb = bmesh.new(); figure_standing(sb, 0, 6.1, 0, BRONZE, h=3.4); me = bpy.data.meshes.new('t'); sb.to_mesh(me); sb.free()
    add_mesh(b, me)

def cull(bm, keep_under=False):
    """faces never seen: those lying on the wall facing into it, and (under a camera that looks down) those facing down"""
    bm.normal_update()
    gone = [f for f in bm.faces if (f.normal.y > 0.99 and all(abs(v.co.y) < 0.005 for v in f.verts)) or (not keep_under and f.normal.z < -0.99)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')

# ---------------------------------------------------------------- the shell
SHELL_WALL, SHELL_ROOF, SHELL_GROUND = 1, 0, 2
INSIDE = -2  # the face layer of the faces the cuts leave inside the building (the passage's and the hall's walls and ceiling)

def build_shell(members, hist):
    """the survey's surfaces; each face keeps which member it came from (a face layer) for its colour. Wanner's building (hist)
    less the route's openings (CUTS): Blender's exact boolean, as zh2_city.py's cut_shell, on its faces only; what the cuts
    leave inside it is marked INSIDE"""
    KIND = {'RoofSurface': 0, 'WallSurface': 1, 'GroundSurface': 2}
    def part(sel):
        bm = bmesh.new(); lay = bm.faces.layers.int.new('mem'); kl = bm.faces.layers.int.new('kind')  # kind: the boolean drops material indices
        for mi, m in enumerate(members):
            if sel(mi) is False: continue
            for kind, ring in m['surfs']:
                vs = [bm.verts.new(p) for p in ring]
                try: f = bm.faces.new(vs); f.material_index = f[kl] = KIND[kind]; f[lay] = mi
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 2], context='FACES')
        me = bpy.data.meshes.new('part'); bm.to_mesh(me); bm.free(); return me
    old, me = part(lambda mi: mi != hist), part(lambda mi: mi == hist)
    ob = bpy.data.objects.new('hist', me); bpy.context.scene.collection.objects.link(ob); tools = []
    for c in CUTS:
        V, F = CT['cutter'](c, AT); cb = bmesh.new(); vs = [cb.verts.new(v) for v in V]; cl = cb.faces.layers.int.new('mem'); ck = cb.faces.layers.int.new('kind')
        for fv in F: f = cb.faces.new([vs[i] for i in fv]); f[cl] = INSIDE; f[ck] = 1
        bmesh.ops.recalc_face_normals(cb, faces=cb.faces[:]); cm = bpy.data.meshes.new('cut'); cb.to_mesh(cm); cb.free()
        co = bpy.data.objects.new('cut', cm); bpy.context.scene.collection.objects.link(co); tools.append(co)
        md = ob.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.solver = 'EXACT'; md.object = co; md.use_hole_tolerant = True
    dg = bpy.context.evaluated_depsgraph_get(); cut = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bm = bmesh.new(); bm.from_mesh(cut); bm.from_mesh(old)  # the cut building, then the rest
    for o in [ob] + tools: bpy.data.objects.remove(o)
    lay = bm.faces.layers.int.get('mem'); kl = bm.faces.layers.int.get('kind')
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
    bm.normal_update()
    for f in bm.faces:  # inside: its walls are walls, its ceiling a roof (for the colours; no facades go on them)
        f.material_index = (1 if abs(f.normal.z) < 0.2 else 0) if f[lay] == INSIDE else f[kl]
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'})
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-4], context='FACES')
    bm.normal_update()
    print('shell: %d faces inside the cuts' % sum(1 for f in bm.faces if f[lay] == INSIDE))
    return bm, lay

def outline(surfs):
    """the footprint's outer edges (the ground surfaces' boundary), in Blender x, y"""
    cnt = collections.Counter(); seg = {}
    for kind, ring in surfs:
        if kind != 'GroundSurface': continue
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]; ka, kb = (round(a[0], 2), round(a[1], 2)), (round(b[0], 2), round(b[1], 2))
            k = (min(ka, kb), max(ka, kb)); cnt[k] += 1; seg[k] = (a, b)
    return [seg[k] for k, n in cnt.items() if n == 1]

def rings_of(edges):
    """chain the outer edges into closed rings (the colliders)"""
    nxt = collections.defaultdict(list)
    for a, b in edges:
        ka, kb = (round(a[0], 2), round(a[1], 2)), (round(b[0], 2), round(b[1], 2)); nxt[ka].append(kb); nxt[kb].append(ka)
    seen = set(); rings = []
    for k0 in list(nxt):
        if k0 in seen: continue
        ring = [k0]; seen.add(k0); prev = None; cur = k0
        while True:
            cand = [k for k in nxt[cur] if k != prev and (k not in seen or (k == k0 and len(ring) > 2))]
            if not cand: break
            prev, cur = cur, cand[0]
            if cur == k0: break
            ring.append(cur); seen.add(cur)
        if len(ring) > 2: rings.append(ring)
    return rings

def near_outline(p, q, edges, tol=0.6):
    mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
    for a, b in edges:
        dx, dy = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dy * dy
        if L2 < 1e-6: continue
        t = max(0, min(1, ((mx - a[0]) * dx + (my - a[1]) * dy) / L2))
        if math.hypot(mx - a[0] - t * dx, my - a[1] - t * dy) < tol: return True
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

def minus(iv, cuts):
    """intervals with the cuts taken out"""
    out = []
    for a, b in iv:
        segs = [(a, b)]
        for c0, c1 in cuts: segs = [q for x0, x1 in segs for q in ((x0, min(x1, c0)), (max(x0, c1), x1)) if q[1] - q[0] > 0.1]
        out += segs
    return out

def foot_at(poly, t):
    """the wall's foot at t along it: the lowest point of its outline there (the survey's walls reach the terrain)"""
    zs = []
    for i in range(len(poly)):
        a, b = poly[i - 1], poly[i]
        if (a[0] - t) * (b[0] - t) <= 0 and abs(b[0] - a[0]) > 1e-6: zs.append(a[1] + (t - a[0]) * (b[1] - a[1]) / (b[0] - a[0]))
    return min(zs) if zs else float('nan')

# ---------------------------------------------------------------- placing the facades
PUT = collections.defaultdict(list)
def in_cut(x, y, z, m=0.3):
    """a point (the map's frame) inside one of the route's openings (CUTS, as cutter() makes them), m to spare"""
    for c in CUTS:
        (ax, az), (bx, bz), hw = c['a'], c['b'], c['hw']; L = math.hypot(bx - ax, bz - az); dx, dz = (bx - ax) / L, (bz - az) / L
        u = (x - ax) * dx + (z - az) * dz; l = -(x - ax) * dz + (z - az) * dx
        if not (-m < u < L + m and abs(l) < hw + m): continue
        g = AT(ax, az) + (AT(bx, bz) - AT(ax, az)) * min(1, max(0, u / L))
        top = g + c['h'] - hw + math.sqrt(max(0, (hw + m) ** 2 - l * l)) if c.get('arch') else g + c['h']
        if y < top + m: return True
    return False

KEEP = ('portal', 'flagZH', 'flagBL', 'flagCH')
DROPPED = collections.Counter()
def put(name, p, yaw, sx=1.0, sy=1.0):
    if name not in KEEP:  # a kit across an opening goes: its ends and its middle, along the wall (sx) and up (sy)
        ex, ez = math.cos(yaw), -math.sin(yaw)
        for t in (0, 0.5, 1):
            if in_cut(p[0] + ex * sx * t, p[1] + 0.3, p[2] + ez * sx * t): DROPPED[name] += 1; return
    PUT[name].append((p[0], p[1], p[2], yaw, sx, sy))

def wall_frame(f):
    n = Vector((f.normal.x, f.normal.y, 0)).normalized(); tv = Vector((-n.y, n.x, 0)); o = f.verts[0].co
    poly = [((v.co - o).dot(tv), v.co.z) for v in f.verts]
    yaw = math.atan2(n.x, -n.y)
    P = lambda t, z, d=0.0: (o.x + tv.x * t + n.x * d, z, -(o.y + tv.y * t + n.y * d))
    return n, tv, o, poly, yaw, P

def facades(bm, lay, hist, edges, front):
    nw = nout = nhall = 0
    for f in bm.faces:
        if f.material_index != 1 or f[lay] != hist or abs(f.normal.z) > 0.03 or f.calc_area() < 6: continue
        n, tv, o, poly, yaw, P = wall_frame(f)
        ts = [p[0] for p in poly]; zs = [p[1] for p in poly]
        tmin, tmax, ztop, zbot = min(ts), max(ts), max(zs), min(zs)
        foot = [(v.co.x, v.co.y) for v in f.verts if v.co.z < zbot + 0.3]
        outer = zbot < FOOT + 0.6 and len(foot) >= 2 and near_outline(foot[0], foot[-1], edges)
        cen = f.calc_center_median()
        # the risalit the portal stands on: no bays behind the portal block
        onfront = front and abs((cen - front['o']).dot(front['n'])) < 1.5 and f.normal.dot(front['n']) > 0.99
        hall = not outer and ztop > 19.5
        nw += 1; nout += outer; nhall += hall
        L = tmax - tmin
        if L < 2.4: continue
        bay = BAY if outer else BAY_IN
        nb = max(1, int(round((L - 1.6) / bay)))
        bays = [tmin + L * (k + 0.5) / nb for k in range(nb)]
        clear = []  # the portal's span on this wall: nothing of the wall's own in it
        if onfront:
            tp = (front['o'] - o).dot(tv); clear = [(tp - PORTAL['w'] / 2 - 0.3, tp + PORTAL['w'] / 2 + 0.3)]
            bays = [t for t in bays if abs(t - tp) > PORTAL['w'] / 2 + 1.6]
        floors = FLOORS if outer else FLOORS_HALL if hall else FLOORS_IN
        placed = collections.defaultdict(list)
        for y, k in floors:
            w, h, fw = WIN[k]; hw = w / 2 + fw + 0.25
            for t in bays:
                g = max(foot_at(poly, t - hw), foot_at(poly, t + hw))
                if g != g or y - 0.3 < g + 0.2: continue
                if not inside_rect(poly, t - hw, t + hw, y - (0.75 if k == 'pn' else 0.25), y + h + TOPS[k] + 0.25): continue
                put(k, P(t, y, 0.0), yaw); placed[y].append((t - hw + 0.2, t + hw - 0.2, y, y + h + fw))
        tops = [(p, q) for p, q in zip(poly, poly[1:] + poly[:1]) if abs(p[1] - ztop) < 0.05 and abs(q[1] - ztop) < 0.05]
        if outer:
            for a, b in minus(spans(poly, BASE_TOP - 0.3), clear):
                put('base', P(a, zbot - 0.3), yaw, b - a, BASE_TOP - zbot); put('basecap', P(a - 0.04, BASE_TOP - 0.32), yaw, b - a + 0.08)
            gfw = placed.get(FLOORS[0][0], []) + [(c0, c1, -99, 99) for c0, c1 in clear]
            y = BASE_TOP
            while y + COURSE <= RUST_TOP + 0.01:
                for a, b in spans(poly, y + COURSE / 2):
                    cuts = sorted((t0, t1) for t0, t1, w0, w1 in gfw if w0 - 0.2 < y + COURSE and y < w1 + 0.15)
                    t = a
                    for c0, c1 in cuts + [(b, b)]:
                        if c0 > t + 0.1: put('course', P(t, y), yaw, min(c0, b) - t)
                        t = max(t, c1)
                y += COURSE
            if ztop > RUST_TOP + 1.5:
                for a, b in minus(spans(poly, RUST_TOP + 0.26), clear): put('band', P(a - 0.3, RUST_TOP), yaw, b - a + 0.6)
            if ztop > 9 and tops:
                a, b = min(min(p[0], q[0]) for p, q in tops), max(max(p[0], q[0]) for p, q in tops)
                for u0, u1 in minus([(a, b)], clear):  # the portal stands higher than the wall: none behind it
                    e0, e1 = u0 == a, u1 == b  # returns round the wall's own ends only
                    put('cornice', P(u0 - 1.08 * e0, ztop - CORNICE_H), yaw, u1 - u0 + 1.08 * (e0 + e1))
                    m = int((u1 - u0) / MOD)
                    for j in range(m): put('mod', P(u0 + (u1 - u0) * (j + 0.5) / m, ztop - CORNICE_H + 0.66 - 0.24), yaw)
                    put('parapet', P(u0 - 0.6 * e0, ztop), yaw, u1 - u0 + 0.6 * (e0 + e1))
                for te, s, nm in ((a, 1, 'quoinL'), (b, -1, 'quoinR')):
                    z = RUST_TOP + 0.55
                    while z + 1.1 < ztop - CORNICE_H:
                        if inside_rect(poly, min(te, te + s * 1.0), max(te, te + s * 1.0), z, z + 1.1) and not any(c0 - 1 < te < c1 + 1 for c0, c1 in clear): put(nm, P(te, z), yaw)
                        z += 1.1
        elif tops and ztop - zbot > 3:
            a, b = min(min(p[0], q[0]) for p, q in tops), max(max(p[0], q[0]) for p, q in tops)
            put('ccornice', P(a, ztop - 0.6), yaw, b - a)
    print('walls', nw, 'outer', nout, 'hall', nhall)

def roofs(bm, lay, hist):
    """dormers on the steep slopes, chimneys on the wings' ridges"""
    nd = 0
    for f in bm.faces:
        if f.material_index != 0 or f[lay] != hist: continue
        nz = f.normal.z
        if not 0.25 < nz < 0.8 or f.calc_area() < 25: continue
        n = Vector((f.normal.x, f.normal.y, 0)).normalized(); tv = Vector((-n.y, n.x, 0))
        zs = [v.co.z for v in f.verts]; zb = min(zs)
        lo = [v.co for v in f.verts if v.co.z < zb + 0.25]
        if len(lo) < 2: continue
        ts = sorted((v - lo[0]).dot(tv) for v in lo); L = ts[-1] - ts[0]
        if L < 6: continue
        k = int((L - 2) / 4.6); yaw = math.atan2(n.x, -n.y)
        run = (max(zs) - zb) / math.tan(math.acos(nz)) if nz < 0.999 else 0
        for j in range(k):
            t = ts[0] + L * (j + 0.5) / k; p = lo[0] + tv * t - n * min(1.2, run * 0.35)
            put('dormer', (p.x, zb + min(1.2, run * 0.35) * math.tan(math.acos(nz)) + 0.2, -p.y), yaw); nd += 1
    print('dormers', nd)

def portal_front(bm, lay, hist, esc):
    """the triumphal arch: on the outer wall the Alfred Escher fountain stands before (esc: Blender x, y), the Südtrakt's middle
    risalit facing the Bahnhofplatz and the Bahnhofstrasse; its front is every face in that wall's plane"""
    best = None
    for f in bm.faces:
        if f.material_index != 1 or f[lay] != hist or abs(f.normal.z) > 0.03 or f.calc_area() < 15: continue
        n, tv, o, poly, yaw, P = wall_frame(f)
        d = (Vector((esc[0], esc[1], 0)) - Vector((o.x, o.y, 0))).dot(n); t = (Vector((esc[0], esc[1], 0)) - Vector((o.x, o.y, 0))).dot(tv)
        ts = [p[0] for p in poly]
        if d < 2 or not min(ts) - 2 < t < max(ts) + 2: continue
        if best is None or d < best[0]: best = (d, f)
    f = best[1]; n, tv, o, poly, yaw, P = wall_frame(f)
    # the faces in the same plane (the survey splits a front at its pilasters): their extent along it
    ts = []
    for g in bm.faces:
        if g.material_index != 1 or g[lay] != hist or g.normal.dot(n) < 0.99: continue
        if all(abs((v.co - o).dot(n)) < 0.4 for v in g.verts): ts += [(v.co - o).dot(tv) for v in g.verts]
    t0, t1 = min(ts), max(ts)
    # its middle where the route goes in: the entrance's cut (CUTS[0], the map's frame) through the wall's plane
    (ax, az), (bx, bz) = CUTS[0]['a'], CUTS[0]['b']; A = Vector((ax, -az, 0)); Dv = Vector((bx - ax, -(bz - az), 0)).normalized()
    X = A + Dv * ((Vector((o.x, o.y, 0)) - A).dot(n) / Dv.dot(n)); tm = (X - Vector((o.x, o.y, 0))).dot(tv)
    c = o + tv * tm; ztop = max(p[1] for p in poly)
    print('portal front: %.1f m wide, the portal at %.1f, %.1f (map x, z), %.1f° off square to the route, the fountain %.1f m before it, wall top %.1f'
          % (t1 - t0, c.x, -c.y, math.degrees(math.acos(min(1, abs(Dv.dot(n))))), best[0], ztop))
    put('portal', P(tm, G), yaw)
    zb, zp = PORTAL['zb'], PORTAL['zp']
    for dt, dz, dd, nm in ((-5.6, zb + 0.2, 0.9, 'flagZH'), (0.6, zp + 1.0, -0.6, 'flagCH'), (5.6, zb + 0.2, 0.9, 'flagBL')):
        put(nm, P(tm + dt, G + dz, dd), yaw)
    return {'o': c, 'n': n, 't': tv, 'half': (t1 - t0) / 2, 'yaw': yaw}

def platform_columns(members):
    """columns under the platform hall's roof: midway between neighbouring lanterns (over the tracks), every 13 m along"""
    strips = []
    for m in members:
        if m['kind'] != 'Offenes Gebaeude': continue
        pts = [p for k, r in m['surfs'] for p in r]
        zs = [p[2] for p in pts]
        if min(zs) < 8: continue
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        best = None
        for a in [math.radians(d) for d in range(0, 180)]:
            u = (math.cos(a), math.sin(a)); ext = max((p[0] - cx) * u[0] + (p[1] - cy) * u[1] for p in pts) - min((p[0] - cx) * u[0] + (p[1] - cy) * u[1] for p in pts)
            if best is None or ext > best[0]: best = (ext, a)
        a = best[1]; u = (math.cos(a), math.sin(a)); v = (-u[1], u[0])
        along = [(p[0] - cx) * u[0] + (p[1] - cy) * u[1] for p in pts]; side = [(p[0] - cx) * v[0] + (p[1] - cy) * v[1] for p in pts]
        strips.append({'c': (cx, cy), 'a': a, 'u': u, 'v': v, 'l0': min(along), 'l1': max(along), 'w': max(side) - min(side), 'z': min(zs)})
    # each lantern with the nearest one on the next line over (10-25 m across, running alongside): columns midway, every 13 m
    n = 0; cs = []
    for p in strips:
        best = None
        for q in strips:
            d = ((q['c'][0] - p['c'][0]) * p['v'][0] + (q['c'][1] - p['c'][1]) * p['v'][1])
            e = abs((q['c'][0] - p['c'][0]) * p['u'][0] + (q['c'][1] - p['c'][1]) * p['u'][1])
            if 10 < abs(d) < 25 and e < (p['l1'] - p['l0'] + q['l1'] - q['l0']) / 2 - 10 and d > 0 and (best is None or d < best[0]): best = (d, q)
        if not best: continue
        q = best[1]; top = min(p['z'], q['z']) - 0.75
        k = max(1, int((p['l1'] - p['l0'] - 6) / 13))
        for j in range(k + 1):
            l = p['l0'] + 3 + (p['l1'] - p['l0'] - 6) * j / k
            x1, y1 = p['c'][0] + p['u'][0] * l, p['c'][1] + p['u'][1] * l
            t = (x1 - q['c'][0]) * q['u'][0] + (y1 - q['c'][1]) * q['u'][1]
            if not q['l0'] - 2 < t < q['l1'] + 2: continue
            x2, y2 = q['c'][0] + q['u'][0] * t, q['c'][1] + q['u'][1] * t; x, y = (x1 + x2) / 2, (y1 + y2) / 2
            yaw = math.atan2(p['v'][0], -p['v'][1])
            put('pcol', (x, G + 0.3, -y), yaw, 1.0, top - G - 0.3); put('pcap', (x, top, -y), yaw); n += 1; cs.append((x, y))
    print('platform columns', n)
    return (sum(c[0] for c in cs) / len(cs), sum(c[1] for c in cs) / len(cs)) if cs else (0, 0)

# ---------------------------------------------------------------- colours of the shell
def shell_colour(f, members, lay, hist):
    m = members[f[lay]]; nz = f.normal.z; zc = f.calc_center_median().z
    if m['egid'] == hist:
        if f.material_index == 1: return WALL
        if zc > 26.6 and nz > 0.9: return GROOF                 # the main hall's ridge lanterns
        if nz > 0.985: return FLAT if zc < 12 else ZINC         # flat: the low parts' gravel, the wings' tops in zinc
        return SLATE if zc < 22 else ZINC                       # the wings' hips in slate, the hall's gables in zinc
    if m['kind'] == 'Offenes Gebaeude':
        return GROOF if f.material_index == 0 else STEEL        # the lanterns over the tracks, glazed
    if f.material_index == 1: return STEEL if m['kind'] == 'Flugdach' else CONC
    return PROOF

def glaze_hall(bm, lay, hist):
    """the main hall's gables: a band of glass along each slope's middle (its roof lights), cut into the survey's faces"""
    faces = [f for f in bm.faces if f.material_index == 0 and f[lay] == hist and 0.85 < f.normal.z < 0.95 and f.calc_center_median().z > 22]
    n = 0
    for f in faces:
        if not f.is_valid: continue
        zs = [v.co.z for v in f.verts]; z0, z1 = min(zs), max(zs)
        if z1 - z0 < 2: continue
        geom = list(f.verts) + list(f.edges) + [f]
        for zc in (z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.78):
            r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, zc), plane_no=(0, 0, 1))
            geom = [g for g in r['geom'] if isinstance(g, (bmesh.types.BMVert, bmesh.types.BMEdge, bmesh.types.BMFace))]
        for g in geom:
            if isinstance(g, bmesh.types.BMFace):
                c = g.calc_center_median().z
                if z0 + (z1 - z0) * 0.3 < c < z0 + (z1 - z0) * 0.78: g[lay] = -1; n += 1
    print('hall glazing panels', n)

# ---------------------------------------------------------------- export (as tools/zh2_eth.py)
def tris_of(bm, conv, q):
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

b64 = lambda b: base64.b64encode(b).decode()
def pack(V, I, C):
    return {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}

def export(shell, o, rings):
    out = {'o': [round(c, 2) for c in o], 'pal': PAL}
    V, I, C = tris_of(shell, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
    # split into parts under 65,536 vertices each, by whole triangles
    parts = []; i0 = 0
    while i0 < len(I):
        rem = {}; pv = []; pi = []; pc = []; t = i0 // 3
        while t * 3 < len(I) and len(rem) < 65000:
            for k in I[t * 3:t * 3 + 3]:
                if k not in rem: rem[k] = len(pv); pv.append(V[k])
                pi.append(rem[k])
            pc.append(C[t]); t += 1
        parts.append(pack(pv, pi, pc)); i0 = t * 3
    out['shells'] = parts
    # the openings (the game's colliders leave them open, and the station fades while the car is in them): a, b, hw, and the
    # top over the lower end's ground, as zh2_city.py writes its chunks' fade
    out['cut'] = [[round(v, 2) for v in (*c['a'], *c['b'], c['hw'], min(AT(*c['a']), AT(*c['b'])) + c['h'])] for c in CUTS]
    ntri = len(C); out['kits'] = {}; out['put'] = {}
    print('shell', len(C), 'tris in', len(parts), 'part(s)')
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000)
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, name
        out['kits'][name] = pack(V, I, C)
        rows = []
        for x, y, z, yaw, sx, sy in PUT[name]:
            yaw = math.atan2(math.sin(yaw), math.cos(yaw))
            rows += [int(round((x - o[0]) * 100)), int(round((y - o[1]) * 100)), int(round((z - o[2]) * 100)), int(round(yaw * 1e4)), int(round(sx * 100)), int(round(sy * 1000))]
        assert max(abs(r) for r in rows) < 32767, name
        out['put'][name] = b64(struct.pack('<%dh' % len(rows), *rows))
        ntri += len(C) * len(PUT[name]); print('  %-9s %5d tris x %5d' % (name, len(C), len(PUT[name])))
    out['foot'] = [b64(struct.pack('<%dh' % (2 * len(r)), *[int(round(c * 10)) for p in r for c in (p[0], -p[1])])) for r in rings]
    print('triangles', ntri, 'collider rings', len(rings))
    head = ('// Zürich HB, the main station (Zürich city map), generated by tools/zh2_hb.py in Blender from swisstopo\'s swissBUILDINGS3D\n'
            '// 3.0 (LoD2, data/zurich/hb-sb3d.gml.gz): the survey\'s shell, 3D facades and the triumphal arch (kits placed on the walls), and\n'
            '// the Alfred Escher fountain where OpenStreetMap has it. Do not edit by hand. Format: see the tool\'s header.\n'
            '// Data © swisstopo, © OpenStreetMap contributors (ODbL).\n')
    js = head + 'const ZH2_HB = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shell):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    for hx in PAL:
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,)
        bs.inputs['Roughness'].default_value = 0.15 if hx in (PAL[GLASS], PAL[GROOF], PAL[WATER]) else 0.85
        if hx in (PAL[ZINC], PAL[STEEL], PAL[COPPER]): bs.inputs['Metallic'].default_value = 0.5
        mats.append(m)
    me = bpy.data.meshes.new('shell'); shell.copy().to_mesh(me)
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new('shell', me); sc.collection.objects.link(ob)
    kitc = bpy.data.collections.new('kits'); sc.collection.children.link(kitc)
    K = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        for i, (x, y, z, yaw, sx, sy) in enumerate(PUT[name]):
            ob = bpy.data.objects.new('%s.%d' % (name, i), me)
            ob.matrix_world = G2B @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Diagonal((sx, sy, 1, 1)) @ K
            kitc.objects.link(ob)
    # the ground round it, for the previews
    gm = bpy.data.meshes.new('ground'); gb = bmesh.new()
    vs = [gb.verts.new((x, y, G - 0.02)) for x, y in ((-760, 300), (60, 300), (60, 820), (-760, 820))]; gb.faces.new(vs); gb.to_mesh(gm)
    gmat = bpy.data.materials.new('ground'); gmat.use_nodes = True; gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.2, 0.2, 1)
    gm.materials.append(gmat); sc.collection.objects.link(bpy.data.objects.new('ground', gm))
    return sc

def render(sc, out, views):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.7
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.02; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), 0, math.radians(200))
    cam = bpy.data.cameras.new('cam'); cam.clip_end = 3000; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 24)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True)
    only = opt.get('views')
    for name, (eye, at, lens) in views.items():
        if only and name not in only.split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

# ---------------------------------------------------------------- main
def main():
    members = read_gml(GML)
    hist = next(i for i, m in enumerate(members) if m['egid'] == HIST)
    shell, lay = build_shell(members, hist)
    edges = outline(members[hist]['surfs'])
    make_kits(); make_portal(); make_escher()
    for nm, bm in KITS.items(): cull(bm, nm in ('portal', 'escher'))
    E, N = wgs_lv95(*ESCHER); ex, ey = E - E0, N - N0
    front = portal_front(shell, lay, hist, (ex, ey))
    facades(shell, lay, hist, edges, front)
    roofs(shell, lay, hist)
    plat = platform_columns(members)
    # the fountain, facing the portal, its foot on the street's lowest point round its basin (ESCHER_R): the route's jump
    # (zh2Jump) flies over it
    ez = min(AT(ex + ESCHER_R * math.cos(a), -ey + ESCHER_R * math.sin(a)) for a in [k * math.pi / 8 for k in range(16)])
    put('escher', (ex, round(ez, 2), -ey), front['yaw'] + math.pi)
    print('Escher fountain at %.1f, %.2f, %.1f, %.1f m from the route' % (ex, ez, -ey, ROUTE.dist(ex, -ey)))
    print('placements left out in the openings:', dict(DROPPED))
    glaze_hall(shell, lay, hist)
    for f in shell.faces: f.material_index = GROOF if f[lay] == -1 else (RUST if f.material_index == 1 else BASE) if f[lay] == INSIDE else shell_colour(f, members, lay, hist)
    xs = [v.co.x for v in shell.verts]; ys = [v.co.y for v in shell.verts]; zs = [v.co.z for v in shell.verts]
    o = (round((min(xs) + max(xs)) / 2, 1), round(min(zs), 1), round(-(min(ys) + max(ys)) / 2, 1))
    rings = []
    for m in members:  # colliders: every member standing on the ground (not the roofs)
        if m['kind'] != 'Gebaeude Einzelhaus': continue
        rings += rings_of(outline(m['surfs']))
    export(shell, o, rings)
    if opt.get('render') or opt.get('blend'):
        sc = scene(shell)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'):
            fx, fy = front['o'].x, front['o'].y; nx, ny = front['n'].x, front['n'].y; tx, ty = front['t'].x, front['t'].y
            render(sc, opt['render'], {
                'overview': ((fx + 170, fy - 190, 170), (fx - 90, fy + 40, 0), 32),
                'portal': ((fx + nx * 75 + tx * 12, fy + ny * 75 + ty * 12, 14), (fx, fy, 15), 40),
                'arch': ((fx + nx * 26 - tx * 6, fy + ny * 26 - ty * 6, 4), (fx, fy, 16), 30),
                'southeast': ((fx + 90, fy - 130, 45), (fx - 50, fy - 10, 8), 35),
                'top': ((fx - 60, fy + 10, 260), (fx - 60, fy + 10.1, 0), 50),
                'game': ((fx + nx * 30 + tx * 25, fy + ny * 30 + ty * 25, 32), (fx + nx * 5, fy + ny * 5, 0), 28),
                'platforms': ((plat[0] + nx * 120, plat[1] + ny * 120, 40), (plat[0], plat[1], 6), 32),
            })

main()
