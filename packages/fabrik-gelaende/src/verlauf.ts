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
import type { Works } from './works';

const MERKEN = 200;
const FREE: Bill = { houses: [], belts: 0 };
const PASST_NICHT = 'Das geht nicht mehr: Dort hat sich inzwischen etwas geändert.';

/** Was zu tun ist, um einen Handgriff umzukehren. */
interface Schritt {
  area: number;
  /** Änderung am Rechenkern. */
  edit: Edit | null;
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
    if (steht) {
      const bill: Bill = zug.art === 'haus' ? { houses: [[zug.type, 1]], belts: 0 } : FREE;
      const reason = bezahlt(works, area, purse, bill, () => hill.build(zug.art === 'abreissen' ? { ...zug, felder } : zug), (ort) => ort.gegen);
      if (reason !== null) return reason;
      edit = hill.ort.gegen;
    }
    for (const b of offen) brichBaustelleAb(works, hill, b);
    this.merke({ area, edit, weg: [], hin: offen.map(vorhaben) });
    return null;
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
  private kehreUm({ area, edit, weg, hin }: Schritt, purse: Purse | null): Schritt | string {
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
    for (const b of offen) brichBaustelleAb(works, hill, b);
    // Was der zurückgeholte Nachbar nun doch verhindert, bleibt weg; sein Material liegt schon im Baulager.
    const gesetzt = hin.filter((haus) => setzeBaustelle(works, hill, haus, purse ?? NO_PURSE, '') === null);
    return { area, edit: back, weg: gesetzt, hin: offen.map(vorhaben) };
  }
}
