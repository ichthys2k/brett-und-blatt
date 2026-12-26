import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateMember, createClass } from '../../../packages/online/src/classroom';

/* Zwei Fenster am selben Speicher: Das veraltete darf weder unter dem neuen Pass schreiben noch als er auftreten. */

class FakeStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  get length() {
    return this.data.size;
  }
}

const TOKEN_A = 'a'.repeat(32);
const TOKEN_B = 'b'.repeat(32);
let shared: FakeStorage;

/** Ein Fenster: eigene Module, eigene Speicherfunktionen, gemeinsame Daten. */
async function openTab() {
  vi.resetModules();
  class TabStorage extends FakeStorage {}
  const local = new TabStorage();
  local.data = shared.data;
  const listeners: ((e: { key: string }) => void)[] = [];
  const reload = vi.fn();
  const win = { localStorage: local, Storage: TabStorage, location: { reload, hash: '' }, addEventListener: (_: string, fn: (e: { key: string }) => void) => void listeners.push(fn), dispatchEvent: () => true };
  vi.stubGlobal('window', { localStorage: local });
  const guard = await import('../src/lib/passGuard');
  const { passBook } = await import('../src/lib/passes');
  guard.installPassGuard(win as unknown as Window & typeof globalThis);
  return { local, passBook, guard, reload, notify: () => listeners.forEach((fn) => fn({ key: 'brett-und-blatt:pass-aktiv' })) };
}

beforeEach(() => {
  shared = new FakeStorage();
  shared.setItem('brett-und-blatt:profil', JSON.stringify({ name: 'Anna', avatar: '🦊' }));
  shared.setItem('brett-und-blatt:geraet', JSON.stringify(TOKEN_A));
});

const ANNA = { name: 'Anna', avatar: '🦊', hasCode: false };

describe('Fenster mit veraltetem Pass', () => {
  it('lädt neu, schreibt nichts in den neuen Pass und tritt nicht als er auf', async () => {
    const first = await openTab();
    first.passBook.touch(ANNA);
    const old = await openTab();

    // Im anderen Fenster: neuer Pass, mit eigenem Namen und eigener Kennung.
    const switching = await openTab();
    switching.passBook.createNew(ANNA);
    shared.setItem('brett-und-blatt:profil', JSON.stringify({ name: 'Ben', avatar: '🐸' }));
    shared.setItem('brett-und-blatt:geraet', JSON.stringify(TOKEN_B));

    vi.useFakeTimers();
    old.notify();
    old.local.setItem('brett-und-blatt:profil', JSON.stringify({ name: 'Anna', avatar: '🦊' }));
    old.local.removeItem('brett-und-blatt:geraet');
    expect(JSON.parse(shared.getItem('brett-und-blatt:profil')!).name).toBe('Ben');
    expect(shared.getItem('brett-und-blatt:geraet')).toBe(JSON.stringify(TOKEN_B));
    const token = JSON.parse(old.local.getItem('brett-und-blatt:geraet')!) as string;
    expect([TOKEN_A, TOKEN_B]).not.toContain(token);
    // Gerätedaten bleiben für alle gleich.
    old.local.setItem('brett-und-blatt:ton', '1');
    expect(shared.getItem('brett-und-blatt:ton')).toBe('1');
    vi.runAllTimers();
    expect(old.reload).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    // Die Klasse kennt Bens Kennung: Das alte Fenster kann ihn mit seinem gemerkten Namen nicht umbenennen.
    const state = createClass('ABCD', 'Familie', { token: TOKEN_B, name: 'Ben' }, 0);
    if (typeof state === 'string') throw new Error(state);
    updateMember(state, token, { name: 'Anna' }, 1);
    expect(state.members[TOKEN_B]!.name).toBe('Ben');
  });

  it('das wechselnde Fenster selbst wechselt vollständig, schreibt danach aber nichts mehr', async () => {
    const tab = await openTab();
    const anna = tab.passBook.touch(ANNA)!;
    tab.passBook.createNew(ANNA, { guest: true });
    tab.local.setItem('brett-und-blatt:profil', 'alt');
    expect(shared.getItem('brett-und-blatt:profil')).toBeNull();
    expect(shared.getItem(`brett-und-blatt:pass:${anna}:brett-und-blatt:geraet`)).toBe(JSON.stringify(TOKEN_A));
    const next = await openTab();
    expect(next.passBook.switchTo(anna, { name: 'Gast', avatar: '👤', hasCode: false })).toBe(true);
    expect(shared.getItem('brett-und-blatt:geraet')).toBe(JSON.stringify(TOKEN_A));
  });

  it('der erste Pass eines Geräts gilt nicht als Wechsel', async () => {
    const tab = await openTab();
    const other = await openTab();
    tab.passBook.touch(ANNA);
    expect(other.guard.tabStale()).toBe(false);
  });
});
