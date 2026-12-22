import { describe, expect, it } from 'vitest';
import { atomBalance, atomCount, balance, checkChemAnswer, checkExactText, checkFormulaAnswer, checkReactionAnswer, checkTypedAnswer, EQUATIONS, equationText, formulaHtml, formulaSpeech, formulaTex, formulaText, isBalanced, molarMass, parseChemFormula, parseReaction, ratToNumber, suggestsFormula, SUBSTANCES, tryChemFormula } from '../src';

/* Formeln, Reaktionsgleichungen und getippte Antworten der Chemie (#2006). */

const M = (f: string): number => ratToNumber(molarMass(f));

describe('Summenformeln', () => {
  it('zählt Atome auch mit Klammern, Kristallwasser und Ladung', () => {
    expect(parseChemFormula('H2O').atoms).toEqual({ H: 2, O: 1 });
    expect(parseChemFormula('Ca(OH)2').atoms).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseChemFormula('Al2(SO4)3').atoms).toEqual({ Al: 2, S: 3, O: 12 });
    expect(parseChemFormula('CuSO4·5H2O').atoms).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(parseChemFormula('CuSO4*5 H2O').key).toBe(parseChemFormula('CuSO₄·5H₂O').key);
    expect(atomCount('H2SO4')).toBe(7);
  });

  it('liest Ladungen in allen üblichen Schreibweisen', () => {
    for (const [s, q] of [['Na+', 1], ['Ca2+', 2], ['Ca²⁺', 2], ['Ca^2+', 2], ['NH4+', 1], ['SO42-', -2], ['SO₄²⁻', -2], ['Cl-', -1], ['Cl⁻', -1], ['Al3+', 3]] as const) expect(parseChemFormula(s).charge, s).toBe(q);
    expect(parseChemFormula('NH4+').atoms).toEqual({ N: 1, H: 4 });
    expect(parseChemFormula('SO42-').atoms).toEqual({ S: 1, O: 4 });
  });

  it('weist Unsinn zurück', () => {
    for (const s of ['', 'h2o', 'Xx', 'H2O)', '(H2O', 'H1', 'H02', 'Wasser', '2H2O', 'H-O']) expect(tryChemFormula(s), s).toBeNull();
  });

  it('molare Masse aus den Schulwerten', () => {
    for (const [f, m] of [['H2O', 18], ['CO2', 44], ['NaCl', 58.5], ['CaCO3', 100.1], ['C6H12O6', 180], ['H2SO4', 98.1], ['CuSO4·5H2O', 249.6]] as const) expect(M(f), f).toBeCloseTo(m, 6);
  });

  it('schreibt Unicode, HTML, LaTeX und Sprechtext', () => {
    expect(formulaText('Ca(OH)2')).toBe('Ca(OH)₂');
    expect(formulaText('SO42-')).toBe('SO₄²⁻');
    expect(formulaHtml('SO42-')).toBe('SO<sub>4</sub><sup>2−</sup>');
    expect(formulaTex('H2O')).toBe('\\mathrm{H_{2}O}');
    expect(formulaSpeech('H2O')).toBe('H 2 O');
    expect(formulaSpeech('Na+')).toMatch(/einfach positiv geladen$/);
  });

  it('jede Formel der Stofftabelle geht den Rundweg, Salze und Moleküle sind neutral', () => {
    expect(new Set(SUBSTANCES.map((s) => s.formula.key)).size).toBe(SUBSTANCES.length);
    expect(new Set(SUBSTANCES.map((s) => s.name)).size).toBe(SUBSTANCES.length);
    for (const s of SUBSTANCES) {
      for (const text of [formulaText(s.formula), formulaHtml(s.formula), `\\(${formulaTex(s.formula)}\\)`]) expect(parseChemFormula(text).key, text).toBe(s.formula.key);
      expect(s.formula.charge !== 0, s.name).toBe(s.groups.includes('ion'));
    }
  });

  it('Salze: Die Ladungen der Ionen heben sich auf', () => {
    const cation: Record<string, number> = { Li: 1, Na: 1, K: 1, Ag: 1, Mg: 2, Ca: 2, Ba: 2, Zn: 2, Al: 3 };
    const anion: Record<string, number> = { F: -1, Cl: -1, Br: -1, I: -1, O: -2, S: -2 };
    let checked = 0;
    for (const s of SUBSTANCES.filter((x) => x.groups.includes('salz'))) {
      const symbols = Object.keys(s.formula.atoms);
      if (symbols.length !== 2 || !(symbols[0]! in cation) || !(symbols[1]! in anion)) continue;
      checked++;
      expect(symbols.reduce((q, a) => q + s.formula.atoms[a]! * (cation[a] ?? anion[a]!), 0), s.name).toBe(0);
    }
    expect(checked).toBeGreaterThan(10);
  });
});

describe('Reaktionsgleichungen', () => {
  const solve = (s: string) => balance(parseReaction(s));

  it('gleicht exakt mit den kleinsten ganzen Zahlen aus', () => {
    expect(solve('H2 + O2 → H2O')).toEqual([2, 1, 2]);
    expect(solve('Fe + O2 -> Fe2O3')).toEqual([4, 3, 2]);
    expect(solve('C2H6 + O2 → CO2 + H2O')).toEqual([2, 7, 4, 6]);
    expect(solve('Al + Cu^2+ → Al^3+ + Cu')).toEqual([2, 3, 2, 3]);
    expect(solve('Cl- → Cl2 + e-')).toEqual([2, 1, 2]);
    expect(solve('CO2 + H2O → C6H12O6 + O2')).toEqual([6, 6, 1, 6]);
  });

  it('meldet Gleichungen, die nicht aufgehen oder mehrdeutig sind', () => {
    expect(() => solve('H2 → O2')).toThrow(/nicht ausgleichen/);
    expect(() => solve('H2 + O2 → H2O + H2O2')).toThrow(/nicht eindeutig/);
  });

  it('alle mitgelieferten Gleichungen sind ausgeglichen und lassen sich lesen und prüfen', () => {
    expect(new Set(EQUATIONS.map((e) => e.key)).size).toBe(EQUATIONS.length);
    for (const e of EQUATIONS) {
      expect(isBalanced(e.reaction, e.coefficients), e.key).toBe(true);
      expect(Math.max(...e.coefficients), e.key).toBeLessThanOrEqual(20);
      expect(parseReaction(equationText(e)).coefficients, e.key).toEqual([...e.coefficients]);
      expect(checkTypedAnswer(equationText(e), equationText(e)), e.key).toBe(true);
      expect(e.words, e.key).toContain('→');
    }
  });

  it('Bilanz je Atomsorte, bei Ionen auch die Ladung', () => {
    expect(atomBalance(parseReaction('H2 + O2 → H2O'), [1, 1, 1])).toEqual([{ name: 'H', left: 2, right: 2 }, { name: 'O', left: 2, right: 1 }]);
    expect(atomBalance(parseReaction('Al + Cu^2+ → Al^3+ + Cu'), [1, 1, 1, 1]).at(-1)).toEqual({ name: 'Ladung', left: 2, right: 3 });
  });
});

describe('Getippte Formeln (`tippen::formel`)', () => {
  it('Indizes und Leerzeichen frei, Groß- und Kleinschreibung nicht', () => {
    for (const [input, correct, ok] of [['H2O', 'H₂O', true], [' H 2 O ', 'H₂O', true], ['H₂O', 'H2O', true], ['H_2O', 'H₂O', true], ['h2o', 'H₂O', false], ['Co', 'CO', false], ['CO', 'Co', false], ['CO', 'CO', true], ['Ca2+', 'Ca²⁺', true], ['HO2', 'H₂O', false], ['Ca(OH)2', 'Ca(OH)₂', true], ['CaOH2', 'Ca(OH)₂', false]] as const) {
      expect(checkFormulaAnswer(input, correct), `${input} / ${correct}`).toBe(ok);
      expect(checkExactText(input, correct, 'formel'), `${input} / ${correct}`).toBe(ok);
      expect(checkTypedAnswer(input, correct, false, undefined, 'formel'), `${input} / ${correct}`).toBe(ok);
    }
  });

  it('mehrere Lösungen und Lösungen, die keine Formel sind', () => {
    expect(checkExactText('CuO', 'CuO / Cu₂O', 'formel')).toBe(true);
    expect(checkExactText('Cu2O', 'CuO / Cu₂O', 'formel')).toBe(true);
    expect(checkExactText('Wasser', 'Wasser', 'formel')).toBe(true);
    expect(checkExactText('wasser', 'Wasser', 'formel')).toBe(false);
    expect(checkChemAnswer('Wasser', 'Wasser')).toBeNull();
  });

  it('Gleichungen: Reihenfolge je Seite frei, Koeffizienten genau, nur Zahlen gehen auch', () => {
    const correct = '2 H₂ + O₂ → 2 H₂O';
    for (const ok of ['2 H2 + O2 → 2 H2O', '2H2+O2->2H2O', 'O2 + 2 H2 → 2 H2O', '2; 1; 2', '2 1 2']) expect(checkReactionAnswer(ok, correct), ok).toBe(true);
    for (const bad of ['H2 + O2 → H2O', '4 H2 + 2 O2 → 4 H2O', '2 H2O → 2 H2 + O2', 'H2 + O2 → H2O2', '1; 1; 1', '?', '']) expect(checkReactionAnswer(bad, correct), bad).toBe(false);
  });

  it('ohne Schlagwort erkennt die Prüfung Formeln an Tiefzahlen und Pfeil; Mathe bleibt unberührt', () => {
    expect(checkTypedAnswer('h2o', 'H₂O')).toBe(false);
    expect(checkTypedAnswer('H2O', 'H₂O')).toBe(true);
    expect(checkTypedAnswer('2x+1', '2x + 1')).toBe(true);
    expect(checkTypedAnswer('wasser', 'Wasser')).toBe(true);
    expect(suggestsFormula('H₂O')).toBe(false);
    expect(suggestsFormula('2 H₂ + O₂ → 2 H₂O')).toBe(false);
    expect(suggestsFormula('2x + 1')).toBe(true);
  });
});
