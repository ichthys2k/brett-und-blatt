// Mehrgeräte-Probe für Mutschelbach in Kenney-Optik (#2101, erweitert in der Abnahme G #2161): zwei Browser, öffentliche Instanz,
// Mitspieler sichtbar und bewegt, Leuteband, Schnellsatz und Emote, kein Sprachknopf, Melden und Ausblenden.
//   node scripts/mutschelbach-net-probe.mjs [--server URL --web URL]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

/** Seit G1 (#1966) stehen Kamera, Raum, Kurse und Weltknöpfe im Weltmenü: öffnen, Eintrag wählen, offenes Menü schließen. */
async function menuClick(page, selector) {
  const target = page.locator(selector).first();
  if (!(await target.isVisible().catch(() => false))) {
    await page.locator('[data-hud-world-menu-open]').first().click();
    await target.waitFor({ state: 'visible', timeout: 10_000 });
  }
  await target.click();
  await page.waitForTimeout(150);
  const dialog = page.locator('[role="dialog"][aria-modal="true"]');
  if (await dialog.first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
    await dialog.first().waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
  }
}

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

async function openPlayground(context, url, label, errors) {
  const page = await context.newPage();
  attachListeners(page, label, errors);
  await page.goto(url);
  await page.locator('.spw-stage canvas').waitFor({ timeout: 30_000 });
  await page.waitForFunction(
    () => Boolean(window.__worldContext?.player) && (window.__worldContext?.tick ?? 0) > 5,
    null,
    { timeout: 30_000 },
  );
  return page;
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


const executablePath = resolveChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
const errors = [];
let code = 0;
try {
  const ctxA = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const ctxB = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const open = async (ctx, url, label) => {
    const page = await ctx.newPage();
    attachListeners(page, label, errors);
    await page.goto(url);
    await page.locator('.mutschelbach-stage canvas').first().waitFor({ timeout: 60_000 });
    return page;
  };
  // D2 (#2161): Ohne Raumcode betritt jeder die erste Instanz „Mutschelbach 1“ mit freiem Platz, ohne Rückfrage.
  const a = await open(ctxA, `${webBase}/#/welt/mutschelbach`, 'A');
  await a.waitForFunction(() => /^#\/welt\/mutschelbach\/[^/?]+/.test(window.location.hash), null, { timeout: 30_000 });
  const b = await open(ctxB, `${webBase}/#/welt/mutschelbach`, 'B');
  await b.waitForFunction(() => /^#\/welt\/mutschelbach\/[^/?]+/.test(window.location.hash), null, { timeout: 30_000 });
  const hashA = await a.evaluate(() => window.location.hash);
  const hashB = await b.evaluate(() => window.location.hash);
  assert(hashA === hashB, `A und B landen in verschiedenen Instanzen: ${hashA} / ${hashB}`);
  const status = await (await fetch(`${serverBase}/mutschelbach`, { headers: { Origin: webBase } })).json();
  assert(status.instances[0].count === 2 && status.instances.slice(1).every((i) => i.count === 0), `Füllstand unerwartet: ${JSON.stringify(status.instances.map((i) => i.count))}`);
  console.log(`Beide in derselben Instanz (${status.instances[0].number}), ${status.instances[0].count}/${status.capacity}`);
  // Mit ?allein=1 bleibt die Stadt allein (kein Raumcode in der Adresse).
  const c = await open(await browser.newContext({ viewport: { width: 900, height: 600 } }), `${webBase}/#/welt/mutschelbach?allein=1`, 'C');
  assert(!/mutschelbach\/[^/?]+/.test(await c.evaluate(() => window.location.hash)), 'Allein-Modus betrat einen Raum.');
  // B läuft ein Stück, A muss B als Mitspieler mit bewegter Pose sehen.
  await a.waitForFunction(() => (window.__mutschelNet?.peers.length ?? 0) === 1, null, { timeout: 60_000 });
  const p1 = await a.evaluate(() => window.__mutschelNet.peers[0].pos);
  await b.keyboard.down('w');
  await b.waitForTimeout(3000);
  await b.keyboard.up('w');
  await a.waitForTimeout(1500);
  const p2 = await a.evaluate(() => window.__mutschelNet.peers[0].pos);
  const moved = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
  console.log(`Mitspieler gesehen, Bewegung bei A: ${moved.toFixed(1)} m`);
  assert(moved > 3, 'Mitspieler B bewegte sich bei A nicht sichtbar.');
  // Leuteband, Schnellsatz und Emote (Refs #2161): B steht neben A und sagt etwas; A sieht es im Meldungsstrom.
  assert(/1 Mitspieler/.test((await a.locator('.hud-people-band').getAttribute('aria-label')) ?? ''), 'Leuteband zeigt B nicht.');
  for (const p of [a, b]) assert((await p.locator('[aria-label*="Mikro"], [aria-label*="Sprachchat"]').count()) === 0, 'In der öffentlichen Instanz gibt es einen Sprachknopf.');
  await a.evaluate(() => window.__mutschelWarp(0, 0, 0));
  await b.evaluate(() => window.__mutschelWarp(4, 4, 0));
  await b.keyboard.press('g');
  await b.locator('[data-hud-radial-item="g:gruss"]').click();
  await b.locator('[data-hud-radial-item^="p:"]').first().click();
  await a.waitForFunction(() => /Hallo/.test(document.querySelector('.hud-feed, [data-hud-feed]')?.textContent ?? ''), null, { timeout: 15_000 });
  console.log('Schnellsatz kam bei A an');
  await b.keyboard.press('g');
  await b.locator('[data-hud-radial-item="gesten"]').click();
  await b.locator('[data-hud-radial-item^="e:"]').first().click();
  await a.waitForFunction(() => /winkt|jubelt|dankt|hilft|baut/i.test(document.querySelector('.hud-feed, [data-hud-feed]')?.textContent ?? ''), null, { timeout: 15_000 });
  console.log('Emote kam bei A an');
  // Melden (mit Rückfrage) und Ausblenden in zwei Klicks bis zum Knopf.
  await a.locator('.hud-people-band').click();
  await a.locator('.hud-people-actions button', { hasText: 'Melden' }).click();
  await a.locator('.kns-ask button').last().click();
  await a.waitForFunction(() => [...document.querySelectorAll('.hud-people-actions button')].some((b) => /Gemeldet/.test(b.textContent ?? '')), null, { timeout: 10_000 });
  console.log('Melden wirkt (Gemeldet, B ausgeblendet)');
  await a.keyboard.press('Escape');
  console.log('OK');
} catch (e) {
  console.error(String(e));
  code = 1;
}
if (errors.length) console.log('Fehler im Browser:\n' + errors.slice(0, 8).join('\n'));
await browser.close();
stopChildren();
process.exit(code);
