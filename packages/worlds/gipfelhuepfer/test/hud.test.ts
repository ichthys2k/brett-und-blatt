import { bindingsFor, hintFor, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { GIPFEL_HUD } from '../src/hud';

describe('HUD-Vertrag von Gipfelhüpfer (#1804)', () => {
  for (const check of hudContractChecks(GIPFEL_HUD, { world: 'gipfelhuepfer' })) it(check.name, check.run);
});

describe('HudSpec von Gipfelhüpfer', () => {
  it('zwingt einer Welt ohne Inventar nichts auf: keine Behälter, keine Leiste, kein Beutel', () => {
    expect(GIPFEL_HUD.containers).toEqual([]);
    expect(GIPFEL_HUD.hotbars).toEqual([]);
    expect(GIPFEL_HUD.widgets).not.toContain('hotbar');
    expect(GIPFEL_HUD.widgets).not.toContain('bagButton');
    expect(GIPFEL_HUD.modes).toHaveLength(1);
    expect(GIPFEL_HUD.modes[0]!.dpad).toBe('move');
  });

  it('Hinweis für das Rätseltor folgt der Eingabe (F, Linksklick, Aktion, RT)', () => {
    expect(hintFor(GIPFEL_HUD, 'use', 'keyboard')).toBe('Drücke F');
    expect(hintFor(GIPFEL_HUD, 'use', 'mouse')).toBe('Linksklick');
    expect(hintFor(GIPFEL_HUD, 'use', 'touch')).toBe('Tippe auf „Aktion“');
    expect(hintFor(GIPFEL_HUD, 'use', 'gamepad')).toBe('Drücke RT');
  });

  it('Kamera wechseln liegt auf R und V, kein Neustart auf R (Doppelbelegung behoben)', () => {
    const keys = bindingsFor(GIPFEL_HUD, 'laufen', 'keyboard').filter((b) => b.action === 'secondary').map((b) => b.input);
    expect(keys).toEqual(expect.arrayContaining(['key:KeyR', 'key:KeyV']));
  });

  it('Hecht auf X, Gamepad-X und Daumenknopf (Bewegungskern #1822)', () => {
    expect(hintFor(GIPFEL_HUD, 'hecht', 'keyboard')).toBe('Drücke X');
    expect(hintFor(GIPFEL_HUD, 'hecht', 'gamepad')).toBe('Drücke X');
    expect(GIPFEL_HUD.modes[0]!.touchActions).toEqual(['jump', 'hecht', 'use']);
  });
});
