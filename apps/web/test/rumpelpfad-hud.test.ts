import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { RUMPEL_HUD } from '../src/console/rumpelpfad/hud';

describe('HUD-Vertrag des Rumpelpfads (G3 #1968)', () => {
  for (const check of hudContractChecks(RUMPEL_HUD, { world: 'rumpelpfad' })) it(check.name, check.run);
});

describe('HudSpec des Rumpelpfads', () => {
  it('hat Laufleiste und Ergebniskarte, aber kein Inventar und keine Leiste', () => {
    expect(RUMPEL_HUD.widgets).toEqual(expect.arrayContaining(['run', 'result', 'menuButton', 'people']));
    expect(RUMPEL_HUD.containers).toEqual([]);
    expect(RUMPEL_HUD.widgets).not.toContain('hotbar');
    expect(RUMPEL_HUD.modes[0]!.touchActions).toEqual(['jump', 'hecht']);
  });
});
