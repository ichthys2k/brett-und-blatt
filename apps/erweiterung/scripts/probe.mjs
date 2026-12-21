// Probe der Browser-Erweiterung (#1027) im echten Chromium: lädt `dist-dev`, verbindet sie über die lokale Web-App mit
// einem Pass, backt Brezeln, prüft Plakette, Abgleich mit der Web-App, offene Runden und Menü.
//
// Vorher: lokaler Spieleserver und Web-App, Erweiterung als Testfassung für denselben Server, z. B.
//   (cd apps/server && corepack pnpm dev --port 8788)
//   VITE_GAME_SERVER=http://127.0.0.1:8788 corepack pnpm --filter @brett-und-blatt/web dev
//   ERWEITERUNG_SERVER=http://127.0.0.1:8788 corepack pnpm --filter @brett-und-blatt/erweiterung dev
//   RAUCHTEST_CHROMIUM=/usr/bin/chromium ERWEITERUNG_SERVER=http://127.0.0.1:8788 node apps/erweiterung/scripts/probe.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Connection, createRoom, newToken } from '../../cli/src/connection.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ext = join(root, 'dist-dev');
const web = process.env.ERWEITERUNG_WEB || 'http://localhost:5173';
const server = process.env.ERWEITERUNG_SERVER || 'http://127.0.0.1:8787';
const EXPECTED_ID = 'cbnfjkinggiijogddkkhieelmklbkegk';

let failed = 0;
const check = (ok, text) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failed++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'bub-erweiterung-'));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.RAUCHTEST_CHROMIUM || undefined,
  headless: false,
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});

let host = null;
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  check(id === EXPECTED_ID, `feste Kennung der Erweiterung (${id})`);
  const sw = (fn, arg) => worker.evaluate(fn, arg);
  const stand = () => sw(() => globalThis.bubProbe.load());

  // Seite öffnen (die Erweiterung öffnet beim Installieren selbst einen Tab; den nehmen wir oder einen neuen).
  const page = await context.newPage();
  await page.goto(`${web}/#/start`);
  // Ein Pass mit Passschlüssel, wie ihn die Web-App nach dem Anlegen hat.
  const passKey = await page.evaluate(() => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem('brett-und-blatt:passschluessel', JSON.stringify(key));
    return key;
  });
  await page.goto(`${web}/#/brezelbach`);
  await page.reload();
  const section = page.getByText('Mutschel in der Symbolleiste');
  await section.first().waitFor({ timeout: 20_000 });
  check(await page.getByText('installiert, noch nicht verbunden').isVisible(), 'Seite erkennt die Erweiterung');

  check((await sw(() => chrome.action.getBadgeText({}))) === '?', 'Plakette „?“ vor dem Verbinden');

  await page.getByRole('button', { name: /Verbinden/ }).click();
  let s = null;
  for (let i = 0; i < 40; i++) {
    s = await stand();
    if (s.lastSync > 0 || s.error) break;
    await sleep(250);
  }
  check(s.connection?.site?.server === server, 'verbunden mit dem Server der Seite');
  check(s.lastSync > 0 && !s.error, `erster Abgleich gelungen${s.error ? ` (Fehler: ${s.error})` : ''}`);
  await page.getByText(/verbunden, zuletzt abgeglichen/).waitFor({ timeout: 5000 }).then(
    () => check(true, 'Seite zeigt „verbunden“'),
    () => check(false, 'Seite zeigt „verbunden“'),
  );

  // Auf Wunsch ein Bild des Abschnitts (ERWEITERUNG_BILD=<Datei>).
  if (process.env.ERWEITERUNG_BILD) {
    const heading = page.getByText('Mutschel in der Symbolleiste').first();
    await heading.scrollIntoViewIfNeeded();
    await page.locator('section', { has: heading }).last().screenshot({ path: process.env.ERWEITERUNG_BILD }).catch(() => page.screenshot({ path: process.env.ERWEITERUNG_BILD }));
  }

  // Fünf Brezeln backen.
  for (let i = 0; i < 5; i++) await sw(() => globalThis.bubProbe.bake());
  s = await stand();
  const clicks = Object.values(s.village.devices ?? {}).reduce((sum, l) => sum + (l.clicks ?? 0), 0);
  check(clicks === 5, `fünf Klicks gezählt (${clicks})`);
  const badge = await sw(() => chrome.action.getBadgeText({}));
  check(/^\d/.test(badge), `Plakette zeigt den Vorrat („${badge}“)`);
  const title = await sw(() => chrome.action.getTitle({}));
  check(title.includes('Mutscheln') && title.includes('Rechtsklick'), 'Tooltip mit Vorrat und Bedienung');

  // Abgleich und Web-App: Die Klicks der Erweiterung landen im Dorf der Seite.
  await sw(() => globalThis.bubProbe.syncNow());
  await page.reload();
  let webClicks = 0;
  for (let i = 0; i < 40 && webClicks < 5; i++) {
    await sleep(500);
    webClicks = await page.evaluate(() => {
      const v = JSON.parse(localStorage.getItem('brett-und-blatt:brezelbach') ?? '{}');
      return Object.entries(v.devices ?? {}).filter(([d]) => d.startsWith('e')).reduce((sum, [, l]) => sum + (l.clicks ?? 0), 0);
    });
  }
  check(webClicks === 5, `Web-App kennt die Klicks der Erweiterung (${webClicks})`);

  // Öffentliche Runde mit den Bausteinen des Text-Clients anlegen, dann abfragen.
  const code = await createRoom(server, { isPublic: true });
  host = new Connection({ server, code, token: newToken(), name: 'Probe' });
  await host.connect();
  host.send({ type: 'setGame', gameId: 'tic-tac-toe' });
  await sleep(1500);
  await sw(() => globalThis.bubProbe.poll());
  s = await stand();
  check(s.rooms.some((r) => r.code === code), `offene Runde gefunden (${s.rooms.map((r) => `${r.gameName} ${r.code}`).join(', ') || 'keine'})`);
  check(typeof s.board === 'number', `Schwarzes Brett abgefragt (${s.board} Zettel)`);
  check(s.news >= 1 && (await sw(() => chrome.action.getBadgeText({}))) === String(s.news), `neue Runde gemeldet, rote Plakette „${s.news}“`);

  // Leitungsschalter: Die Seite meldet „abgeschaltet“, dann backt die Brezel nicht.
  await page.evaluate(() => window.postMessage({ source: 'bub-seite', type: 'update', allowed: false, favorites: [] }, location.origin));
  await sleep(500);
  await sw(() => globalThis.bubProbe.bake().catch(() => undefined));
  const blocked = await sw(() => chrome.action.getBadgeText({}));
  check(blocked === '–', `abgeschaltet: Plakette „–“ (${blocked})`);
  await page.evaluate(() => window.postMessage({ source: 'bub-seite', type: 'update', allowed: true, favorites: [] }, location.origin));
  await sleep(300);

  // Trennen über die Seite.
  await page.getByRole('button', { name: /Trennen/ }).click();
  await sleep(500);
  s = await stand();
  check(s.connection === null, 'Trennen über die Seite');
  void passKey;
} finally {
  host?.close?.();
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(failed === 0 ? '\nAlles in Ordnung.' : `\n${failed} Prüfung(en) fehlgeschlagen.`);
process.exit(failed === 0 ? 0 : 1);
