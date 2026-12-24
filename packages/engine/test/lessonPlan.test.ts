import { describe, expect, it } from 'vitest';
import {
  applyPlanCommand,
  createLessonPlan,
  deletedLessonPlan,
  fitLessonPlans,
  PLAN_LIMITS,
  planBytes,
  planMinutes,
  mergeLessonPlans,
  sanitizeLessonPlan,
  sanitizeLessonPlans,
  type LessonPlan,
  type PlanCommand,
} from '../src';

const run = (lesson: LessonPlan, ...commands: PlanCommand[]) => commands.reduce((l, c) => applyPlanCommand(l, c, 1000), lesson);
const names = (lesson: LessonPlan) => lesson.phases.map((p) => p.name);

describe('Unterrichtsstunde', () => {
  const lesson = createLessonPlan('s1', 1);

  it('beginnt mit vier vorgeschlagenen Phasen', () => {
    expect(names(lesson)).toEqual(['Einstieg', 'Erarbeitung', 'Übung', 'Sicherung']);
    expect(planMinutes(lesson)).toBe(45);
  });

  it('benennt, ergänzt, verschiebt und löscht Phasen', () => {
    const next = run(
      lesson,
      { type: 'setMeta', patch: { title: 'Brüche', grade: '6' } },
      { type: 'updatePhase', id: 'p1', patch: { name: 'Start', minutes: 7 } },
      { type: 'addPhase', phase: { id: 'neu', name: 'Puffer', minutes: 3, parts: [] }, index: 1 },
      { type: 'movePhase', id: 'p4', to: 0 },
      { type: 'removePhase', id: 'p3' },
    );
    expect(names(next)).toEqual(['Sicherung', 'Start', 'Puffer', 'Erarbeitung']);
    expect([next.title, next.grade, next.phases[1]!.minutes]).toEqual(['Brüche', '6', 7]);
    expect(next.updatedAt).toBeGreaterThan(lesson.updatedAt);
  });

  it('füllt Phasen mit Bausteinen', () => {
    const next = run(
      lesson,
      { type: 'addPart', phase: 'p1', part: { id: 'a', type: 'text', text: 'Hallo' } },
      { type: 'addPart', phase: 'p1', part: { id: 'b', type: 'sheet', sheetId: 'blatt1', title: 'Blatt' } },
      { type: 'addPart', phase: 'p1', part: { id: 'c', type: 'tool', tool: 'plot', input: { terms: ['2x+1'], range: '10' } } },
      { type: 'addPart', phase: 'p1', part: { id: 'd', type: 'game', gameId: 'tic-tac-toe', title: 'Tic-Tac-Toe' } },
      { type: 'updatePart', phase: 'p1', id: 'a', patch: { text: 'Neu' } },
      { type: 'movePart', phase: 'p1', id: 'd', to: 0 },
      { type: 'removePart', phase: 'p1', id: 'b' },
    );
    expect(next.phases[0]!.parts.map((p) => p.id)).toEqual(['d', 'a', 'c']);
    expect(next.phases[0]!.parts[1]).toEqual({ id: 'a', type: 'text', text: 'Neu' });
    expect(next.phases[0]!.parts[2]).toMatchObject({ input: { terms: ['2x+1'], range: '10' } });
  });

  it('lässt unmögliche Befehle wirkungslos', () => {
    const bad: PlanCommand[] = [
      { type: 'removePhase', id: 'gibt-es-nicht' },
      { type: 'movePhase', id: 'p1', to: 0 },
      { type: 'addPhase', phase: { id: 'p1', name: 'doppelt', minutes: 1, parts: [] } },
      { type: 'addPart', phase: 'p9', part: { id: 'a', type: 'text', text: '' } },
      { type: 'addPart', phase: 'p1', part: { id: 'a', type: 'quatsch' } as never },
      { type: 'removePart', phase: 'p1', id: 'nix' },
      { type: 'quatsch' } as never,
    ];
    for (const command of bad) expect(applyPlanCommand(lesson, command)).toBe(lesson);
    expect(applyPlanCommand(deletedLessonPlan(lesson, 5), { type: 'setMeta', patch: { title: 'x' } }).title).toBe('');
  });

  it('begrenzt fremde Daten', () => {
    const many = sanitizeLessonPlan({
      id: 'x',
      title: 't'.repeat(500),
      phases: Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, name: 'n'.repeat(99), minutes: 9999, parts: Array.from({ length: 30 }, (_, j) => ({ id: `t${j}`, type: 'text', text: 'ü'.repeat(5000) })) })),
    })!;
    expect(many.title).toHaveLength(PLAN_LIMITS.title);
    expect(many.phases).toHaveLength(PLAN_LIMITS.phases);
    expect(many.phases[0]!.minutes).toBe(PLAN_LIMITS.minutes);
    expect(planBytes(many)).toBeLessThanOrEqual(PLAN_LIMITS.bytes);
    const part = sanitizeLessonPlan({ id: 'x', phases: [{ id: 'p', parts: [{ id: 'a', type: 'tool', tool: 'waage', input: { scale: ['1', 2, 'x'.repeat(50), '4', '5'], evil: 'x' } }, { id: 'b', type: 'tool', tool: 'rm' }, { id: 'c', type: 'game', gameId: '../x' }] }] })!.phases[0]!.parts;
    expect(part).toEqual([{ id: 'a', type: 'tool', tool: 'waage', input: { scale: ['1', '', 'x'.repeat(PLAN_LIMITS.number), '4'] } }]);
    expect(sanitizeLessonPlan(null)).toBeNull();
    expect(sanitizeLessonPlan({ id: 'nicht gut' })).toBeNull();
    expect(sanitizeLessonPlans('x')).toEqual([]);
  });

  it('führt Geräte zusammen: jünger gewinnt, Gelöschtes bleibt gelöscht', () => {
    const newer = run(lesson, { type: 'setMeta', patch: { title: 'neu' } });
    expect(mergeLessonPlans([lesson], [newer])).toEqual([newer]);
    const gone = deletedLessonPlan(newer, 2000);
    expect(mergeLessonPlans([gone], [newer])).toEqual([gone]);
    expect(gone.phases).toEqual([]);
    expect(sanitizeLessonPlans([gone, lesson])).toEqual([gone]);
  });

  it('schickt nur mit, was in den Abgleich passt, die neuesten zuerst', () => {
    const big = (id: string, at: number) => sanitizeLessonPlan({ id, updatedAt: at, phases: [{ id: 'p', parts: [{ id: 't', type: 'text', text: 'x'.repeat(1900) }] }] })!;
    const fitted = fitLessonPlans([big('a', 1), big('b', 3), big('c', 2)], 2 * planBytes(big('a', 1)) + 10);
    expect(fitted.map((l) => l.id)).toEqual(['b', 'c']);
  });
});
