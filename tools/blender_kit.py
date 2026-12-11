# The kit the map model scripts share (tools/dakar_models.py, tools/zurich_models.py): a geometry kit in the game's own
# frame, Blender's ambient-occlusion bake into each vertex, and the writer of the compact data the game decodes
# (dkModel in c7_desert.js). Imported by those scripts, which run it in headless Blender:
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/<map>_models.py -- [--only a,b] [--preview dir]
#
# Models are authored in the game's own frame: x across (a builder's v), y up, z forward (its u, towards the road).
# n is the size the old primitive had: positions are divided by it, so the old builder's matrix (its sizes in its
# scale) places the model. A colour is '#rrggbb', or '@slot' (the colour the old builder chose), '@slot*k' a shade of
# it. ground: the height (game y) of the ground the bake puts under it (None: no ground).
import bpy, bmesh, math, random, sys, os, json, base64, struct
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ONLY = set(ARGS[ARGS.index('--only') + 1].split(',')) if '--only' in ARGS else None
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None
TAU = math.tau

# ------------------------------------------------------------------ geometry kit (game coordinates)
def T(t=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
    """three's mkMat: translate, rotate Y then X then Z (Euler 'YXZ'), scale."""
    rx, ry, rz = r
    R = Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
    S = Matrix.Diagonal((s[0], s[1], s[2], 1))
    return Matrix.Translation(Vector(t)) @ R @ S

class Mdl:
    def __init__(s, name, n=(1, 1, 1), ground=0.0):
        s.name, s.n, s.ground = name, n, ground
        s.V, s.F, s.FM, s.pal = [], [], [], []
    def mi(s, spec):
        if spec not in s.pal: s.pal.append(spec)
        return s.pal.index(spec)
    def add(s, VF, spec, M=None):
        V, F = VF; o = len(s.V); m = s.mi(spec)
        for v in V: s.V.append((M @ Vector(v)) if M is not None else Vector(v))
        for f in F: s.F.append([o + i for i in f]); s.FM.append(m)
        return s
    def addfm(s, V, F, FM, M=None):  # faces with their own colour specs
        o = len(s.V)
        for v in V: s.V.append((M @ Vector(v)) if M is not None else Vector(v))
        for f, spec in zip(F, FM): s.F.append([o + i for i in f]); s.FM.append(s.mi(spec))

def from_bm(bm):
    bm.verts.index_update(); V = [tuple(v.co) for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); return V, F

def box(sx, sy, sz, ch=0.0, y0=False):
    """a box sx by sy by sz centred on the origin (y0: its bottom at y 0), its edges chamfered by ch."""
    bm = bmesh.new(); r = bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy + (sy / 2 if y0 else 0), v.co.z * sz))
    if ch > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(ch, sx / 2.2, sy / 2.2, sz / 2.2), segments=1, affect='EDGES', profile=0.5)
    return from_bm(bm)

def cyl(r0, r1, h, seg=8, caps=True, y0=0.0):
    V, F = [], []
    for y, r in ((y0, r0), (y0 + h, r1)):
        for k in range(seg): a = TAU * k / seg; V.append((math.sin(a) * r, y, math.cos(a) * r))
    for k in range(seg): F.append([k, (k + 1) % seg, seg + (k + 1) % seg, seg + k])
    if caps: F.append(list(range(seg))[::-1]); F.append(list(range(seg, 2 * seg)))
    return V, F

def lathe(prof, seg=12, caps=(True, True)):
    """prof: [(r, y)] from bottom to top, revolved about y."""
    V, F = [], []
    for r, y in prof:
        for k in range(seg): a = TAU * k / seg; V.append((math.sin(a) * r, y, math.cos(a) * r))
    n = len(prof)
    for j in range(n - 1):
        for k in range(seg): F.append([j * seg + k, j * seg + (k + 1) % seg, (j + 1) * seg + (k + 1) % seg, (j + 1) * seg + k])
    if caps[0] and prof[0][0] > 1e-4: F.append(list(range(seg))[::-1])
    if caps[1] and prof[-1][0] > 1e-4: F.append(list(range((n - 1) * seg, n * seg)))
    return V, F

def loft(rings, caps=True):
    """closed rings of equal length (lists of points), joined in order, capped."""
    V, F = [], []; K = len(rings[0])
    for r in rings: V.extend(r)
    for j in range(len(rings) - 1):
        for k in range(K): F.append([j * K + k, j * K + (k + 1) % K, (j + 1) * K + (k + 1) % K, (j + 1) * K + k])
    if caps: F.append(list(range(K))[::-1]); F.append(list(range((len(rings) - 1) * K, len(rings) * K)))
    return V, F

def ring(c, rx, ry, k=8, axis='z', a0=0.0):
    """an ellipse of k points round c, in the plane across axis (z: an x-y ring)."""
    out = []
    for i in range(k):
        a = a0 + TAU * i / k; u, v = math.cos(a) * rx, math.sin(a) * ry
        if axis == 'z': out.append((c[0] + u, c[1] + v, c[2]))
        elif axis == 'x': out.append((c[0], c[1] + v, c[2] + u))
        else: out.append((c[0] + u, c[1], c[2] + v))
    return out

def tube(path, radii, seg=6, caps=True):
    """a tube along a polyline, radii per point, its rings kept square to the path (parallel transport)."""
    P = [Vector(p) for p in path]; n = len(P)
    tg = [(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized() for i in range(n)]
    up = Vector((0, 1, 0)) if abs(tg[0].y) < 0.9 else Vector((1, 0, 0))
    nx = tg[0].cross(up).normalized(); rings = []
    for i in range(n):
        if i: nx = (nx - tg[i] * nx.dot(tg[i])).normalized()
        ny = tg[i].cross(nx).normalized(); r = radii[i] if hasattr(radii, '__len__') else radii
        rings.append([tuple(P[i] + (nx * math.cos(TAU * k / seg) + ny * math.sin(TAU * k / seg)) * r) for k in range(seg)])
    return loft(rings, caps)

def ico(rx, ry, rz, sub=1, noise=0.0, rng=None, flat=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        d = 1 + (rng.uniform(-noise, noise) if rng and noise else 0)
        v.co = Vector((v.co.x * rx * d, v.co.y * ry * d, v.co.z * rz * d))
        if flat is not None and v.co.y < flat: v.co.y = flat
    return from_bm(bm)

def sheet(fn, nu, nv, th=0.04, specs=None):
    """a solid sheet: fn(u, v) -> point (u, v in 0..1) on its top, th thick downwards along y. specs(i, j) -> colour spec
    of the top cell (i, j) (the rest takes specs' value at the edge)."""
    top = [[Vector(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    V = [tuple(p) for row in top for p in row] + ([tuple(p - Vector((0, th, 0))) for row in top for p in row] if th else [])
    W = (nv + 1); off = (nu + 1) * W; F, FS = [], []
    sp = specs or (lambda i, j: None)
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = i * W + j, (i + 1) * W + j, (i + 1) * W + j + 1, i * W + j + 1
            F.append([a, d, c, b]); FS.append(sp(i, j))
            if th: F.append([off + a, off + b, off + c, off + d]); FS.append(sp(i, j))
    if not th: return V, F, FS   # a single-sided leaf, seen from above
    for i in range(nu):  # edges
        for j in (0, nv):
            a, b = i * W + j, (i + 1) * W + j
            F.append([a, b, off + b, off + a] if j == 0 else [b, a, off + a, off + b]); FS.append(sp(i, min(j, nv - 1)))
    for j in range(nv):
        for i in (0, nu):
            a, b = i * W + j, i * W + j + 1
            F.append([b, a, off + a, off + b] if i == 0 else [a, b, off + b, off + a]); FS.append(sp(min(i, nu - 1), j))
    return V, F, FS

def prism(outline, y0, y1):
    """an outline [(x, z)] (counter-clockwise from above) extruded from y0 to y1."""
    n = len(outline); V = [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline]
    F = [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)] + [list(range(n)), list(range(n, 2 * n))[::-1]]
    return V, F

def strut(a, b, th, rot=0.0):
    """a square bar of thickness th from a to b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    q = d.to_track_quat('Y', 'Z'); M = Matrix.Translation(a) @ q.to_matrix().to_4x4() @ Matrix.Rotation(rot, 4, 'Y')
    V, F = box(th, L, th, y0=True); return [tuple(M @ Vector(v)) for v in V], F

def wheel(r, w, seg=12, lugs=0, hub=None):
    """a tyre about x (its axle), centred, w wide; lugs: tread blocks round it."""
    prof = [(r * 0.64, -w / 2), (r, -w * 0.4), (r, w * 0.4), (r * 0.64, w / 2)]
    V, F = lathe(prof, seg, caps=(True, True)); M = Matrix.Rotation(-math.pi / 2, 4, 'Z')
    out = ([tuple(M @ Vector(v)) for v in V], F); parts = [out]
    if lugs:
        for k in range(lugs):
            a = TAU * (k + 0.5) / lugs
            for sd in (-1, 1):
                Vb, Fb = box(w * 0.36, r * 0.1, r * 0.22)
                Mb = Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((sd * w * 0.2, r * 1.02, (0.06 * r) * sd))
                parts.append(([tuple(Mb @ Vector(v)) for v in Vb], Fb))
    return parts

def hull(lo, hi, top_in=0.0, front_rake=0.0):
    """an 8-cornered block from lo to hi (x, y, z), its top drawn in by top_in on x, its front top raked back."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0 + top_in, y1, z0), (x1 - top_in, y1, z0), (x1 - top_in, y1, z1 - front_rake), (x0 + top_in, y1, z1 - front_rake)]
    return V, [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]

# A browser game: each model keeps to a budget. The many small things have no more triangles than the primitives they
# replace; the few big props about twice.
MODELS = {}
def model(fn):
    MODELS[fn.__name__[2:]] = fn; return fn

# ------------------------------------------------------------------ bake and write
R_G2B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))

def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 96
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = d.type == 'METAL'
        sc.cycles.device = 'GPU'
    except Exception: pass
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    sc.world.light_settings.distance = 1.2   # the AO's reach (m)

def to_object(M):
    me = bpy.data.meshes.new(M.name)
    me.from_pydata([tuple(R_G2B @ Vector(v)) for v in M.V], [], M.F)
    for p, m in zip(me.polygons, M.FM): p.material_index = m
    me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    keep = getattr(M, 'keep', ())   # single faces made to face one way: their winding as authored
    was = {f: f.normal.copy() for f in bm.faces if M.pal[f.material_index] in keep}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f, n in was.items():
        if f.normal.dot(n) < 0: f.normal_flip()
    up, down = getattr(M, 'up', ()), getattr(M, 'down', ())   # open sheets: tops turned to the sky, undersides to the ground
    for f in bm.faces:
        spec = M.pal[f.material_index]
        if (spec in up and f.normal.z < 0) or (spec in down and f.normal.z > 0): f.normal_flip()
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for k, spec in enumerate(M.pal):
        mat = bpy.data.materials.get(spec) or bpy.data.materials.new(spec); me.materials.append(mat)
    o = bpy.data.objects.new(M.name, me); bpy.context.scene.collection.objects.link(o)
    return o

def bake(o, ground):
    pl = None
    if ground is not None:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, ground)); pl = bpy.context.object
    ca = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    if pl: bpy.data.objects.remove(pl)
    return [d.color[0] for d in ca.data]

def b64(arr, fmt):
    return base64.b64encode(struct.pack('<%d%s' % (len(arr), fmt), *arr)).decode()

def export(M, o, ao):
    me = o.data; n = M.n
    P = [(R_G2B.transposed() @ v.co) for v in me.vertices]   # back to game coordinates
    P = [Vector((p.x / n[0], p.y / n[1], p.z / n[2])) for p in P]
    lo = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P))); hi = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
    c = (lo + hi) / 2; e = Vector((max((hi - lo).x / 2, 1e-4), max((hi - lo).y / 2, 1e-4), max((hi - lo).z / 2, 1e-4)))
    parts = []
    for k, spec in enumerate(M.pal):
        vmap, pos, aos, idx = {}, [], [], []
        for p in me.polygons:
            if p.material_index != k: continue
            for vi in p.vertices:
                if vi not in vmap:
                    vmap[vi] = len(vmap); q = P[vi]
                    pos += [round((q.x - c.x) / e.x * 32767), round((q.y - c.y) / e.y * 32767), round((q.z - c.z) / e.z * 32767)]
                    aos.append(max(0, min(255, round(min(1.0, ao[vi] / 0.78) * 255))))
                idx.append(vmap[vi])
        if idx: parts.append([spec, b64(pos, 'h'), b64(aos, 'B'), b64(idx, 'H')])
    tris = sum(len(p[3]) for p in parts)
    return {'b': [round(v, 5) for v in (c.x, c.y, c.z, e.x, e.y, e.z)], 'p': parts}, len(me.polygons)

def preview(o, M, path, slots):
    """a quick look from the game camera's angle (high, behind) and a three-quarter view."""
    sc = bpy.context.scene
    for mat in o.data.materials:
        mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']; spec = mat.name
        h = spec.split('*')[0]
        if h.startswith('@'): h = slots.get(h, '#888888')
        k = float(spec.split('*')[1]) if '*' in spec else 1
        rgb = [int(h[i:i + 2], 16) / 255 * k for i in (1, 3, 5)]
        b.inputs['Base Color'].default_value = [x ** 2.2 for x in rgb] + [1]; b.inputs['Roughness'].default_value = 0.8
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0)); pl = bpy.context.object
    pm = bpy.data.materials.new('sand'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.75, 0.48, 0.2, 1); pl.data.materials.append(pm)
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(40), 0, math.radians(30))); sun = bpy.context.object; sun.data.energy = 4
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    d = max(o.dimensions) or 1
    for tag, loc in (('top', (0, d * 0.9, d * 2.0)), ('34', (-d * 1.3, -d * 1.5, d * 0.9))):
        bpy.ops.object.camera_add(location=loc); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 40
        cam.rotation_euler = (Vector((0, 0, d * 0.15)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = 640, 480; sc.cycles.samples = 24
        sc.render.filepath = os.path.join(path, f'{M.name}_{tag}.png'); bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam)
    for x in (pl, sun): bpy.data.objects.remove(x)

def run(out_js, var, title, placer, slots):
    """build every model in MODELS (or those named by --only, keeping the rest of out_js), bake each and write them to
    out_js as `const var = {...}`. title: the map's name, possessive ('Dakar Dunes\''), placer the game function that puts them in; slots: preview
    colours for the '@' slots."""
    old = {}
    if ONLY and os.path.exists(out_js):  # keep the models not rebuilt
        txt = open(out_js).read(); old = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
    data = dict(old); report = []
    for name, fn in MODELS.items():
        if ONLY and name not in ONLY: continue
        setup_scene(); M = fn(); o = to_object(M)
        ao = bake(o, M.ground)
        d, tris = export(M, o, ao); d['n'] = list(M.n); data[name] = d; report.append((name, tris))
        if PREVIEW:
            os.makedirs(PREVIEW, exist_ok=True); preview(o, M, PREVIEW, slots)
        print('MODEL', name, tris)
    with open(out_js, 'w') as f:
        f.write(f'// {title} models, made in Blender by tools/{os.path.basename(sys.argv[sys.argv.index("--python") + 1])} (how to run it is in its header). Generated:\n')
        f.write('// do not edit. Per model: b, the box its positions are quantised in; n, the old primitive\'s size; p, its parts\n')
        f.write(f'// [colour, positions (int16), ambient occlusion (uint8), triangles (uint16)], base64. Placed by {placer}.\n')
        f.write(f'const {var} = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('WROTE', out_js, sum(t for _, t in report), 'tris in', len(report), 'models')
