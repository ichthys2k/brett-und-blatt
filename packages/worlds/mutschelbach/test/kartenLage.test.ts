import { describe, expect, it } from 'vitest';
import { gleicheLage } from '../src/ui/kartenLage';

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
