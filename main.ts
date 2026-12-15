// Twinlight Harbor — make.fun hand-in program (Node 22, no dependencies).
//
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json with buildDossier from the kit's vendor library, using this
// competition's caps. Deterministic: sorted traversal, no clock, no network,
// no randomness — two runs write byte-identical trees.

import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot: string = dirname(fileURLToPath(import.meta.url));
const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// This competition's dossier caps (kit gate): 160 KiB of source text,
// 3-4 screenshots of at most 256 KiB, game/ within 993 entries / 48 MiB.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

/** Remove every entry inside `dir` but never `dir` itself (the grader mounts it). */
function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir).sort()) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Copy a directory tree in sorted order; returns [files, bytes]. */
function copyTree(from: string, to: string): [number, number] {
  mkdirSync(to, { recursive: true });
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(from, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      const [f, b] = copyTree(src, dst);
      files += f;
      bytes += b;
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      files += 1;
      bytes += statSync(src).size;
    } else {
      throw new Error(`refusing to copy non-file entry: ${src}`);
    }
  }
  return [files, bytes];
}

/** Pixel size of a PNG or JPEG from its header bytes (no image library needed). */
function imageSize(path: string): [number, number] {
  const b = readFileSync(path);
  const isPng = b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (isPng) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) break;
      const marker = b[at + 1]!;
      const len = b.readUInt16BE(at + 2);
      // Start-of-frame markers carry height then width (excluding DHT/JPG/DAC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
      }
      at += 2 + len;
    }
  }
  throw new Error(`cannot read image size of ${path} (expected PNG or JPEG)`);
}

/** Fail loudly before hand-in if a screenshot breaks the competition's limits. */
function checkScreenshots(names: string[]): void {
  for (const name of names) {
    const path = join(repoRoot, 'screenshots', name);
    const bytes = statSync(path).size;
    if (bytes > DOSSIER_CAPS.screenshots.max_bytes) {
      throw new Error(`screenshots/${name} is ${bytes} bytes, over the 262144-byte cap`);
    }
    const [w, h] = imageSize(path);
    if (Math.max(w, h) > 1280 || Math.min(w, h) < 480) {
      throw new Error(`screenshots/${name} is ${w}x${h}; long side must be <=1280, short side >=480`);
    }
  }
}

function main(): void {
  for (const required of ['game/index.html', 'screenshots']) {
    if (!existsSync(join(repoRoot, required))) {
      throw new Error(`missing ${required} in repository`);
    }
  }
  const shots = readdirSync(join(repoRoot, 'screenshots'))
    .filter((name) => /\.(png|jpe?g)$/i.test(name))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`expected 3-4 screenshots, found ${shots.length}`);
  }
  checkScreenshots(shots);

  clearContents(outputDir);
  const [gameFiles, gameBytes] = copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  const [shotFiles, shotBytes] = copyTree(
    join(repoRoot, 'screenshots'),
    join(outputDir, 'screenshots'),
  );
  const dossier = buildDossier(outputDir, { ...DOSSIER_CAPS });
  if (dossier.length > 1572864) {
    throw new Error(`dossier.json would be ${dossier.length} bytes, over the 1.5 MiB cap`);
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  console.log(
    `twinlight-harbor: game/ ${gameFiles} files (${gameBytes} bytes), ` +
      `screenshots/ ${shotFiles} files (${shotBytes} bytes), ` +
      `dossier.json ${dossier.length} bytes -> ${outputDir}`,
  );
}

main();
