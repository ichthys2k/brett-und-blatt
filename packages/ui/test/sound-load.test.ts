import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundPlayer, soundCatalog } from '../src/audio/sound';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Laden der Klänge', () => {
  it('versucht eine nicht ladbare Datei nach einer Weile erneut', async () => {
    vi.useFakeTimers();
    class Context {
      state = 'running';
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: () => {} });
    }
    vi.stubGlobal('AudioContext', Context);
    const fetched = vi.fn(async () => ({ ok: false, status: 429 }));
    vi.stubGlobal('fetch', fetched);
    const player = new SoundPlayer('/klaenge/');
    const name = Object.keys(soundCatalog)[0] as keyof typeof soundCatalog;

    player.preload([name]);
    await vi.advanceTimersByTimeAsync(1);
    player.preload([name]);
    expect(fetched).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    player.preload([name]);
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
