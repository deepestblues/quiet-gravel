/* ============================================================
   Crash damage: the low-poly body folds in at the impact point, the roof crushes in a rollover,
   and a hard enough hit tears parts off as debris. Driven by severity 0..1 (impact and speed).
   Applied live when the car crashes and again at the impact frame of the replay; repaired on reset.
   ============================================================ */
const DAMAGE = {
  prepare(cm) {
    const d = cm.dmg = { deform: [], parts: [], debris: [], extra: [], k: 0, info: null };
    for (const o of cm.body.children) {
      if (o.isMesh && o.userData.deform) d.deform.push({ m: o, orig: o.geometry.attributes.position.array.slice() });
      else if (o.isMesh || o.children.some(c => cm.wheels.includes(c))) {
        const wheel = !o.isMesh;
        d.parts.push({ o, parent: o.parent, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone(), wheel, gone: false });
      }
    }
  },
  // info: { dx, dz (impact direction in car space, +z = nose, +x = left), sev, roll (rollover), seed }
  severity(imp, speed) { return clamp(Math.max((imp - 13) / 22, (speed * 3.6 - 60) / 85), 0.15, 1); }, // ~70 km/h: dents; 145 km/h+: wrecked
  apply(cm, info, k) {
    const d = cm.dmg; d.info = info; d.k = k;
    const sev = info.sev, L = Math.hypot(info.dx, info.dz) || 1, ux = info.dx / L, uz = info.dz / L;
    const sc = 1 / Math.max(Math.abs(ux) / 0.92, Math.abs(uz) / 2.05);  // impact point on the body outline
    const Px = ux * sc, Pz = uz * sc, Py = 0.7, R = 0.75 + 1.15 * sev, depth = (0.16 + 0.72 * sev) * k;
    const hz = (x, y, z, s) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + s) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
    for (const e of d.deform) {
      const a = e.m.geometry.attributes.position, o = e.orig, mp = e.m.position;
      for (let i = 0; i < a.count; i++) {
        let x = o[i * 3], y = o[i * 3 + 1], z = o[i * 3 + 2];
        const bx = x + mp.x, by = y + mp.y, bz = z + mp.z;
        const dist = Math.hypot(bx - Px, (by - Py) * 1.4, bz - Pz), f = Math.exp(-(dist / R) * (dist / R));
        x -= ux * depth * f; z -= uz * depth * f;
        // crumple zone: a nose or tail hit shortens that end of the car
        const along = bz * Math.sign(uz); if (Math.abs(uz) > 0.6 && along > 0) z -= Math.sign(uz) * along * 0.28 * sev * k;
        // rollover: the roof folds down and leans
        if (info.roll && by > 1.05) { const t = (by - 1.05) / 0.45; y -= t * 0.34 * sev * k; x += info.roll * t * 0.16 * sev * k; }
        const n = 0.06 * sev * k * (0.35 + f);
        x += hz(bx, by, bz, info.seed) * n; y += hz(bz, bx, by, info.seed + 3) * n * 0.8; z += hz(by, bz, bx, info.seed + 7) * n;
        a.array[i * 3] = x; a.array[i * 3 + 1] = y; a.array[i * 3 + 2] = z;
      }
      a.needsUpdate = true; e.m.geometry.computeVertexNormals(); e.m.geometry.computeBoundingSphere();
    }
  },
  // tear off parts and throw glass: once per crash, at full deformation
  shatter(cm, info, vel, scene) {
    const d = cm.dmg, R = mulberry32(info.seed | 0), sev = info.sev;
    const L = Math.hypot(info.dx, info.dz) || 1, ux = info.dx / L, uz = info.dz / L, sc = 1 / Math.max(Math.abs(ux) / 0.92, Math.abs(uz) / 2.05);
    cm.root.updateMatrixWorld(true);
    const wp = new THREE.Vector3(), cp = new THREE.Vector3(); cm.root.getWorldPosition(cp);
    const launch = (obj, spin) => {
      obj.getWorldPosition(wp); const ox = wp.x - cp.x, oz = wp.z - cp.z, ol = Math.hypot(ox, oz) || 1, out = (1.5 + 5 * sev) * (0.5 + R());
      d.debris.push({ kind: obj.userData.kind, o: obj, v: new THREE.Vector3(vel.x * (0.55 + 0.35 * R()) + ox / ol * out, 1.5 + (2 + 5 * sev) * R(), vel.z * (0.55 + 0.35 * R()) + oz / ol * out),
        w: new THREE.Vector3((R() - 0.5) * spin, (R() - 0.5) * spin, (R() - 0.5) * spin), rest: false });
    };
    for (const p of d.parts) {
      const lp = p.o.position, dist = Math.hypot(lp.x - ux * sc, lp.z - uz * sc), close = Math.exp(-((dist / 1.7) ** 2));
      const thr = (p.wheel ? 0.85 : lp.y > 1.25 ? 0.72 : 0.58) - 0.3 * close; // near the hit goes first; a 145 km/h+ crash takes everything
      if (sev < thr && sev < 0.97) continue;
      p.gone = true; p.o.userData.kind = p.wheel ? 'tyre' : 'metal'; scene.attach(p.o); launch(p.o, p.wheel ? 9 : 16);
    }
    // glass
    const nGlass = Math.floor(Math.max(0, sev - 0.25) * 29);
    for (let i = 0; i < nGlass; i++) {
      const g = new THREE.Mesh(DAMAGE.shardGeo || (DAMAGE.shardGeo = new THREE.TetrahedronGeometry(0.09)), cm.mGlass);
      g.position.set((R() - 0.5) * 1.3, 1.2 + R() * 0.3, -0.2 + (R() - 0.5) * 1.6); g.scale.set(1 + R(), 0.3, 1 + R()); g.castShadow = true;
      g.userData.kind = 'glass'; cm.body.add(g); scene.attach(g); d.extra.push(g); launch(g, 20);
    }
    d.smoke = sev > 0.45 ? 3.5 : 0;
  },
  update(cm, dt, st) {
    const d = cm.dmg; if (!d.debris.length && !d.smoke) return;
    const q = DAMAGE._q || (DAMAGE._q = new THREE.Quaternion()), ax = DAMAGE._a || (DAMAGE._a = new THREE.Vector3());
    for (const b of d.debris) {
      if (b.rest) continue;
      b.v.y -= GRAV * dt; b.o.position.addScaledVector(b.v, dt);
      const wl = b.w.length(); if (wl > 1e-3) { ax.copy(b.w).multiplyScalar(1 / wl); q.setFromAxisAngle(ax, wl * dt); b.o.quaternion.premultiply(q); }
      const g = st.terrainAt(b.o.position.x, b.o.position.z) + 0.08;
      const gr = Math.abs(st.heightAt(b.o.position.x, b.o.position.z) - g) < 0.6 ? st.heightAt(b.o.position.x, b.o.position.z) + 0.08 : g;
      if (b.o.position.y < gr) {
        if (b.v.y < -1.6 && typeof AU !== 'undefined') AU.clatter(-b.v.y, b.kind);
        b.o.position.y = gr; if (b.v.y < 0) b.v.y *= -0.28; b.v.x *= 0.62; b.v.z *= 0.62; b.w.multiplyScalar(0.55);
        if (b.v.lengthSq() < 0.25) { b.rest = true; }
      }
    }
    if (d.smoke > 0) {
      d.smoke -= dt; d.smokeAcc = (d.smokeAcc || 0) + dt * 14;
      const p = cm.root.position, c = DAMAGE._c || (DAMAGE._c = new THREE.Color('#4b4845'));
      while (d.smokeAcc >= 1) { d.smokeAcc -= 1; emitDust(p.x + (Math.random() - 0.5), p.y + 0.9, p.z + (Math.random() - 0.5), (Math.random() - 0.5) * 0.8, 1.2 + Math.random(), (Math.random() - 0.5) * 0.8, 0.9, 3.2, 2.4, 0.2 * Math.min(1, d.smoke), c, -0.4); }
    }
  },
  restore(cm) {
    const d = cm.dmg; if (!d) return;
    for (const e of d.deform) { const a = e.m.geometry.attributes.position; a.array.set(e.orig); a.needsUpdate = true; e.m.geometry.computeVertexNormals(); }
    for (const p of d.parts) if (p.gone) { p.parent.add(p.o); p.o.position.copy(p.pos); p.o.quaternion.copy(p.quat); p.o.scale.copy(p.scale); p.gone = false; }
    for (const g of d.extra) { if (g.parent) g.parent.remove(g); }
    d.extra = []; d.debris = []; d.k = 0; d.smoke = 0; d.info = null;
  },
};
