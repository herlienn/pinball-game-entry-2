// The screenshot scenes behind ?shot=cover|ramp|bonus|over. The cover stages one frozen
// moment of real play — the ball just flipped off the left flipper, a bumper lit —
// painted through a close-up camera so the ball reads clearly at a glance; the game
// itself never zooms. The other scenes seed a plausible mid-game state and freeze it,
// so the renderer paints exactly that moment.
import { FLIPPER, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Flip a side when the ball is falling toward that flipper. */
function autopilot(state) {
  const ball = state.ball;
  const falling = ball.vy > 80 && ball.y > 470 && ball.y < 680;
  return {
    left: falling && ball.x > 430 && ball.x < 665,
    right: falling && ball.x > 595 && ball.x < 830,
    plunger: false,
    nudgeLeft: false,
    nudgeRight: false,
  };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Any other name stages the title.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'ramp') {
    world.reset();
    state.score = 2450;
    state.multiplier = 2;
    state.ball.ramp = {
      path: state.table.ramp.path,
      t: 0.45,
      length: state.table.ramp.path.length - 1,
      exit: state.table.ramp.exit,
      kind: 'ramp',
      points: 500,
    };
    const point = state.table.ramp.path[Math.floor(0.45 * (state.table.ramp.path.length - 1))];
    state.ball.x = point.x;
    state.ball.y = point.y;
    state.table.bumpers[0].lit = true;
    state.table.rollovers[0].lit = true;
    state.serving = false;
    state.frozen = true;
    return { screen: SCREEN_PLAY, best: 2450 };
  }
  if (name === 'bonus') {
    world.reset();
    state.score = 18400;
    state.multiplier = 3;
    state.bonus = 4;
    for (const target of state.table.dropTargets) target.down = true;
    for (const lane of state.table.rollovers) lane.lit = true;
    // A multiball moment: three balls in play, the second jackpot just paid,
    // the reef ladder at tier 4, ball save still running.
    state.modes.multiball = true;
    state.modes.jackpotHits = 1;
    state.modes.reefTier = 4;
    state.modes.locks = 0;
    state.ballSave = 8;
    state.extraBalls = [
      { x: 560, y: 390, vx: 0, vy: 0, r: 11, ramp: null },
      { x: 760, y: 330, vx: 0, vy: 0, r: 11, ramp: null },
    ];
    state.ball.x = 700;
    state.ball.y = 500;
    state.ball.vx = -120;
    state.ball.vy = 220;
    state.serving = false;
    state.banner = 'JACKPOT +2,500';
    state.bannerUntil = 99999;
    state.frozen = true;
    return { screen: SCREEN_PLAY, best: 18400 };
  }
  if (name === 'over') {
    world.reset();
    state.score = 18350;
    state.ballsLeft = 0;
    state.ballNumber = 3;
    state.ballSave = 0;
    state.frozen = true;
    return { screen: SCREEN_OVER, best: 18350 };
  }
  if (name === 'cover') {
    world.reset();
    state.score = 5400;
    state.multiplier = 2;
    state.ballNumber = 1;
    state.ballsLeft = 3;
    state.ballSave = 0;
    // Ball just flipped off the left flipper, rising toward the bumpers; the left
    // flipper is still raised, one bumper is lit and flashing, one NEO lane is lit.
    // Only the left flipper is raised — the right one rests, as in real play:
    // a raised right flipper with no ball on it read as a mistake.
    state.ball.x = 575;
    state.ball.y = 560;
    state.ball.vx = -120;
    state.ball.vy = -300;
    state.table.flippers.left.angle = FLIPPER.activeAngle;
    state.table.flippers.right.angle = Math.PI - FLIPPER.restAngle;
    state.table.bumpers[0].lit = true;
    state.table.bumpers[0].flash = 0.25;
    state.table.bumpers[2].lit = true;
    state.table.rollovers[0].lit = true;
    state.serving = false;
    state.frozen = true;
    // Close-up on the flipper action, pulled back from the round-1 zoom (2.2) so a
    // lit bumper fits in frame. The window is placed by MEASURED text extents
    // (canvas measureText in the same browser): the left panel's text ends at x 266
    // ('NEO LANES — LIGHT ALL 3') and the right panel's starts at x 964 ('BONUS AT
    // DRAIN × MULTIPLIER'). At scale 1.84 the window (x 267-963, y 273-665) sits
    // fully between those texts, so no letter sliver shows at either edge — the
    // round-5 window at 1.82 was 5 px wider than the 698 px gap and left ~3 px
    // slivers. Round 7 measured the 1.84 frame precisely (canvas pixels): bumper
    // top at screen y=3, flipper tip bottom at y=716, zero bright pixels at
    // either edge — the vertical margins were ~3 px each side. The camera is now
    // at 1.835, the smallest scale that still clears the texts: window
    // (x 266-964, y 273-665), vertical margins ~4 px top and bottom, still zero
    // bright pixels at either edge (measured on the rendered frame). The 8 px
    // target is geometrically out of reach: the content span (bumper top to
    // flipper tip, 388 field px) against the 698 px text gap caps the balanced
    // margin at ~5 px, and the last 0.4 field px of horizontal slack is what
    // keeps the slivers at zero. The orbit band's gold edge crosses the top edge
    // of the frame — the raised path continues out of the zoomed shot, as a road
    // leaves the frame; the discrete content (bumper, flipper, ball) is fully
    // inside.
    // The score lives in the side panel the zoom crops out, so the shot also
    // carries a score chip (the same real score, multiplier and ball) in its corner.
    return {
      screen: SCREEN_PLAY,
      best: 5400,
      camera: { x: 615.2, y: 468.7, scale: 1.835 },
      hud: { score: 5400, multiplier: 2, ballNumber: 1 },
    };
  }
  world.reset();
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, autopilot(state), true);
  return { screen: SCREEN_TITLE, best: 0 };
}
