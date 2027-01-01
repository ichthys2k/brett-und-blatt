import { describe, expect, it } from 'vitest';
import type { Kasten } from '../src/stadtNeu/sicht';
import { SiebPlan, type SiebFrage } from '../src/ui/siebPlan';

const zelle = (i: number) => ({ i, k: 0, h: 2.5 });
const vorn: Kasten = [0, 0, 0, 1, 1, 1];
const hinten: Kasten = [9, 0, 9, 10, 1, 10];

function aufbau() {
  const fragen: SiebFrage[] = [];
  const plan = new SiebPlan((f) => fragen.push(f));
  /** Wie `applySieve`: fragt jeden Block ab. */
  const zeichne = () => [vorn, hinten].map((k) => plan.verdeckt(k));
  /** Der Arbeitsfaden antwortet: `hinten` ist verdeckt. */
  const rechne = () => {
    const f = fragen.shift()!;
    plan.antwort({ zelle: f.zelle, ab: f.ab, verdeckt: f.kaesten.map((k) => k === hinten) });
  };
  return { plan, fragen, zeichne, rechne };
}

describe('Sieb aus dem Arbeitsfaden', () => {
  it('zeichnet alles, bis gerechnet ist, und fragt immer nur einmal zur Zeit', () => {
    const { plan, fragen, zeichne, rechne } = aufbau();
    expect(zeichne()).toEqual([false, false]);
    plan.stehe(zelle(1), zelle(2));
    plan.stehe(zelle(1), zelle(2));
    expect(fragen).toHaveLength(1);
    rechne();
    expect(plan.version).toBe(1);
    expect(zeichne()).toEqual([false, true]);
    // Danach ist die Zelle voraus dran.
    expect(fragen[0]!.zelle.i).toBe(2);
  });

  it('wechselt ohne Rechenpause in die vorausberechnete Zelle und hält sonst die alte', () => {
    const { plan, fragen, zeichne, rechne } = aufbau();
    zeichne();
    plan.stehe(zelle(1), zelle(2));
    rechne();
    rechne();
    const vorher = plan.version;
    plan.stehe(zelle(2), zelle(3));
    expect(plan.version).toBe(vorher + 1);
    plan.stehe(zelle(3), zelle(4));
    expect(plan.version).toBe(vorher + 1);
    expect(zeichne()).toEqual([false, true]);
    expect(fragen[0]!.zelle.i).toBe(3);
  });

  it('zeichnet nach einem Sprung und draußen sofort alles', () => {
    const { plan, zeichne, rechne } = aufbau();
    zeichne();
    plan.stehe(zelle(1), null);
    rechne();
    plan.stehe(zelle(20), null);
    expect(zeichne()).toEqual([false, false]);
    plan.stehe(zelle(1), null);
    expect(zeichne()).toEqual([false, true]);
    plan.stehe(null, null);
    expect(zeichne()).toEqual([false, false]);
  });

  it('fragt später dazugekommene Blöcke nach', () => {
    const { plan, fragen, zeichne, rechne } = aufbau();
    plan.verdeckt(vorn);
    plan.stehe(zelle(1), null);
    rechne();
    zeichne();
    plan.stehe(zelle(1), null);
    expect(fragen[0]).toMatchObject({ ab: 1, kaesten: [hinten] });
    rechne();
    expect(zeichne()).toEqual([false, true]);
  });
});
