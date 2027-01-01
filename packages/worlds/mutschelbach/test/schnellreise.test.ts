import { MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS } from '@brett-und-blatt/online';
import { describe, expect, it, vi } from 'vitest';
import { KARTE_GEBIETE, KARTE_GRENZEN, KARTE_ORTE, ORTE, SCHNELLREISE, SPAWN, STADTTEILE, WELT_R, buildWelt, karteBauen, schnellreiseZiel, stadtteilAt } from '../src';

// Die fünf Stadtteile der alten Stadt; die neue prüft `stadtNeuReise.test.ts`.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

describe('Schnellreise', () => {
  const welt = buildWelt();
  it('hat je Stadtteil ein Ziel, das im Stadtteil liegt und frei steht', () => {
    expect(SCHNELLREISE.map((z) => z.id)).toEqual(STADTTEILE.map((s) => s.id));
    for (const z of SCHNELLREISE) {
      expect(stadtteilAt(z.x, z.z)?.id, z.id).toBe(z.id);
      expect(welt.kollision.blocked(z.x, z.z, 0.4), z.id).toBe(false);
      expect(Number.isFinite(z.yaw)).toBe(true);
    }
  });
  it('findet Ziele nach Kennung', () => {
    expect(schnellreiseZiel('brettgasse')?.name).toBe('Brettgasse');
    expect(schnellreiseZiel('nirgends')).toBeNull();
  });
});

describe('Minikarte', () => {
  it('zeigt alle Orte und färbt alle Stadtteile, der Markt zuletzt', () => {
    // Die Portale der Kleinstädte liegen außerhalb des Stadtplans.
    expect(KARTE_ORTE.length).toBe(ORTE.filter((o) => o.art !== 'portal' || o.gruppe !== 'ortschaft').length);
    expect(KARTE_GEBIETE.length).toBe(STADTTEILE.length);
    expect(KARTE_GEBIETE.at(-1)?.name).toBe('Markt');
    expect(KARTE_ORTE.filter((p) => p.kind === 'item').length).toBe(12);
    expect(KARTE_ORTE.filter((p) => p.kind === 'goal').length).toBe(14);
    for (const p of KARTE_ORTE) expect(p.x >= KARTE_GRENZEN.minX && p.x <= KARTE_GRENZEN.maxX && p.z >= KARTE_GRENZEN.minZ && p.z <= KARTE_GRENZEN.maxZ).toBe(true);
  });
  it('hängt Mitspieler und die eigene Figur (zuletzt) an', () => {
    const k = karteBauen([1, 2], [[3, 4]]);
    expect(k.at(-1)).toEqual({ id: 'self', kind: 'self', x: 1, z: 2 });
    expect(k.filter((p) => p.kind === 'player')).toHaveLength(1);
  });
});

describe('Party auf der Karte', () => {
  it('zeichnet Party-Mitglieder als eigene Art, die eigene Figur bleibt zuoberst', () => {
    const k = karteBauen([0, 0], [[3, 4]], [[5, 6]]);
    expect(k.filter((p) => p.kind === 'friend')).toEqual([{ id: 'party0', kind: 'friend', x: 5, z: 6 }]);
    expect(k.at(-1)?.kind).toBe('self');
  });
});

describe('Reiseziele im Netz (#2251)', () => {
  it('Raum und Empfänger kennen jedes Ziel der Schnellreise und den Start', () => {
    for (const [x, z] of [SPAWN, ...SCHNELLREISE.map((r) => [r.x, r.z] as const)]) {
      expect(MUTSCHELBACH_TRAVEL_TARGETS.some((t) => Math.hypot(t[0] - x, t[2] - z) < 0.1)).toBe(true);
    }
    expect(WORLD_NET_RADIUS).toBeGreaterThanOrEqual(Math.max(3000, WELT_R));
  });
});
