// Browser-Rauchtest: öffnet jedes fertige Spiel der gebauten Web-App nacheinander in
// derselben Seite (wie jemand, der mehrere Spiele ausprobiert) und prüft, dass es startet.
//
//   corepack pnpm build
//   corepack pnpm exec playwright install chromium   # einmal je Rechner
//   node scripts/rauchtest.mjs                        # optional: Spiel-ids als Argumente
//
// Geprüft wird je Spiel (Handy-Hochformat 390 × 844):
// - keine unbehandelten Fehler und keine Fehler in der Konsole (fehlende Klangdateien und der
//   optionale Abruf des Bibel-Quiz-Katalogs vom Spieleserver ausgenommen),
// - die Partie startet (Seite #/partie, Spielfeld mit sichtbarem Inhalt),
// - die Seite rollt nicht und das Spielfeld verdeckt die Knöpfe darunter nicht (zu viel Inhalt rollt im Spielfeld),
// - auf Wunsch Bilder für den Vergleich der Aussehen: RAUCHTEST_LOOK=plain, RAUCHTEST_FARBE=dark, RAUCHTEST_BILDER=<Ordner>
// - nach dem Start eines anderen Spiels bleibt das Spielfeld so groß wie beim frischen Laden
//   (fängt CSS-Kollisionen zwischen Spielen).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const port = 4317;
const base = `http://localhost:${port}/`;
const viewport = { width: 390, height: 844 };

const gamesDir = new URL('packages/games/', root);
const all = readdirSync(gamesDir)
  .filter((id) => {
    try {
      return !/\bdraft:\s*true\b/.test(readFileSync(new URL(`${id}/src/meta.ts`, gamesDir), 'utf8'));
    } catch {
      return false;
    }
  })
  .sort()
  // Stellvertretend eine abgeleitete Fassung „Mit Fragen“ (#2216, ohne eigenes Paket).
  .concat('quiz-tic-tac-toe');
const ids = process.argv.slice(2).length > 0 ? process.argv.slice(2) : all;

const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], {
  cwd: new URL('apps/web/', root),
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      // Server startet noch
    }
    await sleep(200);
  }
  throw new Error('Vorschau-Server startet nicht – vorher `corepack pnpm build` ausführen.');
}

/** Startet ein Spiel mit Voreinstellungen und misst das Spielfeld. */
// Spiele mit Vorphasen: Erst danach zeigt sich die eigentliche Spielfläche. (Das Drachenspiel
// stürzte beim Übergang in die Partie ab, ohne dass der reine Start es bemerkte.)
const firstSteps = {
  drachenspiel: async (page) => {
    await page.locator('.ds-deck-choice').first().click();
    await page.getByRole('button', { name: 'Alle Karten behalten' }).click({ timeout: 10_000 });
    await page.locator('.ds-arena').waitFor({ timeout: 10_000 });
    await page.waitForTimeout(500);
  },
  'four-in-a-row': async (page) => {
    const active = page.locator('.c4-board button:not([disabled])');
    if ((await active.count()) > 0) {
      await active.first().click();
      await page.waitForTimeout(600);
      await active.nth(3).click();
      await page.waitForTimeout(600);
    }
  },
};

async function startGame(page, id, query = '') {
  // Gleicher Start-Zufall beim frischen Laden und nach den anderen Spielen: Sonst vergleicht die CSS-Prüfung zwei
  // verschiedene Partien (Teamstaffel: eine Flaggenfrage mit Bild ist 672 px hoch, eine kurze Textfrage nur 464 px).
  await page.evaluate(() => window.__reseed?.());
  await page.goto(`${base}#/neu/${id}?autostart=1${query}`);
  await page.waitForURL(/#\/partie/, { timeout: 10_000 });
  await page.waitForTimeout(1_200);
  // Tempospiele zählen 3-2-1 an (#2313): Erst danach ist das Spielfeld bedienbar.
  await page.locator('.bub-start-count[data-counting]').waitFor({ state: 'detached', timeout: 10_000 });
  return page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body;
    // Das größte sichtbare Element mit Inhalt unterhalb der Kopfzeile gilt als Spielfeld.
    let board = { width: 0, height: 0 };
    for (const el of main.querySelectorAll('div, section, svg')) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height > board.width * board.height && r.height < window.innerHeight * 3 && el.querySelector('button, svg, img, [role]')) {
        board = { width: Math.round(r.width), height: Math.round(r.height) };
      }
    }
    const interactive = main.querySelectorAll('button:not([disabled]), [role="button"], svg').length;
    // Wie weit quillt Inhalt in einem Bereich mit eigenem Rollbalken über? (Zerfallenes Raster)
    let overflow = 0;
    for (const el of main.querySelectorAll('*')) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY)) overflow = Math.max(overflow, el.scrollHeight - el.clientHeight);
    }
    // Die Knöpfe unter dem Spielfeld müssen ganz sichtbar und frei antippbar sein.
    let footerBlocked = 0;
    for (const button of document.querySelectorAll('footer button')) {
      const r = button.getBoundingClientRect();
      // Im eingeklappten Menü ☰ (`GameUi.fullBleed`, `seatsOnBoard`) sind die Knöpfe versteckt, nicht verdeckt.
      if (r.width === 0 && r.height === 0 && button.closest('.hidden')) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (r.bottom > window.innerHeight + 1 || (hit && !button.contains(hit))) footerBlocked++;
    }
    return { pageHeight: document.documentElement.scrollHeight, board, interactive, overflow, footerBlocked };
  });
}

await waitForServer();
const shots = process.env.RAUCHTEST_BILDER;
if (shots) mkdirSync(shots, { recursive: true });
const contextOptions = { viewport, colorScheme: process.env.RAUCHTEST_FARBE === 'dark' ? 'dark' : 'light' };
const newPage = async () => {
  const page = await browser.newPage(contextOptions);
  await page.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  // Jede Verletzung der Content-Security-Policy (#322) mitschreiben; sie gilt als Fehler.
  await page.addInitScript(() => {
    // Fester Zufall (mulberry32), zurücksetzbar je Spielstart; `randomSeed` der Engine liest `crypto.getRandomValues`.
    let state = 0;
    const next = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
    window.__reseed = () => {
      state = 1;
    };
    window.__reseed();
    Math.random = () => next() / 4294967296;
    crypto.getRandomValues = (array) => {
      const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
      for (let i = 0; i < bytes.length; i++) bytes[i] = next() & 255;
      return array;
    };
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    // Der einmalige Hinweis „Neue Oberfläche“ (#639) liegt sonst über dem unteren Rand.
  });
  if (process.env.RAUCHTEST_LOOK) await page.addInitScript((look) => localStorage.setItem('brett-und-blatt:aussehen', look), process.env.RAUCHTEST_LOOK);
  return page;
};
// Ein vorhandenes Chromium (z. B. /usr/bin/chromium) statt des von Playwright geladenen nutzen.
const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});
const problems = [];
try {
  if (shots) {
    const home = await newPage();
    await home.goto(base);
    await home.waitForTimeout(800);
    await home.screenshot({ path: `${shots}/_startseite.png` });
    await home.screenshot({ path: `${shots}/_startseite-ganz.png`, fullPage: true });
    await home.close();
  }

  // Erst jedes Spiel frisch laden und messen …
  const fresh = new Map();
  for (const id of ids) {
    const page = await newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      // Die Kataloge von Bibel-Quiz, Wortspielen und Klassenspielen sind optional: Die App nimmt die mitgelieferte Datei,
      // wenn der Spieleserver aus dieser Herkunft nicht erlaubt oder (noch) nicht erreichbar ist.
      // Der Browser meldet diesen fehlgeschlagenen Abruf als Konsolenfehler – das Spiel startet trotzdem.
      // Ebenso die Liste offener Runden auf der Spielseite (#692): Der Spieleserver lehnt die Herkunft des Rauchtests ab.
      if (m.type() === 'error' && !/Failed to load resource|klaenge|\.mp3|bibelquiz\/fragen|kompendium\/(fragen|star-trek|star-wars)|wortspiele\/|klassenspiele\/|WebSocket connection to '[^']*\/rooms\/open'/i.test(m.text())) errors.push(m.text());
    });
    try {
      // `ansicht=2d`: Turmbau führt sonst gleich an den Stausee.
      await page.goto(`${base}#/neu/${id}?ansicht=2d`);
      await page.locator('h1').waitFor({ timeout: 10_000 });
      const setupOverflow = await page.evaluate(() => Math.round(document.documentElement.scrollWidth - window.innerWidth));
      if (setupOverflow > 1) problems.push(`${id}: Einrichtung ragt ${setupOverflow} px über den rechten Rand`);

      const m = await startGame(page, id);
      fresh.set(id, m);
      await firstSteps[id]?.(page);
      if (shots) await page.screenshot({ path: `${shots}/${id}.png` });
      // Drachenspiel (#391): „Zug beenden“ muss ganz im Spielfeld liegen und darf nicht am Rand abgeschnitten sein.
      if (id === 'drachenspiel') {
        const cut = await page.evaluate(() => {
          const button = document.querySelector('.ds-btn-endturn');
          const arena = document.querySelector('.ds-arena');
          if (!button || !arena) return null;
          const b = button.getBoundingClientRect();
          const a = arena.getBoundingClientRect();
          return Math.round(Math.max(b.right - a.right, a.left - b.left, b.right - window.innerWidth, 0));
        });
        if (cut === null) problems.push(`${id}: Knopf „Zug beenden“ nicht gefunden`);
        else if (cut > 1) problems.push(`${id}: Knopf „Zug beenden“ ragt ${cut} px über den Rand`);
      }
      if (errors.length) problems.push(`${id}: Fehler beim Start – ${errors.slice(0, 2).join(' | ')}`);
      const violations = await page.evaluate(() => window.__csp ?? []);
      if (violations.length) problems.push(`${id}: CSP-Verletzung – ${violations.slice(0, 2).join(' | ')}`);
      if (m.interactive === 0) problems.push(`${id}: Spielfeld ohne Bedienelemente`);
      // Platzzeichen im Wappen-Abzeichen müssen sichtbar sein (#605: Prozent-Padding ließ 2 px übrig).
      const tinyBadge = await page.evaluate(() => [...document.querySelectorAll('.bub-portrait-badge > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 10; }).length);
      if (tinyBadge > 0) problems.push(`${id}: ${tinyBadge} Platzzeichen im Abzeichen kleiner als 10 px`);
      if (m.pageHeight > viewport.height + 2) problems.push(`${id}: Seite ist ${m.pageHeight} px hoch und rollt (Bildschirm ${viewport.height} px)`);
      if (m.footerBlocked > 0) problems.push(`${id}: ${m.footerBlocked} Knöpfe unter dem Spielfeld verdeckt oder außerhalb des Bildschirms`);
      // Hochformat (#485): nur die schmale Leiste mit ☰ über dem Spielfeld; Spielerliste und Knöpfe liegen in der Schublade.
      const menu = page.locator('[data-bub-menu]');
      if (!(await menu.isVisible())) problems.push(`${id}: Leiste mit ☰ fehlt im Hochformat`);
      else {
        const closedState = await page.evaluate(() => {
          const bar = document.querySelector('[data-bub-menu]').parentElement.getBoundingClientRect();
          const main = document.querySelector('main').getBoundingClientRect();
          const players = document.querySelector('#bub-players');
          return { barHeight: Math.round(bar.height), share: main.height / window.innerHeight, playersShown: Boolean(players && players.getBoundingClientRect().height > 0) };
        });
        if (closedState.barHeight > 48) problems.push(`${id}: Leiste ist ${closedState.barHeight} px hoch (höchstens 48)`);
        if (closedState.share < 0.88) problems.push(`${id}: Spielfeld nur ${Math.round(closedState.share * 100)} % des Bildschirms (mindestens 88 %)`);
        if (closedState.playersShown) problems.push(`${id}: Spielerliste ist ohne ☰ sichtbar`);
        // Schublade öffnen: Spielerliste und alle Knöpfe sichtbar und antippbar, die Seite rollt nicht; zweiter Klick schließt.
        await menu.click();
        const opened = await page.evaluate(() => {
          const drawerButtons = [...document.querySelectorAll('header button, footer button')].filter((b) => !b.closest('[data-bub-menu]'));
          const blocked = drawerButtons.filter((b) => {
            const r = b.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return false;
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !hit || !b.contains(hit) || r.bottom > window.innerHeight + 1;
          }).length;
          return {
            players: document.querySelector('#bub-players')?.getBoundingClientRect().height ?? 0,
            blocked,
            pageHeight: document.documentElement.scrollHeight,
          };
        });
        if (opened.players === 0) problems.push(`${id}: Spielerliste klappt mit ☰ nicht auf`);
        if (opened.blocked > 0) problems.push(`${id}: ${opened.blocked} Knöpfe in der Schublade verdeckt oder nicht antippbar`);
        if (opened.pageHeight > viewport.height + 2) problems.push(`${id}: geöffnete Schublade verlängert die Seite (${opened.pageHeight} px)`);
        await menu.click();
        if ((await page.locator('#bub-players').boundingBox()) !== null) problems.push(`${id}: Schublade schließt mit zweitem Klick auf ☰ nicht`);
      }
      await page.keyboard.press('Escape');
    } catch (e) {
      // Diagnose für die CI: Was steht statt der Seite da, und was ist schiefgelaufen?
      const seen = await page.evaluate(() => `${location.hash} · ${document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)}`).catch(() => '?');
      problems.push(`${id}: startet nicht – ${e.message.split('\n')[0]} [${seen}] [Fehler: ${errors.slice(0, 3).join(' | ').slice(0, 300)}]`);
    }
    await page.close();
  }

  // … dann alle nacheinander in derselben Seite: Die CSS früherer Spiele bleibt aktiv.
  const page = await newPage();
  for (const id of ids) {
    if (!fresh.has(id)) continue;
    try {
      const m = await startGame(page, id);
      const before = fresh.get(id).board;
      const shrunk = m.board.width < before.width * 0.7 || m.board.height < before.height * 0.7;
      const grown = m.pageHeight > Math.max(fresh.get(id).pageHeight * 1.5, viewport.height * 1.5);
      const spilled = m.overflow > fresh.get(id).overflow + 300;
      if (shrunk || grown || spilled) {
        problems.push(
          `${id}: sieht nach anderen Spielen anders aus (Spielfeld ${before.width}×${before.height} → ${m.board.width}×${m.board.height}, ` +
            `Seite ${m.pageHeight} px, Überlauf ${fresh.get(id).overflow} → ${m.overflow} px) – CSS-Kollision?`,
        );
      }
    } catch (e) {
      problems.push(`${id}: startet nach anderen Spielen nicht – ${e.message.split('\n')[0]}`);
    }
  }

  // Spieler rund um den Tisch: bei höchster Platzzahl auf Tablet und Desktop, auf dem Handy die Leiste.
  const ringGames = { 'mau-mau': 5, skat: 4, schafkopf: 4, doppelkopf: 5, binokel: 4, elevens: 6, president: 8, 'black-peter': 6, uno: 8, quartett: 6, dominoes: 4, maexle: 8, 'market-stalls': 8 };
  // Skat und Mäxle setzen ohne Bot-Wahl zufällige Märchenfiguren und zeigen dann den ruhigen Tisch statt des Sitzrings;
  // für die Sitzring-Prüfung daher ausdrücklich den Standard-Bot wählen.
  const ringBots = { skat: 'skat', maexle: 'maexle' };
  for (const [id, count] of Object.entries(ringGames)) {
    if (!ids.includes(id)) continue;
    // Große Bildschirme (#494): Sitzschilder in den Stufen medium/large, auch mit der kleinsten Platzzahl (3).
    const sizes = [[1024, 768], [1280, 800], [768, 1024], [390, 844], [1440, 900], [1920, 1080]];
    for (const [width, height, seatCount = count] of [...sizes, ...sizes.slice(4).map(([w, h]) => [w, h, 3])]) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
      const ringPage = await context.newPage();
      await ringPage.goto(base);
      await ringPage.evaluate(
        ([game, seats]) => localStorage.setItem(`brett-und-blatt:einstellungen:${game}`, JSON.stringify({ seats, options: {} })),
        [id, Array.from({ length: seatCount }, (_, i) => (i === 0 ? { kind: 'human', name: 'Du' } : { kind: 'bot', name: '', level: 'medium', ...(ringBots[id] ? { botId: ringBots[id] } : {}) }))],
      );
      const m = await startGame(ringPage, id);
      const ring = await ringPage.evaluate(() => {
        const main = document.querySelector('main').getBoundingClientRect();
        const pile = document.querySelector('.mau-pile')?.getBoundingClientRect();
        const clipped = [...document.querySelectorAll('header button, footer button')].filter((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
        }).length;
        const center = document.querySelector('.bub-seat-ring-center')?.getBoundingClientRect();
        const seats = [...document.querySelectorAll('.bub-seat-ring-seat')].map((el) => el.getBoundingClientRect());
        const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        return {
          mainWidth: main.width,
          pileWidth: pile?.width ?? null,
          clipped,
          shown: Boolean(center),
          collisions: seats.filter((a, i) => seats.slice(i + 1).some((b) => overlap(a, b)) || (center && overlap(a, center))).length,
          outside: seats.filter((a) => a.left < main.left - 1 || a.right > main.right + 1 || a.top < main.top - 1 || a.bottom > main.bottom + 1).length,
        };
      });
      const where = `${id} zu ${seatCount} bei ${width}×${height}`;
      if (ring.shown !== width >= 768) problems.push(`${where}: Tisch ${ring.shown ? 'erscheint auf dem Handy' : 'fehlt'}`);
      if (ring.shown && ring.mainWidth < width - 2) problems.push(`${where}: Seitenleiste nimmt noch Platz (${ring.mainWidth} px)`);
      if (ring.shown && width >= 1024 && ring.pileWidth !== null && ring.pileWidth < 100) problems.push(`${where}: Stapel zu klein (${ring.pileWidth} px)`);
      if (ring.clipped > 0) problems.push(`${where}: ${ring.clipped} Knöpfe ragen aus dem Bildschirm`);
      if (ring.collisions > 0) problems.push(`${where}: ${ring.collisions} Plätze überlappen`);
      if (ring.outside > 0) problems.push(`${where}: ${ring.outside} Plätze ragen aus dem Spielfeld`);
      if (m.pageHeight > height + 2) problems.push(`${where}: Seite rollt (${m.pageHeight} px)`);
      if (m.footerBlocked > 0) problems.push(`${where}: Knöpfe verdeckt`);
      await context.close();
    }
  }
  // Poker setzt bis zu zehn Spieler mit dem gemeinsamen Tisch (SeatRing): kein Überlappen, nichts außerhalb.
  if (ids.includes('poker')) {
    for (const [width, height, count] of [[1280, 800, 10], [768, 1024, 10], [1024, 768, 6], [1280, 800, 2]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
      const pokerPage = await context.newPage();
      await pokerPage.goto(base);
      await pokerPage.evaluate(
        ([seats]) => localStorage.setItem('brett-und-blatt:einstellungen:poker', JSON.stringify({ seats, options: {} })),
        [Array.from({ length: count }, (_, i) => (i === 0 ? { kind: 'human', name: 'Du' } : { kind: 'bot', name: '', level: 'medium' }))],
      );
      const m = await startGame(pokerPage, 'poker');
      const ring = await pokerPage.evaluate(() => {
        const stage = document.querySelector('.bub-seat-ring-stage')?.getBoundingClientRect();
        const center = document.querySelector('.bub-seat-ring-center')?.getBoundingClientRect();
        const seats = [...document.querySelectorAll('.bub-seat-ring-seat')].map((el) => el.firstElementChild.getBoundingClientRect());
        const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        return {
          shown: Boolean(center) || Boolean(document.querySelector('.poker-quiet, .poker-arena')), // ruhiger Tisch (Märchenstammtisch) hat keinen Sitzring
          collisions: seats.filter((a, i) => seats.slice(i + 1).some((b) => overlap(a, b)) || (center && overlap(a, center))).length,
          outside: stage ? seats.filter((a) => a.left < 0 || a.right > innerWidth || a.top < 0).length : 0,
        };
      });
      const where = `poker zu ${count} bei ${width}×${height}`;
      if (!ring.shown) problems.push(`${where}: Tisch fehlt`);
      if (ring.collisions > 0) problems.push(`${where}: ${ring.collisions} Plätze überlappen`);
      if (ring.outside > 0) problems.push(`${where}: ${ring.outside} Plätze ragen aus dem Bild`);
      if (m.pageHeight > height + 2) problems.push(`${where}: Seite rollt (${m.pageHeight} px)`);
      await context.close();
    }
    // Handy-Querformat (#378): Seitenleiste in ☰-Schublade, kein Überlauf in .poker-controls (auch bei eigenem Zug).
    for (const [width, height, count] of [[844, 390, 2], [740, 360, 2], [667, 375, 2], [667, 320, 2], [844, 390, 10]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
      const pokerPage = await context.newPage();
      await pokerPage.goto(base);
      await pokerPage.evaluate(
        ([seats]) => localStorage.setItem('brett-und-blatt:einstellungen:poker', JSON.stringify({ seats, options: {} })),
        [Array.from({ length: count }, (_, i) => (i === 0 ? { kind: 'human', name: 'Du' } : { kind: 'bot', name: '', level: 'medium' }))],
      );
      const m = await startGame(pokerPage, 'poker');
      const flat = await pokerPage.evaluate(() => {
        const ctrl = document.querySelector('.poker-controls');
        const footer = document.querySelector('footer');
        return {
          ctrlOverflow: ctrl ? Math.round(ctrl.scrollHeight - ctrl.clientHeight) : 0,
          footerShown: Boolean(footer && footer.getBoundingClientRect().height > 0),
        };
      });
      const where = `poker quer zu ${count} bei ${width}×${height}`;
      if (m.overflow > 2) problems.push(`${where}: Spielfeld rollt (${m.overflow} px)`);
      if (flat.ctrlOverflow > 2) problems.push(`${where}: Bedienleiste (.poker-controls) rollt (${flat.ctrlOverflow} px)`);
      if (flat.footerShown) problems.push(`${where}: Aktionsknöpfe außerhalb der ☰-Schublade sichtbar`);
      if (m.pageHeight > height + 2) problems.push(`${where}: Seite rollt (${m.pageHeight} px)`);
      await context.close();
    }
  }
  // Handy-Querformat (#486): Für jedes Spiel nur die schmale Schiene mit ☰ links, Spielfeld fast randlos, Schublade mit allen Knöpfen.
  const railGames = ['chess', 'skat', 'uno', 'kniffel', 'ludo', 'wolves-sheep', 'poker', 'drachenspiel'];
  for (const id of railGames.filter((game) => ids.includes(game))) {
    for (const [width, height] of [[844, 390], [740, 360], [667, 375], [667, 320]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
      const railPage = await context.newPage();
      await railPage.goto(base);
      await startGame(railPage, id);
      const where = `${id} quer bei ${width}×${height}`;
      const menu = railPage.locator('[data-bub-menu]');
      if (!(await menu.isVisible())) problems.push(`${where}: Schiene mit ☰ fehlt`);
      else {
        const closed = await railPage.evaluate(() => {
          const rail = document.querySelector('[data-bub-menu]').parentElement.getBoundingClientRect();
          const main = document.querySelector('main').getBoundingClientRect();
          return { railWidth: Math.round(rail.width), share: (main.width * main.height) / (window.innerWidth * window.innerHeight), pageHeight: document.documentElement.scrollHeight, pageWidth: document.documentElement.scrollWidth };
        });
        if (closed.railWidth > 48) problems.push(`${where}: Schiene ist ${closed.railWidth} px breit (höchstens 48)`);
        if (closed.share < 0.88) problems.push(`${where}: Spielfeld nur ${Math.round(closed.share * 100)} % des Bildschirms (mindestens 88 %)`);
        await menu.click();
        const opened = await railPage.evaluate(() => {
          const drawerButtons = [...document.querySelectorAll('header button, footer button')].filter((b) => !b.closest('[data-bub-menu]') && b.getBoundingClientRect().width > 0);
          let blocked = 0;
          for (const b of drawerButtons) {
            b.scrollIntoView({ block: 'nearest' });
            const r = b.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            if (!hit || !b.contains(hit)) blocked++;
          }
          return { blocked, count: drawerButtons.length, pageHeight: document.documentElement.scrollHeight, pageWidth: document.documentElement.scrollWidth };
        });
        if (opened.count === 0) problems.push(`${where}: Schublade zeigt keine Knöpfe`);
        if (opened.blocked > 0) problems.push(`${where}: ${opened.blocked} Knöpfe in der Schublade verdeckt oder nicht antippbar`);
        if (opened.pageHeight > height + 2 || opened.pageWidth > width + 2) problems.push(`${where}: geöffnete Schublade lässt die Seite rollen (${opened.pageWidth}×${opened.pageHeight} px)`);
        await menu.click();
      }
      await context.close();
    }
  }
  // 3D-Modus (Tisch-Baukasten S2, #965): Jedes Spiel mit `src/tisch.ts` startet im Querformat in 3D, zeigt den
  // Tisch, hat eine Zugliste und lässt sich per Tastatur ziehen; im Hochformat bleibt es beim flachen Spielfeld.
  // Schach hat in der Web-App sein eigenes 3D-Brett (`schach3d`), Turmbau den Stausee in Mutschelbach.
  const OWN_3D = new Set(['chess', 'tower-climb']);
  // Wie `can3D` in `screens/Play.tsx`: die Brettspiele mit Brettstil außer Schiffe versenken.
  const PORTRAIT_3D = new Set(['checkers', 'mill', 'reversi', 'go', 'gomoku', 'four-in-a-row', 'tic-tac-toe', 'ultimate-tic-tac-toe', 'ludo', 'chinese-checkers']);
  const tableGames = ids.filter((id) => !OWN_3D.has(id) && existsSync(new URL(`packages/games/${id}/src/tisch.ts`, root)));
  for (const id of tableGames) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page3d = await context.newPage();
    const errors = [];
    // Der Prüfserver zeichnet 3D ohne Grafikkarte; mit dem Ort in Mutschelbach als Kulisse (#2577) dauert ein Bild dort so
    // lange, dass Klicks in die Zeitüberschreitung liefen (Zeitstrahl). Deshalb Sparstufe und mehr Geduld je Klick.
    await page3d.addInitScript(() => localStorage.setItem('brett-und-blatt:grafik', 'sparsam'));
    page3d.setDefaultTimeout(90_000);
    page3d.on('pageerror', (error) => errors.push(error.message));
    // Ohne gespeicherte Wahl: Jedes Spiel mit 3D-Tisch startet an seinem Ort in Mutschelbach von selbst in 3D (#2577).
    // Obstglocke: Die Uhr der Seite ist steuerbar, damit sie im offenen Zugfenster angehalten werden kann (siehe unten).
    if (id === 'fruit-bell') await page3d.clock.install();
    await page3d.goto(base);
    // Ohne Zeitlimit: Quizrunden (Zeitstrahl u. a.) lösen sonst nach 45 s auf, während ein langsamer Rechner noch die
    // Einträge antippt – die Eingabe verschwindet dann, und der Klick wartet vergeblich.
    await startGame(page3d, id, '&seconds=none');
    // Hot-Seat-Spiele (Wölfe im Schafspelz u. a.) zeigen erst nach „… – zeigen“ den Tisch des Platzes.
    // Hot-Seat-Spiele (Wölfe im Schafspelz u. a.) zeigen erst nach „… – zeigen“ den Tisch des Platzes.
    await sleep(800);
    await page3d.evaluate(() => [...document.querySelectorAll('button')].find((b) => /zeigen$/.test(b.textContent ?? '') && b.getBoundingClientRect().width > 0)?.click()).catch(() => {});
    await sleep(1200);
    const where = `${id} in 3D`;
    try {
      await page3d.locator('.bub-3d-canvas canvas').waitFor({ timeout: 20_000 });
      const moves = page3d.locator('.bub-3d-moves button');
      // Auf vollständig gemounteten 3D-Tisch warten (auch nach Lazy-Load von Rapier-WASM unter CI-Last, #1393).
      await page3d.waitForSelector('.bub-3d-table[data-ready="1"]', { timeout: 20_000 }).catch(() => {});
      // 3D füllt von selbst die Seite (24.12.2026): erst verkleinern, sonst liegen die Knöpfe der Partie darunter.
      await page3d.locator('.bub-3d-table[data-fullscreen="1"] .bub-3d-fullscreen').click({ timeout: 5000 }).catch(() => {});
      // Bei manchen Spielen beginnen Bots (Vorbehalt, Ansagen): warten, bis man selbst dran ist.
      await page3d.waitForFunction(() => document.querySelectorAll('.bub-3d-moves button').length > 0, null, { timeout: 15_000 }).catch(() => {});
      let before = await moves.allTextContents();
      // Echtzeit-Spiele (Obstglocke, Speed) haben kurz keine Züge, etwa nach einem Treffer: engmaschig prüfen,
      // damit kurze Zug-Fenster unter CI-Last nicht verschlafen werden (#1393).
      for (let k = 0; k < 40 && before.length === 0; k++) {
        await sleep(400);
        before = await moves.allTextContents();
        if (before.length === 0) {
          const txt = await page3d.locator('body').innerText();
          if (/Revanche|Nachspielen|gewonnen|verloren|Unentschieden|Vorbei|Spielende/.test(txt)) break;
        }
      }
      // Obstglocke: Ein Zugfenster kommt nur alle 10 bis 20 s und bleibt kurz offen – bis zu 60 s darauf warten.
      if (id === 'fruit-bell' && before.length === 0) {
        // Warten und Lesen in einem Schritt: Das Fenster kann zwischen zwei Abfragen schon wieder zu sein.
        const offen = await page3d
          .waitForFunction(() => { const texte = [...document.querySelectorAll('.bub-3d-moves button')].map((b) => b.textContent ?? ''); return texte.length > 0 ? texte : null; }, null, { timeout: 60_000, polling: 'raf' })
          .catch(() => null);
        before = offen ? await offen.jsonValue() : await moves.allTextContents();
      }
      const pageBefore = await page3d.locator('body').innerText();
      // Zähler der angenommenen eigenen Züge am Spielfeld (#608).
      const humanMoves = () => page3d.evaluate(() => Number(document.querySelector('[data-human-moves]')?.getAttribute('data-human-moves') ?? 0));
      const humanBefore = await humanMoves();
      // Echtzeit-Spiele mit Bots (Obstglocke) sind unter Last schon zu Ende, bevor die Seite bereit ist: kein Fehler.
      const over = before.length === 0 && /Revanche|Nachspielen|gewonnen|verloren|Unentschieden|Vorbei|Spielende/.test(pageBefore);
      if (over) {
        await context.close();
        continue;
      }
      if (before.length === 0) problems.push(`${where}: Zugliste für Bildschirmleser ist leer`);
      const undo = page3d.getByRole('button', { name: /Zug zurück/ }).first();
      const undoBefore = (await undo.count()) > 0 && (await undo.isEnabled());
      await page3d.locator('.bub-3d-table').focus();
      // Freie Antwort (S7): Eingabeleiste unter dem Tisch ausfüllen und abschicken.
      const entry = page3d.locator('.bub-3d-entry');
      // Flottenaufstellung hat auch den Knopf „zufällig“: der normale Weg unten genügt.
      if ((await entry.count()) > 0 && (await entry.locator('.bub-3d-fleet').count()) === 0) {
        const inputs = entry.locator('input');
        const choices = entry.locator('button.bub-3d-choice');
        if ((await entry.locator('.bub-3d-wall').count()) > 0) {
          // Rechenmauer: Plätze der Reihe nach füllen, dann abgeben.
          for (let k = 0; k < 12 && (await inputs.count()) > 0; k++) {
            await inputs.first().fill('1');
            await entry.locator('button[type=submit]').click();
          }
          await entry.locator('button[type=submit]').click();
        } else if ((await inputs.count()) > 1) {
          // Felder je Kategorie: das erste ausfüllen und abschicken.
          await inputs.first().fill('Apfel');
          await choices.first().click();
        } else if ((await inputs.count()) === 1) {
          await inputs.first().fill('7');
          await entry.locator('button[type=submit]').click();
        } else if ((await entry.locator('button[aria-pressed]').count()) > 0) {
          // Zielzahl: erste Zahl, Pluszeichen, zweite Zahl, abgeben.
          await choices.nth(0).click();
          await entry.locator('button[aria-pressed]', { hasText: '+' }).click();
          await choices.nth(1).click();
          await entry.locator('button[type=submit]').click();
        } else {
          // Reihenfolge: alle Einträge der Reihe nach antippen.
          const n = (await choices.count()) - 2;
          for (let k = 0; k < n; k++) await choices.nth(k).click();
          await entry.locator('button[type=submit]').click();
        }
        // Unter Last dauert die Antwort des Spiels länger: bis zu 6 s auf eine geänderte Zugliste warten.
        for (let w = 0; w < 12 && (await moves.allTextContents()).join('|') === before.join('|'); w++) await sleep(500);
      }
      // Bis zu sechs Versuche mit wechselnden Pfeilrichtungen: Manche Züge brauchen mehrere Schritte
      // (z. B. Speed: Handkarte wählen, dann Ablagestapel; Bube + Wunschfarbe; Wortgitter).
      const dirs = ['ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
      for (let k = 0; k < dirs.length; k++) {
        // Echtzeit-Spiele (Obstglocke): das Zugfenster ist oft gerade zu – erst auf offene Züge warten, dann drücken (#1499).
        if (k > 0) await page3d.waitForFunction(() => document.querySelectorAll('.bub-3d-moves button').length > 0, null, { timeout: 5000 }).catch(() => {});
        await page3d.locator('.bub-3d-table').focus();
        await page3d.keyboard.press(dirs[k]);
        await sleep(150);
        await page3d.keyboard.press('Enter');
        await sleep(900);
        const nowMoves = await moves.allTextContents();
        if (nowMoves.join('|') !== before.join('|')) break;
        if ((await page3d.locator('body').innerText()) !== pageBefore) break;
        // Die Wahl unter mehreren Zügen (Wörter, Enden) steht im Web nur in der 2D-Leiste unter dem Tisch.
        const choice = page3d.locator('.bub-3d-choice').filter({ hasNotText: /Tauschen|Passen|weitere|weniger/ }).first();
        if ((await choice.count()) > 0 && k > 0) {
          await choice.click().catch(() => {});
          await sleep(900);
          if ((await moves.allTextContents()).join('|') !== before.join('|')) break;
        }
      }
      // Obstglocke: Läuten geht nur, solange ein Treffer liegt, und die Bots läuten nach ein bis zwei Sekunden. Unter Last
      // braucht allein „Pfeil, Eingabe“ so lange: Das Fenster war dann wieder zu. Deshalb hält die Probe die Uhr der Seite an
      // und dreht sie selbst in kleinen Schritten weiter, bis ein Fenster offen ist. Dann steht die Zeit (Takt und Bots
      // warten), die echten Tasten kommen an. Ob geläutet wurde, sagt nur der Zugzähler: Die Seite ändert sich auch so.
      // Zwischen zwei Treffern vergehen je nach Karten bis zu 80 s Spielzeit (jeder vierte Abstand über 20 s). Maßgeblich ist
      // deshalb die Spielzeit, nicht die echte: Unter Last kostet jeder Schritt fast eine Sekunde, weil die Szene neu zeichnet.
      // Was die Probe an der Glocke erlebt hat: steht in der Fehlermeldung, damit ein roter Lauf seine Ursache nennt.
      const bell = { windows: 0, presses: 0, gameMs: 0, realMs: 0 };
      if (id === 'fruit-bell' && (await humanMoves()) === humanBefore) {
        await page3d.clock.pauseAt((await page3d.evaluate(() => Date.now())) + 5_000);
        const began = Date.now();
        // Kürzer als die schnellste Reaktion der Bots und als der Kartentakt: So überspringt kein Schritt ein Fenster.
        const step = 500;
        // Nach jedem Schritt mehrmals nachsehen: Die Seite zeichnet die neue Lage erst kurz danach.
        const look = async () => {
          for (let k = 0; k < 3; k++) {
            await sleep(20);
            if ((await moves.count()) > 0) return true;
          }
          return false;
        };
        while (bell.gameMs < 180_000 && Date.now() - began < 300_000 && (await humanMoves()) === humanBefore) {
          bell.realMs = Date.now() - began;
          if (!(await look())) {
            if (bell.gameMs % 5_000 === 0 && /Revanche|Nachspielen|gewonnen|verloren|Unentschieden|Vorbei|Spielende/.test(await page3d.locator('body').innerText())) break;
            await page3d.clock.fastForward(step);
            bell.gameMs += step;
            continue;
          }
          bell.windows += 1;
          await page3d.locator('.bub-3d-table').focus();
          // Die 3D-Szene zeichnet getrennt von der Seite und kennt die neue Glocke womöglich noch nicht: mehrmals drücken.
          for (let k = 0; k < 4 && (await humanMoves()) === humanBefore; k++) {
            await sleep(300);
            await page3d.keyboard.press('ArrowUp');
            await page3d.keyboard.press('Enter');
            bell.presses += 1;
          }
          // Ging nichts, die Lage weiterdrehen statt auf demselben Fenster zu bleiben.
          if ((await humanMoves()) === humanBefore) {
            await page3d.clock.fastForward(2_000);
            bell.gameMs += 2_000;
          }
        }
        bell.realMs = Date.now() - began;
        await page3d.clock.resume();
      }
      await sleep(1300);
      const after = await moves.allTextContents();
      // Bei gleichen Zugtexten (Vier in einer Reihe: wieder „Spalte 1 … 7“) zeigt „Zug zurück“, dass gezogen wurde.
      const undoAfter = (await undo.count()) > 0 && (await undo.isEnabled());
      // Bei Spielen mit gleichbleibender Zugliste (Obstglocke, Fix gefunden!) zeigt die Seite selbst, dass etwas geschah.
      const changed = (await page3d.locator('body').innerText()) !== pageBefore;
      // Obstglocke: Nur ein angenommener eigener Zug zählt (außer die Partie ist inzwischen zu Ende).
      const stuck = id === 'fruit-bell'
        ? (await humanMoves()) === humanBefore && !/Revanche|Nachspielen|gewonnen|verloren|Unentschieden|Vorbei|Spielende/.test(await page3d.locator('body').innerText())
        : before.join('|') === after.join('|') && undoBefore === undoAfter && !changed;
      if (stuck) { if (process.env.RAUCHTEST_FEHLERBILD) console.log(where, 'Eingabe:', await entry.count(), 'vorher:', JSON.stringify(before), 'nachher:', JSON.stringify(after), 'Text:', JSON.stringify((await page3d.locator('body').innerText()).slice(0, 400))); problems.push(`${where}: Pfeiltaste + Eingabe hat keinen Zug ausgelöst${id === 'fruit-bell' ? ` (Glocke: ${bell.windows} offene Fenster, ${bell.presses}-mal gedrückt, ${Math.round(bell.gameMs / 1000)} s Spielzeit in ${Math.round(bell.realMs / 1000)} s, Züge offen: ${after.length})` : ''}`); }
      const wide = await page3d.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (wide > 1) problems.push(`${where}: rollt waagerecht (${wide} px)`);
    } catch (error) {
      if (process.env.RAUCHTEST_FEHLERBILD) console.log(where, 'Knöpfe:', JSON.stringify(await page3d.locator('button').allTextContents().catch(() => [])), 'Größe:', JSON.stringify(await page3d.evaluate(() => [window.innerWidth, window.innerHeight, document.documentElement.dataset.knsLayout, document.querySelector('.bub-3d-table') ? 'tisch' : 'kein Tisch']).catch(() => null)));
      if (process.env.RAUCHTEST_FEHLERBILD) await page3d.screenshot({ path: `${process.env.RAUCHTEST_FEHLERBILD}/${id}-3d.png` }).catch(() => {});
      // Das volle Protokoll nennt, worauf Playwright gewartet hat (verdeckt, gesperrt, noch in Bewegung …).
      console.log(where, String(error?.stack ?? error));
      problems.push(`${where}: 3D-Tisch erscheint nicht (${String(error?.message ?? error).split('\n')[0]})`);
    }
    if (errors.length > 0) problems.push(`${where}: ${errors[0]}`);
    await context.close();
    // Hochformat: Brettspiele (und die Dame als Standard) laufen mit gewählter 3D-Ansicht auch im Hochformat in 3D,
    // übrige Tisch-3D-Spiele bleiben im Hochformat flach.
    const portrait = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await portrait.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
    const pagePortrait = await portrait.newPage();
    await pagePortrait.addInitScript((game) => localStorage.setItem(`brett-und-blatt:brett-3d:${game}`, '1'), id);
    await pagePortrait.goto(base);
    await startGame(pagePortrait, id);
    if (PORTRAIT_3D.has(id)) {
      await pagePortrait.locator('.bub-3d-canvas canvas').waitFor({ timeout: 20_000 });
      const widePortrait = await pagePortrait.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (widePortrait > 2) problems.push(`${id}: 3D im Hochformat ragt ${widePortrait}px über den Rand`);
    } else if ((await pagePortrait.locator('.bub-3d-table').count()) > 0) {
      problems.push(`${id}: 3D im Hochformat (soll flach bleiben)`);
    }
    await portrait.close();
  }
  // CSP (#322): Selbst wenn der Bereiniger für Anki-Karten umgangen würde, läuft eingeschleustes Skript nicht.
  {
    const page = await newPage();
    await page.goto(base);
    const meta = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '');
    if (!meta.includes("script-src 'self'")) problems.push('CSP fehlt in index.html');
    const ran = await page.evaluate(async () => {
      window.__eingeschleust = false;
      const box = document.createElement('div');
      // Genau das, was ein bösartiges Kartenfeld versuchen würde: Inline-Handler und Inline-Skript.
      box.innerHTML = '<img src="data:," onerror="window.__eingeschleust = true">';
      document.body.append(box);
      const script = document.createElement('script');
      script.textContent = 'window.__eingeschleust = true';
      document.body.append(script);
      await new Promise((r) => setTimeout(r, 300));
      box.remove();
      script.remove();
      return window.__eingeschleust;
    });
    if (ran) problems.push('CSP: eingeschleustes Skript lief');
    const blocked = await page.evaluate(() => window.__csp.length);
    if (blocked === 0) problems.push('CSP: der Versuch wurde nicht als Verletzung gemeldet');
    await page.close();
  }
  // Pass-Seite (#145, #644): im Handy-Hochformat rollt nichts waagerecht, es gibt keine Fehler; Stufenkarte im „Stickerbuch“, Teilen-Dialog in der Übersicht.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}#/pass?reiter=stickers`);
    await page.locator('.kns-pass').waitFor({ timeout: 10_000 });
    if ((await page.getByRole('heading', { name: 'Stufe' }).count()) === 0) problems.push('Pass (Konsole): Stufenkarte fehlt im „Stickerbuch“');
    await page.goto(`${base}#/pass?reiter=overview`);
    await page.getByRole('button', { name: /Pass teilen/ }).click();
    const share = page.getByRole('dialog', { name: 'Pass teilen' });
    await share.waitFor({ timeout: 5_000 }).catch(() => {});
    if ((await share.count()) === 0) problems.push('Pass (Konsole): Teilen-Dialog fehlt');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 1) problems.push(`Pass (Konsole): rollt waagerecht (${wide} px)`);
    if (errors.length > 0) problems.push(`Pass (Konsole): ${errors[0]}`);
    await context.close();
  }
  // Spielhelfer (#106): Übersicht und alle 5 Werkzeuge ohne Fehler und ohne waagerechtes Rollen.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const hash of ['#/helfer', '#/helfer/wuerfel', '#/helfer/zufall', '#/helfer/startspieler', '#/helfer/uhren', '#/helfer/punkte', '#/helfer/initiative', '#/helfer/leben']) {
      await page.goto(`${base}${hash}`);
      await page.locator('.kns-tool, .kns-page, .bub-tav-frame').first().waitFor({ timeout: 10_000 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (wide > 1) problems.push(`Spielhelfer (${hash}): rollt waagerecht (${wide} px)`);
    }
    if (errors.length > 0) problems.push(`Spielhelfer: ${errors[0]}`);
    await context.close();
  }
} finally {
  await browser.close();
  stop();
}

console.log(`Rauchtest: ${ids.length} Spiele geprüft.`);
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}
console.log('✓ alle Spiele starten sauber, die Pass-Seite passt');
