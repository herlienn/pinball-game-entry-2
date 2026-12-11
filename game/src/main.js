// Neon Reef Pinball — boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random source. ?shot=cover|ramp|bonus|over (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_BONUS,
  EVENT_BUMPER,
  EVENT_DRAIN,
  EVENT_JACKPOT,
  EVENT_LAUNCH,
  EVENT_LOCK,
  EVENT_MULTIBALL,
  EVENT_OVER,
  EVENT_RAMP,
  EVENT_ROLLOVER,
  EVENT_SAVE,
  EVENT_SKILL,
  EVENT_SLING,
  EVENT_TARGET,
  EVENT_TILT,
  EVENT_WIZARD,
} from './world.js';
import { ACTION_CONFIRM, ACTION_NUDGE_LEFT, ACTION_NUDGE_RIGHT, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSounds } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSounds();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.camera, scene.hud);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let leftHeld = false;
  let rightHeld = false;
  // Nudges are queued by handleActions (once a frame) and spent by the next step();
  // taking them in both places used to eat them before the world ever saw them.
  let pendingNudge = { left: false, right: false };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sounds.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three balls. Hold Space to launch.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    sounds.gameOver();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    pendingNudge.left = !!(actions & ACTION_NUDGE_LEFT);
    pendingNudge.right = !!(actions & ACTION_NUDGE_RIGHT);
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playSounds(events, rampKind) {
    if (events & EVENT_BUMPER) sounds.bumper();
    if (events & EVENT_SLING) sounds.sling();
    if (events & EVENT_TARGET) sounds.target();
    if (events & EVENT_ROLLOVER) sounds.rollover();
    if (events & EVENT_RAMP) {
      if (rampKind === 'orbit') sounds.orbit();
      else sounds.ramp();
    }
    if (events & EVENT_LAUNCH) sounds.launch();
    if (events & EVENT_SAVE) sounds.save();
    else if (events & EVENT_DRAIN) sounds.drain();
    if (events & EVENT_SKILL) sounds.skill();
    if (events & EVENT_TILT) sounds.tilt();
    if (events & EVENT_BONUS) sounds.skill();
    if (events & EVENT_LOCK) sounds.lock();
    if (events & EVENT_MULTIBALL) sounds.multiball();
    if (events & EVENT_JACKPOT) sounds.jackpot();
    if (events & EVENT_WIZARD) sounds.wizard();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { left: false, right: false, plunger: false, nudgeLeft: false, nudgeRight: false }, true);
      return;
    }
    const actions = { left: input.leftFlipper(), right: input.rightFlipper(), plunger: input.plungerHeld(), nudgeLeft: pendingNudge.left, nudgeRight: pendingNudge.right };
    pendingNudge.left = false;
    pendingNudge.right = false;
    if (actions.left && !leftHeld) sounds.flip();
    if (actions.right && !rightHeld) sounds.flip();
    leftHeld = actions.left;
    rightHeld = actions.right;
    const rampKind = world.state.ball.ramp ? world.state.ball.ramp.kind : null;
    const events = world.step(STEP, actions, false);
    playSounds(events, rampKind);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_DRAIN) {
      announce(`Ball drained. ${world.state.ballsLeft} left. Score ${world.state.score}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Test hooks: the playtest harness drives the game through these, never through the DOM.
  window.__pinball = { world, input, sounds, get screen() { return screen; }, get best() { return best; } };
  window.__sounds = sounds;

  announce('Neon Reef Pinball. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
