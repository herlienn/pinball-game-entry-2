// The ball's own physics: gravity, circle-vs-segment walls, circle bumpers, slingshot faces
// and the moving flippers. Everything runs in fixed 1/60 s steps, each split into three
// substeps so a fast ball (up to 1750 px/s) never tunnels through a wall. No engine is
// vendored: this is the whole of it, written for this table.
import { BALL, FLIPPER, SLING } from './config.js';

/** Closest point on segment (x1,y1)-(x2,y2) to (x,y), plus the distance and parameter. */
function closestOnSegment(x, y, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  return { x: cx, y: cy, t, dist: Math.hypot(x - cx, y - cy) };
}

/**
 * Push the ball out of one segment and bounce it. Returns what the ball hit, or null:
 * { kind: 'wall' | 'sling' | 'target', index, speed }.
 */
function collideSegment(ball, s, restitution) {
  const c = closestOnSegment(ball.x, ball.y, s);
  if (c.dist >= ball.r || c.dist === 0) return null;
  let nx = (ball.x - c.x) / c.dist;
  let ny = (ball.y - c.y) / c.dist;
  ball.x = c.x + nx * ball.r;
  ball.y = c.y + ny * ball.r;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (s.kind === 'sling') {
    // The slingshot face kicks the ball away, on top of the bounce.
    ball.vx += nx * SLING.kick;
    ball.vy += ny * SLING.kick;
    return { kind: 'sling', index: -1, speed };
  }
  return { kind: s.kind === 'target' ? 'target' : 'wall', index: s.index ?? -1, speed };
}

/** Push the ball out of a bumper circle and throw it away with at least the kick speed. */
function collideBumper(ball, bumper, kick, restitution) {
  const dx = ball.x - bumper.x;
  const dy = ball.y - bumper.y;
  const dist = Math.hypot(dx, dy);
  const min = ball.r + bumper.r;
  if (dist >= min || dist === 0) return null;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = bumper.x + nx * min;
  ball.y = bumper.y + ny * min;
  const vn = ball.vx * nx + ball.vy * ny;
  const speed = Math.max(Math.abs(vn) + 350, kick);
  ball.vx = nx * speed + ball.vx * 0.15;
  ball.vy = ny * speed + ball.vy * 0.15;
  void restitution;
  return { kind: 'bumper', speed };
}

/** Tip of a flipper at its current angle. */
export function flipperTip(flipper) {
  return {
    x: flipper.pivot.x + FLIPPER.length * Math.cos(flipper.angle),
    y: flipper.pivot.y + FLIPPER.length * Math.sin(flipper.angle),
  };
}

/**
 * One flipper as a thick moving segment: the ball bounces off it, and while the flipper is
 * snapping up the ball takes the surface speed at the contact point — that is the snap.
 */
function collideFlipper(ball, flipper) {
  const tip = flipperTip(flipper);
  const s = { x1: flipper.pivot.x, y1: flipper.pivot.y, x2: tip.x, y2: tip.y };
  const c = closestOnSegment(ball.x, ball.y, s);
  const radius = ball.r + FLIPPER.radius;
  if (c.dist >= radius || c.dist === 0) return null;
  const nx = (ball.x - c.x) / c.dist;
  const ny = (ball.y - c.y) / c.dist;
  ball.x = c.x + nx * radius;
  ball.y = c.y + ny * radius;
  // Surface velocity at the contact point: omega cross the radius from the pivot.
  const rx = c.x - flipper.pivot.x;
  const ry = c.y - flipper.pivot.y;
  const svx = -flipper.omega * ry;
  const svy = flipper.omega * rx;
  const rvx = ball.vx - svx;
  const rvy = ball.vy - svy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const e = BALL.restitutionFlipper;
    ball.vx -= (1 + e) * vn * nx;
    ball.vy -= (1 + e) * vn * ny;
  }
  return { kind: 'flipper', speed: Math.hypot(ball.vx, ball.vy) };
}

export function createBall() {
  return { x: 879, y: 640, vx: 0, vy: 0, r: BALL.radius, ramp: null };
}

/**
 * Move one flipper toward its target angle. Returns the angular velocity used this step.
 * `up` is true while its key is held (and the table is not tilted).
 */
export function stepFlipper(flipper, up, mirror, dt) {
  // The right flipper mirrors the left: its angle is PI minus the left's, so its tip swings
  // up to the left while the left tip swings up to the right.
  const target = up ? FLIPPER.activeAngle : FLIPPER.restAngle;
  const signedTarget = mirror ? Math.PI - target : target;
  const speed = up ? FLIPPER.upSpeed : FLIPPER.downSpeed;
  const diff = signedTarget - flipper.angle;
  const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
  flipper.angle += step;
  flipper.omega = step / dt;
  flipper.active = up;
  return flipper.omega;
}

/**
 * Advance the free ball one fixed step (three substeps). `walls` is the table's static walls
 * plus any live target faces; `bumpers` the pop bumpers; `flippers` the two flipper states.
 * Returns the list of hits this step (bumpers, slings, targets, walls), for scoring.
 */
export function stepBall(ball, dt, walls, bumpers, flippers) {
  const hits = [];
  const sub = dt / 3;
  for (let n = 0; n < 3; n += 1) {
    ball.vy += BALL.gravity * sub;
    ball.x += ball.vx * sub;
    ball.y += ball.vy * sub;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    for (let i = 0; i < walls.length; i += 1) {
      const hit = collideSegment(ball, walls[i], BALL.restitutionWall);
      if (hit) hits.push(hit);
    }
    for (let i = 0; i < bumpers.length; i += 1) {
      const hit = collideBumper(ball, bumpers[i], 780, 0.4);
      if (hit) {
        hit.index = i;
        hits.push(hit);
      }
    }
    const leftHit = collideFlipper(ball, flippers.left);
    if (leftHit) hits.push(leftHit);
    const rightHit = collideFlipper(ball, flippers.right);
    if (rightHit) hits.push(rightHit);
  }
  return hits;
}
