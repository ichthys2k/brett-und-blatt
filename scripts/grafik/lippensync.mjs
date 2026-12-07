#!/usr/bin/env node
/**
 * Erzeugt lippensynchrone Clips (#1423) für eine Figur des Märchenstammtischs lokal über ComfyUI (Wan 2.1 + InfiniteTalk).
 *
 * Aufruf:
 *   node scripts/grafik/lippensync.mjs eulenspiegel [--limit=5] [--neu] [--crf=28]
 *
 * Umgebungsvariablen:
 *   COMFYUI_URL     Standard: http://127.0.0.1:8188
 *   COMFYUI_DIR     Standard: ~/code/comfyui
 *   KLAENGE_DIR     Standard: ../brett-und-blatt-klaenge
 *   GRAFIK_DIR      Standard: ../brett-und-blatt-grafik
 *
 * Bereits vorhandene Clips unter `packages/ui/src/stammtisch/lippensync/<figur>-<hash>.mp4` werden übersprungen
 * (jederzeit abbrechbar und fortsetzbar), außer mit `--neu`.
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const COMFY_URL = (process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/$/, '');
const COMFY_DIR = resolve(process.env.COMFYUI_DIR ?? join(homedir(), 'code/comfyui'));
const KLAENGE_DIR = resolve(process.env.KLAENGE_DIR ?? join(ROOT, '../brett-und-blatt-klaenge'));
const GRAFIK_DIR = resolve(process.env.GRAFIK_DIR ?? join(ROOT, '../brett-und-blatt-grafik'));
const WORKFLOW_PATH = join(ROOT, 'docs/grafik/comfyui-wan21-infinitetalk.json');
const OUT_DIR = join(ROOT, 'packages/ui/src/stammtisch/lippensync');

const args = process.argv.slice(2);
const figure = args.find((a) => !a.startsWith('--'));
const forceNew = args.includes('--neu');
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : Infinity;
const crfArg = args.find((a) => a.startsWith('--crf='));
const crf = crfArg ? Number(crfArg.slice('--crf='.length)) : 28;

if (!figure) {
  console.error('Aufruf: node scripts/grafik/lippensync.mjs <figur> [--limit=N] [--neu] [--crf=28]');
  process.exit(1);
}

/** Gleicher FNV-1a-Schlüssel wie in `packages/ui/src/stammtisch/voices.ts`. */
function lineKey(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Liest alle bekannten Zeilen und ihre Kategorie (für die Wahl des Stimmungsbilds). */
function loadLineKinds(fig) {
  const map = new Map();
  const lineFiles = [
    'packages/ui/src/stammtisch/lines.ts',
    'packages/ui/src/stammtisch/lines-maexle.ts',
    'packages/ui/src/stammtisch/lines-skat.ts',
  ];
  for (const rel of lineFiles) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    // Block der Figur grob herausschneiden
    const blockRe = new RegExp(`\\b${fig}:\\s*\\{([\\s\\S]*?)\\n  \\},`, 'm');
    const block = src.match(blockRe)?.[1] ?? '';
    let currentKind = 'neutral';
    for (const line of block.split('\n')) {
      const kindMatch = line.match(/^\s*([a-zA-Z0-9_]+):\s*\[/);
      if (kindMatch) currentKind = kindMatch[1];
      for (const m of line.matchAll(/'([^']{2,200})'/g)) {
        map.set(lineKey(m[1]), { kind: currentKind, text: m[1] });
      }
    }
  }
  const convSrc = readFileSync(join(ROOT, 'packages/ui/src/stammtisch/conversations.ts'), 'utf8');
  const convRe = new RegExp(`who:\\s*'${fig}'[^\\n]*text:\\s*'([^']+)'`, 'g');
  for (const m of convSrc.matchAll(convRe)) {
    const key = lineKey(m[1]);
    if (!map.has(key)) map.set(key, { kind: 'gespraech', text: m[1] });
  }
  return map;
}

/** Ordnet Kategorie/Text einer der 5 Stimmungen zu. */
function moodFor(entry) {
  if (!entry) return 'neutral';
  const { kind, text } = entry;
  if (kind === 'gewinnt') return 'freude';
  if (kind === 'erhoehen' || kind === 'allIn') return 'frech';
  if (kind === 'verliert' || kind === 'ausgeschieden') return 'ueberrascht';
  if (kind === 'schieben' || kind === 'passen') return 'skeptisch';
  if (/hoppla|sowas|verloren/i.test(text)) return 'ueberrascht';
  if (/gewonnen|haha|herrlich/i.test(text)) return 'freude';
  if (/wette|alles!|all-in|erhöhen/i.test(text)) return 'frech';
  if (/\?/.test(text)) return 'skeptisch';
  return 'neutral';
}

const VIDEO_PROMPTS = {
  neutral: 'Oil painting portrait of a storybook character speaking naturally at a candlelit medieval tavern table, natural lip movement and subtle head gestures, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  freude: 'Oil painting portrait of a joyful, triumphant storybook character speaking gleefully at a candlelit medieval tavern table, expressive natural lip movement and cheerful head gestures, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  skeptisch: 'Oil painting portrait of a skeptical, sarcastic storybook character speaking dryly at a candlelit medieval tavern table, natural lip movement and subtle skeptical head tilt, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  ueberrascht: 'Oil painting portrait of a playfully sheepish storybook character speaking with a wry smile at a candlelit medieval tavern table, natural lip movement, relaxed blinking eyes and subtle head motion, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  frech: 'Oil painting portrait of a bold, daring storybook character speaking confidently at a candlelit medieval tavern table, natural lip movement and decisive head nod, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
};

function moodPortraitPath(fig, mood) {
  const stimmDir = join(GRAFIK_DIR, 'originale/packages/ui/src/stammtisch/stimmungen', fig);
  const candidate = join(stimmDir, `${mood}.png`);
  if (existsSync(candidate)) return candidate;
  const neutral = join(stimmDir, 'neutral.png');
  if (existsSync(neutral)) return neutral;
  return join(GRAFIK_DIR, `originale/packages/ui/src/stammtisch/portraits/mst-${fig}.png`);
}

function audioDuration(mp3Path) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3Path], {
    encoding: 'utf8',
  }).trim();
  return Number(out);
}

async function queuePrompt(wf) {
  const res = await fetch(`${COMFY_URL}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: wf }),
  });
  if (!res.ok) throw new Error(`ComfyUI /prompt HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.prompt_id;
}

async function waitDone(pid) {
  for (;;) {
    const res = await fetch(`${COMFY_URL}/history/${pid}`);
    if (!res.ok) throw new Error(`ComfyUI /history HTTP ${res.status}`);
    const hist = await res.json();
    if (hist[pid]) return hist[pid];
    await new Promise((r) => setTimeout(r, 2000));
  }
}

// ComfyUI erreichbar?
try {
  const ping = await fetch(`${COMFY_URL}/system_stats`);
  if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
} catch (err) {
  console.error(`ComfyUI unter ${COMFY_URL} nicht erreichbar: ${err.message}`);
  process.exit(1);
}

const audioDir = join(KLAENGE_DIR, 'stammtisch');
if (!existsSync(audioDir)) {
  console.error(`Klang-Ordner fehlt: ${audioDir}`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
const comfyIn = join(COMFY_DIR, 'input');
const comfyOut = join(COMFY_DIR, 'output');
const baseWf = JSON.parse(readFileSync(WORKFLOW_PATH, 'utf8'));
const lineKinds = loadLineKinds(figure);

const mp3Files = readdirSync(audioDir)
  .filter((f) => f.startsWith(`${figure}-`) && f.endsWith('.mp3'))
  .sort();

console.log(`Figur: ${figure} · ${mp3Files.length} Sprach-MP3s gefunden · Ziel: ${OUT_DIR}`);

const tmpDir = mkdtempSync(join(tmpdir(), `bub-lipsync-${figure}-`));
let doneCount = 0;
let skippedCount = 0;

try {
  for (const mp3Name of mp3Files) {
    if (doneCount >= limit) break;
    const hash = mp3Name.slice(figure.length + 1, -4);
    const outMp4 = join(OUT_DIR, `${figure}-${hash}.mp4`);
    if (!forceNew && existsSync(outMp4)) {
      skippedCount++;
      continue;
    }

    const entry = lineKinds.get(hash);
    const mood = moodFor(entry);
    const refPath = moodPortraitPath(figure, mood);
    if (!existsSync(refPath)) {
      throw new Error(`Referenzbild fehlt: ${refPath}`);
    }

    const mp3Path = join(audioDir, mp3Name);
    const dur = audioDuration(mp3Path);
    const rawFrames = Math.ceil(dur * 25) + 4;
    const length = Math.ceil((rawFrames - 1) / 4) * 4 + 1;

    const scaledImg = join(tmpDir, `${figure}-${mood}-480.png`);
    if (!existsSync(scaledImg)) {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', refPath, '-vf', 'scale=480:640:flags=lanczos', scaledImg]);
    }
    const inImgName = `ls_${figure}_${mood}.png`;
    const inAudName = `ls_${figure}_${hash}.mp3`;
    copyFileSync(scaledImg, join(comfyIn, inImgName));
    copyFileSync(mp3Path, join(comfyIn, inAudName));

    const wf = structuredClone(baseWf);
    wf['9'].inputs.image = inImgName;
    wf['10'].inputs.audio = inAudName;
    wf['13'].inputs.text = VIDEO_PROMPTS[mood] ?? VIDEO_PROMPTS.neutral;
    wf['15'].inputs.length = length;
    wf['16'].inputs.seed = parseInt(hash.slice(0, 6), 16) % 100000;
    wf['18'].inputs.filename_prefix = `ls-${figure}-${hash}`;

    const t0 = Date.now();
    const pid = await queuePrompt(wf);
    const info = await waitDone(pid);
    const dt = ((Date.now() - t0) / 1000).toFixed(1);

    const imgs = info.outputs?.['18']?.images ?? [];
    if (imgs.length === 0) throw new Error(`Keine Frames von ComfyUI für ${mp3Name}`);

    const frameDir = join(tmpDir, `frames-${hash}`);
    mkdirSync(frameDir, { recursive: true });
    imgs.forEach((im, idx) => {
      const src = join(comfyOut, im.subfolder ?? '', im.filename);
      copyFileSync(src, join(frameDir, `frame_${String(idx).padStart(4, '0')}.png`));
      // Aufräumen im ComfyUI-Output, damit die Platte bei 467 Clips nicht vollläuft
      rmSync(src, { force: true });
    });

    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-framerate', '25', '-i', join(frameDir, 'frame_%04d.png'),
      '-vf', 'fps=15,scale=288:384:flags=lanczos',
      '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-movflags', '+faststart',
      outMp4,
    ]);
    rmSync(frameDir, { recursive: true, force: true });

    doneCount++;
    const kb = (statSync(outMp4).size / 1024).toFixed(1);
    console.log(`[${doneCount + skippedCount}/${mp3Files.length}] ${figure}-${hash}.mp4 (${mood}, ${dur.toFixed(2)}s, ${length} Fr., ${dt}s) -> ${kb} KB | ${entry?.text ?? '?'}`);
  }
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`Fertig: ${doneCount} neu gerechnet, ${skippedCount} bereits vorhanden.`);
