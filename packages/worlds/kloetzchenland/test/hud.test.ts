import { applyIntent, beutelToContainer, bindingsFor, hintFor, legendEntries, hudContractChecks, resolveHotbar } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BEUTEL_ID, KISTE_ID, KISTENBLOCK_ID, KISTE_SIZE, KLOETZCHEN_HUD, mitSetzen } from '../src/hud';
import { ITEM_KEYS, ITEM_NAMES, RECIPES } from '../src/kreislauf';

describe('HUD-Vertrag von Klötzchenland (#1803)', () => {
  for (const check of hudContractChecks(KLOETZCHEN_HUD, { world: 'kloetzchenland' })) it(check.name, check.run);
});

describe('HudSpec von Klötzchenland', () => {
  it('führt dieselben Fundstücke und Rezepte wie der Kreislauf', () => {
    expect(KLOETZCHEN_HUD.items.map((i) => i.id)).toEqual(ITEM_KEYS);
    for (const i of KLOETZCHEN_HUD.items) expect(i.name).toBe(ITEM_NAMES[i.id as keyof typeof ITEM_NAMES]);
    expect(KLOETZCHEN_HUD.recipes?.map((r) => r.id)).toEqual(RECIPES.map((r) => r.id));
  });

  it('behält den Zählbeutel, hat die gemeinsame Kiste (H4) und erlaubt fest kein Ablegen (der geschlossene Kreis schaltet es zur Laufzeit in der Oberfläche ein, Item-System B)', () => {
    expect(KLOETZCHEN_HUD.containers).toEqual([
      expect.objectContaining({ id: BEUTEL_ID, form: 'pouch', authority: 'local' }),
      expect.objectContaining({ id: KISTE_ID, form: 'grid', authority: 'host', size: KISTE_SIZE }),
      expect.objectContaining({ id: KISTENBLOCK_ID, form: 'grid', authority: 'host', size: 9 }),
      expect.objectContaining({ id: 'eigene-kiste', form: 'grid', authority: 'local', size: 18 }),
      expect.objectContaining({ id: 'kreis-kiste', form: 'grid', authority: 'host', size: 18 }),
      expect.objectContaining({ id: 'tausch-ablage', form: 'grid', authority: 'host', size: 6 }),
    ]);
    expect(KLOETZCHEN_HUD.allowDrop).toBe(false);
    const containers = { [BEUTEL_ID]: beutelToContainer({ holz: 3 }, KLOETZCHEN_HUD.items) };
    const drop = applyIntent(containers, KLOETZCHEN_HUD.items, KLOETZCHEN_HUD, { seq: 1, by: 'ich', base: {}, intent: { type: 'drop', from: { container: BEUTEL_ID, index: 0 }, count: 1 } });
    expect(drop).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('nur E öffnet den Beutel (#2211), R setzt immer, X hechtet, V dreht beim Bauen, G öffnet die Reaktionen (H2 #1805)', () => {
    const laufen = bindingsFor(KLOETZCHEN_HUD, 'laufen', 'keyboard');
    const bauen = bindingsFor(KLOETZCHEN_HUD, 'bauen', 'keyboard');
    expect(laufen.find((b) => b.input === 'key:KeyE')?.action).toBe('bag');
    expect(laufen.find((b) => b.input === 'key:KeyR')?.action).toBe('secondary');
    expect(bauen.filter((b) => b.input === 'key:KeyR').map((b) => b.action)).toEqual(['secondary']);
    expect(bauen.find((b) => b.input === 'key:KeyV')?.action).toBe('drehen');
    expect(laufen.find((b) => b.input === 'key:KeyV')).toBeUndefined();
    expect(laufen.find((b) => b.input === 'key:KeyG')?.action).toBe('radial');
    expect(laufen.find((b) => b.input === 'key:KeyX')?.action).toBe('hecht');
    expect(bauen.find((b) => b.input === 'key:KeyX')?.action).toBe('hecht');
    expect(laufen.filter((b) => b.action === 'bag').map((b) => b.input)).toEqual(['key:KeyE']);
    expect(laufen.find((b) => b.input === 'key:KeyB')).toBeUndefined();
    expect(legendEntries(KLOETZCHEN_HUD, 'laufen', 'keyboard').map((e) => `${e.key} ${e.verb}`)).toContain('E Beutel');
    // Keine Taste ist im selben Modus doppelt belegt.
    for (const list of [laufen, bauen]) {
      const inputs = list.filter((b) => (b.gesture ?? 'press') === 'press').map((b) => b.input);
      expect(new Set(inputs).size, inputs.join()).toBe(inputs.length);
    }
    expect(hintFor(KLOETZCHEN_HUD, 'bag', 'keyboard')).toBe('Drücke E');
    expect(hintFor(KLOETZCHEN_HUD, 'bag', 'gamepad')).toBe('Drücke Y');
    expect(hintFor(KLOETZCHEN_HUD, 'tisch', 'touch')).toBe('Tippe auf „Tischspiel öffnen“');
  });

  it('am Controller bedient das Steuerkreuz das HUD, RT/LT bauen ab und setzen, X hechtet (H2 #1805, #1822)', () => {
    const laufen = bindingsFor(KLOETZCHEN_HUD, 'laufen', 'gamepad');
    const bauen = bindingsFor(KLOETZCHEN_HUD, 'bauen', 'gamepad');
    expect(laufen.find((b) => b.input === 'pad:dpad-up')?.action).toBe('mode');
    expect(laufen.find((b) => b.input === 'pad:dpad-down')?.action).toBe('radial');
    expect(laufen.find((b) => b.input === 'pad:dpad-right')).toBeUndefined();
    expect(laufen.find((b) => b.input === 'pad:select')?.action).toBe('map');
    expect(bauen.find((b) => b.input === 'pad:dpad-left')?.action).toBe('drehen');
    expect(laufen.find((b) => b.input === 'pad:rt')?.action).toBe('use');
    // LT: Benutzen, wenn das Ereignisband etwas anbietet, sonst Setzen (die Bühne entscheidet; `padContext`).
    expect(laufen.find((b) => b.input === 'pad:lt')?.action).toBe('benutzen');
    expect(laufen.find((b) => b.input === 'pad:b')).toBeUndefined();
    expect(laufen.find((b) => b.input === 'pad:y')?.action).toBe('bag');
    for (const list of [laufen, bauen]) {
      expect(list.filter((b) => b.input === 'pad:x').map((b) => b.action)).toEqual(['hecht']);
      expect(list.filter((b) => b.action === 'use').map((b) => b.input)).toEqual(['pad:rt']);
    }
  });

  it('Daumenknöpfe je Modus: Laufen Sprung, Hecht, Abbauen; Bauen Sprung, Setzen, Abbauen (#1822)', () => {
    expect(KLOETZCHEN_HUD.modes.find((m) => m.id === 'laufen')?.touchActions).toEqual(['jump', 'hecht', 'use']);
    expect(KLOETZCHEN_HUD.modes.find((m) => m.id === 'bauen')?.touchActions).toEqual(['jump', 'secondary', 'use']);
    // Mit einem Block in der Hand auch beim Laufen (am Finger fehlt die rechte Maustaste).
    expect(mitSetzen(['jump', 'hecht', 'use'])).toEqual(['jump', 'secondary', 'use']);
  });

  it('die Leiste zählt aus dem Beutel und sagt jeden Platz an', () => {
    const containers = { [BEUTEL_ID]: beutelToContainer({ holz: 12, planken: 0 }, KLOETZCHEN_HUD.items) };
    const slots = resolveHotbar(KLOETZCHEN_HUD.hotbars[0]!, containers, KLOETZCHEN_HUD.items, KLOETZCHEN_HUD.actions);
    expect(slots[0]).toMatchObject({ item: 'holz', count: 12, disabled: false, speech: 'Platz 1: Holz, 12 Stück' });
    expect(slots[1]).toMatchObject({ item: 'planken', count: 0, disabled: true });
  });
});

describe('Sitzen am Lagerfeuer (L5 #1872)', () => {
  it('O „Benutzen“ (am Controller LT) setzt und steht auf, ohne andere Belegungen zu stören', () => {
    expect(hintFor(KLOETZCHEN_HUD, 'sitzen', 'keyboard')).toContain('Drücke O');
    const laufen = bindingsFor(KLOETZCHEN_HUD, 'laufen', 'gamepad');
    const bauen = bindingsFor(KLOETZCHEN_HUD, 'bauen', 'gamepad');
    expect(laufen.find((b) => b.input === 'pad:dpad-left')).toBeUndefined();
    expect(hintFor(KLOETZCHEN_HUD, 'sitzen', 'gamepad')).toContain('LT');
    expect(bauen.find((b) => b.input === 'pad:dpad-left')?.action).toBe('drehen');
    expect(KLOETZCHEN_HUD.actions.find((a) => a.id === 'sitzen')?.prompt).toBe(true);
  });
});
