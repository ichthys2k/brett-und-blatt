import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { BODIES, bodyById, countCorners, countEdges, countFaces, judgeNet, NET_BODIES, netOf, normal, overlaps, foldPoints } from '../src/lib/koerper';

describe('Körper', () => {
  it('zählt Flächen, Ecken und Kanten', () => {
    const counts = (id: string) => {
      const s = bodyById(id).solid();
      return [countFaces(s), countCorners(s), countEdges(s)];
    };
    expect(counts('prisma3')).toEqual([5, 6, 9]);
    expect(counts('prisma6')).toEqual([8, 12, 18]);
    expect(counts('pyramide4')).toEqual([5, 5, 8]);
    expect(counts('trapez')).toEqual([6, 8, 12]);
  });

  it('richtet alle Flächen nach außen', () => {
    for (const body of BODIES) {
      const s = body.solid();
      const middle = [0, 1, 2].map((k) => s.points.reduce((a, p) => a + p[k]!, 0) / s.points.length);
      s.faces.forEach((face, i) => {
        const p = s.points[face[0]!]!;
        expect(normal(s, i).reduce((a, v, k) => a + v * (p[k]! - middle[k]!), 0), `${body.id} ${i}`).toBeGreaterThan(0);
      });
    }
  });

  it('klappt jedes Netz flach und ohne Überlappung auf', () => {
    for (const body of NET_BODIES) {
      const net = netOf(body);
      expect(net).toHaveLength(body.solid().faces.length);
      net.forEach((a, i) => net.slice(i + 1).forEach((b) => expect(overlaps(a.points, b.points), body.id).toBe(false)));
    }
  });

  it('baut falsche Netze, die wirklich falsch sind', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const { body, net, fault } = judgeNet(Rng.fromSeed(String(seed)));
      seen.add(fault);
      expect(net).toHaveLength(body.solid().faces.length - (fault === 'fehlt' ? 1 : 0));
      net.forEach((a, i) => net.slice(i + 1).forEach((b) => expect(overlaps(a.points, b.points), `${seed} ${body.id}`).toBe(false)));
      for (const f of net.slice(1)) expect(f.parent).not.toBeNull();
    }
    expect([...seen].sort()).toEqual(['fehlt', 'gut', 'oben']);
  });
});

it('faltet jedes Netz zu einem geschlossenen Körper', () => {
  for (const body of NET_BODIES) {
    const corners = new Set(foldPoints(netOf(body), 1).flat().map((p) => p.map((v) => (Math.round(v * 1000) || 0).toString()).join()));
    expect(corners.size, body.id).toBe(countCorners(body.solid()));
  }
});
