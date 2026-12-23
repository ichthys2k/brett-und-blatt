import { hasKenneyModel, placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { streuen } from './flaechen';
import { basisKennungen } from './kennung';
import { istFluss } from './linien';
import type { AufgeloestesTeil, Angewendet, BasisBlocker, BasisTeil, BauTeil, BewegtTeil, WeltBau } from './types';

const EPS = 0.05;

/**
 * Erzeugte Teile, deren feste Körper nicht aus den Blockern kommen (Brücke in Mutschelbach, `bruecke.ts`): Würde man sie
 * löschen oder verschieben, stünden die Körper unsichtbar weiter. Das Dokument bleibt unverändert, der Eintrag wirkt nur nicht.
 */
export function istGesperrt(teil: Pick<BasisTeil, 'from'>): boolean {
  return teil.from === 'bruecke';
}

/** Box eines Teils im Grundriss; unbekannte Modelle haben keine Box. */
function grundriss(t: KenneyPlacement): BasisBlocker | null {
  if (!hasKenneyModel(t)) return null;
  const b = placementBox(t);
  return { x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2], from: 'bau' };
}

/** Jedes feste Teil hat genau einen Blocker: je entferntem Teil fällt der größte Blocker in seiner Box weg (gleiche Herkunft zuerst). */
function ohneBlockerVon(blocker: readonly BasisBlocker[], boxen: readonly BasisBlocker[]): BasisBlocker[] {
  const weg = new Set<number>();
  const flaeche = (b: BasisBlocker) => (b.x1 - b.x0) * (b.z1 - b.z0);
  for (const box of boxen) {
    let best = -1;
    let bestScore = -1;
    blocker.forEach((bl, i) => {
      if (weg.has(i) || !innerhalb(bl, box)) return;
      const score = flaeche(bl) + (bl.from === box.from ? 1e6 : 0);
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best >= 0) weg.add(best);
  }
  return blocker.filter((_, i) => !weg.has(i));
}

/** Liegt der Blocker ganz innerhalb der Grundrissbox (mit kleiner Toleranz)? */
function innerhalb(bl: BasisBlocker, box: BasisBlocker): boolean {
  return bl.x0 >= box.x0 - EPS && bl.x1 <= box.x1 + EPS && bl.z0 >= box.z0 - EPS && bl.z1 <= box.z1 + EPS;
}

function teilAusBau(t: BauTeil): AufgeloestesTeil {
  const out: AufgeloestesTeil = { id: t.id, kit: t.kit, model: t.model, pos: t.pos, rotY: t.rotY, from: 'bau', solid: t.solid === true, neuImDokument: true };
  if (t.scale !== undefined) out.scale = t.scale;
  if (t.gruppe !== undefined) out.gruppe = t.gruppe;
  return out;
}

function mitAenderung(t: AufgeloestesTeil, a: BewegtTeil): AufgeloestesTeil {
  const out: AufgeloestesTeil = { ...t };
  if (a.pos) out.pos = a.pos;
  if (a.rotY !== undefined) out.rotY = a.rotY;
  if (a.kit !== undefined) out.kit = a.kit;
  if (a.model !== undefined) out.model = a.model;
  if (a.scale !== undefined) out.scale = a.scale;
  if (a.solid !== undefined) out.solid = a.solid;
  return out;
}

/**
 * Wendet das Dokument auf die erzeugte Welt an. Reihenfolge: erzeugte Teile ohne `weg`, mit `bewegt`, danach die neuen
 * Teile. Blocker: Fester Teil weg, bewegt oder ersetzt → Blocker, die ganz in seiner alten Box liegen, entfallen (so
 * auch bei Hexkacheln, deren Blocker kleiner ist als die Modellbox); neuer fester Platz → Blocker aus der Box.
 */
export function anwenden(basis: readonly BasisTeil[], blocker: readonly BasisBlocker[], doc: WeltBau, hoehe: (x: number, z: number) => number = () => 0): Angewendet {
  const ids = basisKennungen(basis);
  const weg = new Set(doc.weg);
  const bewegt = new Map(doc.bewegt.map((b) => [b.id, b]));
  const gruppeVon = new Map<string, string>();
  for (const g of doc.gruppen) for (const id of g.teile) gruppeVon.set(id, g.id);
  const bekannt = new Set<string>(ids);
  for (const t of doc.neu) bekannt.add(t.id);

  const teile: AufgeloestesTeil[] = [];
  const entfernteBoxen: BasisBlocker[] = [];
  const neueBoxen: BasisBlocker[] = [];

  basis.forEach((t, i) => {
    const id = ids[i]!;
    // Gesperrte Teile (Brücke) bleiben, wie sie erzeugt wurden, egal was im Dokument steht.
    const zu = istGesperrt(t);
    const aus = !zu && weg.has(id);
    const a = zu ? undefined : bewegt.get(id);
    if (t.versunken && !a) return;
    if (!aus && !a) {
      const g = gruppeVon.get(id);
      const base: AufgeloestesTeil = { ...t, id, neuImDokument: false };
      if (g) base.gruppe = g;
      teile.push(base);
      return;
    }
    if (t.solid) {
      const box = grundriss(t);
      if (box) entfernteBoxen.push({ ...box, from: t.from });
    }
    if (aus) return;
    const neu = mitAenderung({ ...t, id, neuImDokument: false }, a!);
    const g = gruppeVon.get(id);
    if (g) neu.gruppe = g;
    teile.push(neu);
    if (neu.solid) {
      const box = grundriss(neu);
      if (box) neueBoxen.push(box);
    }
  });

  for (const t of doc.neu) {
    const a = bewegt.get(t.id);
    const teil = a ? mitAenderung(teilAusBau(t), a) : teilAusBau(t);
    teile.push(teil);
    if (teil.solid) {
      const box = grundriss(teil);
      if (box) neueBoxen.push(box);
    }
  }

  const rest = entfernteBoxen.length === 0 ? [...blocker] : ohneBlockerVon(blocker, entfernteBoxen);
  const fest = [...rest, ...neueBoxen];
  if (doc.flaechen && doc.flaechen.length > 0) {
    // Auf Häusern, Straßen und im Wasser wächst nichts.
    const wege = teile.filter((t) => t.model.startsWith('road') || istFluss(t)).map(grundriss).filter((b): b is BasisBlocker => b !== null);
    for (const s of streuen(doc.flaechen, hoehe, [...fest, ...wege])) {
      if (weg.has(s.id)) continue;
      const a = bewegt.get(s.id);
      const teil = a ? mitAenderung(s, a) : s;
      const g = gruppeVon.get(s.id);
      if (g) teil.gruppe = g;
      teile.push(teil);
      if (teil.solid) {
        const box = grundriss(teil);
        if (box) fest.push(box);
      }
    }
  }
  const verwaist: string[] = [];
  // Gestreute Teile zählen nicht als verwaist: Sie verschwinden auch, wenn dort jetzt ein Haus steht.
  for (const id of weg) if (!bekannt.has(id) && !id.startsWith('s:')) verwaist.push(id);
  for (const b of doc.bewegt) if (!bekannt.has(b.id) && !b.id.startsWith('s:')) verwaist.push(b.id);
  return { teile, blocker: fest, verwaist };
}
