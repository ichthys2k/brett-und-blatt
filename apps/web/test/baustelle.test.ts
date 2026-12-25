import { afterEach, describe, expect, it, vi } from 'vitest';
import { BaustellenVerbindung } from '../src/lib/baustelle';

vi.mock('../src/lib/server', () => ({ GAME_SERVER: 'http://server.test' }));
vi.mock('../src/lib/storage', () => ({ storage: { loadProfile: () => ({ name: 'Alex' }) } }));

/** Erste Nachricht an den Server für eine Verbindung mit oder ohne Einladung. */
function hallo(einladung: string | null): unknown {
  const gesendet: string[] = [];
  class Ws {
    static OPEN = 1;
    readyState = 1;
    onopen: (() => void) | null = null;
    send = (t: string) => gesendet.push(t);
    close = () => {};
    constructor() {
      letzte = this;
    }
  }
  let letzte: Ws | null = null;
  vi.stubGlobal('WebSocket', Ws);
  const v = new BaustellenVerbindung(einladung, () => {});
  letzte!.onopen?.();
  v.beende();
  return JSON.parse(gesendet[0] ?? 'null');
}

describe('Baustellen-Verbindung', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nennt beim Zusehen keinen Namen', () => {
    expect(hallo(null)).toEqual({ t: 'hallo', grund: 2, kranz: 1, name: '' });
  });

  it('nennt mit Einladung den Passnamen', () => {
    expect(hallo('abc')).toEqual({ t: 'hallo', grund: 2, kranz: 1, einladung: 'abc', name: 'Alex' });
  });
});
