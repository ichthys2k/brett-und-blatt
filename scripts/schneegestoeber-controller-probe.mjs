/**
 * Browser-Probe: eine Runde Schneegestöber nur mit dem (nachgebauten) Controller (docs/spiele/schneegestoeber.md).
 * Aufstellung, Karte und Absprung, Gleiten, Laufen, Umschauen, Werfen, Fangen, Formen, Aufheben, Leiste, Beutel, Karte, Sätze,
 * danach mit gestellten Lagen (`window.__schneegestoeber.lage`) bergab werfen, Auftauen, Eule, Ergebniskarte und neue Runde. Fehler: Exit-Code 1.
 *
 * Nach `corepack pnpm build`: node scripts/schneegestoeber-controller-probe.mjs [--bilder <Ordner>]
 * PROBE_URL=http://localhost:5173 nimmt den laufenden Dev-Server, PROBE_DIST einen anderen Bau-Ordner,
 * PROBE_BREITE und PROBE_HOEHE eine andere Bildgröße, RAUCHTEST_CHROMIUM ein vorhandenes Chromium.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { installVirtualPad, pressPad } from './lib/virtual-pad.mjs';

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, SELECT = 8, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const pictures = process.argv.includes('--bilder') ? process.argv[process.argv.indexOf('--bilder') + 1] : null;
if (pictures) fs.mkdirSync(pictures, { recursive: true });

const DIST = path.resolve(process.env.PROBE_DIST || 'apps/web/dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
let server = null;
let base = process.env.PROBE_URL;
if (!base) {
  server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}

const browser = await chromium.launch({
  ...(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
let step = 'Start';
try {
  const page = await browser.newPage({ viewport: { width: Number(process.env.PROBE_BREITE ?? 1280), height: Number(process.env.PROBE_HOEHE ?? 720) } });
  page.on('pageerror', (e) => errors.push(e.message));
  await installVirtualPad(page);
  const press = (i) => pressPad(page, i, 90, 120);
  const stick = (lx = 0, ly = 0, rx = 0, ry = 0) => page.evaluate((v) => void (window.__virtPad.axes = v), [lx, ly, rx, ry]);
  /** Wartet auf eine Bedingung in der Seite; `f` bekommt `{ g, view, me }`. */
  const until = async (what, f, ms = 30_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const value = await page.evaluate(`(() => { const g = window.__schneegestoeber; const view = g?.store.view; const me = view?.own.find((q) => q.id === g.store.me); return (${f})({ g, view, me }); })()`).catch(() => null);
      if (value) return value;
      if (Date.now() > end) throw new Error(`${what}: nicht eingetreten`);
      await page.waitForTimeout(80);
    }
  };
  const read = (f) => page.evaluate(`(() => { const g = window.__schneegestoeber; const view = g?.store.view; const me = view?.own.find((q) => q.id === g.store.me); return (${f})({ g, view, me }); })()`);
  const done = async (name, picture) => {
    console.log(`  ok  ${name}`);
    if (pictures && picture) await page.screenshot({ path: path.join(pictures, `controller-${picture}.png`) });
  };
  const focused = () => page.evaluate(() => { const el = document.activeElement; return `${el?.getAttribute('data-action') ?? ''}|${(el?.getAttribute('aria-label') ?? el?.textContent ?? '').trim().slice(0, 60)}`; });
  const dialogGone = () => page.waitForFunction(() => ![...document.querySelectorAll('[aria-modal="true"]')].some((e) => e.getClientRects().length), null, { timeout: 8000 });

  step = 'Aufstellung';
  await page.goto(`${base}/#/welt/schneegestoeber`);
  await page.locator('[data-action="start-round"]:not([disabled])').waitFor({ timeout: 120_000 });
  // Mit dem Steuerkreuz zu „Zu zweit“ und „16“ und dann zu „Los geht’s“.
  const go = async (want, keys) => {
    for (const k of keys) {
      if (want.test(await focused())) return;
      await press(k);
    }
    if (!want.test(await focused())) throw new Error(`Fokus kommt nicht zu ${want}, steht auf „${await focused()}“`);
  };
  // Mit dem Steuerkreuz hinunter und wieder hinauf darf in keiner Spielart eine Zeile fehlen.
  const row = () => page.evaluate(() => { const el = document.activeElement?.closest('.sng-lobby [role="group"]'); return el ? document.getElementById(el.getAttribute('aria-labelledby'))?.textContent ?? '' : ''; });
  for (const [mode, rows] of [['Klassisch', ['Spielart', 'Karte', 'Squad-Größe', 'Bots', 'Plätze']], ['Kurze Runde', ['Spielart', 'Karte', 'Squad-Größe', 'Bots', 'Plätze']], ['Gemeinsam gegen Bots', ['Spielart', 'Karte', 'Bot-Squads', 'Plätze']], ['Völkerball', ['Spielart', 'Bots', 'Plätze']]]) {
    const button = page.getByRole('button', { name: mode, exact: true });
    await button.focus();
    await press(A);
    for (const [key, order] of [[DOWN, rows], [UP, [...rows].reverse()]]) {
      const seen = [await row()];
      for (let i = 0; i < 12 && seen.at(-1) !== order.at(-1); i += 1) {
        await press(key);
        const now = await row();
        if (now !== seen.at(-1)) seen.push(now);
      }
      if (seen.join() !== order.join()) throw new Error(`${mode}: Steuerkreuz ging über „${seen.join(', ')}“ statt „${order.join(', ')}“`);
    }
  }
  await page.getByRole('button', { name: 'Klassisch', exact: true }).focus();
  await press(A);
  await done('Alle Zeilen der Aufstellung in jeder Spielart erreichbar');
  // Die Spielarten brechen je nach Breite in mehrere Zeilen um: erst hinunter bis zur Squad-Größe, dann zur Seite.
  for (let i = 0; i < 6 && (await row()) !== 'Squad-Größe'; i += 1) await press(DOWN);
  await go(/Zu zweit/, [RIGHT, RIGHT, LEFT, LEFT]);
  await press(A);
  await go(/start-round/, [DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN]);
  await done('Aufstellung mit dem Steuerkreuz', 'aufstellung');
  await press(A);

  step = 'Absprung';
  await until('An Bord', '({ me }) => me?.state === "ship" && window.__schneegestoeber.store.view.phase === "flight"', 90_000);
  await press(SELECT);
  await page.locator('[data-sng-map-go]').waitFor({ timeout: 8000 });
  await stick(0, 0, 0.7, 0.5);
  await page.waitForTimeout(500);
  await stick();
  await done('Karte mit Fadenkreuz', 'karte-absprung');
  await press(A);
  await until('Absprung über die Karte', '({ me }) => me.state === "gliding"');
  await dialogGone();
  const before = await read('({ me }) => ({ tx: me.glide.tx, tz: me.glide.tz })');
  await stick(1, 0);
  await until('Lenken im Gleitflug', `({ me }) => me.state !== "gliding" || Math.hypot(me.glide.tx - ${before.tx}, me.glide.tz - ${before.tz}) > 3`);
  await stick();
  await done('Absprung und Gleiten', 'gleiten');
  await until('Landung', '({ me }) => me.state === "up"', 120_000);

  step = 'Laufen';
  const from = await read('({ me, g }) => ({ x: me.x, z: me.z, yaw: g.controller.yaw })');
  await stick(0, 0, 0.8, 0);
  await until('Umschauen', `({ g }) => Math.abs(g.controller.yaw - ${from.yaw}) > 0.5`);
  await stick(0, -1);
  await until('Laufen', `({ me }) => Math.hypot(me.x - ${from.x}, me.z - ${from.z}) > 3`);
  await stick();
  await done('Umschauen und Laufen', 'laufen');

  step = 'Werfen';
  const balls = await read('({ me }) => me.balls');
  await press(RT);
  await until('Wurf mit RT', `({ me }) => me.balls < ${balls}`);
  await done('Werfen (RT)', 'werfen');
  await press(RB);
  await until('Fangen mit RB', '({ me }) => me.catchT > 0 || me.catchCooldown > 0', 6000);
  await done('Fangen (RB)');
  await press(X);
  await until('Hechtsprung mit X', '({ me }) => me.dived > 0', 6000);
  await done('Hechtsprung (X)');
  await press(UP);
  await until('Formen mit Steuerkreuz hoch', '({ g }) => g.controller.packing', 6000);
  await until('Schneeball geformt', `({ me }) => me.balls >= ${balls}`, 20_000);
  await press(UP);
  await done('Formen (Steuerkreuz hoch)');

  step = 'Aufheben';
  // Zum nächsten Fund laufen: Stick in Richtung des Funds, bei Stillstand seitlich ausweichen, notfalls den nächsten nehmen.
  const carried = '({ me }) => me.bar.filter(Boolean).reduce((n, s) => n + s.count, 0) + me.clothing';
  const had = await read(carried);
  const giveUp = Date.now() + 240_000;
  const skip = [];
  let target = null;
  let last = null;
  let slow = 0;
  // Aufgehoben wird von selbst: nur hinlaufen.
  for (;;) {
    if (Date.now() > giveUp) throw new Error('Kein Fund erreicht');
    if ((await read(carried)) !== had) break;
    const s = await read(`({ view, me, g }) => ({ x: me.x, z: me.z, y: me.y, state: me.state, yaw: g.controller.yaw, items: view.items.map((i) => ({ id: i.id, x: i.x, z: i.z, d: Math.hypot(i.x - me.x, i.z - me.z) })).sort((a, b) => a.d - b.d).slice(0, 12) })`);
    if (s.state !== 'up') throw new Error(`Figur ist ${s.state}`);
    // Liegt ein Fund noch da, obwohl man drauf steht, nützt er nichts: nicht wieder anlaufen.
    for (const i of s.items) if (i.d < 1.2 && !skip.includes(i.id)) skip.push(i.id);
    const goal = s.items.find((i) => i.id === target) ?? s.items.find((i) => !skip.includes(i.id));
    // Nichts in Sicht: geradeaus weiter.
    const dir = goal ? Math.atan2(goal.x - s.x, -(goal.z - s.z)) : s.yaw;
    if (goal && goal.id !== target) [target, slow] = [goal.id, 0];
    slow = last && Math.hypot(last.x - s.x, last.z - s.z) < 0.4 ? slow + 1 : Math.max(0, slow - 0.25);
    last = s;
    if (slow > 14 && goal) {
      skip.push(goal.id);
      target = null;
    }
    const a = dir - s.yaw + (slow >= 2 ? (Math.floor(slow / 4) % 2 ? 1.4 : -1.4) : 0);
    await stick(Math.sin(a), -Math.cos(a));
    await page.waitForTimeout(slow >= 2 ? 500 : Math.min(400, goal ? 60 + goal.d * 40 : 400));
  }
  await stick();
  await done('Aufheben von selbst', 'aufheben');

  step = 'Leiste';
  // Für die Leiste zwei weitere Fundstücke dazulegen, damit es etwas zu blättern gibt.
  await page.evaluate(() => {
    const g = window.__schneegestoeber;
    const f = g.hostRef.current.state.figures[g.store.me];
    f.bar[0] = { type: 'cocoa', rarity: 1, count: 2 };
    f.bar[2] = { type: 'ice', rarity: 1, count: 3 };
  });
  await until('Fundstücke in der Leiste', '({ me }) => me.bar[2]?.type === "ice"');
  for (let i = 0; i < 6 && (await read('({ g }) => g.controller.cursor')) !== 2; i += 1) await press(LB);
  if ((await read('({ g }) => g.controller.cursor')) !== 2) throw new Error('LB erreicht Platz 3 nicht');
  await press(RIGHT);
  await until('Platz benutzen mit Steuerkreuz rechts', '({ me }) => me.ammo === 2');
  await press(LB);
  if ((await read('({ g }) => g.controller.cursor')) === 2) throw new Error('LB wechselt den Platz nicht');
  await done('Leiste (LB, Steuerkreuz rechts)', 'leiste');

  step = 'Bergab';
  // Von einer Kante auf jemanden rund 10 m tiefer: mit dem rechten Stick hinunterschauen, bis die Bahn passt, dann werfen.
  await page.evaluate(() => window.__schneegestoeber.lage('bergab'));
  await until('Oben an der Kante', '({ g, me }) => me.state === "up" && g.controller.ballReady()');
  const foe = await read(`({ g, me }) => {
    const [f] = g.hostRef.current.state.figures.filter((q) => q.squad !== me.squad && q.state === 'up').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    return { id: f.id, d: Math.hypot(f.x - me.x, f.z - me.z), yaw: Math.atan2(f.x - me.x, -(f.z - me.z)), low: me.y - f.y, hits: me.hits };
  }`);
  if (foe.d > 25 || foe.low < 6) throw new Error(`niemand unterhalb (${foe.d.toFixed(0)} m weit, ${foe.low.toFixed(0)} m tiefer)`);
  // Bahn ohne Luftwiderstand zur Körpermitte; das Eis in der Hand fliegt schneller als Schnee, darum zählt das Tempo aus dem Spiel.
  const speed = 17 * (await read('({ me }) => me.ammo >= 0 ? 1.25 : 1'));
  const root = Math.sqrt(speed ** 4 - 5.6 * (5.6 * foe.d ** 2 - 2 * (foe.low + 0.6) * speed ** 2));
  const pitch = Math.atan((speed ** 2 - root) / (5.6 * foe.d));
  const aimed = async () => {
    const at = await read('({ g }) => ({ yaw: g.controller.yaw, pitch: g.controller.aimPitch() })');
    return [Math.atan2(Math.sin(foe.yaw - at.yaw), Math.cos(foe.yaw - at.yaw)), pitch - at.pitch];
  };
  const aim = async () => {
    for (let i = 0; ; i += 1) {
      const [side, up] = await aimed();
      if (Math.abs(side) < 0.02 && Math.abs(up) < 0.03) return;
      if (i > 150) throw new Error(`Zielen nach unten gelingt nicht (es fehlen ${side.toFixed(2)} / ${up.toFixed(2)})`);
      const push = (v) => (Math.abs(v) < 0.02 ? 0 : Math.sign(v) * Math.min(1, 0.25 + Math.abs(v)));
      await stick(0, 0, push(side), -push(up));
      await page.waitForTimeout(Math.min(200, 30 + 250 * Math.max(Math.abs(side), Math.abs(up))));
      await stick();
      await page.waitForTimeout(60);
    }
  };
  await aim();
  await page.waitForTimeout(400);
  await done(`Hinunterzielen (Steigung ${pitch.toFixed(2)}, Ziel ${foe.low.toFixed(0)} m tiefer)`, 'bergab');
  // Ein Wurf darf knapp danebengehen (Luftwiderstand, Restfehler beim Zielen).
  for (let i = 1; ; i += 1) {
    await press(RT);
    if (await until('Treffer bergab', `({ me }) => me.hits > ${foe.hits}`, 5000).catch((e) => { if (i === 3) throw e; return false; })) break;
    await until('Nächster Ball', '({ g }) => g.controller.ballReady()');
    await aim();
  }
  await done('Bergab getroffen (RT)');

  step = 'Fenster';
  await press(Y);
  await page.locator('.sng-bag').waitFor({ timeout: 8000 });
  await done('Beutel (Y)', 'beutel');
  await press(B);
  await dialogGone();
  await press(SELECT);
  await page.locator('[data-sng-map-go]').waitFor({ timeout: 8000 });
  await stick(0, 0, -0.6, 0.3);
  await page.waitForTimeout(300);
  await stick();
  await done('Karte (Select)', 'karte');
  await press(A);
  await dialogGone();
  await until('Marke von der Karte', '({ view }) => view.pings.length > 0', 6000);
  await press(DOWN);
  await page.locator('[data-hud-radial]').waitFor({ timeout: 8000 });
  await press(RIGHT);
  await done('Sätze (Steuerkreuz runter)', 'saetze');
  await press(A);
  await dialogGone();
  await press(LEFT);
  await done('Zeigen (Steuerkreuz links)', 'zeigen');

  step = 'Auftauen';
  await page.evaluate(() => window.__schneegestoeber.lage('auftauen'));
  await page.locator('[data-sng-prompt="Auftauen"]').waitFor({ timeout: 10_000 });
  await press(LT);
  await until('Auftauen mit LT', '({ view, me }) => view.own.every((f) => f.state === "up")', 30_000);
  await done('Auftauen (LT)', 'auftauen');

  step = 'Eule';
  await page.evaluate(() => window.__schneegestoeber.lage('eule'));
  await until('Eule', '({ me }) => me.state === "out"');
  await page.locator('[data-sng-prompt="Nächstes"]').waitFor({ timeout: 10_000 });
  await press(LT);
  await until('Eule bei einem Mitglied', '({ g, view }) => view.own.some((f) => f.id === g.store.spectate && f.state !== "out")', 6000);
  await done('Zuschauen als Eule (LT)', 'eule');

  step = 'Ergebnis';
  await page.evaluate(() => window.__schneegestoeber.lage('ende'));
  await until('Rundenende', '({ view }) => view.phase === "over"', 20_000);
  await page.locator('.hud-result, [data-hud-result]').first().waitFor({ timeout: 10_000 });
  await done('Ergebniskarte', 'ergebnis');
  await press(A);
  await until('Neue Runde', '({ view, me }) => view.phase !== "over" && me?.state === "ship"', 30_000);
  await done('Neue Runde (A)');
} catch (e) {
  errors.push(`${step}: ${e.message}`);
} finally {
  if (errors.length && pictures) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: path.join(pictures, 'fehler.png') }).catch(() => {});
  await browser.close();
  server?.close();
}
if (errors.length) {
  console.error(`Controller-Probe Schneegestöber fehlgeschlagen:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('Controller-Probe Schneegestöber bestanden.');
