// KESTREL SURVEY — hand-in program (Node, standard library only).
//
// The game itself is the static site in game/ beside this file: a desktop browser loads it
// offline, no build step, no network. This program's whole job is the hand-in. It stages game/
// and screenshots/ into the output directory — MAKEFUN_OUTPUT_DIR when set, /output inside the
// grader's container — and writes the dossier the judge reads to dossier.json in that directory,
// using the vendored make.fun library (vendor/makefun-game.ts, imported unchanged).
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// To play the game locally instead: `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// This bounty's gate limits (reference/gate.json), passed to buildDossier whole. Only
// text_max_bytes shapes the dossier's bytes; the rest are refusal lines, so they are passed too —
// a local run then fails on exactly what the scorer would refuse, before anything is submitted.
const GATE: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

/** The directory this file sits in: the entry's root, where game/ and screenshots/ live. */
const entryDir = fileURLToPath(new URL('.', import.meta.url));

/** Where the hand-in goes: the grader's /output, or MAKEFUN_OUTPUT_DIR outside its container. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * Stage game/ into the output directory. Deliberately unguarded: a missing game/ is the hand-in's
 * first and loudest failure, and the copy's own error says so plainly.
 */
function stageGame(): void {
  cpSync(join(entryDir, 'game'), join(outputDir, 'game'), { recursive: true });
}

/**
 * Stage screenshots/ the same way, but tolerate its absence here: the refusal scan further down
 * then explains what belongs in it, which a bare copy error could not.
 */
function stageScreenshots(): void {
  const target = join(outputDir, 'screenshots');
  mkdirSync(target, { recursive: true });
  const source = join(entryDir, 'screenshots');
  if (existsSync(source)) cpSync(source, target, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
stageGame();
stageScreenshots();

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, GATE));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first problem it meets. The scan further down finds the rest, so
  // one local run names everything that needs fixing instead of one refusal per run.
  console.error(describeRefusal(err));
  process.exitCode = 1;
}

// ---- why a hand-in was refused: a full scan, so one run reports every problem ----

/** A count with thousands separators, spelled the same on every machine. */
function fmt(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** lstat that answers null instead of throwing (a path that vanished mid-scan, or never was). */
function statOrNull(path: string) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

/** Whether `path` is a directory; false for anything else, and for paths that cannot be stat'ed. */
function isDir(path: string): boolean {
  return statOrNull(path)?.isDirectory() ?? false;
}

/** Everything a walk of game/ found, gathered in one pass for the checks below. */
interface GameWalk {
  files: { path: string; bytes: number }[];
  directories: string[];
  specials: string[];
  unreadable: string[];
  longPaths: { path: string; bytes: number }[];
  /** Entries below the root, counted per top-level segment: where an over-cap count lives. */
  perTopLevel: Map<string, number>;
  entries: number;
  bytes: number;
}

/** Walk game/ once, depth first, recording every entry and flagging paths over `pathCap` bytes. */
function walkGameTree(root: string, pathCap: number): GameWalk {
  const walk: GameWalk = {
    files: [],
    directories: [],
    specials: [],
    unreadable: [],
    longPaths: [],
    perTopLevel: new Map(),
    entries: 0,
    bytes: 0,
  };
  const visit = (rel: string): void => {
    let listing;
    try {
      listing = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      walk.unreadable.push(`game/${rel === '' ? '' : `${rel}/`} cannot be read`);
      return;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > pathCap) walk.longPaths.push({ path, bytes: pathBytes });
      walk.entries++;
      if (rel !== '') {
        const top = path.split('/')[0]!;
        walk.perTopLevel.set(top, (walk.perTopLevel.get(top) ?? 0) + 1);
      }
      const st = statOrNull(join(root, path));
      if (st?.isDirectory()) {
        walk.directories.push(path);
        visit(path);
      } else if (st?.isFile()) {
        walk.files.push({ path, bytes: st.size });
        walk.bytes += st.size;
      } else {
        walk.specials.push(path);
      }
    }
  };
  visit('');
  return walk;
}

/** Every way the staged game/ breaks the gate: tree caps, stray links, and the index.html rules. */
function gameProblems(dir: string): string[] {
  const problems: string[] = [];
  const root = join(dir, 'game');
  const maxEntries = GATE.game_max_files ?? Infinity;
  const maxBytes = GATE.game_max_bytes ?? Infinity;
  const pathCap = GATE.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  if (!isDir(root)) {
    problems.push('game/ is missing or not a directory — the game is a folder of static files, its index.html at its root');
    return problems;
  }
  const walk = walkGameTree(root, pathCap);
  problems.push(...walk.unreadable);
  for (const p of walk.longPaths.slice(0, 5)) {
    problems.push(`game/${p.path} is a path of ${fmt(p.bytes)} bytes (cap ${fmt(pathCap)})`);
  }
  if (walk.longPaths.length > 5) {
    problems.push(`… and ${fmt(walk.longPaths.length - 5)} more paths under game/ over ${fmt(pathCap)} bytes`);
  }
  if (walk.entries > maxEntries) {
    const busiest = [...walk.perTopLevel]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${fmt(count)})`);
    problems.push(
      `game/ holds ${fmt(walk.entries)} files and directories (cap ${fmt(maxEntries)})` +
        (busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''),
    );
  }
  if (walk.bytes > maxBytes) {
    const largest = [...walk.files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`);
    problems.push(`game/'s files come to ${fmt(walk.bytes)} bytes (cap ${fmt(maxBytes)}); the largest: ${largest.join(', ')}`);
  }
  for (const path of walk.specials) {
    problems.push(`game/${path} is a symbolic link or special file — game/ holds plain files and directories only`);
  }
  const index = walk.files.find((f) => f.path === 'index.html');
  if (walk.directories.includes('index.html')) {
    problems.push('game/index.html is a directory, not the page');
  } else if (index === undefined) {
    problems.push('game/index.html is missing — the page a browser opens, at the root of game/');
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is ${fmt(index.bytes)} bytes (cap ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
  return problems;
}

/** Every way the staged screenshots/ breaks the gate: count, name, size, and PNG-or-JPEG format. */
function screenshotProblems(dir: string): string[] {
  const root = join(dir, 'screenshots');
  // The dossier's own ceilings bind too: whichever of the gate's cap and the dossier's is tighter.
  const maxShots = Math.min(GATE.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(GATE.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(root)) {
    return ['screenshots/ is missing or not a directory — it holds the PNG or JPEG screenshots, the first by name the cover'];
  }
  let names: string[];
  try {
    names = readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    return ['screenshots/ cannot be read'];
  }
  const problems: string[] = [];
  if (names.length === 0) problems.push('screenshots/ holds no image — the first by name is the cover');
  if (names.length > maxShots) {
    problems.push(`screenshots/ holds ${fmt(names.length)} files (cap ${fmt(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(root, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = statOrNull(path)?.size ?? 0;
    if (size > maxShotBytes) problems.push(`screenshots/${name} is ${fmt(size)} bytes (cap ${fmt(maxShotBytes)})`);
    // The format is read from the file's first bytes, never from its name.
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`screenshots/${name} is neither a PNG nor a JPEG — screenshots/ holds only the images (keep a file such as shots.json beside it, not in it)`);
    }
  }
  return problems;
}

/** The stderr text for a refused hand-in: every problem the scan finds, then buildDossier's own words. */
function describeRefusal(err: DossierError): string {
  let problems: string[] = [];
  try {
    problems = [...gameProblems(outputDir), ...screenshotProblems(outputDir)];
  } catch {
    // A file went away mid-scan; buildDossier's own message below still names what it refused.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written — ${problems.length} problem${problems.length === 1 ? '' : 's'}:`,
    ...problems.map((line) => `  - ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
