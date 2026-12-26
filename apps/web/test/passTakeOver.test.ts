import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Pass von anderswo holen: Eine andere Person kommt als eigener Pass daneben, nie in den benutzten hinein. */

const data = new Map<string, string>();
const local = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
  key: (i: number) => [...data.keys()][i] ?? null,
  get length() {
    return data.size;
  },
};

const OWN = 'a'.repeat(32);
const OTHER = 'b'.repeat(32);
const askConfirm = vi.fn(async () => true);
const adoptClassPass = vi.fn((_pass: unknown, _extra?: Record<string, string>) => true);
const openRescue = vi.fn();
const connectSync = vi.fn(async () => true);

async function load() {
  vi.resetModules();
  vi.doMock('@brett-und-blatt/ui', async (original) => ({ ...(await original<object>()), askConfirm }));
  vi.doMock('../src/lib/classLogin', () => ({ adoptClassPass, openRescue, NoRescuePassError: class extends Error {} }));
  vi.doMock('@brett-und-blatt/ui/sync', async (original) => ({ ...(await original<object>()), connectSync, currentSyncCode: () => null }));
  const takeOver = await import('../src/lib/passTakeOver');
  const { passBook } = await import('../src/lib/passes');
  return { ...takeOver, passBook };
}

beforeEach(() => {
  data.clear();
  vi.clearAllMocks();
  vi.stubGlobal('window', { localStorage: local, addEventListener: () => undefined, dispatchEvent: () => true, location: { hash: '', search: '', pathname: '/', origin: 'https://example.org' }, matchMedia: () => ({ matches: false, addEventListener: () => undefined }) });
  data.set('brett-und-blatt:geraet', JSON.stringify(OWN));
});

const RESCUE = 'ABCDEFGHJKLMNPQR';
const rescued = (token: string) => openRescue.mockResolvedValue({ code: RESCUE, pass: { token, name: 'Ben', avatar: '🐸', code: null, passKey: 'k' } });
const use = async () => {
  const mod = await load();
  data.set('brett-und-blatt:profil', JSON.stringify({ name: 'Anna', avatar: '🦊' }));
  mod.passBook.touch({ name: 'Anna', avatar: '🦊', hasCode: false });
  return mod;
};

describe('Rettungscode in einem benutzten Pass', () => {
  it('einer anderen Person: nach Rückfrage als eigener Pass, nichts wird zusammengeführt', async () => {
    const mod = await use();
    rescued(OTHER);
    expect(await mod.takeOverCode(RESCUE)).toBe(true);
    expect(connectSync).not.toHaveBeenCalled();
    expect(adoptClassPass.mock.calls[0]![0]).toMatchObject({ token: OTHER });
    expect(adoptClassPass.mock.calls[0]![1]!['brett-und-blatt:farbensortierer:sicherung']).toContain(RESCUE);
  });

  it('abgebrochen: nichts ändert sich', async () => {
    const mod = await use();
    rescued(OTHER);
    askConfirm.mockResolvedValueOnce(false);
    expect(await mod.takeOverCode(RESCUE)).toBe(false);
    expect(connectSync).not.toHaveBeenCalled();
    expect(adoptClassPass).not.toHaveBeenCalled();
  });

  it('derselben Person (zweites Gerät): zusammenführen wie bisher', async () => {
    const mod = await use();
    rescued(OWN);
    await mod.takeOverCode(RESCUE);
    expect(connectSync).toHaveBeenCalled();
    expect(askConfirm).not.toHaveBeenCalled();
  });

  it('auf einem unbenutzten Gerät wird direkt übernommen', async () => {
    const mod = await load();
    rescued(OTHER);
    await mod.takeOverCode(RESCUE);
    expect(openRescue).not.toHaveBeenCalled();
    expect(connectSync).toHaveBeenCalled();
  });

  it('nach „Auf diesem Gerät abmelden“ liegen noch Daten da: auch dann daneben', async () => {
    const mod = await use();
    data.delete('brett-und-blatt:profil');
    data.set('brett-und-blatt:partiebuch', '{}');
    rescued(OTHER);
    await mod.takeOverCode(RESCUE);
    expect(connectSync).not.toHaveBeenCalled();
  });
});
