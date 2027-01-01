// Championship Tour data: 4 rival skips at 4 venues, climbed in order.
// Each skip is a real AI personality — guard/takeout tendencies feed the
// shot caller, error rates feed delivery accuracy, sweep skill feeds the
// brooms — and each venue bends the ice (condition bias, ribbon load and a
export const SKIPS = [
  {
    id: 'sigrid',
    name: 'SIGRID FROST',
    short: 'SIGRID',
    title: 'The Glacier Wall',
    styleLabel: 'Patient guard-builder',
    blurb: 'Hides her shot stone behind guards and punishes loose draws.',
    accent: '#7fe3f0',
    // AI style parameters, shown on the tour map and used for real.
    guard: 0.80,      // chance to guard instead of drawing when counting
    takeout: 0.45,    // chance to take out an open shot stone
    difficulty: { aiAimError: 26, aiWeightError: 0.045, aiSweepSkill: 0.55 },
    lines: {
      start: [
        'Sigrid Frost: “The ice remembers every lazy stone.”',
        'Sigrid Frost: “Build your guard. I will build mine taller.”',
        'Sigrid Frost: “Northern ice rewards patience, Ember.”',
      ],
      rivalScores: [
        'Sigrid Frost: “There. Quiet, patient, counted.”',
        'Sigrid Frost: “You chased the button. I owned the house.”',
      ],
      emberScores: [
        'Sigrid Frost: “Hmph. The aurora favours you — this end.”',
        'Sigrid Frost: “Take it. I keep the hammer and my temper.”',
      ],
      blank: ['Sigrid Frost: “A blank end. Nobody blinks first.”'],
      win: 'Sigrid Frost: “The wall holds. Come back when your guards grow up.”',
      lose: 'Sigrid Frost: “Well thrown. The fjord lets you pass — this time.”',
    },
  },
  {
    id: 'anders',
    name: 'ANDERS HOLT',
    short: 'ANDERS',
    title: 'The Harbour Hammer',
    styleLabel: 'Takeout artist',
    blurb: 'Hits everything that sits still. Leave a stone open and it is gone.',
    accent: '#ffb454',
    guard: 0.25,
    takeout: 0.94,
    difficulty: { aiAimError: 19, aiWeightError: 0.035, aiSweepSkill: 0.70 },
    lines: {
      start: [
        'Anders Holt: “I did not sail here to draw, Ember.”',
        'Anders Holt: “Granite sounds best at full pace.”',
        'Anders Holt: “Hide your stones. I brought the hammer.”',
      ],
      rivalScores: [
        'Anders Holt: “Cleared the harbour. Count what is left.”',
        'Anders Holt: “That is how a takeout earns its supper.”',
      ],
      emberScores: [
        'Anders Holt: “Cheeky. I will hit it harder next end.”',
        'Anders Holt: “Fine stone. Shame it will not survive the next one.”',
      ],
      blank: ['Anders Holt: “A blank? Cowardice, both of us.”'],
      win: 'Anders Holt: “The harbour is mine. Mind the lighthouse on your way out.”',
      lose: 'Anders Holt: “You out-hit the Hammer. The village road is open.”',
    },
  },
  {
    id: 'yuna',
    name: 'YUNA PARK',
    short: 'YUNA',
    title: 'The Lantern Surgeon',
    styleLabel: 'Draw & freeze specialist',
    blurb: 'Feather-weight draws, frozen to the button. Almost never misses her line.',
    accent: '#ff9ecb',
    guard: 0.45,
    takeout: 0.62,
    difficulty: { aiAimError: 14, aiWeightError: 0.026, aiSweepSkill: 0.82 },
    lines: {
      start: [
        'Yuna Park: “Weight is a whisper, Ember. Listen.”',
        'Yuna Park: “I do not chase stones. I place them.”',
        'Yuna Park: “The lanterns show every flaw in your line.”',
      ],
      rivalScores: [
        'Yuna Park: “Frozen. Exactly where the diagram said.”',
        'Yuna Park: “Precision is just patience with better aim.”',
      ],
      emberScores: [
        'Yuna Park: “A lovely draw. I shall borrow that line.”',
        'Yuna Park: “You read the warm ribbon. Noted.”',
      ],
      blank: ['Yuna Park: “Blank. A clean page, then.”'],
      win: 'Yuna Park: “Surgery complete. The Crown can wait for you.”',
      lose: 'Yuna Park: “Flawless. Ingrid is watching from the Crown — go.”',
    },
  },
  {
    id: 'ingrid',
    name: 'INGRID SOLBERG',
    short: 'INGRID',
    title: 'The Aurora Queen',
    styleLabel: 'Complete champion',
    blurb: 'Guards, hits and draws at championship weight.',
    accent: '#ffc440',
    guard: 0.62,
    takeout: 0.88,
    difficulty: { aiAimError: 9, aiWeightError: 0.016, aiSweepSkill: 0.92 },
    lines: {
      start: [
        'Ingrid Solberg: “The Crown has seen a hundred challengers, Ember.”',
        'Ingrid Solberg: “When the storm end comes, I am already home.”',
        'Ingrid Solberg: “Show me a stone worthy of the aurora.”',
      ],
      rivalScores: [
        'Ingrid Solberg: “The Crown counts what it pleases.”',
        'Ingrid Solberg: “Championship weight. Remember the sound.”',
      ],
      emberScores: [
        'Ingrid Solberg: “Ah — a challenger at last.”',
        'Ingrid Solberg: “Take the end. The trophy is heavier.”',
      ],
      blank: ['Ingrid Solberg: “Blank. Even queens wait for the storm.”'],
      win: 'Ingrid Solberg: “The Crown stays. Return when the storm knows your name.”',
      lose: 'Ingrid Solberg: “The aurora crowns a new champion. Well played, Ember.”',
    },
  },
];
export const VENUES = [
  {
    id: 'fjordlight',
    name: 'FJORDLIGHT RINK',
    place: 'Fjordlight village sheet',
    scenery: 'fjord',
    accent: '#64e0b2',
    tint: 'rgba(64,224,178,0.05)',
    ends: 4,
    // Ice tendency: honest ice, one or two ribbons.
    iceMul: { friction: 1.0, curl: 1.0 },
    ribbonCount: [1, 2],
    ribbonWidth: 1.0,
    kindBias: null,
    note: 'Honest fjord ice · 1–2 aurora ribbons',
  },
  {
    id: 'harborlight',
    name: 'HARBORLIGHT ARENA',
    place: 'Under the harbour lighthouse',
    scenery: 'harbor',
    accent: '#ffb454',
    tint: 'rgba(255,180,84,0.05)',
    ends: 4,
    // Sea air softens the sheet: grippier, straighter, warm ribbons.
    iceMul: { friction: 1.06, curl: 0.92 },
    ribbonCount: [2, 2],
    ribbonWidth: 1.1,
    kindBias: 'warm',
    note: 'Sea-softened ice · warm ribbons grip and straighten',
  },
  {
    id: 'lantern',
    name: 'LANTERN VILLAGE ICE',
    place: 'Lantern-lit village pond',
    scenery: 'village',
    accent: '#ff9ecb',
    tint: 'rgba(255,140,200,0.05)',
    ends: 6,
    // Cold night ice: fast, curls late, cold ribbons.
    iceMul: { friction: 0.94, curl: 1.10 },
    ribbonCount: [2, 2],
    ribbonWidth: 1.15,
    kindBias: 'cold',
    note: 'Fast night ice · cold ribbons run long and bend late',
  },
  {
    id: 'crown',
    name: 'AURORA CROWN COLOSSEUM',
    place: 'The championship colosseum',
    scenery: 'crown',
    accent: '#ffc440',
    tint: 'rgba(120,255,190,0.06)',
    ends: 6,
    // Charged championship ice: three wide ribbons, big curl.
    iceMul: { friction: 0.97, curl: 1.14 },
    ribbonCount: [3, 3],
    ribbonWidth: 1.3,
    kindBias: null,
    note: 'Charged championship ice · 3 wide ribbons, storm-prone',
  },
];
// The Aurora Storm end: once per match a random end (never the first) the
// aurora breaks over the sheet. Ribbons widen and multiply, the whole sheet
// runs faster and curls harder — the aim preview simulates the same storm,
// so it is readable skill, and the banner/ticker call it before a stone moves.
export const STORM = {
  friction: 0.88,
  curl: 1.35,
  ribbonWidth: 1.7,
  extraRibbons: 1,
  label: 'AURORA STORM END',
};
