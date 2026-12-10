/* ============================================================
   The developers' paints (DEVP): Green Rain (binary digits raining down gloss black, green lettering) and Debug View
   (the car as the engine sees it: every edge drawn in cyan, a grid, a scan sweeping over it, axes on the boot). Any
   car can wear them, but only the accounts in the server's DEVS list (server/src/devs.js): /api/account/me says devp,
   and the server keeps them off everyone else's car in race rooms and leaders' ghosts. Everyone sees them on a
   developer's car. Hooks: SKINS (two entries, key 'dev-*', a 'dev' field), buildCarFor (wrapped: the effect goes on
   after the car is built), CAMP.skinUnlocked / colorsOf, ACCT.init / enter (the car is built again once the account
   says so). The look: a shader on the car's paint, drawn in the car's own coordinates (aCar, so it rides with the car
   and stays on a dented panel), animated by one clock (DEVP.U.uTime); lettering on canvas planes placed by raycasts
   on the car's own body, so it fits every car. DEVP.force = true (console) shows them without an account, on this
   screen only. Self-contained (after g9_campaign in build.sh): take this file out and the two paints are gone (a saved one falls back to
   the factory's).
   ============================================================ */
const DEVP = {
  force: false,
  // may this player wear them: the account says so (kept with it in qg:acct, so the car is right at once next time)
  on() {
    if (this.force) return true;
    if (typeof ACCT === 'undefined') return false;
    if (ACCT.user) return !!ACCT.user.devp;
    const o = ACCT.own; return !!(o && !o.out && o.devp);
  },
  is(sk) { return typeof sk === 'string' && sk.startsWith('dev-'); },
  U: { uTime: { value: 0 }, uGlyph: { value: null } },
  tick() { DEVP.U.uTime.value = (performance.now() / 1000) % 3600; },
  MONO: '"SF Mono", Menlo, Consolas, monospace',

  // 16 glyphs for the rain, white on black: mostly 0 and 1
  glyphs() {
    if (this.U.uGlyph.value) return this.U.uGlyph.value;
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 64);
    x.fillStyle = '#fff'; x.font = `800 52px ${this.MONO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    '0101011{}<>/=;$#'.split('').forEach((c, i) => x.fillText(c, i * 64 + 32, 34));
    const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return (this.U.uGlyph.value = t);
  },

  // the paint's shader: glsl runs after the emissive map, with vCar (car coordinates), uvp (the face's plane), clear
  // (1 under the lettering) and uTime
  shade(m, glsl, box) {
    const U = this.U; this.glyphs();
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uGlyph = U.uGlyph; sh.uniforms.uRoof = box.roof; sh.uniforms.uSide = box.side; sh.uniforms.uSideZ = box.sideZ; sh.uniforms.uLen = box.len;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCar; varying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = aCar;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime, uLen; uniform sampler2D uGlyph; uniform vec4 uRoof, uSide; uniform vec2 uSideZ; varying vec3 vCar;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float glyph(vec2 cell, vec2 f, float rate) { float idx = floor(h21(cell + floor(uTime * rate + h21(cell) * 9.0)) * 16.0); return texture2D(uGlyph, vec2((idx + clamp(f.x, 0.08, 0.92)) / 16.0, clamp(f.y, 0.05, 0.95))).r; }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 fn = normalize(cross(dFdx(vCar), dFdy(vCar))); vec3 an = abs(fn);
vec2 uvp = an.y > max(an.x, an.z) ? vCar.xz : an.x > an.z ? vCar.zy : vCar.xy;
float clear = max(step(uSide.x, abs(vCar.x)) * step(uSide.y, vCar.y) * step(vCar.y, uSide.z) * step(uSideZ.x, vCar.z) * step(vCar.z, uSideZ.y),
  step(uRoof.w, vCar.y) * step(abs(vCar.x), uRoof.x) * step(uRoof.y, vCar.z) * step(vCar.z, uRoof.z));
${glsl}`);
    };
    m.customProgramCacheKey = () => 'devp:' + glsl.length; m.needsUpdate = true;
  },
  FX: {
    rain: {
      ink: '#6bff94', glow: '#1fdc50', hub: ['#06120a', '#1fff5a', 0.7],
      glsl: `float cs = 0.1; vec2 g = uvp / cs; vec2 cell = floor(g), f = fract(g);
float sp = 4.0 + h21(vec2(cell.x, 3.7)) * 6.0, off = h21(vec2(cell.x, 9.1)) * 60.0;
float d = mod(cell.y - off + uTime * sp, 24.0); float b = d < 13.0 ? pow(1.0 - d / 13.0, 1.7) : 0.0;
vec3 col = mix(mix(vec3(0.012, 0.24, 0.07), vec3(0.13, 1.0, 0.35), b), vec3(0.85, 1.0, 0.88), step(d, 1.0)) * b * glyph(cell, f, 5.0);
float dim = mix(1.0, 0.22, clear);
diffuseColor.rgb = vec3(0.008, 0.02, 0.012) + col * 0.35 * dim; totalEmissiveRadiance += col * 1.7 * dim; roughnessFactor = 0.22;`,
      roof: (x, e, W, H) => DEVP.say(x, e, 'DEV', W / 2, H * 0.54, W * 0.9, H * 0.8, { stroke: '#000', fill: '#6bff94', glow: '#1fdc50' }),
      side: (x, e, W, H) => DEVP.say(x, e, 'Developer', W / 2, H * 0.54, W * 0.94, H * 0.8, { stroke: '#000', fill: '#6bff94', glow: '#1fdc50' }),
    },
    debug: {
      hub: ['#06121c', '#40e8ff', 0.4], edges: '#43e6ff', axes: true,
      glsl: `vec2 gq = abs(fract(uvp / 0.1) - 0.5) * 0.1; float gl = 1.0 - smoothstep(0.002, 0.0045, min(gq.x, gq.y));
float scan = exp(-abs(vCar.z - (mod(uTime * 2.2, uLen + 2.5) - uLen * 0.5 - 1.25)) * 14.0);
diffuseColor.rgb = vec3(0.016, 0.035, 0.08) + vec3(0.04, 0.29, 0.44) * gl * 0.25;
totalEmissiveRadiance += vec3(0.0, 0.63, 0.88) * gl * 0.22 * (1.0 - clear * 0.8) + vec3(0.0, 0.08, 0.16) + vec3(0.25, 0.94, 1.0) * scan * 0.9; roughnessFactor = 0.3;`,
      roof: (x, e, W, H, cm) => { DEVP.say(x, e, 'DEV', W / 2, H * 0.47, W * 0.7, H * 0.62, { line: '#43e6ff' }); DEVP.say(x, e, `${cm.tris.toLocaleString('en')} tris · ${cm.draws} draws`, W / 2, H * 0.86, W * 0.84, H * 0.14, { fill: '#43e6ff', glow: '#1a7a90', weight: 500 }); },
      side: (x, e, W, H, cm) => { DEVP.say(x, e, `mesh: ${cm.key} · paint: debug`, 10, H * 0.16, W * 0.9, H * 0.18, { align: 'left', fill: '#43e6ff', glow: '#1a7a90', weight: 500 }); DEVP.say(x, e, 'Developer', W / 2, H * 0.62, W * 0.9, H * 0.6, { line: '#43e6ff' }); },
    },
  },
  // a line of lettering on the colour canvas (x) and the light canvas (e)
  say(x, e, s, cx, cy, maxW, fs, o) {
    const font = (n) => `${o.weight || 800} ${n}px ${this.MONO}`;
    x.font = font(fs); while (x.measureText(s).width > maxW && fs > 6) { fs -= 2; x.font = font(fs); }
    for (const c of [x, e]) { c.font = x.font; c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; }
    if (o.stroke) { x.lineWidth = fs * 0.18; x.strokeStyle = o.stroke; x.strokeText(s, cx, cy); }
    if (o.fill) { x.fillStyle = o.fill; x.fillText(s, cx, cy); }
    if (o.glow) { e.fillStyle = o.glow; e.fillText(s, cx, cy); }
    if (o.line) { for (const c of [x, e]) { c.lineWidth = fs * 0.05; c.strokeStyle = o.line; c.strokeText(s, cx, cy); } }
  },
  decal(w, h, draw, cm) {
    const mk = () => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(32, Math.round(512 * h / w)); return c; }, cv = mk(), em = mk();
    draw(cv.getContext('2d'), em.getContext('2d'), cv.width, cv.height, cm);
    const map = new THREE.CanvasTexture(cv); map.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: new THREE.CanvasTexture(em), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.45, metalness: 0 });
  },

  // the effect on a built car (C: the colours it was built with)
  apply(cm, C) {
    const fx = this.FX[C.dev]; if (!fx) return cm;
    const S = cm.shape, root = cm.root, body = cm.body; root.updateMatrixWorld(true);
    const paint = new Set([C.body, C.stripe].map(c => new THREE.Color(c).getHex())), hub = new THREE.Color(C.hub).getHex();
    const shell = [], meshes = [];
    root.traverse(o => { if (!o.isMesh || !o.material || Array.isArray(o.material)) return; meshes.push(o); if (o.material.color && paint.has(o.material.color.getHex())) shell.push(o); });
    for (const o of meshes) {
      if (o.material.map) o.visible = false; // the number on the doors
      if (o.material.color && o.material.color.getHex() === hub) { o.material.color.set(fx.hub[0]); o.material.emissive.set(fx.hub[1]); o.material.emissiveIntensity = fx.hub[2]; }
    }
    // the shell in car coordinates (each geometry its own, so a dent moves the panel and not the pattern)
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    for (const o of shell) {
      if (o.geometry.attributes.aCar) o.geometry = o.geometry.clone();
      const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3); m4.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
      o.geometry.setAttribute('aCar', new THREE.BufferAttribute(a, 3));
      o.onBeforeRender = this.tick;
    }
    // where the lettering goes, found on the car's own body: the roof's top round shape.roof, the doors between the arches
    const rc = new THREE.Raycaster(), hit = (o, d) => { rc.set(o, d); const h = rc.intersectObjects(shell, false)[0]; return h ? h.point.applyMatrix4(inv) : null; };
    const down = new THREE.Vector3(0, -1, 0), toward = new THREE.Vector3(-1, 0, 0), top = (x, z) => { const h = hit(new THREE.Vector3(x, 6, z).applyMatrix4(body.matrixWorld), down.clone().transformDirection(body.matrixWorld)); return h ? h.y : -1; };
    // the roof's height: the middle of what lies across it (a scoop or vent on top is not the roof), then out to where it falls away
    const rz = S.roof ? S.roof[1] : -0.4, ts = []; for (let x = -0.45; x <= 0.451; x += 0.05) for (const dz of [-0.15, 0, 0.15]) ts.push(top(x, rz + dz));
    ts.sort((a, b) => a - b); const ry = ts[ts.length >> 1], on = (x, z) => top(x, z) > ry - 0.06;
    let hw = 0.05; while (hw < 1.2 && on(hw, rz) && on(-hw, rz)) hw += 0.05;
    let za = rz, zb = rz; while (zb - rz < 1.5 && on(0.2, zb + 0.05) && on(-0.2, zb + 0.05)) zb += 0.05; while (rz - za < 1.5 && on(0.2, za - 0.05) && on(-0.2, za - 0.05)) za -= 0.05;
    // along the roof, the longest stretch with nothing on top of it (a scoop, a vent, a rack): the lettering goes there
    const rcA = new THREE.Raycaster(), clearAt = (x, z) => { rcA.set(new THREE.Vector3(x, 6, z).applyMatrix4(body.matrixWorld), down.clone().transformDirection(body.matrixWorld)); const h = rcA.intersectObjects(meshes, false)[0]; return !h || h.point.applyMatrix4(inv).y < ry + 0.03; };
    let best = [za, zb], run = null; for (let z = za; z <= zb + 1e-6; z += 0.025) { const ok = [-0.3, -0.15, 0, 0.15, 0.3].every(x => clearAt(x, z)); if (ok) { run = run || [z, z]; run[1] = z; if (!best.ok || run[1] - run[0] > best[1] - best[0]) { best = run; best.ok = true; } } else run = null; }
    // no clear stretch (the Seiza's scoop runs along its roof): over the whole roof, lifted just above what stands on it
    let lift = 0; if (!best.ok || best[1] - best[0] < 0.25) best = [za, zb];
    const rw = Math.min(1.1, hw * 2 * 0.88), rd = Math.min(rw * 0.6, (best[1] - best[0]) * 0.95), rz2 = (best[0] + best[1]) / 2;
    if (!best.ok) for (let x = -rw / 2; x <= rw / 2 + 1e-6; x += 0.05) for (let z = rz2 - rd / 2; z <= rz2 + rd / 2 + 1e-6; z += 0.05) { rcA.set(new THREE.Vector3(x, 6, z).applyMatrix4(body.matrixWorld), down.clone().transformDirection(body.matrixWorld)); const h = rcA.intersectObjects(meshes, false)[0]; if (h) lift = Math.max(lift, h.point.applyMatrix4(inv).y - ry); }
    if (lift > 0.2) lift = 0;
    const W = S.wheel || { r: 0.33, zf: 1.35, zr: -1.3 }, z0 = W.zr + W.r * 1.25, z1 = W.zf - W.r * 1.25, sl = Math.min(1.7, (z1 - z0) * 0.92), sz = (z0 + z1) / 2, sy = (S.bodyY || 0.6) + 0.08, sh = Math.min(0.3, sl * 0.19);
    let sx = 0; for (let z = sz - sl / 2; z <= sz + sl / 2 + 1e-6; z += 0.1) for (const y of [sy - sh / 2, sy, sy + sh / 2]) { const h = hit(new THREE.Vector3(3, y, z).applyMatrix4(body.matrixWorld), toward.clone().transformDirection(body.matrixWorld)); if (h) sx = Math.max(sx, h.x); }
    if (!sx) sx = S.door || 0.9;
    const box = { roof: { value: new THREE.Vector4(rw / 2, rz2 - rd / 2, rz2 + rd / 2, ry - 0.08) }, side: { value: new THREE.Vector4(sx - 0.12, sy - sh / 2, sy + sh / 2, 0) }, sideZ: { value: new THREE.Vector2(sz - sl / 2, sz + sl / 2) }, len: { value: S.L || 4.4 } };
    const mats = new Set(shell.map(o => o.material));
    for (const m of mats) { m.color.set('#ffffff'); m.emissive.set('#000000'); m.metalness = 0.05; m.roughness = 0.4; this.shade(m, fx.glsl, box); }
    // stats for the debug lettering
    cm.tris = 0; cm.draws = 0; for (const o of meshes) { const g = o.geometry; cm.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; cm.draws++; }
    cm.tris = Math.round(cm.tris);
    const put = (g, m) => { const o = new THREE.Mesh(g, m); o.renderOrder = 1; body.add(o); return o; };
    if (ry > 0) { const m = this.decal(rw, rd, fx.roof, cm), g = new THREE.PlaneGeometry(rw, rd); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); put(g, m).position.set(0, ry + lift + 0.006, rz2); }
    const sm = this.decal(sl, sh, fx.side, cm);
    for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(sl, sh); g.rotateY(s * Math.PI / 2); put(g, sm).position.set(s * (sx + 0.005), sy, sz); }
    if (fx.edges) this.edges(meshes, fx.edges);
    if (fx.axes) { const y = top(0, W.zr), at = new THREE.Vector3(0, (y > 0 ? y : (S.bodyY || 0.6) + 0.3) + 0.02, W.zr);
      for (const [d, c] of [[[1, 0, 0], '#ff3a3a'], [[0, 1, 0], '#3aff6a'], [[0, 0, 1], '#3a8aff']]) body.add(new THREE.ArrowHelper(new THREE.Vector3(...d), at, 0.5, c, 0.13, 0.07)); }
    return cm;
  },
  // every edge in cyan; a dented panel's are drawn again from its new shape
  edges(meshes, col) {
    const lm = new THREE.LineBasicMaterial({ color: col });
    for (const o of meshes) {
      if (!o.visible) continue;
      const pos = o.geometry.attributes.position, ln = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 28), lm);
      let ver = pos.version; ln.raycast = () => { };
      if (o.userData.deform) ln.onBeforeRender = () => { if (pos.version !== ver) { ver = pos.version; ln.geometry.dispose(); ln.geometry = new THREE.EdgesGeometry(o.geometry, 28); } };
      o.add(ln);
    }
  },
  // the account answered: build the car again if what it wears changed
  after(was) {
    if (was === this.on() || typeof G === 'undefined' || !G.carMesh || G.state !== 'title') return;
    const sk = (G.sel.skins || {})[G.carKey]; if (!this.is(sk)) return;
    const r = G.carMesh.root, p = r.position.clone(), q = r.quaternion.clone(); setCar(G.carKey, true); G.carMesh.root.position.copy(p); G.carMesh.root.quaternion.copy(q);
  },
};
SKINS['dev-rain'] = { name: 'Green Rain', body: '#020503', stripe: '#0a1a0e', hub: '#06120b', dev: 'rain' };
SKINS['dev-debug'] = { name: 'Debug View', body: '#040914', stripe: '#0a2030', hub: '#06121d', dev: 'debug' };
{
  const build = buildCarFor;
  buildCarFor = function (key, colors) { const cm = build(key, colors); return colors && colors.dev ? DEVP.apply(cm, Object.assign({}, CARS[key].colors, colors)) : cm; };
  const unl = CAMP.skinUnlocked, cols = CAMP.colorsOf;
  CAMP.skinUnlocked = function (sk) { return DEVP.is(sk) ? DEVP.on() && !!SKINS[sk] : unl.call(this, sk); };
  CAMP.colorsOf = function (k, sk) { const o = cols.call(this, k, sk), s = SKINS[sk || this.skinOf(k)]; if (s && s.dev) o.dev = s.dev; return o; };
  const init = ACCT.init, enter = ACCT.enter;
  ACCT.init = async function () { const was = DEVP.on(), r = await init.apply(this, arguments); DEVP.after(was); return r; };
  ACCT.enter = function () { const was = DEVP.on(), r = enter.apply(this, arguments); DEVP.after(was); return r; };
}
