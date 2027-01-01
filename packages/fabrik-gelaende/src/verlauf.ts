/*
 * „Zurück“ und „Vor“ im Alleinspiel mit Anlieferung (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P4). Der Ort merkt sich
 * nur, was im Rechenkern steht, und zwar in der Reihenfolge, in der es dort entstand. Eine Baustelle steht nicht darin, und wird sie
 * fertig, käme ihr Haus erst nach allem, was inzwischen gebaut ist. Darum merkt sich hier jeder Handgriff selbst, was ihn umkehrt.
 *
 * Quelle + unterwegs + Baustelle + verbaut bleibt gleich viel: Abgebrochenes geht ins Baulager, Wiederholtes wird neu bezahlt. Ohne
 * Anlieferung gilt weiter `Works.undo`. Rein, ohne React, three und DOM.
 */
import type { Edit } from '@brett-und-blatt/fabrik';
import { abriss, brichBaustelleAb, hindernis, setzeBaustelle, wirdBaustelle, type Baustelle, type Vorhaben } from './baustellen';
import type { Zug } from './echazwerk/zug';
import type { Hill } from './hill';
import { NO_PURSE, around, charge, lacking, refund, type Bill, type Purse } from './shared/cost';
import { billOfEdit, billsOf } from './shared/factory';
import { applyParts, crossingParts, otherEnds, weave, type Crossing, type Part } from './uebergabe';
import type { Works } from './works';

const MERKEN = 200;
const FREE: Bill = { houses: [], belts: 0 };
const PASST_NICHT = 'Das geht nicht mehr: Dort hat sich inzwischen etwas geändert.';

/** Was zu tun ist, um einen Handgriff umzukehren. */
interface Schritt {
  area: number;
  /** Änderung am Rechenkern. */
  edit: Edit | null;
  /** Was derselbe Handgriff auf anderen Plätzen änderte (Bänder über den Rand). Dort kostet nichts etwas. */
  auch?: readonly Part[];
  /** Diese Häuser kommen weg, als offene Baustelle oder schon fertig. Gesucht wird nach der Stelle: Neu gesetzt bekommen sie neue Nummern. */
  weg: readonly Vorhaben[];
  /** Diese Baustellen kommen wieder hin. */
  hin: readonly Vorhaben[];
}

const vorhaben = ({ type, at, ware, recipe }: Vorhaben): Vorhaben => ({ type, at, ware, ...(recipe === undefined ? {} : { recipe }) });

/** Baut nur, wenn das Material reicht, und bucht danach ab, was wirklich entstanden ist. `backOf`: wo danach die Gegenänderung steht. */
export function bezahlt(works: Works, area: number, purse: Purse | null, bill: Bill, act: () => string | null, backOf: (ort: Hill['ort']) => Edit | null): string | null {
  const { site, ort, area: here } = works.hills[area]!;
  const near = around(works, here);
  const reason = (purse && lacking(site, purse, bill, near)) ?? act();
  if (reason !== null || !purse) return reason;
  const back = backOf(ort);
  if (!back) return null;
  const bills = billsOf(site, back);
  refund(site, bills.removed);
  charge(site, purse, bills.built, near);
  return null;
}

export class Verlauf {
  private getan: Schritt[] = [];
  private genommen: Schritt[] = [];

  constructor(private readonly works: Works) {}

  get canUndo(): boolean {
    return this.getan.length > 0;
  }

  /** Baut wie `applyMove`: Was etwas kostet, wird eine Baustelle, und Abreißen bricht offene ab. `null` oder warum es nicht geht. */
  baue(area: number, zug: Zug, purse: Purse | null): string | null {
    const { works } = this;
    const hill = works.hills[area]!;
    if (zug.art === 'haus' && purse && wirdBaustelle(works, zug.type)) {
      const place = hill.foresee(zug.type, zug.feld, zug.ware);
      if (typeof place === 'string') return place;
      const haus = vorhaben({ ...zug, at: place.at });
      const no = setzeBaustelle(works, hill, haus, purse, '');
      if (no === null) this.merke({ area, edit: null, weg: [haus], hin: [] });
      return no;
    }
    const { offen, felder, steht } = zug.art === 'abreissen' ? abriss(hill, zug.felder) : { offen: [], felder: [], steht: true };
    let edit: Edit | null = null;
    const auch: Part[] = [];
    if (steht) {
      const ends = zug.art === 'abreissen' ? otherEnds(works.hills, area, felder) : new Map<number, number[]>();
      const bill: Bill = zug.art === 'haus' ? { houses: [[zug.type, 1]], belts: 0 } : FREE;
      const reason = bezahlt(works, area, purse, bill, () => hill.build(zug.art === 'abreissen' ? { ...zug, felder } : zug), (ort) => ort.gegen);
      if (reason !== null) return reason;
      edit = hill.ort.gegen;
      for (const [other, cells] of ends) {
        const there = works.hills[other]!;
        if (there.build({ art: 'abreissen', felder: cells }) === null) auch.push({ area: other, edit: there.ort.gegen! });
      }
    }
    for (const b of offen) brichBaustelleAb(works, hill, b);
    this.merke({ area, edit, auch, weg: [], hin: offen.map(vorhaben) });
    return null;
  }

  /** Zieht ein Band auf den Platz gegenüber. Es kostet nichts. */
  quere(area: number, crossing: Crossing): string | null {
    const { hills } = this.works;
    const parts = crossingParts(hills, area, crossing);
    if (typeof parts === 'string') return parts;
    const reason = applyParts(hills, parts);
    if (reason === null) this.merke({ area, edit: hills[area]!.ort.gegen, auch: parts.slice(1).map((part) => ({ area: part.area, edit: hills[part.area]!.ort.gegen! })), weg: [], hin: [] });
    return reason;
  }

  /** Gräbt Wasser bis zum Feld. */
  grabe(area: number, cell: number): string | null {
    const hill = this.works.hills[area]!;
    const reason = hill.digDitch(cell);
    if (reason === null) this.merke({ area, edit: hill.ort.gegen, weg: [], hin: [] });
    return reason;
  }

  undo(purse: Purse | null): string | null {
    return this.wende(this.getan, this.genommen, purse, 'Es gibt nichts zurückzunehmen.');
  }

  redo(purse: Purse | null): string | null {
    return this.wende(this.genommen, this.getan, purse, 'Es gibt nichts zu wiederholen.');
  }

  private merke(schritt: Schritt): void {
    this.getan = [...this.getan.slice(1 - MERKEN), schritt];
    this.genommen.length = 0;
    weave(this.works);
  }

  private wende(von: Schritt[], nach: Schritt[], purse: Purse | null, leer: string): string | null {
    const schritt = von.at(-1);
    if (!schritt) return leer;
    const { site, area } = this.works.hills[schritt.area]!;
    // Fehlt nur Material, bleibt der Schritt aufgehoben. Passt er nicht mehr, fällt er weg.
    const short = purse && schritt.edit && lacking(site, purse, billOfEdit(schritt.edit), around(this.works, area));
    if (short) return short;
    von.pop();
    const gegen = this.kehreUm(schritt, purse);
    if (typeof gegen === 'string') return gegen;
    nach.push(gegen);
    return null;
  }

  /** Führt den Schritt aus; zurück kommt, was ihn seinerseits umkehrt, oder der Grund, warum nichts geschah. */
  private kehreUm({ area, edit, auch = [], weg, hin }: Schritt, purse: Purse | null): Schritt | string {
    const { works } = this;
    const hill = works.hills[area]!;
    const offen: Baustelle[] = [];
    const fertig: number[] = [];
    for (const { type, at } of weg) {
      const b = hill.baustelleAt(at);
      const haus = hill.site.buildings.get(hill.site.owner[at]!);
      if (b?.type === type && b.at === at) offen.push(b);
      else if (haus?.type.id === type && haus.at === at) fertig.push(haus.id);
      else return PASST_NICHT;
    }
    for (const haus of hin) {
      const no = hindernis(hill, haus);
      if (no) return no;
    }

    let back: Edit | null = null;
    const change = fertig.length > 0 ? { ...edit, removeBuildings: [...(edit?.removeBuildings ?? []), ...fertig] } : edit;
    if (change) {
      const reason = bezahlt(works, area, purse, billOfEdit(change), () => {
        const done = hill.revert(change);
        if (typeof done === 'string') return done;
        back = done.back;
        return null;
      }, () => back);
      if (reason !== null) return reason;
    }
    const drueben = auch.flatMap((part): Part[] => {
      const done = works.hills[part.area]!.revert(part.edit);
      return typeof done === 'string' || !done.back ? [] : [{ area: part.area, edit: done.back }];
    });
    weave(works);
    for (const b of offen) brichBaustelleAb(works, hill, b);
    // Was der zurückgeholte Nachbar nun doch verhindert, bleibt weg; sein Material liegt schon im Baulager.
    const gesetzt = hin.filter((haus) => setzeBaustelle(works, hill, haus, purse ?? NO_PURSE, '') === null);
    return { area, edit: back, auch: drueben, weg: gesetzt, hin: offen.map(vorhaben) };
  }
}
