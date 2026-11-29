/* ============================================================
   The rally stage catalogue: 15 stages, each a fixed seed plus parameters,
   a signature hour and weather, and medal times (seconds, set from test runs).
   tod: 0 day, 1 golden hour, 2 night. weather: clear | rain | snow.
   ============================================================ */
const STAGES = [
  // ---------- rally ----------
  { id: 'col-du-ciel', name: 'Col du Ciel', mode: 'rally', biome: 'taiga', seed: 4411, tod: 1, weather: 'clear',
    blurb: 'An alpine pass on a cliff shelf. Guardrails have gaps, the valley is a long way down, and halfway up a rock gallery opens its windows onto the drop.',
    gen: { tunnel: 80, setpieces: ['tunnel'], cliff: true, clearRoad: true, half: 3.96, minSep: 24, relief: 3.2, w: { hp: 0.4, tight: 0.3, med: 0.22, fast: 0.08 }, hpR: [9, 12.5], jumps: 0, crests: 1, surfaces: [['tarmac', 3], ['gravel', 1]], villages: 0, len: [2000, 2400] } },
  { id: 'harbour-gymkhana', name: 'Harbour Gymkhana', mode: 'rally', biome: 'vale', seed: 2718, tod: 2, weather: 'clear',
    blurb: 'Square city blocks, containers on the corners, a slalom of gates, and a jump off a container ramp across the harbour basin. Too slow and you swim.',
    gen: { city: true, gates: true, longStraight: 240, canyons: 1, canyonGap: 10, canyonDepth: 4.5, setpieces: ['containerJump'], surfaces: [['tarmac', 1]], jumps: 0, crests: 0, relief: 0.15, half: 4.2, len: [1300, 1600] } },
  { id: 'kuusi-jumps', name: 'Kuusi Jumps', mode: 'rally', biome: 'vale', seed: 7313, tod: 0, weather: 'clear',
    blurb: 'Long, fast gravel through birch-coloured woods, with more jumps than is sensible.',
    gen: { w: { hp: 0.02, tight: 0.08, med: 0.35, fast: 0.55 }, straight: [60, 160], jumps: 7, jumpP: 0.95, crests: 6, surfaces: [['gravel', 1]], villages: 1 } },
  { id: 'olive-terraces', name: 'Olive Terraces', mode: 'rally', biome: 'sierra', seed: 1207, tod: 0, weather: 'clear',
    blurb: 'Tight and twisty between stone walls and olive groves. Precision over speed.',
    gen: { w: { hp: 0.12, tight: 0.45, med: 0.35, fast: 0.08 }, straight: [20, 60], jumps: 1, crests: 3, villages: 1, len: [1900, 2200] } },
  { id: 'hairpin-ladder', name: 'Hairpin Ladder', mode: 'rally', biome: 'sierra', seed: 9031, tod: 1, weather: 'clear',
    blurb: 'Hairpin after hairpin up a dry hillside. A handbrake stage.',
    gen: { minSep: 24, w: { hp: 0.55, tight: 0.2, med: 0.2, fast: 0.05 }, hpR: [8.5, 11], straight: [30, 70], jumps: 0, crests: 2, relief: 1.8, len: [1800, 2100] } },
  { id: 'snowbound', name: 'Snowbound', mode: 'rally', biome: 'taiga', seed: 5560, tod: 0, weather: 'snow',
    blurb: 'Packed snow end to end under falling snow. Brake early; the road has opinions.',
    gen: { surfaces: [['snow', 1]], jumps: 2, crests: 4, len: [2400, 2800] } },
  { id: 'night-pines', name: 'Night Pines', mode: 'rally', biome: 'taiga', seed: 8822, tod: 2, weather: 'clear',
    blurb: 'Dense pine forest after dark. Only your lights and your co-driver.',
    gen: { w: { hp: 0.1, tight: 0.25, med: 0.4, fast: 0.25 }, jumps: 1, crests: 4, surfaces: [['gravel', 2], ['snow', 1]], villages: 0 } },
  { id: 'autumn-ford', name: 'Autumn Ford', mode: 'rally', biome: 'vale', seed: 3149, tod: 1, weather: 'rain',
    blurb: 'Muddy lanes in the rain, with three river fords to splash through.',
    gen: { rivers: 3, jumps: 1, crests: 3, surfaces: [['mud', 2], ['gravel', 2]] } },
  { id: 'vineyard-villages', name: 'Vineyard Villages', mode: 'rally', biome: 'sierra', seed: 6061, tod: 1, weather: 'clear',
    blurb: 'Three villages, tarmac through the squares, and crowds at every corner.',
    gen: { villages: 3, crowd: 1.4, surfaces: [['gravel', 2], ['tarmac', 1.5]], jumps: 1, crests: 3 } },
  { id: 'coastal-tarmac', name: 'Coastal Tarmac', mode: 'rally', biome: 'sierra', seed: 1888, tod: 0, weather: 'clear',
    blurb: 'Fast, grippy tarmac between low walls, and a level crossing with a train that keeps to its timetable. On pace, you beat it.',
    gen: { crossing: true, setpieces: ['crossing'], surfaces: [['tarmac', 1]], w: { hp: 0.06, tight: 0.2, med: 0.4, fast: 0.34 }, jumps: 0, crests: 4, villages: 1 } },
  { id: 'mud-valley', name: 'Mud Valley', mode: 'rally', biome: 'vale', seed: 4242, tod: 0, weather: 'rain',
    blurb: 'Heavy mud and standing water. Every puddle throws a wall of spray.',
    gen: { surfaces: [['mud', 3], ['gravel', 1]], jumps: 1, crests: 3, rivers: 1 } },
  { id: 'super-special', name: 'Super Special', mode: 'rally', biome: 'sierra', seed: 777, tod: 2, weather: 'clear',
    blurb: 'A short sprint lined with spectators the whole way. Put on a show.',
    gen: { len: [1000, 1250], crowd: 2.2, jumps: 1, jumpP: 1, crests: 1, w: { hp: 0.25, tight: 0.35, med: 0.3, fast: 0.1 }, surfaces: [['gravel', 1]] } },
  { id: 'marathon', name: 'The Marathon', mode: 'rally', biome: 'vale', seed: 9917, tod: 1, weather: 'clear',
    blurb: 'The longest stage, with a bit of everything: tarmac, gravel, mud, jumps and a village.',
    gen: { len: [3500, 3900], jumps: 4, crests: 6, villages: 1 } },
  { id: 'blind-crests', name: 'Blind Crests', mode: 'rally', biome: 'sierra', seed: 3377, tod: 1, weather: 'clear',
    blurb: 'Rolling gravel where every rise hides the next corner. Trust the notes.',
    gen: { crests: 10, crestP: 1, crestAmp: 1.15, jumps: 0, straight: [50, 110], relief: 1.4, surfaces: [['gravel', 1]] } },
  { id: 'pedal-to-the-metal', name: 'Pedal to the Metal', mode: 'rally', biome: 'sierra', seed: 6150, tod: 0, weather: 'clear',
    blurb: 'Flat out on long, fast gravel and tarmac, six big jumps and a leap over a canyon. Too slow at the lip and you go in.',
    gen: { w: { hp: 0, tight: 0.16, med: 0.14, fast: 0.7 }, straight: [110, 260], straightP: 0.9, canyons: 1, jumps: 6, jumpP: 1, jumpScale: 1.5, crests: 4,
      surfaces: [['gravel', 3], ['tarmac', 2]], villages: 0, relief: 0.9, len: [4400, 4900], rivalTop: 38 } },
  // ---------- drawn maps ----------
  // a closed circuit: flying laps, lap timing, best lap. Points in metres: [x east, z north, height]
  { id: 'quiet-park', name: 'Quiet Park Circuit', mode: 'rally', kind: 'circuit', biome: 'circuit', seed: 1101, tod: 0, weather: 'clear',
    blurb: 'A proper race track: kerbs, run-off, a long main straight and a hairpin. Flying laps; your best lap counts.',
    gen: { loop: true, half: 6.2, landmarks: 'circuit', clearRoad: true, surfaces: [['tarmac', 1]], jumps: 0, crests: 0, canyons: 0, villages: 0, startIdx: 30,
      path: [[0, -150, 0], [0, 100, 0], [0, 290, 0], [14, 352, 0], [70, 384, 0.5], [160, 380, 1], [240, 402, 2], [310, 452, 4], [362, 520, 6.5], [420, 560, 8.5],
        [478, 576, 10], [516, 552, 10], [520, 506, 9.5], [496, 470, 9], [482, 410, 8], [484, 300, 6], [480, 190, 4], [470, 128, 3], [450, 92, 2.6], [476, 56, 2.2],
        [462, 14, 1.8], [436, -44, 1.2], [400, -94, 0.8], [422, -154, 0.4], [390, -214, 0], [300, -262, 0], [180, -286, 0], [66, -280, 0], [18, -262, 0]] } },
  { id: 'iron-works', name: 'Iron Works', mode: 'rally', biome: 'industrial', seed: 4040, tod: 1, weather: 'clear',
    blurb: 'Up a loading ramp and across the factory roofs, over the pipeline, alongside the freight trains and out along the quay. The harbour has no barriers.',
    // a drawn map (x east, z south). P.at shapes the road by metres along it: the roofs and the flyover are decks over
    // the ground, the gaps are the alley between the halls, the drop off the far roof and the pipeline trench
    gen: { landmarks: 'industrial', setpieces: ['roofJump', 'pipeline', 'railYard', 'harbour'], half: 4.4, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      path: [[0, 60, 0], [0, -40, 0], [12, -100, 0], [50, -128, 0], [100, -136, 0], [160, -136, 0], [300, -136, 0], [420, -136, 0], [480, -136, 0],
        [520, -126, 0], [546, -96, 0], [552, -50, 0], [552, 40, 0], [552, 140, 0], [545, 175, 0], [515, 195, 0], [470, 200, 0], [400, 200, 0],
        [300, 200, 0], [250, 212, 0], [215, 240, 0], [195, 275, 0], [185, 300, 0], [195, 330, 0], [225, 345, 0], [270, 350, 0], [320, 350, 0],
        [345, 370, 0], [350, 410, 0], [350, 470, 0], [352, 496, 0], [373, 512, 0], [394, 496, 0], [396, 470, 0], [396, 410, 0], [400, 370, 0],
        [420, 352, 0], [460, 350, 0], [560, 350, 0]],
      at: {
        surf: [[0, 'tarmac'], [110, 'gravel'], [262, 'tarmac'], [700, 'gravel'], [1225, 'tarmac']],
        lift: [{ s0: 262, s1: 430, h: 7.5, rin: 70, rout: 0 }, { s0: 446, s1: 530, h: 6, rin: 0, rout: 0 }, { s0: 538, s1: 618, h: 3.5, rin: 0, rout: 80 }, { s0: 866, s1: 946, h: 1.4, rin: 0, rout: 80 }, { s0: 1225, s1: 1405, h: 7, rin: 60, rout: 60 }],
        kick: [{ s: 430, h: 0.8, L: 20 }, { s: 850, h: 2.4, L: 24 }],
        gap: [{ s: 430, len: 16 }, { s: 530, len: 8 }, { s: 850, len: 16, trench: 4.5 }],
        pads: [{ s0: 332, s1: 430.6, w: 17 }, { s0: 445.4, s1: 530.6, w: 15 }],
        quay: { s0: 1470, s1: 2174, side: -1, apron: 3.5, y: -2.2 },
        // four through tracks east-west (z metres), crossed by the flyover; trains meet a silver-pace driver at meetS
        yard: { tracks: [215, 220, 225, 230], x0: -120, x1: 720, bridge: [1225, 1405], trains: [
          { track: 0, dir: -1, v: 21, cars: ['box', 'box', 'tank', 'tank', 'tank', 'flat', 'flat', 'box', 'hopper', 'hopper'], meetS: 1120, lead: 60, period: 100, seed: 3 },
          { track: 1, dir: 1, v: 28, cars: ['flat', 'flat', 'flat', 'flat', 'flat', 'flat', 'flat', 'flat'], meetS: 1180, lead: 0, period: 85, seed: 5 },
          { track: 2, dir: 1, shunt: { x: 330, amp: 70, w: 0.11 }, cars: ['box', 'hopper', 'hopper'], seed: 9 },
          { track: 3, dir: 1, v: 18, cars: ['tank', 'tank', 'tank', 'tank', 'tank', 'tank', 'box', 'box', 'box', 'box'], meetS: 1315, lead: 10, period: 110, seed: 11 }] },
        ship: 1850,
      } } },
  // two drawn maps of South Florida (c3_florida.js dresses them). x east, z south; the road sits 0.9 m above the water
  { id: 'everglades', name: 'Everglades', mode: 'rally', biome: 'glades', seed: 3030, tod: 1, weather: 'clear',
    blurb: 'Out of the gator park on a limestone causeway with canals either side and alligators on every bank, race the airboats down the channel, jump the cut, then through the mangroves to the fish camp.',
    gen: { landmarks: 'glades', setpieces: ['gatorPark', 'airboats', 'fishCamp'], half: 4.0, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      path: [[0, 40, 0.9], [0, -90, 0.9], [8, -150, 0.9], [40, -190, 0.9], [95, -205, 0.9], [160, -200, 0.9], [215, -225, 0.9], [245, -275, 0.9], [250, -340, 0.9],
        [232, -395, 0.9], [240, -455, 0.9], [280, -495, 0.9], [335, -505, 0.9], [380, -540, 0.9], [385, -600, 0.9], [360, -645, 0.9], [370, -700, 0.9],
        [415, -735, 0.9], [480, -745, 0.9], [560, -745, 0.9], [650, -742, 0.9], [740, -746, 0.9], [830, -744, 0.9], [900, -735, 0.9], [945, -705, 0.9],
        [960, -650, 0.9], [962, -590, 0.9], [940, -540, 0.9], [955, -485, 0.9], [1000, -455, 0.9], [1060, -460, 0.9], [1110, -490, 0.9], [1150, -540, 0.9],
        [1210, -560, 0.9], [1280, -550, 0.9], [1330, -520, 0.9], [1360, -470, 0.9], [1400, -440, 0.9], [1470, -440, 0.9]],
      at: {
        surf: [[0, 'tarmac'], [300, 'gravel']],
        // the jump over the cross canal at the end of the airboat channel
        kick: [{ s: GL_JUMP, h: 1.4, L: 24 }],
        gap: [{ s: GL_JUMP, len: 13 }],
        water: { y: 0, bed: 1.6, color: '#55705c', spec: '#3a463c', sheet: true, far: true, msg: 'Into the swamp',
          bands: [{ s0: 60, s1: 300, d: 30, side: -1 }, { s0: 300, s1: 1000, d: 8 }, { s0: 1000, s1: 1380, d: 9, side: 1 }, { s0: 1000, s1: 1380, d: 20, side: -1 },
            { s0: GL_JUMP - 8, s1: GL_JUMP + 21, d: 0 }, { s0: 1380, s1: 1960, d: 7.5 }, { s0: 1960, s1: 3000, d: 11, side: -1 }],
          open: [[GL_JUMP - 1, GL_JUMP + 14]] },
      } } },
  { id: 'florida-keys', name: 'Florida Keys', mode: 'rally', biome: 'keys', seed: 5150, tod: 0, weather: 'clear',
    blurb: 'Through Key Largo, then out along the Overseas Highway with a sea battle on both sides, shells screaming over the bridge, and on into Key West to Mile 0.',
    gen: { landmarks: 'keys', setpieces: ['keyLargo', 'seaBattle', 'keyWest'], half: 4.4, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      path: [[0, 40, 0.9], [0, -80, 0.9], [10, -135, 0.9], [50, -160, 0.9], [110, -160, 0.9], [150, -185, 0.9], [160, -240, 0.9], [150, -300, 0.9], [175, -345, 0.9],
        [230, -360, 0.9], [300, -365, 0.9], [380, -372, 0.9], [480, -385, 0.9], [600, -400, 0.9], [720, -400, 0.9], [840, -390, 0.9], [960, -372, 0.9],
        [1080, -360, 0.9], [1200, -362, 0.9], [1310, -375, 0.9], [1360, -400, 0.9], [1385, -445, 0.9], [1380, -500, 0.9], [1410, -540, 0.9], [1470, -550, 0.9],
        [1520, -580, 0.9], [1530, -640, 0.9], [1500, -690, 0.9], [1530, -735, 0.9], [1600, -745, 0.9], [1680, -745, 0.9]],
      at: {
        surf: [[0, 'tarmac']],
        // the Overseas Highway: a bridge 3.2 m over open water from one key to the next
        lift: [{ s0: KY_BRIDGE[0] - 45, s1: KY_BRIDGE[1] + 45, h: 3.2, rin: 45, rout: 45 }],
        water: { y: 0, bed: 3, color: '#3aa9ad', spec: '#4f7f82', sheet: true, far: true, msg: 'Into the sea',
          bands: [{ s0: 300, s1: 470, d: 30, side: -1 }, { s0: 560, s1: KY_BRIDGE[0], d: 9 }, { s0: KY_BRIDGE[0], s1: KY_BRIDGE[1], d: 0 }, { s0: KY_BRIDGE[1], s1: KY_KEY[1], d: 10, side: -1 },
            { s0: 2050, s1: 3000, d: 34, side: 1 }],
          open: [KY_BRIDGE] },
      } } },
];
// medal times (seconds): [gold, silver, bronze]. From a scripted test driver's run on each stage:
// gold beats it by 10%, silver matches it, bronze is 20% slower.
const MEDALS = {
  'col-du-ciel': [128, 143, 171],
  'harbour-gymkhana': [72, 80, 96], // version 30 layout with the container jump: autodrive Cuneo 95 s incl. missed gates
  'kuusi-jumps': [82, 91, 109],
  'olive-terraces': [97, 108, 130],
  'hairpin-ladder': [131, 146, 175],
  'snowbound': [119, 132, 159],
  'night-pines': [76, 84, 101],
  'autumn-ford': [73, 81, 97],
  'vineyard-villages': [60, 66, 80],
  'coastal-tarmac': [54, 60, 72],
  'mud-valley': [62, 69, 82],
  'super-special': [49, 55, 66],
  'marathon': [103, 115, 138],
  'blind-crests': [91, 101, 121],
  'pedal-to-the-metal': [133, 148, 178], // test driver 177 s; scaled like the others (their silver is ~0.84 of its time)
  // from tools/autodrive.js with the Cuneo (circuit: best lap 84.2 s), scaled the same way
  'quiet-park': [64, 71, 85],
  'iron-works': [62, 69, 83], // autodrive Cuneo 82.7 s, scaled like the others
  'everglades': [73, 81, 97], // autodrive Cuneo 96.9 s (crossing gator off), scaled like the others
  'florida-keys': [60, 67, 80], // autodrive Cuneo 79.9 s, scaled like the others
};
const STAGE_BY_ID = Object.fromEntries(STAGES.map(s => [s.id, s]));
// the campaign: every stage in the order you play it, season by season. Bronze on a stage unlocks the next one;
// the random stage opens when all are beaten (g9_campaign)
const SEASONS = [
  { key: 'summer', name: 'Summer', stages: ['olive-terraces', 'vineyard-villages', 'coastal-tarmac', 'super-special', 'hairpin-ladder', 'blind-crests', 'pedal-to-the-metal'] },
  { key: 'autumn', name: 'Autumn', stages: ['autumn-ford', 'mud-valley', 'kuusi-jumps', 'harbour-gymkhana', 'marathon'] },
  { key: 'winter', name: 'Winter', stages: ['snowbound', 'night-pines', 'col-du-ciel'] },
  { key: 'spring', name: 'Spring', stages: ['quiet-park', 'iron-works'] },
  { key: 'florida', name: 'Florida', stages: ['everglades', 'florida-keys'] },
];
const CAMPAIGN = SEASONS.flatMap(s => s.stages);
