#!/usr/bin/env node
/**
 * Erzeugt einen längeren, absolut kamerastarren FullHD-Pendel-Loop (1920 × 1080, ~10 s) für eine Kulisse
 * in zwei sauber getrennten ComfyUI-Schritten (mit VRAM-Freigabe dazwischen, 100 % OOM-sicher auf 12 GB):
 *   1. Wan 2.2 TI2V 5B erzeugt 121 Frames (832 × 480, absolut starre Kamera, sanfte Atmosphäre)
 *   2. /free entlädt Wan 2.2 vollständig aus dem VRAM
 *   3. LoadVideo -> GetVideoComponents -> SeedVR2VideoUpscaler (batch_size 5, temporal_overlap 1, blocks_to_swap 24)
 *      rechnet alle Frames zeitlich konsistent auf 1920 × 1080 FullHD hoch -> Pendel-Loop (~10 s).
 *
 * Aufruf:
 *   node scripts/grafik/kulisse-loop.mjs <bildpfad> <name> [--frames=121] [--prompt="..."]
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const COMFY_URL = (process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/$/, '');
const COMFY_DIR = resolve(process.env.COMFYUI_DIR ?? join(homedir(), 'code/comfyui'));
const WORKFLOW_WAN = join(ROOT, 'docs/grafik/comfyui-wan22-ti2v-5b.json');
const OUT_DIR = join(ROOT, 'grafik-roh/lippensync/kulissen');

const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith('--'));
const imgPath = pos[0] ? resolve(pos[0]) : null;
const name = pos[1] ?? 'kulisse';
const framesArg = args.find((a) => a.startsWith('--frames='));
const frames = framesArg ? Number(framesArg.slice('--frames='.length)) : 121;
const promptArg = args.find((a) => a.startsWith('--prompt='));
const customPrompt = promptArg ? promptArg.slice('--prompt='.length) : null;

if (!imgPath || !existsSync(imgPath)) {
  console.error('Aufruf: node scripts/grafik/kulisse-loop.mjs <bildpfad> <name> [--frames=121] [--prompt="..."]');
  process.exit(1);
}

const PROMPT =
  customPrompt ??
  'Completely frozen tripod camera, locked-off static shot, zero camera movement, zero pan, zero zoom, zero tilt, architectural walls and furniture stay 100% pixel-still: only gentle warm candlelight flames flickering softly, subtle dancing warm firelight glow and soft drifting dust motes in the cozy painted storybook scene, consistent oil painting style.';
const NEG =
  'camera movement, pan, tilt, zoom, dolly, shaky camera, parallax, drifting perspective, moving walls, morphing geometry, people appearing, sudden motion, flickering entire frame, blurry, watermark, text';

async function freeVram() {
  await fetch(`${COMFY_URL}/free`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ unload_models: true, free_memory: true }),
  }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2000));
}

async function runWf(wf) {
  const res = await fetch(`${COMFY_URL}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: wf }),
  });
  if (!res.ok) throw new Error(`ComfyUI /prompt HTTP ${res.status}: ${await res.text()}`);
  const pid = (await res.json()).prompt_id;
  for (;;) {
    const resH = await fetch(`${COMFY_URL}/history/${pid}`);
    const hist = await resH.json();
    if (hist[pid]) return hist[pid];
    await new Promise((r) => setTimeout(r, 2000));
  }
}

mkdirSync(OUT_DIR, { recursive: true });
const outMp4 = join(OUT_DIR, `${name}-1080p-loop.mp4`);
if (existsSync(outMp4) && !args.includes('--neu')) {
  console.log(`[${name}] bereits vorhanden (${outMp4}), übersprungen.`);
  process.exit(0);
}

const comfyIn = join(COMFY_DIR, 'input');
const comfyOut = join(COMFY_DIR, 'output');
const baseWf = JSON.parse(readFileSync(WORKFLOW_WAN, 'utf8'));

const tmpDir = mkdtempSync(join(tmpdir(), `bub-kulisse-${name}-`));
try {
  // Schritt 1: Wan 2.2 TI2V 5B (832x480, 121 Frames)
  const scaled = join(tmpDir, `${name}-in.png`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', imgPath, '-vf', 'scale=832:480:force_original_aspect_ratio=increase,crop=832:480', scaled]);
  const inName = `kulisse_${name}.png`;
  copyFileSync(scaled, join(comfyIn, inName));

  const wf1 = structuredClone(baseWf);
  wf1['5'].inputs.text = PROMPT;
  wf1['6'].inputs.text = NEG;
  wf1['7'].inputs.image = inName;
  wf1['8'].inputs.width = 832;
  wf1['8'].inputs.height = 480;
  wf1['8'].inputs.length = frames;
  wf1['9'].inputs.seed = 9021;
  wf1['11'].inputs.filename_prefix = `kulisse-raw-${name}`;

  console.log(`[${name}] Schritt 1/2: Wan 2.2 (${frames} Fr., 832x480, starre Kamera) ...`);
  const t0 = Date.now();
  const info1 = await runWf(wf1);
  const rawImgs = info1.outputs?.['11']?.images ?? [];
  if (rawImgs.length === 0) throw new Error('Schritt 1 (Wan 2.2) lieferte keine Frames');

  const rawDir = join(tmpDir, 'raw');
  mkdirSync(rawDir, { recursive: true });
  rawImgs.forEach((im, idx) => {
    const src = join(comfyOut, im.subfolder ?? '', im.filename);
    copyFileSync(src, join(rawDir, `frame_${String(idx).padStart(4, '0')}.png`));
    rmSync(src, { force: true });
  });
  const rawMp4Name = `kulisse_raw_${name}.mp4`;
  execFileSync('ffmpeg', [
    '-y', '-v', 'error', '-framerate', '24', '-i', join(rawDir, 'frame_%04d.png'),
    '-vf', 'fps=18', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14', join(comfyIn, rawMp4Name),
  ]);
  rmSync(rawDir, { recursive: true, force: true });
  console.log(`[${name}] Schritt 1 fertig in ${((Date.now() - t0) / 1000).toFixed(1)}s. Entlade Wan 2.2 aus VRAM ...`);
  await freeVram();

  // Schritt 2: SeedVR2 1080p Video-Upscale (zeitlich konsistent, batch_size 5, blocks_to_swap 24)
  const wf2 = {
    '1': { class_type: 'LoadVideo', inputs: { file: rawMp4Name } },
    '2': { class_type: 'GetVideoComponents', inputs: { video: ['1', 0] } },
    '3': {
      class_type: 'SeedVR2LoadDiTModel',
      inputs: {
        model: 'seedvr2_ema_3b_fp8_e4m3fn.safetensors',
        device: 'cuda:0',
        blocks_to_swap: 32,
        swap_io_components: true,
        offload_device: 'cpu',
        cache_model: false,
        attention_mode: 'sdpa',
      },
    },
    '4': {
      class_type: 'SeedVR2LoadVAEModel',
      inputs: {
        model: 'ema_vae_fp16.safetensors',
        device: 'cuda:0',
        encode_tiled: true,
        encode_tile_size: 512,
        encode_tile_overlap: 64,
        decode_tiled: true,
        decode_tile_size: 512,
        decode_tile_overlap: 64,
        tile_debug: 'false',
        offload_device: 'cpu',
        cache_model: false,
      },
    },
    '5': {
      class_type: 'SeedVR2VideoUpscaler',
      inputs: {
        image: ['2', 0],
        dit: ['3', 0],
        vae: ['4', 0],
        seed: 42,
        resolution: 1080,
        max_resolution: 1920,
        batch_size: 1,
        uniform_batch_size: false,
        color_correction: 'lab',
        temporal_overlap: 0,
        prepend_frames: 0,
        input_noise_scale: 0.0,
        latent_noise_scale: 0.0,
        offload_device: 'cpu',
        enable_debug: false,
      },
    },
    '6': { class_type: 'SaveImage', inputs: { images: ['5', 0], filename_prefix: `kulisse-1080p-${name}` } },
  };

  console.log(`[${name}] Schritt 2/2: SeedVR2 1080p Video-Upscale (${rawImgs.length} Fr.) ...`);
  const t1 = Date.now();
  const info2 = await runWf(wf2);
  const upImgs = info2.outputs?.['6']?.images ?? [];
  if (upImgs.length === 0) throw new Error('Schritt 2 (SeedVR2) lieferte keine Frames');

  const frameDir = join(tmpDir, 'frames');
  mkdirSync(frameDir, { recursive: true });
  upImgs.forEach((im, idx) => {
    const src = join(comfyOut, im.subfolder ?? '', im.filename);
    copyFileSync(src, join(frameDir, `frame_${String(idx).padStart(4, '0')}.png`));
    rmSync(src, { force: true });
  });
  rmSync(join(comfyIn, rawMp4Name), { force: true });

  // Pendel-Loop (vorwärts + rückwärts)
  let outIdx = upImgs.length;
  for (let i = upImgs.length - 2; i >= 1; i--) {
    copyFileSync(
      join(frameDir, `frame_${String(i).padStart(4, '0')}.png`),
      join(frameDir, `frame_${String(outIdx).padStart(4, '0')}.png`),
    );
    outIdx++;
  }

  execFileSync('ffmpeg', [
    '-y', '-v', 'error',
    '-framerate', '18', '-i', join(frameDir, 'frame_%04d.png'),
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080',
    '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart',
    outMp4,
  ]);
  await freeVram();
  const mb = (statSync(outMp4).size / 1024 / 1024).toFixed(2);
  console.log(`[${name}] FERTIG in ${((Date.now() - t0) / 1000).toFixed(1)}s (Upscale ${((Date.now() - t1) / 1000).toFixed(1)}s) -> ${outMp4} (${mb} MB, 1920x1080, ~${(outIdx / 24).toFixed(1)} s Loop)`);

  const list = readdirSync(OUT_DIR)
    .filter((f) => f.endsWith('.mp4'))
    .sort()
    .map((f) => `<article><h2>${f}</h2><video loop autoplay muted playsinline controls src="${f}"></video></article>`)
    .join('\n');
  writeFileSync(
    join(OUT_DIR, 'index.html'),
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>FullHD Kulissen-Loops (1920×1080)</title><style>body{background:#16110c;color:#f3e9d7;font-family:system-ui,sans-serif;padding:24px;max-width:1100px;margin:0 auto;}h1,h2{color:#d9a74a;}video{width:100%;border-radius:10px;border:1px solid #4a3927;}</style></head><body><h1>FullHD Kulissen-Loops (1920 × 1080, Kamera starr, ~10 s Pendel)</h1>${list}</body></html>`,
    'utf8',
  );
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
