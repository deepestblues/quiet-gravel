/* ============================================================
   The full replay's light (RVL). The game's light is made for the camera high above; from low down you see the sides
   of things, the sky and the paint. So the replay (g9r_replay) adds, for its own frames only: a sky dome (the horizon
   in the fog's colour, deeper above, the sun and soft clouds in clear weather), that sky as the environment every
   standard material reflects (the cars' paint and glass made glossier, a sheen on the road), more sky fill, a lighter
   picture. on()/off() at open and close; lit()/unlit() round each render, so nothing of it stays. k: how much of the
   fill and grade, by camera (the driving camera keeps close to the game's own picture).
   The atmosphere (ATM), on the replay's frames only and cheap (the game is bound by pixel fill, so every extra pass is
   at a quarter of the resolution): haze that thickens with distance and lower down (the scene's fog becomes a FogExp2,
   which the game never uses, so the replay's shaders are variants of their own and the game's are untouched; their
   EXP2 branch is rewritten below), its share of each pixel left in the picture's alpha, which the sky dome writes 0
   into; from that alpha, light scattered towards the sun (the haze and the sky round it glow in the sun's colour),
   sun rays (the sky and the haze near the sun, blurred radially towards it: things in front of it cut shafts out of
   the light) and a soft bloom on what is bright. post() runs the side chain, the composite (e_render) adds it.
   Its exposure follows the picture (AE): every few frames the finished frame is drawn small (meter, after the render)
   and, when its mean is over AE.m or more than AE.clip of it is blown out, the exposure eases down (to AE.lo at most),
   and back up when it is darker again, never over the look above. Low cameras at golden hour on sunlit sand and dust
   (Vineyard Villages, Olive Terraces) came out at a mean of 0.74 with 40% of the frame clipped; the fixed numbers
   can't suit every stage, hour and camera at once.
   The exposure (the look's brightness times AE's correction) is applied in the scene, to the lights, the haze and the
   sky, never in the composite: the scene pass is 8 bits, so sunlit sand clipped there first, and a darker grade only
   made the clipped white flat beige (Blind Crests at golden hour: 92% of a trackside frame clipped, then muddy). The
   fill takes most of the correction (AE.split) so the shading keeps its contrast; the sky only SKYAE of it.
   ============================================================ */
const RVL = {
  K: { drive: 0.45, heli: 0.6 }, // the other cameras: 1
  HEMI: 1.42, UP: 3.2, SUN: 0.85, TILT: 0.8, GAM: 0.88, EXP: 0.97, LIFT: 0.004, CON: 1.08, SAT: 1.18, VIG: 0.35, // at k = 1 (TILT: the sky light leans away from the sun, so the side in shade gets it; GAM: opens the shadows; LIFT: the blacks; CON: contrast (it was 0.96, from before the haze: the haze now sets the distance back, so the foreground can have more; Dakar's sand at noon doesn't clip at 1.08); UP: the light from below, which the sides of things get too; VIG: the vignette's share left)
  SUNSET: { sun: '#ffb27a', away: '#eeaa9c', mid: '#cfa2bb', zen: '#7896c2', cloud: '#f2aca4' }, // golden hour's sky on clear days: the horizon towards the sun and away from it, the band above, overhead, the clouds (Hanno, 2026-12-08: the fog's colour all the way up read as smog)
  BLUE: 0.2, ZEN: 0.72, SKYAE: 0.35, // BLUE: the haze's share of the sky's blue (clear days; the fog's own colour at night, in rain and storms); ZEN: the blue's share overhead; SKYAE: how much of the exposure's correction (AE) the sky and the haze take (it corrects the fill on lit things, mostly)
  AE: { m: 0.56, clip: 0.05, lo: 0.5, split: 0.5, every: 6, rate: 2.5, w: 64, sub: 4, fast: 0.6, fastK: 8 }, ae: 1, aeWant: 1, aeN: 0, aeT: 0, aeFast: 0, // fast: for that long after an opening or a cut, metered every frame and settled fastK times quicker (it opened blown out and dimmed over two seconds)
  ATM: { haze: 6, rays: 0.6, exp: 8, glow: 0.2, bloom: 0.3, thr: 0.8 }, // haze: its optical depth at the fog's far end (the built world's edge stays hidden); rays, glow (the light scattered towards the sun), bloom: strengths; thr: what counts as bright
  PAINT: { rough: 0.18, metal: 0.55, env: 0.68 }, GLASS: { rough: 0.06, metal: 0.6, env: 1.6 }, ROAD: { rough: 0.78, env: 0.06, wet: 0.45 },
  dome: null, env: null, saved: [], k: 1,
  build() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, clr: { value: 1 }, night: { value: 0 }, env: { value: 0 }, gold: { value: 0 }, horS: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, cloud: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 hor, zen, gnd, sunC, sunD, horS, mid, cloud; uniform float clr, night, env, gold; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 d = normalize(vD); float y = d.y;
          vec3 c = mix(hor, zen, smoothstep(0.0, 0.42, y));
          float s = max(dot(d, sunD), 0.0);
          if (gold > 0.0) { /* a sunset: the glow on the horizon orange towards the sun, pink away from it, a pink and lilac band, blue from ~15 degrees up */
            float sa = 0.5 + 0.5*dot(normalize(d.xz + vec2(1e-4)), normalize(sunD.xz + vec2(1e-4)));
            vec3 g = mix(mix(hor, horS, sa*sa), mid, smoothstep(0.0, 0.09, y)); g = mix(g, zen, smoothstep(0.05, 0.3, y));
            c = mix(c, g, gold); }
          c += sunC * clr * (1.0-night) * (0.22*pow(s, 10.0) + 0.9*smoothstep(0.9985, 0.9995, s));
          if (y > 0.012) { vec2 p = d.xz/(y+0.18)*1.6; float q = n(p)*0.55+n(p*2.1+7.0)*0.3+n(p*4.3)*0.15; c = mix(c, mix(mix(hor*1.06+0.06, zen, 0.12), cloud, gold*(1.0-smoothstep(0.06, 0.35, y)*0.75)), smoothstep(0.5, 0.78, q)*smoothstep(mix(0.03, 0.012, gold), mix(0.25, 0.1, gold), y)*mix(0.6, 0.68, gold)*clr*(1.0-night*0.8)); } /* at sunset, lower down and lit pink from below, the pink fading higher up (it was too much where a camera sees a lot of sky) */
          if (env > 0.5) { c += sunC*(1.0-night)*clr*3.0*smoothstep(0.985, 0.998, s); c = mix(gnd, c, smoothstep(-0.06, 0.05, y)); }
          gl_FragColor = vec4(c, env > 0.5 ? 1.0 : 0.0); /* alpha 0: the sky, for the atmosphere's mask */
          #include <encodings_fragment>
        }` /* the environment's target is RGBE: it must be encoded */,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -100; this.dome.visible = false;
    GFX.scene.add(this.dome); this.zen = new THREE.Color(); this.hc = new THREE.Color();
  },
  // the sky's colours now (a sandstorm, the host's hour changing)
  sky(E = 1, Es = E) { // E: the exposure of what the sun and sky light, Es: of the sky and the haze themselves (see lit)
    const u = this.dome.material.uniforms, f = this.fog0 ? this.fog0.color : GFX.scene.fog.color, nf = GFX.nightF, clear = G.opts.weather === 'clear' ? 1 : 0, st = GFX.storm || 0;
    this.zen.copy(f).lerp(_rvBlue.set(nf > 0.5 ? '#0d1730' : G.todCur > 0.6 ? '#7f9cc6' : '#6fa3d8'), clear ? this.ZEN : 0.18);
    if (!clear) this.zen.multiplyScalar(0.9);
    // the haze and the horizon: the fog's colour with some of the sky's blue in it (BLUE), so distance reads as air
    this.hc.copy(f).lerp(this.zen, this.BLUE * clear * (1 - nf) * (1 - st)).multiplyScalar(Es);
    u.hor.value.copy(this.hc); u.zen.value.copy(this.zen).lerp(f, st).multiplyScalar(Es); u.gnd.value.copy(GFX.hemi.groundColor).multiplyScalar(0.9 * E); u.sunC.value.copy(GFX.sun.color).multiplyScalar(Es); u.clr.value = clear * (1 - st); u.night.value = nf;
    // a sunset of its own at golden hour on a clear day (SUNSET), not the fog's colour all the way up
    const gold = clear * (1 - nf) * (1 - st) * clamp(1 - Math.abs(G.todCur - 1) / 0.6, 0, 1), S = this.SUNSET; u.gold.value = gold;
    if (gold > 0) { u.horS.value.set(S.sun).multiplyScalar(Es); u.mid.value.set(S.mid).multiplyScalar(Es); u.cloud.value.set(S.cloud).multiplyScalar(Es); u.zen.value.lerp(_rvBlue.set(S.zen).multiplyScalar(Es), gold); u.hor.value.lerp(_rvBlue.set(S.away).multiplyScalar(Es), gold); }
    u.sunD.value.set(Math.cos(GFX.sunElev) * Math.sin(GFX.sunAz), Math.sin(GFX.sunElev), Math.cos(GFX.sunElev) * Math.cos(GFX.sunAz));
  },
  on() {
    this.ae = this.aeWant = 1; this.aeT = 0; this.aeN = 0; this.cut(); this.drop(); // the exposure starts from the look (AE)
    if (!this.dome) this.build();
    this.sky();
    const gen = new THREE.PMREMGenerator(GFX.r), sc = new THREE.Scene(), m = new THREE.Mesh(this.dome.geometry, this.dome.material);
    sc.add(m); this.dome.material.uniforms.env.value = 1; this.env = gen.fromScene(sc, 0.02, 1, 100); this.dome.material.uniforms.env.value = 0; gen.dispose();
    GFX.r.setRenderTarget(null);
    const seen = new Set(), set = (mt, o) => { if (seen.has(mt)) return; seen.add(mt); this.saved.push([mt, mt.roughness, mt.metalness, mt.envMapIntensity]); Object.assign(mt, o); };
    const dim = lerp(1, 0.6, GFX.nightF);
    for (const T of RV.list) T.mesh.root.traverse(o => {
      for (const mt of o.material ? [].concat(o.material) : []) {
        if (!mt.isMeshStandardMaterial || mt.envMap) continue; // (a shiny paint reflects on its own)
        const P = mt === T.mesh.mGlass ? this.GLASS : this.PAINT, dull = mt.roughness > 0.75; // tyres and trim stay dull
        set(mt, dull ? { envMapIntensity: 0.2 * dim } : { roughness: Math.min(mt.roughness, P.rough), metalness: Math.max(mt.metalness, P.metal), envMapIntensity: P.env * dim });
      }
    });
    const wet = G.opts.weather === 'rain';
    set(MAT.road, { roughness: Math.min(MAT.road.roughness, wet ? 0.5 : this.ROAD.rough), envMapIntensity: (wet ? this.ROAD.wet : this.ROAD.env) * dim });
    this.environment(this.env.texture); this.dome.visible = true;
    // the haze: the fog's EXP2 variant (its colour hc, worked out from the fog's every frame in sky, so whatever tints the fog meanwhile still does)
    if (!this.fogX) this.fogX = new THREE.FogExp2(0xffffff, 0.002);
    this.fog0 = GFX.scene.fog; this.fogX.color = this.hc; this.fogX.near = this.fog0.near; this.fogX.far = this.fog0.far; GFX.scene.fog = this.fogX;
  },
  // a reading still in flight is thrown away (it was of another replay's frame)
  drop() { const M = this.rb; if (M && M.sync) { GFX.r.getContext().deleteSync(M.sync); M.sync = null; } },
  off() {
    this.drop(); if (!this.env) return;
    for (const [m, r, me, e] of this.saved) { m.roughness = r; m.metalness = me; m.envMapIntensity = e; }
    this.saved = []; this.environment(null); this.env.dispose(); this.env = null; this.dome.visible = false;
    if (this.fog0) { this.fog0.near = this.fogX.near; this.fog0.far = this.fogX.far; GFX.scene.fog = this.fog0; this.fog0 = null; }
    GFX.atmos = null;
  },
  // standard materials get (or lose) the environment in their shader
  environment(tex) { GFX.scene.environment = tex; GFX.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.isMeshStandardMaterial) m.needsUpdate = true; }); },
  lit() {
    if (!this.env) return;
    const k = this.k, day = 1 - GFX.nightF * 0.5, q = this.base = { hp: GFX.hemi.position.clone(), gc: GFX.hemi.groundColor.clone(), h: GFX.hemi.intensity, s: GFX.sun.intensity, lg: GFX.lightGrade, g: GFX.grade }, lg = q.lg, K = (v) => 1 + (v - 1) * k;
    const now = performance.now() / 1000, dt = Math.min(0.1, now - (this.aeT || now)); this.aeT = now; this.ae = damp(this.ae, this.aeWant, this.AE.rate * (this.aeFast > 0 ? this.AE.fastK : 1), dt); this.aeFast -= dt;
    const look = lg.bright * K(this.EXP), E = look * this.ae; // the exposure, in the scene (see the header)
    this.sky(E, look * lerp(1, this.ae, this.SKYAE)); this.dome.position.copy(GFX.cam.position);
    const sp = this.AE.split; GFX.hemi.intensity = q.h * K(1 + (this.HEMI - 1) * day) * look * Math.pow(this.ae, 1 + sp); GFX.sun.intensity = q.s * K(this.SUN) * look * Math.pow(this.ae, 1 - sp); // the correction mostly off the fill, so the shading keeps its contrast
    const t = this.TILT * k; GFX.hemi.position.set(-Math.sin(GFX.sunAz) * t, 1, -Math.cos(GFX.sunAz) * t); GFX.hemi.updateMatrixWorld();
    GFX.hemi.groundColor.multiplyScalar(K(this.UP));
    GFX.lightGrade = Object.assign({}, lg, { bright: 1, gam: 1 + (this.GAM - 1) * k * (1 - GFX.nightF * 0.4), sat: lg.sat * K(this.SAT), con: (lg.con || 1) * (1 + (this.CON - 1) * k * day), lift: lg.lift.map(v => v + this.LIFT * k * day) });
    GFX.grade = Object.assign({}, q.g, { vig: q.g.vig * K(this.VIG) });
    if (this.fog0) { this.fogX.density = Math.pow(this.ATM.haze, 0.25) / Math.max(30, this.fogX.far); GFX.atmos = this.post; }
  },
  cut() { this.aeFast = this.AE.fast; }, // a new shot: the exposure finds it quickly (AE)
  unlit() { if (this.base) this.meter(++this.aeN % this.AE.every === 0 || this.aeFast > 0); GFX.atmos = null; const q = this.base; if (!q) return; GFX.hemi.intensity = q.h; GFX.hemi.groundColor.copy(q.gc); GFX.hemi.position.copy(q.hp); GFX.hemi.updateMatrixWorld(); GFX.sun.intensity = q.s; GFX.lightGrade = q.lg; GFX.grade = q.g; this.base = null; },
  /* The frame just drawn, small: its mean and how much of it is blown out set the exposure to aim for (AE). It is read
     back without waiting for the GPU: the composite is drawn again into a small target (AE.w x AE.sub wide; its shader
     writes the same values to a target as to the screen) and read into a pixel buffer behind a fence, which is collected
     on a later frame once the GPU has passed it. Before (until 2026-12-09) the canvas was drawn into a 2D canvas and read
     with getImageData, which waited for the GPU to finish the frame: ~35 ms every sixth frame even on a fast Mac, 90% of
     the replay's CPU time, and on a weak laptop the leader's replay stuttered. Each AE.sub x AE.sub block is averaged
     into one pixel first, as the old downscale did, so the means and the share blown out are measured as before.
     go: start a new reading now (one at a time); WebGL 1 reads at once, as before. */
  meter(go) {
    const A = this.AE, r = GFX.r, gl = r.getContext(), src = r.domElement; if (!src.width) return;
    const w = A.w, h = Math.max(1, Math.round(src.height / src.width * w)), S = A.sub, W = w * S, H = h * S, M = this.rb || (this.rb = { sync: null });
    if (M.sync) { // a reading in flight
      if (gl.getSyncParameter(M.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
      gl.deleteSync(M.sync); M.sync = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, M.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, M.px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return this.judge(M.px, M.w, M.h, S);
    }
    if (!go) return;
    if (!r.capabilities.isWebGL2) { // (no fences: read now, waiting for the GPU)
      const c = this.aeC || (this.aeC = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const x = this.aeX || (this.aeX = c.getContext('2d', { willReadFrequently: true })); x.drawImage(src, 0, 0, w, h);
      return this.judge(x.getImageData(0, 0, w, h).data, w, h, 1);
    }
    if (!M.rt || M.w !== w || M.h !== h) {
      if (M.rt) { M.rt.dispose(); gl.deleteBuffer(M.buf); }
      M.rt = GFX.mkRT(W, H, false); M.rt.texture.generateMipmaps = false; M.w = w; M.h = h; M.px = new Uint8Array(W * H * 4);
      M.buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, M.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, M.px.byteLength, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    GFX.quad.material = GFX.compMat; r.setRenderTarget(M.rt); r.render(GFX.postScene, GFX.postCam); // the composite as renderFrame left it
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, M.buf); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    r.setRenderTarget(null); M.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  },
  // the reading: d is (w * S) x (h * S) RGBA; each S x S block averaged into one pixel
  judge(d, w, h, S) {
    const A = this.AE, W = w * S, k = 1 / (S * S); let s = 0, hot = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let R = 0, G_ = 0, B = 0;
      for (let v = 0; v < S; v++) for (let u = 0, i = ((y * S + v) * W + x * S) * 4; u < S; u++, i += 4) { R += d[i]; G_ += d[i + 1]; B += d[i + 2]; }
      R *= k; G_ *= k; B *= k; s += 0.2126 * R + 0.7152 * G_ + 0.0722 * B; if (Math.max(R, G_, B) >= 250) hot++;
    }
    const n = w * h, m = s / n / 255, cl = hot / n, by = Math.min(A.m / Math.max(m, 1e-3), cl > A.clip ? 1 - Math.min(0.3, (cl - A.clip) * 1.5) : 1.05);
    this.aeWant = clamp(this.ae * by, A.lo, 1); this.aeM = m; this.aeCl = cl;
  },
  // the atmosphere's side chain, from renderFrame (e_render) after the scene is drawn: returns 1 when it set the composite's inputs
  post(r, cu) {
    const A = RVL, M = A.pm || A.postBuild(), src = GFX.rtMain, w = Math.max(1, Math.ceil(src.width / 4)), h = Math.max(1, Math.ceil(src.height / 4));
    if (M.q[0].width !== w || M.q[0].height !== h) for (const t of M.q) t.setSize(w, h);
    const cam = GFX.cam, el = GFX.sunElev, az = GFX.sunAz, sw = _rvSun.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const sv = _rvSunV.copy(sw).transformDirection(cam.matrixWorldInverse), th = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const sp = _rvSunP.copy(cam.position).addScaledVector(sw, 100).project(cam), sun = new THREE.Vector2(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    const clear = G.opts.weather === 'clear' ? 1 : 0, day = 1 - GFX.nightF, st = 1 - (GFX.storm || 0);
    const front = smoothstep(0.02, 0.3, -sv.z), off = Math.max(Math.abs(sun.x - 0.5), Math.abs(sun.y - 0.5)), onScr = 1 - smoothstep(1.2, 2.6, off); // a sun above the frame still shines down into it
    const rays = A.ATM.rays * clear * day * st * front * onScr, U = (m, o) => { for (const k in o) m.uniforms[k].value = o[k]; return m; };
    const pass = (m, dst) => { GFX.quad.material = m; r.setRenderTarget(dst); r.render(GFX.postScene, GFX.postCam); };
    const [q1, q2, q3] = M.q, tq = new THREE.Vector2(1 / w, 1 / h);
    pass(U(M.pre, { tSrc: src.texture, texel: new THREE.Vector2(1 / src.width, 1 / src.height), tanH: new THREE.Vector2(th * cam.aspect, th), sunV: sv, thr: A.ATM.thr, uExp: A.ATM.exp }), q1);
    if (rays > 0.001) { pass(U(M.rad, { tIn: q1.texture, sunUv: sun, len: 0.96, decay: 0.965, alpha: 1 }), q2); pass(U(M.rad, { tIn: q2.texture, sunUv: sun, len: 0.04, decay: 1, alpha: 0 }), q3); }
    for (const sc of [1, 2.2]) { pass(U(M.gau, { tIn: q1.texture, dir: tq.clone().multiplyScalar(sc).multiply(new THREE.Vector2(1, 0)) }), q2); pass(U(M.gau, { tIn: q2.texture, dir: tq.clone().multiplyScalar(sc).multiply(new THREE.Vector2(0, 1)) }), q1); }
    cu.tBloom.value = q1.texture; cu.tRays.value = q3.texture; cu.raysK.value = rays; cu.bloomK.value = A.ATM.bloom * (0.5 + 0.5 * A.k);
    cu.hazeK.value = A.ATM.glow * clear * day * st; cu.sunC.value.copy(GFX.sun.color); cu.sunV.value.copy(sv); cu.tanH.value.set(th * cam.aspect, th);
    return 1;
  },
  postBuild() {
    const vs = 'varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); }';
    const mat = (u, fs) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false });
    const q = [0, 1, 2].map(() => GFX.mkRT(4, 4, false));
    // the picture at a quarter: what is bright (bloom, rgb) and the sky or haze near the sun (rays, alpha)
    const pre = mat({ tSrc: null, texel: new THREE.Vector2(), tanH: new THREE.Vector2(), sunV: new THREE.Vector3(), thr: 0.75, uExp: 8 }, `uniform sampler2D tSrc; uniform vec2 texel, tanH; uniform vec3 sunV; uniform float thr, uExp; varying vec2 vUv;
      void main(){ vec4 t = 0.25*(texture2D(tSrc,vUv+texel*vec2(-1.0,-1.0))+texture2D(tSrc,vUv+texel*vec2(1.0,-1.0))+texture2D(tSrc,vUv+texel*vec2(-1.0,1.0))+texture2D(tSrc,vUv+texel*vec2(1.0,1.0)));
        vec3 d = normalize(vec3((vUv*2.0-1.0)*tanH, -1.0)); float sd = max(dot(d, sunV), 0.0), l = dot(t.rgb, vec3(0.299,0.587,0.114));
        gl_FragColor = vec4(max(t.rgb-thr, 0.0)/(1.0-thr)*mix(0.12, 1.0, t.a), /* little of the sky: it is all bright */ (1.0-t.a)*pow(sd, uExp)*(0.35+l)); }`);
    // light streaked towards the sun (two passes: the second fills between the first one's steps)
    const rad = mat({ tIn: null, sunUv: new THREE.Vector2(), len: 0.96, decay: 0.96, alpha: 1 }, `uniform sampler2D tIn; uniform vec2 sunUv; uniform float len, decay, alpha; varying vec2 vUv;
      void main(){ vec2 to = vUv-sunUv; float L = length(to); vec2 dl = to/max(L, 1e-4)*min(L*len, 0.55)/24.0, uv = vUv; /* at most half a screen: a sun far off it still streaks the haze in view */ float il = 1.0, sum = 0.0;
        for (int i = 0; i < 24; i++) { vec4 t = texture2D(tIn, uv); float inb = step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0); sum += mix(t.r, t.a, alpha)*il*inb; il *= decay; uv -= dl; }
        gl_FragColor = vec4(vec3(sum/24.0), 1.0); }`);
    const gau = mat({ tIn: null, dir: new THREE.Vector2() }, `uniform sampler2D tIn; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tIn,vUv).rgb*0.2270270270;
        c += (texture2D(tIn,vUv+dir*1.3846153846).rgb+texture2D(tIn,vUv-dir*1.3846153846).rgb)*0.3162162162;
        c += (texture2D(tIn,vUv+dir*3.2307692308).rgb+texture2D(tIn,vUv-dir*3.2307692308).rgb)*0.0702702703;
        gl_FragColor = vec4(c, 1.0); }`);
    return (this.pm = { q, pre, rad, gau });
  },
};
const _rvBlue = new THREE.Color(), _rvSun = new THREE.Vector3(), _rvSunV = new THREE.Vector3(), _rvSunP = new THREE.Vector3();
/* the haze, in the fog's EXP2 branch (only the replay's FogExp2 compiles it; the game's linear fog is as three.js has it):
   optical depth (density x distance)^4 (the foreground stays clear), more of it looking down, less looking up (a
   height falloff of ~60 m from the camera's height), and its share left in alpha (1 - haze) for the composite */
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float fogDepth;\n\t#ifdef FOG_EXP2\n\t\tvarying vec3 vFogV;\n\t#endif\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tfogDepth = - mvPosition.z;\n\t#ifdef FOG_EXP2\n\t\tvFogV = mvPosition.xyz;\n\t#endif\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n\tuniform vec3 fogColor;\n\tvarying float fogDepth;\n\t#ifdef FOG_EXP2\n\t\tuniform float fogDensity;\n\t\tvarying vec3 vFogV;\n\t#else\n\t\tuniform float fogNear;\n\t\tuniform float fogFar;\n\t#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogQ = fogDensity * length( vFogV ); fogQ *= fogQ;
		float fogK = clamp( dot( viewMatrix[ 1 ].xyz, vFogV ) * 0.016, -2.0, 0.6 );
		float fogFactor = 1.0 - exp( - fogQ * fogQ * ( abs( fogK ) < 0.001 ? 1.0 : ( 1.0 - exp( - fogK ) ) / fogK ) );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
		gl_FragColor.a *= 1.0 - fogFactor;
	#else
		float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#endif
#endif`;
