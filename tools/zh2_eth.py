"""The Zürich city map's ETH main building, modelled in Blender: writes src/c9_zurich2_eth.js (ZH2_ETH).

    sh data/zurich/fetch.sh                                   (the terrain model the facades stand on, see its README)
    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_eth.py [--render DIR] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_eth.py -- [--render DIR] [--blend FILE]

--render DIR renders previews of the model (Cycles, CPU) into DIR (--views front,dome,... only those); --blend FILE saves the Blender scene (the shell, each
kit once, every placement a linked duplicate of its kit), to open and look at in Blender.

The shell is swisstopo's swissBUILDINGS3D 3.0 (LoD2, the 2025 survey, tile 1091-41; EGID 3169989), cut out of the tile
into data/zurich/eth-sb3d.gml.gz (the building's one cityObjectMember, as published): its walls, mansards, pavilions'
hips, courtyards, the main hall's roof and the risalits' half columns are the survey's. The east front's rotunda, its
drum, the dome and the lantern (a coarse polyhedron in the survey, and its interior walls up to it) are modelled whole
(rotunda_model): on the survey's centres, radii and rings (the dome is the sphere through them), their storeys and
details from a photo of the east front (RZ, RR, DOME: heights and radii; ROT_OPEN, ROT_COLS, DRUM_N). Data © swisstopo.

The facades are geometry, not paint: the walls stay the survey's planes, and on them stand kits modelled here in
Blender (bmesh), each placed by the walls' own shape (a placement is kit, position, yaw and a stretch along and up):
  - a base course along the foot of the outer walls, then the rusticated ground floor in courses of chamfered blocks,
    split round its round-arched windows (stone surrounds and keystones);
  - a string course over it; the piano nobile's windows with surrounds, sills on consoles and pediments; the second
    floor's under straight hoods; the top floor's square ones; the main cornice with modillions under it at each outer
    wall's top; quoins up the wall ends;
  - the courtyards' walls (and walls over a lower roof) in plainer windows, closer together;
  - the rotunda: a rusticated base on a plinth (round-arched doors under iron fanlights, arched windows with a dark
    plaque over each, voussoirs and keystones), a cornice whose top is the balcony; the balustrade, a pedestal under each
    of ten Ionic columns (paired at the ends; volutes, abacus, Attic base) before the loggia's wall (French doors, a band,
    tall windows, pilasters); the entablature (fasciae, frieze, dentils, cornice), the attic's parapet, the terrace;
  - the drum (22 arched windows behind pale blinds between pilastered piers, an impost band, its cornice and blocks), the
    dark tiled dome with faint ribs, the lantern (twelve columns round a core, copper scrolls, a ribbed copper cupola,
    ball and finial). What repeats is one kit placed round the centre at each angle (a slice of the arc, a drum bay, a
    sixteenth of the dome, a twelfth of the lantern, a column, a block, an opening), so the file stays small.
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

def cull(bm, keep_under=False):
    """faces never seen: those lying on the wall facing into it, and (above the street, under a camera that looks down)
    those facing straight down"""
    bm.normal_update()
    gone = [f for f in bm.faces if (f.normal.y > 0.99 and all(abs(v.co.y) < 0.005 for v in f.verts)) or (not keep_under and f.normal.z < -0.99)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')

# ---------------------------------------------------------------- the rotunda, its drum, the dome and the lantern
# Modelled whole on the survey's centres and radii, its storeys from a photo of the east front (ETH, 2025) scaled to the
# survey's heights (heights in metres in the map's frame, angles in degrees from the rotunda's axis, + to the north):
#   the base: rusticated courses over a plinth, round-arched doors with fanlights (B) and arched windows with a plaque over
#     each (S) between them, voussoirs and keystones, a cornice whose top is the balcony's floor;
#   the balcony's balustrade: pedestals under the columns, turned balusters between;
#   ten Ionic columns (paired at the ends) before a loggia wall (French doors, a band, tall windows, pilasters);
#   the entablature (architrave in fasciae, frieze, dentils, cornice), the attic's parapet with blocks over the columns;
#   the drum: arched windows behind pale blinds between pilastered piers, an impost band, its cornice, blocks on it;
#   the dome: a sphere's cap through the survey's rings (r 13.4 m at 75.5 m to 3.6 m at 86), dark tiles, faint ribs;
#   the lantern: twelve columns round a core, its cornice, copper scrolls, a ribbed copper cupola, ball and finial.
RZ = dict(low=44.2, gnd=47.4, plinth=48.0, base=54.3, floor=54.9, ped=56.0, col=64.1, ent=66.5,
          dsill=67.3, dspring=70.9, dfr=72.6, dcor=74.0, dring=75.2)
RR = dict(back=17.42, rust=0.24, col=17.2, wall=15.0, drum=14.8)
DOME = dict(zc=71.95, R=13.87, lant=85.1)              # the dome's sphere (fitted to the survey's rings) and the lantern's foot
ROT_OPEN = [(0, 'S'), (18, 'B'), (-18, 'B'), (35.5, 'S'), (-35.5, 'S'), (52, 'B'), (-52, 'B'), (76, 'S'), (-76, 'S')]
OPEN = {'B': dict(hw=1.5, sill=0.0, spring=4.8, vo=0.62, nv=11, door=3.1),   # metres above RZ['gnd']
        'S': dict(hw=0.8, sill=1.3, spring=3.3, vo=0.5, nv=7, plaque=(4.9, 5.95, 0.85))}
ROT_COLS = [9, 27, 44, 60, 73]                          # the columns, either side of the axis
DRUM_N = 22                                             # the drum's windows (one on the axis)
RPAL = {'#c4baa6': 'ROT', '#b2a690': 'RRUST', '#6b4a33': 'DOOR', '#ebe2da': 'BLIND', '#4a4542': 'DTILE', '#504b48': 'DRIB',
        '#5a8475': 'COPD', '#5d5c58': 'PLAQ', '#3e3a35': 'IRON', '#d0c7b4': 'ROTL'}
for hx in RPAL: PAL.append(hx)
ROT, RRUST, DOOR, BLIND, DTILE, DRIB, COPD, PLAQ, IRON, ROTL = range(15, 15 + len(RPAL))

def face(bm, pts, m, hint):
    """a face through pts (duplicates dropped), turned to face along hint"""
    q = []
    for p in pts:
        if not q or (Vector(p) - Vector(q[-1])).length > 1e-5: q.append(p)
    if len(q) > 2 and (Vector(q[0]) - Vector(q[-1])).length < 1e-5: q.pop()
    if len(q) < 3: return None
    f = bm.faces.new([bm.verts.new(p) for p in q]); f.material_index = m; f.normal_update()
    if f.normal.dot(Vector(hint)) < 0: f.normal_flip()
    return f

def spin(bm, prof, a0, a1, n, m, cx=0.0, cy=0.0, z0=0.0, bump=None):
    """a profile [(r, z), ...], bottom up over the outside, turned round (cx, cy) from a0 to a1 (radians) in n steps;
    bump(k, j): an extra radius for the k-th meridian at the profile's j-th point (ribs)"""
    A = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    R = lambda j, k: prof[j][0] + (bump(k, j) if bump else 0.0)
    for j in range(len(prof) - 1):
        (r0, z0_), (r1, z1_) = prof[j], prof[j + 1]
        hn = (z1_ - z0_, -(r1 - r0))
        for k in range(n):
            b0, b1 = A[k], A[k + 1]; am = (b0 + b1) / 2
            pts = [(cx + R(j, k) * math.cos(b0), cy + R(j, k) * math.sin(b0), z0 + z0_), (cx + R(j, k + 1) * math.cos(b1), cy + R(j, k + 1) * math.sin(b1), z0 + z0_),
                   (cx + R(j + 1, k + 1) * math.cos(b1), cy + R(j + 1, k + 1) * math.sin(b1), z0 + z1_), (cx + R(j + 1, k) * math.cos(b0), cy + R(j + 1, k) * math.sin(b0), z0 + z1_)]
            face(bm, pts, m(k, j) if callable(m) else m, (hn[0] * math.cos(am), hn[0] * math.sin(am), hn[1]))

def cylmap(cx, cy, r, a0):
    """a curved wall: (s along it from angle a0, z, d out of it) to a point"""
    return lambda s, z, d=0.0: (cx + (r + d) * math.cos(a0 + s / r), cy + (r + d) * math.sin(a0 + s / r), z)

def planemap(cx, cy, rho, a):
    """a flat wall tangent to the circle of radius rho at angle a: (u along it, z, d out of it)"""
    c, s = math.cos(a), math.sin(a)
    return lambda u, z, d=0.0: (cx + (rho + d) * c - u * s, cy + (rho + d) * s + u * c, z)

def hint_of(W, u, z, du, dz, dd):
    p, q = Vector(W(u, z, 0.0)), Vector(W(u + du, z + dz, dd)); return tuple(q - p)

def slab(bm, W, poly, d0, d1, m, sides=True, ch=0.0, back=False):
    """a prism on a wall: the polygon [(u, z), ...] in front at d1, its sides back to d0 (its front shrunk by ch: a chamfer)"""
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)) / 2
    sg = 1 if area > 0 else -1
    cu = sum(p[0] for p in poly) / n; cz = sum(p[1] for p in poly) / n
    fr = [(u + (cu - u) * 0 if not ch else u - ch * math.copysign(1, u - cu) if abs(u - cu) > 1e-6 else u,
           z if not ch else z - ch * math.copysign(1, z - cz) if abs(z - cz) > 1e-6 else z) for u, z in poly]
    face(bm, [W(u, z, d1) for u, z in fr], m, hint_of(W, cu, cz, 0, 0, 1))
    if back: face(bm, [W(u, z, d0) for u, z in poly], m, hint_of(W, cu, cz, 0, 0, -1))
    if not sides: return
    for i in range(n):
        (u0, z0), (u1, z1) = poly[i], poly[(i + 1) % n]; (f0, g0), (f1, g1) = fr[i], fr[(i + 1) % n]
        eu, ez = (z1 - z0) * sg, -(u1 - u0) * sg  # outward in the wall's plane
        face(bm, [W(u0, z0, d0), W(u1, z1, d0), W(f1, g1, d1), W(f0, g0, d1)], m, hint_of(W, (u0 + u1) / 2, (z0 + z1) / 2, eu * 0.01, ez * 0.01, 0))

def box3(bm, W, u0, u1, z0, z1, d0, d1, m, ch=0.0, back=False):
    slab(bm, W, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], d0, d1, m, ch=ch, back=back)

def arch_pts(hw, zs, n=10, R=None):
    """an arch's points, from its right spring over the top to its left (u, z)"""
    R = hw if R is None else R
    return [(R * math.cos(math.pi * k / n), zs + R * math.sin(math.pi * k / n)) for k in range(n + 1)]

def opening(bm, W, c, zg, kind, depth=0.3, glass=GLASS, fill=None):
    """an arched opening at c (u along W): reveals back to depth, its fill, voussoirs and a keystone; fill(bm, W, c, o, zg) draws what is in it"""
    o = OPEN[kind]; hw, zs, z0 = o['hw'], zg + o['spring'], zg + o['sill']
    A = [(c + u, z) for u, z in arch_pts(hw, zs, 10 if kind == 'B' else 8)]
    # reveals: the jambs, the arch's soffit, the sill
    for u, s in ((c + hw, -1), (c - hw, 1)):
        face(bm, [W(u, z0, 0), W(u, zs, 0), W(u, zs, -depth), W(u, z0, -depth)], ROT, hint_of(W, u, (z0 + zs) / 2, s * 0.01, 0, 0))
    for (u0, a0), (u1, a1) in zip(A, A[1:]):
        face(bm, [W(u0, a0, 0), W(u1, a1, 0), W(u1, a1, -depth), W(u0, a0, -depth)], ROT, hint_of(W, (u0 + u1) / 2, (a0 + a1) / 2, (c - (u0 + u1) / 2) * 0.01, (zs - (a0 + a1) / 2) * 0.01, 0))
    if o['sill'] > 0: face(bm, [W(c - hw, z0, 0), W(c + hw, z0, 0), W(c + hw, z0, -depth), W(c - hw, z0, -depth)], ROT, (0, 0, 1))
    # the fill, set back
    if fill: fill(bm, W, c, o, zg, -depth)
    # voussoirs round the arch and a keystone standing out
    nv = o['nv']; R0, R1 = hw, hw + o['vo']
    for k in range(nv):
        t0, t1 = math.pi * k / nv, math.pi * (k + 1) / nv; key = k == nv // 2
        r1 = R1 + ((0.25 if kind == 'B' else 0.1) if key else 0.0); dd = RR['rust'] + (0.08 if key else 0.0)
        q = [(c + R0 * math.cos(t0), zs + R0 * math.sin(t0)), (c + r1 * math.cos(t0), zs + r1 * math.sin(t0)),
             (c + r1 * math.cos(t1), zs + r1 * math.sin(t1)), (c + R0 * math.cos(t1), zs + R0 * math.sin(t1))]
        slab(bm, W, q, 0.0, dd, RRUST, ch=0.03)

def door_fill(bm, W, c, o, zg, d):
    hw, zs, zd = o['hw'], zg + o['spring'], zg + o['door']
    face(bm, [W(c - hw, zg, d), W(c + hw, zg, d), W(c + hw, zd, d), W(c - hw, zd, d)], DOOR, hint_of(W, c, zg + 1, 0, 0, 1))
    for u0, u1 in ((c - hw + 0.18, c - 0.1), (c + 0.1, c + hw - 0.18)):           # the leaves' panels
        for z0, z1 in ((zg + 0.25, zg + 1.25), (zg + 1.45, zd - 0.25)): box3(bm, W, u0, u1, z0, z1, d, d + 0.05, DOOR)
    box3(bm, W, c - hw, c + hw, zd, zd + 0.25, d, d + 0.12, ROT)                 # the transom
    fan = [(c - hw, zd + 0.25), (c + hw, zd + 0.25)] + [(c + u, z) for u, z in arch_pts(hw, zs, 10)]
    face(bm, [W(u, z, d) for u, z in fan], GLASS, hint_of(W, c, zs, 0, 0, 1))
    for k in range(1, 6):                                                        # the fanlight's iron grid
        u = c - hw + 2 * hw * k / 6; top = zs + math.sqrt(max(0.0, hw * hw - (u - c) ** 2))
        box3(bm, W, u - 0.03, u + 0.03, zd + 0.25, top, d, d + 0.04, IRON)
    for z in (zd + 0.85, zd + 1.45, zs + 0.35, zs + 0.9):
        h = math.sqrt(max(0.0, hw * hw - max(0.0, z - zs) ** 2)) if z > zs else hw
        box3(bm, W, c - h, c + h, z - 0.03, z + 0.03, d, d + 0.04, IRON)

def win_fill(bm, W, c, o, zg, d):
    hw, zs, z0 = o['hw'], zg + o['spring'], zg + o['sill']
    face(bm, [W(u, z, d) for u, z in [(c - hw, z0), (c + hw, z0)] + [(c + u, z) for u, z in arch_pts(hw, zs, 8)]], GLASS, hint_of(W, c, z0 + 1, 0, 0, 1))
    top = zs + hw
    box3(bm, W, c - 0.04, c + 0.04, z0, top, d, d + 0.05, IRON)
    box3(bm, W, c - hw, c + hw, zs - 0.04, zs + 0.04, d, d + 0.05, IRON)
    box3(bm, W, c - hw - 0.12, c + hw + 0.12, z0 - 0.16, z0, 0.0, RR['rust'] + 0.08, ROT)   # the sill

KF = lambda u, z, d=0.0: (u, -d, z)  # the kit frame as a wall: u along X, z up, d out of it (-Y)

def rot_openings(a0, a1):
    rb = RR['back']; axis = (a0 + a1) / 2; zg = RZ['gnd']; ops = []
    for deg, kind in ROT_OPEN:
        o = OPEN[kind]; ops.append((rb * (axis + math.radians(deg) - a0), kind, o, zg + o['sill'], zg + o['spring'], axis + math.radians(deg)))
    return ops

def rot_base(bm, a0, a1):
    """the rotunda's base round (0, 0): the wall behind the rustication (its strips following the openings' outlines) and
    the plinth, broken by the doors; returns the rusticated blocks (s0, s1, z0) in running bond, cut round the openings"""
    rb = RR['back']; W = cylmap(0.0, 0.0, rb, a0); L = rb * (a1 - a0); ops = rot_openings(a0, a1)
    cuts = set(round(L * k / 90, 4) for k in range(91))
    for c, kind, o, z0, zs, a in ops:
        for u, z in arch_pts(o['hw'], zs, 10 if kind == 'B' else 8): cuts.add(round(c + u, 4))
    cuts = sorted(cuts)
    for s0, s1 in zip(cuts, cuts[1:]):
        if s1 - s0 < 1e-3: continue
        top = RZ['base']; parts = [(RZ['low'], RZ['low'], top, top)]
        for c, kind, o, z0, zs, a in ops:
            if c - o['hw'] - 1e-4 <= s0 and s1 <= c + o['hw'] + 1e-4:
                h = lambda s: zs + math.sqrt(max(0.0, o['hw'] ** 2 - (s - c) ** 2))
                parts = [(h(s0), h(s1), top, top)] + ([(RZ['low'], RZ['low'], z0, z0)] if z0 > RZ['low'] + 0.01 else [])
        for b0, b1, t0, t1 in parts:
            face(bm, [W(s0, b0), W(s1, b1), W(s1, t1), W(s0, t0)], RRUST, hint_of(W, (s0 + s1) / 2, (b0 + t0) / 2, 0, 0, 1))
    gaps = sorted((c - o['hw'], c + o['hw']) for c, kind, o, z0, zs, a in ops if o['sill'] == 0)
    prof = [(rb - 0.02, RZ['low']), (rb + 0.38, RZ['low']), (rb + 0.38, RZ['plinth'] - 0.2), (rb + 0.3, RZ['plinth'] - 0.1), (rb + 0.3, RZ['plinth']), (rb, RZ['plinth'])]
    s = 0.0
    for g0, g1 in gaps + [(L, L)]:
        if g0 > s + 0.05:
            b0, b1 = a0 + s / rb, a0 + g0 / rb; spin(bm, prof[1:], b0, b1, max(1, int((g0 - s) / 1.2)), BASE)
            for b, sg in ((b0, -1), (b1, 1)):
                if 0.01 < (b - a0) * rb < L - 0.01:
                    face(bm, [(r * math.cos(b), r * math.sin(b), z) for r, z in prof], BASE, (-math.sin(b) * sg, math.cos(b) * sg, 0))
        s = g1
    blocks = []; nC = int(round((RZ['base'] - RZ['plinth']) / 0.7)); hC = (RZ['base'] - RZ['plinth']) / nC; BL = 1.55
    for r in range(nC):
        z0, z1 = RZ['plinth'] + r * hC, RZ['plinth'] + (r + 1) * hC; free = [(0.0, L)]
        for c, kind, o, zo, zs, a in ops:
            R1 = o['hw'] + o['vo'] + 0.05
            if z1 <= zo + 1e-4 or z0 >= zs + R1: continue
            cut = o['hw'] if z1 <= zs + 1e-4 else math.sqrt(max(0.0, R1 * R1 - max(0.0, z0 - zs) ** 2))
            free = [q for p, e in free for q in ((p, min(e, c - cut)), (max(p, c + cut), e)) if q[1] - q[0] > 1e-4]
        off = (r % 2) * BL / 2
        for p, e in free:
            k = math.floor((p - off) / BL)
            while True:
                u0 = max(p, off + k * BL); u1 = min(e, off + (k + 1) * BL)
                if u0 >= e: break
                if u1 - u0 > 0.3: blocks.append((u0, u1, z0))
                k += 1
    return blocks, hC

def rot_opening(bm, kind):
    """an opening of the base (B: a door under a fanlight, S: a window under a plaque) at angle 0 round (0, 0)"""
    rb = RR['back']; W = cylmap(0.0, 0.0, rb, 0.0); zg = RZ['gnd']; o = OPEN[kind]
    opening(bm, W, 0.0, zg, kind, fill=door_fill if kind == 'B' else win_fill)
    if kind == 'S':
        p0, p1, ph = o['plaque']; box3(bm, W, -ph - 0.12, ph + 0.12, zg + p0 - 0.12, zg + p1 + 0.12, 0.0, RR['rust'] + 0.05, ROT)
        box3(bm, W, -ph, ph, zg + p0, zg + p1, 0.0, RR['rust'] + 0.09, PLAQ)

def rot_sector(bm, D):
    """one of the arc's N equal slices round (0, 0), from angle 0 to D: the base's cornice and the balcony's floor, its rails
    and balusters (inside a pedestal where a column stands), the loggia's wall and band, the entablature with its dentils,
    the attic's parapet, the terrace"""
    rb, rc, rw = RR['back'], RR['col'], RR['wall']; zf, zp, zc, ze = RZ['floor'], RZ['ped'], RZ['col'], RZ['ent']; zb = RZ['base']
    spin(bm, [(rb + 0.2, zb - 0.02), (rb + 0.32, zb), (rb + 0.32, zb + 0.15), (rb + 0.45, zb + 0.27), (rb + 0.6, zb + 0.42), (rb + 0.64, zb + 0.46),
              (rb + 0.64, zf), (rw, zf)], 0, D, 1, ROT)
    spin(bm, [(rc + 0.28, zf), (rc + 0.28, zf + 0.14), (rc - 0.22, zf + 0.14)], 0, D, 1, ROT)
    spin(bm, [(rc + 0.34, zp - 0.36), (rc + 0.34, zp - 0.17), (rc - 0.3, zp - 0.17), (rc - 0.3, zp - 0.36)], 0, D, 1, ROTL)
    for k in range(3):
        b = D * (k + 0.5) / 3
        spin(bm, [(0.08, 0), (0.12, 0.18), (0.06, 0.42), (0.09, 0.52), (0.09, 0.6)], 0, 2 * math.pi, 6, ROT, rc * math.cos(b), rc * math.sin(b), zf + 0.14)
    spin(bm, [(rw, zf), (rw, zc)], 0, D, 1, ROT)
    spin(bm, [(rw, 59.85), (rw + 0.14, 59.9), (rw + 0.14, 60.4), (rw, 60.45)], 0, D, 1, ROTL)
    re = rc + 0.45
    spin(bm, [(rw, zc), (re, zc), (re, zc + 0.28), (re + 0.05, zc + 0.3), (re + 0.05, zc + 0.56), (re + 0.1, zc + 0.58), (re + 0.1, zc + 0.82),
              (re + 0.2, zc + 0.9), (re + 0.2, zc + 0.98), (re + 0.03, zc + 1.0), (re + 0.03, zc + 1.62), (re + 0.12, zc + 1.66), (re + 0.16, zc + 1.74),
              (re + 0.16, zc + 1.92), (re + 0.75, zc + 1.95), (re + 0.75, zc + 2.22), (re + 0.82, zc + 2.3), (re + 0.82, ze), (rc + 0.1, ze)], 0, D, 1, ROT)
    W2 = cylmap(0.0, 0.0, re + 0.16, 0.0); L2 = (re + 0.16) * D
    for k in range(2): s = L2 * (k + 0.5) / 2; box3(bm, W2, s - 0.11, s + 0.11, zc + 1.74, zc + 1.92, 0.0, 0.2, ROTL)
    rp = rc + 0.3
    spin(bm, [(rp + 0.45, ze), (rp + 0.45, ze + 0.15), (rp + 0.38, ze + 0.22), (rp + 0.38, ze + 0.95), (rp + 0.48, ze + 1.0), (rp + 0.48, ze + 1.15),
              (rp - 0.1, ze + 1.15), (rp - 0.1, ze)], 0, D, 1, ROT)
    spin(bm, [(rp - 0.1, ze), (13.9, ze)], 0, D, 1, FLAT)

def rot_loggia(bm, a0, a1, cols):
    """the loggia's French doors and tall windows between the columns, its ends against the wings"""
    rc, rw = RR['col'], RR['wall']; zf, zc = RZ['floor'], RZ['col']; W = cylmap(0.0, 0.0, rw, a0)
    for a in [(cols[i] + cols[i + 1]) / 2 for i in range(len(cols) - 1)]:
        s = rw * (a - a0); wide = min(abs(a - b) for b in cols) * rw > 1.9; hw, hw2 = (0.8, 1.0) if wide else (0.6, 0.7)
        box3(bm, W, s - hw - 0.14, s + hw + 0.14, zf, zf + 2.75, 0.0, 0.08, ROTL)
        face(bm, [W(s - hw, zf, 0.09), W(s + hw, zf, 0.09), W(s + hw, zf + 2.6, 0.09), W(s - hw, zf + 2.6, 0.09)], GLASS, hint_of(W, s, zf + 1, 0, 0, 1))
        box3(bm, W, s - 0.04, s + 0.04, zf, zf + 2.6, 0.09, 0.13, FRAME)
        box3(bm, W, s - hw2 - 0.16, s + hw2 + 0.16, 60.65, 63.8, 0.0, 0.08, ROTL)
        face(bm, [W(s - hw2, 60.8, 0.09), W(s + hw2, 60.8, 0.09), W(s + hw2, 63.65, 0.09), W(s - hw2, 63.65, 0.09)], GLASS, hint_of(W, s, 62, 0, 0, 1))
        box3(bm, W, s - hw2, s + hw2, 62.36, 62.44, 0.09, 0.13, FRAME); box3(bm, W, s - 0.04, s + 0.04, 60.8, 63.65, 0.09, 0.13, FRAME)
    for b, sg in ((a0, 1), (a1, -1)):
        face(bm, [(r * math.cos(b), r * math.sin(b), z) for r, z in ((rw, zf), (rc + 0.6, zf), (rc + 0.6, zc), (rw, zc))], ROT, (-math.sin(b) * sg, math.cos(b) * sg, 0))

def icol(bm):
    """an Ionic column (8.1 m) on its pedestal, the parapet's block over it and the loggia's pilaster behind it; its foot
    at the origin (the kit's frame: X along the front, Z up, -Y out)"""
    H = RZ['col'] - RZ['ped']; top = H - 0.62; PW = 0.78; ped = RZ['ped'] - RZ['floor']
    box3(bm, KF, -PW, PW, -ped, -0.15, -PW, PW, ROT, back=True); box3(bm, KF, -PW - 0.07, PW + 0.07, -0.15, 0.0, -PW - 0.07, PW + 0.07, ROTL, back=True)
    box3(bm, KF, -0.7, 0.7, 0.0, 0.16, -0.7, 0.7, ROT, back=True)
    spin(bm, [(0.68, 0.16), (0.7, 0.22), (0.7, 0.29), (0.64, 0.33), (0.6, 0.35), (0.58, 0.41), (0.63, 0.44), (0.63, 0.5), (0.58, 0.53), (0.56, 0.56)],
         0, 2 * math.pi, 16, ROT)
    spin(bm, [(0.56, 0.56), (0.57, 0.56 + (top - 0.56) * 0.33), (0.49, top), (0.53, top), (0.53, top + 0.1), (0.49, top + 0.1),
              (0.6, top + 0.3), (0.62, top + 0.33), (0.0, top + 0.33)], 0, 2 * math.pi, 16, lambda k, j: ROTL if j < 2 else ROT)
    zb = top + 0.3; rv = 0.24; n = 12
    for sx in (-1, 1):  # the volutes: a bolster each side, its round ends to the front and the back
        x = sx * 0.52
        ring = lambda y: [(x + rv * math.cos(2 * math.pi * k / n), y, zb + rv * math.sin(2 * math.pi * k / n)) for k in range(n)]
        A, B = ring(-0.6), ring(0.6)
        for k in range(n):
            mid = 2 * math.pi * (k + 0.5) / n; face(bm, [A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]], ROT, (math.cos(mid), 0, math.sin(mid)))
        face(bm, A, ROTL, (0, -1, 0)); face(bm, B, ROTL, (0, 1, 0))
        for y, sy in ((-0.605, -1), (0.605, 1)):
            face(bm, [(x + 0.1 * math.cos(2 * math.pi * k / 8), y, zb + 0.1 * math.sin(2 * math.pi * k / 8)) for k in range(8)], ROT, (0, sy, 0))
    box3(bm, KF, -0.52, 0.52, top + 0.3, top + 0.5, -0.6, 0.6, ROT, back=True)
    box3(bm, KF, -0.74, 0.74, top + 0.5, H, -0.74, 0.74, ROTL, back=True)
    ze = RZ['ent'] - RZ['ped']; box3(bm, KF, -0.65, 0.65, ze, ze + 1.3, 0.2, 0.85, ROTL, back=True)          # the parapet's block
    dw = RR['wall'] - RR['col']; box3(bm, KF, -0.55, 0.55, -ped, H, dw, dw + 0.16, ROTL)                     # the pilaster

def drum_bay(bm, step):
    """one of the drum's bays round (0, 0), its window at angle 0: the plinth, the window (reveals, blind, archivolt) in its
    wall, the pier after it with a pilaster and the impost, the cornice, a block on it, the dome's foot"""
    ro = RR['drum']; zs, zf, zc = RZ['dspring'], RZ['dfr'], RZ['dcor']; z0 = RZ['dsill']
    pier = 0.8 / ro; hw = 1.25; arch = arch_pts(hw, zs, 10); half = step / 2 - pier; b0, b1 = -half, half + 2 * pier
    spin(bm, [(ro + 0.2, 65.6), (ro + 0.2, z0 - 0.12), (ro + 0.1, z0 - 0.04), (ro, z0)], b0, b1, 4, ROT)
    rho = ro * math.cos(half); U = ro * math.sin(half); W = planemap(0.0, 0.0, rho, 0.0)
    left = [(-U, z0), (-hw, z0), (-hw, zs)] + [p for p in arch[::-1] if p[0] <= 1e-6] + [(0, zf), (-U, zf)]
    face(bm, [W(u, z) for u, z in left], ROT, hint_of(W, -U / 2, zf - 0.2, 0, 0, 1)); face(bm, [W(-u, z) for u, z in left], ROT, hint_of(W, U / 2, zf - 0.2, 0, 0, 1))
    D = 0.32
    for u, sg in ((hw, -1), (-hw, 1)): face(bm, [W(u, z0), W(u, zs), W(u, zs, -D), W(u, z0, -D)], ROT, hint_of(W, u, z0 + 1, sg * 0.01, 0, 0))
    for (u0, a0_), (u1, a1_) in zip(arch, arch[1:]):
        face(bm, [W(u0, a0_), W(u1, a1_), W(u1, a1_, -D), W(u0, a0_, -D)], ROT, hint_of(W, (u0 + u1) / 2, (a0_ + a1_) / 2, -(u0 + u1) * 0.005, (zs - (a0_ + a1_) / 2) * 0.01, 0))
    face(bm, [W(u, z, -D) for u, z in [(-hw, z0), (hw, z0)] + arch], BLIND, hint_of(W, 0, z0 + 1, 0, 0, 1))
    box3(bm, W, -0.03, 0.03, z0, zs + hw, -D, -D + 0.04, ROTL); box3(bm, W, -hw, hw, zs - 0.03, zs + 0.03, -D, -D + 0.04, ROTL)
    for j in range(8):  # the archivolt
        t0, t1 = math.pi * j / 8, math.pi * (j + 1) / 8; r0, r1 = hw, hw + 0.24
        slab(bm, W, [(r0 * math.cos(t0), zs + r0 * math.sin(t0)), (r1 * math.cos(t0), zs + r1 * math.sin(t0)), (r1 * math.cos(t1), zs + r1 * math.sin(t1)), (r0 * math.cos(t1), zs + r0 * math.sin(t1))], 0, 0.07, ROTL)
    pm = half + pier; Wp = planemap(0.0, 0.0, ro * math.cos(pier), pm); P = ro * math.sin(pier)
    face(bm, [Wp(-P, z0), Wp(P, z0), Wp(P, zf), Wp(-P, zf)], ROT, hint_of(Wp, 0, z0 + 1, 0, 0, 1))
    box3(bm, Wp, -0.42, 0.42, z0, zf - 0.25, 0.0, 0.1, ROTL); box3(bm, Wp, -P, P, zs - 0.18, zs + 0.02, 0.0, 0.15, ROTL)
    box3(bm, planemap(0.0, 0.0, 14.2, pm), -0.42, 0.42, zc, zc + 0.75, 0.0, 0.62, ROTL)
    spin(bm, [(ro, zf), (ro + 0.1, zf + 0.05), (ro + 0.1, zf + 0.25), (ro + 0.25, zf + 0.3), (ro + 0.3, zf + 0.4), (ro + 0.66, zf + 0.5),
              (ro + 0.66, zf + 0.85), (ro + 0.76, zf + 0.95), (ro + 0.76, zc - 0.12), (ro + 0.5, zc - 0.03), (14.15, zc)], b0, b1, 4, ROT)
    zr = RZ['dring']; r_at = math.sqrt(DOME['R'] ** 2 - (zr - DOME['zc']) ** 2)
    spin(bm, [(14.15, zc), (14.15, zr - 0.25), (14.28, zr - 0.18), (14.28, zr), (r_at, zr)], b0, b1, 4, ROTL)

def dome_sector(bm, n):
    """a 1/n slice of the dome round (0, 0) from angle 0: tiles in 6 strips, a faint rib on its first meridian"""
    zc0, R = DOME['zc'], DOME['R']; t0, t1 = math.asin((RZ['dring'] - zc0) / R), math.asin((DOME['lant'] + 0.25 - zc0) / R); K = 16
    prof = [(R * math.cos(t0 + (t1 - t0) * j / K), zc0 + R * math.sin(t0 + (t1 - t0) * j / K)) for j in range(K + 1)]
    spin(bm, prof, 0, 2 * math.pi / n, 6, lambda k, j: DRIB if k == 0 else DTILE, bump=lambda k, j: 0.035 if k in (0, 1, 6) else 0.0)

def lantern_sector(bm):
    """a twelfth of the lantern round (0, 0) from angle 0: its foot, a column (at 0), the core with a window, the cornice,
    the copper roof and a scroll over the column, the attic, a twelfth of the ribbed cupola"""
    zl = DOME['lant']; A = 2 * math.pi / 12
    spin(bm, [(3.95, zl - 0.4), (3.95, zl + 0.55), (3.85, zl + 0.65), (3.85, zl + 0.75), (3.7, zl + 0.8), (2.4, zl + 0.8)], 0, A, 3, ROTL)
    zb, zt = zl + 0.8, zl + 3.0
    spin(bm, [(2.45, zb), (2.45, zt)], 0, A, 4, lambda k, j: DARK if k in (1, 2) else ROT)
    spin(bm, [(0.27, zb), (0.27, zb + 0.12), (0.2, zb + 0.16), (0.19, zt - 0.2), (0.24, zt - 0.12), (0.3, zt)], 0, 2 * math.pi, 8, ROTL, 3.25, 0.0)
    spin(bm, [(2.4, zt), (3.6, zt), (3.6, zt + 0.32), (3.72, zt + 0.42), (3.78, zt + 0.55), (3.78, zt + 0.66), (3.3, zt + 0.7)], 0, A, 3, ROTL)
    spin(bm, [(3.3, zt + 0.7), (2.35, zt + 1.25), (2.2, zt + 1.3)], 0, A, 3, COPPER)
    Wq = planemap(0.0, 0.0, 2.2, 0.0); rs = 0.8
    q = [(0, zt + 0.7)] + [(rs * math.cos(math.pi / 2 * j / 5), zt + 0.7 + rs * math.sin(math.pi / 2 * j / 5)) for j in range(6)][::-1]
    slab(bm, lambda u, z, d=0.0: Wq(d, z, u), q, -0.12, 0.12, COPD)
    spin(bm, [(2.15, zt + 1.25), (2.15, zt + 1.85), (2.32, zt + 1.9), (2.32, zt + 2.02), (2.0, zt + 2.05)], 0, A, 2, lambda k, j: (COPD if k == 1 else ROT) if j == 0 else COPPER)
    zq = zt + 2.05; K = 7
    prof = [(2.0 * math.cos(math.pi / 2 * j / K * 0.92), zq + 1.75 * math.sin(math.pi / 2 * j / K * 0.92)) for j in range(K + 1)]
    spin(bm, prof, 0, A, 2, lambda k, j: COPD if k == 0 else COPPER, bump=lambda k, j: 0.07 if k % 2 == 0 else 0.0)
    return prof[-1]

def lantern_top(bm, top):
    r, z = top
    spin(bm, [(r, z), (0.3, z + 0.08), (0.24, z + 0.3), (0.34, z + 0.45), (0.36, z + 0.62), (0.3, z + 0.78), (0.12, z + 0.86),
              (0.07, z + 0.9), (0.07, z + 1.45), (0.0, z + 1.5)], 0, 2 * math.pi, 10, COPPER)
    box3(bm, planemap(0.0, 0.0, 0.0, 0.0), -0.32, 0.32, z + 1.12, z + 1.2, -0.04, 0.04, COPPER, back=True)

def lowered(name, z0, fn):
    b = kit(name); r = fn(b); bmesh.ops.translate(b, vec=Vector((0, 0, -z0)), verts=b.verts[:]); return r

def rotunda_model(rot, dome):
    """the rotunda, drawn round its centres as kits: what repeats once, placed round the centre at each angle (a kit turned by
    yaw about its origin turns by yaw about the vertical, counter-clockwise in Blender's x, y)"""
    rx, ry, a0, a1 = rot['x'], rot['y'], rot['a0'], rot['a1']; axis = (a0 + a1) / 2; dx, dy, y0 = dome['x'], dome['y'], dome['y0']
    at = lambda name, x, y, z, yaw=0.0, sx=1.0: put(name, (x, z, -y), yaw, sx)
    blocks, hC = lowered('rbase', RZ['low'], lambda b: rot_base(b, a0, a1)); at('rbase', rx, ry, RZ['low'])
    box3(kit('rblk'), KF, 0.0, 1.0, 0.0, hC, 0.0, RR['rust'], RRUST, ch=0.05)  # a rusticated block, stretched along to its length
    W = cylmap(rx, ry, RR['back'], a0)
    for s0, s1, z0 in blocks:
        p, q = W(s0, z0), W(s1, z0); at('rblk', p[0], p[1], z0, math.atan2(q[1] - p[1], q[0] - p[0]), math.hypot(q[0] - p[0], q[1] - p[1]))
    for kind in ('B', 'S'): lowered('r' + kind, RZ['gnd'] - 0.4, lambda b: rot_opening(b, kind))
    for c, kind, o, z0, zs, a in rot_openings(a0, a1): at('r' + kind, rx, ry, RZ['gnd'] - 0.4, a)
    N = 48; D = (a1 - a0) / N; lowered('rsec', RZ['base'] - 0.4, lambda b: rot_sector(b, D))
    for i in range(N): at('rsec', rx, ry, RZ['base'] - 0.4, a0 + i * D)
    cols = sorted(axis + math.radians(s * d) for d in ROT_COLS for s in (-1, 1))
    lowered('rloggia', RZ['floor'] - 0.4, lambda b: rot_loggia(b, a0, a1, cols)); at('rloggia', rx, ry, RZ['floor'] - 0.4)
    icol(kit('icol'))
    for a in cols: at('icol', rx + RR['col'] * math.cos(a), ry + RR['col'] * math.sin(a), RZ['ped'], math.atan2(math.cos(a), -math.sin(a)))
    step = 2 * math.pi / DRUM_N; lowered('dbay', y0, lambda b: drum_bay(b, step))
    for k in range(DRUM_N): at('dbay', dx, dy, y0, axis + k * step)
    lowered('dsec', y0, lambda b: dome_sector(b, 16))
    for k in range(16): at('dsec', dx, dy, y0, axis + k * 2 * math.pi / 16)
    zl = DOME['lant'] - 1.0; top = lowered('lsec', zl, lantern_sector)
    for k in range(12): at('lsec', dx, dy, zl, axis + k * 2 * math.pi / 12)
    lowered('ltop', zl, lambda b: lantern_top(b, top)); at('ltop', dx, dy, zl)

def add_mesh(bm, me):
    """copy a mesh's geometry into bm, returning its new vertices"""
    n0 = len(bm.verts); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bpy.data.meshes.remove(me)
    return bm.verts[n0:]

# ---------------------------------------------------------------- the shell and its walls
def build_shell(surfs, dome, rot):
    bm = bmesh.new(); KIND = {'RoofSurface': 0, 'WallSurface': 1, 'GroundSurface': 2}
    for kind, ring in surfs:
        vs = [bm.verts.new(p) for p in ring]
        try: f = bm.faces.new(vs); f.material_index = KIND[kind]
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.01)
    # the survey's drum, dome and lantern go: the modelled one stands there
    cx, cy, r = dome['x'], dome['y'], dome['clear']
    gone = [f for f in bm.faces if all(math.hypot(v.co.x - cx, v.co.y - cy) < r and v.co.z > dome['y0'] + 0.2 for v in f.verts) or
            (all(math.hypot(v.co.x - cx, v.co.y - cy) < 14.9 for v in f.verts) and max(v.co.z for v in f.verts) > dome['y0'] + 0.2)]  # and the walls inside it up to the dome
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    # so do the rotunda's: its walls round the front and the terrace on them (rotunda_model draws them)
    rd = lambda v: math.hypot(v.co.x - rot['x'], v.co.y - rot['y'])
    gone = [f for f in bm.faces if all(16.3 < rd(v) < 18.9 and v.co.z < 67.8 for v in f.verts) or
            (f.material_index == 0 and all(rd(v) < 18.9 and 65.5 < v.co.z < 67.8 for v in f.verts))]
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
        if math.hypot(cen.x - rot['x'], cen.y - rot['y']) < rot['r'] + 2.5 and rot['r'] - 2 < math.hypot(cen.x - rot['x'], cen.y - rot['y']): continue  # the rotunda's facets (rotunda_model())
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
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, name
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
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

# ---------------------------------------------------------------- main
def main():
    surfs = read_gml(GML); at = read_dem(DEM)
    ground = lambda x, z: at(x, z)
    # the dome: its centre from the survey's points over the drum; the rotunda: a circle through its facets
    hi = [p for k, r in surfs for p in r if p[2] > 80]
    dx, dy = sum(p[0] for p in hi) / len(hi), sum(p[1] for p in hi) / len(hi)
    dome = {'x': dx, 'y': dy, 'y0': 66.4, 'clear': 16.8}  # the survey's drum, dome and lantern go within clear m above y0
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
    rot = {'x': rx, 'y': ry, 'r': rr, 'a0': a0, 'a1': a1}
    print('dome at %.2f, %.2f; rotunda at %.2f, %.2f r %.2f, %.0f-%.0f deg' % (dx, -dy, rx, -ry, rr, math.degrees(a0), math.degrees(a1)))
    shell = build_shell(surfs, dome, rot)
    make_kits()
    for nm, bm in KITS.items(): cull(bm)
    facades(shell, outline(surfs), ground, dome, rot)
    rotunda_model(rot, dome)
    xs = [v.co.x for v in shell.verts]; ys = [v.co.y for v in shell.verts]; zs = [v.co.z for v in shell.verts]
    o = (round((min(xs) + max(xs)) / 2, 1), round(min(zs), 1), round(-(min(ys) + max(ys)) / 2, 1))
    for f in shell.faces: f.material_index = shell_colour(f)
    export(shell, o)
    if opt.get('render') or opt.get('blend'):
        sc = scene(shell, o)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'):
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; AX = (math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2))
            render(sc, opt['render'], {
                'overview': ((cx - 150, cy - 170, 190), (cx, cy, 50), 40),
                'east': ((rx + 95, ry - 40, 95), (rx, ry, 60), 45),
                'north': ((cx + 10, cy + 110, 80), (cx - 10, cy + 70, 56), 32),
                'close': ((rx + 40, ry - 45, 58), (rx + 8, ry - 30, 55), 35),
                'front': ((rx + 72 * AX[0], ry + 72 * AX[1], 67), (rx, ry, 63), 20),
                'dome': ((rx + 45 * AX[0] - 20 * AX[1], ry + 45 * AX[1] + 20 * AX[0], 84), (dx, dy, 80), 40),
                'cols': ((rx + 42 * AX[0] + 8 * AX[1], ry + 42 * AX[1] - 8 * AX[0], 60), (rx + 12 * AX[0], ry + 12 * AX[1], 56), 24),
            })

main()
