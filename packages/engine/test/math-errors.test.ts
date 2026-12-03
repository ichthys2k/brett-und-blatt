import { describe, expect, it } from 'vitest';
import {
  addTraps,
  compileTemplate,
  decodeLearnOption,
  deriveItems,
  encodeLearnOption,
  ERROR_RULES,
  errorRuleLabel,
  instantiate,
  Rng,
  templateProblem,
  trapAnswers,
  trapOfAnswer,
  type ChoiceItem,
  type TaskItem,
} from '../src';

const rng = (seed = 's') => Rng.fromSeed(seed, 'fehler');
const addSame: TaskItem = {
  kind: 'task',
  id: 'n-1',
  prompt: '{a}/{n} + {b}/{n}',
  variables: 'a: 1..9; b: 1..9; n: 3..12',
  solution: '(a+b)/n',
  conditions: 'a + b < n',
  errors: 'nenner-addiert = (a+b)/(2*n)\nnur-zaehler = a+b',
};

describe('Fehlerregeln (#1128)', () => {
  it('der Katalog hat deutsche Namen, unbekannte Kennungen heißen wie sie selbst', () => {
    expect(Object.keys(ERROR_RULES).length).toBeGreaterThan(15);
    expect(errorRuleLabel('kehrwert-vergessen')).toMatch(/Kehrwert/);
    expect(errorRuleLabel('eigener-fehler')).toBe('eigener-fehler');
  });

  it('rechnen die typischen Fehler aus, nie die Lösung und ohne Dubletten', () => {
    const t = compileTemplate(addSame);
    for (let i = 0; i < 30; i++) {
      const task = instantiate(t, rng(`t${i}`))!;
      const traps = trapAnswers(t, task);
      expect(traps.map((x) => x.text)).not.toContain(task.answer);
      expect(new Set(traps.map((x) => x.text)).size).toBe(traps.length);
      for (const trap of traps) expect(['nenner-addiert', 'nur-zaehler']).toContain(trap.rule);
    }
  });

  it('melden fehlerhafte Fehlerregeln', () => {
    expect(templateProblem({ ...addSame, errors: 'nenner-addiert (a+b)' }, rng())).toMatch(/ohne „=“/);
    expect(templateProblem({ ...addSame, errors: 'x = q + 1' }, rng())).toMatch(/unbekannte Variable „q“/);
  });

  it('Auswahlfragen aus Vorlagen tragen die Regeln ihrer Falschantworten, auch über die Option lern', () => {
    const choices = deriveItems([addSame], 'choice', rng());
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) {
      expect(c.traps).toHaveLength(c.wrong.length);
      expect(c.traps!.filter((t) => t !== '-').length).toBeGreaterThanOrEqual(1);
    }
    const back = decodeLearnOption(encodeLearnOption({ name: 'B', kind: 'choice', items: choices }))!.items as ChoiceItem[];
    expect(back[0]!.traps).toEqual(choices[0]!.traps);
    const c = back[0]!;
    const trapped = c.wrong[c.traps!.findIndex((t) => t !== '-')]!;
    expect(trapOfAnswer(c, trapped)).toMatch(/nenner-addiert|nur-zaehler/);
    expect(trapOfAnswer(c, c.correct)).toBeUndefined();
  });

  it('der Server verwirft Regeln, die nicht zu den Falschantworten passen', () => {
    const bad = encodeLearnOption({ name: 'B', kind: 'choice', items: [{ kind: 'choice', id: 'n-2', question: 'F?', correct: 'R', wrong: ['A', 'B', 'C'], traps: ['x'] }] });
    expect((decodeLearnOption(bad)!.items[0] as ChoiceItem).traps).toBeUndefined();
  });

  it('zählt Fehler ohne Namen und mit Grenze', () => {
    expect(addTraps(null, [{ row: 'n-1', sure: false, trap: 'nenner-addiert' }, { row: 'n-2', sure: false, trap: 'nenner-addiert' }, { row: 'n-3', sure: true, trap: 'x' }])).toEqual({ 'nenner-addiert': 2 });
    expect(addTraps({ 'nenner-addiert': 2, '<script>': 5 }, [])).toEqual({ 'nenner-addiert': 2 });
  });
});
