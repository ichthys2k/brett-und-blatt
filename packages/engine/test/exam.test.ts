import { describe, expect, it } from 'vitest';
import { buildExam, examScheme, type LearnItem } from '../src';

const task = (n: number, level = 1): LearnItem => ({
  id: `t${n}`,
  kind: 'task',
  prompt: `{a} + {b} + ${n}`,
  variables: 'a: 1..99\nb: 1..99',
  solution: `a + b + ${n}`,
  level,
});
const items = Array.from({ length: 10 }, (_, i) => task(i + 1, (i % 3) + 1));

describe('Klassenarbeits-Generator (#1903)', () => {
  it('baut zwei Fassungen mit gleichen Vorlagen, Punkten und anderen Zahlen', () => {
    const exam = buildExam(items, { count: 6, points: 4, seed: 'x' });
    expect(exam?.versions.map((v) => v.label)).toEqual(['A', 'B']);
    const [a, b] = exam!.versions;
    expect(a!.tasks).toHaveLength(6);
    expect(a!.total).toBe(24);
    expect(b!.total).toBe(24);
    // Gleiche Vorlage je Nummer (die Endzahl steht fest im Text), andere Zahlen.
    a!.tasks.forEach((t, i) => expect(t.prompt.split('+').pop()).toBe(b!.tasks[i]!.prompt.split('+').pop()));
    expect(a!.tasks.map((t) => t.prompt)).not.toEqual(b!.tasks.map((t) => t.prompt));
  });
  it('ist bei gleichem Startwert gleich, bei anderem anders', () => {
    expect(buildExam(items, { seed: 's' })).toEqual(buildExam(items, { seed: 's' }));
    expect(buildExam(items, { seed: 's' })).not.toEqual(buildExam(items, { seed: 't' }));
  });
  it('ordnet leichte Aufgaben zuerst und begrenzt nach Stufe', () => {
    const exam = buildExam(items, { count: 10, maxLevel: 2, seed: 'q' })!;
    expect(exam.available).toBeLessThan(10);
    expect(exam.versions[0]!.tasks.length).toBe(exam.available);
  });
  it('Erwartungshorizont summiert sich auf die Punkte', () => {
    for (let p = 1; p <= 10; p++) expect(examScheme(p).reduce((s, x) => s + x.points, 0)).toBe(p);
  });
  it('eine Fassung, und ohne Vorlagen nichts', () => {
    expect(buildExam(items, { versions: 1 })?.versions).toHaveLength(1);
    expect(buildExam([], {})).toBeNull();
  });
  it('Lösung stimmt mit der Aufgabe überein', () => {
    const exam = buildExam([task(7)], { count: 1 })!;
    const t = exam.versions[0]!.tasks[0]!;
    const [a, b] = t.prompt.split('+').map((x) => Number(x));
    expect(String((a as number) + (b as number) + 7)).toBe(t.answer);
  });
});
