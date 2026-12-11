// Neon Reef Pinball — the feature rules: multiball locks, the wizard mode and the
// Reef Bonus ladder. Pure rules, no ball and no drawing: the world calls these at the
// moment something happens (a ramp ride finishes, an objective completes) and acts on
// the answer. Nothing here knows about screens, sound or the table geometry.
import { MULTIBALL, REEF, WIZARD } from './config.js';

/** Fresh mode state for a game. Locks persist across balls; the wizard quest is per ball. */
export function createModes() {
  return {
    locks: 0, // balls held in the ramp lock, 0..MULTIBALL.locksToStart
    multiball: false, // a multiball is running
    jackpotHits: 0, // jackpots scored in this multiball
    wizard: {
      active: false,
      until: 0, // world time the mode ends
      // Objectives completed on the current ball: NEO lanes, PEARL bank, ramp, orbit.
      progress: { neo: false, pearl: false, ramp: false, orbit: false },
    },
    reefTier: 0, // 0..REEF.tiers, visible on the table
    reefSteps: 0, // objective completions banked toward the next tier
  };
}

/** The wizard quest starts over when a ball ends (a drain). A saved ball and a
 * lock-serve keep it going — the turn is not over. Locks and the reef ladder
 * are untouched either way. */
export function resetBallModes(modes) {
  modes.wizard.active = false;
  modes.wizard.until = 0;
  modes.wizard.progress = { neo: false, pearl: false, ramp: false, orbit: false };
}

/** Is the wizard scoring double right now? Call with the world's clock. */
export function wizardOn(modes, elapsed) {
  return modes.wizard.active && elapsed < modes.wizard.until;
}

/** The jackpot a ramp ride pays during multiball: it grows with every jackpot hit. */
export function jackpotValue(modes) {
  return MULTIBALL.jackpotBase + MULTIBALL.jackpotStep * modes.jackpotHits;
}

/**
 * A Coral Ramp ride finished. Returns what the ride means:
 * 'jackpot' — multiball is running, the ramp pays the growing jackpot (see
 * takeJackpot: the first jackpot of a multiball is the base value);
 * 'lock' — the ridden ball is held in the lock, a fresh ball is served;
 * 'multiball' — the lock was full, the held balls come out and multiball starts;
 * 'normal' — an ordinary ramp ride.
 */
export function rampFinished(modes) {
  if (modes.multiball) {
    return 'jackpot';
  }
  if (modes.locks < MULTIBALL.locksToStart) {
    modes.locks += 1;
    return 'lock';
  }
  modes.multiball = true;
  modes.jackpotHits = 0;
  modes.locks = 0;
  return 'multiball';
}

/** Score a jackpot: this ride's value, counted so the next one grows. */
export function takeJackpot(modes) {
  const value = jackpotValue(modes);
  modes.jackpotHits += 1;
  return value;
}

/** Multiball is over once the extra balls are gone; the lock count is already spent. */
export function endMultiball(modes) {
  modes.multiball = false;
  modes.jackpotHits = 0;
}

/**
 * An objective completed: kind is 'neo' (all 3 rollovers), 'pearl' (the whole drop
 * bank), 'ramp', 'orbit' or 'skill'. Every completion steps the reef ladder; the
 * first four also fill in the wizard quest, and completing all four on one ball
 * starts the wizard mode. Returns { wizardStarted, tierUp }.
 */
export function objectiveDone(modes, kind, elapsed) {
  let tierUp = false;
  if (kind === 'neo' || kind === 'pearl' || kind === 'ramp' || kind === 'orbit') {
    modes.wizard.progress[kind] = true;
  }
  modes.reefSteps += 1;
  if (modes.reefSteps >= REEF.stepsPerTier && modes.reefTier < REEF.tiers) {
    modes.reefTier += 1;
    modes.reefSteps = 0;
    tierUp = true;
  }
  const p = modes.wizard.progress;
  const wizardStarted = !modes.wizard.active && p.neo && p.pearl && p.ramp && p.orbit;
  if (wizardStarted) {
    modes.wizard.active = true;
    modes.wizard.until = elapsed + WIZARD.durationSeconds;
    // The quest is spent: it must be completed again for another wizard mode.
    modes.wizard.progress = { neo: false, pearl: false, ramp: false, orbit: false };
  }
  return { wizardStarted, tierUp };
}

/** The name of the current reef tier, for the side panel. */
export function reefTierName(modes) {
  return REEF.tierNames[modes.reefTier];
}
