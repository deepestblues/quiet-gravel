"""The Zürich city map's corner from Tannenstrasse into Leonhardstrasse and the cut down to the ETH Link's hall, modelled in
Blender: writes src/c9_zurich2_leonhard.js (ZH2_LH).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0 shapely numpy pillow   (once, as for zh2_wall.py)
    sh data/zurich/fetch.sh                                         (once: swissALTI3D, swissSURFACE3D, the survey)
    /tmp/bpy/bin/python tools/zh2_leonhard.py [--render DIR] [--views a,b] [--samples N] [--blend FILE]
  or, with Blender installed (and shapely in its Python):
    blender -b -P tools/zh2_leonhard.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) on a patch of the terrain model as the game lays it; --blend FILE saves the scene.
The tool rebuilds the file byte for byte.

The stretch from the zebra at the cut's mouth (about 1001 m along the route, where the measured stretch B ends) to the hall's
portal (1060 m):
- on the left, the ETH's retaining wall (its garden 4-7 m over the street) in sandstone ashlar hung with ivy, from its return
  along Tannenstrasse round the corner pier (a balustrade on both, its top the survey's wall's beside it) down the cut; at its
  foot a planted bed behind a stone edge, then the pavement (asphalt) behind a granite kerb;
- on the right, the median between the cut and the upper road (the fire access, on the roof of the Mensa's building): a granite
  kerb along the carriageway, the planted strip behind it rising to the upper road's level at the building's edge, and the clipped
  hedge that fills it, about a metre over the upper road; a columnar hornbeam in it near its tip and a street lamp at the tip;
- at the mouth the yellow zebra, the forecourt's kerb with its bollards (the zebra's ends lowered) and the signpost; the
  forecourt and the Polybahn's top station's surround paved up to its steps (HUS); on the upper road FEUERWEHR ZUFAHRT
  FREIHALTEN and its two yellow lines.

Measured, from open data only (a Google Earth view and a Street View picture were looked at for what is there, nothing
measured from them):
- the ETH's wall (its lines and thicknesses: Einzelobjekt "Mauer" 59b6), the carriageway, the pavement, the planted strips, the
  median, the forecourt, the upper road and the building under it: Stadt Zürich's official survey (data/zurich/av-route.json.gz);
- the ETH wall's top on Tannenstrasse: the measured stretch's wall beside it (c9_zurich2_sv.js, from swissSURFACE3D);
- the paint (the zebra, the text, the two lines on the upper road): SWISSIMAGE 10 cm, read off by hand into ZEBRA, TEXT, LINES;
- every level (the street at each foot, the ETH's garden, the upper road): swissALTI3D 0.5 m, read at least PUSH m off every
  wall line; the hedge's extent and height, the hornbeam's place and height: swissSURFACE3D minus swissALTI3D;
- the hedges and trees round it: OpenStreetMap (the median's hedge, the ETH's garden trees, which the game draws itself); the
  station, its steps and the hedge round the chickens' run beside it, which bound the paving in front of it (HUS).
Designed (no data says it): the masonry, the balustrade, copings, the ivy, the hedge's form, the planting, the bollards, the
signpost (blank blades), the lamp, the hornbeam's form.

The car: the pavement's kerb keeps CLEAR m off the route's line (the route runs 0.9 m east of the cut's middle, 1.35 m from
the real kerb), and a car that mounts the pavement climbs onto it (walks: zh2Leonhard's lift).

How it sits in the game (c9_zurich2.js, zh2Leonhard): as the wall at Central (zh2_wall.py, whose helpers this imports): the
terrain model's 2 m grid behind the ETH's wall and the kerb is lowered to the street (low), the levels behind them are lids
(lid; gen.dem.lid takes both walls' lids), OpenStreetMap's ground layers give way to them and to the pavement (cut), its walls
and hedges in the zone are built quietly (zone), and the survey's road and forecourt are laid under OpenStreetMap's (front).
The cut's floor is the game's own (ZH2.LANES' Leonhardstrasse, replayed here in lane_floor): everything on it is laid on its
height.

Frame: the map's (x east, y up, z south, metres; tools/zurich2/frame.json). In Blender (x, -z, y), Z up.

ZH2_LH = { o, pal, shells, kits, put, cast, low, lid, front, cut, zone, box, circ, plants: as ZH2_WALL's (tools/zh2_wall.py),
  walks: [[[x, z in cm, ...], up in cm]] (the pavement and the bed: a car on them stands up m higher, climbing at the edge),
  paint: [['#rrggbb', x, z, ... in cm], ...] (convex pieces of paint, draped on the ground by the game),
  text: [[str, x, z, dx * 1e4, dz * 1e4, h, w in cm, '#rrggbb']] (zh2Text: the letters' up along (dx, dz)) }
"""
import sys, os, math, re, gzip, base64, struct, json, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import zh2_wall as W   # the wall at Central's: the grid, swissALTI3D, plane geometry, the mesh and masonry builders, the export
from zh2_wall import read_dem, pb_cut, terrain, alt, alt_s, seg_dist, right, Face, Mesh, tris2d, polys, smooth, stones, coping, ivy, tris_of, B
opt = W.opt
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_leonhard.js'))
DEM, SURVEY = W.DEM, W.SURVEY
SV = os.path.join(ROOT, 'src', 'c9_zurich2_sv.js')

import numpy as np
import shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, GeometryCollection, box as sbox
from shapely.ops import unary_union
import bpy, bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------- what is built
S0, S1 = 1001.0, 1060.5   # metres along the route: from where the measured stretch B leaves off to the hall's portal (ZH2K.s0)
LANE = dict(s0=994, s1=1180, half=3.75, margin=1.4, ease=6)   # ZH2.LANES' Leonhardstrasse: the cut's floor (lane_floor)
CLEAR = 2.0     # the pavement's kerb at least this far from the route's line
REACH = 3.0     # the grid within this of the wall lines, the kerb and the building's edge is changed
PUSH = 1.1      # a level's height is read at least this far from every wall line
SURVEY_IDS = dict(road='A10z41ac39cc00001877', walk='A10z41ac39cc000021df', bed='A10z41ac39cc000021e1', fore='A10z41ac39cc00002138')
# the Polybahn's top station's paved surround (survey 21ed, "Hausumschwung"), between the forecourt's pavement, the hedge round
# the chickens' run (OpenStreetMap 1144651833), the station (104474416) and its steps (167403919): paved as the pavement beside it
HUS = dict(id='A10z41ac39cc000021ed', box=[(158, -433.6), (171, -433.6), (171, -427.4), (166, -427.6), (161.5, -426.2), (158, -427.8)],
           run=[(145.6, -424.5), (163.2, -432.7), (159.0, -440.6), (147.8, -435.6), (148.9, -433.2), (142.9, -430.5), (144.0, -428.1), (144.4, -427.0)],
           station=[(148.1, -416.4), (145.2, -422.6), (160.1, -429.7), (161.5, -426.8), (163.1, -423.6)], steps=[(167.1, -429.1), (164.3, -428.0)])
# the ETH's wall (survey 59b6): its street face, the street on the right of the way along it (north to south), each point with
# the wall's thickness: its return along Tannenstrasse from where the measured stretch's wall ends, the corner pier, then down
# the cut, on past the survey's end (194.44, -385.25) to the hall's portal as the game has it
ETH = dict(name='eth', street=True, cap='garden', ivy=(0.86, 5.5), stone='a', pts=[
    (183.40, -434.83, 0.6), (179.20, -433.47, 0.6), (178.96, -432.98, 1.0), (179.55, -431.11, 1.2), (194.44, -385.25, 1.2),
    (196.10, -380.15, 1.2)])
PIER = 3          # the segments before this one (the return and the pier) carry the balustrade
RAIL_TOP = 47.8   # its top: the measured stretch's wall beside it on Tannenstrasse (c9_zurich2_sv.js, swissSURFACE3D)
GARDEN_UP = 0.2   # the cut's wall: its coping this far over the garden behind (swissSURFACE3D: 0.1-0.3)
# the kerb along the carriageway's west edge (survey 1877), from the portal north to the median's tip and on round the forecourt
# to where the measured stretch's kerb goes on (169.6, -437.7): the carriageway on its right
KERB_W = [(188.50, -380.05), (185.61, -388.90), (175.90, -418.76), (174.60, -422.76), (173.15, -427.21), (171.25, -433.13), (170.20, -436.30)]
TIP = 4           # KERB_W's point at the median's tip: before it the median, after it the forecourt
# the building's edge under the upper road (the median's west side: survey 213a's, the building 189b's), south to north
MEDIAN_W = [(187.65, -379.70), (184.74, -388.62), (175.03, -418.48), (172.35, -417.61), (172.24, -427.20)]
# the hedge (OSM 1374856518; swissSURFACE3D: 2.5-3.8 m over the strip, its top about a metre over the upper road; SWISSIMAGE: the
# strip's width, overhanging the building's edge a little)
HEDGE = dict(e=0.35, past=0.3, up=0.9, north=-425.8, wedge=-417.6)
HORNBEAM = dict(at=(173.55, -420.9), top=8.2, r=1.45)   # swissSURFACE3D: 8.2 m over the ground, 3 m across
LAMPS = [(173.45, -425.2), (181.1, -401.35)]   # the median's street lamps (SWISSIMAGE: their heads over the carriageway)
# the upper road (the fire access over the Mensa, SWISSIMAGE: asphalt from the building's edge to the Alumni Pavillon's front, where
# the bicycles stand): its west edge, north to south, from the median's tip round to the Polyterrasse (OpenStreetMap's pavilion
# 14689665, the footways' and steps' ends at its corners)
UPPER_W = [(172.24, -427.20), (170.0, -428.1), (164.3, -428.0), (163.8, -419.0), (163.1, -414.4), (168.9, -396.3), (170.4, -391.5), (177.1, -390.8), (180.5, -380.8), (186.57, -383.0)]
BOLLARDS = [0.5, 1.9, 3.3, 4.6]   # m along the forecourt's kerb from its north end (KERB_W[-1]), 0.45 m behind it
SIGN = (168.75, -432.35)
# the zebra (SWISSIMAGE 2025): its walking line between the lowered kerbs (OSM's kerb nodes), bars as the game paints them
ZEBRA = dict(a=(172.24, -430.70), b=(176.88, -431.85), w=0.5, step=1.0, len=4.0)
LOWER = 1.6       # the kerbs lowered this far either side of the zebra's ends
# FEUERWEHR ZUFAHRT FREIHALTEN on the upper road's mouth and its two yellow lines (SWISSIMAGE 2025), each starting with a T-bar
TEXT = dict(at=(170.1, -426.2), lines=['FEUERWEHR', 'ZUFAHRT', 'FREIHALTEN'], gap=0.78, h=0.55, w=0.22)
LINES = [[(171.70, -427.0), (179.0, -388.0)], [(168.50, -419.0), (175.0, -392.0)]]
YELLOW = '#f2c418'

# ---- the palette: zh2_wall's (masonry, ivy, steel, ...) and then this corner's own ----
PAL = list(W.PAL) + [
    '#a7a49d', '#9b988f',             # 34 concrete, 35 its joints
    '#c9c6bd', '#b3b0a7',             # 36 granite kerb's top, 37 its face
    '#77797b', '#606264',             # 38 pavement (asphalt), 39 its edge
    '#4b3f33', '#c2b59d',             # 40 bed soil, 41 the bed's sandstone edge
    '#2e4a25', '#36552b', '#3e5f30', '#294020', '#44673a',  # 42-46 hedge (hornbeam, beech)
    '#2b2d2f', '#8d9093',             # 47 bollard, 48 its band
    '#f1f1ee', '#2d4f8f', '#6b6f73',  # 49 sign blade, 50 its edge, 51 sign post
    '#5a4636', '#3f6b2f', '#4a7a35', '#557f3c',  # 52 trunk, 53-55 hornbeam crown
    '#5d6166', '#efe6c0',             # 56 lamp, 57 lamp glass
    '#d6cdb9', '#bfb6a2',             # 58 balusters, 59 their shade
]
MORTAR, COPE, BACK = W.MORTAR, W.COPE, W.BACK
CONC, JOINT, KTOP, KFACE, WALK, WEDGE, SOIL, BEDGE = 34, 35, 36, 37, 38, 39, 40, 41
HEDGEC, BOLL, BBAND, BLADE, BLEDGE, POST, TRUNK, CROWN, LAMPC, GLASS, BAL, BALS = [42, 43, 44, 45, 46], 47, 48, 49, 50, 51, 52, [53, 54, 55], 56, 57, 58, 59

# ---------------------------------------------------------------- the route and the cut's floor (the game's ZH2.line and ZH2.LANES)
class Line:
    def __init__(s, pts):
        s.seg = []; acc = 0.0
        for a, b in zip(pts, pts[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1e-9: continue
            s.seg.append((a, (b[0] - a[0]) / L, (b[1] - a[1]) / L, L, acc)); acc += L
    def along(s, x, z, s0=-1e9, s1=1e9):
        """(distance, s, l) of the nearest point (the game's ln.along: l = -rx dz + rz dx, on the right of the way)"""
        best = None
        for a, dx, dz, L, c in s.seg:
            if c + L < s0 or c > s1: continue
            rx, rz = x - a[0], z - a[1]; t = max(0.0, min(L, rx * dx + rz * dz)); d = math.hypot(rx - dx * t, rz - dz * t)
            if best is None or d < best[0]: best = (d, c + t, -rx * dz + rz * dx)
        return best
    def at(s, v):
        g = s.seg[0]
        for q in s.seg:
            if q[4] > v: break
            g = q
        a, dx, dz, L, c = g; t = min(L, v - c); return (a[0] + dx * t, a[1] + dz * t, dx, dz)

def lane_floor(D, g, line):
    """the cut's floor as zh2's terrain sets it: the line's own height every metre (bilinear on the model as it came), a 5 m
    running mean, laid on every grid point within half + margin of the line, easing in over ease m at its ends"""
    L = LANE; cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']; n = L['s1'] - L['s0'] + 1; own = []
    for k in range(n):
        x, z, _, _ = line.at(L['s0'] + k); fx, fz = (x - x0) / cs, (z - z0) / cs; i, j = int(math.floor(fx)), int(math.floor(fz)); u, v = fx - i, fz - j
        own.append((g[j * nx + i] * (1 - u) + g[j * nx + i + 1] * u) * (1 - v) + (g[(j + 1) * nx + i] * (1 - u) + g[(j + 1) * nx + i + 1] * u) * v)
    fl = []
    for k in range(n):
        q = [own[m] for m in range(max(0, k - 2), min(n - 1, k + 2) + 1) if own[m] == own[m]]; fl.append(sum(q) / len(q) if q else float('nan'))
    Wd = L['half'] + L['margin']; X, Z = [], []
    for k in range(n): x, z, _, _ = line.at(L['s0'] + k); X.append(x); Z.append(z)
    for j in range(max(0, int(math.floor((min(Z) - Wd - 2 - z0) / cs))), min(D['nz'] - 1, int(math.ceil((max(Z) + Wd + 2 - z0) / cs))) + 1):
        for i in range(max(0, int(math.floor((min(X) - Wd - 2 - x0) / cs))), min(nx - 1, int(math.ceil((max(X) + Wd + 2 - x0) / cs))) + 1):
            idx = j * nx + i; h0 = g[idx]
            if h0 != h0: continue
            q = line.along(x0 + i * cs, z0 + j * cs, L['s0'] - 20, L['s1'] + 20)
            if not q or q[1] < L['s0'] or q[1] > L['s1'] or abs(q[2]) > Wd: continue
            f = min(n - 1.001, q[1] - L['s0']); k = int(math.floor(f)); h = fl[k] + (fl[k + 1] - fl[k]) * (f - k)
            if h != h: continue
            w = max(0.0, min(1.0, (q[1] - L['s0']) / L['ease'], (L['s1'] - q[1]) / L['ease'])); g[idx] = h0 + (h - h0) * w * w * (3 - 2 * w)
    return fl

# ---------------------------------------------------------------- the survey
def read_survey(D):
    """the survey's ground cover round the corner: the named pieces (SURVEY_IDS) and every road surface"""
    J = json.load(gzip.open(SURVEY, 'rt', encoding='utf-8')); dx, dz = J['E0'] - D['E0'], D['N0'] - J['N0']; out = {}; roads = []
    ids = {v: k for k, v in SURVEY_IDS.items()}; box = sbox(150, -460, 215, -365)
    for e in J['av_bo_boflaeche_a']:
        rings = [[(a[k] / 100 + dx, dz - a[k + 1] / 100) for k in range(0, len(a) - 1, 2)] for a in e if isinstance(a, list)]
        P = Polygon(rings[0], rings[1:]).buffer(0)
        if not P.intersects(box): continue
        if e[1] in ids: out[ids[e[1]]] = P
        if e[1] == HUS['id']: out['hus'] = P
        if '.Strasse_Weg.Strasse' in e[0]: roads.append(P)
    out['roads'] = unary_union(roads)
    return out

def read_sv():
    """the measured stretches' ground (c9_zurich2_sv.js, zone: triangles in dm), built there, never here"""
    t = open(SV, encoding='utf-8').read(); m = re.search(r'"?zone"?:\s*(\[\[.*?\]\])', t, re.S)
    return unary_union([Polygon([(a[0] / 10, a[1] / 10), (a[2] / 10, a[3] / 10), (a[4] / 10, a[5] / 10)]).buffer(0) for a in json.loads(m.group(1))
                        if 140 < a[0] / 10 < 225 and -470 < a[1] / 10 < -360])

# ---------------------------------------------------------------- set up: the grid, the floor, the regions
G = {}
def setup():
    D = read_dem(DEM); g = D['g']; line = Line([tuple(p[:2]) for p in D['route']])
    fl = lane_floor(D, g, line); pb_cut(D, g)
    G.update(D=D, g=g, line=line, fl=fl, at=terrain(D, g), sv=read_sv(), cov=read_survey(D))
    print('  the cut\'s floor: %.2f at 994, %.2f at 1020, %.2f at 1040, %.2f at 1060' % (floor(994), floor(1020), floor(1040), floor(1060)))
    # the stretch: between the perpendiculars at S0 and S1, within 16 m of the line (and the corner pier's return), off the measured stretch
    P = []
    for s in np.arange(S0, S1 + 0.01, 1.0): x, z, dx, dz = line.at(s); P.append((x + dz * 16, z - dx * 16))
    for s in np.arange(S1, S0 - 0.01, -1.0): x, z, dx, dz = line.at(s); P.append((x - dz * 16, z + dx * 16))
    clip = Polygon(P).buffer(0).union(sbox(176, -437.5, 186, -431)).union(Polygon([(160, -440), (176, -440), (176, -420), (160, -420)]))
    G['clip'] = clip.difference(G['sv'].buffer(0.05)).buffer(0)
    fe = G['eth'] = Face(ETH)
    # behind the faces: the ETH's garden (east of its wall's face) and the median and the upper road (west of the kerb, south of the tip)
    east = Polygon(fe.P + [(fe.P[-1][0] + 30, fe.P[-1][1]), (fe.P[0][0] + 30, fe.P[0][1] - 4)]).buffer(0)
    tip = KERB_W[TIP]
    west = Polygon(KERB_W[:TIP + 1] + [(tip[0] - 0.9, tip[1] - 0.05), (150, tip[1] - 0.05), (150, -372), (KERB_W[0][0], -372)]).buffer(0)
    med = Polygon(KERB_W[:TIP + 1] + MEDIAN_W[::-1]).buffer(0)
    G.update(east=east, west=west, med=med, upper=west.difference(med), RAISED=east.union(west),
             upperA=Polygon([nearest(*UPPER_W[-1], MEDIAN_W)[1:3]] + MEDIAN_W[1:] + UPPER_W[1:-1]).buffer(0))
    G['segs'] = list(zip(fe.P, fe.P[1:])) + list(zip(fe.B, fe.B[1:]))         # lid_h reads the ETH's garden off these
    G['wsegs'] = list(zip(MEDIAN_W, MEDIAN_W[1:])) + list(zip(KERB_W, KERB_W[1:]))  # and the upper road off these
    return G

def floor(s):
    fl = G['fl']; f = max(0.0, min(len(fl) - 1.001, s - LANE['s0'])); k = int(f); return fl[k] + (fl[k + 1] - fl[k]) * (f - k)

STREET_OUT = 1.5
def street(x, z):
    """the ground in front of the walls: in the cut the game's floor (ZH2.LANES' Leonhardstrasse); at the corner swissALTI3D,
    read at least STREET_OUT m out in front of the ETH's wall (the 2 m model's triangles there reach up its face)"""
    q = G['line'].along(x, z, 990, 1070); w = 0.0
    if q and q[1] >= LANE['s0'] and abs(q[2]) <= LANE['half'] + LANE['margin'] - 0.15:   # on the floor (its ease in as the game's)
        w = min(1.0, (q[1] - LANE['s0']) / LANE['ease']); w = w * w * (3 - 2 * w)
        if w >= 1: return floor(q[1])
    x0, z0 = x, z; f = G['eth']
    for _ in range(3):
        best = None
        for a, b in zip(f.P, f.P[1:]):
            d, t, sd = seg_dist(x, z, a, b)
            if best is None or d < best[0]: best = (d, sd, right(a, b))
        d, sd, n = best
        if sd >= STREET_OUT - 0.01 or d > STREET_OUT + 0.5: break
        x, z = x + n[0] * (STREET_OUT - sd), z + n[1] * (STREET_OUT - sd)
    return alt_s(x, z) * (1 - w) + (floor(q[1]) * w if w else 0.0)

def pushed(x, z, segs, ref=None):
    """swissALTI3D's mean round a point moved at least PUSH m off every line in segs, on the side of each that ref is"""
    rx, rz = ref if ref else (x, z); px, pz = x, z
    for _ in range(12):
        moved = False
        for a, b in segs:
            d, t, sd = seg_dist(px, pz, a, b)
            if d >= PUSH or t <= 0 or t >= 1: continue
            _, _, sr = seg_dist(rx, rz, a, b); sg = 1 if sr >= 0 else -1; n = right(a, b)
            if sg * sd >= PUSH: continue
            k = sg * PUSH - sd; px, pz = px + n[0] * k, pz + n[1] * k; moved = True
        if not moved: break
    return alt_s(px, pz)

def nearest(x, z, pts):
    """the nearest point on a polyline: (distance, foot x, z, the unit normal on its right)"""
    best = None
    for a, b in zip(pts, pts[1:]):
        d, t, sd = seg_dist(x, z, a, b)
        if best is None or d < best[0]: best = (d, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, right(a, b))
    return best

def garden_h(x, z, ref=None): return pushed(x, z, G['segs'], ref)
def upper_h(x, z):
    """the upper road: swissALTI3D at least PUSH m west of the building's edge"""
    d, fx, fz, n = nearest(x, z, MEDIAN_W)   # MEDIAN_W runs north up the cut's west side: its right is east, the strip's
    if d < PUSH or ((x - fx) * n[0] + (z - fz) * n[1]) > 0: x, z = fx - n[0] * PUSH, fz - n[1] * PUSH
    return alt_s(x, z)
def kerb_top(x, z):
    d, fx, fz, n = nearest(x, z, KERB_W); return street(fx + n[0] * 0.6, fz + n[1] * 0.6) + 0.15
def bed_h(x, z):
    """the median's planted strip: in the wedge at its tip from the kerb's top up to the upper road's level at its far side; south
    of it (swissALTI3D) low, 0.1-0.4 m over the kerb, a wall at the building's edge up to the upper road (in the hedge)"""
    dk = nearest(x, z, KERB_W)[0]; dw = nearest(x, z, MEDIAN_W)[0]; t = dk / max(1e-6, dk + dw); t = t * t * (3 - 2 * t)
    k = kerb_top(x, z); w = max(0.0, min(1.0, (z - (HEDGE['wedge'] - 1.5)) / 2.5)); w = w * w * (3 - 2 * w)   # 0 in the wedge, 1 south of it
    return (k + (upper_h(x, z) - k) * t) * (1 - w) + (k + 0.1 + 0.3 * t) * w + 0.03
def level_h(x, z, ref=None):
    """what lies behind the faces at a point: the ETH's garden, the median's bed, the upper road"""
    p = Point(*(ref or (x, z)))
    if G['east'].contains(p): return garden_h(x, z, ref)
    if G['med'].buffer(0.02).contains(p): return bed_h(x, z)
    return upper_h(x, z)

# ---------------------------------------------------------------- slabs, kerbs
def cells(poly, step=1.0):
    """a polygon cut into the cells of a step m grid, each piece's triangles: [[(x, z) x3]]"""
    out = []
    if poly.is_empty: return out
    x0, z0, x1, z1 = poly.bounds
    for i in range(int(math.floor(x0 / step)), int(math.ceil(x1 / step))):
        for j in range(int(math.floor(z0 / step)), int(math.ceil(z1 / step))):
            c = poly.intersection(sbox(i * step, j * step, (i + 1) * step, (j + 1) * step))
            for pg in polys(c): out += tris2d(pg)
    return out

def slab(M, poly, yf, top_col, side_col, down=0.35):
    """a slab over poly: its top at yf(x, z), its sides down to down m under it"""
    for t in cells(poly): M.face([(p[0], yf(p[0], p[1]), p[1]) for p in t], top_col, want=(0, 1, 0))
    for pg in polys(poly):
        for ring in [pg.exterior] + list(pg.interiors):
            c = list(ring.coords)
            for a, b in zip(c, c[1:]):
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L < 1e-4: continue
                n = right(a, b); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                if pg.contains(Point(m[0] + n[0] * 0.01, m[1] + n[1] * 0.01)): n = (-n[0], -n[1])
                k = max(1, int(math.ceil(L / 1.0)))
                for q in range(k):
                    p0 = (a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k); p1 = (a[0] + (b[0] - a[0]) * (q + 1) / k, a[1] + (b[1] - a[1]) * (q + 1) / k)
                    y0, y1 = yf(*p0), yf(*p1)
                    M.face([(p0[0], y0 - down, p0[1]), (p1[0], y1 - down, p1[1]), (p1[0], y1, p1[1]), (p0[0], y0, p0[1])], side_col, want=(n[0], 0, n[1]))

def kerb_run(M, pts, yf, lo=None, w=0.2, up=0.13, top=KTOP, face=KFACE):
    """a kerb along pts (what lies on its right is lower: the carriageway), its top up m over yf, lo(x, z) -> lowered there"""
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(math.ceil(L / 0.6))); nx, nz = right(a, b)
        for k in range(n):
            p = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); q = (a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n)
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); u = up if not (lo and lo(*m)) else 0.03
            ya, yb = yf(*p), yf(*q)
            c8 = [(p[0], ya - 0.3, p[1]), (q[0], yb - 0.3, q[1]), (q[0] - nx * w, yb - 0.3, q[1] - nz * w), (p[0] - nx * w, ya - 0.3, p[1] - nz * w),
                  (p[0], ya + u - 0.015, p[1]), (q[0], yb + u - 0.015, q[1]), (q[0] - nx * w, yb + u, q[1] - nz * w), (p[0] - nx * w, ya + u, p[1] - nz * w)]
            M.boxp(c8, face, top=top)

def runs_of(poly, keep):
    """the runs of a polygon's outline (clockwise in x, z: the outside on each edge's right) whose edges keep(mid) holds for"""
    out = []
    for pg in polys(poly):
        c = list(pg.exterior.coords)
        if pg.exterior.is_ccw: c = c[::-1]
        c = c[:-1]; ks = [keep(((c[i][0] + c[(i + 1) % len(c)][0]) / 2, (c[i][1] + c[(i + 1) % len(c)][1]) / 2)) for i in range(len(c))]
        if all(ks): out.append(c + [c[0]]); continue
        s = ks.index(False); run = []
        for q in range(1, len(c) + 1):
            i = (s + q) % len(c)
            if ks[i]:
                if not run: run.append(c[i])
                run.append(c[(i + 1) % len(c)])
            elif run: out.append(run); run = []
        if run: out.append(run)
    return out

# ---------------------------------------------------------------- the pavement and the bed on the ETH's side
WALKS = []   # (ring, up): the raised pavements a car climbs
def pavements(M, rnd):
    line, cov, fe = G['line'], G['cov'], G['eth']
    near = LineString([line.at(s)[:2] for s in np.arange(994, S1 + 1, 0.5)]).buffer(CLEAR)
    wall = fe.body(); side = G['clip'].difference(G['east']).difference(wall.buffer(0.01))
    # past the survey's pavement (from 1044 m): the bed 0.8 m wide at the wall's foot, the pavement 2 m in front of it
    face = LineString(fe.P[3:]); tail = []
    for s in np.arange(1043, S1 + 2, 0.5):
        x, z, dx, dz = line.at(s); q = face.interpolate(face.project(Point(x, z))); tail.append((q.x, q.y))
    tl = LineString(tail)   # north to south: shapely's left (single-sided, positive) is the west, the street
    bed = cov['bed'].union(tl.buffer(0.8, single_sided=True, cap_style=2)).intersection(side).buffer(0)
    full = cov['walk'].union(tl.buffer(2.8, single_sided=True, cap_style=2)).intersection(side).difference(bed).buffer(-0.01).buffer(0.01)
    walk = full.difference(near).buffer(-0.02).buffer(0.02)
    bed = bed.difference(near)
    G.update(walk=walk, bed=bed, gutter=full.difference(walk))
    yw = lambda x, z: street(x, z) + 0.13
    yb = lambda x, z: street(x, z) + 0.3
    slab(M, walk, yw, WALK, WEDGE, down=0.3); slab(M, bed, yb, SOIL, WEDGE, down=0.4)
    for area, up in ((walk, 0.13), (bed, 0.3)):   # the pavement and the bed's soil: a car on them stands that much higher
        for pg in polys(area.buffer(0.01).buffer(-0.01)): WALKS.append(([(round(x, 2), round(z, 2)) for x, z in list(pg.simplify(0.02).exterior.coords)[:-1]], up))
    # the granite kerb: the pavement's edge on the road (not against the bed, the wall, the measured stretch or the stretch's end)
    zb = Point(*ZEBRA['b']); other = unary_union([bed, wall, G['east']]).buffer(0.06); edge = G['clip'].boundary.buffer(0.06)
    for run in runs_of(walk, lambda m: not other.contains(Point(m)) and not edge.contains(Point(m))):
        kerb_run(M, run, street, lo=lambda x, z: zb.distance(Point(x, z)) < LOWER)
    # the bed's stone edge on the pavement's side, a little higher than the pavement
    for run in runs_of(bed, lambda m: walk.buffer(0.06).contains(Point(m))):
        kerb_run(M, run, lambda x, z: street(x, z) + 0.13, w=0.14, up=0.25, top=BEDGE, face=BEDGE)
    # the bed's planting: low shrubs and tufts, a bush now and then
    x0, z0, x1, z1 = bed.bounds; inner = bed.buffer(-0.22)
    for k in range(30000):
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if not inner.contains(Point(x, z)): continue
        r = rnd.random(); kind = 2 if r < 0.12 else 1 if r < 0.65 else 0
        if any(math.hypot(x - p[0], z - p[2]) < (0.9 if kind == 2 else 0.55 if kind else 0.35) for p in W.PLANTS): continue
        W.PLANTS.append((x, yb(x, z), z, kind, rnd.uniform(0.55, 0.8) if kind else rnd.uniform(0.7, 1.1)))
    print('  pavement %.0f m2, bed %.0f m2' % (walk.area, bed.area))

# ---------------------------------------------------------------- the ETH's wall
def levels(f, front_y):
    """per station: the ground in front (front_y), behind (the garden), the face's foot and its coping's height"""
    S = f.stations(0.6)
    for st in S:
        m = st['m']; L = math.hypot(*m); n = (m[0] / L, m[1] / L)
        st['gf'] = front_y(st['x'] + n[0] * 0.3, st['z'] + n[1] * 0.3)
        st['gb'] = garden_h(st['bx'] - n[0] * 0.5, st['bz'] - n[1] * 0.5)
    gb = smooth([st['gb'] for st in S], 3)
    for st, b in zip(S, gb): st['gb'] = b; st['foot'] = st['gf'] - 0.45; st['top'] = b + (0.28 if st['seg'] < PIER else GARDEN_UP)
    cut = [st for st in S if st['seg'] >= PIER]; tops = smooth([st['top'] for st in cut], 2)
    for st, t in zip(cut, tops): st['top'] = t
    pier = [st for st in S if st['seg'] < PIER]; t = max(st['top'] for st in pier)
    for st in pier: st['top'] = t   # the pier's coping level, its balustrade on it
    return S

def wall(M, Md, f, S, rnd):
    """the wall: its face (mortar with ashlar on it), its back, its ends, the coping; colliders"""
    for i in range(len(f.P) - 1):
        idx = [k for k, st in enumerate(S) if st['seg'] == i]
        if i > 0: idx = [idx[0] - 1] + idx
        seg = [S[k] for k in idx]
        if i > 0: seg[0] = dict(seg[0], u=0.0, top=seg[1]['top'] if i == PIER else seg[0]['top'])
        a = f.P[i]; ux, uz = f.U[i]; n = f.N[i]; L = f.L(i)
        Wf = lambda u, v, o=0.0: (a[0] + ux * u + n[0] * o, v, a[1] + uz * u + n[1] * o)
        outline = Polygon([(st['u'], st['foot']) for st in seg] + [(st['u'], st['top']) for st in seg[::-1]]).buffer(0)
        for t in tris2d(outline): M.face([Wf(u, v) for u, v in t], MORTAR, want=(n[0], 0, n[1]))
        stones(Md, f, i, outline, Wf, n, rnd, seg)
        b0, b1 = f.B[i], f.B[i + 1]
        for p, q in zip(seg, seg[1:]):
            fa, fb = p['u'] / L, q['u'] / L
            pa = (b0[0] + (b1[0] - b0[0]) * fa, b0[1] + (b1[1] - b0[1]) * fa); pb = (b0[0] + (b1[0] - b0[0]) * fb, b0[1] + (b1[1] - b0[1]) * fb)
            M.face([(pa[0], min(p['gb'], p['top']) - 0.5, pa[1]), (pb[0], min(q['gb'], q['top']) - 0.5, pb[1]), (pb[0], q['top'], pb[1]), (pa[0], p['top'], pa[1])], BACK, want=(-n[0], 0, -n[1]))
        k = max(1, math.ceil(L / 1.5))
        for q in range(k):
            u0, u1 = L * q / k, L * (q + 1) / k; um = (u0 + u1) / 2
            st = min(seg, key=lambda s: abs(s['u'] - um)); t = (f.T[i] + f.T[i + 1]) / 2
            cx, cz = a[0] + ux * um - n[0] * t / 2, a[1] + uz * um - n[1] * t / 2
            W.collider_box(cx, cz, ux, uz, (u1 - u0) / 2 + 0.05, t / 2 + 0.05, st['foot'] - 1, max(st['top'], RAIL_TOP if i < PIER else 0) + 1.2)
    coping(M, f, S)
    # where the pier's coping steps down to the cut's: a short return of the pier's face
    st = next(s for s in S if s['seg'] == PIER - 1 and s['corner'] and s['u'] > 0.1); nx_, nz_ = f.U[PIER]
    lo = next(s for s in S if s['seg'] == PIER)['top']
    M.face([(st['x'], lo, st['z']), (st['bx'], lo, st['bz']), (st['bx'], st['top'] + 0.12, st['bz']), (st['x'], st['top'] + 0.12, st['z'])], COPE, want=(nx_, 0, nz_))
    for st, sg in ((S[0], -1), (S[-1], 1)):
        M.face([(st['x'], st['foot'], st['z']), (st['bx'], st['foot'], st['bz']), (st['bx'], st['top'], st['bz']), (st['x'], st['top'], st['z'])], BACK,
               want=(f.U[0 if sg < 0 else -1][0] * sg, 0, f.U[0 if sg < 0 else -1][1] * sg))

def balustrade(M, f, S):
    """the balustrade on the return and the pier: a plinth on the coping, balusters, a rail, its top RAIL_TOP"""
    pts = [((st['x'] + st['bx']) / 2, (st['z'] + st['bz']) / 2) for st in S if st['seg'] < PIER or (st['seg'] == PIER - 1)]
    pts = [p for i, p in enumerate(pts) if i == 0 or math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-3]
    y0 = max(st['top'] for st in S if st['seg'] < PIER) + 0.12; L = [0.0]
    for a, b in zip(pts, pts[1:]): L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    def at(s):
        for (a, b), la, lb in zip(zip(pts, pts[1:]), L, L[1:]):
            if s <= lb + 1e-9: t = (s - la) / ((lb - la) or 1); return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        return pts[-1]
    for a, b in zip(pts, pts[1:]):
        M.bar((a[0], y0 + 0.07, a[1]), (b[0], y0 + 0.07, b[1]), 0.34, 0.14, COPE)
        M.bar((a[0], RAIL_TOP - 0.07, a[1]), (b[0], RAIL_TOP - 0.07, b[1]), 0.3, 0.14, COPE)
    for k in range(int(L[-1] / 0.24)):
        x, z = at(0.18 + k * 0.24)
        if L[-1] - (0.18 + k * 0.24) < 0.15: break
        M.cyl(x, z, 0.05, y0 + 0.14, RAIL_TOP - 0.14, BAL, n=6, caps=False); M.cyl(x, z, 0.075, y0 + 0.24, y0 + 0.44, BALS, n=6, caps=False)
    for s in (0.0, L[-1]):
        x, z = at(s); M.box(x, z, 1, 0, -0.17, 0.17, -0.17, 0.17, y0, RAIL_TOP + 0.04, COPE)

# ---------------------------------------------------------------- the median
def hedge(M, rnd):
    """the median's clipped hedge: from just behind the kerb to HEDGE.past m past the building's edge (in the wedge to its edge),
    up to HEDGE.up m over the upper road; lofted along the kerb from the tip to the portal, a rounded end at the tip"""
    H = HEDGE; pts = KERB_W[:TIP + 1][::-1]   # north to south along the kerb: its right is west, the median's
    Lk = [0.0]
    for a, b in zip(pts, pts[1:]): Lk.append(Lk[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    def frame(s):
        for (a, b), la, lb in zip(zip(pts, pts[1:]), Lk, Lk[1:]):
            if s <= lb + 1e-9: t = (s - la) / ((lb - la) or 1); return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), right(a, b)
        return pts[-1], right(pts[-2], pts[-1])
    # where it starts: HEDGE.north (z) along the kerb
    s0 = next(s for s in np.arange(0, Lk[-1], 0.05) if frame(s)[0][1] > H['north']); s1 = Lk[-1] - 0.3
    ph = [rnd.uniform(0, 6.3) for _ in range(4)]; raw = []; s = s0
    while s <= s1 + 1e-6:   # first what the ground and the building's edge say, every 0.4 m
        (x, z), n = frame(s)
        hit = LineString([(x, z), (x + n[0] * 12, z + n[1] * 12)]).intersection(LineString(MEDIAN_W))   # to the building's edge, across
        w_edge = min((Point(x, z).distance(g) for g in getattr(hit, 'geoms', [hit]) if not g.is_empty), default=nearest(x, z, MEDIAN_W)[0])
        pz = z - n[1] * w_edge                                       # the strip's far side: past the edge south of the wedge
        w = w_edge + H['past'] * max(0.0, min(1.0, (pz - H['wedge']) / 1.5))
        raw.append(dict(s=s, x=x, z=z, n=n, w=w, yb=kerb_top(x, z) - 0.03, yu=upper_h(x + n[0] * w, z + n[1] * w))); s += 0.4
    # then smoothed along it over 2 m either side: a clipped hedge is one even form (taken raw, its top and sides were a saw-tooth)
    sm = lambda k, key, r=5: sum(raw[j][key] for j in range(max(0, k - r), min(len(raw), k + r + 1))) / (min(len(raw), k + r + 1) - max(0, k - r))
    secs = []
    for k, q in enumerate(raw):
        s, x, z, n = q['s'], q['x'], q['z'], q['n']; e, w, yb, yu = H['e'], sm(k, 'w'), sm(k, 'yb'), sm(k, 'yu')
        u = min(1.0, (s - s0) / 1.4); u = math.sqrt(max(0.0, 1 - (1 - u) ** 2))   # the rounded end at the tip
        P = lambda l: (x + n[0] * l, z + n[1] * l)
        top = max(yu, yb) + H['up'] + 0.05 * math.sin(s / 2.3 + ph[0]) + 0.02 * math.sin(s / 0.9 + ph[1])
        mid = (e + w) / 2; half = (w - e) / 2 * (0.35 + 0.65 * u); topu = yb + (top - yb) * (0.55 + 0.45 * u)
        bul = 0.07 + 0.02 * math.sin(s * 1.9 + ph[2])
        ls = [(mid - half, yb - 0.1), (mid - half - bul, yb + (topu - yb) * 0.5), (mid - half + 0.12, topu - 0.06), (mid, topu),
              (mid + half - 0.12, topu - 0.06), (mid + half + bul * 0.6, max(yu, yb) + (topu - max(yu, yb)) * 0.5), (mid + half, max(yu, yb) - 0.1)]
        secs.append([(P(l)[0], y, P(l)[1]) for l, y in ls])
    run, c = 0, HEDGEC[0]
    for A, Bq in zip(secs, secs[1:]):
        if run <= 0: c, run = rnd.choice(HEDGEC), rnd.randint(4, 9)   # its shade changes in runs of 1.6-3.6 m, not every section
        run -= 1; cx = sum(p[0] for p in A) / len(A); cz = sum(p[2] for p in A) / len(A); cy = sum(p[1] for p in A) / len(A) - 0.6
        for k in range(len(A) - 1): M.face([A[k], Bq[k], Bq[k + 1], A[k + 1]], c, out=(cx, cy, cz))
    for sec, sg in ((secs[0], -1), (secs[-1], 1)):
        c = [sum(p[k] for p in sec) / len(sec) for k in range(3)]; d = [secs[1][3][k] - secs[0][3][k] for k in range(3)] if sg < 0 else [secs[-1][3][k] - secs[-2][3][k] for k in range(3)]
        for k in range(len(sec) - 1): M.face([sec[k], sec[k + 1], (c[0], c[1], c[2])], rnd.choice(HEDGEC), want=(d[0] * sg, 0, d[2] * sg))
    # colliders: a box every 1.5 m across its width (a car on the road or the upper road stops at it)
    for k in range(0, len(secs) - 1, 4):
        A, Bq = secs[k], secs[min(len(secs) - 1, k + 4)]
        a = ((A[0][0] + A[-1][0]) / 2, (A[0][2] + A[-1][2]) / 2); b = ((Bq[0][0] + Bq[-1][0]) / 2, (Bq[0][2] + Bq[-1][2]) / 2)
        ux, uz = b[0] - a[0], b[1] - a[1]; Ls = math.hypot(ux, uz) or 1; wd = math.hypot(A[-1][0] - A[0][0], A[-1][2] - A[0][2])
        W.collider_box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ux / Ls, uz / Ls, Ls / 2 + 0.05, wd / 2, min(A[0][1], A[-1][1]) - 0.5, max(p[1] for p in A) + 0.3)
    print('  hedge %.1f m, %d sections' % ((len(secs) - 1) * 0.4, len(secs)))

def hornbeam(M, rnd):
    """a columnar hornbeam (Carpinus betulus 'Fastigiata'; its place and height from swissSURFACE3D): a trunk out of the hedge, a
    tall narrow crown of lumps"""
    x, z = HORNBEAM['at']; y = bed_h(x, z); top = alt_s(x, z) + HORNBEAM['top']
    M.cyl(x, z, 0.13, y - 0.2, y + 2.8, TRUNK, n=7)
    n = 10
    for k in range(n):
        f = k / (n - 1); yy = y + 2.6 + (top - 1.0 - y - 2.6) * f; a = rnd.uniform(0, 6.3); r = rnd.uniform(0.0, 0.4) * (1 - abs(f - 0.45))
        rad = HORNBEAM['r'] * (0.55 + 0.45 * math.sin(math.pi * min(1.0, 0.15 + f * 0.95))) + rnd.uniform(-0.1, 0.1)
        g = bmesh.ops.create_icosphere(M.bm, subdivisions=1, radius=1.0, matrix=Matrix.Translation(B((x + math.cos(a) * r, yy, z + math.sin(a) * r))) @ Matrix.Diagonal((rad, rad, 1.0, 1)))
        col = rnd.choice(CROWN)
        for fc in {fc for v in g['verts'] for fc in v.link_faces}: fc.material_index = col
        for v in g['verts']: v.co += Vector((rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08)))
        M.n += 80
    W.CIRC.append((x, z, 0.3, y - 1, y + 3))

def lamp(M, x, z):
    """a street lamp on the median: a grey mast, its arm curving out over the carriageway, a flat lantern"""
    y = bed_h(x, z); d = nearest(x, z, KERB_W); ex, ez = d[3]   # KERB_W's right: the carriageway
    M.cyl(x, z, 0.09, y - 0.3, y + 1.0, LAMPC, n=8); M.cyl(x, z, 0.065, y + 1.0, y + 7.2, LAMPC, n=8)
    pts = [(x + ex * r, y + 7.2 + 0.9 * math.sin(r / 1.6 * math.pi / 2), z + ez * r) for r in (0.0, 0.4, 0.8, 1.2, 1.6)]
    for a, b in zip(pts, pts[1:]): M.bar(a, b, 0.07, 0.07, LAMPC)
    lx, ly, lz = pts[-1]
    M.box(lx + ex * 0.35, lz + ez * 0.35, ex, ez, -0.45, 0.45, -0.17, 0.17, ly - 0.12, ly + 0.05, LAMPC, top=LAMPC)
    M.box(lx + ex * 0.35, lz + ez * 0.35, ex, ez, -0.4, 0.4, -0.13, 0.13, ly - 0.16, ly - 0.12, GLASS)
    W.CIRC.append((x, z, 0.14, y - 1, y + 4))

def step_wall(M):
    """the building's edge south of the wedge: a concrete face from the bed up to the upper road (the hedge hides it)"""
    pts = [p for p in MEDIAN_W[:3]]; L = LineString(pts); n = int(L.length / 0.8)
    for k in range(n):
        a, b = L.interpolate(L.length * k / n), L.interpolate(L.length * (k + 1) / n)
        if a.y < HEDGE['wedge'] + 0.6 and b.y < HEDGE['wedge'] + 0.6: continue
        ya, yb = bed_h(a.x, a.y) - 0.3, bed_h(b.x, b.y) - 0.3; ua, ub = upper_h(a.x, a.y) + 0.06, upper_h(b.x, b.y) + 0.06
        nr = right((a.x, a.y), (b.x, b.y))   # east: the strip
        M.face([(a.x, ya, a.y), (b.x, yb, b.y), (b.x, ub, b.y), (a.x, ua, a.y)], CONC, want=(nr[0], 0, nr[1]))

def bollard(M, x, z, y):
    M.cyl(x, z, 0.08, y - 0.2, y + 0.9, BOLL, n=8); M.cyl(x, z, 0.085, y + 0.74, y + 0.8, BBAND, n=8, caps=False)
    M.cyl(x, z, 0.06, y + 0.9, y + 0.94, BOLL, n=8); W.CIRC.append((x, z, 0.11, y - 1, y + 1))

def signpost(M, x, z, y):
    """the junction's direction signs on a grey mast (blank blades: the real ones name Central, Zoo Dolder, Uni-Spital, the ETH)"""
    M.cyl(x, z, 0.09, y - 0.2, y + 3.9, POST, n=10)
    for k, (yaw, w) in enumerate([(0.45, 1.25), (0.45, 1.35), (0.45, 1.3), (0.45, 1.35), (0.45, 1.25)]):
        yy = y + 3.45 - k * 0.32; ux, uz = math.sin(yaw), math.cos(yaw)
        M.box(x, z, ux, uz, 0.1, 0.1 + w, -0.02, 0.02, yy - 0.12, yy + 0.12, BLADE)
        M.box(x, z, ux, uz, 0.1 + w - 0.22, 0.1 + w + 0.05, -0.025, 0.025, yy - 0.12, yy + 0.12, BLEDGE)
    M.box(x, z, 1, 0, -0.28, 0.28, -0.03, 0.03, y + 3.65, y + 3.85, BLEDGE)
    W.CIRC.append((x, z, 0.12, y - 1, y + 3))

# ---------------------------------------------------------------- the grid: what is lowered, the lids, the street in front
def grid_work():
    D, g = G['D'], G['g']; cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    lines = [LineString(G['eth'].P), LineString(G['eth'].B), LineString(KERB_W[:TIP + 1]), LineString(MEDIAN_W)]
    zp = unary_union([l.buffer(REACH) for l in lines]).intersection(G['clip'])
    bx0, bz0, bx1, bz1 = zp.bounds
    P = lambda i, j: (x0 + i * cs, z0 + j * cs); tris = {}; prep = shapely.prepared.prep(zp); inside = shapely.prepared.prep(G['clip'].buffer(0.01))
    for j in range(int((bz0 - z0) // cs) - 1, int((bz1 - z0) // cs) + 2):
        for i in range(int((bx0 - x0) // cs) - 1, int((bx1 - x0) // cs) + 2):
            A, Bc, C, Dd = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
            for k, q in ((0, (A, Bc, C)), (1, (A, C, Dd))):
                T = Polygon([P(*p) for p in q])
                if prep.intersects(T): tris[(i, j, k)] = (q, inside.contains(T))
    adj = {}
    for q, whole in tris.values():
        for p in q: adj[p] = adj.get(p, 0) + (1 if whole else 7)
    R = shapely.prepared.prep(G['RAISED'])
    newh = {}
    for p, n in adj.items():
        if n != 6 or not R.contains(Point(*P(*p))): continue   # behind a face, its six triangles in the stretch: down to the street
        x, z = P(*p); d, fx, fz, nrm = min(nearest(x, z, G['eth'].P), nearest(x, z, KERB_W[:TIP + 1]), key=lambda t: t[0])
        h = street(fx + nrm[0] * 0.8, fz + nrm[1] * 0.8) - 0.05; v = g[p[1] * nx + p[0]]
        if v == v and h < v - 1e-3: newh[p] = h
    print('  grid: %d triangles changed, %d points lowered' % (len(tris), len(newh)))
    return {k: q for k, (q, whole) in tris.items()}, set(newh), newh

def lids(tris, low, bodies):
    """the levels' triangles: the changed grid's triangles behind the faces (within the stretch), less the wall; each corner on its
    level, where it is a grid point kept, the terrain's own; split by what lies there (the ETH's garden, the median's bed, the
    upper road)"""
    D, g = G['D'], G['g']; cs, x0, z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    P = lambda i, j: (x0 + i * cs, z0 + j * cs)
    area = G['RAISED'].intersection(G['clip'])
    order = [('plant', G['med']), ('asphalt', G['upper']), ('lawn', G['east'])]
    out = {k: [] for k, _ in order}; cut = []
    for key, q in tris.items():
        T = Polygon([P(*p) for p in q]); part = T.intersection(area)
        if part.is_empty or part.area < 1e-6: continue
        cut += tris2d(part)
        part = part.difference(bodies)
        if part.is_empty or part.area < 1e-5: continue
        corners = [(P(*p), p) for p in q]
        def height(x, z, ref):
            for (cx, cz), p in corners:
                if abs(cx - x) < 1e-6 and abs(cz - z) < 1e-6: return g[p[1] * nx + p[0]] if p not in low else level_h(x, z, ref)
            for (a, pa), (b, pb) in ((corners[0], corners[1]), (corners[1], corners[2]), (corners[2], corners[0])):
                if pa in low or pb in low: continue
                d, t, sd = seg_dist(x, z, a, b)
                if d < 1e-5: return g[pa[1] * nx + pa[0]] + (g[pb[1] * nx + pb[0]] - g[pa[1] * nx + pa[0]]) * t
            return level_h(x, z, ref)
        rest = part
        for k, region in order:
            sub = rest.intersection(region); rest = rest.difference(region)
            for pg in polys(sub):
                for t in tris2d(pg):
                    c = (sum(p[0] for p in t) / 3, sum(p[1] for p in t) / 3)
                    out[k].append([(p[0], height(p[0], p[1], c), p[1]) for p in t])
            if rest.is_empty: break
    print('  lids:', ', '.join('%s %d' % (k, len(v)) for k, v in out.items()), '; cut', len(cut))
    return out, cut

def street_front(g2, bodies, lidded):
    """the street in front of the faces: the survey's road (and the gutter between it and the pavement's kerb) as 'ctr', under
    every other layer, and the forecourt as 'walk'; the upper road where no lid lies (UPPER_W: OpenStreetMap has only a footway
    over lawn there) as 'asphalt'; laid on the terrain as the game has it (each piece within one triangle of the grid, its corners
    at terrainAt's heights); OpenStreetMap maps only the carriageway's middle"""
    D = G['D']; at = terrain(D, g2); cs, x0, z0 = D['cs'], D['x0'], D['z0']; cov = G['cov']
    area = G['clip'].difference(G['RAISED']).difference(bodies.buffer(0.02)).difference(G['walk']).difference(G['bed'])
    hus = cov['hus'].intersection(Polygon(HUS['box'])).difference(Polygon(HUS['run']).buffer(0.3)).difference(Polygon(HUS['station']).buffer(0.05)) \
        .difference(LineString(HUS['steps']).buffer(0.8, cap_style=2))
    want = {'ctr': cov['roads'].union(G['gutter']).intersection(area), 'walk': cov['fore'].union(hus).difference(cov['roads']).intersection(area),
            'asphalt': G['upperA'].difference(lidded).difference(G['sv'])}
    out = {'ctr': [], 'walk': [], 'asphalt': []}
    for k, part in want.items():
        part = part.buffer(0)
        if part.is_empty: continue
        bx0, bz0, bx1, bz1 = part.bounds
        for j in range(int((bz0 - z0) // cs), int((bz1 - z0) // cs) + 1):
            for i in range(int((bx0 - x0) // cs), int((bx1 - x0) // cs) + 1):
                Ax, Az = x0 + i * cs, z0 + j * cs
                for q in (((Ax, Az), (Ax + cs, Az), (Ax + cs, Az + cs)), ((Ax, Az), (Ax + cs, Az + cs), (Ax, Az + cs))):
                    for pg in polys(Polygon(q).intersection(part)):
                        for t in tris2d(pg):
                            c = (sum(p[0] for p in t) / 3, sum(p[1] for p in t) / 3)
                            out[k].append([(p[0], at(p[0] + (c[0] - p[0]) * 1e-4, p[1] + (c[1] - p[1]) * 1e-4), p[1]) for p in t])
        G['front_' + k] = part
    print('  in front:', ', '.join('%s %d' % (k, len(v)) for k, v in out.items()))
    return out

# ---------------------------------------------------------------- paint
PAINT, TEXTS = [], []
def paint():
    a, b = ZEBRA['a'], ZEBRA['b']; ux, uz = b[0] - a[0], b[1] - a[1]; L = math.hypot(ux, uz); ux, uz = ux / L, uz / L
    q = G['line'].along((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 990, 1020); _, _, dx, dz = G['line'].at(q[1])   # the bars along the road
    h = ZEBRA['len'] / 2; s = 0.25
    while s + ZEBRA['w'] / 2 < L:   # bars half a metre wide and apart, as the game paints OpenStreetMap's zebras
        cx, cz = a[0] + ux * s, a[1] + uz * s; w2 = ZEBRA['w'] / 2
        PAINT.append((YELLOW, [(cx - ux * w2 - dx * h, cz - uz * w2 - dz * h), (cx + ux * w2 - dx * h, cz + uz * w2 - dz * h),
                               (cx + ux * w2 + dx * h, cz + uz * w2 + dz * h), (cx - ux * w2 + dx * h, cz - uz * w2 + dz * h)])); s += ZEBRA['step']
    for (p, q2) in LINES:
        ux, uz = q2[0] - p[0], q2[1] - p[1]; L = math.hypot(ux, uz); ux, uz = ux / L, uz / L; nx, nz = -uz, ux; w = 0.06
        for k in range(int(math.ceil(L / 4))):   # in pieces (the paint is draped on the ground, convex pieces)
            t0, t1 = L * k / math.ceil(L / 4), L * (k + 1) / math.ceil(L / 4); A = (p[0] + ux * t0, p[1] + uz * t0); Bp = (p[0] + ux * t1, p[1] + uz * t1)
            PAINT.append((YELLOW, [(A[0] + nx * w, A[1] + nz * w), (Bp[0] + nx * w, Bp[1] + nz * w), (Bp[0] - nx * w, Bp[1] - nz * w), (A[0] - nx * w, A[1] - nz * w)]))
        e = 0.45
        PAINT.append((YELLOW, [(p[0] - ux * 0.12 + nx * e, p[1] - uz * 0.12 + nz * e), (p[0] + nx * e, p[1] + nz * e), (p[0] - nx * e, p[1] - nz * e), (p[0] - ux * 0.12 - nx * e, p[1] - uz * 0.12 - nz * e)]))
    (p, q2) = LINES[0]; ux, uz = q2[0] - p[0], q2[1] - p[1]; L = math.hypot(ux, uz); d = (ux / L, uz / L)
    for k, s in enumerate(TEXT['lines']):   # FEUERWEHR farthest along the way in: read top down by a driver coming in
        o = (1 - k) * TEXT['gap']; TEXTS.append((s, TEXT['at'][0] + d[0] * o, TEXT['at'][1] + d[1] * o, d[0], d[1], TEXT['h'], TEXT['w'], YELLOW))

# ---------------------------------------------------------------- main
def main():
    setup(); rnd = random.Random(6170)
    fe = G['eth']; bodies = fe.body()
    M, Md = Mesh(), Mesh()   # what casts shadows (the wall, kerbs, slabs, the hedge, posts, the tree), the detail on the wall (stones, ivy: none)
    pavements(M, rnd)
    on_front = lambda x, z: street(x, z) + (0.3 if G['bed'].buffer(0.05).contains(Point(x, z)) else 0.13 if G['walk'].buffer(0.05).contains(Point(x, z)) else 0.0)
    S = levels(fe, on_front); wall(M, Md, fe, S, rnd); balustrade(M, fe, S); ivy(Md, fe, [st for st in S if st['seg'] >= PIER - 1], rnd)
    print('  eth    %5.1f m, front %.2f..%.2f, top %.2f..%.2f' % (sum(fe.L(i) for i in range(len(fe.P) - 1)), min(s['gf'] for s in S), max(s['gf'] for s in S), min(s['top'] for s in S), max(s['top'] for s in S)))
    # the kerb along the carriageway's west edge: the median's, then the forecourt's (lowered at the zebra's end)
    za = Point(*ZEBRA['a'])
    kerb_run(M, KERB_W, street, lo=lambda x, z: za.distance(Point(x, z)) < LOWER, w=0.22, up=0.15)
    hedge(M, rnd); hornbeam(M, rnd); step_wall(M)
    for x, z in LAMPS: lamp(M, x, z)
    Lf = LineString(KERB_W[TIP:][::-1])   # the forecourt's kerb from its north end
    for u in BOLLARDS:
        p = Lf.interpolate(u); d = nearest(p.x, p.y, KERB_W); x, z = p.x - d[3][0] * 0.45, p.y - d[3][1] * 0.45; bollard(M, x, z, street(x, z))
    if not G['sv'].contains(Point(*SIGN)): signpost(M, *SIGN, street(*SIGN))
    # bushes on the ETH's garden behind its wall (the ivy comes over from them)
    for i in range(PIER, len(fe.P) - 1):
        L = fe.L(i); s = rnd.uniform(0.4, 1.5)
        while s < L - 0.4:
            u = s / L; bx, bz = fe.B[i][0] + (fe.B[i + 1][0] - fe.B[i][0]) * u, fe.B[i][1] + (fe.B[i + 1][1] - fe.B[i][1]) * u
            n = fe.N[i]; d = rnd.uniform(0.8, 1.6); x, z = bx - n[0] * d, bz - n[1] * d
            if G['clip'].contains(Point(x, z)): W.PLANTS.append((x, garden_h(x, z), z, 2, rnd.uniform(0.9, 1.5)))
            s += rnd.uniform(1.8, 3.2)
    paint()
    tris, low, newh = grid_work()
    lid, cut = lids(tris, low, bodies)
    g2 = list(G['g'])
    for p, h in newh.items(): g2[p[1] * G['D']['nx'] + p[0]] = h
    lidded = unary_union([Polygon(t) for t in cut]).buffer(0.001)
    front = street_front(g2, bodies, lidded)
    # OpenStreetMap's layers give way under the pavement and the bed too (its sidewalk ran under them and out into the gutter)
    for pg in polys(G['walk'].union(G['bed']).union(G['gutter']).buffer(0.03).intersection(G['clip']).difference(G['RAISED'])): cut += tris2d(pg)
    for pg in polys(G['front_asphalt'].buffer(0.02).difference(lidded)): cut += tris2d(pg)   # and under the upper road's asphalt
    print('  plants %d, paint %d, colliders %d + %d, walks %d' % (len(W.PLANTS), len(PAINT), len(W.BOX), len(W.CIRC), len(WALKS)))
    export([(M.done(), 1), (Md.done(), 0)], newh, lid, front, cut, tris)
    if opt.get('render') or opt.get('blend'):
        sc = scene([M.bm, Md.bm], g2, lid, front)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend'])); print('saved', opt['blend'])
        if opt.get('render'): render(sc, opt['render'])

def export(shells, newh, lid, front, cut, tris):
    D = G['D']; o = (184, 40, -410)
    b64 = lambda b: base64.b64encode(b).decode(); cm = lambda v: int(round(v * 100))
    out = {'o': list(o), 'pal': PAL, 'shells': [], 'kits': {}, 'cast': [], 'put': {}}; ntri = 0
    for bm, cast in shells:
        V, I, C = tris_of(bm, lambda c: (c.x - o[0], c.z - o[1], -c.y - o[2]), 100)
        assert len(V) < 65536 and max(abs(c) for v in V for c in v) < 32767, (len(V),)
        out['shells'].append({'v': b64(struct.pack('<%dh' % (3 * len(V)), *[c for v in V for c in v])), 'i': b64(struct.pack('<%dH' % len(I), *I)), 'c': b64(bytes(C)), 'cast': cast})
        ntri += len(C); print('  shell%s %6d tris, %d verts' % (' (casts)' if cast else '', len(C), len(V)))
    nx = D['nx']; tri9 = lambda v: b64(struct.pack('<%dh' % (9 * len(v)), *[cm(c) - cm(oo) for t in v for p in t for c, oo in zip(p, o)]))
    tri6 = lambda v: b64(struct.pack('<%dh' % (6 * len(v)), *[c for t in v for p in t for c in (cm(p[0] - o[0]), cm(p[1] - o[2]))]))
    out['low'] = sorted([p[1] * nx + p[0], cm(h)] for p, h in newh.items())
    out['lid'] = {k: tri9(v) for k, v in lid.items() if v}
    out['front'] = {k: tri9(v) for k, v in front.items() if v}
    out['cut'] = tri6(cut)
    P = lambda i, j: (D['x0'] + i * D['cs'], D['z0'] + j * D['cs'])
    out['zone'] = tri6([[P(*p) for p in q] for q in tris.values()])
    out['box'] = [[cm(x), cm(z), cm(hx), cm(hz), int(round(yaw * 1e4)), cm(y0), cm(y1)] for x, z, hx, hz, yaw, y0, y1 in W.BOX]
    out['circ'] = [[cm(x), cm(z), cm(r), cm(y0), cm(y1)] for x, z, r, y0, y1 in W.CIRC]
    out['plants'] = [[cm(x), cm(y), cm(z), k, int(round(s * 100))] for x, y, z, k, s in W.PLANTS]
    out['walks'] = [[[c for p in r for c in (cm(p[0]), cm(p[1]))], cm(u)] for r, u in WALKS]
    out['paint'] = [[col] + [c for p in pts for c in (cm(p[0]), cm(p[1]))] for col, pts in PAINT]
    out['text'] = [[s, cm(x), cm(z), int(round(dx * 1e4)), int(round(dz * 1e4)), cm(h), cm(w), col] for s, x, z, dx, dz, h, w, col in TEXTS]
    print('triangles', ntri, '+ lids', sum(len(v) for v in lid.values()), '+ front', sum(len(v) for v in front.values()))
    head = ('// The Zürich city map\'s corner from Tannenstrasse into Leonhardstrasse and the cut to the ETH Link (the ETH\'s wall, the median\'s\n'
            '// hedge, the pavements, the zebra, the upper road\'s paint), generated by tools/zh2_leonhard.py in Blender from Stadt Zürich\'s\n'
            '// official survey, SWISSIMAGE, swissALTI3D and swissSURFACE3D. Do not edit by hand. Format: see the tool\'s header.\n'
            '// Data © Stadt Zürich (Open Government Data), © swisstopo.\n')
    js = head + 'const ZH2_LH = ' + json.dumps(out, separators=(',', ':'), ensure_ascii=False) + ';\n'
    open(OUT, 'w', encoding='utf-8').write(js); print('wrote', OUT, len(js), 'bytes')

# ---------------------------------------------------------------- Blender scene (for --render and --blend)
def scene(shells, g2, lid, front):
    D = G['D']; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; mats = []
    extra = {'ground': '#7d8a5a', 'asphalt': '#6c6e71', 'lawn': '#6f8f4a', 'plant': '#4f5f33', 'ctr': '#5f6164', 'walk': '#8b8c8d', 'mark': YELLOW, 'plants': '#3d6130'}
    for hx in PAL + list(extra.values()):
        m = bpy.data.materials.new(hx); m.use_nodes = True; c = tuple(int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5))
        lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
        bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = lin + (1,); bs.inputs['Roughness'].default_value = 0.85
        mats.append(m)
    EX = {k: len(PAL) + i for i, k in enumerate(extra)}
    def obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me)
        for m in mats: me.materials.append(m)
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
    for k, bm in enumerate(shells): obj('shell%d' % k, bm.copy())
    gb = bmesh.new(); V = {}; cs, X0, Z0, nx = D['cs'], D['x0'], D['z0'], D['nx']
    I = range(int((140 - X0) // cs), int((222 - X0) // cs)); J = range(int((-466 - Z0) // cs), int((-360 - Z0) // cs))
    for i in I:
        for j in J:
            y = g2[j * nx + i]
            if y == y: V[(i, j)] = gb.verts.new(B((X0 + i * cs, y, Z0 + j * cs)))
    road = G['cov']['roads']
    for i in I:
        for j in J:
            for q in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))):
                if all(p in V for p in q):
                    c = Polygon([(X0 + p[0] * cs, Z0 + p[1] * cs) for p in q]).centroid
                    try: f = gb.faces.new([V[p] for p in q]); f.material_index = EX['ctr'] if road.contains(c) else EX['ground']
                    except ValueError: pass
    for f in gb.faces:
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
    obj('terrain', gb)
    lb = bmesh.new(); at2 = terrain(D, g2)
    def put(pts, m, lift):
        try: f = lb.faces.new([lb.verts.new(B((p[0], p[1] + lift, p[2]))) for p in pts]); f.material_index = m; f.normal_update()
        except ValueError: return
        if f.normal.z < 0: f.normal_flip()
    for k, ts in lid.items():
        for t in ts: put(t, EX[k], 0.05)
    for k, ts in front.items():
        for t in ts: put(t, EX[k], 0.03)
    for col, pts in PAINT:
        put([(x, max(at2(x, z), lid_at(lid, x, z)), z) for x, z in pts], EX['mark'], 0.08)
    obj('lids', lb)
    pb = bmesh.new()
    for x, y, z, k, s in W.PLANTS:
        r = (0.25, 0.45, 0.8)[k] * s
        g = bmesh.ops.create_icosphere(pb, subdivisions=1, radius=r, matrix=Matrix.Translation(B((x, y + r * 0.7, z))))
        for f in {f for v in g['verts'] for f in v.link_faces}: f.material_index = EX['plants']
    obj('plants', pb)
    return sc

def lid_at(lid, x, z):
    for ts in lid.values():
        for t in ts:
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = t; d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
            if abs(d) < 1e-12: continue
            l0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d; l1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; l2 = 1 - l0 - l1
            if min(l0, l1, l2) >= -1e-6: return l0 * ay + l1 * by + l2 * cy
    return -1e9

def render(sc, out):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.85, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; sun.angle = 0.03; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(40), 0, math.radians(200))
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = int(opt.get('samples', 16)); sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900; sc.view_settings.view_transform = 'Standard'
    os.makedirs(out, exist_ok=True)
    Gp = lambda x, y, z: (x, -z, y)
    views = {  # eye and target in the map's frame, lens
        'mouth': (Gp(174.5, 45.5, -443), Gp(181, 42, -412), 20),     # from the corner into the cut (the Street View's place)
        'oblique': (Gp(176, 62, -366), Gp(178, 41, -420), 24),      # from over the portal back up to the corner (Google Earth's view, turned round)
        'top': (Gp(181, 100, -411), Gp(181.5, 42, -410.9), 26),
        'cut': (Gp(181.6, 42.9, -416), Gp(187.5, 40.6, -386), 22),     # in the cut, down towards the portal
    }
    for name, (eye, tgt, lens) in views.items():
        if opt.get('views') and name not in opt['views'].split(','): continue
        co.location = Vector(eye); co.rotation_euler = (Vector(tgt) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

if __name__ == '__main__': main()
