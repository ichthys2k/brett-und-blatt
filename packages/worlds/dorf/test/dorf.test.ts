import { worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { DORF_SEED, meta, worldModule } from '../src/index';

describe('Dorf Brezelbach Vertragsprüfungen (worldContractChecks)', () => {
  for (const check of worldContractChecks(worldModule, {
    seatCounts: [1, 2, 8],
    extraOptions: [{ camera: 'first' }, { camera: 'third' }],
  })) {
    it(check.name, check.run);
  }
});

describe('Dorf Brezelbach Steckbrief und Weltlogik (#1836)', () => {
  it('führt vollständige Steckbrief-Metadaten', () => {
    expect(meta.id).toBe('dorf');
    expect(meta.name).toBe('Dorf Brezelbach');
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
