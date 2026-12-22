import { describe, expect, it } from 'vitest';
import { answerToolError, answerToolResult, CHEM_FORMATS, checkTypedAnswer, compileTemplate, deriveItems, EQUATIONS, errorRuleLabel, equationText, instantiate, mathToPlain, nearbyAnswers, parseAnswerTool, Rng, SUBSTANCES, templateProblem, trapAnswers, type LearnItem, type TaskTemplateSource } from '../src';
import { CHEM_ERROR_RULES, chemNearby, chemTraps } from '../src/chem/formats';

/* Chemie in Aufgabenvorlagen (#2006): Variablen für Stoffe, Elemente und Gleichungen, Formate, Fehler und das Werkzeug `gleichung`. */

const rng = (seed: string) => Rng.fromSeed('chemie', seed);
const make = (source: TaskTemplateSource, seed = 'a') => {
  expect(templateProblem(source, rng(seed))).toBeNull();
  const compiled = compileTemplate(source);
  return { compiled, task: instantiate(compiled, rng(seed))! };
};

describe('Vorlagen', () => {
  it('Gleichung ausgleichen mit Werkzeug und typischen Fehlern', () => {
    const { compiled, task } = make({ prompt: 'Gleiche aus: {g:chemie:luecke}', variables: 'g: gleichung(wasser)', solution: 'g', format: 'chemie:gleichung', tool: 'gleichung(g)' });
    expect(EQUATIONS.find((e) => equationText(e) === task.answer)!.topics.includes('wasser') || task.answer.includes('H₂O')).toBe(true);
    expect(answerToolResult(parseAnswerTool(task.tool!)!)).toBe(task.answer);
    const one = make({ prompt: '{g:chemie:luecke}', variables: 'g: gleichung(magnesiumoxid)', solution: 'g', format: 'chemie:gleichung' });
    expect(one.task).toMatchObject({ prompt: '□ Mg + □ O₂ → □ MgO', answer: '2 Mg + O₂ → 2 MgO', strict: true });
    const traps = trapAnswers(one.compiled, one.task);
    expect(traps).toEqual(expect.arrayContaining([{ text: 'Mg + O₂ → MgO₂', rule: 'index-statt-koeffizient' }, { text: '4 Mg + 2 O₂ → 4 MgO', rule: 'koeffizienten-nicht-gekuerzt' }, { text: 'Mg + O₂ → MgO', rule: 'koeffizient-vergessen' }]));
    for (const t of trapAnswers(compiled, task)) expect(checkTypedAnswer(t.text, task.answer), t.text).toBe(false);
  });

  it('Formel, Name und Rechnungen mit der molaren Masse', () => {
    expect(make({ prompt: 'Formel von {s:chemie:stoff}?', variables: 's: stoff(MgCl2)', solution: 's', format: 'chemie:formel' }).task).toMatchObject({ prompt: 'Formel von Magnesiumchlorid?', answer: 'MgCl₂' });
    const tex = make({ prompt: 'Wie heißt \\({s:chemie:formel}\\)?', variables: 's: stoff(H2O)', solution: 's', format: 'chemie:stoff' }).task;
    expect(mathToPlain(tex.prompt)).toMatch(/H₂O|H_?2O/);
    expect(make({ prompt: '{s:chemie:formel}', variables: 's: stoff(CO2)', solution: 'molmasse(s)', format: 'groesse:g/mol~1%' }).task.answer).toBe('44 g/mol');
    const n = make({ prompt: '{m} g', variables: 's: stoff(H2O)\nn: 2\nm = n * molmasse(s)', solution: 'n', format: 'groesse:mol', errors: 'n-mal-statt-geteilt = m * molmasse(s)' });
    expect(n.task).toMatchObject({ prompt: '36 g', answer: '2 mol' });
    expect(trapAnswers(n.compiled, n.task)[0]).toEqual({ text: '648 mol', rule: 'n-mal-statt-geteilt' });
  });

  it('Elemente: Bereiche, Familien, Funktionen und Bilder mit Variablen und Wörtern', () => {
    const v = (variables: string, solution: string, figure?: string) => make({ prompt: '?', variables, solution, ...(figure ? { figure } : {}) }).task;
    expect(v('z: element(Cl)', 'aussenelektronen(z)', 'schalenmodell(z)')).toMatchObject({ answer: '7', figure: 'figur:schalenmodell(17)' });
    expect(v('z: element(Mg)', 'hauptgruppe(z)').answer).toBe('2');
    expect(v('z: element(Mg)', 'periode(z)').answer).toBe('3');
    expect(v('z: element(Na)', 'neutronen(z)').answer).toBe('12');
    expect(v('s: stoff(H2SO4)', 'atome(s)').answer).toBe('7');
    expect(v('s: stoff(H2SO4)', 'atomzahl(s; 8)').answer).toBe('4');
    expect(v('g: gleichung(magnesiumoxid)', 'koeffizient(g; 1)').answer).toBe('2');
    expect(v('a: 1', 'a', 'energiediagramm(exo)').figure).toBe('figur:energiediagramm(1)');
    expect(['9', '17', '35', '53']).toContain(v('z: element(halogene)', 'z').answer);
  });

  it('Fehler nennt die Meldung', () => {
    const problem = (variables: string, solution = 'x') => templateProblem({ prompt: '?', variables, solution }, rng('f'));
    expect(problem('x: stoff(Xy)')).toMatch(/steht nicht in der Stofftabelle/);
    expect(problem('x: element(Qq)')).toMatch(/gibt es nicht/);
    expect(problem('x: gleichung(foo)')).toMatch(/leicht, mittel, schwer/);
    expect(problem('x: stoff()')).toMatch(/Auswahl fehlt|x/);
  });

  it('Formate: drei Falschantworten, nie die Lösung, keine Dubletten', () => {
    for (const format of CHEM_FORMATS)
      for (const v of [1, 5, 12, 20]) {
        const correct = nearbyAnswers({ n: v, d: 1 }, format, rng(format), 3);
        expect(correct, `${format} ${v}`).toHaveLength(3);
        expect(new Set(correct).size).toBe(3);
        expect(correct).toEqual(chemNearby(v, format, rng(format), 3));
      }
  });

  it('typische Fehler: verschieden, nie richtig, mit Namen im Katalog', () => {
    for (const e of EQUATIONS) {
      const traps = chemTraps(e.nr, 'chemie:gleichung');
      expect(traps.length, e.key).toBeGreaterThanOrEqual(3);
      for (const t of traps) {
        expect(checkTypedAnswer(t.text, equationText(e)), t.text).toBe(false);
        expect(CHEM_ERROR_RULES[t.rule], t.rule).toBeDefined();
      }
    }
    for (const s of SUBSTANCES) for (const t of chemTraps(s.nr, 'chemie:formel')) expect(CHEM_ERROR_RULES[t.rule], `${s.name} ${t.text}`).toBeDefined();
    expect(errorRuleLabel('index-statt-koeffizient')).toBe('Indizes statt Koeffizienten verändert');
  });
});

describe('Lernschicht und Werkzeug', () => {
  const task = (over: Partial<TaskTemplateSource>): LearnItem => ({ kind: 'task', id: 't', deck: 'Chemie', prompt: 'Gleiche aus: {g:chemie:luecke}', variables: 'g: gleichung(leicht)', solution: 'g', format: 'chemie:gleichung', tool: 'gleichung(g)', ...over }) as LearnItem;

  it('Auswahlfragen tragen Fehlerkennungen und die Formel-Prüfung', () => {
    const [item] = deriveItems([task({})], 'choice', rng('l'));
    expect(item).toMatchObject({ kind: 'choice', typing: 'formel', strict: true });
    expect(item!.kind === 'choice' && item!.wrong).toHaveLength(3);
    expect(item!.kind === 'choice' && item!.tool).toMatch(/^gleichung\(\d+\)$/);
    const [name] = deriveItems([task({ prompt: '{s:chemie:formel}', variables: 's: stoff(NaCl)', solution: 's', format: 'chemie:stoff', tool: '' })], 'choice', rng('l'));
    expect(name).toMatchObject({ correct: 'Natriumchlorid' });
    expect(name).not.toHaveProperty('typing');
  });

  it('Werkzeug gleichung: gültige und ungültige Aufrufe', () => {
    expect(answerToolError('gleichung(1)')).toBeNull();
    expect(answerToolResult(parseAnswerTool('gleichung(1)')!)).toBe('2 H₂ + O₂ → 2 H₂O');
    expect(answerToolError('gleichung(999)')).toMatch(/gibt es nicht/);
    expect(answerToolError('gleichung()')).toMatch(/genau 1/);
  });
});
