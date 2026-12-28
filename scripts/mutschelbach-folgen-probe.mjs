// „Folgen“ in Mutschelbach: zwei Browser in einem privaten Raum der Stadt. A folgt B zu Fuß, mit dem Drachen durch die Luft
// und nach der Landung wieder zu Fuß; eine eigene Taste beendet das Folgen.
//   node scripts/mutschelbach-folgen-probe.mjs [--server URL --web URL] [--bilder <Ordner>]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);

function argValue(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Konnte keinen freien Port bestimmen.')));
        return;
      }
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

function resolveChromium() {
  if (process.env.RAUCHTEST_CHROMIUM) return process.env.RAUCHTEST_CHROMIUM;
  for (const candidate of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function waitForHttp(url, label, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Prozess fährt noch hoch
    }
    await sleep(250);
  }
  throw new Error(`${label} unter ${url} antwortet nicht rechtzeitig.`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function attachListeners(page, label, errors) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource|klaenge|\.mp3|rooms\/open|favicon/i.test(text)) return;
    errors.push(`${label} console.error: ${text}`);
  });
}

const explicitServer = argValue('--server')?.replace(/\/+$/, '');
const explicitWeb = argValue('--web')?.replace(/\/+$/, '');
const children = [];

const stopChildren = () => {
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // schon beendet
    }
  }
};
process.on('exit', stopChildren);

let serverBase = explicitServer;
let webBase = explicitWeb;

if (!serverBase || !webBase) {
  const serverPort = serverBase ? Number(new URL(serverBase).port || 8787) : await getFreePort();
  const webPort = webBase ? Number(new URL(webBase).port || 5173) : await getFreePort();

  if (!serverBase) {
    serverBase = `http://127.0.0.1:${serverPort}`;
    const wranglerBin = new URL('apps/server/node_modules/.bin/wrangler', root).pathname;
    const wranglerArgs = [
      'dev',
      '--port',
      String(serverPort),
      '--ip',
      '127.0.0.1',
      '--var',
      'ROOM_JURISDICTION:none',
      '--var',
      'FREIGABEN:alle',
      '--var',
      'TAVERN_WITHOUT_TURN:1',
      '--var',
      `ALLOWED_ORIGINS:http://127.0.0.1:${webPort},http://localhost:${webPort}`,
    ];
    const srv = spawn(wranglerBin, wranglerArgs, {
      cwd: new URL('apps/server/', root),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(srv);
    srv.stderr.on('data', () => {});
    srv.stdout.on('data', () => {});
    await waitForHttp(`${serverBase}/`, 'wrangler dev', 60_000);
  }

  if (!webBase) {
    webBase = `http://127.0.0.1:${webPort}`;
    const viteBin = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
    const viteProc = spawn(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'],
      {
        cwd: new URL('apps/web/', root),
        env: { ...process.env, VITE_GAME_SERVER: serverBase },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    children.push(viteProc);
    viteProc.stderr.on('data', () => {});
    viteProc.stdout.on('data', () => {});
    await waitForHttp(`${webBase}/`, 'vite dev', 45_000);
  }
}


const bilder = argValue('--bilder');
const executablePath = resolveChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const errors = [];
let code = 0;
try {
  const res = await fetch(`${serverBase}/rooms`, { method: 'POST', headers: { Origin: webBase, 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: false, world: true, hub: 'mutschelbach' }) });
  const raum = await res.json();
  const url = `${webBase}/#/welt/mutschelbach/${raum.code}${raum.invite ? `?einladung=${raum.invite}` : ''}`;
  const open = async (label) => {
    // A im Handy-Querformat (so wenig Platz bleibt in Chrome), B am Rechner.
    const geraet = label === 'A' ? { viewport: { width: 815, height: 312 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 420 } };
    const page = await (await browser.newContext(geraet)).newPage();
    attachListeners(page, label, errors);
    await page.goto(url);
    await page.locator('.mutschelbach-stage canvas').first().waitFor({ timeout: 60_000 });
    await page.waitForFunction(() => Boolean(window.__mutschelPos), null, { timeout: 60_000 });
    return page;
  };
  const a = await open('A');
  const b = await open('B');
  await a.waitForFunction(() => (window.__mutschelNet?.peers.length ?? 0) === 1, null, { timeout: 90_000 });
  const pos = (p) => p.evaluate(() => window.__mutschelPos());
  const abstand = async () => {
    const [x, y] = [await pos(a), await pos(b)];
    return Math.hypot(x[0] - y[0], x[2] - y[2]);
  };
  const bild = async (name) => {
    if (bilder) await a.screenshot({ path: `${bilder}/${name}.png` });
  };
  const warte = async (was, test, timeout = 120_000) => {
    const start = Date.now();
    while (!(await test())) {
      if (Date.now() - start > timeout) {
        await bild(`fehler-${was.replace(/\W+/g, "-")}`);
        if (bilder) await b.screenshot({ path: `${bilder}/fehler-b.png` });
        throw new Error(`Nicht erreicht: ${was} (A ${(await pos(a)).map(Math.round)}, B ${(await pos(b)).map(Math.round)})`);
      }
      await sleep(500);
    }
    console.log(`${was}: Abstand ${(await abstand()).toFixed(1)} m`);
  };

  // Freie Fläche vor dem Südtor.
  await a.evaluate(() => window.__mutschelWarp(0, 0, 0));
  await b.evaluate(() => window.__mutschelWarp(3, 0, 0));
  await sleep(3000);
  await a.locator('.hud-people-band').click();
  await a.locator('[data-hud-follow]').first().click();
  await a.locator('.mutschelbach-folgen').waitFor({ timeout: 10_000 });
  await bild('1-folgt');

  const start = await pos(a);
  await b.keyboard.down('w');
  await warte('B läuft los', async () => Math.hypot((await pos(b))[0] - 3, (await pos(b))[2]) > 14);
  await b.keyboard.up('w');
  await warte('A läuft hinterher', async () => (await abstand()) < 5 && Math.hypot((await pos(a))[0] - start[0], (await pos(a))[2] - start[2]) > 8);
  await bild('2-zu-fuss');

  // B ruft den Drachen, holt ihn sofort her und fliegt los.
  await b.keyboard.press('v');
  await sleep(500);
  await b.keyboard.press('Space');
  await b.locator('[data-drache="aufwind"]').waitFor({ timeout: 90_000 });
  await warte('A sitzt auf dem Drachen', async () => (await a.locator('.mutschelbach-drache').count()) === 1);
  await sleep(1000);
  await b.locator('[data-drache="aufwind"]').dispatchEvent('pointerdown');
  await warte('B ist in der Luft', async () => (await pos(b))[1] > 20);
  await warte('A fliegt hinterher', async () => (await pos(a))[1] > 12 && (await abstand()) < 90);
  await bild('3-im-flug');

  // Eine eigene Taste beendet das Folgen.
  await a.keyboard.down('s');
  await a.locator('.mutschelbach-folgen').waitFor({ state: 'hidden', timeout: 30_000 });
  await a.keyboard.up('s');
  console.log('Eigene Taste beendet das Folgen');

  // Erneut folgen; B reist schnell weg, A springt hinterher.
  await a.locator('.hud-people-band').click();
  await a.locator('[data-hud-follow]').first().click();
  await b.evaluate(() => window.__mutschelWarp(0, 0, 0));
  await warte('A folgt der Schnellreise und steigt ab', async () => (await abstand()) < 15 && (await a.locator('.mutschelbach-drache').count()) === 0);
  await bild('4-gelandet');
  assert((await a.locator('.mutschelbach-folgen').count()) === 1, 'Das Folgen endete ohne eigenes Zutun.');
  console.log('OK');
} catch (e) {
  console.error(String(e));
  code = 1;
}
if (errors.length) console.log('Fehler im Browser:\n' + errors.slice(0, 8).join('\n'));
await browser.close();
stopChildren();
process.exit(code);
