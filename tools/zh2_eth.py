"""The Zürich city map's ETH main building, modelled in Blender: writes src/c9_zurich2_eth.js (ZH2_ETH).

    sh data/zurich/fetch.sh                                   (the terrain model the facades stand on, see its README)
    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_eth.py [--render DIR] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_eth.py -- [--render DIR] [--blend FILE]

--render DIR renders previews of the model (Cycles, CPU) into DIR; --blend FILE saves the Blender scene (the shell, each
kit once, every placement a linked duplicate of its kit), to open and look at in Blender.

The shell is swisstopo's swissBUILDINGS3D 3.0 (LoD2, the 2025 survey, tile 1091-41; EGID 3169989), cut out of the tile
into data/zurich/eth-sb3d.gml.gz (the building's one cityObjectMember, as published): its walls, mansards, pavilions'
hips, courtyards, the main hall's roof and the risalits' half columns are the survey's. Its drum, dome and lantern (a
coarse polyhedron in the survey) are replaced by a modelled one on the survey's centre and radii. Data © swisstopo.

The facades are geometry, not paint: the walls stay the survey's planes, and on them stand kits modelled here in
Blender (bmesh), each placed by the walls' own shape (a placement is kit, position, yaw and a stretch along and up):
  - a base course along the foot of the outer walls, then the rusticated ground floor in courses of chamfered blocks,
    split round its round-arched windows (stone surrounds and keystones);
  - a string course over it; the piano nobile's windows with surrounds, sills on consoles and pediments; the second
    floor's under straight hoods; the top floor's square ones; the main cornice with modillions under it at each outer
    wall's top; quoins up the wall ends;
  - the courtyards' walls (and walls over a lower roof) in plainer windows, closer together;
  - the rotunda: giant columns round its front with their bases and capitals, windows between;
  - the drum (arched windows between engaged columns, its cornice), the ribbed slate dome, the lantern's ring of columns,
    its copper cap and finial.
Windows sit in bays of about BAY m, evenly over each wall's width, on the building's own floor levels (FLOORS, metres in
the map's frame); a window is placed only where its whole frame is on the wall and above the ground (the map's terrain
model, src/c9_zurich2_dem.js, read here). Colours are a palette (PAL), a colour per triangle.

Frame: the map's (x = E - 2683500, z = 1247500 - N, y = H - 406 m); in Blender (x, -z, y), Z up. A kit is modelled in
its own frame: X along the wall, Z up, -Y out of the wall (Blender's front view), origin on the wall at the bottom middle.

ZH2_ETH = { o: [x, y, z] (the shell's and placements' origin), pal: ['#rrggbb', ...],
  shell: { v: base64 Int16 x, y, z in cm from o, i: base64 Uint16 triangles, c: base64 Uint8 palette per triangle },
  kits: { <name>: { v: base64 Int16 x, y, z in mm (kit frame, x along, y up, z out), i, c } },
  put: { <name>: base64 Int16 [x, y, z in cm from o, yaw in 1e-4 rad, sx in cm (stretch along x), sy in 1/1000 (up)] } }
Built into one mesh by zh2EthModel (src/c9_zurich2.js).
"""
import sys, os, math, re, gzip, base64, struct, json, collections

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
GML = opt.get('gml', os.path.join(ROOT, 'data', 'zurich', 'eth-sb3d.gml.gz'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_eth.js'))
E0, N0, H0 = 2683500, 1247500, 406

import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- the palette
PAL = ['#d8c9ab',  # 0 wall, sandstone
       '#c9b896',  # 1 rustication
       '#e8ddc6',  # 2 trim: surrounds, cornices, courses
       '#323c45',  # 3 glass
       '#e9e5db',  # 4 window frames, mullions
       '#55575a',  # 5 slate
       '#a29f99',  # 6 flat roof
       '#b8c7c6',  # 7 glass roof
       '#6f9b87',  # 8 copper
       '#4b4e52',  # 9 dome slate
       '#eee6d2',  # 10 columns
       '#b4a68c',  # 11 base course
       '#3d454c',  # 12 dark (lantern core, openings)
       '#ddd2bb',  # 13 courtyard walls' trim
       '#cfc3ab']  # 14 drum wall
WALL, RUST, TRIM, GLASS, FRAME, SLATE, FLAT, GROOF, COPPER, DSLATE, COL, BASE, DARK, CTRIM, DRUM = range(15)

# ---------------------------------------------------------------- the facade's numbers (metres, the map's frame)
BAY = 4.6        # a window bay's width on the outer walls
BAY_IN = 3.4     # on courtyard walls
BASE_TOP = 47.9  # the base course's top
RUST_TOP = 53.0  # the rusticated ground floor's top (the string course over it)
COURSE = 0.68    # a course of rustication
FLOORS = [       # (window sill, kit) on the outer walls, bottom up; a kit's opening height is in KIT_H
    (48.5, 'gf'), (54.3, 'pn'), (59.2, 'w2'), (62.7, 'w3'), (67.2, 'w3'), (70.6, 'w3')]
FLOORS_IN = [(49.0, 'wc'), (54.4, 'wc'), (59.2, 'wc'), (62.8, 'wc'), (67.2, 'wc')]
WIN = {'gf': (1.6, 3.3, 0.3), 'pn': (1.45, 2.85, 0.3), 'w2': (1.4, 2.35, 0.25), 'w3': (1.3, 1.5, 0.22), 'wc': (1.3, 2.1, 0.16)}  # opening w, h, frame width
TOPS = {'gf': 0.35, 'pn': 1.25, 'w2': 0.55, 'w3': 0.2, 'wc': 0.15}  # what a kit has over its opening (hood, pediment)
CORNICE_H = 1.25 # the main cornice's height under the wall's top
MOD = 0.95       # modillions' spacing under it
ROT_COLS = 4.3   # the rotunda's giant columns' spacing along the arc

# ---------------------------------------------------------------- reading
def read_gml(path):
    op = gzip.open if path.endswith('.gz') else open
    with op(path, 'rt', encoding='utf-8') as f: t = f.read()
    m = re.search(r'name="EGID">\s*<gen:value>(\d+)', t); print('EGID', m and m.group(1))
    surfs = []
    for kind, body in re.findall(r'<bldg:(RoofSurface|WallSurface|GroundSurface)\b.*?>(.*?)</bldg:\1>', t, re.S):
        for pl in re.findall(r'<gml:exterior>.*?<gml:posList>(.*?)</gml:posList>', body, re.S):
            v = list(map(float, pl.split())); ring = [(v[i] - E0, v[i + 1] - N0, v[i + 2] - H0) for i in range(0, len(v), 3)]  # Blender frame
            if len(ring) > 3: surfs.append((kind, ring[:-1]))
    return surfs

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
    def at(x, z):  # the map's frame, bilinear
        u, w = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(u)), int(math.floor(w)); fu, fw = u - i, w - j
        if i < 0 or j < 0 or i + 1 >= nx or j + 1 >= nz: return float('nan')
        a, b, c, d = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i], g[(j + 1) * nx + i + 1]
        return (a * (1 - fu) + b * fu) * (1 - fw) + (c * (1 - fu) + d * fu) * fw
    return at

# ---------------------------------------------------------------- kits (bmesh, in the kit frame: X along, Z up, -Y out)
KITS = {}
def kit(name):
    bm = bmesh.new(); KITS[name] = bm; return bm

def setmat(faces, m):
    for f in faces: f.material_index = m

def box(bm, x0, x1, z0, z1, d0, d1, m, bevel=0.0):
    """a box from x0 to x1 along, z0 to z1 up, d0 to d1 out of the wall; bevel chamfers its front edges"""
    r = bmesh.ops.create_cube(bm, size=1.0); vs = r['verts']
    for v in vs: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), -((d0 + d1) / 2 + v.co.y * (d1 - d0)), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    fs = list({f for v in vs for f in v.link_faces}); setmat(fs, m)
    bmesh.ops.reverse_faces(bm, faces=fs)  # the mirror (out is -Y) turned it inside out
    if bevel > 0:
        for f in fs: f.normal_update()
        fr = [f for f in fs if f.normal.y < -0.9]
        if fr:
            r = bmesh.ops.bevel(bm, geom=list(fr[0].edges), offset=bevel, segments=1, affect='EDGES', profile=0.5)
            setmat(r['faces'], m)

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
    """a cornice's profile, (out, up) points, run along x from x0 to x1 (a kit of unit length stretched along the wall);
    without caps its ends are open (rustication courses: they meet end to end, and the wall shows where a window cuts one)"""
    vs = [bm.verts.new((x0, -o, z)) for o, z in pts]
    f = bm.faces.new(vs); f.material_index = m
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for e in r['geom']:
        if isinstance(e, bmesh.types.BMVert): e.co.x = x1
        if isinstance(e, bmesh.types.BMFace): e.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if not caps: bmesh.ops.delete(bm, geom=[q for q in bm.faces if abs(q.normal.x) > 0.99], context='FACES')

def glass(bm, w, h, arch=False, mull=True):
    """the glass set back in the opening, a frame round it, a mullion and a transom"""
    if arch:
        r = w / 2; pts = [(-r, 0), (r, 0)] + [(r * math.cos(a), h - r + r * math.sin(a)) for a in [math.pi * k / 6 for k in range(1, 6)]]
        prism(bm, pts, 0.0, 0.03, GLASS)
    else: box(bm, -w / 2, w / 2, 0, h, 0.0, 0.03, GLASS)
    if not mull: return
    t = 0.07; yt = h - w / 2 if arch else h * 0.64  # the transom: at the arch's springing, or two thirds up
    box(bm, -t / 2, t / 2, 0, h - 0.04, 0.03, 0.08, FRAME)
    box(bm, -w / 2, w / 2, yt - t / 2, yt + t / 2, 0.03, 0.08, FRAME)

def surround(bm, w, h, fw, d, m, arch=False):
    """a stone surround round a w x h opening, fw wide, standing d out of the wall"""
    if not arch:
        box(bm, -w / 2 - fw, -w / 2, 0, h, 0, d, m); box(bm, w / 2, w / 2 + fw, 0, h, 0, d, m)
        box(bm, -w / 2 - fw, w / 2 + fw, h, h + fw, 0, d, m)
        return
    r = w / 2; yc = h - r
    box(bm, -r - fw, -r, 0, yc, 0, d, m); box(bm, r, r + fw, 0, yc, 0, d, m)
    n = 5
    for k in range(n):  # voussoirs round the arch
        a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
        pts = [(r * math.cos(a0), yc + r * math.sin(a0)), ((r + fw) * math.cos(a0), yc + (r + fw) * math.sin(a0)),
               ((r + fw) * math.cos(a1), yc + (r + fw) * math.sin(a1)), (r * math.cos(a1), yc + r * math.sin(a1))]
        prism(bm, pts[::-1], 0, d, m)
    box(bm, -0.22, 0.22, h - 0.05, h + fw + 0.12, 0, d + 0.06, TRIM)  # the keystone

def make_kits():
    # windows: glass set back, a surround standing out, a sill; what crowns each floor's
    w, h, fw = WIN['gf']; b = kit('gf')
    glass(b, w, h, arch=True); surround(b, w, h, fw, 0.2, TRIM, arch=True)
    box(b, -w / 2 - fw - 0.1, w / 2 + fw + 0.1, -0.22, 0, 0, 0.3, TRIM)
    w, h, fw = WIN['pn']; b = kit('pn')
    glass(b, w, h); surround(b, w, h, fw, 0.18, TRIM)
    box(b, -w / 2 - fw - 0.15, w / 2 + fw + 0.15, -0.2, 0, 0, 0.32, TRIM)                       # sill
    for s in (-1, 1): box(b, s * (w / 2 + fw) - 0.12, s * (w / 2 + fw) + 0.12, -0.6, -0.2, 0, 0.26, TRIM)  # its consoles
    box(b, -w / 2 - fw - 0.2, w / 2 + fw + 0.2, h + fw, h + fw + 0.2, 0, 0.36, TRIM)            # the hood
    W = w / 2 + fw + 0.2; prism(b, [(-W, h + fw + 0.2), (W, h + fw + 0.2), (0, h + fw + 0.95)], 0, 0.3, TRIM)  # pediment
    w, h, fw = WIN['w2']; b = kit('w2')
    glass(b, w, h); surround(b, w, h, fw, 0.16, TRIM)
    box(b, -w / 2 - fw - 0.1, w / 2 + fw + 0.1, -0.16, 0, 0, 0.26, TRIM)
    box(b, -w / 2 - fw - 0.18, w / 2 + fw + 0.18, h + fw, h + fw + 0.28, 0, 0.32, TRIM)          # straight hood
    w, h, fw = WIN['w3']; b = kit('w3')
    glass(b, w, h); surround(b, w, h, fw, 0.14, TRIM)
    box(b, -w / 2 - fw - 0.06, w / 2 + fw + 0.06, -0.14, 0, 0, 0.22, TRIM)
    w, h, fw = WIN['wc']; b = kit('wc')
    glass(b, w, h); surround(b, w, h, fw, 0.1, CTRIM)
    box(b, -w / 2 - fw - 0.05, w / 2 + fw + 0.05, -0.12, 0, 0, 0.18, CTRIM)
    # bands, stretched along the wall (unit length)
    profile(kit('course'), [(0, 0.04), (0.1, 0.04), (0.14, 0.1), (0.14, COURSE - 0.1), (0.1, COURSE - 0.04), (0, COURSE - 0.04)], RUST, caps=False)
    profile(kit('base'), [(0, 0), (0.3, 0), (0.3, 1.0), (0, 1.0)], BASE)                          # unit height: stretched up from below the ground
    profile(kit('basecap'), [(0, 0), (0.34, 0), (0.34, 0.14), (0.18, 0.32), (0, 0.32)], BASE)
    profile(kit('band'), [(0, 0), (0.18, 0), (0.24, 0.08), (0.24, 0.3), (0.32, 0.38), (0.32, 0.48), (0, 0.48)], TRIM)
    profile(kit('cornice'), [(0, 0), (0.12, 0), (0.12, 0.25), (0.22, 0.3), (0.22, 0.42), (0.95, 0.62), (0.95, 0.88),
                             (1.05, 0.95), (1.05, 1.12), (0.9, 1.2), (0, CORNICE_H)], TRIM)
    profile(kit('ccornice'), [(0, 0), (0.1, 0), (0.1, 0.2), (0.4, 0.35), (0.4, 0.6), (0, 0.6)], CTRIM)  # courtyards'
    b = kit('mod'); box(b, -0.12, 0.12, -0.18, 0.22, 0.12, 0.88, TRIM)                            # a modillion (under the cornice's soffit, y 0.62)
    for nm, s in (('quoinL', 1), ('quoinR', -1)):  # a pair of quoins, 1.06 high, from a wall's left or right end inwards
        b = kit(nm); box(b, min(0, s * 0.95), max(0, s * 0.95), 0.02, 0.5, 0, 0.12, TRIM); box(b, min(0, s * 0.6), max(0, s * 0.6), 0.56, 1.04, 0, 0.12, TRIM)
    # the rotunda's giant column: shaft (unit height, stretched), base, capital
    shaft(kit('shaft'), 0.72, 0.62, 1.0, 16, COL)
    b = kit('cbase'); cyl(b, 1.0, 0.0, 0.35, 16, TRIM); box(b, -1.05, 1.05, -0.25, 0.0, -1.05, 1.05, TRIM)
    b = kit('ccap'); cyl(b, 0.66, 0.0, 0.25, 16, TRIM); box(b, -0.95, 0.95, 0.25, 0.75, -0.95, 0.95, TRIM); box(b, -1.05, 1.05, 0.75, 1.0, -1.05, 1.05, TRIM)

def cyl(bm, r, z0, z1, n, m, r1=None):
    r1 = r if r1 is None else r1
    lo = [bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z0)) for k in range(n)]
    hi = [bm.verts.new((r1 * math.cos(2 * math.pi * k / n), r1 * math.sin(2 * math.pi * k / n), z1)) for k in range(n)]
    fs = [bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k])) for k in range(n)]
    fs.append(bm.faces.new(hi)); fs.append(bm.faces.new(lo[::-1])); setmat(fs, m)
    bmesh.ops.recalc_face_normals(bm, faces=fs)

def shaft(bm, r0, r1, h, n, m):
    """a column's shaft with entasis, 0 to h (smooth normals are not kept: n flat facets)"""
    rs = [(0, r0), (0.33, r0), (1.0, r1)]
    rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z * h)) for k in range(n)] for z, r in rs]
    fs = []
    for a, b in zip(rings, rings[1:]): fs += [bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])) for k in range(n)]
    setmat(fs, m); bmesh.ops.recalc_face_normals(bm, faces=fs)

def cull(bm, keep_under=False):
    """faces never seen: those lying on the wall facing into it, and (above the street, under a camera that looks down)
    those facing straight down"""
    bm.normal_update()
    gone = [f for f in bm.faces if (f.normal.y > 0.99 and all(abs(v.co.y) < 0.005 for v in f.verts)) or (not keep_under and f.normal.z < -0.99)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')

def make_dome(c, R):
    """the drum, the dome and the lantern, round (0, 0) of their own kit at the drum's foot (y R['y0'])"""
    b = kit('dome'); n = 48
    y0, rd, hd = 0.0, R['drum'], R['drumH']
    cyl(b, rd, y0 - 0.5, hd, n, DRUM)
    for k in range(24):  # arched windows and engaged columns
        a = 2 * math.pi * (k + 0.5) / 24; ca, sa = math.cos(a), math.sin(a)
        w, h = 1.25, 3.6
        win = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 * math.cos(t), h - w / 2 + w / 2 * math.sin(t)) for t in [math.pi * q / 8 for q in range(9)]]
        vs = [b.verts.new(((rd + 0.03) * ca - x * sa, (rd + 0.03) * sa + x * ca, 2.2 + z)) for x, z in win]
        f = b.faces.new(vs); f.material_index = GLASS; f.normal_update()
        if f.normal.dot(Vector((ca, sa, 0))) < 0: f.normal_flip()
        a2 = 2 * math.pi * k / 24; px, py = (rd + 0.25) * math.cos(a2), (rd + 0.25) * math.sin(a2)
        r = bmesh.new(); cyl(r, 0.38, 0.6, hd - 1.0, 10, COL); me = bpy.data.meshes.new('t'); r.to_mesh(me); r.free()
        bmesh.ops.transform(b, matrix=Matrix.Translation((px, py, 0)), verts=add_mesh(b, me))
    cyl(b, rd + 0.6, 0.0, 0.6, n, TRIM)                     # its base
    cyl(b, rd + 0.7, hd - 1.0, hd - 0.2, n, TRIM)           # the cornice
    cyl(b, rd + 1.0, hd - 0.2, hd + 0.3, n, TRIM)
    cyl(b, rd + 0.2, hd + 0.3, hd + 1.2, n, TRIM)           # the attic ring
    # the dome: a profile spun round, slate, ribs over it
    rD, hD, yb = R['dome'], R['domeH'], hd + 1.2; K = 12; tTop = math.acos(R['lant'] / rD)
    prof = [(rD * math.cos(tTop * j / K), yb + hD * math.sin(tTop * j / K)) for j in range(K + 1)]
    rings = [[b.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] for r, z in prof]
    fs = []
    for p, q in zip(rings, rings[1:]): fs += [b.faces.new((p[k], p[(k + 1) % n], q[(k + 1) % n], q[k])) for k in range(n)]
    setmat(fs, DSLATE)
    for k in range(16):
        a = 2 * math.pi * k / 16; ca, sa = math.cos(a), math.sin(a); wr = 0.2
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            pts = [(r0 + 0.08, z0, -wr), (r0 + 0.08, z0, wr), (r1 + 0.08, z1, wr), (r1 + 0.08, z1, -wr)]
            vs = [b.verts.new((r * ca - s * sa, r * sa + s * ca, z)) for r, z, s in pts]
            top = [b.verts.new((r * ca - s * sa + 0.12 * ca, r * sa + s * ca + 0.12 * sa, z + 0.12)) for r, z, s in pts]
            ff = [b.faces.new(top)] + [b.faces.new((vs[i], vs[(i + 1) % 4], top[(i + 1) % 4], top[i])) for i in range(4)]
            setmat(ff, TRIM)
    yT = prof[-1][1]; rl, hl = R['lant'], R['lantH']
    cyl(b, rl + 0.35, yT - 0.3, yT + 0.6, 24, TRIM)          # the lantern's foot
    cyl(b, rl - 0.9, yT + 0.6, yT + 0.6 + hl, 16, DARK)      # its core
    for k in range(12):
        a = 2 * math.pi * k / 12; r = bmesh.new(); cyl(r, 0.22, yT + 0.6, yT + 0.6 + hl, 8, COL); me = bpy.data.meshes.new('t'); r.to_mesh(me); r.free()
        bmesh.ops.transform(b, matrix=Matrix.Translation(((rl - 0.25) * math.cos(a), (rl - 0.25) * math.sin(a), 0)), verts=add_mesh(b, me))
    yC = yT + 0.6 + hl
    cyl(b, rl + 0.25, yC, yC + 0.6, 24, TRIM)
    capK = 6; prof2 = [(rl * math.cos(math.pi / 2 * j / capK) + 0.01, yC + 0.6 + R['cap'] * math.sin(math.pi / 2 * j / capK)) for j in range(capK + 1)]
    rings = [[b.verts.new((r * math.cos(2 * math.pi * k / 24), r * math.sin(2 * math.pi * k / 24), z)) for k in range(24)] for r, z in prof2]
    fs = []
    for p, q in zip(rings, rings[1:]): fs += [b.faces.new((p[k], p[(k + 1) % 24], q[(k + 1) % 24], q[k])) for k in range(24)]
    setmat(fs, COPPER)
    yF = prof2[-1][1]
    cyl(b, 0.35, yF - 0.1, yF + 1.2, 8, COPPER, 0.18); cyl(b, 0.07, yF + 1.2, yF + 3.0, 6, DARK)
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])

def add_mesh(bm, me):
    """copy a mesh's geometry into bm, returning its new vertices"""
    n0 = len(bm.verts); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bpy.data.meshes.remove(me)
    return bm.verts[n0:]

# ---------------------------------------------------------------- the shell and its walls
def build_shell(surfs, dome):
    bm = bmesh.new(); KIND = {'RoofSurface': 0, 'WallSurface': 1, 'GroundSurface': 2}
    for kind, ring in surfs:
        vs = [bm.verts.new(p) for p in ring]
        try: f = bm.faces.new(vs); f.material_index = KIND[kind]
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
    # the survey's drum, dome and lantern go: the modelled one stands there
    cx, cy, r = dome['x'], dome['y'], dome['clear']
    gone = [f for f in bm.faces if all(math.hypot(v.co.x - cx, v.co.y - cy) < r and v.co.z > dome['y0'] + 0.2 for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 2], context='FACES')  # the ground under it: never seen
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'})
    bm.normal_update()
    return bm

def outline(surfs):
    """the footprint's outer edges (the ground surfaces' boundary), in Blender x, y"""
    cnt = collections.Counter(); seg = {}
    for kind, ring in surfs:
        if kind != 'GroundSurface': continue
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]; ka, kb = (round(a[0], 2), round(a[1], 2)), (round(b[0], 2), round(b[1], 2))
            k = (min(ka, kb), max(ka, kb)); cnt[k] += 1; seg[k] = (a, b)
    return [seg[k] for k, n in cnt.items() if n == 1]

def near_outline(p, q, edges, tol=0.6):
    """is the segment p-q (Blender x, y) along the footprint's outer edge?"""
    mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
    for a, b in edges:
        dx, dy = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dy * dy
        if L2 < 1e-6: continue
        t = max(0, min(1, ((mx - a[0]) * dx + (my - a[1]) * dy) / L2))
        if math.hypot(mx - a[0] - t * dx, my - a[1] - t * dy) < tol: return True
    return False

def pip(pt, poly):
    x, y = pt; ins = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: ins = not ins
    return ins

def spans(poly, y):
    """where a horizontal line at y crosses the polygon: its inside intervals"""
    xs = []
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > y) != (b[1] > y): xs.append(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
    xs.sort(); return [(xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)]

def inside_rect(poly, t0, t1, y0, y1):
    for y in (y0 + 0.02, (y0 + y1) / 2, y1 - 0.02):
        if not any(a <= t0 and t1 <= b for a, b in spans(poly, y)): return False
    return True

# ---------------------------------------------------------------- placing the facades
PUT = collections.defaultdict(list)
def put(name, p, yaw, sx=1.0, sy=1.0):
    PUT[name].append((p[0], p[1], p[2], yaw, sx, sy))

def facades(bm, edges, ground, dome, rot):
    nw = nout = 0
    for f in bm.faces:
        if f.material_index != 1 or abs(f.normal.z) > 0.03 or f.calc_area() < 8: continue
        n = Vector((f.normal.x, f.normal.y, 0)).normalized()
        cen = f.calc_center_median()
        if math.hypot(cen.x - rot['x'], cen.y - rot['y']) < rot['r'] + 2.5 and rot['r'] - 2 < math.hypot(cen.x - rot['x'], cen.y - rot['y']): continue  # the rotunda's facets (rotunda())
        if math.hypot(cen.x - dome['x'], cen.y - dome['y']) < dome['clear']: continue
        tv = Vector((-n.y, n.x, 0))  # along the wall, game local x: R_y(yaw) maps local x to (cos yaw, -sin yaw) in game (x, z), i.e. Blender (cos, sin)
        o = f.verts[0].co
        poly = [((v.co - o).dot(tv), v.co.z) for v in f.verts]
        ts = [p[0] for p in poly]; zs = [p[1] for p in poly]
        tmin, tmax, ztop = min(ts), max(ts), max(zs)
        # outer: its foot runs along the footprint's outer edge
        foot = [(v.co.x, v.co.y) for v in f.verts if v.co.z < min(zs) + 0.3]
        outer = len(foot) >= 2 and near_outline(foot[0], foot[-1], edges)
        yaw = math.atan2(n.x, -n.y)  # game: n = (sin yaw, cos yaw) in (x, z); Blender (x, y) = (x, -z)
        P = lambda t, z, d=0.0: (o.x + tv.x * t + n.x * d, z, -(o.y + tv.y * t + n.y * d))  # the map's (x, y, z) of a point on the wall (t along, z up)
        gnd = lambda t: ground(o.x + tv.x * t, -(o.y + tv.y * t))
        nw += 1; nout += outer
        L = tmax - tmin
        if L < 2.2: continue
        bay = BAY if outer else BAY_IN
        nb = max(1, int(round((L - 1.6) / bay)))
        bays = [tmin + L * (k + 0.5) / nb for k in range(nb)]
        floors = FLOORS if outer else FLOORS_IN
        placed = collections.defaultdict(list)
        for y, k in floors:
            w, h, fw = WIN[k]; hw = w / 2 + fw + 0.25
            for t in bays:
                g = max(gnd(t - hw), gnd(t + hw))
                if g != g or y - 0.3 < g + 0.25: continue
                if not inside_rect(poly, t - hw, t + hw, y - 0.7, y + h + TOPS[k] + 0.2): continue
                put(k, P(t, y, 0.0), yaw); placed[y].append((t - hw + 0.2, t + hw - 0.2, y, y + h + fw))
        if outer:
            # the base course and the rustication, split round the ground floor's windows
            for a, b in spans(poly, BASE_TOP - 0.5):
                put('base', P(a, min(zs) - 0.3), yaw, b - a, BASE_TOP - 0.3 - min(zs) + 0.3); put('basecap', P(a - 0.04, BASE_TOP - 0.32), yaw, b - a + 0.08)
            gfw = placed.get(FLOORS[0][0], [])
            y = BASE_TOP
            while y + COURSE <= RUST_TOP + 0.01:
                for a, b in spans(poly, y + COURSE / 2):
                    cuts = sorted((t0, t1) for t0, t1, w0, w1 in gfw if w0 - 0.2 < y + COURSE and y < w1 + 0.15)
                    t = a
                    for c0, c1 in cuts + [(b, b)]:
                        if c0 > t + 0.1: put('course', P(t, y), yaw, min(c0, b) - t)
                        t = max(t, c1)
                y += COURSE
            for a, b in spans(poly, RUST_TOP + 0.24):
                put('band', P(a - 0.3, RUST_TOP), yaw, b - a + 0.6)
            # the main cornice at the wall's top, if it is a straight top; modillions under it
            tops = [(p, q) for p, q in zip(poly, poly[1:] + poly[:1]) if abs(p[1] - ztop) < 0.05 and abs(q[1] - ztop) < 0.05]
            if ztop > 58 and tops:
                a, b = min(min(p[0], q[0]) for p, q in tops), max(max(p[0], q[0]) for p, q in tops)
                put('cornice', P(a - 1.05, ztop - CORNICE_H), yaw, b - a + 2.1)
                m = int((b - a) / MOD)
                for j in range(m): put('mod', P(a + (b - a) * (j + 0.5) / m, ztop - CORNICE_H + 0.62 - 0.22), yaw)
                # quoins up both ends, from the string course to the cornice
                for te, s, nm in ((a, 1, 'quoinL'), (b, -1, 'quoinR')):
                    z = RUST_TOP + 0.5
                    while z + 1.06 < ztop - CORNICE_H:
                        if inside_rect(poly, min(te, te + s * 0.95), max(te, te + s * 0.95), z, z + 1.06): put(nm, P(te, z), yaw)
                        z += 1.06
        else:
            tops = [(p, q) for p, q in zip(poly, poly[1:] + poly[:1]) if abs(p[1] - ztop) < 0.05 and abs(q[1] - ztop) < 0.05]
            if ztop > 58 and tops and ztop - min(zs) > 3:
                a, b = min(min(p[0], q[0]) for p, q in tops), max(max(p[0], q[0]) for p, q in tops)
                put('ccornice', P(a, ztop - 0.6), yaw, b - a)
    print('walls', nw, 'outer', nout)

def rotunda(rot, ground):
    """giant columns round the rotunda's front, its windows between them"""
    cx, cy, r = rot['x'], rot['y'], rot['r']; a0, a1 = rot['a0'], rot['a1']
    L = r * (a1 - a0); n = int(round(L / ROT_COLS)); rc = r + 1.25
    y0, y1 = BASE_TOP, rot['top'] - CORNICE_H - 1.0
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n; x, y = cx + rc * math.cos(a), cy + rc * math.sin(a)
        put('cbase', (x, y0, -y), 0.0); put('shaft', (x, y0 + 0.35, -y), 0.0, 1.0, y1 - y0 - 0.35); put('ccap', (x, y1, -y), 0.0)
    for k in range(n):
        a = a0 + (a1 - a0) * (k + 0.5) / n; x, y = cx + (r + 0.02) * math.cos(a), cy + (r + 0.02) * math.sin(a)
        yaw = math.atan2(math.cos(a), -math.sin(a))
        for yy, kk in FLOORS[:4]:
            if yy - 0.3 > ground(x, -y) + 0.25: put(kk, (x, yy, -y), yaw)
    # the entablature over the columns: cornice pieces round the arc
    m = 4 * n
    for k in range(m):
        b0, b1 = a0 + (a1 - a0) * k / m, a0 + (a1 - a0) * (k + 1) / m; am = (b0 + b1) / 2
        x0, y0_ = cx + (r + 0.01) * math.cos(b0), cy + (r + 0.01) * math.sin(b0); ch = 2 * (r + 1.3) * math.sin((b1 - b0) / 2) + 0.15
        yaw = math.atan2(math.cos(am), -math.sin(am)); tv = (-math.sin(am), math.cos(am))
        xm, ym = cx + r * math.cos(am), cy + r * math.sin(am)
        put('cornice', (xm - tv[0] * ch / 2, rot['top'] - CORNICE_H, -(ym - tv[1] * ch / 2)), yaw, ch)

def fit_circle(pts):
    """least squares circle through (x, y) points"""
    n = len(pts); sx = sum(p[0] for p in pts) / n; sy = sum(p[1] for p in pts) / n
    u = [p[0] - sx for p in pts]; v = [p[1] - sy for p in pts]
    suu = sum(a * a for a in u); svv = sum(b * b for b in v); suv = sum(a * b for a, b in zip(u, v))
    suuu = sum(a ** 3 for a in u); svvv = sum(b ** 3 for b in v); suvv = sum(a * b * b for a, b in zip(u, v)); svuu = sum(b * a * a for a, b in zip(u, v))
    det = suu * svv - suv * suv
    uc = (svv * (suuu + suvv) - suv * (svvv + svuu)) / 2 / det; vc = (suu * (svvv + svuu) - suv * (suuu + suvv)) / 2 / det
    return sx + uc, sy + vc, math.sqrt(uc * uc + vc * vc + (suu + svv) / n)

# ---------------------------------------------------------------- export
def tris_of(bm, conv, q):
    """triangles of a bmesh as (verts, index, colour per triangle), vertices welded per face (flat shading in the game)"""
    tm = bm.copy(); bmesh.ops.triangulate(tm, faces=tm.faces[:]); tm.normal_update(); T = []
    for f in tm.faces:
        fk = (f.material_index, round(f.normal.x, 3), round(f.normal.y, 3), round(f.normal.z, 3))
        t = [tuple(int(round(c * q)) for c in conv(v.co)) for v in f.verts]
        r = t.index(min(t)); T.append((fk, tuple(t[r:] + t[:r])))  # its smallest corner first, the winding kept
    tm.free(); T.sort()  # bmesh's operators don't always hand back the same order: sorted, the file is the same every run
    V = []; I = []; C = []; key = {}
    for fk, t in T:
        for p in t:
            k = (p, fk)
            if k not in key: key[k] = len(V); V.append(p)
            I.append(key[k])
        C.append(fk[0])
    return V, I, C

b64 = lambda b: base64.b64encode(b).decode()

def export(shell, ground_o):
    o = ground_o; out = {'o': [round(c, 2) for c in o], 'pal': PAL}
    V, I, C = tris_of(shell, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
    assert len(V) < 65536
    out['shell'] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
    ntri = len(C); out['kits'] = {}; out['put'] = {}
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        V, I, C = tris_of(bm, lambda c: (c.x, c.z, -c.y), 1000)
        out['kits'][name] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C))}
        rows = []
        for x, y, z, yaw, sx, sy in PUT[name]:
            yaw = math.atan2(math.sin(yaw), math.cos(yaw))
            rows += [int(round((x - o[0]) * 100)), int(round((y - o[1]) * 100)), int(round((z - o[2]) * 100)), int(round(yaw * 1e4)), int(round(sx * 100)), int(round(sy * 1000))]
        out['put'][name] = b64(struct.pack('<%dh' % len(rows), *rows))
        ntri += len(C) * len(PUT[name]); print('  %-9s %5d tris x %5d' % (name, len(C), len(PUT[name])))
    print('triangles', ntri)
    head = ('// The ETH main building (Zürich city map), generated by tools/zh2_eth.py in Blender from swisstopo\'s swissBUILDINGS3D 3.0\n'
            '// (LoD2, EGID 3169989; data/zurich/eth-sb3d.gml.gz): the survey\'s shell, a modelled drum, dome and lantern, and 3D facades\n'
            '// (kits placed on the walls). Do not edit by hand. Format: see the tool\'s header. Data © swisstopo.\n')
    js = head + 'const ZH2_ETH = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shell, o):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    for hx in PAL:
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,); bs.inputs['Roughness'].default_value = 0.2 if hx in (PAL[GLASS], PAL[GROOF]) else 0.85
        mats.append(m)
    def obj(name, bm, mat=None):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob, me
    obj('shell', shell.copy())
    kitc = bpy.data.collections.new('kits'); sc.collection.children.link(kitc)
    K = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # kit frame (X along, Z up, -Y out) -> game local (x, y, z) = (X, Z, -Y)
    G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game (x, y, z) -> Blender (x, -z, y)
    for name, bm in KITS.items():
        if not PUT.get(name): continue
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        for i, (x, y, z, yaw, sx, sy) in enumerate(PUT[name]):
            ob = bpy.data.objects.new('%s.%d' % (name, i), me)
            Mg = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Diagonal((sx, sy, 1, 1))
            ob.matrix_world = G2B @ Mg @ K
            kitc.objects.link(ob)
    return sc

def shell_colour(f):
    if f.material_index == 1: return WALL
    nz = f.normal.z; zc = f.calc_center_median().z
    if zc < 58 and nz > 0.5: return GROOF  # the courtyards' glass roofs (55-56 m)
    if nz > 0.97: return FLAT
    return SLATE

def render(sc, out, views):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.7
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.02; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(45), 0, math.radians(140))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 24)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True)
    for name, (eye, at, lens) in views.items():
        co.location = Vector(eye); co.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

# ---------------------------------------------------------------- main
def main():
    surfs = read_gml(GML); at = read_dem(DEM)
    ground = lambda x, z: at(x, z)
    # the dome: its centre from the survey's points over the drum; the rotunda: a circle through its facets
    hi = [p for k, r in surfs for p in r if p[2] > 80]
    dx, dy = sum(p[0] for p in hi) / len(hi), sum(p[1] for p in hi) / len(hi)
    dome = {'x': dx, 'y': dy, 'y0': 66.4, 'clear': 16.8, 'drum': 14.6, 'drumH': 8.6, 'dome': 14.4, 'domeH': 12.6, 'lant': 3.4, 'lantH': 3.6, 'cap': 2.2}
    rp = []
    for k, r in surfs:
        if k != 'WallSurface' or max(p[2] for p in r) < 64 or min(p[2] for p in r) > 50: continue
        cx_, cy_ = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r); d = math.hypot(cx_ - dx, cy_ - dy)
        if not 15.5 < d < 19.5: continue
        e = Vector(r[1]) - Vector(r[0]); f_ = Vector(r[2]) - Vector(r[0]); nn = e.cross(f_); nn.z = 0
        if nn.length < 1e-9 or abs(nn.normalized().dot(Vector(((cx_ - dx) / d, (cy_ - dy) / d, 0)))) < 0.97: continue
        rp += [(p[0], p[1]) for p in r]
    rx, ry, rr = fit_circle(rp)
    angs = sorted(math.atan2(p[1] - ry, p[0] - rx) for p in rp if abs(math.hypot(p[0] - rx, p[1] - ry) - rr) < 0.8)
    # the arc's ends: the largest gap between the facets' angles is where the rotunda isn't
    gaps = [(angs[(i + 1) % len(angs)] - angs[i]) % (2 * math.pi) for i in range(len(angs))]; gi = max(range(len(gaps)), key=lambda i: gaps[i])
    a0 = angs[(gi + 1) % len(angs)]; a1 = angs[gi]
    if a1 < a0: a1 += 2 * math.pi
    rot = {'x': rx, 'y': ry, 'r': rr, 'a0': a0 + 0.06, 'a1': a1 - 0.06, 'top': 66.5}
    print('dome at %.2f, %.2f; rotunda at %.2f, %.2f r %.2f, %.0f-%.0f deg' % (dx, -dy, rx, -ry, rr, math.degrees(a0), math.degrees(a1)))
    shell = build_shell(surfs, dome)
    make_kits(); make_dome(None, dome)
    for nm, bm in KITS.items(): cull(bm, nm in ('dome',))
    put('dome', (dx, dome['y0'], -dy), 0.0)
    facades(shell, outline(surfs), ground, dome, rot)
    rotunda(rot, ground)
    xs = [v.co.x for v in shell.verts]; ys = [v.co.y for v in shell.verts]; zs = [v.co.z for v in shell.verts]
    o = (round((min(xs) + max(xs)) / 2, 1), round(min(zs), 1), round(-(min(ys) + max(ys)) / 2, 1))
    for f in shell.faces: f.material_index = shell_colour(f)
    export(shell, o)
    if opt.get('render') or opt.get('blend'):
        sc = scene(shell, o)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'):
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
            render(sc, opt['render'], {
                'overview': ((cx - 150, cy - 170, 190), (cx, cy, 50), 40),
                'east': ((rx + 95, ry - 40, 95), (rx, ry, 60), 45),
                'north': ((cx + 10, cy + 110, 80), (cx - 10, cy + 70, 56), 32),
                'close': ((rx + 40, ry - 45, 58), (rx + 8, ry - 30, 55), 35),
            })

main()
