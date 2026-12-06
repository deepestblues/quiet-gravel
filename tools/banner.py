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
Lc, BW = 134, 66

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

# the car itself: the intro's cream rally car with its two orange stripes (src/shell.html, drawCar), drawn in more
# detail: a body with flared arches, shaded from the top left, glass, a light pod, bonnet vents, mirrors and a wing
L, B = Lc, BW
hl, hw = L / 2, B / 2


def smooth_closed(pts):
    """A closed Catmull-Rom curve through pts, as an SVG path."""
    n = len(pts)
    d = f'M{pts[0][0]:.1f},{pts[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}'
    return d + 'Z'


# half the outline, nose to tail (x along the car, y out to its side), in fractions of its length and width
HALF = [(.5, .30), (.485, .62), (.45, .86), (.40, .99), (.31, 1.04), (.22, .99), (.14, .93), (-.10, .93),
        (-.20, .99), (-.30, 1.05), (-.40, 1.0), (-.465, .86), (-.5, .62), (-.505, .3)]
right = [(x * L, y * hw) for x, y in HALF]
outline = smooth_closed(right + [(x, -y) for x, y in reversed(right)])
inner = smooth_closed([(x * .97, y * .9) for x, y in right] + [(x * .97, -y * .9) for x, y in reversed(right)])

svg.append('<defs>'
           f'<linearGradient id="carBody" gradientUnits="userSpaceOnUse" x1="0" y1="{-hw}" x2="0" y2="{hw}">'
           '<stop offset="0" stop-color="#d8d1c2"/><stop offset=".22" stop-color="#fbf8f1"/><stop offset=".55" stop-color="#f0ebe0"/>'
           '<stop offset="1" stop-color="#bdb5a5"/></linearGradient>'
           f'<linearGradient id="carSheen" gradientUnits="userSpaceOnUse" x1="{hl}" y1="0" x2="{-hl}" y2="0">'
           '<stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".35" stop-color="#fff" stop-opacity=".22"/>'
           '<stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>'
           f'<linearGradient id="carStripe" gradientUnits="userSpaceOnUse" x1="0" y1="{-hw}" x2="0" y2="{hw}">'
           '<stop offset="0" stop-color="#f08a48"/><stop offset=".5" stop-color="#e07a3c"/><stop offset="1" stop-color="#b85d27"/></linearGradient>'
           f'<linearGradient id="carGlass" gradientUnits="userSpaceOnUse" x1="{L*.18}" y1="{-hw}" x2="{-L*.05}" y2="{hw}">'
           '<stop offset="0" stop-color="#7d8fa0"/><stop offset=".3" stop-color="#2b343e"/><stop offset=".7" stop-color="#151a1f"/><stop offset="1" stop-color="#0b0d10"/></linearGradient>'
           '<radialGradient id="carMud" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7a5232" stop-opacity=".55"/>'
           '<stop offset="1" stop-color="#7a5232" stop-opacity="0"/></radialGradient>'
           f'<clipPath id="carClip"><path d="{outline}"/></clipPath>'
           '</defs>')

# its shadow, cast down and to the right of the page whichever way the car points
car = [f'<g transform="translate({cx0 + 9:.1f} {cy0 + 12:.1f}) rotate({car_ang:.1f})"><path d="{outline}" transform="scale(1.04)" fill="#000" fill-opacity=".42" filter="url(#blur2)"/>'
       f'<rect x="{-hl - 4}" y="{-hw * 1.12:.1f}" width="{L * .1:.1f}" height="{B * 1.12:.1f}" fill="#000" fill-opacity=".3" filter="url(#blur2)"/></g>']
car.append(f'<g transform="translate({cx0:.1f} {cy0:.1f}) rotate({car_ang:.1f})">')

# wheels: under the body, only their outer shoulders show past the arches; the fronts countersteered
steer = -22
for a, side, st_ in ((.31, 1, 1), (.31, -1, 1), (-.30, 1, 0), (-.30, -1, 0)):
    rot = f' rotate({steer if st_ else 0})'
    w, h = L * .19, L * .105
    car.append(f'<g transform="translate({a * L:.1f} {side * hw * .93:.1f}){rot}">'
               f'<rect x="{-w / 2:.1f}" y="{-h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="3" fill="#121314"/>'
               + ''.join(f'<rect x="{-w / 2 + k * w / 6 + 1:.1f}" y="{-h / 2:.1f}" width="1.6" height="{h:.1f}" fill="#2a2c2f"/>' for k in range(6))
               + '</g>')

# the body
car.append(f'<path d="{outline}" fill="url(#carBody)" stroke="#8d8576" stroke-width="1"/>')
car.append(f'<g clip-path="url(#carClip)">')
# the stripes, nose to tail, each with a thin dark edge
for y0 in (-B * .14, B * .045):
    car.append(f'<rect x="{-hl - 2}" y="{y0:.1f}" width="{L + 4}" height="{B * .095:.1f}" fill="url(#carStripe)"/>')
    car.append(f'<rect x="{-hl - 2}" y="{y0 - .8:.1f}" width="{L + 4}" height=".8" fill="#5a3a22" fill-opacity=".5"/>'
               f'<rect x="{-hl - 2}" y="{y0 + B * .095:.1f}" width="{L + 4}" height=".8" fill="#5a3a22" fill-opacity=".5"/>')
# mud thrown up behind the wheels, thickest at the back
for a, s, r in ((-.44, 1, 16), (-.44, -1, 16), (-.52, 0, 20)):
    car.append(f'<ellipse cx="{a * L:.1f}" cy="{s * hw:.1f}" rx="{r * 1.4:.1f}" ry="{r * .7:.1f}" fill="url(#carMud)"/>')
car.append('</g>')
# panel lines: the bonnet's and the boot's shut lines, the doors
car.append(f'<path d="M{L * .2:.1f},{-hw * .86:.1f} Q{L * .23:.1f},0 {L * .2:.1f},{hw * .86:.1f}" fill="none" stroke="#8d8576" stroke-width=".9" stroke-opacity=".8"/>')
car.append(f'<path d="M{-L * .33:.1f},{-hw * .84:.1f} Q{-L * .35:.1f},0 {-L * .33:.1f},{hw * .84:.1f}" fill="none" stroke="#8d8576" stroke-width=".9" stroke-opacity=".8"/>')
for s in (1, -1):
    car.append(f'<line x1="{L * .02:.1f}" y1="{s * hw * .9:.1f}" x2="{L * .02:.1f}" y2="{s * hw * .78:.1f}" stroke="#8d8576" stroke-width=".9"/>')
# bonnet vents and the roof scoop
for s in (1, -1):
    for k in range(3):
        car.append(f'<rect x="{L * (.25 + k * .035):.1f}" y="{s * B * .25 - B * .05:.1f}" width="{L * .022:.1f}" height="{B * .1:.1f}" rx="1" fill="#1d2126" fill-opacity=".85"/>')
# the glasshouse: windscreen, side glass, roof, rear window
ws = f'M{L * .19:.1f},{-hw * .8:.1f} Q{L * .215:.1f},0 {L * .19:.1f},{hw * .8:.1f} L{L * .06:.1f},{hw * .69:.1f} Q{L * .07:.1f},0 {L * .06:.1f},{-hw * .69:.1f} Z'
car.append(f'<path d="{ws}" fill="url(#carGlass)"/>')
car.append(f'<path d="M{L * .17:.1f},{-hw * .62:.1f} L{L * .12:.1f},{-hw * .66:.1f} L{L * .09:.1f},{-hw * .1:.1f} L{L * .13:.1f},{-hw * .05:.1f} Z" fill="#fff" fill-opacity=".28"/>')
for s in (1, -1):
    car.append(f'<path d="M{L * .06:.1f},{s * hw * .7:.1f} L{-L * .23:.1f},{s * hw * .68:.1f} L{-L * .25:.1f},{s * hw * .8:.1f} L{L * .07:.1f},{s * hw * .83:.1f} Z" fill="#20262c"/>')
rw = f'M{-L * .24:.1f},{-hw * .66:.1f} L{-L * .24:.1f},{hw * .66:.1f} L{-L * .31:.1f},{hw * .56:.1f} Q{-L * .325:.1f},0 {-L * .31:.1f},{-hw * .56:.1f} Z'
car.append(f'<path d="{rw}" fill="url(#carGlass)"/>')
car.append(f'<rect x="{-L * .225:.1f}" y="{-hw * .64:.1f}" width="{L * .28:.1f}" height="{B * .64:.1f}" rx="5" fill="url(#carBody)" stroke="#a49c8c" stroke-width=".7"/>')
for y0 in (-B * .14, B * .045):
    car.append(f'<rect x="{-L * .225:.1f}" y="{y0:.1f}" width="{L * .28:.1f}" height="{B * .095:.1f}" fill="url(#carStripe)"/>')
car.append(f'<rect x="{L * .015:.1f}" y="{-B * .07:.1f}" width="{L * .04:.1f}" height="{B * .14:.1f}" rx="2" fill="#2a2f35"/>')            # the roof scoop
car.append(f'<rect x="{L * .02:.1f}" y="{-B * .05:.1f}" width="{L * .012:.1f}" height="{B * .1:.1f}" fill="#0d0f11"/>')
car.append(f'<circle cx="{-L * .18:.1f}" cy="{hw * .45:.1f}" r="1.3" fill="#1d2126"/>')                                                    # the aerial
# mirrors
for s in (1, -1):
    car.append(f'<path d="M{L * .15:.1f},{s * hw * .9:.1f} L{L * .12:.1f},{s * hw * 1.14:.1f} L{L * .085:.1f},{s * hw * 1.12:.1f} L{L * .1:.1f},{s * hw * .9:.1f} Z" fill="#2a2f35"/>')
# the nose: a light pod with four lamps, headlights in the corners, a splitter
car.append(f'<rect x="{L * .385:.1f}" y="{-B * .3:.1f}" width="{L * .05:.1f}" height="{B * .6:.1f}" rx="2.5" fill="#1d2126"/>')
for q in (-.22, -.075, .075, .22):
    car.append(f'<circle cx="{L * .41:.1f}" cy="{q * B:.1f}" r="{L * .021:.1f}" fill="#ffe7a8" stroke="#c9a85e" stroke-width=".8"/>'
               f'<circle cx="{L * .405:.1f}" cy="{q * B - 1:.1f}" r="{L * .007:.1f}" fill="#fff"/>')
for s in (1, -1):
    car.append(f'<path d="M{L * .455:.1f},{s * hw * .5:.1f} L{L * .49:.1f},{s * hw * .45:.1f} L{L * .475:.1f},{s * hw * .8:.1f} L{L * .44:.1f},{s * hw * .82:.1f} Z" fill="#fff3cf" stroke="#b9ab8a" stroke-width=".7"/>')
car.append(f'<path d="M{L * .5 + 1:.1f},{-hw * .55:.1f} Q{L * .515:.1f},0 {L * .5 + 1:.1f},{hw * .55:.1f}" fill="none" stroke="#1d2126" stroke-width="2.4"/>')
# the tail: lamps and the wing on its two struts, wider than the car
for s in (1, -1):
    car.append(f'<rect x="{-L * .505:.1f}" y="{s * hw * .78 - (B * .07 if s > 0 else 0):.1f}" width="{L * .02:.1f}" height="{B * .07:.1f}" fill="#c0392b"/>')
    car.append(f'<rect x="{-L * .47:.1f}" y="{s * hw * .5 - 1.5:.1f}" width="{L * .06:.1f}" height="3" fill="#15181b"/>')
car.append(f'<rect x="{-L * .545:.1f}" y="{-hw * 1.1:.1f}" width="{L * .085:.1f}" height="{B * 1.1:.1f}" rx="2" fill="#22272c"/>')
car.append(f'<rect x="{-L * .545:.1f}" y="{-hw * 1.1:.1f}" width="{L * .025:.1f}" height="{B * 1.1:.1f}" rx="1.5" fill="#3b434b"/>')
for s in (1, -1):
    car.append(f'<rect x="{-L * .555:.1f}" y="{s * hw * 1.1 - (2.4 if s > 0 else 0):.1f}" width="{L * .1:.1f}" height="2.4" fill="#111315"/>')
# a sheen over the whole body, the light from the top left
car.append(f'<path d="{outline}" fill="url(#carSheen)"/>')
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
svg.append(f'<text x="{x0 + 4}" y="430" {font} font-weight="400" font-size="19" letter-spacing="7" fill="#d8d2c4" fill-opacity=".75">24 STAGES · LIVE EVENTS · PLAYS IN YOUR BROWSER</text>')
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
