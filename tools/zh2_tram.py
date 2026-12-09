"""The Zürich city map's Tram 2000, modelled in Blender: writes src/c9_zurich2_tram.js (ZH2_T2K).

    python3.13 -m venv /tmp/bpy && /tmp/bpy/bin/pip install bpy==5.3.0   (once: Blender 5.3 as a Python module, ~400 MB)
    /tmp/bpy/bin/python tools/zh2_tram.py [--render DIR] [--blend FILE]
  or, with Blender installed:
    blender -b -P tools/zh2_tram.py -- [--render DIR] [--blend FILE]

--render DIR renders previews (Cycles, CPU) into DIR; --blend FILE saves the scene to open in Blender.

VBZ's Be 4/6 "Tram 2000" (SWP/BBC, 1976-92), after the Sketchfab model "Zurich Tram 2000" by Nostrix (looked at only: the
mesh is not used) and photos of the real cars: 21.4 m over the couplers in two sections on three bogies (a Jacobs bogie
under the articulation), 2.2 m wide, high floor. Single-ended: the cab at the front, a plain end at the back, the four
double folding doors on the right side only. Zürich's blue under white, a light grey roof; the windscreen raked back in a
black frame, the destination display over it, headlights and indicators in the blue front with the bumper under them,
mirrors on arms; side windows in black rubber, their top quarter the sliding vents; the single-arm pantograph raised on the
front section, equipment boxes on both roofs; the bellows between the sections, dark rubber in folds.

Frame (each part): x across (the right side, with the doors, at -x), y up from the rail's top, z along (front +z); in
Blender (x, -z, y), Z up, the tram facing -Y. A section's origin is halfway between its two pivots (its outer bogie and
the articulation) at rail height, so the game puts it on the track from those two points (zh2Tram2000 in c9_zurich2.js);
the bellows' origin is the articulation.

ZH2_T2K = { pal: ['#rrggbb', ...], piv: half the distance between a section's pivots (m),
  parts: { front, rear, bellows: { v: base64 Int16 x, y, z in mm, i: base64 Uint16 triangles, c: base64 Uint8 palette per triangle } } }
"""
import sys, os, math, base64, struct, json

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
opt = {}
for i, a in enumerate(argv):
    if a.startswith('--'): opt[a[2:]] = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
OUT = opt.get('out', os.path.join(ROOT, 'src', 'c9_zurich2_tram.js'))

import bpy, bmesh
from mathutils import Vector

# ---- the palette (a colour per triangle) ----
PAL = ['#1f4f9e',  # 0 Zürich blue
       '#f1f0ea',  # 1 white
       '#c4c8cb',  # 2 roof grey
       '#1b232a',  # 3 glass
       '#121416',  # 4 black rubber, frames
       '#2b2e32',  # 5 underframe
       '#474b50',  # 6 bumper, skirt strip
       '#fff4d6',  # 7 headlight
       '#c3201d',  # 8 tail light
       '#202225',  # 9 bellows
       '#8e9397',  # 10 metal (pantograph, mirror arms)
       '#2f74c8',  # 11 the shield's blue
       '#0c0d0f',  # 12 display
       '#e98a1a',  # 13 indicator
       '#36383b',  # 14 wheels, bogie frames
       '#5b5f63',  # 15 roof boxes
       '#d9dadb']  # 16 pan head, insulators
BLUE, WHITE, ROOF, GLASS, RUBBER, UNDER, BUMPER, HEAD, TAIL, BELLOWS, METAL, SHIELD, DISPLAY, IND, WHEEL, BOX, PAN = range(17)

# ---- dimensions (m) ----
W = 2.20; HW = W / 2                    # body width
NOSE = 2.85                             # nose (and tail) to its bogie's centre
PIV = (21.4 - 2 * NOSE) / 4             # half a section's pivot distance: 3.925
GAP = 0.30                              # body end to the articulation
H_SKIRT, H_STRIP, H_WAIST, H_CANT, H_ROOF = 0.42, 0.50, 1.70, 3.05, 3.36
WIN0, WIN1, VENT = 1.83, 2.86, 2.62     # side windows: bottom, top, the vents' line
RAKE = 0.13                             # the windscreen's lean back over its height
CH = 0.24                               # the front corners' chamfer
WHEEL_R = 0.34

# ---- building blocks ----
class Mesh:
    def __init__(s): s.bm = bmesh.new()
    def face(s, pts, m):
        vs = [s.bm.verts.new(p) for p in pts]
        f = s.bm.faces.new(vs); f.material_index = m; return f
    def quad(s, a, b, c, d, m): return s.face([a, b, c, d], m)
    def box(s, x0, x1, y0, y1, z0, z1, m, top=None, sides=None):
        """axis-aligned box in the tram frame (x across, y up, z along)"""
        P = lambda x, y, z: T(x, y, z)
        c = [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)]
        mt = m if top is None else top; ms = m if sides is None else sides
        s.quad(c[4], c[7], c[6], c[5], mt)   # top
        s.quad(c[0], c[1], c[2], c[3], m)    # bottom
        s.quad(c[3], c[2], c[6], c[7], ms)   # +z
        s.quad(c[1], c[0], c[4], c[5], ms)   # -z
        s.quad(c[2], c[1], c[5], c[6], ms)   # +x
        s.quad(c[0], c[3], c[7], c[4], ms)   # -x
    def cyl(s, cx, cy, cz, r, len_, axis, m, n=12, cap=True):
        """a cylinder along axis 'x' or 'z' (tram frame)"""
        ring = lambda o: [(cx + (o if axis == 'x' else r * math.cos(a)), cy + r * math.sin(a), cz + (o if axis == 'z' else r * math.cos(a))) for a in [2 * math.pi * k / n for k in range(n)]]
        A = [T(*p) for p in ring(-len_ / 2)]; B = [T(*p) for p in ring(len_ / 2)]
        if axis == 'x': A, B = A[::-1], B[::-1]  # so every face looks outward
        for k in range(n): s.quad(A[k], A[(k + 1) % n], B[(k + 1) % n], B[k], m)
        if cap: s.face(A[::-1], m); s.face(B, m)
    def done(s, name):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=0.0004)  # (every face is wound to look outward: no recalc)
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free(); return me

def T(x, y, z):  # tram frame -> Blender
    return Vector((x, -z, y))

def rrect(u0, u1, h0, h1, r, n=3):
    """a rounded rectangle (u along, h up) as a polygon, anticlockwise in (u, h)"""
    r = min(r, (u1 - u0) / 2, (h1 - h0) / 2); out = []
    for cu, ch, a0 in [(u1 - r, h0 + r, -90), (u1 - r, h1 - r, 0), (u0 + r, h1 - r, 90), (u0 + r, h0 + r, 180)]:
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n); out.append((cu + r * math.cos(a), ch + r * math.sin(a)))
    return out

def side_poly(M, side, poly, off, m):
    """a polygon (u, h), anticlockwise in (u, h), on a side wall: side +1 (left, +x) or -1 (right, -x), off m proud of it"""
    x = side * (HW + off)
    pts = [T(x, h, u) for u, h in poly]
    if side > 0: pts = pts[::-1]
    M.face(pts, m)

def side_window(M, side, u0, u1, h0=WIN0, h1=WIN1, vent=True):
    side_poly(M, side, rrect(u0 - 0.05, u1 + 0.05, h0 - 0.05, h1 + 0.05, 0.13), 0.004, RUBBER)
    side_poly(M, side, rrect(u0, u1, h0, h1, 0.09), 0.008, GLASS)
    if vent:  # the sliding vents' frame across the top quarter, and their middle post
        side_poly(M, side, [(u0, VENT - 0.02), (u1, VENT - 0.02), (u1, VENT + 0.02), (u0, VENT + 0.02)], 0.011, RUBBER)
        um = (u0 + u1) / 2
        side_poly(M, side, [(um - 0.015, VENT), (um + 0.015, VENT), (um + 0.015, h1), (um - 0.015, h1)], 0.011, RUBBER)

def door(M, u0, u1):
    """a double folding door on the right side: two leaves, each two folds, glass over a blue panel"""
    side_poly(M, -1, [(u0 - 0.04, 0.36), (u1 + 0.04, 0.36), (u1 + 0.04, 2.98), (u0 - 0.04, 2.98)], 0.004, RUBBER)
    n = 4; w = (u1 - u0) / n
    for k in range(n):
        a, b = u0 + k * w + 0.012, u0 + (k + 1) * w - 0.012
        side_poly(M, -1, [(a, 0.40), (b, 0.40), (b, 2.94), (a, 2.94)], 0.008, BLUE)
        side_poly(M, -1, rrect(a + 0.05, b - 0.05, 1.12, 2.80, 0.06, 2), 0.012, GLASS)
    side_poly(M, -1, [(u0 + 2 * w - 0.01, 0.40), (u0 + 2 * w + 0.01, 0.40), (u0 + 2 * w + 0.01, 2.94), (u0 + 2 * w - 0.01, 2.94)], 0.014, RUBBER)
    side_poly(M, -1, [(u0 - 0.12, 0.30), (u1 + 0.12, 0.30), (u1 + 0.12, 0.40), (u0 - 0.12, 0.40)], 0.05, UNDER)  # the step's edge

def shield(M, side, u, h, s):
    """Zürich's coat of arms: a shield, white over blue, split on the diagonal"""
    hw, hh = 0.11 * s, 0.14 * s
    outline = [(u - hw, h + hh), (u + hw, h + hh), (u + hw, h - hh * 0.25), (u, h - hh), (u - hw, h - hh * 0.25)]
    side_poly(M, side, outline[::-1], 0.006, WHITE)
    side_poly(M, side, [(u + hw, h + hh), (u + hw, h - hh * 0.25), (u, h - hh), (u - hw, h - hh * 0.25)][::-1], 0.009, SHIELD)

# ---- the body: horizontal rings of the plan outline, bridged band by band ----
def plan(u0, u1, front, rear, inset, push_f, push_r):
    """the outline (x, z) at one height, anticlockwise from above (+y): front/rear chamfers, the roof's inset, the rake"""
    hw = HW - inset; f = u1 - push_f; r = u0 + push_r
    cf = max(0.02, front - inset * 0.6); cr = max(0.02, rear - inset * 0.6)
    return [(hw, r + cr), (hw, f - cf), (hw - cf, f), (-hw + cf, f), (-hw, f - cf), (-hw, r + cr), (-hw + cr, r), (hw - cr, r)][::-1]

def body(M, u0, u1, front_cab, rear_cab):
    """the shell from u0 (back) to u1 (front); a cab end is chamfered and raked, a plain end barely rounded"""
    cf = CH if front_cab else 0.06; cr = CH * 0.7 if rear_cab else 0.06
    def push(h, cab):
        if not cab: return 0.0
        if h <= H_WAIST + 0.05: return 0.0
        return min(RAKE, (h - H_WAIST - 0.05) / (WIN1 + 0.08 - H_WAIST - 0.05) * RAKE)
    rings = [(H_SKIRT, 0.0, BUMPER), (H_STRIP, 0.0, BLUE), (H_WAIST, 0.0, WHITE), (H_WAIST + 0.05, 0.0, WHITE), (2.30, 0.0, WHITE), (WIN1 + 0.08, 0.0, WHITE),
             (H_CANT, 0.0, WHITE), (3.17, 0.035, ROOF), (3.27, 0.10, ROOF), (3.33, 0.19, ROOF), (H_ROOF, 0.30, ROOF)]
    R = []
    for h, inset, m in rings:
        R.append(([T(x, h, z) for x, z in plan(u0, u1, cf, cr, inset, push(h, front_cab), push(h, rear_cab) * 0.5)], m))
    n = len(R[0][0])
    for k in range(len(R) - 1):
        A, B, m = R[k][0], R[k + 1][0], R[k][1]
        for j in range(n): M.quad(A[j], A[(j + 1) % n], B[(j + 1) % n], B[j], m)
    M.face(R[-1][0], ROOF)
    # the underframe below the skirt
    M.box(-HW + 0.12, HW - 0.12, 0.30, H_SKIRT + 0.01, u0 + 0.25, u1 - 0.35, UNDER)

def bogie(M, u):
    """a bogie under the body: frame, axle boxes, four wheels"""
    M.box(-0.95, 0.95, 0.30, 0.52, u - 1.05, u + 1.05, WHEEL)
    for du in (-0.9, 0.9):
        for s in (-1, 1):
            M.cyl(s * 0.72, WHEEL_R, u + du, WHEEL_R, 0.12, 'x', WHEEL, n=14)
            M.box(s * 0.82 - 0.07, s * 0.82 + 0.07, 0.26, 0.46, u + du - 0.13, u + du + 0.13, UNDER)

def front_end(M, u1):
    """the cab's front: windscreen, display, headlights, indicators, bumper, shield, mirrors, cab side windows"""
    f = lambda h: u1 - (0.0 if h <= H_WAIST + 0.05 else min(RAKE, (h - H_WAIST - 0.05) / (WIN1 + 0.08 - H_WAIST - 0.05) * RAKE))
    hw = HW - CH
    def fpoly(pts, off, m):  # (x, h) on the front face, off m proud of it
        M.face([T(x, h, f(h) + off) for x, h in pts], m)
    fpoly([(-hw - 0.02, 1.76), (hw + 0.02, 1.76), (hw + 0.02, 2.95), (-hw - 0.02, 2.95)], 0.004, RUBBER)  # the windscreen's frame
    fpoly([(-hw + 0.05, 1.82), (hw - 0.05, 1.82), (hw - 0.05, 2.86), (-hw + 0.05, 2.86)], 0.008, GLASS)
    fpoly([(-0.008, 1.82), (0.008, 1.82), (0.008, 2.86), (-0.008, 2.86)], 0.011, RUBBER)  # the wiper's park line (a thin post)
    M.face([T(x, h, u1 - RAKE + 0.004) for x, h in [(-0.80, 3.00), (0.80, 3.00), (0.80, 3.26), (-0.80, 3.26)]], DISPLAY)  # the destination display
    for s in (-1, 1):  # headlights, indicators over them, tail-lights' place inboard
        cx = s * 0.66
        M.face([T(cx + dx, h, u1 + 0.006) for dx, h in [(-0.15, 0.78), (0.15, 0.78), (0.15, 0.98), (-0.15, 0.98)]], RUBBER)
        for dx in (-0.075, 0.075):
            M.face([T(cx + dx + 0.06 * math.cos(a), 0.88 + 0.06 * math.sin(a), u1 + 0.01) for a in [2 * math.pi * k / 10 for k in range(10)]], HEAD)
        M.face([T(cx + dx, h, u1 + 0.008) for dx, h in [(-0.12, 1.05), (0.12, 1.05), (0.12, 1.13), (-0.12, 1.13)]], IND)
    # the shield on the front, under the windscreen
    sh = [(-0.10, 1.58), (0.10, 1.58), (0.10, 1.42), (0.0, 1.32), (-0.10, 1.42)]
    M.face([T(x, h, u1 + 0.006) for x, h in sh][::-1], WHITE)
    M.face([T(x, h, u1 + 0.009) for x, h in [(0.10, 1.58), (0.10, 1.42), (0.0, 1.32), (-0.10, 1.42)]][::-1], SHIELD)
    # the bumper across the front, wrapping round the chamfers
    M.box(-HW + 0.10, HW - 0.10, 0.36, 0.62, u1 - 0.10, u1 + 0.07, BUMPER)
    # the cab's side windows on the chamfers
    for s in (-1, 1):
        a = (s * HW, u1 - CH); b = (s * (HW - CH), u1)
        def on(t, h, off):
            x = a[0] + (b[0] - a[0]) * t; z = a[1] + (b[1] - a[1]) * t
            nx, nz = s * 0.7071, 0.7071
            z -= (0.0 if h <= H_WAIST + 0.05 else min(RAKE, (h - H_WAIST - 0.05) / (WIN1 + 0.08 - H_WAIST - 0.05) * RAKE)) * t
            return T(x + nx * off, h, z + nz * off)
        pts = [on(0.12, 1.82, 0.006), on(0.88, 1.82, 0.006), on(0.88, 2.86, 0.006), on(0.12, 2.86, 0.006)]
        M.face(pts if s < 0 else pts[::-1], GLASS)
        # the mirror: an arm forward and out, the mirror box at its end
        x0 = s * HW; M.box(min(x0, x0 + s * 0.34), max(x0, x0 + s * 0.34), 2.30, 2.34, u1 - 0.55, u1 - 0.51, METAL)
        M.box(x0 + s * 0.30 - 0.05, x0 + s * 0.30 + 0.05, 2.08, 2.42, u1 - 0.58, u1 - 0.46, RUBBER)
    # the cab's side window on each side, just behind the chamfer (the driver's sliding window)
    for s in (-1, 1): side_window(M, s, u1 - 1.25, u1 - CH - 0.08, vent=False)

def rear_end(M, u0):
    """the tail: rear window, a small display, tail lights, indicators, bumper and coupler cover"""
    hw = HW - CH * 0.7
    def rpoly(pts, off, m):
        M.face([T(x, h, u0 - off) for x, h in pts][::-1], m)
    rpoly([(-0.72, 1.80), (0.72, 1.80), (0.72, 2.80), (-0.72, 2.80)], 0.004, RUBBER)
    rpoly([(-0.66, 1.86), (0.66, 1.86), (0.66, 2.74), (-0.66, 2.74)], 0.008, GLASS)
    rpoly([(-0.45, 2.92), (0.45, 2.92), (0.45, 3.12), (-0.45, 3.12)], 0.006, DISPLAY)
    for s in (-1, 1):
        rpoly([(s * 0.62 - 0.12, 0.80), (s * 0.62 + 0.12, 0.80), (s * 0.62 + 0.12, 0.96), (s * 0.62 - 0.12, 0.96)], 0.006, TAIL)
        rpoly([(s * 0.62 - 0.12, 1.02), (s * 0.62 + 0.12, 1.02), (s * 0.62 + 0.12, 1.09), (s * 0.62 - 0.12, 1.09)], 0.006, IND)
    M.box(-HW + 0.10, HW - 0.10, 0.36, 0.62, u0 - 0.07, u0 + 0.10, BUMPER)
    M.box(-0.22, 0.22, 0.40, 0.58, u0 - 0.16, u0 - 0.06, UNDER)

def joint_end(M, u, sgn):
    """the end at the articulation: a dark frame where the bellows meets the body"""
    M.box(-1.02, 1.02, 0.62, 3.10, min(u, u + sgn * 0.04), max(u, u + sgn * 0.04), BELLOWS)

def roof_front(M):
    """the front section's roof: the pantograph, raised, on its base frame; an equipment box behind it"""
    y0 = H_ROOF
    M.box(-0.75, 0.75, y0, y0 + 0.10, -1.2, 1.2, BOX)                     # the base frame
    for s in (-1, 1):
        for du in (-0.9, 0.9): M.cyl(s * 0.55, y0 + 0.18, du, 0.06, 0.16, 'z', PAN, n=8)  # insulators
    # single arm: lower arm from the base's hinge up and forward, upper arm back to the head
    hinge = (0.0, y0 + 0.28, -0.8); knee = (0.0, y0 + 1.15, 0.85); head = (0.0, 5.15, -0.15)
    def bar(a, b, r, m):
        ax, ay, az = a; bx, by, bz = b; L = math.dist(a, b)
        n = 6; d = Vector((bx - ax, by - ay, bz - az)).normalized()
        up = Vector((1, 0, 0)); v1 = d.cross(up).normalized(); v2 = d.cross(v1).normalized()
        A = []; B = []
        for k in range(n):
            t = 2 * math.pi * k / n; o = v1 * (r * math.cos(t)) + v2 * (r * math.sin(t))
            A.append(T(ax + o.x, ay + o.y, az + o.z)); B.append(T(bx + o.x, by + o.y, bz + o.z))
        for k in range(n): M.quad(A[k], A[(k + 1) % n], B[(k + 1) % n], B[k], m)
    for s in (-0.18, 0.18): bar((s, hinge[1], hinge[2]), (s * 0.4, knee[1], knee[2]), 0.035, METAL)
    bar(knee, head, 0.03, METAL)
    bar((0.0, y0 + 0.28, -0.3), (0.0, knee[1] - 0.15, knee[2] - 0.1), 0.02, METAL)  # the push rod
    M.box(-0.80, 0.80, 5.12, 5.20, head[2] - 0.08, head[2] + 0.08, PAN)          # the pan head's collector strip
    for s in (-1, 1): x0 = s * 0.80; M.box(min(x0, x0 + s * 0.06), max(x0, x0 + s * 0.06), 5.02, 5.14, head[2] - 0.05, head[2] + 0.05, METAL)  # its horns
    M.box(-0.6, 0.6, y0, y0 + 0.32, 1.9, 3.6, BOX)                         # behind the cab: the main switch's box
    M.box(-0.5, 0.5, y0, y0 + 0.25, -3.2, -1.8, BOX)

def roof_rear(M):
    M.box(-0.75, 0.75, H_ROOF, H_ROOF + 0.36, -1.6, 1.4, BOX, top=ROOF)   # the braking resistors' box
    for k in range(6): M.box(-0.7, 0.7, H_ROOF + 0.36, H_ROOF + 0.39, -1.4 + k * 0.48, -1.2 + k * 0.48, UNDER)  # its grille slats
    M.box(-0.45, 0.45, H_ROOF, H_ROOF + 0.22, 2.2, 3.2, BOX)

# ---- the parts ----
def front_section():
    M = Mesh()
    u0, u1 = -PIV + GAP, PIV + NOSE          # back (the articulation's side) to the nose
    body(M, u0, u1, True, False)
    front_end(M, u1); joint_end(M, u0, -1)
    bogie(M, PIV)
    # the windows between their pillars: the left side's all along, the right side's between its doors
    for a, b in [(-3.45, -2.05), (-1.90, -0.50), (-0.35, 1.05), (1.20, 2.60), (2.75, 4.15), (4.30, 5.30)]: side_window(M, 1, a, b)
    for a, b in [(-2.00, -0.60), (-0.45, 0.95), (1.10, 2.50), (2.65, 3.85)]: side_window(M, -1, a, b)
    door(M, -3.50, -2.15)          # by the articulation
    door(M, 4.00, 5.35)            # behind the cab
    for s in (1, -1): shield(M, s, 0.30, 1.18, 1.3)
    roof_front(M)
    return M.done('t2k_front')

def rear_section():
    M = Mesh()
    u0, u1 = -PIV - NOSE, PIV - GAP          # the tail to the articulation's side
    body(M, u0, u1, False, True)
    rear_end(M, u0); joint_end(M, u1, 1)
    bogie(M, -PIV)
    for a, b in [(-6.40, -5.00), (-4.85, -3.45), (-3.30, -1.90), (-1.75, -0.35), (-0.20, 1.20), (1.35, 2.75), (2.90, 3.45)]: side_window(M, 1, a, b)
    for a, b in [(-4.70, -3.30), (-3.15, -1.75), (-1.60, -0.20), (-0.05, 1.35)]: side_window(M, -1, a, b)
    door(M, 2.15, 3.50)            # by the articulation
    door(M, -6.35, -5.00)          # by the tail
    for s in (1, -1): shield(M, s, -2.60, 1.18, 1.3)
    roof_rear(M)
    return M.done('t2k_rear')

def bellows():
    """the articulation: the Jacobs bogie under it, the bellows in folds round it"""
    M = Mesh()
    folds = 6; L = 2 * GAP + 0.06
    for k in range(folds):
        z0 = -L / 2 + k * L / folds; z1 = z0 + L / folds
        inset = 0.03 if k % 2 else 0.0
        M.box(-1.04 + inset, 1.04 - inset, 0.60, 3.12 - inset, z0, z1, BELLOWS)
    M.box(-0.9, 0.9, 3.12, 3.20, -GAP, GAP, ROOF)       # the cover over it
    bogie(M, 0.0)
    return M.done('t2k_bellows')

# ---- export ----
def tris_of(me):
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.split_edges(bm, edges=bm.edges[:])  # every face its own vertices: flat shading, from the faces' own normals
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update()
    V = [v.co.copy() for v in bm.verts]; I = []; C = []
    for f in bm.faces:
        I.extend(v.index for v in f.verts); C.append(f.material_index)
    bm.free(); return V, I, C

def pack(me):
    V, I, C = tris_of(me)
    v = []
    for p in V: v += [round(p.x * 1000), round(p.z * 1000), round(-p.y * 1000)]  # Blender (x, -z, y) -> (x, y, z) in mm
    b64 = lambda fmt, a: base64.b64encode(struct.pack('<%d%s' % (len(a), fmt), *a)).decode()
    return {'v': b64('h', v), 'i': b64('H', I), 'c': b64('B', C)}, len(I) // 3

def export(parts):
    out = {'pal': PAL, 'piv': PIV, 'parts': {}}; tot = 0
    for k, me in parts.items():
        out['parts'][k], n = pack(me); tot += n; print(k, n, 'triangles')
    head = ('// The Zürich city map\'s Tram 2000 (VBZ Be 4/6), generated by tools/zh2_tram.py in Blender. Do not edit by hand.\n'
            '// Format: see the tool\'s header. Built into the trams by zh2T2kCars (c9_zurich2.js): the start\'s hairpin (zh2Tram2000) and the UZH junction (zh2TramUzh).\n')
    js = head + 'const ZH2_T2K = ' + json.dumps(out, separators=(',', ':')) + ';\n'
    open(OUT, 'w').write(js); print('wrote', OUT, len(js), 'bytes,', tot, 'triangles')

# ---- the scene (previews, --blend) ----
def materials():
    mats = []
    for k, h in enumerate(PAL):
        m = bpy.data.materials.new('t2k_%d' % k); m.use_nodes = True
        r, g, b = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (lin(r), lin(g), lin(b), 1)
        bsdf.inputs['Roughness'].default_value = 0.15 if k == GLASS else 0.45
        if k in (HEAD, TAIL, IND):
            bsdf.inputs['Emission Color'].default_value = (lin(r), lin(g), lin(b), 1); bsdf.inputs['Emission Strength'].default_value = 2.0
        mats.append(m)
    return mats

def scene(parts):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc = bpy.context.scene; mats = materials()
    for name, y in [('front', -PIV), ('bellows', 0.0), ('rear', PIV)]:  # each section's origin halfway between its pivots (the front at -Y)
        me = parts[name]
        for m in mats: me.materials.append(m)
        o = bpy.data.objects.new(name, me); o.location = (0, y, 0); sc.collection.objects.link(o)
    g = bpy.data.meshes.new('ground'); bm = bmesh.new()
    for a, b in [((-40, -40), (40, 40))]:
        vs = [bm.verts.new((x, y, 0)) for x, y in [(a[0], a[1]), (b[0], a[1]), (b[0], b[1]), (a[0], b[1])]]; bm.faces.new(vs)
    for s in (-1, 1):  # the rails
        for x in (s * 0.5 - 0.03, ):
            vs = [bm.verts.new((x + dx, y, 0.005)) for dx, y in [(0, -40), (0.06, -40), (0.06, 40), (0, 40)]]; bm.faces.new(vs)
    bm.to_mesh(g); bm.free()
    gm = bpy.data.materials.new('asphalt'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.09, 0.095, 1)
    g.materials.append(gm); og = bpy.data.objects.new('ground', g); sc.collection.objects.link(og)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (math.radians(45), math.radians(15), math.radians(35)); sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1); sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    return sc

def render(sc, out, views):
    os.makedirs(out, exist_ok=True)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    V = {'front': ((-9.5, -21.0, 4.2), (0, -6, 1.6), 38), 'side': ((-24, 2.0, 3.2), (0, 0, 1.7), 45), 'rear': ((7.5, 22.0, 4.5), (0, 6, 1.7), 40),
         'top': ((-14, -14, 26), (0, 0, 1.2), 40), 'cab': ((-3.6, -14.5, 2.4), (0, -10.2, 2.0), 40)}
    for name in views:
        p, t, lens = V[name]; cam.location = p; cam.data.lens = lens
        d = Vector(t) - Vector(p); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True); print('rendered', sc.render.filepath)

def main():
    parts = {'front': front_section(), 'rear': rear_section(), 'bellows': bellows()}
    export(parts)
    if opt.get('render') or opt.get('blend'):
        sc = scene(parts)
        if opt.get('blend'): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt['blend']))
        if opt.get('render'): render(sc, opt['render'], (opt.get('views') or 'front,side,rear,top,cab').split(','))

main()
