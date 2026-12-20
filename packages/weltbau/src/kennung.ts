import type { BasisTeil, WeltBau } from './types';

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Stabile Kennung eines erzeugten Teils aus Herkunft, Modell, Lage und Drehung (Zentimeter genau). */
export function basisKennung(t: BasisTeil): string {
  const c = (v: number) => Math.round(v * 100);
  return `h:${fnv(`${t.from}|${t.kit}|${t.model}|${c(t.pos[0])}|${c(t.pos[1])}|${c(t.pos[2])}|${t.rotY ?? 0}`)}`;
}

/** Kennungen aller erzeugten Teile; gleiche Teile am selben Ort bekommen `#2`, `#3` … in der Reihenfolge der Erzeugung. */
export function basisKennungen(teile: readonly BasisTeil[]): string[] {
  const seen = new Map<string, number>();
  return teile.map((t) => {
    const id = basisKennung(t);
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n === 1 ? id : `${id}#${n}`;
  });
}

/** Nächste freie Kennung für ein neues Teil (`n1`, `n2` …). */
export function neueKennung(doc: Pick<WeltBau, 'neu' | 'gruppen'>, extra: readonly string[] = []): string {
  let max = 0;
  const scan = (id: string) => {
    const m = /^n(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  };
  for (const t of doc.neu) scan(t.id);
  for (const id of extra) scan(id);
  return `n${max + 1}`;
}

export function neueGruppenKennung(doc: Pick<WeltBau, 'gruppen'>): string {
  let max = 0;
  for (const g of doc.gruppen) {
    const m = /^g(\d+)$/.exec(g.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `g${max + 1}`;
}
