/**
 * Gesamtprobe der Konsolen-Oberfläche (#654, U16): ruft jeden Haupt- und Unterreiter (dazu Spielseite und
 * Rechtliches) in vier Fenstergrößen auf, einmal nur mit Controller-Tasten und einmal mit Finger
 * (Berührungs-Emulation), und meldet
 *   - Seiten, die breiter sind als das Fenster,
 *   - Ziele unter 44 × 44 px (Fließtext-Links ausgenommen),
 *   - Bedienelemente ohne Namen,
 *   - Fokus außerhalb des Sichtbaren nach einem Steuerkreuz-Schritt (nur Controller),
 *   - Konsolenfehler.
 * Mit `--partie` (#677, Phase 2 P12) statt der Reiter jede Partie: Spiel starten (`?autostart=1`) und Breite,
 * Ziele ab 44 px am Spieltisch (Kopfzeile, Leisten, Fenster, Aktionsknöpfe `bub-game-button`; Felder und Steine des
 * Spielbretts misst `scripts/controller-audit.mjs`), Namen aller Bedienelemente und Konsolenfehler prüfen.
 * Ohne `--partie` kommt zu den Reitern das HUD von Klötzchenland (H2 #1805): Ziele ab 44 px und Namen im HUD, in den
 * Daumenknöpfen und im offenen Beutel; mit Controller öffnet Y den Beutel, der Fokus steht sichtbar auf einem Platz,
 * das Steuerkreuz bleibt im Fenster, B schließt es und die Welt bleibt offen.
 * Nach `corepack pnpm build`:
 *
 *   node scripts/konsole-gesamtprobe.mjs                        # alle Reiter
 *   node scripts/konsole-gesamtprobe.mjs --partie               # alle Spiele
 *   node scripts/konsole-gesamtprobe.mjs --partie skat go       # nur diese Spiele
 *   node scripts/konsole-gesamtprobe.mjs --partie --stichprobe  # feste Auswahl aus jeder Rubrik (CI)
 *   node scripts/konsole-gesamtprobe.mjs --json x               # Ergebnis zusätzlich als JSON
 *
 * Browser wie im Rauchtest: RAUCHTEST_CHROMIUM oder das Chromium von Playwright; PROBE_DIST für einen anderen Bauordner.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { installVirtualPad, pressPad } from './lib/virtual-pad.mjs';

const DIST = path.resolve(process.env.PROBE_DIST || 'apps/web/dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
};
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const filePath = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
// Software-WebGL wie im Welt-Rauchtest: die HUD-Probe öffnet eine 3D-Welt.
const browser = await chromium.launch({
  ...(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

/** Alle Plätze der Navigation (`console/consoleTabs.ts`) und dazu Spielseite und Rechtliches. */
const PAGES = [
  ['Start', '#/'],
  ['Spielen · Spiele', '#/einzelspieler'],
  ['Spielen · Welten', '#/einzelspieler?filter=worlds'],
  ['Spielen · Spielseite', '#/neu/chess'],
  ['Lernen · Lernstoff', '#/lernen'],
  ['Spielen · Spielhelfer', '#/helfer'],
  ['Spielhelfer · Würfel', '#/helfer/wuerfel'],
  ['Spielhelfer · Münze & Zufall', '#/helfer/zufall'],
  ['Spielhelfer · Lebenspunkte', '#/helfer/leben'],
  ['Spielhelfer · Initiative', '#/helfer/initiative'],
  ['Ich · Über (Apps)', '#/apps'],
  ['Gemeinsam · Jetzt', '#/online'],
  ['Gemeinsam · Jetzt (Gesuche)', '#/brett'],
  ['Gemeinsam · Meine Leute', '#/party'],
  ['Gemeinsam · Meine Leute (Freunde)', '#/freunde'],
  ['Gemeinsam · Turniere', '#/turniere'],
  ['Lernen · Klassen', '#/klassen'],
  ['Gemeinsam · Vereine', '#/organisationen'],
  ['Ich · Pass', '#/pass'],
  ['Ich · Rangliste', '#/rangliste'],
  ['Lernen · Quest-Buch', '#/questbuch'],
  ['Ich · Konto', '#/konto'],
  ['Ich · Pass holen', '#/pass/holen'],
  ['Ich · Pässe schicken', '#/pass/schicken'],
  ['Ich · Klassen-Login', '#/anmelden'],
  ['Ich · Schulgerät', '#/anmelden/schule/%F0%9F%90%B6%F0%9F%90%B6%F0%9F%90%B6%F0%9F%90%B6%F0%9F%90%B6%F0%9F%90%B6'],
  ['Ich · Karte einlösen', '#/rettung/ABCDEFGHJKLMNPQR'],
  ['Ich · Einstellungen', '#/ton'],
  ['Ich · Einstellungen Ton', '#/ton?bereich=sound'],
  ['Ich · Einstellungen Aussehen', '#/ton?bereich=look'],
  ['Ich · Einstellungen Bedienung', '#/ton?bereich=input'],
  ['Ich · Impressum', '#/impressum'],
  ['Ich · Datenschutz', '#/datenschutz'],
];
const SIZES = [
  [390, 844],
  [844, 390],
  [1280, 800],
  [1920, 1080],
];
const DOWN = 13;
const STEPS = 12;
const MIN_TARGET = 44;

const jsonArg = process.argv.indexOf('--json');
const jsonFile = jsonArg >= 0 ? process.argv[jsonArg + 1] : null;
const gameMode = process.argv.includes('--partie');
/** Je Rubrik ein paar Spiele mit verschiedenen Tischformen (Brett, Sitzring, Fenster, Echtzeit, Einzelspiel). */
const SAMPLE = ['chess', 'go', 'skat', 'poker', 'drachenspiel', 'scrabble', 'maexle', 'marketplace', 'target-number'];

function playableGames() {
  const dir = path.resolve('packages/games');
  return fs
    .readdirSync(dir)
    .filter((id) => {
      try {
        return !/\bdraft:\s*true\b/.test(fs.readFileSync(path.join(dir, id, 'src/meta.ts'), 'utf8'));
      } catch {
        return false;
      }
    })
    .sort();
}

const gameArgs = process.argv.slice(2).filter((arg, i, all) => !arg.startsWith('--') && all[i - 1] !== '--json');
const TARGETS = gameMode
  ? (process.argv.includes('--stichprobe') ? SAMPLE : gameArgs.length ? gameArgs : playableGames()).map((id) => [`Partie ${id}`, `#/neu/${id}?autostart=1`])
  : PAGES.filter(([label]) => !process.env.PROBE_NUR || label.includes(process.env.PROBE_NUR));

/** Welten mit HUD (H2 #1805): geprüft wird nur, was zum HUD gehört (Kopfzeile der Welt misst der Welt-Rauchtest). */
const WORLD_TARGETS = gameMode || process.env.PROBE_NUR ? [] : [['Welt Klötzchenland (HUD)', '#/welt/kloetzchenland']];
/**
 * Warten auf das HUD-Fenster: Bei 1920×1080 zeichnet SwiftShader auf CI-Läufern teils über eine Sekunde je Bild, und das
 * Fenster erscheint erst einige Bilder nach dem Druck. 5 s reichten dafür nicht immer.
 */
const WORLD_TIMEOUT = 30000;
const HUD_SCOPE = '.hud-root, [data-hud-window], [data-hud-radial], .hud-thumbs';

/** Prüft die geladene Seite im Browser; gibt Befunde als Texte zurück. */
function inspect({ minTarget, game, scope }) {
  const found = [];
  // In der Partie zählen für die Zielgröße nur Bedienelemente außerhalb des Spielbretts (`main.bub-table`)
  // und die gemeinsamen Aktionsknöpfe der Spiele.
  const tableChrome = (el) => !game || !el.closest('main.bub-table') || el.classList.contains('bub-game-button') || !!el.closest('[role="dialog"]');
  const doc = document.documentElement;
  if (doc.scrollWidth > window.innerWidth + 1) found.push(`breiter als das Fenster (${doc.scrollWidth} > ${window.innerWidth})`);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  };
  const nameOf = (el) => {
    const label = el.getAttribute('aria-label');
    if (label && label.trim()) return label.trim();
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const text = by
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
      if (text) return text;
    }
    if (el.id) {
      const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (forLabel?.textContent?.trim()) return forLabel.textContent.trim();
    }
    const wrap = el.closest('label');
    if (wrap?.textContent?.trim()) return wrap.textContent.trim();
    if (el.getAttribute('title')?.trim()) return el.getAttribute('title').trim();
    if (el instanceof HTMLInputElement && el.placeholder) return el.placeholder;
    const text = (el.textContent ?? '').trim();
    if (text) return text;
    const img = el.querySelector('img[alt]');
    return img?.getAttribute('alt')?.trim() ?? '';
  };
  const describe = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} „${nameOf(el).slice(0, 30)}“`;
  const controls = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="tab"], [role="switch"], [tabindex="0"]')]
    .filter(visible)
    .filter((el) => !scope || el.closest(scope));
  const small = [];
  const unnamed = [];
  for (const el of controls) {
    // Fließtext-Links sind ausgenommen (WCAG 2.5.8, „inline“); ebenso Elemente außerhalb des Fensters (Regale).
    const inline = el.tagName === 'A' && el.closest('p, li, .kns-reading, .kns-banner-body, .kns-empty-text');
    // Versteckte Auswahlfelder (`sr-only`) bedient man über ihr Label; dann zählt dessen Fläche.
    const hiddenInput = el.tagName === 'INPUT' && el.getBoundingClientRect().width <= 1 && el.closest('label');
    const r = (hiddenInput || el).getBoundingClientRect();
    const onScreen = r.right > 0 && r.left < window.innerWidth;
    if (!inline && onScreen && tableChrome(el) && (r.width < minTarget - 0.5 || r.height < minTarget - 0.5)) small.push(`${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (!nameOf(el)) unnamed.push(describe(el));
  }
  if (small.length) found.push(`Ziele unter ${minTarget} px: ${[...new Set(small)].slice(0, 6).join('; ')}${small.length > 6 ? ` (+${small.length - 6})` : ''}`);
  if (unnamed.length) found.push(`ohne Namen: ${[...new Set(unnamed)].slice(0, 6).join('; ')}`);
  return found;
}

/** Steht der Fokus (nach einem Steuerkreuz-Schritt) im sichtbaren Bereich? */
function focusVisible() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const r = el.getBoundingClientRect();
  const inside = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  return inside ? null : `Fokus außerhalb des Sichtbaren: ${el.tagName.toLowerCase()} „${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}“ bei ${Math.round(r.left)},${Math.round(r.top)}`;
}

const results = [];
let problems = 0;
try {
  for (const [width, height] of SIZES) {
    for (const mode of ['controller', 'finger']) {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: mode === 'finger', isMobile: mode === 'finger' && width < 900 });
      await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        // Online-Reiter verbinden sich mit dem Spieleserver, der die zufällige Herkunft der Probe ablehnt (wie in der Konsolen-Probe).
        if (msg.type() === 'error' && !/Failed to load resource|klaenge|\.mp3|CORS policy|WebSocket connection to/i.test(msg.text())) errors.push(msg.text());
      });
      // PROBE_SAISON=1: Weihnachtssaison erzwingen (Schnee und Schneehaube, W9 #894), nur für diese Sitzung.
      if (process.env.PROBE_SAISON) await page.addInitScript(() => sessionStorage.setItem('bub.saison', 'weihnacht'));
      await page.addInitScript(() => {
        localStorage.setItem('brett-und-blatt:eingabe', JSON.stringify({ mode: 'standard', deadzone: 0.25, scanIntervalMs: 1200, haptics: false, prompts: true, hotSeatMode: 'pass' }));
      });
      if (mode === 'controller') await installVirtualPad(page);
      for (const [label, hash] of TARGETS) {
        errors.length = 0;
        // CI-Läufer sind langsamer (3D-Tische laden nach): 30 s Wartezeit, Fehler nennen Ziel, Größe und Eingabe.
        try {
          await page.goto(`${baseUrl}/${hash}`, { waitUntil: 'networkidle' });
          if (gameMode) {
            await page.waitForURL(/#\/partie/, { timeout: 30000 });
            await page.waitForSelector('main.bub-table', { timeout: 30000 });
            await page.waitForTimeout(1200);
          } else {
            await page.waitForSelector('.kns-frame', { timeout: 30000 });
            await page.waitForTimeout(250);
            // Seiten laden Listen nach (Pakete, Klassen, Stoffe) und schieben dabei den Inhalt; erst messen, wenn die Höhe ruhig ist,
            // sonst wandert ein eben fokussiertes Ziel nachträglich aus dem Bild (CI-Läufer sind langsam).
            let last = -1;
            for (let calm = 0, tries = 0; calm < 3 && tries < 40; tries++) {
              const height = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('.kns-frame *')].map((n) => n.scrollHeight).slice(0, 400)));
              calm = height === last ? calm + 1 : 0;
              last = height;
              await page.waitForTimeout(200);
            }
          }
        } catch (err) {
          throw new Error(`${label} (${width}×${height}, ${mode}): ${err.message}`, { cause: err });
        }
        const found = await page.evaluate(inspect, { minTarget: MIN_TARGET, game: gameMode });
        // Den Fokusweg in der Partie prüfen `scripts/controller-probe.mjs` und `controller-audit.mjs`.
        if (mode === 'controller' && !gameMode) {
          await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
          for (let step = 0; step < STEPS; step++) {
            await pressPad(page, DOWN);
            // Der Hauptbereich scrollt sanft; bis zu 5 s warten, bis das Ziel im Bild ist (lange Seiten wie der
            // Datenschutz scrollen auf dem langsamen CI-Läufer über 1,5 s, #1889).
            let off = await page.evaluate(focusVisible);
            for (let wait = 0; off && wait < 33; wait++) {
              await page.waitForTimeout(150);
              off = await page.evaluate(focusVisible);
            }
            if (off) {
              found.push(`${off} (Schritt ${step + 1})`);
              break;
            }
          }
        }
        for (const message of errors) found.push(`Konsolenfehler: ${message.slice(0, 160)}`);
        results.push({ size: `${width}×${height}`, mode, page: label, found });
        if (found.length) {
          problems += found.length;
          console.log(`✗ ${width}×${height} ${mode} ${label}`);
          for (const line of found) console.log(`    ${line}`);
        }
      }
      for (const [label, hash] of WORLD_TARGETS) {
        errors.length = 0;
        const found = [];
        try {
          await page.evaluate(() => localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: { holz: 3, fachwerk: 5, erde: 2 } })));
          await page.goto(`${baseUrl}/${hash}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('[data-world-stage] canvas', { timeout: 30000 });
          await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 30000 });
          await page.waitForTimeout(400);
          found.push(...(await page.evaluate(inspect, { minTarget: MIN_TARGET, game: false, scope: HUD_SCOPE })));
          if (mode === 'controller') {
            await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
            // Die Welt zeichnet mit SwiftShader auf dem CI-Läufer langsam: Tasten 250 ms halten, sonst fällt ein Druck
            // zwischen zwei Abfragen (wie in controller-probe.mjs).
            const pressWorld = (btn) => pressPad(page, btn, 250, 150);
            await pressWorld(3); // Y: Beutel
            await page.waitForSelector('[data-hud-window]', { timeout: WORLD_TIMEOUT });
            await page.waitForTimeout(300);
            const inCell = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-hud-window] [data-hud-cell]')));
            if (!inCell) found.push(`Y: Fokus steht nicht auf einem Platz des Beutels (${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))})`);
            for (const btn of [15, 13, 14, 12]) {
              await pressWorld(btn);
              const off = await page.evaluate(focusVisible);
              if (off) found.push(`${off} (Beutel, Taste ${btn})`);
              if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-hud-window]'))))) found.push(`Fokus hat den Beutel verlassen (Taste ${btn})`);
            }
            found.push(...(await page.evaluate(inspect, { minTarget: MIN_TARGET, game: false, scope: HUD_SCOPE })).map((f) => `Beutel: ${f}`));
            await pressWorld(1); // B
            await page.waitForFunction(() => !document.querySelector('[data-hud-window]'), null, { timeout: WORLD_TIMEOUT }).catch(() => {});
            const after = await page.evaluate(() => ({ open: Boolean(document.querySelector('[data-hud-window]')), hash: location.hash }));
            if (after.open || !after.hash.startsWith('#/welt/')) found.push(`B sollte den Beutel schließen und in der Welt bleiben: ${JSON.stringify(after)}`);
            await pressWorld(1); // B ohne Fenster: die Welt bleibt
            await page.waitForTimeout(300);
            if (!(await page.evaluate(() => location.hash.startsWith('#/welt/')))) found.push('B ohne Fenster hat die Welt verlassen');
          } else {
            await page.locator('[data-hud-action="bag"]').click();
            await page.waitForSelector('[data-hud-window]', { timeout: WORLD_TIMEOUT });
            await page.waitForTimeout(300);
            found.push(...(await page.evaluate(inspect, { minTarget: MIN_TARGET, game: false, scope: HUD_SCOPE })).map((f) => `Beutel: ${f}`));
          }
        } catch (err) {
          throw new Error(`${label} (${width}×${height}, ${mode}): ${err.message}`, { cause: err });
        }
        for (const message of errors) found.push(`Konsolenfehler: ${message.slice(0, 160)}`);
        results.push({ size: `${width}×${height}`, mode, page: label, found });
        if (found.length) {
          problems += found.length;
          console.log(`✗ ${width}×${height} ${mode} ${label}`);
          for (const line of found) console.log(`    ${line}`);
        }
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(results, null, 2));
const checked = SIZES.length * 2 * (TARGETS.length + WORLD_TARGETS.length);
if (problems > 0) {
  console.error(`Gesamtprobe: ${problems} Befunde auf ${checked} Seitenaufrufen.`);
  process.exit(1);
}
console.log(`✓ Gesamtprobe erfolgreich (${TARGETS.length + WORLD_TARGETS.length} ${gameMode ? 'Partien' : 'Seiten'} × ${SIZES.length} Größen × Controller und Finger = ${checked} Aufrufe).`);
