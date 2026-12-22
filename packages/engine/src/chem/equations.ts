/*
 * Reaktionsgleichungen der Schule (#2006) mit fester Nummer, Kennung und Schwierigkeit. Hier stehen nur die Stoffe; die Koeffizienten rechnet
 * `balance` aus. Vorlagen wählen mit `g: gleichung(leicht)` oder `g: gleichung(wasser|magnesiumoxid)`, das Werkzeug heißt `gleichung(g)`.
 * Neue Gleichungen kommen ans Ende, Nummern werden nicht umgehängt.
 */
import { MathError } from '../math/rational';
import { balance, parseReaction, reactionGapText, reactionText, type Reaction } from './balance';

export const EQUATION_LEVELS = ['leicht', 'mittel', 'schwer'] as const;
export type EquationLevel = (typeof EQUATION_LEVELS)[number];
export const EQUATION_TOPICS = ['oxidation', 'verbrennung', 'salzbildung', 'redox', 'wasser', 'neutralisation', 'zerlegung', 'ionen', 'kreislauf'] as const;
export type EquationTopic = (typeof EQUATION_TOPICS)[number];

export interface ChemEquation {
  nr: number;
  key: string;
  level: EquationLevel;
  topics: readonly EquationTopic[];
  /** Reaktion in Worten: „Wasserstoff + Sauerstoff → Wasser“. */
  words: string;
  reaction: Reaction;
  /** Kleinste ganze Koeffizienten, links dann rechts. */
  coefficients: readonly number[];
}

const ROWS: readonly [key: string, level: EquationLevel, topics: string, equation: string, words: string][] = [
  ['wasser', 'leicht', 'wasser verbrennung', 'H2 + O2 → H2O', 'Wasserstoff + Sauerstoff → Wasser'],
  ['magnesiumoxid', 'leicht', 'oxidation', 'Mg + O2 → MgO', 'Magnesium + Sauerstoff → Magnesiumoxid'],
  ['kupferoxid', 'leicht', 'oxidation', 'Cu + O2 → CuO', 'Kupfer + Sauerstoff → Kupfer(II)-oxid'],
  ['calciumoxid', 'leicht', 'oxidation', 'Ca + O2 → CaO', 'Calcium + Sauerstoff → Calciumoxid'],
  ['zinkoxid', 'leicht', 'oxidation', 'Zn + O2 → ZnO', 'Zink + Sauerstoff → Zinkoxid'],
  ['kohlenstoffmonooxid', 'leicht', 'oxidation', 'C + O2 → CO', 'Kohlenstoff + Sauerstoff → Kohlenstoffmonooxid'],
  ['natriumchlorid', 'leicht', 'salzbildung', 'Na + Cl2 → NaCl', 'Natrium + Chlor → Natriumchlorid'],
  ['chlorwasserstoff', 'leicht', 'redox', 'H2 + Cl2 → HCl', 'Wasserstoff + Chlor → Chlorwasserstoff'],
  ['wasserzerlegung', 'leicht', 'wasser zerlegung', 'H2O → H2 + O2', 'Wasser → Wasserstoff + Sauerstoff'],
  ['ammoniak', 'mittel', 'redox', 'N2 + H2 → NH3', 'Stickstoff + Wasserstoff → Ammoniak'],
  ['aluminiumoxid', 'mittel', 'oxidation', 'Al + O2 → Al2O3', 'Aluminium + Sauerstoff → Aluminiumoxid'],
  ['eisenoxid', 'mittel', 'oxidation', 'Fe + O2 → Fe2O3', 'Eisen + Sauerstoff → Eisen(III)-oxid'],
  ['natriumoxid', 'mittel', 'oxidation', 'Na + O2 → Na2O', 'Natrium + Sauerstoff → Natriumoxid'],
  ['lithiumoxid', 'mittel', 'oxidation', 'Li + O2 → Li2O', 'Lithium + Sauerstoff → Lithiumoxid'],
  ['aluminiumchlorid', 'mittel', 'salzbildung', 'Al + Cl2 → AlCl3', 'Aluminium + Chlor → Aluminiumchlorid'],
  ['aluminiumbromid', 'mittel', 'salzbildung', 'Al + Br2 → AlBr3', 'Aluminium + Brom → Aluminiumbromid'],
  ['eisenchlorid', 'mittel', 'salzbildung', 'Fe + Cl2 → FeCl3', 'Eisen + Chlor → Eisen(III)-chlorid'],
  ['methan', 'mittel', 'verbrennung kreislauf', 'CH4 + O2 → CO2 + H2O', 'Methan + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['schwefeltrioxid', 'leicht', 'oxidation', 'SO2 + O2 → SO3', 'Schwefeldioxid + Sauerstoff → Schwefeltrioxid'],
  ['kohlenstoffmonooxidverbrennung', 'leicht', 'verbrennung', 'CO + O2 → CO2', 'Kohlenstoffmonooxid + Sauerstoff → Kohlenstoffdioxid'],
  ['kupferoxidkohlenstoff', 'mittel', 'redox', 'CuO + C → Cu + CO2', 'Kupfer(II)-oxid + Kohlenstoff → Kupfer + Kohlenstoffdioxid'],
  ['hochofen', 'mittel', 'redox', 'Fe2O3 + CO → Fe + CO2', 'Eisen(III)-oxid + Kohlenstoffmonooxid → Eisen + Kohlenstoffdioxid'],
  ['thermit', 'mittel', 'redox', 'Fe2O3 + Al → Al2O3 + Fe', 'Eisen(III)-oxid + Aluminium → Aluminiumoxid + Eisen'],
  ['silberoxid', 'mittel', 'zerlegung', 'Ag2O → Ag + O2', 'Silberoxid → Silber + Sauerstoff'],
  ['natriumwasser', 'mittel', 'wasser redox', 'Na + H2O → NaOH + H2', 'Natrium + Wasser → Natriumhydroxid + Wasserstoff'],
  ['calciumwasser', 'mittel', 'wasser redox', 'Ca + H2O → Ca(OH)2 + H2', 'Calcium + Wasser → Calciumhydroxid + Wasserstoff'],
  ['magnesiumsalzsaeure', 'mittel', 'salzbildung redox', 'Mg + HCl → MgCl2 + H2', 'Magnesium + Salzsäure → Magnesiumchlorid + Wasserstoff'],
  ['wasserstoffperoxid', 'leicht', 'zerlegung', 'H2O2 → H2O + O2', 'Wasserstoffperoxid → Wasser + Sauerstoff'],
  ['calciumhydroxidsalzsaeure', 'mittel', 'neutralisation', 'Ca(OH)2 + HCl → CaCl2 + H2O', 'Calciumhydroxid + Salzsäure → Calciumchlorid + Wasser'],
  ['schwefelsaeurenatronlauge', 'mittel', 'neutralisation', 'H2SO4 + NaOH → Na2SO4 + H2O', 'Schwefelsäure + Natriumhydroxid → Natriumsulfat + Wasser'],
  ['kalksalzsaeure', 'mittel', 'salzbildung', 'CaCO3 + HCl → CaCl2 + H2O + CO2', 'Calciumcarbonat + Salzsäure → Calciumchlorid + Wasser + Kohlenstoffdioxid'],
  ['ethen', 'mittel', 'verbrennung', 'C2H4 + O2 → CO2 + H2O', 'Ethen + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['ethanol', 'mittel', 'verbrennung', 'C2H5OH + O2 → CO2 + H2O', 'Ethanol + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['propan', 'mittel', 'verbrennung', 'C3H8 + O2 → CO2 + H2O', 'Propan + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['ethan', 'schwer', 'verbrennung', 'C2H6 + O2 → CO2 + H2O', 'Ethan + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['butan', 'schwer', 'verbrennung', 'C4H10 + O2 → CO2 + H2O', 'Butan + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['heptan', 'schwer', 'verbrennung', 'C7H16 + O2 → CO2 + H2O', 'Heptan + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['fotosynthese', 'mittel', 'kreislauf', 'CO2 + H2O → C6H12O6 + O2', 'Kohlenstoffdioxid + Wasser → Glucose + Sauerstoff'],
  ['zellatmung', 'mittel', 'kreislauf', 'C6H12O6 + O2 → CO2 + H2O', 'Glucose + Sauerstoff → Kohlenstoffdioxid + Wasser'],
  ['phosphorsaeure', 'schwer', 'neutralisation', 'H3PO4 + Ca(OH)2 → Ca3(PO4)2 + H2O', 'Phosphorsäure + Calciumhydroxid → Calciumphosphat + Wasser'],
  ['ammoniakverbrennung', 'schwer', 'redox', 'NH3 + O2 → NO + H2O', 'Ammoniak + Sauerstoff → Stickstoffmonooxid + Wasser'],
  ['phosphor', 'mittel', 'oxidation', 'P + O2 → P4O10', 'Phosphor + Sauerstoff → Phosphorpentaoxid'],
  ['natriumion', 'mittel', 'ionen redox', 'Na + Cl2 → Na+ + Cl-', 'Natrium + Chlor → Natrium-Ionen + Chlorid-Ionen'],
  ['aluminiumkupfer', 'schwer', 'ionen redox', 'Al + Cu^2+ → Al^3+ + Cu', 'Aluminium + Kupfer(II)-Ionen → Aluminium-Ionen + Kupfer'],
  ['kupfersilber', 'mittel', 'ionen redox', 'Cu + Ag+ → Cu^2+ + Ag', 'Kupfer + Silber-Ionen → Kupfer(II)-Ionen + Silber'],
  ['chloridoxidation', 'mittel', 'ionen redox', 'Cl- → Cl2 + e-', 'Chlorid-Ionen → Chlor + Elektronen'],
  ['aluminiumreduktion', 'mittel', 'ionen redox', 'Al^3+ + e- → Al', 'Aluminium-Ionen + Elektronen → Aluminium'],
];

export const EQUATIONS: readonly ChemEquation[] = ROWS.map(([key, level, topics, equation, words], i) => {
  const { left, right } = parseReaction(equation);
  const reaction = { left, right };
  // Erst beim ersten Lesen gerechnet: `math/rational.ts` lädt diese Datei mit, bevor seine Rechenarten bereitstehen.
  let solved: readonly number[] | undefined;
  return { nr: i + 1, key, level, topics: topics.split(' ') as EquationTopic[], words, reaction, get coefficients() { return (solved ??= balance(reaction)); } };
});

/** Die Gleichung zu Nummer oder Kennung. */
export const equationOf = (key: number | string): ChemEquation | undefined => (typeof key === 'number' ? EQUATIONS[key - 1] : EQUATIONS.find((e) => e.key === key.trim().toLowerCase()));

export function needEquation(nr: number): ChemEquation {
  const e = Number.isInteger(nr) ? EQUATIONS[nr - 1] : undefined;
  if (!e) throw new MathError(`Gleichung Nr. ${String(nr).replace('.', ',')} gibt es nicht (1 bis ${EQUATIONS.length})`);
  return e;
}

/** Ausgeglichen: „2 H₂ + O₂ → 2 H₂O“. */
export const equationText = (e: ChemEquation): string => reactionText(e.reaction, e.coefficients);
/** Zum Ausgleichen: „□ H₂ + □ O₂ → □ H₂O“. */
export const equationGapText = (e: ChemEquation): string => reactionGapText(e.reaction);
