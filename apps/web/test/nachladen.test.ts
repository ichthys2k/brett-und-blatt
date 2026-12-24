import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/music', () => ({ music: { setDucked() {} } }));

afterEach(() => vi.unstubAllGlobals());

describe('Erst bei Bedarf laden', () => {
  it('lädt das Verzeichnis des Vorlesers nicht schon beim Start', async () => {
    let loads = 0;
    vi.doMock('../src/lib/vorleser-manifest.json', () => {
      loads++;
      return { default: { files: {}, parts: {} } };
    });
    const { loadVorleser } = await import('../src/lib/vorleser');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(loads).toBe(0);
    await loadVorleser();
    expect(loads).toBe(1);
    vi.doUnmock('../src/lib/vorleser-manifest.json');
  });

  it('liest Kennung und Zeit des Builds aus index.html', async () => {
    vi.resetModules();
    vi.stubGlobal('document', { querySelector: (selector: string) => (selector === 'meta[name="bub-build"]' ? { getAttribute: () => 'abc1234,1800000000000' } : null) });
    vi.doMock('virtual:pwa-register', () => ({ registerSW: () => undefined }));
    const { APP_VERSION, APP_TIME } = await import('../src/lib/appUpdate');
    expect([APP_VERSION, APP_TIME]).toEqual(['abc1234', 1800000000000]);
  });
});
