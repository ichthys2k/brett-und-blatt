/*
 * Anbindung der Chemie an Aufgabenvorlagen (#2006): Eine Variable steht für einen Stoff, ein Element oder eine Reaktionsgleichung (ihr Wert
 * ist die feste Nummer bzw. Ordnungszahl), die Formate `chemie:…` schreiben sie als Text, Funktionen wie `molmasse(s)` rechnen damit.
 * Aufrufsyntax für Paket-Autoren: `docs/spiele/werkzeuge-chemie.md`.
 */
import { MathError, rat, setChemText, type Rational } from '../math/rational';
import type { Rng } from '../random';
import { reactionText, type Reaction } from './balance';
import { atomicMass, elementByName, elementOf, ELEMENTS, needElement } from './elements';
import { EQUATION_LEVELS, EQUATION_TOPICS, equationGapText, equationOf, EQUATIONS, equationText, needEquation, type ChemEquation } from './equations';
import type { ChemFormat } from './formatNames';
import { atomCount, formulaTex, formulaText, molarMass, parseChemFormula, tryChemFormula } from './formula';
import { needSubstance, SUBSTANCE_GROUPS, SUBSTANCES, substanceOf, type Substance } from './substances';

export { CHEM_FORMATS, isChemFormat, type ChemFormat } from './formatNames';

/** Formate, deren getippte Antwort die Regel `tippen::formel` prüft. */
export const isFormulaFormat = (format: string | undefined): boolean => format === 'chemie:formel' || format === 'chemie:symbol' || format === 'chemie:gleichung';

/** Text zu einer Nummer; wirft `MathError`, wenn es sie nicht gibt. */
export function chemText(value: number, format: ChemFormat): string {
  switch (format) {
    case 'chemie:formel':
      return formulaText(needSubstance(value).formula);
    case 'chemie:stoff':
      return needSubstance(value).name;
    case 'chemie:symbol':
      return needElement(value).symbol;
    case 'chemie:element':
      return needElement(value).name;
    case 'chemie:gleichung':
      return equationText(needEquation(value));
    case 'chemie:luecke':
      return equationGapText(needEquation(value));
    case 'chemie:worte':
      return needEquation(value).words;
  }
}

// `formatRational` schreibt damit die Formate `chemie:…` (siehe `formatNames.ts`).
setChemText(chemText);

/** Der Text in einer Formel `\(…\)`: Formeln aufrecht, alles andere als `\text{…}`. */
export const chemTex = (value: number, format: ChemFormat): string => (format === 'chemie:formel' ? formulaTex(needSubstance(value).formula) : `\\text{${chemText(value, format)}}`);

// ---------------------------------------------------------------- Variablen

const SPEC = /^(stoff|element|gleichung)\s*\(([\s\S]*)\)$/i;
const fold = (s: string): string => s.trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');

function substancesFor(word: string): number[] {
  if ((SUBSTANCE_GROUPS as readonly string[]).includes(fold(word))) return SUBSTANCES.filter((s) => (s.groups as readonly string[]).includes(fold(word))).map((s) => s.nr);
  const s = substanceOf(word);
  if (!s) throw new MathError(`Stoff „${word}“ steht nicht in der Stofftabelle (Gruppen: ${SUBSTANCE_GROUPS.join(', ')})`);
  return [s.nr];
}
function elementsFor(word: string): number[] {
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(word);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    if (from < 1 || to > ELEMENTS.length || from > to) throw new MathError(`Elemente „${word}“: Bereich von 1 bis ${ELEMENTS.length} erwartet`);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }
  if (fold(word) === 'hauptgruppen') return ELEMENTS.filter((e) => e.mainGroup !== null && e.period <= 6 && !e.radioactive).map((e) => e.z);
  const family = ELEMENTS.filter((e) => fold(e.family) === fold(word) && e.period <= 6 && !e.radioactive);
  if (family.length && fold(word) !== 'wasserstoff') return family.map((e) => e.z);
  const e = elementOf(word) ?? elementByName(word);
  if (!e) throw new MathError(`Element „${word}“ gibt es nicht (Symbol, Name, Bereich 1-20, hauptgruppen oder eine Familie wie halogene)`);
  return [e.z];
}
function equationsFor(word: string): number[] {
  const w = fold(word);
  if ((EQUATION_LEVELS as readonly string[]).includes(w)) return EQUATIONS.filter((e) => e.level === w).map((e) => e.nr);
  if ((EQUATION_TOPICS as readonly string[]).includes(w)) return EQUATIONS.filter((e) => (e.topics as readonly string[]).includes(w)).map((e) => e.nr);
  const e = equationOf(w);
  if (!e) throw new MathError(`Gleichung „${word}“ gibt es nicht (${[...EQUATION_LEVELS, ...EQUATION_TOPICS].join(', ')} oder eine Kennung)`);
  return [e.nr];
}

/** Werte einer Variablen `stoff(H2O|CO2)`, `element(1-20)`, `gleichung(leicht)`; null, wenn der Text keine solche Angabe ist. */
export function chemVariable(body: string): number[] | null {
  const m = SPEC.exec(body.trim());
  if (!m) return null;
  const words = m[2]!.split('|').map((w) => w.trim()).filter(Boolean);
  const kind = m[1]!.toLowerCase();
  if (!words.length) throw new MathError(`${kind}(…): Auswahl fehlt, z. B. ${kind === 'stoff' ? 'stoff(H2O|CO2)' : kind === 'element' ? 'element(1-20)' : 'gleichung(leicht)'}`);
  return [...new Set(words.flatMap(kind === 'stoff' ? substancesFor : kind === 'element' ? elementsFor : equationsFor))];
}

// ---------------------------------------------------------------- Funktionen in Ausdrücken

const nr = (x: Rational | undefined): number => {
  if (!x || x.d !== 1) throw new MathError('Chemie-Funktion: erwartet eine Variable für Stoff, Element oder Gleichung');
  return x.n;
};
const main = (z: number, what: string, value: number | null): Rational => {
  if (value === null) throw new MathError(`${needElement(z).name}: ${what} nur bei Hauptgruppenelementen`);
  return rat(value);
};

/** Funktionen für den Ausdrucksleser (`math/expr.ts`), gleiche Gestalt wie dort. */
export const CHEM_FUNCTIONS: Readonly<Record<string, { min: number; max: number; run: (args: Rational[]) => Rational }>> = {
  /** Molare Masse eines Stoffs in g/mol. */
  molmasse: { min: 1, max: 1, run: ([s]) => molarMass(needSubstance(nr(s)).formula) },
  /** Zahl aller Atome einer Formeleinheit. */
  atome: { min: 1, max: 1, run: ([s]) => rat(atomCount(needSubstance(nr(s)).formula)) },
  /** Zahl der Atome eines Elements in einem Stoff: `atomzahl(s; 8)` zählt Sauerstoff. */
  atomzahl: { min: 2, max: 2, run: ([s, z]) => rat(needSubstance(nr(s)).formula.atoms[needElement(nr(z)).symbol] ?? 0) },
  /** Ladung eines Ions. */
  ladung: { min: 1, max: 1, run: ([s]) => rat(needSubstance(nr(s)).formula.charge) },
  atommasse: { min: 1, max: 1, run: ([z]) => atomicMass(needElement(nr(z))) },
  /** Neutronen des häufigen Isotops, dessen Massenzahl die gerundete Atommasse ist. Bei Cl, Cu und Br steht die Massenzahl besser in der Aufgabe. */
  neutronen: { min: 1, max: 1, run: ([z]) => rat(Math.round(needElement(nr(z)).mass) - nr(z)) },
  periode: { min: 1, max: 1, run: ([z]) => rat(needElement(nr(z)).period) },
  hauptgruppe: { min: 1, max: 1, run: ([z]) => main(nr(z), 'Hauptgruppe', needElement(nr(z)).mainGroup) },
  aussenelektronen: { min: 1, max: 1, run: ([z]) => main(nr(z), 'Außenelektronen', needElement(nr(z)).valence) },
  /** Elektronegativität nach Pauling. */
  en: {
    min: 1,
    max: 1,
    run: ([z]) => {
      const e = needElement(nr(z));
      if (e.en === undefined) throw new MathError(`${e.name}: keine Elektronegativität bekannt`);
      return rat(Math.round(e.en * 100), 100);
    },
  },
  /** Koeffizient des i-ten Stoffs (von links gezählt) der ausgeglichenen Gleichung. */
  koeffizient: {
    min: 2,
    max: 2,
    run: ([g, i]) => {
      const c = needEquation(nr(g)).coefficients[nr(i) - 1];
      if (c === undefined) throw new MathError('koeffizient(g; i): So viele Stoffe hat die Gleichung nicht');
      return rat(c);
    },
  },
};

// ---------------------------------------------------------------- Falschantworten

export interface ChemTrap {
  text: string;
  rule: string;
}

/** Formel mit anderen Indizes: MgCl₂ → MgCl, Mg₂Cl (nur einfache Formeln aus zwei Bausteinen ohne Ladung). */
function indexTraps(s: Substance): ChemTrap[] {
  const f = s.formula;
  const parts = f.blocks[0]?.parts;
  if (f.charge || f.blocks.length !== 1 || !parts || parts.length !== 2) return [];
  const [a, b] = parts.map((p) => ({ n: p.n, text: formulaText({ ...f, blocks: [{ times: 1, parts: [{ ...p, n: 1 }] }] }), group: 'group' in p })) as [{ n: number; text: string; group: boolean }, { n: number; text: string; group: boolean }];
  const build = (na: number, nb: number): string => {
    const part = (p: { text: string; group: boolean }, n: number) => (p.group && n === 1 ? p.text.replace(/^\((.*)\)$/, '$1') : p.text) + (n > 1 ? n : '');
    return formulaText(part(a, na) + part(b, nb));
  };
  const out: ChemTrap[] = [];
  if (a.n !== 1 || b.n !== 1) out.push({ text: build(1, 1), rule: 'index-vergessen' });
  if (a.n !== b.n) out.push({ text: build(b.n, a.n), rule: 'indizes-vertauscht' });
  else out.push({ text: build(1, 2), rule: 'index-falsch' }, { text: build(2, 1), rule: 'index-falsch' });
  return out;
}

/** Gleichung, bei der statt der Koeffizienten die Indizes verändert sind („H₂ + O₂ → H₂O₂“); nur bei einem Produkt oder einem Edukt. */
function changedIndices(e: ChemEquation): string | null {
  const { left, right } = e.reaction;
  const single = right.length === 1 ? right[0]! : null;
  if (!single || single.formula.charge || [...left, single].some((s) => s.formula.blocks.length !== 1 || s.formula.blocks[0]!.parts.some((p) => 'group' in p))) return null;
  const totals: Record<string, number> = {};
  for (const s of left) for (const [symbol, n] of Object.entries(s.formula.atoms)) totals[symbol] = (totals[symbol] ?? 0) + n;
  const parts = single.formula.blocks[0]!.parts.map((p) => ('symbol' in p ? { symbol: p.symbol, n: totals[p.symbol] ?? 0 } : p));
  if (parts.some((p) => p.n < 1)) return null;
  const wrong = parseChemFormula(parts.map((p) => ('symbol' in p ? p.symbol + (p.n > 1 ? p.n : '') : '')).join(''));
  if (wrong.key === single.key) return null;
  const reaction: Reaction = { left, right: [{ key: wrong.key, formula: wrong }] };
  return reactionText(reaction, [...left, single].map(() => 1));
}

/** Typische Fehler beim Ausgleichen, immer verschieden von der Lösung. */
export function equationTraps(e: ChemEquation): ChemTrap[] {
  const { reaction, coefficients: c } = e;
  const correct = equationText(e);
  const seen = new Set([correct]);
  const out: ChemTrap[] = [];
  const push = (text: string | null, rule: string) => {
    if (!text || seen.has(text)) return;
    seen.add(text);
    out.push({ text, rule });
  };
  push(changedIndices(e), 'index-statt-koeffizient');
  push(reactionText(reaction, c.map(() => 1)), 'koeffizient-vergessen');
  push(reactionText(reaction, c.map((n) => n * 2)), 'koeffizienten-nicht-gekuerzt');
  const k = reaction.left.length;
  push(reactionText(reaction, c.map((n, i) => (i < k ? n : 1))), 'nur-eine-seite');
  push(reactionText(reaction, c.map((n, i) => (i < k ? 1 : n))), 'nur-eine-seite');
  if (k === 2) push(reactionText(reaction, [c[1]!, c[0]!, ...c.slice(2)]), 'koeffizienten-vertauscht');
  for (let i = 0; i < c.length; i++) push(reactionText(reaction, c.map((n, j) => (j === i ? n + 1 : n))), 'koeffizient-daneben');
  return out;
}

/** Falschantworten mit Fehlerkennung, die ohne Fehlerregeln der Vorlage entstehen. */
export function chemTraps(value: number, format: ChemFormat): ChemTrap[] {
  if (format === 'chemie:gleichung') return equationTraps(needEquation(value));
  if (format === 'chemie:formel') return indexTraps(needSubstance(value)).filter((t) => tryChemFormula(t.text) !== null && t.text !== chemText(value, format));
  return [];
}

/** Zum Auffüllen: ähnliche Stoffe, Elemente (gleiche Gruppe oder Periode, ähnlicher Anfang) oder Gleichungen. */
export function chemNearby(value: number, format: ChemFormat, rng: Rng, count: number): string[] {
  const correct = chemText(value, format);
  let pool: number[];
  if (format === 'chemie:formel' || format === 'chemie:stoff') {
    const s = needSubstance(value);
    const score = (o: Substance) =>
      o.groups.filter((g) => s.groups.includes(g)).length + Object.keys(o.formula.atoms).filter((a) => a in s.formula.atoms).length * 2 - (Math.sign(o.formula.charge) === Math.sign(s.formula.charge) ? 0 : 5);
    pool = SUBSTANCES.filter((o) => o !== s).sort((a, b) => score(b) - score(a)).slice(0, 7).map((o) => o.nr);
  } else if (format === 'chemie:symbol' || format === 'chemie:element') {
    const e = needElement(value);
    const score = (o: (typeof ELEMENTS)[number]) => (o.symbol[0] === e.symbol[0] ? 3 : 0) + (o.name[0] === e.name[0] ? 1 : 0) + (o.group === e.group ? 2 : 0) + (Math.abs(o.z - e.z) === 1 ? 2 : 0) - (o.z > 56 && ![74, 78, 79, 80, 82].includes(o.z) ? 9 : 0);
    pool = ELEMENTS.filter((o) => o !== e).sort((a, b) => score(b) - score(a)).slice(0, 7).map((o) => o.z);
  } else {
    if (format === 'chemie:gleichung') return equationTraps(needEquation(value)).slice(0, count).map((t) => t.text);
    pool = EQUATIONS.filter((e) => e.nr !== value && e.topics.some((t) => needEquation(value).topics.includes(t))).map((e) => e.nr);
    if (pool.length < count) pool = EQUATIONS.filter((e) => e.nr !== value).map((e) => e.nr);
  }
  return [...new Set(rng.shuffle(pool).map((n) => chemText(n, format)))].filter((t) => t !== correct).slice(0, count);
}

/** Fehlerkennungen der Chemie für den Katalog `ERROR_RULES`. */
export const CHEM_ERROR_RULES: Readonly<Record<string, { label: string; topics: readonly string[] }>> = {
  'index-statt-koeffizient': { label: 'Indizes statt Koeffizienten verändert', topics: ['Chemie'] },
  'koeffizient-vergessen': { label: 'Koeffizienten vergessen: Atome links und rechts nicht gleich', topics: ['Chemie'] },
  'koeffizienten-nicht-gekuerzt': { label: 'Koeffizienten nicht gekürzt', topics: ['Chemie'] },
  'nur-eine-seite': { label: 'Nur eine Seite der Gleichung ausgeglichen', topics: ['Chemie'] },
  'koeffizienten-vertauscht': { label: 'Koeffizienten vertauscht', topics: ['Chemie'] },
  'koeffizient-daneben': { label: 'Bei einem Koeffizienten verzählt', topics: ['Chemie'] },
  'index-vergessen': { label: 'Index vergessen', topics: ['Chemie'] },
  'indizes-vertauscht': { label: 'Indizes vertauscht', topics: ['Chemie'] },
  'index-falsch': { label: 'Falscher Index', topics: ['Chemie'] },
  'molmasse-index-vergessen': { label: 'Bei der molaren Masse den Index nicht beachtet', topics: ['Chemie'] },
  'n-kehrwert': { label: 'Masse und molare Masse vertauscht (n = M/m)', topics: ['Chemie'] },
  'n-mal-statt-geteilt': { label: 'Multipliziert statt dividiert (n = m · M)', topics: ['Chemie'] },
  'm-geteilt-statt-mal': { label: 'Dividiert statt multipliziert (m = n/M)', topics: ['Chemie'] },
  'ml-nicht-umgerechnet': { label: 'Milliliter nicht in Liter umgerechnet', topics: ['Chemie'] },
  'c-kehrwert': { label: 'Volumen durch Stoffmenge geteilt (c = V/n)', topics: ['Chemie'] },
  'ordnungszahl-massenzahl': { label: 'Ordnungszahl und Massenzahl verwechselt', topics: ['Chemie'] },
  'gruppe-periode-vertauscht': { label: 'Gruppe und Periode verwechselt', topics: ['Chemie'] },
  'ladung-vorzeichen': { label: 'Vorzeichen der Ladung vertauscht', topics: ['Chemie'] },
};
