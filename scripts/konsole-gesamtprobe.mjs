/**
 * Gesamtprobe der Konsolen-Oberfläche (#654, U16): ruft jeden Haupt- und Unterreiter (dazu Spielseite und
 * Rechtliches) in vier Fenstergrößen auf, einmal nur mit Controller-Tasten und einmal mit Finger
 * (Berührungs-Emulation), und meldet
 *   - Seiten, die breiter sind als das Fenster,
 *   - Ziele unter 44 × 44 px (Fließtext-Links ausgenommen),
 *   - Bedienelemente ohne Namen,
 *   - Fokus außerhalb des Sichtbaren nach einem Steuerkreuz-Schritt (nur Controller),
 *   - Konsolenfehler.
 * Nach `corepack pnpm build`:
 *
 *   node scripts/konsole-gesamtprobe.mjs            # alles
 *   node scripts/konsole-gesamtprobe.mjs --json x   # Ergebnis zusätzlich als JSON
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
const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});

/** Alle Plätze der Navigation (`console/consoleTabs.ts`) und dazu Spielseite und Rechtliches. */
const PAGES = [
  ['Start', '#/'],
  ['Bibliothek · Spiele', '#/einzelspieler'],
  ['Bibliothek · Spielseite', '#/neu/chess'],
  ['Bibliothek · Lernen', '#/lernen'],
  ['Bibliothek · Spielhelfer', '#/helfer'],
  ['Online · Spielen', '#/online'],
  ['Online · Brett', '#/brett'],
  ['Online · Turniere', '#/turniere'],
  ['Online · Klassen', '#/klassen'],
  ['Online · Organisationen', '#/organisationen'],
  ['Pass', '#/pass'],
  ['Pass · Konto', '#/konto'],
  ['Optionen', '#/ton'],
  ['Optionen · Impressum', '#/impressum'],
  ['Optionen · Datenschutz', '#/datenschutz'],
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

/** Prüft die geladene Seite im Browser; gibt Befunde als Texte zurück. */
function inspect(minTarget) {
  const found = [];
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
  const controls = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="tab"], [role="switch"], [tabindex="0"]')].filter(visible);
  const small = [];
  const unnamed = [];
  for (const el of controls) {
    // Fließtext-Links sind ausgenommen (WCAG 2.5.8, „inline“); ebenso Elemente außerhalb des Fensters (Regale).
    const inline = el.tagName === 'A' && el.closest('p, li, .kns-reading, .kns-banner-body, .kns-empty-text');
    const r = el.getBoundingClientRect();
    const onScreen = r.right > 0 && r.left < window.innerWidth;
    if (!inline && onScreen && (r.width < minTarget - 0.5 || r.height < minTarget - 0.5)) small.push(`${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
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
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        // Online-Reiter verbinden sich mit dem Spieleserver, der die zufällige Herkunft der Probe ablehnt (wie in der Konsolen-Probe).
        if (msg.type() === 'error' && !/Failed to load resource|klaenge|\.mp3|CORS policy|WebSocket connection to/i.test(msg.text())) errors.push(msg.text());
      });
      await page.addInitScript(() => {
        localStorage.setItem('brett-und-blatt:oberflaeche-hinweis', 'gesehen');
        localStorage.setItem('brett-und-blatt:eingabe', JSON.stringify({ mode: 'standard', deadzone: 0.25, scanIntervalMs: 1200, haptics: false, prompts: true, hotSeatMode: 'pass' }));
      });
      if (mode === 'controller') await installVirtualPad(page);
      for (const [label, hash] of PAGES) {
        errors.length = 0;
        await page.goto(`${baseUrl}/?modus=konsole${hash}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.kns-frame', { timeout: 10000 });
        await page.waitForTimeout(250);
        const found = await page.evaluate(inspect, MIN_TARGET);
        if (mode === 'controller') {
          await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
          for (let step = 0; step < STEPS; step++) {
            await pressPad(page, DOWN);
            // Der Hauptbereich scrollt sanft; bis zu 1,5 s warten, bis das Ziel im Bild ist.
            let off = await page.evaluate(focusVisible);
            for (let wait = 0; off && wait < 10; wait++) {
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
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(results, null, 2));
const checked = SIZES.length * 2 * PAGES.length;
if (problems > 0) {
  console.error(`Gesamtprobe: ${problems} Befunde auf ${checked} Seitenaufrufen.`);
  process.exit(1);
}
console.log(`✓ Gesamtprobe erfolgreich (${PAGES.length} Seiten × ${SIZES.length} Größen × Controller und Finger = ${checked} Aufrufe).`);
