#!/usr/bin/env node
/**
 * Erzeugt 20 unterschiedlich lange, nahtlos kombinierbare Ruhe-Clips (Pendel-Modus) je Figur
 * über ComfyUI Wan 2.2 TI2V 5B (`docs/grafik/comfyui-wan22-ti2v-5b.json`) und baut einen
 * Multi-Select-Kontaktbogen unter `grafik-roh/lippensync/ruhe/<figur>/kontaktbogen.html`.
 *
 * Wichtig: Augen bleiben in fast allen Varianten offen und aufmerksam (kein langes Augenschließen).
 *
 * Aufruf:
 *   node scripts/grafik/ruhe-clips.mjs eulenspiegel rumpelstilzchen wolf rotkaeppchen [--neu] [--crf=30]
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const COMFY_URL = (process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/$/, '');
const COMFY_DIR = resolve(process.env.COMFYUI_DIR ?? join(homedir(), 'code/comfyui'));
const GRAFIK_DIR = resolve(process.env.GRAFIK_DIR ?? join(ROOT, '../brett-und-blatt-grafik'));
const WORKFLOW_PATH = join(ROOT, 'docs/grafik/comfyui-wan22-ti2v-5b.json');
const RAW_BASE = join(ROOT, 'grafik-roh/lippensync/ruhe');

const args = process.argv.slice(2);
const figures = args.filter((a) => !a.startsWith('--'));
const forceNew = args.includes('--neu');
const crfArg = args.find((a) => a.startsWith('--crf='));
const crf = crfArg ? Number(crfArg.slice('--crf='.length)) : 30;

if (figures.length === 0) {
  console.error('Aufruf: node scripts/grafik/ruhe-clips.mjs <figur> [figur2 ...] [--neu] [--crf=30]');
  process.exit(1);
}

const NEG_OPEN =
  'camera movement, zoom, pan, talking, mouth moving, morphing face, distorted face, extra eyes, blurry, low quality, text, watermark, sudden motion, scene change, closed eyes, eyes shut, sleeping, blinking, heavy eyelids, squinting';
const NEG_BLINK =
  'camera movement, zoom, pan, talking, mouth moving, morphing face, distorted face, extra eyes, blurry, low quality, text, watermark, sudden motion, scene change, sleeping, eyes staying closed, long blink';

const BASE =
  'Oil painting portrait of the character sitting calmly at a candlelit medieval tavern table, stays seated in the middle of the picture, mouth closed, static camera, locked-off shot, consistent painterly brushwork, ';

// 20 abwechslungsreiche Ruhe-Varianten (17 mit dauerhaft offenen Augen, 3 mit kurzem schnellem Blinzler)
const IDLE_SPECS = [
  { id: 'ruhe01', label: 'Ruhig atmen (Augen offen)', frames: 49, seed: 101, openOnly: true, prompt: BASE + 'eyes wide open and alert looking steadily ahead, gentle calm breathing, warm candlelight softly flickering.' },
  { id: 'ruhe02', label: 'Sanft atmen, leichtes Lächeln', frames: 61, seed: 102, openOnly: true, prompt: BASE + 'eyes open and bright, subtle relaxed breathing, tiny warm micro-smile growing very gently.' },
  { id: 'ruhe03', label: 'Kurzer Blick nach links', frames: 53, seed: 103, openOnly: true, prompt: BASE + 'eyes open and curious, glances slightly to the left toward a neighbor at the table while breathing calmly.' },
  { id: 'ruhe04', label: 'Kurzer Blick nach rechts', frames: 53, seed: 104, openOnly: true, prompt: BASE + 'eyes open and attentive, glances slightly to the right across the tavern table while staying calm.' },
  { id: 'ruhe05', label: 'Blick runter zu den Karten', frames: 65, seed: 105, openOnly: true, prompt: BASE + 'eyes open and focused, glances briefly downward toward the playing cards on the table with calm breathing.' },
  { id: 'ruhe06', label: 'Leichtes Kopfneigen links', frames: 73, seed: 106, openOnly: true, prompt: BASE + 'eyes open and listening attentively, tilts head very slightly to the left with subtle calm breathing.' },
  { id: 'ruhe07', label: 'Leichtes Kopfneigen rechts', frames: 73, seed: 107, openOnly: true, prompt: BASE + 'eyes open and listening attentively, tilts head very slightly to the right with subtle calm breathing.' },
  { id: 'ruhe08', label: 'Winziges Nicken (Zustimmung)', frames: 49, seed: 108, openOnly: true, prompt: BASE + 'eyes open and friendly, gives one very gentle subtle slow nod of quiet agreement.' },
  { id: 'ruhe09', label: 'Augenbrauen leicht gehoben', frames: 57, seed: 109, openOnly: true, prompt: BASE + 'eyes open and intrigued, raises eyebrows slightly in quiet curiosity while watching the game.' },
  { id: 'ruhe10', label: 'Sanftes Vorlehnen', frames: 69, seed: 110, openOnly: true, prompt: BASE + 'eyes open and engaged, leans forward a tiny bit with quiet interest in the cards on the table.' },
  { id: 'ruhe11', label: 'Ruhiges Zurücklehnen', frames: 69, seed: 111, openOnly: true, prompt: BASE + 'eyes open and relaxed, settles back slightly in the chair with calm steady breathing.' },
  { id: 'ruhe12', label: 'Verschmitztes Grinsen', frames: 61, seed: 112, openOnly: true, prompt: BASE + 'eyes open and sparkling with amusement, corners of the closed mouth lift into a subtle knowing smirk.' },
  { id: 'ruhe13', label: 'Nachdenklicher Blick', frames: 77, seed: 113, openOnly: true, prompt: BASE + 'eyes open and thoughtful, slight contemplative shift of gaze and gentle slow breathing.' },
  { id: 'ruhe14', label: 'Aufmerksames Schauen (lang)', frames: 85, seed: 114, openOnly: true, prompt: BASE + 'eyes open and watchful, very calm minimal posture shift and steady breathing as candlelight flickers softly.' },
  { id: 'ruhe15', label: 'Schultern leicht entspannen', frames: 57, seed: 115, openOnly: true, prompt: BASE + 'eyes open and calm, takes a gentle breath as shoulders rise and relax smoothly.' },
  { id: 'ruhe16', label: 'Blick über den Tisch schweifen', frames: 81, seed: 116, openOnly: true, prompt: BASE + 'eyes open and alert, eyes glance gently from left to right across the tavern table.' },
  { id: 'ruhe17', label: 'Ruhiges Kerzenlicht (minimal)', frames: 65, seed: 117, openOnly: true, prompt: BASE + 'eyes open and steady, almost still portrait with very subtle breathing and gentle warm candlelight flicker.' },
  { id: 'ruhe18', label: 'Sehr kurzes Blinzeln (schnell)', frames: 49, seed: 118, openOnly: false, prompt: BASE + 'eyes open and alert, makes one very fast brief natural blink in the middle and immediately keeps eyes wide open.' },
  { id: 'ruhe19', label: 'Kurzer Blinzler + leichtes Nicken', frames: 61, seed: 119, openOnly: false, prompt: BASE + 'eyes open and attentive, one tiny quick blink with a very subtle calm nod, eyes stay open and bright.' },
  { id: 'ruhe20', label: 'Kurzer Blinzler + Blick seitlich', frames: 73, seed: 120, openOnly: false, prompt: BASE + 'eyes open and relaxed, glances slightly aside with one brief quick blink, keeping eyes open and alert.' },
];

function basePortraitPath(fig) {
  const stimmNeutral = join(GRAFIK_DIR, `originale/packages/ui/src/stammtisch/stimmungen/${fig}/neutral.png`);
  if (existsSync(stimmNeutral)) return stimmNeutral;
  return join(GRAFIK_DIR, `originale/packages/ui/src/stammtisch/portraits/mst-${fig}.png`);
}

async function queuePrompt(wf) {
  const res = await fetch(`${COMFY_URL}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: wf }),
  });
  if (!res.ok) throw new Error(`ComfyUI /prompt HTTP ${res.status}: ${await res.text()}`);
  return (await res.json()).prompt_id;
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

function writeContactSheet(fig) {
  const figDir = join(RAW_BASE, fig);
  mkdirSync(figDir, { recursive: true });
  const cards = IDLE_SPECS.map((s) => {
    const file = join(figDir, `${s.id}.mp4`);
    const ready = existsSync(file);
    const kb = ready ? `${(statSync(file).size / 1024).toFixed(0)} KB` : '…';
    const dur = (((s.frames * 2 - 2) / 24)).toFixed(1);
    return `
      <article class="card" data-id="${s.id}">
        <div class="top"><strong>${s.id}</strong><span>~${dur} s · ${kb}</span></div>
        <div class="label">${s.label}</div>
        ${ready ? `<video loop autoplay muted playsinline controls src="${s.id}.mp4"></video>` : '<div class="pending">wird noch gerechnet …</div>'}
        <button type="button" class="toggle" data-id="${s.id}">${ready ? '+ Auswählen' : 'wartet …'}</button>
      </article>`;
  }).join('\n');

  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ruhe-Loops Kontaktbogen: ${fig} (20 Optionen)</title>
<style>
  :root{--bg:#16110c;--card:#231b13;--border:#4a3927;--gold:#d9a74a;--text:#f3e9d7;--muted:#b7a68d;--ok:#3c7a49;}
  *{box-sizing:border-box;} body{margin:0;padding:20px 20px 130px;background:var(--bg);color:var(--text);font-family:system-ui,sans-serif;}
  header{max-width:1300px;margin:0 auto 18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--border);padding-bottom:10px;}
  h1{margin:0;color:var(--gold);font-size:1.45rem;} a{color:var(--gold);}
  main{max-width:1300px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;}
  .card{background:var(--card);border:2px solid var(--border);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;}
  .card.selected{border-color:var(--gold);background:#2b2114;}
  .top{display:flex;justify-content:space-between;font-size:0.85rem;color:var(--muted);} .top strong{color:var(--gold);}
  .label{font-size:0.88rem;min-height:2.4em;}
  video{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;background:#000;}
  .pending{aspect-ratio:3/4;display:flex;align-items:center;justify-content:center;color:var(--muted);background:#1a140e;border-radius:8px;}
  button.toggle{background:#33261a;color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px;cursor:pointer;font-weight:600;}
  .card.selected button.toggle{background:var(--ok);border-color:#6bc07d;color:#fff;}
  footer.dock{position:fixed;left:0;right:0;bottom:0;background:#1c150f;border-top:2px solid var(--gold);padding:12px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;z-index:10;}
  .dock .count{font-weight:700;color:var(--gold);white-space:nowrap;}
  .dock textarea{flex:1 1 360px;height:44px;background:#120d09;color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-family:monospace;font-size:0.82rem;resize:none;}
  .dock button{background:var(--gold);color:#1a1209;border:none;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer;}
</style></head><body>
<header>
  <div><h1>Ruhe-Loops Kontaktbogen: ${fig} (Mehrfachauswahl aus 20 Loops)</h1>
  <div style="color:var(--muted);font-size:0.9rem;">Klicke beliebig viele ruhige Loops an – alle gewählten werden im Spiel zufällig und nahtlos aneinander geloopt.</div></div>
  <div><a href="index.html" onclick="location.href='../index.html';return false;">← Alle Figuren</a></div>
</header>
<main>${cards}</main>
<footer class="dock">
  <span class="count" id="count">0 gewählt</span>
  <textarea id="cmd" readonly placeholder="Klicke oben beliebig viele Loops an – hier entsteht die Übernahme-Zeile …"></textarea>
  <button type="button" id="copy">Zeile kopieren</button>
</footer>
<script>
  const fig = ${JSON.stringify(fig)};
  const key = 'bub-ruhe-picks-' + fig;
  const picks = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
  function render() {
    document.querySelectorAll('.card').forEach(c => {
      const id = c.dataset.id;
      const on = picks.has(id);
      c.classList.toggle('selected', on);
      const b = c.querySelector('button.toggle');
      if (b && !c.querySelector('.pending')) b.textContent = on ? '✓ Gewählt' : '+ Auswählen';
    });
    const list = [...picks].sort();
    document.getElementById('count').textContent = list.length + ' gewählt';
    document.getElementById('cmd').value = list.length ? 'node scripts/grafik/ruhe-uebernehmen.mjs ' + fig + ' ' + list.join(' ') : '';
    localStorage.setItem(key, JSON.stringify(list));
  }
  document.querySelectorAll('button.toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (picks.has(id)) picks.delete(id); else picks.add(id);
      render();
    });
  });
  document.getElementById('copy').addEventListener('click', async () => {
    const val = document.getElementById('cmd').value;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    const b = document.getElementById('copy');
    b.textContent = 'Kopiert ✓';
    setTimeout(() => { b.textContent = 'Zeile kopieren'; }, 1500);
  });
  render();
</script></body></html>`;
  writeFileSync(join(figDir, 'kontaktbogen.html'), html, 'utf8');

  const dirs = readdirSync(RAW_BASE, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(RAW_BASE, d.name, 'kontaktbogen.html')))
    .map((d) => {
      const n = readdirSync(join(RAW_BASE, d.name)).filter((f) => f.endsWith('.mp4')).length;
      return `<li><a href="${d.name}/kontaktbogen.html"><strong>${d.name}</strong></a> – ${n} / 20 Ruhe-Loops fertig</li>`;
    })
    .join('\n');
  writeFileSync(
    join(RAW_BASE, 'index.html'),
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Ruhe-Loops Kontaktbögen</title><style>body{background:#16110c;color:#f3e9d7;font-family:system-ui,sans-serif;padding:32px;max-width:800px;margin:0 auto;}a{color:#d9a74a;font-size:1.15rem;}li{margin:12px 0;}</style></head><body><h1>Ruhe-Loops Kontaktbögen (Mehrfachauswahl)</h1><p>20 Ruhe-Loops je Figur (offene, aufmerksame Augen):</p><ul>${dirs}</ul><p><a href="../index.html">← Zu den Lippensync-Kontaktbögen</a></p></body></html>`,
    'utf8',
  );
}

mkdirSync(RAW_BASE, { recursive: true });
const comfyIn = join(COMFY_DIR, 'input');
const comfyOut = join(COMFY_DIR, 'output');
const baseWf = JSON.parse(readFileSync(WORKFLOW_PATH, 'utf8'));

for (const fig of figures) {
  const refPath = basePortraitPath(fig);
  if (!existsSync(refPath)) throw new Error(`Basisbild fehlt: ${refPath}`);

  const figDir = join(RAW_BASE, fig);
  mkdirSync(figDir, { recursive: true });
  const tmpDir = mkdtempSync(join(tmpdir(), `bub-ruhe20-${fig}-`));
  const scaledImg = join(tmpDir, `${fig}-480.png`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', refPath, '-vf', 'scale=480:640:flags=lanczos', scaledImg]);
  const inImgName = `ruhe20_${fig}.png`;
  copyFileSync(scaledImg, join(comfyIn, inImgName));

  console.log(`\n=== 20 Ruhe-Loops für ${fig} (Augen offen, Multi-Select-Kontaktbogen) ===`);
  writeContactSheet(fig);

  try {
    for (const spec of IDLE_SPECS) {
      const outMp4 = join(figDir, `${spec.id}.mp4`);
      if (!forceNew && existsSync(outMp4)) {
        console.log(`[${fig}/${spec.id}] bereits vorhanden, übersprungen.`);
        continue;
      }

      const wf = structuredClone(baseWf);
      wf['5'].inputs.text = spec.prompt;
      wf['6'].inputs.text = spec.openOnly ? NEG_OPEN : NEG_BLINK;
      wf['7'].inputs.image = inImgName;
      wf['8'].inputs.width = 480;
      wf['8'].inputs.height = 640;
      wf['8'].inputs.length = spec.frames;
      wf['9'].inputs.seed = 8000 + spec.seed * 7 + fig.charCodeAt(0) * 19;
      wf['11'].inputs.filename_prefix = `ruhe20-${fig}-${spec.id}`;

      const t0 = Date.now();
      const pid = await queuePrompt(wf);
      const info = await waitDone(pid);
      const dt = ((Date.now() - t0) / 1000).toFixed(1);

      const imgs = info.outputs?.['11']?.images ?? [];
      if (imgs.length === 0) throw new Error(`Keine Frames für ${fig}/${spec.id}`);

      const frameDir = join(tmpDir, `frames-${spec.id}`);
      mkdirSync(frameDir, { recursive: true });
      imgs.forEach((im, idx) => {
        const src = join(comfyOut, im.subfolder ?? '', im.filename);
        copyFileSync(src, join(frameDir, `frame_${String(idx).padStart(4, '0')}.png`));
        rmSync(src, { force: true });
      });
      let outIdx = imgs.length;
      for (let i = imgs.length - 2; i >= 1; i--) {
        copyFileSync(
          join(frameDir, `frame_${String(i).padStart(4, '0')}.png`),
          join(frameDir, `frame_${String(outIdx).padStart(4, '0')}.png`),
        );
        outIdx++;
      }

      execFileSync('ffmpeg', [
        '-y', '-v', 'error',
        '-framerate', '24', '-i', join(frameDir, 'frame_%04d.png'),
        '-vf', 'fps=15,scale=288:384:flags=lanczos',
        '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-movflags', '+faststart',
        outMp4,
      ]);
      rmSync(frameDir, { recursive: true, force: true });

      const kb = (statSync(outMp4).size / 1024).toFixed(1);
      const dur = (outIdx / 24).toFixed(1);
      console.log(`[${fig}/${spec.id}] ${spec.label} (~${dur}s) in ${dt}s -> ${kb} KB`);
      writeContactSheet(fig);
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
console.log('ALLE 20 RUHE-LOOPS JE FIGUR FERTIG.');
