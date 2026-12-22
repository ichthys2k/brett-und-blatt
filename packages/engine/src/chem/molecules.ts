/*
 * Moleküle als ebene Zeichnung (#2006): Atome mit Lage (Einheit = Bindungslänge, y nach unten) und Bindungen. Freie Elektronenpaare rechnet
 * `lonePairs` aus den Außenelektronen, die Lage der Paare `freeAngles`. `test/chem-figures.test.ts` prüft Summenformel und Edelgasregel.
 */
import { elementOf } from './elements';

export interface Molecule {
  atoms: readonly (readonly [symbol: string, x: number, y: number])[];
  bonds: readonly (readonly [a: number, b: number, order: 1 | 2 | 3])[];
  /** Formale Ladung an einem Atom (nur bei Ionen), z. B. am O des Oxonium-Ions. */
  charge?: readonly [atom: number, charge: 1 | -1];
}

type Atom = Molecule['atoms'][number];
type Bond = Molecule['bonds'][number];

const two = (a: string, b: string, order: 1 | 2 | 3 = 1): Molecule => ({ atoms: [[a, 0, 0], [b, 1, 0]], bonds: [[0, 1, order]] });
const bent = (center: string): Molecule => ({ atoms: [[center, 0, 0], ['H', -0.79, 0.61], ['H', 0.79, 0.61]], bonds: [[0, 1, 1], [0, 2, 1]] });
const cross = (center: string, outer: string): Molecule => ({ atoms: [[center, 0, 0], [outer, 0, -1], [outer, 1, 0], [outer, 0, 1], [outer, -1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] });
const three = (center: string): Pick<Molecule, 'atoms' | 'bonds'> => ({ atoms: [[center, 0, 0], ['H', -1, 0], ['H', 0, 1], ['H', 1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] });

/** Gerade Kette aus `n` C-Atomen mit H-Atomen; `end` hängt statt des letzten H eine OH-Gruppe an. */
function chain(n: number, end: 'H' | 'OH' = 'H'): Molecule {
  const atoms: Atom[] = Array.from({ length: n }, (_, i): Atom => ['C', i, 0]);
  const bonds: Bond[] = Array.from({ length: n - 1 }, (_, i): Bond => [i, i + 1, 1]);
  const hang = (to: number, symbol: string, x: number, y: number): number => {
    atoms.push([symbol, x, y]);
    bonds.push([to, atoms.length - 1, 1]);
    return atoms.length - 1;
  };
  for (let i = 0; i < n; i++) {
    hang(i, 'H', i, -1);
    hang(i, 'H', i, 1);
  }
  hang(0, 'H', -1, 0);
  if (end === 'H') hang(n - 1, 'H', n, 0);
  else hang(hang(n - 1, 'O', n, 0), 'H', n + 1, 0);
  return { atoms, bonds };
}

/** Moleküle nach Kennung der Stofftabelle (`Substance.key`). */
export const MOLECULES: Readonly<Record<string, Molecule>> = {
  H2: two('H', 'H'),
  O2: two('O', 'O', 2),
  N2: two('N', 'N', 3),
  F2: two('F', 'F'),
  Cl2: two('Cl', 'Cl'),
  Br2: two('Br', 'Br'),
  I2: two('I', 'I'),
  HF: two('H', 'F'),
  HCl: two('H', 'Cl'),
  HBr: two('H', 'Br'),
  H2O: bent('O'),
  H2S: bent('S'),
  H2O2: { atoms: [['O', 0, 0], ['O', 1, 0], ['H', -0.5, 0.87], ['H', 1.5, -0.87]], bonds: [[0, 1, 1], [0, 2, 1], [1, 3, 1]] },
  CO2: { atoms: [['C', 0, 0], ['O', -1, 0], ['O', 1, 0]], bonds: [[0, 1, 2], [0, 2, 2]] },
  NH3: three('N'),
  CH4: cross('C', 'H'),
  CCl4: cross('C', 'Cl'),
  C2H6: chain(2),
  C3H8: chain(3),
  C4H10: chain(4),
  C5H12: chain(5),
  C6H14: chain(6),
  C7H16: chain(7),
  C2H4: { atoms: [['C', 0, 0], ['C', 1, 0], ['H', -0.6, -0.8], ['H', -0.6, 0.8], ['H', 1.6, -0.8], ['H', 1.6, 0.8]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]] },
  C2H2: { atoms: [['C', 0, 0], ['C', 1, 0], ['H', -1, 0], ['H', 2, 0]], bonds: [[0, 1, 3], [0, 2, 1], [1, 3, 1]] },
  CH3OH: chain(1, 'OH'),
  C2H5OH: chain(2, 'OH'),
  C3H7OH: chain(3, 'OH'),
  CH3COOH: {
    atoms: [['C', 0, 0], ['C', 1, 0], ['O', 1.6, -0.8], ['O', 1.6, 0.8], ['H', 2.6, 0.8], ['H', 0, -1], ['H', 0, 1], ['H', -1, 0]],
    bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 1]],
  },
  'H3O+': { ...three('O'), charge: [0, 1] },
  'OH-': { ...two('O', 'H'), charge: [0, -1] },
  'NH4+': { ...cross('N', 'H'), charge: [0, 1] },
};

/** Bindungen (mit Nachbar) eines Atoms. */
export const bondsOf = (m: Molecule, atom: number): { other: number; order: number }[] =>
  m.bonds.flatMap(([a, b, order]) => (a === atom ? [{ other: b, order }] : b === atom ? [{ other: a, order }] : []));

/** Zahl der freien Elektronenpaare eines Atoms. */
export function lonePairs(m: Molecule, atom: number): number {
  const used = bondsOf(m, atom).reduce((s, b) => s + b.order, 0);
  return (elementOf(m.atoms[atom]![0])!.valence! - used - (m.charge?.[0] === atom ? m.charge[1] : 0)) / 2;
}

/** Winkel (Grad, 0 rechts, im Uhrzeigersinn nach unten) für `count` Dinge an einem Atom, möglichst weit weg von Bindungen und voneinander. */
export function freeAngles(m: Molecule, atom: number, count: number): number[] {
  const [, x, y] = m.atoms[atom]!;
  const taken = bondsOf(m, atom).map(({ other }) => (Math.atan2(m.atoms[other]![2] - y, m.atoms[other]![1] - x) * 180) / Math.PI);
  const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  let best: number[] = [];
  let score = -1;
  const pick = (chosen: number[], from: number) => {
    if (chosen.length === count) {
      const all = [...taken, ...chosen];
      let min = 360;
      let sum = 0;
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        const g = gap(a, b);
        min = Math.min(min, g);
        sum += Math.sqrt(g);
      }));
      if (min * 1000 + sum > score + 1e-6) [score, best] = [min * 1000 + sum, chosen];
      return;
    }
    for (let a = from; a < 360; a += 15) pick([...chosen, a], a + 15);
  };
  pick([], 0);
  return best;
}

/** Partialladung je Atom: +1 (δ+), −1 (δ−) oder 0, aus dem Unterschied der Elektronegativität (ab 0,5 gilt eine Bindung als polar). */
export function partialCharges(m: Molecule): number[] {
  return m.atoms.map(([symbol], i) =>
    Math.sign(
      bondsOf(m, i).reduce((s, { other, order }) => {
        const d = (elementOf(m.atoms[other]![0])!.en ?? 0) - (elementOf(symbol)!.en ?? 0);
        return s + (Math.abs(d) >= 0.5 ? d * order : 0);
      }, 0),
    ),
  );
}
