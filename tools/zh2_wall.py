"""The Zürich city map's retaining wall on Central's east side, modelled in Blender: writes src/c9_zurich2_wall.js (ZH2_WALL).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely numpy pillow   (once: Blender 5.3 as a Python
                                                                                              module, ~400 MB, and shapely)
    sh data/zurich/fetch.sh                                         (once: the swissALTI3D tile 2683-1247 in data/zurich/raw/alti/)
    /tmp/bpy/bin/python tools/zh2_wall.py [--render DIR] [--views a,b] [--samples N] [--blend FILE]
  or, with Blender installed (and shapely in its Python):
    blender -b -P tools/zh2_wall.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) into DIR, on a patch of the terrain model as the game lays it; --blend FILE
saves the scene.

The wall that holds up Auf der Mauer and its gardens above Central and Seilergraben, from the old rubble wall in the north,
round the corner pier, along the tall ashlar wall over the street, the two tiers (a lower wall, a planted ledge, an upper
wall with a railing under Auf der Mauer), the public stair that climbs along the lower wall to a landing with an arched
opening under it, and on south along Seilergraben to past the Polybahn.

Measured, from open data only (a Google Earth view was looked at for what is there, nothing measured from it):
- the walls' lines and thicknesses, the stair, its flights and risers, the small stairs, the low walls round the landing, the
  planter: Stadt Zürich's official survey (amtliche Vermessung: Einzelobjekte "Mauer" and "wichtige_Treppe", their areas and
  lines, data/zurich/av-route.json.gz), in FACES, STAIR, LOW, SMALL, PLANTER below;
- the heights: swissALTI3D 0.5 m (the street at each wall's foot, the gardens, the ledge, the landing and the level behind the
  stair), read a metre or more away from every wall (lid_h) so a wall's own slope in the model never leaks into a level;
- what covers the ground on the levels (asphalt, paving, lawn) and in front of the wall (the street, the pavement): the
  survey's Bodenbedeckung.
Designed (no data says it): the masonry (ashlar courses and rubble stones, quoins at the corner pier, copings), the ivy, the
doors, the posters (plain blue panels: no lettering or logos), the arch's voussoirs and the lit room behind it, railings,
the handrail, bollards at the stair's foot.

How it sits in the game (c9_zurich2.js, zh2Wall): the terrain model's 2 m grid can't hold a vertical wall (it was a slope of
rock-coloured triangles), so the grid points round the wall are lowered to the street (low) and the levels behind the wall
are laid over them as lids (lid: triangles with their own heights, which meet the terrain exactly where the lowered points
end); the ground's height (c_world's terrainAt, through gen.dem.lid) is the lid's there, so whatever stands on a level
stands on it. OpenStreetMap's ground layers are cut out of the levels (cut), and its walls along the wall's lines are built
quietly (zone).

Frame: the map's (x east, y up, z south, metres; tools/zurich2/frame.json). In Blender (x, -z, y), Z up.

ZH2_WALL = { o: [x, y, z] (m), pal: ['#rrggbb', ...],
  shells: [{ v: base64 Int16 x, y, z in cm from o, i: base64 Uint16 triangles, c: base64 Uint8 palette per triangle, cast: 0|1 }],
  kits: {}, put: {}, cast: [] (as ZH2_CTR's: zh2KitMeshes builds it),
  low: [[grid index, height in cm], ...] (the terrain model's points lowered: the game takes the lower of this and its own),
  lid: { layer: base64 Int16 [x, y, z] in cm from o, three per triangle } (laid in zh2City's ground layers, by the survey),
  front: { layer: as lid } (the survey's road surface in front of the wall, ctr and walk, on the terrain as the game has it:
    OpenStreetMap maps only the carriageway, and the terrain's lawn showed between it and the wall),
  glow: { v, i: as a shell's, col } (the lit room behind the arch: drawn unlit in the game),
  cut: base64 Int16 [x, z] in cm from o, three per triangle (behind the wall's street face: OpenStreetMap's layers give way),
  zone: the same, every triangle of the grid that was changed (OpenStreetMap's walls there are built quietly),
  box: [[x, z, hx, hz, yaw, y0, y1] in cm and 1e-4 rad], circ: [[x, z, r, y0, y1] in cm] (colliders),
  plants: [[x, y, z in cm, kind (0 tuft, 1 shrub, 2 bush), size * 100]] }
"""
import sys, os, math, re, gzip, base64, struct, json, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_wall.js'))
DEM = os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')
SURVEY = os.path.join(ROOT, 'data', 'zurich', 'av-route.json.gz')
ALTI = os.path.join(ROOT, 'data', 'zurich', 'raw', 'alti', 'swissalti3d_2026_2683-1247_0.5_2056_5728.tif')

import numpy as np
from PIL import Image
import shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, GeometryCollection
from shapely.ops import unary_union
import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- what is built (the survey's lines, in the game's frame)
# Each wall: its front line, north to south (or so that its front is on the right of the way along it), each point with the
# wall's thickness there; street: its front is the street (else a level: the ledge, the landing, the stair); cap: what is on
# its top (garden: a coping a little over the garden, ivy over it; rail: a coping and a railing; parapet: a solid parapet a
# metre over what lies behind, its coping sloped; bed: a coping over the ledge's bed, a parapet beside the stair's top);
# stone per segment (r rubble, a ashlar); ivy: how much of it is covered and how far it hangs (m)
FACES = [
    dict(name='north', street=True, cap='garden', ivy=(0.75, 5.0), stone='raaaaaa', pts=[  # the old wall, the corner pier, the tall wall over the street
        (5.62, -497.46, 1.5), (5.38, -454.57, 1.4), (14.86, -440.49, 1.0), (15.54, -438.96, 1.0), (15.74, -437.29, 1.0),
        (15.50, -434.60, 1.0), (20.63, -430.70, 1.0), (26.21, -425.19, 0.85)]),
    dict(name='upper', street=False, cap='rail', ivy=(0.7, 4.0), stone='aaaaa', pts=[  # over the ledge, then the landing's and the level's
        (26.21, -425.19, 0.75), (30.41, -420.79, 0.7), (33.87, -416.26, 0.65), (39.44, -407.80, 0.65), (42.46, -402.04, 0.6),
        (48.37, -390.36, 0.5)]),  # (it ends where the Polybahn's embankment stands, ZH2PB)
    dict(name='lower', street=True, cap='bed', ivy=(0.3, 1.2), stone='aaaa', pts=[  # the lower tier, then the stair's east side
        (26.21, -425.19, 0.6), (25.24, -424.30, 0.6), (29.86, -416.87, 0.6), (32.68, -412.32, 0.45), (38.10, -400.32, 0.37)]),
    dict(name='south', street=True, cap='parapet', ivy=(0.25, 2.0), stone='aa', pts=[  # the stair's street-side cheek, then on along Seilergraben
        (29.27, -409.70, 0.6), (33.86, -398.21, 1.05), (57.35, -345.0, 1.4)]),
]
# the low walls round the landing (front: the lower side), a coping and a railing on each
LOW = [dict(name='landing-n', pts=[(42.48, -402.15), (38.26, -400.26)], t=0.3),   # between the ledge (north) and the level (south)
       dict(name='landing-e', pts=[(38.26, -400.26), (41.44, -392.86)], t=0.3)]   # between the landing (west) and the level (east)
# the public stair (the survey's 005cad): its foot's west corner, its axis (up), its width; flights (from s0 to s1 m along it,
# n risers evenly from s0 to s1, the last one at s1 onto the landing after it), landings between; it ends on the landing
STAIR = dict(o=(29.89, -409.62), u=(0.408, 0.913), w=3.74, flights=[(0.0, 3.556, 11), (5.453, 8.67, 10), (10.215, 13.78, 11)])
# the two small stairs onto the level: the survey's outlines (005cac, 005cab), climbing along up, n risers
SMALL = [dict(name='landing', ring=[(38.6, -390.18), (41.97, -391.68), (41.44, -392.86), (38.07, -391.35)], up=(0.408, 0.913), n=4),
         dict(name='auf-der-mauer', ring=[(50.68, -380.43), (50.08, -381.78), (47.44, -380.6), (48.04, -379.25)], up=(0.913, -0.408), n=8)]
# the planter in front of the tall wall (400005): its wall, the bed between it and the wall
PLANTER = dict(line=[(9.59, -448.54), (7.95, -447.87), (15.30, -435.02)], t=0.28, h=0.62)
# the arched opening in the south wall under the landing (on its second segment, u m from its start): half its width, the
# springing over the street, how deep the room behind it goes
ARCH = dict(face='south', seg=1, u=4.06, half=1.3, spring=1.9, deep=2.6)
DOORS = [dict(face='north', seg=5, u=1.5, w=1.0, h=2.15), dict(face='north', seg=5, u=4.9, w=1.0, h=2.15),
         dict(face='lower', seg=1, u=4.2, w=0.95, h=2.05)]
POSTERS = dict(face='north', seg=1, us=[2.6, 6.4, 10.2, 14.0], w=3.0, v0=1.0, v1=2.3)
# the ground under the Polybahn's embankment and abutment is ZH2PB's (left as it is): x0, z0, x1, z1
BAND = (43.5, -390.7, 95, -384.3)
REACH = 4.0      # the grid round every wall line within this is changed (the street's side lowered, the levels lidded)
PUSH = 1.1       # a level's height is read at least this far from every wall line (a mean over a metre round there: alt_s)
STREET_OUT = 1.5 # the street's height is read at least this far in front of the street face

# ---- the palette (a colour per triangle) ----
PAL = ['#878074',  # 0 mortar (the face behind the stones)
       '#c4bba7', '#cdc4b0', '#b8af9b', '#d3cab6', '#aea693',  # 1-5 ashlar (sandstone, weathered grey)
       '#a69e8f', '#9a9284', '#afa696', '#8f877a', '#b4ab9b',  # 6-10 rubble
       '#ddd6c6',  # 11 coping, quoins, voussoirs
       '#34502a', '#3f6430', '#4a7035', '#557a3b', '#2c4424',  # 12-16 ivy
       '#3a3f40',  # 17 steel (railings, handrail)
       '#9e9a92', '#86827a',  # 18 tread, 19 riser
       '#2a5d9c', '#e9eef2', '#1d3f6e', '#7fb0d8',  # 20 poster blue, 21 poster light, 22 poster frame, 23 poster light blue
       '#4a3a2c', '#3b2e23',  # 24 door, 25 door planks
       '#ffd59a', '#c9b49a', '#8a847a', '#5a5049',  # 26 the lit room, 27 its walls, 28 its floor, 29 the room's frames
       '#4d5a32', '#56442f',  # 30 planter bed, 31 bed's soil edge
       '#a8a39a',  # 32 the walls' backs and ends (plain)
       '#c8c3b8',  # 33 bollards
       ]
MORTAR, COPE, STEEL, TREAD, RISER, PBLUE, PLIGHT, PFRAME, PLBLUE, DOOR, PLANK, LIT, ROOMW, ROOMF, FRAME, BED, SOIL, BACK, BOLL = (
    0, 11, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33)
ASHLAR, RUBBLE, IVY = [1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [12, 13, 14, 15, 16]
LIDKEY = {'asphalt': 'asphalt', 'walk': 'walk', 'lawn': 'lawn', 'plant': 'plant'}

# ---------------------------------------------------------------- the ground: the terrain model's grid, swissALTI3D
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
    return dict(g=g, cs=cs, x0=x0, z0=z0, nx=nx, nz=nz, E0=num('E0'), N0=num('N0'), Y0=num('Y0'), route=route)

# the Polybahn's line and cut (ZH2PB and PBCUT in c9_zurich2.js): the game lowers the ground within reach m of its track past
# the bridge before this wall's changes, and the lids meet the grid's points as the game has them
PB = dict(pts=[[-8.7, -385.8], [11.8, -386.4], [43.9, -387.5], [65.3, -387.9], [77.3, -390.7], [87.55, -393.0], [97.25, -396.2], [112.1, -403.7], [153.1, -423.0]],
          y0=5.1, g1=0.213, dk=72.3, g2=0.229, ease=6, loop=[72, 80, 116, 124], off=1.5, bridge=52.6, top=160.4, reach=2.9, under=0.55)
def pb_cut(D, g):
    P = PB['pts']; raw = []
    for k in range(len(P) - 1):
        (ax, az), (bx, bz) = P[k], P[k + 1]; n = max(1, round(math.hypot(bx - ax, bz - az)))
        raw += [[ax + (bx - ax) * q / n, az + (bz - az) * q / n] for q in range(n)]
    raw.append(list(P[-1])); S = []
    for k in range(len(raw)):
        w = min(6, k, len(raw) - 1 - k); S.append([sum(raw[k + q][0] for q in range(-w, w + 1)) / (2 * w + 1), sum(raw[k + q][1] for q in range(-w, w + 1)) / (2 * w + 1)])
    Dd = [0.0]
    for k in range(1, len(S)): Dd.append(Dd[-1] + math.hypot(S[k][0] - S[k - 1][0], S[k][1] - S[k - 1][1]))
    def y(d):
        e, w = d - PB['dk'], PB['ease']; return PB['y0'] + PB['g1'] * d + (PB['g2'] - PB['g1']) * (0 if e <= -w else e if e >= w else (e + w) ** 2 / (4 * w))
    def o(d):
        a, b, c, e = PB['loop']; u = 0 if d <= a or d >= e else (d - a) / (b - a) if d < b else (e - d) / (e - c) if d > c else 1; return u * u * (3 - 2 * u)
    def near(x, z):
        best = None
        for k in range(len(S) - 1):
            ax, az = S[k]; dx, dz = S[k + 1][0] - ax, S[k + 1][1] - az; L2 = dx * dx + dz * dz; t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2))
            q = math.hypot(x - ax - dx * t, z - az - dz * t)
            if best is None or q < best[0]: L = math.sqrt(L2); best = (q, Dd[k] + t * L, ((x - ax) * dz - (z - az) * dx) / L)
        return best
    cs, x0, z0, nx, nz = D['cs'], D['x0'], D['z0'], D['nx'], D['nz']; r = PB['reach'] + PB['off'] + 2
    xs, zs = [q[0] for q in S], [q[1] for q in S]; n = 0
    for j in range(max(0, math.floor((min(zs) - r - z0) / cs)), min(nz - 1, math.ceil((max(zs) + r - z0) / cs)) + 1):
        for i in range(max(0, math.floor((min(xs) - r - x0) / cs)), min(nx - 1, math.ceil((max(xs) + r - x0) / cs)) + 1):
            idx = j * nx + i
            if g[idx] != g[idx]: continue
            q, d, l = near(x0 + i * cs, z0 + j * cs)
            if d < PB['bridge'] or d > PB['top'] + 2 or abs(l) > PB['reach'] + PB['off'] * o(d): continue
            v = min(g[idx], y(d) - PB['under']); n += g[idx] != v; g[idx] = v
    return n

def terrain(D, g):
    """terrainAt (c_world) over the grid g: the cell cut along its diagonal"""
    cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    def at(x, z):
        fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        hA, hB, hC, hD = g[j * nx + i], g[j * nx + i + 1], g[(j + 1) * nx + i + 1], g[(j + 1) * nx + i]
        return hA + u * (hC - hD) + v * (hD - hA) if v > u else hA + u * (hB - hA) + v * (hC - hB)
    return at

Image.MAX_IMAGE_PIXELS = None
A05 = None
def alt(x, z):
    """swissALTI3D (0.5 m, tile 2683-1247) at a point of the game's frame, bilinear between the cells' middles"""
    global A05
    if A05 is None: A05 = np.asarray(Image.open(ALTI), np.float32)
    E, N = 2683500 + x, 1247500 - z; r, c = (1248000 - N) * 2 - 0.5, (E - 2683000) * 2 - 0.5
    r = min(max(r, 0.0), 1998.999); c = min(max(c, 0.0), 1998.999); i, j = int(r), int(c); u, v = r - i, c - j
    T = A05
    return float((T[i, j] * (1 - v) + T[i, j + 1] * v) * (1 - u) + (T[i + 1, j] * (1 - v) + T[i + 1, j + 1] * v) * u) - 406.0

def alt_s(x, z):
    """swissALTI3D's mean over a metre square round a point (the 0.5 m model's kerbs and edges made the levels' triangles crumple)"""
    return sum(alt(x + a, z + b) for a in (-0.5, 0, 0.5) for b in (-0.5, 0, 0.5)) / 9

def read_cover(D):
    """the survey's ground cover round the wall: [(layer, polygon)]"""
    J = json.load(gzip.open(SURVEY, 'rt', encoding='utf-8')); dx, dz = J['E0'] - D['E0'], D['N0'] - J['N0']; out = []
    box = Polygon([(-5, -505), (90, -505), (90, -335), (-5, -335)])
    for e in J['av_bo_boflaeche_a']:
        rings = [[(arr[k] / 100 + dx, dz - arr[k + 1] / 100) for k in range(0, len(arr) - 1, 2)] for arr in e if isinstance(arr, list)]
        P = Polygon(rings[0], rings[1:]).buffer(0)
        if not P.intersects(box): continue
        kd = e[0]
        layer = ('asphalt' if '.Strasse_Weg.Strasse' in kd else 'walk' if kd.startswith('befestigt') else
                 None if kd.startswith('Gebaeude') else 'lawn')
        if layer: out.append((layer, P.intersection(box)))
    return out

# ---------------------------------------------------------------- plane geometry
def seg_dist(px, pz, a, b):
    """distance from p to the segment a-b, the foot's share t along it and the signed distance (positive: right of a->b)"""
    dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1e-12; t = max(0.0, min(1.0, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2))
    qx, qz = a[0] + dx * t, a[1] + dz * t; L = math.sqrt(L2)
    return math.hypot(px - qx, pz - qz), t, ((px - a[0]) * -dz + (pz - a[1]) * dx) / L

def right(a, b):
    """the unit normal on the right of the way from a to b (x east, z south: facing south, the right is west)"""
    dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1; return (-dz / L, dx / L)

class Face:
    def __init__(s, d):
        s.__dict__.update(d)
        s.P = [(p[0], p[1]) for p in d['pts']]; s.T = [p[2] for p in d['pts']]; n = len(s.P)
        s.N = [right(s.P[i], s.P[i + 1]) for i in range(n - 1)]                    # each segment's front normal
        s.U = [((s.P[i + 1][0] - s.P[i][0]) / s.L(i), (s.P[i + 1][1] - s.P[i][1]) / s.L(i)) for i in range(n - 1)]
        s.M = []                                                                     # mitre at each point (its projection on each normal is 1)
        for i in range(n):
            if i == 0: s.M.append(s.N[0]); continue
            if i == n - 1: s.M.append(s.N[-1]); continue
            a, b = s.N[i - 1], s.N[i]; d = 1 + a[0] * b[0] + a[1] * b[1]; s.M.append(((a[0] + b[0]) / d, (a[1] + b[1]) / d))
        s.B = [(s.P[i][0] - s.M[i][0] * s.T[i], s.P[i][1] - s.M[i][1] * s.T[i]) for i in range(n)]  # the back line
    def L(s, i): return math.hypot(s.P[i + 1][0] - s.P[i][0], s.P[i + 1][1] - s.P[i][1])
    def body(s):
        return unary_union([Polygon([s.P[i], s.P[i + 1], s.B[i + 1], s.B[i]]).buffer(0) for i in range(len(s.P) - 1)])
    def stations(s, step=0.75):
        """points along the front line: (segment, u along it, x, z, mitre, back point); a point at each corner (shared)"""
        out = []
        for i in range(len(s.P) - 1):
            L = s.L(i); k = max(1, math.ceil(L / step))
            for q in range(0 if i == 0 else 1, k + 1):
                f = q / k; x, z = s.P[i][0] + (s.P[i + 1][0] - s.P[i][0]) * f, s.P[i][1] + (s.P[i + 1][1] - s.P[i][1]) * f
                m = s.M[i] if q == 0 else s.M[i + 1] if q == k else s.N[i]
                bx, bz = s.B[i][0] + (s.B[i + 1][0] - s.B[i][0]) * f, s.B[i][1] + (s.B[i + 1][1] - s.B[i][1]) * f
                out.append(dict(seg=i, u=L * f, x=x, z=z, m=m, bx=bx, bz=bz, corner=q in (0, k)))
        return out

FACE = {d['name']: Face(d) for d in FACES}
for d in LOW:
    d['face'] = Face(dict(name=d['name'], street=False, cap='rail', ivy=(0, 0), stone='a', pts=[(p[0], p[1], d['t']) for p in d['pts']]))

# the street's front: the street faces' front lines and the stair's foot, one line (the street on its right)
SF = [p for p in FACE['north'].P] + FACE['lower'].P[1:4] + [(33.30, -411.15), (29.89, -409.62)] + FACE['south'].P
RAISED = Polygon([(SF[0][0], -505)] + SF + [(SF[-1][0] + 0.404 * 4, SF[-1][1] + 0.915 * 4), (140, -340), (140, -505)]).buffer(0)

def stair_frame():
    S = STAIR; ox, oz = S['o']; u = S['u']; w = (u[1], -u[0])  # w: across, to the east (from the cheek to the lower wall)
    P = lambda s, a: (ox + u[0] * s + w[0] * a, oz + u[1] * s + w[1] * a)
    poly = Polygon([P(0, 0), P(0, S['w']), P(S['flights'][-1][1], S['w']), P(S['flights'][-1][1], 0)])
    local = lambda x, z: ((x - ox) * u[0] + (z - oz) * u[1], (x - ox) * w[0] + (z - oz) * w[1])
    return P, poly, local
SP, STAIR_POLY, SLOCAL = stair_frame()
SMALL_POLY = [Polygon(d['ring']) for d in SMALL]

# every wall line a level's height is read away from: the faces' fronts and backs, the low walls, the stair's sides
WALL_SEGS = []
for f in list(FACE.values()) + [d['face'] for d in LOW]:
    for L in (f.P, f.B): WALL_SEGS += list(zip(L, L[1:]))
WALL_SEGS += [(SP(0, 0), SP(13.78, 0)), (SP(0, STAIR['w']), SP(13.78, STAIR['w']))]
for r in SMALL_POLY: c = list(r.exterior.coords); WALL_SEGS += [(c[k], c[k + 1]) for k in range(len(c) - 1)]

def street(x, z):
    """the street's height in front of the wall: swissALTI3D at least STREET_OUT m out from the street's front (SF)"""
    for _ in range(3):
        best = None
        for a, b in zip(SF, SF[1:]):
            d, t, sd = seg_dist(x, z, a, b)
            if best is None or d < best[0]: best = (d, sd, right(a, b))
        d, sd, n = best
        if sd >= STREET_OUT - 0.01: break
        x, z = x + n[0] * (STREET_OUT - sd), z + n[1] * (STREET_OUT - sd)
    return alt(x, z)

def lid_h(x, z, ref=None):
    """a level's height: swissALTI3D at least PUSH m from every wall line, on the side of each that ref (default: the point) is"""
    rx, rz = ref if ref else (x, z); px, pz = x, z
    for _ in range(10):
        moved = False
        for a, b in WALL_SEGS:
            d, t, sd = seg_dist(px, pz, a, b)
            if d >= PUSH or t <= 0 or t >= 1: continue
            _, _, sr = seg_dist(rx, rz, a, b); sg = 1 if sr >= 0 else -1; n = right(a, b)
            if sg * sd >= PUSH: continue
            k = sg * PUSH - sd; px, pz = px + n[0] * k, pz + n[1] * k; moved = True
        if not moved: break
    return alt_s(px, pz)

# ---------------------------------------------------------------- the stair's heights
FOOT = None; RISE = None; TOP = None
def stair_setup():
    global FOOT, RISE, TOP
    FOOT = street(*SP(-0.4, STAIR['w'] / 2))
    TOP = sum(alt(*SP(16.0 + a, b)) for a in (0, 0.6) for b in (0.8, 1.9, 3.0)) / 6   # the landing beyond the top (flat)
    n = sum(f[2] for f in STAIR['flights']); RISE = (TOP - FOOT) / n
    print('  stair: foot %.2f, landing %.2f, %d risers of %.3f m' % (FOOT, TOP, n, RISE))

def risers():
    out = []
    for s0, s1, n in STAIR['flights']:
        for k in range(n): out.append(s0 + (s1 - s0) * k / (n - 1))
    return out

def stair_y(s):
    """the tread's height at s m up the stair (FOOT before the first riser)"""
    return FOOT + RISE * sum(1 for r in risers() if r <= s + 1e-9)

def stair_ramp(s):
    """the stair's nosing line: up along each flight, level over the landings"""
    R = risers(); pts = [(R[k], FOOT + RISE * (k + 1)) for k in range(len(R))]
    if s <= pts[0][0]: return pts[0][1]
    for (a, ya), (b, yb) in zip(pts, pts[1:]):
        if s <= b: return ya + (yb - ya) * (s - a) / (b - a) if b - a < 0.5 else ya if s < b else yb
    return pts[-1][1]

def ground_at(x, z, smooth=False):
    """what lies on the ground at a point: the stair, a small stair, a level (behind the street's front) or the street"""
    if STAIR_POLY.buffer(0.05).contains(Point(x, z)):
        s, a = SLOCAL(x, z); return stair_ramp(s) if smooth else stair_y(s)
    for d, P in zip(SMALL, SMALL_POLY):
        if P.contains(Point(x, z)): return small_y(d, x, z)
    if RAISED.contains(Point(x, z)): return lid_h(x, z)
    return street(x, z)

SMALL_LV = {}
def small_y(d, x, z):
    lo, hi, s0, s1 = SMALL_LV[d['name']]; s = x * d['up'][0] + z * d['up'][1]
    k = max(0, min(d['n'], int((s - s0) / ((s1 - s0) / d['n']))))
    return lo + (hi - lo) * k / d['n']

def small_setup():
    for d in SMALL:
        up = d['up']; ss = [x * up[0] + z * up[1] for x, z in d['ring']]; s0, s1 = min(ss), max(ss)
        c = Polygon(d['ring']).centroid; m = max(abs((x - c.x) * -up[1] + (z - c.y) * up[0]) for x, z in d['ring'])
        lo = lid_h(c.x + up[0] * (s0 - (c.x * up[0] + c.y * up[1]) - 0.9), c.y + up[1] * (s0 - (c.x * up[0] + c.y * up[1]) - 0.9))
        hi = lid_h(c.x + up[0] * (s1 - (c.x * up[0] + c.y * up[1]) + 0.9), c.y + up[1] * (s1 - (c.x * up[0] + c.y * up[1]) + 0.9))
        if d['name'] == 'landing': lo = TOP
        SMALL_LV[d['name']] = (lo, hi, s0, s1); print('  small stair %s: %.2f -> %.2f' % (d['name'], lo, hi))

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
    def boxp(s, c8, m, top=None):
        """a box from its 8 corners: bottom 4 then top 4, each anticlockwise"""
        ctr = [sum(p[k] for p in c8) / 8 for k in range(3)]
        for q in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            s.face([c8[k] for k in q], top if (top is not None and q == (4, 5, 6, 7)) else m, out=ctr)
    def box(s, x, z, ux, uz, a0, a1, b0, b1, y0, y1, m, top=None):
        """a box in a frame at (x, z): a0..a1 along (ux, uz), b0..b1 across (-uz, ux), y0..y1 up"""
        P = lambda a, b, y: (x + ux * a - uz * b, y, z + uz * a + ux * b)
        s.boxp([P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1)], m, top)
    def bar(s, p0, p1, w, h, m):
        """a bar from p0 to p1 (x, y, z), w wide, h high, its section square to the plan"""
        dx, dz = p1[0] - p0[0], p1[2] - p0[2]; L = math.hypot(dx, dz) or 1; ex, ez = -dz / L * w / 2, dx / L * w / 2
        c = [(p[0] + ex * sx, p[1] + h / 2 * sy, p[2] + ez * sx) for sy in (-1, 1) for p, sx in ((p0, -1), (p1, -1), (p1, 1), (p0, 1))]
        s.boxp(c, m)
    def cyl(s, x, z, r, y0, y1, m, n=8, caps=True):
        ring = [(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for k in range(n):
            a, b = ring[k], ring[(k + 1) % n]; s.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], m, out=(x, (y0 + y1) / 2, z))
        if caps: s.face([(p[0], y1, p[1]) for p in ring], m, want=(0, 1, 0))
    def done(s):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=0.0004); return s.bm

def tris2d(poly):
    """a polygon's (or multipolygon's) triangles, constrained to its edges: [[(u, v) x3]]"""
    out = []
    if poly.is_empty: return out
    for t in shapely.constrained_delaunay_triangles(poly).geoms:
        c = list(t.exterior.coords)[:3]
        if abs((c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0])) > 1e-9: out.append(c)
    return out

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon) and p.area > 1e-6]

# ---------------------------------------------------------------- the walls
BOX, CIRC, PLANTS = [], [], []
GL = None  # the lit room's door and window (a Mesh: lit in the game, whatever the sun does)

def collider_box(x, z, ux, uz, hx, hz, y0, y1):  # hx along (ux, uz), hz across
    BOX.append((x, z, hz, hx, math.atan2(ux, uz), y0, y1))  # the game's addBox: hx across, hz along its yaw

def smooth(vals, k):
    out = []
    for i in range(len(vals)):
        a, b = max(0, i - k), min(len(vals), i + k + 1); out.append(sum(vals[a:b]) / (b - a))
    return out

def levels(f):
    """per station of a wall: the ground in front, the ground behind, the face's foot and its coping's height"""
    S = f.stations()
    for st in S:
        m = st['m']; L = math.hypot(*m); n = (m[0] / L, m[1] / L)
        fx, fz = st['x'] + n[0] * 0.35, st['z'] + n[1] * 0.35; bx, bz = st['bx'] - n[0] * 0.4, st['bz'] - n[1] * 0.4
        st['gf'] = street(st['x'], st['z']) if f.street and not STAIR_POLY.buffer(0.3).contains(Point(fx, fz)) else ground_at(fx, fz)
        st['gfs'] = ground_at(fx, fz, smooth=True) if not f.street or STAIR_POLY.buffer(0.3).contains(Point(fx, fz)) else st['gf']
        st['gb'] = ground_at(bx, bz, smooth=True)
    gb = smooth([st['gb'] for st in S], 2); gfs = smooth([st['gfs'] for st in S], 1)
    for st, b, a in zip(S, gb, gfs):
        hi = max(a, b)
        st['foot'] = min(st['gf'], a) - (0.7 if f.street else 0.45)
        st['top'] = (hi + 0.45 if f.cap == 'garden' else hi + 0.12 if f.cap == 'rail' else hi + 1.0 if f.cap == 'parapet' else
                     max(b + 0.28, a + 0.95 if STAIR_POLY.buffer(0.6).contains(Point(st['x'] + st['m'][0] * 0.5, st['z'] + st['m'][1] * 0.5)) else -1e9))
    tops = smooth([st['top'] for st in S], 2 if f.cap != 'parapet' else 1)
    for st, t in zip(S, tops): st['top'] = t
    return S

def openings(f, i, S):
    """the openings and the areas the stones keep off on segment i of wall f, in (u, v): (holes, keep-offs)"""
    holes, keep = [], []
    seg = [st for st in S if st['seg'] == i]; gat = lambda u: min(seg, key=lambda st: abs(st['u'] - u))['gf']
    if ARCH['face'] == f.name and ARCH['seg'] == i:
        u, g, r, h = ARCH['u'], gat(ARCH['u']), ARCH['half'], ARCH['spring']
        holes.append(Polygon([(u - r, g - 1)] + [(u - r * math.cos(math.pi * k / 16), g + h + r * math.sin(math.pi * k / 16)) for k in range(17)] + [(u + r, g - 1)]))
        keep.append(Point(u, g + h).buffer(r + 0.5).union(Polygon([(u - r - 0.5, g - 1), (u + r + 0.5, g - 1), (u + r + 0.5, g + h), (u - r - 0.5, g + h)])))
    for d in DOORS:
        if d['face'] == f.name and d['seg'] == i:
            g = gat(d['u']); keep.append(Polygon([(d['u'] - d['w'] / 2 - 0.2, g - 1), (d['u'] + d['w'] / 2 + 0.2, g - 1), (d['u'] + d['w'] / 2 + 0.2, g + d['h'] + 0.22), (d['u'] - d['w'] / 2 - 0.2, g + d['h'] + 0.22)]))
    if POSTERS['face'] == f.name and POSTERS['seg'] == i:
        for u in POSTERS['us']:
            g = gat(u); keep.append(Polygon([(u - POSTERS['w'] / 2 - 0.05, g + POSTERS['v0'] - 0.05), (u + POSTERS['w'] / 2 + 0.05, g + POSTERS['v0'] - 0.05), (u + POSTERS['w'] / 2 + 0.05, g + POSTERS['v1'] + 0.05), (u - POSTERS['w'] / 2 - 0.05, g + POSTERS['v1'] + 0.05)]))
    return holes, keep

def wall(M, Md, f, S, rnd):
    """a wall: its front face (mortar) with stones on it, its back over the level behind, its ends, the coping; colliders"""
    nseg = len(f.P) - 1
    for i in range(nseg):
        seg = [st for st in S if st['seg'] == i or (st['corner'] and st['seg'] == i - 1 and st is S[S.index(st)] and False)]
        # the segment's stations, both corners included
        idx = [k for k, st in enumerate(S) if st['seg'] == i]
        if i > 0: idx = [idx[0] - 1] + idx
        seg = [S[k] for k in idx]
        if i > 0: seg[0] = dict(seg[0], u=0.0)
        a = f.P[i]; ux, uz = f.U[i]; n = f.N[i]; L = f.L(i)
        W = lambda u, v, o=0.0: (a[0] + ux * u + n[0] * o, v, a[1] + uz * u + n[1] * o)
        outline = Polygon([(st['u'], st['foot']) for st in seg] + [(st['u'], st['top']) for st in seg[::-1]]).buffer(0)
        holes, keep = openings(f, i, S)
        face = outline.difference(unary_union(holes)) if holes else outline
        for t in tris2d(face): M.face([W(u, v) for u, v in t], MORTAR, want=(n[0], 0, n[1]))
        stones(Md, f, i, face.difference(unary_union(keep)) if keep else face, W, n, rnd, seg)
        # its back, from under the level behind to the coping
        b0, b1 = f.B[i], f.B[i + 1]; Lb = math.hypot(b1[0] - b0[0], b1[1] - b0[1])
        for p, q in zip(seg, seg[1:]):
            fa, fb = p['u'] / L, q['u'] / L
            pa = (b0[0] + (b1[0] - b0[0]) * fa, b0[1] + (b1[1] - b0[1]) * fa); pb = (b0[0] + (b1[0] - b0[0]) * fb, b0[1] + (b1[1] - b0[1]) * fb)
            ya, yb = min(p['gb'], p['top']) - 0.5, min(q['gb'], q['top']) - 0.5
            M.face([(pa[0], ya, pa[1]), (pb[0], yb, pb[1]), (pb[0], q['top'], pb[1]), (pa[0], p['top'], pa[1])], BACK, want=(-n[0], 0, -n[1]))
        # colliders: boxes along it, a metre and a half at most, none across the arch
        k = max(1, math.ceil(L / 1.5))
        for q in range(k):
            u0, u1 = L * q / k, L * (q + 1) / k; um = (u0 + u1) / 2
            if any(h.intersects(LineString([(u0, -100), (u1, 100)])) and h.bounds[0] < um < h.bounds[2] for h in holes): continue
            st = min(seg, key=lambda s: abs(s['u'] - um)); t = (f.T[i] + f.T[i + 1]) / 2
            cx, cz = a[0] + ux * um - n[0] * t / 2, a[1] + uz * um - n[1] * t / 2
            collider_box(cx, cz, ux, uz, (u1 - u0) / 2 + 0.05, t / 2 + 0.05, st['foot'] - 1, st['top'] + 1.2)
    coping(M, f, S)
    for st, sg in ((S[0], -1), (S[-1], 1)):  # the ends
        M.face([(st['x'], st['foot'], st['z']), (st['bx'], st['foot'], st['bz']), (st['bx'], st['top'], st['bz']), (st['x'], st['top'], st['z'])], BACK,
               want=(f.U[0 if sg < 0 else -1][0] * sg, 0, f.U[0 if sg < 0 else -1][1] * sg))

def coping(M, f, S):
    """a coping along the wall's top: 0.12 m thick, 5 cm over each face; sloped (higher at the back) on a parapet"""
    o, th = 0.05, 0.12; back_up = 0.06 if f.cap == 'parapet' else 0.0
    def corners(st):
        m = st['m']; fx, fz = st['x'] + m[0] * o, st['z'] + m[1] * o; bx, bz = st['bx'] - m[0] * o, st['bz'] - m[1] * o
        return (fx, fz), (bx, bz)
    for p, q in zip(S, S[1:]):
        (fa, ba), (fb, bb) = corners(p), corners(q); ya, yb = p['top'], q['top']
        c8 = [(fa[0], ya, fa[1]), (fb[0], yb, fb[1]), (bb[0], yb, bb[1]), (ba[0], ya, ba[1]),
              (fa[0], ya + th, fa[1]), (fb[0], yb + th, fb[1]), (bb[0], yb + th + back_up, bb[1]), (ba[0], ya + th + back_up, ba[1])]
        M.boxp(c8, COPE)

def stones(M, f, i, area, W, n, rnd, seg):
    """the stones on a face: ashlar in level courses (continuous along the wall), or rubble; each a flat slab 3.5 cm proud of the mortar (7 for quoins)"""
    if area.is_empty: return
    kind = f.stone[i] if i < len(f.stone) else f.stone[-1]
    u0, v0, u1, v1 = area.bounds; rubble = kind == 'r'
    J = 0.03 if not rubble else 0.045
    # quoins: the corner pier between the rubble and the ashlar (north wall, its point 1)
    quoin = f.name == 'north' and i in (0, 1)
    v = math.floor(v0 / 0.5) * 0.5 if not rubble else v0 - 0.1; course = int(round(v / 0.5))
    while v < v1:
        h = (0.46 + 0.12 * ((course * 7919) % 5) / 4) if not rubble else rnd.uniform(0.26, 0.42)
        u = u0 - (rnd.uniform(0, 1.2) if not rubble else rnd.uniform(0, 0.6))
        first = True
        while u < u1:
            if quoin and ((i == 0 and u + 1.2 > u1) or (i == 1 and first)):
                long_ = (course % 2 == 0) == (i == 0); w = 0.95 if long_ else 0.5
                if i == 0: w = u1 - u if u1 - u < 1.25 else w
                tone = COPE; proud = 0.07
            else:
                w = rnd.uniform(0.75, 1.55) if not rubble else rnd.uniform(0.35, 0.75)
                tone = rnd.choice(ASHLAR if not rubble else RUBBLE); proud = 0.035
                if i == 0 and quoin and u + w > u1 - 1.0: w = max(0.3, u1 - 1.0 - u)
            first = False
            rect = Polygon([(u + J, v + J), (u + w - J, v + J), (u + w - J, v + h - J), (u + J, v + h - J)])
            if rubble:  # a rough stone: its corners moved a little
                c = list(rect.exterior.coords)[:4]; rect = Polygon([(x + rnd.uniform(-0.04, 0.04), y + rnd.uniform(-0.035, 0.035)) for x, y in c])
            piece = rect.intersection(area)
            for pg in polys(piece):
                if pg.area < 0.01: continue
                # darker near the foot (splash, damp)
                st = min(seg, key=lambda s: abs(s['u'] - pg.centroid.x)); low = pg.centroid.y - st['gf'] < 0.7
                col = tone if not low or tone == COPE else (9 if rubble else 5)
                ring = list(pg.exterior.coords)[:-1]
                if pg.is_valid and len(ring) <= 8 and pg.convex_hull.area - pg.area < 1e-4: M.face([W(p[0], p[1], proud) for p in ring], col, want=(n[0], 0, n[1]))
                else:
                    for t in tris2d(pg): M.face([W(p[0], p[1], proud) for p in t], col, want=(n[0], 0, n[1]))
            u += w
        v += h; course += 1

def railing(M, pts, ys, post=1.6, h=1.05):
    """a steel railing along pts (x, z) whose foot is at ys: posts, a top rail, a middle rail"""
    L = [0.0]
    for a, b in zip(pts, pts[1:]): L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    if L[-1] < 0.3: return
    at = lambda s: next(((a[0] + (b[0] - a[0]) * (s - la) / ((lb - la) or 1), ya + (yb - ya) * (s - la) / ((lb - la) or 1), a[1] + (b[1] - a[1]) * (s - la) / ((lb - la) or 1))
                         for a, b, la, lb, ya, yb in zip(pts, pts[1:], L, L[1:], ys, ys[1:]) if s <= lb + 1e-9), (pts[-1][0], ys[-1], pts[-1][1]))
    k = max(1, math.ceil(L[-1] / post))
    for q in range(k + 1):
        x, y, z = at(L[-1] * q / k); M.box(x, z, 1, 0, -0.025, 0.025, -0.025, 0.025, y, y + h, STEEL)
    for a, b, ya, yb in zip(pts, pts[1:], ys, ys[1:]):
        for hh, w in ((h, 0.05), (h * 0.5, 0.03)):
            M.bar((a[0], ya + hh, a[1]), (b[0], yb + hh, b[1]), w, w, STEEL)

def ivy(M, f, S, rnd):
    """ivy hanging over the coping and down the face, ragged at its foot; none over the doors, posters and arch"""
    cover, hang = f.ivy
    if cover <= 0: return
    ph = [rnd.uniform(0, 6.3) for _ in range(6)]
    def amount(s):  # 0..1, smooth along the wall
        return 0.5 + 0.25 * math.sin(s / 7.3 + ph[0]) + 0.17 * math.sin(s / 2.9 + ph[1]) + 0.08 * math.sin(s / 1.3 + ph[2])
    # the length along the whole front line
    acc = [0.0]
    for p, q in zip(S, S[1:]): acc.append(acc[-1] + math.hypot(q['x'] - p['x'], q['z'] - p['z']))
    cols = []
    total = acc[-1]; step = 0.45; s = 0.0
    while s <= total:
        k = max(0, min(len(S) - 2, next((j for j in range(len(S) - 1) if acc[j + 1] >= s), len(S) - 2))); p, q = S[k], S[k + 1]
        t = (s - acc[k]) / ((acc[k + 1] - acc[k]) or 1); x, z = p['x'] + (q['x'] - p['x']) * t, p['z'] + (q['z'] - p['z']) * t
        top = p['top'] + (q['top'] - p['top']) * t; foot = p['gf'] + (q['gf'] - p['gf']) * t
        n = f.N[q['seg']]; a = amount(s)
        L = 0.0 if a < 1 - cover else hang * min(1.0, (a - (1 - cover)) / max(0.15, cover * 0.7)) * rnd.uniform(0.6, 1.0)
        # keep off the openings: limit the hang to above them
        seg, u = q['seg'], p['u'] + (q['u'] - p['u']) * t if p['seg'] == q['seg'] else q['u'] * t
        for d in DOORS + ([dict(face=ARCH['face'], seg=ARCH['seg'], u=ARCH['u'], w=2 * ARCH['half'] + 1.0, h=ARCH['spring'] + ARCH['half'] + 0.6)]):
            if d['face'] == f.name and d['seg'] == seg and abs(u - d['u']) < d['w'] / 2 + 0.6: L = min(L, max(0, top - (foot + d['h'] + 0.4)))
        if POSTERS['face'] == f.name and POSTERS['seg'] == seg and any(abs(u - pu) < POSTERS['w'] / 2 + 0.4 for pu in POSTERS['us']):
            L = min(L, max(0, top - (foot + POSTERS['v1'] + 0.35)))
        L = min(L, max(0.0, top - foot - 0.6))
        cols.append((x, z, top, L, n))
        s += step
    for c0, c1 in zip(cols, cols[1:]):
        if c0[3] < 0.15 or c1[3] < 0.15: continue
        rows = max(1, int(min(c0[3], c1[3]) / 0.5))
        def P(c, r, side):
            x, z, top, L, n = c
            if r == -1: return (x - n[0] * 0.3, top + 0.17 + 0.04 * side, z - n[1] * 0.3)  # over the coping
            y = top + 0.16 - (L + 0.1) * r / rows
            o = 0.07 + 0.09 * abs(math.sin(x * 3.1 + y * 2.3 + z * 1.7))
            return (x + n[0] * o, y, z + n[1] * o)
        for r in range(-1, rows):
            a, b, c, d = P(c0, r, 0), P(c1, r, 1), P(c1, r + 1, 1), P(c0, r + 1, 0)
            nn = c0[4]; col = rnd.choice(IVY)
            M.face([a, b, c], col, want=(nn[0], 0.6, nn[1])); M.face([a, c, d], col, want=(nn[0], 0.6, nn[1]))
        # a ragged foot: a point hanging a little lower between the columns
        x0, y0, z0 = P(c0, rows, 0); x1, y1, z1 = P(c1, rows, 1)
        drop = rnd.uniform(0.2, 0.6); mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        M.face([(x0, y0, z0), (x1, y1, z1), (mx, min(y0, y1) - drop, mz)], rnd.choice(IVY), want=(c0[4][0], 0, c0[4][1]))

# ---------------------------------------------------------------- the stair, the landing's walls, the arch, doors, posters
def stair(M):
    S = STAIR; u = S['u']; ox, oz = S['o']; R = risers()
    # the frame for Mesh.box: along u, across (-uz, ux) (west): b from -w to 0 is the stair's width (the cheek is at b = 0)
    bx = lambda s0, s1, y0, y1, top=TREAD, m=RISER: M.box(ox, oz, u[0], u[1], s0, s1, -S['w'], 0.0, y0, y1, m, top)
    for k, r in enumerate(R):
        nxt = R[k + 1] if k + 1 < len(R) and R[k + 1] - r < 0.5 else (next((f[0] for f in S['flights'] if f[0] > r + 1e-6), None) or S['flights'][-1][1] + 0.6)
        y = FOOT + RISE * (k + 1)
        bx(r, min(nxt, S['flights'][-1][1] + 0.6) if k + 1 == len(R) else nxt, y - 0.45, y)
    # the handrail on the lower wall's face, 0.9 over the nosings, on brackets
    pts, ys = [], []
    for s in [0.2] + [x for f in S['flights'] for x in (f[0] + 0.05, f[1] - 0.05)] + [S['flights'][-1][1] - 0.1]:
        pts.append(SP(s, S['w'] - 0.09)); ys.append(stair_ramp(s) + 0.9)
    for a, b, ya, yb in zip(pts, pts[1:], ys, ys[1:]): M.bar((a[0], ya, a[1]), (b[0], yb, b[1]), 0.05, 0.05, STEEL)
    for k in range(0, len(pts), 2):
        x, z = pts[k]; e = SP(0, S['w'])
        M.bar((x, ys[k] - 0.02, z), (x + (u[1]) * 0.09, ys[k] - 0.02, z - u[0] * 0.09), 0.025, 0.025, STEEL)
    # bollards at its foot, and a collider over it (no car up the stair)
    for a in (0.6, S['w'] / 2, S['w'] - 0.6):
        x, z = SP(-0.5, a); M.cyl(x, z, 0.1, FOOT - 0.3, FOOT + 0.85, BOLL, n=8); CIRC.append((x, z, 0.12, FOOT - 1, FOOT + 1))
    x, z = SP(7.0, S['w'] / 2); collider_box(x, z, u[0], u[1], 7.0, S['w'] / 2, FOOT - 1, TOP + 1.5)

def small_stairs(M):
    for d, P in zip(SMALL, SMALL_POLY):
        lo, hi, s0, s1 = SMALL_LV[d['name']]; up = d['up']; c = P.centroid; sc = c.x * up[0] + c.y * up[1]
        acr = (-up[1], up[0]); half = max(abs((x - c.x) * acr[0] + (z - c.y) * acr[1]) for x, z in d['ring'])
        for k in range(d['n']):
            a, b = s0 + (s1 - s0) * k / d['n'], s0 + (s1 - s0) * (k + 1) / d['n'] if k + 1 < d['n'] else s1 + 0.3
            y = lo + (hi - lo) * (k + 1) / d['n']
            M.box(c.x, c.y, up[0], up[1], a - sc, b - sc, -half, half, min(lo, y) - 0.5, y, RISER, TREAD)

def low_walls(M, Md, rnd):
    for d in LOW:
        f = d['face']; S = f.stations(0.6)
        for st in S:
            m = st['m']; L = math.hypot(*m); n = (m[0] / L, m[1] / L)
            st['gf'] = ground_at(st['x'] + n[0] * 0.4, st['z'] + n[1] * 0.4); st['gb'] = ground_at(st['bx'] - n[0] * 0.4, st['bz'] - n[1] * 0.4)
        gb = smooth([st['gb'] for st in S], 2); gf = smooth([st['gf'] for st in S], 2)
        for st, b, a in zip(S, gb, gf): st['gb'], st['gf'] = b, a; st['foot'] = min(a, b) - 0.45; st['top'] = max(a, b) + 0.15
        wall(M, Md, f, S, rnd)
        railing(M, [((st['x'] + st['bx']) / 2, (st['z'] + st['bz']) / 2) for st in S], [st['top'] + 0.12 for st in S])

def arch(M, f, S):
    """the arched opening: voussoirs round it, a room behind it (jambs, a barrel vault, a floor) lit warm, a glazed door at its back"""
    i = ARCH['seg']; a = f.P[i]; ux, uz = f.U[i]; n = f.N[i]; u0 = ARCH['u']; r = ARCH['half']; D = ARCH['deep']
    g = min([st for st in S if st['seg'] == i], key=lambda st: abs(st['u'] - u0))['gf']; ys = g + ARCH['spring']
    W = lambda u, v, o=0.0: (a[0] + ux * u + n[0] * o, v, a[1] + uz * u + n[1] * o)
    K = 11
    for k in range(K):  # the voussoirs: a ring of wedges, the keystone proud and taller
        t0, t1 = math.pi * k / K + 0.01, math.pi * (k + 1) / K - 0.01; key = k == K // 2
        r1 = r + (0.62 if key else 0.48); o = 0.09 if key else 0.05
        q = [(u0 - math.cos(t) * rr, ys + math.sin(t) * rr) for t, rr in ((t0, r), (t1, r), (t1, r1), (t0, r1))]
        M.face([W(p[0], p[1], o) for p in q], COPE, want=(n[0], 0, n[1]))
        for (p, q2) in ((q[2], q[3]), (q[1], q[2]), (q[3], q[0])):  # the wedge's outer edges
            M.face([W(p[0], p[1], 0), W(q2[0], q2[1], 0), W(q2[0], q2[1], o), W(p[0], p[1], o)], COPE, out=W(u0, ys, -1))
    for sd in (-1, 1):  # imposts and the jambs' faces
        M.box(*W(u0 + sd * (r + 0.25), 0)[::2], ux, uz, -0.27, 0.27, -0.06, 0.02, ys - 0.22, ys, COPE)
    # the room: jambs, the vault (inside faces), the floor, the back wall with a glazed door lit from within
    P3 = lambda u, v, d: W(u, v, -d)
    for sd in (-1, 1):
        uu = u0 + sd * r
        M.face([P3(uu, g - 0.3, 0), P3(uu, g - 0.3, D), P3(uu, ys, D), P3(uu, ys, 0)], ROOMW, want=(-sd * ux, 0, -sd * uz))
    m = 12
    for k in range(m):
        t0, t1 = math.pi * k / m, math.pi * (k + 1) / m
        pa, pb = (u0 - math.cos(t0) * r, ys + math.sin(t0) * r), (u0 - math.cos(t1) * r, ys + math.sin(t1) * r)
        M.face([P3(pa[0], pa[1], 0), P3(pb[0], pb[1], 0), P3(pb[0], pb[1], D), P3(pa[0], pa[1], D)], ROOMW, out=P3(u0, ys + r + 1, D / 2))
    M.face([P3(u0 - r, g + 0.04, 0), P3(u0 + r, g + 0.04, 0), P3(u0 + r, g + 0.04, D), P3(u0 - r, g + 0.04, D)], ROOMF, want=(0, 1, 0))
    back = [P3(u0 - r * math.cos(math.pi * k / m), ys + r * math.sin(math.pi * k / m), D) for k in range(m + 1)]
    M.face([P3(u0 + r, g - 0.3, D), P3(u0 - r, g - 0.3, D)] + back, ROOMW, want=(n[0], 0, n[1]))
    # the glazed door and the windows beside it: warm light, in dark frames
    GL.face([P3(u0 - 0.6, g + 0.05, D - 0.02), P3(u0 + 0.6, g + 0.05, D - 0.02), P3(u0 + 0.6, g + 2.3, D - 0.02), P3(u0 - 0.6, g + 2.3, D - 0.02)], LIT, want=(n[0], 0, n[1]))
    for uu in (u0 - 0.62, u0 + 0.58, u0 - 0.02): M.box(*P3(uu, 0, D - 0.04)[::2], ux, uz, 0, 0.04, -0.05, 0.0, g, g + 2.32, FRAME)
    M.box(*P3(u0 - 0.62, 0, D - 0.04)[::2], ux, uz, 0, 1.24, -0.05, 0.0, g + 2.28, g + 2.34, FRAME)
    GL.face([P3(u0 - 0.9, ys + 0.1, D - 0.02), P3(u0 + 0.9, ys + 0.1, D - 0.02), P3(u0 + 0.9 * math.cos(0.5), ys + 0.95, D - 0.02), P3(u0 - 0.9 * math.cos(0.5), ys + 0.95, D - 0.02)], LIT, want=(n[0], 0, n[1]))
    # colliders: the jambs and the back
    for sd in (-1, 1):
        x, _, z = P3(u0 + sd * (r + 0.15), 0, D / 2); collider_box(x, z, -n[0], -n[1], D / 2 + 0.3, 0.15, g - 1, ys + r + 1)
    x, _, z = P3(u0, 0, D + 0.15); collider_box(x, z, ux, uz, r + 0.3, 0.15, g - 1, ys + r + 1)

def doors(M, f, S):
    for d in DOORS:
        if d['face'] != f.name: continue
        i = d['seg']; a = f.P[i]; ux, uz = f.U[i]; n = f.N[i]
        g = min([st for st in S if st['seg'] == i], key=lambda st: abs(st['u'] - d['u']))['gf']
        W = lambda u, v, o=0.0: (a[0] + ux * u + n[0] * o, v, a[1] + uz * u + n[1] * o)
        u0, u1, y1 = d['u'] - d['w'] / 2, d['u'] + d['w'] / 2, g + d['h']
        M.face([W(u0, g - 0.2, 0.01), W(u1, g - 0.2, 0.01), W(u1, y1, 0.01), W(u0, y1, 0.01)], DOOR, want=(n[0], 0, n[1]))
        for k in range(1, 5):  # planks
            uu = u0 + d['w'] * k / 5; M.face([W(uu - 0.012, g + 0.05, 0.02), W(uu + 0.012, g + 0.05, 0.02), W(uu + 0.012, y1 - 0.05, 0.02), W(uu - 0.012, y1 - 0.05, 0.02)], PLANK, want=(n[0], 0, n[1]))
        for uu, w in ((u0 - 0.1, 0.2), (u1 + 0.1, 0.2)):  # the stone surround and the lintel
            M.box(*W(uu, 0)[::2], ux, uz, -w / 2, w / 2, -0.07, 0.03, g - 0.2, y1 + 0.2, COPE)
        M.box(*W(d['u'], 0)[::2], ux, uz, -d['w'] / 2 - 0.2, d['w'] / 2 + 0.2, -0.09, 0.03, y1, y1 + 0.24, COPE)

def posters(M, f, S):
    P = POSTERS
    if P['face'] != f.name: return
    i = P['seg']; a = f.P[i]; ux, uz = f.U[i]; n = f.N[i]
    W = lambda u, v, o=0.0: (a[0] + ux * u + n[0] * o, v, a[1] + uz * u + n[1] * o)
    for k, u in enumerate(P['us']):
        g = min([st for st in S if st['seg'] == i], key=lambda st: abs(st['u'] - u))['gf']; v0, v1 = g + P['v0'], g + P['v1']; w = P['w'] / 2
        M.box(*W(u, 0)[::2], ux, uz, -w - 0.05, w + 0.05, -0.08, 0.0, v0 - 0.05, v1 + 0.05, PFRAME)
        M.face([W(u - w, v0, 0.085), W(u + w, v0, 0.085), W(u + w, v1, 0.085), W(u - w, v1, 0.085)], PBLUE, want=(n[0], 0, n[1]))
        # plain panels: a light band, a light-blue block (no lettering, no logos)
        M.face([W(u - w + 0.12, v0 + 0.1, 0.09), W(u + w - 0.12, v0 + 0.1, 0.09), W(u + w - 0.12, v0 + 0.32, 0.09), W(u - w + 0.12, v0 + 0.32, 0.09)], PLIGHT, want=(n[0], 0, n[1]))
        bu = u - w + 0.3 + (k % 2) * (w - 0.3)
        M.face([W(bu, v0 + 0.45, 0.09), W(bu + w * 0.8, v0 + 0.45, 0.09), W(bu + w * 0.8, v1 - 0.15, 0.09), W(bu, v1 - 0.15, 0.09)], PLBLUE, want=(n[0], 0, n[1]))
        for leg in (-w + 0.3, w - 0.3): M.box(*W(u + leg, 0)[::2], ux, uz, -0.03, 0.03, -0.06, 0.0, g - 0.2, v0, PFRAME)

def planter(M, rnd):
    P = PLANTER; L = P['line']; f = FACE['north']
    for a, b in zip(L, L[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]; Ls = math.hypot(dx, dz); ux, uz = dx / Ls, dz / Ls
        ga, gb = street(*a), street(*b); ex, ez = -uz * P['t'] / 2, ux * P['t'] / 2
        M.boxp([(a[0] - ex, ga - 0.4, a[1] - ez), (b[0] - ex, gb - 0.4, b[1] - ez), (b[0] + ex, gb - 0.4, b[1] + ez), (a[0] + ex, ga - 0.4, a[1] + ez),
                (a[0] - ex, ga + P['h'], a[1] - ez), (b[0] - ex, gb + P['h'], b[1] - ez), (b[0] + ex, gb + P['h'], b[1] + ez), (a[0] + ex, ga + P['h'], a[1] + ez)], COPE)
        collider_box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ux, uz, Ls / 2, P['t'] / 2 + 0.05, min(ga, gb) - 1, max(ga, gb) + P['h'] + 0.5)
    # the bed: between the planter's wall and the tall wall's face
    bed = Polygon(L + [(15.50, -434.60), (15.74, -437.29), (15.54, -438.96), (14.86, -440.49)] + [(5.38 + (14.86 - 5.38) * t, -454.57 + (-440.49 + 454.57) * t) for t in (0.28,)]).buffer(0)
    for t in tris2d(bed):
        M.face([(p[0], street(p[0], p[1]) + P['h'] - 0.08, p[1]) for p in t], BED, want=(0, 1, 0))
    c = bed.representative_point()
    for k in range(60):
        x, z = rnd.uniform(*bed.bounds[0::2]), rnd.uniform(*bed.bounds[1::2])
        if bed.buffer(-0.25).contains(Point(x, z)) and all(math.hypot(x - p[0], z - p[2]) > 0.75 for p in PLANTS if p[3] == 1):
            PLANTS.append((x, street(x, z) + P['h'] - 0.08, z, 1, rnd.uniform(0.7, 1.0)))

# ---------------------------------------------------------------- the grid: what is lowered, the lids
def grid_work(D, faces):
    g = D['g']; cs, x0, z0, nx, nz = D['cs'], D['x0'], D['z0'], D['nx'], D['nz']
    lines = []
    for f in faces: lines += [LineString(f.P), LineString(f.B)]
    for d in LOW: lines.append(LineString(d['pts']))
    lines += [LineString([SP(0, 0), SP(14.3, 0)]), LineString([SP(0, STAIR['w']), SP(14.3, STAIR['w'])])]
    N0, d0 = FACE['north'].P[0], (0.0, 1.0); S1 = FACE['south'].P[-1]; d1 = FACE['south'].U[-1]
    clip = Polygon([(-50, N0[1]), (150, N0[1]), (150, 200), (-50, 200)]).intersection(
        Polygon([(S1[0] - d1[1] * 200, S1[1] + d1[0] * 200), (S1[0] + d1[1] * 200, S1[1] - d1[0] * 200),
                 (S1[0] + d1[1] * 200 - d1[0] * 300, S1[1] - d1[0] * 200 - d1[1] * 300), (S1[0] - d1[1] * 200 - d1[0] * 300, S1[1] + d1[0] * 200 - d1[1] * 300)]))
    band = Polygon([(BAND[0], BAND[1]), (BAND[2], BAND[1]), (BAND[2], BAND[3]), (BAND[0], BAND[3])])
    zp = unary_union([l.buffer(REACH) for l in lines]).union(Polygon(FACE['south'].B[1:] + FACE['upper'].P[::-1][:3]).buffer(0)).intersection(clip).difference(band)
    bx0, bz0, bx1, bz1 = zp.bounds
    i0, i1 = int((bx0 - x0) // cs) - 1, int((bx1 - x0) // cs) + 2; j0, j1 = int((bz0 - z0) // cs) - 1, int((bz1 - z0) // cs) + 2
    P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    tris = {}  # (i, j, 0: ABC | 1: ACD) -> corners (grid ids)
    prep = shapely.prepared.prep(zp)
    for j in range(j0, j1):
        for i in range(i0, i1):
            A, Bc, C, Dd = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
            for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                if prep.intersects(Polygon([P(*p) for p in q])): tris[(i, j, k)] = q
    adj = {}
    for key, q in tris.items():
        for p in q: adj[p] = adj.get(p, 0) + 1
    low = {p for p, n in adj.items() if n == 6}
    for p in low: assert g[p[1] * nx + p[0]] == g[p[1] * nx + p[0]], 'a lowered point off the terrain model'
    print('  grid: %d triangles changed, %d points lowered, %d kept on the edge' % (len(tris), len(low), len(adj) - len(low)))
    newh = {}
    for p in low:
        x, z = P(*p); newh[p] = min(g[p[1] * nx + p[0]], street(x, z) - 0.05)
    return tris, low, newh, zp

def lids(D, tris, low, newh, bodies, cover):
    """the levels' triangles: the changed grid's triangles behind the street's front, less the walls, the stairs; each corner on
    its level (lid_h), where it is a grid point kept on the edge the terrain's own; split by the survey's ground cover"""
    g = D['g']; cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    holes = unary_union([bodies, STAIR_POLY] + SMALL_POLY)
    ledge = Polygon(FACE['lower'].B[1:] + [LOW[0]['pts'][1], LOW[0]['pts'][0]] + FACE['upper'].P[::-1]).buffer(0).difference(bodies)
    strip = Polygon([(48.0, -380.4), (51.6, -380.0), (51.2, -367.5), (52.4, -366.7), (50.5, -366.9)]).buffer(0)  # the green strip (002132) by 400000
    order = [('plant', ledge.union(strip))] + [(k, unary_union([p for kk, p in cover if kk == k])) for k in ('asphalt', 'walk', 'lawn')]
    out = {k: [] for k in ('plant', 'asphalt', 'walk', 'lawn')}; cut = []
    for key, q in tris.items():
        T = Polygon([P(*p) for p in q])
        part = T.intersection(RAISED)
        if part.is_empty or part.area < 1e-6: continue
        for t in tris2d(part): cut.append(t)
        part = part.difference(holes)
        if part.is_empty or part.area < 1e-5: continue
        corners = [(P(*p), p) for p in q]
        def height(x, z, ref):
            for (cx, cz), p in corners:
                if abs(cx - x) < 1e-6 and abs(cz - z) < 1e-6:
                    return g[p[1] * nx + p[0]] if p not in low else lid_h(x, z, ref)
            for (a, pa), (b, pb) in ((corners[0], corners[1]), (corners[1], corners[2]), (corners[2], corners[0])):
                if pa in low or pb in low: continue
                d, t, sd = seg_dist(x, z, a, b)
                if d < 1e-5: return g[pa[1] * nx + pa[0]] + (g[pb[1] * nx + pb[0]] - g[pa[1] * nx + pa[0]]) * t
            return lid_h(x, z, ref)
        rest = part
        for k, region in order:
            sub = rest.intersection(region) if k != 'lawn' else rest
            rest = rest.difference(region) if k != 'lawn' else GeometryCollection()
            for pg in polys(sub):
                for t in tris2d(pg):
                    c = (sum(p[0] for p in t) / 3, sum(p[1] for p in t) / 3)
                    out[k].append([(p[0], height(p[0], p[1], c), p[1]) for p in t])
            if rest.is_empty: break
    print('  lids:', ', '.join('%s %d' % (k, len(v)) for k, v in out.items()), '; cut', len(cut))
    return out, cut

FRONT = 24.0  # the survey's road surface is laid this far out in front of the wall's street face (OpenStreetMap maps only the carriageway; under it)
def street_front(D, g2, cover, bodies):
    """the street in front of the wall: the survey's Strasse (as 'ctr', under every other layer: zh2Central's) and Trottoir
    ('walk') within FRONT m of the street's front, laid on the terrain as the game has it (each piece within one triangle of the
    grid, its corners at terrainAt's heights)"""
    at = terrain(D, g2); cs, x0, z0 = D['cs'], D['x0'], D['z0']
    strip = LineString(SF).buffer(FRONT, cap_style=2).difference(RAISED).difference(bodies.buffer(0.02)).difference(
        Polygon([(9.59, -448.54), (7.95, -447.87), (15.30, -435.02), (15.50, -434.60), (14.86, -440.49), (5.38, -454.57)]).buffer(0.3))
    strip = strip.intersection(Polygon([(-50, FACE['north'].P[0][1]), (150, FACE['north'].P[0][1]), (150, -340), (-50, -340)]))
    want = {'ctr': unary_union([p for k, p in cover if k == 'asphalt']), 'walk': unary_union([p for k, p in cover if k == 'walk'])}
    out = {'ctr': [], 'walk': []}
    for k, region in want.items():
        part = strip.intersection(region)
        bx0, bz0, bx1, bz1 = part.bounds
        for j in range(int((bz0 - z0) // cs), int((bz1 - z0) // cs) + 1):
            for i in range(int((bx0 - x0) // cs), int((bx1 - x0) // cs) + 1):
                Ax, Az = x0 + i * cs, z0 + j * cs
                for q in (((Ax, Az), (Ax + cs, Az), (Ax + cs, Az + cs)), ((Ax, Az), (Ax + cs, Az + cs), (Ax, Az + cs))):
                    for pg in polys(Polygon(q).intersection(part)):
                        for t in tris2d(pg):
                            c = (sum(p[0] for p in t) / 3, sum(p[1] for p in t) / 3)
                            out[k].append([(p[0], at(p[0] + (c[0] - p[0]) * 1e-4, p[1] + (c[1] - p[1]) * 1e-4), p[1]) for p in t])
    print('  in front:', ', '.join('%s %d' % (k, len(v)) for k, v in out.items()))
    return out

def plants_on_levels(rnd, bodies):
    """shrubs and tufts on the ledge and the green strip, bushes along the north wall's garden behind its coping"""
    ledge = Polygon(FACE['lower'].B[1:] + [LOW[0]['pts'][1], LOW[0]['pts'][0]] + FACE['upper'].P[::-1]).buffer(0).difference(bodies.buffer(0.3))
    x0, z0, x1, z1 = ledge.bounds
    for k in range(900):
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if not ledge.contains(Point(x, z)): continue
        kind = 1 if rnd.random() < 0.55 else 0
        if any(math.hypot(x - p[0], z - p[2]) < (0.8 if kind else 0.45) for p in PLANTS): continue
        PLANTS.append((x, lid_h(x, z), z, kind, rnd.uniform(0.7, 1.15)))
    f = FACE['north']
    for i in range(len(f.P) - 1):
        L = f.L(i); s = rnd.uniform(0.5, 2.0)
        while s < L - 0.5:
            u = s / L; bx, bz = f.B[i][0] + (f.B[i + 1][0] - f.B[i][0]) * u, f.B[i][1] + (f.B[i + 1][1] - f.B[i][1]) * u
            n = f.N[i]; d = rnd.uniform(0.9, 1.6); x, z = bx - n[0] * d, bz - n[1] * d
            PLANTS.append((x, lid_h(x, z), z, 2, rnd.uniform(0.9, 1.5))); s += rnd.uniform(2.2, 3.6)

# ---------------------------------------------------------------- main
def main():
    D = read_dem(DEM); print('  the Polybahn\'s cut: %d points' % pb_cut(D, D['g'])); stair_setup(); small_setup()
    rnd = random.Random(6165); cover = read_cover(D)
    faces = list(FACE.values()); bodies = unary_union([f.body() for f in faces] + [d['face'].body() for d in LOW] +
                                                      [LineString(PLANTER['line']).buffer(PLANTER['t'] / 2)])
    global GL
    M, Md, GL = Mesh(), Mesh(), Mesh()  # the walls (cast shadows), the detail on them (stones, ivy: no), the lit room
    allS = {}
    for f in faces:
        S = levels(f); allS[f.name] = S
        print('  %-6s %5.1f m, foot %.1f..%.1f, top %.1f..%.1f' % (f.name, sum(f.L(i) for i in range(len(f.P) - 1)), min(s['foot'] for s in S), max(s['foot'] for s in S), min(s['top'] for s in S), max(s['top'] for s in S)))
        wall(M, Md, f, S, rnd); ivy(Md, f, S, rnd); doors(M, f, S); posters(M, f, S)
        if f.cap == 'rail':
            railing(M, [(s['x'] - s['m'][0] * 0.2, s['z'] - s['m'][1] * 0.2) for s in S], [s['top'] + 0.12 for s in S])
    arch(M, FACE['south'], allS['south'])
    low_walls(M, Md, rnd); stair(M); small_stairs(M); planter(M, rnd)
    tris, low, newh, zp = grid_work(D, faces)
    lid, cut = lids(D, tris, low, newh, bodies, cover)
    plants_on_levels(rnd, bodies)
    print('  plants: %d' % len(PLANTS))
    g2 = list(D['g'])
    for p, h in newh.items(): g2[p[1] * D['nx'] + p[0]] = h
    front = street_front(D, g2, cover, bodies)
    export([(M.done(), 1), (Md.done(), 0)], D, newh, lid, cut, tris, front)
    if opt.get('render') or opt.get('blend'):
        sc = scene([M.bm, Md.bm, GL.bm], D, g2, dict(lid, **{'street': front['ctr'] + front['walk']}))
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

O = None
def export(shells, D, newh, lid, cut, tris, front):
    global O
    O = (30, 0, -420); o = O
    b64 = lambda b: base64.b64encode(b).decode(); cm = lambda v: int(round(v * 100))
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': [], 'put': {}}
    ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
        for k in range(0, len(V), 60000): pass
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, (len(V),)
        out['shells'].append({'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C)), 'cast': cast})
        ntri += len(C); print('  shell%s %6d tris, %d verts' % (' (casts)' if cast else '', len(C), len(V)))
    nx = D['nx']
    out['low'] = sorted([p[1] * nx + p[0], cm(h)] for p, h in newh.items())
    out['lid'] = {k: b64(struct.pack('<%dh' % (9 * len(v)), *[cm(c) - cm(oo) for t in v for p in t for c, oo in zip(p, o)])) for k, v in lid.items() if v}
    out['front'] = {k: b64(struct.pack('<%dh' % (9 * len(v)), *[cm(c) - cm(oo) for t in v for p in t for c, oo in zip(p, o)])) for k, v in front.items() if v}
    V, I, C = tris_of(GL.done(), lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
    out['glow'] = {'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'col': PAL[LIT]}
    out['cut'] = b64(struct.pack('<%dh' % (6 * len(cut)), *[c for t in cut for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    P = lambda i, j: (D['x0'] + i * D['cs'], D['z0'] + j * D['cs'])
    zt = [[P(*p) for p in q] for q in tris.values()]
    out['zone'] = b64(struct.pack('<%dh' % (6 * len(zt)), *[c for t in zt for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in BOX]
    out['circ'] = [[cm(x), cm(z), cm(r), cm(y0), cm(y1)] for x, z, r, y0, y1 in CIRC]
    out['plants'] = [[cm(x), cm(y), cm(z), k, int(round(s * 100))] for x, y, z, k, s in PLANTS]
    print('triangles', ntri, '+ lids', sum(len(v) for v in lid.values()), 'colliders', len(BOX), '+', len(CIRC))
    head = ('// The Zürich city map\'s retaining wall on Central\'s east side (Auf der Mauer over Seilergraben), generated by tools/zh2_wall.py\n'
            '// in Blender from Stadt Zürich\'s official survey (the walls\' lines, the stairs) and swissALTI3D (the street and the levels).\n'
            '// Do not edit by hand. Format: see the tool\'s header. Data © Stadt Zürich (Open Government Data), © swisstopo.\n')
    js = head + 'const ZH2_WALL = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, D, g2, lid):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    mats = []
    extra = {'ground': '#7d8a5a', 'asphalt': '#5d5f62', 'walk': '#8b8c8d', 'lawn': '#6f8f4a', 'plant': '#5a6d3a', 'street': '#6a6c6e'}
    for hx in PAL + list(extra.values()):
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,); bs.inputs['Roughness'].default_value = 0.85
        if hx == PAL[LIT]: bs.inputs['Emission Color'].default_value = lin + (1,); bs.inputs['Emission Strength'].default_value = 4.0
        mats.append(m)
    EX = {k: len(PAL) + i for i, k in enumerate(extra)}
    def obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
    for k, bm in enumerate(shells): obj('shell%d' % k, bm.copy())
    at = terrain(D, g2); gb = bmesh.new(); V = {}
    xs = range(-30, 82, 2); zs = range(-510, -330, 2)
    for x in xs:
        for z in zs:
            i, j = (x - D['x0']) / D['cs'], (z - D['z0']) / D['cs']; y = g2[int(j) * D['nx'] + int(i)]
            if y == y: V[(x, z)] = gb.verts.new(B((x, y, z)))
    for x in xs:
        for z in zs:
            A, Bc, C, Dd = (x, z), (x + 2, z), (x + 2, z + 2), (x, z + 2)
            for q in ((A, Bc, C), (A, C, Dd)):
                if all(p in V for p in q):
                    try: f = gb.faces.new([V[p] for p in q]); f.material_index = EX['ground']
                    except ValueError: pass
    bmesh.ops.recalc_face_normals(gb, faces=gb.faces[:])
    for f in gb.faces:
        if f.normal.z < 0: f.normal_flip()
    obj('terrain', gb)
    lb = bmesh.new()
    for k, ts in lid.items():
        for t in ts:
            try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + 0.04, p[2]))) for p in t]); f.material_index = EX[k]; f.normal_update()
            except ValueError: continue
            if f.normal.z < 0: f.normal_flip()
    obj('lids', lb)
    # the plants as plain green lumps
    pb = bmesh.new()
    for x, y, z, k, s in PLANTS:
        r = (0.25, 0.5, 0.9)[k] * s
        bmesh.ops.create_icosphere(pb, subdivisions=1, radius=r, matrix=Matrix.Translation(B((x, y + r * 0.7, z))))
    for f in pb.faces: f.material_index = 14
    obj('plants', pb)
    return sc

def render(sc, out):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.03; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), 0, math.radians(235))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 16)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900; sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True)
    G = lambda x, y, z: (x, -z, y)
    views = {  # eye and target in the map's frame, lens
        'front': (G(-12, 16, -405), G(30, 8, -420), 24),
        'stair': (G(14, 9, -398), G(34, 8, -404), 22),
        'arch': (G(22, 7.5, -390), G(36, 7, -395), 24),
        'north': (G(-14, 13, -455), G(8, 10, -470), 24),
        'top': (G(10, 55, -420), G(32, 8, -420), 30),
        'south': (G(25, 12, -355), G(45, 9, -385), 26),
    }
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

if __name__ == '__main__': main()
