// Aurora House Curling — sheet geometry, teams and tuning constants.
// The whole game is drawn on a 1280x800 logical canvas and scaled to fit
// the window, so every coordinate below is in those logical pixels.

export const VIEW = { width: 1280, height: 800 };

export const SHEET = {
  left: 52,
  right: 1044,
  top: 158,
  bottom: 722,
  get centerY() { return (this.top + this.bottom) / 2; },
  get width() { return this.right - this.left; },
};

export const HOUSE = {
  x: 884,
  y: SHEET.centerY,
  rings: [150, 104, 60, 25], // outer (12ft), 8ft, 4ft, button
};

export const HACK = { x: 148, y: SHEET.centerY };
export const HOG_LINE_X = 646;   // a delivered stone must cross this to count
export const BACK_LINE_X = HOUSE.x + HOUSE.rings[0];
export const TEE_LINE_X = HOUSE.x;
export const CENTER_LINE_Y = SHEET.centerY;

export const STONE_RADIUS = 17;
export const STONES_PER_TEAM = 6;

export const TEAMS = [
  {
    id: 'ember',
    name: 'EMBER',
    short: 'EMB',
    handle: '#e5484d',
    handleDark: '#9e2b30',
    accent: '#ffb454',
    human: true,
  },
  {
    id: 'glacier',
    name: 'GLACIER',
    short: 'GLA',
    handle: '#1f9db4',
    handleDark: '#116b7c',
    accent: '#7fe3f0',
    human: false,
  },
];

// Ice physics tuning. Speeds are px/s, friction is a constant deceleration.
export const ICE = {
  friction: 56,          // px/s^2, a draw to the tee leaves at ~285 px/s
  sweptFriction: 0.60,   // sweeping multiplies friction by this
  sweptCurl: 0.42,       // ... and curl by this
  curlBase: 4.6,         // lateral accel at full speed, per unit of spin
  curlLate: 13.5,         // extra lateral accel as the stone slows (late curl)
  restitution: 0.94,     // stone-on-stone bounciness
  stopSpeed: 4,          // below this a stone is at rest
  minDelivery: 150,      // slowest release the weight meter can produce
  maxDelivery: 565,      // fastest (a firm takeout)
};

// Named weights shown on the meter, as fractions of the meter's travel.
export const WEIGHT_CALLS = [
  { id: 'guard', label: 'GUARD', at: 0.24, hint: 'stop in front of the house' },
  { id: 'draw', label: 'DRAW', at: 0.33, hint: 'come to rest on the tee' },
  { id: 'raise', label: 'RAISE', at: 0.47, hint: 'tap a stone deeper' },
  { id: 'takeout', label: 'TAKEOUT', at: 0.79, hint: 'remove a stone with pace' },
];

export const DIFFICULTIES = {
  club: { label: 'CLUB', aiAimError: 26, aiWeightError: 0.045, aiSweepSkill: 0.55 },
  pro: { label: 'PRO', aiAimError: 11, aiWeightError: 0.02, aiSweepSkill: 0.85 },
};

// Deterministic RNG so staged screenshot scenes and replays are stable.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
