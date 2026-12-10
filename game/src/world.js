// Neon Reef Pinball — the rules and the state, with no drawing and no browser in it: the
// ball, the score, the three balls, the NEO multiplier, the PEARL drop bank, the bonus, the
// ramps, the drain, the ball save and the tilt. step() advances one fixed step and returns
// what happened as bit flags, so the caller can play the matching sound without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { BALLS, BALL_SAVE_SECONDS, BUMPER, PLUNGER, SCORE, TABLE, TILT } from './config.js';
import { buildTable } from './table.js';
import { createBall, stepBall, stepFlipper } from './physics.js';

export const EVENT_SCORE = 1;
export const EVENT_BUMPER = 2;
export const EVENT_DRAIN = 4;
export const EVENT_OVER = 8;
export const EVENT_RAMP = 16;
export const EVENT_TARGET = 32;
export const EVENT_LAUNCH = 64;
export const EVENT_SAVE = 128;
export const EVENT_TILT = 256;
export const EVENT_SKILL = 512;
export const EVENT_ROLLOVER = 1024;
export const EVENT_SLING = 2048;
export const EVENT_BONUS = 4096;

function insideRect(x, y, r) {
  return x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
}

function insideCircle(x, y, c) {
  const dx = x - c.x;
  const dy = y - c.y;
  return dx * dx + dy * dy <= (c.r + 11) * (c.r + 11);
}

export function createWorld(random) {
  const table = buildTable();
  const ball = createBall();
  const state = {
    table,
    ball,
    score: 0,
    ballsLeft: BALLS,
    ballNumber: 1,
    multiplier: 1,
    bonus: 0,
    ballSave: 0,
    tiltLeft: 0,
    tiltPresses: [],
    plungerPower: 0,
    charging: false,
    skillArmed: false,
    serving: true, // ball waits in the plunger lane
    banner: '',
    bannerUntil: 0,
    elapsed: 0,
    dropResetAt: 0,
    rolloverResetAt: 0,
    frozen: false,
  };

  function showBanner(text, seconds) {
    state.banner = text;
    state.bannerUntil = state.elapsed + seconds;
  }

  function addScore(points, event) {
    state.score += points * state.multiplier;
    return event;
  }

  function resetLanes() {
    for (const lane of table.rollovers) {
      lane.lit = false;
      lane.inside = false;
    }
    for (const lane of table.outlanes) {
      lane.hit = false;
      lane.inside = false;
    }
    table.skillGate.inside = false;
  }

  function serveBall() {
    ball.x = 879;
    ball.y = TABLE.ballRestY;
    ball.vx = 0;
    ball.vy = 0;
    ball.ramp = null;
    state.serving = true;
    state.charging = false;
    state.plungerPower = 0;
    state.skillArmed = true;
    state.ballSave = BALL_SAVE_SECONDS;
    state.multiplier = 1;
    resetLanes();
  }

  function reset() {
    state.score = 0;
    state.ballsLeft = BALLS;
    state.ballNumber = 1;
    state.multiplier = 1;
    state.bonus = 0;
    state.tiltLeft = 0;
    state.tiltPresses = [];
    state.banner = '';
    state.elapsed = 0;
    state.dropResetAt = 0;
    state.rolloverResetAt = 0;
    for (const target of table.dropTargets) target.down = false;
    for (const bumper of table.bumpers) {
      bumper.flash = 0;
      bumper.lit = false;
    }
    serveBall();
  }

  function startRamp(ride, kind, points) {
    ball.ramp = { path: ride.path, t: 0, length: ride.path.length - 1, exit: ride.exit, kind, points };
    ball.vx = 0;
    ball.vy = 0;
  }

  function finishRamp() {
    const ride = ball.ramp;
    ball.ramp = null;
    ball.x = ride.exit.x;
    ball.y = ride.exit.y;
    ball.vx = ride.exit.vx;
    ball.vy = ride.exit.vy;
    state.bonus += ride.kind === 'orbit' ? 2 : 1;
    return addScore(ride.points, EVENT_RAMP);
  }

  function drainBall() {
    let events = EVENT_DRAIN;
    if (state.ballSave > 0) {
      serveBall();
      showBanner('BALL SAVED', 1.6);
      return events | EVENT_SAVE;
    }
    if (state.bonus > 0) {
      const tally = state.bonus * 250 * state.multiplier;
      state.score += tally;
      state.bonus = 0;
      events |= EVENT_BONUS;
    }
    state.ballsLeft -= 1;
    if (state.ballsLeft <= 0) {
      return events | EVENT_OVER;
    }
    state.ballNumber += 1;
    serveBall();
    return events;
  }

  /**
   * One fixed step. `input` is { left, right, plunger, nudgeLeft, nudgeRight }.
   * With `harmless` set (the title screen's backdrop) the ball is parked and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.frozen || harmless) return events;
    if (state.banner && state.elapsed > state.bannerUntil) state.banner = '';

    // Tilt: three quick nudges freeze the flippers for a while.
    if (state.tiltLeft > 0) state.tiltLeft = Math.max(0, state.tiltLeft - dt);
    const now = state.elapsed;
    if (input.nudgeLeft || input.nudgeRight) {
      const dx = input.nudgeLeft ? -150 : 150;
      if (ball.ramp === null && !state.serving) {
        ball.vx += dx;
        ball.vy -= 50;
      }
      state.tiltPresses.push(now);
      state.tiltPresses = state.tiltPresses.filter((t) => now - t < TILT.window);
      if (state.tiltPresses.length >= TILT.count && state.tiltLeft === 0) {
        state.tiltLeft = TILT.deadSeconds;
        state.tiltPresses = [];
        showBanner('TILT!', 2.2);
        events |= EVENT_TILT;
      }
    }

    const tilted = state.tiltLeft > 0;
    stepFlipper(table.flippers.left, input.left && !tilted, false, dt);
    stepFlipper(table.flippers.right, input.right && !tilted, true, dt);

    // The ball save only ticks while the ball is in play, not while it waits in the lane.
    if (state.ballSave > 0 && !state.serving) state.ballSave = Math.max(0, state.ballSave - dt);
    for (const bumper of table.bumpers) {
      if (bumper.flash > 0) bumper.flash = Math.max(0, bumper.flash - dt);
    }
    if (state.dropResetAt > 0 && state.elapsed > state.dropResetAt) {
      for (const target of table.dropTargets) target.down = false;
      state.dropResetAt = 0;
    }
    if (state.rolloverResetAt > 0 && state.elapsed > state.rolloverResetAt) {
      for (const lane of table.rollovers) lane.lit = false;
      state.rolloverResetAt = 0;
    }

    // Plunger: hold to charge, release to fire. A full charge wraps back to the start.
    if (state.serving) {
      if (input.plunger) {
        state.charging = true;
        state.plungerPower = Math.min(1, state.plungerPower + dt / PLUNGER.chargeSeconds);
      } else if (state.charging) {
        const power = state.plungerPower;
        state.charging = false;
        state.plungerPower = 0;
        state.serving = false;
        ball.vy = -(PLUNGER.minSpeed + power * (PLUNGER.maxSpeed - PLUNGER.minSpeed));
        state.skillArmed = power >= PLUNGER.skillMin && power <= PLUNGER.skillMax;
        events |= EVENT_LAUNCH;
      }
      return events;
    }

    // Riding a ramp or the orbit: follow the path, no gravity, no collisions.
    if (ball.ramp !== null) {
      const ride = ball.ramp;
      ride.t += (620 * dt) / ride.length;
      if (ride.t >= 1) {
        events |= finishRamp();
        if (ride.kind === 'ramp') showBanner('CORAL RAMP +500', 1.4);
        else showBanner('PEARL ORBIT +750', 1.4);
      } else {
        const i = Math.min(ride.length - 1, Math.floor(ride.t * ride.length));
        ball.x = ride.path[i].x;
        ball.y = ride.path[i].y;
      }
      return events;
    }

    // Live target faces join the static walls for this step.
    const walls = table.walls;
    const extra = [];
    for (let i = 0; i < table.dropTargets.length; i += 1) {
      const target = table.dropTargets[i];
      if (!target.down) {
        // The standup target's top face: the ball knocks it down from above.
        extra.push({ x1: target.x, y1: target.y, x2: target.x + target.w, y2: target.y, kind: 'target', index: i });
      }
    }
    const hits = stepBall(ball, dt, walls.concat(extra), table.bumpers, table.flippers);
    for (const hit of hits) {
      if (hit.kind === 'bumper') {
        const bumper = table.bumpers[hit.index];
        bumper.flash = 0.25;
        bumper.lit = !bumper.lit;
        events |= addScore(bumper.lit ? BUMPER.litPoints : BUMPER.points, EVENT_BUMPER);
      } else if (hit.kind === 'sling') {
        events |= addScore(SCORE.sling, EVENT_SLING);
      } else if (hit.kind === 'target' && hit.speed > 120) {
        const target = table.dropTargets[hit.index];
        if (!target.down) {
          target.down = true;
          events |= addScore(SCORE.dropTarget, EVENT_TARGET);
          if (table.dropTargets.every((t) => t.down)) {
            state.bonus += 4;
            events |= addScore(SCORE.dropBank, EVENT_TARGET);
            showBanner('PEARL BANK +1000', 1.6);
            state.dropResetAt = state.elapsed + 1.5;
          }
        }
      }
    }

    // Rollover lanes: light on entry, all three lit raises the multiplier.
    for (const lane of table.rollovers) {
      const inside = insideCircle(ball.x, ball.y, lane);
      if (inside && !lane.inside && !lane.lit) {
        lane.lit = true;
        events |= addScore(SCORE.rollover, EVENT_ROLLOVER);
        if (table.rollovers.every((l) => l.lit)) {
          state.multiplier = Math.min(3, state.multiplier + 1);
          showBanner(`MULTIPLIER x${state.multiplier}`, 1.6);
          state.rolloverResetAt = state.elapsed + 1.2;
        }
      }
      lane.inside = inside;
    }
    for (const lane of table.outlanes) {
      const inside = insideCircle(ball.x, ball.y, lane);
      if (inside && !lane.inside && !lane.hit) {
        lane.hit = true;
        events |= addScore(SCORE.outlane, EVENT_ROLLOVER);
      }
      lane.inside = inside;
    }

    // Skill shot: a charged launch threading the top gate.
    const gate = table.skillGate;
    const gateInside = insideRect(ball.x, ball.y, gate);
    if (gateInside && !gate.inside && state.skillArmed) {
      state.skillArmed = false;
      events |= addScore(SCORE.skillShot, EVENT_SKILL);
      showBanner('SKILL SHOT +1000', 1.8);
    }
    gate.inside = gateInside;

    // Ramp and orbit entries: fast ball, moving the right way.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 450 && insideRect(ball.x, ball.y, table.ramp.entry) && (ball.vy < -250 || ball.vx < -250)) {
      startRamp(table.ramp, 'ramp', SCORE.ramp);
    } else if (speed > 450 && insideRect(ball.x, ball.y, table.orbit.entry) && ball.vy < -350) {
      startRamp(table.orbit, 'orbit', SCORE.orbit);
    }

    // The drain: between the flippers, below the funnel mouth.
    if (ball.y > TABLE.drainY && ball.x > TABLE.drainLeft && ball.x < TABLE.drainRight) {
      events |= drainBall();
    }
    // A ball that somehow leaves the table entirely is drained too.
    if (ball.y > TABLE.bottom + 12 || ball.x < TABLE.left - 60 || ball.x > TABLE.right + 60) {
      events |= drainBall();
    }
    return events;
  }

  reset();
  return { state, table, reset, step, serveBall, showBanner };
}
