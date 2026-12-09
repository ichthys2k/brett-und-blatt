import { beforeEach, describe, expect, it, vi } from 'vitest';

// Kleiner Ersatz für den Speicher des Browsers; jedes Modul wird frisch geladen, damit sein Zwischenspeicher leer ist.
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

async function load(initial?: Record<string, string>) {
  const storage = fakeStorage(initial);
  vi.stubGlobal('window', { localStorage: storage, sessionStorage: fakeStorage() });
  vi.resetModules();
  const mod = await import('../src/pieces/board3d');
  return { mod, storage };
}

describe('3D-Brett: Voreinstellungen', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('Schach und Dame starten ohne gespeicherte Wahl in 3D (Schach mit den Fabeltieren)', async () => {
    const { mod } = await load();
    expect(mod.BOARD_3D_DEFAULT_ON).toContain('chess');
    expect(mod.BOARD_3D_DEFAULT_ON).toContain('checkers');
    expect(mod.BOARD_3D_DEFAULT_FIGURES).toBe('fabel');
  });

  it('„aus“ bleibt bei Spielen gespeichert, die in 3D starten', async () => {
    const { mod, storage } = await load();
    mod.setBoard3D('chess', false);
    expect(storage.data.get('brett-und-blatt:brett-3d:chess')).toBe('0');
    mod.setBoard3D('chess', true);
    expect(storage.data.has('brett-und-blatt:brett-3d:chess')).toBe(false);
    mod.setBoard3D('checkers', false);
    expect(storage.data.get('brett-und-blatt:brett-3d:checkers')).toBe('0');
    mod.setBoard3D('checkers', true);
    expect(storage.data.has('brett-und-blatt:brett-3d:checkers')).toBe(false);
  });

  it('andere Spiele bleiben flach, bis man 3D wählt', async () => {
    const { mod, storage } = await load();
    mod.setBoard3D('mill', true);
    expect(storage.data.get('brett-und-blatt:brett-3d:mill')).toBe('1');
    mod.setBoard3D('mill', false);
    expect(storage.data.has('brett-und-blatt:brett-3d:mill')).toBe(false);
  });

  it('die Monster bleiben gespeichert, wenn man sie wählt', async () => {
    const { mod, storage } = await load();
    mod.setBoard3DFigures('chess', 'monster');
    expect(storage.data.get('brett-und-blatt:brett-3d-figuren:chess')).toBe('monster');
    mod.setBoard3DFigures('chess', 'fabel');
    expect(storage.data.has('brett-und-blatt:brett-3d-figuren:chess')).toBe(false);
  });

  it('ein Ausfall von 3D gilt nur für die Sitzung und lässt sich zurücknehmen', async () => {
    const { mod } = await load();
    mod.setBoard3DUnavailable('chess', true);
    expect((window as unknown as { sessionStorage: ReturnType<typeof fakeStorage> }).sessionStorage.data.get('brett-und-blatt:brett-3d-ausgefallen:chess')).toBe('1');
    // Gespeichert wird nichts Dauerhaftes: Die Wahl des Nutzers bleibt unberührt.
    expect((window as unknown as { localStorage: ReturnType<typeof fakeStorage> }).localStorage.data.size).toBe(0);
    mod.setBoard3DUnavailable('chess', false);
    expect((window as unknown as { sessionStorage: ReturnType<typeof fakeStorage> }).sessionStorage.data.size).toBe(0);
  });

  it('Physik im 3D-Modus ist Standard an, ausschaltbar und achtet prefers-reduced-motion', async () => {
    const { mod, storage } = await load();
    expect(mod.getPhysics3D()).toBe(true);
    expect(mod.prefersReducedMotion()).toBe(false);
    mod.setPhysics3D(false);
    expect(mod.getPhysics3D()).toBe(false);
    expect(storage.data.get(mod.PHYSICS_3D_KEY)).toBe('0');
    mod.setPhysics3D(true);
    expect(mod.getPhysics3D()).toBe(true);
    expect(storage.data.has(mod.PHYSICS_3D_KEY)).toBe(false);

    vi.stubGlobal('window', {
      localStorage: fakeStorage(),
      sessionStorage: fakeStorage(),
      matchMedia: (q: string) => ({ matches: q.includes('reduce') }),
    });
    vi.resetModules();
    const reduced = await import('../src/pieces/board3d');
    expect(reduced.prefersReducedMotion()).toBe(true);
  });
});
