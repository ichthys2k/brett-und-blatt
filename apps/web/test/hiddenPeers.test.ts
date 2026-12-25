import { afterEach, describe, expect, it, vi } from 'vitest';
import { readHiddenPeers, writeHiddenPeers } from '../src/lib/hiddenPeers';

afterEach(() => vi.unstubAllGlobals());

describe('Ausgeblendete im Welt-Raum', () => {
  it('bleibt je Raum erhalten und übersteht kaputten Inhalt', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
    writeHiddenPeers('ABCD', new Set(['m1']));
    expect([...readHiddenPeers('ABCD')]).toEqual(['m1']);
    expect([...readHiddenPeers('EFGH')]).toEqual([]);
    data.set('brett-und-blatt:ausgeblendet:ABCD', '{kaputt');
    expect([...readHiddenPeers('ABCD')]).toEqual([]);
  });
});
