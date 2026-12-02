/* ============================================================
   The full replay's light (RVL). The game's light is made for the camera high above; from low down you see the sides
   of things, the sky and the paint. So the replay (g9r_replay) adds, for its own frames only: a sky dome (the horizon
   in the fog's colour, deeper above, the sun and soft clouds in clear weather), that sky as the environment every
   standard material reflects (the cars' paint and glass made glossier, a sheen on the road), more sky fill, a lighter
   picture. on()/off() at open and close; lit()/unlit() round each render, so nothing of it stays. k: how much of the
   fill and grade, by camera (the driving camera keeps close to the game's own picture).
   ============================================================ */
const RVL = {
  K: { drive: 0.45, heli: 0.6 }, // the other cameras: 1
  HEMI: 1.42, UP: 3.2, SUN: 0.85, TILT: 0.8, GAM: 0.8, EXP: 0.97, LIFT: 0.01, CON: 0.96, SAT: 1.14, VIG: 0.35, // at k = 1 (TILT: the sky light leans away from the sun, so the side in shade gets it; GAM: opens the shadows; LIFT: the blacks; CON: less contrast, or bright paving clips; UP: the light from below, which the sides of things get too; VIG: the vignette's share left)
  PAINT: { rough: 0.18, metal: 0.55, env: 0.68 }, GLASS: { rough: 0.06, metal: 0.6, env: 1.6 }, ROAD: { rough: 0.78, env: 0.06, wet: 0.45 },
  dome: null, env: null, saved: [], k: 1,
  build() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, clr: { value: 1 }, night: { value: 0 }, env: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 hor, zen, gnd, sunC, sunD; uniform float clr, night, env; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 d = normalize(vD); float y = d.y;
          vec3 c = mix(hor, zen, smoothstep(0.0, 0.42, y));
          float s = max(dot(d, sunD), 0.0);
          c += sunC * clr * (1.0-night) * (0.22*pow(s, 10.0) + 0.9*smoothstep(0.9985, 0.9995, s));
          if (y > 0.03) { vec2 p = d.xz/(y+0.18)*1.6; float q = n(p)*0.55+n(p*2.1+7.0)*0.3+n(p*4.3)*0.15; c = mix(c, mix(hor*1.06+0.06, zen, 0.12), smoothstep(0.5, 0.78, q)*smoothstep(0.03, 0.25, y)*0.6*clr*(1.0-night*0.8)); }
          if (env > 0.5) { c += sunC*(1.0-night)*clr*3.0*smoothstep(0.985, 0.998, s); c = mix(gnd, c, smoothstep(-0.06, 0.05, y)); }
          gl_FragColor = vec4(c, 1.0);
          #include <encodings_fragment>
        }` /* the environment's target is RGBE: it must be encoded */,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -100; this.dome.visible = false;
    GFX.scene.add(this.dome); this.zen = new THREE.Color();
  },
  // the sky's colours now (a sandstorm, the host's hour changing)
  sky() {
    const u = this.dome.material.uniforms, f = GFX.scene.fog.color, nf = GFX.nightF, clear = G.opts.weather === 'clear' ? 1 : 0, st = GFX.storm || 0;
    u.hor.value.copy(f); this.zen.copy(f).lerp(_rvBlue.set(nf > 0.5 ? '#0d1730' : G.todCur > 0.6 ? '#7f9cc6' : '#6fa3d8'), clear ? 0.72 : 0.18);
    if (!clear) this.zen.multiplyScalar(0.9);
    u.zen.value.copy(this.zen).lerp(f, st); u.gnd.value.copy(GFX.hemi.groundColor).multiplyScalar(0.9); u.sunC.value.copy(GFX.sun.color); u.clr.value = clear * (1 - st); u.night.value = nf;
    u.sunD.value.set(Math.cos(GFX.sunElev) * Math.sin(GFX.sunAz), Math.sin(GFX.sunElev), Math.cos(GFX.sunElev) * Math.cos(GFX.sunAz));
  },
  on() {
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
  },
  off() {
    if (!this.env) return;
    for (const [m, r, me, e] of this.saved) { m.roughness = r; m.metalness = me; m.envMapIntensity = e; }
    this.saved = []; this.environment(null); this.env.dispose(); this.env = null; this.dome.visible = false;
  },
  // standard materials get (or lose) the environment in their shader
  environment(tex) { GFX.scene.environment = tex; GFX.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.isMeshStandardMaterial) m.needsUpdate = true; }); },
  lit() {
    if (!this.env) return; this.sky(); this.dome.position.copy(GFX.cam.position);
    const k = this.k, day = 1 - GFX.nightF * 0.5, q = this.base = { hp: GFX.hemi.position.clone(), gc: GFX.hemi.groundColor.clone(), h: GFX.hemi.intensity, s: GFX.sun.intensity, lg: GFX.lightGrade, g: GFX.grade }, lg = q.lg, K = (v) => 1 + (v - 1) * k;
    GFX.hemi.intensity = q.h * K(1 + (this.HEMI - 1) * day); GFX.sun.intensity = q.s * K(this.SUN);
    const t = this.TILT * k; GFX.hemi.position.set(-Math.sin(GFX.sunAz) * t, 1, -Math.cos(GFX.sunAz) * t); GFX.hemi.updateMatrixWorld();
    GFX.hemi.groundColor.multiplyScalar(K(this.UP));
    GFX.lightGrade = Object.assign({}, lg, { bright: lg.bright * K(this.EXP), gam: 1 + (this.GAM - 1) * k * (1 - GFX.nightF * 0.4), sat: lg.sat * K(this.SAT), con: (lg.con || 1) * (1 + (this.CON - 1) * k * day), lift: lg.lift.map(v => v + this.LIFT * k * day) });
    GFX.grade = Object.assign({}, q.g, { vig: q.g.vig * K(this.VIG) });
  },
  unlit() { const q = this.base; if (!q) return; GFX.hemi.intensity = q.h; GFX.hemi.groundColor.copy(q.gc); GFX.hemi.position.copy(q.hp); GFX.hemi.updateMatrixWorld(); GFX.sun.intensity = q.s; GFX.lightGrade = q.lg; GFX.grade = q.g; this.base = null; },
};
const _rvBlue = new THREE.Color();
