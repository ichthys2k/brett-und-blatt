import { describe, expect, it } from 'vitest';
import { soundCatalog } from '@brett-und-blatt/ui';
import { HUD_SOUND_NAMES } from '../src/lib/hudSound';
import { IMPACT_GAP_MS, impactSoundFor, makeImpactGate, type ImpactKind } from '../src/lib/impactSound';

describe('Aufprallklänge am 3D-Tisch', () => {
  it('ordnet jede Art dem passenden Kenney-Klang zu, Unbekanntes dem Stein', () => {
    const erwartet: Record<ImpactKind, string> = {
      wood: 'kenney-aufprall-holz',
      stone: 'kenney-aufprall-stein',
      metal: 'kenney-aufprall-metall',
      soft: 'kenney-aufprall-weich',
      dice: 'kenney-wuerfel-werfen',
      card: 'kenney-karte-legen',
      chip: 'kenney-chips-setzen',
    };
    for (const [art, name] of Object.entries(erwartet)) expect(impactSoundFor(art as ImpactKind), art).toBe(name);
    expect(impactSoundFor(undefined)).toBe('kenney-aufprall-stein');
  });

  it('drosselt auf höchstens einen Klang je Zeitfenster', () => {
    const gate = makeImpactGate();
    expect(gate(1000)).toBe(true);
    expect(gate(1000 + IMPACT_GAP_MS - 1)).toBe(false);
    expect(gate(1000 + IMPACT_GAP_MS)).toBe(true);
  });

  it('alle Klangnamen stehen im Katalog', () => {
    for (const name of [...Object.values(HUD_SOUND_NAMES), impactSoundFor('wood'), impactSoundFor('chip'), impactSoundFor('dice'), impactSoundFor('card'), impactSoundFor('soft'), impactSoundFor('metal')]) {
      expect(Object.hasOwn(soundCatalog, name), name).toBe(true);
    }
  });
});
