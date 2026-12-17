#!/usr/bin/env node
// Erzeugt 3D-Spielfigur- oder Voxel-Prop-Varianten lokal am Desktop
// (ComfyUI: FLUX.2 klein Base + bub-stil → BiRefNet → TRELLIS.2,
// danach Blender headless aufbereiten + 8-Ansichten-Drehteller + Vorschau-Verdichtung + Kontaktbogen).
//
// Einzelmotiv:
//   node scripts/3d/erzeugen.mjs \
//     --satz ludo --name kegel --titel "Kegel (Nicht ärgern!)" \
//     --prompt "bubstil, handcrafted turned wooden board game pawn ..." \
//     [--varianten 3] [--seed 101] [--hoehe 0.045] [--kollision zylinder] \
//     [--lod0 2600] [--lod1 700] [--voxel 0.04] [--voxel-palette 24]
//
// Nacht-Batch aus Manifest (W5 #1617):
//   node scripts/3d/erzeugen.mjs --manifest scripts/3d/manifest-welten-beispiel.json [--filter baum,brunnen] [--dry-run]

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compressGlb } from './uebernehmen.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const COMFY = (process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/$/, '');
const WF_BILD = join(ROOT, 'docs/grafik/comfyui-flux2-klein-base-4b-stil-lora.json');
const WF_3D = join(ROOT, 'docs/grafik/comfyui-trellis2-bild-zu-3d.json');
const BLENDER_SCRIPT = join(ROOT, 'scripts/3d/aufbereiten.py');

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else if (a === '--dry-run') out['dry-run'] = true;
      else out[a.slice(2)] = argv[(i += 1)];
    } else {
      out._.push(a);
    }
  }
  return out;
}

function vramMiB() {
  try {
    const out = execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim();
    return Number(out.split('\n')[0]) || 0;
  } catch {
    return 0;
  }
}

const pausedPrompts = [];

async function preemptComfyIfBusy() {
  try {
    const res = await fetch(`${COMFY}/queue`);
    if (!res.ok) return;
    const q = await res.json();
    const running = Array.isArray(q.queue_running) ? q.queue_running : [];
    if (running.length === 0) return;
    for (const item of running) {
      // ComfyUI-Format: [number, prompt_id, prompt_graph, extra_data, outputs_to_execute]
      if (Array.isArray(item) && item[2] && typeof item[2] === 'object') {
        pausedPrompts.push({ prompt: item[2], extra_data: item[3] ?? {} });
      }
    }
    console.log(`⚡ ComfyUI belegt (${running.length} laufende Aufgabe) – unterbreche vorübergehend (Vorrang) …`);
    await fetch(`${COMFY}/interrupt`, { method: 'POST' });
    // Kurz warten, bis die GPU frei ist (max. 15 s)
    for (let i = 0; i < 30; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      const check = await fetch(`${COMFY}/queue`);
      if (!check.ok) break;
      const cq = await check.json();
      if (!Array.isArray(cq.queue_running) || cq.queue_running.length === 0) break;
    }
  } catch {
    // Falls /queue oder /interrupt nicht erreichbar, normal weiter
  }
}

async function restorePausedComfyJobs() {
  if (pausedPrompts.length === 0) return;
  const jobs = pausedPrompts.splice(0, pausedPrompts.length);
  console.log(`↻ Reihe ${jobs.length} zuvor unterbrochene ComfyUI-Aufgabe(n) wieder ein …`);
  for (const job of jobs) {
    try {
      await fetch(`${COMFY}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: job.prompt, client_id: randomUUID(), ...(job.extra_data ? { extra_data: job.extra_data } : {}) }),
      });
    } catch {
      // Best effort
    }
  }
}

async function comfyQueueAndWait(workflow, label, priority = true) {
  if (priority) await preemptComfyIfBusy();
  const clientId = randomUUID();
  const res = await fetch(`${COMFY}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow, client_id: clientId, ...(priority ? { front: true } : {}) }),
  });
  if (!res.ok) throw new Error(`ComfyUI /prompt (${label}): ${res.status} ${await res.text()}`);
  const { prompt_id: promptId } = await res.json();

  let peakVram = vramMiB();
  const start = Date.now();
  while (Date.now() - start < 30 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 1500));
    peakVram = Math.max(peakVram, vramMiB());
    const hRes = await fetch(`${COMFY}/history/${promptId}`);
    if (!hRes.ok) continue;
    const hist = await hRes.json();
    const entry = hist[promptId];
    if (!entry) continue;
    const status = entry.status?.status_str;
    if (status === 'error') {
      throw new Error(`ComfyUI Fehler (${label}): ${JSON.stringify(entry.status?.messages ?? entry.status)}`);
    }
    if (status === 'success' || entry.status?.completed) {
      return { outputs: entry.outputs ?? {}, sekunden: Math.round((Date.now() - start) / 100) / 10, peakVramMiB: peakVram };
    }
  }
  throw new Error(`Zeitüberschreitung in ComfyUI (${label})`);
}

/** Entlädt Modelle und gibt Grafikspeicher frei (FLUX und TRELLIS.2 passen nicht gemeinsam in 12 GB). */
async function comfyFree() {
  try {
    await fetch(`${COMFY}/free`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unload_models: true, free_memory: true }) });
    await new Promise((r) => setTimeout(r, 3000));
  } catch {
    // ComfyUI ohne /free: weiter wie bisher
  }
}

/** Wie `comfyQueueAndWait`, aber vorher Speicher frei und bei vollem Grafikspeicher ein zweiter Versuch. */
async function comfyQueueFreshly(workflow, label) {
  await comfyFree();
  try {
    return await comfyQueueAndWait(workflow, label);
  } catch (err) {
    if (!String(err?.message ?? err).includes('OutOfMemoryError')) throw err;
    // TRELLIS.2 erlaubt keine kleinere Auflösung als 1024; hilft der zweite Versuch nicht, ist das Motiv zu
    // kleinteilig (viele Voxel) – dann ein einfacheres Vorlagebild erzeugen (docs/grafik/lokal-erzeugen-3d.md).
    // Mehr Rand ums Objekt (pad_factor) hilft zwar gegen den Speicher, erzeugt aber eine Bodenplatte aus dem
    // Rand – deshalb nicht; besser ein anderes Vorlagebild.
    console.log(`  ! Grafikspeicher voll (${label}) – Speicher freigeben und noch einmal`);
    await comfyFree();
    await new Promise((r) => setTimeout(r, 10000));
    return await comfyQueueAndWait(workflow, label);
  }
}

async function comfyUploadImage(filePath, remoteName) {
  const form = new FormData();
  const blob = new Blob([readFileSync(filePath)], { type: 'image/png' });
  form.append('image', blob, remoteName);
  form.append('overwrite', 'true');
  const res = await fetch(`${COMFY}/upload/image`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`ComfyUI /upload/image: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.name;
}

async function comfyDownload(fileInfo, targetPath) {
  const params = new URLSearchParams({
    filename: fileInfo.filename,
    subfolder: fileInfo.subfolder ?? '',
    type: fileInfo.type ?? 'output',
  });
  const res = await fetch(`${COMFY}/view?${params}`);
  if (!res.ok) throw new Error(`ComfyUI /view: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, buf);
}

function findOutputFile(outputs, ext) {
  for (const nodeOut of Object.values(outputs)) {
    for (const list of Object.values(nodeOut)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (item && typeof item === 'object' && typeof item.filename === 'string' && item.filename.toLowerCase().endsWith(ext)) {
          return item;
        }
      }
    }
  }
  return null;
}

function escHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildBlenderArgs({
  rohPath,
  lod0Path,
  blendPath,
  lod1Path,
  metaPath,
  drehtellerPath,
  hoehe = '0.045',
  lod0 = '2600',
  lod1 = '700',
  textur = '512',
  kollision = 'zylinder',
  voxel = 0,
  voxelPalette = 24,
}) {
  const args = [
    '-b',
    '-P',
    BLENDER_SCRIPT,
    '--',
    '--eingabe',
    rohPath,
    '--ausgabe',
    lod0Path,
    '--blend',
    blendPath,
    '--lod1',
    lod1Path,
    '--meta',
    metaPath,
    '--drehteller',
    drehtellerPath,
    '--hoehe',
    String(hoehe),
    '--lod0',
    String(lod0),
    '--lod1-ziel',
    String(lod1),
    '--textur',
    String(textur),
    '--kollision',
    String(kollision),
  ];
  const voxelNum = Number(voxel ?? 0);
  if (Number.isFinite(voxelNum) && voxelNum > 0) {
    args.push('--voxel', String(voxelNum));
    const palNum = Number(voxelPalette ?? 24);
    if (Number.isFinite(palNum) && palNum >= 2) {
      args.push('--voxel-palette', String(Math.trunc(palNum)));
    }
  }
  return args;
}

export function loadManifest(filePath) {
  const abs = resolve(filePath);
  if (!existsSync(abs)) throw new Error(`Manifest nicht gefunden: ${abs}`);
  const parsed = JSON.parse(readFileSync(abs, 'utf8'));
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Ungültiges Manifest in ${abs}`);
  }
  const entries = Array.isArray(parsed.motive) ? parsed.motive : parsed.auftraege;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(`Manifest ${abs} enthält keine Liste "motive" oder "auftraege".`);
  }
  return { absPath: abs, data: parsed, entries };
}

export function resolveManifestJobs(manifest, cliOverrides = {}) {
  const data = manifest?.data ?? manifest;
  const entries = Array.isArray(data?.motive) ? data.motive : data?.auftraege;
  if (!Array.isArray(entries)) {
    throw new Error('Manifest benötigt ein Array "motive" oder "auftraege".');
  }
  const defaults = data.defaults ?? {};
  const filterSet = cliOverrides.filter
    ? new Set(
        String(cliOverrides.filter)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
    : null;

  const jobs = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry || typeof entry !== 'object') continue;
    const name = String(entry.name ?? '').trim();
    const prompt = String(entry.prompt ?? '').trim();
    const satz = String(cliOverrides.satz ?? entry.satz ?? data.satz ?? defaults.satz ?? '').trim();
    if (!name || !prompt || !satz) {
      throw new Error(`Manifest-Eintrag #${i + 1} benötigt "satz", "name" und "prompt".`);
    }
    if (filterSet && !filterSet.has(name)) continue;

    const voxelVal = cliOverrides.voxel ?? entry.voxel ?? defaults.voxel ?? 0;
    const paletteVal = cliOverrides.voxelPalette ?? entry.voxelPalette ?? entry['voxel-palette'] ?? defaults.voxelPalette ?? 24;
    jobs.push({
      satz,
      name,
      titel: String(entry.titel ?? `${satz} ${name}`),
      prompt,
      varianten: Number(cliOverrides.varianten ?? entry.varianten ?? defaults.varianten ?? 2),
      seed: Number(entry.seed ?? (Number(defaults.seed ?? 101) + i * 100)),
      hoehe: String(cliOverrides.hoehe ?? entry.hoehe ?? defaults.hoehe ?? '0.045'),
      lod0: String(cliOverrides.lod0 ?? entry.lod0 ?? defaults.lod0 ?? '2600'),
      lod1: String(cliOverrides.lod1 ?? entry.lod1 ?? defaults.lod1 ?? '700'),
      kollision: String(cliOverrides.kollision ?? entry.kollision ?? defaults.kollision ?? 'zylinder'),
      voxel: Number(voxelVal) || 0,
      voxelPalette: Number(paletteVal) || 24,
    });
  }
  return jobs;
}

export function writeContactSheet(outDir, { satz, name, titel, variants, voxel = 0 }) {
  const cards = variants
    .map(
      (v) => `
    <section class="variante">
      <h2>Variante ${v.n} <small>(Seed ${v.seed}${v.voxel ? `, Voxel ${v.voxel.groesse} m · ${v.voxel.farben} Farben` : ''})</small></h2>
      <div class="bilder">
        <figure><img src="v${v.n}-vorlage.png" alt="Vorlage v${v.n}"><figcaption>Vorlagebild (FLUX.2 Base + bub-stil)</figcaption></figure>
        <figure class="drehteller"><img src="v${v.n}-drehteller.png" alt="Drehteller v${v.n}"><figcaption>8-Ansichten-Drehteller (aufbereitetes 3D-Modell)</figcaption></figure>
      </div>
      <p class="werte">
        <b>Zeit:</b> Bild ${v.bildSek ?? '–'} s · 3D ${v.trellisSek ?? '–'} s · Blender ${v.blenderSek ?? '–'} s &nbsp;|&nbsp;
        <b>Peak-VRAM:</b> ${v.peakVramMiB ? (v.peakVramMiB / 1024).toFixed(1) : '–'} GB &nbsp;|&nbsp;
        <b>Dreiecke:</b> ${Number(v.rohDreiecke ?? 0).toLocaleString('de-DE')} → LOD0 <b>${Number(v.dreiecke ?? 0).toLocaleString('de-DE')}</b>${v.lod1Dreiecke ? ` / LOD1 ${v.lod1Dreiecke}` : ''} &nbsp;|&nbsp;
        <b>GLB:</b> <b>${v.groesseKb} KB</b> (Limit 150 KB)
      </p>
      <pre>node scripts/3d/uebernehmen.mjs --satz ${escHtml(satz)} --name ${escHtml(name)} --variante ${v.n} --titel "${escHtml(titel)}"</pre>
    </section>`,
    )
    .join('\n');

  const html = `<!doctype html><meta charset="utf-8"><title>3D-Kontaktbogen: ${escHtml(titel)}</title>
<style>
  body{font:14px system-ui;background:#1c1712;color:#eee;margin:20px;max-width:1400px}
  h1{border-bottom:2px solid #e6b422;padding-bottom:8px}
  .variante{background:#26201a;border-radius:10px;padding:16px;margin:18px 0}
  .bilder{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start}
  figure{margin:0}
  img{height:360px;border-radius:6px;background:#111;display:block}
  figcaption{font-size:12px;opacity:.75;margin-top:4px;text-align:center}
  .werte{color:#e6c86e;margin:10px 0 6px}
  pre{background:#111;padding:8px 10px;border-radius:6px;overflow:auto;margin:0}
</style>
<h1>3D-Kontaktbogen: ${escHtml(titel)} <small>(${escHtml(satz)}/${escHtml(name)}${voxel > 0 ? ` · Voxel ${voxel} m` : ''})</small></h1>
${cards}
`;
  const htmlPath = join(outDir, 'kontaktbogen.html');
  writeFileSync(htmlPath, html);
  console.log(`✓ Kontaktbogen: ${htmlPath}`);
  return htmlPath;
}

export function writeBatchContactSheet(outDir, { titel, ergebnisse }) {
  mkdirSync(outDir, { recursive: true });
  const rows = ergebnisse
    .map((e) => {
      if (!e.ok) {
        return `
    <section class="motiv fehler">
      <h2>${escHtml(e.job.titel)} <small>(${escHtml(e.job.satz)}/${escHtml(e.job.name)}) — Fehler</small></h2>
      <p class="err">${escHtml(e.error)}</p>
    </section>`;
      }
      const preview = e.variants
        .map(
          (v) => `
        <figure>
          <img src="../${escHtml(e.job.satz)}/${escHtml(e.job.name)}/v${v.n}-drehteller.png" alt="${escHtml(e.job.name)} v${v.n}">
          <figcaption>v${v.n}: ${v.dreiecke} Dreiecke · ${v.groesseKb} KB${v.voxel ? ` · Voxel ${v.voxel.groesse} m` : ''}</figcaption>
          <pre>node scripts/3d/uebernehmen.mjs --satz ${escHtml(e.job.satz)} --name ${escHtml(e.job.name)} --variante ${v.n} --titel "${escHtml(e.job.titel)}"</pre>
        </figure>`,
        )
        .join('\n');
      return `
    <section class="motiv">
      <h2><a href="../${escHtml(e.job.satz)}/${escHtml(e.job.name)}/kontaktbogen.html">${escHtml(e.job.titel)}</a> <small>(${escHtml(e.job.satz)}/${escHtml(e.job.name)})</small></h2>
      <div class="bilder">${preview}</div>
    </section>`;
    })
    .join('\n');

  const html = `<!doctype html><meta charset="utf-8"><title>3D-Sammel-Kontaktbogen: ${escHtml(titel)}</title>
<style>
  body{font:14px system-ui;background:#1c1712;color:#eee;margin:20px;max-width:1500px}
  h1{border-bottom:2px solid #e6b422;padding-bottom:8px}
  a{color:#f3cb64}
  .motiv{background:#26201a;border-radius:10px;padding:16px;margin:18px 0}
  .motiv.fehler{border:1px solid #d45b4a}
  .err{color:#f29182}
  .bilder{display:flex;gap:16px;flex-wrap:wrap}
  figure{margin:0;max-width:460px}
  img{height:240px;border-radius:6px;background:#111;display:block}
  figcaption{font-size:12px;color:#e6c86e;margin:6px 0}
  pre{background:#111;padding:6px 8px;border-radius:6px;overflow:auto;font-size:11px;margin:0}
</style>
<h1>3D-Sammel-Kontaktbogen: ${escHtml(titel)}</h1>
${rows}
`;
  const htmlPath = join(outDir, 'kontaktbogen.html');
  writeFileSync(htmlPath, html);
  console.log(`✓ Sammel-Kontaktbogen: ${htmlPath}`);
  return htmlPath;
}

async function generateSingleJob(job) {
  const { satz, name, titel, prompt, varianten: count, seed: baseSeed, hoehe, lod0, lod1, kollision, voxel, voxelPalette } = job;
  const outDir = join(ROOT, 'grafik-roh/3d', satz, name);
  mkdirSync(outDir, { recursive: true });
  const variants = [];

  for (let n = 1; n <= count; n += 1) {
    const seed = baseSeed + (n - 1) * 17;
    const vorlagePath = join(outDir, `v${n}-vorlage.png`);
    const rohPath = join(outDir, `v${n}-roh.glb`);
    const lod0Path = join(outDir, `v${n}-lod0.glb`);
    const lod1Path = join(outDir, `v${n}-lod1.glb`);
    const blendPath = join(outDir, `v${n}.blend`);
    const metaPath = join(outDir, `v${n}.meta.json`);
    const drehtellerPath = join(outDir, `v${n}-drehteller.png`);
    const fertigPath = join(outDir, `v${n}-fertig.glb`);
    const statsPath = join(outDir, `v${n}-stats.json`);

    const stats = existsSync(statsPath) ? JSON.parse(readFileSync(statsPath, 'utf8')) : { n, seed };

    // 1. Vorlagebild (FLUX.2 klein 4B Base + bub-stil)
    if (!existsSync(vorlagePath)) {
      console.log(`[${name} v${n}] 1/4 Vorlagebild erzeugen (Seed ${seed}) …`);
      const wf = JSON.parse(readFileSync(WF_BILD, 'utf8'));
      wf['4'].inputs.text = prompt;
      wf['9'].inputs.noise_seed = seed;
      wf['13'].inputs.filename_prefix = `3d-vorlage-${satz}-${name}-v${n}`;
      const res = await comfyQueueAndWait(wf, `Bild ${name} v${n}`);
      const img = findOutputFile(res.outputs, '.png');
      if (!img) throw new Error(`Kein PNG-Ausgabebild von ComfyUI für ${name} v${n}`);
      await comfyDownload(img, vorlagePath);
      stats.bildSek = res.sekunden;
      stats.peakVramMiB = Math.max(stats.peakVramMiB ?? 0, res.peakVramMiB);
      console.log(`  ✓ Vorlagebild (${res.sekunden} s, Peak ${(res.peakVramMiB / 1024).toFixed(1)} GB)`);
    }

    // 2 & 3. BiRefNet + TRELLIS.2 (Bild → 3D-GLB)
    if (!existsSync(rohPath)) {
      console.log(`[${name} v${n}] 2/4 BiRefNet + TRELLIS.2 (Bild → 3D) …`);
      const remoteName = await comfyUploadImage(vorlagePath, `bub-3d-${satz}-${name}-v${n}.png`);
      const wf3d = JSON.parse(readFileSync(WF_3D, 'utf8'));
      wf3d['1'].inputs.image = remoteName;
      wf3d['14'].inputs.seed = seed;
      wf3d['19'].inputs.seed = seed;
      wf3d['21'].inputs.seed = seed;
      wf3d['24'].inputs.seed = seed + 1;
      wf3d['33'].inputs.filename_prefix = `3d/${satz}-${name}-v${n}`;
      const res = await comfyQueueFreshly(wf3d, `TRELLIS.2 ${name} v${n}`);
      const glb = findOutputFile(res.outputs, '.glb');
      if (!glb) throw new Error(`Kein GLB-Ausgabemodell von ComfyUI für ${name} v${n}`);
      await comfyDownload(glb, rohPath);
      stats.trellisSek = res.sekunden;
      stats.peakVramMiB = Math.max(stats.peakVramMiB ?? 0, res.peakVramMiB);
      console.log(`  ✓ Roh-GLB (${res.sekunden} s, Peak ${(res.peakVramMiB / 1024).toFixed(1)} GB, ${Math.round(statSync(rohPath).size / 1024)} KB)`);
    }

    // 4. Blender headless Aufbereitung (+ optional --voxel) & 8-Ansichten-Drehteller
    if (!existsSync(lod0Path) || !existsSync(drehtellerPath) || !existsSync(metaPath)) {
      console.log(`[${name} v${n}] 3/4 Blender-Aufbereitung${voxel > 0 ? ` (--voxel ${voxel})` : ''} + Drehteller …`);
      const t0 = Date.now();
      const blenderArgs = buildBlenderArgs({
        rohPath,
        lod0Path,
        blendPath,
        lod1Path,
        metaPath,
        drehtellerPath,
        hoehe,
        lod0,
        lod1,
        kollision,
        voxel,
        voxelPalette,
      });
      execFileSync('blender', blenderArgs, { stdio: 'inherit' });
      stats.blenderSek = Math.round((Date.now() - t0) / 100) / 10;
    }

    // 5. Vorschau-Verdichtung (meshopt + WebP) für exakte Zielgröße
    if (!existsSync(fertigPath) || !stats.groesseKb) {
      console.log(`[${name} v${n}] 4/4 Verdichten (meshopt + WebP) …`);
      let res = await compressGlb(lod0Path, fertigPath, { texturePx: 512, quality: 78 });
      for (const q of [68, 55]) {
        if (res.bytes <= 150 * 1024) break;
        res = await compressGlb(lod0Path, fertigPath, { texturePx: 512, quality: q });
      }
      stats.groesseKb = Math.round((res.bytes / 1024) * 10) / 10;
      stats.dreiecke = res.triangles;
    }

    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    stats.rohDreiecke = meta.rohDreiecke;
    stats.lod1Dreiecke = meta.lod1Dreiecke;
    if (meta.voxel) stats.voxel = meta.voxel;
    writeFileSync(statsPath, `${JSON.stringify(stats, null, 2)}\n`);
    variants.push(stats);
  }

  writeContactSheet(outDir, { satz, name, titel, variants, voxel });
  return variants;
}

async function ensureComfyReachable() {
  try {
    const r = await fetch(`${COMFY}/system_stats`);
    if (!r.ok) throw new Error(String(r.status));
  } catch {
    console.error(`✗ ComfyUI unter ${COMFY} nicht erreichbar. Starten mit /mnt/SSD/code/comfyui/start-brett-und-blatt.sh`);
    process.exit(1);
  }
}

async function main() {
  const a = parseArgs(process.argv.slice(2));

  if (a.manifest) {
    const manifest = loadManifest(a.manifest);
    const jobs = resolveManifestJobs(manifest, {
      ...(a.satz ? { satz: a.satz } : {}),
      ...(a.filter ? { filter: a.filter } : {}),
      ...(a.varianten ? { varianten: Number(a.varianten) } : {}),
      ...(a.voxel ? { voxel: Number(a.voxel) } : {}),
      ...(a['voxel-palette'] ? { voxelPalette: Number(a['voxel-palette']) } : {}),
    });

    if (a['dry-run']) {
      console.log(JSON.stringify({ manifest: manifest.absPath, count: jobs.length, jobs }, null, 2));
      return;
    }

    if (jobs.length === 0) {
      console.error('✗ Keine passenden Einträge im Manifest gefunden.');
      process.exit(1);
    }

    await ensureComfyReachable();
    const batchName = basename(manifest.absPath, '.json');
    const batchDir = join(ROOT, 'grafik-roh/3d', batchName);
    const ergebnisse = [];

    try {
      for (let i = 0; i < jobs.length; i += 1) {
        const job = jobs[i];
        console.log(`\n=== Batch ${i + 1}/${jobs.length}: ${job.titel} (${job.satz}/${job.name}) ===`);
        if (i > 0) await comfyFree();
        try {
          const variants = await generateSingleJob(job);
          ergebnisse.push({ ok: true, job, variants });
        } catch (err) {
          const msg = err?.message ?? String(err);
          console.error(`✗ Fehler bei ${job.name}: ${msg}`);
          ergebnisse.push({ ok: false, job, error: msg });
        }
      }
    } finally {
      await restorePausedComfyJobs();
    }

    writeBatchContactSheet(batchDir, { titel: manifest.data.titel ?? batchName, ergebnisse });
    writeFileSync(join(batchDir, 'bericht.json'), `${JSON.stringify(ergebnisse, null, 2)}\n`);
    if (ergebnisse.some((e) => !e.ok)) process.exit(1);
    return;
  }

  const satz = a.satz;
  const name = a.name;
  const titel = a.titel ?? `${satz} ${name}`;
  const prompt = a.prompt;
  if (!satz || !name || !prompt) {
    console.error(
      'Aufruf: node scripts/3d/erzeugen.mjs --satz <satz> --name <name> --prompt "<Prompt>" [--titel "..."] [--varianten 3] [--voxel 0.04]\n' +
        '   oder: node scripts/3d/erzeugen.mjs --manifest <datei.json> [--filter a,b] [--dry-run]',
    );
    process.exit(1);
  }

  const job = {
    satz,
    name,
    titel,
    prompt,
    varianten: Number(a.varianten ?? 3),
    seed: Number(a.seed ?? 101),
    hoehe: String(a.hoehe ?? '0.045'),
    lod0: String(a.lod0 ?? '2600'),
    lod1: String(a.lod1 ?? '700'),
    kollision: String(a.kollision ?? 'zylinder'),
    voxel: Number(a.voxel ?? 0) || 0,
    voxelPalette: Number(a['voxel-palette'] ?? 24) || 24,
  };

  if (a['dry-run']) {
    console.log(JSON.stringify(job, null, 2));
    return;
  }

  await ensureComfyReachable();
  try {
    await generateSingleJob(job);
  } finally {
    await restorePausedComfyJobs();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`✗ ${err?.message ?? err}`);
    process.exit(1);
  });
}
