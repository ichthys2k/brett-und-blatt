// Probe der Strategie-Spiele Farbenland und Schneeball-Arena im echten Browser (docs/spiele/strategie-spiele.md).
//
// Je Spiel und Raumart (privat = direkte Verbindung, offen = über den Raum-Server): A legt den Raum an, B tritt bei und
// steht im anderen Team, A startet, beide bekommen Rahmen, ein Befehl von B wirkt bei A, dann geht A und B leitet die
// Runde mit dem übergebenen Stand weiter. Startet Spieleserver und Web-App selbst (wie scripts/welt-net-probe.mjs).
//
//   node scripts/strategie-probe.mjs [--spiel farbenland|schneeball-arena] [--raum privat|offen] [--karte <id>] [--bilder <Ordner>]
// `--karte` wählt die Karte der Schneeball-Arena (z. B. `kugel`) und prüft, dass auch der Gast sie bekommt.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const games = arg('--spiel') ? [arg('--spiel')] : ['farbenland', 'schneeball-arena'];
const kinds = arg('--raum') ? [arg('--raum')] : ['privat', 'offen'];
const pictures = arg('--bilder');
const map = arg('--karte');
if (pictures) mkdirSync(pictures, { recursive: true });
const HOOK = { farbenland: '__farbenland', 'schneeball-arena': '__arena' };

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
async function up(url) {
  for (let i = 0; i < 240; i += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // fährt noch hoch
    }
    await sleep(250);
  }
  throw new Error(`${url} antwortet nicht`);
}
const assert = (ok, text) => {
  if (!ok) throw new Error(text);
};

const children = [];
process.on('exit', () => children.forEach((c) => c.kill('SIGTERM')));
const serverPort = await freePort();
const webPort = await freePort();
const server = `http://127.0.0.1:${serverPort}`;
const web = `http://127.0.0.1:${webPort}`;
children.push(
  spawn(
    new URL('apps/server/node_modules/.bin/wrangler', root).pathname,
    ['dev', '--port', String(serverPort), '--ip', '127.0.0.1', '--var', 'ROOM_JURISDICTION:none', '--var', 'TAVERN_WITHOUT_TURN:1', '--var', `ALLOWED_ORIGINS:${web}`],
    { cwd: new URL('apps/server/', root), stdio: 'ignore', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  ),
  spawn(process.execPath, [new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname, '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], {
    cwd: new URL('apps/web/', root),
    stdio: 'ignore',
    env: { ...process.env, VITE_GAME_SERVER: server },
  }),
);
await Promise.all([up(`${server}/`), up(`${web}/`)]);

const own = process.env.RAUCHTEST_CHROMIUM ?? ['/usr/bin/chromium', '/opt/pw-browsers/chromium'].find((f) => existsSync(f));
const browser = await chromium.launch({
  ...(own ? { executablePath: own } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
const errors = [];

async function open(url, label, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  await page.goto(url, { timeout: 60_000 });
  return page;
}
const lobbySeats = (n) => document.querySelectorAll('.strat-seat:not(.strat-seat-free)').length === n;
/** Spielzeit laut Szenenbaum bzw. letztem Rahmen (bei Gästen gibt es keinen Stand). */
const clock = (page, hook) =>
  page.evaluate((h) => {
    const w = window[h];
    const f = w?.session?.frame ?? w?.session?.last ?? null;
    return f?.t ?? w?.session?.frameRef?.current?.t ?? -1;
  }, hook);

async function scenario(game, kind) {
  const hook = HOOK[game];
  const size = { width: 900, height: 600 };
  const a = await open(`${web}/#/welt/${game}${map ? `?karte=${map}` : ''}`, `${game}/${kind}/A`, size);
  await a.locator('[data-action="create-room"]').first().click({ timeout: 60_000 });
  await a.getByRole('button', { name: kind === 'offen' ? 'Öffentlich' : 'Privat', exact: true }).click({ timeout: 10_000 });
  await a.waitForFunction((g) => location.hash.startsWith(`#/welt/${g}/`), game, { timeout: 30_000 });
  const b = await open(await a.evaluate(() => location.href), `${game}/${kind}/B`, size);
  await Promise.all([a, b].map((p) => p.waitForFunction(lobbySeats, 2, { timeout: 45_000 })));
  assert((await b.locator('[data-action="start-round"]').count()) === 0, 'Gast darf nicht starten');
  if (pictures) await b.screenshot({ path: `${pictures}/${game}-${kind}-aufstellung.png` });
  await a.locator('[data-action="start-round"]').first().click();
  await Promise.all([a, b].map((p) => p.waitForFunction((h) => Boolean(window[h]) && !document.querySelector('[data-strat-lobby]'), hook, { timeout: 45_000 })));
  await sleep(4000);
  if (map) assert((await b.evaluate((h) => window[h].session.frame?.map, hook)) === map, 'Gast hat eine andere Karte');
  const t1 = await clock(b, hook);
  await sleep(3000);
  const t2 = await clock(b, hook);
  assert(t2 > t1 && t1 >= 0, `Gast bekommt keine Rahmen (${t1} → ${t2})`);
  // Befehl des Gasts: ein Zeichen auf der Karte kommt nur an, wenn die Raumleitung ihn annimmt.
  await b.evaluate(([h, g]) => window[h].command(g === 'farbenland' ? { c: 'ping', k: 'hierhin', x: 3, z: 3 } : { c: 'ping', kind: 'hierhin', x: 3, z: 3 }), [hook, game]);
  await a.waitForFunction((h) => ((window[h].state ?? window[h].stateRef?.current)?.notes ?? []).length > 0, hook, { timeout: 8000 });
  if (pictures) await b.screenshot({ path: `${pictures}/${game}-${kind}-gast.png` });
  await sleep(4500);
  await a.context().close();
  await b.waitForFunction((h) => Boolean(window[h].state ?? window[h].stateRef?.current), hook, { timeout: 45_000 });
  const t3 = await clock(b, hook);
  await sleep(2500);
  const t4 = await clock(b, hook);
  assert(t4 > t3 && t3 > t2 - 6, `Übergabe hält nicht (${t2} → ${t3} → ${t4})`);
  await b.context().close();
  return { game, kind, t1, t2, t3, t4 };
}

let failed = false;
for (const game of games) {
  for (const kind of kinds) {
    try {
      console.log('ok', JSON.stringify(await scenario(game, kind)));
    } catch (e) {
      failed = true;
      console.log('FEHLER', game, kind, e.message.split('\n')[0]);
      if (pictures) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${pictures}/fehler-${game}-${kind}-${Math.floor(Math.random() * 99)}.png` }).catch(() => {});
      for (const c of browser.contexts()) await c.close();
    }
  }
}
for (const e of errors) console.log('Seitenfehler', e);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
