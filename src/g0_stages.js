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
        // the flyover (the last lift): one long arch of vertical curves (curve), 7.6 m at 1318 and over 7 across the tracks (1302 to 1334); it was 7 m flat between two
        // 60 m cosine ramps whose crests threw a car off from about 113 km/h and made it light in the drift over it (Hanno, 2026-12-11; times kept)
        lift: [{ s0: 262, s1: 430, h: 7.5, rin: 70, rout: 0 }, { s0: 446, s1: 530, h: 6, rin: 0, rout: 0 }, { s0: 538, s1: 618, h: 3.5, rin: 0, rout: 80 }, { s0: 866, s1: 946, h: 1.4, rin: 0, rout: 80 }, { s0: 1225, s1: 1405, h: 7.6, rin: 93, rout: 87, curve: true }],
        kick: [{ s: 430, h: 0.8, L: 20 }, { s: 850, h: 2.4, L: 24 }],
        gap: [{ s: 430, len: 16 }, { s: 530, len: 8 }, { s: 850, len: 16, trench: 4.5 }],
        pads: [{ s0: 332, s1: 430.6, w: 17 }, { s0: 445.4, s1: 530.6, w: 15 }],
        quay: { s0: 1470, s1: 2174, side: -1, apron: 3.5, y: -2.2 },
        wide: [{ s0: 1225, s1: 1405, half: 6, rin: 20, rout: 20 }], // the flyover (yard.bridge) 12 m wide from end to end, so its thin rails run straight and parallel; it widens and narrows on the ground before and after them (from 1245 to 1385 they funnelled in at both ends)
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
    blurb: 'Out of the gator park onto a levee road between canals, alligators on every bank and one crossing in front of you, race the airboats down the channel, jump the cut, brake for the left, then two hairpins and the mangroves to the fish camp.',
    // runout 240: the road, the ground and the camp's scenery run on well past the finish (Hanno: nothing was drawn after it)
    // laid out as straights and bends (GL_ROUTE in c3_florida: version 4, 2026-12-07), its water from the same walk (glShore: smooth shores on a 4 m ground grid)
    gen: { landmarks: 'glades', setpieces: ['gatorPark', 'airboats', 'fishCamp'], half: 4.0, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 240, cell: 4, pad: 122,
      path: GL_R.path,
      at: {
        surf: [[0, 'tarmac'], [GL_AT.alley - 24, 'gravel']],
        // the jump over the cross canal at the end of the airboat channel
        kick: [{ s: GL_JUMP, h: 1.4, L: 24 }],
        gap: [{ s: GL_JUMP, len: 13 }],
        water: { y: 0, bed: 1.6, color: '#55705c', spec: '#3a463c', sheet: true, msg: 'Into the swamp', shore: glShore, mud: { a: '#6f6446', b: '#a39470' }, open: [[GL_JUMP - 1, GL_JUMP + 14]] },
        noPeople: [[GL_AT.alley, GL_AT.mang]], // the alligators' stretch (gator alley, the channel, the cut, the hairpins): nobody stands there
      } } },
  // spring in the Japanese mountains (c5_japan.js dresses it). x east, z south, y up
  { id: 'sakura-pass', name: 'Sakura Pass', mode: 'rally', biome: 'sakura', seed: 3303, tod: 0, weather: 'clear',
    blurb: 'Out of the hot-spring town, past the rice terraces and up a ladder of hairpins through bamboo and cherry blossom, then a jump across the mountain lake over the torii in the water, and through a tunnel of gates to the shrine.',
    gen: { landmarks: 'sakura', setpieces: ['toriiJump', 'toriiTunnel'], half: 3.9, clearRoad: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      path: [[0, 60, 2], [0, -40, 2], [10, -120, 3], [-12, -200, 4], [0, -260, 5], [40, -300, 7], [110, -322, 10], [180, -312, 14], [240, -332, 18],
        [290, -362, 21], [300, -398, 23], [272, -414, 25], [200, -418, 29], [140, -422, 33], [108, -444, 35], [128, -470, 37], [200, -474, 41],
        [262, -478, 45], [288, -500, 47], [262, -524, 49], [190, -528, 53], [130, -532, 57], [104, -554, 59], [126, -580, 61], [200, -588, 64],
        [272, -606, 66], [330, -646, 66], [362, -706, 62], [374, -770, 56], [380, -830, 51], [383, -860, 51], [385, -892, 51], [385, -980, 48.2],
        [362, -1014, 48.5], [305, -1044, 48], [235, -1056, 48], [150, -1058, 48], [60, -1056, 49], [-20, -1060, 51]],
      at: { surf: [[0, 'tarmac']], mountains: { rise: 0.35, amp: 55 },
        // the jump over the mountain lake, over the torii standing in the water (SK in c5_japan)
        kick: [{ s: SK.jump, h: 1.8, L: 22 }],
        gap: [{ s: SK.jump, len: SK.jumpLen }],
        water: { y: 46, bed: 3.5, color: '#4f8088', spec: '#3c5a60', msg: 'Into the lake', open: [[SK.jump - 1, SK.jump + SK.jumpLen + 1]],
          polys: [[[395, -835], [425, -830], [448, -858], [434, -890], [392, -898], [389, -976], [366, -1016], [326, -1040], [286, -1044], [272, -998], [292, -905], [326, -858], [352, -828], [376, -826]]] } } } },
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
    blurb: 'Out of the bivouac past the old fort and into the dunes and the sandstorm, past the oasis and the Bedouin camp, and over the airliner broken in two in the sand.',
    gen: { landmarks: 'dakar', setpieces: ['wreckJump'], half: 4.4, callFloor: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 70,
      // anchors from the first layout, with S-bends between them in the open (the jump run-ups, landings and the pond kept as they
      // were). Version 3: the gravel plain went (everything after it moved up by (-372, 183) to meet the bivouac) and the
      // last dunes end sooner: 2.5 km, from 3.2
      path: [[0, 60, 5], [0, -40, 5], [4, -140, 5], [9, -185, 5.3], [0, -230, 5.5], [1, -277, 5.8], [4, -335, 6], [25, -395, 7.5],
        [28, -437, 8], [38, -507, 15], [48, -577, 7], [60, -616, 7.5], [88, -647, 8], [148, -687, 14], [218, -707, 8], [254, -702, 8.5], [288, -717, 9],
        [348, -747, 14.5], [362, -767, 16], [374, -787, 15.5], [384, -807, 10], [394, -829, 7], [391, -853, 6.8], [398, -877, 7], [378, -947, 13.5], [366, -962, 15],
        [352, -975, 14.5], [338, -987, 10.5], [324, -1000, 7.5], [268, -1037, 8], [232, -1063, 7.5], [188, -1067, 7], [142, -1065, 6.5], [108, -1097, 6], [28, -1117, 6],
        [-52, -1147, 6], [-112, -1207, 6.5], [-132, -1287, 7], [-122, -1367, 10], [-102, -1427, 15], [-87, -1477, 11.5], [-80, -1507, 9], [-72, -1537, 7.5],
        [-32, -1617, 9], [28, -1667, 12], [98, -1697, 8], [131, -1715, 8.5], [168, -1717, 9]],
      at: { surf: [[0, 'gravel'], [DK.dunes[0] - 20, 'sand']],
        // dunes rise away from the road, but not over the bivouac, the plain or the oasis (c_world)
        dunes: { amp: 12, wave: 70, flat: [[-200, DK.plain[1] - 30], [DK.oasis[0] - 20, DK.camp[1] + 20]] },
        // jumps off the dune crests, and the big one over the airliner in its hollow (SETPIECES.wreckJump in c7_desert). The
        // crests have no gap: their road falls back over `back` m past the lip (pathShapes), not a step down that pulled the car down
        kick: DK.crests.map(([s, h]) => ({ s, h, L: 18, back: 8 })).concat([{ s: DK.lip, h: 1.6, L: 24 }]),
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
    blurb: 'Over and under itself through the works, through the container canyon, up two hairpins and a drop over the boulders, a jump onto an aircraft carrier, and off its bow beside a jet taking off, back to the quay.',
    // a drawn map (x east, z south) that passes over and under itself (layers). The harbour heights are ground (the sea
    // bed under the carrier); the decks, ramps and jumps come from gen.at
    gen: { landmarks: 'industrial', setpieces: ['bridges', 'containerYard', 'craneLift', 'carrier', 'carPark', 'hangar', 'hangarHall', 'harbourEdge', 'sideDress'], half: 4.4, clearRoad: true, rivalLipStraight: true, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1,
      path: [[-175, 0, 2], [-140, 0, 3], [-100, 0, 7], [-75, 0, 8.5], [-45, 0, 8.5], [-10, 0, 8], [45, 0, 9], [82, -15, 11], [95, -50, 13], [82, -85, 15], [45, -100, 16], [8, -85, 17], [-5, -50, 18], [-5, -20, 18], [-5, 20, 13], [-5, 60, 6], [10, 100, 5], [45, 122, 5], [100, 125, 6], [150, 125, 9], [200, 125, 7], [270, 125, 7], [300, 125, 5], [340, 122, 5], [380, 110, 6], [410, 85, 7], [428, 45, 9], [432, 0, 11], [430, -40, 13], [420, -68, 14.5], [400, -82, 15.5], [378, -75, 16], [370, -50, 16.5], [368, -30, 17], [358, -8, 17.5], [338, -2, 18], [320, -14, 18.5], [315, -40, 19], [316, -80, 21], [308, -115, 23], [288, -140, 24], [258, -150, 25], [236, -140, 25], [224, -118, 25], [221, -95, 24.6], [221, -75, 22], [221, -45, 18.4], [220, -15, 16], [220, 20, 15], [220, 70, 15], [220, 125, 16], [222, 200, 9], [240, 255, 3], [290, 285, 2], [380, 288, 2], [460, 285, 2], [505, 305, 2], [520, 350, 5], [495, 392, 2], [455, 395, 2], [430, 395, -7], [385, 395, -7], [335, 390, -7], [285, 400, -7], [238, 395, -7], [175, 395, -7], [130, 395, 2], [60, 395, 2], [20, 388, 2], [-5, 372, 2], [-30, 360, 3], [-51.2, 351.2, 4.2], [-60, 330, 5.5], [-51.2, 308.8, 6.8], [-30, 300, 8], [-8.8, 308.8, 9.2], [0, 330, 10.5], [-8.8, 351.2, 11.8], [-30, 360, 13], [-51.2, 351.2, 14.2], [-60, 330, 15.5], [-60, 290, 13], [-61, 230, 10], [-61, 210, 9], [-60.5, 160, 6.5], [-60, 110, 4], [-60, 60, 1], [-62, 20, -1.5], [-60, -15, -1.5], [-63, -50, 0], [-74, -82, 1]],
      at: {
        layers: true,
        surf: [[0, 'tarmac'], [1000, 'gravel'], [1622, 'tarmac']],
        themes: [[0, 'works'], [1000, 'hill'], [1622, 'tanks'], [1930, 'docks'], [2846, 'works']],
        level: [{ s0: 2186, s1: 2368, y: 15, rin: 182 }, { s0: 2388, s1: 2646, y: 12 }, { s0: 2672, s1: 2794, y: 11, rout: 122 }],
        lift: [{ s0: 122, s1: 164, h: 1.2, rout: 42 }, { s0: 888, s1: 954, h: 1.4, rout: 66 },
          // the jump over the boulders (a pit, the gap's trench): the road points down the hill (-0.12, the path's
          // heights), a 0.6 m kicker at the lip, and the far side a step of 1.6 m lower on the same slope for 30 m, so a car
          // of any speed lands at about the same small sink rate: jump_trial gives 6.7-7.6 from 50 to 140 km/h, 0.8 s in the
          // air, landing 11-33 m out. Before, a raised flat lip over a slope
          // that flattened into a valley dropped fast cars 10 m onto level ground
          { s0: 1622, s1: 1700, h: -1.6, rin: 0, rout: 50 },
          // a hump on the gravel climb before the hairpins (it was a hidden kicker, then one with a gap: you couldn't see it,
          // and the car leapt off nothing): a smooth crest, 1.2 m over 44 m, light at speed, called "crest"
          { s0: 1382, s1: 1426, h: 1.2, rin: 22, rout: 22 },
          { s0: 2080, s1: 2114, h: 1.3, rin: 17, rout: 17 }, { s0: 2370, s1: 2440, h: 3.5, rout: 70 }],
        kick: [{ s: 102, h: 1.6, L: 20 }, { s: 496, h: 1.6, L: 14 }, { s: 868, h: 1.4, L: 22 }, { s: 1612, h: 0.6, L: 12 }, { s: 2368, h: 2.4, L: 20 }, { s: 2646, h: 2, L: 30 }],
        gap: [{ s: 102, len: 20 }, { s: 496, len: 20 }, { s: 868, len: 20, trench: 4 }, { s: 1612, len: 10, trench: 4 }, { s: 2368, len: 20 }, { s: 2646, len: 26 }],
        pads: [{ x: 303.5, z: 395, yaw: -1.5708, w: 20, len: 272, y: 12 }],
        // decks that never fade (layersStep): the bridge over the container canyon (you are under it a moment; Hanno: no
        // need to see through it). The car park's spiral still fades: you drive 84 m under it
        solidDecks: [1798],
        racks: [1652, 1790],
        // where the set pieces go (c2_landmarks): the container canyon, the crane over its pit, the carrier, the car park, the hall
        canyon: [678, 860], crane: 868, carrier: { s0: 2368, s1: 2646, x0: 167.5, x1: 439.5, z: 395, jets: [381, 409], bank: 2190 }, // bank: where the banked pair is over you, diving into the right-hander before the jetty (airStep)
        hangar: { s: 3185, side: 1, gap: 32 }, // after the spiral, on the left: a hangar with a bomber's nose out of its doors
        flats: [{ x: -114.6, z: 239.5, yaw: -3.128, hx: 36, hz: 37, y: 10.38, ease: 10 }, { x: -60.5, z: 160, yaw: 3.1316, hx: 21, hz: 50.5, y: 6.44, slope: -0.0493, ease: 6 }, { x: -61, z: 218, yaw: 3.1316, hx: 14, hz: 8, y: 9.3, slope: -0.0493, ease: 4 }], // its floor (the hangar's middle; hx across the road, hz along it)
        // and the drive-through hangar's: its floor's plane, 0.2 m under it, so no ground shows through, and its apron's
        crests: [1404, 2096], // the hump on the gravel climb (lift 1382-1426) and the one on the quay by the basin (lift 2080-2114): called "crest"
        calls: [[3438, 3504]], // the last bend before the finish, too gentle for the geometry to call: called all the same
        // railings, not striped parapets: a 1.2 m shoulder either side of every deck out to a steel railing (bridges), and
        // solid walks over the concrete beside every raised stretch, so a car on what looks solid doesn't fall through it:
        // the J2 walls, the crane pit, the drop, the jetty and the carrier's stern ramps, the bow ramp and the quay landing,
        // and the car park's ramp from where it leaves the ground to its deck (railed from there: SETPIECES.carPark)
        deckWalk: 1.2,
        walks: [{ s0: 404, s1: 496, w: 1.2 }, { s0: 846, s1: 954, w: 1.8 }, { s0: 1572, s1: 1612, w: 1.8 }, { s0: 2186, s1: 2448, w: 1.8 }, { s0: 2614, s1: 2792, w: 1.8 }, { s0: 3004, s1: 3028, w: 1.2 }, { s0: 3196, s1: 3212, w: 8.6 }],
        walls: [[476, 496]], // railings (deckWalk) where the ground falls away beside the J2 take-off ramp (before 476 it is level with the road: railings there stood in the yard)
        carpark: { x: -30, z: 330, r: 30 }, drop: 1612,
        // the hangar you drive through on the run home (SETPIECES.hangarHall): door a to door b, a straight taxiway (wide)
        // between jets parked at an angle along the walls, out of the way [x, z, heading, type]. None across it (jets: the
        // switchback round two noses went, version 8)
        hall: { a: [-61, 210], b: [-60, 110], w: 40, h: 12, door: [11, 9], apron: 16, jets: [], props: [[-48.5, 196, -Math.PI / 2 - 0.6, 'raptor'], [-48.5, 181, -Math.PI / 2 - 0.6, 'delta'], [-72.5, 150, Math.PI / 2 + 0.6, 'raptor'], [-72.5, 135, Math.PI / 2 + 0.6, 'delta']] }, // (2026-12-05: 100 m; two jets on the right by the way in, two on the left near the way out)
        wide: [{ s0: 3222, s1: 3306, half: 7, rin: 10, rout: 10 }],
        bare: [[3196, 3312]], // no road drawn in the hangar or on its apron: their grey floor
        water: { y: -2, bed: 6, polys: [[[152, 294.3], [299.9, 294.3], [310.3, 295.6], [320.7, 296.2], [330.9, 296.3], [341.1, 296.1], [351.2, 295.8], [361.1, 295.4], [371.1, 295.1], [381, 295], [391.3, 294.6], [401.5, 293.9], [411.5, 292.9], [421.4, 291.9], [431.2, 291.1], [440.9, 290.7], [450.3, 290.8], [459.3, 292], [468.7, 294.1], [477.7, 296.8], [486.2, 300.2], [493.9, 304.6], [500.1, 310.1], [505.1, 317.1], [509, 325.2], [511.7, 333.8], [513.1, 342.5], [760, 342.5], [760, 1000], [152, 1000]]] },
      } } },
  { id: 'alpine-lift', name: 'Alpine Lift', mode: 'rally', biome: 'taiga', seed: 7311, tod: 0, weather: 'clear', maxPlayers: 5,
    light: { day: { sun: 1.05, hemi: 0.62, bounce: '#8796a6', bounceK: 0.5, exp: 0.9, con: 1.06, tint: [0.98, 1, 1.03] } }, // wide white runs: less fill than the biome's snow, so the slopes keep their shading
    blurb: 'Dropped by helicopter onto the top of the mountain: through an S-bend and a jump over the alm, down a black run, over the gondolas, through the mountain village, over the railway, down the slalom slope and through the valley town, past the speed camera to the airfield, then a helicopter up to the ski-flying hill.',
    // a drawn map (x east, z south) in two pieces: the mountain down to the airfield, and after the helicopter flight
    // (gen.at.flight) the ski-flying hill. Metres in gen.at count along both (the second from 2356)
    gen: { landmarks: 'alpine', setpieces: ['heliStart', 'flight', 'skiJump', 'alm', 'blackRun', 'gondola', 'railway', 'skiRace', 'speedCam', 'airfield', 'skiHill'], half: 4.4, clearRoad: true, gvyMin: -60, jumps: 0, crests: 0, canyons: 0, villages: 0, relief: 1, runout: 20,
      path: [[-235.64, -412.81, 98.56], [-232.81, -409.98, 98.44], [-229.98, -407.16, 98.32], [-227.15, -404.33, 98.2], [-224.32, -401.5, 98.07], [-221.49, -398.67, 97.95], [-218.67, -395.84, 97.84], [-215.84, -393.01, 97.72], [-213.01, -390.19, 97.6], [-210.18, -387.36, 97.48], [-207.35, -384.53, 97.36], [-204.52, -381.7, 97.23], [-201.7, -378.87, 97.11], [-198.87, -376.04, 96.97], [-196.04, -373.21, 96.81], [-193.21, -370.39, 96.63], [-190.38, -367.56, 96.43], [-187.55, -364.73, 96.21], [-184.72, -361.9, 95.95], [-181.9, -359.07, 95.68], [-179.07, -356.24, 95.39], [-176.24, -353.42, 95.08], [-173.41, -350.59, 94.77], [-170.58, -347.76, 94.45], [-167.75, -344.93, 94.12], [-164.93, -342.1, 93.8], [-162.44, -339.04, 93.48], [-160.64, -335.54, 93.18], [-159.61, -331.74, 92.86], [-159.37, -327.81, 92.55], [-159.95, -323.92, 92.23], [-161.31, -320.22, 91.91], [-163.41, -316.89, 91.59], [-166.15, -314.06, 91.29], [-168.45, -312.13, 91.04], [-170.75, -310.21, 90.81], [-173.48, -307.38, 90.49], [-175.58, -304.04, 90.17], [-176.95, -300.35, 89.86], [-177.53, -296.45, 89.54], [-177.29, -292.52, 89.24], [-176.25, -288.73, 88.92], [-174.45, -285.22, 88.6], [-171.97, -282.17, 88.29], [-169.26, -279.45, 87.98], [-166.55, -276.74, 87.67], [-163.84, -274.03, 87.37], [-161.13, -271.32, 87.07], [-158.42, -268.61, 86.75], [-155.71, -265.9, 86.45], [-153, -263.19, 86.14], [-150.29, -260.48, 85.8], [-147.58, -257.77, 85.45], [-144.86, -255.06, 85.07], [-142.15, -252.35, 84.64], [-139.44, -249.64, 84.2], [-136.62, -246.81, 83.71], [-133.79, -243.98, 83.2], [-130.96, -241.15, 82.66], [-128.13, -238.32, 82.14], [-125.3, -235.5, 81.63], [-122.47, -232.67, 81.11], [-119.64, -229.84, 80.6], [-116.82, -227.01, 80.08], [-113.99, -224.18, 79.56], [-111.16, -221.35, 79.02], [-108.33, -218.53, 78.5], [-105.5, -215.7, 77.99], [-102.67, -212.87, 77.47], [-99.85, -210.04, 76.96], [-97.02, -207.21, 76.44], [-94.19, -204.38, 75.93], [-91.36, -201.56, 75.39], [-88.53, -198.73, 74.91], [-85.7, -195.9, 74.44], [-82.88, -193.07, 74], [-80.05, -190.24, 73.59], [-77.09, -187.65, 73.2], [-73.83, -185.47, 72.83], [-70.31, -183.73, 72.48], [-66.59, -182.47, 72.16], [-62.74, -181.71, 71.83], [-58.82, -181.45, 71.49], [-54.9, -181.71, 71.15], [-51.05, -182.47, 70.81], [-48.15, -183.25, 70.56], [-45.25, -184.02, 70.32], [-41.4, -184.79, 69.98], [-37.48, -185.05, 69.64], [-33.56, -184.79, 69.3], [-29.71, -184.02, 68.98], [-25.99, -182.76, 68.65], [-22.47, -181.03, 68.31], [-19.21, -178.84, 67.97], [-16.25, -176.25, 67.63], [-13.53, -173.53, 67.31], [-10.81, -170.81, 67], [-8.1, -168.1, 66.66], [-5.38, -165.38, 66.34], [-2.66, -162.66, 66], [0.06, -159.94, 65.68], [2.78, -157.22, 65.34], [5.5, -154.5, 65.02], [8.22, -151.78, 64.7], [10.94, -149.06, 64.37], [13.66, -146.34, 64.05], [16.38, -143.62, 63.71], [19.1, -140.9, 63.39], [26.17, -133.83, 62.53], [33.24, -126.76, 61.71], [40.31, -119.69, 60.91], [47.3, -112.53, 60.1], [54.17, -105.27, 59.31], [61.3, -98.26, 58.52], [68.97, -91.86, 57.79], [76.04, -84.79, 57.49], [83.11, -77.71, 57.19], [90.18, -70.64, 56.89], [94.9, -67, 56.5], [103, -61.1, 55.98], [111.5, -55.9, 55.57], [120.5, -51.5, 55.21], [130.1, -48.9, 54.88], [140.1, -48.4, 54.58], [150.1, -49.1, 54.32], [160.1, -49.9, 54.09], [170.1, -50.1, 53.89], [180, -50.7, 53.68], [190, -51.1, 53.48], [200, -50.7, 53.27], [209.9, -49.2, 53.06], [219.7, -47.3, 52.84], [229.5, -45, 52.63], [239.1, -42.4, 52.41], [248.6, -39.3, 52.18], [257.9, -35.5, 51.96], [266.6, -30.6, 51.73], [274.2, -24.1, 51.5], [280.6, -16.4, 51.27], [285.8, -7.9, 51.03], [289.4, 1.4, 50.79], [289.7, 11.3, 50.55], [285.5, 20.3, 50.31], [278.9, 27.8, 50.06], [271.1, 34.1, 49.81], [262.4, 39, 49.56], [252.8, 41.5, 49.31], [242.8, 41.2, 49.05], [232.9, 39.7, 48.79], [223.1, 37.8, 48.52], [213.3, 35.9, 48.26], [203.4, 34.8, 47.99], [193.4, 35.2, 47.72], [183.5, 36.6, 47.45], [173.7, 38.6, 47.17], [164, 41.2, 46.89], [154.6, 44.5, 46.61], [145.5, 48.7, 46.32], [137.1, 54.1, 46.03], [129.6, 60.7, 45.74], [123, 68.2, 45.45], [117.4, 76.5, 45.15], [112.8, 85.4, 44.86], [110.1, 95, 44.55], [108.9, 104.9, 44.24], [108.2, 114.9, 43.92], [107.1, 124.8, 43.58], [104.8, 134.5, 43.24], [102, 144.1, 42.9], [98.5, 153.5, 42.54], [93.5, 162.1, 42.17], [86.5, 169.2, 41.79], [78.2, 174.7, 41.41], [69, 178.8, 41.02], [59.4, 181.5, 40.61], [49.5, 182.2, 40.19], [39.5, 181.6, 39.76], [29.5, 180.6, 39.31], [19.6, 180, 38.85], [9.6, 179.6, 38.38], [-0.4, 179.2, 37.89], [-10.4, 178.9, 37.35], [-20.4, 179, 36.72], [-30.4, 179.2, 36.01], [-40.4, 180.1, 35.23], [-49.6, 183.8, 34.39], [-57.9, 189.4, 33.49], [-65.2, 196.3, 32.53], [-71.1, 204.3, 31.51], [-75.1, 213.4, 30.41], [-77.8, 223.1, 29.27], [-79.3, 233, 28.12], [-79.6, 243, 26.97], [-78.5, 252.9, 25.82], [-74.8, 262.1, 24.67], [-68.5, 269.9, 23.52], [-61.5, 277, 22.37], [-54.5, 284.2, 21.22], [-48.4, 292.1, 20.07], [-46.1, 301.6, 18.92], [-49.9, 310.8, 17.77], [-56.2, 318.6, 16.62], [-63, 325.9, 15.47], [-69.5, 333.5, 14.32], [-74.4, 342.1, 13.17], [-74.1, 352, 12.02], [-69.8, 360.9, 10.87], [-64.5, 369.4, 9.72], [-60.2, 378.5, 8.57], [-61.3, 388.1, 7.42], [-67.6, 395.8, 6.27], [-75.5, 401.9, 5.12], [-84, 407.1, 4.01], [-92.9, 411.7, 3.09], [-102, 415.9, 2.35], [-150, 425, 2.2], [-210, 430, 2.02], [-260, 400, 1.85], [-320, 430, 1.64], [-380, 405, 1.45], [-440, 445, 1.23], [-500, 410, 1.02], [-560, 440, 0.82], [-630, 460, 0.6], [-636.49, 461.53, 0.6], [-643.04, 462.76, 0.6], [-649.64, 463.69, 0.6], [-656.28, 464.3, 0.6], [-662.94, 464.61, 0.6], [-669.61, 464.61, 0.6], [-679.61, 464.61, 0.6], [-689.61, 464.61, 0.6], [-699.61, 464.61, 0.6], [-709.61, 464.61, 0.6], [-719.61, 464.61, 0.6], [-729.61, 464.61, 0.6], [-739.61, 464.61, 0.6], [-749.61, 464.61, 0.6], [-759.61, 464.61, 0.6], [-769.61, 464.61, 0.6], [-779.61, 464.61, 0.6], [-789.61, 464.61, 0.6], [-799.61, 464.61, 0.6], [-809.61, 464.61, 0.6], [-819.61, 464.61, 0.6], [-829.61, 464.61, 0.6], [-839.61, 464.61, 0.6], [-849.61, 464.61, 0.6], [-859.61, 464.61, 0.6], [-869.61, 464.61, 0.6], [-879.61, 464.61, 0.6], [-889.61, 464.61, 0.6], [-899.61, 464.61, 0.6], [-909.61, 464.61, 0.6]],
      // the ski-flying hill, drawn by a formula (2026-12-04): a 40° inrun, an arc of 95 m into a short steep kicker
      // (gen.at.kick at the lip: 1.5 m over 14 m, 11° up), and a landing hill that follows the flight: at every distance
      // it is the flight curve of the speed that lands there, less a tenth of slope, so every jump from 20 to 225 m
      // lands at about 5.8, and a flat-out one (the gate's 52 m/s) flies 225 m in 4.8 s
      path2: [[-650, -790, 332.25], [-650, -785, 332.25], [-650, -780, 332.25], [-650, -775, 332.25], [-650, -770, 332.25], [-650, -765, 331.49], [-650, -760, 329.21], [-650, -755, 325.45], [-650, -750, 321.2], [-650, -745, 316.95], [-650, -740, 312.7], [-650, -735, 308.45], [-650, -730, 304.2], [-650, -725, 299.95], [-650, -720, 295.7], [-650, -715, 291.45], [-650, -710, 287.2], [-650, -705, 282.95], [-650, -700, 278.7], [-650, -695, 274.45], [-650, -690, 270.2], [-650, -685, 265.95], [-650, -680, 261.7], [-650, -675, 257.45], [-650, -670, 253.2], [-650, -665, 248.95], [-650, -660, 244.7], [-650, -655, 240.45], [-650, -650, 236.2], [-650, -645, 231.95], [-650, -640, 227.7], [-650, -635, 223.45], [-650, -630, 219.34], [-650, -625, 215.74], [-650, -620, 212.6], [-650, -615, 209.87], [-650, -610, 207.51], [-650, -605, 205.49], [-650, -600, 203.8], [-650, -595, 202.4], [-650, -590, 201.3], [-650, -585, 200.47], [-650, -580, 199.92], [-650, -575, 199.63], [-650, -570, 199.58], [-650, -565, 199.58], [-650, -560, 199.58], [-650, -555, 199.67], [-650, -550, 200.07], [-650, -545, 200.39], [-650, -540, 200.65], [-650, -535, 200.84], [-650, -530, 200.95], [-650, -525, 200.99], [-650, -520, 200.96], [-650, -515, 200.84], [-650, -510, 200.66], [-650, -505, 200.39], [-650, -500, 200.05], [-650, -495, 199.62], [-650, -490, 199.12], [-650, -485, 198.54], [-650, -480, 197.87], [-650, -475, 197.12], [-650, -470, 196.28], [-650, -465, 195.36], [-650, -460, 194.36], [-650, -455, 193.27], [-650, -450, 192.08], [-650, -445, 190.81], [-650, -440, 189.45], [-650, -435, 188], [-650, -430, 186.46], [-650, -425, 184.82], [-650, -420, 183.09], [-650, -415, 181.26], [-650, -410, 179.33], [-650, -405, 177.31], [-650, -400, 175.19], [-650, -395, 172.97], [-650, -390, 170.64], [-650, -385, 168.22], [-650, -380, 165.69], [-650, -375, 163.06], [-650, -370, 160.32], [-650, -365, 157.47], [-650, -360, 154.52], [-650, -355, 151.45], [-650, -350, 148.28], [-650, -345, 144.99], [-650, -340, 141.59], [-650, -335, 138.07], [-650, -330, 134.44], [-650, -325, 130.7], [-650, -320, 126.83], [-650, -315, 122.84], [-650, -310, 118.75], [-650, -305, 114.74], [-650, -300, 110.9], [-650, -295, 107.23], [-650, -290, 103.74], [-650, -285, 100.42], [-650, -280, 97.27], [-650, -275, 94.29], [-650, -270, 91.48], [-650, -265, 88.85], [-650, -260, 86.39], [-650, -255, 84.1], [-650, -250, 81.98], [-650, -245, 80.04], [-650, -240, 78.26], [-650, -235, 76.66], [-650, -230, 75.24], [-650, -225, 73.98], [-650, -220, 72.89], [-650, -215, 71.98], [-650, -210, 71.24], [-650, -205, 70.67], [-650, -200, 70.28], [-650, -195, 70.06], [-650, -190, 70], [-650, -185, 70], [-650, -180, 70], [-650, -175, 70], [-650, -170, 70], [-650, -165, 70], [-650, -160, 70], [-650, -155, 70], [-650, -150, 70], [-650, -145, 70], [-650, -140, 70], [-650, -135, 70], [-650, -130, 70], [-650, -125, 70], [-650, -120, 70], [-650, -115, 70]],
      at: {
        roadStyle: 'alpine', // the road's own look: a groomed piste, snowy margins (c4_alpine)
        verge: '#dfe5e8', rockFaces: { from: 0.8, full: 0.62, cols: ['#6f7376', '#8a8a87', '#7b7f82', '#9a978f'] }, // ploughed snow by the road, bare rock on the steep faces (c_world)
        surf: [[0, 'snow'], [588, 'tarmac'], [1086, 'snow'], [1544, 'tarmac'], [2356, 'ice'], [2594, 'snow']], // the inrun is an icy track, like a real ski jump's
        white: { col: '#f4f7f9', flat: 0.98, steep: 0.95 }, // the ski-flying hill is white from the top to the pit
        wide: [{ s0: 0, s1: 508, half: 6.5, rin: 2, rout: 40 }, { s0: 1226, s1: 1482, half: 7, rin: 30, rout: 30 }, { s0: 2356, s1: 2592, half: 7.5, rin: 2, rout: 2 }, { s0: 2594, s1: 9999, half: 14, rin: 2, rout: 2 }],
        heliStart: { s: 62, row: 24, lat: 4.2 },
        flight: { T: 9, gap: 3.4, dropGap: 3 },
        finishGate: 5.2, // half the gate in the middle of the wide pit: you have to drive through it (m)
        flats: [{ x: -792, z: 511, yaw: -1.5708, hx: 30, hz: 134, y: 0.60, ease: 14 }], // the airfield's apron
        kick: [{ s: 216, h: 1.3, L: 18 }, { s: 418, h: 1.4, L: 18 }, { s: 1126, h: 1.4, L: 16 }, { s: 2590, h: 1.5, L: 14 }],
        gap: [{ s: 216, len: 14, trench: 6 }, { s: 418, len: 16, trench: 8 }, { s: 1126, len: 15, trench: 7 }, { s: 2590, len: 4 }],
        music: [{ x: -133, z: -243, r: 150 }],
        skiJump: { lip: 2590, inrun: 218, vmax: 52, hs: 300, board: [-626, -155, 3.1416] },
        mountains: { rise: 0.5, amp: 80 },
        marks: { alm: 216, gond: 418, village: 588, villageEnd: 964, train: 1126, slope: 1226, straight: 1482, town: 1584, townEnd: 2082, air: 2112, cam: 2202, pickup: 2356, lip: 2590, finishArea: 2986 }, // where things are along the road, for the set pieces (c4_alpine)
      } } },
];
// medal times (seconds): [gold, silver, bronze]. From a scripted test driver's run on each stage (most golds set by hand
// since): gold beats it by 10%, silver matches it (gold / 0.9), bronze is 15 s after silver, or 20% slower
// where that is tighter (the short stages). Until 2026-12-09 bronze was always 20% slower: on the long stages 25-31 s
// after silver, nearly free (Hanno)
const MEDALS = {
  'col-du-ciel': [120, 134, 149],
  'harbour-gymkhana': [102, 113, 128], // gold 1:42 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive Cuneo 103.5 s
  'kuusi-jumps': [90, 100, 115], // gold 1:30 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'olive-terraces': [90, 100, 115], // gold 1:30 (set by hand, Hanno, 2026-12-09: the leaders were at 82-84, 14% under the old 97, and every new lead was held by held.js's gold rule); silver gold / 0.9, bronze 15 s after silver
  'hairpin-ladder': [105, 117, 132], // gold 1:45 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'snowbound': [110, 122, 137], // gold 1:50 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'night-pines': [88, 98, 113], // gold 1:28 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'autumn-ford': [76, 84, 99], // gold 1:16 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'vineyard-villages': [60, 66, 80],
  'coastal-tarmac': [56, 62, 74], // gold 0:56 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze silver × 1.2 (tighter than 15 s after it)
  'mud-valley': [68, 76, 91], // gold 1:08 (set by hand)
  'super-special': [49, 55, 66],
  'marathon': [108, 120, 135], // gold 1:48 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'blind-crests': [98, 109, 124], // gold 1:38 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver
  'pedal-to-the-metal': [138, 153, 168], // gold 2:18 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; test driver 177 s; scaled like the others (their silver is ~0.84 of its time)
  // from tools/autodrive.js with the Cuneo (circuit: best lap 84.2 s), scaled the same way
  'quiet-park': [72, 80, 95], // gold 1:12 (set by hand, Hanno), the others scaled with it
  'iron-works': [78, 87, 102], // gold 1:18 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive Cuneo 82.7 s
  'everglades': [102, 113, 128], // gold 1:42 (set by hand, Hanno, 2026-12-09; 1:31 before, from version 4's autodrive Cuneo 119.9 s), silver gold / 0.9, bronze 15 s after silver
  'sakura-pass': [76, 84, 99], // gold 1:16 (set by hand, Hanno, 2026-12-08; 1:20 earlier that day, 1:19 before version 3), silver gold / 0.9, bronze 15 s after silver; longer straight after the torii jump (version 2; version 3 another 36 m: autodrive Cuneo 87.4 -> 88.4 s, Meridian 86.1 -> 87.1 s, k 1.8 l1 0.4)
  'frozen-lake': [116, 129, 144], // gold 1:56 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive Cuneo 128.9 s
  'raemistrasse': [65, 72, 86], // gold 1:05 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze silver × 1.2 (tighter than 15 s after it); autodrive Cuneo 68.7 s with the trams out of the way. The trams keep their own pace (ZH_TRAM.pace)
  'dakar-dunes': [90, 100, 115], // gold 1:30 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive Cuneo 109.1 s (2.5 km, version 3)
  'carrier-run': [130, 144, 159], // gold 2:10 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive 146.8 s (3.6 km, version 7: the hangar's switchback)
  'alpine-lift': [122, 136, 151], // gold 2:02 (set by hand, Hanno, 2026-12-07), silver gold / 0.9, bronze 15 s after silver; autodrive Cuneo 143.2 s (l1 0.8) incl. the 9 s flight
};
// the bronzes before 2026-12-09 (MEDALS' bronze tightened then): a stage your campaign time beat under them stays
// beaten (CAMP.done), so the stages and cars it opened stay open; its medal is only the new one's
const BRONZE_WAS = { 'col-du-ciel': 160, 'harbour-gymkhana': 136, 'kuusi-jumps': 120, 'olive-terraces': 120, 'hairpin-ladder': 140, 'snowbound': 146, 'night-pines': 118, 'autumn-ford': 101, 'marathon': 144, 'blind-crests': 131, 'pedal-to-the-metal': 184, 'quiet-park': 96, 'iron-works': 104, 'sakura-pass': 101, 'frozen-lake': 155, 'dakar-dunes': 120, 'carrier-run': 173, 'alpine-lift': 163 };
// stages for online races only (mpOnly: no campaign, medals, ghosts or leaderboard, noBoard). After MEDALS on purpose:
// server/stages.js takes the stages listed before MEDALS as the ones with boards, each with its medals; these have neither
STAGES.push(
  // Meltdown, an obstacle course (c9_meltdown.js builds it): the foundry over a lake of lava; its obstacles run on the
  // race's clock, so every screen sees them alike
  { id: 'meltdown', name: 'Meltdown', mode: 'rally', biome: 'foundry', seed: 6611, tod: 1, weather: 'clear', mpOnly: true, noBoard: true, maxPlayers: 12,
    blurb: 'A party race for your room: across a foundry on a lake of lava, past wrecking balls, a sweeper, a hammer over a jump, a wall of doors that may or may not open, flame vents, presses, a pinball field, hatches that open under you, two turntables and a fan. Knock each other off; the lava does the rest.',
    gen: MD_GEN }
);
const STAGE_BY_ID = Object.fromEntries(STAGES.map(s => [s.id, s]));
// the campaign: every stage in the order you play it, season by season. Bronze on a stage unlocks the next one;
// the random stage opens when all are beaten (g9_campaign)
const SEASONS = [
  { key: 'summer', name: 'Summer', stages: ['olive-terraces', 'vineyard-villages', 'coastal-tarmac', 'super-special', 'hairpin-ladder', 'blind-crests', 'pedal-to-the-metal'] },
  { key: 'autumn', name: 'Autumn', stages: ['autumn-ford', 'mud-valley', 'kuusi-jumps', 'harbour-gymkhana', 'marathon', 'raemistrasse'] },
  { key: 'winter', name: 'Winter', stages: ['snowbound', 'night-pines', 'frozen-lake', 'col-du-ciel', 'alpine-lift'] },
  { key: 'spring', name: 'Spring', stages: ['sakura-pass', 'quiet-park', 'iron-works', 'carrier-run', 'everglades'] }, // Everglades joined spring when the Florida season went (2026-12-05)
  { key: 'desert', name: 'Desert', stages: ['dakar-dunes'] },
];
const CAMPAIGN = SEASONS.flatMap(s => s.stages);
// stages for online races only (mpOnly): in the Multiplayer tab ahead of the rest, started only in a room (g7_multi)
const MP_ONLY = STAGES.filter(s => s.mpOnly).map(s => s.id);
