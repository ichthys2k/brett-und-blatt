import { afterEach, describe, expect, it } from 'vitest';
import { playHudSound, setHudSoundSink, type HudSound } from '../src/light';

afterEach(() => setHudSoundSink(null));

function aufnehmen(): HudSound[] {
  const got: HudSound[] = [];
  setHudSoundSink((s) => got.push(s));
  return got;
}

describe('Klangsenke des HUDs', () => {
  it('ist ohne Senke stumm und wirft nicht', () => {
    expect(() => playHudSound('slot')).not.toThrow();
  });

  it('meldet Ereignisse an die Senke und lässt sich wieder lösen', () => {
    const got = aufnehmen();
    playHudSound('bag-open');
    playHudSound('goal');
    expect(got).toEqual(['bag-open', 'goal']);
    setHudSoundSink(null);
    playHudSound('star');
    expect(got).toHaveLength(2);
  });

  it('die Rückgabe löst nur die eigene Senke', () => {
    const a = setHudSoundSink(() => undefined);
    const got = aufnehmen();
    a();
    playHudSound('best');
    expect(got).toEqual(['best']);
  });

  it('Fehler der Senke stören nicht', () => {
    setHudSoundSink(() => {
      throw new Error('kaputt');
    });
    expect(() => playHudSound('denied')).not.toThrow();
  });
});
