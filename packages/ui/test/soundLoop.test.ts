import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SOUND_SETTINGS, SoundPlayer, seamlessLoop } from '../src/audio/sound';

const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
const node = <T extends object>(more: T) => ({ ...more, connect: (to: unknown) => to });
const sources: { loop: boolean; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
const buffer = (channels: number, length: number, sampleRate: number) => ({ numberOfChannels: channels, length, sampleRate, getChannelData: () => new Float32Array(length), copyToChannel: () => undefined });

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createGain() {
    return node({ gain: param(), context: this });
  }
  createBufferSource() {
    const source = node({ loop: false, buffer: null, start: vi.fn(), stop: vi.fn() });
    sources.push(source);
    return source;
  }
  createBuffer = buffer;
  decodeAudioData = async () => buffer(1, 3000, 1000);
}

const settle = () => new Promise((done) => setTimeout(done, 0));

describe('SoundPlayer.setLoop', () => {
  let player: SoundPlayer;
  const fetched = vi.fn(async (_url: string) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  beforeEach(() => {
    sources.length = 0;
    fetched.mockClear();
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('fetch', fetched);
    player = new SoundPlayer('/klaenge/');
    player.setSettings(DEFAULT_SOUND_SETTINGS);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('startet eine Schleife je Name, führt sie nach und beendet sie bei 0', async () => {
    player.setLoop('sg-sturm', 0);
    expect(fetched).not.toHaveBeenCalled();
    player.setLoop('sg-sturm', 0.2);
    player.setLoop('sg-sturm', 0.3);
    await settle();
    player.setLoop('sg-sturm', 0.4);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ loop: true });
    expect(sources[0]!.stop).not.toHaveBeenCalled();
    player.setLoop('sg-sturm', 0);
    expect(sources[0]!.stop).toHaveBeenCalledOnce();
    player.setLoop('sg-sturm', 0.2);
    await settle();
    expect(sources).toHaveLength(2);
    expect(fetched).toHaveBeenCalledOnce();
  });

  it('startet nicht mehr, wenn sie beim Laden schon beendet wurde', async () => {
    player.setLoop('sg-sturm', 0.2);
    player.setLoop('sg-sturm', 0);
    await settle();
    expect(sources).toHaveLength(0);
  });

  it('lädt bei ausgeschalteten Effekten nichts und beendet Laufendes', async () => {
    player.setLoop('sg-sturm', 0.2);
    await settle();
    player.setSettings({ ...DEFAULT_SOUND_SETTINGS, effectsOff: true });
    player.setLoop('sg-sturm', 0.2);
    expect(sources[0]!.stop).toHaveBeenCalledOnce();
    player.setLoop('sg-lagerfeuer', 0.2);
    expect(fetched).toHaveBeenCalledOnce();
  });
});

describe('seamlessLoop', () => {
  it('blendet das Ende in den Anfang, sodass beide Enden aneinander passen', () => {
    const ramp = Float32Array.from({ length: 100 }, (_, i) => i);
    const out = seamlessLoop(ramp, 5, 20);
    expect(out).toHaveLength(70);
    // Der erste Wert setzt den letzten fort (74 → 75).
    expect(out[69]).toBe(74);
    expect(out[0]).toBe(75);
    expect(out[20]).toBe(25);
  });
});
