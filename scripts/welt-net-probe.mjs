// Playwright-Mehrgeräte-Probe für WorldNet (#1611, W4 #1616):
// startet lokalen Spieleserver (`wrangler dev`) und Vite-Dev-Server (`apps/web`) mit freiem Port
// (sofern nicht über --server / --web vorgegeben) und prüft mit Chromium + SwiftShader:
// 1. P2P via RtcMesh zwischen Desktop (A) und Handy-Touch (B): Bewegung, Sprung, Winken, Clip-Sync,
//    gesammelter Stern, `player` in `__worldContext`.
// 2. Später Nachzügler (C) erhält aktuellen Snapshot (gesammelte Sterne) automatisch.
// 3. Host-Übergabe beim Schließen von A: B übernimmt deterministisch, C sieht B als Host.
// 4. 10-Hz-WebSocket-Fallback (?fallback=1) zwischen D und E ohne P2P.
//
//   node scripts/welt-net-probe.mjs
//   node scripts/welt-net-probe.mjs --server http://127.0.0.1:8787 --web http://127.0.0.1:5173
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
};

try {
  // -------------------------------------------------------------------------
  // Szenario 1: P2P via RtcMesh (Desktop A + Handy B + Nachzügler C + Host-Wechsel)
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  const pageA = await openPlayground(ctxA, `${webBase}/#/spielwiese`, 'A', errors);
  await pageA.locator('[data-action="create-room"]').click();
  await pageA.waitForFunction(
    () => window.location.hash.startsWith('#/spielwiese/') && window.__worldNet?.isHost === true,
    null,
    { timeout: 20_000 },
  );

  const roomHash = await pageA.evaluate(() => window.location.hash);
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
  const { code: fallbackCode } = await roomRes.json();
  const fallbackUrl = `${webBase}/#/spielwiese/${encodeURIComponent(fallbackCode)}?fallback=1`;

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

  assert(errors.length === 0, `Browser-Fehler aufgetreten: ${errors.join(' | ')}`);
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  stopChildren();
}
