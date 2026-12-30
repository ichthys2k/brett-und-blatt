import { beforeEach, describe, expect, it } from 'vitest';
import { checkJob, type Job, type Need, type Point } from '../src';
import { TRIAL_SPOT as SPOT, trialFor, type TrialSite } from '../src/testing';

let trial: TrialSite;
const job = (need: Need, fall = 0): Job => ({
  id: 'x', chapter: 1, title: '', giver: '', place: '', task: '', hints: ['', ''], done: '', leaves: '', size: [12, 12], fall, needs: [need],
});
const look = (need: Need, fall = 0) => checkJob(job(need, fall), SPOT, trial.scene).needs[0]!;
const base = (p: Point) => trial.scene.ground(SPOT.i + p[0], SPOT.j + p[1]);
const set = (p: Point, delta: number, material: 'soil' | 'clay' = 'soil') => trial.level(SPOT, p, base(p) + delta, material);

beforeEach(() => {
  trial = trialFor({ fall: 0 });
});

describe('Prüfregeln im Gelände', () => {
  it('eben: jede Höhe gilt, der Stand steigt mit jedem Punkt, Marken sagen die Richtung', () => {
    trial = trialFor({ fall: 30 });
    const need: Need = { kind: 'flat', area: [[3, 3], [5, 5]], slack: 10 };
    const before = look(need, 30);
    expect(before.done).toBe(false);
    expect(new Set(before.marks.map((m) => m.fix)).size).toBeGreaterThan(0);
    const floor = base([4, 4]) - 60;
    for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) trial.level(SPOT, [x, y], floor);
    expect(look(need, 30)).toMatchObject({ done: true, have: 9, marks: [] });
    trial.dump(SPOT, [3, 3], 30, 'soil');
    expect(look(need, 30)).toMatchObject({ have: 8, marks: [{ at: [3, 3], fix: 'lower' }] });
  });

  it('Tenne: der Lehm darauf macht das Ebnen nicht zunichte', () => {
    const area: [Point, Point] = [[3, 3], [5, 5]];
    const tenne: Job = { ...job({ kind: 'flat', area, slack: 20 }), needs: [{ kind: 'flat', area, slack: 20 }, { kind: 'cover', area, material: 'clay' }] };
    const stand = () => checkJob(tenne, SPOT, trial.scene);
    const floor = base([4, 4]) - 60;
    const points: Point[] = [];
    for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) points.push([x, y]);
    points.forEach((p) => trial.level(SPOT, p, floor));
    for (const p of points) {
      trial.dump(SPOT, p, 25, 'clay');
      expect(stand().needs[0]!.done).toBe(true);
    }
    expect(stand().done).toBe(true);
  });

  it('Grube: nur zusammenhängende Punkte zählen', () => {
    const need: Need = { kind: 'pit', area: [[2, 2], [8, 8]], depth: 100, cells: 2 };
    set([3, 3], -110);
    set([6, 6], -110);
    expect(look(need)).toMatchObject({ done: false, have: 1 });
    set([4, 3], -110);
    expect(look(need).done).toBe(true);
  });

  it('Rinne: läuft bergab, aber nicht über einen Buckel und nicht seitlich hinaus', () => {
    const need: Need = { kind: 'flow', from: [2, 5], to: [8, 5], depth: 40 };
    for (let x = 2; x <= 8; x++) set([x, 5], -50 - x * 5);
    expect(look(need).done).toBe(true);
    set([5, 5], -45);
    // Markiert wird der Buckel selbst.
    expect(look(need)).toMatchObject({ done: false, marks: [{ at: [5, 5], fix: 'lower' }] });
    set([5, 5], -75);
    // Gleich tief wie der Rest, aber neben der Rinne ist das Ufer weg.
    expect(look(need).done).toBe(true);
    trial = trialFor({ fall: 0 });
    for (let x = 2; x <= 8; x++) set([x, 5], -50 - x * 5);
    trial.level(SPOT, [5, 6], base([5, 6]) - 39);
    expect(look(need).done).toBe(true);
  });

  it('Rinne: aus einem zu tiefen Loch hilft Zuschütten, nicht noch tiefer graben', () => {
    const need: Need = { kind: 'flow', from: [2, 5], to: [8, 5], depth: 40 };
    set([2, 5], -150);
    expect(look(need)).toMatchObject({ marks: [{ at: [2, 5], fix: 'raise' }] });
  });

  it('Rinne: am Hang quer geführt braucht sie ein talseitiges Ufer', () => {
    trial = trialFor({ fall: 60 });
    const need: Need = { kind: 'flow', from: [2, 5], to: [8, 5], depth: 40 };
    const top = base([2, 5]);
    for (let x = 2; x <= 8; x++) trial.level(SPOT, [x, 5], top - 55 - x);
    expect(look(need, 60).done).toBe(false);
    for (let x = 2; x <= 8; x++) trial.dump(SPOT, [x, 6], 40, 'soil');
    expect(look(need, 60).done).toBe(true);
  });

  it('Teich: ein Loch im Rand lässt ihn auslaufen, ein Damm hebt ihn an, Lehm muss überall liegen', () => {
    const need: Need = { kind: 'pool', at: [5, 5], depth: 60, cells: 4 };
    for (const p of [[5, 5], [6, 5], [5, 6], [6, 6]] as const) set(p, -70);
    expect(look(need).done).toBe(true);
    const lined: Need = { ...need, lining: 'clay' };
    expect(look(lined).done).toBe(true); // Unter 40 cm Erde liegt am Übungsplatz schon Lehm.
    trial.dump(SPOT, [5, 5], 2, 'soil');
    expect(look(lined)).toMatchObject({ done: false, marks: [{ at: [5, 5], fix: 'cover' }] });
    for (let x = 7; x <= 11; x++) set([x, 5], -40);
    expect(look(need).done).toBe(false);
    set([8, 5], 0);
    expect(look(need).done).toBe(true);
  });

  it('Weg: das Ziel abzugraben zählt nicht', () => {
    trial = trialFor({ fall: 80 });
    const need: Need = { kind: 'way', from: [5, 9], to: [5, 7], step: 30 };
    expect(look(need, 80).done).toBe(false);
    trial.level(SPOT, [5, 8], trial.scene.field.cm(SPOT.i + 5, SPOT.j + 9));
    trial.level(SPOT, [5, 7], trial.scene.field.cm(SPOT.i + 5, SPOT.j + 9));
    expect(look(need, 80).done).toBe(false);
  });

  it('Bäume: Stümpfe und falsche Arten zählen nicht', () => {
    const need: Need = { kind: 'trees', area: [[1, 1], [10, 10]], count: 1, species: 'beech' };
    trial.trees.set(`${SPOT.i + 2},${SPOT.j + 2}`, 2);
    expect(look(need)).toMatchObject({ done: false, have: 0 });
    const stump = { ...trial.scene, tree: () => ({ species: 1 as const, stage: 0 as const }) };
    expect(checkJob(job(need), SPOT, stump).done).toBe(false);
    trial.trees.set(`${SPOT.i + 4},${SPOT.j + 2}`, 1);
    expect(look(need).done).toBe(true);
  });

  it('Waren: zu viel vom einen ersetzt nicht das andere', () => {
    const need: Need = { kind: 'goods', goods: { board: 4, rope: 2 } };
    trial.brought.board = 10;
    expect(look(need)).toMatchObject({ done: false, have: 4, want: 6 });
    trial.brought.rope = 2;
    expect(look(need).done).toBe(true);
  });

  it('gedreht: der Platz liest dieselben Stellen wie die Welt', () => {
    const need: Need = { kind: 'pit', area: [[2, 3], [2, 3]], depth: 50, cells: 1 };
    const spot = { i: 30, j: 30, turn: 1 as const };
    trial.dig(spot, [2, 3], 60);
    expect(trial.site.cm(27, 32)).toBe(trial.scene.ground(27, 32) - 60);
    expect(checkJob(job(need), spot, trial.scene).done).toBe(true);
  });
});
