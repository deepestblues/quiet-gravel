/* ============================================================
   The drone (FREECAM): a free camera for refining the maps, on the test site and a local server only (FREECAM.ok),
   never on the live site. F in a stage (not on the highway, where F flashes the headlights) freezes the game as photo
   mode does and flies a camera anywhere: drag to look, W A S D (or the arrows) to fly level, E or Space up, Q or Z
   down, Shift four times faster, Alt a quarter, the wheel sets the speed. The readout gives the camera's map
   coordinates (x east, z south, y up: a drawn map's control points are [x, z, y]), the ground under it and the
   nearest road: metres along it (what gen.at counts in), how far off it and to which side, its height. C copies
   them, B puts the drone back over the car, H hides the readout, F or Esc goes back to the game.
   It is photo mode underneath (state 'photo', G.photo.free), so the game, music, the tutorial and online presence
   treat it as they treat photo mode. Hooks in g_game: the keys (key, keyup), the camera (cam, from updatePhotoCam),
   the photo pointer's drag (look) and wheel (wheel); enterPhoto takes the readout's class off.
   ============================================================ */
const FREECAM = {
  FOV: 55, // degrees: wider than the game's 30, to see round a map
  speed: 20, keys: {}, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0.4, txt: '', tT: 0,
  ok() { return document.documentElement.classList.contains('staging') || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); },
  on() { return G.state === 'photo' && !!G.photo && !!G.photo.free; },
  ui() { return $('photoUi'); },
  enter() {
    if (!G.st || !G.car) return false;
    enterPhoto(); if (G.state !== 'photo' || !G.photo) return false;
    G.photo.free = true; GFX.post.strength = 0; GFX.post.width = 0.5; // sharp all over: it is for looking at the map
    this.keys = {}; this.vel.set(0, 0, 0);
    const cam = GFX.cam, d = new THREE.Vector3(); cam.getWorldDirection(d);
    if (cam.position.distanceTo(new THREE.Vector3(G.car.x, G.car.y, G.car.z)) > 300) this.over(); // the title's world map: start over the car
    else { this.pos.copy(cam.position); this.yaw = Math.atan2(d.x, d.z); this.pitch = Math.asin(clamp(-d.y, -1, 1)); }
    const u = this.ui(); u.classList.add('free'); u.classList.remove('bare'); this.txt = ''; this.tT = 0;
    return true;
  },
  exit() { this.keys = {}; this.ui().classList.remove('free'); exitPhoto(); },
  // behind and above the car, looking down at it
  over() { const c = G.car, y = G.camYaw || c.yaw || 0; this.yaw = y; this.pitch = 0.6; this.pos.set(c.x - Math.sin(y) * 22, c.y + 16, c.z - Math.cos(y) * 22); this.vel.set(0, 0, 0); },
  key(e) {
    if (this.on()) {
      this.keys[e.code] = true;
      if (!e.repeat && !e.ctrlKey && !e.metaKey) {
        if (e.code === 'KeyF' || e.code === 'Escape') this.exit();
        else if (e.code === 'KeyC') this.copy();
        else if (e.code === 'KeyB') this.over();
        else if (e.code === 'KeyH') $('fcam').classList.toggle('bare');
      }
      if (!e.ctrlKey && !e.metaKey) e.preventDefault(); // Space would scroll, Alt would open menus
      return true;
    }
    if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !this.ok() || TRAFFIC.active()) return false;
    return this.enter();
  },
  keyup(e) { this.keys[e.code] = false; },
  look(dx, dy) { this.yaw -= dx * 0.004; this.pitch = clamp(this.pitch + dy * 0.004, -1.5, 1.5); },
  wheel(dy) { this.speed = clamp(this.speed * Math.exp(-dy * 0.0015), 2, 400); this.tT = 0; },
  cam(dt) {
    const k = this.keys, st = G.st, cam = GFX.cam, p = this.pos;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); // forward, level; right is (-fz, fx)
    const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const u = (k.KeyE || k.Space ? 1 : 0) - (k.KeyQ || k.KeyZ ? 1 : 0), n = Math.hypot(f, r) || 1;
    const sp = this.speed * (k.ShiftLeft || k.ShiftRight ? 4 : 1) * (k.AltLeft || k.AltRight ? 0.25 : 1);
    this.vel.x = damp(this.vel.x, (fx * f - fz * r) / n * sp, 8, dt);
    this.vel.z = damp(this.vel.z, (fz * f + fx * r) / n * sp, 8, dt);
    this.vel.y = damp(this.vel.y, u * sp * 0.7, 8, dt);
    p.addScaledVector(this.vel, dt);
    const g = st.terrainAt ? st.terrainAt(p.x, p.z) : -1e9;
    if (p.y < g + 0.4) { p.y = g + 0.4; if (this.vel.y < 0) this.vel.y = 0; }
    const cp = Math.cos(this.pitch), dx = fx * cp, dy = -Math.sin(this.pitch), dz = fz * cp;
    cam.position.copy(p); cam.fov = this.FOV; cam.updateProjectionMatrix(); cam.lookAt(p.x + dx, p.y + dy, p.z + dz);
    const far = clamp((p.y - g) * 1.5, 20, 700); // the fog: further out the higher you fly
    G.photo.target.set(p.x + dx * far, p.y + dy * far, p.z + dz * far);
    this.tT -= dt; if (this.tT <= 0) { this.tT = 0.12; this.readout(g); }
  },
  // shadows where the drone looks: the sun's shadow box (e_render: 80 m either side of the car's camera target) is moved to
  // where the view meets the ground and widened with the drone's height, so the map has its shadows from up there too;
  // put back as it was once the drone is gone. Called every frame by the game loop in place of G.camT.
  SH: 80, sh: 80, at: new THREE.Vector3(),
  sunAt() {
    const sc = GFX.sun && GFX.sun.shadow.camera;
    let R = this.SH;
    if (this.on() && G.st) {
      const p = this.pos, g = G.st.terrainAt ? G.st.terrainAt(p.x, p.z) : 0, h = Math.max(p.y - g, 1);
      const cp = Math.cos(this.pitch), dy = Math.sin(this.pitch), d = Math.min(dy > 0.05 ? h / dy : 400, 400) * cp;
      this.at.set(p.x + Math.sin(this.yaw) * d, g, p.z + Math.cos(this.yaw) * d);
      R = clamp(Math.max(h, d) * 1.1, this.SH, 320);
    }
    if (sc && Math.abs(R - this.sh) > 1) { this.sh = R; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1 - 2 * (R - this.SH); sc.far = 320 + 2 * (R - this.SH); sc.updateProjectionMatrix(); } // the sun stays 150 m out: an orthographic box may start behind it
    return R > this.SH ? this.at : G.camT;
  },
  where(g) {
    const p = this.pos, st = G.st, o = st.project ? st.project(p.x, p.z) : null;
    return { x: p.x, z: p.z, y: p.y, g, road: o && o.dist < 400 ? { s: o.s, off: o.dist, side: o.lat > 0 ? 'left' : 'right', y: o.y } : null };
  },
  readout(g) {
    const w = this.where(g), f1 = (v) => v.toFixed(1), rd = w.road;
    const t = `<b>Drone</b> · ${Math.round(this.speed)} m/s<br>x ${f1(w.x)} · z ${f1(w.z)} · y ${f1(w.y)}<br>ground ${f1(w.g)} (${f1(w.y - w.g)} below)<br>`
      + (rd ? `road ${Math.round(rd.s)} m · ${f1(rd.off)} m ${rd.side} · y ${f1(rd.y)}` : 'no road near')
      + `<span class="fkeys">Drag to look · W A S D fly · E / Q up and down · Shift fast · Alt slow · wheel speed<br>C copy · B back to the car · H hide · F or Esc exit</span>`;
    if (t !== this.txt) { this.txt = t; $('fcam').innerHTML = t; }
  },
  copy() {
    const w = this.where(G.st.terrainAt ? G.st.terrainAt(this.pos.x, this.pos.z) : 0), f1 = (v) => +v.toFixed(1);
    const t = `[${f1(w.x)}, ${f1(w.z)}, ${f1(w.y)}]` + (w.road ? ` // road s ${Math.round(w.road.s)} m, ${f1(w.road.off)} m ${w.road.side}` : '');
    const done = () => popupPhoto('Copied ' + t);
    try { navigator.clipboard.writeText(t).then(done, () => popupPhoto(t)); } catch (err) { popupPhoto(t); }
  },
};
window.addEventListener('blur', () => { FREECAM.keys = {}; });
