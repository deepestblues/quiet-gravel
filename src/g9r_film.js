/* ============================================================
   The replay's film (RVF): the full replay's Cinematic and Trackside cameras (g9r_replay hands them over in RV.cam).
   A recording is finished before it is watched, so the whole film is cut before it plays: a list of shots, each a
   camera worked out from the timeline alone (nothing eased from frame to frame), so seeking, slow motion and a second
   viewing show the same film.

   What it knows:
   - Sight (rvSight): everything the stage draws near the road, in boxes of 1 x 1 x 0.5 m above the ground (houses,
     trees, railings, signs, people), built once a stage when its first replay opens. A shot is tried before it is used:
     how much of the car it sees from start to end, how long it loses it, whether the camera itself stands in something.
     The colliders the old cameras went by know nothing of a tree's crown, a railing or a head in front of the lens.
     The movers (trams, trains) are asked where they are at that moment of the run.
   - The path (path): the car's line, smoothed both ways in time (a camera operator who knows what comes next), its
     direction of travel and its speed; a respawn or the crane cuts it into pieces, and the film with it.

   How it is cut (edit): first the stage's own shots (W.film, below), then the run's moments (the start, every jump, a
   crash, the finish), then what is left is filled shot by shot with the best of the kinds that fit (rigs(): cameras
   that move with the car, near and far; stands(): cameras that stand, or rise and sink on a crane, by the road).
   The score holds the grammar: near and far in turn, no kind twice in a row, the camera stays on its side of the car
   from cut to cut unless a head-on shot lies between (the line), no cut between two pictures that look alike, long
   shots for wide pictures and short ones for close, standing cameras for bends and moving ones for straights.
   Trackside is the television's: only standing cameras, which turn and zoom, one after the other along the road.

   A stage's own shots: W.film = [{ s: [from, to], ... }], filled by its builder (the Zürich map's: zh2Film):
     s      the metres of the road the car covers during the shot
     in     'cine', 'tv' or 'both'
     p      [[x, z, h], ...]: where the camera stands, h m over the ground (with a 4th entry, 1: h is the height itself); a
            second one is where it glides to
     r      or a camera moving with the car: { a: [from, to] its angle round the car from straight ahead, d: [..] its
            distance, h: [..] its height over the car, far: true (it follows the road's bends slowly, as a helicopter does) }
     f      the lens, degrees up the picture ([from, to]); or size: metres of the scene up the picture at the car (the
            camera zooms to hold it), with fr: [min, max] degrees
     at     a landmark [x, z, h] and w: [[u, share], ...]: how much the camera looks at it instead of the car, by the
            shot's share u; atv: how high in the picture it sits
     v      how high the car sits in the picture (-1 bottom, 1 top); lead: how much room it is given ahead
     solid  the camera is inside a hall (W.decks, hall): its roof stays
     blur   the share of the tilt-shift blur
   A shot of these that doesn't see the car in this run (a tram in the way, a crash) is left out and the space filled.
   ============================================================ */
const RVF = {
  HZ: 20, SOFT: 0.18, TURN: 0.55, FAR: 1.5, // the path: samples a second; how far (s) its places, its directions and a far camera's directions are smoothed
  STEP: 0.2, // a shot is tried every that many seconds
  MIN: 1.6, LONG: 10, // the shortest shot; a stage's own shot takes at most LONG s of a slow run
  BARS: 2.2, BARMAX: 0.1, // the film's picture is this wide to its height: black bars above and below on a taller screen, at most that share each
  LEN: 4.3, // a car's length, m
  BAR: 80, LOW: 520, // the replay's bar covers that many px at the bottom: on a screen lower than LOW px (a phone held sideways) the car is framed in what is left above it
  films: null, P: null, last: null,

  /* ---------- the path ---------- */
  path(T) {
    const R = RV.rec, t0 = RV.t0(), n = Math.max(2, Math.floor((RV.t1() - t0) * this.HZ) + 1), A = () => new Float32Array(n), o = {};
    const P = { t0, n, x: A(), y: A(), z: A(), h: A(), hs: A(), v: A(), s: A(), c: A(), yaw: A(), seg: new Int32Array(n), air: new Uint8Array(n) };
    let seg = 0, here = false;
    for (let k = 0; k < n; k++) {
      const t = t0 + k / this.HZ, ok = RV.pose(T, t, o), i = RV.at(t)[0];
      if (!ok) { if (here) seg++; here = false; P.seg[k] = -1; if (k) for (const f of ['x', 'y', 'z', 'yaw', 's', 'c']) P[f][k] = P[f][k - 1]; continue; }
      if (here && Math.hypot(o.x - P.x[k - 1], o.z - P.z[k - 1]) > 5 + 100 / this.HZ) seg++; // put back on the road
      here = true; P.seg[k] = seg; P.x[k] = o.x; P.y[k] = o.y; P.z[k] = o.z; P.yaw[k] = o.yaw; P.s[k] = Math.max(0, o.hint) * DS; P.c[k] = R.S[i * RV_S + 1];
      P.air[k] = o.gr === 0 && o.y - G.st.heightAt(o.x, o.z, o.hint) > 0.25 ? 1 : 0;
    }
    // smoothed inside each piece: a bell of sg seconds, narrower at a piece's ends so they stay where they were
    const soft = (a, sg, out) => { const w = Math.max(1, Math.round(sg * 2.4 * this.HZ)); for (let k = 0; k < n; k++) { let m = 0, u = 0; const lim = this.room(P, k, w); for (let q = -lim; q <= lim; q++) { const g = Math.exp(-0.5 * (q / this.HZ / sg) ** 2); m += g * a[k + q]; u += g; } out[k] = m / u; } return out; };
    const X = soft(P.x, this.SOFT, A()), Y = soft(P.y, this.SOFT, A()), Z = soft(P.z, this.SOFT, A());
    // the direction of travel (the car's own while it hardly moves), unwrapped, then smoothed
    const h = A(); for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - (this.room(P, k, 1) ? 1 : 0)), b = Math.min(n - 1, k + (this.room(P, k, 1) ? 1 : 0)), dx = X[b] - X[a], dz = Z[b] - Z[a], v = b > a ? Math.hypot(dx, dz) * this.HZ / (b - a) : k ? P.v[k - 1] : 0;
      P.v[k] = v; let d = v > 2.5 ? Math.atan2(dx, dz) : k && P.seg[k] === P.seg[k - 1] ? h[k - 1] : P.yaw[k];
      if (k) d = h[k - 1] + wrapA(d - h[k - 1]); h[k] = d;
    }
    for (let k = 1; k < n && P.v[k] > 2.5 && P.v[0] <= 2.5; k++) if (P.v[k - 1] <= 2.5) { for (let q = 0; q < k; q++) h[q] = h[k]; break; } // from a standing start: the way it is about to go
    soft(h, this.TURN, P.h); soft(h, this.FAR, P.hs); P.x = X; P.y = Y; P.z = Z;
    return P;
  },
  // how many samples either side of k (at most w) belong to its piece
  room(P, k, w) { let r = 0; while (r < w && k - r - 1 >= 0 && k + r + 1 < P.n && P.seg[k - r - 1] === P.seg[k] && P.seg[k + r + 1] === P.seg[k]) r++; return r; },
  at(P, t, o) {
    const f = clamp((t - P.t0) * this.HZ, 0, P.n - 1.001), i = Math.floor(f), j = P.seg[i + 1] === P.seg[i] ? i + 1 : i, u = f - i, L = (a) => a[i] + (a[j] - a[i]) * u;
    o.x = L(P.x); o.y = L(P.y); o.z = L(P.z); o.h = L(P.h); o.hs = L(P.hs); o.v = L(P.v); o.s = P.s[i]; o.c = L(P.c); o.yaw = P.yaw[i]; o.seg = P.seg[i]; o.i = i; return o;
  },

  /* ---------- a shot's camera at t: place, direction (yaw, pitch) and lens ---------- */
  frame(q, t, o) {
    const c = this.at(this.P, t, _rfC), u = clamp((t - q.t0) / Math.max(0.01, q.t1 - q.t0), 0, 1), e = u * u * (3 - 2 * u), st = G.st;
    if (q.p) { const a = q.p[0], b = q.p[1] || a; o.x = lerp(a[0], b[0], e); o.y = lerp(a[1], b[1], e); o.z = lerp(a[2], b[2], e); }
    else {
      const r = q.r, a = (r.far ? c.hs : c.h) + lerp(r.a[0], r.a[1], e), d = lerp(r.d[0], r.d[1], e); o.x = c.x + Math.sin(a) * d; o.z = c.z + Math.cos(a) * d;
      const y = c.y + lerp(r.h[0], r.h[1], e), up = y - st.terrainAt(o.x, o.z) - 0.45; o.low = (Math.sqrt(up * up + 0.16) - up) / 2; o.y = y + o.low; // never lower than that over the ground, and gently up from it
    }
    const dx = c.x - o.x, dy = c.y + 0.75 - o.y, dz = c.z - o.z, flat = Math.hypot(dx, dz), d = Math.max(0.5, Math.hypot(flat, dy));
    const asp = GFX.cam.aspect || 1.78;
    o.fov = q.size ? clamp(2 * Math.atan(lerp(q.size[0], q.size[1], e) / 2 / d) * 180 / Math.PI, q.fr ? q.fr[0] : 13, q.fr ? q.fr[1] : 56) : lerp(q.f[0], q.f[1], e);
    if (asp < 1.2) o.fov = Math.min(80, o.fov * 1.35); // a screen held upright: wider, or the car fills it
    const tv = Math.tan(o.fov * Math.PI / 360), th = tv * asp, yc = Math.atan2(dx, dz), pc = Math.atan2(dy, flat);
    // the car with room ahead of it: crossing to the right it sits left of the middle. Smooth, as its speed and direction are
    const cr = c.v > 0.5 ? (-Math.cos(yc) * Math.sin(c.h) + Math.sin(yc) * Math.cos(c.h)) * Math.min(1, c.v / 6) : 0;
    const su = (q.u || 0) - (q.lead != null ? q.lead : 0.2) * cr, sv = lerp(q.v != null ? q.v : -0.14, 1, this.under || 0);
    o.yaw = yc + Math.atan(su * th); o.pitch = pc - Math.atan(sv * tv); o.cr = cr; o.d = d;
    if (q.at) { // a landmark's share of the look
      let k = 1; while (k < q.w.length - 1 && u > q.w[k][0]) k++; const [u0, w0] = q.w[k - 1], [u1, w1] = q.w[k], f = smoothstep(u0, Math.max(u0 + 1e-3, u1), u), w = lerp(w0, w1, f);
      const lx = q.at[0] - o.x, ly = q.at[1] - o.y, lz = q.at[2] - o.z; o.yaw += wrapA(Math.atan2(lx, lz) - o.yaw) * w; o.pitch += (Math.atan2(ly, Math.hypot(lx, lz)) - Math.atan((q.atv || 0) * tv) - o.pitch) * w; o.w = w;
      if (asp < 1.2) { const m = Math.atan(0.6 * th); o.yaw = yc + clamp(wrapA(o.yaw - yc), -m, m); } // held upright there is no room for both side by side: the car stays in
    } else o.w = 0;
    // held by hand: a slow drift, and a tremble as the car goes by close
    const k = (q.hand != null ? q.hand : 1) * Math.min(1, o.fov / 40), j = k * 0.007 * Math.min(1, c.v / 25) / (1 + (d / 7) ** 2);
    o.yaw += k * 0.0032 * (Math.sin(t * 1.3 + 1) + 0.6 * Math.sin(t * 2.9)) + j * Math.sin(t * 61); o.pitch += k * 0.0026 * (Math.sin(t * 1.7) + 0.5 * Math.sin(t * 3.7 + 2)) + j * Math.sin(t * 73 + 1);
    o.th = th; o.tv = tv; o.u = wrapA(o.yaw - yc); o.v = pc - o.pitch; o.cx = c.x; o.cy = c.y; o.cz = c.z; o.h = c.h; o.cyaw = c.yaw; o.vel = c.v; o.c = c.c; o.seg = c.seg;
    return o;
  },

  /* ---------- trying a shot ---------- */
  // what it is worth: see (the share of the car seen), gone (the longest time without it, s), size (the car's length to the
  // picture's width, middle of the shot), ok (the camera stands free; else bad: the share of the shot where it doesn't), side0/side1 (which side of the car's line it is on
  // at either end, 0 near head-on), az0/az1 (where round the car)
  look(q, fine) {
    const S = this.S, o = _rfO, n = Math.max(3, Math.ceil((q.t1 - q.t0) / (fine || this.STEP))), dt = (q.t1 - q.t0) / n, r = { see: 0, gone: 0, size: 0, ok: true, low: 0, near: 1e9, nearU: 0, spin: 0, clut: 0 }; let run = 0, sz = [], yaw = null;
    for (let k = 0; k <= n; k++) {
      this.frame(q, q.t0 + dt * k, o); const B = S.boxes(o.c);
      if (o.low > 0.6) r.low += 1 / (n + 1);
      if ((!q.solid && S.solid(o.x, o.y, o.z)) || S.inBox(B, o.x, o.y, o.z, 1.2)) { r.ok = false; r.bad = k / n; return r; }
      const W = wetUnder(o.x, o.z); if (W && o.y < W.y + 0.4) { r.ok = false; r.bad = k / n; return r; }
      let f = 0; const sn = Math.sin(o.cyaw), cs = Math.cos(o.cyaw);
      for (const [a, h] of RVF_SEE) { const x = o.cx + sn * a, y = o.cy + h, z = o.cz + cs * a; if (!S.boxed(B, o.x, o.y, o.z, x, y, z) && S.run(o.x, o.y, o.z, x, y, z) < 0.8) f += 1 / RVF_SEE.length; }
      const out = Math.abs(Math.tan(clamp(o.u, -1.4, 1.4))) > o.th * 0.93 || Math.abs(Math.tan(clamp(o.v, -1.4, 1.4))) > o.tv * 0.9; if (out && !(o.w > 0.5)) f = 0; // out of the picture
      if (out && o.w > 0.5) f = Math.max(f, 0.5); // the landmark's own seconds
      r.see += f / (n + 1); run = f < 0.34 ? run + dt : 0; r.gone = Math.max(r.gone, run);
      sz.push(this.LEN / (2 * o.d * o.th)); if (o.d < r.near) { r.near = o.d; r.nearU = k / n; }
      if (yaw != null) r.spin = Math.max(r.spin, Math.abs(wrapA(o.yaw - yaw)) / dt); yaw = o.yaw;
      if (!fine && (k === 0 || k === n || k === n >> 1)) r.clut = Math.max(r.clut, this.clutter(o)); // leaves, a post or a wall right before the lens
      const az = wrapA(Math.atan2(o.x - o.cx, o.z - o.cz) - o.h), sd = Math.abs(o.cr) > 0.4 ? Math.sign(az) : 0; if (!k) { r.side0 = sd; r.az0 = az; } r.side1 = sd; r.az1 = az;
    }
    sz.sort((a, b) => a - b); r.size = sz[sz.length >> 1]; r.max = sz[sz.length - 1];
    r.cls = r.size > 0.33 ? 2 : r.size > 0.13 ? 1 : 0; // near, middle, far
    return r;
  },
  good: (r) => r.ok && r.see > 0.62 && r.gone < 0.9 && r.clut < 0.3,
  // the share of the picture filled by something within 6 m of the lens (24 rays across it)
  clutter(o) {
    const S = this.S, sy = Math.sin(o.yaw), cy = Math.cos(o.yaw), sp = Math.sin(o.pitch), cp = Math.cos(o.pitch); let h = 0;
    for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) {
      const u = (a - 2.5) / 3 * o.th, v = (b - 1.5) / 2 * o.tv, f = cp - v * sp, dy = sp + v * cp, dx = sy * f - cy * u, dz = cy * f + sy * u, q = 1 / Math.hypot(dx, dy, dz);
      for (let d = 0.7; d < 6; d += 0.6) if (S.at(o.x + dx * q * d, o.y + dy * q * d, o.z + dz * q * d, 0)) { h++; break; }
    }
    return h / 24;
  },

  /* ---------- the kinds ---------- */
  // cameras that move with the car. a: round it from straight ahead (its left is +), d: off it, h: over it; L: the length it likes, k: its own worth
  rigs() {
    const V = [
      ['front', { a: [0.5, 0.85], d: [7.4, 6], h: [0.75, 0.6] }, [38, 36], 3.2, 0.3],
      ['nose', { a: [0.22, 0.34], d: [9.5, 6.2], h: [0.5, 0.45] }, [30, 34], 2.6, 0.2],
      ['side', { a: [1.85, 1.2], d: [7, 6.2], h: [0.7, 0.95] }, [38, 40], 3.6, 0.35],
      ['rear', { a: [2.75, 2.25], d: [6.6, 6.2], h: [1.5, 0.9] }, [46, 44], 3.2, 0.2],
      ['wheel', { a: [2.3, 2.0], d: [3.6, 3.3], h: [0.5, 0.42] }, [50, 48], 2.3, 0.25],
      ['drone', { a: [2.7, 2.1], d: [24, 17], h: [13, 7], far: true }, [36, 38], 4.8, 0.35],
      ['ahead', { a: [0.5, 1.05], d: [22, 19], h: [6, 10], far: true }, [32, 36], 4.4, 0.3],
      ['heli', { a: [1.9, 1.35], d: [44, 38], h: [27, 22], far: true }, [20, 24], 5, 0.25],
      ['over', { a: [2.9, 2.3], d: [9, 12], h: [27, 19], far: true }, [36, 34], 4, 0],
    ], out = [];
    for (const [kind, r, f, L, k] of V) for (const sg of [1, -1]) out.push({ kind, r: Object.assign({}, r, { a: r.a.map(x => x * sg) }), f, L, k, hand: r.far ? 0.35 : 0.8, near: kind === 'wheel' ? 0.15 : 0.5, v: r.far ? -0.05 : -0.16, lead: r.far ? 0.12 : 0.16, blur: r.far ? 0.5 : 0.2 });
    return out;
  },
  // standing cameras for ta..tb: spots by the road where the car is at some of the time, clear of everything
  stands(ta, tb, tv) {
    const out = [], P = this.P, st = G.st, c = {};
    for (const f of tv ? [0.45, 0.65, 0.85] : [0.4, 0.62, 0.85]) {
      this.at(P, lerp(ta, tb, f), c); const i = clamp(Math.round(c.s / DS), 2, st.N - 3), hw = st.edge ? st.edge(i) : st.half;
      for (const sg of [1, -1]) for (const [off, up] of tv ? RVF_TV : RVF_CINE) {
        const [x, z] = st.posAt(i, sg, hw + off); if (st.roadDist(x, z) < (st.edge ? st.edge(i) : st.half) + 0.8) continue; // on another stretch of the road
        const y = Math.max(st.terrainAt(x, z), st.Y[i] - 3) + up; if (this.S.solid(x, y, z)) continue;
        const W = wetUnder(x, z); if (W && y < W.y + 0.6) continue;
        this.at(P, lerp(ta, tb, f), c); if (this.S.run(x, y, z, c.x, c.y + 1, c.z) > 1) continue; // not even then
        const p = [x, y, z];
        if (tv) out.push({ kind: up > 3 ? 'tower' : 'bank', p: [p], size: up > 3 ? [12, 9.5] : [9, 7.4], fr: [11, 50], L: 5, k: 0.1 + (up > 3 ? 0.08 : 0) - Math.abs(off - 7) * 0.012, hand: 0.6, v: up > 3 ? -0.05 : -0.2, lead: 0.16, blur: 0.35 });
        else if (off < 3) out.push({ kind: 'flyby', p: [p], f: [46, 50], L: 2.8, k: 0.35, hand: 1.6, v: -0.2, lead: 0.1, blur: 0.15 });
        else if (up > 3) { out.push({ kind: 'crane', p: [[x, y + 5, z], [x, Math.max(y - 2.5, st.terrainAt(x, z) + 1.2), z]], f: [38, 34], L: 4.6, k: 0.3, hand: 0.3, v: -0.16, blur: 0.4 }); out.push({ kind: 'tower', p: [p], size: [13, 10], fr: [16, 44], L: 4.2, k: 0.15, hand: 0.5, v: -0.08, blur: 0.5 }); }
        else out.push({ kind: 'bank', p: [p], size: [7.6, 6.4], fr: [13, 48], L: 3.6, k: 0.3 - off * 0.008, hand: 1, v: -0.24, lead: 0.24, blur: 0.4 });
      }
    }
    return out;
  },
  // what the run does between ta and tb: how much it turns, how fast it goes
  doing(ta, tb) { const P = this.P, a = Math.floor((ta - P.t0) * this.HZ), b = Math.min(P.n - 1, Math.ceil((tb - P.t0) * this.HZ)); let tu = 0, v = 0; for (let k = Math.max(1, a); k <= b; k++) { if (P.seg[k] === P.seg[k - 1]) tu += Math.abs(P.hs[k] - P.hs[k - 1]); v += P.v[k]; } return { turn: tu, v: v / Math.max(1, b - Math.max(1, a) + 1) }; },
  // a shot's score after the film so far
  score(q, r, D, film, tv) {
    const L = q.t1 - q.t0, a = film[film.length - 1];
    let s = 3 * r.see - 2 * Math.max(0, r.gone - 0.3) + q.k - 0.14 * Math.abs(L - q.L) - 2 * r.low - (r.spin > 2.2 ? (r.spin - 2.2) * 0.25 : 0);
    s -= 3 * Math.max(0, r.clut - 0.06) + 9 * Math.max(0, 0.13 - r.size); if (r.max > 0.95) s -= 1; if (q.p) { if (r.nearU > 0.2 && r.nearU < 0.9) s += 0.3; if (r.near > 45) s -= (r.near - 45) * 0.03; }
    if (tv) { if (a && a.r_ && a.r_.side1 * r.side0 < 0) s -= 0.25; if (a && a.kind === q.kind) s -= 0.12; return s; }
    if (q.p) s += D.turn > 0.8 ? 0.35 : 0; else s += D.turn > 0.8 ? (q.r.far ? 0.15 : -0.05) : 0.12;
    if (D.v < 7 && q.r && !q.r.far) s += 0.1;
    if (a) {
      for (let k = 0; k < RVF_REST.length; k++) { const b = film[film.length - 1 - k]; if (b && b.kind === q.kind) s -= RVF_REST[k]; }
      if (!!a.p === !!q.p) s -= 0.15;
      const A = a.r_; if (A) { if (A.cls === r.cls) s -= 0.35; if (A.side1 * r.side0 < 0) s -= 0.45; if (A.cls === r.cls && Math.abs(wrapA(A.az1 - r.az0)) < 0.55) s -= 0.7; }
    }
    return s;
  },
  // the best of cands for t0..t1 (or null)
  best(cands, t0, t1, film, tv) {
    const D = this.doing(t0, t1); let bq = null, bs = -1e9;
    for (const c of cands) {
      const q = Object.assign({}, c, { t0, t1 }); let r = this.look(q, (t1 - t0) / 5); if (!r.ok || r.see < 0.45) continue; // a quick look first
      if (this.score(q, r, D, film, tv) < bs) continue; r = this.look(q); if (!this.good(r)) continue;
      const s = this.score(q, r, D, film, tv); if (s > bs) { bs = s; q.r_ = r; q.sc = s; bq = q; }
    }
    return bq;
  },
  // ta..tb filled shot by shot
  fill(ta, tb, film, tv) {
    const Ls = tv ? [3.6, 5, 6.4] : [2.4, 3.2, 4.2, 5.4], rigs = tv ? null : this.rigs(); let t = ta;
    while (t < tb - 0.02) {
      const rem = tb - t; let bq = null;
      for (const L of rem < 3.4 ? [rem] : [...Ls.filter(L => rem - L >= 1.8), ...(rem <= 6.6 ? [rem] : [])]) {
        const q = this.best(tv ? this.stands(t, t + L, true) : [...rigs, ...this.stands(t, t + L)], t, t + L, film, tv); if (q && (!bq || q.sc > bq.sc)) bq = q;
      }
      if (!bq) { // nothing sees it (inside a gallery, under a roof): right behind it, as the low chase does
        bq = { kind: 'chase', r: { a: [Math.PI, Math.PI], d: [7.2, 7], h: [1.7, 1.5] }, f: [52, 52], hand: 0.6, v: -0.12, lead: 0, blur: 0.3, near: 0.5, t0: t, t1: t + Math.min(rem < 4.4 ? rem : 2.6, rem) }; bq.r_ = this.look(bq); if (!bq.r_.ok) bq.r_ = null;
      }
      const a = film[film.length - 1]; if (a && a.kind === 'chase' && bq.kind === 'chase' && Math.abs(a.t1 - bq.t0) < 0.02) a.t1 = bq.t1; else film.push(bq); // (one long one, not cuts from it to itself)
      t = bq.t1;
    }
  },

  /* ---------- the moments ---------- */
  // a stage's own shot in this run: every time the car goes from s[0] to s[1]
  passes(s) {
    const P = this.P, out = []; let a = -1;
    for (let k = 0; k <= P.n; k++) { const on = k < P.n && P.seg[k] >= 0 && P.s[k] >= s[0] && P.s[k] < s[1] && (a < 0 || P.seg[k] === P.seg[a]); if (on && a < 0) a = k; if (!on && a >= 0) { if (k - a > 4) out.push([P.t0 + a / this.HZ, P.t0 + k / this.HZ]); a = -1; if (k < P.n && P.seg[k] >= 0 && P.s[k] >= s[0] && P.s[k] < s[1]) a = k; } }
    return out;
  },
  own(tv) {
    const st = G.st, up = (p) => p[3] ? [p[0], p[2], p[1]] : [p[0], st.terrainAt(p[0], p[1]) + p[2], p[1]], out = [];
    for (const d of G.W.film || []) {
      if (d.in !== 'both' && d.in !== (tv ? 'tv' : 'cine')) continue;
      for (let [t0, t1] of this.passes(d.s)) {
        if (!tv && t1 - t0 > this.LONG) t0 = t1 - this.LONG; if (t1 - t0 < this.MIN * 0.75) continue;
        const q = Object.assign({ kind: 'own', L: t1 - t0, k: 0, v: -0.14 }, d, { t0, t1 }); if (d.p) q.p = d.p.map(up); if (d.at) q.at = up(d.at);
        q.r_ = this.look(q); if (q.r_.ok && q.r_.see > (d.min || 0.55) && q.r_.gone < (d.gone || 1.3)) out.push(q); else if (this.log) this.log.push([d.name || d.s.join('-'), q.r_]);
      }
    }
    return out;
  },
  // the run's own moments: its start, jumps, crashes and finish, each { t0, t1, c: its cameras }
  moments(T) {
    const P = this.P, st = G.st, HZ = this.HZ, tE = P.t0 + (P.n - 1) / HZ, out = [], c = {};
    const spots = (i0, i1, offs, ups, o) => { const r = []; for (let i = i0; i <= i1; i += 4) { const j = clamp(i, 2, st.N - 3), hw = st.edge ? st.edge(j) : st.half; for (const sg of [1, -1]) for (const off of offs) for (const u of ups) { const [x, z] = st.posAt(j, sg, hw + off); if (st.roadDist(x, z) < hw + 0.6) continue; const y = Math.max(st.terrainAt(x, z), st.Y[j] - 4) + u, W = wetUnder(x, z); if (this.S.solid(x, y, z) || (W && y < W.y + 0.6)) continue; r.push(Object.assign({ p: [[x, y, z]] }, o)); } } return r; };
    // off the line: from up high down to the car as it leaves
    if (P.seg[0] >= 0) { this.at(P, P.t0, c); const i = Math.round(c.s / DS); out.push({ t0: P.t0, t1: P.t0 + 4.2, c: spots(i + 4, i + 22, [3, 7, 13], [7], { kind: 'start', f: [44, 32], L: 4.2, k: 0, hand: 0.3, v: -0.2, blur: 0.4 }).map(q => (q.p = [q.p[0], [q.p[0][0], q.p[0][1] - 5.6, q.p[0][2]]], q)) }); }
    // a jump: low beside it, so the air under the car shows, or ahead of its landing with the car flying at the lens
    for (let k = 1; k < P.n; k++) if (P.air[k] && !P.air[k - 1]) {
      let b = k; while (b < P.n - 1 && (P.air[b] || P.air[Math.min(P.n - 1, b + 1)])) b++; if ((b - k) / HZ < 0.45) { k = b; continue; }
      const i0 = Math.round(P.s[k] / DS), i1 = Math.round(P.s[b] / DS), o = { kind: 'jump', L: 3, k: 0, hand: 1, v: -0.05, lead: 0.2, blur: 0.25 };
      out.push({ t0: P.t0 + k / HZ - 0.9, t1: P.t0 + b / HZ + 1, c: [...spots(i0 + 2, i1 + 6, [4, 8, 14], [0.5, 1.5], Object.assign({ size: [9, 8], fr: [15, 58] }, o)), ...spots(i1 + 8, i1 + 22, [1, 3], [0.5, 1.2], Object.assign({ size: [8, 7], fr: [12, 50] }, o))] }); k = b;
    }
    for (const e of RV.rec.ev) if (e.kind === 'crash' && e.id === T.id && !(e.t < P.t0)) { this.at(P, Math.min(tE, e.t + 0.4), c); const i = Math.round(c.s / DS); out.push({ t0: e.t - 1.4, t1: Math.min(tE, e.t + 2.6), c: spots(i - 6, i + 10, [2, 6, 12], [0.8, 4], { kind: 'crash', size: [10, 7], fr: [14, 52], L: 4, k: 0, hand: 1.4, v: -0.1, blur: 0.3 }) }); }
    if (!st.loop) { const k = P.s.findIndex((s, q) => P.seg[q] >= 0 && s >= st.finishIdx * DS); if (k > 0) { const t = P.t0 + k / HZ; out.push({ t0: t - 2.6, t1: Math.min(tE, t + 2), c: spots(st.finishIdx + 6, st.finishIdx + 20, [1.5, 4, 8], [0.9, 3], { kind: 'finish', size: [9, 8], fr: [12, 50], L: 4.4, k: 0, hand: 0.8, v: -0.16, blur: 0.5 }) }); } }
    return out;
  },

  /* ---------- the cut ---------- */
  edit(T, tv) {
    const P = this.P, HZ = this.HZ, film = [], pins = this.own(tv).sort((a, b) => a.t0 - b.t0);
    for (let k = 1; k < pins.length; k++) if (pins[k].t0 < pins[k - 1].t1) { pins[k].t0 = pins[k - 1].t1; if (pins[k].t1 - pins[k].t0 < this.MIN) pins.splice(k--, 1); }
    if (!tv) for (const m of this.moments(T)) { // where the stage has no shot of its own
      for (const q of pins) { if (q.t0 <= m.t0 && q.t1 > m.t0) m.t0 = q.t1; if (q.t1 >= m.t1 && q.t0 < m.t1) m.t1 = q.t0; if (q.t0 > m.t0 && q.t1 < m.t1) m.t1 = m.t0; }
      const k0 = Math.max(0, Math.ceil((m.t0 - P.t0) * HZ)), seg = P.seg[Math.min(P.n - 1, k0 + 2)]; m.t0 = Math.max(P.t0, m.t0); while (m.t1 > m.t0 && P.seg[clamp(Math.floor((m.t1 - P.t0) * HZ), 0, P.n - 1)] !== seg) m.t1 -= 0.1;
      if (m.t1 - m.t0 < 1.8) continue; const q = this.best(m.c, m.t0, m.t1, [], false); if (q) { pins.push(q); pins.sort((a, b) => a.t0 - b.t0); }
    }
    // the pieces of the run, with the pinned shots in them and the rest filled
    for (let a = 0; a < P.n;) {
      if (P.seg[a] < 0) { a++; continue; } let b = a; while (b + 1 < P.n && P.seg[b + 1] === P.seg[a]) b++;
      let t = P.t0 + a / HZ; const te = P.t0 + b / HZ;
      for (const q of pins) {
        if (q.t1 <= t || q.t0 >= te) continue; q.t0 = Math.max(q.t0, t); q.t1 = Math.min(q.t1, te);
        const gap = q.t0 - t; if (gap > 0 && gap < this.MIN) { if (film.length && film[film.length - 1].t1 >= t - 0.02 && film[film.length - 1].p) film[film.length - 1].t1 = q.t0; else q.t0 = t; } else if (gap > 0) this.fill(t, q.t0, film, tv); // too short a gap for a shot: the one before runs on
        film.push(q); t = q.t1;
      }
      if (te - t > 0.05) { if (te - t < this.MIN && film.length) film[film.length - 1].t1 = te; else this.fill(t, te, film, tv); }
      a = b + 1;
    }
    return film;
  },
  // before the first frame (RV.begin, behind the loading sheet): what stands on the stage, and both films of the car being watched
  open() { this.films = new Map(); this.last = null; if (!G.W.rvSight) G.W.rvSight = rvSight(G.st, G.W); this.S = G.W.rvSight; this.S.t = new Map(); for (const tv of [false, true]) this.film(tv); },
  close() { this.films = this.P = this.S = this.last = null; },
  film(tv) {
    const T = RV.list[RV.focus], key = T.id; let F = this.films.get(key); if (!F) this.films.set(key, F = { P: this.path(T) });
    this.P = F.P; const k = tv ? 'tv' : 'cine'; return F[k] || (F[k] = this.edit(T, tv));
  },
  // the shot at t: the last one begun (across a gap, the one before it runs on)
  shot(film, t) { let a = 0, b = film.length - 1; if (b < 0) return null; while (a < b) { const m = (a + b + 1) >> 1; if (film[m].t0 <= t + 1e-4) a = m; else b = m - 1; } return film[a]; },
  // the camera now, for RV.cam: the frame, or null when there is no film
  cam(kind, t) { const q = this.shot(this.film(kind === 'track'), t); if (!q) return null; const H = window.innerHeight; this.under = H < this.LOW ? this.BAR / Math.max(200, H) : 0; const o = this.frame(q, t, this.o || (this.o = {})); this.under = 0; o.q = q; o.cut = q !== this.last; this.last = q; return o; },
  bars() { const a = window.innerWidth / Math.max(1, window.innerHeight); return a < 1.2 ? 0 : clamp((1 - a / this.BARS) / 2, 0, this.BARMAX); },
};
const RVF_REST = [1.4, 0.8, 0.5, 0.4, 0.3, 0.3, 0.2, 0.2, 0.1, 0.1]; // what a kind loses for having been the last shot, the one before it...
const RVF_SEE = [[0, 1.15], [1.6, 0.7], [-1.6, 0.8]]; // the points of the car a shot has to see: the roof, the nose, the tail (m ahead of its middle, m up)
const RVF_CINE = [[1.6, 0.45], [5, 0.9], [9, 1.5], [14, 2], [7, 6], [15, 8]], RVF_TV = [[1.8, 1.7], [4, 1.8], [7, 2.2], [11, 2.6], [2.2, 5], [6, 5.5], [12, 6.5], [18, 8]]; // standing cameras: m beyond the road's edge, m up
const _rfC = {}, _rfO = {};

/* What stands round the road (rvSight), for sight lines: tiles of 32 x 32 columns of 1 m within SG.band of it, a column 64
   steps of half a metre above the ground there (the last step: everything higher). Filled from the drawn meshes, each
   triangle dotted closely enough to leave no hole; what lies within SG.low of the ground or of a raised road isn't in it (the
   ground itself is asked for its height). Not the movers (boxes: where they are at a moment), nothing see-through. */
const SG = { T: 32, band: 78, low: 0.7, dot: 0.85, step: 0.55 };
function rvSight(st, W) {
  const T = SG.T, reach = SG.band + T; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < st.N; i++) { x0 = Math.min(x0, st.X[i]); x1 = Math.max(x1, st.X[i]); z0 = Math.min(z0, st.Z[i]); z1 = Math.max(z1, st.Z[i]); }
  x0 = Math.floor((x0 - reach) / T) * T; z0 = Math.floor((z0 - reach) / T) * T; const nx = Math.ceil((x1 + reach - x0) / T), nz = Math.ceil((z1 + reach - z0) / T), tile = new Int32Array(nx * nz).fill(-1); let n = 0;
  const R = SG.band + T * 0.7;
  for (let i = 0; i < st.N; i += 5) { const a0 = Math.floor((st.X[i] - R - x0) / T), a1 = Math.floor((st.X[i] + R - x0) / T), b0 = Math.floor((st.Z[i] - R - z0) / T), b1 = Math.floor((st.Z[i] + R - z0) / T);
    for (let b = Math.max(0, b0); b <= Math.min(nz - 1, b1); b++) for (let a = Math.max(0, a0); a <= Math.min(nx - 1, a1); a++) if (tile[b * nx + a] < 0 && Math.hypot(x0 + (a + 0.5) * T - st.X[i], z0 + (b + 0.5) * T - st.Z[i]) < R) tile[b * nx + a] = n++; }
  const bits = new Uint32Array(n * T * T * 2), gnd = new Float32Array(n * T * T).fill(NaN), deck = new Map();
  const cell = (x, z) => { const fx = x - x0, fz = z - z0, a = Math.floor(fx / T), b = Math.floor(fz / T); if (a < 0 || b < 0 || a >= nx || b >= nz) return -1; const k = tile[b * nx + a]; return k < 0 ? -1 : (k * T + (Math.floor(fz) - b * T)) * T + Math.floor(fx) - a * T; };
  const ground = (c, x, z) => { const g = gnd[c]; return g === g ? g : (gnd[c] = st.terrainAt(Math.floor(x) + 0.5, Math.floor(z) + 0.5)); };
  for (let i = 0; i < st.N; i++) { const hw = (st.edge ? st.edge(i) : st.half) + 1.5; for (let l = -hw; l <= hw; l += 0.7) { const [x, z] = st.posAt(i, 1, l), c = cell(x, z); if (c >= 0 && st.Y[i] - ground(c, x, z) > 0.6) { const d = deck.get(c); if (!d) deck.set(c, [st.Y[i]]); else if (d.every(y => Math.abs(y - st.Y[i]) > 1.5)) d.push(st.Y[i]); } } }
  const put = (x, y, z) => { const c = cell(x, z); if (c < 0) return; const h = y - ground(c, x, z); if (!(h >= SG.low)) return; if (deck.size) { const d = deck.get(c); if (d) for (const q of d) if (y > q - 0.6 && y < q + SG.low) return; } const k = Math.min(63, (h * 2) | 0); bits[c * 2 + (k >> 5)] |= 1 << (k & 31); };
  const skip = new Set(); for (const m of W.movers || []) if (m.mesh) m.mesh.traverse(o => skip.add(o)); if (W.seaMat) skip.add(W.seaMat);
  const M = new THREE.Matrix4(), I = new THREE.Matrix4(), tri = (e, p, a, b, c) => {
    const X = (q) => e[0] * p[q] + e[4] * p[q + 1] + e[8] * p[q + 2] + e[12], Y = (q) => e[1] * p[q] + e[5] * p[q + 1] + e[9] * p[q + 2] + e[13], Z = (q) => e[2] * p[q] + e[6] * p[q + 1] + e[10] * p[q + 2] + e[14];
    const ax = X(a), az = Z(a), ca = cell(ax, az), bx = X(b), bz = Z(b), cx = X(c), cz = Z(c), ay = Y(a), by = Y(b), cy = Y(c);
    const L = Math.max(Math.abs(bx - ax), Math.abs(by - ay), Math.abs(bz - az), Math.abs(cx - ax), Math.abs(cy - ay), Math.abs(cz - az), Math.abs(cx - bx), Math.abs(cy - by), Math.abs(cz - bz));
    if (ca < 0 && L < T) return; // out of reach
    if (L < SG.dot) return put((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3);
    if (ca >= 0 && L < 14 && ay - ground(ca, ax, az) < 0.5) { const cb = cell(bx, bz), cc = cell(cx, cz); if (cb >= 0 && cc >= 0 && by - ground(cb, bx, bz) < 0.5 && cy - ground(cc, cx, cz) < 0.5) return; } // ground
    const m = Math.min(160, Math.ceil(L / SG.dot)); for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m, w = 1 - u - v; put(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, az * w + bz * u + cz * v); }
  };
  (function walk(o) {
    if (!o.visible || skip.has(o)) return; for (const k of o.children) walk(k);
    const mt = o.isMesh && [].concat(o.material)[0], g = o.isMesh && o.geometry, pa = g && g.attributes.position; if (!pa || pa.isInterleavedBufferAttribute || !mt || mt.depthWrite === false || skip.has(mt) || (mt.transparent && mt.opacity < 0.4)) return;
    o.updateWorldMatrix(true, false); const p = pa.array, ix = g.index && g.index.array, n3 = Math.min(ix ? ix.length : pa.count, g.drawRange.count + g.drawRange.start);
    for (let q = 0, N = o.isInstancedMesh ? o.count : 1; q < N; q++) {
      let e = o.matrixWorld.elements; if (o.isInstancedMesh) { o.getMatrixAt(q, I); e = M.multiplyMatrices(o.matrixWorld, I).elements; if (cell(e[12], e[14]) < 0) continue; }
      for (let k = g.drawRange.start; k + 2 < n3; k += 3) ix ? tri(e, p, ix[k] * 3, ix[k + 1] * 3, ix[k + 2] * 3) : tri(e, p, k * 3, k * 3 + 3, k * 3 + 6);
    }
  })(W.group);
  const bit = (x, y, z, low) => { const c = cell(x, z); if (c < 0) return 0; const h = y - ground(c, x, z); if (h < 0) return low; const k = Math.min(63, (h * 2) | 0); return bits[c * 2 + (k >> 5)] >>> (k & 31) & 1; };
  const at = (x, y, z, low) => bit(x, y, z, low === 0 ? 0 : 1); // something there, or (without low 0) the ground
  return {
    t: new Map(), tiles: n, at,
    // metres of a and b's sight line that run through something (it stops counting at 3): from 0.8 m off the camera to 1.5 m off the car
    run(ax, ay, az, bx, by, bz) { const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(d / SG.step), ds = d / n; let r = 0; for (let k = 0; k < n; k++) { const s = (k + 0.5) * ds; if (s < 0.8) continue; if (d - s < 1.5) break; const u = s / d; if (at(ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u)) { r += ds; if (r > 3) return r; } } return r; },
    // something within about a metre of a camera there, or it is under the ground
    solid(x, y, z) { if (at(x, y, z)) return true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of [-0.3, 0.5]) if (bit(x + a * 0.9, y + h, z + b * 0.9, 0)) return true; return false; },
    // the movers' boxes at clock c (a quarter of a second fine, kept while the replay is open)
    boxes(c) { const key = Math.round(c * 4); let B = this.t.get(key); if (B) return B; B = []; for (const m of W.movers || []) if (m.box) { const q = m.pose(key / 4); if (q) B.push([q.x, q.y, q.z, Math.cos(q.ry || 0), Math.sin(q.ry || 0), m.box.hx, m.box.hy, m.box.hz]); } this.t.set(key, B); return B; },
    inBox(B, x, y, z, m) { for (const b of B) { const dx = x - b[0], dz = z - b[2]; if (Math.abs(dx * b[3] - dz * b[4]) < b[5] + m && Math.abs(dx * b[4] + dz * b[3]) < b[7] + m && y > b[1] - m && y < b[1] + 2 * b[6] + m) return true; } return false; },
    boxed(B, ax, ay, az, bx, by, bz) {
      for (const b of B) { const dx = ax - b[0], dz = az - b[2], ex = bx - b[0], ez = bz - b[2], p = [dx * b[3] - dz * b[4], ay - b[1] - b[6], dx * b[4] + dz * b[3]], q = [ex * b[3] - ez * b[4], by - b[1] - b[6], ex * b[4] + ez * b[3]], H = [b[5], b[6], b[7]]; let t0 = 0, t1 = 1;
        for (let k = 0; k < 3 && t0 <= t1; k++) { const d = q[k] - p[k]; if (Math.abs(d) < 1e-6) { if (Math.abs(p[k]) > H[k]) t0 = 2; continue; } let a = (-H[k] - p[k]) / d, c = (H[k] - p[k]) / d; if (a > c) { const w = a; a = c; c = w; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
        if (t0 <= t1) return true; }
      return false;
    },
  };
}
