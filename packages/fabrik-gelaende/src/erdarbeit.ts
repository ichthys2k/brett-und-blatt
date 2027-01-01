/*
 * Geländeaufträge abarbeiten (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P9): Arbeiter der Baustellen, die gerade
 * nichts zu tragen haben, graben und schütten. Was zu tun ist und was dabei geschieht, sagt `DigWork` (`nextOrderJob`, `workOrder`);
 * hier steht nur, wer wohin geht und wie lange er braucht.
 *
 * Nichts davon wird gesichert, und am `Fuhrwerk` ändert sich nichts: Aushub liegt sofort im Haufen, und was jemand vom Haufen
 * wegträgt, zählt dort, bis es verschüttet ist. Nach dem Laden gehen alle neu los. Braucht eine Baustelle jemanden, lässt er die
 * Erdarbeit liegen. Nur für den eigenen Stand, nicht für gemeinsame Städte. Rein, ohne React, three und DOM.
 */
import { TICKS_PER_SECOND, type Tick } from '@brett-und-blatt/fabrik';
import { TILE_CELLS, UNITS_PER_WARE, heightAt, type MaterialId } from '@brett-und-blatt/gelaende';
import type { DigWork, OrderJob } from '@brett-und-blatt/graben';
import type { SoilHeap } from '@brett-und-blatt/werkort';
import { MANNSCHAFT, lagerOrt } from './baustellen';
import { ARBEIT_TAKTE, STUFEN, erreicht, istLasttier, standort, wegLaenge, type Arbeiter, type Fuhre, type Ort } from './fuhren';
import type { Works } from './works';

/** Was die Arbeiter vom Graben brauchen. */
export type Boden = Pick<DigWork, 'orders' | 'soil' | 'changes' | 'cm' | 'nextOrderJob' | 'workOrder'>;

interface Gang {
  /** Eigene Kopie; `fuhre` ist sein Weg, `null` = steht dort und wartet. */
  arbeiter: Arbeiter;
  /** Wofür er unterwegs ist; `null` = auf dem Heimweg. */
  job: OrderJob | null;
  /** Haufen, aus dem er trägt, und wie viel davon er noch verschütten will. */
  last: SoilHeap | null;
}

/** Findet niemand etwas zu tun, wird erst nach einer Änderung am Boden oder nach dieser Zeit wieder gesucht. */
const RUHE = 10 * TICKS_PER_SECOND;
/** Nummern der Aushilfen, weit hinter denen im Fuhrwerk. */
const AUSHILFE = 1_000_000_000;

const ladung = ({ stufe }: Arbeiter): number => STUFEN[stufe].ladung * UNITS_PER_WARE;
const gleich = (a: Ort, b: Ort): boolean => a.i === b.i && a.j === b.j;
const key = (i: number, j: number): string => `${i},${j}`;

export class Erdarbeit {
  private readonly gaenge = new Map<number, Gang>();
  /** Stehen an einem Platz noch keine Arbeiter, helfen hier so viele aus, wie die erste Baustelle brächte. */
  private aushilfe: Arbeiter[] = [];
  private ruhe = { changes: -1, bis: 0 };

  constructor(private readonly works: Works, private readonly boden: Boden) {}

  /** Alle Arbeiter, wie man sie sieht: wer gräbt oder Erde trägt, mit seinem Weg im Gelände. */
  get arbeiter(): readonly Arbeiter[] {
    return [...(this.works.fuhrwerk?.arbeiter ?? []), ...this.aushilfe].map((a) => {
      const gang = a.fuhre ? undefined : this.gaenge.get(a.id);
      return gang ? { ...gang.arbeiter, stufe: a.stufe } : a;
    });
  }

  /** Kommt von einem Platz jemand an diesen Rasterpunkt? `null`: Noch trägt niemand (ohne Anlieferung). */
  reicht(i: number, j: number): boolean | null {
    const { fuhrwerk, hills } = this.works;
    if (!fuhrwerk) return null;
    return fuhrwerk.arbeiter.some(({ heim }) => erreicht(heim, { i, j })) || hills.some(({ area }) => erreicht(lagerOrt(area), { i, j }));
  }

  /** Steht er gerade draußen, statt beim Baulager zu warten? */
  draussen(id: number): boolean {
    return this.gaenge.has(id);
  }

  /** Welchen Stoff er gerade trägt. */
  traegt(id: number): MaterialId | null {
    const gang = this.gaenge.get(id);
    return gang?.last && gang.arbeiter.fuhre?.phase === 'bringen' ? gang.last[2] : null;
  }

  get haufen(): readonly SoilHeap[] {
    return this.boden.soil;
  }

  /** Höhe in Metern, auf den Plätzen wie auf gegrabenem Land. */
  heightAt(x: number, z: number): number {
    const { field } = this.works;
    return heightAt({ cm: (i, j) => (field.covers(Math.floor(i / TILE_CELLS), Math.floor(j / TILE_CELLS)) ? field : this.boden).cm(i, j) }, x, z);
  }

  /** Einmal zu jeder vollen Sekunde, nachdem die Baustellen ihre Arbeiter verteilt haben. */
  schritt(tick: Tick): void {
    const { fuhrwerk } = this.works;
    if (!fuhrwerk) return;
    for (const { id, fuhre } of fuhrwerk.arbeiter) if (fuhre) this.gaenge.delete(id);
    for (const gang of this.gaenge.values()) if (gang.arbeiter.fuhre && gang.arbeiter.fuhre.an <= tick) this.komme(gang, tick);
    this.schicke(tick);
  }

  private komme(gang: Gang, tick: Tick): void {
    const { arbeiter, job, last } = gang;
    const { phase, zu } = arbeiter.fuhre!;
    arbeiter.ort = zu;
    arbeiter.fuhre = null;
    if (!job) {
      this.gaenge.delete(arbeiter.id);
      return;
    }
    if (last && phase === 'holen') return this.geh(gang, 'bringen', job, tick, STUFEN[arbeiter.stufe].laden + ARBEIT_TAKTE);
    const done = this.boden.workOrder(job);
    gang.job = gang.last = null;
    if (!last || !done) return;
    // Wer noch etwas dabeihat, geht gleich zum nächsten Loch.
    const rest = last[3] - done.units;
    const next = rest > 0 ? this.suche(arbeiter, [[last[0], last[1], last[2], rest]]) : null;
    if (!next?.from) return;
    gang.job = next;
    gang.last = next.from;
    this.geh(gang, 'bringen', next, tick, ARBEIT_TAKTE);
  }

  private geh({ arbeiter, last }: Gang, phase: Fuhre['phase'], { i, j }: Ort, tick: Tick, dort: number): void {
    const zu = { i, j };
    arbeiter.fuhre = { auftrag: 0, phase, von: arbeiter.ort, zu, menge: last?.[3] ?? 0, ab: tick, an: tick + wegLaenge(arbeiter.ort, zu) * STUFEN[arbeiter.stufe].wiese + dort };
  }

  /** Je Sekunde bricht höchstens einer auf: So kostet auch ein großer Auftrag wenig, und niemand läuft im Gleichschritt. */
  private schicke(tick: Tick): void {
    const { boden, ruhe } = this;
    const offen = boden.orders.filter((o) => !o.done && !o.paused);
    // Ein Gleis reicht von Platz zu Platz: An beiden Enden wird jemand gebraucht.
    this.rufe(offen.flatMap(({ origin, targets }) => (origin === 'rail' ? [targets[0]!, targets.at(-1)!] : [targets[0]!])));
    const sucht = offen.length > 0 && (boden.changes !== ruhe.changes || tick >= ruhe.bis);
    // Wer viel trägt, zuerst: Dann bleibt den Trägern das Graben.
    const freie = [...this.works.fuhrwerk!.arbeiter, ...this.aushilfe]
      .filter(({ id, fuhre }) => !fuhre && !this.gaenge.get(id)?.job)
      .sort((a, b) => ladung(b) - ladung(a) || a.id - b.id);
    // Findet einer nichts, findet auch keiner etwas, der dasselbe kann und vom selben Platz kommt.
    const leer = new Set<string>();
    for (const a of freie) {
      const art = `${istLasttier(a)},${key(a.heim.i, a.heim.j)}`;
      const job = sucht && !leer.has(art) ? this.suche(a, this.unversprochen(a)) : null;
      if (job) return this.beginne(a, job, tick);
      leer.add(art);
      this.schickeHeim(a.id, tick);
    }
    if (sucht) this.ruhe = { changes: boden.changes, bis: tick + RUHE };
  }

  private beginne(a: Arbeiter, job: OrderJob, tick: Tick): void {
    const vorher = this.gaenge.get(a.id);
    const last: SoilHeap | null = job.from ? [job.from[0], job.from[1], job.from[2], Math.min(job.from[3], ladung(a))] : null;
    const gang: Gang = { arbeiter: { ...a, ort: vorher ? standort(vorher.arbeiter, tick) : a.heim, fuhre: null }, job, last };
    this.gaenge.set(a.id, gang);
    if (last) this.geh(gang, 'holen', { i: last[0], j: last[1] }, tick, 0);
    else this.geh(gang, 'arbeiten', job, tick, ARBEIT_TAKTE);
  }

  private schickeHeim(id: number, tick: Tick): void {
    const gang = this.gaenge.get(id);
    if (!gang || gang.arbeiter.fuhre) return;
    if (gleich(gang.arbeiter.ort, gang.arbeiter.heim)) this.gaenge.delete(id);
    else this.geh(gang, 'arbeiten', gang.arbeiter.heim, tick, 0);
  }

  /** Der nächste Handgriff für diesen Arbeiter. Lasttiere tragen nur; gegraben und gefällt wird von Hand. */
  private suche({ id, stufe, heim }: Arbeiter, soil: readonly SoilHeap[]): OrderJob | null {
    const besetzt = new Set([...this.gaenge.values()].flatMap(({ arbeiter, job }) => (job && arbeiter.id !== id ? [key(job.i, job.j)] : [])));
    const traegtNur = istLasttier({ stufe });
    if (traegtNur && soil.length === 0) return null;
    return this.boden.nextOrderJob({ soil, free: (kind, i, j) => (kind === 'dump' || !traegtNur) && !besetzt.has(key(i, j)) && erreicht(heim, { i, j }) });
  }

  /** Was in seiner Reichweite auf Haufen liegt und noch niemand abholen will. */
  private unversprochen({ heim }: Arbeiter): SoilHeap[] {
    return this.boden.soil.flatMap(([i, j, material, units]): SoilHeap[] => {
      if (!erreicht(heim, { i, j })) return [];
      let frei = units;
      for (const { last } of this.gaenge.values()) if (last && last[0] === i && last[1] === j && last[2] === material) frei -= last[3];
      return frei > 0 ? [[i, j, material, frei]] : [];
    });
  }

  /** Aushilfen kommen vom nächsten Platz, solange bis zu einem Auftrag kein Arbeiter aus dem Fuhrwerk reicht. */
  private rufe(orte: readonly Ort[]): void {
    const { works } = this;
    const echte = works.fuhrwerk!.arbeiter;
    const noetig = new Map<number, Ort>();
    for (const ort of orte) {
      if (echte.some(({ heim }) => erreicht(heim, ort))) continue;
      const nah = works.hills.map(({ site, area }) => ({ id: site.id, heim: lagerOrt(area) })).filter(({ heim }) => erreicht(heim, ort))
        .sort((a, b) => wegLaenge(a.heim, ort) - wegLaenge(b.heim, ort) || a.id - b.id)[0];
      if (nah) noetig.set(nah.id, nah.heim);
    }
    const heime = [...noetig.values()];
    this.aushilfe = this.aushilfe.filter(({ id, heim }) => {
      const bleibt = !echte.some((a) => gleich(a.heim, heim)) && (this.gaenge.has(id) || heime.some((h) => gleich(h, heim)));
      if (!bleibt) this.gaenge.delete(id);
      return bleibt;
    });
    for (const [platz, heim] of noetig) {
      if (this.aushilfe.some((a) => gleich(a.heim, heim))) continue;
      MANNSCHAFT.forEach((stufe, n) => this.aushilfe.push({ id: AUSHILFE + platz * MANNSCHAFT.length + n, stufe, heim, ort: heim, fuhre: null }));
    }
  }
}
