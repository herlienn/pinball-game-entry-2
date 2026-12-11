// Neon Reef Pinball — the rules and the state, with no drawing and no browser in it: the
// ball, the score, the three balls, the NEO multiplier, the PEARL drop bank, the bonus, the
// ramps, the drain, the ball save and the tilt — plus multiball (extra balls in play),
// the REEF WIZARD timed mode and the Reef Bonus ladder (see modes.js for those rules).
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// play the matching sound without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns, except the short-lived extra-ball list.
import { BALLS, BALL_SAVE_SECONDS, BUMPER, MULTIBALL, PLUNGER, REEF, SCORE, TABLE, TILT, WIZARD } from './config.js';
import { buildTable } from './table.js';
import { createBall, stepBall, stepFlipper } from './physics.js';
import {
  createModes,
  endMultiball,
  objectiveDone,
  rampFinished,
  reefTierName,
  resetBallModes,
  takeJackpot,
  wizardOn,
} from './modes.js';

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
export const EVENT_MULTIBALL = 8192;
export const EVENT_JACKPOT = 16384;
export const EVENT_WIZARD = 32768;
export const EVENT_LOCK = 65536;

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
    modes: createModes(),
    extraBalls: [], // balls in play beside the main ball, during multiball only
  };

  function showBanner(text, seconds) {
    state.banner = text;
    state.bannerUntil = state.elapsed + seconds;
  }

  function addScore(points, event) {
    // The wizard mode doubles every score on top of the NEO multiplier.
    const factor = wizardOn(state.modes, state.elapsed) ? WIZARD.scoreFactor : 1;
    state.score += points * state.multiplier * factor;
    return event;
  }

  /** An objective completed: step the reef ladder, maybe start the wizard mode. */
  function noteObjective(kind) {
    const { wizardStarted, tierUp } = objectiveDone(state.modes, kind, state.elapsed);
    let events = 0;
    if (wizardStarted) {
      showBanner('REEF WIZARD — 2X SCORING', 2.5);
      events |= EVENT_WIZARD;
    } else if (tierUp) {
      showBanner(`REEF BONUS — ${reefTierName(state.modes)}`, 1.4);
    }
    return events;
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
    // The wizard quest is NOT reset here: a served ball after a lock or a ball
    // save is the same ball's turn going on. It resets only when a ball ends
    // (drainBallFor), and locks and the reef ladder carry on regardless.
    // Multiball never reaches this with extra balls in play (a drain there promotes
    // one instead), but clear them defensively so no ball is ever stranded.
    state.extraBalls = [];
    if (state.modes.multiball) endMultiball(state.modes);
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
    state.modes = createModes();
    state.extraBalls = [];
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
    let events = 0;
    if (ride.kind === 'ramp') {
      state.bonus += 1;
      const result = rampFinished(state.modes);
      if (result === 'jackpot') {
        const value = takeJackpot(state.modes);
        events |= addScore(value, EVENT_JACKPOT);
        showBanner(`JACKPOT +${value.toLocaleString('en-US')}`, 1.8);
      } else {
        events |= addScore(ride.points, EVENT_RAMP);
        showBanner('CORAL RAMP +500', 1.4);
        if (result === 'lock') {
          events |= lockBall();
        } else if (result === 'multiball') {
          events |= startMultiball();
        }
      }
      events |= noteObjective('ramp');
    } else {
      state.bonus += 2;
      events |= addScore(ride.points, EVENT_RAMP);
      showBanner('PEARL ORBIT +750', 1.4);
      events |= noteObjective('orbit');
    }
    return events;
  }

  /** The ridden ball is held in the lock; a fresh ball is served in its place. */
  function lockBall() {
    showBanner(`BALL LOCKED — ${state.modes.locks}/${MULTIBALL.locksToStart}`, 1.6);
    serveBall();
    return EVENT_LOCK;
  }

  /** The lock was full: the held balls come out on top and multiball starts. */
  function startMultiball() {
    const spots = [
      { x: 560, y: 150, vx: 200 },
      { x: 700, y: 150, vx: -200 },
    ];
    for (const spot of spots) {
      const extra = createBall();
      extra.x = spot.x;
      extra.y = spot.y;
      extra.vx = spot.vx;
      extra.vy = 300;
      extra.ramp = null;
      state.extraBalls.push(extra);
    }
    state.ballSave = Math.max(state.ballSave, MULTIBALL.ballSaveSeconds);
    showBanner('MULTIBALL!', 2.2);
    return EVENT_MULTIBALL;
  }

  /** A drained ball comes straight back into play, auto-launched up the lane. */
  function respawnBall(b) {
    b.x = 879;
    b.y = TABLE.ballRestY;
    b.vx = 0;
    b.vy = -1300;
    b.ramp = null;
  }

  /**
   * One ball drained. During multiball the game goes on with the balls that are
   * left: a saved ball comes back, the main ball's place is taken by an extra
   * ball, and only the last ball's drain ends the ball (bonus, balls left).
   */
  function drainBallFor(b, isMain) {
    let events = EVENT_DRAIN;
    if (state.ballSave > 0) {
      if (state.modes.multiball) {
        respawnBall(b);
        showBanner('BALL SAVED', 1.6);
        return events | EVENT_SAVE;
      }
      serveBall();
      showBanner('BALL SAVED', 1.6);
      return events | EVENT_SAVE;
    }
    if (state.modes.multiball) {
      if (isMain && state.extraBalls.length > 0) {
        // The main ball is gone but the game goes on: promote the first extra ball.
        const next = state.extraBalls.shift();
        ball.x = next.x;
        ball.y = next.y;
        ball.vx = next.vx;
        ball.vy = next.vy;
        ball.ramp = null;
        // Down to one ball: the multiball is over, single-ball rules resume.
        if (state.extraBalls.length === 0) {
          endMultiball(state.modes);
          showBanner('MULTIBALL OVER', 1.6);
        }
        return events;
      }
      if (!isMain) {
        const at = state.extraBalls.indexOf(b);
        if (at >= 0) state.extraBalls.splice(at, 1);
        if (state.extraBalls.length === 0) {
          endMultiball(state.modes);
          showBanner('MULTIBALL OVER', 1.6);
        }
        return events;
      }
      // Last ball of the multiball: the multiball ends and the ball ends with it.
      endMultiball(state.modes);
    }
    if (state.bonus > 0 || state.modes.reefTier > 0) {
      // End-of-ball bonus: the built-up bonus plus one unit per reef tier reached.
      const tally = (state.bonus + state.modes.reefTier * REEF.bonusPerTier) * 250 * state.multiplier;
      state.score += tally;
      state.bonus = 0;
      events |= EVENT_BONUS;
    }
    state.ballsLeft -= 1;
    if (state.ballsLeft <= 0) {
      return events | EVENT_OVER;
    }
    state.ballNumber += 1;
    // The ball ended: the next ball starts a fresh wizard quest.
    resetBallModes(state.modes);
    serveBall();
    return events;
  }

  function drainBall() {
    return drainBallFor(ball, true);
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

    // The wizard mode is timed: when its clock runs out it ends on its own.
    if (state.modes.wizard.active && state.elapsed >= state.modes.wizard.until) {
      state.modes.wizard.active = false;
      showBanner('WIZARD OVER', 1.4);
    }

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
    const allWalls = walls.concat(extra);

    // Riding a ramp or the orbit: the main ball follows the path, no gravity, no
    // collisions. The extra balls keep playing freely while it rides.
    if (ball.ramp !== null) {
      const ride = ball.ramp;
      ride.t += (620 * dt) / ride.length;
      if (ride.t >= 1) {
        events |= finishRamp();
      } else {
        const i = Math.min(ride.length - 1, Math.floor(ride.t * ride.length));
        ball.x = ride.path[i].x;
        ball.y = ride.path[i].y;
      }
      for (let i = state.extraBalls.length - 1; i >= 0; i -= 1) {
        events |= stepFreeBall(state.extraBalls[i], false, allWalls, dt);
      }
      return events;
    }

    events |= stepFreeBall(ball, true, allWalls, dt);
    for (let i = state.extraBalls.length - 1; i >= 0; i -= 1) {
      events |= stepFreeBall(state.extraBalls[i], false, allWalls, dt);
    }
    return events;
  }

  /**
   * One free ball's step: physics, bumpers, slings, drop targets, rollovers,
   * outlanes, the skill gate, ramp entries (main ball only) and the drain.
   * The same code runs for the main ball and for every multiball extra ball.
   */
  function stepFreeBall(b, isMain, allWalls, dt) {
    let events = 0;
    const hits = stepBall(b, dt, allWalls, table.bumpers, table.flippers);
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
            events |= noteObjective('pearl');
            state.dropResetAt = state.elapsed + 1.5;
          }
        }
      }
    }

    // Rollover lanes: light on entry, all three lit raises the multiplier.
    for (const lane of table.rollovers) {
      const inside = insideCircle(b.x, b.y, lane);
      if (inside && !lane.inside && !lane.lit) {
        lane.lit = true;
        events |= addScore(SCORE.rollover, EVENT_ROLLOVER);
        if (table.rollovers.every((l) => l.lit)) {
          state.multiplier = Math.min(3, state.multiplier + 1);
          showBanner(`MULTIPLIER x${state.multiplier}`, 1.6);
          events |= noteObjective('neo');
          state.rolloverResetAt = state.elapsed + 1.2;
        }
      }
      lane.inside = inside;
    }
    for (const lane of table.outlanes) {
      const inside = insideCircle(b.x, b.y, lane);
      if (inside && !lane.inside && !lane.hit) {
        lane.hit = true;
        events |= addScore(SCORE.outlane, EVENT_ROLLOVER);
      }
      lane.inside = inside;
    }

    // Skill shot: a charged launch threading the top gate.
    const gate = table.skillGate;
    const gateInside = insideRect(b.x, b.y, gate);
    if (gateInside && !gate.inside && state.skillArmed) {
      state.skillArmed = false;
      events |= addScore(SCORE.skillShot, EVENT_SKILL);
      showBanner('SKILL SHOT +1000', 1.8);
      events |= noteObjective('skill');
    }
    gate.inside = gateInside;

    // Ramp and orbit entries: fast ball, moving the right way. Only the main ball
    // rides — an extra ball just bounces through the mouths like any other shot.
    if (isMain) {
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 450 && insideRect(b.x, b.y, table.ramp.entry) && (b.vy < -250 || b.vx < -250)) {
        startRamp(table.ramp, 'ramp', SCORE.ramp);
      } else if (speed > 450 && insideRect(b.x, b.y, table.orbit.entry) && b.vy < -350) {
        startRamp(table.orbit, 'orbit', SCORE.orbit);
      }
    }

    // The drain: between the flippers, below the funnel mouth.
    if (b.y > TABLE.drainY && b.x > TABLE.drainLeft && b.x < TABLE.drainRight) {
      events |= drainBallFor(b, isMain);
    }
    // A ball that somehow leaves the table entirely is drained too.
    if (b.y > TABLE.bottom + 12 || b.x < TABLE.left - 60 || b.x > TABLE.right + 60) {
      events |= drainBallFor(b, isMain);
    }
    return events;
  }

  reset();
  return { state, table, reset, step, serveBall, showBanner };
}
