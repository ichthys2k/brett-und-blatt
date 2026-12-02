import { describe, expect, it } from 'vitest';
import { variantPlaylist } from '@brett-und-blatt/ui';
import { PRIZES, type LadderState } from '../src/rules';
import { gameUi } from '../src/ui';

describe('Schatzleiter: Musik ab der 16.000-Taler-Frage', () => {
  const at = (stage: number) => ({ stage }) as LadderState;
  it('wechselt ab Stufe 10 zu „The Last Tick“', () => {
    expect(PRIZES[9]).toBe(16000);
    expect(gameUi.musicVariant?.(at(9))).toBeNull();
    expect(gameUi.musicVariant?.(at(10))).toBe('high');
    expect(gameUi.musicVariant?.(at(15))).toBe('high');
    expect(variantPlaylist('treasure-ladder', 'high')).toBe('schatzleiter-hoch');
  });
});
