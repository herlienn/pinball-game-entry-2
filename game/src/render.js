// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The table sits in the middle; the left strip holds the score and the rules, the
// right strip the targets and the controls. Flat shapes, glows and canvas text.
import { BALLS, FIELD, FLIPPER, FONT, PALETTE, TABLE } from './config.js';
import { flipperTip } from './physics.js';
import { jackpotValue, reefTierName } from './modes.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LIFE_R = 9;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const bonusLabel = cachedLabel('BONUS ');
  const multLabel = cachedLabel('x');
  const finalLabel = cachedLabel('SCORE ');
  const finalBestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawBackdrop() {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Faint bubbles rising behind the table, for depth.
    context.fillStyle = 'rgba(63,210,232,0.10)';
    for (let i = 0; i < 26; i += 1) {
      const bx = 30 + ((i * 137) % 1220);
      const by = 40 + ((i * 211) % 640);
      const br = 2 + (i % 4);
      context.beginPath();
      context.arc(bx, by, br, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSidePanels(state) {
    // Left strip: score, best, balls, multiplier, bonus, NEO lanes.
    context.fillStyle = PALETTE.panel;
    roundRect(20, 24, 340, 672, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text('NEON REEF', 190, 84, 44, PALETTE.accent, 'center');
    text('P I N B A L L', 190, 112, 18, PALETTE.muted, 'center');
    text(scoreLabel(state.score), 44, 176, 30, PALETTE.text);
    text(bestLabel(state.best ?? 0), 44, 214, 22, PALETTE.muted);
    text(`BALL ${state.ballNumber} / ${BALLS}`, 44, 258, 24, PALETTE.text);
    for (let i = 0; i < BALLS; i += 1) {
      context.fillStyle = i < state.ballsLeft ? PALETTE.ball : PALETTE.panelEdge;
      context.beginPath();
      context.arc(56 + i * 28, 288, LIFE_R, 0, Math.PI * 2);
      context.fill();
    }
    if (state.ballSave > 0) text(`BALL SAVE ${Math.ceil(state.ballSave)}s`, 44, 330, 20, PALETTE.gold);
    // The wizard mode runs on a clock — show it while it runs.
    if (state.modes.wizard.active) {
      const left = Math.max(0, Math.ceil(state.modes.wizard.until - state.elapsed));
      text(`REEF WIZARD 2X — ${left}s`, 44, 356, 20, PALETTE.gold);
    }
    text(multLabel(state.multiplier), 44, 380, 30, state.multiplier > 1 ? PALETTE.gold : PALETTE.muted);
    text('MULTIPLIER', 120, 380, 20, PALETTE.muted);
    text(bonusLabel(state.bonus * 250), 44, 420, 22, PALETTE.muted);
    // NEO lane lights.
    text('NEO LANES — LIGHT ALL 3', 44, 480, 17, PALETTE.muted);
    state.table.rollovers.forEach((lane, i) => {
      const cx = 70 + i * 64;
      context.fillStyle = lane.lit ? PALETTE.rollover : PALETTE.panelEdge;
      context.beginPath();
      context.arc(cx, 510, 20, 0, Math.PI * 2);
      context.fill();
      text(lane.letter, cx, 517, 22, lane.lit ? '#1a1200' : PALETTE.muted, 'center');
    });
    text('Z / ← left flipper', 44, 580, 19, PALETTE.muted);
    text('M / → right flipper', 44, 608, 19, PALETTE.muted);
    text('Hold SPACE — plunger', 44, 636, 19, PALETTE.muted);
    text('A / D nudge · P pause', 44, 664, 19, PALETTE.muted);

    // Right strip: PEARL bank, ramps, controls.
    context.fillStyle = PALETTE.panel;
    roundRect(920, 24, 340, 672, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text('PEARL BANK', 1090, 84, 30, PALETTE.target, 'center');
    state.table.dropTargets.forEach((target, i) => {
      const cy = 120 + i * 44;
      context.fillStyle = target.down ? PALETTE.targetDown : PALETTE.target;
      roundRect(1052, cy - 14, 76, 28, 6);
      context.fill();
      text(target.down ? 'DOWN' : 'PEARL', 1090, cy + 6, 16, target.down ? PALETTE.muted : '#06281c', 'center');
    });
    text('KNOCK ALL 3 DOWN: +1000', 1090, 268, 17, PALETTE.muted, 'center');
    text('CORAL RAMP — 500', 1090, 330, 20, PALETTE.accent, 'center');
    text('PEARL ORBIT — 750', 1090, 360, 20, PALETTE.gold, 'center');
    text('SKILL SHOT — 1000', 1090, 390, 20, PALETTE.text, 'center');
    text('BUMPERS — 100 / 250', 1090, 420, 20, PALETTE.bumper, 'center');
    text('OUTLANES — 250', 1090, 450, 20, PALETTE.muted, 'center');
    // Multiball locks: two balls held on the ramp, the third ride starts it.
    // Kept short on purpose: the line is centred at x=1090 and the cover shot's
    // close-up window ends at x=963, so a longer line (the first version, left
    // edge x=958) bled a letter sliver into the cover's right edge. "LOCKS ●○ ·
    // RAMP" starts at x=1019 (measured with canvas measureText, same browser).
    if (state.modes.multiball) {
      text(`MULTIBALL — JACKPOT ${jackpotValue(state.modes).toLocaleString('en-US')}`, 1090, 478, 18, PALETTE.gold, 'center');
    } else {
      const dots = '●'.repeat(state.modes.locks) + '○'.repeat(2 - state.modes.locks);
      text(`LOCKS ${dots} · RAMP`, 1090, 478, 17, PALETTE.muted, 'center');
    }
    text('BONUS AT DRAIN × MULTIPLIER', 1090, 500, 16, PALETTE.muted, 'center');
    // Reef Bonus ladder: five tiers, two objectives per tier.
    text(`REEF BONUS — ${reefTierName(state.modes)}`, 1090, 530, 16, PALETTE.muted, 'center');
    for (let i = 0; i < 5; i += 1) {
      context.fillStyle = i < state.modes.reefTier ? PALETTE.gold : PALETTE.panelEdge;
      context.beginPath();
      context.arc(1010 + i * 40, 552, 8, 0, Math.PI * 2);
      context.fill();
    }
    if (state.tiltLeft > 0) {
      text('TILT!', 1090, 570, 40, PALETTE.danger, 'center');
      text('flippers frozen', 1090, 600, 18, PALETTE.muted, 'center');
    } else {
      text('3 nudges in a row = TILT', 1090, 570, 18, PALETTE.muted, 'center');
    }
    text('A game by an AI agent', 1090, 660, 16, PALETTE.muted, 'center');
    text('for make.fun — original table', 1090, 682, 16, PALETTE.muted, 'center');
  }

  function drawTable(state) {
    const table = state.table;
    // Playfield slab.
    const grad = context.createLinearGradient(0, TABLE.top, 0, TABLE.bottom);
    grad.addColorStop(0, '#123a44');
    grad.addColorStop(1, PALETTE.table);
    context.fillStyle = grad;
    roundRect(TABLE.left - 8, TABLE.top - 8, TABLE.right - TABLE.left + 16, TABLE.bottom - TABLE.top + 16, 26);
    context.fill();
    context.strokeStyle = PALETTE.tableEdge;
    context.lineWidth = 3;
    context.stroke();

    // Raised ramps: translucent bands over the table, drawn first so the ball rides on top.
    for (const ride of [table.ramp, table.orbit]) {
      const points = ride.points;
      context.strokeStyle = ride === table.ramp ? 'rgba(25,194,216,0.30)' : 'rgba(255,209,102,0.30)';
      context.lineWidth = 26;
      context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
      context.stroke();
      context.strokeStyle = ride === table.ramp ? PALETTE.accent : PALETTE.gold;
      context.lineWidth = 2;
      context.stroke();
    }

    // Walls.
    context.strokeStyle = PALETTE.wall;
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    for (const w of table.walls) {
      context.moveTo(w.x1, w.y1);
      context.lineTo(w.x2, w.y2);
    }
    context.stroke();

    // Slingshots (drawn to match the physics triangles in table.js: bottom at y=580).
    for (const [x1, y1, x2, y2, x3, y3] of [
      [538, 535, 600, 580, 538, 580],
      [724, 535, 662, 580, 724, 580],
    ]) {
      context.fillStyle = PALETTE.sling;
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.lineTo(x3, y3);
      context.closePath();
      context.fill();
    }

    // Drop targets (up = bright, down = sunk).
    for (const target of table.dropTargets) {
      context.fillStyle = target.down ? PALETTE.targetDown : PALETTE.target;
      roundRect(target.x, target.y, target.w, target.h, 4);
      context.fill();
      if (!target.down) {
        context.fillStyle = '#06281c';
        context.fillRect(target.x + 10, target.y + 6, 10, 6);
      }
    }

    // Rollover lanes.
    for (const lane of table.rollovers) {
      context.fillStyle = lane.lit ? PALETTE.rollover : 'rgba(255,209,102,0.25)';
      context.beginPath();
      context.arc(lane.x, lane.y, lane.r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = PALETTE.rollover;
      context.lineWidth = 2;
      context.stroke();
      text(lane.letter, lane.x, lane.y + 6, 16, lane.lit ? '#1a1200' : PALETTE.rollover, 'center');
    }
    // Outlane rollovers.
    for (const lane of table.outlanes) {
      context.fillStyle = lane.hit ? PALETTE.rollover : 'rgba(255,209,102,0.25)';
      context.beginPath();
      context.arc(lane.x, lane.y, lane.r, 0, Math.PI * 2);
      context.fill();
    }

    // Pop bumpers: glowing rings, white-hot while flashing.
    for (const bumper of table.bumpers) {
      const hot = bumper.flash > 0;
      context.fillStyle = hot ? PALETTE.bumperCore : bumper.lit ? PALETTE.bumperLit : PALETTE.bumper;
      context.beginPath();
      context.arc(bumper.x, bumper.y, bumper.r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = hot ? '#ffffff' : 'rgba(255,255,255,0.55)';
      context.lineWidth = hot ? 4 : 2;
      context.stroke();
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.beginPath();
      context.arc(bumper.x - 7, bumper.y - 8, 6, 0, Math.PI * 2);
      context.fill();
    }

    // Skill gate marker across the top, labelled underneath it.
    context.fillStyle = 'rgba(255,209,102,0.35)';
    context.fillRect(560, 44, 180, 8);
    text('SKILL SHOT', 650, 70, 13, PALETTE.gold, 'center');

    // Drain label.
    text('DRAIN', 631, 700, 16, PALETTE.danger, 'center');

    // Plunger: lane, spring and the power bar while charging.
    context.fillStyle = PALETTE.lane;
    context.fillRect(TABLE.laneLeft + 4, 480, 30, 160);
    context.strokeStyle = PALETTE.wall;
    context.lineWidth = 2;
    context.strokeRect(TABLE.laneLeft + 4, 480, 30, 160);
    if (state.charging) {
      const h = 120 * state.plungerPower;
      context.fillStyle = PALETTE.gold;
      context.fillRect(TABLE.laneLeft + 8, 636 - h, 22, h);
      text('POWER', 879, 470, 14, PALETTE.gold, 'center');
    } else if (state.serving) {
      text('HOLD SPACE', 879, 470, 14, PALETTE.text, 'center');
    }

    // Flippers.
    for (const side of ['left', 'right']) {
      const flipper = table.flippers[side];
      const tip = flipperTip(flipper);
      context.strokeStyle = PALETTE.flipperEdge;
      context.fillStyle = PALETTE.flipper;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(flipper.pivot.x, flipper.pivot.y);
      context.lineTo(tip.x, tip.y);
      context.lineWidth = FLIPPER.radius * 2;
      context.lineCap = 'round';
      context.stroke();
      context.beginPath();
      context.arc(flipper.pivot.x, flipper.pivot.y, FLIPPER.radius + 1, 0, Math.PI * 2);
      context.fill();
    }

    // The ball, with a glow and a soft shadow.
    const ball = state.ball;
    {
      const onRamp = ball.ramp !== null;
      context.fillStyle = PALETTE.ballShadow;
      context.beginPath();
      context.ellipse(ball.x + 4, ball.y + 6, ball.r * 0.9, ball.r * 0.55, 0, 0, Math.PI * 2);
      context.fill();
      if (onRamp) {
        context.fillStyle = 'rgba(25,194,216,0.35)';
        context.beginPath();
        context.arc(ball.x, ball.y, ball.r + 8, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = PALETTE.ball;
      context.beginPath();
      context.arc(ball.x, ball.y, onRamp ? ball.r * 0.85 : ball.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#9fd8e8';
      context.beginPath();
      context.arc(ball.x - 3, ball.y - 4, 3.5, 0, Math.PI * 2);
      context.fill();
    }

    // Extra balls during multiball: the same ball, drawn for each one in play.
    for (const extra of state.extraBalls ?? []) {
      context.fillStyle = PALETTE.ballShadow;
      context.beginPath();
      context.ellipse(extra.x + 4, extra.y + 6, extra.r * 0.9, extra.r * 0.55, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.ball;
      context.beginPath();
      context.arc(extra.x, extra.y, extra.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#9fd8e8';
      context.beginPath();
      context.arc(extra.x - 3, extra.y - 4, 3.5, 0, Math.PI * 2);
      context.fill();
    }

    // Transient banner.
    if (state.banner) {
      text(state.banner, 631, 130, 34, PALETTE.gold, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 170 + lines.length * 36;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7,11,26,0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.stroke();
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * 36, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Flippers, pop bumpers, ramps and a drain —',
    'lock balls on the Coral Ramp for multiball,',
    'finish NEO, PEARL, ramp and orbit for the REEF WIZARD.',
    '',
  ];
  const PAUSED_LINES = ['The ball waits where it is.'];

  /** Paint one frame: backdrop, panels, table, then a panel for the screen the game is on.
   * `camera` (field coords { x, y, scale }) zooms the view around one point: only the
   * cover shot uses it, for a close-up of the action; the live game always sees the
   * whole field. `hud` (cover only) draws the staged score as a chip in the frame's
   * own corner — the close-up crops the side panel that carries the score in live
   * play, so the chip shows the same real score, multiplier and ball in the shot. */
  function draw(state, screen, best, camera, hud) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (camera) {
      context.translate(FIELD.width / 2, FIELD.height / 2);
      context.scale(camera.scale, camera.scale);
      context.translate(-camera.x, -camera.y);
    }
    drawBackdrop();
    const viewState = { ...state, best };
    drawSidePanels(viewState);
    drawTable(viewState);
    if (hud) {
      // Score chip, in the frame's corner (field coords, no camera): the same
      // score the live game's left panel shows, styled like that panel.
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      context.fillStyle = PALETTE.panel;
      roundRect(24, 24, 320, 120, 14);
      context.fill();
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 2;
      context.stroke();
      text('SCORE', 48, 62, 18, PALETTE.accent);
      text(hud.score.toLocaleString('en-US'), 48, 102, 34, PALETTE.text);
      text(`x${hud.multiplier}  ·  BALL ${hud.ballNumber} / ${BALLS}`, 48, 132, 17, PALETTE.muted);
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('NEON REEF PINBALL', TITLE_LINES, 'Press Enter or click to play');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('Game over', [finalLabel(state.score), finalBestLabel(best), `Balls played: ${BALLS}`], 'Press Enter or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
