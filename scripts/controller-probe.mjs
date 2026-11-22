/**
 * Browser-Probe für die Controller-Bedienung (#533):
 * Startet eine gebaute Web-App mit gemocktem `navigator.getGamepads()` und prüft
 * Startseite, Optionen (#/ton) und Schach-Partie ohne Maus.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { installVirtualPad, pressPad as pressVirtualPad } from './lib/virtual-pad.mjs';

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
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const filePath = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // Virtuelles Gamepad injizieren
  await installVirtualPad(page);
  const pressPad = (btnIndex) => pressVirtualPad(page, btnIndex);

  // 1. Optionen, Bereich Controller (#/ton?bereich=input): Controller erkannt & Modus umschalten
  await page.goto(`${baseUrl}/#/ton?bereich=input`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await pressPad(13); // D-Pad Down
  const modeAttr = await page.evaluate(() => document.documentElement.dataset.inputMode);
  if (modeAttr !== 'gamepad') {
    throw new Error(`Erwartet data-input-mode="gamepad", erhalten: ${modeAttr}`);
  }
  const promptVisible = await page.locator('.bub-prompt-bar').isVisible();
  if (!promptVisible) {
    throw new Error('ButtonPrompt-Leiste sollte im Gamepad-Modus sichtbar sein');
  }

  // Tastenhinweise dauerhaft über ✕-Knopf ausblenden
  await page.locator('.bub-prompt-close').click();
  const hiddenAfterClose = !(await page.locator('.bub-prompt-bar').isVisible());
  if (!hiddenAfterClose) {
    throw new Error('ButtonPrompt-Leiste sollte nach Klick auf ✕ ausgeblendet sein');
  }
  const rawStorage = await page.evaluate(() => localStorage.getItem('brett-und-blatt:eingabe'));
  const savedPrompts = await page.evaluate(() => JSON.parse(localStorage.getItem('brett-und-blatt:eingabe') || '{}').prompts);
  if (savedPrompts !== false) {
    throw new Error(`Erwartet prompts: false in localStorage, erhalten: ${savedPrompts}, raw: ${rawStorage}`);
  }

  // Schieberegler der Stick-Totzone mit Links/Rechts verstellen (#613)
  const deadzone = page.locator('input[type="range"][min="15"][max="45"]');
  await deadzone.focus();
  const dzBefore = Number(await deadzone.inputValue());
  await pressPad(15); // D-Pad Right
  const dzAfter = Number(await deadzone.inputValue());
  if (!(dzAfter > dzBefore)) {
    throw new Error(`Totzone sollte mit Rechts steigen: vorher ${dzBefore}, nachher ${dzAfter}`);
  }
  await pressPad(14); // D-Pad Left
  const dzBack = Number(await deadzone.inputValue());
  if (dzBack !== dzBefore) {
    throw new Error(`Totzone sollte mit Links zurückgehen: vorher ${dzBefore}, jetzt ${dzBack}`);
  }

  // 2. Bibliothek (#/einzelspieler): Mit dem Steuerkreuz erreicht man die Spielkacheln.
  await page.goto(`${baseUrl}/#/einzelspieler`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await page.waitForSelector('.kns-tile');
  let onTile = false;
  for (let step = 0; step < 6 && !onTile; step++) {
    await pressPad(13); // runter
    onTile = await page.evaluate(() => Boolean(document.activeElement?.closest('.kns-tile')));
  }
  if (!onTile) {
    throw new Error(`Mit „runter“ sollte der Fokus eine Spielkachel erreichen, liegt aber auf ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}`);
  }

  // 3. Schach-Partie: Erlaubte-Züge-Karussell + Zug ausführen
  await page.evaluate(() => {
    localStorage.setItem('brett-und-blatt:eingabe', JSON.stringify({ mode: 'legalMoves', deadzone: 0.25, scanIntervalMs: 1200, haptics: false, hotSeatMode: 'pass' }));
    window.dispatchEvent(new Event('storage'));
  });
  await page.goto(`${baseUrl}/#/neu/chess?autostart=1`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await page.locator('.bub-carousel-bar').waitFor({ timeout: 8000 });
  await pressPad(15); // D-Pad Right -> nächster Zug
  await pressPad(0);  // A -> Zug ausführen

  // 4. Tic-Tac-Toe im Bedienmodus Standard (#618): Fokus im Brett, A zieht, B und das Menü verlassen die Partie nicht.
  await page.evaluate(() => {
    localStorage.setItem('brett-und-blatt:eingabe', JSON.stringify({ mode: 'standard', deadzone: 0.25, scanIntervalMs: 1200, haptics: false, prompts: true, hotSeatMode: 'pass' }));
    localStorage.removeItem('brett-und-blatt:einstellungen:tic-tac-toe');
  });
  await page.goto(`${baseUrl}/#/neu/tic-tac-toe?autostart=1`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await page.locator('main.bub-table').waitFor({ timeout: 8000 });
  await page.locator('.bub-turn-frame').first().waitFor({ timeout: 8000 });
  await pressPad(13); // runter
  const inBoard = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-focus-zone="play-board"]')));
  if (!inBoard) {
    throw new Error(`Nach dem ersten Druck sollte der Fokus im Brett liegen, liegt aber auf ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}`);
  }
  await pressPad(0); // A
  await page.waitForFunction(() => document.querySelector('main.bub-table')?.getAttribute('data-human-moves') === '1', null, { timeout: 4000 });
  await pressPad(1); // B
  if (!(await page.evaluate(() => location.hash.startsWith('#/partie')))) {
    throw new Error('B darf die Partie nicht verlassen');
  }
  await pressPad(9); // Start: Menü
  await page.waitForTimeout(150);
  const menuFocus = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-focus-zone="play-menu"]')));
  if (!menuFocus) {
    throw new Error('Start sollte das Menü öffnen und den Fokus hineinlegen');
  }
  await pressPad(1); // B schließt das Menü
  if (!(await page.evaluate(() => location.hash.startsWith('#/partie')))) {
    throw new Error('B im Menü darf die Partie nicht verlassen');
  }

  // 4b. Fenster (#619–#622): Die Anleitung öffnet mit Fokus im Fenster, B schließt sie, die Partie bleibt.
  await page.locator('button[aria-label="Anleitung anzeigen"]').first().focus();
  await pressPad(0);
  await page.waitForTimeout(300);
  if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[aria-modal="true"]'))))) {
    throw new Error('Das Fenster der Anleitung sollte den Fokus bekommen');
  }
  await pressPad(1);
  await page.waitForTimeout(300);
  const afterModal = await page.evaluate(() => ({ open: document.querySelectorAll('[aria-modal="true"]').length, hash: location.hash }));
  if (afterModal.open !== 0 || !afterModal.hash.startsWith('#/partie')) {
    throw new Error(`B sollte die Anleitung schließen und in der Partie bleiben: ${JSON.stringify(afterModal)}`);
  }

  // 5. Es gibt nur noch die Konsole (#695): Ein früher gespeichertes „Klassisch“ wird entfernt und wirkt nicht mehr.
  const oldPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  oldPage.on('pageerror', (err) => errors.push(err.message));
  await oldPage.addInitScript(() => {
    if (!sessionStorage.getItem('probe-alt')) {
      sessionStorage.setItem('probe-alt', '1');
      localStorage.setItem('brett-und-blatt:oberflaeche', 'klassisch');
    }
  });
  await oldPage.goto(`${baseUrl}/?modus=klassisch#/`, { waitUntil: 'networkidle' });
  const old = await oldPage.evaluate(() => ({ shell: document.documentElement.dataset.shell ?? null, frame: Boolean(document.querySelector('.kns-frame')), stored: localStorage.getItem('brett-und-blatt:oberflaeche') }));
  if (old.shell !== 'console' || !old.frame || old.stored !== null) throw new Error(`Die Konsole sollte immer gelten und „Klassisch“ vergessen sein: ${JSON.stringify(old)}`);
  await oldPage.close();

  if (errors.length > 0) {
    throw new Error(`Browser-Fehler: ${errors.join('; ')}`);
  }
  console.log('✓ Controller-Browser-Probe erfolgreich (Optionen, Schieberegler, Bibliothek, Schach-Karussell, Tic-Tac-Toe mit Steuerkreuz, Fenster, nur noch Konsole).');
} finally {
  await browser.close();
  server.close();
}
