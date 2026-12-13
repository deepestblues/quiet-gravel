#!/usr/bin/env python3
"""The Zürich city map's measured layer: builds src/c9_zurich2_sv.js for the stretches of the route listed in
tools/zurich2/survey.json, from open data only (no Google Earth):

  - the city's official survey (Stadt Zürich, amtliche Vermessung): every surface (carriageway, pavement, island, path,
    yard, garden, building), the walls, the stairs and their steps, the tram rails;
  - the city's tree inventory (Grün Stadt Zürich, Bauminventar) and tree register (Baumkataster: crown diameters);
  - swisstopo's SWISSIMAGE 10 cm: the road paint (lines, dashes, zebras, lettering, arrows, red and yellow surfaces) found
    on the carriageways, and the bushes and hedges in the gardens.

  python3 tools/zh2_survey.py extract <wfs dir> data/zurich/av-route.json.gz   the committed extract from the WFS downloads
  python3 tools/zh2_survey.py build [--png <dir>]   writes src/c9_zurich2_sv.js (and, with --png, checking pictures)

Stretches that touch are measured together as one group (A and B); a group of its own (C) is measured on its own (its
photo's window, its statistics) and written after the groups before it, so adding a stretch changes nothing built before.
  python3 tools/zh2_survey.py check                 the scale check: known distances in the scene against the survey

Everything is in the game's frame (tools/zurich2/frame.json: x = E - E0, z = N0 - N, metres), coordinates in the output
in decimetres. Needs Python 3 with NumPy, Pillow, OpenCV (opencv-python-headless) and Shapely 2.1 or later; the
orthophoto's tiles come through tools/zh2_ortho.py (cached in data/zurich/raw/ortho/), the inventory from
data/zurich/raw/bauminventar/data.gpkg (sh data/zurich/fetch.sh unpacks it). Data: © Stadt Zürich (Open Government
Data), © swisstopo (SWISSIMAGE)."""
import gzip, json, math, os, re, sqlite3, struct, sys
import numpy as np, cv2, shapely
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, MultiLineString, Point, box, GeometryCollection
from shapely.ops import unary_union, linemerge, substring
from shapely import affinity

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import zh2_ortho as ORTHO
FRAME = json.load(open(os.path.join(ROOT, 'tools', 'zurich2', 'frame.json')))
CONF = json.load(open(os.path.join(ROOT, 'tools', 'zurich2', 'survey.json')))
E0, N0 = FRAME['E0'], FRAME['N0']
TOGAME = [1, 0, 0, -1, -E0, N0] # shapely's affine: x' = E - E0, y' = N0 - N (the game's z)

# ---- the extract kept in git: the survey's layers the map uses, coordinates in cm (LV95) ----
KEEP = {
  'av_bo_boflaeche_a': None, # every surface
  'av_ei_flaechenelement_a': ('Mauer.Mauer', 'wichtige_Treppe', 'Unterstand', 'Brunnen'),
  'av_ei_linienelement': ('Bahngeleise', 'wichtige_Treppe', 'Mauer.Mauer'),
}
def rings_of(g):
    t, c = g['type'], g['coordinates']
    if t == 'Polygon': return [c]
    if t == 'MultiPolygon': return c
    if t == 'LineString': return [[c]]
    if t == 'MultiLineString': return [[l] for l in c]
    return []
def cm(ring): return [v for q in ring for v in (round(q[0] * 100) - E0 * 100, round(q[1] * 100) - N0 * 100)]

def extract(src, out):
    X = {'about': 'Stadt Zürich, amtliche Vermessung (WFS Amtliche_Vermessung_Stadt_Zuerich) and Baumkataster (WFS Baumkataster), '
         'downloaded 2026-12-05 over LV95 E 2683400-2684400, N 1247300-1248150; coordinates in cm from E0, N0 '
         '(tools/zurich2/frame.json). © Stadt Zürich, Open Government Data.', 'E0': E0, 'N0': N0}
    for L, kinds in KEEP.items():
        d = json.load(open(os.path.join(src, L + '.json'))); rows = []
        for f in d['features']:
            k = f['properties'].get('art_txt')
            if kinds and k not in kinds: continue
            for poly in rings_of(f['geometry']): rows.append([k, f['properties'].get('objid')] + [cm(r) for r in poly])
        X[L] = rows
    d = json.load(open(os.path.join(src, 'baumkataster_baumstandorte.json')))
    X['bk'] = [[f['properties']['baumnummer'], f['properties'].get('baumnamelat') or '', f['properties'].get('kronendurchmesser') or 0,
                f['properties'].get('kategorie') or ''] + cm([f['geometry']['coordinates']]) for f in d['features']]
    with gzip.GzipFile(out, 'wb', 9, mtime=0) as g: g.write(json.dumps(X, separators=(',', ':')).encode())
    print('wrote', out, os.path.getsize(out), 'bytes')

def load_av():
    X = json.load(gzip.open(os.path.join(ROOT, 'data', 'zurich', 'av-route.json.gz')))
    pt = lambda a: [((a[k] / 100), -(a[k + 1] / 100)) for k in range(0, len(a), 2)] # cm from E0, N0 -> game x, z
    out = {}
    for L in KEEP:
        out[L] = []
        for row in X[L]:
            k, oid, rings = row[0], row[1], [pt(r) for r in row[2:]]
            out[L].append((k, oid, rings))
    out['bk'] = {r[0]: (r[1], r[2], r[3], r[4] / 100, -r[5] / 100) for r in X['bk']}
    return out

# ---- the route (from the terrain's generated file) and the stretches this builds ----
def route():
    s = open(os.path.join(ROOT, 'src', 'c9_zurich2_dem.js')).read()
    return LineString([(p[0], p[1]) for p in json.loads(re.search(r'route: (\[\[.*?\]\]),', s).group(1))])

def zones_of(R):
    """the stretches as zones: one per group of stretches that touch (A and B; C), each measured on its own (its photo's
    window and statistics, its lists) and written after the ones before it, so a stretch added later changes nothing in
    those built before; each its stretches' union less the areas kept that reach it. -> [(ids, zone)]"""
    groups = []
    for S in CONF['sections']:
        own = ([substring(R, S['s0'], S['s1']).buffer(S['half'], cap_style='flat', join_style='round')] if 's0' in S else []) + [Polygon(e) for e in S.get('extra', [])] # no s0: its extra alone
        U = unary_union(own); hit = [g for g in groups if unary_union(g[1]).intersects(U)]
        for g in hit: groups.remove(g)
        groups.append([[i for g in hit for i in g[0]] + [S['id']], [q for g in hit for q in g[1]] + own])
    out = []
    for ids, parts in groups:
        Z = unary_union(parts)
        for b in CONF['keep']:
            K = Polygon(b['poly']) if 'poly' in b else substring(R, b['s0'], b['s1']).buffer(b['half'], cap_style='flat') if 's0' in b else box(*b['box'])
            if K.intersects(Z): Z = Z.difference(K)
        out.append((''.join(ids), Z.buffer(0)))
    return out

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    if isinstance(g, (MultiPolygon, GeometryCollection)): return [p for q in g.geoms for p in polys(q)]
    return []
def lines(g):
    if g.is_empty: return []
    if isinstance(g, LineString): return [g]
    if isinstance(g, (MultiLineString, GeometryCollection)): return [p for q in g.geoms for p in lines(q)]
    return []
def dm(coords): return [int(round(v * 10)) for q in coords for v in (q[0], q[1])]

# the survey's surfaces -> the map's ground kinds
def kind_of(t):
    if t == 'befestigt.Strasse_Weg.Strasse': return 'road'
    if t == 'befestigt.Trottoir': return 'walk'
    if t == 'befestigt.Verkehrsinsel': return 'isle'
    if t.startswith('befestigt.Strasse_Weg.'): return 'path' # Velo_Fussweg, Fussweg, ...
    if t == 'befestigt.uebrige_befestigte.Parkplatz': return 'park'
    if t.startswith('befestigt.Bahn'): return 'yard'
    if t.startswith('befestigt.Wasserbecken'): return 'pool'
    if t.startswith('befestigt.'): return 'yard' # Hausumschwung, Platz, ...
    if t.startswith('humusiert.uebrige_humusierte.Verkehrsteiler'): return 'green'
    if t.startswith('humusiert.'): return 'lawn'
    if t.startswith('bestockt.'): return 'lawn'
    if t.startswith('Gebaeude'): return 'bld'
    if t.startswith('Gewaesser'): return 'pool'
    return 'yard'
RAISED = {'walk', 'isle', 'green'} # a kerb stands where these meet the carriageway (lowered where it meets a path, yard or car park)

# ---- road paint from SWISSIMAGE ----
def paint(Z, roads, rails, year, pngdir, alt_year=None):
    """the paint on the carriageways in the 10 cm orthophoto: white, yellow and red, each a set of polygons (dm)"""
    x0, z0, x1, z1 = [math.floor(v) for v in Z.bounds[:2]] + [math.ceil(v) for v in Z.bounds[2:]]
    img = ORTHO.game_window(x0, z0, x1, z1, year); H, W = img.shape[:2]
    alt = ORTHO.game_window(x0, z0, x1, z1, alt_year) if alt_year else None
    P = lambda q: (int(round((q[0] - x0) * 10)), int(round((q[1] - z0) * 10)))
    def fill(mask, geoms, val):
        for p in polys(geoms):
            cv2.fillPoly(mask, [np.array([P(q) for q in p.exterior.coords], np.int32)], val)
            for h in p.interiors: cv2.fillPoly(mask, [np.array([P(q) for q in h.coords], np.int32)], 0 if val else 255)
    road = np.zeros((H, W), np.uint8); fill(road, roads.buffer(-0.12), 255) # inside the kerbs
    rail = np.zeros((H, W), np.uint8)
    for l in rails: # the survey's lines are the tracks' axes: the rails are 0.5 m either side (metre gauge; the grooves measured in the
        for o in (-0.5, 0.5): # photo at -0.47/+0.52 on Rämistrasse), each masked 0.25 m either side (their glint in shadow reads as a line)
            for q in lines(l.offset_curve(o)): cv2.polylines(rail, [np.array([P(v) for v in q.coords], np.int32)], False, 255, 5)
    def marks(img):
        hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV); g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
        th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32)
        big = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))).astype(np.float32)
        bg = cv2.medianBlur(g, 41).astype(np.float32)
        rel, relb = th / (bg + 12), big / (bg + 12) # how much brighter than the asphalt round it: thin marks, and wide ones (zebras, letters)
        S, V, Hh = hsv[..., 1], hsv[..., 2], hsv[..., 0]
        # under bare branches the sunlit asphalt between their shadows is brighter than the shadowed asphalt round it, as paint is:
        # where light and shadow mix within 1.5 m, only what is brighter than sunlit asphalt (Ls, the carriageway's 80th percentile)
        # counts as paint; in plain sun or a building's plain shadow, what is brighter than the asphalt round it
        Ls = float(np.percentile(g[road > 0], 80)); sun = (cv2.blur(g, (5, 5)) > 0.6 * Ls).astype(np.float32); mix = cv2.blur(sun, (31, 31))
        dapple = (mix > 0.12) & (mix < 0.88)
        bright = ~dapple | (g.astype(np.float32) > 1.25 * Ls)
        dif = g.astype(np.float32) - bg; Sbg = cv2.medianBlur(S, 41).astype(np.float32) # brighter than the asphalt round it (4 m); its colour
        white = (S < 40) & (dif > np.maximum(22, 0.2 * bg)) & (big > 18) & bright
        yellow = (Hh >= 18) & (Hh <= 36) & (S > 38) & (S.astype(np.float32) > Sbg + 20) & (dif > 12) # Zürich's yellow, faded to 50-90 saturation
        Ri, Gi, Bi = [img[..., k].astype(np.float32) for k in range(3)]
        red = (Ri - Gi > 22) & ((Ri - (Gi + Bi) / 2) / ((Ri + Gi + Bi) / 3 + 1) > 0.18) & (V > 50) # the red bike lanes, faded: redness 0.27-0.46 (asphalt 0.05)
        return white, yellow, red, g, Ls
    white, yellow, red, g, Ls = marks(img)
    if alt is not None:
        # where this year's picture has the carriageway in a building's deep shadow (over 3 m: under 45 % of sunlit asphalt)
        # and the other year's has it in sun, the marks are read from the other year (Tannenstrasse under the ETH in spring)
        w2, y2, r2, g2, Ls2 = marks(alt)
        swap = (cv2.blur(g.astype(np.float32), (31, 31)) < 0.45 * Ls) & (cv2.blur(g2.astype(np.float32), (31, 31)) > 0.6 * Ls2) & (road > 0)
        swap = cv2.morphologyEx(swap.astype(np.uint8), cv2.MORPH_OPEN, np.ones((21, 21), np.uint8)) > 0 # whole stretches, not specks
        white, yellow, red = np.where(swap, w2, white), np.where(swap, y2, yellow), np.where(swap, r2, red)
        paint.swapped = float(swap.sum()) / 100
    on = (road > 0) & (rail == 0)
    out = {}; dropped = []
    for name, m in (('w', white), ('y', yellow), ('r', red)):
        m = (m & on).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
        keep = np.zeros_like(m)
        for k in range(1, n):
            a = st[k, cv2.CC_STAT_AREA]
            if a < (40 if name == 'r' else 12): continue # specks: 0.12 m² (a short dash is 0.3)
            ys, xs = np.where(lab[st[k, 1]: st[k, 1] + st[k, 3], st[k, 0]: st[k, 0] + st[k, 2]] == k)
            pts = np.stack([xs + st[k, 0], ys + st[k, 1]], 1).astype(np.float32)
            (cx, cy), (w, h), ang = cv2.minAreaRect(pts); lo, hi = min(w, h) / 10, max(w, h) / 10; fillr = a / max(1, w * h)
            # a car (white, red or yellow), a roof's glare: a compact blob a metre and a half or more wide
            if lo > 1.3 and fillr > 0.5 and name != 'r' and hi < 6: dropped.append((name, cx / 10 + x0, cy / 10 + z0, lo, hi)); continue
            # a blob, not a stroke: wider than any line or bar and shorter than a letter (Zürich's 30 is about 1.6 m tall) (glare, a white car under a tree)
            if name == 'w' and lo > 0.45 and hi < 1.4 and fillr < 0.8: dropped.append((name, cx / 10 + x0, cy / 10 + z0, lo, hi)); continue
            if name == 'r' and lo > 1.4 and hi < 5.5 and fillr > 0.6: dropped.append((name, cx / 10 + x0, cy / 10 + z0, lo, hi)); continue
            keep[lab == k] = 255
        # straight strokes (dashes, zebra bars, short lines: under 0.8 m wide, 2.5 times as long, filling their box) become clean
        # rectangles, and the pieces of one stroke a shadow broke (on one line, the same width, under 1.2 m apart) one rectangle;
        # letters, arrows, symbols and curved lines keep their traced outline
        n, lab, st, _ = cv2.connectedComponentsWithStats(keep, 8); bars, other = [], np.zeros_like(keep)
        for k in range(1, n):
            ys, xs = np.where(lab == k); pts = np.stack([xs, ys], 1).astype(np.float32); (cx, cy), (w, h), ang = cv2.minAreaRect(pts)
            if w < h: w, h, ang = h, w, ang + 90 # w: along it
            lo, hi, fillr = (h + 1) / 10, (w + 1) / 10, len(xs) / max(1, (w + 1) * (h + 1))
            if lo < 0.8 and hi > 2.5 * lo and fillr > 0.5: bars.append([cx, cy, w + 1, h + 1, math.radians(ang)])
            else: other[lab == k] = 255
        merged = True
        while merged:
            merged = False
            for i in range(len(bars)):
                for j in range(i + 1, len(bars)):
                    A, B = bars[i], bars[j]; ux, uy = math.cos(A[4]), math.sin(A[4])
                    if abs(math.sin(B[4] - A[4])) > 0.1 or abs(A[3] - B[3]) > 2.5: continue
                    dx, dy = B[0] - A[0], B[1] - A[1]
                    if abs(-uy * dx + ux * dy) > 1.5: continue # off its line (0.15 m)
                    t = ux * dx + uy * dy; e0, e1 = min(-A[2] / 2, t - B[2] / 2), max(A[2] / 2, t + B[2] / 2)
                    if abs(t) - (A[2] + B[2]) / 2 > 12: continue # more than 1.2 m apart
                    m = (e0 + e1) / 2; bars[i] = [A[0] + ux * m, A[1] + uy * m, e1 - e0, (A[3] * A[2] + B[3] * B[2]) / (A[2] + B[2]), A[4]]; del bars[j]; merged = True; break
                if merged: break
        res = []
        to = lambda r: [(x0 + (q[0] + 0.5) / 10, z0 + (q[1] + 0.5) / 10) for q in r]
        for cx, cy, w, h, a_ in bars:
            ux, uy = math.cos(a_), math.sin(a_)
            res.append([to([(cx + ux * su * w / 2 - uy * sv * h / 2, cy + uy * su * w / 2 + ux * sv * h / 2) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))])])
        keep[:] = 0; keep[other > 0] = 255
        for cx, cy, w, h, a_ in bars: cv2.fillPoly(keep, [np.array([(cx + math.cos(a_) * su * w / 2 - math.sin(a_) * sv * h / 2, cy + math.sin(a_) * su * w / 2 + math.cos(a_) * sv * h / 2) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))], np.int32)], 255)
        cs, hier = cv2.findContours(other, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        for i, c in enumerate(cs):
            if hier[0][i][3] != -1: continue # holes: with their outer ring below
            ring = cv2.approxPolyDP(c, 0.7, True)[:, 0, :]
            if len(ring) < 3: continue
            holes = []; j = hier[0][i][2]
            while j != -1:
                h = cv2.approxPolyDP(cs[j], 0.7, True)[:, 0, :]
                if len(h) >= 3 and cv2.contourArea(h) > 6: holes.append(h)
                j = hier[0][j][0]
            res.append([to(ring)] + [to(h) for h in holes])
        out[name] = res
        if pngdir:
            vis = img[:, :, ::-1].copy() // 3; vis[keep > 0] = {'w': (255, 255, 255), 'y': (0, 220, 255), 'r': (40, 40, 230)}[name]
            cv2.imwrite(os.path.join(pngdir, 'paint_%s.png' % name), vis)
    return out, dropped

# ---- the height above the ground: swissSURFACE3D (the surface: roofs, crowns, bushes) minus swissALTI3D (the ground), 0.5 m ----
def _tile(kind, e, n):
    d = os.path.join(ROOT, 'data', 'zurich', 'raw', kind)
    f = [x for x in os.listdir(d) if ('_%d-%d_' % (e, n)) in x and x.endswith('.tif')]
    if not f: raise SystemExit('missing %s tile %d-%d in %s: sh data/zurich/fetch.sh' % (kind, e, n, d))
    from PIL import Image
    return np.asarray(Image.open(os.path.join(d, sorted(f)[-1])), np.float32)
_nd = {}
def ndsm(x0, z0, x1, z1, what='ndsm'):
    """the height above the ground over the game's box (rows from z0, north), 0.5 m cells; what='dsm': the surface's own
    height in the game's frame (H - Y0), 'dtm': the ground's"""
    out = np.zeros((int(round((z1 - z0) * 2)), int(round((x1 - x0) * 2))), np.float32)
    for e in range(int((E0 + x0) // 1000), int((E0 + x1 - 1e-6) // 1000) + 1):
        for n in range(int((N0 - z1) // 1000), int((N0 - z0 - 1e-6) // 1000) + 1):
            if (e, n) not in _nd: _nd[(e, n)] = (_tile('dsm', e, n), _tile('alti', e, n))
            d, a = _nd[(e, n)]; t = d - a if what == 'ndsm' else (d if what == 'dsm' else a) - FRAME['Y0'] # rows from N = n*1000+1000 down, columns from E = e*1000
            c0, c1 = max(0, int(round((E0 + x0 - e * 1000) * 2))), min(2000, int(round((E0 + x1 - e * 1000) * 2)))
            r0, r1 = max(0, int(round((n * 1000 + 1000 - (N0 - z0)) * 2))), min(2000, int(round((n * 1000 + 1000 - (N0 - z1)) * 2)))
            if c1 <= c0 or r1 <= r0: continue
            ox, oy = int(round((e * 1000 + c0 / 2 - E0 - x0) * 2)), int(round(((N0 - z0) - (n * 1000 + 1000 - r0 / 2)) * 2))
            out[oy: oy + r1 - r0, ox: ox + c1 - c0] = t[r0:r1, c0:c1]
    return out

def bushes(Z, gardens, trees, pngdir):
    """bushes and hedges: in the gardens, where the surface stands 0.35 to 3.2 m above the ground (swissSURFACE3D minus
    swissALTI3D) and the summer picture (CONF.greenYear) is green, or the spring one (CONF.year) still is (evergreens);
    not round the trees' trunks"""
    x0, z0, x1, z1 = [math.floor(v) for v in Z.bounds[:2]] + [math.ceil(v) for v in Z.bounds[2:]]
    A = ORTHO.game_window(x0, z0, x1, z1, CONF['greenYear']).astype(np.float32); B = ORTHO.game_window(x0, z0, x1, z1, CONF['year']).astype(np.float32)
    H, W = A.shape[:2]; P = lambda q: (int(round((q[0] - x0) * 10)), int(round((q[1] - z0) * 10)))
    hg = cv2.resize(ndsm(x0, z0, x1, z1), (W, H), interpolation=cv2.INTER_NEAREST)
    gm = np.zeros((H, W), np.uint8)
    for p in polys(gardens): cv2.fillPoly(gm, [np.array([P(q) for q in p.exterior.coords], np.int32)], 255)
    for p in polys(gardens):
        for h in p.interiors: cv2.fillPoly(gm, [np.array([P(q) for q in h.coords], np.int32)], 0)
    def exg(I): r, g, b = I[..., 0], I[..., 1], I[..., 2]; return (2 * g - r - b) / (r + g + b + 1)
    ga, gb = exg(A), exg(B); la = A.mean(2)
    sm = lambda x, k: cv2.blur(x, (k, k))
    green = (sm(ga, 7) > 0.02) | (sm(gb, 9) > 0.05)
    m = ((hg > 0.35) & (hg < 3.2) & green & (gm > 0)).astype(np.uint8) * 255
    for t in trees: cv2.circle(m, P((t[0], t[1])), 9, 0, -1) # the trunk's foot stays clear
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8); res = []
    for k in range(1, n):
        if st[k, cv2.CC_STAT_AREA] < 150: continue # under 1.5 m²
        cs, _ = cv2.findContours((lab == k).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        ring = cv2.approxPolyDP(max(cs, key=cv2.contourArea), 2.5, True)[:, 0, :]
        if len(ring) < 3: continue
        poly = Polygon([(x0 + (q[0] + 0.5) / 10, z0 + (q[1] + 0.5) / 10) for q in ring]).buffer(0).intersection(gardens)
        for p in polys(poly):
            if p.area < 1.5: continue
            th = p.area / (p.length / 2) # its thickness: a hedge is a narrow strip, straight or bent
            hh = float(np.percentile(hg[cv2.fillPoly(np.zeros((H, W), np.uint8), [np.array([P(q) for q in p.exterior.coords], np.int32)], 1) > 0], 80))
            res.append(('hedge' if th < 1.6 and p.length > 10 else 'bed', p, hh))
    if pngdir:
        vis = A[:, :, ::-1].astype(np.uint8) // 2; vis[m > 0] = (60, 200, 60); vis[(hg >= 3.2) & (gm > 0)] //= 3; cv2.imwrite(os.path.join(pngdir, 'bushes.png'), vis)
    return res

# ---- trees: the inventory's (position, height, species), crown diameters from the register ----
def trees(Z, av):
    gp = os.path.join(ROOT, 'data', 'zurich', 'raw', 'bauminventar', 'data.gpkg')
    db = sqlite3.connect(gp); out = []
    for num, de, lat, status, acc, year, h, x, y in db.execute('select baumnummer, baumart_deu, baumart_lat, status, genauigkeit, pflanzjahr, hoehe, x, y from "gsz.bauminventar"'):
        gx, gz = x - E0, N0 - y
        if not Z.buffer(3).contains(Point(gx, gz)): continue
        crown, src = None, 'inv'
        if num.startswith('BK_'):
            k = av['bk'].get(num[3:])
            if k:
                if k[1]: crown = float(k[1])
                if not lat or lat == 'unbekannt': lat = k[0]
                gx, gz, src = k[3], k[4], 'bk' # the register's own position (current)
        out.append([gx, gz, h or 0, crown, lat or '', src, num])
    # the register's trees the inventory (2022) doesn't have yet
    for num, (lat, crown, cat, gx, gz) in av['bk'].items():
        if not Z.buffer(3).contains(Point(gx, gz)) or any(t[6] == 'BK_' + num for t in out): continue
        if any(math.hypot(t[0] - gx, t[1] - gz) < 1.5 for t in out): continue
        out.append([gx, gz, 0, float(crown) if crown else None, lat, 'bk', 'BK_' + num])
    # the surface model (2024) for each: its height (the highest point within 1.5 m), its crown (where the surface drops
    # under 40 % of that, by rings), and gone if nothing stands there any more
    nb = ndsm(math.floor(Z.bounds[0]) - 20, math.floor(Z.bounds[1]) - 20, math.ceil(Z.bounds[2]) + 20, math.ceil(Z.bounds[3]) + 20)
    bx, bz = math.floor(Z.bounds[0]) - 20, math.floor(Z.bounds[1]) - 20; keep, gone = [], []
    for t in out:
        i, j = int((t[0] - bx) * 2), int((t[1] - bz) * 2); w = nb[max(0, j - 3): j + 4, max(0, i - 3): i + 4]
        top = float(w.max()) if w.size else 0
        if top < 2.0: gone.append(t); continue
        t.append(top) # [7]: the surface model's height
        if not t[3]:
            r = 1.0
            while r < 9:
                ring = [nb[int(j + math.sin(a) * r * 2), int(i + math.cos(a) * r * 2)] for a in np.linspace(0, 2 * math.pi, 16, False)
                        if 0 <= int(j + math.sin(a) * r * 2) < nb.shape[0] and 0 <= int(i + math.cos(a) * r * 2) < nb.shape[1]]
                if not ring or np.mean(np.array(ring) > 0.4 * top) < 0.5: break
                r += 0.5
            t[3] = 2 * r; t.append('crown from the surface model')
        keep.append(t)
    # a tree the inventory knows no species of (TLM3D's, from the lidar): evergreen if the core of its crown is dark blue-green in the
    # bare spring picture (CONF.year: median hue 42 or more and at least 45 % dark green; a bare crown over a lawn is brown or
    # yellow-green), then a conifer ('evergreen'), else a broadleaf of no particular colour. Set by eye on section A's 32 trees
    x0, z0 = math.floor(Z.bounds[0]) - 20, math.floor(Z.bounds[1]) - 20
    img = ORTHO.game_window(x0, z0, math.ceil(Z.bounds[2]) + 20, math.ceil(Z.bounds[3]) + 20, CONF['year'])
    for t in keep:
        if t[4] and t[4] != 'unbekannt': continue
        i, j, rr = int((t[0] - x0) * 10), int((t[1] - z0) * 10), max(6, int(t[3] * 10 * 0.35))
        c = img[max(0, j - rr): j + rr, max(0, i - rr): i + rr]
        if not c.size: continue
        hsv = cv2.cvtColor(c, cv2.COLOR_RGB2HSV).reshape(-1, 3); f = c.astype(np.float32).reshape(-1, 3); eg = (2 * f[:, 1] - f[:, 0] - f[:, 2]) / (f.sum(1) + 1)
        dg = float(np.mean((eg > 0.05) & (hsv[:, 2] < 115) & (hsv[:, 0] >= 33) & (hsv[:, 0] <= 90)))
        t[4] = 'evergreen' if np.median(hsv[:, 0]) >= 42 and dg >= 0.45 else 'unbekannt'
    trees.gone = gone
    return keep

GENUS = ['other', 'evergreen', 'Acer', 'Tilia', 'Platanus', 'Quercus', 'Fagus', 'Betula', 'Aesculus', 'Fraxinus', 'Prunus', 'Carpinus', 'Ginkgo',
         'Liquidambar', 'Robinia', 'Sophora', 'Ulmus', 'Gleditsia', 'Celtis', 'Juglans', 'Sorbus', 'Malus', 'Magnolia', 'Pinus',
         'Picea', 'Abies', 'Taxus', 'Thuja', 'Cedrus', 'Larix', 'Sequoiadendron', 'Metasequoia', 'Chamaecyparis', 'Pyrus',
         'Alnus', 'Corylus', 'Ostrya', 'Zelkova', 'Parrotia', 'Paulownia', 'Catalpa', 'Populus', 'Salix', 'Crataegus', 'Cercidiphyllum',
         'Styphnolobium', 'Pterocarya', 'Ailanthus', 'Morus', 'Davidia', 'Ilex', 'Cornus', 'Amelanchier']
def genus(lat): w = (lat or '').split(' ')[0].strip(); return GENUS.index(w) if w in GENUS else 0
def shape_of(lat):
    l = (lat or '').lower()
    return 2 if any(k in l for k in ('fastigiat', 'columnar', 'pyramidal', "'pyramidalis'", 'italica', 'säulen')) else 0

def measure(Z, av, pngdir):
    """one zone's measured layer: its surfaces, kerbs, rails, paint, walls, stairs, trees and bushes"""
    if pngdir: os.makedirs(pngdir, exist_ok=True)
    near = Z.buffer(6)
    # surfaces: every one, cut to the zone
    surf = {}; srcs = []
    for t, oid, rings in av['av_bo_boflaeche_a']:
        p = Polygon(rings[0], rings[1:]).buffer(0)
        if not p.intersects(Z): continue
        g = p.intersection(Z); k = kind_of(t)
        surf.setdefault(k, []).extend(polys(g))
    U = {k: unary_union(v) for k, v in surf.items()}
    # what a yard is made of (the survey doesn't say): its sunlit pixels in the orthophoto, grey and dark: asphalt; else slabs
    yx0, yz0 = math.floor(Z.bounds[0]), math.floor(Z.bounds[1])
    yimg = ORTHO.game_window(yx0, yz0, math.ceil(Z.bounds[2]), math.ceil(Z.bounds[3]), CONF['year']); yhsv = cv2.cvtColor(yimg, cv2.COLOR_RGB2HSV)
    looks = []
    for p in surf.get('yard', []):
        m = np.zeros(yimg.shape[:2], np.uint8); cv2.fillPoly(m, [np.array([(int((q[0] - yx0) * 10), int((q[1] - yz0) * 10)) for q in p.exterior.coords], np.int32)], 1)
        v = yhsv[(m > 0) & (yhsv[..., 2] > 110)]
        looks.append(1 if v.size and np.median(v[:, 1]) < 30 and np.median(v[:, 2]) < 165 else 0)
    roads = U.get('road', Polygon())
    # kerbs: the carriageway's edge, raised where it meets a pavement, an island or a verge, lowered where it meets a path,
    # a yard or a car park, and at the crossings (set below, from the paint)
    edge = lines(roads.boundary.intersection(Z.buffer(-0.05)))
    raised = unary_union([U[k] for k in RAISED if k in U] + [U[k] for k in ('lawn',) if k in U]).buffer(0.08)
    low = unary_union([U[k] for k in ('path', 'yard', 'park') if k in U]).buffer(0.08)
    # tram tracks: Bahngeleise is each track's axis (the rails are drawn 0.5 m either side of it)
    rails = []
    if 'under' not in av: av['under'] = unary_union([Polygon(r[0], r[1:]).buffer(0) for t, o, r in av['av_bo_boflaeche_a'] if t.startswith(('Gebaeude', 'Gewaesser'))])
    for t, oid, rings in av['av_ei_linienelement']:
        if t != 'Bahngeleise': continue
        L0 = LineString(rings[0])
        if L0.intersection(av['under']).length > 0.2 * L0.length: continue # a track in a tunnel (the S-Bahn's under Central): it runs under the houses and the Limmat
        l = L0.intersection(Z.buffer(2))
        rails.extend(lines(l))
    # paint
    pt, dropped = paint(Z, roads, rails, CONF['year'], pngdir, CONF.get('shadeYear'))
    for f in CONF.get('paintFix', []): # by hand: what the picture shows that isn't paint, from tools/zurich2/survey.json
        b = Polygon(f['poly'])
        for c in f.get('colors', 'wyr'): pt[c] = [r for r in pt[c] if not Polygon(r[0]).buffer(0).intersects(b)]
    zebras = unary_union([Polygon(r[0]).buffer(0) for r in pt['y'] + pt['w'] if Polygon(r[0]).buffer(0).area > 0.9 and
                          Polygon(r[0]).buffer(0).minimum_rotated_rectangle.area < 3.0])
    kerb = []
    for l in edge:
        # cut each edge into 0.5 m pieces, each up (raised) or down
        n = max(1, int(math.ceil(l.length / 0.5))); run, cur = [], None
        for i in range(n):
            a, b = l.interpolate(i / n, normalized=True), l.interpolate((i + 1) / n, normalized=True); m = l.interpolate((i + 0.5) / n, normalized=True)
            if not raised.contains(m) and not low.contains(m): kind = None # into another carriageway, or nothing mapped
            elif low.contains(m) or zebras.distance(m) < 0.8: kind = 0
            else: kind = 1
            if kind != cur:
                if cur is not None and len(run) > 1: kerb.append((cur, run))
                run, cur = [(a.x, a.y)], kind
            run.append((b.x, b.y))
        if cur is not None and len(run) > 1: kerb.append((cur, run))
    kerb = [(k, LineString(r).simplify(0.03).coords) for k, r in kerb]
    # walls and stairs
    walls, stairs, steps = [], [], []
    for t, oid, rings in av['av_ei_flaechenelement_a']:
        p = Polygon(rings[0], rings[1:]).buffer(0)
        if not p.intersects(near): continue
        if t == 'Mauer.Mauer': walls.extend(polys(p.intersection(Z)))
        elif t == 'wichtige_Treppe': stairs.extend(polys(p.intersection(Z)))
    for t, oid, rings in av['av_ei_linienelement']:
        if t == 'wichtige_Treppe': steps.extend(lines(LineString(rings[0]).intersection(Z)))
    # walls as boxes: each wall polygon cut along its own length into pieces of at most 2 m
    # each wall's top: the surface model's 80th percentile inside it (a crown over it, more than 3.5 m above the ground: 1 m)
    wbox, wunknown = [], 0
    bx0, bz0 = math.floor(Z.bounds[0]) - 2, math.floor(Z.bounds[1]) - 2
    DS_, DT_ = ndsm(bx0, bz0, math.ceil(Z.bounds[2]) + 2, math.ceil(Z.bounds[3]) + 2, 'dsm'), ndsm(bx0, bz0, math.ceil(Z.bounds[2]) + 2, math.ceil(Z.bounds[3]) + 2, 'dtm')
    for w in walls:
        m = np.zeros(DS_.shape, np.uint8); cv2.fillPoly(m, [np.array([(int(round((q[0] - bx0) * 2)), int(round((q[1] - bz0) * 2))) for q in w.buffer(0.25).exterior.coords], np.int32)], 1)
        top, gnd = float(np.percentile(DS_[m > 0], 80)), float(np.percentile(DT_[m > 0], 20))
        if top - gnd > 3.5 or top - gnd < 0.2: top = float(DT_[m > 0].max()) + 1.0; wunknown += 1
        for piece in wall_boxes(w): wbox.append(piece + [round(top * 10)])
    T = trees(Z, av)
    gardens = unary_union([U[k] for k in ('lawn', 'green') if k in U]) if ('lawn' in U or 'green' in U) else Polygon()
    B = bushes(Z, gardens, T, pngdir)
    cells = [list(t.exterior.coords)[:3] for t in polys(shapely.constrained_delaunay_triangles(Z.simplify(0.05)))]
    return {'Z': Z, 'cells': cells, 'surf': surf, 'looks': looks, 'kerb': kerb, 'rails': rails, 'pt': pt, 'dropped': dropped, 'walls': walls, 'wbox': wbox,
            'wunknown': wunknown, 'stairs': stairs, 'steps': steps, 'T': T, 'gone': trees.gone, 'B': B, 'swapped': getattr(paint, 'swapped', 0)}

def build(pngdir):
    R = route(); av = load_av(); M = []
    for ids, Z in zones_of(R):
        paint.swapped = 0; M.append(measure(Z, av, os.path.join(pngdir, ids) if pngdir else None)); M[-1]['ids'] = ids
    each = lambda k: [x for m in M for x in m[k]]
    # ---- write ----
    J = lambda o: json.dumps(o, separators=(',', ':'))
    S = []
    S.append('// The Zürich city map\'s measured layer (tools/zh2_survey.py; do not edit by hand) for the stretches in tools/zurich2/survey.json:')
    S.append('// ' + ', '.join('%s %s (%d-%d m)' % (s['id'], s['name'], s['s0'], s['s1']) if 's0' in s else '%s %s' % (s['id'], s['name']) for s in CONF['sections']) + '. Coordinates in dm in the')
    S.append('// game\'s frame (tools/zurich2/frame.json). Sources: Stadt Zürich, amtliche Vermessung (surfaces, kerbs from their edges, walls,')
    S.append('// stairs, tram rails; WFS of 2026-12-05) and Bauminventar (Grün Stadt Zürich, data of 2022-12-15, heights from the canton\'s lidar')
    S.append('// 2018) with the Baumkataster (crowns); swisstopo, SWISSIMAGE 10 cm %d (paint) and %d (bushes). Data © Stadt Zürich (Open' % (CONF['year'], CONF['greenYear']))
    S.append('// Government Data), © swisstopo.')
    S.append('const ZH2_SV = {')
    S.append('  zone: %s, // the stretches as triangles (their union): inside, this replaces OpenStreetMap\'s ground, kerbs, rails, crossings, trees, walls' % J([dm(t) for t in each('cells')]))
    for k in sorted(set(k for m in M for k in m['surf'])):
        S.append('  %s: %s,' % (k, J([[dm(p.exterior.coords)] + [dm(h.coords) for h in p.interiors] for m in M for p in m['surf'].get(k, []) if p.area > 0.05])))
    S.append('  yardAsphalt: %s, // per yard: 1 asphalt (the orthophoto shows it grey), 0 slabs' % J([l for m in M for p, l in zip(m['surf'].get('yard', []), m['looks']) if p.area > 0.05]))
    S.append('  kerb: %s, // [raised 1 / lowered 0, line]' % J([[k, dm(c)] for k, c in each('kerb')]))
    S.append('  rails: %s, // the tram tracks\' axes (Bahngeleise): the game lays a rail 0.5 m either side' % J([dm(l.coords) for l in each('rails') if l.length > 0.3]))
    for c, name in (('w', 'white'), ('y', 'yellow'), ('r', 'red')):
        S.append('  %s: %s,' % (name, J([[dm(r) for r in poly] for m in M for poly in m['pt'][c]])))
    S.append('  walls: %s, // x, z, yaw (mrad), length, width (dm)' % J(each('wbox')))
    S.append('  stairs: %s,' % J([[dm(p.exterior.coords)] + [dm(h.coords) for h in p.interiors] for p in each('stairs')]))
    S.append('  steps: %s,' % J([dm(l.coords) for l in each('steps') if l.length > 0.2]))
    S.append('  trees: %s, // x, z, height (dm, 0: unknown), crown (dm, 0: unknown), genus (ZH2_SV.genus), shape (0 broad, 2 columnar)' % J(
        [[round(t[0] * 10), round(t[1] * 10), round((t[7] if len(t) > 7 else t[2] or 0) * 10), round((t[3] or 0) * 10), genus(t[4]), shape_of(t[4])] for t in each('T')]))
    S.append('  genus: %s,' % J(GENUS))
    S.append('  bushes: %s, // [hedge 1 / bed 0, ring]' % J([[1 if k == 'hedge' else 0, round(h * 10), dm(p.exterior.coords)] for k, p, h in each('B')]))
    if len(M) > 1: # where each later group's trees and bushes start: the game plants them on random numbers of their own
        S.append('  groups: %s, // the groups of stretches after the first: [ids, first tree, first bush, first wall]' % J(
            [[m['ids'], sum(len(q['T']) for q in M[:i]), sum(len(q['B']) for q in M[:i]), sum(len(q['wbox']) for q in M[:i])] for i, m in enumerate(M) if i]))
    S.append('};')
    open(os.path.join(ROOT, 'src', 'c9_zurich2_sv.js'), 'w').write('\n'.join(S) + '\n')
    for m in M:
        Z, surf, kerb, rails, pt, dropped, walls, wbox, wunknown, stairs, steps, T, B = (m[k] for k in ('Z', 'surf', 'kerb', 'rails', 'pt', 'dropped', 'walls', 'wbox', 'wunknown', 'stairs', 'steps', 'T', 'B'))
        rep = {'stretches': m['ids'], 'zone m²': round(Z.area), 'surfaces': {k: len(v) for k, v in surf.items()}, 'kerb runs': len(kerb),
               'kerb m raised/lowered': [round(sum(LineString(c).length for k, c in kerb if k == u)) for u in (1, 0)],
               'rails': len(rails), 'paint w/y/r': [len(pt[c]) for c in 'wyr'], 'paint read from shadeYear m²': round(m['swapped']), 'dropped as cars': len(dropped), 'walls': len(walls),
               'wall boxes': len(wbox), 'walls under crowns (top: ground + 1 m)': wunknown, 'stairs': len(stairs), 'steps': len(steps), 'trees': len(T),
               'trees by source': {s: sum(1 for t in T if t[5] == s) for s in ('inv', 'bk')}, 'trees no height': sum(1 for t in T if not t[2]),
               'crowns from the surface model': sum(1 for t in T if len(t) > 8), 'trees gone (inventory, nothing in the 2024 surface)': [(round(t[0], 1), round(t[1], 1), t[4], t[6]) for t in m['gone']], 'bushes hedge/bed': [sum(1 for k, p, h in B if k == u) for u in ('hedge', 'bed')]}
        print(json.dumps(rep, ensure_ascii=False, indent=1))
        if dropped: print('dropped (car-like blobs):', [(c, round(x, 1), round(z, 1), round(a, 1), round(b, 1)) for c, x, z, a, b in dropped])

def wall_boxes(w):
    """a wall's footprint as boxes along it: its long axis from the minimum rectangle of each part, cut every 2 m"""
    out = []
    def go(p, depth=0):
        r = p.minimum_rotated_rectangle
        if r.area <= 0: return
        e = list(r.exterior.coords); a, b = math.dist(e[0], e[1]), math.dist(e[1], e[2])
        if p.area / r.area < 0.7 and depth < 6 and max(a, b) > 1.5: # bent: halve it across its length
            c = r.centroid; u = (e[1][0] - e[0][0], e[1][1] - e[0][1]) if a >= b else (e[2][0] - e[1][0], e[2][1] - e[1][1]); L = math.hypot(*u); u = (u[0] / L, u[1] / L)
            big = 1e3; nx, nz = -u[1], u[0]
            h1 = Polygon([(c.x - nx * big, c.y - nz * big), (c.x + nx * big, c.y + nz * big), (c.x + nx * big + u[0] * big, c.y + nz * big + u[1] * big), (c.x - nx * big + u[0] * big, c.y - nz * big + u[1] * big)])
            for q in polys(p.intersection(h1)) + polys(p.difference(h1)): go(q, depth + 1)
            return
        if a >= b: u, L, wd = (e[1][0] - e[0][0], e[1][1] - e[0][1]), a, b
        else: u, L, wd = (e[2][0] - e[1][0], e[2][1] - e[1][1]), b, a
        if L < 0.2: return
        ux, uz = u[0] / L, u[1] / L; c = r.centroid; n = max(1, int(math.ceil(L / 2)))
        for i in range(n):
            t = -L / 2 + (i + 0.5) * L / n
            out.append([round((c.x + ux * t) * 10), round((c.y + uz * t) * 10), round(math.atan2(ux, uz) * 1000), round(L / n * 10), max(2, round(wd * 10))])
    go(w); return out

def check():
    """the scale: three distances known in the scene (lengths the game already draws, from its other sources) measured
    again in the survey; prints each pair and the error"""
    import subprocess
    av = load_av(); B = [(t, Polygon(r[0]).buffer(0)) for t, o, r in av['av_bo_boflaeche_a'] if t.startswith('Gebaeude')]
    js = "const vm=require('vm'),fs=require('fs');const c={};vm.createContext(c);for(const f of ['src/c9_zurich2_osm.js','src/c9_zurich2_dem.js'])vm.runInContext(fs.readFileSync(f,'utf8').replace(/^const /mg,'var '),c);" \
         "const O=c.ZH2_OSM;process.stdout.write(JSON.stringify({bld:O.bld.map(b=>[b[b.length-1],b[3]]),tram:O.tram}))"
    G = json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))
    pl = lambda a: [(a[k] / 10, a[k + 1] / 10) for k in range(0, len(a), 2)]
    def longest(p):
        r = p.minimum_rotated_rectangle; e = list(r.exterior.coords); return max(math.dist(e[0], e[1]), math.dist(e[1], e[2])), min(math.dist(e[0], e[1]), math.dist(e[1], e[2]))
    rows = []
    for name in CONF['check']['buildings']:
        o = [Polygon(pl(a)).buffer(0) for n, a in G['bld'] if n == name]
        if not o: print('no OSM building', name); continue
        o = max(o, key=lambda p: p.area); m = max(B, key=lambda tb: tb[1].intersection(o).area)[1]
        lo, wo = longest(o); la, wa = longest(m)
        rows.append((name + ' (OSM, length)', lo, la)); rows.append((name + ' (OSM, width)', wo, wa))
        rows.append((name + ' (OSM, centre offset)', 0, math.dist(o.centroid.coords[0], m.centroid.coords[0])))
    print('%-58s %9s %9s %8s' % ('distance', 'scene', 'survey', 'error'))
    for n, a, b in rows: print('%-58s %9.2f %9.2f %+8.2f%s' % (n, a, b, b - a, '' if not a or 'offset' in n else '  (%+.2f %%)' % ((a / b - 1) * 100)))

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(1)
    if a[0] == 'extract': extract(a[1], a[2])
    elif a[0] == 'build': build(a[a.index('--png') + 1] if '--png' in a else None)
    elif a[0] == 'check': check()
    else: print(__doc__); sys.exit(1)
