import type { RollRun, RollVec } from '@brett-und-blatt/physik3d/roll';
import { bahn, type Bahn } from '../src/golf/bahnen';
import { RICHTUNGEN, rastern, rechneSchlag, richtungVon, type Schlag } from '../src/golf/schlag';

/** Fortschritt eines Punkts auf der Mittellinie der Bahn, in Metern ab dem Abschlag. */
export function fortschritt(b: Bahn, p: RollVec): number {
  let best = Infinity;
  let wert = 0;
  let weg = 0;
  for (let i = 1; i < b.linie.length; i += 1) {
    const [a, c] = [b.linie[i - 1]!, b.linie[i]!];
    const d = [0, 1, 2].map((k) => c[k]! - a[k]!);
    const len2 = d.reduce((n, x) => n + x * x, 0) || 1e-9;
    const f = Math.max(0, Math.min(1, d.reduce((n, x, k) => n + x * (p[k]! - a[k]!), 0) / len2));
    const q = d.reduce((n, x, k) => n + (a[k]! + x * f - p[k]!) ** 2, 0);
    if (q < best) {
      best = q;
      wert = weg + Math.sqrt(len2) * f;
    }
    weg += Math.sqrt(len2);
  }
  return wert;
}

export interface Loesung {
  schlaege: Schlag[];
  laeufe: RollRun[];
}

/** Sucht mit der echten Rechnung einen Weg ins Loch: je Runde ein Fächer aus Richtungen und Kräften von den besten Lagen aus. */
export function loese(nr: number, runden: number, { richtungen = 24, kraefte = [15, 25, 35, 45, 55, 65, 75, 85, 100], takte = [0, 270, 540], breite = 3 } = {}): Loesung | null {
  const b = bahn(nr)!;
  let lagen: { p: RollVec; bis: Loesung }[] = [{ p: b.abschlag, bis: { schlaege: [], laeufe: [] } }];
  for (let runde = 0; runde < runden; runde += 1) {
    const neu: { p: RollVec; wert: number; bis: Loesung }[] = [];
    for (const lage of lagen) {
      const hin = b.linie.find((q) => fortschritt(b, q) > fortschritt(b, lage.p) + 0.3) ?? b.loch;
      const ziele = new Set([richtungVon(hin[0] - lage.p[0], hin[2] - lage.p[2]), richtungVon(b.loch[0] - lage.p[0], b.loch[2] - lage.p[2])]);
      for (const ziel of ziele)
        for (let i = 0; i < richtungen; i += 1)
          for (const kraft of kraefte)
            for (const takt of b.bewegt.length > 0 ? takte : [0]) {
              const ab = Math.round(((i % 2 ? 1 : -1) * Math.ceil(i / 2) * RICHTUNGEN) / 160);
              const s: Schlag = { bahn: nr, von: rastern(lage.p), richtung: (ziel + ab + RICHTUNGEN) % RICHTUNGEN, kraft, takt };
              const lauf = rechneSchlag(s)!;
              const bis = { schlaege: [...lage.bis.schlaege, s], laeufe: [...lage.bis.laeufe, lauf] };
              if (lauf.end === 'cup') return bis;
              if (lauf.end === 'rest') neu.push({ p: lauf.stop, wert: fortschritt(b, lauf.stop), bis });
            }
    }
    neu.sort((x, y) => y.wert - x.wert);
    lagen = [];
    for (const n of neu) if (lagen.length < breite && lagen.every((l) => Math.hypot(l.p[0] - n.p[0], l.p[2] - n.p[2]) > 0.5)) lagen.push(n);
  }
  return null;
}
