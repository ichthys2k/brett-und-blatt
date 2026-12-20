import { bindingsFor, hudContractChecks, MAX_CARD_COMMANDS } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BREZEL3D_CATALOG } from '../src/catalog';
import { BREZEL3D_CARD, BREZEL3D_HUD, buildAction, buildTypeOf, CARD_CATEGORIES, TOOL_PAGE } from '../src/hud';

describe('HUD-Vertrag von Mutschelland 3D (#1807)', () => {
  for (const check of hudContractChecks(BREZEL3D_HUD, { world: 'brezelbach-3d' })) it(check.name, check.run);
});

describe('HudSpec von Mutschelland 3D', () => {
  it('führt jedes Bauwerk des Katalogs als Befehl auf genau einer Seite seiner Kategorie, keine Gegenstände', () => {
    expect(BREZEL3D_HUD.items).toEqual([]);
    expect(BREZEL3D_HUD.containers).toEqual([]);
    expect(BREZEL3D_CATALOG).toHaveLength(19);
    for (const spec of BREZEL3D_CATALOG) {
      const pages = BREZEL3D_CARD.pages.filter((p) => p.commands.includes(buildAction(spec.id)));
      expect(pages.map((p) => p.id)).toEqual([spec.category]);
      expect(buildTypeOf(buildAction(spec.id))).toBe(spec.id);
      expect(BREZEL3D_HUD.actions.find((a) => a.id === buildAction(spec.id))?.group).toBe('build');
    }
    expect(BREZEL3D_CARD.pages.map((p) => p.id)).toEqual([...CARD_CATEGORIES, TOOL_PAGE]);
    for (const page of BREZEL3D_CARD.pages) expect(page.commands.length).toBeLessThanOrEqual(MAX_CARD_COMMANDS);
    expect(buildTypeOf('bau-gibtsnicht')).toBeNull();
  });

  it('Kamera auf V, keine Ziffern mehr für die Kamera, Q dreht nur in der Bauansicht', () => {
    for (const mode of ['bauen', 'spazieren']) {
      const keys = bindingsFor(BREZEL3D_HUD, mode, 'keyboard');
      expect(keys.find((b) => b.input === 'key:KeyV')?.action).toBe('kamera');
      expect(keys.some((b) => /^key:Digit/.test(b.input))).toBe(false);
    }
    expect(bindingsFor(BREZEL3D_HUD, 'bauen', 'keyboard').find((b) => b.input === 'key:KeyQ')?.action).toBe('drehen');
    expect(bindingsFor(BREZEL3D_HUD, 'spazieren', 'keyboard').find((b) => b.input === 'key:KeyQ')).toBeUndefined();
  });
});
