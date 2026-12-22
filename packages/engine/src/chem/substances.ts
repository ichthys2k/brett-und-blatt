/*
 * Stofftabelle (#2006): Stoffe mit fester Nummer, Formel, deutschem Namen und Gruppen. Aufgabenvorlagen wählen daraus (`s: stoff(H2O|CO2)`),
 * Figuren zeichnen daraus (`lewis(H2O)`). Die Nummer steht in Bildnamen und Lernständen: Neue Stoffe kommen immer ans Ende, keine Nummer wird
 * umgehängt. `test/chem-formula.test.ts` prüft Formeln und Ladungsausgleich der Salze.
 */
import { MathError } from '../math/rational';
import { formulaText, parseChemFormula, type ChemFormula } from './formula';

/** Gruppen der Stofftabelle, als Auswahl in Vorlagen: `s: stoff(salz)`. */
export const SUBSTANCE_GROUPS = ['element', 'molekuel', 'salz', 'oxid', 'saeure', 'base', 'organisch', 'alkan', 'ion'] as const;
export type SubstanceGroup = (typeof SUBSTANCE_GROUPS)[number];

export interface Substance {
  nr: number;
  /** Formel mit gewöhnlichen Ziffern, zugleich die Kennung in Vorlagen und Bildern (`H2O`, `Ca(OH)2`, `Na+`). */
  key: string;
  name: string;
  groups: readonly SubstanceGroup[];
  formula: ChemFormula;
}

const ROWS: readonly [key: string, name: string, groups: string][] = [
  ['H2', 'Wasserstoff', 'element molekuel'],
  ['O2', 'Sauerstoff', 'element molekuel'],
  ['N2', 'Stickstoff', 'element molekuel'],
  ['Cl2', 'Chlor', 'element molekuel'],
  ['H2O', 'Wasser', 'molekuel oxid'],
  ['CO2', 'Kohlenstoffdioxid', 'molekuel oxid'],
  ['NH3', 'Ammoniak', 'molekuel base'],
  ['CH4', 'Methan', 'molekuel organisch alkan'],
  ['HCl', 'Chlorwasserstoff', 'molekuel saeure'],
  ['C2H6', 'Ethan', 'molekuel organisch alkan'],
  ['C2H4', 'Ethen', 'molekuel organisch'],
  ['C2H5OH', 'Ethanol', 'molekuel organisch'],
  ['C3H8', 'Propan', 'molekuel organisch alkan'],
  ['C4H10', 'Butan', 'molekuel organisch alkan'],
  ['C5H12', 'Pentan', 'molekuel organisch alkan'],
  ['C6H14', 'Hexan', 'molekuel organisch alkan'],
  ['C7H16', 'Heptan', 'molekuel organisch alkan'],
  ['CH3COOH', 'Ethansäure', 'molekuel organisch saeure'],
  ['CH3OH', 'Methanol', 'molekuel organisch'],
  ['C2H2', 'Ethin', 'molekuel organisch'],
  ['CCl4', 'Tetrachlormethan', 'molekuel organisch'],
  ['F2', 'Fluor', 'element molekuel'],
  ['Br2', 'Brom', 'element molekuel'],
  ['I2', 'Iod', 'element molekuel'],
  ['HF', 'Fluorwasserstoff', 'molekuel saeure'],
  ['HBr', 'Bromwasserstoff', 'molekuel saeure'],
  ['H2S', 'Schwefelwasserstoff', 'molekuel'],
  ['H2O2', 'Wasserstoffperoxid', 'molekuel'],
  ['H3O+', 'Oxonium-Ion', 'ion'],
  ['OH-', 'Hydroxid-Ion', 'ion'],
  ['NH4+', 'Ammonium-Ion', 'ion'],
  ['CO', 'Kohlenstoffmonooxid', 'molekuel oxid'],
  ['SO2', 'Schwefeldioxid', 'molekuel oxid'],
  ['SO3', 'Schwefeltrioxid', 'molekuel oxid'],
  ['NO', 'Stickstoffmonooxid', 'molekuel oxid'],
  ['NO2', 'Stickstoffdioxid', 'molekuel oxid'],
  ['O3', 'Ozon', 'molekuel'],
  ['P4O10', 'Phosphorpentaoxid', 'molekuel oxid'],
  ['H2SO4', 'Schwefelsäure', 'molekuel saeure'],
  ['HNO3', 'Salpetersäure', 'molekuel saeure'],
  ['H2CO3', 'Kohlensäure', 'molekuel saeure'],
  ['H3PO4', 'Phosphorsäure', 'molekuel saeure'],
  ['C6H12O6', 'Glucose', 'molekuel organisch'],
  ['C3H7OH', 'Propanol', 'molekuel organisch'],
  ['NaCl', 'Natriumchlorid', 'salz'],
  ['KCl', 'Kaliumchlorid', 'salz'],
  ['NaBr', 'Natriumbromid', 'salz'],
  ['KI', 'Kaliumiodid', 'salz'],
  ['LiF', 'Lithiumfluorid', 'salz'],
  ['MgCl2', 'Magnesiumchlorid', 'salz'],
  ['CaCl2', 'Calciumchlorid', 'salz'],
  ['AlCl3', 'Aluminiumchlorid', 'salz'],
  ['AgCl', 'Silberchlorid', 'salz'],
  ['AgBr', 'Silberbromid', 'salz'],
  ['CaF2', 'Calciumfluorid', 'salz'],
  ['MgO', 'Magnesiumoxid', 'salz oxid'],
  ['CaO', 'Calciumoxid', 'salz oxid'],
  ['Na2O', 'Natriumoxid', 'salz oxid'],
  ['Li2O', 'Lithiumoxid', 'salz oxid'],
  ['Al2O3', 'Aluminiumoxid', 'salz oxid'],
  ['CuO', 'Kupfer(II)-oxid', 'salz oxid'],
  ['Cu2O', 'Kupfer(I)-oxid', 'salz oxid'],
  ['Fe2O3', 'Eisen(III)-oxid', 'salz oxid'],
  ['FeO', 'Eisen(II)-oxid', 'salz oxid'],
  ['ZnO', 'Zinkoxid', 'salz oxid'],
  ['Na2S', 'Natriumsulfid', 'salz'],
  ['FeS', 'Eisen(II)-sulfid', 'salz'],
  ['CuS', 'Kupfer(II)-sulfid', 'salz'],
  ['NaOH', 'Natriumhydroxid', 'salz base'],
  ['KOH', 'Kaliumhydroxid', 'salz base'],
  ['Ca(OH)2', 'Calciumhydroxid', 'salz base'],
  ['Mg(OH)2', 'Magnesiumhydroxid', 'salz base'],
  ['CaCO3', 'Calciumcarbonat', 'salz'],
  ['Na2CO3', 'Natriumcarbonat', 'salz'],
  ['NaHCO3', 'Natriumhydrogencarbonat', 'salz'],
  ['CuSO4', 'Kupfer(II)-sulfat', 'salz'],
  ['CaSO4', 'Calciumsulfat', 'salz'],
  ['Na2SO4', 'Natriumsulfat', 'salz'],
  ['AgNO3', 'Silbernitrat', 'salz'],
  ['NH4Cl', 'Ammoniumchlorid', 'salz'],
  ['(NH4)2SO4', 'Ammoniumsulfat', 'salz'],
  ['Na+', 'Natrium-Ion', 'ion'],
  ['K+', 'Kalium-Ion', 'ion'],
  ['Mg2+', 'Magnesium-Ion', 'ion'],
  ['Ca2+', 'Calcium-Ion', 'ion'],
  ['Al3+', 'Aluminium-Ion', 'ion'],
  ['Ag+', 'Silber-Ion', 'ion'],
  ['Cu2+', 'Kupfer(II)-Ion', 'ion'],
  ['Fe2+', 'Eisen(II)-Ion', 'ion'],
  ['Fe3+', 'Eisen(III)-Ion', 'ion'],
  ['F-', 'Fluorid-Ion', 'ion'],
  ['Cl-', 'Chlorid-Ion', 'ion'],
  ['Br-', 'Bromid-Ion', 'ion'],
  ['I-', 'Iodid-Ion', 'ion'],
  ['O2-', 'Oxid-Ion', 'ion'],
  ['S2-', 'Sulfid-Ion', 'ion'],
  ['NO3-', 'Nitrat-Ion', 'ion'],
  ['SO42-', 'Sulfat-Ion', 'ion'],
  ['CO32-', 'Carbonat-Ion', 'ion'],
  ['H+', 'Wasserstoff-Ion (Proton)', 'ion'],
  ['Zn2+', 'Zink-Ion', 'ion'],
  ['K2O', 'Kaliumoxid', 'salz oxid'],
  ['ZnCl2', 'Zinkchlorid', 'salz'],
  ['BaCl2', 'Bariumchlorid', 'salz'],
  ['FeCl3', 'Eisen(III)-chlorid', 'salz'],
  ['MgSO4', 'Magnesiumsulfat', 'salz'],
];

export const SUBSTANCES: readonly Substance[] = ROWS.map(([key, name, groups], i) => ({ nr: i + 1, key, name, groups: groups.split(' ') as SubstanceGroup[], formula: parseChemFormula(key) }));

const BY_FORMULA = new Map(SUBSTANCES.map((s) => [s.formula.key, s]));

/** Der Stoff zu Nummer, Formel (`H2O`, `H₂O`) oder deutschem Namen; undefined, wenn er nicht in der Tabelle steht. */
export function substanceOf(key: number | string): Substance | undefined {
  if (typeof key === 'number') return SUBSTANCES[key - 1];
  const name = key.trim().toLowerCase();
  const byName = SUBSTANCES.find((s) => s.name.toLowerCase() === name);
  if (byName) return byName;
  try {
    return BY_FORMULA.get(parseChemFormula(key).key);
  } catch (e) {
    if (e instanceof MathError) return undefined;
    throw e;
  }
}

/** Wie `substanceOf` mit Nummer, wirft aber `MathError`. */
export function needSubstance(nr: number): Substance {
  const s = Number.isInteger(nr) ? SUBSTANCES[nr - 1] : undefined;
  if (!s) throw new MathError(`Stoff Nr. ${String(nr).replace('.', ',')} gibt es nicht (1 bis ${SUBSTANCES.length})`);
  return s;
}

/** Formel eines Stoffs zum Anzeigen, z. B. „H₂O“. */
export const substanceText = (s: Substance): string => formulaText(s.formula);
