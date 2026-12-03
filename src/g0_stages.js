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
    blurb: 'Square city blocks, a slalom of gates, two loops that cross their own road round stacks of containers, and a jump off a container ramp across the harbour basin. Too slow and you swim.',
    gen: { city: true, gates: true, loops: [{ at: 0.12, r: 24 }, { at: 0.7, r: 12 }], longStraight: 240, canyons: 1, canyonGap: 10, canyonDepth: 4.5, setpieces: ['containerJump', 'loopIslands'], surfaces: [['tarmac', 1]], jumps: 0, crests: 0, relief: 0.15, half: 4.2, len: [1700, 1950] } },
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
    blurb: 'Dropped by helicopter onto the top of the mountain: over an alm, down a black run, over the gondolas, through the park and a jump over the mountain railway, down the race slope, through the town and over the frozen lake to the airfield, then a helicopter back up for the ski-flying hill.',
    // a drawn map (x east, z south) in two pieces: the mountain down to the airfield on the lake, and after the helicopter
    // flight (gen.at.flight) the ski-flying hill at the top. Metres in gen.at count along both (the second from 4654)
    gen: { landmarks: 'alpine', setpieces: ['heliStart', 'flight', 'skiJump', 'alm', 'blackRun', 'gondola', 'park', 'railway', 'skiRace', 'speedCam', 'lake', 'airfield', 'skiHill', 'iceCracks', 'thinIce'], half: 4.4, clearRoad: true, gvyMin: -60, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      path: [[-790, -650, 331], [-765, -645, 330], [-700, -632, 321], [-640, -620, 314], [-580, -608, 305], [-530, -598, 297], [-480, -588, 290], [-430, -570, 283], [-400, -562, 279], [-370, -556, 275.5], [-340, -550, 269], [-310, -543, 260], [-280, -535, 249.5], [-250, -526, 239], [-220, -517, 228.5], [-190, -508, 219], [-150, -504, 207], [-110, -505, 201], [-70, -506, 197], [-30, -507, 194], [10, -510, 191], [45, -522, 189], [75, -544, 187], [105, -566, 185], [135, -588, 179.5], [170, -610, 171.5], [220, -630, 168.5], [310, -642, 168], [400, -650, 167.5], [480, -650, 167], [545, -628, 166.5], [565, -590, 166], [535, -560, 165], [470, -565, 164.5], [415, -548, 163.5], [388, -515, 162], [382, -470, 157], [385, -400, 154], [390, -330, 151], [393, -260, 148], [395, -200, 145], [396, -150, 142], [397, -105, 139], [398, -60, 136], [399, -20, 133], [400, 10, 130], [400, 20, 127.04], [400, 30, 122.74], [400, 40, 120.24], [400, 50, 117.86], [400, 60, 115.1], [400, 70, 111.94], [400, 80, 108.4], [400, 90, 104.46], [400, 100, 100.32], [400, 110, 96.18], [400, 120, 92.05], [400, 130, 87.91], [400, 140, 83.78], [400, 150, 79.64], [400, 160, 75.5], [400, 170, 71.66], [400, 180, 68.41], [400, 190, 65.75], [400, 200, 63.67], [400, 210, 62.19], [400, 220, 61.3], [400, 230, 60.7], [400, 240, 60.1], [397, 262, 59.7], [375, 285, 58.3], [330, 288, 56.6], [280, 268, 54.1], [220, 250, 51.1], [160, 218, 47.6], [100, 190, 45.1], [60, 184, 43.6], [20, 180, 42.1], [-20, 176, 40.6], [-55, 200, 36], [-70, 255, 31], [-40, 300, 25], [-75, 345, 19], [-60, 385, 14], [-100, 415, 11], [-150, 425, 9], [-210, 430, 7], [-260, 400, 6], [-320, 430, 5], [-380, 405, 4], [-440, 445, 4], [-500, 410, 3], [-560, 440, 2], [-630, 460, 1], [-700, 455, 0.3], [-790, 430, 0.3], [-880, 460, 0.3], [-930, 530, 0.3], [-920, 610, 0.3], [-960, 680, 0.3], [-1040, 700, 0.3], [-1190, 700, 0.3], [-1240, 665, 0.3], [-1252, 615, 0.3], [-1252, 585, 0.3]],
      path2: [[-1100, -837, 440], [-1100, -832, 440], [-1100, -827, 440], [-1100, -822, 440], [-1100, -817, 440], [-1100, -812, 437.25], [-1100, -807, 434.5], [-1100, -802, 431.75], [-1100, -797, 429], [-1100, -792, 426.25], [-1100, -787, 423.5], [-1100, -782, 420.75], [-1100, -777, 418], [-1100, -772, 415.25], [-1100, -767, 412.5], [-1100, -762, 409.75], [-1100, -757, 407], [-1100, -752, 404.25], [-1100, -747, 401.5], [-1100, -742, 398.75], [-1100, -737, 396], [-1100, -732, 393.25], [-1100, -727, 390.5], [-1100, -722, 387.75], [-1100, -717, 385], [-1100, -712, 382.25], [-1100, -707, 379.5], [-1100, -702, 376.75], [-1100, -697, 374], [-1100, -692, 371.25], [-1100, -687, 368.5], [-1100, -682, 365.75], [-1100, -677, 363], [-1100, -672, 360.25], [-1100, -667, 357.5], [-1100, -662, 354.86], [-1100, -657, 352.46], [-1100, -652, 350.28], [-1100, -647, 348.33], [-1100, -642, 346.61], [-1100, -637, 345.12], [-1100, -632, 343.86], [-1100, -627, 342.83], [-1100, -622, 342.03], [-1100, -617, 341.46], [-1100, -612, 341.11], [-1100, -607, 341], [-1100, -602, 341], [-1100, -597, 341], [-1100, -592, 341], [-1100, -587, 341], [-1100, -582, 341.93], [-1100, -577, 342.77], [-1100, -572, 343.52], [-1100, -567, 344.18], [-1100, -562, 344.74], [-1100, -557, 345.21], [-1100, -552, 345.57], [-1100, -547, 345.84], [-1100, -542, 346.01], [-1100, -537, 346.07], [-1100, -532, 346.03], [-1100, -527, 345.89], [-1100, -522, 345.6], [-1100, -517, 345.14], [-1100, -512, 344.5], [-1100, -507, 343.69], [-1100, -502, 342.71], [-1100, -497, 341.57], [-1100, -492, 340.27], [-1100, -487, 338.81], [-1100, -482, 337.21], [-1100, -477, 335.45], [-1100, -472, 333.56], [-1100, -467, 331.52], [-1100, -462, 329.35], [-1100, -457, 327.04], [-1100, -452, 324.61], [-1100, -447, 322.05], [-1100, -442, 319.38], [-1100, -437, 316.58], [-1100, -432, 313.67], [-1100, -427, 310.66], [-1100, -422, 307.53], [-1100, -417, 304.31], [-1100, -412, 300.98], [-1100, -407, 297.56], [-1100, -402, 294.05], [-1100, -397, 290.45], [-1100, -392, 286.77], [-1100, -387, 283.01], [-1100, -382, 279.13], [-1100, -377, 275.09], [-1100, -372, 270.9], [-1100, -367, 266.54], [-1100, -362, 262.03], [-1100, -357, 257.35], [-1100, -352, 252.5], [-1100, -347, 247.49], [-1100, -342, 242.31], [-1100, -337, 236.95], [-1100, -332, 231.42], [-1100, -327, 225.72], [-1100, -322, 219.83], [-1100, -317, 213.83], [-1100, -312, 207.83], [-1100, -307, 201.83], [-1100, -302, 195.83], [-1100, -297, 189.89], [-1100, -292, 184.13], [-1100, -287, 178.55], [-1100, -282, 173.15], [-1100, -277, 167.94], [-1100, -272, 162.91], [-1100, -267, 158.06], [-1100, -262, 153.39], [-1100, -257, 148.91], [-1100, -252, 144.61], [-1100, -247, 140.49], [-1100, -242, 136.56], [-1100, -237, 132.81], [-1100, -232, 129.24], [-1100, -227, 125.85], [-1100, -222, 122.65], [-1100, -217, 119.63], [-1100, -212, 116.79], [-1100, -207, 114.14], [-1100, -202, 111.67], [-1100, -197, 109.38], [-1100, -192, 107.27], [-1100, -187, 105.35], [-1100, -177, 102.05], [-1100, -167, 99.48], [-1100, -157, 97.65], [-1100, -147, 96.54], [-1100, -137, 96.11], [-1100, -127, 95.81], [-1100, -117, 95.51], [-1100, -107, 95.21], [-1100, -97, 94.91], [-1100, -87, 94.61], [-1100, -77, 94.31], [-1100, -67, 94.01]],
      at: {
        // the frozen lake (c1_ice, as on Frozen Lake): cracks that spread as you come near, and thin ice in the middle
        // that breaks up behind you over a hole cut in the lake
        cracks: { s0: 3800, s1: 4360, gap: 55 }, thinIce: { s0: 3900, s1: 4200 },
        water: { y: -0.5, bed: 3, strips: [{ s0: 3906, s1: 4194, w: ICE.wb + 1.5 }], color: '#24414f', spec: '#4d6d7c', msg: 'Through the ice' },
        roadStyle: 'alpine', // the road's own look: a groomed piste, snowy margins (c4_alpine)
        verge: '#dfe5e8', rockFaces: { from: 0.8, full: 0.62, cols: ['#6f7376', '#8a8a87', '#7b7f82', '#9a978f'] }, // ploughed snow by the road, bare rock on the steep faces (c_world)
        surf: [[0, 'snow'], [1008, 'tarmac'], [1648, 'snow'], [2460, 'tarmac'], [2878, 'snow'], [3298, 'tarmac'], [3778, 'ice'], [4374, 'tarmac'], [4672, 'ice'], [4926, 'snow']], // the inrun is an icy track, like a real ski jump's
        wide: [{ s0: 0, s1: 170, half: 28 }, { s0: 230, s1: 1048, half: 9, rin: 30, rout: 50 }, { s0: 1724, s1: 2460, half: 8, rin: 30, rout: 40 }, { s0: 2878, s1: 3238, half: 8, rin: 30, rout: 30 }, { s0: 4668, s1: 4580, half: 18 }, { s0: 4672, s1: 4705, half: 18, rin: 4, rout: 70 }, { s0: 4960, s1: 5380, half: 14, rin: 30, rout: 40 }],
        heliStart: { s: 14 },
        flight: { T: 10, dropGap: 3, via: [[-1180,520,60],[-900,445,50],[-560,430,45],[-200,420,50]] },
        kick: [{ s: 290, h: 1.6, L: 18 }, { s: 748, h: 1.4, L: 18 }, { s: 1764, h: 0.8, L: 10 }, { s: 1844, h: 1, L: 12 }, { s: 1924, h: 0.8, L: 10 }, { s: 2806, h: 1.4, L: 16 }, { s: 4922, h: 0.9, L: 10 }],
        gap: [{ s: 290, len: 18, trench: 6 }, { s: 748, len: 22, trench: 8 }, { s: 948, len: 10 }, { s: 4922, len: 4 }, { s: 2806, len: 18, trench: 7 }],
        lift: [{ s0: 4882, s1: 4922, h: 1.9, rin: 40, rout: 0 }, { s0: 908, s1: 948, h: 2, rin: 40, rout: 0 }, { s0: 2026, s1: 2060, h: 1.5, rin: 34, rout: 0 }, { s0: 2074, s1: 2104, h: 1.5, rin: 30, rout: 0 }],
        music: [{ x: -497, z: -578, r: 170 }],
        skiJump: { lip: 4922, inrun: 230, vmax: 46.6, k: 180, hs: 240, board: [-1080,-110,3.1416] },
        mountains: { rise: 0.5, amp: 80 },
        marks: {"alm":290,"gond":748,"drop":948,"village":1008,"villageEnd":1648,"k1":1764,"k2":1844,"k3":1924,"d1":2060,"d2":2104,"small":2142,"big":2174,"train":2806,"slope":2878,"cam":3238,"town":3298,"lake":3778,"runway":4374,"pickup":4668,"blackEnd":618,"pass":2460,"lip":4922,"finishArea":5390}, // where things are along the road, for the set pieces (c4_alpine)
      } } },
];
// medal times (seconds): [gold, silver, bronze]. From a scripted test driver's run on each stage:
// gold beats it by 10%, silver matches it, bronze is 20% slower.
const MEDALS = {
  'col-du-ciel': [128, 143, 171],
  'harbour-gymkhana': [95, 105, 120], // gold and silver set by hand (Hanno); autodrive Cuneo 103.5 s without its missed gates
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
  'frozen-lake': [97, 108, 130], // autodrive Cuneo 128.9 s
  'raemistrasse': [60, 64, 75], // set by hand (Hanno); autodrive Cuneo 68.7 s with the trams out of the way. The trams keep their own pace (ZH_TRAM.pace)
  'dakar-dunes': [114, 127, 152], // autodrive Cuneo 151.2 s (S-bends, version 2)
  'carrier-run': [162, 180, 216], // autodrive Cuneo 214 s, scaled like the others
  'alpine-lift': [170, 189, 227], // autodrive Cuneo 224.9 s incl. the 10 s helicopter flight, scaled like the others (the bigger ski-flying hill)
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
