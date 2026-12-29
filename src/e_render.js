/* ============================================================
   Rendering: renderer, tilt-shift post, lighting, weather, fx
   ============================================================ */
const GFX = {};
function initRenderer(canvas) {
  GFX.msaa = (() => { try { const t = JSON.parse(localStorage.getItem('qg:tune') || 'null'); return !(t && t.values && t.values.msaa === false); } catch (e) { return true; } })();
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.setClearColor(0xe8dcc6, 1);
  GFX.r = r;
  GFX.scene = new THREE.Scene();
  GFX.scene.fog = new THREE.Fog(0xe8dcc6, 70, 260);
  GFX.scene.background = new THREE.Color(0xe8dcc6);
  GFX.cam = new THREE.PerspectiveCamera(30, 1, 1, 900);
  // lights
  GFX.hemi = new THREE.HemisphereLight(0xdfe6ee, 0xb8a06a, 0.55); GFX.scene.add(GFX.hemi);
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 1; sc.far = 320;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  GFX.scene.add(sun); GFX.scene.add(sun.target); GFX.sun = sun;
  // post-processing
  const isGL2 = r.capabilities.isWebGL2;
  const mk = (w, h, ms) => {
    const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
    // the scene pass needs a stencil so three.js gives it 24-bit depth; 16-bit made near-coplanar surfaces (fords, puddles) stripe
    if (ms) o.stencilBuffer = true;
    if (ms && isGL2 && GFX.msaa && THREE.WebGLMultisampleRenderTarget) { const t = new THREE.WebGLMultisampleRenderTarget(w, h, o); t.samples = 4; return t; }
    return new THREE.WebGLRenderTarget(w, h, o);
  };
  GFX.rtMain = mk(4, 4, true); GFX.rtA = mk(2, 2, false); GFX.rtB = mk(2, 2, false);
  GFX.mkRT = mk;
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const vs = 'varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); }';
  GFX.blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, texel: { value: new THREE.Vector2() }, strength: { value: 1 }, focus: { value: 0.45 }, width: { value: 0.16 }, scale: { value: 1 } },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 dir, texel; uniform float strength, focus, width, scale; varying vec2 vUv;
      void main(){ float m = smoothstep(width, width+0.34, abs(vUv.y-focus)) * strength;
        vec2 st = dir*texel*min(m*2.4*scale, 7.0);
        vec4 c = texture2D(tDiffuse,vUv)*0.2270270270;
        c += (texture2D(tDiffuse,vUv+st*1.3846153846)+texture2D(tDiffuse,vUv-st*1.3846153846))*0.3162162162;
        c += (texture2D(tDiffuse,vUv+st*3.2307692308)+texture2D(tDiffuse,vUv-st*3.2307692308))*0.0702702703;
        gl_FragColor = c; }`,
    depthTest: false, depthWrite: false,
  });
  GFX.compMat = new THREE.ShaderMaterial({
    uniforms: {
      tSharp: { value: null }, tBlur: { value: null }, strength: { value: 1 }, focus: { value: 0.45 }, width: { value: 0.16 },
      sat: { value: 0.92 }, con: { value: 1.02 }, vig: { value: 0.32 }, grain: { value: 0.025 }, time: { value: 0 }, bright: { value: 1 }, gam: { value: 1 },
      tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) }, res: { value: new THREE.Vector2(1, 1) }, bars: { value: 0 },
      // the full replay's atmosphere (g9r_light: RVL.post); atm 0 everywhere else
      atm: { value: 0 }, tBloom: { value: null }, tRays: { value: null }, bloomK: { value: 0 }, raysK: { value: 0 }, hazeK: { value: 0 }, sunC: { value: new THREE.Color() }, sunV: { value: new THREE.Vector3() }, tanH: { value: new THREE.Vector2() },
    },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D tSharp, tBlur, tBloom, tRays; uniform float strength, focus, width, sat, con, vig, grain, time, bright, gam, bars, atm, bloomK, raysK, hazeK; uniform vec3 tint, lift, sunC, sunV; uniform vec2 res, tanH; varying vec2 vUv;
      void main(){ vec3 s = texture2D(tSharp,vUv).rgb; vec3 b = texture2D(tBlur,vUv).rgb;
        float m = smoothstep(width, width+0.3, abs(vUv.y-focus)); m = clamp(m*min(strength*1.15,1.0),0.0,1.0);
        vec3 c = mix(s,b,m);
        if (atm > 0.0) { // the replay's atmosphere: alpha is what neither the sky nor the haze covers
          float a = texture2D(tSharp,vUv).a; vec3 d = normalize(vec3((vUv*2.0-1.0)*tanH, -1.0)); float sd = max(dot(d, sunV), 0.0);
          float disc = 1.0 - 0.85*smoothstep(0.97, 0.9985, sd)*(1.0-a); // less of it on the sky right round the sun, so the sun's disc stays the brightest thing there (it melted into the glare)
          c += sunC*(1.0-a)*hazeK*(0.45*pow(sd, 10.0) + 0.16*pow(sd, 3.0))*disc;
          c += texture2D(tBloom,vUv).rgb*bloomK;
          vec3 R = clamp(sunC*texture2D(tRays,vUv).r*raysK*(0.3+0.7*a)*disc, 0.0, 1.0); c = 1.0-(1.0-clamp(c,0.0,1.0))*(1.0-R); } // the shafts screened over the scene, little over the sky (already bright)
        c = (c-0.5)*con+0.5; c = c*tint + lift;
        float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, sat);
        vec2 q = vUv-0.5; q.x *= res.x/res.y*0.75; c *= 1.0 - vig*smoothstep(0.32, 0.95, length(q));
        vec3 h = fract(vec3(gl_FragCoord.xyx + mod(floor(time*60.0)*vec3(47.0,17.0,47.0), 4096.0))*0.1031); h += dot(h, h.yzx + 33.33); c += (fract((h.x+h.y)*h.z)-0.5)*grain; // a hash without sin(): the sin one drew faint diagonal stripes
        c *= bright; if (gam != 1.0) c = pow(max(c, vec3(0.0)), vec3(gam));
        float bb = step(vUv.y, bars) + step(1.0-bars, vUv.y); c = mix(c, vec3(0.06,0.06,0.065), clamp(bb,0.0,1.0));
        gl_FragColor = vec4(clamp(c,0.0,1.0),1.0); }`,
    depthTest: false, depthWrite: false,
  });
  GFX.postScene = new THREE.Scene(); GFX.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  GFX.quad = new THREE.Mesh(tri, GFX.blurMat); GFX.quad.frustumCulled = false; GFX.postScene.add(GFX.quad);
  GFX.post = { strength: 1, focus: 0.45, width: 0.16 };
  GFX.grade = { sat: 0.92, con: 1.02, tint: [1, 1, 1], lift: [0, 0, 0], vig: 0.32, grain: 0.025 };
  GFX.bars = 0;
}
function resizeRenderer() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, GFX.autoPR || TUNE.v.pixelRatio || 1.6);
  GFX.r.setPixelRatio(pr); GFX.r.setSize(w, h, false);
  if (!(w > 0 && h > 0)) return;
  const W = Math.floor(w * pr), H = Math.floor(h * pr);
  GFX.rtMain.setSize(W, H); GFX.rtA.setSize(Math.ceil(W / 2), Math.ceil(H / 2)); GFX.rtB.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
  GFX.cam.aspect = w / h; GFX.cam.updateProjectionMatrix();
  GFX.compMat.uniforms.res.value.set(W, H);
  GFX.W = W; GFX.H = H;
  if (GFX.dust) GFX.dust.material.uniforms.uScale.value = H / (2 * Math.tan(THREE.MathUtils.degToRad(GFX.cam.fov) / 2));
}
function setShadows(on) {
  GFX.r.shadowMap.enabled = on; GFX.sun.castShadow = on;
  GFX.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
}
function setShadowRes(n) {
  const s = GFX.sun.shadow; if (s.mapSize.x === n) return;
  s.mapSize.set(n, n); if (s.map) { s.map.dispose(); s.map = null; }
}
function renderFrame(t) {
  const r = GFX.r, bu = GFX.blurMat.uniforms, cu = GFX.compMat.uniforms;
  r.setRenderTarget(GFX.rtMain); r.render(GFX.scene, GFX.cam);
  cu.atm.value = GFX.atmos ? GFX.atmos(r, cu) : 0; // the full replay's atmosphere (g9r_light)
  const s = GFX.post.strength;
  bu.strength.value = s; bu.focus.value = GFX.post.focus; bu.width.value = GFX.post.width;
  bu.texel.value.set(1 / GFX.rtA.width, 1 / GFX.rtA.height);
  GFX.quad.material = GFX.blurMat;
  const pass = (src, dst, dx, dy, sc) => { bu.tDiffuse.value = src.texture; bu.dir.value.set(dx, dy); bu.scale.value = sc; r.setRenderTarget(dst); r.render(GFX.postScene, GFX.postCam); };
  pass(GFX.rtMain, GFX.rtA, 1, 0, 1); pass(GFX.rtA, GFX.rtB, 0, 1, 1);
  pass(GFX.rtB, GFX.rtA, 1, 0, 1.6); pass(GFX.rtA, GFX.rtB, 0, 1, 1.6);
  if (s > 1.3) { pass(GFX.rtB, GFX.rtA, 1, 0, 2.4); pass(GFX.rtA, GFX.rtB, 0, 1, 2.4); }
  GFX.quad.material = GFX.compMat;
  cu.tSharp.value = GFX.rtMain.texture; cu.tBlur.value = GFX.rtB.texture;
  cu.strength.value = s; cu.focus.value = GFX.post.focus; cu.width.value = GFX.post.width;
  const g = GFX.grade, lg = GFX.lightGrade || { sat: 1, tint: [1, 1, 1], lift: [0, 0, 0], bright: 1 };
  cu.sat.value = g.sat * lg.sat; cu.con.value = g.con * (lg.con || 1); cu.vig.value = g.vig; cu.grain.value = g.grain;
  cu.tint.value.set(g.tint[0] * lg.tint[0], g.tint[1] * lg.tint[1], g.tint[2] * lg.tint[2]);
  cu.lift.value.set(g.lift[0] + lg.lift[0], g.lift[1] + lg.lift[1], g.lift[2] + lg.lift[2]);
  cu.gam.value = lg.gam || 1; // opens the shadows (the replay's light, g9r_light)
  cu.bright.value = lg.bright * (GFX.dark || 1); // a set piece (the gallery) can darken the frame
  cu.time.value = t % 100; cu.bars.value = GFX.bars; // the grain moves each frame; the replay's letterbox
  r.setRenderTarget(null); r.render(GFX.postScene, GFX.postCam);
}

/* ---------- time of day ---------- */
const TOD_KEYS = [
  { elev: 46, sunC: '#fff0da', sunI: 0.86, hemiSky: '#c8d4e0', hemiI: 0.46, fogN: 80, fogF: 280, nf: 0, sat: 1, tint: [1, 1, 1], lift: [0, 0, 0], bright: 0.98 },
  { elev: 17, sunC: '#ffc490', sunI: 1.2, hemiSky: '#b3bfd2', hemiI: 0.6, fogN: 70, fogF: 250, nf: 0, sat: 1.02, tint: [1.04, 1.0, 0.96], lift: [0.012, 0.006, 0.008], bright: 1.06 },
  { elev: 34, sunC: '#8ea6d6', sunI: 0.3, hemiSky: '#43547a', hemiI: 0.4, fogN: 26, fogF: 135, nf: 1, sat: 0.85, tint: [0.92, 0.96, 1.08], lift: [0.0, 0.004, 0.012], bright: 1.0 },
];
function todParams(t) {
  t = clamp(t, 0, 2);
  const i = t < 1 ? 0 : 1, u = smoothstep(0, 1, t - i), A = TOD_KEYS[i], Bk = TOD_KEYS[i + 1];
  const L = (k) => lerp(A[k], Bk[k], u), LC = (k) => mixHex(A[k], Bk[k], u), LA = (k) => A[k].map((v, j) => lerp(v, Bk[k][j], u));
  return { elev: L('elev'), sunC: LC('sunC'), sunI: L('sunI'), hemiSky: LC('hemiSky'), hemiI: L('hemiI'), fogN: L('fogN'), fogF: L('fogF'), nf: smoothstep(1.25, 1.85, t), sat: L('sat'), tint: LA('tint'), lift: LA('lift'), bright: L('bright'), u, i };
}
function skyColor(B, t) {
  t = clamp(t, 0, 2);
  const a = t < 1 ? B.sky.day : B.sky.golden, b = t < 1 ? B.sky.golden : B.sky.night;
  return mixHex(a, b, smoothstep(0, 1, t < 1 ? t : t - 1));
}
/* ---------- light profiles: how a map's own light differs from the shared time-of-day keys ----------
   Every map is lit by the same setup (one sun with soft shadows, a hemisphere light, distance fog in the sky's colour,
   the tilt-shift composite with its grade); the shared keys above set it by time of day, and a map only says how its
   own light differs. A biome's `light` and a stage's own `light` (over the biome's) are { all, day, golden, night },
   each with any of these (left out: no change):
     sun, hemi    intensity ×                          sunC, hemiSky   a colour mixed in (sunMix, skyMix, 0-1)
     bounce       the hemisphere's ground colour (default: the map's ground) and bounceK its strength
     fog          fog distances ×                      haze            a colour mixed into the sky and fog (hazeMix)
     exp, con, sat  brightness, contrast, saturation × tint [r, g, b] ×    lift [r, g, b] + (the black level)
     az           the sun's azimuth (radians)
   Between two times of day the values blend like the keys do. A map without a profile lights exactly as the keys say
   (Sakura Pass, the reference). */
const LIGHT_DEF = { sun: 1, sunC: null, sunMix: 0, hemi: 1, hemiSky: null, skyMix: 0, bounce: null, bounceK: null, fog: 1, haze: null, hazeMix: 0, exp: 1, con: 1, sat: 1, tint: [1, 1, 1], lift: [0, 0, 0], az: 2.35 };
function lightProfile(B, sdef, tod) {
  const at = (k) => Object.assign({}, LIGHT_DEF, B.light && B.light.all, B.light && B.light[k], sdef && sdef.all, sdef && sdef[k]);
  const t = clamp(tod, 0, 2), i = t < 1 ? 0 : 1, u = smoothstep(0, 1, t - i), a = at(['day', 'golden'][i]), b = at(['golden', 'night'][i]), o = {};
  for (const k of Object.keys(LIGHT_DEF)) {
    const x = a[k], y = b[k];
    if (Array.isArray(LIGHT_DEF[k])) o[k] = x.map((v, j) => lerp(v, y[j], u));
    else if (x == null || y == null) o[k] = x == null ? y : x; // set on one side only: held across
    else o[k] = typeof x === 'number' ? lerp(x, y, u) : mixHex(x, y, u).getStyle();
  }
  // a colour only one side has fades in or out with its mix
  for (const [c, m] of [['sunC', 'sunMix'], ['hemiSky', 'skyMix'], ['haze', 'hazeMix']]) { const ma = a[c] == null ? 0 : a[m], mb = b[c] == null ? 0 : b[m]; o[m] = lerp(ma, mb, u); }
  return o;
}
function applyLighting(B, tod, weather, sdef) {
  const p = todParams(tod), L = lightProfile(B, sdef, tod);
  const sky = skyColor(B, tod);
  if (L.haze && L.hazeMix > 0) sky.lerp(col(L.haze), L.hazeMix);
  if (weather !== 'clear') { const grey = new THREE.Color(sky.r * 0.3 + sky.g * 0.59 + sky.b * 0.11, 0, 0); const l = grey.r; sky.lerp(new THREE.Color(l * 0.97, l * 0.99, l * 1.02), 0.45); if (tod < 1.5) sky.multiplyScalar(0.94); }
  GFX.scene.background.copy(sky); GFX.scene.fog.color.copy(sky); GFX.r.setClearColor(sky, 1);
  const wf = weather === 'clear' ? 1 : 0.62;
  GFX.fogN = p.fogN * wf * L.fog; GFX.fogF = p.fogF * (weather === 'clear' ? 1 : 0.72) * L.fog;
  GFX.scene.fog.near = GFX.fogN + 60; GFX.scene.fog.far = GFX.fogF + 60;
  GFX.sun.color.copy(p.sunC); if (L.sunC && L.sunMix > 0) GFX.sun.color.lerp(col(L.sunC), L.sunMix); GFX.sun.intensity = p.sunI * (weather === 'clear' ? 1 : 0.7) * L.sun;
  GFX.hemi.color.copy(p.hemiSky); if (L.hemiSky && L.skyMix > 0) GFX.hemi.color.lerp(col(L.hemiSky), L.skyMix); if (weather !== 'clear') GFX.hemi.color.lerp(mixHex('#d3cfc7', '#4a5068', p.nf), 0.7);
  GFX.hemi.groundColor.copy(L.bounce ? col(L.bounce) : col(B.ground[0])).multiplyScalar(L.bounceK != null ? L.bounceK : lerp(0.55, 0.2, p.nf));
  GFX.hemi.intensity = p.hemiI * (weather === 'clear' ? 1 : 1.12) * L.hemi;
  GFX.sunElev = THREE.MathUtils.degToRad(p.elev); GFX.sunAz = L.az;
  GFX.nightF = p.nf;
  GFX.lightGrade = { sat: p.sat * (weather === 'clear' ? 1 : 0.84) * L.sat, tint: p.tint.map((v, j) => v * L.tint[j]), lift: p.lift.map((v, j) => v + L.lift[j]), bright: p.bright * L.exp, con: L.con };
  if (MAT.glow) MAT.glow.color.copy(mixHex('#3a3d40', '#ffcf86', p.nf));
  document.body.classList.toggle('night', p.nf > 0.5 || !!B.darkUi);
  document.documentElement.style.setProperty('--sky', sky.getStyle());
  GFX.sky = sky;
  return p;
}
function updateSun(target) {
  const e = GFX.sunElev, a = GFX.sunAz, d = 150;
  GFX.sun.position.set(target.x + Math.cos(e) * Math.sin(a) * d, target.y + Math.sin(e) * d, target.z + Math.cos(e) * Math.cos(a) * d);
  GFX.sun.target.position.copy(target);
}

/* ---------- particles: dust, weather, skid marks ---------- */
function initFx() {
  const N = 700;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 50 }, fogFar: { value: 200 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; varying float vA; varying float vF; varying vec3 vC; uniform float uScale, fogNear, fogFar;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = aSize*uScale/max(1.0,-mv.z); vA=aAlpha; vC=aColor; vF = smoothstep(fogNear, fogFar, -mv.z); }`,
    fragmentShader: `uniform vec3 fogColor; varying float vA; varying float vF; varying vec3 vC;
      void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d)*4.0; if(r>1.0) discard; float a = (1.0-r)*(1.0-r)*vA; gl_FragColor = vec4(mix(vC,fogColor,vF), a); }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5;
  GFX.scene.add(pts);
  GFX.dust = pts;
  GFX.dustP = { N, life: new Float32Array(N), max: new Float32Array(N), vx: new Float32Array(N), vy: new Float32Array(N), vz: new Float32Array(N), s0: new Float32Array(N), s1: new Float32Array(N), a0: new Float32Array(N), next: 0, grav: new Float32Array(N) };
  // weather
  const RN = 2400;
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3));
  GFX.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc9d3dc, transparent: true, opacity: 0.4, fog: true }));
  GFX.rain.frustumCulled = false; GFX.rain.visible = false; GFX.scene.add(GFX.rain);
  GFX.rainP = { N: RN, x: new Float32Array(RN), y: new Float32Array(RN), z: new Float32Array(RN) };
  const SN = 5000;
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d');
  const grd = cx.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = grd; cx.fillRect(0, 0, 32, 32);
  GFX.snow = new THREE.Points(sg, new THREE.PointsMaterial({ size: 3.2 * Math.min(window.devicePixelRatio || 1, 1.6), sizeAttenuation: false, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, color: 0xf4f1ea, opacity: 0.75, fog: true }));
  GFX.snow.frustumCulled = false; GFX.snow.visible = false; GFX.scene.add(GFX.snow);
  GFX.snowP = { N: SN, x: new Float32Array(SN), y: new Float32Array(SN), z: new Float32Array(SN), ph: new Float32Array(SN) };
  // blob shadow
  const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bx = bc.getContext('2d');
  const bg = bx.createRadialGradient(32, 32, 4, 32, 32, 32); bg.addColorStop(0, 'rgba(0,0,0,0.55)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = bg; bx.fillRect(0, 0, 64, 64);
  GFX.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  GFX.blob.renderOrder = 2; GFX.scene.add(GFX.blob);
  // glow sprites (tail and head lights)
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d');
  const gg = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = gg; gx.fillRect(0, 0, 64, 64);
  GFX.glowTex = new THREE.CanvasTexture(gc);
  // skid marks
  const SK = 1600;
  const kg = new THREE.BufferGeometry();
  kg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SK * 6 * 3), 3));
  kg.setDrawRange(0, 0);
  GFX.skid = new THREE.Mesh(kg, MAT.skid); GFX.skid.frustumCulled = false; GFX.skid.renderOrder = 1; GFX.scene.add(GFX.skid);
  GFX.skidP = { N: SK, next: 0, count: 0, last: [null, null], lift: 0.04 };
}
function emitDust(x, y, z, vx, vy, vz, size0, size1, life, alpha, c, grav = 0) {
  const P_ = GFX.dustP, i = P_.next; P_.next = (i + 1) % P_.N;
  const pos = GFX.dust.geometry.attributes.position.array, ca = GFX.dust.geometry.attributes.aColor.array;
  pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
  P_.vx[i] = vx; P_.vy[i] = vy; P_.vz[i] = vz; P_.life[i] = 0; P_.max[i] = life; P_.s0[i] = size0; P_.s1[i] = size1; P_.a0[i] = alpha; P_.grav[i] = grav;
  ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b;
}
function updateDust(dt) {
  const P_ = GFX.dustP, g = GFX.dust.geometry, pos = g.attributes.position.array, sz = g.attributes.aSize.array, al = g.attributes.aAlpha.array;
  for (let i = 0; i < P_.N; i++) {
    if (P_.life[i] >= P_.max[i]) { al[i] = 0; continue; }
    P_.life[i] += dt; const u = P_.life[i] / P_.max[i];
    P_.vy[i] -= P_.grav[i] * dt;
    const dr = Math.exp(-2.2 * dt); P_.vx[i] *= dr; P_.vz[i] *= dr; P_.vy[i] *= P_.grav[i] ? 1 : dr;
    pos[i * 3] += P_.vx[i] * dt; pos[i * 3 + 1] += P_.vy[i] * dt; pos[i * 3 + 2] += P_.vz[i] * dt;
    sz[i] = lerp(P_.s0[i], P_.s1[i], Math.sqrt(u)); al[i] = P_.a0[i] * (1 - u) * Math.min(1, u * 8);
  }
  g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true; g.attributes.aColor.needsUpdate = true;
  const u = GFX.dust.material.uniforms; u.fogColor.value.copy(GFX.scene.fog.color); u.fogNear.value = GFX.scene.fog.near; u.fogFar.value = GFX.scene.fog.far;
}
function resetFx() {
  GFX.dustP.life.fill(0); GFX.dustP.max.fill(0);
  clearSkid();
}
function clearSkid() { GFX.skidP.count = 0; GFX.skidP.next = 0; GFX.skidP.last = [null, null]; GFX.skid.geometry.setDrawRange(0, 0); }
// a mark from wheel w's last spot to here; Lw: where each wheel's mark ended (the live car's, or a replayed car's own)
function addSkid(w, x, y, z, Lw = GFX.skidP.last) {
  const S = GFX.skidP, last = Lw[w];
  if (!last) { Lw[w] = [x, y, z]; return; }
  const dx = x - last[0], dz = z - last[2], L = Math.hypot(dx, dz);
  if (L < 0.6) return;
  if (L > 4) { Lw[w] = [x, y, z]; return; }
  const pa = GFX.skid.geometry.attributes.position.array, i = S.next * 18;
  const wdt = 0.16, nx = -dz / L * wdt, nz = dx / L * wdt;
  const up = S.lift; // over the ground (applyEnv: a map's own, W.skid)
  const v = [last[0] - nx, last[1] + up, last[2] - nz, last[0] + nx, last[1] + up, last[2] + nz, x + nx, y + up, z + nz, last[0] - nx, last[1] + up, last[2] - nz, x + nx, y + up, z + nz, x - nx, y + up, z - nz];
  for (let k = 0; k < 18; k++) pa[i + k] = v[k];
  S.next = (S.next + 1) % S.N; S.count = Math.min(S.N, S.count + 1);
  GFX.skid.geometry.setDrawRange(0, S.count * 6); GFX.skid.geometry.attributes.position.needsUpdate = true;
  Lw[w] = [x, y, z];
}
function breakSkid() { GFX.skidP.last = [null, null]; }
function setWeatherFx(weather, tod) {
  GFX.rain.visible = weather === 'rain'; GFX.snow.visible = weather === 'snow';
  GFX.weatherInit = false;
  const nf = smoothstep(1.25, 1.85, tod);
  GFX.rain.material.color.copy(mixHex('#c9d3dc', '#6c7890', nf)); GFX.rain.material.opacity = lerp(0.42, 0.3, nf);
  GFX.snow.material.color.copy(mixHex('#a9b6c4', '#8e9cb5', nf));
}
/* The rain and snow live in a box round the camera's target: WX_BOX metres square, from 6 m below it to `tall` above.
   Whatever leaves the box comes back in on the far side, the same distance in (a wrap by the box's size), so the
   drops stay evenly spread however far the target moves in a frame. Before, a drop beyond 48 m was put back exactly
   44 m off on the other side: every drop that left in the same frame got the same x (or z), and where both wrapped,
   the same x and z. After a jump of the camera (a restart, a crash's replay and back, the crane) the whole cloud fell
   into a few vertical pillars and left the rest of the screen bare; the snow, falling 1.7 m/s, kept them for 20 s.
   A drop that falls out of the bottom comes back in at the top, still as far apart from the others, somewhere new. */
const WX_BOX = 90;
function wxWrap(P_, i, c, tall) { // returns true if the drop fell through the bottom (and was put somewhere new)
  const md = (v, n) => ((v % n) + n) % n, lo = c.y - 6;
  P_.x[i] = c.x - WX_BOX / 2 + md(P_.x[i] - c.x + WX_BOX / 2, WX_BOX);
  P_.z[i] = c.z - WX_BOX / 2 + md(P_.z[i] - c.z + WX_BOX / 2, WX_BOX);
  if (P_.y[i] >= lo && P_.y[i] < lo + tall) return false;
  const fell = P_.y[i] < lo;
  P_.y[i] = lo + md(P_.y[i] - lo, tall);
  if (fell) { P_.x[i] = c.x + (Math.random() - 0.5) * WX_BOX; P_.z[i] = c.z + (Math.random() - 0.5) * WX_BOX; }
  return fell;
}
function updateWeather(dt, c) {
  if (GFX.rain.visible) {
    const P_ = GFX.rainP, pa = GFX.rain.geometry.attributes.position.array;
    for (let i = 0; i < P_.N; i++) {
      if (!GFX.weatherInit) { P_.x[i] = c.x + (Math.random() - 0.5) * WX_BOX; P_.z[i] = c.z + (Math.random() - 0.5) * WX_BOX; P_.y[i] = c.y - 6 + Math.random() * 44; }
      P_.y[i] -= 26 * dt; P_.x[i] += 2.2 * dt;
      wxWrap(P_, i, c, 44);
      const k = i * 6; pa[k] = P_.x[i]; pa[k + 1] = P_.y[i]; pa[k + 2] = P_.z[i]; pa[k + 3] = P_.x[i] - 0.08; pa[k + 4] = P_.y[i] + 0.95; pa[k + 5] = P_.z[i];
    }
    GFX.rain.geometry.attributes.position.needsUpdate = true; GFX.weatherInit = true;
  }
  if (GFX.snow.visible) {
    const P_ = GFX.snowP, pa = GFX.snow.geometry.attributes.position.array, t = performance.now() / 1000;
    for (let i = 0; i < P_.N; i++) {
      if (!GFX.weatherInit) { P_.x[i] = c.x + (Math.random() - 0.5) * WX_BOX; P_.z[i] = c.z + (Math.random() - 0.5) * WX_BOX; P_.y[i] = c.y - 6 + Math.random() * 40; P_.ph[i] = Math.random() * 10; }
      P_.y[i] -= 1.7 * dt; P_.x[i] += (Math.sin(t * 0.9 + P_.ph[i]) * 0.7 + 0.6) * dt; P_.z[i] += Math.cos(t * 0.7 + P_.ph[i]) * 0.5 * dt;
      if (wxWrap(P_, i, c, 40)) P_.ph[i] = Math.random() * 10;
      pa[i * 3] = P_.x[i]; pa[i * 3 + 1] = P_.y[i]; pa[i * 3 + 2] = P_.z[i];
    }
    GFX.snow.geometry.attributes.position.needsUpdate = true; GFX.weatherInit = true;
  }
}
