import { bindingsFor, hintFor, hudContractChecks } from '@brett-und-blatt/hud/light';
import { worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { DORF_HUD } from '../src/hud';
import { DORF_SEED, meta, worldModule } from '../src/index';
import { DORF_VARIANT } from '../src/variante';

describe('Dorf Mutschelland Vertragsprüfungen (worldContractChecks)', () => {
  for (const check of worldContractChecks(worldModule, {
    seatCounts: [1, 2, 8],
    extraOptions: [{ camera: 'first' }, { camera: 'third' }],
  })) {
    it(check.name, check.run);
  }
});

describe('Dorf Mutschelland Steckbrief und Weltlogik (#1836)', () => {
  it('führt vollständige Steckbrief-Metadaten', () => {
    expect(meta.id).toBe('dorf');
    expect(meta.name).toBe('Dorf Mutschelland');
    expect(meta.players).toEqual({ min: 1, max: 64 });
    expect(meta.draft).toBe(false);
    expect(meta.howToPlay.length).toBeGreaterThanOrEqual(5);
    expect(meta.cameras).toContain(meta.vrCamera);
  });

  it('startet auf der festen Karte mit ausgeschaltetem Bauen und stellt jeden Platz auf den Boden', () => {
    const state = worldModule.setup(4, {}, 'irgendwas');
    expect(state.doc.seed).toBe(DORF_SEED);
    expect(state.doc.allowGuestsBuild).toBe(false);
    for (const p of state.players) {
      expect(p.character.pos[1]).toBeGreaterThanOrEqual(10);
      expect(p.character.pos[1]).toBeLessThan(11);
    }
  });

  it('baut im Dorf nichts: Abbauen und Setzen erzeugen keine Änderung', () => {
    const state = worldModule.setup(1, {}, DORF_SEED);
    const input = { ...worldContractInput(), primaryPressed: true, secondaryPressed: true };
    const next = worldModule.step(state, new Map([['p0', input]]), 1 / 60);
    expect(next.events).toEqual([]);
    expect(next.state.doc.deltas).toEqual([]);
  });
});

function worldContractInput() {
  return {
    move: [0, 0] as const,
    lookDelta: [0, 0] as const,
    lookYaw: 0,
    jumpHeld: false,
    jumpPressed: false,
    primaryPressed: false,
    secondaryPressed: false,
    sprintHeld: false,
  };
}

describe('HUD-Vertrag des Dorfs (G2 #1967)', () => {
  for (const check of hudContractChecks(DORF_HUD, { world: 'dorf' })) it(check.name, check.run);

  it('hat eine eigene Belegung ohne Leiste, Beutel, Rezepte und Bauen', () => {
    expect(DORF_VARIANT.hud).toBe(DORF_HUD);
    expect(DORF_HUD.hotbars).toEqual([]);
    expect(DORF_HUD.containers).toEqual([]);
    expect(DORF_HUD.recipes ?? []).toEqual([]);
    expect(DORF_HUD.modes.map((m) => m.id)).toEqual(['laufen']);
    for (const w of ['hotbar', 'bagButton', 'modeButton', 'commandCard', 'selection'] as const) expect(DORF_HUD.widgets).not.toContain(w);
    for (const id of ['bag', 'mode', 'secondary', 'use', 'drehen', 'werkzeug']) expect(DORF_HUD.actions.find((a) => a.id === id)).toBeUndefined();
  });

  it('zeigt die Quest des Dorfs in der Zielzone (G5)', () => {
    expect(DORF_HUD.widgets).toContain('goal');
  });

  it('hat Menü, Leuteband, Ortsanzeige, Minikarte und Reaktionen', () => {
    for (const w of ['menuButton', 'people', 'world', 'minimap', 'radialButton', 'feed'] as const) expect(DORF_HUD.widgets).toContain(w);
    expect(DORF_VARIANT.mapBounds).toBeDefined();
  });

  it('höchstens drei Daumenknöpfe: Springen, Benutzen, Hinsetzen', () => {
    expect(DORF_HUD.modes[0]!.touchActions).toEqual(['jump', 'benutzen', 'sitzen']);
  });

  it('Karte auf M und Select, Benutzen auf LT, Hinsetzen auf E, Tischspiel auf T', () => {
    const kb = bindingsFor(DORF_HUD, 'laufen', 'keyboard');
    expect(kb.find((b) => b.input === 'key:KeyM')?.action).toBe('map');
    expect(kb.find((b) => b.input === 'key:KeyE')?.action).toBe('sitzen');
    expect(kb.find((b) => b.input === 'key:KeyT')?.action).toBe('tisch');
    const pad = bindingsFor(DORF_HUD, 'laufen', 'gamepad');
    expect(pad.find((b) => b.input === 'pad:select')?.action).toBe('map');
    // LT ist die Kontexttaste: Tür, Hinsetzen, Tischspiel, Truhe, Bewohner – die Steuerkreuz-Tasten bleiben frei.
    expect(pad.find((b) => b.input === 'pad:lt')?.action).toBe('benutzen');
    expect(pad.find((b) => b.input === 'pad:dpad-up')).toBeUndefined();
    expect(pad.find((b) => b.input === 'pad:dpad-left')).toBeUndefined();
    expect(pad.find((b) => b.input === 'pad:dpad-right')).toBeUndefined();
    expect(hintFor(DORF_HUD, 'tisch', 'gamepad')).toContain('LT');
  });
});
