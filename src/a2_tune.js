/* ============================================================
   Tuning: every adjustable number in one table, live values in TUNE.v.
   The game reads TUNE.v.<id> where it used to have a literal; the default of each entry
   is the value the game shipped with, so "Reset all" brings back version 29's feel.
   Fields: id, tab, group, label, unit, min, max, step, def, and optionally
     disp (multiply for display, e.g. rad -> deg), dp (decimals shown), kind 'toggle' | 'choice' (opts),
     free (times count whatever it is set to, see TUNE_STRICT), apply(v) (run when the value changes, for things that are not read every frame), note.
   ============================================================ */
const RAD = 180 / Math.PI;
const TUNE_TABS = [
  { key: 'account', name: 'Account' }, { key: 'game', name: 'Game' }, { key: 'audio', name: 'Audio' }, { key: 'graphics', name: 'Graphics' },
  { key: 'controls', name: 'Controls' }, { key: 'camera', name: 'Camera' }, { key: 'car', name: 'Car' }, { key: 'physics', name: 'Physics' },
  { key: 'presets', name: 'Presets' },
];
const TUNE_DEFS = [
  // ---------- game: stage set pieces ----------
  { id: 'trainLead', tab: 'game', group: 'Set pieces', label: 'Train after gold pace', unit: 's', min: -3, max: 8, step: 0.1, def: 0, dp: 1, note: 'Coastal Tarmac: seconds after an even gold-medal pace that the train reaches the crossing' },
  { id: 'respawnClear', tab: 'game', group: 'Set pieces', label: 'Respawn clear of movers', unit: 's', min: 0, max: 8, step: 0.1, def: 3, dp: 1, note: 'back on the road after a crash or the crane: a spot no tram or other mover reaches for this long, standing still' },
  { id: 'respawnSafe', tab: 'game', group: 'Set pieces', label: 'Respawn protection', unit: 's', min: 0, max: 6, step: 0.1, def: 2, dp: 1, note: 'this long after a respawn, trams, jets and other movers can’t touch the car (it blinks)' },
  // ---------- physics: global forces and multipliers on every car's stats ----------
  { id: 'gravity', tab: 'physics', group: 'Forces', label: 'Gravity', unit: 'm/s²', min: 3, max: 20, step: 0.01, def: 9.81, dp: 2 },
  { id: 'massMul', tab: 'physics', group: 'Forces', label: 'Mass', unit: '×', min: 0.5, max: 2, step: 0.01, def: 1, dp: 2, note: 'multiplies each car’s mass and yaw inertia' },
  { id: 'engineMul', tab: 'physics', group: 'Forces', label: 'Engine force', unit: '×', min: 0.3, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'brakeMul', tab: 'physics', group: 'Forces', label: 'Brake force', unit: '×', min: 0.3, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'gripMul', tab: 'physics', group: 'Forces', label: 'Grip / friction', unit: '×', min: 0.4, max: 2.5, step: 0.01, def: 1, dp: 2, note: 'all surfaces' },
  { id: 'looseMul', tab: 'physics', group: 'Forces', label: 'Loose-surface grip', unit: '×', min: 0.4, max: 2, step: 0.01, def: 1, dp: 2, note: 'gravel, snow, mud, off-road' },
  { id: 'drag', tab: 'physics', group: 'Forces', label: 'Aero drag', unit: 'N/(m/s)²', min: 0, max: 3, step: 0.01, def: 0.92, dp: 2 },
  { id: 'downforce', tab: 'physics', group: 'Forces', label: 'Downforce', unit: 'N/(m/s)²', min: 0, max: 12, step: 0.1, def: 0, dp: 1, note: 'extra tyre load at speed, added to the car’s own aero' },
  { id: 'rollMul', tab: 'physics', group: 'Forces', label: 'Rolling resistance', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'yawDamp', tab: 'physics', group: 'Forces', label: 'Yaw damping', unit: 'N·m·s', min: 0, max: 3000, step: 10, def: 760, dp: 0 },
  { id: 'suspK', tab: 'physics', group: 'Suspension', label: 'Spring stiffness', unit: '1/s²', min: 60, max: 900, step: 5, def: 260, dp: 0, note: 'body bounce and landings' },
  { id: 'suspC', tab: 'physics', group: 'Suspension', label: 'Damping', unit: '1/s', min: 2, max: 60, step: 0.5, def: 16, dp: 1 },
  { id: 'rollVis', tab: 'physics', group: 'Suspension', label: 'Body roll', unit: '×', min: 0, max: 3, step: 0.05, def: 1, dp: 2 },
  { id: 'pitchVis', tab: 'physics', group: 'Suspension', label: 'Body pitch', unit: '×', min: 0, max: 3, step: 0.05, def: 1, dp: 2 },
  { id: 'droop', tab: 'physics', group: 'Suspension', label: 'Droop pull-down', unit: '× g', min: 0, max: 4, step: 0.05, def: 1.6, dp: 2, note: 'keeps tyres on the ground over small ridges' },
  { id: 'crashImpact', tab: 'physics', group: 'Suspension', label: 'Landing crash at', unit: 'm/s', min: 5, max: 30, step: 0.1, def: 9.5, dp: 1 },
  { id: 'wallCrash', tab: 'physics', group: 'Suspension', label: 'Wall crash at', unit: 'm/s', min: 6, max: 40, step: 0.5, def: 15, dp: 1 },
  { id: 'bounce', tab: 'physics', group: 'Suspension', label: 'Collision bounce', unit: '', min: 0, max: 0.9, step: 0.01, def: 0.25, dp: 2 },
  { id: 'wallMu', tab: 'physics', group: 'Suspension', label: 'Wall friction', unit: '', min: 0, max: 1.5, step: 0.05, def: 0.3, dp: 2 }, // speed lost along a wall: at most this times the hit into it
  { id: 'steerMax', tab: 'physics', group: 'Steering', label: 'Max steer angle', unit: '°', min: 0.15, max: 1.0, step: 0.005, def: 0.6, disp: RAD, dp: 0, note: 'at walking pace' },
  { id: 'steerMaxHi', tab: 'physics', group: 'Steering', label: 'Steer angle at speed', unit: '°', min: 0.03, max: 0.5, step: 0.005, def: 0.12, disp: RAD, dp: 1 },
  { id: 'steerFadeV', tab: 'physics', group: 'Steering', label: 'Steer narrows until', unit: 'km/h', min: 5, max: 80, step: 0.5, def: 30, disp: 3.6, dp: 0 },
  { id: 'steerSlide', tab: 'physics', group: 'Steering', label: 'Extra lock when sliding', unit: '°', min: 0, max: 0.6, step: 0.005, def: 0.22, disp: RAD, dp: 0 },
  { id: 'assist', tab: 'physics', group: 'Steering', label: 'Countersteer assist', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.55, dp: 2 },
  { id: 'stability', tab: 'physics', group: 'Steering', label: 'Straight-line stability', unit: '', min: 0, max: 0.3, step: 0.005, def: 0.05, dp: 3 },
  { id: 'spinGuard', tab: 'physics', group: 'Steering', label: 'Spin-out guard', unit: 'N·m/rad', min: 0, max: 30000, step: 100, def: 9000, dp: 0 },
  { id: 'driftUp', tab: 'physics', group: 'Drift', label: 'Angle opens', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2, note: 'steering into the slide' },
  { id: 'driftDown', tab: 'physics', group: 'Drift', label: 'Angle closes', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2, note: 'countersteer' },
  { id: 'driftHb', tab: 'physics', group: 'Drift', label: 'Handbrake kick', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'driftPull', tab: 'physics', group: 'Drift', label: 'Drift cornering pull', unit: '×', min: 0.3, max: 2.5, step: 0.01, def: 1, dp: 2 },
  { id: 'driftMax', tab: 'physics', group: 'Drift', label: 'Max drift angle', unit: '×', min: 0.3, max: 1.6, step: 0.01, def: 1, dp: 2 },
  { id: 'driftEntry', tab: 'physics', group: 'Drift', label: 'Drift starts above', unit: 'km/h', min: 0, max: 30, step: 0.5, def: 9, disp: 3.6, dp: 0 },
  { id: 'driftScrub', tab: 'physics', group: 'Drift', label: 'Speed lost in drifts', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'carryMul', tab: 'physics', group: 'Drift', label: 'Momentum follows nose', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },

  // ---------- car: drivetrain, gearbox, tyres (global, on top of each car's stats) ----------
  { id: 'upRpm', tab: 'car', group: 'Gearbox', label: 'Upshift at', unit: 'rpm', min: 4000, max: 7800, step: 50, def: 7250, dp: 0 },
  { id: 'downRpm', tab: 'car', group: 'Gearbox', label: 'Downshift at', unit: 'rpm', min: 1500, max: 6000, step: 50, def: 3500, dp: 0 },
  { id: 'redline', tab: 'car', group: 'Gearbox', label: 'Redline', unit: 'rpm', min: 5500, max: 9500, step: 50, def: 7800, dp: 0 },
  { id: 'finalMul', tab: 'car', group: 'Gearbox', label: 'Final drive', unit: '×', min: 0.6, max: 1.6, step: 0.01, def: 1, dp: 2, note: 'lower = taller gears, higher top speed' },
  { id: 'shiftT', tab: 'car', group: 'Gearbox', label: 'Shift time', unit: 's', min: 0.02, max: 0.5, step: 0.01, def: 0.16, dp: 2 },
  { id: 'frontDrive', tab: 'car', group: 'Drivetrain', label: 'Front torque share', unit: '×', min: 0, max: 2.4, step: 0.01, def: 1, dp: 2, note: 'times the car’s own split (0 = rear drive)' },
  { id: 'centreDiff', tab: 'car', group: 'Drivetrain', label: 'Centre diff transfer', unit: '', min: 0, max: 1, step: 0.01, def: 0.7, dp: 2, note: 'torque sent forward when the rear spins' },
  { id: 'brakeBias', tab: 'car', group: 'Drivetrain', label: 'Brake bias front', unit: '%', min: 0.3, max: 0.95, step: 0.01, def: 0.72, disp: 100, dp: 0 },
  { id: 'hbGrip', tab: 'car', group: 'Drivetrain', label: 'Rear grip on handbrake', unit: '%', min: 0, max: 1, step: 0.01, def: 0.6, disp: 100, dp: 0 },
  { id: 'muTarmac', tab: 'car', group: 'Tyres', label: 'Tarmac grip', unit: 'μ', min: 0.5, max: 2.5, step: 0.01, def: 1.30, dp: 2, apply: v => { SURF.tarmac.mu = v; } },
  { id: 'muGravel', tab: 'car', group: 'Tyres', label: 'Gravel grip', unit: 'μ', min: 0.4, max: 2, step: 0.01, def: 1.04, dp: 2, apply: v => { SURF.gravel.mu = v; } },
  { id: 'muSnow', tab: 'car', group: 'Tyres', label: 'Snow grip', unit: 'μ', min: 0.3, max: 1.6, step: 0.01, def: 0.76, dp: 2, apply: v => { SURF.snow.mu = v; } },
  { id: 'muMud', tab: 'car', group: 'Tyres', label: 'Mud grip', unit: 'μ', min: 0.3, max: 1.6, step: 0.01, def: 0.84, dp: 2, apply: v => { SURF.mud.mu = v; } },
  { id: 'muIce', tab: 'car', group: 'Tyres', label: 'Ice grip', unit: 'μ', min: 0.15, max: 1.2, step: 0.01, def: 0.45, dp: 2, apply: v => { SURF.ice.mu = v; } },
  { id: 'offMul', tab: 'car', group: 'Tyres', label: 'Off-road grip', unit: '×', min: 0.3, max: 2, step: 0.01, def: 1, dp: 2 },
  { id: 'wetMul', tab: 'car', group: 'Tyres', label: 'Rain / snow grip loss', unit: '×', min: 0, max: 2, step: 0.01, def: 1, dp: 2, note: '0 = weather has no effect' },
  { id: 'tyreB', tab: 'car', group: 'Tyres', label: 'Tyre stiffness', unit: '×', min: 0.4, max: 2, step: 0.01, def: 1, dp: 2, note: 'how quickly grip builds with slip' },

  // ---------- camera ----------
  { id: 'fov', tab: 'camera', group: 'View', label: 'Field of view', unit: '°', min: 10, max: 75, step: 0.5, def: 27, dp: 1 },
  { id: 'camDist', tab: 'camera', group: 'View', label: 'Follow distance', unit: 'm', min: 10, max: 200, step: 1, def: 80, dp: 0 },
  { id: 'camZoom', tab: 'camera', group: 'View', label: 'Pull back with speed', unit: 'm per m/s', min: 0, max: 2, step: 0.01, def: 0.5, dp: 2 },
  { id: 'camPitch', tab: 'camera', group: 'View', label: 'Height angle', unit: '°', min: 0.12, max: 1.45, step: 0.005, def: 0.84, disp: RAD, dp: 0, note: 'how far above the car the camera sits' },
  { id: 'camLift', tab: 'camera', group: 'View', label: 'Look-at height', unit: 'm', min: -3, max: 6, step: 0.1, def: 0, dp: 1 },
  { id: 'camLead', tab: 'camera', group: 'Follow', label: 'Look ahead', unit: 's', min: 0, max: 2, step: 0.01, def: 0.68, dp: 2 },
  { id: 'camLeadMax', tab: 'camera', group: 'Follow', label: 'Look ahead limit', unit: 'm', min: 0, max: 50, step: 0.5, def: 19, dp: 1 },
  { id: 'camSmooth', tab: 'camera', group: 'Follow', label: 'Position smoothing', unit: '1/s', min: 0.5, max: 30, step: 0.1, def: 5, dp: 1, note: 'higher = tighter' },
  { id: 'camSmoothY', tab: 'camera', group: 'Follow', label: 'Height smoothing', unit: '1/s', min: 0.5, max: 30, step: 0.1, def: 3, dp: 1 },
  { id: 'camYawSmooth', tab: 'camera', group: 'Follow', label: 'Turn smoothing', unit: '1/s', min: 0.1, max: 10, step: 0.05, def: 0.85, dp: 2 },
  { id: 'camDistSmooth', tab: 'camera', group: 'Follow', label: 'Zoom smoothing', unit: '1/s', min: 0.1, max: 10, step: 0.05, def: 1.5, dp: 2 },
  { id: 'shakeMul', tab: 'camera', free: true, group: 'Follow', label: 'Shake', unit: '×', min: 0, max: 3, step: 0.05, def: 1, dp: 2 },

  // ---------- audio ----------
  { id: 'volMaster', tab: 'audio', group: 'Mix', label: 'Master', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.9, dp: 2, apply: () => AU.applyMix && AU.applyMix() },
  { id: 'volEngine', tab: 'audio', group: 'Mix', label: 'Engine', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'volSfx', tab: 'audio', group: 'Mix', label: 'Effects', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.8, dp: 2, apply: () => AU.applyMix && AU.applyMix() },
  { id: 'volSurface', tab: 'audio', group: 'Mix', label: 'Tyres and gravel', unit: '×', min: 0, max: 3, step: 0.01, def: 1, dp: 2 },
  { id: 'volAmb', tab: 'audio', group: 'Mix', label: 'Ambience', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.5, dp: 2, apply: () => AU.applyMix && AU.applyMix() },
  { id: 'medalThud', tab: 'audio', group: 'Mix', label: 'Medal thump', unit: '×', min: 0, max: 1.5, step: 0.01, def: 1, dp: 2, note: 'the intro\u2019s thud as each medal lands on the results screen' },
  { id: 'volCrowd', tab: 'audio', group: 'Mix', label: 'Crowd cheering', unit: '×', min: 0, max: 3, step: 0.01, def: 1.4, dp: 2 },
  { id: 'volMusic', tab: 'audio', group: 'Mix', label: 'Music', unit: '', min: 0, max: 1, step: 0.01, def: 0.28, dp: 2, apply: () => AU.applyMix && AU.applyMix() },
  { id: 'volVoice', tab: 'audio', group: 'Mix', label: 'Co-driver', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.55, dp: 2, apply: () => AU.applyMix && AU.applyMix() },

  // ---------- graphics ----------
  { id: 'showFps', tab: 'graphics', group: 'Display', label: 'FPS counter', kind: 'toggle', def: false, apply: v => { const e = document.getElementById('fps'); if (e) e.hidden = !v; } },
  { id: 'pixelRatio', tab: 'graphics', group: 'Display', label: 'Resolution limit', unit: '× px', min: 0.5, max: 2, step: 0.05, def: 1.6, dp: 2, note: 'lower = faster', apply: () => GFX.r && resizeRenderer() },
  { id: 'autoRes', tab: 'graphics', group: 'Display', label: 'Auto resolution', kind: 'toggle', def: true, note: 'drops resolution below 50 fps, back up when 60 holds' },
  { id: 'msaa', tab: 'graphics', group: 'Display', label: 'Anti-aliasing', kind: 'toggle', def: true, note: 'applies on reload' },
  { id: 'shadows', tab: 'graphics', group: 'Display', label: 'Shadows', kind: 'toggle', def: true, apply: v => GFX.r && setShadows(v) },
  { id: 'shadowRes', tab: 'graphics', group: 'Display', label: 'Shadow detail', kind: 'choice', opts: [[1024, 'Low'], [2048, 'Medium'], [4096, 'High']], def: 2048, apply: v => GFX.sun && setShadowRes(v) },
  { id: 'tiltShift', tab: 'graphics', group: 'Look', label: 'Tilt-shift blur', unit: '×', min: 0, max: 2, step: 0.01, def: 1, dp: 2 },
  { id: 'saturation', tab: 'graphics', group: 'Look', label: 'Saturation', unit: '', min: 0, max: 1.6, step: 0.01, def: 0.92, dp: 2, apply: v => { if (GFX.grade) GFX.grade.sat = v; } },
  { id: 'contrast', tab: 'graphics', group: 'Look', label: 'Contrast', unit: '', min: 0.6, max: 1.5, step: 0.01, def: 1.02, dp: 2, apply: v => { if (GFX.grade) GFX.grade.con = v; } },
  { id: 'vignette', tab: 'graphics', group: 'Look', label: 'Vignette', unit: '', min: 0, max: 1, step: 0.01, def: 0.32, dp: 2, apply: v => { if (GFX.grade) GFX.grade.vig = v; } },
  { id: 'grain', tab: 'graphics', group: 'Look', label: 'Film grain', unit: '', min: 0, max: 0.12, step: 0.001, def: 0.025, dp: 3, apply: v => { if (GFX.grade) GFX.grade.grain = v; } },
  { id: 'fogMul', tab: 'graphics', group: 'Look', label: 'View distance', unit: '×', min: 0.5, max: 2.5, step: 0.01, def: 1, dp: 2 },
  { id: 'dustMul', tab: 'graphics', group: 'Look', label: 'Dust and spray', unit: '×', min: 0, max: 2, step: 0.01, def: 1, dp: 2 },
  { id: 'groupB', tab: 'graphics', group: 'Crowd', label: 'Group B crowds', kind: 'toggle', def: true, note: 'on the campaign\u2019s rally stages, crowds pack the road and part just in front of the car; rebuilds the stage', rebuild: true },
  { id: 'gbMpMul', tab: 'graphics', group: 'Crowd', label: 'Group B online', unit: '×', min: 0, max: 1, step: 0.05, def: 0.3, dp: 2, note: 'how thick the Group B crowds are in the Multiplayer tab and online races (the campaign has them in full); rebuilds the stage', rebuild: true },
  { id: 'gbGap', tab: 'graphics', group: 'Crowd', label: 'Group B gap', unit: 'm', min: 1.6, max: 4, step: 0.1, def: 2.4, dp: 1, note: 'how far from a car\u2019s line people step (its middle to theirs)' },
  { id: 'gbReact', tab: 'graphics', group: 'Crowd', label: 'Group B nerve', unit: 's', min: 0.3, max: 2, step: 0.05, def: 0.6, dp: 2, note: 'how long before a car arrives people start to step aside' },
  { id: 'crowdMul', tab: 'graphics', group: 'Crowd', label: 'Spectator density', unit: '×', min: 0, max: 3, step: 0.05, def: 1, dp: 2, note: 'rebuilds the stage when you let go', rebuild: true },
  { id: 'knockMinV', tab: 'graphics', group: 'Crowd', label: 'Knock-down speed', unit: 'km/h', min: 0.5, max: 60, step: 0.5, def: 2, dp: 1, note: 'a car touching someone faster than this knocks them over (visual only)' },
  { id: 'knockLaunch', tab: 'graphics', group: 'Crowd', label: 'Throw forward', unit: '×', min: 0.1, max: 1, step: 0.01, def: 0.35, dp: 2, note: 'they leave the car at its speed times this' },
  { id: 'knockLift', tab: 'graphics', group: 'Crowd', label: 'Throw upward', unit: '×', min: 0, max: 0.8, step: 0.01, def: 0.28, dp: 2, note: 'upward speed: the car’s speed times this (plus a little), so faster hits fly higher' },
  { id: 'knockGrav', tab: 'graphics', group: 'Crowd', label: 'Their gravity', unit: 'm/s²', min: 2, max: 30, step: 0.1, def: 9.81, dp: 2 },
  { id: 'knockDrag', tab: 'graphics', group: 'Crowd', label: 'Air drag', unit: '/s', min: 0, max: 1, step: 0.01, def: 0.12, dp: 2, note: 'slows a flight so the fastest hits don’t go absurdly far' },
  { id: 'knockSpin', tab: 'graphics', group: 'Crowd', label: 'Somersaults', unit: '', min: 0, max: 0.5, step: 0.01, def: 0.12, dp: 2, note: 'tumbling rate per m/s of the car; they still always land on their back' },
  { id: 'knockSlide', tab: 'graphics', group: 'Crowd', label: 'Slide on landing', unit: '×', min: 0, max: 1, step: 0.01, def: 0.35, dp: 2, note: 'share of their speed kept when they hit the ground, to bounce and slide on' },
  { id: 'knockAgain', tab: 'graphics', group: 'Crowd', label: 'Throw again from', unit: 'km/h', min: 5, max: 100, step: 1, def: 25, dp: 0, note: 'someone lying down is pushed along; a car this fast sends them flying again' },
  { id: 'knockMax', tab: 'graphics', group: 'Crowd', label: 'Longest throw', unit: 'm', min: 2, max: 60, step: 0.5, def: 30, dp: 1 },

  // ---------- controls ----------
  { id: 'steerRate', tab: 'controls', group: 'Keyboard steering', label: 'Steer speed', unit: '1/s', min: 1, max: 15, step: 0.1, def: 4.5, dp: 1, note: 'at low speed' },
  { id: 'steerRateHi', tab: 'controls', group: 'Keyboard steering', label: 'Steer speed at 110 km/h', unit: '1/s', min: 0.5, max: 12, step: 0.1, def: 2.2, dp: 1 },
  { id: 'steerReturn', tab: 'controls', group: 'Keyboard steering', label: 'Return to centre', unit: '1/s', min: 1, max: 20, step: 0.1, def: 4.2, dp: 1 },
  { id: 'steerFlip', tab: 'controls', group: 'Keyboard steering', label: 'Left to right flick', unit: '1/s', min: 2, max: 30, step: 0.5, def: 9, dp: 1 },
  { id: 'steerHiLock', tab: 'controls', group: 'Keyboard steering', label: 'Full lock at speed', unit: '%', min: 0.3, max: 1, step: 0.01, def: 0.78, disp: 100, dp: 0 },
  { id: 'brakeRamp', tab: 'controls', group: 'Keyboard steering', label: 'Brake ramp', unit: '1/s', min: 1, max: 30, step: 0.5, def: 4, dp: 1, note: 'how fast a key press reaches full braking' },
  { id: 'touchSteer', tab: 'controls', free: true, group: 'Gamepad and touch', label: 'Touch steering', kind: 'choice', opts: [['arrows', 'Arrows'], ['stick', 'Joystick']], def: 'arrows', note: 'arrows steer like the keyboard: hold one, slide your thumb to the other to switch', apply: () => TOUCH.mode() },
  { id: 'padDead', tab: 'controls', free: true, group: 'Gamepad and touch', label: 'Stick dead zone', unit: '', min: 0, max: 0.4, step: 0.01, def: 0.12, dp: 2 },
  { id: 'padSmooth', tab: 'controls', group: 'Gamepad and touch', label: 'Analogue steer smoothing', unit: '1/s', min: 2, max: 40, step: 0.5, def: 14, dp: 1 },
  { id: 'touchSlide', tab: 'controls', free: true, group: 'Gamepad and touch', label: 'Slide between Gas and Handbrake', kind: 'toggle', def: true, note: 'a thumb keeps Gas (or Handbrake) while it slides onto the other, so one thumb holds both; sliding onto Brake lets go of the gas' },
  { id: 'touchCurve', tab: 'controls', group: 'Gamepad and touch', label: 'Touch steer curve', unit: '', min: 1, max: 2.5, step: 0.01, def: 1.35, dp: 2, note: 'higher = finer near centre' },
  { id: 'touchHbPull', tab: 'controls', free: true, group: 'Gamepad and touch', label: 'Handbrake pull', unit: 'px', min: 20, max: 90, step: 1, def: 40, dp: 0, note: 'how far down the joystick thumb pulls the handbrake' },
];
const TUNE_BY_ID = Object.fromEntries(TUNE_DEFS.map(d => [d.id, d]));
/* Graphics by device: laptops, desktops and tablets (an iPad) start on the highest, phones on medium (a phone: a coarse
   pointer on a screen under 600 px on its short side). Only the defaults change: what a player set is kept, Reset all goes
   back to these, and Auto resolution still steps down when the frame rate can't hold. GFX_OLD: the one default for all
   before, which a save held whether chosen or not, so once per device (qg:gfxdef) it gives way to the device's. */
const DEVICE = (() => { try { return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 ? 'phone' : 'big'; } catch (e) { return 'big'; } })();
const GFX_DEFS = { big: { pixelRatio: 2, shadowRes: 4096 }, phone: { pixelRatio: 1.3, shadowRes: 2048 } };
const GFX_OLD = { pixelRatio: 1.6, shadowRes: 2048 };
for (const id in GFX_DEFS[DEVICE]) TUNE_BY_ID[id].def = GFX_DEFS[DEVICE][id];
// what would be an advantage: while one of these is off its default, times don't count (medalWhy in g4_extras). Graphics, sound and
// keys are free, and so is what is marked `free` (where the touch buttons are, the stick's dead zone, the camera's shake)
const TUNE_STRICT = TUNE_DEFS.filter(d => ['game', 'controls', 'camera', 'car', 'physics'].includes(d.tab) && !d.free);
const tuneOff = (v) => TUNE_STRICT.filter(d => v[d.id] != null && v[d.id] !== d.def).map(d => d.label);
// key bindings live beside the numbers so presets carry them too
const BIND_DEFS = [
  ['up', 'Throttle', ['KeyW', 'ArrowUp']], ['down', 'Brake / reverse', ['KeyS', 'ArrowDown']],
  ['left', 'Steer left', ['KeyA', 'ArrowLeft']], ['right', 'Steer right', ['KeyD', 'ArrowRight']],
  ['hb', 'Handbrake', ['Space']], ['reset', 'Back on the road', ['KeyT']], ['restart', 'Restart stage', ['KeyR']],
];
const TUNE = {
  v: {}, binds: {},
  defaults() { const o = {}; for (const d of TUNE_DEFS) o[d.id] = d.def; return o; },
  defaultBinds() { const o = {}; for (const [k, , keys] of BIND_DEFS) o[k] = keys.slice(); return o; },
  set(id, val, quiet) {
    const d = TUNE_BY_ID[id]; if (!d) return;
    if (d.kind === 'toggle') val = !!val;
    else if (d.kind === 'choice') { if (!d.opts.some(o => o[0] === val)) val = d.def; }
    else { val = +val; if (!isFinite(val)) val = d.def; val = clamp(val, d.min, d.max); }
    this.v[id] = val;
    if (d.apply) try { d.apply(val); } catch (e) { if (!(e instanceof ReferenceError)) console.warn('tune apply', id, e); } // ReferenceError: that system isn't loaded (headless tests)
    if (!quiet) this.save();
  },
  reset(id) { this.set(id, TUNE_BY_ID[id].def); },
  resetAll() { this.load({ values: this.defaults(), binds: this.defaultBinds() }); },
  snapshot() { return { values: Object.assign({}, this.v), binds: JSON.parse(JSON.stringify(this.binds)) }; },
  // load a preset body; unknown ids are ignored, missing ones fall back to the default
  load(p) {
    const vals = (p && p.values) || {};
    for (const d of TUNE_DEFS) this.set(d.id, vals[d.id] != null ? vals[d.id] : d.def, true);
    const b = (p && p.binds) || {}, db = this.defaultBinds();
    this.binds = {}; for (const k in db) this.binds[k] = Array.isArray(b[k]) && b[k].every(s => typeof s === 'string') ? b[k].slice(0, 3) : db[k];
    this.rebuildKeymap(); this.save();
  },
  rebuildKeymap() {
    for (const k in KEYMAP) delete KEYMAP[k];
    for (const a of ['up', 'down', 'left', 'right', 'hb']) for (const code of this.binds[a] || []) KEYMAP[code] = a;
  },
  isKey(action, code) { return (this.binds[action] || []).includes(code); },
  changed(id) { const d = TUNE_BY_ID[id]; return this.v[id] !== d.def; },
  save() { try { localStorage.setItem('qg:tune', JSON.stringify(this.saved())); } catch (e) { } },
  // in someone else's race v holds the host's physics: what is kept on the device is your own (g7_multi); so it is in the Lab tab (LAB.own)
  saved() { const s = this.snapshot(); try { if (LAB.own) Object.assign(s.values, LAB.own); if (MP.own) Object.assign(s.values, MP.own); } catch (e) { } return s; },
  init() {
    let saved = null; try { saved = JSON.parse(localStorage.getItem('qg:tune') || 'null'); } catch (e) { }
    // the arrows became the default: a saved 'stick' was just the old default, which every save wrote out (once per device)
    try { if (!localStorage.getItem('qg:arrows')) { localStorage.setItem('qg:arrows', '1'); if (saved && saved.values) delete saved.values.touchSteer; } } catch (e) { }
    try { if (!localStorage.getItem('qg:gfxdef')) { localStorage.setItem('qg:gfxdef', '1'); if (saved && saved.values) for (const id in GFX_OLD) if (saved.values[id] === GFX_OLD[id]) delete saved.values[id]; } } catch (e) { }
    this.load(saved || { values: this.defaults(), binds: this.defaultBinds() });
  },
};
const KEYMAP = {};
