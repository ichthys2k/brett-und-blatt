/**
 * Controller-Probe der Antwort-Werkzeuge (#1811): bedient jedes der neun Werkzeuge (schriftlich rechnen, Stellenwert, Zahlenstrahl, Malkreuz,
 * Waage, Gerade, Kasse, Algebra-Kacheln, Termumformen) auf der Schauseite `#/bausteine` → „Rechnen“ nur mit Tasten eines nachgebauten Controllers (Steuerkreuz und A, die
 * Bildschirmtastatur für Eingabefelder) bis zur richtigen Abgabe. Nur die Aufgabe wird mit der Maus gewählt; alles danach geht per Controller.
 * Nach `corepack pnpm build`:
 *
 *   node scripts/werkzeug-probe.mjs
 *
 * Browser wie im Rauchtest: RAUCHTEST_CHROMIUM oder das Chromium von Playwright; PROBE_DIST für einen anderen Bauordner. Die erwarteten
 * Eingaben rechnet die Engine selbst (Vite lädt sie aus dem Quelltext), so bleibt die Probe bei geänderten Aufgaben gültig.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer as createViteServer } from 'vite';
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

// Die Engine für die erwarteten Eingaben (Quelltext, nicht das gebaute Bündel).
const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] } });
const engine = await vite.ssrLoadModule('/packages/engine/src/math/index.ts');

const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});

const A = 0;
const UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const DIRS = { up: UP, down: DOWN, left: LEFT, right: RIGHT };

const ONLY = process.env.PROBE_ONLY;
const failures = [];
let page;

const HOLD = Number(process.env.PROBE_HOLD) || 70; // langsame Rechner: PROBE_HOLD=150 (Haltezeit je Taste in ms)
const press = (button) => pressPad(page, button, HOLD, Math.round(HOLD * 0.85));

/** Die Kennzeichen des fokussierten Elements (zur Fehlersuche). */
const describeFocus = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'nichts';
    return `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className.baseVal ?? el.className).split(' ').join('.')}` : ''} „${el.getAttribute('aria-label') || el.textContent?.slice(0, 30) || ''}“`;
  });

/** Mitte des fokussierten Elements und des ersten sichtbaren, nicht gesperrten Ziels. Ziel null: es gibt keins. */
const probeTarget = (selector) =>
  page.evaluate((sel) => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const target = [...document.querySelectorAll(sel)].find((el) => visible(el) && !el.disabled);
    const active = document.activeElement;
    const mid = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    return {
      found: Boolean(target),
      onTarget: Boolean(target && active && (active === target || target.contains(active))),
      target: target ? mid(target) : null,
      active: active && active !== document.body ? mid(active) : null,
    };
  }, selector);

/** Kennung des fokussierten Elements samt Lage (Beschriftungen allein sind nicht eindeutig). */
const focusKey = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'kein';
    const r = el.getBoundingClientRect();
    return `${el.getAttribute('aria-label') || el.textContent?.slice(0, 20)}@${Math.round(r.left)},${Math.round(r.top)}`;
  });

/**
 * Bewegt den Fokus mit dem Steuerkreuz zum Ziel; wirft, wenn er es nicht erreicht. Der Suchlauf lernt den Graphen der Fokusziele: Von dem
 * bekannten Fokusziel mit unprobierter Richtung, das dem Ziel am nächsten liegt, probiert er die Richtung, die dem Ziel am nächsten kommt –
 * so findet er auch Wege um Ecken herum und läuft nie im Kreis.
 */
async function padTo(selector, what = selector) {
  const nodes = new Map(); // Kennung → { pos, tried: Set, edges: Map(Richtung → Kennung) }
  let previous = null; // [Kennung, Richtung] der letzten Taste
  for (let step = 0; step < 200; step++) {
    const info = await probeTarget(selector);
    if (!info.found) throw new Error(`Ziel nicht vorhanden oder gesperrt: ${what}`);
    if (info.onTarget) return;
    const key = await focusKey();
    const here = info.active ?? { x: 0, y: 0 };
    if (!nodes.has(key)) nodes.set(key, { pos: here, tried: new Set(), edges: new Map() });
    if (previous) nodes.get(previous[0]).edges.set(previous[1], key);
    const gainOf = (pos) => ({ right: info.target.x - pos.x, left: pos.x - info.target.x, down: info.target.y - pos.y, up: pos.y - info.target.y });
    // Breitensuche über die bekannten Kanten bis zum aussichtsreichsten Fokusziel mit unprobierter Richtung.
    const route = new Map([[key, []]]);
    const queue = [key];
    let best = null;
    const dist = (pos) => Math.hypot(info.target.x - pos.x, info.target.y - pos.y);
    while (queue.length) {
      const k = queue.shift();
      const node = nodes.get(k);
      if (node.tried.size < 4 && (!best || dist(node.pos) < dist(nodes.get(best).pos))) best = k;
      for (const [dir, next] of node.edges) {
        if (!route.has(next)) {
          route.set(next, [...route.get(k), dir]);
          queue.push(next);
        }
      }
    }
    if (best === null) throw new Error(`Der Fokus kommt nicht zu „${what}“ (alle Richtungen aller erreichbaren Ziele probiert, zuletzt bei ${await describeFocus()})`);
    const path = route.get(best);
    let dir;
    if (path.length) dir = path[0];
    else {
      const node = nodes.get(best);
      const gain = gainOf(node.pos);
      dir = Object.keys(gain)
        .filter((d) => !node.tried.has(d))
        .sort((p, q) => gain[q] - gain[p])[0];
      node.tried.add(dir);
    }
    previous = [key, dir];
    await press(DIRS[dir]);
    if (process.env.PROBE_TRACE) console.log(`      ${dir} -> ${await describeFocus()}`);
  }
  throw new Error(`Zu viele Schritte bis „${what}“ (Fokus bei ${await describeFocus()})`);
}

/** Fokus zum Ziel, dann A. */
async function padClick(selector, what) {
  await padTo(selector, what);
  await press(A);
}

const sel = (css, label) => `${css}[aria-label="${label}"]`;
const text = (loc) => page.locator(loc).first().innerText();

/** Eine Aufgabe mit der Maus wählen (Rechenart, Aufgabe, Modus), danach beginnt der Controller. */
async function choose(...labels) {
  for (const label of labels) await page.getByRole('button', { name: label, exact: true }).first().click();
}

async function expectAnswer(expected) {
  await page.waitForSelector('[role="status"]:has-text("Abgegebene Antwort")', { timeout: 4000 });
  const got = (await page.locator('[role="status"]:has-text("Abgegebene Antwort")').first().innerText()).replace(/^Abgegebene Antwort:\s*/, '').trim();
  const norm = (s) => s.replace(/−/g, '-').replace(/\s+/g, ' ');
  if (norm(got) !== norm(expected)) throw new Error(`Abgegebene Antwort „${got}“, erwartet „${expected}“`);
}

async function scenario(name, run) {
  if (ONLY && !name.includes(ONLY)) return;
  const t0 = Date.now();
  try {
    await run();
    console.log(`  ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
    console.log(`  FEHL ${name}: ${error.message}`);
    await page.screenshot({ path: `/tmp/werkzeug-probe-${failures.length}.png` }).catch(() => {});
  }
}

/** Neue Seite am Schauplatz „Rechnen“. */
async function openRechnen() {
  await page.goto('about:blank'); // sonst bliebe der Stand der vorigen Aufgabe (nur der Hash ändert sich)
  await page.goto(`${baseUrl}/#/bausteine`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Rechnen/ }).first().click();
  await page.waitForSelector('.bub-wcalc, [aria-label="Schriftlich rechnen"]', { timeout: 8000 }).catch(() => {});
}

/** Wie beim Einbau in ein Spiel (`autoFocus`): der Fokus beginnt im Werkzeug. */
const focusTool = (selector) => page.evaluate((sel) => document.querySelector(sel)?.focus({ preventScroll: false }), selector);

const wake = async (toolSelector) => {
  // Der Controller meldet sich an; die erste Taste schaltet die Eingabequelle um.
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  // Nicht R3 (11): Es schaltet seit #1805 den Zeiger ein, dann bewegt das Steuerkreuz keinen Fokus mehr.
  await press(DOWN);
  await focusTool(toolSelector);
};

/** Tippt Ziffern über die Bildschirmtastatur in das fokussierte Eingabefeld (A öffnet sie, ✓ übernimmt). */
async function typeWithKeyboard(inputSelector, digits, what) {
  await padTo(inputSelector, what);
  await press(A);
  await page.waitForSelector('.bub-vkb-key', { timeout: 2000 });
  for (const ch of digits) await padClick(`.bub-vkb-key[aria-label="${ch}"]`, `Taste ${ch}`);
  await padClick('.bub-vkb-key[aria-label="Übernehmen"]', 'Taste ✓');
  await page.waitForSelector('.bub-vkb-key', { state: 'detached', timeout: 2000 });
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    try { localStorage.setItem('brett-und-blatt:eingabe', JSON.stringify({ mode: 'standard', deadzone: 0.25, scanIntervalMs: 1200, haptics: false, prompts: true, hotSeatMode: 'pass' })); } catch { /* about:blank */ }
  });
  await installVirtualPad(page);

  console.log('Antwort-Werkzeuge nur mit Controller:');

  // --- Schriftlich rechnen: Geführt (Ziffernblock) und Allein (Kästchen wählen, Ziffernblock) ---
  await scenario('schriftlich, Geführt: 532 − 278', async () => {
    await openRechnen();
    await choose('Subtraktion', 'Geführt');
    await wake('.bub-wcalc');
    const tool = engine.parseAnswerTool('schriftlich(minus; 532; 278)');
    const layout = engine.writtenLayout(tool.task);
    for (const step of layout.steps) {
      for (const ch of step.expected) {
        const label = ch === 'R' ? 'Rest' : ch === ',' ? 'Komma' : ch;
        await padClick(sel('.bub-wcalc-pad button', label), `Ziffernblock ${label}`);
      }
    }
    await expectAnswer(engine.answerToolResult(tool));
  });

  await scenario('schriftlich, Allein: 840 : 8', async () => {
    await openRechnen();
    await choose('Division', 'Allein');
    await page.getByRole('button', { name: 'Mit Rest' }).count().catch(() => 0);
    const rest = page.getByRole('switch', { name: /Mit Rest/ });
    if ((await rest.count()) && (await rest.first().getAttribute('aria-checked')) === 'true') await rest.first().click();
    await wake('.bub-wcalc');
    const tool = engine.parseAnswerTool('schriftlich(geteilt; 840; 8)');
    const layout = engine.writtenLayout(tool.task);
    for (const step of layout.steps) {
      await padClick(`[data-wcell="${step.cellId}"]`, `Kästchen ${step.cellId}`);
      for (const ch of step.expected) {
        const label = ch === 'R' ? 'Rest' : ch === ',' ? 'Komma' : ch;
        await padClick(sel('.bub-wcalc-pad button', label), `Ziffernblock ${label}`);
      }
    }
    await padClick('.bub-wcalc-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(tool));
  });

  // --- Stellenwert: legen und bündeln ---
  await scenario('stellenwert, Legen: 347', async () => {
    await openRechnen();
    await page.getByRole('button', { name: 'Stellenwert', exact: false }).first().click().catch(() => {});
    await choose('Zahl legen (347)');
    await wake('.bub-pv');
    for (const [place, count] of [[2, 3], [1, 4], [0, 7]]) {
      for (let i = 0; i < count; i++) await padClick(`.bub-pv-col[data-place="${place}"] button[aria-label$="dazulegen"]`, `+ in Spalte ${place}`);
    }
    await padClick('.bub-pv-actions .bub-game-primary', 'Abgeben');
    await expectAnswer('347');
  });

  await scenario('stellenwert, Bündeln: 3 Z und 14 E', async () => {
    await openRechnen();
    await choose('Bündeln (3 Z, 14 E)');
    await wake('.bub-pv');
    await padClick('.bub-pv-col[data-place="0"] button[aria-label^="10 "]', '10→1 bei den Einern');
    await padClick('.bub-pv-actions .bub-game-primary', 'Abgeben');
    await expectAnswer('44');
  });

  // --- Zahlenstrahl: einordnen und runden ---
  await scenario('zahlenstrahl, Einordnen: 70', async () => {
    await openRechnen();
    await choose('Einordnen (0 bis 100)');
    await wake('.bub-nl-track');
    const tool = engine.parseAnswerTool('zahlenstrahl(einordnen; 0; 100; 10; 70)');
    await padTo('.bub-nl-track', 'Zahlenstrahl');
    for (let i = 0; i < (70 - tool.task.from) / tool.task.raster; i++) await press(RIGHT);
    await padClick('.bub-nl-actions .bub-game-primary', 'Abgeben');
    await expectAnswer('70');
  });

  await scenario('zahlenstrahl, Runden: 347 auf Zehner', async () => {
    await openRechnen();
    await choose('Runden auf Zehner');
    await wake('.bub-nl-track');
    const tool = engine.parseAnswerTool('zahlenstrahl(runden; 300; 400; 10; 347)');
    const result = Number(engine.answerToolResult(tool));
    await padTo('.bub-nl-track', 'Zahlenstrahl');
    for (let i = 0; i < (result - tool.task.from) / tool.task.raster; i++) await press(RIGHT);
    await padClick('.bub-nl-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(String(result));
  });

  // --- Malkreuz: Felder über die Bildschirmtastatur, dann die Summe ---
  await scenario('malkreuz: 23 · 14', async () => {
    await openRechnen();
    await choose('23 · 14 (vier Felder)');
    await wake('input.bub-mk-cell');
    const tool = engine.parseAnswerTool('malkreuz(23; 14)');
    for (const [r, p] of tool.task.rows.entries()) {
      for (const [c, q] of tool.task.cols.entries()) {
        await typeWithKeyboard(sel('input.bub-mk-cell', `Teilprodukt ${p} mal ${q}`), String(p * q), `Feld ${r + 1}/${c + 1}`);
      }
    }
    await padClick('.bub-mk-actions button:not(.bub-game-primary)', 'Felder prüfen');
    await typeWithKeyboard('input.bub-mk-sum-input', engine.answerToolResult(tool), 'Summe');
    await padClick('.bub-mk-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(tool));
  });

  // --- Waage: Zahl einstellen, Umformungen, Abgeben ---
  const scaleCases = [
    ['2x + 3 = x + 5', 'waage(2; 3; 1; 5)'],
    ['3x − 5 = 20 − 2x', 'waage(3; -5; -2; 20)'],
    ['2x + 3 = 6 (Bruch)', 'waage(2; 3; 0; 6)'],
    ['2(x + 3) = 14 (Klammer)', 'waage(klammer; 2; 3; 14)'],
    ['3(x − 2) = 2(x + 1) (zwei Klammern)', 'waage(klammer; 3; -2; 2; 1)'],
  ];
  for (const [label, spec] of scaleCases) {
    await scenario(`waage: ${label}`, async () => {
      await openRechnen();
      await page.getByRole('button', { name: label, exact: true }).first().click();
      await wake('.bub-wg');
      const tool = engine.parseAnswerTool(spec);
      let state = engine.scaleStart(tool.task);
      const rat = (n) => ({ n, d: 1 });
      for (let guard = 0; guard < 12 && !engine.isSolvedScale(state); guard++) {
        const { left: l, right: r } = state;
        let op;
        const isZero = (q) => q.n === 0;
        if (l.paren || r.paren) op = { kind: 'expand', n: 0 };
        else if (!isZero(l.x) && !isZero(r.x)) op = r.x.n > 0 ? { kind: 'subx', n: r.x.n / r.x.d } : { kind: 'addx', n: -r.x.n / r.x.d };
        else if (isZero(l.x) && !isZero(r.x)) op = { kind: 'swap', n: 0 };
        else if (!isZero(l.k)) op = l.k.n > 0 ? { kind: 'sub', n: l.k.n / l.k.d } : { kind: 'add', n: -l.k.n / l.k.d };
        else if (l.x.n < 0) op = { kind: 'neg', n: 0 };
        else op = { kind: 'div', n: l.x.n / l.x.d };
        void rat;
        if (op.n > 20 || !Number.isInteger(op.n)) throw new Error(`Probe: Schritt ${op.kind} ${op.n} nicht über die Zahl 1–20 erreichbar`);
        if (!['neg', 'swap', 'expand'].includes(op.kind)) {
          const current = Number((await text('.bub-wg-n')).trim());
          for (let k = current; k < op.n; k++) await padClick('.bub-wg-stepper button[aria-label="Zahl um 1 vergrößern"]', 'Zahl +');
          for (let k = current; k > op.n; k--) await padClick('.bub-wg-stepper button[aria-label="Zahl um 1 verkleinern"]', 'Zahl −');
        }
        await padClick(`.bub-wg-ops button[data-kind="${op.kind}"]`, `Umformung ${op.kind}`);
        state = engine.applyScaleOp(state, op);
      }
      await padClick('.bub-wg-actions .bub-game-primary', 'Abgeben');
      await expectAnswer(engine.answerToolResult(tool));
    });
  }

  // --- Gerade: Zeiger mit dem Steuerkreuz bewegen, Punkt mit A setzen, Gitter wieder verlassen, Abgeben ---
  for (const [label, spec] of [['y = 2x − 1', 'gerade(2; -1)'], ['y = ½x + 1 (Bruch)', 'gerade(1/2; 1)'], ['y = −⅔x + 1 (Bruch)', 'gerade(-2/3; 1)']]) {
    await scenario(`gerade: ${label}`, async () => {
      await openRechnen();
      await choose(label);
      await wake('.bub-gz-grid');
      const tool = engine.parseAnswerTool(spec);
      const pts = engine.linePoints(tool.task).slice(0, 2);
      await padTo('.bub-gz-grid', 'Koordinatengitter');
      let cursor = { x: 0, y: 0 };
      for (const p of pts) {
        while (cursor.x < p.x) (await press(RIGHT), cursor.x++);
        while (cursor.x > p.x) (await press(LEFT), cursor.x--);
        while (cursor.y < p.y) (await press(UP), cursor.y++);
        while (cursor.y > p.y) (await press(DOWN), cursor.y--);
        await press(A); // A setzt den Punkt auf dem Gitter
      }
      await press(1); // B verlässt das Gitter zu den Knöpfen darunter (zuerst „Abgeben“)
      if (!(await page.evaluate(() => document.activeElement?.classList.contains('bub-game-primary')))) throw new Error('B führt nicht aus dem Gitter zu „Abgeben“');
      await press(A);
      await expectAnswer(engine.answerToolResult(tool));
    });
  }

  // --- Kasse (#1769): Wechselgeld mit Münzen und Scheinen, nur Steuerkreuz und A ---
  for (const [label, spec] of [['3,45 € von 5 €', 'kasse(345; 500)'], ['7,00 € von 10 €', 'kasse(700; 1000)'], ['12,75 € von 20 €', 'kasse(1275; 2000)']]) {
    await scenario(`kasse: ${label}`, async () => {
      await openRechnen();
      await choose(label);
      await wake('.bub-ks-piece');
      const tool = engine.parseAnswerTool(spec);
      let rest = tool.task.change;
      const pieces = [];
      for (const unit of [...engine.CASH_UNITS].reverse()) {
        while (rest >= unit.cents) {
          pieces.push(unit);
          rest -= unit.cents;
        }
      }
      for (const unit of pieces) await padClick(sel('.bub-ks-supply button', `${unit.name} dazulegen`), `${unit.name} dazulegen`);
      await padClick('.bub-ks-actions .bub-game-primary', 'Herausgeben');
      await expectAnswer(engine.answerToolResult(tool));
    });
  }

  // --- Algebra-Kacheln (#1972): legen, Nullpaare, Rechteck, Gleichung; nur Steuerkreuz und A ---
  await scenario('kacheln: Term legen und zusammenfassen', async () => {
    await openRechnen();
    await choose('Term legen und zusammenfassen');
    await wake('.bub-ak-supply');
    // 2x + 3 − x + 1: zwei x, vier Einsen, ein negatives x
    for (const label of ['positive x-Kachel', 'positive x-Kachel', 'positive 1-Kachel', 'positive 1-Kachel', 'positive 1-Kachel', 'negative x-Kachel', 'positive 1-Kachel']) {
      await padClick(sel('.bub-ak-supply', `${label} dazulegen`), label);
    }
    // Nullpaar antippen: erst eine positive, dann die negative x-Kachel
    await padClick('.bub-ak-area .bub-ak-tile[data-kind="x"][aria-label^="positive"]', 'positive x-Kachel');
    await padClick('.bub-ak-area .bub-ak-tile[data-kind="x"][aria-label^="negative"]', 'negative x-Kachel');
    await page.waitForSelector('.bub-ak-area .bub-ak-tile[data-kind="x"][aria-label^="negative"]', { state: 'detached', timeout: 3000 });
    await padClick('.bub-ak-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('kacheln(zusammenfassen; 2; 3; -1; 1; 1)')));
  });

  for (const [label, spec] of [['Rechteck (x + 2)(x + 3)', 'kacheln(ausmultiplizieren; 2; 3; 1)'], ['Rechteck (x − 2)(x + 3)', 'kacheln(ausmultiplizieren; -2; 3; 0)'], ['Rechteck (2x + 1)(x + 3)', 'kacheln(ausmultiplizieren; 2; 1; 1; 3; 1)'], ['Rechteck (2x − 1)(3x + 2)', 'kacheln(ausmultiplizieren; 2; -1; 3; 2; 1)']]) {
    await scenario(`kacheln: ${label}`, async () => {
      await openRechnen();
      await choose(label);
      await wake('.bub-ak-supply');
      const tool = engine.parseAnswerTool(spec);
      const layout = engine.rectLayout(tool.task);
      let pick = null;
      for (let r = 0; r < layout.rows.length; r++) {
        for (let c = 0; c < layout.cols.length; c++) {
          const want = engine.expectedTile(layout, r, c);
          const name = engine.tileName(want.kind, want.neg);
          if (pick !== name) await padClick(sel('.bub-ak-supply', `${name} wählen`), `${name} wählen`);
          pick = name;
          await padClick(sel('.bub-ak-slot', `Feld Zeile ${r + 1}, Spalte ${c + 1}: leer, Kachel hinlegen`), `Feld ${r + 1}/${c + 1}`);
        }
      }
      if (tool.task.a < 0) {
        await padClick('.bub-ak-actions button[aria-label="Nullpaare entfernen"]', 'Nullpaare entfernen');
        await page.waitForTimeout(700);
      }
      await padClick('.bub-ak-actions .bub-game-primary', 'Abgeben');
      await expectAnswer(engine.answerToolResult(tool));
    });
  }

  await scenario('kacheln: Term mit x² zusammenfassen', async () => {
    await openRechnen();
    await choose('Term mit x² zusammenfassen');
    await wake('.bub-ak-supply');
    // 2x² − x + 3 + x² + 2x − 1
    for (const label of ['positive x²-Kachel', 'positive x²-Kachel', 'positive x²-Kachel', 'negative x-Kachel', 'positive x-Kachel', 'positive x-Kachel', 'positive 1-Kachel', 'positive 1-Kachel', 'positive 1-Kachel', 'negative 1-Kachel']) {
      await padClick(sel('.bub-ak-supply', `${label} dazulegen`), label);
    }
    await padClick('.bub-ak-actions button[aria-label="Nullpaare entfernen"]', 'Nullpaare entfernen');
    await page.waitForTimeout(700);
    await padClick('.bub-ak-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('kacheln(quadratisch; 2; -1; 3; 1; 2; -1; 2)')));
  });

  await scenario('kacheln: Gleichung 3x + 2 = x + 8', async () => {
    await openRechnen();
    await choose('Gleichung mit Kacheln');
    await wake('.bub-ak-supply');
    for (const label of ['negative x-Kachel', 'negative 1-Kachel', 'negative 1-Kachel']) await padClick(sel('.bub-ak-supply', `${label} auf beiden Seiten dazulegen`), label);
    await padClick('.bub-ak-actions button[aria-label="Nullpaare entfernen"]', 'Nullpaare entfernen');
    await page.waitForTimeout(700);
    await padClick('.bub-ak-actions button[aria-label="In Gruppen teilen"]', 'In Gruppen teilen');
    await padClick('.bub-ak-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('kacheln(gleichung; 3; 2; 1; 8)')));
  });

  // --- Termumformen (#1972): Zeilen über die Zeichenreihe, falsche Zeile wird markiert ---
  const KEY_NAMES = { '+': 'plus', '−': 'minus', '-': 'minus', '·': 'mal', ':': 'geteilt', '(': 'Klammer auf', ')': 'Klammer zu', '=': 'gleich', '²': 'hoch 2', '|': 'Strich, danach die Umformung', ',': 'Komma' };
  const typeKeys = async (text) => {
    for (const ch of text.replace(/\s/g, '')) await padClick(sel('.bub-um-key', KEY_NAMES[ch] ?? ch), `Taste ${ch}`);
  };
  /** Eine Zeile (bei Gleichungen mit „|“ und der Umformung) über die Zeichenreihe, dann prüfen. */
  const writeLine = async (line) => {
    await typeKeys(line);
    await padClick('.bub-um-actions button[aria-label="Zeile prüfen"]', 'Zeile prüfen');
  };
  await scenario('umformen: Gleichung 3x + 1 = x + 7 mit falscher Zeile', async () => {
    await openRechnen();
    await choose('Umformen: Gleichung');
    await wake('.bub-um-key');
    await writeLine('2x+1=7|-x');
    await writeLine('2x=5|-1'); // falsch
    await page.waitForSelector('.bub-um-line[data-bad] .bub-um-hint', { timeout: 3000 });
    await padClick('.bub-um-actions button[aria-label="Letzte Zeile löschen"]', 'Letzte Zeile löschen');
    // Das Feld behält die falsche Zeile zum Verbessern: sieben Tasten (2, x, =, 5, |, −, 1) wieder löschen.
    for (let i = 0; i < 7; i++) await padClick(sel('.bub-um-key', 'Zeichen löschen'), 'Zeichen löschen');
    await writeLine('2x=6|-1');
    await writeLine('x=3|:2');
    await padClick('.bub-um-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('umformen(gleichung; 3; 1; 1; 7)')));
  });
  await scenario('umformen: Term 2x + 3 − x + 1', async () => {
    await openRechnen();
    await choose('Umformen: zusammenfassen');
    await wake('.bub-um-key');
    await writeLine('x+4');
    await padClick('.bub-um-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('umformen(zusammenfassen; 2; 3; -1; 1; 1)')));
  });

  await scenario('umformen: erste binomische Formel (2x + 3)²', async () => {
    await openRechnen();
    await choose('Umformen: binomische Formel');
    await wake('.bub-um-key');
    await writeLine('4x²+9'); // falsch: Mittelglied fehlt
    await page.waitForSelector('.bub-um-line[data-bad] .bub-um-hint', { timeout: 3000 });
    await padClick('.bub-um-actions button[aria-label="Letzte Zeile löschen"]', 'Letzte Zeile löschen');
    for (let i = 0; i < 5; i++) await padClick(sel('.bub-um-key', 'Zeichen löschen'), 'Zeichen löschen');
    await writeLine('(2x+3)(2x+3)');
    await writeLine('4x²+12x+9');
    await padClick('.bub-um-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('umformen(binom; 2; 3; 1)')));
  });
  await scenario('umformen: zwei Klammern 2(x + 3) − 4(x − 1)', async () => {
    await openRechnen();
    await choose('Umformen: zwei Klammern');
    await wake('.bub-um-key');
    await writeLine('2x+6-4x+4');
    await writeLine('-2x+10');
    await padClick('.bub-um-actions .bub-game-primary', 'Abgeben');
    await expectAnswer(engine.answerToolResult(engine.parseAnswerTool('umformen(klammerpaar; 2; 1; 3; -4; 1; -1; 0)')));
  });

  if (errors.length) failures.push(`Seitenfehler: ${errors.slice(0, 3).join(' | ')}`);
} finally {
  await browser.close();
  await vite.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} Fehler:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\nAlle neun Werkzeuge sind mit Steuerkreuz und A lösbar.');
