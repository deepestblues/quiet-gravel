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
    blurb: 'Square city blocks, two loops that cross their own road round stacks of containers, and a jump off a container ramp across the harbour basin. Too slow and you swim.',
    gen: { city: true, cuts: [{ i: 504, r: 24 }], loops: [{ at: 0.12, r: 24 }, { at: 0.7, r: 12 }], longStraight: 240, canyons: 1, canyonGap: 10, canyonDepth: 4.5, setpieces: ['containerJump', 'loopIslands'], surfaces: [['tarmac', 1]], jumps: 0, crests: 0, relief: 0.15, half: 4.2, len: [1700, 1950] } },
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
  { id: 'super-special', name: 'Floodlit Sprint', mode: 'rally', biome: 'sierra', seed: 777, tod: 2, weather: 'clear',
    blurb: 'A short sprint lined with spectators the whole way. Put on a show.',
    gen: { len: [1000, 1250], crowd: 2.2, jumps: 1, jumpP: 1, crests: 1, w: { hp: 0.25, tight: 0.35, med: 0.3, fast: 0.1 }, surfaces: [['gravel', 1]] } },
  { id: 'marathon', name: 'The Marathon', mode: 'rally', biome: 'vale', seed: 9917, tod: 1, weather: 'clear',
    blurb: 'The longest stage, with a bit of everything: tarmac, gravel, mud, jumps and a village.',
    gen: { len: [3500, 3900], jumps: 4, crests: 6, villages: 1 } },
  { id: 'blind-crests', name: 'Blind Crests', mode: 'rally', biome: 'sierra', seed: 3377, tod: 1, weather: 'clear',
    blurb: 'Rolling gravel where every rise hides the next corner. Trust the notes.',
    gen: { crests: 10, crestP: 1, crestAmp: 1.15, cornerCrests: 6, cornerCrestsLate: 2, jumps: 0, straight: [50, 110], relief: 1.4, surfaces: [['gravel', 1]] } }, // and six sharper brows just before corners: land straight, then turn; two of them later, so you land already turning in (b_stage)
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
  // spring in the Japanese mountains (c5_japan.js dresses it). x east, z south, y up
  { id: 'sakura-pass', name: 'Sakura Pass', mode: 'rally', biome: 'sakura', seed: 3303, tod: 0, weather: 'clear',
    blurb: 'Out of the hot-spring town, past the rice terraces and up a ladder of hairpins through bamboo and cherry blossom, then a jump across the mountain lake over the torii in the water, and through a tunnel of gates to the shrine.',
    gen: { landmarks: 'sakura', setpieces: ['toriiJump', 'toriiTunnel'], half: 3.9, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      path: [[0, 60, 2], [0, -40, 2], [10, -120, 3], [-12, -200, 4], [0, -260, 5], [40, -300, 7], [110, -322, 10], [180, -312, 14], [240, -332, 18],
        [290, -362, 21], [300, -398, 23], [272, -414, 25], [200, -418, 29], [140, -422, 33], [108, -444, 35], [128, -470, 37], [200, -474, 41],
        [262, -478, 45], [288, -500, 47], [262, -524, 49], [190, -528, 53], [130, -532, 57], [104, -554, 59], [126, -580, 61], [200, -588, 64],
        [272, -606, 66], [330, -646, 66], [362, -706, 62], [374, -770, 56], [380, -830, 51], [383, -860, 51], [385, -892, 51], [384, -930, 49.5],
        [362, -978, 48.5], [305, -1008, 48], [235, -1020, 48], [150, -1022, 48], [60, -1020, 49], [-20, -1024, 51]],
      at: { surf: [[0, 'tarmac']], mountains: { rise: 0.35, amp: 55 },
        // the jump over the mountain lake, over the torii standing in the water (SK in c5_japan)
        kick: [{ s: SK.jump, h: 1.8, L: 22 }],
        gap: [{ s: SK.jump, len: SK.jumpLen }],
        water: { y: 46, bed: 3.5, color: '#4f8088', spec: '#3c5a60', msg: 'Into the lake', open: [[SK.jump - 1, SK.jump + SK.jumpLen + 1]],
          polys: [[[395, -835], [425, -830], [448, -858], [434, -890], [392, -898], [389, -940], [366, -980], [326, -1004], [286, -1008], [272, -962], [292, -905], [326, -858], [352, -828], [376, -826]]] } } } },
  { id: 'frozen-lake', name: 'Frozen Lake', mode: 'rally', biome: 'taiga', seed: 6262, tod: 1, weather: 'clear',
    blurb: 'Down the boat ramp onto the ice road: past the fishing camps, between the islands and over a pressure ridge, then out across the thin ice to the far shore while the lake breaks up behind you.',
    gen: { landmarks: 'frozen', setpieces: ['iceCracks', 'thinIce'], half: 4.6, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      path: [[0, 70, 4], [0, -20, 4], [4, -80, 3.6], [6, -120, 2.6], [8, -160, 0.9], [10, -200, 0.3], [30, -280, 0.3], [90, -340, 0.3], [170, -370, 0.3],
        [260, -380, 0.3], [340, -420, 0.3], [380, -500, 0.3], [370, -590, 0.3], [310, -660, 0.3], [240, -720, 0.3], [210, -800, 0.3], [230, -880, 0.3],
        [300, -930, 0.3], [390, -950, 0.3], [470, -935, 0.3], [500, -942, 0.3], [516, -949, 1.2], [532, -957, 0.3], [560, -985, 0.3], [600, -1050, 0.3],
        [610, -1140, 0.3], [580, -1220, 0.3], [520, -1290, 0.3], [480, -1370, 0.3], [490, -1460, 0.3], [540, -1540, 0.3], [600, -1610, 0.3], [645, -1700, 0.3],
        [665, -1800, 0.3], [668, -1900, 0.3], [660, -2000, 0.3], [662, -2070, 0.6], [665, -2110, 2.2], [668, -2150, 3.4], [670, -2200, 3.6]],
      at: { surf: [[0, 'gravel'], [FZ.ramp[1] - 20, 'ice'], [FZ.shore[0] + 30, 'gravel']], ice: { below: 1.2, a: '#6f9db3', b: '#9cc0cf' },
        // the ice (c1_ice): cracks that spread as you come near; the thin ice, a field of shards over a hole cut in the lake
        cracks: { s0: FZ.ramp[1] + 40, s1: FZ.shore[0] - 20, gap: 70 },
        thinIce: { s0: FZ.thin[0], s1: FZ.thin[1] },
        water: { y: -0.5, bed: 3, sheet: true, strips: [{ s0: FZ.thin[0] + 6, s1: FZ.thin[1] - 6, w: ICE.wb + 1.5 }], color: '#24414f', spec: '#4d6d7c', msg: 'Through the ice' } } } },
  { id: 'dakar-dunes', name: 'Dakar Dunes', mode: 'rally', biome: 'desert', seed: 7070, tod: 0, weather: 'clear',
    blurb: 'Out of the bivouac and across the gravel plain past the old fort, then into the dunes and the sandstorm, past the oasis and the Bedouin camp, and over the airliner half buried in the sand.',
    gen: { landmarks: 'dakar', setpieces: ['wreckJump'], half: 4.4, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      // anchors from the first layout, with S-bends between them in the open (the jump run-ups, landings and the pond kept as they were)
      path: [[0, 60, 5], [0, -40, 5], [4, -140, 5], [9, -185, 5.3], [0, -230, 5.5], [1, -277, 5.8], [20, -320, 6], [61, -352, 6], [80, -400, 6],
        [117, -426, 6.3], [160, -440, 6.5], [206, -436, 6.8], [250, -450, 7], [297, -446, 7], [330, -480, 7], [348, -516, 7], [380, -540, 7], [397, -578, 7.5],
        [400, -620, 8], [410, -690, 15], [420, -760, 7], [432, -799, 7.5], [460, -830, 8], [520, -870, 14], [590, -890, 8], [626, -885, 8.5], [660, -900, 9],
        [720, -930, 16], [734, -950, 15], [746, -970, 12], [756, -990, 8.5], [766, -1012, 6.5], [763, -1036, 6.8], [770, -1060, 7], [750, -1130, 15], [738, -1145, 14],
        [724, -1158, 11.5], [710, -1170, 9], [696, -1183, 7.5], [640, -1220, 8], [604, -1246, 7.5], [560, -1250, 7], [514, -1248, 6.5], [480, -1280, 6], [400, -1300, 6],
        [320, -1330, 6], [260, -1390, 6.5], [240, -1470, 7], [250, -1550, 10], [270, -1610, 15], [285, -1660, 11.5], [292, -1690, 9], [300, -1720, 7.5], [340, -1800, 9],
        [400, -1850, 12], [470, -1880, 8], [503, -1898, 8.5], [540, -1900, 9], [585, -1909, 8], [620, -1940, 7], [652, -1978, 6.5], [700, -1990, 6], [736, -2014, 6],
        [760, -2050, 6]],
      at: { surf: [[0, 'gravel'], [DK.dunes[0] - 20, 'sand']],
        // dunes rise away from the road, but not over the bivouac, the plain or the oasis (c_world)
        dunes: { amp: 12, wave: 70, flat: [[-200, DK.plain[1] - 30], [DK.oasis[0] - 20, DK.camp[1] + 20]] },
        // jumps off the dune crests, and the big one over the airliner in its hollow (SETPIECES.wreckJump in c7_desert)
        kick: DK.crests.map(([s, h]) => ({ s, h, L: 18 })).concat([{ s: DK.lip, h: 1.6, L: 24 }]),
        gap: [{ s: DK.lip, len: DK.gap, trench: 6 }],
        water: { y: 5.4, bed: 2.5, polys: [DKP.pond], color: '#3f8f8a', spec: '#2f5a58', msg: 'Into the oasis' } } } },
  { id: 'raemistrasse', name: 'Rämistrasse', mode: 'rally', biome: 'zurich', seed: 8092, tod: 0, weather: 'clear',
    blurb: 'Up from Central at the ETH\u2019s dome and hard right below it, down past the university, then all of Rämistrasse with the trams: the Kunsthaus, the Pfauen, the opera at Bellevue, and a jump over the Limmat from the Quaibrücke.',
    gen: { landmarks: 'zurich', setpieces: ['zhTrams', 'zhBridge'], half: 5.5, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70, path: ZH_DATA.ROUTE,
      at: { surf: [[0, 'tarmac']],
        // the Quaibrücke with a span missing: a jump over the Limmat into the finish (SETPIECES.zhBridge in c8_zurich)
        kick: [{ s: ZH.lip, h: 1.6, L: 22 }], gap: [{ s: ZH.lip, len: ZH.gap }],
        walks: [{ s0: ZH.br0, s1: ZH.br1, w: 2.9 }], // the bridge's pavements, out to its railings: solid, not the river
        water: { y: ZH.water.y, bed: ZH.water.bed, polys: [ZH.water.poly], open: [[ZH.br0 - 2, ZH.br1 + 2]], color: '#3f7f92', spec: '#5d8a96', msg: 'Into the Limmat' } } } },
  { id: 'carrier-run', name: 'Carrier Run', mode: 'rally', biome: 'industrial', seed: 5150, tod: 0, weather: 'clear',
    blurb: 'Over and under itself through the works, out across the hill, a drop into the slope, a jump onto an aircraft carrier while the jets launch, and off its bow back to the quay.',
    // a drawn map (x east, z south) that passes over and under itself (layers). The harbour heights are ground (the sea
    // bed under the carrier); the decks, ramps and jumps come from gen.at
    gen: { landmarks: 'industrial', setpieces: ['bridges', 'containerYard', 'craneLift', 'carrier', 'carPark', 'longHall', 'harbourEdge', 'sideDress'], half: 4.4, clearRoad: true, rivalLipStraight: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      path: [[-175, 0, 2], [-140, 0, 3], [-100, 0, 7], [-75, 0, 8.5], [-45, 0, 8.5], [-10, 0, 8], [45, 0, 9], [82, -15, 11], [95, -50, 13], [82, -85, 15], [45, -100, 16], [8, -85, 17], [-5, -50, 18], [-5, -20, 18], [-5, 20, 13], [-5, 60, 6], [10, 100, 5], [45, 122, 5], [100, 125, 6], [150, 125, 9], [200, 125, 7], [270, 125, 7], [300, 125, 5], [340, 122, 5], [400, 118, 5], [470, 110, 6], [555, 102, 6], [615, 52, 7], [600, -5, 9], [630, -45, 11], [660, -70, 12], [668, -95, 13], [650, -112, 14], [610, -118, 15], [560, -115, 16], [525, -128, 17], [520, -152, 18], [545, -170, 19], [600, -178, 20], [650, -190, 21], [690, -220, 22], [700, -262, 23], [680, -305, 24], [640, -335, 25], [590, -345, 22], [540, -335, 24], [490, -352, 25], [440, -365, 25], [390, -350, 23], [340, -345, 25], [290, -352, 25], [258, -346, 25], [229, -331, 25], [221, -310, 25], [221, -286, 25], [221, -256, 16], [220, -222, 10], [220, -195, 10], [220, -100, 16], [220, 0, 16], [220, 125, 16], [222, 200, 9], [240, 255, 3], [290, 285, 2], [380, 288, 2], [460, 285, 2], [505, 305, 2], [520, 350, 5], [495, 392, 2], [455, 395, 2], [430, 395, -7], [385, 395, -7], [335, 390, -7], [285, 400, -7], [238, 395, -7], [175, 395, -7], [130, 395, 2], [60, 395, 2], [20, 388, 2], [-5, 372, 2], [-30, 360, 3], [-51.2, 351.2, 4.2], [-60, 330, 5.5], [-51.2, 308.8, 6.8], [-30, 300, 8], [-8.8, 308.8, 9.2], [0, 330, 10.5], [-8.8, 351.2, 11.8], [-30, 360, 13], [-51.2, 351.2, 14.2], [-60, 330, 15.5], [-60, 290, 13], [-80, 255, 11], [-125, 242, 9], [-175, 240, 7], [-230, 240, 7], [-262, 218, 6], [-268, 170, 5], [-258, 122, 4], [-268, 92, 3], [-245, 62, 3], [-200, 48, 2], [-140, 50, 1], [-92, 42, 0], [-65, 18, -1.5], [-60, -15, -1.5], [-62, -55, 0], [-88, -92, 1], [-140, -108, 2], [-180, -106, 3], [-216, -114, 3], [-224, -142, 3], [-196, -160, 3]],
      at: {
        layers: true,
        surf: [[0, 'tarmac'], [1064, 'gravel'], [2414, 'tarmac']],
        themes: [[0, 'works'], [1014, 'scrap'], [1384, 'hill'], [2424, 'tanks'], [2934, 'docks'], [3850, 'works']],
        level: [{ s0: 3190, s1: 3372, y: 15, rin: 182 }, { s0: 3392, s1: 3650, y: 12 }, { s0: 3676, s1: 3798, y: 11, rout: 122 }],
        lift: [{ s0: 122, s1: 164, h: 1.2, rout: 42 }, { s0: 888, s1: 954, h: 1.4, rout: 66 },
          { s0: 2364, s1: 2404, h: 2, rin: 40, rout: 0 }, { s0: 3084, s1: 3118, h: 1.3, rin: 17, rout: 17 }, { s0: 3374, s1: 3444, h: 3.5, rout: 70 },
          { s0: 4693, s1: 4728, h: 1.2, rin: 17, rout: 17 }],
        kick: [{ s: 4372, h: 0.6, L: 10 }, { s: 102, h: 1.6, L: 20 }, { s: 496, h: 1.6, L: 14 }, { s: 868, h: 1.4, L: 22 }, { s: 2088, h: 1.2, L: 16 }, { s: 3372, h: 2.4, L: 20 }, { s: 3650, h: 2, L: 30 }],
        gap: [{ s: 102, len: 20 }, { s: 496, len: 20 }, { s: 868, len: 20, trench: 4 }, { s: 2404, len: 10 }, { s: 3372, len: 20 }, { s: 3650, len: 26 }],
        pads: [{ x: 303.5, z: 395, yaw: -1.5708, w: 20, len: 272, y: 12 }],
        racks: [2464, 2704],
        // where the set pieces go (c2_landmarks): the container canyon, the crane over its pit, the carrier, the car park, the hall
        canyon: [678, 860], crane: 868, carrier: { s0: 3372, s1: 3650, x0: 167.5, x1: 439.5, z: 395, jets: [381, 409] },
        walls: [[404, 496, [40, 9]]], // striped parapets where the ground falls away beside the J2 take-off ramp; they begin in the loop's bend, so their start flares out (40 m, from 9 m outside the edge): a car running wide meets the flare, not the space behind the wall
        carpark: { x: -30, z: 330, r: 30 }, hall: [4252, 4340], drop: 2404,
        runoff: [[1320, 1380, 1, 10]], // the fast exit out of the scrapyard onto the hill
        water: { y: -2, bed: 6, polys: [[[152, 294.3], [299.9, 294.3], [310.3, 295.6], [320.7, 296.2], [330.9, 296.3], [341.1, 296.1], [351.2, 295.8], [361.1, 295.4], [371.1, 295.1], [381, 295], [391.3, 294.6], [401.5, 293.9], [411.5, 292.9], [421.4, 291.9], [431.2, 291.1], [440.9, 290.7], [450.3, 290.8], [459.3, 292], [468.7, 294.1], [477.7, 296.8], [486.2, 300.2], [493.9, 304.6], [500.1, 310.1], [505.1, 317.1], [509, 325.2], [511.7, 333.8], [513.1, 342.5], [760, 342.5], [760, 1000], [152, 1000]]] },
      } } },
  { id: 'alpine-lift', name: 'Alpine Lift', mode: 'rally', biome: 'taiga', seed: 7311, tod: 0, weather: 'clear', maxPlayers: 5,
    light: { day: { sun: 1.05, hemi: 0.62, bounce: '#8796a6', bounceK: 0.5, exp: 0.9, con: 1.06, tint: [0.98, 1, 1.03] } }, // wide white runs: less fill than the biome's snow, so the slopes keep their shading
    blurb: 'Dropped by helicopter onto the top of the mountain: through an S-bend and a jump over the alm, down a black run, over the gondolas, through the mountain village, over the railway and down the slalom slope, past the speed camera to the airfield, then a helicopter up to the ski-flying hill.',
    // a drawn map (x east, z south) in two pieces: the mountain down to the airfield, and after the helicopter flight
    // (gen.at.flight) the ski-flying hill. Metres in gen.at count along both (the second from 1654)
    gen: { landmarks: 'alpine', setpieces: ['heliStart', 'flight', 'skiJump', 'alm', 'blackRun', 'gondola', 'railway', 'skiRace', 'speedCam', 'airfield', 'skiHill'], half: 4.4, clearRoad: true, gvyMin: -60, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 20,
      path: [[-235.64, -412.81, 98.56], [-232.81, -409.98, 98.44], [-229.98, -407.16, 98.32], [-227.15, -404.33, 98.2], [-224.32, -401.5, 98.07], [-221.49, -398.67, 97.95], [-218.67, -395.84, 97.84], [-215.84, -393.01, 97.72], [-213.01, -390.19, 97.6], [-210.18, -387.36, 97.48], [-207.35, -384.53, 97.36], [-204.52, -381.7, 97.23], [-201.7, -378.87, 97.11], [-198.87, -376.04, 96.97], [-196.04, -373.21, 96.81], [-193.21, -370.39, 96.63], [-190.38, -367.56, 96.43], [-187.55, -364.73, 96.21], [-184.72, -361.9, 95.95], [-181.9, -359.07, 95.68], [-179.07, -356.24, 95.39], [-176.24, -353.42, 95.08], [-173.41, -350.59, 94.77], [-170.58, -347.76, 94.45], [-167.75, -344.93, 94.12], [-164.93, -342.1, 93.8], [-162.44, -339.04, 93.48], [-160.64, -335.54, 93.18], [-159.61, -331.74, 92.86], [-159.37, -327.81, 92.55], [-159.95, -323.92, 92.23], [-161.31, -320.22, 91.91], [-163.41, -316.89, 91.59], [-166.15, -314.06, 91.29], [-168.45, -312.13, 91.04], [-170.75, -310.21, 90.81], [-173.48, -307.38, 90.49], [-175.58, -304.04, 90.17], [-176.95, -300.35, 89.86], [-177.53, -296.45, 89.54], [-177.29, -292.52, 89.24], [-176.25, -288.73, 88.92], [-174.45, -285.22, 88.6], [-171.97, -282.17, 88.29], [-169.26, -279.45, 87.98], [-166.55, -276.74, 87.67], [-163.84, -274.03, 87.37], [-161.13, -271.32, 87.07], [-158.42, -268.61, 86.75], [-155.71, -265.9, 86.45], [-153, -263.19, 86.14], [-150.29, -260.48, 85.8], [-147.58, -257.77, 85.45], [-144.86, -255.06, 85.07], [-142.15, -252.35, 84.64], [-139.44, -249.64, 84.2], [-136.62, -246.81, 83.71], [-133.79, -243.98, 83.2], [-130.96, -241.15, 82.66], [-128.13, -238.32, 82.14], [-125.3, -235.5, 81.63], [-122.47, -232.67, 81.11], [-119.64, -229.84, 80.6], [-116.82, -227.01, 80.08], [-113.99, -224.18, 79.56], [-111.16, -221.35, 79.02], [-108.33, -218.53, 78.5], [-105.5, -215.7, 77.99], [-102.67, -212.87, 77.47], [-99.85, -210.04, 76.96], [-97.02, -207.21, 76.44], [-94.19, -204.38, 75.93], [-91.36, -201.56, 75.39], [-88.53, -198.73, 74.91], [-85.7, -195.9, 74.44], [-82.88, -193.07, 74], [-80.05, -190.24, 73.59], [-77.09, -187.65, 73.2], [-73.83, -185.47, 72.83], [-70.31, -183.73, 72.48], [-66.59, -182.47, 72.16], [-62.74, -181.71, 71.83], [-58.82, -181.45, 71.49], [-54.9, -181.71, 71.15], [-51.05, -182.47, 70.81], [-48.15, -183.25, 70.56], [-45.25, -184.02, 70.32], [-41.4, -184.79, 69.98], [-37.48, -185.05, 69.64], [-33.56, -184.79, 69.3], [-29.71, -184.02, 68.98], [-25.99, -182.76, 68.65], [-22.47, -181.03, 68.31], [-19.21, -178.84, 67.97], [-16.25, -176.25, 67.63], [-13.53, -173.53, 67.31], [-10.81, -170.81, 67], [-8.1, -168.1, 66.66], [-5.38, -165.38, 66.34], [-2.66, -162.66, 66], [0.06, -159.94, 65.68], [2.78, -157.22, 65.34], [5.5, -154.5, 65.02], [8.22, -151.78, 64.7], [10.94, -149.06, 64.37], [13.66, -146.34, 64.05], [16.38, -143.62, 63.71], [19.1, -140.9, 63.39], [26.17, -133.83, 62.53], [33.24, -126.76, 61.71], [40.31, -119.69, 60.91], [47.3, -112.53, 60.1], [54.17, -105.27, 59.31], [61.3, -98.26, 58.52], [68.97, -91.86, 57.79], [76.04, -84.79, 57.49], [83.11, -77.71, 57.19], [90.18, -70.64, 56.89], [94.9, -67, 56.5], [103, -61.1, 55.98], [111.5, -55.9, 55.57], [120.5, -51.5, 55.21], [130.1, -48.9, 54.88], [140.1, -48.4, 54.58], [150.1, -49.1, 54.32], [160.1, -49.9, 54.09], [170.1, -50.1, 53.89], [180, -50.7, 53.68], [190, -51.1, 53.48], [200, -50.7, 53.27], [209.9, -49.2, 53.06], [219.7, -47.3, 52.84], [229.5, -45, 52.63], [239.1, -42.4, 52.41], [248.6, -39.3, 52.18], [257.9, -35.5, 51.96], [266.6, -30.6, 51.73], [274.2, -24.1, 51.5], [280.6, -16.4, 51.27], [285.8, -7.9, 51.03], [289.4, 1.4, 50.79], [289.7, 11.3, 50.55], [285.5, 20.3, 50.31], [278.9, 27.8, 50.06], [271.1, 34.1, 49.81], [262.4, 39, 49.56], [252.8, 41.5, 49.31], [242.8, 41.2, 49.05], [232.9, 39.7, 48.79], [223.1, 37.8, 48.52], [213.3, 35.9, 48.26], [203.4, 34.8, 47.99], [193.4, 35.2, 47.72], [183.5, 36.6, 47.45], [173.7, 38.6, 47.17], [164, 41.2, 46.89], [154.6, 44.5, 46.61], [145.5, 48.7, 46.32], [137.1, 54.1, 46.03], [129.6, 60.7, 45.74], [123, 68.2, 45.45], [117.4, 76.5, 45.15], [112.8, 85.4, 44.86], [110.1, 95, 44.55], [108.9, 104.9, 44.24], [108.2, 114.9, 43.92], [107.1, 124.8, 43.58], [104.8, 134.5, 43.24], [102, 144.1, 42.9], [98.5, 153.5, 42.54], [93.5, 162.1, 42.17], [86.5, 169.2, 41.79], [78.2, 174.7, 41.41], [69, 178.8, 41.02], [59.4, 181.5, 40.61], [49.5, 182.2, 40.19], [39.5, 181.6, 39.76], [29.5, 180.6, 39.31], [19.6, 180, 38.85], [9.6, 179.6, 38.38], [-0.4, 179.2, 37.89], [-10.4, 178.9, 37.35], [-20.4, 179, 36.72], [-30.4, 179.2, 36.01], [-40.4, 180.1, 35.23], [-46.38, 180.58, 34.82], [-52.37, 180.96, 34.45], [-58.36, 181.23, 34.15], [-64.36, 181.39, 33.92], [-70.36, 181.45, 33.73], [-76.19, 181.77, 33.55], [-81.94, 182.75, 33.38], [-87.54, 184.37, 33.2], [-92.93, 186.6, 33.03], [-98.04, 189.42, 32.85], [-102.8, 192.8, 32.68], [-107.15, 196.68, 32.5], [-111.04, 201.03, 32.33], [-114.41, 205.79, 32.15], [-117.24, 210.9, 31.98], [-119.47, 216.29, 31.8], [-121.08, 221.9, 31.63], [-122.06, 227.65, 31.45], [-122.39, 233.47, 31.24], [-122.39, 241.47, 30.82], [-121.93, 247.51, 30.38], [-120.57, 253.4, 29.83], [-118.34, 259.02, 29.2], [-116.1, 264.65, 28.54], [-114.74, 270.54, 27.87], [-114.28, 276.58, 27.21], [-114.74, 282.61, 26.54], [-116.1, 288.5, 25.88], [-118.34, 294.13, 25.21], [-120.57, 299.75, 24.54], [-121.93, 305.65, 23.88], [-122.39, 311.68, 23.21], [-121.93, 317.71, 22.55], [-120.57, 323.61, 21.88], [-118.34, 329.23, 21.22], [-116.1, 334.85, 20.55], [-114.74, 340.75, 19.89], [-114.28, 346.78, 19.22], [-114.74, 352.82, 18.55], [-116.1, 358.71, 17.89], [-118.34, 364.33, 17.28], [-120.57, 369.96, 16.75], [-121.93, 375.85, 16.33], [-122.39, 381.89, 16.02], [-122.39, 387.95, 15.82], [-122.39, 394.01, 15.71], [-122.39, 400.07, 15.66], [-122.39, 406.13, 15.63], [-122.39, 412.19, 15.6], [-122.39, 418.25, 15.57], [-122.39, 424.31, 15.54], [-122.39, 430.37, 15.51], [-122.39, 436.43, 15.48], [-122.39, 442.49, 15.45], [-122.39, 448.55, 15.42], [-122.39, 454.61, 15.39], [-122.39, 460.67, 15.36], [-122.39, 466.73, 15.33], [-122.39, 472.79, 15.3], [-122.39, 478.86, 15.27], [-122.39, 484.92, 15.24], [-122.39, 490.98, 15.21], [-122.39, 497.04, 15.18], [-122.39, 503.1, 15.15], [-122.39, 509.16, 15.12], [-122.39, 515.22, 15.08], [-122.39, 521.28, 15.05], [-122.39, 527.34, 15.02], [-122.39, 533.4, 14.99], [-122.39, 539.46, 14.96], [-122.39, 545.52, 14.93], [-122.39, 551.58, 14.9], [-122.39, 557.64, 14.87], [-122.39, 563.7, 14.84], [-122.39, 569.76, 14.81], [-122.39, 575.82, 14.78], [-122.39, 581.89, 14.75]],
      path2: [[-650, -760, 292], [-650, -755, 292], [-650, -750, 292], [-650, -745, 292], [-650, -740, 292], [-650, -735, 289.25], [-650, -730, 286.5], [-650, -725, 283.75], [-650, -720, 281], [-650, -715, 278.25], [-650, -710, 275.5], [-650, -705, 272.75], [-650, -700, 270], [-650, -695, 267.25], [-650, -690, 264.5], [-650, -685, 261.75], [-650, -680, 259], [-650, -675, 256.25], [-650, -670, 253.5], [-650, -665, 250.75], [-650, -660, 248], [-650, -655, 245.25], [-650, -650, 242.5], [-650, -645, 239.75], [-650, -640, 237], [-650, -635, 234.25], [-650, -630, 231.5], [-650, -625, 228.75], [-650, -620, 226], [-650, -615, 223.25], [-650, -610, 220.5], [-650, -605, 217.75], [-650, -600, 215], [-650, -595, 212.25], [-650, -590, 209.5], [-650, -585, 206.75], [-650, -580, 204.46], [-650, -575, 202.28], [-650, -570, 200.33], [-650, -565, 198.61], [-650, -560, 197.12], [-650, -555, 195.86], [-650, -550, 194.83], [-650, -545, 194.03], [-650, -540, 193.46], [-650, -535, 193.11], [-650, -530, 193], [-650, -525, 193], [-650, -520, 193], [-650, -515, 193], [-650, -510, 193], [-650, -505, 193], [-650, -500, 193], [-650, -495, 193], [-650, -490, 192.93], [-650, -485, 192.68], [-650, -480, 192.23], [-650, -475, 191.61], [-650, -470, 190.88], [-650, -465, 190.03], [-650, -460, 189.1], [-650, -455, 188.08], [-650, -450, 186.98], [-650, -445, 185.78], [-650, -440, 184.5], [-650, -435, 183.13], [-650, -430, 181.68], [-650, -425, 180.13], [-650, -420, 178.5], [-650, -415, 176.78], [-650, -410, 174.98], [-650, -405, 173.08], [-650, -400, 171.1], [-650, -395, 169.03], [-650, -390, 166.88], [-650, -385, 164.63], [-650, -380, 162.3], [-650, -375, 159.88], [-650, -370, 157.38], [-650, -365, 154.78], [-650, -360, 152.1], [-650, -355, 149.33], [-650, -350, 146.48], [-650, -345, 143.53], [-650, -340, 140.5], [-650, -335, 137.38], [-650, -330, 134.18], [-650, -325, 130.92], [-650, -320, 127.66], [-650, -315, 124.39], [-650, -310, 121.12], [-650, -305, 117.84], [-650, -300, 114.55], [-650, -295, 111.25], [-650, -290, 108.02], [-650, -285, 104.91], [-650, -280, 101.94], [-650, -275, 99.11], [-650, -270, 96.4], [-650, -265, 93.83], [-650, -260, 91.38], [-650, -255, 89.07], [-650, -250, 86.9], [-650, -245, 84.85], [-650, -240, 82.94], [-650, -235, 81.15], [-650, -230, 79.5], [-650, -225, 77.99], [-650, -220, 76.6], [-650, -215, 75.35], [-650, -210, 74.22], [-650, -205, 73.23], [-650, -200, 72.38], [-650, -195, 71.65], [-650, -190, 71.06], [-650, -185, 70.59], [-650, -180, 70.26], [-650, -175, 70.07], [-650, -170, 70], [-650, -165, 70], [-650, -160, 70], [-650, -155, 70], [-650, -150, 70], [-650, -145, 70], [-650, -140, 70], [-650, -135, 70], [-650, -130, 70], [-650, -125, 70], [-650, -120, 70], [-650, -115, 70]],
      at: {
        roadStyle: 'alpine', // the road's own look: a groomed piste, snowy margins (c4_alpine)
        verge: '#dfe5e8', rockFaces: { from: 0.8, full: 0.62, cols: ['#6f7376', '#8a8a87', '#7b7f82', '#9a978f'] }, // ploughed snow by the road, bare rock on the steep faces (c_world)
        surf: [[0, 'snow'], [588, 'tarmac'], [1086, 'snow'], [1654, 'ice'], [1908, 'snow']], // the inrun is an icy track, like a real ski jump's
        white: { col: '#f4f7f9', flat: 0.98, steep: 0.95 }, // the ski-flying hill is white from the top to the pit
        wide: [{ s0: 0, s1: 508, half: 6.5, rin: 2, rout: 40 }, { s0: 1146, s1: 1654, half: 7.5, rin: 2, rout: 2 }, { s0: 1654, s1: 1906, half: 7.5, rin: 2, rout: 2 }, { s0: 1908, s1: 9999, half: 14, rin: 2, rout: 2 }],
        heliStart: { s: 62, row: 24, lat: 4.2 },
        flight: { T: 5, gap: 3.4, dropGap: 3 },
        finishGate: 5.2, // half the gate in the middle of the wide pit: you have to drive through it (m)
        flats: [{ x: -76, z: 484, yaw: 0, hx: 28, hz: 95, y: 15.04, ease: 12 }], // the airfield's apron
        kick: [{ s: 216, h: 1.3, L: 18 }, { s: 418, h: 1.4, L: 18 }, { s: 1126, h: 1.4, L: 16 }, { s: 1904, h: 0.55, L: 10 }],
        gap: [{ s: 216, len: 14, trench: 6 }, { s: 418, len: 16, trench: 8 }, { s: 1126, len: 15, trench: 7 }, { s: 1904, len: 4 }],
        lift: [{ s0: 1864, s1: 1904, h: 1.9, rin: 40, rout: 0 }],
        music: [{ x: -133, z: -243, r: 150 }],
        skiJump: { lip: 1904, inrun: 230, vmax: 46.6, hs: 300, board: [-626, -155, 3.1416] },
        mountains: { rise: 0.5, amp: 80 },
        marks: { alm: 216, gond: 418, village: 588, villageEnd: 964, train: 1126, slope: 1294, cam: 1558, straight: 1448, pickup: 1654, lip: 1904, finishArea: 2254 }, // where things are along the road, for the set pieces (c4_alpine)
      } } },
];
// medal times (seconds): [gold, silver, bronze]. From a scripted test driver's run on each stage:
// gold beats it by 10%, silver matches it, bronze is 20% slower.
const MEDALS = {
  'col-du-ciel': [120, 134, 160],
  'harbour-gymkhana': [95, 105, 120], // gold and silver set by hand (Hanno); autodrive Cuneo 103.5 s
  'kuusi-jumps': [82, 91, 109],
  'olive-terraces': [97, 108, 130],
  'hairpin-ladder': [100, 115, 125], // gold 1:40, silver 1:55, bronze 2:05 (set by hand)
  'snowbound': [119, 132, 159],
  'night-pines': [80, 84, 101], // gold 1:20 (set by hand)
  'autumn-ford': [75, 83, 100], // gold 1:15 (set by hand)
  'vineyard-villages': [60, 66, 80],
  'coastal-tarmac': [54, 60, 72],
  'mud-valley': [68, 76, 91], // gold 1:08 (set by hand)
  'super-special': [49, 55, 66],
  'marathon': [103, 115, 138],
  'blind-crests': [95, 106, 127], // gold 1:35 (set by hand)
  'pedal-to-the-metal': [133, 148, 178], // test driver 177 s; scaled like the others (their silver is ~0.84 of its time)
  // from tools/autodrive.js with the Cuneo (circuit: best lap 84.2 s), scaled the same way
  'quiet-park': [64, 71, 85],
  'iron-works': [62, 69, 83], // autodrive Cuneo 82.7 s, scaled like the others
  'everglades': [73, 81, 97], // autodrive Cuneo 96.9 s (crossing gator off), scaled like the others
  'florida-keys': [60, 67, 80], // autodrive Cuneo 79.9 s, scaled like the others
  'sakura-pass': [68, 75, 90], // autodrive Cuneo 89.5 s (k 1.6; the default driver loses a hairpin exit)
  'frozen-lake': [105, 117, 141], // autodrive Cuneo 128.9 s
  'raemistrasse': [60, 64, 75], // set by hand (Hanno); autodrive Cuneo 68.7 s with the trams out of the way. The trams keep their own pace (ZH_TRAM.pace)
  'dakar-dunes': [114, 127, 152], // autodrive Cuneo 151.2 s (S-bends, version 2)
  'carrier-run': [162, 180, 216], // autodrive Cuneo 214 s, scaled like the others
  'alpine-lift': [80, 90, 109], // autodrive Cuneo 106.6 s (l1 0.8) incl. the 5 s helicopter flight, the driving scaled like the others
};
const STAGE_BY_ID = Object.fromEntries(STAGES.map(s => [s.id, s]));
// the campaign: every stage in the order you play it, season by season. Bronze on a stage unlocks the next one;
// the random stage opens when all are beaten (g9_campaign)
const SEASONS = [
  { key: 'summer', name: 'Summer', stages: ['olive-terraces', 'vineyard-villages', 'coastal-tarmac', 'super-special', 'hairpin-ladder', 'blind-crests', 'pedal-to-the-metal'] },
  { key: 'autumn', name: 'Autumn', stages: ['autumn-ford', 'mud-valley', 'kuusi-jumps', 'harbour-gymkhana', 'marathon', 'raemistrasse'] },
  { key: 'winter', name: 'Winter', stages: ['snowbound', 'night-pines', 'frozen-lake', 'col-du-ciel', 'alpine-lift'] },
  { key: 'spring', name: 'Spring', stages: ['sakura-pass', 'quiet-park', 'iron-works', 'carrier-run'] },
  { key: 'florida', name: 'Florida', stages: ['everglades', 'florida-keys'] },
  { key: 'desert', name: 'Desert', stages: ['dakar-dunes'] },
];
const CAMPAIGN = SEASONS.flatMap(s => s.stages);
