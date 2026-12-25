import { beforeEach, describe, expect, it, vi } from 'vitest';

const CODE = '🦊🍎🚀🎈';
const [OLD, NEXT] = ['a1'.repeat(8), 'b2'.repeat(8)] as const;
const link = (path: string, invite?: string) => `https://spiele.lipponer.de/#/${path}/${encodeURIComponent(CODE)}${invite ? `?einladung=${invite}` : ''}`;

describe('Einladungsschlüssel privater Räume', () => {
  let store: typeof import('../src/lib/roomInvite');
  let hash = '';
  beforeEach(async () => {
    vi.resetModules();
    const items = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => items.set(k, v) });
    hash = '';
    vi.stubGlobal('window', { location: { get hash() { return hash; } } });
    store = await import('../src/lib/roomInvite');
  });

  it('liest den Schlüssel aus Links jeder Art, nie aus dem bloßen Code', () => {
    for (const path of ['raum', 'tisch', 'welt/kloetzchenland', 'rumpelpfad', 'spielwiese']) expect(store.inviteFromText(link(path, OLD))).toEqual({ code: CODE, invite: OLD });
    for (const text of [CODE, link('raum'), link('raum', 'kurz'), 'https://x/#/raum/%E0%A4%A?einladung=' + OLD]) expect(store.inviteFromText(text)).toBeNull();
  });

  it('hängt ihn an Adressen an, auch hinter vorhandene Angaben', () => {
    expect(store.withInvite('#/raum/x', CODE)).toBe('#/raum/x');
    store.rememberInvite(CODE, OLD);
    expect(store.withInvite('#/raum/x', CODE)).toBe(`#/raum/x?einladung=${OLD}`);
    expect(store.withInvite('#/welt/x?fallback=1', CODE)).toBe(`#/welt/x?fallback=1&einladung=${OLD}`);
    expect(store.withInvite('#/raum/x', CODE, null)).toBe('#/raum/x');
  });

  it('nimmt ihn aus der Adresse und folgt danach dem Raum; ein neuer Link gilt wieder', () => {
    hash = new URL(link('raum', OLD)).hash;
    expect(store.inviteFor(CODE)).toBe(OLD);
    store.rememberInvite(CODE, NEXT);
    expect(store.inviteFor(CODE)).toBe(NEXT);
    hash = new URL(link('raum', 'c3'.repeat(8))).hash;
    expect(store.inviteFor(CODE)).toBe('c3'.repeat(8));
  });
});
