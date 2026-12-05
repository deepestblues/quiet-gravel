#!/usr/bin/env python3
"""SWISSIMAGE 10 cm (swisstopo's orthophoto) for the Zürich city map: reads a window of the Cloud Optimized GeoTIFF straight
from data.geo.admin.ch by HTTP range requests (only the 256 px JPEG tiles it needs, cached in data/zurich/raw/ortho/), and
writes it as a PNG, optionally with a grid in the game's frame (tools/zurich2/frame.json) for measuring by eye.

  python3 tools/zh2_ortho.py <x0> <z0> <x1> <z1> <out.png> [--grid 10] [--scale 1] [--year 2025]

x, z in the game's frame (x = E - E0, z = N0 - N, metres; see tools/zurich2/frame.json). --scale 1 keeps the 10 cm pixels.
Needs Python 3 with Pillow and NumPy. Data © swisstopo (SWISSIMAGE 10 cm; open data: free use, source must be given).
Also a module: window(E0, N0, E1, N1, year) -> (numpy RGB array, top-left E, top-left N, metres per pixel)."""
import json, os, struct, sys, io, urllib.request
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRAME = json.load(open(os.path.join(ROOT, 'tools', 'zurich2', 'frame.json')))
CACHE = os.path.join(ROOT, 'data', 'zurich', 'raw', 'ortho')
URL = 'https://data.geo.admin.ch/ch.swisstopo.swissimage-dop10/swissimage-dop10_{y}_{e}-{n}/swissimage-dop10_{y}_{e}-{n}_0.1_2056.tif'

def _get(url, a, b):
    req = urllib.request.Request(url, headers={'Range': 'bytes=%d-%d' % (a, b)})
    return urllib.request.urlopen(req, timeout=60).read()

class COG:
    """the full-resolution image of one 1 km tile: its tile grid, offsets and JPEG tables"""
    def __init__(self, year, e, n):
        self.url = URL.format(y=year, e=e, n=n)
        self.key = '%d_%d-%d' % (year, e, n)
        os.makedirs(CACHE, exist_ok=True)
        hp = os.path.join(CACHE, self.key + '.head')
        if os.path.exists(hp): h = open(hp, 'rb').read()
        else: h = _get(self.url, 0, 65535); open(hp, 'wb').write(h)
        assert h[:4] == b'II*\x00', 'not a little-endian TIFF'
        off = struct.unpack('<I', h[4:8])[0]; n_ = struct.unpack('<H', h[off:off + 2])[0]; T = {}
        for k in range(n_):
            tag, typ, cnt, val = struct.unpack('<HHII', h[off + 2 + 12 * k: off + 14 + 12 * k]); T[tag] = (typ, cnt, val)
        def arr(tag, fmt, size):
            typ, cnt, val = T[tag]; return list(struct.unpack('<%d%s' % (cnt, fmt), h[val: val + cnt * size]))
        self.W, self.H, self.tw, self.th = T[256][2], T[257][2], T[322][2], T[323][2]
        assert T[259][2] == 7, 'expected JPEG tiles'
        self.offs, self.cnts = arr(324, 'I', 4), arr(325, 'I', 4)
        typ, cnt, val = T[347]; self.tables = h[val: val + cnt]
        tp = struct.unpack('<6d', h[T[33922][2]: T[33922][2] + 48]); sc = struct.unpack('<3d', h[T[33550][2]: T[33550][2] + 24])
        self.E0, self.N0, self.res = tp[3], tp[4], sc[0] # top-left corner, metres per pixel
        self.nx = (self.W + self.tw - 1) // self.tw
    def tile(self, i, j):
        p = os.path.join(CACHE, '%s_%d_%d.jpg' % (self.key, i, j))
        if not os.path.exists(p):
            k = j * self.nx + i; d = _get(self.url, self.offs[k], self.offs[k] + self.cnts[k] - 1)
            open(p, 'wb').write(self.tables[:-2] + d[2:]) # the shared tables (SOI .. tables, no EOI) + the tile (no SOI)
        return np.asarray(Image.open(p).convert('RGB'))

_cogs = {}
def window(E0, N0, E1, N1, year=2025):
    """RGB pixels from E0..E1 (west to east), N1..N0 (north to south: N1 > N0), 10 cm"""
    res = 0.1; W = int(round((E1 - E0) / res)); H = int(round((N1 - N0) / res)); out = np.zeros((H, W, 3), np.uint8)
    for te in range(int(E0 // 1000), int((E1 - 1e-6) // 1000) + 1):
        for tn in range(int(N0 // 1000), int((N1 - 1e-6) // 1000) + 1):
            c = _cogs.get((year, te, tn)) or _cogs.setdefault((year, te, tn), COG(year, te, tn))
            # pixel box of the window in this tile
            px0 = max(0, int(round((E0 - c.E0) / c.res))); px1 = min(c.W, int(round((E1 - c.E0) / c.res)))
            py0 = max(0, int(round((c.N0 - N1) / c.res))); py1 = min(c.H, int(round((c.N0 - N0) / c.res)))
            if px1 <= px0 or py1 <= py0: continue
            for j in range(py0 // c.th, (py1 - 1) // c.th + 1):
                for i in range(px0 // c.tw, (px1 - 1) // c.tw + 1):
                    t = c.tile(i, j); ax0, ay0 = i * c.tw, j * c.th
                    sx0, sx1 = max(px0, ax0), min(px1, ax0 + c.tw); sy0, sy1 = max(py0, ay0), min(py1, ay0 + c.th)
                    ox = int(round((c.E0 + sx0 * c.res - E0) / res)); oy = int(round((N1 - (c.N0 - sy0 * c.res)) / res))
                    out[oy: oy + sy1 - sy0, ox: ox + sx1 - sx0] = t[sy0 - ay0: sy1 - ay0, sx0 - ax0: sx1 - ax0]
    return out, E0, N1, res

def game_window(x0, z0, x1, z1, year=2025):
    """the same in the game's frame: x0 < x1 (east), z0 < z1 (south); the image's rows run from z0 (north) to z1"""
    E0, N0 = FRAME['E0'], FRAME['N0']
    img, _, _, res = window(E0 + x0, N0 - z1, E0 + x1, N0 - z0, year)
    return img

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 5: print(__doc__); sys.exit(1)
    x0, z0, x1, z1 = map(float, a[:4]); out = a[4]
    opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
    grid, scale, year = opt('--grid', 0.0), opt('--scale', 1.0), opt('--year', 2025)
    img = Image.fromarray(game_window(x0, z0, x1, z1, year))
    if scale != 1: img = img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)
    if grid:
        d = ImageDraw.Draw(img); ppm = 10 * scale; import math
        for gx in np.arange(math.ceil(x0 / grid) * grid, x1, grid):
            X = (gx - x0) * ppm; d.line([(X, 0), (X, img.height)], fill=(0, 255, 255), width=1); d.text((X + 2, 2), '%g' % gx, fill=(0, 255, 255))
        for gz in np.arange(math.ceil(z0 / grid) * grid, z1, grid):
            Y = (gz - z0) * ppm; d.line([(0, Y), (img.width, Y)], fill=(255, 0, 255), width=1); d.text((2, Y + 2), '%g' % gz, fill=(255, 0, 255))
    img.save(out); print('wrote', out, img.size)
