// Neon Reef Pinball — every tuning number, colour and table measurement in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. The table itself is a portrait slab in the middle
// (x 404..896, y 40..688); the strips left and right of it hold the score and the rules.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = {
  radius: 11,
  gravity: 1500,
  maxSpeed: 1750,
  restitutionWall: 0.55,
  restitutionFlipper: 0.25,
};

export const TABLE = {
  left: 404,
  right: 896,
  top: 40,
  bottom: 688,
  // Plunger lane: the strip between the lane wall and the right wall.
  laneLeft: 862,
  laneTop: 132,
  ballRestY: 640,
  // The drain: a ball whose centre passes this line between the flippers is gone.
  drainY: 682,
  drainLeft: 500,
  drainRight: 762,
};

export const FLIPPER = {
  length: 84,
  // Left pivot (538, 612), right pivot (724, 612): tips rest 36 px apart, a ball wide.
  // The pivots sit directly under the slingshots' inner corners, and the inlanes feed
  // straight onto them; each outlane has a return guide that carries a slow ball down
  // onto its flipper, while a fast ball can still fly past it into the drain.
  leftPivot: { x: 538, y: 612 },
  rightPivot: { x: 724, y: 612 },
  restAngle: (30 * Math.PI) / 180, // tip down toward the drain
  activeAngle: (-30 * Math.PI) / 180, // tip swung up
  upSpeed: 26, // rad/s snapping up
  downSpeed: 9, // rad/s falling back
  radius: 9, // half-thickness of the flipper bat
};

export const PLUNGER = {
  minSpeed: 850,
  maxSpeed: 1750,
  chargeSeconds: 1.1,
  // A launch in this power band that threads the top gate is a skill shot.
  skillMin: 0.82,
  skillMax: 0.97,
  skillPoints: 1000,
};

export const BUMPER = {
  radius: 30,
  points: 100,
  litPoints: 250,
  kick: 780, // speed the bumper throws the ball away with, at least
};

export const SLING = { points: 50, kick: 420 };

/** Multiball: lock balls by riding the Coral Ramp. Two locked, the third ride starts it. */
export const MULTIBALL = {
  locksToStart: 2, // locked balls held before the starting ride
  balls: 3, // balls in play once it starts (the ridden ball + the locked ones)
  ballSaveSeconds: 8, // fresh ball save while multiball runs
  jackpotBase: 2500, // first jackpot of a multiball, on the ramp
  jackpotStep: 500, // each jackpot after the first grows by this much
};

/** Wizard mode: complete the four objectives on one ball and the table goes double. */
export const WIZARD = {
  durationSeconds: 20, // timed mode once it starts
  scoreFactor: 2, // scoring multiplier while it runs, on top of the NEO multiplier
};

/** Reef Bonus ladder: five visible tiers, two objective completions per tier. */
export const REEF = {
  tiers: 5,
  stepsPerTier: 2,
  tierNames: ['—', 'POLYP', 'CORAL', 'REEF', 'LAGOON', 'REEF MASTER'],
  bonusPerTier: 1, // extra bonus units at drain per tier reached
};

export const ROLLOVER = { radius: 14, points: 250 };
export const DROP_TARGET = { width: 30, height: 18, points: 150, bankPoints: 1000 };
export const RAMP = { points: 500 };
export const ORBIT = { points: 750 };

/** Balls in one game, and how long a fresh ball is saved from the drain. */
export const BALLS = 3;
export const BALL_SAVE_SECONDS = 10;

/** Nudges inside this window count toward a tilt; the third one tilts the table. */
export const TILT = { window: 1.5, count: 3, deadSeconds: 2.5 };

export const SCORE = {
  bumper: BUMPER.points,
  bumperLit: BUMPER.litPoints,
  sling: SLING.points,
  rollover: ROLLOVER.points,
  dropTarget: DROP_TARGET.points,
  dropBank: DROP_TARGET.bankPoints,
  ramp: RAMP.points,
  orbit: ORBIT.points,
  outlane: 250,
  skillShot: PLUNGER.skillPoints,
  jackpotBase: MULTIBALL.jackpotBase,
  jackpotStep: MULTIBALL.jackpotStep,
};

export const PALETTE = {
  backdrop: '#070b1a',
  deep: '#0b1230',
  panel: '#121a3d',
  panelEdge: '#2a3a6e',
  table: '#0e2a33',
  tableEdge: '#19c2d8',
  tableGlow: '#0f6f84',
  wall: '#3fd2e8',
  lane: '#1b4a5c',
  bumper: '#ff5d73',
  bumperLit: '#ffd166',
  bumperCore: '#fff3f5',
  flipper: '#ff8c42',
  flipperEdge: '#ffd166',
  ball: '#f4faff',
  ballShadow: 'rgba(0,0,0,0.35)',
  sling: '#7c5cff',
  target: '#2ee6a8',
  targetDown: '#123f31',
  rollover: '#ffd166',
  text: '#eef3ff',
  muted: '#93a3c9',
  accent: '#19c2d8',
  danger: '#ff5d73',
  gold: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-reef-pinball.best';
