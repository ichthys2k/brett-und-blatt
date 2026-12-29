// VR-Messung der Welten im Quest-Nachbau (HUD H3 #1806): startet `vite preview` für `apps/web/dist`, setzt den
// Quest-3-Nachbau IWER (aus node_modules, MIT, nicht im Bundle der Web-App) vor die Seite, öffnet `#/welt/<id>`, betritt
// VR über „In VR betreten“ und liest einige Sekunden lang `window.__hudXr`: HUD-Anteil je Auge (Zeichenaufrufe,
// Dreiecke, Lichter aus dem Szenengraphen) und die ganze Welt je Auge (`gl.info` geteilt durch zwei Ansichten).
// Bei Klötzchenland zusätzlich: Haltehand zum Gesicht (Handfächer erscheint), Y öffnet den Beutel, der Strahl des
// rechten Controllers wählt ein Feld und legt es auf den Leistenplatz. Die Bildrate sagt im Software-WebGL nichts über
// die Quest; Aufrufe, Dreiecke und Lichter schon (wie `apps/xr/test/leistung.mjs` für die Taverne).
//
//   corepack pnpm --filter @brett-und-blatt/web build
//   node scripts/welt-vr-messung.mjs [kloetzchenland] [gipfelhuepfer] [mutschelbach] [--kurs <gipfel-kurs>] [--json <datei>] [--bilder <ordner>]
//
// `mutschelbach` (Stadt, #2161) läuft ohne Server (`?allein=1`): Messung am Markt, in vier Blickrichtungen an mehreren Orten, mit
// offener Tafel „Sagen und Gesten“, Gehen mit dem linken Stick und „Benutzen“ am Spiegel (beendet die Sitzung).
// `WELT_STELLEN=markt,start` misst nur diese Orte.
//
// `schneegestoeber` (#2204) startet allein eine Runde und bedient sie ganz mit den Controllern: Deck, Absprung, Gleiten, Landen, Laufen,
// Wurf aus dem Schwung und mit dem Strahl (auch bergab), Karte, Beutel, Sätze, neue Runde, Ende der Sitzung; gemessen wird an mehreren Orten.
//
// Mit `--kurs` misst Gipfelhüpfer diesen Kurs statt des ersten (z. B. `--kurs dorfplatz`, #1851).
//
// `WELT_SUCHE='?start=x,z,y'` hängt etwas an die Adresse der Welt, z. B. für eine Höhle (#2230).
//
// Grenzen: HUD je Auge höchstens 8 Zeichenaufrufe, 2000 Dreiecke, 0 Lichter (Leitplanke 8); Welt je Auge in PERF_BUDGET
// (100 Aufrufe, 150 000 Dreiecke, 4 Lichter).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const optionValues = new Set([opt('--json'), opt('--bilder'), opt('--kurs')].filter(Boolean));
const gipfelCourse = opt('--kurs');
const worlds = args.filter((a) => !a.startsWith('--') && !optionValues.has(a));
if (worlds.length === 0) worlds.push('kloetzchenland', 'gipfelhuepfer');
const jsonOut = opt('--json');
const shotsDir = opt('--bilder');
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const HUD_BUDGET = { calls: 8, triangles: 2000, lights: 0 };
const PERF_BUDGET = { calls: 100, triangles: 150_000, lights: 4 };

// IWER liegt als Abhängigkeit von @react-three/xr (VR-App) im Arbeitsbereich.
const requireXr = createRequire(new URL('apps/xr/package.json', root));
const iwerPath = (() => {
  const reactXr = requireXr.resolve('@react-three/xr');
  const requireIwer = createRequire(reactXr);
  try {
    return join(requireIwer.resolve('iwer/package.json'), '..', 'build', 'iwer.min.js');
  } catch {
    const pmndrs = createRequire(requireIwer.resolve('@pmndrs/xr'));
    return join(pmndrs.resolve('iwer/package.json'), '..', 'build', 'iwer.min.js');
  }
})();
if (!existsSync(iwerPath)) throw new Error(`IWER nicht gefunden: ${iwerPath}`);

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => (addr && typeof addr !== 'string' ? resolve(addr.port) : reject(new Error('Kein freier Port.'))));
    });
    srv.on('error', reject);
  });
}

function resolveChromium() {
  if (process.env.RAUCHTEST_CHROMIUM) return process.env.RAUCHTEST_CHROMIUM;
  for (const c of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) if (existsSync(c)) return c;
  return undefined;
}

if (!existsSync(new URL('apps/web/dist/index.html', root))) throw new Error('apps/web/dist fehlt – vorher `corepack pnpm --filter @brett-und-blatt/web build`.');
const port = await getFreePort();
const base = `http://127.0.0.1:${port}/`;
const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const server = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: new URL('apps/web/', root), stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i += 1) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {
    // startet noch
  }
  await sleep(200);
}

const executablePath = resolveChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** Quaternion (x, y, z, w), die die Blickrichtung −z eines Controllers auf `dir` dreht (Gieren, dann Nicken). */
function aimQuat(dir) {
  const len = Math.hypot(...dir);
  const [dx, dy, dz] = dir.map((v) => v / len);
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.asin(dy);
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  // q = qYaw * qPitch (Reihenfolge YXZ)
  return [cy * sp, sy * cp, -sy * sp, cy * cp];
}

async function pose(page, hand, position, quat) {
  await page.evaluate(
    ([h, p, q]) => {
      const c = window.__iwer.controllers[h];
      c.position.set(p[0], p[1], p[2]);
      c.quaternion.set(q[0], q[1], q[2], q[3]);
    },
    [hand, position, quat],
  );
}

async function tap(page, hand, button) {
  await page.evaluate(([h, b]) => window.__iwer.controllers[h].updateButtonValue(b, 1), [hand, button]);
  await page.waitForTimeout(250);
  await page.evaluate(([h, b]) => window.__iwer.controllers[h].updateButtonValue(b, 0), [hand, button]);
  await page.waitForTimeout(250);
}

async function sample(page, n = 5, gap = 400) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    await page.waitForTimeout(gap);
    out.push(await page.evaluate(() => ({ hud: window.__hudXr, metrics: window.__worldContext?.metrics ?? null })));
  }
  return out;
}

function summarize(samples) {
  const s = samples.filter((x) => x.hud?.presenting);
  const max = (f) => Math.max(0, ...s.map(f));
  return {
    hudAufrufeJeAuge: max((x) => x.hud.hud.calls),
    hudDreieckeJeAuge: max((x) => x.hud.hud.triangles),
    hudLichter: max((x) => x.hud.hud.lights),
    hudObjekte: [...new Set(s.flatMap((x) => x.hud.hud.objects))],
    weltAufrufeJeAuge: max((x) => x.hud.perEye.calls),
    weltDreieckeJeAuge: max((x) => x.hud.perEye.triangles),
    weltLichter: max((x) => x.metrics?.lights ?? 0),
  };
}

function checkBudget(label, sum) {
  // `OHNEGRENZE=1`: nur ausgeben, nicht abbrechen (Vorher-Nachher-Messung, #2111).
  if (process.env.OHNEGRENZE === '1') {
    console.log(`${label}: Welt ${sum.weltAufrufeJeAuge} Aufrufe, ${sum.weltDreieckeJeAuge} Dreiecke, ${sum.weltLichter} Lichter je Auge; HUD ${sum.hudAufrufeJeAuge} Aufrufe`);
    return;
  }
  assert(sum.hudAufrufeJeAuge <= HUD_BUDGET.calls, `${label}: HUD ${sum.hudAufrufeJeAuge} Zeichenaufrufe je Auge (höchstens ${HUD_BUDGET.calls})`);
  assert(sum.hudDreieckeJeAuge <= HUD_BUDGET.triangles, `${label}: HUD ${sum.hudDreieckeJeAuge} Dreiecke je Auge (höchstens ${HUD_BUDGET.triangles})`);
  assert(sum.hudLichter <= HUD_BUDGET.lights, `${label}: HUD mit ${sum.hudLichter} Lichtern`);
  assert(sum.weltAufrufeJeAuge <= PERF_BUDGET.calls, `${label}: Welt ${sum.weltAufrufeJeAuge} Zeichenaufrufe je Auge (höchstens ${PERF_BUDGET.calls})`);
  assert(sum.weltDreieckeJeAuge <= PERF_BUDGET.triangles, `${label}: Welt ${sum.weltDreieckeJeAuge} Dreiecke je Auge`);
  assert(sum.weltLichter <= PERF_BUDGET.lights, `${label}: Welt mit ${sum.weltLichter} Lichtern`);
}

/** Stadt Mutschelbach (#2161): Stellen (x, z, Kameradrehung), an denen die Welt gemessen wird. */
const STADT_STELLEN = { start: null, markt: [0, 6], glockenlauf: [17, -21], minigolf: [-24, -78], golftor: [-11.3, -69], nordtor: [0, -66], nordstrasse: [0, -52], brettgasse: [-27, -27], portalplatz: [33, 33], mauer: [0, 70], umland: [0, 200], bruecke: [0, 258], bucht: [-55, 255], biber: [-95, 243], wiese: [45, 312], brueckenhaus: [-14, 248], rutsche: [-58, 254], seerosen: [-34, 262], steg: [40, 270], buche: [-222, -170], koehler: [-318, -240], sonne: [-232, 140], obst: [182, 104], horst: [426, 696], abflug: [415, 628], alb: [-234, 1060], pass: [-200, 1190], passhang: [-200, 1290], savanne: [-190, 1480], lager: [-168, 1700], wasserloch: [-118, 1810], elefanten: [-52, 1808], giraffen: [-262, 1810], affenfelsen: [-352, 1996], loewen: [-196, 2040], savanneost: [36, 2008], savannesued: [-100, 2276], nordpass: [20, -880], regenbruecke: [40, -1420], westschlucht: [-960, -245], bambus: [-1300, -266], ostschlucht: [1020, -250], wueste: [1400, -228], gratnw: [-800, -800], teiche: [-1150, 900], steppe: [1100, 1000], hoehlentor: [-78, 566], schrumpftor: [152, 118], hoehle: [3600, 14], hoehlendom: [3597, -6], grotte: [3618, -18], hoehlensee: [3581, -17], miniatur: [3600, 618], miniaturmitte: [3600, 600], miniaturteich: [3608, 592] };

/** Kopf um die Hochachse drehen (Grad). */
async function turnHead(page, deg) {
  await page.evaluate((d) => window.__iwer.quaternion.set(0, Math.sin((d * Math.PI) / 360), 0, Math.cos((d * Math.PI) / 360)), deg);
}

async function messeStadt(page, errors) {
  const result = { stellen: {}, fehler: errors };
  const info = () => page.evaluate(() => window.__mutschelInfo?.() ?? null);
  await page.waitForTimeout(3000);
  // `WELT_STELLEN=markt,start` misst nur diese Orte und lässt die Bedienprobe weg (schneller Vergleich).
  const nur = process.env.WELT_STELLEN?.split(',');
  for (const [name, stelle] of Object.entries(STADT_STELLEN)) {
    if (nur && !nur.includes(name)) continue;
    if (stelle) await page.evaluate(([x, z]) => window.__mutschelWarp(x, z, 0), stelle);
    await page.waitForTimeout(2500);
    const je = [];
    for (const deg of [0, 90, 180, 270]) {
      await turnHead(page, deg);
      await page.waitForTimeout(700);
      je.push(summarize(await sample(page, 2, 500)));
      if (deg === 0 || name === 'markt') await shot(page, `mutschelbach-${name}${deg ? `-${deg}` : ''}`);
    }
    await turnHead(page, 0);
    const max = { ...je[0] };
    for (const key of Object.keys(max)) if (typeof max[key] === 'number') max[key] = Math.max(...je.map((j) => j[key]));
    max.weltLichter = (await info())?.lights ?? 0;
    result.stellen[name] = max;
  }
  if (nur) return { ...result, mitTafel: Object.values(result.stellen)[0] };
  // Tore der Nebenwelten (#2258): Der Abzug führt hinein und zurück, die VR-Sitzung läuft weiter.
  result.tore = {};
  await pose(page, 'right', [0.2, 0.8, -0.2], [0, 0, 0, 1]);
  for (const [name, draussen, ruecktor] of [['hoehlen', [-72.4, 566], [3600, 23]], ['miniatur', [152, 124.6], [3600, 629]]]) {
    const durch = async (stelle, drinnen) => {
      await page.evaluate(([x, z]) => window.__mutschelWarp(x, z, 0), stelle);
      await page.waitForSelector('.mutschelbach-panel', { state: 'attached', timeout: 20_000 });
      await page.waitForTimeout(800);
      await tap(page, 'right', 'trigger');
      await page.waitForFunction((d) => (window.__mutschelPos()[0] > 3400) === d, drinnen, { timeout: 10_000 });
      await page.waitForTimeout(1500);
    };
    await durch(draussen, true);
    await shot(page, `mutschelbach-tor-${name}-drinnen`);
    await durch(ruecktor, false);
    const zurueck = await page.evaluate(() => window.__mutschelPos());
    assert(Math.hypot(zurueck[0] - draussen[0], zurueck[2] - draussen[1]) < 1.5, `Mutschelbach: nach ${name} nicht wieder am Tor (${zurueck})`);
    assert(await page.evaluate(() => window.__hudXr?.presenting === true), `Mutschelbach: VR endete am Tor ${name}`);
    result.tore[name] = 'hinein und zurück';
  }
  // Sagen und Gesten: linker Stick drücken öffnet die Tafel mit den festen Schnellsätzen.
  await page.evaluate(() => window.__mutschelWarp(0, 6, 0));
  await page.waitForTimeout(1500);
  await tap(page, 'left', 'thumbstick');
  await page.waitForFunction(() => window.__ortTafel?.id === 'sagen', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-sagen');
  await pressTafel(page, 'g:gruss');
  await page.waitForFunction(() => window.__ortTafel?.id === 'sagen-gruss', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-sagen-gruss');
  result.mitTafel = summarize(await sample(page, 3));
  result.mitTafel.weltLichter = (await info())?.lights ?? 0;
  // Ein Schnellsatz schließt die Tafel wieder.
  await pressTafel(page, 'p:0');
  await page.waitForFunction(() => !window.__ortTafel, null, { timeout: 10_000 });
  // Große Karte, „Wohin?“ und Stempelbuch als Tafeln: öffnen, bedienen, schließen.
  const warteTafel = async (id, bild) => {
    await page.waitForFunction((x) => window.__ortTafel?.id === x, id, { timeout: 10_000 });
    await page.waitForTimeout(1500);
    await shot(page, bild);
  };
  await tap(page, 'left', 'thumbstick');
  await page.waitForFunction(() => window.__ortTafel?.id === 'sagen', null, { timeout: 10_000 });
  await pressTafel(page, 'karte');
  await warteTafel('karte', 'mutschelbach-karte');
  result.mitKarte = summarize(await sample(page, 3));
  await pressTafel(page, 'k:weit');
  await page.waitForTimeout(2500);
  await shot(page, 'mutschelbach-karte-weit');
  await pressTafel(page, 'ziele');
  await warteTafel('ziele', 'mutschelbach-ziele');
  await pressTafel(page, 'karte');
  await warteTafel('karte', 'mutschelbach-karte-wieder');
  await pressTafel(page, 'buch');
  await warteTafel('stempelbuch', 'mutschelbach-stempelbuch');
  await pressTafel(page, 'stempel:buchenwald');
  await page.waitForTimeout(800);
  await pressTafel(page, 'stempel-weg');
  await page.waitForFunction(() => !window.__ortTafel, null, { timeout: 10_000 });
  await shot(page, 'mutschelbach-ziel-fahne');
  assert(await page.evaluate(() => window.__hudXr?.presenting === true), 'Mutschelbach: VR endete an Karte oder Stempelbuch');
  // Gehen: linker Stick nach vorn; die Figur (Punkt der Minikarte) muss sich bewegen.
  const lage = () => page.evaluate(() => window.__mutschelPos());
  const vorher = await lage();
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
  const nachher = await lage();
  result.gegangenMeter = Math.round(Math.hypot(nachher[0] - vorher[0], nachher[2] - vorher[2]) * 10) / 10;
  assert(result.gegangenMeter > 1, `Mutschelbach: die Figur ist mit dem Stick nicht gegangen (${result.gegangenMeter} m)`);
  // Greifenflug: am Horst öffnet der Abzug die Flugziele, der Greif trägt durch die Luft; die Schnellreise bricht ab.
  await page.evaluate(() => window.__mutschelWarp(-26, 33, 0));
  await page.waitForSelector('.mutschelbach-panel[aria-label^="Greifenhorst"]', { state: 'attached', timeout: 20_000 });
  await pose(page, 'right', [0.2, 0.8, -0.2], [0, 0, 0, 1]);
  await page.waitForTimeout(800);
  await tap(page, 'right', 'trigger');
  await page.waitForFunction(() => window.__ortTafel?.id === 'greif-stadt', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-greif-ziele');
  await pressTafel(page, 'flug:wueste');
  const start = await lage();
  result.flug = [];
  for (let i = 0; i < 3; i += 1) {
    await page.waitForTimeout(5000);
    result.flug.push(summarize(await sample(page, 2, 400)));
    await shot(page, `mutschelbach-greif-flug-${i + 1}`);
  }
  const oben = await lage();
  assert(Math.hypot(oben[0] - start[0], oben[2] - start[2]) > 30 && oben[1] > start[1] + 5, `Mutschelbach: der Greif fliegt nicht (${start} → ${oben})`);
  await tap(page, 'left', 'thumbstick');
  await page.waitForFunction(() => window.__ortTafel?.id === 'sagen', null, { timeout: 10_000 });
  // Die Tafel reist mit: Sie ist auch nach zwei Sekunden Flug noch mit dem Strahl zu treffen.
  await page.waitForTimeout(2000);
  await shot(page, 'mutschelbach-greif-tafel');
  await pressTafel(page, 'reise');
  await page.waitForFunction(() => window.__ortTafel?.id === 'reise-stadt', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-reise');
  await pressTafel(page, 'reise:markt');
  await page.waitForTimeout(2000);
  const gereist = await lage();
  assert(gereist[1] < 5 && Math.hypot(gereist[0], gereist[2]) < 40, `Mutschelbach: Schnellreise zum Markt aus dem Flug ging nicht (${gereist})`);
  // Benutzen am Spiegel (Kirchviertel): die Sitzung endet, dann öffnet sich dasselbe Fenster wie am Bildschirm.
  await page.evaluate(() => window.__mutschelWarp(33, -7, 0));
  await page.waitForSelector('.mutschelbach-panel', { state: 'attached', timeout: 20_000 });
  result.ort = await page.locator('.mutschelbach-panel').getAttribute('aria-label');
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-ort');
  // „Mehr“ im Ereignisband (mit dem Strahl) öffnet die Orts-Tafel.
  assert(await scanFor(page, (r) => r === 'ort:1'), 'Mutschelbach: „Mehr“ im Ereignisband nicht gefunden');
  await tap(page, 'right', 'trigger');
  await page.waitForFunction(() => window.__ortTafel?.id?.startsWith('ort-'), null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await shot(page, 'mutschelbach-ort-tafel');
  await pressTafel(page, 'zu');
  await page.waitForFunction(() => !window.__ortTafel, null, { timeout: 10_000 });
  // Abzug neben den Tafeln benutzt den Ort.
  await pose(page, 'right', [0.2, 0.8, -0.2], [0, 0, 0, 1]);
  await page.waitForTimeout(800);
  await tap(page, 'right', 'trigger');
  await page.waitForFunction(() => !document.querySelector('[data-world-vr="aktiv"]') && window.__iwer.activeSession === undefined, null, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  if (shotsDir) await page.screenshot({ path: join(shotsDir, 'mutschelbach-nach-benutzen.png') });
  result.nachBenutzen = await page.evaluate(() => ({ hash: location.hash, dialoge: [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label') ?? d.textContent.slice(0, 40)) }));
  return result;
}

/** Orte (`LAGEN`), an denen Schneegestöber in vier Blickrichtungen gemessen wird. */
const SCHNEE_LAGEN = ['strasse', 'haus', 'turm', 'ruine', 'wald', 'wasserfall', 'feld', 'fangen'];

async function messeSchnee(page, errors) {
  const result = { stellen: {}, fehler: errors };
  // Leicht gesenkter Blick wie im Spiel. Genau waagerecht über einem Gitterpunkt des Geländes malt das Software-WebGL eine Kachel schwarz.
  const schau = (deg, down = 6) => page.evaluate(([y, p]) => {
    const [cy, sy, cp, sp] = [Math.cos(y), Math.sin(y), Math.cos(p), Math.sin(p)];
    window.__iwer.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
  }, [(deg * Math.PI) / 360, (-down * Math.PI) / 360]);
  const me = () => page.evaluate(() => {
    const { store } = window.__schneegestoeber;
    const f = store.view?.own.find((o) => o.id === store.me);
    return f ? { state: f.state, x: f.x, y: f.y, z: f.z, balls: f.balls, phase: store.view.phase } : null;
  });
  const until = (state, timeout) =>
    page.waitForFunction((want) => {
      const { store } = window.__schneegestoeber;
      return store.view?.own.find((o) => o.id === store.me)?.state === want;
    }, state, { timeout });
  const messen = async (name, turns = [0]) => {
    const je = [];
    for (const deg of turns) {
      await schau(deg);
      await page.waitForTimeout(500);
      je.push(summarize(await sample(page, 2, 400)));
    }
    await schau(0);
    const max = { ...je[0] };
    for (const key of Object.keys(max)) if (typeof max[key] === 'number') max[key] = Math.max(...je.map((j) => j[key]));
    result.stellen[name] = max;
    await page.waitForTimeout(300);
    await shot(page, `schneegestoeber-${name}.jpg`);
  };
  // Würfe mitschreiben: Was die Hand auslöst, geht als gewöhnlicher Wurf in die Runde.
  await page.evaluate(() => {
    const { controller } = window.__schneegestoeber;
    window.__wuerfe = [];
    const real = controller.throwBall.bind(controller);
    controller.throwBall = (aim) => {
      window.__wuerfe.push(aim);
      real(aim);
    };
  });
  await until('ship', 20_000);
  await schau(0);
  await messen('deck', [0, 90, 180, 270]);
  await tap(page, 'right', 'a-button');
  await until('gliding', 15_000);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
  await page.waitForTimeout(2000);
  await messen('gleiten', [0, 90, 180, 270]);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
  await until('up', 120_000);
  await messen('gelandet');
  // Gehen und in Schritten drehen.
  const vorher = await me();
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
  const nachher = await me();
  result.gegangenMeter = Math.round(Math.hypot(nachher.x - vorher.x, nachher.z - vorher.z) * 10) / 10;
  assert(result.gegangenMeter > 1, `Schneegestöber: nicht gegangen (${result.gegangenMeter} m)`);
  const yaw = () => page.evaluate(() => window.__schneegestoeber.controller.yaw);
  const yaw0 = await yaw();
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 1, 0));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
  await page.waitForTimeout(300);
  result.drehschrittGrad = Math.round((((await yaw()) - yaw0) * 180) / Math.PI);
  assert(result.drehschrittGrad > 10, `Schneegestöber: Stick rechts dreht nicht nach rechts (${result.drehschrittGrad}°)`);

  // Schwung: Griff halten, Hand in 0,25 s nach vorn oben führen, loslassen.
  await page.evaluate(() => window.__schneegestoeber.lage('fangen'));
  await page.waitForTimeout(1500);
  // Der Übungswurf und die Bots sollen die Probe nicht beenden: Während der Messung bleibt die Figur warm und hat Bälle.
  await page.evaluate(() => {
    let voll = false;
    window.__warm = setInterval(() => {
      const { hostRef, store } = window.__schneegestoeber;
      const f = hostRef.current?.state.figures.find((o) => o.id === store.me);
      if (f?.state === 'up') Object.assign(f, { warmth: 3, balls: voll && f.balls > 1 ? f.balls : 12 });
      voll = true;
    }, 200);
  });
  await page.waitForTimeout(600);
  const wirf = (dir, button) => page.evaluate(([d, b]) => new Promise((done) => {
    const c = window.__iwer.controllers.right;
    const start = [0.2, 1.4, -0.1];
    c.position.set(...start);
    c.updateButtonValue(b, 1);
    setTimeout(() => {
      const t0 = performance.now();
      const id = setInterval(() => {
        const t = Math.min(0.25, (performance.now() - t0) / 1000);
        c.position.set(start[0] + d[0] * t, start[1] + d[1] * t, start[2] + d[2] * t);
        if (t < 0.25) return;
        clearInterval(id);
        c.updateButtonValue(b, 0);
        setTimeout(done, 600);
      }, 5);
    }, 500);
  }), [dir, button]);
  const wurf = async (name, tun) => {
    // Nach einem Wurf ist die Hand kurz nicht bereit.
    await page.waitForFunction(() => window.__schneegestoeber.controller.ballReady(), null, { timeout: 10_000 });
    const n = await page.evaluate(() => window.__wuerfe.length);
    const baelle = (await me()).balls;
    await tun();
    await page.waitForFunction((k) => window.__wuerfe.length > k, n, { timeout: 5_000 }).catch(() => undefined);
    const alle = await page.evaluate((k) => window.__wuerfe.slice(k), n);
    assert(alle.length === 1, `Schneegestöber: ${name} löst ${alle.length} Würfe aus`);
    await page.waitForTimeout(500);
    const aim = { ...alle[0], blick: await yaw(), verbraucht: baelle - (await me()).balls };
    assert(aim.verbraucht === 1, `Schneegestöber: ${name} verbraucht ${aim.verbraucht} Bälle`);
    result.wuerfe = { ...result.wuerfe, [name]: aim };
    return aim;
  };
  const differenz = (a) => Math.abs(Math.atan2(Math.sin(a.yaw - a.blick), Math.cos(a.yaw - a.blick)));
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('squeeze', 1));
  await pose(page, 'right', [0.15, 1.45, -0.45], [0, 0, 0, 1]);
  await page.waitForTimeout(900);
  await shot(page, 'schneegestoeber-ball-in-der-hand.jpg');
  // Ruhig losgelassen steckt der Griff den Ball zurück.
  await page.evaluate(() => {
    window.__wuerfe.length = 0;
    window.__iwer.controllers.right.updateButtonValue('squeeze', 0);
  });
  await page.waitForTimeout(700);
  assert((await page.evaluate(() => window.__wuerfe.length)) === 0, 'Schneegestöber: Griff ruhig losgelassen wirft');
  const vorn = await wurf('griff-vorn', () => wirf([0, 2, -5], 'squeeze'));
  assert(differenz(vorn) < 0.35 && vorn.pitch > 0.15 && vorn.power > 0.4, `Schneegestöber: Schwung nach vorn falsch (${JSON.stringify(vorn)})`);
  const seite = await wurf('abzug-rechts', () => wirf([5, 1, 0], 'trigger'));
  assert(Math.abs(differenz(seite) - Math.PI / 2) < 0.35, `Schneegestöber: Schwung nach rechts falsch (${JSON.stringify(seite)})`);
  await pose(page, 'right', [0.2, 1.3, -0.3], [0, 0, 0, 1]);
  const strahl = await wurf('strahl', async () => {
    await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 1));
    await page.waitForTimeout(900);
    await shot(page, 'schneegestoeber-zielen.jpg');
    await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 0));
    await page.waitForTimeout(500);
  });
  assert(differenz(strahl) < 0.2 && strahl.power === 1, `Schneegestöber: Strahlwurf falsch (${JSON.stringify(strahl)})`);

  // Bergab: dieselben zwei Würfe nach unten (Hand 45° geneigt).
  const runter = await wurf('griff-hinunter', () => wirf([0, -3.6, -3.6], 'squeeze'));
  assert(runter.pitch < -0.6, `Schneegestöber: Schwung nach unten wirft nicht nach unten (${JSON.stringify(runter)})`);
  await pose(page, 'right', [0.2, 1.3, -0.3], [-Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8)]);
  const steil = await wurf('strahl-hinunter', async () => {
    await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 1));
    await page.waitForTimeout(900);
    await shot(page, 'schneegestoeber-bergab.jpg');
    await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 0));
    await page.waitForTimeout(500);
  });
  assert(steil.pitch < -0.5 && steil.pitch > -0.9, `Schneegestöber: Strahl nach unten falsch (${JSON.stringify(steil)})`);

  // Tafeln: Karte mit dem Strahl, Beutel (Y), Sätze (Stick links drücken).
  await schau(0);
  await page.evaluate(() => {
    window.__marken = [];
    const { controller } = window.__schneegestoeber;
    const real = controller.pickOnMap.bind(controller);
    controller.pickOnMap = (at) => {
      window.__marken.push(at);
      real(at);
    };
  });
  let karte = null;
  // Die Karte liegt links, 16° unter der Blicklinie, im gedrehten Raum der Sitzung (nach dem Drehschritt noch weiter links): absuchen.
  for (let side = -100; side <= 45 && karte !== 'karte'; side += 5) {
    const [a, b] = [(16 * Math.PI) / 180, (side * Math.PI) / 180];
    await aimAt(page, [Math.sin(b) * Math.cos(a) * 1.3, 1.6 - Math.sin(a) * 1.3, -Math.cos(b) * Math.cos(a) * 1.3]);
    karte = await page.evaluate(() => window.__hudXr.hover.find((h) => h.hand === 'right')?.region ?? null);
  }
  assert(karte === 'karte', 'Schneegestöber: Karte mit dem Strahl nicht gefunden');
  const wuerfeVorher = await page.evaluate(() => window.__wuerfe.length);
  await tap(page, 'right', 'trigger');
  await page.waitForTimeout(500);
  result.karte = await page.evaluate(() => window.__marken);
  assert(result.karte.length === 1, 'Schneegestöber: Abzug auf der Karte setzt keine Marke');
  assert((await page.evaluate(() => window.__wuerfe.length)) === wuerfeVorher, 'Schneegestöber: Abzug auf der Karte wirft');
  await shot(page, 'schneegestoeber-karte.jpg');
  await pose(page, 'right', [0.2, 0.8, -0.2], [0, 0, 0, 1]);
  for (const [button, open, name] of [['y-button', 'bag', 'beutel'], ['thumbstick', 'radial', 'saetze']]) {
    await tap(page, 'left', button);
    await page.waitForFunction((o) => window.__hudXr?.open === o, open, { timeout: 5_000 });
    await messen(name);
    await tap(page, 'left', button);
    await page.waitForFunction(() => window.__hudXr?.open === null, null, { timeout: 5_000 });
  }
  // Haltehand heben und zum Gesicht drehen: Die Leiste erscheint an der Hand.
  const hand = [-0.16, 1.36, -0.3];
  const tilt = Math.atan2(0 - hand[2], 1.6 - hand[1]);
  await pose(page, 'left', hand, [Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)]);
  await page.waitForFunction(() => window.__hudXr?.handBar === 'hand', null, { timeout: 5_000 });
  await messen('leiste');
  await schau(0, 30);
  await page.waitForTimeout(600);
  await shot(page, 'schneegestoeber-leiste.jpg');
  await schau(0);
  await pose(page, 'left', [-0.2, 0.8, -0.2], [0, 0, 0, 1]);
  // X formt; ein Schritt zur Seite ist dafür nicht nötig.
  await tap(page, 'left', 'x-button');
  await page.waitForTimeout(400);
  result.formen = await page.evaluate(() => window.__schneegestoeber.controller.packing);
  assert(result.formen, 'Schneegestöber: X formt keine Bälle');
  await tap(page, 'left', 'x-button');

  for (const lage of SCHNEE_LAGEN) {
    await page.evaluate((l) => window.__schneegestoeber.lage(l), lage);
    await page.waitForTimeout(3500);
    await messen(lage, [0, 90, 180, 270]);
  }
  // Auftauen mit dem Abzug links.
  await page.evaluate(() => window.__schneegestoeber.lage('auftauen'));
  await page.waitForTimeout(1500);
  if (!(await page.evaluate(() => window.__schneegestoeber.controller.thawing))) await tap(page, 'left', 'trigger');
  result.auftauen = await page.evaluate(() => window.__schneegestoeber.controller.thawing);
  await messen('auftauen');
  for (const lage of ['fahrt', 'eingeschneit', 'eule']) {
    await page.evaluate((l) => window.__schneegestoeber.lage(l), lage);
    await page.waitForTimeout(2500);
    await messen(lage);
  }
  await page.evaluate(() => clearInterval(window.__warm));
  // Rundenende: Ergebnis als Tafel; „Neue Runde“ lässt die Sitzung laufen.
  await page.evaluate(() => window.__schneegestoeber.lage('ende'));
  await page.waitForFunction(() => window.__ortTafel?.id === 'vr-ergebnis', null, { timeout: 20_000 });
  await messen('ergebnis');
  await pressTafel(page, 'result:again');
  await page.waitForFunction(() => window.__schneegestoeber.store.view?.phase !== 'over', null, { timeout: 10_000 });
  await page.waitForTimeout(3000);
  assert(await page.evaluate(() => window.__hudXr?.presenting === true && window.__iwer.activeSession !== undefined), 'Schneegestöber: Sitzung endete mit der neuen Runde');
  result.neueRunde = 'Sitzung läuft weiter';
  await shot(page, 'schneegestoeber-neue-runde.jpg');
  // Ende: Die Ansicht am Bildschirm ist wieder wie vorher.
  await page.evaluate(() => window.__iwer.activeSession.end());
  await page.waitForFunction(() => !window.__schneegestoeber.store.inside, null, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  if (shotsDir) await page.screenshot({ path: join(shotsDir, 'schneegestoeber-nach-vr.jpg'), type: 'jpeg', quality: 80 });
  return result;
}

/** Bild der Leinwand (der Nachbau zeichnet die Sicht der Brille hinein), auf Wunsch mit gesenktem Blick (Grad). */
async function shot(page, name, lookDown = 0) {
  if (!shotsDir) return;
  if (lookDown) {
    await page.evaluate((deg) => window.__iwer.quaternion.set(-Math.sin((deg * Math.PI) / 360), 0, 0, Math.cos((deg * Math.PI) / 360)), lookDown);
    await page.waitForTimeout(500);
  }
  const clip = await page.evaluate(() => {
    // Der Nachbau hängt die Leinwand der Sitzung in seine eigene Hülle um.
    const r = (document.querySelector('[data-webxr_runtime] canvas') ?? document.querySelector('[data-world-stage] canvas[data-engine]') ?? document.querySelector('[data-world-stage] canvas') ?? document.querySelector('.mutschelbach-stage canvas[data-engine]'))?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
  });
  await page.screenshot({ path: join(shotsDir, name.endsWith('.jpg') ? name : `${name}.png`), ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 85 } : {}), ...(clip ? { clip } : {}) });
  if (lookDown) {
    await page.evaluate(() => window.__iwer.quaternion.set(0, 0, 0, 1));
    await page.waitForTimeout(300);
  }
}

const SPOT = [0.18, 1.25, -0.25];

/** Strahl rechts auf den Punkt `p` (Tracking-Raum) richten und eine Beschwerde-freie Pause lassen. */
async function aimAt(page, p) {
  await pose(page, 'right', SPOT, aimQuat([p[0] - SPOT[0], p[1] - SPOT[1], p[2] - SPOT[2]]));
  await page.waitForTimeout(220);
}

/** Mitte des Feldes `id` der Ort-Tafel in Metern des Tracking-Raums (Tafel liegt in der x-y-Ebene, Lage `yaw`, `pitch`, Reihenfolge YXZ). */
async function cellPoint(page, id) {
  const t = await page.evaluate(() => window.__ortTafel ?? null);
  if (!t) return null;
  const c = t.cells.find((x) => x.id === id);
  if (!c) return null;
  const lx = c.x + c.w / 2 - t.width / 2;
  const ly = t.height / 2 - (c.y + c.h / 2);
  const cp = Math.cos(t.pose.pitch), sp = Math.sin(t.pose.pitch), cy = Math.cos(t.pose.yaw), sy = Math.sin(t.pose.yaw);
  // Rx(pitch) auf (lx, ly, 0), dann Ry(yaw)
  const x1 = lx, y1 = ly * cp, z1 = ly * sp;
  // Die Tafel liegt im Szenenraum, der Strahl im Tracking-Raum: Kopf abziehen und um die Körperdrehung beim Legen zurückdrehen
  // (der Nachbau schaut geradeaus; im Greifenflug ist der Körper in Flugrichtung gedreht).
  const hv = await page.evaluate(() => [0, 1, 2].map((i) => window.__iwer.position.vec3[i]));
  const d = [t.pose.position[0] + x1 * cy + z1 * sy - t.head.x, t.pose.position[1] + y1 - t.head.y, t.pose.position[2] - x1 * sy + z1 * cy - t.head.z];
  const [ch, sh] = [Math.cos(t.head.yaw), Math.sin(t.head.yaw)];
  return [hv[0] + d[0] * ch - d[2] * sh, hv[1] + d[1], hv[2] + d[0] * sh + d[2] * ch];
}

/** Ein Feld der Ort-Tafel mit dem Strahl anwählen und den Abzug drücken; wirft, wenn der Strahl es nicht trifft. */
async function pressTafel(page, id) {
  const p = await cellPoint(page, id);
  assert(p, `Ort-Tafel: Feld ${id} fehlt`);
  let region = null;
  await aimAt(page, p);
  // Im Software-WebGL dauert ein Bild lange: bis zu 4 s auf den Treffer warten.
  for (let i = 0; i < 16 && region !== id; i += 1) {
    await page.waitForTimeout(250);
    region = await page.evaluate(() => window.__hudXr.hover.find((h) => h.hand === 'right')?.region ?? null);
  }
  assert(region === id, `Ort-Tafel: Strahl trifft ${region} statt ${id} (Ziel ${JSON.stringify(p)}, Tafel ${JSON.stringify(await page.evaluate(() => window.__ortTafel && { pose: window.__ortTafel.pose, h: window.__ortTafel.height, texts: window.__ortTafel.cells.filter((c) => c.kind === 'text').map((c) => c.label), close: window.__ortTafel.cells.find((c) => c.id === 'close') }))})`);
  await tap(page, 'right', 'trigger');
}

const tafelTexts = (page) => page.evaluate(() => (window.__ortTafel?.cells ?? []).filter((c) => c.kind === 'text' || c.kind === 'field').map((c) => c.label));
const euros = (text) => [...text.matchAll(/(\d+),(\d{2}) €/g)].map((m) => Number(m[1]) * 100 + Number(m[2]));

/** Sucht mit dem Strahl über das Blickfeld, bis ein Bereich mit `test` getroffen wird (z. B. der Knopf im Ereignisband). */
async function scanFor(page, test) {
  // Erst der Bereich, in dem die Anzeige-Tafel liegt (Ich-Ansicht: rechts, leicht unter der Augenlinie), dann das ganze Feld.
  for (const [p0, p1, ps, s0, s1, ss] of [[-8, 24, 4, -5, 40, 4], [-10, 45, 6, -45, 45, 7]]) {
    for (let pitch = p0; pitch <= p1; pitch += ps) {
      for (let side = s0; side <= s1; side += ss) {
        const a = (pitch * Math.PI) / 180, b = (side * Math.PI) / 180;
        await aimAt(page, [SPOT[0] + Math.sin(b) * Math.cos(a) * 1.2, 1.6 - Math.sin(a) * 1.2, SPOT[2] - Math.cos(b) * Math.cos(a) * 1.2]);
        await page.waitForTimeout(80);
        const region = await page.evaluate(() => window.__hudXr.hover.find((h) => h.hand === 'right')?.region ?? null);
        if (region && test(region)) return region;
      }
    }
  }
  return null;
}

/**
 * Rätsel-Truhe und Brezelstand in VR (Refs #1770, #1769): Start neben der Truhe, Knopf im Ereignisband, Tafel erscheint raumfest;
 * Zahlenschloss bedienen (falsche Antwort, Schloss, Rädchen) und am Stand eine Kundin ganz bedienen (Summe, Wechselgeld aus Münzen
 * und Scheinen). Gemessen wird das HUD mit offener Tafel.
 */
async function orteInVr(browser, base, ego) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => Object.defineProperty(navigator, 'xr', { value: undefined, writable: true, configurable: true }));
  await page.addInitScript({ path: iwerPath });
  await page.addInitScript(() => {
    const device = new window.IWER.XRDevice(window.IWER.metaQuest3);
    device.installRuntime();
    window.__iwer = device;
  });
  // Seit #1974 beginnt die Sitzung in der Ich-Ansicht; das Diorama (Tisch) wählt die Geräte-Einstellung vorab. Das
  // Weltmenü ist in der Sitzung zu (sein Öffnen beendete sie, in der Brille sieht man es nicht).
  if (!ego) await page.addInitScript(() => window.localStorage.setItem('brett-und-blatt:welt-vr-gehen', JSON.stringify({ view: 'diorama' })));
  const out = { ego, errors };
  const open = async (start, aktionPattern) => {
    await page.goto(`${base}#/welt/kloetzchenland?start=${start}`);
    await page.reload();
    await page.locator('[data-world-stage="kloetzchenland"] canvas').first().waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 30_000 });
    // Seit G1 (#1966) steht „In VR betreten“ im Weltmenü (Abschnitt Kamera).
    await page.locator('[data-hud-world-menu-open]').first().click();
    await page.locator('[data-world-vr="bereit"]').click();
    await page.waitForFunction(() => window.__hudXr?.presenting === true, null, { timeout: 30_000 });
    await page.waitForFunction((want) => window.__hudXr?.view === want, ego ? 'ego' : 'diorama', { timeout: 5_000 });
    await pose(page, 'left', [-0.2, 0.8, -0.2], [0, 0, 0, 1]);
    await page.waitForTimeout(2500);
    const region = await scanFor(page, (r) => aktionPattern.test(r));
    if (!region) await shot(page, `fehler-orte-${ego ? 'ego' : 'dio'}`);
    assert(region, `Orte (${start}): Knopf im Ereignisband nicht gefunden`);
    await tap(page, 'right', 'trigger');
    await page.waitForFunction(() => window.__ortTafel?.id, null, { timeout: 5_000 });
    await page.waitForTimeout(600);
  };
  try {
    // Rätsel-Truhe
    await open('9,9', /^ort:\d+$/);
    await shot(page, ego ? 'vr-truhe-ego-1.jpg' : 'vr-truhe-1.jpg');
    out.truhe = { id: await page.evaluate(() => window.__ortTafel.id), texte: await tafelTexts(page) };
    if (ego) {
      // Ich-Ansicht: der Bezugsraum wird mit der Figur gedreht; hier nur Lage und HUD messen, bedient wird am Tisch.
      out.truheHud = summarize(await sample(page, 3));
      checkBudget('Truhe-Tafel (Ich-Ansicht)', out.truheHud);
      return out;
    }
    await pressTafel(page, 'k:4');
    await pressTafel(page, 'k:ok');
    await page.waitForTimeout(300);
    out.truhe.nachFalsch = await tafelTexts(page);
    assert(out.truhe.nachFalsch.some((t) => /Noch nicht/.test(t)), 'Truhe: kein freundlicher Hinweis nach falscher Antwort');
    await shot(page, ego ? 'vr-truhe-ego-2.jpg' : 'vr-truhe-2.jpg');
    await pressTafel(page, 'tolock');
    await pressTafel(page, 'w:0:up');
    await pressTafel(page, 'w:1:down');
    await pressTafel(page, 'open');
    await page.waitForTimeout(300);
    out.truhe.nachSchloss = await tafelTexts(page);
    await shot(page, ego ? 'vr-truhe-ego-3.jpg' : 'vr-truhe-3.jpg');
    out.truheHud = summarize(await sample(page, 3));
    checkBudget(`Truhe-Tafel (${ego ? 'Ego' : 'Diorama'})`, out.truheHud);
    await pressTafel(page, 'close');
    await page.waitForFunction(() => !window.__ortTafel, null, { timeout: 3_000 });
  } finally {
    await context.close();
  }
  return out;
}

async function standInVr(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => Object.defineProperty(navigator, 'xr', { value: undefined, writable: true, configurable: true }));
  await page.addInitScript({ path: iwerPath });
  await page.addInitScript(() => {
    const device = new window.IWER.XRDevice(window.IWER.metaQuest3);
    device.installRuntime();
    window.__iwer = device;
  });
  // Bedient wird am Tisch (Diorama), wie bei den Orten.
  await page.addInitScript(() => window.localStorage.setItem('brett-und-blatt:welt-vr-gehen', JSON.stringify({ view: 'diorama' })));
  const out = { errors };
  try {
    await page.goto(`${base}#/welt/kloetzchenland?start=17,13`);
    await page.reload();
    await page.locator('[data-world-stage="kloetzchenland"] canvas').first().waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 30_000 });
    // Seit G1 (#1966) steht „In VR betreten“ im Weltmenü (Abschnitt Kamera).
    await page.locator('[data-hud-world-menu-open]').first().click();
    await page.locator('[data-world-vr="bereit"]').click();
    await page.waitForFunction(() => window.__hudXr?.presenting === true, null, { timeout: 30_000 });
    await pose(page, 'left', [-0.2, 0.8, -0.2], [0, 0, 0, 1]);
    await page.waitForTimeout(2500);
    const region = await scanFor(page, (r) => /^ort:\d+$/.test(r));
    assert(region, 'Stand: Knopf im Ereignisband nicht gefunden');
    await tap(page, 'right', 'trigger');
    await page.waitForFunction(() => window.__ortTafel?.id === 'kasse', null, { timeout: 5_000 });
    await page.waitForTimeout(600);
    await shot(page, 'vr-stand-1.jpg');
    const texts = await tafelTexts(page);
    const wares = euros(texts.find((t) => /€/.test(t)) ?? '');
    const total = wares.reduce((a, b) => a + b, 0);
    assert(total > 0, `Stand: keine Preise gelesen (${texts.join(' | ')})`);
    const typed = `${Math.floor(total / 100)},${String(total % 100).padStart(2, '0')}`;
    for (const ch of typed) await pressTafel(page, `k:${ch}`);
    await shot(page, 'vr-stand-2.jpg');
    await pressTafel(page, 'k:ok');
    await page.waitForTimeout(300);
    const change = await tafelTexts(page);
    const [, paid] = euros(change.find((t) => /zahlt/.test(t)) ?? '');
    assert(paid > total, `Stand: kein Bezahlbetrag (${change.join(' | ')})`);
    let rest = paid - total;
    for (const u of [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]) {
      while (rest >= u) {
        await pressTafel(page, `u:${u}`);
        rest -= u;
      }
    }
    await shot(page, 'vr-stand-3.jpg');
    out.standHud = summarize(await sample(page, 3));
    checkBudget('Kasse-Tafel', out.standHud);
    await pressTafel(page, 'give');
    await page.waitForTimeout(300);
    out.danach = await tafelTexts(page);
    assert(out.danach.some((t) => /Danke/.test(t)), `Stand: kein Dank (${out.danach.join(' | ')})`);
    await shot(page, 'vr-stand-4.jpg');
    await pressTafel(page, 'next');
    await page.waitForTimeout(300);
    out.gespeichert = await page.evaluate(() => window.localStorage.getItem('brett-und-blatt:brezelstand'));
    assert(JSON.parse(out.gespeichert).served === 1, `Stand: Kundschaft nicht gezählt (${out.gespeichert})`);
  } finally {
    await context.close();
  }
  return out;
}

const results = {};
try {
  for (const world of worlds) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|klaenge|\.mp3|WebSocket|rooms\/open|favicon/i.test(m.text())) errors.push(`console.error: ${m.text()}`);
    });
    await page.addInitScript(() => {
      // Neuere Chromium-Fassungen bringen ein eigenes navigator.xr ohne VR mit; dann überspringt sich der Nachbau.
      Object.defineProperty(navigator, 'xr', { value: undefined, writable: true, configurable: true });
    });
    await page.addInitScript({ path: iwerPath });
    await page.addInitScript(() => {
      const device = new window.IWER.XRDevice(window.IWER.metaQuest3);
      device.installRuntime();
      window.__iwer = device;
    });
    if (world === 'kloetzchenland' && process.env.KENNEYKLOTZ === '1') {
      // Kenney-Stil des Geländes (K6 #1851; wirkt nur, wenn `kenneyGelaende` der Variante wieder an ist): `KENNEYKLOTZ=1 node scripts/welt-vr-messung.mjs kloetzchenland`.
      await page.addInitScript(() => window.localStorage.setItem('brett-und-blatt:kenneyklotz', '1'));
    }
    if (world === 'kloetzchenland') {
      // Ein gefüllter Beutel (altes Format v: 1, wird ins Inventarbuch übernommen), damit die Beutel-Tafel Felder hat.
      await page.addInitScript(() => {
        if (!window.localStorage.getItem('brett-und-blatt:inventar')) {
          window.localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: { holz: 12, planken: 6, fachwerk: 5, glas: 3, sand: 7, erde: 9, backstein: 4 } }));
        }
      });
    }
    // Die Stadt hat eine eigene Bühne ohne `data-world-stage`/`__worldContext` und braucht mit `?allein=1` keinen Server.
    const stadt = world === 'mutschelbach';
    await page.goto(`${base}#/welt/${world}${stadt ? '?allein=1' : (process.env.WELT_SUCHE ?? '')}`);
    // Schneegestöber beginnt mit der Aufstellung; dort ist `__worldContext` eine Funktion.
    const schnee = world === 'schneegestoeber';
    // Zu zweit, damit Auftauen und Zuschauen als Eule zu sehen sind.
    if (schnee) await page.getByText('Zu zweit', { exact: true }).click();
    if (schnee) await page.locator('[data-action="start-round"]:not([disabled])').click({ timeout: 60_000 });
    await page.locator(stadt ? '.mutschelbach-stage canvas' : `[data-world-stage="${world}"] canvas`).first().waitFor({ timeout: 30_000 });
    await page.waitForFunction((s) => (s ? Boolean(window.__mutschelInfo?.().triangles > 20_000) : ((typeof window.__worldContext === 'function' ? window.__worldContext() : window.__worldContext)?.tick ?? 0) > 5), stadt, { timeout: 90_000 });
    if (world === 'gipfelhuepfer' && gipfelCourse) {
      await page.locator('[data-hud-world-menu-open]').first().click();
      await page.locator(`[data-course-btn="${gipfelCourse}"]`).first().click();
      if (await page.locator('[role="dialog"][aria-modal="true"]').first().isVisible().catch(() => false)) await page.keyboard.press('Escape');
      await page.locator(`[data-world-stage][data-course="${gipfelCourse}"]`).waitFor({ timeout: 20_000 });
      await page.waitForTimeout(4_000);
    }
    // Seit G1 (#1966) steht „In VR betreten“ im Weltmenü (Abschnitt Kamera).
    await page.locator('[data-hud-world-menu-open]').first().click();
    // In Mutschelbach liegt der Knopf auf der Unterseite „Einstellungen“.
    const einstellungen = page.locator('[data-hud-menu-page="einstellungen"]');
    if (await einstellungen.count()) await einstellungen.click();
    const enter = page.locator('[data-world-vr="bereit"]');
    await enter.waitFor({ timeout: 10_000 });
    await enter.click();
    await page.waitForFunction(() => window.__hudXr?.presenting === true, null, { timeout: 30_000 }).catch(async (e) => {
      console.error('Zustand:', await page.evaluate(() => window.__hudXr), errors);
      throw e;
    });
    if (await page.locator('[role="dialog"][aria-modal="true"]').first().isVisible().catch(() => false)) await page.keyboard.press('Escape');
    // Ausgangslage: Hände unten und nach vorn (Fächer liegt im Diorama an der Tischkante).
    await pose(page, 'left', [-0.2, 0.8, -0.2], [0, 0, 0, 1]);
    await pose(page, 'right', [0.2, 0.8, -0.2], [0, 0, 0, 1]);
    if (stadt) {
      const result = await messeStadt(page, errors);
      // Erst alle Werte zeigen, dann prüfen: Sonst verdeckt die erste Überschreitung den Rest.
      for (const [name, sum] of Object.entries(result.stellen)) console.log(`mutschelbach (${name}): ${sum.weltAufrufeJeAuge} Aufrufe, ${sum.weltDreieckeJeAuge} Dreiecke je Auge`);
      for (const [name, sum] of Object.entries(result.stellen)) checkBudget(`mutschelbach (${name})`, sum);
      checkBudget('mutschelbach (Tafel offen)', result.mitTafel);
      assert(errors.length === 0, `${world}: Fehler ${errors.join(' | ')}`);
      results[world] = result;
      await context.close();
      continue;
    }
    if (schnee) {
      const result = await messeSchnee(page, errors);
      results[world] = result;
      console.log(JSON.stringify(result));
      for (const [name, sum] of Object.entries(result.stellen)) checkBudget(`${world} (${name})`, sum);
      assert(errors.length === 0, `${world}: Fehler ${errors.join(' | ')}`);
      await context.close();
      continue;
    }
    const rest = await sample(page, 5);
    const result = { ruhe: summarize(rest), fehler: errors };
    checkBudget(`${world} (Ruhe)`, result.ruhe);

    if (world === 'kloetzchenland') {
      // Haltehand anheben und zum Gesicht drehen: der Fächer wandert an die Hand.
      const hand = [-0.16, 1.36, -0.3];
      const toHead = [0 - hand[0], 1.6 - hand[1], 0 - hand[2]];
      // Oberseite (+y) des Controllers zum Kopf: um die x-Achse kippen, dann leicht zur Mitte gieren.
      const tilt = Math.atan2(toHead[2], toHead[1]);
      const q = [Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)];
      await pose(page, 'left', hand, q);
      await page.waitForFunction(() => window.__hudXr?.handBar === 'hand', null, { timeout: 5_000 });
      result.faecher = (await page.evaluate(() => window.__hudXr.handBar)) ?? null;
      await page.waitForTimeout(400);
      await shot(page, 'kloetzchenland-handfaecher', 18);
      // Hand wieder senken (Fächer zurück an die Tischkante), dann öffnet Y links den Beutel vor dem Körper.
      await pose(page, 'left', [-0.2, 0.8, -0.2], [0, 0, 0, 1]);
      await page.waitForFunction(() => window.__hudXr?.handBar !== 'hand', null, { timeout: 5_000 }).catch(async (e) => {
        console.error('Zustand:', await page.evaluate(() => ({ ...window.__hudXr, hud: undefined })));
        throw e;
      });
      await tap(page, 'left', 'y-button');
      await page.waitForFunction(() => window.__hudXr?.open === 'bag', null, { timeout: 5_000 });
      await page.waitForTimeout(600);
      // Strahl rechts auf die Mitte der Beutel-Tafel (1,2 m, 15° unter der Augenlinie), dann ein Stück nach links oben,
      // bis ein Feld darunter liegt; Abzug legt es auf den gewählten Leistenplatz.
      const from = [0.18, 1.25, -0.25];
      let region = null;
      for (const [ox, oy] of [[0, 0.12], [-0.1, 0.12], [0.1, 0.12], [0, 0.05], [-0.1, 0.05], [0, 0.2]]) {
        await pose(page, 'right', from, aimQuat([0 + ox - from[0], 1.6 - Math.sin((15 * Math.PI) / 180) * 1.2 + oy - from[1], -Math.cos((15 * Math.PI) / 180) * 1.2 - from[2]]));
        await page.waitForTimeout(350);
        region = await page.evaluate(() => window.__hudXr.hover.find((h) => h.hand === 'right')?.region ?? null);
        if (region && region !== '__schliessen') break;
      }
      assert(region && region !== '__schliessen', `Klötzchenland: Strahl trifft kein Feld im Beutel (${region})`);
      await shot(page, 'kloetzchenland-beutel', 14);
      const withBag = await sample(page, 4);
      result.mitBeutel = summarize(withBag);
      checkBudget('Klötzchenland (Fächer an der Hand, Beutel offen)', result.mitBeutel);
      await tap(page, 'right', 'trigger');
      await page.waitForTimeout(400);
      const slotLabel = await page.locator('[data-hud-slot][aria-pressed="true"]').first().getAttribute('aria-label');
      result.strahlWahl = { feld: region, platz: slotLabel };
      assert(slotLabel && slotLabel.toLowerCase().includes(region.toLowerCase().slice(0, 4)), `Klötzchenland: Strahl-Wahl ${region} nicht auf dem Leistenplatz (${slotLabel})`);
      // Y schließt den Beutel wieder.
      await tap(page, 'left', 'y-button');
      await page.waitForFunction(() => window.__hudXr?.open === null, null, { timeout: 5_000 });
    } else {
      // Stick links drücken öffnet die Reaktionen als Fenster-Tafel.
      await tap(page, 'left', 'thumbstick');
      const opened = await page.waitForFunction(() => window.__hudXr?.open === 'radial', null, { timeout: 5_000 }).then(() => true, () => false);
      result.reaktionen = opened;
      if (opened) {
        await page.waitForTimeout(500);
        await shot(page, `${world}-reaktionen`);
        result.mitFenster = summarize(await sample(page, 3));
        checkBudget(`${world} (Reaktionen offen)`, result.mitFenster);
      } else await shot(page, `${world}-vr`);
    }
    assert(errors.length === 0, `${world}: Fehler ${errors.join(' | ')}`);
    results[world] = result;
    await context.close();
  }
  if (worlds.includes('kloetzchenland') && !args.includes('--ohne-orte')) {
    results.orte = { diorama: await orteInVr(browser, base, false), ego: await orteInVr(browser, base, true), stand: await standInVr(browser, base) };
  }
  const out = { gemessen: new Date().toISOString(), ansicht: 'Quest-3-Nachbau (IWER), Software-WebGL', grenzen: { hud: HUD_BUDGET, welt: PERF_BUDGET }, welten: results };
  console.log(JSON.stringify(out, null, 2));
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(out, null, 2)}\n`);
} finally {
  await browser.close();
  server.kill();
}
