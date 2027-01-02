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
  // Die Spieltische (`spielort-…`) bleiben stehen, sonst ginge ein Spiel verloren.
  return teil.from === 'bruecke' || teil.from === 'flussbruecke' || teil.from.startsWith('spielort-');
}

/** Box eines Teils im Grundriss; unbekannte Modelle haben keine Box. */
function grundriss(t: KenneyPlacement): BasisBlocker | null {
  if (!hasKenneyModel(t)) return null;
  const b = placementBox(t);
  return { x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2], from: 'bau' };
}

/** Größte Kantenlänge eines Stücks, in das ein schräg gedrehtes Teil für die Kollision zerlegt wird. */
const STUECK = 0.6;

/**
 * Die Grundrissboxen eines Teils. Schräg gedrehte Teile (kein Vielfaches von 90°) werden in kleine Stücke zerlegt, sonst
 * wäre die eine achsparallele Box um eine schräge Mauer viel größer als die Mauer.
 */
function grundrisse(t: KenneyPlacement): BasisBlocker[] {
  const rotY = t.rotY ?? 0;
  if (rotY % 90 === 0) {
    const b = grundriss(t);
    return b ? [b] : [];
  }
  const gerade = grundriss({ ...t, rotY: 0, pos: [0, 0, 0] });
  if (!gerade) return [];
  const { x0, z0, x1, z1 } = gerade;
  // Sehr große Teile bekommen gröbere Stücke, höchstens 12 je Richtung.
  const nx = Math.max(1, Math.min(12, Math.ceil((x1 - x0) / STUECK)));
  const nz = Math.max(1, Math.min(12, Math.ceil((z1 - z0) / STUECK)));
  const c = Math.cos((rotY * Math.PI) / 180);
  const s = Math.sin((rotY * Math.PI) / 180);
  const out: BasisBlocker[] = [];
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const hx = (x1 - x0) / nx / 2;
      const hz = (z1 - z0) / nz / 2;
      const mx = x0 + (2 * i + 1) * hx;
      const mz = z0 + (2 * j + 1) * hz;
      const x = t.pos[0] + mx * c + mz * s;
      const z = t.pos[2] + mz * c - mx * s;
      const rx = Math.abs(hx * c) + Math.abs(hz * s);
      const rz = Math.abs(hx * s) + Math.abs(hz * c);
      out.push({ x0: x - rx, z0: z - rz, x1: x + rx, z1: z + rz, from: 'bau' });
    }
  }
  return out;
}

const SPALTE = 16;

/** Jedes feste Teil hat genau einen Blocker: je entferntem Teil fällt der größte Blocker in seiner Box weg (gleiche Herkunft zuerst). */
function ohneBlockerVon(blocker: readonly BasisBlocker[], boxen: readonly BasisBlocker[]): BasisBlocker[] {
  const weg = new Set<number>();
  const flaeche = (b: BasisBlocker) => (b.x1 - b.x0) * (b.z1 - b.z0);
  // Nach der linken Kante vorsortiert, damit je Box nur die Blocker in ihrer Nähe geprüft werden.
  const spalte = (x: number) => Math.floor(x / SPALTE);
  const spalten = new Map<number, number[]>();
  blocker.forEach((bl, i) => {
    const k = spalte(bl.x0);
    const liste = spalten.get(k);
    if (liste) liste.push(i);
    else spalten.set(k, [i]);
  });
  for (const box of boxen) {
    let best = -1;
    let bestScore = -1;
    for (let k = spalte(box.x0 - EPS); k <= spalte(box.x1 + EPS); k += 1) {
      for (const i of spalten.get(k) ?? []) {
        const bl = blocker[i]!;
        if (weg.has(i) || !innerhalb(bl, box)) continue;
        const score = flaeche(bl) + (bl.from === box.from ? 1e6 : 0);
        if (score > bestScore || (score === bestScore && i < best)) {
          best = i;
          bestScore = score;
        }
      }
    }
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
    if (neu.solid) neueBoxen.push(...grundrisse(neu));
  });

  for (const t of doc.neu) {
    const a = bewegt.get(t.id);
    const teil = a ? mitAenderung(teilAusBau(t), a) : teilAusBau(t);
    teile.push(teil);
    if (teil.solid) neueBoxen.push(...grundrisse(teil));
  }

  const rest = entfernteBoxen.length === 0 ? [...blocker] : ohneBlockerVon(blocker, entfernteBoxen);
  const fest = [...rest, ...neueBoxen];
  if (doc.flaechen && doc.flaechen.length > 0) {
    // Auf Häusern, Straßen und im Wasser wächst nichts.
    const wege = teile.filter((t) => t.model.startsWith('road') || istFluss(t)).flatMap(grundrisse);
    for (const s of streuen(doc.flaechen, hoehe, [...fest, ...wege])) {
      if (weg.has(s.id)) continue;
      const a = bewegt.get(s.id);
      const teil = a ? mitAenderung(s, a) : s;
      const g = gruppeVon.get(s.id);
      if (g) teil.gruppe = g;
      teile.push(teil);
      if (teil.solid) fest.push(...grundrisse(teil));
    }
  }
  const verwaist: string[] = [];
  // Gestreute Teile zählen nicht als verwaist: Sie verschwinden auch, wenn dort jetzt ein Haus steht.
  for (const id of weg) if (!bekannt.has(id) && !id.startsWith('s:')) verwaist.push(id);
  for (const b of doc.bewegt) if (!bekannt.has(b.id) && !b.id.startsWith('s:')) verwaist.push(b.id);
  return { teile, blocker: fest, verwaist };
}
