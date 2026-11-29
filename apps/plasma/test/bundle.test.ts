import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { applyBackupPut } from '../../../packages/online/src/backup';
import { makeWidgetCode } from '../src/code';
import type * as Logic from '../src/logic';
import { logicOptions } from '../scripts/bundle.mjs';

/*
 * Die gebaute Logik-Datei, wie QML sie lädt (#1028): ohne `TextEncoder`, `atob`, `crypto`, `fetch` und `BigInt`. Läuft der
 * ganze Weg – Verbinden, Backen, Abgleich mit nachgebautem Server, Abfrage – so auch in plasmashell. Die echte Probe in
 * qml6 beschreibt `apps/plasma/README.md`.
 */

type Bub = typeof Logic;

async function loadBundle(): Promise<Bub> {
  const result = await build({ ...logicOptions(), write: false, minify: false });
  const code = result.outputFiles[0]!.text.replace('.pragma library', '');
  const blocked = ['TextEncoder', 'TextDecoder', 'atob', 'btoa', 'crypto', 'fetch', 'BigInt', 'XMLHttpRequest', 'structuredClone'];
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- Absicht: die Datei in einer Umgebung ohne diese Namen ausführen
  return new Function(...blocked, `${code}\nreturn Bub;`)(...blocked.map(() => undefined)) as Bub;
}

/** Nachgebauter Server über eine XMLHttpRequest-artige Schnittstelle, wie QML sie bietet. */
function fakeXhr() {
  const store = new Map<string, { data: string; rev: number }>();
  const urls: string[] = [];
  const factory = () => {
    const x = {
      method: '',
      url: '',
      readyState: 0,
      status: 0,
      responseText: '',
      onreadystatechange: null as (() => void) | null,
      open(method: string, url: string) {
        x.method = method;
        x.url = url;
      },
      setRequestHeader() {},
      send(body?: string) {
        urls.push(`${x.method} ${x.url}`);
        const path = new URL(x.url).pathname;
        let status = 404;
        let reply: unknown = {};
        if (path.startsWith('/sicherung/') && x.method === 'PUT') {
          const id = path.split('/').pop()!;
          const result = applyBackupPut(store.has(id) ? { ...store.get(id)!, at: 0 } : null, JSON.parse(body ?? '{}'), 0);
          status = result.status;
          if (result.status === 409) reply = result.current ? { data: result.current.data, rev: result.current.rev } : { rev: 0 };
          if (result.status === 200) {
            store.set(id, { data: result.stored.data, rev: result.stored.rev });
            reply = { rev: result.stored.rev };
          }
        } else if (path === '/rooms/open') {
          status = 200;
          reply = [{ code: '🐻🦊🌈🚀', gameId: 'uno', gameName: 'Eins!', gameEmoji: '🃏', totalSeats: 4, filledSeats: 1 }];
        } else if (path === '/brett') {
          status = 200;
          reply = { count: 2 };
        }
        queueMicrotask(() => {
          x.readyState = 4;
          x.status = status;
          x.responseText = JSON.stringify(reply);
          x.onreadystatechange?.();
        });
      },
    };
    return x;
  };
  return { factory, urls };
}

describe('Logik-Datei für QML', () => {
  it('läuft ohne Web-Werkzeuge: verbinden, backen, abgleichen, abfragen', async () => {
    const Bub = await loadBundle();
    const link = Bub.readLink(makeWidgetCode({ passKey: 'Q'.repeat(43), server: 'http://srv', origin: 'http://web', allowed: true, favorites: [] }))!;
    const server = fakeXhr();
    let a = Bub.connect(Bub.loadStore(null, 'a'), link);
    let b = Bub.connect(Bub.loadStore(null, 'b'), link);
    for (let i = 0; i < 7; i++) a = Bub.bake(a, link, Date.now());
    for (let i = 0; i < 4; i++) b = Bub.bake(b, link, Date.now());
    a = Bub.applySync(a, await Bub.sync(a, link, server.factory), Date.now());
    b = Bub.applySync(b, await Bub.sync(b, link, server.factory), Date.now());
    a = Bub.applySync(a, await Bub.sync(a, link, server.factory), Date.now());
    expect(Bub.display(a, link, Date.now()).stock).toBe('11');
    expect(Bub.display(b, link, Date.now()).stock).toBe('11');
    expect(server.urls.every((u) => u.includes('client=brezelbach-kde'))).toBe(true);
    expect(server.urls.some((u) => u.startsWith('GET') && u.includes('/sicherung/'))).toBe(false);

    const polled = await Bub.poll(link.server, server.factory);
    expect(polled.board).toBe(2);
    const shown = Bub.applyPoll(Bub.applyPoll(a, link, { rooms: [], board: 0 }, 0, true).store, link, polled, 1, true);
    expect(shown.notices.map((n) => n.title)).toEqual(['Neue Runde: Eins!']);
  });

  it('meldet Fehler als lesbaren Text', async () => {
    const Bub = await loadBundle();
    const link = Bub.readLink(makeWidgetCode({ passKey: 'Q'.repeat(43), server: 'http://srv', origin: 'http://web', allowed: true, favorites: [] }))!;
    const offline = () => ({ open() {}, setRequestHeader() {}, readyState: 0, status: 0, responseText: '', onreadystatechange: null as (() => void) | null, send() { queueMicrotask(() => { (this as { readyState: number }).readyState = 4; this.onreadystatechange?.(); }); } });
    const s = Bub.bake(Bub.connect(Bub.loadStore(null, 'a'), link), link, 1);
    await expect(Bub.sync(s, link, offline)).rejects.toBe('Keine Verbindung zum Spieleserver.');
  });
});
