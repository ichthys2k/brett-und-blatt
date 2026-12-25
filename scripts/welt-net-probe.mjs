// Playwright-Mehrgeräte-Probe für WorldNet (#1611, W4 #1616):
// startet lokalen Spieleserver (`wrangler dev`) und Vite-Dev-Server (`apps/web`) mit freiem Port
// (sofern nicht über --server / --web vorgegeben) und prüft mit Chromium + SwiftShader:
// 1. P2P via RtcMesh zwischen Desktop (A) und Handy-Touch (B): Bewegung, Sprung, Winken, Clip-Sync,
//    gesammelter Stern, `player` in `__worldContext`.
// 2. Später Nachzügler (C) erhält aktuellen Snapshot (gesammelte Sterne) automatisch.
// 3. Host-Übergabe beim Schließen von A: B übernimmt deterministisch, C sieht B als Host.
// 4. 10-Hz-WebSocket-Fallback (?fallback=1) zwischen D und E ohne P2P.
// 5. Sammelfieber (#1713): Host simuliert Bots, Gast sieht sie bewegt und den gemeinsamen Vorrat steigen,
//    Host-Wechsel (Host schließt) – der neue Host führt die Bots weiter, der andere sieht sie weiterhin.
//    Nur dieses Szenario: `--nur sammelfieber`.
// 6. Gemeinsame Kiste in Klötzchenland (HUD H4 #1807): Gast B legt aus seinem Beutel in die Kiste der Raumleitung A
//    (Umschalt-Klick im Beutelfenster), beide sehen denselben bestätigten Stand; Nachzügler C bekommt die Kiste im
//    Snapshot. Nur dieses Szenario: `--nur kiste`.
// 7. Überlebensmodus zu dritt (#2230, Etappe 3), nur mit `--nur ueberleben`: Abstimmung, dieselben Wesen auf allen Geräten,
//    Treffer eines Gasts, gemeinsame Beute, Highfive, Wechsel der Raumleitung und ihre Rückkehr ohne Verlust.
//    Davor dasselbe Umschalten in einem öffentlichen Raum: Abstimmung ohne Namen, Bauten vorher und nachher gleich, Hinweis
//    für Neuankömmlinge, Pause nach einem Nein, wieder friedlich, sobald alle weg waren.
// 8. Dungeon zu zweit (#2230, Etappe 6), nur mit `--nur dungeon`: derselbe Boss, Truhe erst nach dem Sieg, Fund je Person.
// 9. Beute am Boden, nur mit `--nur beute`: allein abbauen, darüberlaufen, mit `O` und per Antippen aufheben, Neuladen, Absturz und
//    Wechsel in einen Raum ohne Verlust; dort sieht B die Beute von A und darf sie nach 5 s nehmen (gebucht genau einmal).
//    Mit `--bild <Datei>` zusätzlich ein Bildschirmfoto mit vielen Arten.
// 10. Werkzeuge bei Mitspielern und Beute der Wesen, nur mit `--nur haende`: B sieht das Werkzeug von A, auch als Nachzügler,
//    und dass die Hand wieder leer ist; ein Wesen lässt je Person einen Fund fallen. Mit `--alt <Adresse>` spielt zusätzlich ein
//    älterer Stand der Web-App mit (muss die neuen Meldungen still übergehen), mit `--bild <Datei>` ein Bildschirmfoto.
//
//   node scripts/welt-net-probe.mjs
//   node scripts/welt-net-probe.mjs --server http://127.0.0.1:8787 --web http://127.0.0.1:5173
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

/** Adresse des Raums mit Einladungsschlüssel (`apps/web/src/lib/roomInvite.ts`), damit die Mitspieler nicht anklopfen müssen. */
const einladung = (page) =>
  page.evaluate(() => {
    const { hash } = window.location;
    const code = decodeURIComponent(hash.split('?')[0].split('/').pop());
    const key = JSON.parse(sessionStorage.getItem('brett-und-blatt:raum-einladungen') ?? '{}')[code];
    return key ? `${hash}${hash.includes('?') ? '&' : '?'}einladung=${key}` : hash;
  });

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
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
    '--disable-features=WebRtcHideLocalIpsWithMdns',
  ],
});

const errors = [];
const summary = {
  server: serverBase,
  web: webBase,
  p2p: null,
  fallback: null,
  sammelfieber: null,
  kiste: null,
  ueberleben: null,
  dungeon: null,
  beute: null,
  haende: null,
};
const onlySammel = argValue('--nur') === 'sammelfieber';
const onlyKiste = argValue('--nur') === 'kiste';
const onlyUeberleben = argValue('--nur') === 'ueberleben';
const onlyDungeon = argValue('--nur') === 'dungeon';
const onlyBeute = argValue('--nur') === 'beute';
const onlyHaende = argValue('--nur') === 'haende';

async function openSammel(context, url, label) {
  const page = await context.newPage();
  attachListeners(page, label, errors);
  await page.goto(url);
  await page.locator('.sfv-stage canvas').waitFor({ timeout: 30_000 });
  await page.waitForFunction(
    () => Boolean(window.__worldContext?.player) && (window.__worldContext?.tick ?? 0) > 5,
    null,
    { timeout: 30_000 },
  );
  return page;
}

const sammelNet = (page) => page.evaluate(() => window.__worldNet ?? null);

async function sammelfieberScenario() {
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const pageA = await openSammel(ctxA, `${webBase}/#/welt/sammelfieber`, 'SA');
    await menuClick(pageA, '[data-action="create-room"]');
    await pageA.waitForFunction(
      () => window.location.hash.startsWith('#/welt/sammelfieber/') && window.__worldNet?.isHost === true,
      null,
      { timeout: 20_000 },
    );
    // Zwei Bots einstellen (von 1 auf 2, löst eine neue Runde aus) und warten, bis der Host sie simuliert.
    await menuClick(pageA, '[data-option="bots-plus"]');
    await pageA.waitForFunction(() => window.__worldNet?.botsSimulated === 2, null, { timeout: 15_000 });
    const roomUrl = `${webBase}/${await einladung(pageA)}`;

    const pageB = await openSammel(ctxB, roomUrl, 'SB');
    // Online beginnt die Runde erst, wenn die Tischleitung „Los!“ drückt.
    await pageA.locator('[data-action="start-card"]').click();
    await pageB
      .waitForFunction(
        () => window.__worldNet?.mode === 'webrtc' && window.__worldNet.botsSimulated === 0 && Object.keys(window.__worldNet.bots).length === 2,
        null,
        { timeout: 25_000 },
      )
      .catch(async (err) => {
        console.error('Sammelfieber-Diagnose:', JSON.stringify({ a: await sammelNet(pageA), b: await sammelNet(pageB), errors }, null, 2));
        throw err;
      });
    assert((await sammelNet(pageB)).isHost === false, 'Sammelfieber: B darf nicht Host sein');

    // Bots bewegen sich beim Gast und bleiben nahe an der Host-Stellung.
    const sampleBots = async (page) => (await sammelNet(page)).bots;
    const b1 = await sampleBots(pageB);
    await pageB.waitForTimeout(1500);
    const b2 = await sampleBots(pageB);
    const moved = Object.keys(b1).reduce((m, id) => Math.max(m, Math.hypot(b2[id].x - b1[id].x, b2[id].z - b1[id].z)), 0);
    assert(moved > 0.5, `Sammelfieber: Bots bewegen sich beim Gast nicht (max. ${moved.toFixed(2)})`);
    const hostBots = await sampleBots(pageA);
    const guestBots = await sampleBots(pageB);
    const gap = Object.keys(hostBots).reduce((m, id) => Math.max(m, Math.hypot(hostBots[id].x - guestBots[id].x, hostBots[id].z - guestBots[id].z)), 0);
    assert(gap < 4, `Sammelfieber: Bot-Stellungen weichen zwischen Host und Gast ab (${gap.toFixed(2)})`);

    // Strategie (H5 #1808): Der Gast wählt im Befehlen alle Helfer und schickt sie „Bei mir“ sammeln; der Host führt den
    // Auftrag aus, und die Bot-Meldung trägt ihn zum Gast zurück.
    await pageB.locator('[data-hud-action="mode"]').tap();
    await pageB.locator('[data-hud-command="alle"] button').tap();
    await pageB.waitForFunction(() => Number(document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection')) === 2, null, { timeout: 5_000 });
    await pageB.locator('[data-hud-command="hierher"] button').tap();
    await pageA
      .waitForFunction(() => (window.__sammelHelpers ?? []).filter((h) => h.order === 1).length === 2, null, { timeout: 8_000 })
      .catch(async (err) => {
        console.error('Sammelfieber-Befehl:', JSON.stringify({ a: await pageA.evaluate(() => window.__sammelHelpers), b: await pageB.evaluate(() => window.__sammelHelpers) }));
        throw err;
      });
    await pageB.waitForFunction(() => (window.__sammelHelpers ?? []).filter((h) => h.order === 1).length === 2, null, { timeout: 8_000 });
    await pageB.locator('[data-hud-command="sammeln"] button').tap();
    await pageA.waitForFunction(() => (window.__sammelHelpers ?? []).every((h) => h.order === 0), null, { timeout: 8_000 });
    await pageB.locator('[data-hud-action="mode"]').tap();

    // Die Bots sammeln: der gemeinsame Vorrat steigt auch beim Gast.
    await pageB.waitForFunction(() => (window.__worldNet?.teamScore ?? 0) > 0, null, { timeout: 90_000 });
    const scoreB = (await sammelNet(pageB)).teamScore;

    // Nachzügler C, dann geht Host A: einer der beiden übernimmt die zwei Bots, der andere sieht sie weiter.
    const pageC = await openSammel(ctxC, roomUrl, 'SC');
    await pageC.waitForFunction(() => Object.keys(window.__worldNet?.bots ?? {}).length === 2 && (window.__worldNet?.peers?.length ?? 0) >= 2, null, { timeout: 25_000 });
    await ctxA.close();
    const pages = { B: pageB, C: pageC };
    let hostKey = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 25_000 && !hostKey) {
      for (const [key, page] of Object.entries(pages)) {
        if ((await sammelNet(page))?.isHost === true) hostKey = key;
      }
      if (!hostKey) await sleep(300);
    }
    assert(hostKey, 'Sammelfieber: Nach dem Weggang des Hosts übernimmt niemand');
    const guestKey = hostKey === 'B' ? 'C' : 'B';
    await pages[hostKey].waitForFunction(() => window.__worldNet?.botsSimulated === 2, null, { timeout: 10_000 });
    await pages[guestKey].waitForFunction(
      () => window.__worldNet?.isHost === false && window.__worldNet.botsSimulated === 0 && Object.keys(window.__worldNet.bots).length === 2,
      null,
      { timeout: 15_000 },
    );
    const g1 = await sampleBots(pages[guestKey]);
    await pages[guestKey].waitForTimeout(1500);
    const g2 = await sampleBots(pages[guestKey]);
    const movedAfter = Object.keys(g1).reduce((m, id) => Math.max(m, Math.hypot(g2[id].x - g1[id].x, g2[id].z - g1[id].z)), 0);
    assert(movedAfter > 0.3, `Sammelfieber: Bots stehen nach dem Host-Wechsel still (${movedAfter.toFixed(2)})`);
    const scoreAfter = (await sammelNet(pages[hostKey])).teamScore;
    assert(scoreAfter >= scoreB, `Sammelfieber: Vorrat nach Host-Wechsel gesunken (${scoreB} -> ${scoreAfter})`);

    summary.sammelfieber = {
      botsAtGuest: Object.keys(guestBots).length,
      botMovedAtGuest: Number(moved.toFixed(2)),
      hostGuestGap: Number(gap.toFixed(2)),
      scoreAtGuest: scoreB,
      newHost: hostKey,
      botsAfterHostChange: Object.keys(g2).length,
      scoreAfterHostChange: scoreAfter,
      guestCommand: 'Bei mir sammeln, dann frei',
    };
  } finally {
    await ctxA.close().catch(() => {});
    await ctxB.close().catch(() => {});
    await ctxC.close().catch(() => {});
  }
}

async function openKloetzchen(context, url, label, beutel, mut) {
  const page = await context.newPage();
  attachListeners(page, label, errors);
  // Alter Beutel (v: 1) wird beim Start ins Inventar des Passes übernommen (wie im Welt-Rauchtest).
  await page.goto(`${webBase}/`);
  await page.evaluate((b) => localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: b })), beutel);
  if (mut) await page.evaluate((m) => localStorage.setItem('brett-und-blatt:kloetzchenland:mut', JSON.stringify(m)), mut);
  await page.goto(url);
  await page.locator('[data-world-stage="kloetzchenland"] canvas').first().waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 30_000 });
  return page;
}

const kisteOf = (page) => page.evaluate(() => window.__worldNet?.kiste ?? null);
const kisteCount = (kiste, item) => (kiste?.slots ?? []).reduce((n, s) => n + (s && s.item === item ? s.count : 0), 0);

async function kisteScenario() {
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const pageA = await openKloetzchen(ctxA, `${webBase}/#/welt/kloetzchenland`, 'KA', { holz: 6 });
    await menuClick(pageA, '[data-action="create-room"]');
    await pageA.waitForFunction(
      () => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true && window.__worldNet?.kiste?.role === 'raumleitung',
      null,
      { timeout: 25_000 },
    );
    const roomUrl = `${webBase}/${await einladung(pageA)}`;
    const pageB = await openKloetzchen(ctxB, roomUrl, 'KB', { stein: 4 });
    await pageB
      .waitForFunction(() => window.__worldNet?.kiste?.role === 'gast' && (window.__worldNet?.peers?.length ?? 0) >= 1, null, { timeout: 25_000 })
      .catch(async (err) => {
        console.error('Kisten-Diagnose:', JSON.stringify({ a: await kisteOf(pageA), b: await kisteOf(pageB), errors }, null, 2));
        throw err;
      });

    // Seite B öffnet den Beutel (E, #2211) und legt die Steine per Umschalt-Klick in die gemeinsame Kiste.
    await pageB.keyboard.press('KeyE');
    await pageB.locator('[data-hud-container="kiste"]').first().waitFor({ timeout: 10_000 });
    await pageB.locator('[data-hud-container="beutel"][data-item="stein"]').click({ modifiers: ['Shift'] });
    await pageA
      .waitForFunction(() => (window.__worldNet?.kiste?.slots ?? []).some((s) => s && s.item === 'stein' && s.count === 4), null, { timeout: 15_000 })
      .catch(async (err) => {
        console.error('Kisten-Diagnose:', JSON.stringify({ a: await kisteOf(pageA), b: await kisteOf(pageB), errors }, null, 2));
        throw err;
      });
    await pageB.waitForFunction(() => window.__worldNet?.kiste?.pending === 0 && (window.__worldNet?.kiste?.slots ?? []).some((s) => s && s.item === 'stein'), null, { timeout: 15_000 });
    const beutelB = await pageB.locator('[data-hud-container="beutel"][data-item="stein"]').count();
    assert(beutelB === 0, 'Kiste: Die Steine liegen nach dem Hineinlegen noch im Beutel von B');

    // Nachzügler C bekommt die Kiste mit dem Snapshot der Welt.
    const pageC = await openKloetzchen(ctxC, roomUrl, 'KC', {});
    await pageC
      .waitForFunction(() => (window.__worldNet?.kiste?.slots ?? []).some((s) => s && s.item === 'stein' && s.count === 4), null, { timeout: 25_000 })
      .catch(async (err) => {
        console.error('Kisten-Diagnose:', JSON.stringify({ a: await kisteOf(pageA), c: await kisteOf(pageC), errors }, null, 2));
        throw err;
      });
    const [kA, kB, kC] = await Promise.all([kisteOf(pageA), kisteOf(pageB), kisteOf(pageC)]);
    assert(kisteCount(kA, 'stein') === 4 && kisteCount(kB, 'stein') === 4 && kisteCount(kC, 'stein') === 4, 'Kiste: Stände weichen ab');
    summary.kiste = { host: kA.role, guest: kB.role, lateJoiner: kC.role, stein: { a: kisteCount(kA, 'stein'), b: kisteCount(kB, 'stein'), c: kisteCount(kC, 'stein') }, rev: kA.rev };
  } finally {
    await ctxA.close().catch(() => {});
    await ctxB.close().catch(() => {});
    await ctxC.close().catch(() => {});
  }
}

/** Nummer, Mut und Lage aller Wesen auf einem Gerät. */
const wesenOf = (page) =>
  page.evaluate(() => (window.__kloetzchenNacht?.welt.list() ?? []).map((m) => ({ nr: m.nr, mut: Math.round(m.courage * 10) / 10, x: m.agent.pos[0], z: m.agent.pos[2], gone: m.gone > 0 })));

/**
 * Alte Backstube der Standardwelt (#2230, Etappe 6), zu zweit in einem Raum aus einer tiefen Welt: Beide sehen denselben Boss, die
 * Truhe bleibt bis zum Sieg zu, der Sieg kommt als Block bei beiden an, und jede Person findet ihren Inhalt.
 */
async function dungeonScenario() {
  const size = { viewport: { width: 960, height: 540 } };
  const ctxA = await browser.newContext(size);
  const ctxB = await browser.newContext(size);
  // Zwei Blöcke vor der Truhe (128, 13, -61), Blick nach Norden.
  const query = '?start=128,-59,13';
  const says = (page, text, timeout = 12_000) => page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout }).catch(async (err) => {
    console.error(`Dungeon, „${text}“ fehlt:`, await page.evaluate(() => ({ text: document.body.innerText.slice(0, 900), pos: window.__worldContext?.player.pos, wesen: [...(window.__kloetzchenNacht?.welt.mobs.values() ?? [])].map((m) => [m.def.id, m.courage, m.extra, m.gone]) })), errors);
    throw err;
  });
  const boss = (page) => page.evaluate(() => {
    const m = [...(window.__kloetzchenNacht?.welt.mobs.values() ?? [])].find((x) => x.def.boss);
    return m ? { nr: m.nr, id: m.def.id, mut: m.courage } : null;
  });
  const lookDown = async (page) => {
    await page.mouse.move(480, 200);
    await page.mouse.down();
    await page.mouse.move(480, 330, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  };
  try {
    const a = await openKloetzchen(ctxA, `${webBase}/${query}#/welt/kloetzchenland`, 'DA', { holz: 3 });
    await menuClick(a, '[data-action="create-room"]');
    await a.waitForFunction(() => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true, null, { timeout: 25_000 });
    const b = await openKloetzchen(ctxB, `${webBase}/${query}${await einladung(a)}`, 'DB', { holz: 3 });
    for (const p of [a, b]) await p.waitForFunction(() => (window.__worldNet?.peers?.length ?? 0) === 1, null, { timeout: 30_000 });
    await a.locator('[data-hud-world-menu-open]').first().click();
    await a.locator('[data-action="spielmodus"]').first().click();
    await a.getByRole('button', { name: 'Fragen' }).click();
    await b.locator('[data-action="modus-ja"]').click();
    for (const p of [a, b]) await p.waitForFunction(() => [...(window.__kloetzchenNacht?.welt.mobs.values() ?? [])].some((m) => m.def.boss), null, { timeout: 20_000 });
    const seen = [await boss(a), await boss(b)];
    assert(seen[0].id === 'ofenkoloss' && seen[1].id === 'ofenkoloss' && seen[0].nr === seen[1].nr, `Dungeon: nicht derselbe Boss (${JSON.stringify(seen)})`);
    await a.waitForFunction(() => [...window.__kloetzchenNacht.welt.mobs.values()].some((m) => m.def.boss && m.courage > 150), null, { timeout: 10_000 });
    // Er soll beim Prüfen der Truhe nicht stören.
    await a.evaluate(() => { const w = window.__kloetzchenNacht.welt; w.__step = w.step; w.step = () => {}; });

    await lookDown(b);
    await b.keyboard.press('KeyO');
    await says(b, 'versiegelt');
    await a.evaluate((nr) => {
      const w = window.__kloetzchenNacht.welt;
      w.step = w.__step;
      const m = w.mobs.get(nr);
      m.courage = 1;
      m.extra |= 15;
      w.hit(nr, 50, [0, 1], 0);
    }, seen[0].nr);
    await Promise.all([a, b].map((p) => says(p, 'Geschafft! Das Siegel leuchtet')));
    for (const p of [a, b]) await p.waitForFunction(() => ![...window.__kloetzchenNacht.welt.mobs.values()].some((m) => m.def.boss), null, { timeout: 10_000 });
    // Wer geschubst wurde, steht nicht mehr genau davor: bis zur Truhe schwenken.
    await lookDown(a);
    for (let i = 0; i < 14 && !(await a.evaluate(() => document.body.innerText.includes('Kiste: öffnen'))); i += 1) {
      await a.mouse.move(480, 300);
      await a.mouse.down();
      await a.mouse.move(480 + (i < 5 ? 25 : -25), 300, { steps: 3 });
      await a.mouse.up();
      await a.waitForTimeout(300);
    }
    const found = {};
    for (const [k, p] of [['a', a], ['b', b]]) {
      await p.keyboard.press('KeyO');
      await p.waitForTimeout(1500);
      found[k] = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((x) => /funde/.test(x)).map((x) => [x, localStorage.getItem(x)])));
      if (process.env.PROBE_BILDER) await p.screenshot({ path: `${process.env.PROBE_BILDER}/dungeon-${k}.png` });
      assert(Object.values(found[k]).some((v) => v.includes('128,13,-61')), `Dungeon: ${k} hat nichts in der Truhe gefunden`);
      await p.keyboard.press('Escape');
    }
    // Wer neu dazukommt, sieht den Sieg am Block: kein neuer Boss.
    await b.close();
    const b2 = await openKloetzchen(ctxB, `${webBase}/${query}${await einladung(a)}`, 'DB2', {});
    await b2.waitForFunction(() => Boolean(window.__kloetzchenNacht), null, { timeout: 20_000 });
    await b2.waitForTimeout(5000);
    assert((await boss(b2)) === null, 'Dungeon: Nach dem Sieg erscheint der Boss wieder');
    summary.dungeon = { boss: seen, funde: found, modus: await a.evaluate(() => window.__worldNet.mode) };
  } finally {
    for (const ctx of [ctxA, ctxB]) await ctx.close().catch(() => {});
  }
}

async function ueberlebenOeffentlichScenario() {
  const size = { viewport: { width: 960, height: 540 } };
  const ctxs = { a: await browser.newContext(size), b: await browser.newContext(size), c: await browser.newContext(size) };
  const pages = {};
  const until = (label, page, fn, arg, timeout = 30_000) =>
    page.waitForFunction(fn, arg, { timeout }).catch(async (err) => {
      console.error(`Überleben öffentlich, ${label}:`, await page.evaluate(() => ({ net: window.__worldNet, text: document.body.innerText.slice(0, 600) })), errors);
      throw err;
    });
  const says = (label, page, text, timeout = 12_000) => until(label, page, (t) => document.body.innerText.includes(t), text, timeout);
  const shot = async (page, name) => { if (process.env.PROBE_BILDER) await page.screenshot({ path: `${process.env.PROBE_BILDER}/oeffentlich-${name}.png` }); };
  /** Alle Blöcke um den Startplatz, als Text zum Vergleichen. */
  const blocks = (page, at) => page.evaluate(([x0, y0, z0]) => {
    const out = [];
    for (let y = Math.max(0, y0 - 8); y < y0 + 14; y += 1) for (let z = z0 - 14; z < z0 + 14; z += 1) for (let x = x0 - 14; x < x0 + 14; x += 1) out.push(window.__kloetzchenGitter.getBlock(x, y, z));
    return out.join();
  }, at);
  const place = async (page) => {
    const before = await page.evaluate(() => window.__worldNet?.deltaCount ?? window.__worldContext.player.score);
    await page.locator('[data-hud-slot="3"]').click();
    await menuClick(page, '[data-action="place-block"]');
    await until('Block gesetzt', page, (n) => (window.__worldNet?.deltaCount ?? window.__worldContext.player.score) > n, before, 10_000);
  };
  const ask = async (page) => {
    await page.locator('[data-hud-world-menu-open]').first().click();
    await page.locator('[data-action="spielmodus"]').first().click();
    await page.getByRole('button', { name: 'Fragen' }).click();
  };
  const night = () => Boolean(window.__kloetzchenNacht);
  try {
    pages.a = await openKloetzchen(ctxs.a, `${webBase}/#/welt/kloetzchenland`, 'ÖA', { fachwerk: 5 });
    await pages.a.locator('[data-hud-world-menu-open]').first().click();
    await pages.a.locator('[data-action="create-room"]').first().click();
    await pages.a.getByRole('button', { name: 'Öffentlich' }).click();
    await until('Raum', pages.a, () => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true);
    const roomUrl = `${webBase}/${await einladung(pages.a)}`;
    pages.b = await openKloetzchen(ctxs.b, roomUrl, 'ÖB', { fachwerk: 5 });
    pages.c = await openKloetzchen(ctxs.c, roomUrl, 'ÖC', {});
    for (const p of Object.values(pages)) await until('Mitspieler', p, () => (window.__worldNet?.peers?.length ?? 0) === 2);
    const at = (await pages.a.evaluate(() => window.__worldContext.player.pos)).map(Math.floor);
    const natural = await blocks(pages.c, at);
    await place(pages.a);
    await place(pages.b);
    await until('Bauten bei C', pages.c, () => (window.__worldNet?.deltaCount ?? 0) >= 2);
    await pages.c.waitForTimeout(1500);
    const before = await blocks(pages.a, at);
    assert(before !== natural, 'Überleben öffentlich: Es wurde nichts gebaut');
    const same = async (label) => {
      for (const [k, p] of Object.entries(pages)) assert((await blocks(p, at)) === before, `Überleben öffentlich, ${label}: Bauten bei ${k} verändert`);
    };
    await same('vor der Abstimmung');

    await ask(pages.a);
    await pages.b.locator('[data-action="modus-ja"]').waitFor();
    const bar = await pages.b.locator('[data-kzl-modus]').innerText();
    assert(bar.startsWith('Jemand fragt'), `Überleben öffentlich: Die Abstimmung nennt einen Namen (${bar})`);
    await shot(pages.b, 'abstimmung');
    assert(!(await pages.a.evaluate(night)), 'Überleben öffentlich: Eine von drei Stimmen reicht schon');
    await pages.b.locator('[data-action="modus-ja"]').click();
    for (const p of Object.values(pages)) await until('Modus', p, night);
    // Wesen mitten in den Bauten, eine Weile laufen lassen.
    await pages.a.evaluate(([x, y, z]) => { for (let i = 0; i < 6; i += 1) window.__kloetzchenNacht.welt.add(i % 3, [x + (i % 3) - 1 + 0.5, y, z + (i % 2) * 2 - 1 + 0.5]); }, at);
    await pages.a.waitForTimeout(12_000);
    await same('im Überleben');

    // Neu dazugekommen: der Hinweis steht da, bis man ihn wegklickt.
    await pages.c.close();
    pages.c = await openKloetzchen(ctxs.c, roomUrl, 'ÖC2', {});
    await pages.c.locator('[data-kzl-modus-hinweis]').waitFor({ timeout: 20_000 });
    await shot(pages.c, 'hinweis');
    await pages.c.locator('[data-action="modus-verstanden"]').click();
    await pages.c.locator('[data-kzl-modus-hinweis]').waitFor({ state: 'detached' });
    assert((await pages.a.locator('[data-kzl-modus-hinweis]').count()) === 0, 'Überleben öffentlich: Hinweis auch bei denen, die schon da waren');

    // Zurück fragen (nach der Pause), zweimal Nein: es bleibt, und gleich noch einmal fragen geht nicht.
    await pages.c.waitForTimeout(20_000);
    await ask(pages.c);
    for (const k of ['a', 'b']) await pages[k].locator('[data-action="modus-nein"]').click();
    await says('Es bleibt', pages.c, 'Es bleibt beim Modus Überleben');
    await ask(pages.c);
    await says('Pause', pages.c, 'ist kurz Pause');
    await same('nach dem Nein');

    // Alle weg: Wer später kommt, findet dieselben Bauten in einer friedlichen Welt.
    const stored = await pages.a.evaluate(() => localStorage.getItem('brett-und-blatt:welt:kloetzchenland:v1') ?? '');
    assert(!stored.includes('"modus"'), 'Überleben öffentlich: Der Modus landet in der eigenen Welt der Raumleitung');
    for (const p of Object.values(pages)) await p.close();
    for (const k of Object.keys(pages)) delete pages[k];
    await sleep(1500);
    pages.c = await openKloetzchen(ctxs.c, roomUrl, 'ÖC3', {});
    await until('Bauten vom Server', pages.c, () => (window.__worldNet?.deltaCount ?? 0) >= 2);
    await pages.c.waitForTimeout(3000);
    assert(!(await pages.c.evaluate(night)) && (await pages.c.locator('[data-kzl-modus-hinweis]').count()) === 0, 'Überleben öffentlich: Die leere Welt ist nicht wieder friedlich');
    await same('nach der Rückkehr');
    summary.ueberlebenOeffentlich = { abstimmung: bar.replace(/\s+/g, ' '), verglicheneBloecke: before.split(',').length, bautenGleich: true, nachLeererWelt: 'friedlich' };
  } finally {
    for (const ctx of Object.values(ctxs)) await ctx.close().catch(() => {});
  }
}

async function ueberlebenScenario() {
  const size = { viewport: { width: 960, height: 540 } };
  const ctxA = await browser.newContext(size);
  const ctxB = await browser.newContext(size);
  const ctxC = await browser.newContext(size);
  const pages = {};
  const until = async (label, page, fn, arg, timeout = 30_000) =>
    page.waitForFunction(fn, arg, { timeout }).catch(async (err) => {
      const state = {};
      for (const [k, p] of Object.entries(pages)) if (!p.isClosed()) state[k] = { wesen: await wesenOf(p), host: await p.evaluate(() => window.__worldNet?.isHost), peers: await p.evaluate(() => window.__worldNet?.peers) };
      console.error(`Überleben, ${label}:`, JSON.stringify({ state, errors }, null, 1));
      throw err;
    });
  try {
    pages.a = await openKloetzchen(ctxA, `${webBase}/#/welt/kloetzchenland`, 'UA', {}, { mut: 3, satt: 0 });
    await menuClick(pages.a, '[data-action="create-room"]');
    await until('Raum', pages.a, () => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true);
    const roomUrl = `${webBase}/${await einladung(pages.a)}`;
    pages.b = await openKloetzchen(ctxB, roomUrl, 'UB', { 'schwert-erz': 1 });
    pages.c = await openKloetzchen(ctxC, roomUrl, 'UC', {}, { mut: 3, satt: 0 });
    for (const p of Object.values(pages)) await until('Mitspieler', p, () => (window.__worldNet?.peers?.length ?? 0) === 2);

    // Nicht über `menuClick`: Das schließt danach jedes Fenster, auch die Rückfrage.
    await pages.a.locator('[data-hud-world-menu-open]').first().click();
    await pages.a.locator('[data-action="spielmodus"]').first().click();
    await pages.a.getByRole('button', { name: 'Fragen' }).click();
    await pages.b.locator('[data-action="modus-ja"]').click();
    for (const p of Object.values(pages)) await until('Modus', p, () => Boolean(window.__kloetzchenNacht));

    // Ein Teigling direkt vor B: B schlägt mit F, entscheiden tut A.
    const at = await pages.b.evaluate(() => window.__worldContext.player.pos);
    const put = (kind, dx, dz) => pages.a.evaluate(([k, x, y, z]) => window.__kloetzchenNacht.welt.add(k, [x, y, z]).nr, [kind, at[0] + dx, at[1], at[2] + dz]);
    const nr = await put(1, 0, -1.2);
    for (const p of [pages.b, pages.c]) await until('dasselbe Wesen', p, (n) => window.__kloetzchenNacht.welt.mobs.has(n), nr);
    // Ohne Zielen: derselbe Weg wie ein Schlag, nur mit fester Richtung.
    const strike = async (page, n) => {
      const d = await page.evaluate((k) => {
        const m = window.__kloetzchenNacht.welt.mobs.get(k);
        const p = window.__worldContext.player.pos;
        return m ? [m.agent.pos[0] - p[0], m.agent.pos[2] - p[2]] : null;
      }, n);
      if (!d) return;
      await page.keyboard.press('KeyF');
    };
    const courage = (page, n) => page.evaluate((k) => window.__kloetzchenNacht.welt.mobs.get(k)?.courage ?? null, n);
    for (let i = 0; i < 20 && (await courage(pages.a, nr)) === 8; i += 1) {
      // Das Wesen wandert: vor B zurückholen.
      const pose = await pages.b.evaluate(() => ({ pos: window.__worldContext.player.pos, yaw: window.__worldContext.camera?.yaw ?? null }));
      await pages.a.evaluate(([k, x, y, z]) => {
        const m = window.__kloetzchenNacht.welt.mobs.get(k);
        if (m) Object.assign(m.agent, { pos: [x, y, z], path: [], pathIndex: 0 });
      }, [nr, pose.pos[0] + [0, 0, 1.2, -1.2][i % 4], pose.pos[1], pose.pos[2] + [-1.2, 1.2, 0, 0][i % 4]]);
      await pages.b.waitForTimeout(700);
      await strike(pages.b, nr);
      await pages.b.waitForTimeout(500);
    }
    const hit = await courage(pages.a, nr);
    assert(hit !== null && hit < 8, `Überleben: Treffer von B kam bei der Führung nicht an (Mut ${hit})`);
    await until('Mut bei C', pages.c, ([n, v]) => Math.abs((window.__kloetzchenNacht.welt.mobs.get(n)?.courage ?? -1) - v) < 0.11, [nr, hit]);

    // Gemeinsame Beute: Das Wesen zerfällt neben allen dreien, für jede Person fällt ein eigener Fund zu Boden.
    const loot = await put(0, 2, 2);
    await until('Beutewesen', pages.c, (n) => window.__kloetzchenNacht.welt.mobs.has(n), loot);
    await pages.a.evaluate((n) => window.__kloetzchenNacht.welt.hit(n, 99, [0, -1], 0), loot);
    for (const p of Object.values(pages)) await until('Fund', p, () => new Set(window.__kloetzchenBeute().liegt.filter((i) => i.item === 'broesel').map((i) => i.ownerId)).size === 3, null, 10_000);

    // Highfive über das Reaktionsrad: C (wenig Mut, hungrig, also ohne Erholung) wird von B aufgemuntert.
    const vitals = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('brett-und-blatt:kloetzchenland:mut') ?? '{}').mut ?? null);
    await pages.b.locator('[data-hud-action="radial"]').first().click();
    await pages.b.locator('[data-hud-radial-item="zusammen:highfive"]').click();
    for (const k of ['a', 'c']) await pages[k].locator('[data-action="highfive-ja"]').click({ timeout: 2500 }).catch(() => {});
    await until('Highfive', pages.b, () => document.body.innerText.includes('Highfive mit'), null, 10_000);
    const cheered = [await vitals(pages.a), await vitals(pages.c)];

    // Führung geht: jemand übernimmt dieselben Wesen mit demselben Mut.
    const third = await put(3, 3, 3);
    await pages.a.evaluate((n) => window.__kloetzchenNacht.welt.hit(n, 3, [0, -1], 0), third);
    for (const p of [pages.b, pages.c]) await until('drittes Wesen', p, (n) => window.__kloetzchenNacht.welt.mobs.get(n)?.courage === 5, third);
    await pages.a.close();
    delete pages.a;
    const t0 = Date.now();
    let next = null;
    while (!next && Date.now() - t0 < 30_000) {
      for (const k of ['b', 'c']) if (await pages[k].evaluate(() => window.__worldNet?.isHost === true)) next = k;
      if (!next) await sleep(200);
    }
    assert(next, 'Überleben: Niemand übernimmt die Wesen');
    const other = next === 'b' ? 'c' : 'b';
    await pages[next].waitForTimeout(1500);
    assert((await courage(pages[next], third)) === 5 && (await courage(pages[next], nr)) === hit, 'Überleben: Wesen oder Mut gingen beim Wechsel verloren');
    await until('weiter bei der anderen Person', pages[other], (n) => window.__kloetzchenNacht.welt.mobs.get(n)?.courage === 5, third);

    // Die frühere Raumleitung kommt zurück: Übergabe, wieder dieselben Wesen, und niemand dreht die Uhr zurück.
    pages.a = await openKloetzchen(ctxA, roomUrl, 'UA2', {});
    await until('Rückkehr', pages.a, (n) => (window.__worldNet?.peers?.length ?? 0) === 2 && window.__kloetzchenNacht?.welt.mobs.get(n)?.courage === 5, third);
    await pages.a.waitForTimeout(3500);
    const back = {};
    for (const [k, p] of Object.entries(pages)) back[k] = { host: await p.evaluate(() => window.__worldNet.isHost), mut: await courage(p, third) };
    assert(Object.values(back).every((b) => b.mut === 5) && Object.values(back).filter((b) => b.host).length === 1, `Überleben: nach der Rückkehr stimmt der Stand nicht (${JSON.stringify(back)})`);
    assert(cheered.includes(6), `Überleben: Das Highfive hat niemandem Mut gemacht (${cheered})`);
    summary.ueberleben = { mutNachTreffer: hit, mutNachHighfive: cheered, uebernommenVon: next, nachRueckkehr: back, modus: await pages.b.evaluate(() => window.__worldNet.mode) };
  } finally {
    for (const ctx of [ctxA, ctxB, ctxC]) await ctx.close().catch(() => {});
  }
}

const beuteOf = (page) => page.evaluate(() => window.__kloetzchenBeute?.() ?? null);
/** Bestand im gespeicherten Beutel (Kassenbuch je Gerät: Zugang minus Abgang) als Text der Beutelansicht. */
async function imBeutel(page, item) {
  await page.keyboard.press('KeyE');
  await page.locator('[data-hud-window]').first().waitFor({ timeout: 10_000 });
  const text = await page.locator(`[data-hud-container="beutel"][data-item="${item}"]`).first().innerText({ timeout: 500 }).catch(() => '');
  await page.keyboard.press('Escape');
  await page.locator('[data-hud-window]').first().waitFor({ state: 'hidden', timeout: 5_000 });
  return Number(/\d+/.exec(text)?.[0] ?? (text ? 1 : 0));
}

/** Schlägt mit gehaltener Taste, bis etwas liegen bleibt. Was zu nah fällt, hebt die Figur gleich auf: dann den Blick heben. */
async function abbauen(page) {
  const count = async () => ((await beuteOf(page))?.liegt ?? []).reduce((sum, i) => sum + i.count, 0);
  for (let versuch = 0; versuch < 5; versuch += 1) {
    await page.keyboard.down('KeyF');
    for (let i = 0; i < 60 && (await count()) < 1; i += 1) await page.waitForTimeout(100);
    await page.keyboard.up('KeyF');
    await page.waitForTimeout(1500);
    const got = await count();
    if (got > 0) return got;
    await blickSenken(page, -30, 20);
  }
  throw new Error('Beute: Nach dem Abbauen liegt nichts am Boden');
}

/** Blick senken und drehen (Bildpunkte mit der Maus); frischer Boden liegt jedes Mal woanders. */
async function blickSenken(page, px, seitlich = 0) {
  await page.mouse.click(640, 360);
  await page.waitForTimeout(400);
  for (let i = 1; i <= 10; i += 1) {
    await page.mouse.move(640 + (seitlich * i) / 10, 360 + (px * i) / 10);
    await page.waitForTimeout(30);
  }
}

/** Läuft mit W, A, S und D zum nächsten Gegenstand, bis nichts mehr liegt. */
async function laufeHin(page) {
  for (let i = 0; i < 80; i += 1) {
    const weg = await page.evaluate(() => {
      const p = window.__worldContext.player.pos;
      const { liegt, yaw } = window.__kloetzchenBeute();
      if (liegt.length === 0) return null;
      const dx = liegt[0].pos[0] - p[0];
      const dz = liegt[0].pos[2] - p[2];
      // Vorwärts ist (−sin, −cos) der Blickrichtung.
      return [dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)];
    });
    if (!weg) return;
    const tasten = [...(Math.abs(weg[0]) > 0.3 ? [weg[0] > 0 ? 'KeyD' : 'KeyA'] : []), ...(Math.abs(weg[1]) > 0.3 ? [weg[1] > 0 ? 'KeyW' : 'KeyS'] : [])];
    for (const k of tasten) await page.keyboard.down(k);
    await page.waitForTimeout(150);
    for (const k of tasten) await page.keyboard.up(k);
    await page.waitForTimeout(150);
  }
}

async function beuteScenario() {
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxT = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const nimm = (page) => page.addInitScript(() => {
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      window.__weltSocket = this;
      return send.call(this, data);
    };
  });
  await nimm(ctxA);
  try {
    // Allein: Abgebautes liegt erst da, dann hebt „Benutzen“ es gezielt auf.
    const a = await openKloetzchen(ctxA, `${webBase}/#/welt/kloetzchenland`, 'BA', { planken: 3 });
    /** Vergleicht den Beutel mit vorher: genau die liegende Menge muss dazugekommen sein. */
    const kommtDazu = async (seite, was, tun) => {
      const n = await abbauen(seite);
      const vorher = await imBeutel(seite, 'erde');
      const danach = (await tun()) ?? seite;
      const jetzt = await imBeutel(danach, 'erde');
      assert(jetzt === vorher + n, `Beute (${was}): ${jetzt} im Beutel statt ${vorher} + ${n}`);
      return jetzt;
    };
    const leer = (seite, ms) => seite.waitForFunction(() => window.__kloetzchenBeute().liegt.length === 0, null, { timeout: ms });
    await blickSenken(a, 195);
    await kommtDazu(a, 'Benutzen', async () => {
      await a.waitForFunction(() => window.__kloetzchenBeute().imBlick !== null, null, { timeout: 8_000 });
      await a.keyboard.press('KeyO');
      await leer(a, 5_000);
    });
    await blickSenken(a, -20, 60);
    await kommtDazu(a, 'Darüberlaufen', async () => {
      await laufeHin(a);
      await leer(a, 3_000);
    });
    // Neuladen, dann Absturz (kein `pagehide`): der Rest liegt danach im Beutel.
    await kommtDazu(a, 'Neuladen', async () => {
      await a.reload();
      await a.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5 && window.__kloetzchenBeute, null, { timeout: 30_000 });
    });
    await blickSenken(a, 175, -110);
    let a2;
    const allein = await kommtDazu(a, 'Absturz', async () => {
      const cdp = await ctxA.newCDPSession(a);
      const weg = a.waitForEvent('crash', { timeout: 10_000 });
      cdp.send('Page.crash').catch(() => {});
      await weg;
      a2 = await openKloetzchen(ctxA, `${webBase}/#/welt/kloetzchenland`, 'BA2', {});
      return a2;
    });
    await a.close().catch(() => {});
    assert((await imBeutel(a2, 'planken')) === 3, 'Beute: Der alte Beutel hat sich verändert');

    // Handy: Blick wischen, abbauen, die Beute im Bild antippen.
    const t = await openKloetzchen(ctxT, `${webBase}/#/welt/kloetzchenland`, 'BT', {});
    const finger = await ctxT.newCDPSession(t);
    const touch = (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 195, 300);
    for (let k = 1; k <= 8; k += 1) await touch('touchMove', 195, 300 + (130 * k) / 8);
    await touch('touchEnd');
    await abbauen(t);
    assert((await beuteOf(t)).imBlick, 'Beute: Am Handy kam keine Beute in den Blick');
    const mitte = await t.locator('[data-world-stage="kloetzchenland"] canvas').first().boundingBox();
    await touch('touchStart', mitte.x + mitte.width / 2, mitte.y + mitte.height / 2);
    await touch('touchEnd');
    await t.waitForFunction(() => window.__kloetzchenBeute().liegt.length === 0, null, { timeout: 4_000 });
    await ctxT.close();

    // Mit liegender Beute in einen Raum: der Rest kommt in den Beutel.
    await blickSenken(a2, 175, 200);
    const imRaum = await kommtDazu(a2, 'Wechsel in den Raum', async () => {
      await a2.evaluate(() => document.exitPointerLock());
      await menuClick(a2, '[data-action="create-room"]');
      await a2.waitForFunction(() => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true, null, { timeout: 25_000 });
    });
    const roomUrl = `${webBase}/${await einladung(a2)}`;
    const b = await openKloetzchen(ctxB, roomUrl, 'BB', {});
    await b.waitForFunction(() => (window.__worldNet?.peers?.length ?? 0) >= 1, null, { timeout: 25_000 });

    // Zu zweit: A baut ab, B sieht dieselbe Beute; nach 5 s darf der Kreis zugreifen.
    await blickSenken(a2, -15, 150);
    const n = await abbauen(a2);
    await b.waitForFunction((k) => (window.__kloetzchenBeute()?.liegt ?? []).reduce((s, i) => s + i.count, 0) === k, n, { timeout: 5_000 });
    await b.waitForTimeout(5_000);
    // A geht zur Seite, sonst schiebt B die Figur in die Beute.
    await a2.keyboard.down('KeyS');
    await a2.waitForTimeout(1_200);
    await a2.keyboard.up('KeyS');
    const vonA = await imBeutel(a2, 'erde');
    await laufeHin(b);
    await a2.waitForFunction(() => window.__kloetzchenBeute().liegt.length === 0, null, { timeout: 5_000 });
    const beiB = await imBeutel(b, 'erde');
    assert(beiB === n, `Beute: B hat ${beiB} statt der liegenden ${n} bekommen`);
    assert((await imBeutel(a2, 'erde')) === vonA, 'Beute: A hat etwas bekommen, das B aufgehoben hat');
    summary.beute = { allein, imRaum, zuZweit: n };

    const bild = argValue('--bild');
    if (bild) {
      const arten = argValue('--arten')?.split(',') ?? ['gras', 'stein', 'holz', 'backstein', 'laub', 'treppe-planken', 'axt-stein', 'spitzhacke-erz', 'schwert-holz', 'zweig', 'beere', 'brezel', 'kiste', 'eimer-wasser'];
      await a2.evaluate((list) => {
        const p = window.__worldContext.player.pos;
        window.__weltSocket.send(JSON.stringify({ type: 'worldItemSpawn', items: list.slice(0, 8).map((item, i) => ({ item, count: i === 1 ? 40 : 1, pos: [p[0] - 1.9 + (i % 4) * 1.2, p[1] + 1, p[2] - 2.6 - Math.floor(i / 4) * 1.1], src: 'mine' })) }));
      }, arten);
      await a2.waitForTimeout(300);
      await a2.screenshot({ path: bild });
    }
  } finally {
    await ctxA.close().catch(() => {});
    await ctxB.close().catch(() => {});
    await ctxT.close().catch(() => {});
  }
}

/** Zu zweit (und mit Nachzügler): Werkzeuge in fremden Händen, danach der Fund eines Wesens am Boden. */
async function haendeScenario() {
  const size = { viewport: { width: 1280, height: 720 } };
  const ctxA = await browser.newContext(size);
  const ctxB = await browser.newContext(size);
  const ctxAlt = await browser.newContext(size);
  const haende = (page) => page.evaluate(() => window.__kloetzchenHaende ?? null);
  const until = (label, page, fn, arg, timeout = 15_000) =>
    page.waitForFunction(fn, arg, { timeout }).catch(async (err) => {
      console.error(`Hände, ${label}:`, JSON.stringify({ haende: await haende(page), beute: await beuteOf(page), net: await page.evaluate(() => window.__worldNet), errors }));
      throw err;
    });
  try {
    // Freies Feld neben dem Startplatz.
    const query = argValue('--start') ?? '?start=40,40';
    const a = await openKloetzchen(ctxA, `${webBase}/${query}#/welt/kloetzchenland`, 'HA', { 'schaufel-stein': 1 });
    await menuClick(a, '[data-action="create-room"]');
    await a.waitForFunction(() => window.location.hash.startsWith('#/welt/kloetzchenland/') && window.__worldNet?.isHost === true, null, { timeout: 25_000 });
    const hash = await einladung(a);
    const idA = await a.evaluate(() => window.__worldNet.localMemberId);
    // A gräbt, bevor B kommt: B erfährt es als Nachzügler.
    await blickSenken(a, 195);
    await a.keyboard.down('KeyF');
    await a.waitForTimeout(2500);
    await a.keyboard.up('KeyF');
    const altBase = argValue('--alt')?.replace(/\/+$/, '');
    const alt = altBase ? await openKloetzchen(ctxAlt, `${altBase}/${query}${hash}`, 'HAlt', {}) : null;
    const b = await openKloetzchen(ctxB, `${webBase}/${query}${hash}`, 'HB', { 'axt-erz': 1, 'schaufel-erz': 1 });
    const idB = await b.evaluate(() => window.__worldNet?.localMemberId ?? null) ?? (await b.waitForFunction(() => window.__worldNet?.localMemberId, null, { timeout: 25_000 }).then((h) => h.jsonValue()));
    await until('Nachzügler', b, (id) => window.__kloetzchenHaende?.andere[id] === 'schaufel-stein' && window.__kloetzchenHaende.figuren === 1, idA);
    // Leistenplatz gewählt: Die Hand ist wieder leer.
    await a.keyboard.press('Digit2');
    await until('leere Hand', b, (id) => !(id in window.__kloetzchenHaende.andere) && window.__kloetzchenHaende.quader === 0, idA);
    // B gräbt, A sieht es.
    await blickSenken(b, 175, 150);
    await b.bringToFront();
    await b.keyboard.down('KeyF');
    await until('Wechsel', a, (id) => window.__kloetzchenHaende?.andere[id] === 'schaufel-erz', idB);
    await b.keyboard.up('KeyF');

    // Überleben: Ein Wesen zerfällt, je Person fällt ein eigener Fund, und A hebt den eigenen gezielt auf.
    await a.evaluate(() => document.exitPointerLock());
    await a.locator('[data-hud-world-menu-open]').first().click();
    await a.locator('[data-action="spielmodus"]').first().click();
    await a.getByRole('button', { name: 'Fragen' }).click();
    for (const p of [b, alt]) if (p) await p.locator('[data-action="modus-ja"]').click({ timeout: 10_000 }).catch(() => {});
    for (const p of [a, b]) await until('Modus', p, () => Boolean(window.__kloetzchenNacht), null, 30_000);
    const at = await a.evaluate(() => window.__worldContext.player.pos);
    const vorher = await imBeutel(a, 'broesel');
    await a.evaluate(([x, y, z]) => {
      const w = window.__kloetzchenNacht.welt;
      w.hit(w.add(0, [x + 2, y, z + 2]).nr, 99, [0, 0], 0);
    }, at);
    for (const p of [a, b]) await until('Fund je Person', p, (ids) => ids.every((id) => window.__kloetzchenBeute().liegt.some((i) => i.item === 'broesel' && i.ownerId === id && i.src === 'find')), [idA, idB]);
    assert((await imBeutel(a, 'broesel')) === vorher, 'Hände: Der Fund lag am Boden und war trotzdem schon im Beutel');
    const bild = argValue('--bild');
    if (bild) await haendeBild(a, b, bild);
    for (const p of [a, b]) await p.evaluate(() => (window.__kloetzchenNacht.welt.step = () => {}));
    await laufeHin(a);
    const nachher = await imBeutel(a, 'broesel');
    assert(nachher > vorher, `Hände: A hat den Fund nicht aufgehoben (${vorher} -> ${nachher})`);
    if (alt) assert((await alt.evaluate(() => window.__worldNet.peers.length)) === 2, 'Hände: Der ältere Stand hat die Verbindung verloren');
    summary.haende = { nachzuegler: 'schaufel-stein', wechsel: 'schaufel-erz', broesel: [vorher, nachher], aeltererStand: alt ? 'spielt mit' : 'nicht geprüft' };
  } finally {
    for (const ctx of [ctxA, ctxB, ctxAlt]) await ctx.close().catch(() => {});
  }
}

/** A schaut auf B mit dem Werkzeug in der Hand, davor liegen Funde. */
async function haendeBild(a, b, datei) {
  await blickSenken(a, -150);
  await blickSenken(b, -190, 330);
  await b.keyboard.down('KeyA');
  await b.waitForTimeout(900);
  await b.keyboard.up('KeyA');
  await b.keyboard.down('KeyS');
  await b.waitForTimeout(150);
  await b.keyboard.up('KeyS');
  // Ein Schritt zurück: Die Figur schaut zu A.
  await b.keyboard.down('KeyD');
  await b.waitForTimeout(100);
  await b.keyboard.up('KeyD');
  await a.evaluate(() => {
    const w = window.__kloetzchenNacht.welt;
    const [x, y, z] = window.__worldContext.player.pos;
    [[4, 0.1], [6, 1.3], [0, 0.7]].forEach(([art, dx], i) => w.hit(w.add(art, [x + dx, y, z - 2 - (i % 2) * 0.8]).nr, 99, [0, 0], 0));
  });
  await a.waitForTimeout(1500);
  // Kein Wesen soll vor der Figur stehen.
  await a.evaluate(() => { const w = window.__kloetzchenNacht.welt; w.step = () => {}; w.mobs.clear(); });
  // Tastenhilfe und Reaktionsknopf verdecken sonst die Werkzeughand.
  await a.evaluate(() => {
    for (const el of document.querySelectorAll('*')) if (/^(WASDLaufen.*Benutzen|ReaktionenG)$/.test(el.textContent ?? '')) el.style.visibility = 'hidden';
  });
  await a.waitForTimeout(400);
  await a.screenshot({ path: datei });
  await b.screenshot({ path: datei.replace(/(\.\w+)$/, '-b$1') });
}

try {
  if (onlyHaende) {
    await haendeScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify(summary.haende, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  if (onlyBeute) {
    await beuteScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify(summary.beute, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  if (onlyDungeon) {
    await dungeonScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify(summary.dungeon, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  if (onlyUeberleben) {
    await ueberlebenOeffentlichScenario();
    await ueberlebenScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify({ oeffentlich: summary.ueberlebenOeffentlich, privat: summary.ueberleben }, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  if (onlyKiste) {
    await kisteScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify(summary, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  if (onlySammel) {
    await sammelfieberScenario();
    assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
    console.log(JSON.stringify(summary, null, 2));
    await browser.close();
    stopChildren();
    process.exit(0);
  }
  // -------------------------------------------------------------------------
  // Szenario 1: P2P via RtcMesh (Desktop A + Handy B + Nachzügler C + Host-Wechsel)
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  const pageA = await openPlayground(ctxA, `${webBase}/#/spielwiese`, 'A', errors);
  await menuClick(pageA, '[data-action="create-room"]');
  await pageA.waitForFunction(
    () => window.location.hash.startsWith('#/spielwiese/') && window.__worldNet?.isHost === true,
    null,
    { timeout: 20_000 },
  );

  const roomHash = await einladung(pageA);
  const idA = await pageA.evaluate(() => window.__worldNet.localMemberId);
  const roomUrl = `${webBase}/${roomHash}`;

  const pageB = await openPlayground(ctxB, roomUrl, 'B', errors);
  try {
    await pageB.waitForFunction(
      (peerId) =>
        window.__worldNet?.mode === 'webrtc' &&
        Boolean(window.__worldNet.remotePlayers?.[peerId]),
      idA,
      { timeout: 20_000 },
    );
  } catch (err) {
    const diagA = await pageA.evaluate(() => ({ net: window.__worldNet ?? null, hash: location.hash })).catch(() => null);
    const diagB = await pageB.evaluate(() => ({ net: window.__worldNet ?? null, hash: location.hash, hud: document.querySelector('.spw-stat-net')?.textContent })).catch(() => null);
    console.error('P2P-Diagnose:', JSON.stringify({ diagA, diagB, errors }, null, 2));
    throw err;
  }
  await pageA.waitForFunction(() => window.__worldNet?.mode === 'webrtc', null, { timeout: 20_000 });
  const idB = await pageB.evaluate(() => window.__worldNet.localMemberId);

  const initialRemoteA = await pageB.evaluate((peerId) => window.__worldNet.remotePlayers[peerId].pos, idA);

  // A läuft vorwärts durch star-1 ([0, 0.9, -2.5]) und bleibt vor der Klippe (z = -4.0) stehen, springt und winkt.
  await pageA.locator('.spw-stage').click();
  await pageA.keyboard.down('KeyW');
  const seenClipsAtB = new Set();
  const seenActionsAtB = new Set();
  for (let i = 0; i < 25; i += 1) {
    await pageA.waitForTimeout(90);
    const [localA, snap] = await Promise.all([
      pageA.evaluate(() => ({
        z: window.__worldContext?.player?.pos?.[2] ?? 0,
        hasStar: window.__worldNet?.collectedStars?.includes('star-1') ?? false,
      })),
      pageB.evaluate((peerId) => window.__worldNet?.remotePlayers?.[peerId], idA),
    ]);
    if (snap?.clip) seenClipsAtB.add(snap.clip);
    if (snap?.action) seenActionsAtB.add(snap.action);
    if (localA.hasStar || localA.z <= -3.1) break;
  }
  await pageA.keyboard.up('KeyW');
  await pageA.keyboard.down('Space');
  await pageA.waitForTimeout(180);
  await pageA.keyboard.up('Space');
  await pageA.keyboard.press('KeyF');
  for (let i = 0; i < 8; i += 1) {
    await pageA.waitForTimeout(100);
    const snap = await pageB.evaluate((peerId) => window.__worldNet?.remotePlayers?.[peerId], idA);
    if (snap?.clip) seenClipsAtB.add(snap.clip);
    if (snap?.action) seenActionsAtB.add(snap.action);
  }

  await pageB.waitForFunction(
    () => window.__worldNet?.collectedStars?.includes('star-1'),
    null,
    { timeout: 10_000 },
  );

  const endRemoteA = await pageB.evaluate((peerId) => window.__worldNet.remotePlayers[peerId], idA);
  const moveDistA = Math.hypot(
    endRemoteA.pos[0] - initialRemoteA[0],
    endRemoteA.pos[2] - initialRemoteA[2],
  );
  assert(moveDistA > 0.4, `P2P: B hat Bewegung von A nicht gesehen (dist=${moveDistA.toFixed(3)})`);
  assert(
    seenClipsAtB.has('gehen') || seenClipsAtB.has('laufen') || seenClipsAtB.has('springen') || seenClipsAtB.has('fallen'),
    `P2P: Kein Bewegungs-Clip von A bei B empfangen (${[...seenClipsAtB].join(', ')})`,
  );
  assert(seenActionsAtB.has('winken'), `P2P: Winken-Aktion von A kam bei B nicht an`);
  assert(endRemoteA.mode === 'webrtc', `P2P: Erwarteter Kanal 'webrtc', erhalten '${endRemoteA.mode}'`);

  const hasPlayerInCtxB = await pageB.evaluate(
    (peerId) => window.__worldContext?.nearbyObjects?.some((o) => o.kind === 'player' && o.id === `player:${peerId}`),
    idA,
  );
  assert(hasPlayerInCtxB, `P2P: player:${idA} fehlt in B.__worldContext.nearbyObjects`);

  // Später Nachzügler C erhält automatisch den Snapshot inkl. star-1 per WebRTC.
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pageC = await openPlayground(ctxC, roomUrl, 'C', errors);
  await pageC
    .waitForFunction(
      () =>
        window.__worldNet?.collectedStars?.includes('star-1') &&
        (window.__worldNet?.peers?.length ?? 0) >= 2 &&
        window.__worldNet?.mode === 'webrtc',
      null,
      { timeout: 25_000 },
    )
    .catch(async (err) => {
      const diagA = await pageA.evaluate(() => window.__worldNet ?? null).catch(() => null);
      const diagB = await pageB.evaluate(() => window.__worldNet ?? null).catch(() => null);
      const diagC = await pageC.evaluate(() => window.__worldNet ?? null).catch(() => null);
      console.error('C-Diagnose:', JSON.stringify({ diagA, diagB, diagC, errors }, null, 2));
      throw err;
    });
  const cSnapshot = await pageC.evaluate(() => window.__worldNet);

  // Host A verlässt den Raum -> B wird deterministisch neuer Host, C bestätigt B als Host.
  await ctxA.close();
  await pageB.waitForFunction(() => window.__worldNet?.isHost === true, null, { timeout: 20_000 });
  await pageC.waitForFunction((nextHost) => window.__worldNet?.hostMemberId === nextHost, idB, { timeout: 20_000 });

  summary.p2p = {
    roomHash,
    moveDistA: Number(moveDistA.toFixed(2)),
    clipsAtB: [...seenClipsAtB],
    actionsAtB: [...seenActionsAtB],
    lateJoinerStars: cSnapshot.collectedStars,
    newHostIdAfterLeave: idB,
    channelB: endRemoteA.mode,
    channelC: cSnapshot.mode,
  };

  await ctxB.close();
  await ctxC.close();

  // -------------------------------------------------------------------------
  // Szenario 2: 10-Hz-WebSocket-Fallback ohne P2P (?fallback=1)
  const roomRes = await fetch(`${serverBase}/rooms`, {
    method: 'POST',
    headers: { Origin: webBase, 'Content-Type': 'application/json' },
    body: JSON.stringify({ isPublic: false }),
  });
  assert(roomRes.ok, `Fallback-Raum anlegen fehlgeschlagen: HTTP ${roomRes.status}`);
  const { code: fallbackCode, invite: fallbackInvite } = await roomRes.json();
  const fallbackUrl = `${webBase}/#/spielwiese/${encodeURIComponent(fallbackCode)}?fallback=1&einladung=${fallbackInvite}`;

  const ctxD = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxE = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pageD = await openPlayground(ctxD, fallbackUrl, 'D', errors);
  const pageE = await openPlayground(ctxE, fallbackUrl, 'E', errors);

  const idD = await pageD.evaluate(() => window.__worldNet.localMemberId);
  await pageE.waitForFunction(
    (peerId) =>
      window.__worldNet?.mode === 'fallback' &&
      window.__worldNet?.fallbackForced === true &&
      Boolean(window.__worldNet.remotePlayers?.[peerId]),
    idD,
    { timeout: 25_000 },
  );

  const initialRemoteD = await pageE.evaluate((peerId) => window.__worldNet.remotePlayers[peerId].pos, idD);
  await pageD.locator('.spw-stage').click();
  await pageD.keyboard.down('KeyW');
  const clipsFallback = new Set();
  for (let i = 0; i < 25; i += 1) {
    await pageD.waitForTimeout(100);
    const [localD, snap] = await Promise.all([
      pageD.evaluate(() => ({
        z: window.__worldContext?.player?.pos?.[2] ?? 0,
        hasStar: window.__worldNet?.collectedStars?.includes('star-1') ?? false,
      })),
      pageE.evaluate((peerId) => window.__worldNet?.remotePlayers?.[peerId], idD),
    ]);
    if (snap?.clip) clipsFallback.add(snap.clip);
    if (localD.hasStar || localD.z <= -3.1) break;
  }
  await pageD.keyboard.up('KeyW');
  await pageD.waitForTimeout(250);

  await pageE.waitForFunction(
    () => window.__worldNet?.collectedStars?.includes('star-1'),
    null,
    { timeout: 10_000 },
  );
  const endRemoteD = await pageE.evaluate((peerId) => window.__worldNet.remotePlayers[peerId], idD);
  const moveDistD = Math.hypot(
    endRemoteD.pos[0] - initialRemoteD[0],
    endRemoteD.pos[2] - initialRemoteD[2],
  );
  assert(moveDistD > 0.4, `Fallback: E hat Bewegung von D nicht gesehen (dist=${moveDistD.toFixed(3)})`);
  assert(endRemoteD.mode === 'fallback', `Fallback: Erwarteter Kanal 'fallback', erhalten '${endRemoteD.mode}'`);

  summary.fallback = {
    code: fallbackCode,
    moveDistD: Number(moveDistD.toFixed(2)),
    clipsAtE: [...clipsFallback],
    starsAtE: await pageE.evaluate(() => window.__worldNet.collectedStars),
    mode: endRemoteD.mode,
  };

  await ctxD.close();
  await ctxE.close();

  await sammelfieberScenario();
  await kisteScenario();

  assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  stopChildren();
}
