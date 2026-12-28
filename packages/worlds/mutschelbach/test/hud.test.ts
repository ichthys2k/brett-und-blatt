import { hudContractChecks, layoutFor, placeWidgets } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { MUTSCHEL_DIG_HUD } from '../src/graben';
import { MUTSCHEL_HUD } from '../src/hud';

describe('HUD von Mutschelbach', () => {
  for (const check of hudContractChecks(MUTSCHEL_HUD, { world: 'mutschelbach' })) it(check.name, check.run);
});

describe('HUD von Mutschelbach beim Graben', () => {
  for (const check of hudContractChecks(MUTSCHEL_DIG_HUD, { world: 'mutschelbach' })) it(check.name, check.run);

  it('zeigt am Handy quer Karte, Beutelbalken und Meldungen zugleich', () => {
    for (const [width, height] of [[844, 390], [844, 300], [815, 312]] as const) {
      const { missing } = placeWidgets(layoutFor(MUTSCHEL_DIG_HUD, 'phone-landscape'), width, height, {}, 1, {
        widgets: MUTSCHEL_DIG_HUD.widgets, hotbarSlots: MUTSCHEL_DIG_HUD.hotbars[0]!.slots.length, touch: true, touchButtons: 3, lookStick: false,
      });
      // Ohne Platz schwebt das Ziel schmal unter der Kopfreihe (`HudRoot`).
      expect(missing.filter((w) => w !== 'people' && w !== 'goal'), `${width} × ${height}`).toEqual([]);
    }
  });
});
