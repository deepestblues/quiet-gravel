/* ============================================================
   Rämistrasse: Zürich's own streets (LANDMARKS.zurich), built from OpenStreetMap (c8_zurich_data.js, made by
   tools/zurich_osm.js; data © OpenStreetMap contributors). Every building along the route stands on its real footprint.
   From Central up the line of the Polybahn straight at the ETH main building's dome, a hard right below it along the
   Polyterrasse, down Leonhardstrasse, through the university under its tower, then all of Rämistrasse with its trams
   (SETPIECES.zhTrams: they run on a timetable, both ways, and touching one is a crash) past the Kantonsschule, the
   Kunsthaus and the Pfauen at Heimplatz, down to Bellevue with the opera on Sechseläutenplatz, and onto the Quaibrücke,
   where a span is missing: a jump over the Limmat into the finish (SETPIECES.zhBridge). Runtime: zhStep (tram bells).
   ============================================================ */
// where things are, in metres along the stage; the tram line runs along Rämistrasse between tram[0] and tram[1]
const ZH = { hg: { x: 162.5, z: -1064.5, ry: 0.2985 }, apex: 216, dome: 242, conn: 474, join: 624, kanti: 906, heim: 1104, bell: 1592, br0: 1682, br1: 1796, lip: 1722, gap: 22, tram: [645, 1585],
  water: { y: -2.6, bed: 4, poly: [[-191, -347], [-180, -308], [-151, -203], [-115, -87], [-112, -65], [-118, -44], [-121, -11], [-101, -1], [-88, 27], [-56, 118], [-43, 158], [-26, 194], [-60, 280],
    [-440, 280], [-427, 119], [-357, 95], [-313, 87], [-281, 67], [-246, 51], [-248, 36], [-239, 23], [-245, -12], [-264, -21], [-270, -82], [-266, -241], [-261, -310], [-262, -360]] } };
// the landmarks built by hand (their real footprints' buildings are left out); [x0, z0, x1, z1] boxes
const ZHL = { opera: { x: -24, z: -27, w: 42, d: 28, yaw: 0.28 }, kol: { x: 250, z: -846 }, clear: [[-52, -52, 6, 6], [218, -860, 290, -836]] };
const ZHC = { stone: '#d6c4a0', stone2: '#c9b48e', plinth: '#b4a284', domeRoof: '#7a5a48', copper: '#6f9a86', win: '#3d4650', shop: '#56636e', pave: '#c9c2b4', pave2: '#bfb8a9', kerb: '#9a958a', asph: '#66676a', rail: '#8f9295', green: '#8fae6e', green2: '#83a463', blue: '#1f5aa6', white: '#f2f2ee', red: '#d8282a' };

// raw triangles into a scenery batch: tri(batch, a, b, c, colour), each point [x, y, z]
function zhTri(B, a, b, c, cl) { B.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let k = 0; k < 3; k++) B.c.push(cl.r, cl.g, cl.b); }
function zhQuad(B, a, b, c, d, cl) { zhTri(B, a, b, c, cl); zhTri(B, a, c, d, cl); }
const zhArea = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const zhIn = (x, z, pl) => { let c = false; for (let k = 0, m = pl.length - 1; k < pl.length; m = k++) { const [xa, za] = pl[k], [xb, zb] = pl[m]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
// the tightest box round a footprint (its yaw, size and centre), tried along each edge
function zhOBB(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), s = Math.sin(yaw), c = Math.cos(yaw);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of p) { const u = q[0] * s + q[1] * c, v = q[0] * c - q[1] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; best = { A, yaw, len: u1 - u0, wid: v1 - v0, x: um * s + vm * c, z: um * c - vm * s }; }
  }
  return best;
}

LANDMARKS.zurich = (c) => {
  const { st, R, N, H, half, gy, getB, W } = c, T = flTools(c), Y = st.Y, D = ZH_DATA;
  const sI = (s) => clamp(Math.round(s / DS), 0, N - 1), cl = (h) => col(h), rd = (x, z) => st.roadDist(x, z);
  const blocked = (x, z) => ZHL.clear.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  const gyMin = (p) => Math.min(...p.map(q => gy(q[0], q[1])));
  // a flat tile on the ground, each corner on the ground under it (no flicker on a slope)
  const tile = (x, z, sz, hex, lift = 0.06) => { const h = sz / 2, a = [x - h, gy(x - h, z - h) + lift, z - h], b = [x - h, gy(x - h, z + h) + lift, z + h], d = [x + h, gy(x + h, z + h) + lift, z + h], e = [x + h, gy(x + h, z - h) + lift, z - h]; zhQuad(getB(x, z), a, b, d, e, cl(hex)); };
  // the ETH main building's place (its tight box from OpenStreetMap, 12 m nearer the road), as a footprint to keep clear
  const HGP = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const ry = ZH.hg.ry; return [ZH.hg.x + a * (ETH.W / 2 + 4) * Math.cos(ry) + b * ETH.L / 2 * Math.sin(ry), ZH.hg.z - a * (ETH.W / 2 + 4) * Math.sin(ry) + b * ETH.L / 2 * Math.cos(ry)]; });

  // ---- a building: walls up from the lowest ground under it, a hip roof over a compact footprint, else a flat one;
  // windows on the walls that face the road; a collider along each wall near the road
  const building = (p, h, wall, roof, pitched, o = {}) => {
    if (p.length < 3) return;
    const B = getB(p[0][0], p[0][1]), y0 = (o.y0 != null ? o.y0 : gyMin(p)) - 0.6, gTop = Math.max(...p.map(q => gy(q[0], q[1]))), y1 = Math.max(y0 + 3, gTop + h);
    const ccw = zhArea(p) > 0, wc = cl(wall), wc2 = cl(wall).multiplyScalar(0.92), winC = cl(o.win || ZHC.win), shopC = cl(ZHC.shop);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
      const A0 = [a[0], y0, a[1]], B0 = [b[0], y0, b[1]], B1 = [b[0], y1, b[1]], A1 = [a[0], y1, a[1]], wcol = i % 2 ? wc : wc2;
      if (ccw) zhQuad(B, A0, A1, B1, B0, wcol); else zhQuad(B, A0, B0, B1, A1, wcol);
      // the wall's outward normal, and whether it looks at the road
      const nx = (ccw ? dz : -dz) / L, nz = (ccw ? -dx : dx) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, dR = rd(mx, mz);
      if (dR < 26 && rd(mx + nx * 2, mz + nz * 2) < dR - 0.8 && L > 3 && !o.noWin) {
        const floors = Math.max(1, Math.floor((y1 - y0 - 2) / 3.3)), gx = gy(mx, mz), n = Math.floor((L - 1) / 2.6), off = 0.06;
        for (let f = 0; f < floors; f++) {
          const shop = f === 0 && o.shops, wy0 = Math.max(gx, y0 + 0.6) + (shop ? 0.4 : 1.1 + f * 3.3), wh = shop ? 2.3 : 1.45; if (wy0 + wh > y1 - 0.6) break;
          for (let k = 0; k < n; k++) {
            if (shop && k % 2) continue;
            const t0 = (k + 0.5) / n - (shop ? 1.0 : 0.55) / 2 / L * 2.6 * 0, u = (k + 0.5) * L / n, hw = shop ? 1.05 : 0.55, ua = (u - hw) / L, ub = (u + hw) / L;
            const P1 = [a[0] + dx * ua + nx * off, wy0, a[1] + dz * ua + nz * off], P2 = [a[0] + dx * ub + nx * off, wy0, a[1] + dz * ub + nz * off];
            const q = [P1, P2, [P2[0], wy0 + wh, P2[2]], [P1[0], wy0 + wh, P1[2]]];
            if (ccw) zhQuad(B, q[0], q[3], q[2], q[1], shop ? shopC : winC); else zhQuad(B, q[0], q[1], q[2], q[3], shop ? shopC : winC);
          }
        }
        if (o.shops && R.chance(0.35)) { // an awning over the shop fronts
          const ac = cl(R.pick(['#2f4a6f', '#8a3b3b', '#3d6b52', '#e8e2d6', '#c98f3c'])), ay = Math.max(gx, y0 + 0.6) + 3.0;
          const Q = [[a[0] + nx * 0.05, ay, a[1] + nz * 0.05], [b[0] + nx * 0.05, ay, b[1] + nz * 0.05], [b[0] + nx * 1.6, ay - 0.6, b[1] + nz * 1.6], [a[0] + nx * 1.6, ay - 0.6, a[1] + nz * 1.6]];
          if (ccw) zhQuad(B, Q[0], Q[3], Q[2], Q[1], ac); else zhQuad(B, Q[0], Q[1], Q[2], Q[3], ac);
        }
      }
      if (dR < 30) c.addBox(mx, mz, 0.35, L / 2, Math.atan2(dx, dz), 'house');
    }
    // the roof
    const ob = zhOBB(p), fill = Math.abs(zhArea(p)) / ob.A, rc = cl(roof);
    if (pitched && fill > 0.78) {
      const along = ob.len >= ob.wid, w = along ? ob.wid : ob.len, l = along ? ob.len : ob.wid, pitch = Math.min(7, w * 0.36);
      getB(ob.x, ob.z).add(P.roof, mkMat(ob.x, y1, ob.z, ob.yaw + (along ? Math.PI / 2 : 0), w + 0.6, pitch, l + 0.6), rc, 0.04, R.f);
      // the roof's rim: a flat course under the eaves
      const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []);
      for (const [i, j, k] of tri) { const a = [p[i][0], y1, p[i][1]], b = [p[j][0], y1, p[j][1]], d = [p[k][0], y1, p[k][1]]; if (ccw) zhTri(B, a, d, b, rc); else zhTri(B, a, b, d, rc); }
    } else {
      const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []), rf = pitched ? rc : cl(o.flat || R.pick(['#8f8b84', '#9c978e', '#85827c']));
      for (const [i, j, k] of tri) { const a = [p[i][0], y1, p[i][1]], b = [p[j][0], y1, p[j][1]], d = [p[k][0], y1, p[k][1]]; if (ccw) zhTri(B, a, d, b, rf); else zhTri(B, a, b, d, rf); }
      if (!pitched && Math.abs(zhArea(p)) > 120) for (let q = 0; q < 2; q++) { const [x, z] = [ob.x + R.range(-0.25, 0.25) * ob.len * Math.sin(ob.yaw), ob.z + R.range(-0.25, 0.25) * ob.len * Math.cos(ob.yaw)]; if (zhIn(x, z, p)) T.add(P.box, x, y1, z, ob.yaw, R.range(1.5, 3), R.range(0.8, 1.6), R.range(1.5, 3), '#a9a59c'); } // plant on the roof
    }
    // keep the fill out of it
    for (let gx = ob.x - ob.len; gx <= ob.x + ob.len; gx += 3) for (let gz = ob.z - ob.len; gz <= ob.z + ob.len; gz += 3) if (zhIn(gx, gz, p)) c.occAdd(gx, gz, 2.2);
    for (const q of p) c.occAdd(q[0], q[1], 1.2);
    return { y0, y1, ob };
  };
  const heightOf = (lv, h, kind) => h > 0 ? h : lv > 0 ? lv * 3.3 + 1 : ({ church: 16, university: 17, school: 14, apartments: 15, residentia: 14, commercial: 15, office: 16, retail: 6, kiosk: 3.5, service: 4, transporta: 5, shed: 3, parking: 9, museum: 15, civic: 14, dormitory: 14, detached: 10, house: 11, religious: 14 })[kind] || 13;

  /* ---- the city from OpenStreetMap ---- */
  for (const [lv, h, shape, kind, name, p] of D.B) {
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
    if (blocked(cx, cz) || p.some(q => rd(q[0], q[1]) < half + 2.4 || zhIn(q[0], q[1], HGP))) continue; // a hand-built landmark's place, or it would stand on the road
    if (kind === 'roof') { // a canopy (Bellevue's tram shelter): a thin roof on posts
      const y = gyMin(p) + 3.6, ob = zhOBB(p), tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []), B = getB(cx, cz), rc = cl('#e8e6e0');
      for (const [i, j, k] of tri) { zhTri(B, [p[i][0], y, p[i][1]], [p[j][0], y, p[j][1]], [p[k][0], y, p[k][1]], rc); zhTri(B, [p[i][0], y + 0.25, p[i][1]], [p[k][0], y + 0.25, p[k][1]], [p[j][0], y + 0.25, p[j][1]], rc); }
      for (const q of p) if (R.chance(0.5)) { T.add(P.cyl5, q[0], gy(q[0], q[1]), q[1], 0, 0.12, 3.6, 0.12, '#5a5c60'); c.addCircle(q[0], q[1], 0.2, 'pole'); }
      continue;
    }
    const ht = heightOf(lv, h, kind), flat = shape === 'flat' || /office|retail|commercial|parking|industrial|sports/.test(kind) && shape !== 'hipped' && shape !== 'gabled';
    const pitched = !flat && (!!shape || /yes|residentia|apartments|house|detached|church|school|university|civic|religious|dormitory|museum/.test(kind));
    const shops = /Rämi|Bellev/.test(name) || (rd(cx, cz) < 22 && !/church|university|school/.test(kind) && R.chance(0.5));
    let wall = R.pick(c.B.house), roof = R.pick(['#9a5a44', '#a8644a', '#8a4e3c', '#9e5e48', '#7f5e52']);
    if (/church|religious/.test(kind)) { wall = '#e6e0d4'; roof = '#6f6a66'; }
    if (/Kunsthaus/.test(name)) wall = '#d8cfbf';
    const r = building(p, ht, wall, roof, pitched, { shops });
    // a church tower, the Pfauen's and the Kunsthaus's names
    if (r && /church/.test(kind) && Math.abs(zhArea(p)) > 300) { const q = p[0], gx = gy(q[0], q[1]); T.add(P.box, q[0], gx, q[1], r.ob.yaw, 6, ht + 14, 6, '#e6e0d4'); T.add(P.cone7c, q[0], gx + ht + 14, q[1], r.ob.yaw, 4.4, 9, 4.4, '#5f7f70'); c.addBox(q[0], q[1], 3, 3, r.ob.yaw, 'house'); }
    if (r && /Pfauen|Kunsthaus Erw/.test(name)) {
      const k = st.nearestIdx(cx, cz, 2), side = st.project(cx, cz) && st.project(cx, cz).lat > 0 ? 1 : -1, [sx, sz] = st.posAt(k, side, half + 3.2);
      T.sign(sx, sz, T.face(k, side), /Pfauen/.test(name) ? 6.5 : 5.5, 1.0, /Pfauen/.test(name) ? 'SCHAUSPIELHAUS' : 'KUNSTHAUS', { bg: /Pfauen/.test(name) ? '#8a2a2a' : '#1f1f1f', fg: '#f6f2e8', lift: 3.2, weight: 600 });
    }
  }

  /* ---- street fronts where the route runs through blocks of its own (the climb from Central, the lane through the
     university): houses wall to wall at the back of the pavement, where OpenStreetMap's buildings left room ---- */
  for (const [s0, s1] of [[0, ZH.apex - 20], [ZH.conn + 10, ZH.join - 10]]) for (const side of [1, -1]) for (let m = s0; m < s1;) {
    const w = R.range(9, 14), d = R.range(11, 15), i = (m + w / 2) / DS, lat = half + 2.9 + d / 2, yaw = T.face(i, side), corners = [[-d / 2, -w / 2], [-d / 2, w / 2], [d / 2, w / 2], [d / 2, -w / 2]].map(([u, v]) => T.at(...st.posAt(i, side, lat), yaw, u, v));
    m += w + R.range(0.4, 1.6);
    if (side < 0 && s0 === 0) continue; // the Polybahn side of the climb
    if (corners.some(([x, z]) => !c.occFree(x, z, 1.5) || rd(x, z) < half + 2.6) || !c.occFree(...st.posAt(i, side, lat), 3)) continue;
    building(corners, R.range(12, 18), R.pick(c.B.house), R.pick(['#9a5a44', '#a8644a', '#8a4e3c']), true, { shops: R.chance(0.5) });
  }

  /* ---- side streets, parks, tram tracks at the junctions ---- */
  const strip = (line, w, colr, y, skipNear) => { const C = cl(colr); for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue; const n = Math.max(1, Math.ceil(L / 4)), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, px = -uz * w / 2, pz = ux * w / 2;
    for (let k = 0; k < n; k++) { const x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n;
      if (skipNear && rd((x0 + x1) / 2, (z0 + z1) / 2) < half + skipNear) continue;
      const g0 = gy(x0, z0) + y, g1 = gy(x1, z1) + y; zhQuad(getB(x0, z0), [x0 - px, g0, z0 - pz], [x0 + px, g0, z0 + pz], [x1 + px, g1, z1 + pz], [x1 - px, g1, z1 - pz], C);
      if (w > 2) c.occAdd((x0 + x1) / 2, (z0 + z1) / 2, w / 2); } } };
  for (const [w, line] of D.L) strip(line, w, ZHC.asph, 0.04, 1.2);
  for (const line of D.T) for (const o of [-0.72, 0.72]) { const L2 = line.map((q, i) => { const n = line[Math.min(i + 1, line.length - 1)], m = line[Math.max(i - 1, 0)], dx = n[0] - m[0], dz = n[1] - m[1], l = Math.hypot(dx, dz) || 1; return [q[0] - dz / l * o, q[1] + dx / l * o]; }); strip(L2, 0.12, ZHC.rail, 0.07, 1); }
  for (const pk of D.K) {
    const xs = pk.map(q => q[0]), zs = pk.map(q => q[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 3) for (let z = Math.min(...zs); z < Math.max(...zs); z += 3) {
      if (!zhIn(x + 1.5, z + 1.5, pk) || rd(x + 1.5, z + 1.5) < half + 3 || !c.occFree(x + 1.5, z + 1.5, 1.2) || zhIn(x + 1.5, z + 1.5, HGP)) continue;
      tile(x + 1.5, z + 1.5, 3, (x + z) % 6 < 3 ? ZHC.green : ZHC.green2, 0.04);
      if (R.chance(0.09)) c.addTree(x + 1.5, z + 1.5, R.range(0.9, 1.4), 'tree');
    }
  }

  /* ---- along the route: pavements and kerbs, crossings, lamps, people ---- */
  for (let i = 2; i < N - 2; i++) {
    if (st.gaps.some(g => i >= g.a - 1 && i < g.b + 1)) continue;
    for (const side of [1, -1]) {
      const [ax, az] = st.posAt(i, side, half + 0.15), [bx, bz] = st.posAt(i + 1, side, half + 0.15), [cx2, cz2] = st.posAt(i + 1, side, half + 2.7), [dx2, dz2] = st.posAt(i, side, half + 2.7), ya = Y[i] + 0.16, yb = Y[i + 1] + 0.16, B = getB(ax, az);
      const P1 = [ax, ya, az], P2 = [bx, yb, bz], P3 = [cx2, yb, cz2], P4 = [dx2, ya, dz2];
      if (side > 0) zhQuad(B, P1, P2, P3, P4, cl(i % 2 ? ZHC.pave : ZHC.pave2)); else zhQuad(B, P1, P4, P3, P2, cl(i % 2 ? ZHC.pave : ZHC.pave2));
      const K1 = [ax, Y[i] + 0.03, az], K2 = [bx, Y[i + 1] + 0.03, bz]; if (side > 0) zhQuad(B, K1, K2, P2, P1, cl(ZHC.kerb)); else zhQuad(B, K1, P1, P2, K2, cl(ZHC.kerb));
      c.occAdd((ax + cx2) / 2, (az + cz2) / 2, 1.4);
    }
  }
  // zebra crossings where streets meet the route
  for (const s of [60, ZH.apex + 30, ZH.conn - 10, ZH.join + 10, ZH.kanti, ZH.heim - 20, ZH.heim + 30, 1360, ZH.bell - 40]) {
    const k = sI(s); for (let v = -half + 0.5; v < half; v += 1.0) { const [x, z] = st.posAt(k, 1, v); T.add(P.box, x, Y[k] + 0.035, z, H[k], 0.5, 0.02, 3.2, '#f2f2ee'); }
  }
  // street lamps off the tram line; spectators along the pavements
  for (let i = sI(30); i < sI(ZH.join); i += 14) { const side = (i / 14) % 2 ? 1 : -1, [x, z] = st.posAt(i, side, half + 2.2); if (c.occFree(x, z, 0.6)) T.lamp(x, z, 6.5); }
  for (let i = sI(40); i < sI(ZH.br0); i += 18) if (R.chance(0.7)) c.crowd(i, R.chance(0.5) ? 1 : -1, half + 0.8, half + 2.4, R.int(3, 7), 8);
  // bicycles racked at the Polyterrasse and the university
  const bike = (x, z, yaw) => { const y = gy(x, z); for (const u of [-0.55, 0.55]) { const [wx, wz] = T.at(x, z, yaw, u, 0); T.add(P.cyl8, wx, y + 0.34, wz, yaw + Math.PI / 2, 0.34, 0.04, 0.34, '#2a2a2a', 0, 0, Math.PI / 2); } T.add(P.box, x, y + 0.55, z, yaw, 0.05, 0.05, 1.0, R.pick(['#c8382c', '#2f4a6f', '#3a3836', '#e8e2d6', '#3d6b52'])); };
  for (const [s, side] of [[ZH.dome + 30, 1], [ZH.conn + 60, -1], [ZH.join - 30, 1]]) { const k = sI(s); for (let q = 0; q < 14; q++) { const [x, z] = st.posAt(k + q * 0.4, side, half + 3.4); bike(x, z, H[k] + Math.PI / 2); } }

  /* ---- the ETH main building (buildETH in c8_eth): on its real footprint's centre and line, moved 12 m nearer the road
     so the dome fills the corner; its wings are walls for a car that leaves the road ---- */
  {
    const ry = ZH.hg.ry, ex = [Math.cos(ry), -Math.sin(ry)], ez = [Math.sin(ry), Math.cos(ry)], cx = ZH.hg.x, cz = ZH.hg.z, e = buildETH();
    const toW = (u, v) => [cx + u * ex[0] + v * ez[0], cz + u * ex[1] + v * ez[1]], corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toW(a * ETH.W / 2, b * ETH.L / 2));
    e.group.position.set(cx, Math.min(...corners.map(q => gy(q[0], q[1]))) - 0.3, cz); e.group.rotation.y = ry; W.group.add(e.group);
    for (const b of e.colliders) { const [x, z] = toW(b.x, b.z); c.addBox(x, z, b.hx, b.hz, ry, 'house'); }
    for (let u = -ETH.W / 2 - 4; u <= ETH.W / 2; u += 4) for (let v = -ETH.L / 2; v <= ETH.L / 2; v += 4) c.occAdd(...toW(u, v), 2.9);
    // the camera turns to the dome as you come round below it
    const [dx, dz] = toW(-ETH.W / 2 + ETH.recess, 0); st.camLooks = [{ s0: ZH.apex - 40, s1: ZH.dome + 60, x: dx, y: e.group.position.y + 30, z: dz, k: 0.42, dist: 30, pitch: -0.2 }];
  }
  /* ---- the Polyterrasse: a paved terrace in front of the dome, a balustrade, lamps, people, the Polybahn ---- */
  {
    const p = D.MM, xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 2.5) for (let z = Math.min(...zs); z < Math.max(...zs); z += 2.5) {
      const mx = x + 1.25, mz = z + 1.25; if (!zhIn(mx, mz, p) || rd(mx, mz) < half + 2.8 || zhIn(mx, mz, HGP)) continue;
      tile(mx, mz, 2.5, Math.round((x + z) / 2.5) % 2 ? '#d5cdbd' : '#cec6b5', 0.07); c.occAdd(mx, mz, 1.3);
    }
    for (let i = sI(ZH.apex + 8); i < sI(ZH.dome + 50); i++) { if (i % 9 === 0) continue; const [x, z] = st.posAt(i, 1, half + 3); T.add(P.box, x, gy(x, z), z, H[i], 0.4, 1.0, DS * 1.02, '#ece6d8'); if (i % 4 === 0) T.add(P.box, x, gy(x, z), z, H[i], 0.55, 1.25, 0.55, '#e2d8c4'); }
    for (let q = 0; q < 5; q++) { const k = sI(ZH.apex + 10 + q * 12), [x, z] = st.posAt(k, 1, half + 5); T.lamp(x, z, 5); }
    c.crowd(sI(ZH.dome), 1, half + 4, half + 14, 16, 16);
    // flags: the Swiss and Zürich's on the terrace
    const flag = (x, z, kind) => { const y = gy(x, z); T.add(P.cyl5, x, y, z, 0, 0.07, 9, 0.07, '#d8d8d4'); if (kind === 'ch') { T.add(P.box, x + 0.9, y + 7.4, z, 0, 1.8, 1.8, 0.04, ZHC.red); T.add(P.box, x + 0.9, y + 8.1, z + 0.03, 0, 1.1, 0.35, 0.03, '#ffffff'); T.add(P.box, x + 0.9, y + 7.75, z + 0.03, 0, 0.35, 1.1, 0.03, '#ffffff'); } else { T.add(P.box, x + 0.9, y + 7.4, z, 0, 1.8, 1.8, 0.04, '#ffffff'); T.add(P.box, x + 0.9, y + 7.4, z + 0.03, 0, 1.8, 0.9, 0.03, '#1f6fc0', 0, 0, 0.78); } };
    for (const [s, kd] of [[ZH.dome - 6, 'ch'], [ZH.dome + 6, 'zh']]) { const [x, z] = st.posAt(sI(s), 1, half + 8); flag(x, z, kd); }
    ZH.flag = flag;
  }
  // the Polybahn's track up beside the road from Central, and its red car (moving: SETPIECES.zhTrams)
  for (let i = sI(18); i < sI(ZH.apex - 16); i++) {
    const lay = (v0, v1, lift, hex) => { const [ax, az] = st.posAt(i, -1, half + 6.5 + v0), [bx, bz] = st.posAt(i + 1, -1, half + 6.5 + v0), [cx2, cz2] = st.posAt(i + 1, -1, half + 6.5 + v1), [dx2, dz2] = st.posAt(i, -1, half + 6.5 + v1), y0 = Y[i] + lift, y1 = Y[i + 1] + lift; zhQuad(getB(ax, az), [ax, y0, az], [dx2, y0, dz2], [cx2, y1, cz2], [bx, y1, bz], cl(hex)); };
    lay(-1.6, 1.6, 0.25, '#9a958a'); lay(-0.66, -0.54, 0.4, ZHC.rail); lay(0.54, 0.66, 0.4, ZHC.rail); if (i % 2 === 0) lay(-1.1, 1.1, 0.3, '#6a5a4a');
    const [x, z] = st.posAt(i, -1, half + 6.5); c.occAdd(x, z, 2.2); c.addBox(x, z, 1.7, DS / 2 + 0.05, H[i], 'wall');
  }

  /* ---- the university: its tower over the lane through it ---- */
  {
    const { x, z } = ZHL.kol, g = gy(x, z);
    building([[x - 30, z - 10], [x + 32, z - 10], [x + 32, z + 8], [x - 30, z + 8]], 17, '#d9ccb0', '#8a4e3c', true, { shops: false });
    T.add(P.box, x + 2, g - 0.5, z - 2, 0.1, 12, 58, 12, '#d6c8aa'); for (let f = 0; f < 12; f++) for (const u of [-3, 0, 3]) T.add(P.box, x + 2 + u, g + 18 + f * 3.3, z - 2 + 6.05, 0.1, 1.0, 1.6, 0.05, ZHC.win);
    T.add(P.box, x + 2, g + 57.5, z - 2, 0.1, 13, 1.2, 13, '#e2d4b4'); T.add(P.cone7c, x + 2, g + 58.7, z - 2, 0.9, 9.6, 7, 9.6, ZHC.copper); c.addBox(x + 2, z - 2, 6, 6, 0.1, 'house');
    const k = sI(ZH.conn + 90), [sx, sz] = st.posAt(k, 1, half + 3); T.sign(sx, sz, T.face(k, 1), 5, 0.9, 'UNIVERSITÄT ZÜRICH', { bg: '#1f3f6f', fg: '#ffffff', lift: 2.4, weight: 600 });
  }
  /* ---- the opera on Sechseläutenplatz at Bellevue: a portico of columns, its pediment, the stage house, the square ---- */
  {
    const o = ZHL.opera, at = (u, v) => [o.x + Math.sin(o.yaw) * u + Math.cos(o.yaw) * v, o.z + Math.cos(o.yaw) * u - Math.sin(o.yaw) * v], g = gy(o.x, o.z), cream = '#efe6d2';
    // the building (buildOpera in c8_eth), its front to the square and the road
    const op = buildOpera(o.w, o.d); op.group.position.set(o.x, g - 0.2, o.z); op.group.rotation.y = o.yaw - Math.PI / 2; W.group.add(op.group);
    const fu = -o.d / 2 - 0.2, ry = o.yaw - Math.PI / 2;
    for (const b of op.colliders) c.addBox(o.x + b.x * Math.cos(ry) + b.z * Math.sin(ry), o.z - b.x * Math.sin(ry) + b.z * Math.cos(ry), b.hx, b.hz, ry, 'house');
    for (let u = -o.d / 2 - 6; u <= o.d / 2; u += 4) for (let v = -o.w / 2; v <= o.w / 2; v += 4) c.occAdd(...at(u, v), 2.9);
    { const [x, z] = at(fu - 7, o.w * 0.36); T.sign(x, z, o.yaw, 7, 1.0, 'OPERNHAUS', { bg: '#f7f2e8', fg: '#4a3a2a', lift: 1.6, weight: 500 }); }
    // the square between it and the road, people on it
    for (let u = -o.d / 2 - 26; u < -o.d / 2 - 2; u += 3) for (let v = -o.w / 2 - 8; v < o.w / 2 + 8; v += 3) { const [x, z] = at(u, v); if (rd(x, z) < half + 2.8) continue; tile(x, z, 3.1, (Math.round(u / 3) + Math.round(v / 3)) % 2 ? '#d6cdbb' : '#ccc3b0'); c.occAdd(x, z, 1.6); }
    c.crowd(sI(ZH.bell - 30), -1, half + 3, half + 12, 14, 18);
    // the camera turns to it coming down into Bellevue
    (st.camLooks = st.camLooks || []).push({ s0: ZH.bell - 70, s1: ZH.bell + 50, x: o.x, y: g + 10, z: o.z, k: 0.4, dist: 18, pitch: -0.14 });
  }

  /* ---- the tram line along Rämistrasse: rails in the road, the overhead line on poles, stops ---- */
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i++) for (const lane of [1.6, -1.6]) for (const o of [-0.72, 0.72]) {
    const [ax, az] = st.posAt(i, 1, lane + o), [bx, bz] = st.posAt(i + 1, 1, lane + o); T.add(P.box, (ax + bx) / 2, (Y[i] + Y[i + 1]) / 2 + 0.05, (az + bz) / 2, H[i], 0.1, 0.04, DS * 1.03, ZHC.rail);
  }
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i += 16) {
    const y = Y[i]; for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 1.2); T.add(P.cyl5, x, gy(x, z) - 0.2, z, 0, 0.13, 8, 0.13, '#5a5c60'); c.addCircle(x, z, 0.2, 'pole'); }
    const [mx, mz] = st.posAt(i, 1, 0); T.add(P.box, mx, y + 7.2, mz, H[i] + Math.PI / 2, 0.03, 0.03, 2 * half + 2.4, '#3a3836'); T.add(P.box, mx, y + 6.9, mz, H[i], 0.5, 0.25, 0.5, '#e8e4d8'); // span wire, a lamp on it
  }
  for (let i = sI(ZH.tram[0]); i < sI(ZH.tram[1]); i += 2) for (const lane of [1.6, -1.6]) { const [ax, az] = st.posAt(i, 1, lane), [bx, bz] = st.posAt(i + 2, 1, lane); T.add(P.box, (ax + bx) / 2, (Y[i] + Y[i + 2]) / 2 + 6.8, (az + bz) / 2, H[i], 0.03, 0.03, DS * 2.05, '#3a3836'); }
  // tram stops: shelters at Kunsthaus and Neumarkt-side, the blue VBZ sign
  for (const [s, name] of [[ZH.heim - 40, 'Kunsthaus'], [ZH.kanti + 30, 'Kantonsschule'], [ZH.bell - 70, 'Bellevue']]) for (const side of [1, -1]) {
    const k = sI(s + side * 6), [x, z] = st.posAt(k, side, half + 2.0), yaw = T.face(k, side), y = gy(x, z);
    T.add(P.box, x, y + 2.5, z, yaw, 7, 0.15, 1.8, '#d8dcdc'); for (const v of [-3.2, 3.2]) { const [px, pz] = T.at(x, z, yaw, -0.6, v); T.add(P.cyl5, px, y, pz, 0, 0.07, 2.5, 0.07, '#5a5c60'); }
    { const [bx, bz] = T.at(x, z, yaw, -0.85, 0); T.add(P.box, bx, y + 0.3, bz, yaw, 6.4, 1.9, 0.06, '#9fc4d0'); }
    if (side > 0) { const [sx, sz] = T.at(x, z, yaw, 0.5, 4.2); T.sign(sx, sz, yaw, 1.6, 0.5, name, { bg: ZHC.blue, fg: '#ffffff', lift: 2.6 }); }
    c.occAdd(x, z, 3.6);
  }

  /* ---- and the gaps: street trees, hedges, benches, parked cars in the side streets ---- */
  jpFill(c, T, 40, 3.4, (x, z, w, d, i) => {
    if (w) return; const r = R.f(), dRd = rd(x, z);
    if (r < 0.22) c.addTree(x, z, R.range(0.8, 1.25), 'tree');
    else if (r < 0.34) { T.add(P.box, x, gy(x, z), z, R.f() * 3, R.range(1.5, 3), 0.9, 0.7, '#5f7f48', 0.08); c.occAdd(x, z, 1.4); } // a hedge
    else if (r < 0.4 && dRd > half + 6) T.car(x, z, R.f() * TAU, R.pick(['#e8e2d6', '#2f4a6f', '#3a3836', '#9a9a96', '#c8382c']));
    else if (r < 0.46) { T.add(P.box, x, gy(x, z) + 0.4, z, R.f() * 3, 1.6, 0.08, 0.5, '#6a4a36'); c.occAdd(x, z, 1); }
    else c.occAdd(x, z, 1.3);
  });
};

/* ---------- the Quaibrücke: deck, railings, lamps and flags, piers in the Limmat; the missing span ---------- */
SETPIECES.zhBridge = (c) => {
  const { st, R, half, gy } = c, T = flTools(c), Y = st.Y, H = st.H, g = st.gaps[0], wy = ZH.water.y;
  const i0 = Math.round(ZH.br0 / DS), i1 = Math.round(ZH.br1 / DS), inGap = (i) => g && i >= g.a - 1 && i < g.b + 1;
  for (let i = i0; i < i1; i++) {
    if (inGap(i)) continue;
    const [x, z] = st.posAt(i + 0.5, 1, 0), y = (Y[i] + Y[i + 1]) / 2; T.add(P.box, x, y - 1.25, z, H[i], 2 * half + 6, 1.2, DS * 1.04, '#6f7472');
    for (const side of [1, -1]) { const [rx, rz] = st.posAt(i + 0.5, side, half + 2.9); T.add(P.box, rx, y + 0.1, rz, H[i], 0.18, 1.05, DS * 1.04, '#3f5a54'); c.addBox(rx, rz, 0.2, DS / 2 + 0.1, H[i], 'wall', [y - 1, y + 1.4]); }
  }
  // the broken ends of the deck: torn steel, a warning board each side
  for (const k of g ? [g.a - 1, g.b + 1] : []) { const [x, z] = st.posAt(k, 1, 0); for (let q = 0; q < 6; q++) T.add(P.box, x + R.range(-half, half) * Math.cos(H[k]), Y[k] - 1.4, z - R.range(-half, half) * Math.sin(H[k]), H[k] + R.range(-0.4, 0.4), 0.3, 1.2, R.range(1, 2.4), '#5a5e5c', 0, R.range(-0.6, 0.6)); }
  for (const d of [70, 35]) for (const sv of [1, -1]) { const k = Math.round(g.a - d / DS), [x, z] = st.posAt(k, sv, half + 1.6); T.sign(x, z, H[k], 2, 1, d === 35 ? 'SPRUNG · JUMP' : 'BRÜCKE GESPERRT', { bg: '#e3b23c', lift: 0.9, y: Y[k] }); }
  // lamps with globes and flags along it, piers in the water
  for (let i = i0 + 2; i < i1; i += 10) { if (inGap(i)) continue; for (const side of [1, -1]) { const [x, z] = st.posAt(i, side, half + 2.9); T.add(P.cyl5, x, Y[i], z, 0, 0.1, 5.5, 0.1, '#3f5a54'); T.add(P.ico, x, Y[i] + 5.6, z, 0, 0.35, 0.35, 0.35, '#f6eccc'); if ((i / 10) % 2 < 1 && ZH.flag) ZH.flag(x + Math.cos(H[i]) * side * 0.4, z - Math.sin(H[i]) * side * 0.4, side > 0 ? 'ch' : 'zh'); } }
  for (let i = i0 + 8; i < i1 - 4; i += 12) { if (inGap(i) || inGap(i + 2) || inGap(i - 2)) continue; const [x, z] = st.posAt(i, 1, 0); T.add(P.box, x, wy - ZH.water.bed, z, H[i], 2 * half + 4, Y[i] - 1.8 - (wy - ZH.water.bed), 3.2, '#a9a59c'); }
  // swans and a boat on the water either side; the crowd at both ends
  for (let q = 0; q < 10; q++) { const [x, z] = st.posAt(Math.round(R.range(i0, i1)), R.chance(0.5) ? 1 : -1, half + R.range(12, 40)); if (T.wet(x, z)) { const y = wy; T.add(P.ico, x, y - 0.1, z, R.f() * 3, 0.5, 0.35, 0.8, '#f6f4ee'); T.add(P.cyl5, x, y + 0.2, z + 0.4, 0, 0.07, 0.6, 0.07, '#f6f4ee', 0, 0.3); } }
  c.crowd(i0 - 6, 1, half + 1, half + 4, 10, 10); c.crowd(i1 + 6, -1, half + 1, half + 4, 12, 12);
};

/* ---------- the trams: articulated, on a timetable both ways along Rämistrasse; the Polybahn up from Central ---------- */
SETPIECES.zhTrams = (c) => {
  const { st, W, gy } = c, def = st.def, m = def && MEDALS[def.id], vAvg = m ? (st.finishIdx - st.startIdx) * DS / m[1] : 18, pace = (s) => (s - st.startIdx * DS) / vAvg;
  W.movers = W.movers || []; W.zhTrams = [];
  // one section of a tram: blue skirt, white body, the window band, roof gear; cab: a sloped nose with lamps
  const section = (cab) => {
    const b = new Batch(), add = (x, y, z, w, h, l, hex, rx = 0) => b.add(P.box, mkMat(x, y, z, 0, w, h, l, rx), col(hex));
    add(0, 0.05, 0, 2.2, 0.3, 6.9, '#3a3c3f'); add(0, 0.35, 0, 2.4, 0.95, 7.0, ZHC.blue); add(0, 1.3, 0, 2.4, 1.55, 7.0, ZHC.white);
    add(0, 1.55, 0, 2.42, 0.85, 6.2, '#2c3a44'); add(0, 2.85, 0, 2.2, 0.12, 6.9, '#d8d8d4'); add(0, 2.97, 0, 1.4, 0.34, 2.6, '#b8bab8');
    if (cab) { add(0, 0.35, 3.75, 2.3, 2.45, 0.6, ZHC.white); add(0, 1.55, 4.0, 2.2, 1.0, 0.12, '#2c3a44', -0.35); add(0, 2.45, 3.95, 1.4, 0.25, 0.08, '#e8a23c'); for (const x of [-0.8, 0.8]) add(x, 0.6, 4.06, 0.3, 0.18, 0.06, '#fff1d0'); }
    else { add(0, 3.3, 0, 0.05, 0.05, 1.8, '#3a3836', 0.6); add(0, 3.3, 0, 0.05, 0.05, 1.8, '#3a3836', -0.6); }
    return b.geometry();
  };
  const gCab = section(true), gMid = section(false), L = 7.4, n = 4;
  // a tram: dir +1 runs down the hill with the car (on its right), -1 up (on its left); it meets a silver-pace driver at
  // sMeet (an oncoming one passes them there; one going the same way has its tail just ahead of them, to be overtaken)
  const lines = [[-1, 760], [1, 900], [-1, 1010], [-1, 1200], [1, 1290], [-1, 1420], [1, 1500]];
  for (const [dir, sMeet] of lines) {
    const v = 11, tm = pace(sMeet), sAt = (t) => dir > 0 ? sMeet + 18 + v * (t - tm) : sMeet - v * (t - tm), lane = dir > 0 ? -1.6 : 1.6;
    const tram = { dir, sAt, rang: false }; W.zhTrams.push(tram);
    for (let k = 0; k < n; k++) {
      const cab = k === 0 || k === n - 1, mesh = new THREE.Mesh(cab ? gCab : gMid, MAT.vc); mesh.castShadow = true; mesh.visible = false; W.group.add(mesh);
      const back = k * L, flip = (k === n - 1) ? Math.PI : 0;
      W.movers.push({ mesh, box: { hx: 1.25, hy: 1.5, hz: 3.6 }, msg: 'Hit by a tram', pose(t) {
        const s = sAt(t) - dir * (back + L / 2); if (s < ZH.tram[0] || s > ZH.tram[1]) return null;
        const i = s / DS, [x, z] = st.posAt(i, 1, lane), ii = clamp(Math.round(i), 0, st.N - 1);
        return { x, y: st.Y[ii] + 0.05, z, ry: st.H[ii] + (dir > 0 ? 0 : Math.PI) + flip };
      } });
    }
  }
  // the Polybahn: its red car climbs and drops beside the road from Central, all day
  {
    const b = new Batch(), add = (x, y, z, w, h, l, hex) => b.add(P.box, mkMat(x, y, z, 0, w, h, l), col(hex));
    add(0, 0, 0, 2.4, 0.6, 8, '#3a3c3f'); for (let k = 0; k < 3; k++) { add(0, 0.6 + k * 0.5, -2.6 + k * 2.6, 2.5, 2.4, 2.7, '#c8282a'); add(0, 1.4 + k * 0.5, -2.6 + k * 2.6, 2.52, 0.8, 2.3, '#2c3a44'); add(0, 3.0 + k * 0.5, -2.6 + k * 2.6, 2.4, 0.12, 2.7, '#e8e4d8'); }
    const mesh = new THREE.Mesh(b.geometry(), MAT.vc); mesh.castShadow = true; W.group.add(mesh);
    const s0 = 22, s1 = ZH.apex - 26;
    W.movers.push({ mesh, pose(t) { const u = 0.5 - 0.5 * Math.cos(t / 28 * Math.PI), s = lerp(s0, s1, u), i = s / DS, [x, z] = st.posAt(i, -1, c.half + 6.5), ii = clamp(Math.round(i), 0, st.N - 1); return { x, y: st.Y[ii] + 0.45 + (gy(x, z) - st.Y[ii]), z, ry: st.H[ii] }; } });
  }
};
// tram bells: an oncoming tram rings as it closes on the car
function zhStep() {
  const W = G.W; if (!W || !W.zhTrams || !['run', 'countdown', 'finish', 'crash', 'replay'].includes(G.state)) return;
  const t = worksTime(), car = flCarPos(), p = G.st.project(car.x, car.z, G.state === 'replay' ? -1 : G.car.hint); if (!p) return;
  for (const tr of W.zhTrams) { const d = tr.sAt(t) - p.s; if (!tr.rang && d > 0 && d < (tr.dir < 0 ? 70 : 25)) { tr.rang = true; if (AU.bell) AU.bell(0.6); } if (t < 0.5) tr.rang = false; }
}
