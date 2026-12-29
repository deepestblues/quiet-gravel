# Meltdown's models, made in Blender: every obstacle and prop of the online-only obstacle course (c9_meltdown.js),
# their ambient occlusion baked into their vertices, and written as compact data to src/c9_meltdown_models.js.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/meltdown_models.py -- [--only name,name] [--preview dir]
#
# The kit (geometry, the bake, the writer) is tools/blender_kit.py. Every model here is made at its real size (n is
# (1, 1, 1)) in the game's frame as mdPut places it: x across the road (+ to the left), y up, z along the road (forward).
# Its origin is where c9_meltdown puts it: a floor's top, a prop's foot on the road, a pendulum's pivot, a fan's hub.
# The numbers that the game's physics also uses (a ball's chain and radius, an arm's reach, a hatch's size) are MD's in
# c9_meltdown.js: change both together.
import sys, os
sys.dont_write_bytecode = True   # no __pycache__ in tools/
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_kit import *

C = dict(steel='#3a3c3f', steel2='#56595d', steel3='#6e7276', yellow='#f2c230', black='#26262a', red='#d0382a', white='#ece8e0',
         orange='#ff8a2a', glow='#ffc860', hot='#ff5a14', concrete='#8a857c', concrete2='#77726a', rust='#8a4a2e', teal='#2f9a9a',
         blue='#2f6fb0', pink='#e8508a', purple='#7a4ab8', slag='#2f2b29', slag2='#3d3835', foam='#f4f0e6', glass='#ffd890')
LAVA = -2.4   # MD.lava: the lava's surface below the road

def shade_by_up(V, F, spec, hi=1.1, lo=0.8):
    """a colour per face by how far it faces up: lit tops, shaded undersides."""
    out = []
    for f in F:
        a, b, c = Vector(V[f[0]]), Vector(V[f[1]]), Vector(V[f[2]]); n = (b - a).cross(c - a)
        ny = n.normalized().y if n.length > 1e-9 else 0
        out.append(f'{spec}*{hi}' if ny > 0.45 else (f'{spec}*{lo}' if ny < -0.25 else spec))
    return out

def stripes_cyl(M, r, y0, y1, n, specs, seg=10, axis='y', at=(0, 0, 0), rot=None):
    """a cylinder from y0 to y1 cut into n bands of alternating colours (about y, or turned by rot)."""
    for k in range(n):
        a, b = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + 1) / n
        M.add(cyl(r, r, b - a, seg, caps=(k in (0, n - 1)), y0=a), specs[k % len(specs)], T(at, rot or (0, 0, 0)))

def hazard_bar(M, a, b, th, w, n, y=0.0):
    """a flat strip from a to b ((x, z) points) th thick and w wide, in n yellow and black blocks."""
    ax, az = a; bx, bz = b; L = math.hypot(bx - ax, bz - az); yaw = math.atan2(bx - ax, bz - az)
    for k in range(n):
        u = (k + 0.5) / n; M.add(box(w, th, L / n * 1.002, y0=True), C['yellow'] if k % 2 else C['black'], T((ax + (bx - ax) * u, y, az + (bz - az) * u), (0, yaw, 0)))

def lattice(M, x, z, y0, y1, w, spec, th=0.18):
    """a lattice tower w square from y0 to y1: four posts, a rung and a cross brace every w metres."""
    h = w / 2
    for sx in (-1, 1):
        for sz in (-1, 1): M.add(box(th, y1 - y0, th, y0=True), spec, T((x + sx * h, y0, z + sz * h)))
    y = y0
    while y < y1 - 0.5:
        y2 = min(y1, y + w * 1.4)
        for (p, q) in (((-h, -h), (h, -h)), ((h, -h), (h, h)), ((h, h), (-h, h)), ((-h, h), (-h, -h))):
            V, F = strut((x + p[0], y, z + p[1]), (x + q[0], y2, z + q[1]), th * 0.7); M.add((V, F), spec)
        y = y2

def lamp(M, x, y, z, spec=C['glow'], r=0.22):
    M.add(ico(r, r, r, 0), spec, T((x, y, z)))

# ================================================================== the wrecking balls
@model
def m_md_gantry():
    """the portal each wrecking ball hangs from: two lattice towers either side of the causeway, rising out of the lava,
    a box girder across the top with the pivot's housing in its middle and a warning lamp."""
    M = Mdl('md_gantry', ground=None)
    for sx in (-1, 1):
        lattice(M, sx * 10.5, 0, LAVA - 1.2, 17.2, 1.4, C['yellow'])
        M.add(box(2.4, 1.4, 2.4, y0=True), C['concrete'], T((sx * 10.5, LAVA - 1.0, 0)))
        lamp(M, sx * 10.5, 17.6, 0, C['red'], 0.3)
    M.add(box(24, 1.3, 1.5, ch=0.05, y0=True), C['steel2'], T((0, 16.6, 0)))
    hazard_bar(M, (-11.5, -0.78), (11.5, -0.78), 1.1, 0.06, 14, 16.7)
    hazard_bar(M, (-11.5, 0.78), (11.5, 0.78), 1.1, 0.06, 14, 16.7)
    M.add(cyl(0.9, 0.9, 2.4, 12, y0=-1.2), C['steel'], T((0, 16.0, 0), (math.pi / 2, 0, 0)))
    M.add(box(2.2, 1.2, 2.2, ch=0.1, y0=True), C['red'], T((0, 17.9, 0)))
    return M

@model
def m_md_ball():
    """a wrecking ball on its chain, hanging from its pivot (the origin): the chain's links, a shackle, and a spiked iron
    ball 2.3 m round, its centre 13.6 m below the pivot (MD.balls: L, r)."""
    M = Mdl('md_ball', ground=None); L, R = 13.6, 2.3
    M.add(cyl(0.45, 0.45, 1.0, 10, y0=-0.5), C['steel3'], T((0, 0, 0), (math.pi / 2, 0, 0)))
    y = -0.4; k = 0
    while y > -L + R + 0.6:
        M.add(box(0.16, 0.95, 0.5 if k % 2 else 0.16, y0=True), C['steel3'], T((0, y - 0.95, 0)))
        M.add(box(0.5 if k % 2 == 0 else 0.16, 0.16, 0.16 if k % 2 == 0 else 0.5), C['steel3'], T((0, y - 0.9, 0)))
        y -= 0.8; k += 1
    M.add(cyl(0.6, 0.9, 0.7, 8, y0=-L + R - 0.1), C['steel2'])
    V, F = ico(R, R, R, 2); M.addfm(V, F, shade_by_up(V, F, C['steel'], 1.25, 0.8), T((0, -L, 0)))
    stripes_cyl(M, R * 1.02, -L - 0.45, -L + 0.45, 1, [C['yellow']], 16)
    rng = random.Random(3)
    for k in range(14):
        a = TAU * k / 7 + (0.4 if k >= 7 else 0); e = 0.55 if k < 7 else -0.55
        d = Vector((math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)))
        V, F = cyl(0.32, 0.0, 1.0, 5); q = d.to_track_quat('Y', 'Z').to_matrix().to_4x4()
        M.add((V, F), C['steel3'] if k % 2 else C['white'], Matrix.Translation(Vector((0, -L, 0)) + d * (R - 0.1)) @ q)
    return M

# ================================================================== the sweeper
@model
def m_md_platform():
    """the sweeper's round platform, 26 m round, its top at the origin: steel plates in rings, a band of hazard stripes
    round the edge, and its skirt down into the lava."""
    M = Mdl('md_platform', ground=None); R = 26.0; K = 48
    rings = [0, 6, 12, 18, 23.6, R]
    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        for k in range(K):
            a0, a1 = TAU * k / K, TAU * (k + 1) / K
            p = [(math.sin(a) * r, 0.0, math.cos(a) * r) for a, r in ((a0, r0), (a1, r0), (a1, r1), (a0, r1))]
            spec = (C['yellow'] if k % 2 else C['black']) if j == len(rings) - 2 else (C['steel2'] if (k // 4 + j) % 2 else C['steel3'])
            if r0 == 0: M.addfm([p[0], p[2], p[3]], [[0, 1, 2]], [spec])
            else: M.addfm(p, [[0, 1, 2, 3]], [spec])
    V, F = lathe([(R, LAVA - 1.6), (R, -0.02)], K, caps=(False, False)); M.add((V, F), C['steel'])
    M.up = {C['yellow'], C['black'], C['steel2'], C['steel3']}
    return M

@model
def m_md_sweeper():
    """the sweeper: a striped drum 2.6 m round at the middle, two arms out to 25.5 m either side (MD.sweep: one long bar),
    each a bar of red and white foam 0.6 m round at bumper height, a big pad on its end."""
    M = Mdl('md_sweeper', ground=0.0)
    stripes_cyl(M, 2.6, 0, 2.2, 4, [C['yellow'], C['black']], 16)
    M.add(cyl(2.0, 1.2, 0.8, 16, y0=2.2), C['steel2']); lamp(M, 0, 3.2, 0, C['red'], 0.45)
    for j in range(2):
        rot = (0, math.pi * j, 0)
        for k in range(12):
            a, b = 2.6 + (25.5 - 2.6) * k / 12, 2.6 + (25.5 - 2.6) * (k + 1) / 12
            M.add(cyl(0.6, 0.6, b - a, 8, caps=False, y0=a), C['red'] if k % 2 else C['foam'], T((0, 0.9, 0), (0, rot[1], 0)) @ T((0, 0, 0), (0, 0, -math.pi / 2)))
        M.add(ico(0.95, 0.95, 0.95, 1), C['red'], T((0, 0.9, 0), (0, rot[1], 0)) @ T((25.3, 0, 0)))
        M.add(box(1.0, 0.25, 22.9, y0=True), C['steel'], T((0, 0.15, 0), (0, rot[1] + math.pi / 2, 0)) @ T((0, 0, 14.05)))
    return M

# ================================================================== the hammers
def hframe(name, top):
    """the A-frame a hammer hangs from, its pivot (an axle along the road) top - 1 m up: two A-legs either side, out of
    the lava, a girder across."""
    M = Mdl(name, ground=None)
    for sx in (-1, 1):
        for sz in (-1, 1):
            V, F = strut((sx * 12.5, LAVA - 1.0, sz * 2.4), (sx * 11.2, top, 0), 0.6); M.add((V, F), C['yellow'])
        M.add(box(2.6, 1.2, 6.0, y0=True), C['concrete'], T((sx * 12.5, LAVA - 1.0, 0)))
        lamp(M, sx * 11.2, top + 0.6, 0, C['red'], 0.3)
    M.add(box(24, 1.4, 1.6, ch=0.05, y0=True), C['steel2'], T((0, top - 0.4, 0)))
    hazard_bar(M, (-11.5, -0.82), (11.5, -0.82), 1.2, 0.06, 14, top - 0.3)
    hazard_bar(M, (-11.5, 0.82), (11.5, 0.82), 1.2, 0.06, 14, top - 0.3)
    M.add(cyl(0.8, 0.8, 3.0, 12, y0=-1.5), C['steel'], T((0, top - 1.0, 0), (math.pi / 2, 0, 0)))
    return M
@model
def m_md_hframe(): return hframe('md_hframe', 14.9)
@model
def m_md_hframe_l(): return hframe('md_hframe_l', 18.6)

def hammer(name, L):
    """a hammer hanging from its pivot (the origin): an I-beam shaft down to a head across the road's direction, 4.4 m
    long and 1.6 m round (MD.hammer), banded steel with red and white striped faces."""
    M = Mdl(name, ground=None)
    M.add(cyl(0.7, 0.7, 1.6, 10, y0=-0.8), C['steel3'], T((0, 0, 0), (math.pi / 2, 0, 0)))
    M.add(box(0.7, L - 1.2, 0.18, y0=True), C['steel2'], T((0, -L + 1.2, 0)))
    for sz in (-1, 1): M.add(box(0.18, L - 1.2, 0.7, y0=True), C['steel2'], T((0, -L + 1.2, sz * 0.1)))
    M.add(box(1.4, 0.8, 1.6, y0=True), C['steel'], T((0, -L + 1.3, 0)))
    for k in range(5):
        a, b = -2.2 + 4.4 * k / 5, -2.2 + 4.4 * (k + 1) / 5
        M.add(cyl(1.6 if k % 2 == 0 else 1.5, 1.6 if k % 2 == 0 else 1.5, b - a, 14, caps=False, y0=a), C['steel'] if k % 2 else C['steel3'], T((0, -L, 0), (math.pi / 2, 0, 0)))
    for sz in (-1, 1):
        for k in range(8):
            a0, a1 = TAU * k / 8, TAU * (k + 1) / 8
            M.addfm([(0, -L, sz * 2.21), (math.sin(a0) * 1.6, -L + math.cos(a0) * 1.6, sz * 2.21), (math.sin(a1) * 1.6, -L + math.cos(a1) * 1.6, sz * 2.21)], [[0, 1, 2] if sz > 0 else [0, 2, 1]], [C['red'] if k % 2 else C['white']])
    return M
@model
def m_md_hammer(): return hammer('md_hammer', 12.0)
@model
def m_md_hammer_l(): return hammer('md_hammer_l', 15.0)

# ================================================================== the flame vents
@model
def m_md_vent():
    """a flame vent in the road: a round steel rim, a grate over a glowing throat."""
    M = Mdl('md_vent', ground=0.0)
    V, F = lathe([(1.3, -0.02), (1.3, 0.06), (1.0, 0.06), (1.0, 0.02)], 14, caps=(False, False)); M.add((V, F), C['steel3'])
    M.add(cyl(1.0, 1.0, 0.02, 14, y0=-0.04), C['hot'])
    for k in range(-3, 4): M.add(box(0.12, 0.05, 2.0 * math.sqrt(max(0.05, 1 - (k / 3.4) ** 2)), y0=True), C['black'], T((k * 0.27, 0.0, 0)))
    for k in range(6): a = TAU * k / 6; M.add(box(0.3, 0.04, 0.12, y0=True), C['yellow'], T((math.sin(a) * 1.5, 0.0, math.cos(a) * 1.5), (0, a, 0)))
    return M

# ================================================================== the arenas: the doors' floor and the pinball field
def arena(name, W, L):
    """a steel floor W wide and L long, its top at the origin: plates in a chequer of two greys, a hazard band down each
    side, its sides down into the lava."""
    M = Mdl(name, ground=None); nx, nz = max(2, round(W / 4)), max(2, round(L / 4))
    for i in range(nx):
        for j in range(nz):
            x0, x1 = -W / 2 + W * i / nx, -W / 2 + W * (i + 1) / nx; z0, z1 = -L / 2 + L * j / nz, -L / 2 + L * (j + 1) / nz
            M.addfm([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], [[0, 3, 2, 1]], [C['steel2'] if (i + j) % 2 else C['steel3']])
    for sx in (-1, 1): hazard_bar(M, (sx * (W / 2 - 0.5), -L / 2), (sx * (W / 2 - 0.5), L / 2), 0.03, 1.0, max(4, round(L / 2)), 0.0)
    M.add(box(W, -LAVA + 1.6, L, y0=True), C['steel'], T((0, LAVA - 1.65, 0)))
    M.up = {C['steel2'], C['steel3']}
    return M
@model
def m_md_arena_doors(): return arena('md_arena_doors', 32.0, 125.0)
@model
def m_md_arena_bump(): return arena('md_arena_bump', 34.0, 155.0)

# ================================================================== the doors
@model
def m_md_doorwall():
    """the wall of doors: seven posts 0.8 m wide between six doorways 4.4 m wide (MD.doors), a lintel 3.6 m up with a
    row of lamps, and a sign frame on top."""
    M = Mdl('md_doorwall', ground=0.0); W, w, post = 32.0, 4.4, 0.8
    for k in range(7):
        x = -W / 2 + post / 2 + k * (w + post)
        M.add(box(post, 4.6, 1.0, ch=0.04, y0=True), C['steel2'], T((x, 0, 0)))
        for y in (0.4, 1.6, 2.8): M.add(box(post + 0.04, 0.5, 1.04, y0=True), C['yellow'] if k % 2 else C['black'], T((x, y, 0)))
    M.add(box(W, 0.9, 1.2, ch=0.05, y0=True), C['steel'], T((0, 3.7, 0)))
    for k in range(6): lamp(M, -W / 2 + post + w / 2 + k * (w + post), 4.2, -0.65, C['glow'], 0.18)
    M.add(box(10, 2.2, 0.3, y0=True), C['purple'], T((0, 4.6, 0)))
    for k in range(5): M.add(box(1.2, 1.2, 0.08, y0=True), C['yellow'], T((-4 + k * 2, 5.1, -0.18), (0, 0, math.pi / 4)))
    return M

@model
def m_md_door():
    """a door: a panel 4.4 m wide, 3.6 m high, 0.4 m thick, its foot's middle at the origin; every door looks the same
    (some burst, some are steel: the game picks which), teal with a big yellow chevron and a frame."""
    M = Mdl('md_door', ground=0.0); w, h, t = 4.4, 3.6, 0.36
    M.add(box(w - 0.1, h - 0.05, t, ch=0.04, y0=True), C['teal'])
    for sz in (-1, 1):
        z = sz * (t / 2 + 0.005)
        for arm in ([(-1.5, 1.0), (-0.9, 1.0), (0, 2.0), (0, 2.7)], [(0, 2.7), (0, 2.0), (0.9, 1.0), (1.5, 1.0)]):
            pts = [(x, y, z) for x, y in (arm if sz > 0 else arm[::-1])]
            M.keep = getattr(M, 'keep', set()) | {C['yellow']}; M.addfm(pts, [[0, 1, 2, 3]], [C['yellow']])
        M.add(box(w - 0.1, 0.18, 0.03), C['white'], T((0, h - 0.2, z))); M.add(box(w - 0.1, 0.18, 0.03), C['white'], T((0, 0.15, z)))
    return M

# ================================================================== the presses
@model
def m_md_pframe():
    """a press's frame over the causeway: two columns 7.6 m out (MD.press.col) from the lava to a crown 11 to 13 m up,
    the hydraulic cylinder in its middle and hazard bands round the columns' feet."""
    M = Mdl('md_pframe', ground=None)
    for sx in (-1, 1):
        M.add(box(1.4, 13.5 - LAVA, 5.4, ch=0.06, y0=True), C['steel2'], T((sx * 7.6, LAVA - 0.5, 0)))
        for k in range(4): M.add(box(1.46, 0.5, 5.46, y0=True), C['yellow'] if k % 2 == 0 else C['black'], T((sx * 7.6, 0.1 + k * 0.5, 0)))
        lamp(M, sx * 7.6, 13.9, 0, C['red'], 0.3)
    M.add(box(17.4, 2.4, 6.0, ch=0.08, y0=True), C['steel'], T((0, 11.2, 0)))
    M.add(cyl(1.6, 1.6, 3.0, 14, y0=8.4), C['steel3']); M.add(cyl(1.8, 1.8, 0.3, 14, y0=8.3), C['yellow'])
    for sx in (-1, 1): M.add(cyl(0.3, 0.3, 4.5, 6, y0=8.0), C['steel'], T((sx * 3.5, 0, 1.8)))
    return M

@model
def m_md_phead():
    """a press's head, its underside at the origin: a block 12.8 m across, 2.2 m high and 5.2 m along (MD.press: hx, hy,
    hz), ridged underneath, hazard stripes round its sides, the ram up into the cylinder."""
    M = Mdl('md_phead', ground=None); W, H, D = 12.8, 2.2, 5.2
    M.add(box(W, H - 0.3, D, ch=0.06, y0=True), C['steel3'], T((0, 0.3, 0)))
    for k in range(9): M.add(box(W - 0.2, 0.3, 0.36, y0=True), C['steel'], T((0, 0.0, -D / 2 + 0.3 + k * (D - 0.6) / 8)))
    n = 16
    for k in range(n):
        x = -W / 2 + W * (k + 0.5) / n
        for sz in (-1, 1): M.add(box(W / n, 0.7, 0.05), C['yellow'] if k % 2 else C['black'], T((x, 1.3, sz * (D / 2 + 0.02))))
    M.add(cyl(0.8, 0.8, 8.0, 12, y0=H), '#c8ccd0')
    return M

# ================================================================== the pinball field
@model
def m_md_bumper():
    """a bumper 1.4 m round (MD.bumpers.r), its foot at the origin: a steel base, a ring of lamps round a white skirt,
    a red cap with a yellow star."""
    M = Mdl('md_bumper', ground=0.0)
    M.add(cyl(1.55, 1.45, 0.25, 16), C['steel2'])
    M.add(cyl(1.4, 1.4, 0.7, 16, caps=False, y0=0.25), C['white'])
    for k in range(10): a = TAU * k / 10; lamp(M, math.sin(a) * 1.42, 0.62, math.cos(a) * 1.42, C['glow'], 0.12)
    V, F = lathe([(1.45, 0.95), (1.3, 1.15), (0.8, 1.3), (0.0, 1.36)], 16, caps=(True, False)); M.add((V, F), C['red'])
    for k in range(5):
        a = TAU * k / 5; M.addfm([(0, 1.37, 0), (math.sin(a - 0.25) * 0.35, 1.37, math.cos(a - 0.25) * 0.35), (math.sin(a) * 0.95, 1.33, math.cos(a) * 0.95)], [[0, 2, 1]], [C['yellow']])
        M.addfm([(0, 1.37, 0), (math.sin(a) * 0.95, 1.33, math.cos(a) * 0.95), (math.sin(a + 0.25) * 0.35, 1.37, math.cos(a + 0.25) * 0.35)], [[0, 2, 1]], [C['yellow']])
    M.up = {C['yellow']}
    return M

@model
def m_md_spikes():
    """4 m of spikes along an edge (z), their rail's foot at the origin: two staggered rows of steel spikes on a rail."""
    M = Mdl('md_spikes', ground=0.0)
    M.add(box(1.0, 0.25, 4.0, y0=True), C['black'])
    hazard_bar(M, (0.42, -2), (0.42, 2), 0.02, 0.16, 4, 0.25)
    for k in range(8):
        z = -1.75 + k * 0.5; x = -0.22 if k % 2 else 0.18
        M.add(cyl(0.2, 0.0, 1.05, 5, y0=0.25), C['steel3'], T((x, 0, z)))
        M.add(cyl(0.05, 0.0, 0.2, 5, y0=1.1), C['red'], T((x, 0, z)))
    return M

# ================================================================== the hatches
@model
def m_md_hatch():
    """one half of a hatch: 5.2 m across (MD.plates.hw: the road's middle to the housing), 16.05 m along, its top at the
    origin; tread in two greys, a yellow and black edge where the halves meet (x -2.6)."""
    M = Mdl('md_hatch', ground=None); w, L = 5.2, 16.05
    nz = 10
    for j in range(nz):
        for i in range(3):
            x0, x1 = -w / 2 + w * i / 3, -w / 2 + w * (i + 1) / 3; z0, z1 = -L / 2 + L * j / nz, -L / 2 + L * (j + 1) / nz
            M.addfm([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)], [[0, 3, 2, 1]], [C['steel3'] if (i + j) % 2 else C['steel2']])
    M.add(box(w, 0.4, L, y0=True), C['steel'], T((0, -0.42, 0)))
    hazard_bar(M, (-w / 2 + 0.25, -L / 2), (-w / 2 + 0.25, L / 2), 0.02, 0.5, 12, 0.0)
    M.up = {C['steel2'], C['steel3']}
    return M

@model
def m_md_housing():
    """10 m of the housing beside the hatches, which the halves slide into: a steel box 5.2 m wide rising 0.6 m over the
    road out of the lava, with hydraulic ribs on its side and a warning lamp."""
    M = Mdl('md_housing', ground=None); W, L = 5.2, 10.0
    M.add(box(W, 0.6 - LAVA + 1, L, ch=0.05, y0=True), C['steel2'], T((0, LAVA - 1, 0)))
    hazard_bar(M, (-W / 2 + 0.3, -L / 2), (-W / 2 + 0.3, L / 2), 0.03, 0.5, 6, 0.6)
    for k in range(3): M.add(cyl(0.22, 0.22, 3.2, 6, y0=-1.6), '#c8ccd0', T((0.4, 0.75, -3.3 + k * 3.3), (0, 0, math.pi / 2)))
    lamp(M, W / 2 - 0.5, 0.85, 0, C['orange'], 0.2)
    return M

# ================================================================== the turntables
def disc(name, posts):
    """a turntable 19.5 m round, its top at the origin: twelve sectors in two colours with yellow arrows round the rim
    (it turns), a striped edge, a skirt down to the lava; posts: padded posts turning with it (MD.discs.b: 11 m out)."""
    M = Mdl(name, ground=None); R = 19.5; K = 36
    for k in range(K):
        a0, a1 = TAU * k / K, TAU * (k + 1) / K
        for (r0, r1, spec) in ((0, 15.5, C['steel2'] if (k // 3) % 2 else C['steel3']), (15.5, 18.5, C['blue'] if name.endswith('posts') else C['pink']), (18.5, R, C['yellow'] if k % 2 else C['black'])):
            p = [(math.sin(a) * r, 0.0, math.cos(a) * r) for a, r in ((a0, r0), (a1, r0), (a1, r1), (a0, r1))]
            if r0 == 0: M.addfm([p[0], p[2], p[3]], [[0, 1, 2]], [spec])
            else: M.addfm(p, [[0, 1, 2, 3]], [spec])
    for k in range(6):
        a = TAU * k / 6
        M.addfm([(math.sin(a + d / 17.0) * r, 0.01, math.cos(a + d / 17.0) * r) for r, d in [(15.9, -1.0), (17.0, 1.2), (18.1, -1.0)]], [[0, 1, 2]], [C['yellow']])
    V, F = lathe([(R, LAVA - 1.4), (R, -0.02)], K, caps=(False, False)); M.add((V, F), C['steel'])
    M.add(cyl(3, 3, -LAVA + 2, 12, y0=LAVA - 2), C['steel'])
    if posts:
        for j in range(3):
            a = TAU * j / 3; x, z = math.cos(a) * 11.0, math.sin(a) * 11.0
            stripes_cyl(M, 0.9, 0, 2.4, 4, [C['red'], C['white']], 12, at=(x, 0, z))
            lamp(M, x, 2.55, z, C['glow'], 0.3)
    M.up = {C['steel2'], C['steel3'], C['blue'], C['pink'], C['yellow'], C['black']}
    return M
@model
def m_md_disc(): return disc('md_disc', False)
@model
def m_md_disc_posts(): return disc('md_disc_posts', True)

# ================================================================== the fan
@model
def m_md_fanring():
    """the fan's ring frame, its hub's height at the origin (HUB, MD.fan.hub: 7.5 m over the road, so the blades sweep
    through the flight): a ring 11 m round across the gap, legs either side down to the lava, and the support down to the
    hub behind the blades."""
    M = Mdl('md_fanring', ground=None); R = 11.2; K = 32; HUB = 7.5
    V, F = [], []
    rings = [ring((0, 0, -0.6), R, R, K), ring((0, 0, -0.6), R + 0.9, R + 0.9, K), ring((0, 0, 0.6), R + 0.9, R + 0.9, K), ring((0, 0, 0.6), R, R, K)]
    for k in range(K):
        for j in range(4):
            a, b = rings[j], rings[(j + 1) % 4]
            M.addfm([a[k], a[(k + 1) % K], b[(k + 1) % K], b[k]], [[0, 1, 2, 3]], [C['yellow'] if (k // 2) % 2 else C['black']])
    for sx in (-1, 1):
        M.add(box(1.4, HUB - LAVA + 2, 1.4, y0=True), C['steel2'], T((sx * 11.6, -HUB + LAVA - 1, 0)))
        lamp(M, sx * 12.4, 0, 0, C['red'], 0.35)
    M.add(box(0.8, R - 1.4, 0.8, y0=True), C['steel2'], T((0, 1.4, 1.1)))
    M.add(cyl(1.0, 1.0, 1.0, 10, y0=0.2), C['steel'], T((0, 0, 0), (math.pi / 2, 0, 0)))
    return M

@model
def m_md_fan():
    """the fan, turning about the road's direction (z) round its hub at the origin: three blades from 1.3 to 10.2 m out,
    2.2 m wide and 0.35 thick (MD.fan), striped at the tips, a nose cone."""
    M = Mdl('md_fan', ground=None)
    for j in range(3):
        a = TAU * j / 3; Mr = T((0, 0, 0), (0, 0, a))
        for k in range(6):
            r0, r1 = 1.3 + (10.2 - 1.3) * k / 6, 1.3 + (10.2 - 1.3) * (k + 1) / 6
            w0, w1 = 1.3 - 0.25 * k / 6, 1.3 - 0.25 * (k + 1) / 6
            V = [(r0, -w0, -0.17), (r1, -w1, -0.17), (r1, w1, -0.17), (r0, w0, -0.17), (r0, -w0, 0.17), (r1, -w1, 0.17), (r1, w1, 0.17), (r0, w0, 0.17)]
            F = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
            M.add((V, F), (C['red'] if k % 2 else C['white']) if k >= 4 else C['steel3'], Mr)
    M.add(cyl(1.6, 1.6, 1.0, 14, y0=-0.5), C['steel2'], T((0, 0, 0), (math.pi / 2, 0, 0)))
    V, F = lathe([(1.5, 0), (1.1, 0.7), (0.0, 1.2)], 14, caps=(False, False)); M.add((V, F), C['yellow'], T((0, 0, -0.5), (-math.pi / 2, 0, 0)))
    return M

# ================================================================== the start, the finish, the crowd
@model
def m_md_gate():
    """the gantry over the start and the finish: two lattice pillars, a girder with a chequered banner and the start
    lights, floodlights either side."""
    M = Mdl('md_gate', ground=0.0)
    for sx in (-1, 1):
        lattice(M, sx * 7.6, 0, 0, 9.0, 1.2, C['steel2'])
        M.add(box(2.2, 0.6, 2.2, y0=True), C['concrete'], T((sx * 7.6, 0, 0)))
        for k in range(2): M.add(box(1.2, 0.8, 0.3, y0=True), C['white'], T((sx * 7.6, 9.2 + k * 0.9, -0.5)))
    M.add(box(17, 2.0, 1.2, ch=0.05, y0=True), C['black'], T((0, 7.6, 0)))
    for k in range(20):
        for r in range(2):
            M.add(box(0.8, 0.9, 0.05), C['white'] if (k + r) % 2 else C['black'], T((-8 + k * 0.84, 8.1 + r * 0.9, -0.62)))
            M.add(box(0.8, 0.9, 0.05), C['white'] if (k + r) % 2 else C['black'], T((-8 + k * 0.84, 8.1 + r * 0.9, 0.62)))
    for k in range(5): lamp(M, -2.4 + k * 1.2, 7.3, -0.7, C['red'], 0.3)
    return M

@model
def m_md_stand():
    """a grandstand 12 m wide, its front (towards the road) at +z: five rows of seats stepping up to the back, a canopy
    on posts with the show's colours along its edge."""
    M = Mdl('md_stand', ground=0.0)
    for r in range(5):
        z = 2.4 - r * 1.1; y = 0.2 + r * 0.75
        M.add(box(12, y, 1.1, y0=True), C['concrete2'], T((0, 0, z)))
        for k in range(12): M.add(box(0.9, 0.3, 0.45, y0=True), [C['red'], C['yellow'], C['blue'], C['pink']][(k + r) % 4], T((-5.5 + k, y, z + 0.2)))
    for sx in (-1, 1): M.add(box(0.3, 6.6, 0.3, y0=True), C['steel2'], T((sx * 5.8, 0, -2.4)))
    M.add(box(12.4, 0.3, 4.6, y0=True), C['steel'], T((0, 6.6, -0.4), (0.12, 0, 0)))
    for k in range(12): M.add(box(1.03, 0.5, 0.05, y0=True), C['yellow'] if k % 2 else C['purple'], T((-5.7 + k * 1.03, 6.1, 1.85)))
    return M

# ================================================================== the foundry
@model
def m_md_furnace():
    """a blast furnace: a tall riveted stack narrowing to its throat, the bustle main round it, downcomers to a dust
    catcher, platforms and stairs, and the glowing tap hole at its foot."""
    M = Mdl('md_furnace', ground=0.0)
    V, F = lathe([(6.0, 0), (6.4, 3), (5.4, 8), (4.2, 18), (3.2, 22), (2.0, 24.5), (2.0, 27)], 14); M.addfm(V, F, shade_by_up(V, F, C['rust'], 1.1, 0.85))
    for y in (6, 12, 18): M.add(cyl(6.6 - y * 0.12, 6.6 - y * 0.12, 0.5, 14, y0=y), C['steel2'])
    M.add(cyl(7.2, 7.2, 1.2, 14, caps=False, y0=4.0), C['steel'])
    V, F = tube([(1.5, 27, 0), (1.5, 31, 0), (6, 33, 0), (12, 25, 2), (13, 12, 2)], 1.0, 8); M.add((V, F), C['steel2'])
    V, F = tube([(-1.5, 27, 0), (-1.5, 31, 0), (-6, 33, 0), (-11, 28, -3)], 0.9, 8); M.add((V, F), C['steel2'])
    V, F = lathe([(3.2, 6), (3.2, 12), (1.0, 15), (0.8, 16)], 12); M.add((V, F), C['steel3'], T((13, 0, 2)))
    for k in range(4): M.add(box(0.5, 6, 0.5, y0=True), C['steel'], T((13 + (k % 2 - 0.5) * 4, 0, 2 + (k // 2 - 0.5) * 4)))
    M.add(box(8, 0.3, 3, y0=True), C['yellow'], T((0, 10, 7)))
    M.add(box(3.0, 2.4, 1.0, y0=True), C['hot'], T((0, 0.2, 6.0)))
    V, F = tube([(0, 0.4, 6.6), (0, 0.15, 12)], 0.6, 6, caps=False); M.add((V, F), C['glow'])
    return M

@model
def m_md_tower():
    """a cooling tower: a concrete hyperboloid 30 m high on its legs, the plume's lip stained dark."""
    M = Mdl('md_tower', ground=0.0)
    prof = [(7.5, 2.0), (6.6, 8), (5.2, 18), (4.9, 24), (5.3, 30)]
    V, F = lathe(prof, 18, caps=(False, False)); M.addfm(V, F, [C['concrete'] if V[f[0]][1] < 26 else C['slag2'] for f in F])
    for k in range(12): a = TAU * k / 12; V2, F2 = strut((math.sin(a) * 7.8, 0, math.cos(a) * 7.8), (math.sin(a + 0.26) * 7.5, 2.1, math.cos(a + 0.26) * 7.5), 0.5); M.add((V2, F2), C['concrete2'])
    return M

@model
def m_md_tanks():
    """three gas tanks in a row on saddles, pipes along their tops and a ladder."""
    M = Mdl('md_tanks', ground=0.0)
    for k in range(3):
        z = -4.5 + k * 4.5
        V, F = lathe([(0.01, -7), (1.6, -6.4), (1.9, -5.6), (1.9, 5.6), (1.6, 6.4), (0.01, 7)], 12); M.addfm(V, F, shade_by_up(V, F, C['white'] if k != 1 else C['yellow'], 1.1, 0.8), T((0, 2.6, z), (0, 0, math.pi / 2)))
        for x in (-4, 0, 4): M.add(box(0.6, 1.1, 3.0, y0=True), C['concrete2'], T((x, 0, z)))
    V, F = tube([(-7, 4.8, -4.5), (7, 4.8, -4.5), (7, 4.8, 4.5), (-7, 4.8, 4.5)], 0.3, 6); M.add((V, F), C['steel2'])
    return M

@model
def m_md_hall():
    """a casting hall: a steel shed with a sawtooth roof, glowing windows along its sides, a big open door with the fire
    of the furnaces inside."""
    M = Mdl('md_hall', ground=0.0); W, D, H = 22, 16, 10
    M.add(box(W, H, D, y0=True), C['steel2'])
    for k in range(5):
        x0 = -W / 2 + W * k / 5; x1 = x0 + W / 5
        M.addfm([(x0, H, -D / 2), (x1, H, -D / 2), (x1, H + 3.2, -D / 2), (x0, H, D / 2), (x1, H, D / 2), (x1, H + 3.2, D / 2)],
                [[0, 3, 4, 1], [1, 4, 5, 2], [0, 2, 5, 3], [0, 1, 2], [3, 5, 4]], [C['steel'], C['glass'], C['steel'], C['steel2'], C['steel2']])
    for sz in (-1, 1):
        for k in range(6): M.add(box(2.2, 1.4, 0.05), C['glass'], T((-W / 2 + 2 + k * 3.6, 6.5, sz * (D / 2 + 0.03))))
    M.add(box(7, 7, 0.05, y0=True), C['hot'], T((0, 0, D / 2 + 0.04)))
    M.add(box(7.6, 0.5, 0.3, y0=True), C['yellow'], T((0, 7, D / 2 + 0.1)))
    M.add(cyl(0.8, 0.8, 8, 8, y0=H), C['steel'], T((W / 2 - 2, 0, -D / 2 + 2)))
    return M

@model
def m_md_ladle():
    """a ladle on a tipping frame pouring a stream of molten metal into a channel of lava."""
    M = Mdl('md_ladle', ground=0.0)
    for sx in (-1, 1): M.add(box(0.8, 8, 2.0, y0=True), C['yellow'], T((sx * 4.2, 0, 0)))
    M.add(box(9.2, 0.8, 1.4, y0=True), C['yellow'], T((0, 8, 0)))
    rot = (0.0, 0.0, -0.7)
    V, F = lathe([(2.6, -2.2), (3.2, 0.5), (3.5, 2.4)], 14, caps=(True, False)); M.addfm(V, F, shade_by_up(V, F, C['slag2'], 1.1, 0.85), T((0, 6, 0), rot))
    M.add(cyl(3.2, 3.2, 0.1, 14, y0=2.3), C['glow'], T((0, 6, 0), rot))
    for sx in (-1, 1): M.add(cyl(0.5, 0.5, 0.8, 8, y0=-0.4), C['steel'], T((sx * 3.7, 6, 0), (0, 0, math.pi / 2)))
    V, F = tube([(2.9, 8.2, 0), (4.4, 6.0, 0), (5.0, 2.0, 0), (5.1, 0.0, 0)], [0.5, 0.45, 0.4, 0.5], 8); M.add((V, F), C['glow'])
    M.add(box(3, 0.1, 3, y0=True), C['hot'], T((5.2, 0.02, 0)))
    return M

@model
def m_md_stack():
    """a chimney 40 m high in red and white bands, a gallery near its top and a stack of slag at its foot."""
    M = Mdl('md_stack', ground=0.0)
    for k in range(8):
        y0, y1 = k * 5.0, (k + 1) * 5.0; r0, r1 = 2.6 - k * 0.12, 2.6 - (k + 1) * 0.12
        M.add(cyl(r0, r1, 5.0, 12, caps=(k == 7), y0=y0), C['red'] if k >= 5 and k % 2 else (C['white'] if k >= 5 else C['concrete'] if k % 2 else C['concrete2']))
    M.add(cyl(2.4, 2.4, 0.4, 12, y0=33), C['steel']); M.add(cyl(1.75, 1.75, 0.2, 12, y0=40.0), C['slag'])
    V, F = ico(4, 1.6, 3.4, 1, 0.2, random.Random(4), flat=0); M.add((V, F), C['slag2'], T((4, 0, 2)))
    return M

@model
def m_md_slag():
    """a lump of slag in the lava, its waterline at the origin: dark and cracked, the cracks still glowing."""
    M = Mdl('md_slag', ground=None); rng = random.Random(11)
    V, F = ico(1.6, 1.3, 1.4, 1, 0.3, rng, flat=-0.6); M.addfm(V, F, [C['hot'] if rng.random() < 0.12 else (C['slag2'] if rng.random() < 0.5 else C['slag']) for f in F])
    return M

@model
def m_md_pillar():
    """a broken concrete pillar standing in the lava, its bent rebar sticking out of the top."""
    M = Mdl('md_pillar', ground=None)
    M.add(box(1.4, 5.0, 1.4, ch=0.05, y0=True), C['concrete2'], T((0, -1.0, 0)))
    M.addfm([(-0.7, 4.0, -0.7), (0.7, 4.0, -0.7), (0.7, 3.4, 0.7), (-0.7, 4.6, 0.7)], [[0, 3, 2, 1]], [C['concrete']])
    for k in range(4): V, F = tube([((k % 2 - 0.5) * 0.9, 3.6, (k // 2 - 0.5) * 0.9), ((k % 2 - 0.5) * 1.3, 5.2, (k // 2 - 0.5) * 1.1)], 0.06, 4); M.add((V, F), C['rust'])
    hazard_bar(M, (-0.71, -0.71), (0.71, -0.71), 0.4, 0.02, 3, 1.0)
    return M

@model
def m_md_pipebridge():
    """a pipe bridge over the causeway: a truss 30 m long on two legs out of the lava, three pipes along it, a hot one
    lagged in silver and a steam leak at a joint."""
    M = Mdl('md_pipebridge', ground=None)
    for sx in (-1, 1):
        M.add(box(1.0, 9.0 - LAVA + 1, 1.0, y0=True), C['steel2'], T((sx * 9, LAVA - 1, 0)))
        V, F = strut((sx * 9, 2, 0), (sx * 6, 7.4, 0), 0.35); M.add((V, F), C['steel2'])
    for sz in (-1, 1): M.add(box(30, 0.4, 0.4, y0=True), C['yellow'], T((0, 7.4, sz * 1.0)))
    for k in range(16): V, F = strut((-15 + k * 2, 7.6, -1.0), (-14 + k * 2, 7.6, 1.0), 0.15); M.add((V, F), C['steel'])
    for (z, r, spec) in ((-0.7, 0.4, '#c8ccd0'), (0.0, 0.3, C['rust']), (0.7, 0.35, C['blue'])):
        M.add(cyl(r, r, 30, 8, y0=-15), spec, T((0, 8.2 + r, z), (0, 0, math.pi / 2)))
    return M

# ================================================================== beside the course, standing in the lava
# (their origin is the lava's surface, z along the road; low enough that the camera sees the road over them)
def pontoon(M, w, l, spec=None):
    """a steel float, a hazard stripe round its edge and bollards on its corners; its deck is at y 1.0."""
    M.add(box(w, 1.8, l, ch=0.12, y0=True), spec or C['steel2'], T((0, -0.8, 0)))
    for sx in (-1, 1): hazard_bar(M, (sx * (w / 2 - 0.2), -l / 2 + 0.1), (sx * (w / 2 - 0.2), l / 2 - 0.1), 0.05, 0.36, int(l), 1.0)
    for sx in (-1, 1):
        for sz in (-1, 1): M.add(cyl(0.18, 0.22, 0.5, 6, y0=1.0), C['yellow'], T((sx * (w / 2 - 0.7), 0, sz * (l / 2 - 0.5))))

def worker(M, x, y, z, yaw=0.0, vest=None):
    """a foundry hand in a hard hat and a high-visibility vest."""
    t = lambda q: T((x + q[0] * math.cos(yaw) + q[2] * math.sin(yaw), y + q[1], z - q[0] * math.sin(yaw) + q[2] * math.cos(yaw)), (0, yaw, 0))
    M.add(box(0.42, 0.8, 0.3, y0=True), '#33405a', t((0, 0, 0))); M.add(box(0.54, 0.66, 0.34, y0=True), vest or C['orange'], t((0, 0.8, 0)))
    M.add(box(0.28, 0.28, 0.28, y0=True), '#d8a884', t((0, 1.48, 0))); M.add(cyl(0.24, 0.16, 0.16, 7, y0=1.72), C['white'], T((x, y, z)))

def container(M, x, y, z, spec, yaw=0.0, l=6.0):
    """a shipping container: its box, ribs down its sides, darker corner posts."""
    co, si = math.cos(yaw), math.sin(yaw); t = lambda q: T((x + q[0] * co + q[2] * si, y + q[1], z - q[0] * si + q[2] * co), (0, yaw, 0))
    M.add(box(2.4, 2.5, l, y0=True), spec, t((0, 0, 0)))
    for k in range(int(l / 1.5)):
        for sx in (-1, 1): M.add(box(0.08, 2.1, 0.3, y0=True), spec + '*0.86', t((sx * 1.22, 0.2, -l / 2 + 0.75 + k * 1.5)))
        M.add(box(2.1, 0.06, 0.3, y0=True), spec + '*1.12', t((0, 2.5, -l / 2 + 0.75 + k * 1.5)))

@model
def m_md_rack():
    """a pipe rack along the course: three trestles out of the lava, three pipes with flanges, a valve wheel."""
    M = Mdl('md_rack', ground=None)
    for z in (-6.4, 0, 6.4):
        for sx in (-1, 1): M.add(box(0.4, 4.6, 0.4, y0=True), C['steel2'], T((sx * 1.3, -1.2, z)))
        M.add(box(3.6, 0.35, 0.5, y0=True), C['yellow'], T((0, 3.2, z)))
        V, F = strut((-1.3, 0.4, z), (1.3, 3.0, z), 0.16); M.add((V, F), C['steel3'])
    for (x, r, spec) in ((-1.05, 0.42, '#c8ccd0'), (0.0, 0.32, C['orange']), (0.95, 0.38, C['teal'])):
        M.add(cyl(r, r, 16.2, 9, y0=-8.1), spec, T((x, 3.55 + r, 0), (math.pi / 2, 0, 0)))
        for z in (-8.0, -3.2, 3.2, 8.0): M.add(cyl(r + 0.14, r + 0.14, 0.24, 9, y0=-0.12), C['steel'], T((x, 3.55 + r, z), (math.pi / 2, 0, 0)))
    M.add(cyl(0.06, 0.06, 0.7, 5, y0=0), C['steel'], T((0.95, 4.3, 1.6))); M.add(cyl(0.5, 0.5, 0.1, 10, y0=0), C['red'], T((0.95, 5.0, 1.6)))
    return M

@model
def m_md_catwalk():
    """a catwalk on piles along the course, its railings yellow, hands leaning on them to watch the race."""
    M = Mdl('md_catwalk', ground=None)
    M.add(box(2.4, 0.25, 16.2, y0=True), C['steel3'], T((0, 2.6, 0)))
    for k in range(16): M.add(box(2.1, 0.03, 0.12, y0=True), C['steel'], T((0, 2.85, -7.5 + k)))
    for z in (-6, 0, 6):
        for sx in (-1, 1): M.add(cyl(0.2, 0.2, 4.0, 6, y0=-1.4), C['concrete'], T((sx * 0.9, 0, z)))
    for sx in (-1, 1):
        for y in (3.4, 3.95): M.add(box(0.09, 0.09, 16.2), C['yellow'], T((sx * 1.15, y, 0)))
        for k in range(9): M.add(box(0.09, 1.15, 0.09, y0=True), C['yellow'], T((sx * 1.15, 2.85, -8 + k * 2)))
    for (x, z, yaw, v) in ((0.6, -5.2, 0.2, None), (-0.55, -4.0, 2.6, '#d8f040'), (0.6, 1.4, -0.4, '#d8f040'), (0.5, 2.6, 0.5, None), (-0.6, 5.8, 1.4, None)): worker(M, x, 2.85, z, yaw, v)
    M.up = {C['steel3']}
    return M

@model
def m_md_barge():
    """a float with containers on it, two high, and drums lashed down beside them."""
    M = Mdl('md_barge', ground=None); pontoon(M, 8.4, 14)
    container(M, -1.6, 1.0, -2.6, C['teal']); container(M, 1.2, 1.0, -2.8, C['orange'], 0.04); container(M, -0.2, 3.56, -2.7, C['blue'], 0.1)
    container(M, -1.4, 1.0, 4.0, C['pink'], 1.5)
    for k in range(6): M.add(cyl(0.42, 0.42, 1.15, 9, y0=1.0), (C['red'], C['yellow'], C['blue'])[k % 3], T((2.6 - (k % 2) * 0.95, 0, 3.0 + (k // 2) * 0.95)))
    return M

@model
def m_md_reels():
    """a float with cable reels standing and lying on it, a generator in a white cabinet and a hand checking it."""
    M = Mdl('md_reels', ground=None); pontoon(M, 7, 10)
    for (x, z, sp, lie) in ((-1.6, -2.8, C['orange'], 0), (1.5, -3.0, C['blue'], 1), (-1.6, 0.6, C['red'], 1)):
        t = (lambda y: T((x, 1.0 + y, z))) if lie else (lambda y, x=x, z=z: T((x + y - 0.7, 2.45, z), (0, 0, -math.pi / 2)))
        M.add(cyl(1.4, 1.4, 0.16, 14), C['concrete'], t(0.0 if lie else 0)); M.add(cyl(0.95, 0.95, 1.2, 12, caps=False), sp, t(0.16)); M.add(cyl(1.4, 1.4, 0.16, 14), C['concrete'], t(1.36)); M.add(cyl(0.3, 0.3, 0.05, 8), C['black'], t(1.52))
    M.add(box(2.2, 1.9, 3.2, ch=0.06, y0=True), C['white'], T((1.7, 1.0, 1.8))); M.add(box(1.7, 0.1, 1.2, y0=True), C['steel'], T((1.7, 2.9, 1.2))); M.add(cyl(0.16, 0.16, 0.9, 7), C['steel'], T((1.7, 2.9, 2.7)))
    M.add(box(2.24, 0.3, 3.24, y0=True), C['teal'], T((1.7, 1.5, 1.8)))
    worker(M, -0.2, 1.0, 2.6, 1.3)
    return M

@model
def m_md_ingots():
    """a float of fresh ingots stacked to cool, the top ones still glowing, a hand with a rake."""
    M = Mdl('md_ingots', ground=None); pontoon(M, 7, 11, C['steel'])
    for (cx, cz) in ((-1.5, -2.6), (1.5, -2.4), (-1.3, 2.6)):
        for lay in range(3):
            for k in range(3 - lay % 2):
                o = (k - (2 - lay % 2) / 2) * 0.85; hot = (C['slag2'], C['hot'], C['glow'])[lay]
                V, F = loft([[(-0.36, 0, -1.2), (0.36, 0, -1.2), (0.26, 0.5, -1.15), (-0.26, 0.5, -1.15)], [(-0.36, 0, 1.2), (0.36, 0, 1.2), (0.26, 0.5, 1.15), (-0.26, 0.5, 1.15)]])
                M.add((V, F), hot, T((cx + (o if lay % 2 == 0 else 0), 1.0 + lay * 0.52, cz + (0 if lay % 2 == 0 else o)), (0, 0 if lay % 2 == 0 else math.pi / 2, 0)))
    worker(M, 1.8, 1.0, 1.8, 2.2, '#d8f040'); V, F = strut((1.5, 2.2, 2.0), (-0.2, 1.2, 2.4), 0.07); M.add((V, F), C['steel3'])
    return M

@model
def m_md_channel():
    """a launder: a trough on trestles carrying melt along the course, spilling from its end into the lake."""
    M = Mdl('md_channel', ground=None)
    for z in (-6, -0.5, 5):
        for sx in (-1, 1): V, F = strut((sx * 1.7, -1.0, z), (sx * 0.9, 2.4, z), 0.34); M.add((V, F), C['steel2'])
        M.add(box(3.0, 0.3, 0.5, y0=True), C['yellow'], T((0, 2.3, z)))
    M.add(box(2.4, 0.3, 15, y0=True), C['slag2'], T((0, 2.6, 0)))
    for sx in (-1, 1): M.add(box(0.36, 0.9, 15, y0=True), C['concrete2'], T((sx * 1.05, 2.8, 0)))
    M.add(box(1.76, 0.3, 15.1, y0=True), C['glow'], T((0, 2.95, 0)))
    M.add(box(0.5, 0.05, 15.1, y0=True), '#fff0b0', T((0.1, 3.24, 0)))
    V, F = tube([(0, 3.05, 7.4), (0, 2.8, 8.1), (0, 1.6, 8.6), (0, -0.4, 8.7)], [0.62, 0.55, 0.45, 0.6], 8); M.add((V, F), C['glow'])
    M.add(cyl(1.7, 1.4, 0.14, 10, y0=0.0), C['orange'], T((0, 0, 8.7)))
    return M

@model
def m_md_basalt():
    """a reef of basalt columns cooled out of the lake, some still glowing where they broke."""
    M = Mdl('md_basalt', ground=None); rng = random.Random(23)
    for a in range(-2, 3):
        for b in range(-3, 4):
            x, z = a * 1.9 + (b % 2) * 0.95, b * 1.65; d = math.hypot(x / 4.4, z / 5.0)
            if d > 1.02 - rng.random() * 0.3: continue
            h = (1.0 - d * d) * 2.6 * (0.55 + rng.random() * 0.75) + 0.25; sp = '#5a5250' if rng.random() < 0.5 else '#4a4341'
            M.add(cyl(1.08, 1.05, h + 1.0, 6, y0=-1.0), sp, T((x, 0, z), (0, math.pi / 6, 0)))
            M.add(cyl(0.99, 0.93, 0.05, 6, y0=h), C['hot'] if rng.random() < 0.08 else '#7a706c', T((x, 0, z), (0, math.pi / 6, 0)))
    return M

@model
def m_md_crane():
    """a jib crane on a float: a slewing post, a yellow lattice boom out over the lake, a hook block and a counterweight."""
    M = Mdl('md_crane', ground=None); pontoon(M, 6, 7, C['steel'])
    M.add(cyl(0.9, 0.7, 6.4, 9, y0=1.0), C['steel3']); M.add(box(2.2, 1.7, 2.4, ch=0.08, y0=True), C['yellow'], T((0, 6.6, 0)))
    M.add(box(1.5, 0.8, 0.06, y0=True), C['glass'], T((0, 7.1, 1.22)))
    for (dx, dy) in ((-0.45, 0), (0.45, 0), (0, 0.8)): V, F = strut((dx, 7.4 + dy, 1.0), (dx * 0.6, 8.6 + dy, 11.0), 0.16); M.add((V, F), C['yellow'])
    for k in range(10):
        z = 1.0 + k; y = 7.4 + k * 0.12; V, F = strut((-0.45, y, z), (0, y + 0.86, z + 0.5), 0.09); M.add((V, F), C['yellow']); V, F = strut((0.45, y, z), (0, y + 0.86, z + 0.5), 0.09); M.add((V, F), C['yellow'])
    M.add(box(1.8, 1.4, 1.5, y0=True), C['concrete'], T((0, 6.7, -2.2)))
    M.add(box(0.05, 4.6, 0.05, y0=True), C['black'], T((0, 4.0, 10.6))); M.add(box(0.6, 0.8, 0.4, y0=True), C['red'], T((0, 3.3, 10.6)))
    return M

run(os.path.join(ROOT, 'src', 'c9_meltdown_models.js'), 'MDM_RAW', "Meltdown's", 'mdPut (c9_meltdown)', {})
