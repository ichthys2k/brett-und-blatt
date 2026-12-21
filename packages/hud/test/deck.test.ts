import { describe, expect, it } from 'vitest';
import { HUD_VIOLENCE_WORDS, hudContractChecks, deckProblems, deckSpeech, hotgridClashes, hotgridLabels, hotgridPress, hotgridSlot, type DeckSpec, type HudSpec } from '../src/light';
import { PROFILE_PAD_EXCEPTIONS, PROFILE_RTS } from './profile';

/* Tastenraster und Fußleiste (Strategie-UI S1 #2127). */

describe('hotgrid', () => {
  it('ordnet Tasten nach Position zu', () => {
    expect(hotgridSlot('KeyQ')).toBe(0);
    expect(hotgridSlot('KeyD')).toBe(5);
    expect(hotgridSlot('KeyZ')).toBe(6); // auf QWERTZ die Taste Y
    expect(hotgridSlot('KeyC')).toBe(8);
    expect(hotgridSlot('KeyY')).toBeNull();
    expect(hotgridSlot('Digit1')).toBeNull();
  });
  it('beschriftet nach Layout und fällt auf QWERTZ zurück', () => {
    expect(hotgridLabels()).toEqual(['Q', 'W', 'E', 'A', 'S', 'D', 'Y', 'X', 'C']);
    const azerty = new Map([['KeyQ', 'a'], ['KeyW', 'z'], ['KeyA', 'q']]);
    expect(hotgridLabels(azerty).slice(0, 4)).toEqual(['A', 'Z', 'E', 'Q']);
  });
  it('lässt Strg, Meta, Alt und Wiederholung durch', () => {
    expect(hotgridPress({ code: 'KeyQ' })).toBe(0);
    expect(hotgridPress({ code: 'KeyZ', ctrlKey: true })).toBeNull();
    expect(hotgridPress({ code: 'KeyZ', metaKey: true })).toBeNull();
    expect(hotgridPress({ code: 'KeyA', altKey: true })).toBeNull();
    expect(hotgridPress({ code: 'KeyA', repeat: true })).toBeNull();
  });
  it('meldet Doppelbelegung', () => {
    expect(hotgridClashes([0, 1, 1, null, 4, 4, 4])).toEqual([1, 4]);
    expect(hotgridClashes([0, 1, 2])).toEqual([]);
  });
});

const ok: DeckSpec = {
  modes: [{ id: 'befehlen', label: 'Befehlen', icon: 'move' as never, grid: [{ id: 'gehen', label: 'Gehen', icon: 'move' as never }, null, { id: 'bauen', label: 'Bauen', icon: 'build' as never, disabled: true, reason: 'Es fehlen 2 Holz' }] }],
};

describe('deck', () => {
  it('nimmt eine gute Beschreibung an', () => {
    expect(deckProblems(ok, HUD_VIOLENCE_WORDS)).toEqual([]);
  });
  it('lehnt gesperrte Knöpfe ohne Grund, zehn Plätze und Gewaltwörter ab', () => {
    const bad: DeckSpec = {
      modes: [{ id: 'x', label: 'X', icon: 'move' as never, grid: [...Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, label: 'Gehen', icon: 'move' as never })), { id: 'z', label: 'Angriff', icon: 'move' as never, disabled: true }] }],
    };
    const p = deckProblems(bad, HUD_VIOLENCE_WORDS).join('|');
    expect(p).toContain('10 Plätze');
    expect(p).toContain('gesperrt ohne Grund');
    expect(p).toContain('nicht erlaubt');
  });
  it('spricht Name, Zusatz, Kosten und Grund', () => {
    expect(deckSpeech({ id: 'a', label: 'Lager', icon: 'x' as never, hint: 'Baut', cost: { Holz: 6 }, disabled: true, reason: 'Es fehlen 2 Holz' })).toBe('Lager. Baut. Kosten 6 Holz. Es fehlen 2 Holz');
  });
});

describe('HUD 13: Fußleiste in der Vertragsprüfung', () => {
  const run13 = (spec: HudSpec) => hudContractChecks(spec, { steps: 50, padExceptions: PROFILE_PAD_EXCEPTIONS }).find((c) => c.name.startsWith('HUD 13'))!.run();
  const glyph = { kind: 'glyph', name: 'arrow-right' } as never;
  const deck: DeckSpec = { modes: [{ id: 'befehlen', label: 'Befehlen', icon: glyph, grid: [{ id: 'gehen', label: 'Gehen', icon: glyph }] }] };

  it('ist ohne deck stumm und mit gutem deck grün', () => {
    expect(() => run13(PROFILE_RTS)).not.toThrow();
    const frei = { ...PROFILE_RTS, bindings: PROFILE_RTS.bindings.filter((b) => !/^key:Key[QWEASDZXC]$/.test(b.input)) };
    expect(() => run13({ ...frei, deck })).not.toThrow();
    // Die heutigen Tasten der RTS-Probe (Q, E, H, T …) liegen im Raster: Beim Umstieg auf die Fußleiste müssen sie weichen.
    expect(() => run13({ ...PROFILE_RTS, deck })).toThrow(/gehört dem Raster/);
  });
  it('lehnt Gewaltwörter und gesperrte Knöpfe ohne Grund ab', () => {
    const bad: DeckSpec = { modes: [{ ...deck.modes[0]!, grid: [{ id: 'a', label: 'Angriff', icon: glyph }, { id: 'b', label: 'Bauen', icon: glyph, disabled: true }] }] };
    expect(() => run13({ ...PROFILE_RTS, deck: bad })).toThrow(/nicht erlaubt|ohne Grund/);
  });
  it('lehnt eine Raster-Taste ab, die eine Welt anderweitig belegt', () => {
    const clash = { ...PROFILE_RTS, deck, bindings: [...PROFILE_RTS.bindings, { action: PROFILE_RTS.actions[0]!.id, device: 'keyboard' as const, input: 'key:KeyQ' }] };
    expect(() => run13(clash)).toThrow(/gehört dem Raster/);
  });
});
