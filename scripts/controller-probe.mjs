/**
 * Browser-Probe für die Controller-Bedienung (#533):
 * Startet eine gebaute Web-App mit gemocktem `navigator.getGamepads()` und prüft
 * Startseite, Optionen (#/ton) und Schach-Partie ohne Maus.
 * Seit HUD H2 (#1805) auch eine Welt: Klötzchenland mit Beutel (Y), Steuerkreuz und A im Fenster, LB/RB Reiter,
 * LT/RT Menge, Y Schnellverschieben, B schließt; B und LB/RB ohne Fenster verlassen die Welt nicht, Steuerkreuz runter
 * öffnet die Reaktionen.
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

const executable = process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {};
const browser = await chromium.launch(executable);
// Teil 6 öffnet eine 3D-Welt und braucht Software-WebGL wie der Welt-Rauchtest. Dafür ein eigener Browser:
// SwiftShader für alles macht auf CI-Läufern auch die Menüseiten so langsam, dass kurze Tastendrücke verloren gehen.
let worldBrowser = null;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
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
  const menuFocus = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-focus-zone="play-menu"], .kns-quick[aria-modal="true"]')));
  if (!menuFocus) {
    throw new Error('Start sollte das Menü öffnen und den Fokus hineinlegen');
  }
  await pressPad(1); // B schließt das Menü
  if (!(await page.evaluate(() => location.hash.startsWith('#/partie')))) {
    throw new Error('B im Menü darf die Partie nicht verlassen');
  }

  // 4b. Fenster (#619–#622): Die Anleitung öffnet mit Fokus im Fenster, B schließt sie, die Partie bleibt.
  // Erst warten, bis das Menü zu ist und seinen Fokus zurückgegeben hat; sonst landet A auf langsamen
  // CI-Läufern auf dem Menüknopf statt auf der Anleitung.
  await page.waitForFunction(() => !document.activeElement?.closest('[data-focus-zone="play-menu"], .kns-quick'), null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(300);
  await page.locator('button[aria-label="Anleitung anzeigen"]').first().focus();
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Anleitung anzeigen', null, { timeout: 3000 });
  await pressVirtualPad(page, 0, 250, 120);
  // Auf langsamen CI-Läufern braucht das Fenster mehr als 300 ms: bis zu 3 s auf den Fokus im Fenster warten.
  await page
    .waitForFunction(() => Boolean(document.activeElement?.closest('[aria-modal="true"]')), null, { timeout: 3000 })
    .catch(() => {});
  if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[aria-modal="true"]'))))) {
    const diag = await page.evaluate(() => ({
      modals: document.querySelectorAll('[aria-modal="true"]').length,
      active: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.slice(0, 60) ?? null,
      buttons: document.querySelectorAll('button[aria-label="Anleitung anzeigen"]').length,
      mode: document.documentElement.dataset.inputMode ?? null,
      hash: location.hash,
    }));
    throw new Error(`Das Fenster der Anleitung sollte den Fokus bekommen: ${JSON.stringify(diag)}`);
  }
  await pressPad(1);
  await page.waitForFunction(() => document.querySelectorAll('[aria-modal="true"]').length === 0, null, { timeout: 3000 }).catch(() => {});
  const afterModal = await page.evaluate(() => ({ open: document.querySelectorAll('[aria-modal="true"]').length, hash: location.hash }));
  if (afterModal.open !== 0 || !afterModal.hash.startsWith('#/partie')) {
    throw new Error(`B sollte die Anleitung schließen und in der Partie bleiben: ${JSON.stringify(afterModal)}`);
  }

  // 5. Es gibt nur noch die Konsole (#695): Ein früher gespeichertes „Klassisch“ wird entfernt und wirkt nicht mehr.
  const oldPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await oldPage.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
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

  // 6. Welt mit HUD (H2 #1805): Klötzchenland nur mit dem Controller.
  {
    worldBrowser = await chromium.launch({ ...executable, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await worldBrowser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
    page.on('pageerror', (err) => errors.push(err.message));
    await installVirtualPad(page);
    await page.goto(`${baseUrl}/#/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: { holz: 3, fachwerk: 5, erde: 2 } }));
    });
    await page.goto(`${baseUrl}/#/welt/kloetzchenland`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-world-stage] canvas', { timeout: 25000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 25000 });
    await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
    // Die 3D-Welt zeichnet auf langsamen CI-Läufern teils unter 10 Bildern je Sekunde; ein Druck von 90 ms
    // fällt dann zwischen zwei Abfragen. In der Welt die Tasten daher 250 ms halten.
    const pressWorld = (btnIndex) => pressVirtualPad(page, btnIndex, 250, 120);
    // Die Welt rendert auf dem CI-Läufer langsam: Ergebnisse bis zu 3 s abwarten statt sofort zu lesen.
    const until = async (read, ok, ms = 3000) => {
      const end = Date.now() + ms;
      let value = await read();
      while (!ok(value) && Date.now() < end) {
        await page.waitForTimeout(100);
        value = await read();
      }
      return value;
    };
    const inWorld = () => page.evaluate(() => location.hash.startsWith('#/welt/kloetzchenland'));
    const selectedSlot = () => page.evaluate(() => document.querySelector('.hud-root [data-hud-slot][aria-pressed="true"]')?.getAttribute('data-hud-slot'));
    const focusInfo = () => page.evaluate(() => ({ cell: document.activeElement?.getAttribute('data-hud-cell') ?? null, item: document.activeElement?.getAttribute('data-item') ?? null }));

    // B, LB/RB ohne Fenster: in der Welt bleiben; LB/RB wechseln den Platz der Leiste.
    await pressWorld(1);
    if (!(await inWorld())) throw new Error('Welt: B ohne Fenster hat die Welt verlassen');
    const slotBefore = await selectedSlot();
    await pressWorld(5); // RB
    const slotAfter = await until(selectedSlot, (v) => v !== slotBefore);
    if (!(await inWorld())) throw new Error('Welt: RB hat die Welt verlassen (Reiter der Konsole)');
    if (slotAfter === slotBefore) throw new Error(`Welt: RB sollte den Platz der Leiste wechseln (${slotBefore} → ${slotAfter})`);
    await pressWorld(4); // LB
    if ((await until(selectedSlot, (v) => v === slotBefore)) !== slotBefore) throw new Error('Welt: LB sollte zum vorigen Platz zurück');
    if (!(await page.locator('.hud-legend').isVisible())) throw new Error('Welt: Tastenleiste des HUD fehlt im Controller-Modus');
    // Einheitliche Belegung (#1964): X ist der Hecht, Abbauen liegt nur auf RT, LT ist die Kontexttaste „Benutzen“ (setzt, wenn nichts anliegt).
    const legendText = (await page.locator('.hud-legend').innerText()).replace(/\s+/g, ' ');
    if (!/X Hecht/.test(legendText) || !/RT Abbauen/.test(legendText) || !/LT Benutzen/.test(legendText) || /X Abbauen/.test(legendText)) throw new Error(`Welt: Tastenleiste sollte „X Hecht“, „RT Abbauen“ und „LT Benutzen“ zeigen (${legendText})`);
    // Select öffnet die Karte (Klötzchenland hatte vorher keine Kartentaste), B schließt sie.
    await pressWorld(8);
    await page.waitForSelector('[data-hud-map-window]', { timeout: 5000 });
    await pressWorld(1);
    if (await until(() => page.locator('[data-hud-map-window]').count(), (n) => n === 0)) throw new Error('Welt: B sollte die Karte schließen');
    if (!(await inWorld())) throw new Error('Welt: B in der Karte hat die Welt verlassen');

    // Y öffnet den Beutel, Fokus auf einem belegten Platz.
    await pressWorld(3);
    await page.waitForSelector('[data-hud-window]', { timeout: 5000 });
    await page.waitForTimeout(250);
    const first = await focusInfo();
    if (first.cell === null || !first.item) throw new Error(`Welt: Fokus sollte auf einem belegten Platz stehen (${JSON.stringify(first)})`);
    await pressWorld(15); // rechts
    const second = await until(focusInfo, (v) => v.cell !== null && v.cell !== first.cell);
    if (second.cell === null || second.cell === first.cell) throw new Error(`Welt: Steuerkreuz sollte den Fokus im Beutel bewegen (${JSON.stringify(first)} → ${JSON.stringify(second)})`);
    // RB/LB: Reiter
    const tab = () => page.evaluate(() => document.querySelector('[data-hud-window] [data-hud-tab][aria-selected="true"]')?.getAttribute('data-hud-tab'));
    const tab0 = await tab();
    await pressWorld(5);
    const tab1 = await until(tab, (v) => v !== tab0);
    if (tab1 === tab0) throw new Error(`Welt: RB sollte den Reiter wechseln (${tab0})`);
    await pressWorld(4);
    if ((await until(tab, (v) => v === tab0)) !== tab0) throw new Error('Welt: LB sollte zum vorigen Reiter zurück');
    if (!(await inWorld())) throw new Error('Welt: LB/RB im Beutel hat die Welt verlassen');
    // A nimmt auf, LT verringert die Menge, Y verschiebt schnell (wie in Minecraft zwischen Leiste und Beutel).
    await page.evaluate(() => document.querySelector('[data-hud-window] [data-item="fachwerk"]')?.focus());
    await pressWorld(0);
    await page.waitForSelector('.hud-held', { timeout: 3000 });
    const heldText = () => page.locator('.hud-held-text').innerText();
    if (!/5 Stück/.test(await heldText())) throw new Error(`Welt: A sollte den ganzen Stapel aufnehmen (${await heldText()})`);
    await pressWorld(6); // LT
    if (!/4 Stück/.test(await until(heldText, (v) => /4 Stück/.test(v)))) throw new Error(`Welt: LT sollte die Menge verringern (${await heldText()})`);
    await pressWorld(7); // RT
    if (!/5 Stück/.test(await until(heldText, (v) => /5 Stück/.test(v)))) throw new Error(`Welt: RT sollte die Menge erhöhen (${await heldText()})`);
    await pressWorld(3); // Y
    if (await until(() => page.locator('.hud-held').count(), (n) => n === 0)) throw new Error('Welt: Y sollte schnell verschieben und die Hand leeren');
    // Fachwerk lag nach der ersten Aufteilung in der Leiste (Plätze 0–8), Y räumt es in den Beutel.
    const fachwerk = () => page.evaluate(() => Number(document.querySelector('[data-hud-window] [data-item="fachwerk"]')?.getAttribute('data-hud-cell') ?? -1));
    if ((await until(fachwerk, (v) => v >= 9)) < 9) throw new Error(`Welt: Y sollte Fachwerk aus der Leiste in den Beutel legen (Platz ${await fachwerk()})`);
    // Ziele ab 44 px und Namen im Fenster
    const windowProblems = await page.evaluate(() =>
      [...document.querySelectorAll('[data-hud-window] button, [data-hud-window] input')]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width < 43.5 || r.height < 43.5 || !(el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim();
        })
        .map((el) => `${el.className} ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`),
    );
    if (windowProblems.length) throw new Error(`Welt: Ziele unter 44 px oder ohne Namen im Beutel: ${windowProblems.join('; ')}`);
    // B schließt, die Welt bleibt.
    await pressWorld(1);
    if (await until(() => page.locator('[data-hud-window]').count(), (n) => n === 0)) throw new Error('Welt: B sollte den Beutel schließen');
    if (!(await inWorld())) throw new Error('Welt: B im Beutel hat die Welt verlassen');
    // Steuerkreuz runter: Reaktionen (Radialmenü), Fokus auf dem ersten Eintrag, B schließt.
    await pressWorld(13);
    await page.waitForSelector('[data-hud-radial]', { timeout: 3000 });
    await page.waitForTimeout(250);
    if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-hud-radial]'))))) throw new Error('Welt: Fokus sollte im Radialmenü stehen');
    await pressWorld(1);
    if (await until(() => page.locator('[data-hud-radial]').count(), (n) => n === 0)) throw new Error('Welt: B sollte das Radialmenü schließen');
    if (!(await inWorld())) throw new Error('Welt: B im Radialmenü hat die Welt verlassen');
    // Start öffnet das Weltmenü (G1 #1966) mit dem Fokus darin, B schließt es, die Welt bleibt.
    await pressWorld(9);
    await page.waitForSelector('[data-hud-menu-section]', { timeout: 3000 });
    await page.waitForTimeout(250);
    if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))))) throw new Error('Welt: Fokus sollte im Weltmenü stehen');
    // Seite „Tasten“ im Weltmenü (#1964): die Controller-Belegung aus der HudSpec, zeilenweise mit dem Steuerkreuz erreichbar.
    const padRows = await page.evaluate(() => [...document.querySelectorAll('[data-hud-padkeys] [data-hud-padkey]')].map((el) => el.getAttribute('aria-label')));
    if (!padRows.some((t) => /^LT: Benutzen/.test(t ?? '')) || !padRows.some((t) => /^Select: Karte/.test(t ?? '')) || !padRows.some((t) => /^A: Springen/.test(t ?? ''))) throw new Error(`Welt: Seite „Tasten“ fehlt oder ist unvollständig (${JSON.stringify(padRows)})`);
    await pressWorld(1);
    if (await until(() => page.locator('[data-hud-menu-section]').count(), (n) => n === 0)) throw new Error('Welt: B sollte das Weltmenü schließen');
    if (!(await inWorld())) throw new Error('Welt: B im Weltmenü hat die Welt verlassen');

    // 7. Brezelbach 3D mit Befehlskarte (H4 #1807): LB/RB wählen Bauwerke über die Seiten, B bleibt in der Welt.
    await page.goto(`${baseUrl}/#/welt/brezelbach-3d`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-world-stage] canvas', { timeout: 25000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 25000 });
    await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
    const inBrezel = () => page.evaluate(() => location.hash.startsWith('#/welt/brezelbach-3d'));
    const chosen = () => page.evaluate(() => document.querySelector('[data-hud-card] .hud-command-button[aria-pressed="true"]')?.closest('[data-hud-command]')?.getAttribute('data-hud-command') ?? null);
    const cardPage = () => page.evaluate(() => document.querySelector('[data-hud-card-page]')?.getAttribute('data-hud-card-page') ?? null);
    await pressWorld(1);
    if (!(await inBrezel())) throw new Error('Mutschelbach: B ohne Fenster hat die Welt verlassen');
    const cmd0 = await chosen();
    if (!cmd0) throw new Error('Mutschelbach: Kein Befehl der Karte gewählt');
    await pressWorld(5); // RB
    const cmd1 = await until(chosen, (v) => Boolean(v) && v !== cmd0);
    if (!(await inBrezel())) throw new Error('Mutschelbach: RB hat die Welt verlassen (Reiter der Konsole)');
    if (!cmd1 || cmd1 === cmd0) throw new Error(`Mutschelbach: RB sollte das nächste Bauwerk wählen (${cmd0} → ${cmd1})`);
    // Ans Ende der ersten Seite und darüber hinaus: die Seite blättert mit.
    const page0 = await cardPage();
    for (let i = 0; i < 6 && (await until(cardPage, (v) => v !== page0, 600)) === page0; i += 1) await pressWorld(5);
    await until(cardPage, (v) => v !== page0);
    if ((await cardPage()) === page0) throw new Error('Mutschelbach: RB sollte am Seitenende weiterblättern');
    await pressWorld(4); // LB
    if ((await until(cardPage, (v) => v === page0)) !== page0) throw new Error('Mutschelbach: LB sollte zur vorigen Seite zurück');
    const auswahl = (await page.locator('.hud-root').innerText()).replace(/\s+/g, ' ');
    if (!/Bauen: /.test(auswahl)) throw new Error(`Mutschelbach: Das Ereignisband sollte das gewählte Bauwerk nennen (${auswahl.slice(0, 200)})`);

    // 8. Sammelfieber mit Strategie-HUD (H5 #1808): LB ins Befehlen, Steuerkreuz hoch wählt alle Helfer, B schickt sie zum Korb
    // (und bleibt in der Welt), Steuerkreuz rechts wählt der Reihe nach, LB zurück ins Laufen.
    await page.goto(`${baseUrl}/#/welt/sammelfieber`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-world-stage] canvas', { timeout: 25000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5 && (window.__sammelHelpers ?? []).length > 0, null, { timeout: 25000 });
    await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
    const inSammel = () => page.evaluate(() => location.hash.startsWith('#/welt/sammelfieber'));
    const hasCard = () => page.locator('[data-hud-deck]').count();
    const selected = () => page.evaluate(() => Number(document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection') ?? -1));
    const feedText = () => page.evaluate(() => document.querySelector('.hud-feed')?.textContent ?? '');
    await pressWorld(4); // LB
    if ((await until(hasCard, (n) => n > 0)) === 0) throw new Error('Sammelfieber: LB sollte ins Befehlen wechseln (Befehlskarte fehlt)');
    await pressWorld(12); // Steuerkreuz hoch
    if ((await until(selected, (n) => n >= 1)) < 1) throw new Error('Sammelfieber: Steuerkreuz hoch sollte alle Helfer wählen');
    await pressWorld(1); // B
    // Am Auftrag der Helfer prüfen (2 = zum Korb), nicht nur am Ereignisband: Dort verdrängt auf langsamen Läufern
    // die Warnung zu vieler Zeichenaufrufe die Meldung.
    const sentToKorb = () => page.evaluate(() => /zum Korb/.test(document.querySelector('.hud-feed')?.textContent ?? '') || (window.__sammelHelpers ?? []).some((h) => h.order === 2));
    if (!(await until(sentToKorb, Boolean))) throw new Error(`Sammelfieber: B sollte die Helfer zum Korb schicken (${(await feedText()).slice(0, 160)}; ${JSON.stringify(await page.evaluate(() => (window.__sammelHelpers ?? []).map((h) => h.order)))})`);
    if (!(await inSammel())) throw new Error('Sammelfieber: B im Befehlen hat die Welt verlassen');
    const camera = await page.evaluate(() => window.__worldContext?.camera);
    if (camera !== 'topdown') throw new Error(`Sammelfieber: B im Befehlen sollte die Kamera nicht wechseln (${camera})`);
    await pressWorld(12); // alle abwählen
    if ((await until(selected, (n) => n === 0)) !== 0) throw new Error('Sammelfieber: Steuerkreuz hoch sollte die Auswahl wieder aufheben');
    await pressWorld(15); // Steuerkreuz rechts: ohne Gruppen der Reihe nach
    if ((await until(selected, (n) => n === 1)) !== 1) throw new Error('Sammelfieber: Steuerkreuz rechts sollte einen Helfer wählen');
    await pressWorld(4); // LB
    if ((await until(hasCard, (n) => n === 0)) !== 0) throw new Error('Sammelfieber: LB sollte zurück ins Laufen wechseln');
    if (!(await inSammel())) throw new Error('Sammelfieber: LB hat die Welt verlassen (Reiter der Konsole)');
  }

  if (errors.length > 0) {
    throw new Error(`Browser-Fehler: ${errors.join('; ')}`);
  }
  console.log('✓ Controller-Browser-Probe erfolgreich (Optionen, Schieberegler, Bibliothek, Schach-Karussell, Tic-Tac-Toe mit Steuerkreuz, Fenster, nur noch Konsole, Welt mit HUD, Befehlskarte, Strategie in Sammelfieber).');
} finally {
  await worldBrowser?.close();
  await browser.close();
  server.close();
}
