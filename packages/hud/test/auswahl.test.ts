import { describe, expect, it } from 'vitest';
import {
  boxFromDrag,
  createSelection,
  cycleSelection,
  minimapProject,
  minimapSpeech,
  minimapUnproject,
  pressGroup,
  pruneSelection,
  recallGroup,
  selectIds,
  selectionSpeech,
  storeGroup,
  unitAt,
  unitsInCircle,
  unitsInLasso,
  unitsInRect,
  type SelectableUnit,
} from '../src/light';

/* Auswahl, Kontrollgruppen und Minikarte (H5 #1808). */

const units: SelectableUnit[] = [
  { id: 'b0', name: 'Bot 1', x: 100, y: 100 },
  { id: 'b1', name: 'Bot 2', x: 140, y: 110 },
  { id: 'b2', name: 'Bot 3', x: 400, y: 300 },
  { id: 'b3', name: 'Bot 4', x: null, y: null },
];

describe('Auswahl', () => {
  it('Rahmen, Kreis und Antippen treffen nur sichtbare Einheiten', () => {
    expect(unitsInRect(units, boxFromDrag({ x: 150, y: 150 }, { x: 90, y: 90 }))).toEqual(['b0', 'b1']);
    expect(unitsInCircle(units, 400, 300, 10)).toEqual(['b2']);
    expect(unitAt(units, 104, 98)).toBe('b0');
    expect(unitAt(units, 250, 250)).toBeNull();
  });

  it('Lasso umschließt, ein kurzer Strich wählt im Kreis um seine Mitte', () => {
    const loop = [
      { x: 80, y: 80 },
      { x: 170, y: 80 },
      { x: 170, y: 130 },
      { x: 80, y: 130 },
    ];
    expect(unitsInLasso(units, loop)).toEqual(['b0', 'b1']);
    expect(unitsInLasso(units, [{ x: 390, y: 295 }, { x: 410, y: 305 }])).toEqual(['b2']);
    expect(unitsInLasso(units, [])).toEqual([]);
  });

  it('ersetzen, dazunehmen, umschalten; Kontrollgruppen belegen und aufrufen', () => {
    let s = createSelection(5);
    expect(s.groups).toHaveLength(5);
    s = selectIds(s, ['b0', 'b1']);
    s = selectIds(s, ['b1', 'b2'], 'toggle');
    expect(s.selected).toEqual(['b0', 'b2']);
    s = selectIds(s, ['b1'], 'add');
    expect(s.selected).toEqual(['b0', 'b2', 'b1']);
    // Eine leere Gruppe wird beim ersten Druck belegt, danach aufgerufen.
    let r = pressGroup(s, 0);
    expect(r.stored).toBe(true);
    s = selectIds(r.state, []);
    r = pressGroup(s, 0);
    expect(r.stored).toBe(false);
    expect(r.state.selected).toEqual(['b0', 'b2', 'b1']);
    // Umschalt belegt neu.
    s = storeGroup(selectIds(r.state, ['b2']), 1);
    expect(recallGroup(selectIds(s, []), 1).selected).toEqual(['b2']);
    expect(pressGroup(selectIds(s, ['b0']), 1, true).state.groups[1]).toEqual(['b0']);
    // Unbekannte Gruppe ändert nichts.
    expect(storeGroup(s, 7)).toBe(s);
  });

  it('nach einer neuen Runde fallen verschwundene Einheiten heraus; Controller wählt reihum', () => {
    let s = storeGroup(selectIds(createSelection(3), ['b0', 'b5']), 0);
    s = pruneSelection(s, ['b0', 'b1']);
    expect(s.selected).toEqual(['b0']);
    expect(s.groups[0]).toEqual(['b0']);
    expect(pruneSelection(s, ['b0', 'b1'])).toBe(s);
    const order = ['b0', 'b1', 'b2'];
    expect(cycleSelection(createSelection(0), order, 1).selected).toEqual(['b0']);
    expect(cycleSelection(selectIds(createSelection(0), ['b2']), order, 1).selected).toEqual(['b0']);
    expect(cycleSelection(selectIds(createSelection(0), ['b0']), order, -1).selected).toEqual(['b2']);
  });

  it('Ansagen ohne Druck und in Klartext', () => {
    expect(selectionSpeech([], 'Helfer')).toBe('Keine Auswahl');
    expect(selectionSpeech(['Bot 1'], 'Helfer')).toBe('Bot 1 ausgewählt');
    expect(selectionSpeech(['Bot 1', 'Bot 2'], 'Helfer')).toBe('Bot 1 und Bot 2 ausgewählt');
    expect(selectionSpeech(['a', 'b', 'c'], 'Helfer')).toBe('3 Helfer ausgewählt');
  });
});

describe('Minikarte', () => {
  const bounds = { minX: -20, maxX: 20, minZ: -10, maxZ: 10 };
  it('bildet die Welt quadratisch ab und kehrt die Abbildung um', () => {
    expect(minimapProject(bounds, 100, -20, 0)).toEqual({ x: 0, y: 50 });
    expect(minimapProject(bounds, 100, 20, 10)).toEqual({ x: 100, y: 75 });
    const back = minimapUnproject(bounds, 100, 25, 50);
    expect(back.x).toBeCloseTo(-10);
    expect(back.z).toBeCloseTo(0);
    // Außerhalb bleibt am Rand.
    expect(minimapProject(bounds, 100, 99, 0).x).toBe(100);
  });
  it('sagt Arten an, nicht Koordinaten', () => {
    expect(minimapSpeech([{ id: 'me', kind: 'self', x: 0, z: 0 }, { id: 'a', kind: 'item', x: 1, z: 1 }, { id: 'b', kind: 'item', x: 2, z: 2 }, { id: 'k', kind: 'goal', x: 0, z: 0 }], { item: 'Mutscheln', goal: 'Korb' })).toBe('Karte: 2 Mutscheln, 1 Korb');
  });
});
