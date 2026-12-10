// Neon Reef Pinball — the hand-in program (Node 22, standard library only). The game is
// this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library, no network request). This program copies
// game/ and screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files
// in game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every file under `dir`, as paths relative to it. */
function walk(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...walk(dir, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

/**
 * The refusals buildDossier would make of this output, one line each, where buildDossier
 * itself stops at the first: a cap with the path over it and what was measured, or another
 * rule a file breaks. It reads only directory listings and each screenshot's first bytes.
 */
function refusalReport(dir: string): string[] {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  const gameFiles = existsSync(gameDir) ? walk(gameDir) : [];
  let gameBytes = 0;
  for (const rel of gameFiles) {
    const bytes = statSync(join(gameDir, rel)).size;
    gameBytes += bytes;
    if (new TextEncoder().encode(rel).length > caps.game_path_max_bytes) {
      lines.push(`dossier cap: game/${rel} path is over ${caps.game_path_max_bytes} bytes`);
    }
  }
  if (gameFiles.length > caps.game_max_files) {
    lines.push(`dossier cap: game/ has ${gameFiles.length} files, over ${caps.game_max_files}`);
  }
  if (gameBytes > caps.game_max_bytes) {
    lines.push(`dossier cap: game/ is ${gameBytes} bytes, over ${caps.game_max_bytes}`);
  }
  const shotsDir = join(dir, 'screenshots');
  const shots = existsSync(shotsDir) ? walk(shotsDir).filter((f) => !f.startsWith('.')) : [];
  if (shots.length > caps.screenshots.max) {
    lines.push(`dossier cap: screenshots/ has ${shots.length} images, over ${caps.screenshots.max}`);
  }
  for (const rel of shots) {
    const bytes = statSync(join(shotsDir, rel)).size;
    if (bytes > caps.screenshots.max_bytes) {
      lines.push(`dossier cap: screenshots/${rel} is ${bytes} bytes, over ${caps.screenshots.max_bytes}`);
    }
  }
  const dossierPath = join(dir, 'dossier.json');
  if (existsSync(dossierPath) && statSync(dossierPath).size > DOSSIER_MAX_BYTES) {
    lines.push(`dossier cap: dossier.json is over ${DOSSIER_MAX_BYTES} bytes`);
  }
  return lines;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is
  // over, and exit 1. The grader keeps a run's output from you, so a local run (above) is
  // where you read this before you submit.
  console.error(`dossier: ${err.message}`);
  for (const line of refusalReport(out)) console.error(line);
  process.exitCode = 1;
}
