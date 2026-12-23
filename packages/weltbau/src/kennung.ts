import type { BasisTeil, WeltBau } from './types';

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Stabile Kennung eines erzeugten Teils aus Herkunft, Modell, Lage und Drehung (Zentimeter genau). */
export function basisKennung(t: BasisTeil): string {
  const c = (v: number) => Math.round(v * 100);
  return `h:${fnv(`${t.from}|${t.kit}|${t.model}|${c(t.pos[0])}|${c(t.kennungY ?? t.pos[1])}|${c(t.pos[2])}|${t.rotY ?? 0}`)}`;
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

/** Nächste freie Kennung mit Buchstabe `art`; beim gemeinsamen Bauen mit Vorsilbe (`e3-n1`), sonst `n1`. */
function naechste(art: 'n' | 'g', ids: Iterable<string>, praefix?: string): string {
  const vor = praefix ? `${praefix}-${art}` : art;
  let max = 0;
  for (const id of ids) {
    if (!id.startsWith(vor)) continue;
    const rest = id.slice(vor.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return `${vor}${max + 1}`;
}

/** Nächste freie Kennung für ein neues Teil (`n1`, `n2` …). */
export function neueKennung(doc: Pick<WeltBau, 'neu' | 'gruppen' | 'praefix'>, extra: readonly string[] = []): string {
  return naechste('n', [...doc.neu.map((t) => t.id), ...extra], doc.praefix);
}

export function neueGruppenKennung(doc: Pick<WeltBau, 'gruppen' | 'praefix'>): string {
  return naechste('g', doc.gruppen.map((g) => g.id), doc.praefix);
}
