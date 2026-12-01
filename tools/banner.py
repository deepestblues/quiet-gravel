#!/usr/bin/env python3
"""The README's banner: the rally car drifting a gravel corner, seen from above, and the name on the left.

    python3 tools/banner.py   # writes docs/banner.svg and docs/banner.jpg (rsvg-convert from Homebrew librsvg, then macOS sips)

Colours are the game's own: the tab icon's dark green and gravel orange, the intro's cream car with orange stripes.
The terrain, trees and gravel spray come from a fixed seed, so a rerun draws the same picture.
"""
import math, random, subprocess, os

W, H = 1600, 520
TOP, BOTTOM = 'QUIET', 'GRAVEL'
OUT = os.path.join(os.path.dirname(__file__), '..', 'docs')
rnd = random.Random(7)

# the road: a long left-hander, in from the right edge, out over the top
P0, P1, P2, P3 = (1660, 380), (1330, 390), (1150, 300), (1170, 150)
P4, P5, P6 = (1190, 20), (1050, -20), (1000, -80)


def bez(a, b, c, d, t):
    u = 1 - t
    return (u**3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t**3 * d[0],
            u**3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t**3 * d[1])


def road_pts(n=200):
    pts = [bez(P0, P1, P2, P3, i / n) for i in range(n)]
    pts += [bez(P3, P4, P5, P6, i / n) for i in range(n + 1)]
    return pts


RP = road_pts()


def dist_to_road(x, y):
    return min(math.hypot(x - px, y - py) for px, py in RP[::4])


def col(hexs, k):
    """Shade a hex colour by k (1 = as is)."""
    r, g, b = (int(hexs[i:i + 2], 16) for i in (1, 3, 5))
    c = lambda v: max(0, min(255, int(v * k)))
    return '#%02x%02x%02x' % (c(r), c(g), c(b))


svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
svg.append('<defs>'
           '<linearGradient id="fade" x1="0" x2="1" y1="0" y2="0">'
           '<stop offset="0" stop-color="#16241b" stop-opacity=".96"/><stop offset=".42" stop-color="#16241b" stop-opacity=".78"/>'
           '<stop offset=".62" stop-color="#16241b" stop-opacity="0"/></linearGradient>'
           '<radialGradient id="vig" cx=".72" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/>'
           '<stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>'
           '<filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>'
           '<filter id="blur2"><feGaussianBlur stdDeviation="2.2"/></filter>'
           '</defs>')

# low-poly ground: a jittered grid cut into triangles, lit from the top left
GREENS = ['#2f4a36', '#34503a', '#2b4532', '#3a5940', '#31503a']
cell = 64
nx, ny = W // cell + 2, H // cell + 2
grid = [[((i - 1) * cell + rnd.uniform(-22, 22), (j - 1) * cell + rnd.uniform(-22, 22)) for j in range(ny + 1)] for i in range(nx + 1)]
for i in range(nx):
    for j in range(ny):
        a, b, c, d = grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]
        for tri in ((a, b, c), (a, c, d)) if rnd.random() < .5 else ((a, b, d), (b, c, d)):
            cx_, cy_ = sum(p[0] for p in tri) / 3, sum(p[1] for p in tri) / 3
            near = dist_to_road(cx_, cy_)
            base = rnd.choice(GREENS)
            # a verge of dry grass and gravel either side of the road
            if near < 110:
                base = '#5f6a3f' if near < 80 else '#46603f'
            k = .86 + .26 * rnd.random() - .1 * (cy_ / H)
            pts = ' '.join(f'{x:.1f},{y:.1f}' for x, y in tri)
            svg.append(f'<polygon points="{pts}" fill="{col(base, k)}" stroke="{col(base, k)}" stroke-width=".6"/>')

# the road: a soft shoulder, the gravel, its two worn lines
road_d = (f'M{P0[0]},{P0[1]} C{P1[0]},{P1[1]} {P2[0]},{P2[1]} {P3[0]},{P3[1]} '
          f'C{P4[0]},{P4[1]} {P5[0]},{P5[1]} {P6[0]},{P6[1]}')
svg.append(f'<path d="{road_d}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="128" filter="url(#soft)"/>')
svg.append(f'<path d="{road_d}" fill="none" stroke="#a5683c" stroke-width="116" stroke-linecap="round"/>')
svg.append(f'<path d="{road_d}" fill="none" stroke="#c98552" stroke-width="102" stroke-linecap="round"/>')
svg.append(f'<path d="{road_d}" fill="none" stroke="#d99560" stroke-width="58" stroke-linecap="round" stroke-opacity=".55"/>')
for off in (-24, 24):  # the two lines cars wear into the gravel
    line = []
    for k in range(0, len(RP) - 1, 3):
        (x0, y0), (x1, y1) = RP[k], RP[k + 1]
        tx, ty = x1 - x0, y1 - y0
        L = math.hypot(tx, ty) or 1
        line.append(f'{x0 - ty / L * off:.1f},{y0 + tx / L * off:.1f}')
    svg.append(f'<polyline points="{" ".join(line)}" fill="none" stroke="#b57345" stroke-width="13" stroke-opacity=".55"/>')
# loose stones on the gravel
for _ in range(260):
    k = rnd.randrange(len(RP))
    x, y = RP[k]
    r = rnd.uniform(-48, 48)
    a = rnd.uniform(0, math.tau)
    x += r * math.cos(a); y += r * math.sin(a)
    s = rnd.uniform(1.2, 2.8)
    svg.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{s:.1f}" fill="{rnd.choice(["#e8b483", "#8f5a33", "#f0c79c"])}" fill-opacity=".7"/>')

# the car on the corner: where it is on the road, which way the road goes there
tc = .34
cx0, cy0 = bez(P0, P1, P2, P3, tc)
tx, ty = (lambda a, b: (b[0] - a[0], b[1] - a[1]))(bez(P0, P1, P2, P3, tc - .01), bez(P0, P1, P2, P3, tc + .01))
road_ang = math.degrees(math.atan2(ty, tx))
DRIFT = 40                       # a right-hander: nose turned in to the right of the road, the tail hung out left
car_ang = road_ang + DRIFT
cx0 += 6; cy0 -= 8              # a little to the outside of the line
Lc, BW = 118, 60

# tyre marks: the rear wheels' arcs, following the road and swinging out to where the wheels are now
ra = math.radians(car_ang)
for side in (-1, 1):
    wx = cx0 + math.cos(ra) * -.32 * Lc - math.sin(ra) * side * .27 * Lc   # this rear wheel, on the page
    wy = cy0 + math.sin(ra) * -.32 * Lc + math.cos(ra) * side * .27 * Lc
    pts = []
    for k in range(0, 46):
        u = k / 45
        t = tc - .3 + .3 * u
        x, y = bez(P0, P1, P2, P3, t)
        a, b = bez(P0, P1, P2, P3, t - .005), bez(P0, P1, P2, P3, t + .005)
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        x, y = x - dy / L * side * .27 * Lc, y + dx / L * side * .27 * Lc   # the wheel's own line along the road
        w = u ** 2.2
        pts.append((x * (1 - w) + wx * w, y * (1 - w) + wy * w))
    d = ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    svg.append(f'<polyline points="{d}" fill="none" stroke="#3a2416" stroke-opacity=".38" stroke-width="13" stroke-linecap="round"/>')

# the gravel spray: low-poly shards thrown out behind and outside the rear wheels
rr_ = math.radians(road_ang)
back = (-math.cos(rr_), -math.sin(rr_))           # back along the road
right = (math.sin(rr_), -math.cos(rr_))           # the outside of the corner, where the tail hangs
ra = math.radians(car_ang)
rear = (cx0 - math.cos(ra) * Lc * .36, cy0 - math.sin(ra) * Lc * .36)
for n in range(110):
    u = rnd.random()
    along = u * 210 * rnd.uniform(.5, 1.1)
    lat = (10 + u * 90) * rnd.uniform(.2, 1.1)
    x = rear[0] + back[0] * along + right[0] * lat + rnd.uniform(-12, 12)
    y = rear[1] + back[1] * along + right[1] * lat + rnd.uniform(-12, 12)
    s = (1 - u) * 18 + 4
    tri = [(x + s * math.cos(a), y + s * math.sin(a)) for a in (rnd.uniform(0, 6.3) + q * 2.1 for q in range(3))]
    op = .55 * (1 - u) + .08
    svg.append(f'<polygon points="{" ".join(f"{p:.1f},{q:.1f}" for p, q in tri)}" fill="{rnd.choice(["#e9b17d", "#f3d2a8", "#d6955f"])}" fill-opacity="{op:.2f}"/>')
# a dust cloud under the spray
for n in range(14):
    u = n / 13
    x = rear[0] + back[0] * (20 + u * 150) + right[0] * (20 + u * 110)
    y = rear[1] + back[1] * (20 + u * 150) + right[1] * (20 + u * 110)
    svg.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{30 + u * 50:.1f}" fill="#e6c49b" fill-opacity="{.22 * (1 - u) + .04:.2f}" filter="url(#soft)"/>')

# the car itself, drawn as the intro draws it (src/shell.html, drawCar): cream body, two orange stripes
L, B = Lc, BW
car = [f'<g transform="translate({cx0:.1f} {cy0:.1f}) rotate({car_ang:.1f})">']
car.append(f'<rect x="{-L/2 + 8}" y="{-B/2 + 10}" width="{L}" height="{B}" rx="9" fill="#000" fill-opacity=".38" filter="url(#blur2)"/>')
steer = -22   # front wheels countersteered, pointing where the car is going
for a, b, st in ((.31, .27, 1), (.31, -.27, 1), (-.32, .27, 0), (-.32, -.27, 0)):
    rot = f' rotate({steer if st else 0})'
    car.append(f'<g transform="translate({a*L:.1f} {b*L:.1f}){rot}"><rect x="{-L*.09:.1f}" y="{-L*.05:.1f}" width="{L*.18:.1f}" height="{L*.1:.1f}" rx="2" fill="#161718"/></g>')
car.append(f'<rect x="{-L/2}" y="{-B/2}" width="{L}" height="{B}" rx="{L*.07:.1f}" fill="#f2eee4"/>')
car.append(f'<rect x="{-L/2}" y="{-B*.13:.1f}" width="{L}" height="{B*.08:.1f}" fill="#e07a3c"/><rect x="{-L/2}" y="{B*.05:.1f}" width="{L}" height="{B*.08:.1f}" fill="#e07a3c"/>')
car.append(f'<polygon points="{L*.08:.1f},{-B*.38:.1f} {L*.2:.1f},{-B*.3:.1f} {L*.2:.1f},{B*.3:.1f} {L*.08:.1f},{B*.38:.1f}" fill="#1d2126"/>')
car.append(f'<polygon points="{-L*.24:.1f},{-B*.34:.1f} {-L*.3:.1f},{-B*.3:.1f} {-L*.3:.1f},{B*.3:.1f} {-L*.24:.1f},{B*.34:.1f}" fill="#1d2126"/>')
car.append(f'<rect x="{-L*.24:.1f}" y="{-B*.36:.1f}" width="{L*.32:.1f}" height="{B*.72:.1f}" fill="#e8e2d4"/>')
car.append(f'<rect x="{-L*.24:.1f}" y="{-B*.13:.1f}" width="{L*.32:.1f}" height="{B*.08:.1f}" fill="#e07a3c"/><rect x="{-L*.24:.1f}" y="{B*.05:.1f}" width="{L*.32:.1f}" height="{B*.08:.1f}" fill="#e07a3c"/>')
car.append(f'<rect x="{-L*.52:.1f}" y="{-B*.55:.1f}" width="{L*.08:.1f}" height="{B*1.1:.1f}" fill="#1d2126"/>')   # the wing
car.append(f'<rect x="{L*.36:.1f}" y="{-B*.3:.1f}" width="{L*.05:.1f}" height="{B*.6:.1f}" fill="#1d2126"/>')
for q in (-.22, -.07, .07, .22):
    car.append(f'<circle cx="{L*.385:.1f}" cy="{q*B:.1f}" r="{L*.017:.1f}" fill="#ffe7a8"/>')
car.append(f'<rect x="{L*.47:.1f}" y="{-B*.42:.1f}" width="{L*.03:.1f}" height="{B*.16:.1f}" fill="#fff3cf"/><rect x="{L*.47:.1f}" y="{B*.26:.1f}" width="{L*.03:.1f}" height="{B*.16:.1f}" fill="#fff3cf"/>')
car.append(f'<rect x="{-L*.5:.1f}" y="{-B*.42:.1f}" width="{L*.025:.1f}" height="{B*.14:.1f}" fill="#c0392b"/><rect x="{-L*.5:.1f}" y="{B*.28:.1f}" width="{L*.025:.1f}" height="{B*.14:.1f}" fill="#c0392b"/>')
car.append('</g>')

# low-poly trees, kept off the road, mostly on the right half
trees = []
for _ in range(400):
    x, y = rnd.uniform(860, W + 30), rnd.uniform(-30, H + 30)
    if dist_to_road(x, y) < 108 or math.hypot(x - cx0, y - cy0) < 160:
        continue
    if any(math.hypot(x - a, y - b) < 52 for a, b, _ in trees):
        continue
    trees.append((x, y, rnd.uniform(20, 34)))
    if len(trees) > 34:
        break
tree_svg = []
for x, y, r in sorted(trees, key=lambda t: t[1]):
    n = rnd.choice((6, 7, 8))
    ang0 = rnd.uniform(0, 1)
    poly = [(x + r * rnd.uniform(.85, 1.05) * math.cos(ang0 + k * math.tau / n), y + r * rnd.uniform(.85, 1.05) * math.sin(ang0 + k * math.tau / n)) for k in range(n)]
    shadow = ' '.join(f'{px + r*.45:.1f},{py + r*.55:.1f}' for px, py in poly)
    tree_svg.append(f'<polygon points="{shadow}" fill="#0d1a11" fill-opacity=".45"/>')
    base = rnd.choice(['#1f3a26', '#25442c', '#1b3322'])
    for k in range(n):  # facets round the crown, lit from the top left
        a, b = poly[k], poly[(k + 1) % n]
        mx, my = (a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y
        lit = .82 + .5 * max(0, (-mx - my) / (r * 1.42))
        tree_svg.append(f'<polygon points="{x:.1f},{y:.1f} {a[0]:.1f},{a[1]:.1f} {b[0]:.1f},{b[1]:.1f}" fill="{col(base, lit)}"/>')

svg += tree_svg + car

# the name on the left, over a dark fade
svg.append(f'<rect width="{W}" height="{H}" fill="url(#fade)"/>')
svg.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
font = "font-family=\"'Avenir Next', Avenir, Futura, 'Helvetica Neue', sans-serif\""
x0 = 120
svg.append(f'<text x="{x0}" y="228" {font} font-weight="200" font-size="128" letter-spacing="26" fill="#f1ede4">{TOP}</text>')
svg.append(f'<text x="{x0}" y="370" {font} font-weight="600" font-size="128" letter-spacing="26" fill="#f1ede4">{BOTTOM}</text>')
svg.append(f'<rect x="{x0 + 4}" y="262" width="120" height="3" fill="#e07a3c"/>')
svg.append(f'<text x="{x0 + 4}" y="430" {font} font-weight="400" font-size="19" letter-spacing="7" fill="#d8d2c4" fill-opacity=".75">25 STAGES · SIX CARS · PLAYS IN YOUR BROWSER</text>')
svg.append('</svg>')

os.makedirs(OUT, exist_ok=True)
svg_path = os.path.join(OUT, 'banner.svg')
with open(svg_path, 'w') as f:
    f.write('\n'.join(svg))
png = os.path.join(OUT, "banner.png")
subprocess.run(["rsvg-convert", "-w", str(W), "-o", png, svg_path], check=True)
subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "88", png, "--out", os.path.join(OUT, "banner.jpg")], check=True, capture_output=True)
os.remove(png)
print("wrote docs/banner.svg and docs/banner.jpg")
