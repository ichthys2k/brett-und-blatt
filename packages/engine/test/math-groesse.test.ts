import { describe, expect, it } from 'vitest';
import {
  checkTypedAnswer,
  compileTemplate,
  deriveItems,
  ERROR_RULES,
  instantiate,
  instantiateMany,
  nearbyAnswers,
  rat,
  Rng,
  speechParts,
  templateExample,
  templateProblem,
  trapAnswers,
  type ChoiceItem,
  type TaskItem,
} from '../src';

/* Format groesse: Zahl + Einheit (#1857). */

const rng = (seed = 's') => Rng.fromSeed(seed, 'groesse');

const speed = {
  prompt: 'Ein Rad legt {s} m in {t} s zurück. Wie schnell ist es?',
  variables: 't: 2..10\nv: 2..20\ns = v * t',
  solution: 'v',
  format: 'groesse:m/s',
  errors: 'einheit-faktor-3-6-vertauscht = v / 3,6\nzehnerpotenz-verschoben = v * 10\neinheit-fehlt = v',
};

describe('Format groesse (#1857)', () => {
  it('erzeugt Aufgaben mit Einheit in der Lösung', () => {
    const t = compileTemplate(speed);
    expect(t.format).toBe('groesse');
    for (let i = 0; i < 20; i++) {
      const task = instantiate(t, rng(`a${i}`))!;
      expect(task.answer).toBe(`${task.value.n} m/s`);
      expect(task.unit).toBe('m/s');
      expect(task.strict).toBe(false);
    }
  });

  it('Lösung 12 m/s: 43,2 km/h zählt, ohne Einheit und andere Dimension nicht', () => {
    expect(checkTypedAnswer('12 m/s', '12 m/s')).toBe(true);
    expect(checkTypedAnswer('43,2 km/h', '12 m/s')).toBe(true);
    expect(checkTypedAnswer('12', '12 m/s')).toBe(false);
    expect(checkTypedAnswer('12 m', '12 m/s')).toBe(false);
    expect(checkTypedAnswer('12 N', '12 m/s')).toBe(false);
    expect(checkTypedAnswer('43,2 m/s', '12 m/s')).toBe(false);
  });

  it('mit „!“ nur genau die verlangte Einheit', () => {
    const t = compileTemplate({ ...speed, format: 'groesse:m/s!' });
    const task = instantiate(t, rng())!;
    expect(task.strict).toBe(true);
    expect(checkTypedAnswer(task.answer, task.answer, true)).toBe(true);
    expect(checkTypedAnswer('43,2 km/h', '12 m/s', true)).toBe(false);
  });

  it('Toleranz ~2% gilt für getippte Antworten', () => {
    const t = compileTemplate({ ...speed, format: 'groesse:m/s~2%' });
    const task = instantiate(t, rng())!;
    expect(task.tolerance).toBe('2%');
    expect(checkTypedAnswer('12,2 m/s', '12 m/s', false, task.tolerance)).toBe(true);
    expect(checkTypedAnswer('12,5 m/s', '12 m/s', false, task.tolerance)).toBe(false);
    expect(compileTemplate({ ...speed, format: 'groesse:m/s~0,5!' }).tolerance).toBe('0,5');
    expect(templateProblem({ ...speed, format: 'groesse:m/s~x' }, rng())).toMatch(/Toleranz/);
  });

  it('meldet Fehler im Format', () => {
    expect(templateProblem({ ...speed, format: 'groesse' }, rng())).toMatch(/Einheit/);
    expect(templateProblem({ ...speed, format: 'groesse:' }, rng())).toMatch(/Einheit/);
    expect(templateProblem({ ...speed, format: 'groesse:xyz' }, rng())).toMatch(/xyz/);
    expect(() => compileTemplate({ ...speed, prompt: '{v:groesse}' })).toThrow(/Einheit/);
  });

  it('Platzhalter {v:groesse:m/s} setzt Zahl und Einheit ein', () => {
    const t = compileTemplate({ prompt: 'Ein Auto fährt {v:groesse:m/s}. Wie viel in km/h?', variables: 'v: 10|20', solution: 'v * 3,6', format: 'groesse:km/h' });
    const task = instantiate(t, rng())!;
    expect(task.prompt).toMatch(/^Ein Auto fährt (10|20) m\/s\./);
    expect(task.answer).toMatch(/^(36|72) km\/h$/);
    expect(checkTypedAnswer(task.value.n === 36 ? '10 m/s' : '20 m/s', task.answer)).toBe(true);
    const parts = speechParts(t, task)!;
    expect(parts.map((p) => p.text).join('')).toBe(task.prompt);
  });

  it('Platzhalter in einer Formel trägt \\mathrm', () => {
    const t = compileTemplate({ prompt: 'Es gilt \\(v = {v:groesse:km/h}\\). Wie viel m/s?', variables: 'v: 36', solution: 'v / 3,6', format: 'groesse:m/s' });
    const task = instantiate(t, rng())!;
    expect(task.prompt).toContain('\\mathrm{km/h}');
    expect(task.answer).toBe('10 m/s');
  });

  it('Falschantworten tragen die Einheit; einheit-fehlt zeigt die Zahl allein', () => {
    const t = compileTemplate(speed);
    for (let i = 0; i < 20; i++) {
      const task = instantiate(t, rng(`b${i}`))!;
      const traps = trapAnswers(t, task);
      const texts = traps.map((x) => x.text);
      expect(texts).not.toContain(task.answer);
      expect(new Set(texts).size).toBe(texts.length);
      for (const trap of traps) {
        if (trap.rule === 'einheit-fehlt') expect(trap.text).toBe(String(task.value.n));
        else expect(trap.text).toMatch(/ m\/s$/);
        // keine Falschantwort darf als richtig durchgehen
        expect(checkTypedAnswer(trap.text, task.answer), trap.text).toBe(false);
      }
      expect(traps.map((x) => x.rule)).toContain('einheit-fehlt');
    }
  });

  it('Falschantworten in der Nähe tragen die Einheit', () => {
    const near = nearbyAnswers(rat(12), 'groesse', rng(), 3, undefined, undefined, 'm/s');
    expect(near).toHaveLength(3);
    for (const n of near) expect(n).toMatch(/^[−\d\u202f]+ m\/s$/);
    expect(near).not.toContain('12 m/s');
  });

  it('Auswahlfragen aus Vorlagen haben richtige Antwort und Ablenker mit Einheit', () => {
    const item: TaskItem = { kind: 'task', id: 'v-1', ...speed } as unknown as TaskItem;
    const choices = deriveItems([item], 'choice', rng()) as ChoiceItem[];
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) {
      expect(c.correct).toMatch(/ m\/s$/);
      for (const w of c.wrong) expect(w === String(parseInt(c.correct)) || / m\/s$/.test(w)).toBe(true);
    }
  });

  it('Normdarstellung und Gliederung', () => {
    const t = compileTemplate({ prompt: 'Licht fliegt {t} s lang. Strecke?', variables: 't: 1', solution: 't * 300000000', format: 'groesse:m' });
    expect(instantiate(t, rng())!.answer).toBe('3·10⁸ m');
    const g = compileTemplate({ prompt: 'x', variables: 't: 1', solution: 't * 12500', format: 'groesse:J' });
    expect(instantiate(g, rng())!.answer).toBe('12\u202f500 J');
    expect(checkTypedAnswer('12500 J', '12\u202f500 J')).toBe(true);
    expect(checkTypedAnswer('12,5 kJ', '12\u202f500 J')).toBe(true);
    expect(checkTypedAnswer('3,0·10^8 m', '3·10⁸ m')).toBe(true);
  });

  it('Beispiel für die Felder der Vorlage', () => {
    expect(templateExample(speed, rng())!.answer).toMatch(/ m\/s$/);
  });

  it('Katalog kennt die Einheitenfehler', () => {
    for (const id of ['einheit-faktor-3-6-vertauscht', 'zehnerpotenz-verschoben', 'flaeche-cm2-m2-verwechselt', 'einheit-fehlt']) expect(ERROR_RULES[id]!.topics).toEqual(['Physik']);
  });

  it('bestehende Formate bleiben unberührt', () => {
    const t = compileTemplate({ prompt: '{a} + {b}', variables: 'a: 1..5; b: 1..5', solution: 'a + b' });
    expect(instantiateMany(t, rng(), 3).every((x) => !x.unit && !x.tolerance)).toBe(true);
    expect(checkTypedAnswer('7', '7')).toBe(true);
    expect(checkTypedAnswer('5 m', '5 m')).toBe(true);
    expect(checkTypedAnswer('5m', '5 m')).toBe(true);
    expect(checkTypedAnswer('Berlin', 'berlin')).toBe(true);
  });
});
