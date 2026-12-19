#!/usr/bin/env node
// Erzeugt Bildvarianten aus einem Manifest mit der Gemini-API (oder Cloudflare Workers AI oder dem lokalen ComfyUI).
//
//   node scripts/grafik/erzeugen.mjs scripts/grafik/manifeste/bildkarten.json
//     --schluessel=gratis|bezahlt   welcher Gemini-Schlüssel (Standard gratis); die Schlüssel stehen in
//                     GEMINI_API_KEY_GRATIS bzw. GEMINI_API_KEY_BEZAHLT. „bezahlt“ fragt vorher nach (Bilderzahl),
//                     außer mit --ja. Es wird nie von selbst auf den bezahlten Schlüssel gewechselt.
//     --varianten=1   Varianten je Motiv (Standard 1, Kosten; mehr nur auf Wunsch von Cornelius)
//     --nur=k-h,d-s   nur diese Motive (Kennungen, kommagetrennt)
//     --modell=…      Bildmodell (Standard: GEMINI_BILDMODELL oder gemini-3.1-flash-image)
//     --groesse=2K    Bildgröße (1K, 2K, 4K; nur Pro und neuere Modelle), teurer; ohne Angabe die Standardgröße
//     --pause=4       Sekunden Pause zwischen Anfragen (Standard 4)
//     --anbieter=cloudflare   statt Gemini Cloudflare Workers AI (Standardmodell FLUX.1 schnell); braucht
//                     CLOUDFLARE_ACCOUNT_ID und CLOUDFLARE_API_TOKEN (Berechtigung „Workers AI“). Keine Referenzbilder,
//                     keine Verbote (FLUX kennt keinen Negativ-Prompt); Dateien heißen cf-v<n>.<jpg|png>. Mit
//                     --modell=@cf/black-forest-labs/flux-2-klein-9b (Empfehlung, etwa 7 Bilder je Tag gratis) Format aus
//                     dem Manifest und wählbare v<n>.png.
//     --anbieter=comfyui   lokal und kostenlos über ComfyUI mit FLUX.2 [klein] 4B (Apache 2.0, Desktop, #1418), Workflow
//                     docs/grafik/comfyui-flux2-klein-4b.json. Adresse aus COMFYUI_URL (Standard http://127.0.0.1:8188).
//                     Größe aus `format` (etwa 1 Megapixel, Vielfache von 16; --megapixel=2 für größer), je Variante
//                     eine neue Zufallszahl (steht mit Prompt und Größe in v<n>.json; --seed=<n> für eine feste).
//                     Lässt `ohne` weg (Klein 4B malt Verneinungen hinein) und nimmt keine Referenzbilder.
//                     --workflow=base-lora  Base-Modell mit Stil-LoRA bub-stil (25 Schritte, CFG 4, ~33 s je Bild; Prompt
//                     beginnt mit `bubstil, `); Standard ist der destillierte Workflow ohne LoRA.
//                     --workflow=base-lora  Base-Modell mit Stil-LoRA bub-stil (25 Schritte, CFG 4, ~33 s je Bild, Prompt mit `bubstil,`).
//                     Andere Sitzungen teilen sich die Warteschlange von ComfyUI; Aufträge laufen der Reihe nach.
//   node scripts/grafik/erzeugen.mjs --modelle   zeigt die Modelle, die dein Schlüssel kennt
//
// Vorhandenes wird übersprungen; bei Limits (429) wird gewartet und weitergemacht.
// Der Schlüssel steht nur in der Umgebung, nie im Repo.
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { randomInt, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { argumente, ladeManifest, ordner, WURZEL } from './gemeinsam.mjs';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const { positionen, optionen } = argumente(process.argv.slice(2));
const anbieter = String(optionen.anbieter ?? 'gemini');
if (!['gemini', 'cloudflare', 'comfyui'].includes(anbieter)) {
  console.error('--anbieter=gemini (Standard), --anbieter=cloudflare oder --anbieter=comfyui');
  process.exit(1);
}
const cloudflare = anbieter === 'cloudflare';
const comfyui = anbieter === 'comfyui';
const gemini = anbieter === 'gemini';
const art = String(optionen.schluessel ?? 'gratis');
if (!['gratis', 'bezahlt'].includes(art)) {
  console.error('--schluessel=gratis oder --schluessel=bezahlt');
  process.exit(1);
}
const vorname = art === 'bezahlt' ? 'GEMINI_API_KEY_BEZAHLT' : 'GEMINI_API_KEY_GRATIS';
// Alter Name GEMINI_API_KEY zählt nur, wenn keiner der beiden neuen gesetzt ist, und dann nur als gratis.
const alt = !process.env.GEMINI_API_KEY_GRATIS && !process.env.GEMINI_API_KEY_BEZAHLT && art === 'gratis' ? process.env.GEMINI_API_KEY : undefined;
const schluessel = process.env[vorname] ?? alt;
if (gemini && !schluessel) {
  console.error(`${vorname} fehlt. In der fish-Shell: set -x ${vorname} "dein-schluessel"`);
  process.exit(1);
}

const schlafen = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function anfrage(pfad, body) {
  const antwort = await fetch(`${API}/${pfad}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': schluessel, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await antwort.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { fehlerText: text }; }
  return { status: antwort.status, json };
}

if (optionen.modelle && gemini) {
  const { status, json } = await anfrage('models?pageSize=200');
  if (status !== 200) { console.error(status, JSON.stringify(json).slice(0, 400)); process.exit(1); }
  for (const m of json.models ?? []) {
    if (/image|imagen/i.test(m.name)) console.log(m.name.replace('models/', ''), '–', (m.supportedGenerationMethods ?? []).join(','));
  }
  process.exit(0);
}

const manifestPfad = positionen[0];
if (!manifestPfad) { console.error('Manifest angeben, siehe Kopf von erzeugen.mjs'); process.exit(1); }
const manifest = ladeManifest(manifestPfad);
const modell = comfyui
  ? 'FLUX.2 [klein] 4B'
  : optionen.modell ?? (cloudflare ? '@cf/black-forest-labs/flux-1-schnell' : process.env.GEMINI_BILDMODELL ?? 'gemini-3.1-flash-image');
const varianten = Number(optionen.varianten ?? 1);
const pause = Number(optionen.pause ?? (comfyui ? 0 : 4));
const nur = optionen.nur ? new Set(String(optionen.nur).split(',')) : null;

const MIME = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const ladeReferenzen = (liste) =>
  (liste ?? []).map((p) => {
    const voll = resolve(WURZEL, p);
    const endung = voll.split('.').pop().toLowerCase();
    return { inline_data: { mime_type: MIME[endung] ?? 'image/png', data: readFileSync(voll).toString('base64') } };
  });
const referenzen = ladeReferenzen(manifest.referenzen);

async function einBild(motiv, nr) {
  const ziel = resolve(ordner(manifest.name, motiv.id), `v${nr}.png`);
  if (existsSync(ziel)) return 'vorhanden';
  // Ein Motiv darf eigenen Stil, eigene Referenzen und eigene Verbote mitbringen (z. B. ein Kartenrücken ohne Figuren).
  const eigeneReferenzen = motiv.referenzen ? ladeReferenzen(motiv.referenzen) : referenzen;
  const text = [motiv.stil ?? manifest.stil, motiv.prompt, (motiv.ohne ?? manifest.ohne) && `Vermeide: ${motiv.ohne ?? manifest.ohne}`].filter(Boolean).join('\n\n');
  const body = {
    contents: [{ parts: [...eigeneReferenzen, { text }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: motiv.format ?? manifest.format ?? '4:5', ...(optionen.groesse ? { imageSize: String(optionen.groesse) } : {}) },
    },
  };
  for (let versuch = 1; versuch <= 6; versuch++) {
    const { status, json } = await anfrage(`models/${modell}:generateContent`, body);
    if (status === 200) {
      const teile = json.candidates?.[0]?.content?.parts ?? [];
      const bild = teile.find((t) => (t.inlineData ?? t.inline_data)?.data);
      if (bild) {
        writeFileSync(ziel, Buffer.from((bild.inlineData ?? bild.inline_data).data, 'base64'));
        return 'neu';
      }
      return `kein Bild (${json.candidates?.[0]?.finishReason ?? json.promptFeedback?.blockReason ?? 'unbekannt'})`;
    }
    if (status === 429 || status >= 500) {
      const warte = Math.min(120, 15 * versuch);
      console.log(`  ${status}, warte ${warte} s (Versuch ${versuch}) …`);
      if (status === 429 && /limit:\s*0|free_tier/i.test(JSON.stringify(json))) {
        console.error('  Hinweis: Die Quote dieses Modells ist 0 (Gratis-Tarif ohne Bildmodell?). Abrechnung oder anderes Modell prüfen.');
      }
      await schlafen(warte);
      continue;
    }
    return `Fehler ${status}: ${JSON.stringify(json).slice(0, 300)}`;
  }
  return 'aufgegeben nach 6 Versuchen (erneut starten setzt fort)';
}

// Cloudflare Workers AI: Text → Bild, Antwort {result:{image:<base64>}}. Keine Referenzbilder, kein Negativ-Prompt.
// FLUX.2-Modelle (z. B. @cf/black-forest-labs/flux-2-klein-9b, Vergleich 5.12.2026) nehmen Formulardaten mit Größe aus
// `format` an; ihre Bilder sind wählbar und landen als v<n>.png wie Gemini-Bilder. Ältere Modelle bleiben cf-v<n> (nur Vergleich).
const flux2 = /flux-2/.test(modell);

/** Breite und Höhe für ein Seitenverhältnis wie „4:5“: etwa `megapixel` Megapixel, beide Vielfache von 16. */
function groesseAusFormat(format, megapixel = 1) {
  const [b, h] = String(format ?? '1:1').split(':').map(Number);
  const faktor = Math.sqrt((megapixel * 1024 * 1024) / (b * h)); // etwa ein Megapixel (kostet bei klein-9b am wenigsten je Bild)
  const auf16 = (x) => Math.max(256, Math.round((x * faktor) / 16) * 16);
  return [auf16(b), auf16(h)];
}

async function einBildCloudflare(motiv, nr) {
  const konto = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!konto || !token) return 'CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN fehlen';
  const basis = resolve(ordner(manifest.name, motiv.id), flux2 ? `v${nr}` : `cf-v${nr}`);
  if (existsSync(`${basis}.jpg`) || existsSync(`${basis}.png`)) return 'vorhanden';
  const prompt = [motiv.stil ?? manifest.stil, motiv.prompt].filter(Boolean).join('\n\n').slice(0, 2000);
  for (let versuch = 1; versuch <= 4; versuch++) {
    let body;
    const headers = { authorization: `Bearer ${token}` };
    if (flux2) {
      const [breite, hoehe] = groesseAusFormat(motiv.format ?? manifest.format);
      body = new FormData();
      body.set('prompt', prompt);
      body.set('width', String(breite));
      body.set('height', String(hoehe));
    } else {
      headers['content-type'] = 'application/json';
      body = JSON.stringify({ prompt, steps: 8 });
    }
    const antwort = await fetch(`https://api.cloudflare.com/client/v4/accounts/${konto}/ai/run/${modell}`, {
      method: 'POST',
      headers,
      body,
    });
    const text = await antwort.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { fehlerText: text.slice(0, 300) }; }
    const base64 = json.result?.image;
    if (antwort.status === 200 && base64) {
      const daten = Buffer.from(base64, 'base64');
      if (flux2 && daten[0] === 0xff) {
        // uebernehmen.mjs erwartet v<n>.png
        writeFileSync(`${basis}.jpg`, daten);
        execFileSync('convert', [`${basis}.jpg`, `${basis}.png`]);
        unlinkSync(`${basis}.jpg`);
      } else {
        writeFileSync(`${basis}.${daten[0] === 0xff ? 'jpg' : 'png'}`, daten);
      }
      return 'neu';
    }
    if (antwort.status === 429 || antwort.status >= 500) {
      const warte = 20 * versuch;
      console.log(`  ${antwort.status}, warte ${warte} s (Versuch ${versuch}) …`);
      await schlafen(warte);
      continue;
    }
    return `Fehler ${antwort.status}: ${JSON.stringify(json).slice(0, 300)}`;
  }
  return 'aufgegeben nach 4 Versuchen (erneut starten setzt fort)';
}

// Lokales ComfyUI (#1418): Workflow docs/grafik/comfyui-flux2-klein-4b.json im API-Format, Knoten laut lokal-erzeugen.md:
// 4 Prompt, 6/7 Größe, 9 Zufallszahl, 13 Ausgabe. Gleicher Ablauf wie bewegen.mjs (einreihen, warten, abholen).
const COMFYUI = String(process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188').replace(/\/+$/, '');
const COMFYUI_MODELL = 'flux-2-klein-4b.safetensors';
const megapixel = Number(optionen.megapixel ?? 1);
const comfyClient = randomUUID();

async function comfy(pfad, body) {
  let antwort;
  try {
    antwort = await fetch(`${COMFYUI}${pfad}`, body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : undefined);
  } catch (fehler) {
    throw new Error(`ComfyUI unter ${COMFYUI} nicht erreichbar (${fehler.cause?.code ?? fehler.message}).`);
  }
  const text = await antwort.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { fehlerText: text.slice(0, 300) }; }
  return { status: antwort.status, json };
}

async function comfyuiPruefen() {
  try {
    const { status, json } = await comfy('/object_info/UNETLoader');
    if (status !== 200) throw new Error(`ComfyUI unter ${COMFYUI} antwortet mit ${status}.`);
    const modelle = json.UNETLoader?.input?.required?.unet_name?.[0] ?? [];
    if (!modelle.includes(COMFYUI_MODELL)) {
      throw new Error(`ComfyUI kennt ${COMFYUI_MODELL} nicht (models/diffusion_models/). Einrichtung: docs/grafik/lokal-erzeugen.md`);
    }
    const warteschlange = (await comfy('/queue')).json;
    const vor = (warteschlange.queue_running?.length ?? 0) + (warteschlange.queue_pending?.length ?? 0);
    if (vor) console.log(`ComfyUI: ${vor} Auftrag/Aufträge anderer Sitzungen in der Warteschlange, diese laufen zuerst.`);
  } catch (fehler) {
    console.error(`${fehler.message}
Auf dem Desktop starten: /mnt/SSD/code/comfyui/start-brett-und-blatt.sh (oder COMFYUI_URL auf die richtige Adresse setzen).`);
    process.exit(1);
  }
}

async function einBildComfyui(motiv, nr) {
  const ordnerPfad = ordner(manifest.name, motiv.id);
  const ziel = resolve(ordnerPfad, `v${nr}.png`);
  if (existsSync(ziel)) return 'vorhanden';
  const baseLora = optionen.workflow === 'base-lora';
  const prompt = [baseLora ? 'bubstil,' : '', motiv.stil ?? manifest.stil, motiv.prompt].filter(Boolean).join('\n\n');
  const [breite, hoehe] = groesseAusFormat(motiv.format ?? manifest.format, megapixel);
  const seed = optionen.seed !== undefined ? Number(optionen.seed) + nr - 1 : randomInt(2 ** 31);
  const workflow = JSON.parse(readFileSync(resolve(WURZEL, baseLora ? 'docs/grafik/comfyui-flux2-klein-base-4b-stil-lora.json' : 'docs/grafik/comfyui-flux2-klein-4b.json'), 'utf8'));
  workflow['4'].inputs.text = prompt;
  Object.assign(workflow['6'].inputs, { width: breite, height: hoehe });
  Object.assign(workflow['7'].inputs, { width: breite, height: hoehe });
  workflow['9'].inputs.noise_seed = seed;
  workflow['13'].inputs.filename_prefix = `brett-und-blatt/${manifest.name}/${motiv.id}-v${nr}`;
  const beginn = Date.now();
  const eingereiht = await comfy('/prompt', { prompt: workflow, client_id: comfyClient });
  const id = eingereiht.json.prompt_id;
  if (!id) return `ComfyUI lehnt ab (${eingereiht.status}): ${JSON.stringify(eingereiht.json).slice(0, 300)}`;
  let eintrag;
  while (Date.now() - beginn < 30 * 60 * 1000) {
    await schlafen(1.5);
    eintrag = (await comfy(`/history/${id}`)).json[id];
    if (eintrag?.status?.completed || eintrag?.status?.status_str === 'error') break;
  }
  if (!eintrag?.status) return 'nach 30 min nicht fertig (erneut starten setzt fort)';
  if (eintrag.status.status_str !== 'success') return `Fehler: ${JSON.stringify(eintrag.status.messages?.at(-1) ?? eintrag.status).slice(0, 300)}`;
  const bild = eintrag.outputs?.['13']?.images?.[0];
  if (!bild) return 'kein Bild in der Antwort';
  const abfrage = new URLSearchParams({ filename: bild.filename, subfolder: bild.subfolder ?? '', type: bild.type ?? 'output' });
  const antwort = await fetch(`${COMFYUI}/view?${abfrage}`);
  if (!antwort.ok) return `Abholen fehlgeschlagen (${antwort.status})`;
  writeFileSync(ziel, Buffer.from(await antwort.arrayBuffer()));
  const sekunden = Math.round((Date.now() - beginn) / 1000);
  writeFileSync(resolve(ordnerPfad, `v${nr}.json`), `${JSON.stringify({ anbieter: 'comfyui', modell, seed, breite, hoehe, prompt, sekunden }, null, 2)}\n`);
  return `neu (${breite} × ${hoehe}, Zufallszahl ${seed}, ${sekunden} s)`;
}

const motive = manifest.motive.filter((m) => !nur || nur.has(m.id));
console.log(`${manifest.name}: ${motive.length} Motive × ${varianten} ${varianten === 1 ? 'Variante' : 'Varianten'}, Modell ${modell}${cloudflare ? ' (Cloudflare)' : comfyui ? ` (ComfyUI ${COMFYUI})` : ''}`);
if (comfyui) {
  await comfyuiPruefen();
  if (motive.some((m) => m.ohne ?? manifest.ohne)) {
    console.log('Hinweis: Der „Avoid“-Teil (`ohne`) bleibt weg, weil FLUX.2 klein 4B Verneinungen ins Bild malt. Bei der Selbstprüfung genau darauf achten.');
  }
  if (motive.some((m) => (m.referenzen ?? manifest.referenzen)?.length)) {
    console.log('Hinweis: Referenzbilder werden mit ComfyUI nicht mitgegeben; den Stil trägt allein der Prompt.');
  }
}
if (gemini) console.log(`Schlüssel: ${art}${art === 'bezahlt' ? ' (KOSTENPFLICHTIG)' : ''}`);
if (gemini && art === 'bezahlt' && !optionen.ja) {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const antwort = await rl.question(`Mit dem bezahlten Schlüssel bis zu ${motive.length * varianten} Bilder erzeugen? (j/N) `);
  rl.close();
  if (!/^j/i.test(antwort.trim())) { console.log('Abgebrochen.'); process.exit(0); }
}
let nummer = 0;
for (const motiv of motive) {
  for (let v = 1; v <= varianten; v++) {
    nummer++;
    const ergebnis = await (cloudflare ? einBildCloudflare(motiv, v) : comfyui ? einBildComfyui(motiv, v) : einBild(motiv, v));
    console.log(`[${nummer}/${motive.length * varianten}] ${motiv.id} v${v}: ${ergebnis}`);
    if (ergebnis.startsWith('neu') && pause) await schlafen(pause);
  }
}
console.log('Fertig. Weiter mit: node scripts/grafik/kontaktbogen.mjs', manifestPfad, ...(comfyui ? ['--anbieter=comfyui'] : []));
