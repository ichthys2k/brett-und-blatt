// VR-Messung der Welten im Quest-Nachbau (HUD H3 #1806): startet `vite preview` für `apps/web/dist`, setzt den
// Quest-3-Nachbau IWER (aus node_modules, MIT, nicht im Bundle der Web-App) vor die Seite, öffnet `#/welt/<id>`, betritt
// VR über „In VR betreten“ und liest einige Sekunden lang `window.__hudXr`: HUD-Anteil je Auge (Zeichenaufrufe,
// Dreiecke, Lichter aus dem Szenengraphen) und die ganze Welt je Auge (`gl.info` geteilt durch zwei Ansichten).
// Bei Klötzchenland zusätzlich: Haltehand zum Gesicht (Handfächer erscheint), Y öffnet den Beutel, der Strahl des
// rechten Controllers wählt ein Feld und legt es auf den Leistenplatz. Die Bildrate sagt im Software-WebGL nichts über
// die Quest; Aufrufe, Dreiecke und Lichter schon (wie `apps/xr/test/leistung.mjs` für die Taverne).
//
//   corepack pnpm --filter @brett-und-blatt/web build
//   node scripts/welt-vr-messung.mjs [kloetzchenland] [gipfelhuepfer] [--json <datei>] [--bilder <ordner>]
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
const optionValues = new Set([opt('--json'), opt('--bilder')].filter(Boolean));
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
  assert(sum.hudAufrufeJeAuge <= HUD_BUDGET.calls, `${label}: HUD ${sum.hudAufrufeJeAuge} Zeichenaufrufe je Auge (höchstens ${HUD_BUDGET.calls})`);
  assert(sum.hudDreieckeJeAuge <= HUD_BUDGET.triangles, `${label}: HUD ${sum.hudDreieckeJeAuge} Dreiecke je Auge (höchstens ${HUD_BUDGET.triangles})`);
  assert(sum.hudLichter <= HUD_BUDGET.lights, `${label}: HUD mit ${sum.hudLichter} Lichtern`);
  assert(sum.weltAufrufeJeAuge <= PERF_BUDGET.calls, `${label}: Welt ${sum.weltAufrufeJeAuge} Zeichenaufrufe je Auge (höchstens ${PERF_BUDGET.calls})`);
  assert(sum.weltDreieckeJeAuge <= PERF_BUDGET.triangles, `${label}: Welt ${sum.weltDreieckeJeAuge} Dreiecke je Auge`);
  assert(sum.weltLichter <= PERF_BUDGET.lights, `${label}: Welt mit ${sum.weltLichter} Lichtern`);
}

/** Bild der Leinwand (der Nachbau zeichnet die Sicht der Brille hinein), auf Wunsch mit gesenktem Blick (Grad). */
async function shot(page, name, lookDown = 0) {
  if (!shotsDir) return;
  if (lookDown) {
    await page.evaluate((deg) => window.__iwer.quaternion.set(-Math.sin((deg * Math.PI) / 360), 0, 0, Math.cos((deg * Math.PI) / 360)), lookDown);
    await page.waitForTimeout(500);
  }
  const clip = await page.evaluate(() => {
    const r = document.querySelector('[data-world-stage] canvas')?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
  });
  await page.screenshot({ path: join(shotsDir, `${name}.png`), ...(clip ? { clip } : {}) });
  if (lookDown) {
    await page.evaluate(() => window.__iwer.quaternion.set(0, 0, 0, 1));
    await page.waitForTimeout(300);
  }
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
    if (world === 'kloetzchenland') {
      // Ein gefüllter Beutel (altes Format v: 1, wird ins Inventarbuch übernommen), damit die Beutel-Tafel Felder hat.
      await page.addInitScript(() => {
        if (!window.localStorage.getItem('brett-und-blatt:inventar')) {
          window.localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: { holz: 12, planken: 6, fachwerk: 5, glas: 3, sand: 7, erde: 9, backstein: 4 } }));
        }
      });
    }
    await page.goto(`${base}#/welt/${world}`);
    await page.locator(`[data-world-stage="${world}"] canvas`).waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 30_000 });
    // Seit G1 (#1966) steht „In VR betreten“ im Weltmenü (Abschnitt Kamera).
    await page.locator('[data-hud-world-menu-open]').first().click();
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
      await page.waitForFunction(() => window.__hudXr?.handBar === 'diorama-edge', null, { timeout: 5_000 });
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
  const out = { gemessen: new Date().toISOString(), ansicht: 'Quest-3-Nachbau (IWER), Software-WebGL', grenzen: { hud: HUD_BUDGET, welt: PERF_BUDGET }, welten: results };
  console.log(JSON.stringify(out, null, 2));
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(out, null, 2)}\n`);
} finally {
  await browser.close();
  server.kill();
}
