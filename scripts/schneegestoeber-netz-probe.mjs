// Netz-Probe für „Schneegestöber“ mit 32 Plätzen: mehrere Browser in einem privaten Raum, dazu auf Wunsch Statisten, die nur das
// offene Protokoll sprechen und deshalb alles über den Raum-Server bekommen. Freie Plätze spielen Bots.
//
//   corepack pnpm --filter @brett-und-blatt/server dev                       (in einem anderen Fenster; :8787)
//   VITE_GAME_SERVER=http://127.0.0.1:8787 corepack pnpm build && corepack pnpm --filter @brett-und-blatt/web preview --port 4173
//   node scripts/schneegestoeber-netz-probe.mjs [--gaeste 6] [--statisten 0] [--rueckfall 0] [--sekunden 20] [--karte uracher-kessel]
//                                               [--leicht 0] [--squad 1] [--web http://127.0.0.1:4173] [--server http://127.0.0.1:8787]
//
// Geprüft wird: Alle Browser verbinden sich im Stern (nur mit der Leitung), sehen dieselbe Runde mit 32 Figuren, bekommen Rahmen,
// können abspringen, und nach dem Weggang der Leitung läuft die Runde bei der nächsten weiter. `--rueckfall n`: So viele Browser
// verzichten auf die direkte Verbindung. `--leicht n`: So viele Gäste ohne 3D-Bild laufen zusammen in einer Seite, mit echter
// direkter Verbindung über denselben Transport wie die Welt; damit lässt sich ein voller Raum auf einem Rechner aufbauen.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const web = arg('web', 'http://127.0.0.1:4173').replace(/\/+$/, '');
const server = arg('server', 'http://127.0.0.1:8787').replace(/\/+$/, '');
const guests = Number(arg('gaeste', 6));
const extras = Number(arg('statisten', 0));
const light = Number(arg('leicht', 0));
const fallback = Number(arg('rueckfall', 0));
const seconds = Number(arg('sekunden', 20));
const map = arg('karte', 'uracher-kessel');
const squadSize = Number(arg('squad', 1));
const executablePath = [process.env.RAUCHTEST_CHROMIUM].find((p) => p && existsSync(p));

/** Alle Menschen, Leichten und Statisten im Raum. */
const all = 1 + guests + light + extras;
const failures = [];
const check = (ok, text) => {
  console.log(`${ok ? 'ok    ' : 'FEHLER'} ${text}`);
  if (!ok) failures.push(text);
};

const res = await fetch(`${server}/rooms`, { method: 'POST', headers: { Origin: web, 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: false, world: true }) });
if (res.status !== 201) throw new Error(`Raum anlegen: ${res.status} ${await res.text()}`);
const { code, invite } = await res.json();

/** Statist: angemeldet und in der Welt, ohne WebRTC; zählt Rahmen und Fehler. */
class Extra {
  frames = 0;
  lobby = null;
  bytes = 0;
  rtc = 0;
  errors = [];
  constructor(i) {
    this.ws = new WebSocket(`${server.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}?client=schnee-probe`);
    this.ready = new Promise((resolve, reject) => {
      this.ws.onerror = () => reject(new Error('Statist kommt nicht in den Raum'));
      this.ws.onopen = () => {
        this.ws.send(JSON.stringify({ type: 'hello', protocol: 2, token: `statist-${i}-${Math.random().toString(36).slice(2)}-0123456789`, name: `Statist ${i}`, avatar: '🦊', invite }));
        this.ws.send(JSON.stringify({ type: 'world', on: true }));
        resolve();
      };
    });
    this.ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.type === 'rtc') this.rtc += 1;
      if (m.type === 'error') this.errors.push(m.code ?? m.message);
      if (m.type !== 'worldEvent') return;
      const ev = JSON.parse(m.payload).p;
      if (ev?.t === 'lobby') this.lobby = ev.lobby;
      if (ev?.t !== 'frame') return;
      this.frames += 1;
      this.bytes += m.payload.length;
    };
  }
}

/** Leichte Gäste: echter Transport der Welt, aber weder React noch 3D. */
async function lightScript() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const require = createRequire(import.meta.url);
  const { build } = await import(require.resolve('vite', { paths: [`${root}apps/web`] }));
  const entry = '\0leicht';
  const source = `
    import { MeshHostTransport } from '${root}packages/welt3d/src/net/MeshHostTransport.ts';
    import { FrameReader, acceptWire } from '${root}packages/worlds/schneegestoeber/src/net.ts';
    window.startLight = (count, url, server, invite) => {
      window.light = Array.from({ length: count }, (_, i) => {
        const g = { frames: 0, bytes: 0, tick: 0, bad: 0, me: -1, state: '', id: '' };
        const on = { rtc: new Set(), worldPose: new Set(), worldEvent: new Set() };
        const ws = new WebSocket(url);
        let tr = null;
        const reader = new FrameReader();
        let round = -1;
        const hear = (kind) => (h) => (on[kind].add(h), () => on[kind].delete(h));
        ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', protocol: 2, token: 'leicht-' + i + '-' + crypto.randomUUID(), name: 'Leicht ' + i, avatar: 'A', invite }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.type === 'welcome') g.id = m.you ?? m.memberId;
          if (m.type === 'room') {
            g.id ||= m.you ?? m.members.find((x) => x.name === 'Leicht ' + i)?.id;
            if (!tr) {
              tr = new MeshHostTransport({ bridge: { send: (x) => ws.readyState === 1 && ws.send(JSON.stringify(x)), onRtc: hear('rtc'), onWorldPose: hear('worldPose'), onWorldEvent: hear('worldEvent') }, localMemberId: g.id, serverUrl: server, topology: 'star', eventFilter: acceptWire });
              tr.onEvent((_f, ev) => {
                if (ev.t === 'lobby') round = ev.lobby.round;
                if (ev.t !== 'frame') return;
                g.frames += 1;
                g.bytes += ev.f.length;
                const got = reader.read(ev.f);
                if (!got) return void (g.bad += 1);
                g.tick = got.view.tick;
                g.me = got.me;
                g.state = got.view.own.find((f) => f.id === got.me)?.state ?? '';
              });
              g.direct = () => tr.getPeerStatuses().filter((p) => p.mode === 'webrtc').length;
              g.jump = () => tr.sendEventTo(tr.hostMemberId, { t: 'in', round, h: {}, o: { jump: { x: 0, z: 0 } } });
            }
            tr.syncRoom(m);
          }
          for (const h of on[m.type] ?? []) h(m);
        };
        return g;
      });
    };`;
  const out = await build({
    root, configFile: false, logLevel: 'error',
    plugins: [{ name: 'leicht', resolveId: (id) => (id.endsWith('leichte-gaeste.js') ? entry : null), load: (id) => (id === entry ? source : null) }],
    build: { write: false, minify: false, lib: { entry: 'leichte-gaeste.js', name: 'leicht', formats: ['iife'] } },
  });
  return (Array.isArray(out) ? out[0] : out).output[0].code;
}

const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
const errors = [];
const pages = [];
const cast = [];
try {
  for (let i = 0; i <= guests; i += 1) {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 240 }, deviceScaleFactor: 0.5 });
    await ctx.addInitScript(() => {
      // Zählt mit: offene Verbindungen, Nachrichten und Byte auf dem verlässlichen Kanal.
      const w = window;
      w.__netz = { pcs: [], inFrames: 0, inBytes: 0, outBytes: 0 };
      const Original = w.RTCPeerConnection;
      w.RTCPeerConnection = class extends Original {
        constructor(...a) {
          super(...a);
          w.__netz.pcs.push(this);
        }
        createDataChannel(...a) {
          const channel = super.createDataChannel(...a);
          if (a[0] === 'ereignis') {
            channel.addEventListener('message', (e) => {
              w.__netz.inBytes += e.data.length;
              if (e.data.includes('"t":"frame"')) w.__netz.inFrames += 1;
            });
            const send = channel.send.bind(channel);
            channel.send = (data) => {
              w.__netz.outBytes += data.length;
              send(data);
            };
          }
          return channel;
        }
      };
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${i}: ${e.message}`));
    const slow = i > guests - fallback;
    await page.goto(`${web}/#/welt/schneegestoeber/${encodeURIComponent(code)}${slow ? '?fallback=1' : ''}`);
    await page.locator('[data-world-stage="schneegestoeber"]').waitFor({ timeout: 60_000 });
    pages.push({ page, slow });
    if (i === 0) await page.locator('[data-action="start-round"]').waitFor({ timeout: 60_000 });
  }
  for (let i = 0; i < extras; i += 1) cast.push(new Extra(i));
  await Promise.all(cast.map((x) => x.ready));
  const host = pages[0].page;
  let crowd = null;
  if (light) {
    crowd = await (await browser.newContext()).newPage();
    crowd.on('pageerror', (e) => errors.push(`leicht: ${e.message}`));
    await crowd.goto(`${web}/404.html`);
    await crowd.evaluate(await lightScript());
    await crowd.evaluate(([n, url, s, i]) => window.startLight(n, url, s, i), [light, `${server.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}`, server, invite]);
  }
  await host.waitForFunction((n) => document.querySelectorAll('.sng-roster li').length === n, all, { timeout: 60_000 });
  const pick = (label) => host.getByRole('radio', { name: label, exact: true }).or(host.getByRole('button', { name: label, exact: true })).first().click();
  await pick('32');
  if (squadSize > 1) await pick(squadSize === 2 ? 'Zu zweit' : 'Zu viert');
  if (map === 'graukarte-1km') await pick('Graukarte');
  const open = () => window.__netz.pcs.filter((p) => p.connectionState === 'connected').length;
  const direct = guests - fallback + light;
  await host.waitForFunction((n) => window.__netz.pcs.filter((p) => p.connectionState === 'connected').length >= n, direct, { timeout: 60_000 }).catch(() => {});
  check((await host.evaluate(open)) === direct, `Leitung ist mit ${await host.evaluate(open)} von ${direct} Gästen direkt verbunden`);
  for (const [i, { page, slow }] of pages.slice(1).entries()) {
    const n = await page.evaluate(() => window.__netz.pcs.filter((p) => p.connectionState !== 'closed').length);
    check(n === (slow ? 0 : 1), `Gast ${i + 1} hält ${n} Verbindung(en)${slow ? ' (Rückfall)' : ''}`);
  }
  await host.locator('[data-action="start-round"]:not([disabled])').click({ timeout: 60_000 });
  for (const { page } of pages) await page.waitForFunction(() => window.__schneegestoeber?.store.view, null, { timeout: 60_000 });
  const figures = await host.evaluate(() => window.__schneegestoeber.hostRef.current.state.figures.length);
  const people = await host.evaluate(() => window.__schneegestoeber.hostRef.current.state.figures.filter((f) => f.by).length);
  check(figures === 32 && people === all, `Runde mit ${figures} Figuren, davon ${people} Menschen bzw. Statisten`);

  // Absprung aus dem Luftschiff bei jedem Gast über die Eingabe der Oberfläche.
  await host.waitForFunction(() => window.__schneegestoeber.store.view.phase === 'flight', null, { timeout: 60_000 });
  await host.waitForFunction(() => {
    const s = window.__schneegestoeber.hostRef.current.state;
    return Math.abs(s.ship.x - s.area.x) < s.area.w / 2 - 50 && Math.abs(s.ship.z - s.area.z) < s.area.d / 2 - 50;
  }, null, { timeout: 60_000 });
  const jumped = [];
  for (const [i, { page }] of pages.entries()) {
    await page.keyboard.press('Space');
    const ok = await page.waitForFunction(() => {
      const { store } = window.__schneegestoeber;
      const me = store.view?.own.find((f) => f.id === store.me);
      return me && me.state !== 'ship';
    }, null, { timeout: 15_000 }).then(() => true, () => false);
    const phase = await host.evaluate(() => window.__schneegestoeber.store.view.phase);
    jumped.push(ok && phase === 'flight');
    if (!ok) console.log(`       ${i === 0 ? 'Leitung' : `Gast ${i}`} noch an Bord (Phase ${phase})`);
  }
  check(jumped.filter(Boolean).length === pages.length, `${jumped.filter(Boolean).length} von ${pages.length} sind mit der Leertaste abgesprungen`);

  if (crowd) {
    await crowd.evaluate(() => window.light.forEach((g) => g.jump()));
    await crowd.waitForFunction(() => window.light.every((g) => g.state && g.state !== 'ship'), null, { timeout: 5_000 }).catch(() => {});
    const [ok, phase] = [await crowd.evaluate(() => window.light.filter((g) => g.state && g.state !== 'ship').length), await host.evaluate(() => window.__schneegestoeber.store.view.phase)];
    check(ok === light && phase === 'flight', `${ok} von ${light} leichten Gästen sind abgesprungen (Phase ${phase})`);
  }

  const measure = async () => {
    const read = () => Promise.all(pages.map(({ page }) => page.evaluate(() => ({ ...window.__netz, pcs: 0, tick: window.__schneegestoeber.store.view?.tick ?? 0, t: performance.now() }))));
    const a = await read();
    const la = crowd && (await crowd.evaluate(() => window.light.map((g) => ({ ...g }))));
    const ea = cast.map((x) => ({ frames: x.frames, bytes: x.bytes }));
    await sleep(seconds * 1000);
    const b = await read();
    const lb = crowd && (await crowd.evaluate(() => window.light.map((g) => ({ ...g }))));
    if (crowd) {
      const list = (f) => lb.map((g, i) => f(g, la[i]) / seconds);
      const span = (v) => `${Math.min(...v).toFixed(1)} bis ${Math.max(...v).toFixed(1)}`;
      console.log(`Leichte Gäste: je ${span(list((x, y) => x.frames - y.frames))} Rahmen/s, ${span(list((x, y) => (x.bytes - y.bytes) / 1000))} kB/s, Runde rückt ${span(list((x, y) => x.tick - y.tick))} Schritte/s vor, unlesbar ${lb.reduce((n, g) => n + g.bad, 0)}`);
      check(lb.every((g, i) => g.frames - la[i].frames > 3 * seconds), 'Alle leichten Gäste bekommen laufend Rahmen');
    }
    return { all: b.map((x, i) => ({ s: (x.t - a[i].t) / 1000, frames: x.inFrames - a[i].inFrames, inB: x.inBytes - a[i].inBytes, outB: x.outBytes - a[i].outBytes, ticks: x.tick - a[i].tick })), extra: cast.map((x, i) => ({ frames: x.frames - ea[i].frames, bytes: x.bytes - ea[i].bytes })) };
  };
  await host.waitForFunction(() => window.__schneegestoeber.store.view.phase === 'play', null, { timeout: 60_000 });
  const m = await measure();
  const kb = (n) => (n / 1000).toFixed(1);
  console.log(`Leitung: ${(m.all[0].ticks / m.all[0].s).toFixed(1)} Schritte/s, sendet direkt ${kb(m.all[0].outB / m.all[0].s)} kB/s`);
  for (const [i, x] of m.all.slice(1).entries()) {
    const slow = pages[i + 1].slow;
    console.log(`Gast ${i + 1}${slow ? ' (Rückfall)' : ''}: ${(x.frames / x.s).toFixed(1)} Rahmen/s direkt, ${kb(x.inB / x.s)} kB/s, Runde rückt ${(x.ticks / x.s).toFixed(1)} Schritte/s vor`);
    check(x.ticks > 0 && (slow || x.frames / x.s > 3), `Gast ${i + 1} bekommt laufend Rahmen`);
  }
  if (cast.length) {
    const n = m.extra.map((x) => x.frames);
    const sum = n.reduce((a, b) => a + b, 0);
    console.log(`Statisten über den Raum-Server: zusammen ${(sum / seconds).toFixed(1)} Rahmen/s, je Statist ${Math.min(...n)} bis ${Math.max(...n)} in ${seconds} s, Vermittlungsnachrichten je Statist höchstens ${Math.max(...cast.map((x) => x.rtc))}`);
    check(cast.every((x) => x.lobby?.setup.slots === 32 && x.lobby.roster.length === all), 'Jeder Statist kennt die Aufstellung mit 32 Plätzen');
    check(cast.every((x) => x.frames > 0), 'Kein Statist geht leer aus');
    check(cast.every((x) => x.errors.length === 0), `Server meldet Statisten keine Fehler ${[...new Set(cast.flatMap((x) => x.errors))].join()}`);
  }
  const speed = await host.evaluate(() => window.__schneegestoeber.leistung());
  console.log(`Bild der Leitung: ${speed?.calls} Aufrufe, ${speed?.triangles} Dreiecke`);

  // Übergabe: Die Leitung verlässt den Raum.
  const before = await host.evaluate(() => window.__schneegestoeber.store.view.tick);
  await pages[0].page.context().close();
  for (const x of cast) x.ws.close();
  await crowd?.context().close();
  pages.shift();
  const next = await Promise.any(pages.map(async (p, i) => {
    await p.page.waitForFunction(() => window.__schneegestoeber?.hostRef.current, null, { timeout: 90_000 });
    return i;
  })).catch(() => -1);
  check(next >= 0, `Gast ${next + 1} übernimmt die Leitung`);
  if (next >= 0) {
    await sleep(8000);
    const state = await pages[next].page.evaluate(() => {
      const s = window.__schneegestoeber.hostRef.current?.state;
      return s && { tick: s.tick, figures: s.figures.length, phase: s.phase };
    });
    check(state && state.figures === 32 && state.tick > before - 160, `Die Runde läuft weiter (Schritt ${before} → ${state?.tick})`);
    const ticks = () => Promise.all(pages.map(({ page }) => page.evaluate(() => window.__schneegestoeber.store.view?.tick ?? 0)));
    const a = await ticks();
    await sleep(6000);
    const b = await ticks();
    check(b.every((x, i) => x > a[i]), `Alle ${pages.length} bekommen weiter Rahmen (${b.map((x, i) => x - a[i]).join(', ')} Schritte in 6 s)`);
  }
  check(errors.length === 0, `Keine Fehler in den Seiten ${errors.slice(0, 3).join(' | ')}`);
} finally {
  await browser.close();
}
if (failures.length) {
  console.log(`\n${failures.length} Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Prüfungen bestanden');
process.exit(0);
