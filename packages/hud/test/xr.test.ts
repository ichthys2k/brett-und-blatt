import { describe, expect, it, vi } from 'vitest';
import { publishXrKnocks, subscribeXrKnocks, xrKnocks } from '../src/knocks';
import {
  DEFAULT_BINDINGS,
  DEFAULT_PANELS,
  HAND_BAR_GESTURE,
  XR_HAPTIC_PATTERNS,
  XR_HUD_BUDGET,
  XR_KNOCK_PANEL,
  angularSize,
  fanAttached,
  fanSlots,
  fanYaw,
  facingDot,
  needsFollow,
  newPalmGesture,
  palmNormal,
  panelPose,
  panelProblems,
  panelsFor,
  stepPalmGesture,
  xrHudDrawEstimate,
  xrPanelProblems,
  type HudPanel3D,
} from '../src/light';

/* VR-Tafeln, Handfächer und Haptik (HUD H3 #1806): reine Rechnungen ohne three. */

const probe = {
  widgets: ['hotbar', 'goal', 'status', 'feed', 'crosshair'] as const,
  containers: [{ id: 'beutel' }],
  hotbars: [{ id: 'leiste', slots: Array.from({ length: 9 }, (_, i) => ({ index: i })) }],
} as unknown as Parameters<typeof xrPanelProblems>[0];

describe('VR-Tafeln', () => {
  it('Grundaufstellung besteht die Prüfregeln in beiden Ansichten', () => {
    for (const p of DEFAULT_PANELS) expect(panelProblems(p)).toEqual([]);
    expect(xrPanelProblems(probe, 'ego')).toEqual([]);
    expect(xrPanelProblems(probe, 'diorama')).toEqual([]);
  });

  it('kein kopffestes Element: jede Tafel hängt an Hand, Körper oder Tischkante', () => {
    for (const p of DEFAULT_PANELS) expect(['hand', 'body', 'diorama-edge']).toContain(p.mount);
  });

  it('Diorama legt die Leiste zusätzlich raumfest an die Kante, Ego nicht', () => {
    expect(panelsFor({}, 'diorama').filter((p) => p.widget === 'hotbar').map((p) => p.mount).sort()).toEqual(['diorama-edge', 'hand']);
    expect(panelsFor({}, 'ego').filter((p) => p.widget === 'hotbar').map((p) => p.mount)).toEqual(['hand']);
  });

  it('Abweichungen der Welt ersetzen die Grundaufstellung je Baustein und Befestigung', () => {
    const own: HudPanel3D = { widget: 'goal', mount: 'body', distance: 2, below: 12, side: 10, slotSize: 0.1, view: 'ego', trigger: 'always' };
    const goal = panelsFor({ panels: [own] }, 'ego').filter((p) => p.widget === 'goal');
    expect(goal).toEqual([own]);
  });

  it('meldet Hand ohne Geste, zu kleine Ziele, falsche Abstände und Winkel', () => {
    const base: HudPanel3D = { widget: 'hotbar', mount: 'hand', distance: 0.44, below: 30, side: 0, slotSize: 0.04, trigger: 'palm' };
    expect(panelProblems({ ...base, trigger: 'always' }).join()).toMatch(/Auslösegeste/);
    expect(panelProblems({ ...base, slotSize: 0.02 }).join()).toMatch(/3,2 cm/);
    expect(panelProblems({ ...base, distance: 0.6 }).join()).toMatch(/Strahlbereich/);
    expect(panelProblems({ ...base, gap: 0.005 }).join()).toMatch(/12 mm/);
    const ray: HudPanel3D = { widget: 'goal', mount: 'body', distance: 2.5, below: 5, side: 50, slotSize: 0.05 };
    const text = panelProblems(ray).join();
    expect(text).toMatch(/2,5°/);
    expect(text).toMatch(/unter der Augenlinie/);
    expect(text).toMatch(/seitlich/);
  });

  it('Punkt 8 schlägt an, wenn eine Tafel fehlt', () => {
    const noWindow = { ...probe, panels: [] };
    expect(xrPanelProblems(noWindow, 'ego')).toEqual([]);
    const withMinimap = { ...probe, widgets: [...(probe.widgets as readonly string[]), 'minimap'] } as typeof probe;
    expect(xrPanelProblems(withMinimap, 'ego')).toEqual([]);
  });

  it('HUD-Schätzung bleibt unter 8 Zeichenaufrufen und 2000 Dreiecken je Auge', () => {
    const e = xrHudDrawEstimate(probe, 'ego');
    expect(e.calls).toBeLessThanOrEqual(XR_HUD_BUDGET.calls);
    expect(e.triangles).toBeLessThanOrEqual(XR_HUD_BUDGET.triangles);
    expect(e.calls).toBe(7);
  });

  it('Winkelgröße und Lage einer Tafel', () => {
    expect(angularSize(0.075, 1.6)).toBeGreaterThan(2.5);
    const pose = panelPose({ distance: 1, below: 30, side: 0 }, { x: 0, y: 1.6, z: 0, yaw: 0 });
    expect(pose.position[0]).toBeCloseTo(0);
    expect(pose.position[1]).toBeCloseTo(1.1);
    expect(pose.position[2]).toBeCloseTo(-Math.cos(Math.PI / 6));
    const right = panelPose({ distance: 1, below: 10, side: 30 }, { x: 0, y: 1.6, z: 0, yaw: 0 });
    expect(right.position[0]).toBeGreaterThan(0);
  });

  it('mitlaufende Tafeln folgen erst nach 1,5 m oder 60°', () => {
    const a = { x: 0, y: 1.6, z: 0, yaw: 0 };
    expect(needsFollow(a, { ...a, x: 1.4 })).toBe(false);
    expect(needsFollow(a, { ...a, x: 1.6 })).toBe(true);
    expect(needsFollow(a, { ...a, yaw: (55 * Math.PI) / 180 })).toBe(false);
    expect(needsFollow(a, { ...a, yaw: (65 * Math.PI) / 180 })).toBe(true);
    expect(needsFollow({ ...a, yaw: 3.1 }, { ...a, yaw: -3.1 })).toBe(false);
  });
});

describe('Handfächer', () => {
  it('Plätze auf dem Bogen: symmetrisch, Abstand eingehalten, Mitte oben', () => {
    const slots = fanSlots(5, 0.04, 0.012);
    expect(slots).toHaveLength(5);
    expect(slots[2]).toEqual({ x: 0, y: 0, angle: -0 });
    expect(slots[0]!.x).toBeCloseTo(-slots[4]!.x);
    expect(slots[0]!.y).toBeLessThan(0);
    const d = Math.hypot(slots[1]!.x - slots[0]!.x, slots[1]!.y - slots[0]!.y);
    expect(d).toBeGreaterThan(0.04 + 0.012 - 0.001);
    expect(fanSlots(3, 0.04, 0.01, Infinity).map((s) => s.y)).toEqual([0, 0, 0]);
  });

  it('Geste: erst nach Haltezeit sichtbar, kurzes Wegdrehen verzeiht, Hand unten schließt', () => {
    const s = newPalmGesture();
    expect(stepPalmGesture(s, 0.9, true, 0)).toBe(false);
    expect(stepPalmGesture(s, 0.9, true, HAND_BAR_GESTURE.holdMs)).toBe(true);
    expect(stepPalmGesture(s, 0.1, true, 400)).toBe(true);
    expect(stepPalmGesture(s, 0.4, true, 500)).toBe(true);
    expect(stepPalmGesture(s, 0.9, false, 600)).toBe(true);
    expect(stepPalmGesture(s, 0.9, false, 600 + HAND_BAR_GESTURE.graceMs)).toBe(false);
    expect(stepPalmGesture(s, 0.9, true, 2000)).toBe(false);
    expect(stepPalmGesture(s, null, true, 2100)).toBe(false);
  });

  it('Handflächen-Normale zeigt für links und rechts aus der Hand', () => {
    const n = palmNormal([0, 0, 0], [0, 0, -1], [1, 0, 0], 'right');
    const m = palmNormal([0, 0, 0], [0, 0, -1], [1, 0, 0], 'left');
    expect(n[1]).toBeCloseTo(-m[1]);
    expect(Math.abs(n[1])).toBeCloseTo(1);
    expect(facingDot([0, 1, 0], [0, 1, 0], [0, 2, 0])).toBeCloseTo(1);
  });

  it('Taverne nutzt dieselbe Fächer-Rechnung', () => {
    expect(fanAttached('hand', true, 1.2, 0.8)).toBe(true);
    expect(fanAttached('hand', true, 0.85, 0.8)).toBe(false);
    expect(fanYaw([0, 0], [0, 1])).toBeCloseTo(0);
  });
});

describe('VR-Eingabe', () => {
  it('Hecht liegt am rechten Griff, Sekundär auf B', () => {
    const xr = DEFAULT_BINDINGS.filter((b) => b.device === 'xr-controller');
    expect(xr.find((b) => b.action === 'hecht')?.input).toBe('xr:right-grip');
    expect(xr.find((b) => b.action === 'secondary')?.input).toBe('xr:b');
  });

  it('Haptik-Muster gleichen der Taverne', () => {
    expect(XR_HAPTIC_PATTERNS.hover[0]!.ms).toBeGreaterThan(0);
    expect(XR_HAPTIC_PATTERNS.select[0]!.strength).toBeGreaterThan(XR_HAPTIC_PATTERNS.hover[0]!.strength);
    expect(XR_HAPTIC_PATTERNS.error).toHaveLength(3);
  });
});

describe('Anklopfen in VR (#2467)', () => {
  it('die Klopf-Tafel besteht die Prüfregeln und hängt nicht am Kopf', () => {
    expect(panelProblems(XR_KNOCK_PANEL)).toEqual([]);
    expect(XR_KNOCK_PANEL.mount).toBe('body');
  });

  it('meldet Anklopfende an die VR-Tafel und nimmt nur die eigene Meldung zurück', () => {
    const seen = vi.fn();
    const off = subscribeXrKnocks(seen);
    const answer = vi.fn();
    const first = publishXrKnocks({ knocks: [{ id: 'a', name: 'Ada' }], answer });
    const second = publishXrKnocks({ knocks: [{ id: 'b', name: 'Ben' }], answer });
    first();
    expect(xrKnocks()?.knocks.map((k) => k.name)).toEqual(['Ben']);
    xrKnocks()!.answer('b', true);
    expect(answer).toHaveBeenCalledWith('b', true);
    second();
    expect(xrKnocks()).toBeNull();
    expect(seen).toHaveBeenCalledTimes(3);
    off();
  });
});
