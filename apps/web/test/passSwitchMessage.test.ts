import { describe, expect, it, vi } from 'vitest';

// Gerätespeicher mit begrenztem Platz; Schreiben über die Grenze wirft wie im Browser.
const data = new Map<string, string>();
let limit = Number.POSITIVE_INFINITY;
const used = () => [...data].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
const localStorage = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => {
    const after = used() - (data.has(k) ? k.length + data.get(k)!.length : 0) + k.length + v.length;
    if (after > limit) throw new Error('QuotaExceededError');
    data.set(k, v);
  },
  removeItem: (k: string) => void data.delete(k),
  key: (i: number) => [...data.keys()][i] ?? null,
  get length() {
    return data.size;
  },
};
const reload = vi.fn();
vi.stubGlobal('window', { localStorage, location: { hash: '#/pass', reload }, addEventListener: () => undefined, removeEventListener: () => undefined, alert: vi.fn() });

const askAlert = vi.fn(async (_input: unknown) => undefined);
vi.mock('@brett-und-blatt/ui', async (original) => ({ ...(await original<typeof import('@brett-und-blatt/ui')>()), askAlert: (input: unknown) => askAlert(input) }));

describe('Passwechsel in der App bei vollem Gerätespeicher', () => {
  it('meldet den abgebrochenen Wechsel, lädt nicht neu und lässt den aktiven Pass vollständig', async () => {
    const { passBook } = await import('../src/lib/passes');
    const { switchPass, newPass } = await import('../src/lib/playerPass');
    const big = 'x'.repeat(5000);
    data.set('brett-und-blatt:profil', JSON.stringify({ name: 'Mia', avatar: '🦊' }));
    data.set('brett-und-blatt:partiebuch', big);
    const mia = passBook.touch({ name: 'Mia', avatar: '🦊', hasCode: false })!;
    const lena = passBook.createNew({ name: 'Mia', avatar: '🦊', hasCode: false })!;
    data.set('brett-und-blatt:profil', JSON.stringify({ name: 'Lena', avatar: '🐸' }));
    expect(passBook.switchTo(mia, { name: 'Lena', avatar: '🐸', hasCode: false })).toBe(true);

    limit = used() + 300;
    switchPass(lena);
    newPass();
    expect(askAlert).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(askAlert.mock.calls[0]![0])).toMatch(/nicht gewechselt/);
    expect(reload).not.toHaveBeenCalled();
    expect(passBook.activeId()).toBe(mia);
    expect(data.get('brett-und-blatt:partiebuch')).toBe(big);

    limit = Number.POSITIVE_INFINITY;
    switchPass(lena);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(passBook.activeId()).toBe(lena);
    expect(data.get(`brett-und-blatt:pass:${mia}:brett-und-blatt:partiebuch`)).toBe(big);
  });
});
