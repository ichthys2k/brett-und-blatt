import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_ALLOWED_KEY, saveVoiceAllowed, voiceAllowed } from '../src/lib/voiceAllowed';

/** Elternschalter „Sprache erlaubt“ (#1873): Standard aus, nur lokal. */
describe('Sprache erlaubt (Elternschalter)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('ist standardmäßig aus und lässt sich ein- und ausschalten', () => {
    expect(voiceAllowed()).toBe(false);
    saveVoiceAllowed(true);
    expect(voiceAllowed()).toBe(true);
    expect(localStorage.getItem(VOICE_ALLOWED_KEY)).toBe('1');
    saveVoiceAllowed(false);
    expect(voiceAllowed()).toBe(false);
    expect(localStorage.getItem(VOICE_ALLOWED_KEY)).toBeNull();
  });

  it('reist nicht im Pass-Abgleich mit (ein anderes Gerät bekommt Sprache nicht von selbst)', async () => {
    const { SYNCED_KEYS } = await import('../src/lib/settingsBlock');
    expect(Object.values(SYNCED_KEYS)).not.toContain(VOICE_ALLOWED_KEY);
  });
});
