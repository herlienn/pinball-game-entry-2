// Neon Reef Pinball — the table's geometry: every wall, bumper, target, lane and ramp,
// built once from the numbers in config.js. Walls are line segments the ball bounces off;
// bumpers are circles that kick it; ramps and the orbit are raised paths the ball rides
// when it enters them fast enough (collisions pause while it rides, so it can never jam).
import { BUMPER, FLIPPER, TABLE } from './config.js';

/** The outer arch: an ellipse over the top of the table, as wall segments. */
function archSegments(cx, cy, rx, ry, count) {
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const angle = Math.PI + (i / count) * Math.PI;
    points.push({ x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) });
  }
  const segments = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    segments.push({ x1: points[i].x, y1: points[i].y, x2: points[i + 1].x, y2: points[i + 1].y, kind: 'wall' });
  }
  return segments;
}

/** A smooth path through control points, sampled for the ball to ride. */
function samplePath(points, samples) {
  const out = [];
  const get = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let s = 0; s <= samples; s += 1) {
    const t = (s / samples) * (points.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    // Catmull-Rom: smooth through every control point, no corners to catch on.
    const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * f + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * f * f + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * f * f * f);
    const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * f + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * f * f + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * f * f * f);
    out.push({ x, y });
  }
  return out;
}

function wall(x1, y1, x2, y2, kind = 'wall') {
  return { x1, y1, x2, y2, kind };
}

export function buildTable() {
  const walls = [
    // 64 segments: a coarse arch has vertices the ball catches like spikes.
    ...archSegments(650, 260, 246, 220, 64),
    // Left side: wall, then a guide sloping down-right that carries a ball off the left
    // wall onto the left flipper instead of letting it fall straight to the outlane.
    wall(TABLE.left, 260, TABLE.left, 360),
    wall(TABLE.left, 360, 540, 435),
    // Close the channel's outer side: the left wall used to stop at y=360, where the
    // diagonal branches off, leaving x=404 open for y 360..540. A very fast ball
    // (vy 1200-1300 from the top) reaches the flipper while it is falling back,
    // catches the bat's underside and is thrown back up-left at ~500 px/s — straight
    // out through that hole (the right side never had it: its outer wall runs the
    // full height). With the side closed the thrown ball bounces back into the
    // channel and the flipper gets a second chance, so the outlane guide catches
    // the fast band too. The drain itself is untouched: the middle gap, the
    // slingshot bounces and the out-of-table rule still drain a ball.
    wall(TABLE.left, 360, TABLE.left, 540),
    // Outlane return guide: a ball that slips into the left channel rolls down these
    // two walls onto the left flipper instead of funnelling straight to the drain.
    // The steep first wall is at ~30 degrees, not 45: a slow ball bounces off it
    // gently, arcs down onto the shallow wall and is saved, but a very fast ball
    // (vy ~1700) bounces up and over the raised flipper tip and drains — the
    // outlane is a save, not a free pass, and the fastest entries still pay.
    // The outer wall above stays closed (round 3): no ball escapes the table here.
    // The shallow wall ends at (538,604), a few px short of the pivot (538,612):
    // it used to end at (542,610), right at the pivot, which wedged low-energy
    // balls against the flipper pivot cap at ~(531,593) — a dead spot neither
    // flipper can reach (the ball sits 20.2 px from the pivot, past the bat's
    // 20 px contact radius) and only a nudge could free it. Ending short lets
    // the ball drop onto the bat clear of the cap; the cap still covers the wall
    // end (8 px away), so no ball slips through. Drop test: 0 stuck in 32 cases
    // and 0 in a 48-case speed sweep, drains unchanged.
    wall(TABLE.left, 540, 480, 584),
    wall(480, 584, 538, 604),
    // Right side: the mirror guide starts at the plunger's left wall, never over the lane,
    // then the plunger lane's outer wall runs the full height so no ball escapes.
    wall(TABLE.right, 260, TABLE.right, 640),
    wall(862, 360, 722, 435),
    // Outlane return guide (right): the mirror of the left one. The steep first
    // wall is at ~30 degrees, not 45: a slow ball bounces off it gently, arcs down
    // onto the shallow wall and is saved, but a very fast ball (vy ~1700) bounces
    // up and over the raised flipper tip and drains — the outlane is a save, not
    // a free pass, and the fastest entries still pay. The shallow wall ends at
    // (730,602), short of the pivot (724,612), for the same pivot-cap wedge
    // reason as the left (see above); the right end sits 2 px further out than
    // the mirror because the right channel's ball arrives a touch faster.
    wall(TABLE.laneLeft, 540, 786, 584),
    wall(786, 584, 730, 602),
    // Plunger lane: its left wall ends at y=200, clear of the arch, so a launched ball
    // can follow the arch around instead of catching on the wall's top corner.
    wall(TABLE.laneLeft, 200, TABLE.laneLeft, 640),
    wall(TABLE.laneLeft, 640, TABLE.right, 640),
    // Outlane dividers: they stop at y=505, not 575 — a very fast ball that
    // bounces up off the steep guide wall passes under the divider's end and
    // over the raised flipper tip instead of being bounced back by it. The
    // divider still separates the rollover lanes (above y=440) from the
    // outlane channel, and anything that slips under it still reaches a flipper.
    wall(500, 440, 500, 505),
    wall(762, 440, 762, 505),
    // Slingshots: each a triangle above its flipper pivot; the hypotenuse is the kicker.
    // The triangle's bottom edge sits at y=580, not 595: at 595 its bottom-left
    // corner (538,595) jutted into the ball's path down the return guide — a ball
    // rolling down the guide at x=538 rides at y~597, so the corner (5 px from
    // its centre) wedged it against the guide wall into a dead-ball pocket at
    // ~(527,592), where neither flipper can reach it (22.8 px from the pivot,
    // past the bat's 20 px contact radius) and only a nudge could free it.
    // With the bottom raised, the ball rolls past the corner onto the flipper;
    // the triangle still kicks through its hypotenuse, and the ball's path stays
    // below the triangle, so it never slips inside it.
    wall(538, 535, 600, 580, 'sling'),
    wall(538, 580, 600, 580),
    wall(538, 535, 538, 580),
    wall(724, 535, 662, 580, 'sling'),
    wall(662, 580, 724, 580),
    wall(724, 535, 724, 580),
  ];

  const bumpers = [
    { x: 560, y: 215, r: BUMPER.radius, flash: 0, lit: false },
    { x: 705, y: 215, r: BUMPER.radius, flash: 0, lit: false },
    { x: 632, y: 305, r: BUMPER.radius, flash: 0, lit: false },
  ];

  // The NEO rollover lanes across the middle: light all three, raise the multiplier.
  const rollovers = [
    { x: 520, y: 370, r: 14, letter: 'N', lit: false, inside: false },
    { x: 632, y: 370, r: 14, letter: 'E', lit: false, inside: false },
    { x: 744, y: 370, r: 14, letter: 'O', lit: false, inside: false },
  ];

  // The PEARL drop-target bank: three standup targets in a row across the middle, their
  // top faces the ball knocks down. (They used to hug the left wall, where the new guide
  // wall would have hidden them.)
  const dropTargets = [
    { x: 560, y: 430, w: 30, h: 18, down: false },
    { x: 616, y: 430, w: 30, h: 18, down: false },
    { x: 672, y: 430, w: 30, h: 18, down: false },
  ];

  const outlanes = [
    { x: 450, y: 560, r: 12, hit: false, inside: false },
    { x: 812, y: 560, r: 12, hit: false, inside: false },
  ];

  // The skill gate: the band across the top of the arch a charged launch threads.
  const skillGate = { x1: 560, y1: 40, x2: 740, y2: 120, inside: false };

  // Coral Ramp: in at the upper left, over the top, out on the right.
  const rampPoints = [
    { x: 472, y: 185 }, { x: 468, y: 115 }, { x: 530, y: 62 }, { x: 650, y: 48 },
    { x: 765, y: 62 }, { x: 828, y: 115 }, { x: 838, y: 190 }, { x: 820, y: 262 },
  ];
  // Pearl Orbit: in on the right, all the way around the outside, out on the left.
  const orbitPoints = [
    { x: 826, y: 315 }, { x: 852, y: 215 }, { x: 842, y: 112 }, { x: 760, y: 55 },
    { x: 640, y: 42 }, { x: 520, y: 52 }, { x: 448, y: 112 }, { x: 432, y: 192 }, { x: 452, y: 262 },
  ];

  return {
    walls,
    bumpers,
    rollovers,
    dropTargets,
    outlanes,
    skillGate,
    ramp: {
      entry: { x1: 440, y1: 158, x2: 505, y2: 205 },
      path: samplePath(rampPoints, 64),
      exit: { x: 820, y: 262, vx: 60, vy: 380 },
      points: rampPoints,
    },
    orbit: {
      entry: { x1: 800, y1: 285, x2: 855, y2: 345 },
      path: samplePath(orbitPoints, 72),
      exit: { x: 452, y: 262, vx: -60, vy: 380 },
      points: orbitPoints,
    },
    flippers: {
      left: { pivot: { ...FLIPPER.leftPivot }, angle: FLIPPER.restAngle, omega: 0, active: false },
      right: { pivot: { ...FLIPPER.rightPivot }, angle: Math.PI - FLIPPER.restAngle, omega: 0, active: false },
    },
  };
}
