import { describe, expect, it } from 'vitest';
import { lageSpeicher, neuerStand, STAND_ABSTAND_MS, gleicheLage } from '../src/ui/kartenLage';

const lage = { eigen: [1, 2], andere: [[5, 5]], party: [], yaw: 1 } as const;

describe('Lage auf der Minikarte', () => {
  it('bleibt bei Zittern gleich und ändert sich bei sichtbarer Bewegung', () => {
    expect(gleicheLage(lage, { ...lage, eigen: [1.1, 2], yaw: 1.01 })).toBe(true);
    expect(gleicheLage(lage, { ...lage, eigen: [1.5, 2] })).toBe(false);
    expect(gleicheLage(lage, { ...lage, yaw: 1.1 })).toBe(false);
    expect(gleicheLage(lage, { ...lage, andere: [[6, 5]] })).toBe(false);
    expect(gleicheLage(lage, { ...lage, andere: [] })).toBe(false);
  });
});

describe('neuerStand und lageSpeicher', () => {
  const start = { eigen: [0, 0] as const, andere: [], party: [], yaw: 0 };

  it('zählt Umsehen nur, wenn eine Karte die Blickrichtung zeigt', () => {
    const gedreht = { ...start, yaw: 1 };
    expect(neuerStand(start, gedreht, Infinity, false)).toBe(false);
    expect(neuerStand(start, gedreht, 0, true)).toBe(true);
  });

  it('meldet Laufen ohne Karte höchstens alle halbe Sekunde', () => {
    const weiter = { ...start, eigen: [2, 0] as const };
    expect(neuerStand(start, weiter, STAND_ABSTAND_MS - 1, false)).toBe(false);
    expect(neuerStand(start, weiter, STAND_ABSTAND_MS, false)).toBe(true);
  });

  it('sagt der Minikarte jede sichtbare Änderung, sonst nichts', () => {
    const speicher = lageSpeicher(start);
    let rufe = 0;
    const weg = speicher.abonniere(() => (rufe += 1));
    speicher.setze({ ...start, yaw: 0.01 });
    speicher.setze({ ...start, yaw: 1 });
    expect(rufe).toBe(1);
    expect(speicher.lies().yaw).toBe(1);
    weg();
    speicher.setze({ ...start, yaw: 2 });
    expect(rufe).toBe(1);
  });
});
