import { describe, expect, it } from 'vitest';
import {
  addGhost, type GhostPlan, areaCells, areaFromDrag, buildGhosts, cellOf, initialLayers, inArea, layerProblems, mirrorRot, newHistory, placeProblem,
  record, redo, rotateQuarter, snapPoint, toggleLayer, undo, visibleLayers, zoneAt, type MapLayerDef,
} from '../src/light';

/* Ebenen, Flächen, Planen und Verlauf (Strategie-UI S2 bis S5). */

const defs: MapLayerDef[] = [
  { id: 'res', label: 'Ressourcen', color: '#4f9a3a' },
  { id: 'wege', label: 'Wege', color: '#c9b27c', on: false, autoFor: ['place:weg'] },
];

describe('Ebenen', () => {
  it('starten nach Vorgabe, schalten um und öffnen sich beim passenden Werkzeug', () => {
    const s = initialLayers(defs);
    expect(s).toEqual({ res: true, wege: false });
    expect(visibleLayers(defs, s, null)).toEqual(['res']);
    expect(visibleLayers(defs, s, 'place:weg')).toEqual(['res', 'wege']);
    expect(toggleLayer(s, 'wege').wege).toBe(true);
    expect(toggleLayer(s, 'nix')).toBe(s);
  });
  it('prüft Namen, Kennungen und eindeutige Farben', () => {
    expect(layerProblems(defs)).toEqual([]);
    expect(layerProblems([defs[0]!, { id: 'x', label: '', color: '#4F9A3A' }]).join('|')).toMatch(/Name fehlt.*teilen eine Farbe|teilen eine Farbe.*|Name fehlt/);
  });
});

describe('Flächen', () => {
  const world = { w: 64, h: 40 };
  it('macht aus dem Ziehen ein Rechteck ganzer Zellen und begrenzt es', () => {
    expect(areaFromDrag({ x: 3.2, y: 4.7 }, { x: 6.1, y: 2.1 }, world)).toEqual({ x: 3, y: 2, w: 4, h: 3 });
    expect(areaFromDrag({ x: -5, y: -5 }, { x: 2, y: 2 }, world)).toEqual({ x: 0, y: 0, w: 2, h: 2 });
    expect(areaFromDrag({ x: 1, y: 1 }, { x: 1.1, y: 1.2 }, world)).toBeNull();
    expect(areaFromDrag({ x: 0, y: 0 }, { x: 100, y: 100 }, { w: 100, h: 100 })).toBeNull(); // über 4096 Zellen
  });
  it('findet Zonen und zählt Zellen', () => {
    const zones = [{ x: 3, y: 2, w: 4, h: 3, kind: 'sammeln' }];
    expect(zoneAt(zones, { x: 3.5, y: 2.1 }, 'sammeln')).toBe(zones[0]);
    expect(zoneAt(zones, { x: 7, y: 2 })).toBeUndefined();
    expect(areaCells(zones[0]!)).toHaveLength(12);
    expect(inArea(zones[0]!, cellOf({ x: 6.9, y: 4.9 }))).toBe(true);
  });
});

describe('Planen', () => {
  it('rastet und prüft Zellen', () => {
    expect(snapPoint({ x: 4.7, y: 2.2 }, true)).toEqual({ x: 4, y: 2 });
    expect(snapPoint({ x: 4.7, y: 2.2 }, false)).toEqual({ x: 4.5, y: 2 });
    const world = { w: 10, h: 10 };
    expect(placeProblem({ x: -1, y: 0 }, world, [])).toBe('outside');
    expect(placeProblem({ x: 2, y: 2 }, world, [{ x: 2, y: 2 }])).toBe('occupied');
    expect(placeProblem({ x: 2, y: 2 }, world, [{ x: 2, y: 2 }], true)).toBeNull();
  });
  it('dreht und spiegelt in Vierteln', () => {
    expect(rotateQuarter(3)).toBe(0);
    expect(rotateQuarter(0, -1)).toBe(3);
    expect(mirrorRot(0, 'x')).toBe(2);
    expect(mirrorRot(1, 'x')).toBe(1);
    expect(mirrorRot(1, 'y')).toBe(3);
  });
  it('sammelt Geisterbilder und baut, was die Kasse hergibt', () => {
    let plan: GhostPlan = { ghosts: [] };
    plan = addGhost(plan, { id: 'a', type: 'band', x: 1, y: 1, rot: 0 });
    plan = addGhost(plan, { id: 'b', type: 'band', x: 1, y: 1, rot: 1 }); // ersetzt a
    plan = addGhost(plan, { id: 'c', type: 'maschine', x: 2, y: 1, rot: 0 });
    expect(plan.ghosts.map((g) => g.id)).toEqual(['b', 'c']);
    const r = buildGhosts(plan, (g) => g.type === 'band');
    expect(r.built.map((g) => g.id)).toEqual(['b']);
    expect(r.waiting.map((g) => g.id)).toEqual(['c']);
  });
});

describe('Verlauf', () => {
  it('geht zurück und vor und vergisst die Zukunft bei neuer Änderung', () => {
    let h = newHistory<number>();
    h = record(h, 1); // Stand 1 → 2
    h = record(h, 2); // 2 → 3
    const u = undo(h, 3)!;
    expect(u.state).toBe(2);
    const r = redo(u.history, 2)!;
    expect(r.state).toBe(3);
    const neu = record(u.history, 2);
    expect(neu.future).toEqual([]);
    expect(undo(newHistory<number>(), 1)).toBeNull();
    expect(redo(newHistory<number>(), 1)).toBeNull();
  });
  it('hält höchstens 100 Schritte', () => {
    let h = newHistory<number>();
    for (let i = 0; i < 130; i++) h = record(h, i);
    expect(h.past).toHaveLength(100);
    expect(h.past[0]).toBe(30);
  });
});
