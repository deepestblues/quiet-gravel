// Paste into the game page (browser console) to test a jump or canyon on the loaded stage.
// trial(i0, speed m/s) drives a test car down the road at that speed and reports landings ("impact@metres past the lip")
// and whether it fell into a canyon. Crash threshold for a landing is an impact of 9.5.
window.trial = function (i0, v, back = 40, detail = false) {
  const st = G.st, c = new Car(), idx = i0 - back;
  c.reset(st.X[idx], st.heightAt(st.X[idx], st.Z[idx], idx), st.Z[idx], st.H[idx]); c.hint = idx; c.lastGy = c.y;
  c.vx = Math.sin(c.yaw) * v; c.vz = Math.cos(c.yaw) * v;
  const lands = [], tr = []; let maxAir = 0, fell = false, lip = null;
  const ev = { shift() { }, impact() { }, knock() { }, land(imp, air) { if (air > 0.15) lands.push(imp.toFixed(1) + '@' + (c.prog ? (c.prog.s - i0 * DS).toFixed(0) : '?') + 'm'); } };
  for (let k = 0; k < 120 * 8; k++) {
    const sp = c.speed(), i = c.prog ? c.prog.i : idx;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx, [tx, tz] = st.posAt(i + (5 + sp * 0.45) / DS, 1, 0);
    const dx = tx - c.x, dz = tz - c.z, fw = dx * fx + dz * fz, rt = dx * rx + dz * rz;
    c.step(DT, { steerAbs: clamp(Math.atan2(-rt, fw) * 2.2, -1, 1), up: sp < v, thrAbs: 1 }, st, G.W, { weather: 'clear' }, ev);
    if (c.prog && lip == null && c.prog.i >= i0) lip = c.vy.toFixed(1);
    if (detail && k % 8 === 0 && c.prog && c.prog.i > i0 - 4 && c.prog.i < i0 + 40) tr.push(`${(c.prog.s - i0 * DS).toFixed(0)}: ${(c.y - c.prog.y).toFixed(2)} vy ${c.vy.toFixed(1)} g${c.grounded ? 1 : 0}`);
    if (c.prog && st.gaps.some(g => c.prog.i >= g.a && c.prog.i < g.b) && c.y < c.prog.y - 3.5) { fell = true; break; }
    maxAir = Math.max(maxAir, c.airT);
    if (c.prog && c.prog.i > i0 + 80) break;
  }
  const s = `${Math.round(v * 3.6)} km/h: vy at lip ${lip}, ${fell ? 'FELL' : 'land ' + lands.join(' ')}, air ${maxAir.toFixed(2)} s`;
  return detail ? { s, tr } : s;
};
