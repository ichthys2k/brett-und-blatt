#!/usr/bin/env node
/**
 * Erzeugt lippensynchrone Clips (#1423) für eine Figur des Märchenstammtischs lokal über ComfyUI (Wan 2.1 + InfiniteTalk).
 *
 * Aufrufe:
 *   # Direkt eine Fassung ins Spiel schreiben:
 *   node scripts/grafik/lippensync.mjs eulenspiegel [--limit=5] [--neu] [--crf=28]
 *
 *   # Zwei Varianten (normal + ruhiger) für den Auswahl-Kontaktbogen erzeugen:
 *   node scripts/grafik/lippensync.mjs rumpelstilzchen --varianten [--limit=5] [--neu]
 *   -> schreibt nach `grafik-roh/lippensync/<figur>/` inkl. `kontaktbogen.html`
 *   -> nach Wahl übernehmen mit `node scripts/grafik/lippensync-uebernehmen.mjs <figur> <hash>=normal|ruhig ...`
 *
 * Umgebungsvariablen:
 *   COMFYUI_URL     Standard: http://127.0.0.1:8188
 *   COMFYUI_DIR     Standard: ~/code/comfyui
 *   KLAENGE_DIR     Standard: ../brett-und-blatt-klaenge
 *   GRAFIK_DIR      Standard: ../brett-und-blatt-grafik
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const COMFY_URL = (process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/$/, '');
const COMFY_DIR = resolve(process.env.COMFYUI_DIR ?? join(homedir(), 'code/comfyui'));
const KLAENGE_DIR = resolve(process.env.KLAENGE_DIR ?? join(ROOT, '../brett-und-blatt-klaenge'));
const GRAFIK_DIR = resolve(process.env.GRAFIK_DIR ?? join(ROOT, '../brett-und-blatt-grafik'));
const WORKFLOW_PATH = join(ROOT, 'docs/grafik/comfyui-wan21-infinitetalk.json');
const GAME_OUT_DIR = join(ROOT, 'packages/ui/src/stammtisch/lippensync');
const RAW_BASE_DIR = join(ROOT, 'grafik-roh/lippensync');

const args = process.argv.slice(2);
const figures = args.filter((a) => !a.startsWith('--'));
const forceNew = args.includes('--neu');
const variantsMode = args.includes('--varianten');
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : Infinity;
const crfArg = args.find((a) => a.startsWith('--crf='));
const crf = crfArg ? Number(crfArg.slice('--crf='.length)) : 28;

if (figures.length === 0) {
  console.error('Aufruf: node scripts/grafik/lippensync.mjs <figur> [figur2 ...] [--varianten] [--limit=N] [--neu] [--crf=28]');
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

/** Ordnet Kategorie/Text einer Stimmung zu. */
function moodFor(fig, entry) {
  if (!entry) return 'neutral';
  const { kind, text } = entry;
  if (kind === 'gewinnt') return 'freude';
  if (kind === 'erhoehen' || kind === 'allIn') return 'frech';
  if (kind === 'verliert' || kind === 'ausgeschieden') return fig === 'rumpelstilzchen' ? 'aerger' : 'ueberrascht';
  if (kind === 'schieben' || kind === 'passen') return 'skeptisch';
  if (/hoppla|sowas|verloren/i.test(text)) return fig === 'rumpelstilzchen' ? 'aerger' : 'ueberrascht';
  if (/gewonnen|haha|herrlich/i.test(text)) return 'freude';
  if (/wette|alles!|all-in|erhöhen/i.test(text)) return 'frech';
  if (/\?/.test(text)) return 'skeptisch';
  return 'neutral';
}

const VIDEO_PROMPTS_NORMAL = {
  neutral: 'Oil painting portrait of a storybook character speaking naturally at a candlelit medieval tavern table, natural lip movement and subtle head gestures, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  freude: 'Oil painting portrait of a joyful, triumphant storybook character speaking gleefully at a candlelit medieval tavern table, expressive natural lip movement and cheerful head gestures, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  aerger: 'Oil painting portrait of a grumpy, indignant storybook character speaking angrily at a candlelit medieval tavern table, expressive lip movement and firm head shakes, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  skeptisch: 'Oil painting portrait of a skeptical, sarcastic storybook character speaking dryly at a candlelit medieval tavern table, natural lip movement and subtle skeptical head tilt, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  ueberrascht: 'Oil painting portrait of a playfully sheepish storybook character speaking with a wry smile at a candlelit medieval tavern table, natural lip movement, relaxed blinking eyes and subtle head motion, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
  frech: 'Oil painting portrait of a bold, daring storybook character speaking confidently at a candlelit medieval tavern table, natural lip movement and decisive head nod, stays seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.',
};

const VIDEO_PROMPT_CALM =
  'Oil painting portrait of a calm, composed storybook character speaking quietly and gently at a candlelit medieval tavern table, restrained subtle facial expression, soft natural lip movement, very minimal head motion, relaxed eyes, stays completely still and seated in the middle of the picture, static camera, locked-off shot, consistent painterly brushwork.';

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

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Schreibt den interaktiven Video-Kontaktbogen für eine Figur (und die Übersichtsseite). */
function writeContactSheet(fig, items) {
  const figDir = join(RAW_BASE_DIR, fig);
  mkdirSync(figDir, { recursive: true });
  const cards = items
    .map((it, idx) => {
      const hasNormal = existsSync(join(figDir, `${it.hash}-normal-ton.mp4`));
      const hasCalm = existsSync(join(figDir, `${it.hash}-ruhig-ton.mp4`));
      if (!hasNormal && !hasCalm) return '';
      const kbN = hasNormal ? `${(statSync(join(figDir, `${it.hash}-normal-stumm.mp4`)).size / 1024).toFixed(0)} KB` : '—';
      const kbR = hasCalm ? `${(statSync(join(figDir, `${it.hash}-ruhig-stumm.mp4`)).size / 1024).toFixed(0)} KB` : '—';
      return `
      <article class="row" data-hash="${it.hash}">
        <div class="row-head">
          <span class="num">#${idx + 1}</span>
          <span class="quote">„${escapeHtml(it.text)}“</span>
          <span class="meta">${escapeHtml(it.mood)} · ${it.dur.toFixed(2)} s · <code>${it.hash}</code></span>
        </div>
        <div class="pair">
          <div class="opt" data-variant="normal">
            <div class="opt-bar">
              <strong>Normal (${escapeHtml(it.mood)})</strong>
              <span>${kbN}</span>
            </div>
            ${hasNormal ? `<video controls preload="metadata" src="${it.hash}-normal-ton.mp4"></video>` : '<div class="pending">noch in Arbeit …</div>'}
            <button type="button" class="pick" data-pick="${it.hash}=normal">✓ Normal wählen</button>
          </div>
          <div class="opt" data-variant="ruhig">
            <div class="opt-bar">
              <strong>Ruhiger (weniger emotional)</strong>
              <span>${kbR}</span>
            </div>
            ${hasCalm ? `<video controls preload="metadata" src="${it.hash}-ruhig-ton.mp4"></video>` : '<div class="pending">noch in Arbeit …</div>'}
            <button type="button" class="pick" data-pick="${it.hash}=ruhig">✓ Ruhiger wählen</button>
          </div>
        </div>
      </article>`;
    })
    .filter(Boolean)
    .join('\n');

  const html = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Lippensync-Kontaktbogen: ${escapeHtml(fig)}</title>
  <style>
    :root { --bg:#16110c; --card:#231b13; --border:#4a3927; --gold:#d9a74a; --text:#f3e9d7; --muted:#b7a68d; --ok:#3c7a49; }
    * { box-sizing:border-box; }
    body { margin:0; padding:20px 20px 140px; background:var(--bg); color:var(--text); font-family:system-ui,sans-serif; }
    header { max-width:1100px; margin:0 auto 20px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline; gap:10px; border-bottom:1px solid var(--border); padding-bottom:12px; }
    h1 { margin:0; color:var(--gold); font-size:1.45rem; }
    a { color:var(--gold); }
    main { max-width:1100px; margin:0 auto; display:flex; flex-direction:column; gap:18px; }
    .bulk { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:6px; }
    .bulk button { background:#33261a; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:7px 12px; cursor:pointer; }
    .bulk button:hover { border-color:var(--gold); }
    .row { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:14px; }
    .row-head { display:flex; flex-wrap:wrap; gap:10px; align-items:baseline; margin-bottom:12px; }
    .num { color:var(--gold); font-weight:700; }
    .quote { font-size:1.03rem; font-weight:600; flex:1 1 320px; }
    .meta { color:var(--muted); font-size:0.84rem; }
    .pair { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:14px; }
    .opt { background:#1a140e; border:2px solid var(--border); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:8px; }
    .opt.selected { border-color:var(--gold); background:#292014; }
    .opt-bar { display:flex; justify-content:space-between; font-size:0.88rem; color:var(--muted); }
    .opt-bar strong { color:var(--text); }
    video { width:100%; max-height:300px; border-radius:8px; background:#000; object-fit:contain; }
    .pending { padding:40px 10px; text-align:center; color:var(--muted); }
    button.pick { background:#33261a; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:8px; cursor:pointer; font-weight:600; }
    .opt.selected button.pick { background:var(--ok); border-color:#6bc07d; color:#fff; }
    footer.dock { position:fixed; left:0; right:0; bottom:0; background:#1c150f; border-top:2px solid var(--gold); padding:12px 20px; display:flex; flex-wrap:wrap; gap:12px; align-items:center; z-index:10; }
    .dock .count { font-weight:700; color:var(--gold); white-space:nowrap; }
    .dock textarea { flex:1 1 360px; height:48px; background:#120d09; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-family:monospace; font-size:0.82rem; resize:none; }
    .dock button { background:var(--gold); color:#1a1209; border:none; border-radius:8px; padding:10px 16px; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Lippensync-Kontaktbogen: ${escapeHtml(fig)}</h1>
      <div style="color:var(--muted);font-size:0.9rem;">Links: Normal (Stimmungsbild, volle Ausprägung) · Rechts: Ruhiger (neutrales Bild, weniger emotional)</div>
    </div>
    <div><a href="../index.html">← Alle Figuren</a></div>
  </header>
  <main>
    <div class="bulk">
      <button type="button" id="all-normal">Alle auf „Normal“ setzen</button>
      <button type="button" id="all-ruhig">Alle auf „Ruhiger“ setzen</button>
      <button type="button" id="clear-all">Auswahl zurücksetzen</button>
    </div>
    ${cards || '<p>Noch keine Clips gerendert …</p>'}
  </main>
  <footer class="dock">
    <span class="count" id="count">0 / ${items.length} gewählt</span>
    <textarea id="cmd" readonly placeholder="Klicke oben auf Normal oder Ruhiger – hier entsteht die Übernahme-Zeile …"></textarea>
    <button type="button" id="copy">Zeile kopieren</button>
  </footer>
  <script>
    const fig = ${JSON.stringify(fig)};
    const key = 'bub-lipsync-pick-' + fig;
    const picks = JSON.parse(localStorage.getItem(key) || '{}');
    const total = ${items.length};
    function render() {
      document.querySelectorAll('.row').forEach(row => {
        const h = row.dataset.hash;
        row.querySelectorAll('.opt').forEach(opt => {
          opt.classList.toggle('selected', picks[h] === opt.dataset.variant);
        });
      });
      const pairs = Object.entries(picks).sort().map(([h, v]) => h + '=' + v);
      document.getElementById('count').textContent = pairs.length + ' / ' + total + ' gewählt';
      document.getElementById('cmd').value = pairs.length ? 'node scripts/grafik/lippensync-uebernehmen.mjs ' + fig + ' ' + pairs.join(' ') : '';
      localStorage.setItem(key, JSON.stringify(picks));
    }
    document.querySelectorAll('button.pick').forEach(btn => {
      btn.addEventListener('click', () => {
        const [h, v] = btn.dataset.pick.split('=');
        if (picks[h] === v) delete picks[h]; else picks[h] = v;
        render();
      });
    });
    document.getElementById('all-normal').addEventListener('click', () => {
      document.querySelectorAll('.row').forEach(r => { picks[r.dataset.hash] = 'normal'; });
      render();
    });
    document.getElementById('all-ruhig').addEventListener('click', () => {
      document.querySelectorAll('.row').forEach(r => { picks[r.dataset.hash] = 'ruhig'; });
      render();
    });
    document.getElementById('clear-all').addEventListener('click', () => {
      Object.keys(picks).forEach(k => delete picks[k]);
      render();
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
  </script>
</body>
</html>`;
  writeFileSync(join(figDir, 'kontaktbogen.html'), html, 'utf8');

  // Übersichtsseite aktualisieren
  const dirs = readdirSync(RAW_BASE_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(RAW_BASE_DIR, d.name, 'kontaktbogen.html')))
    .map((d) => {
      const n = readdirSync(join(RAW_BASE_DIR, d.name)).filter((f) => f.endsWith('-normal-ton.mp4')).length;
      const r = readdirSync(join(RAW_BASE_DIR, d.name)).filter((f) => f.endsWith('-ruhig-ton.mp4')).length;
      return `<li><a href="${d.name}/kontaktbogen.html"><strong>${d.name}</strong></a> – ${n}× normal, ${r}× ruhiger fertig</li>`;
    })
    .join('\n');
  writeFileSync(
    join(RAW_BASE_DIR, 'index.html'),
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Lippensync-Kontaktbögen</title><style>body{background:#16110c;color:#f3e9d7;font-family:system-ui,sans-serif;padding:32px;max-width:800px;margin:0 auto;}a{color:#d9a74a;font-size:1.15rem;}li{margin:12px 0;}</style></head><body><h1>Lippensync-Kontaktbögen (#1423)</h1><p>Für jeden Satz stehen zwei Varianten (Normal &amp; Ruhiger) mit Ton zum Anhören und Auswählen bereit:</p><ul>${dirs}</ul></body></html>`,
    'utf8',
  );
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

const comfyIn = join(COMFY_DIR, 'input');
const comfyOut = join(COMFY_DIR, 'output');
const baseWf = JSON.parse(readFileSync(WORKFLOW_PATH, 'utf8'));

for (const figure of figures) {
  const lineKinds = loadLineKinds(figure);
  const mp3Files = readdirSync(audioDir)
    .filter((f) => f.startsWith(`${figure}-`) && f.endsWith('.mp3'))
    .sort();

  const items = mp3Files.map((mp3Name) => {
    const hash = mp3Name.slice(figure.length + 1, -4);
    const entry = lineKinds.get(hash);
    const mp3Path = join(audioDir, mp3Name);
    return {
      mp3Name,
      mp3Path,
      hash,
      text: entry?.text ?? hash,
      mood: moodFor(figure, entry),
      dur: audioDuration(mp3Path),
    };
  });

  const targetDir = variantsMode ? join(RAW_BASE_DIR, figure) : GAME_OUT_DIR;
  mkdirSync(targetDir, { recursive: true });
  console.log(`\n=== Figur: ${figure} · ${items.length} Sätze · Modus: ${variantsMode ? '2 Varianten (Kontaktbogen)' : 'Direkt'} ===`);

  const tmpDir = mkdtempSync(join(tmpdir(), `bub-lipsync-${figure}-`));
  let doneCount = 0;
  let skippedCount = 0;

  const variants = variantsMode ? ['normal', 'ruhig'] : ['normal'];

  try {
    for (let i = 0; i < items.length; i++) {
      if (doneCount >= limit) break;
      const it = items[i];
      const rawFrames = Math.ceil(it.dur * 25) + 4;
      const length = Math.ceil((rawFrames - 1) / 4) * 4 + 1;

      for (const variant of variants) {
        const outSilent = variantsMode
          ? join(targetDir, `${it.hash}-${variant}-stumm.mp4`)
          : join(targetDir, `${figure}-${it.hash}.mp4`);
        const outAudio = variantsMode ? join(targetDir, `${it.hash}-${variant}-ton.mp4`) : null;

        if (!forceNew && existsSync(outSilent) && (!outAudio || existsSync(outAudio))) {
          skippedCount++;
          continue;
        }

        const usedMood = variant === 'ruhig' ? 'neutral' : it.mood;
        const refPath = moodPortraitPath(figure, usedMood);
        if (!existsSync(refPath)) throw new Error(`Referenzbild fehlt: ${refPath}`);

        const scaledImg = join(tmpDir, `${figure}-${usedMood}-480.png`);
        if (!existsSync(scaledImg)) {
          execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', refPath, '-vf', 'scale=480:640:flags=lanczos', scaledImg]);
        }
        const inImgName = `ls_${figure}_${usedMood}.png`;
        const inAudName = `ls_${figure}_${it.hash}.mp3`;
        copyFileSync(scaledImg, join(comfyIn, inImgName));
        copyFileSync(it.mp3Path, join(comfyIn, inAudName));

        const wf = structuredClone(baseWf);
        wf['9'].inputs.image = inImgName;
        wf['10'].inputs.audio = inAudName;
        wf['13'].inputs.text = variant === 'ruhig' ? VIDEO_PROMPT_CALM : (VIDEO_PROMPTS_NORMAL[it.mood] ?? VIDEO_PROMPTS_NORMAL.neutral);
        wf['15'].inputs.length = length;
        wf['15'].inputs.audio_scale = variant === 'ruhig' ? 0.65 : 1.0;
        const baseSeed = parseInt(it.hash.slice(0, 6), 16) % 100000;
        wf['16'].inputs.seed = variant === 'ruhig' ? baseSeed + 17 : baseSeed;
        wf['18'].inputs.filename_prefix = `ls-${figure}-${it.hash}-${variant}`;

        const t0 = Date.now();
        const pid = await queuePrompt(wf);
        const info = await waitDone(pid);
        const dt = ((Date.now() - t0) / 1000).toFixed(1);

        const imgs = info.outputs?.['18']?.images ?? [];
        if (imgs.length === 0) throw new Error(`Keine Frames von ComfyUI für ${it.mp3Name} (${variant})`);

        const frameDir = join(tmpDir, `frames-${it.hash}-${variant}`);
        mkdirSync(frameDir, { recursive: true });
        imgs.forEach((im, idx) => {
          const src = join(comfyOut, im.subfolder ?? '', im.filename);
          copyFileSync(src, join(frameDir, `frame_${String(idx).padStart(4, '0')}.png`));
          rmSync(src, { force: true });
        });

        // Stummes Tisch-MP4 (fürs Spiel)
        execFileSync('ffmpeg', [
          '-y', '-v', 'error',
          '-framerate', '25', '-i', join(frameDir, 'frame_%04d.png'),
          '-vf', 'fps=15,scale=288:384:flags=lanczos',
          '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-movflags', '+faststart',
          outSilent,
        ]);

        // Kontaktbogen-MP4 mit Ton
        if (outAudio) {
          execFileSync('ffmpeg', [
            '-y', '-v', 'error',
            '-framerate', '25', '-i', join(frameDir, 'frame_%04d.png'),
            '-i', it.mp3Path,
            '-vf', 'fps=15,scale=288:384:flags=lanczos',
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf),
            '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart',
            outAudio,
          ]);
        }

        rmSync(frameDir, { recursive: true, force: true });
        doneCount++;
        const kb = (statSync(outSilent).size / 1024).toFixed(1);
        console.log(`[${figure} ${i + 1}/${items.length} ${variant}] ${it.hash} (${usedMood}, ${it.dur.toFixed(2)}s, ${dt}s) -> ${kb} KB | ${it.text}`);
      }

      if (variantsMode) writeContactSheet(figure, items);
    }
    if (variantsMode) writeContactSheet(figure, items);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`=== ${figure} fertig: ${doneCount} neu gerechnet, ${skippedCount} bereits vorhanden ===`);
}
