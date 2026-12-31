/*
 * Baustellen (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P2): Mit Anlieferung (`Works.fuhrwerk`) steht ein Haus, das
 * etwas kostet, nicht sofort. Träger und Lasttiere (`fuhren.ts`) holen das Material dort, woraus sonst bezahlt wird; ist alles da,
 * wird gebaut. Bis dahin sind die Felder gesperrt (`Hill.plot`), der Rechenkern weiß nichts davon.
 *
 * Quelle + unterwegs + Baustelle bleibt immer gleich viel. Nur ganze Zahlen und feste Reihenfolgen. Rein, ohne React, three und DOM.
 */
import { BUILDINGS, TICKS_PER_SECOND, WARES, changeStock, takeOutStore, type Site, type WareId } from '@brett-und-blatt/fabrik';
import { CELL_M, UNITS_PER_WARE, inRegion } from '@brett-und-blatt/gelaende';
import { GRUENDE } from './echazwerk/zug';
import { bestelle, erreicht, geliefert, neuesFuhrwerk, stelleEin, verteile, ziehZurueck, zuerst, type Fuhrwerk, type Last, type Ort, type Quellen, type StufeNr, type Tragen, type Waren, type Ziele } from './fuhren';
import type { Area, Hill } from './hill';
import { counted } from './projectWork';
import { around, priceOf, type Purse } from './shared/cost';
import { needsSample, tradeWare } from './trade';
import type { Works } from './works';

/** Womit die Lasttiere anfangen: Esel. */
const LASTTIER: StufeNr = 3;
/** Wer in einem Umkreis arbeitet, in dem noch niemand ist. */
export const MANNSCHAFT: readonly StufeNr[] = [1, 1, LASTTIER, LASTTIER];

/** Ein Haus, wie es der Zug `house` nennt. */
export interface Vorhaben {
  type: number;
  /** Feld seiner Ecke oben links. */
  at: number;
  ware: number;
  recipe?: number;
}

export interface Baustelle extends Vorhaben {
  id: number;
  /** Was beim Setzen aus dem Beutel kam. Was die Träger bringen, zählt die Bestellung (`gebracht`). */
  da: Waren;
  /** Bestellung im Fuhrwerk; 0 = es fehlte nichts. */
  bestellung: number;
  /** Wer sie gesetzt hat; leer außer in der öffentlichen Stadt. */
  owner: string;
  /** Warum das Haus nicht steht, obwohl alles da ist. */
  grund: string | null;
}

/** Schaltet die Anlieferung ein. Was schon steht, bleibt stehen. */
export function starteAnlieferung(works: Works): void {
  works.fuhrwerk ??= neuesFuhrwerk(works.hills[0]!.site.tick);
}

// ---------------------------------------------------------------- Orte

/** Wo das Baulager eines Platzes liegt und seine Arbeiter warten: in der Mitte der Baufläche. Berechnet, nicht gespeichert. */
export const lagerOrt = ({ origin, side }: Area): Ort => ({ i: origin.i + Math.floor(side / CELL_M / 2), j: origin.j + Math.floor(side / CELL_M / 2) });

/** Rasterpunkt in der Mitte eines Hauses. */
export function hausOrt({ origin, side }: Area, type: number, at: number): Ort {
  const { width, height } = BUILDINGS[type]!;
  const punkt = (feld: number, breite: number): number => Math.floor((feld * 2 + breite) / (CELL_M * 2));
  return { i: origin.i + punkt(at % side, width), j: origin.j + punkt(Math.floor(at / side), height) };
}

const platzAn = (works: Works, { i, j }: Ort): Hill | undefined => works.hills.find(({ area }) => inRegion(area.region, i, j));

/** Baulager und Lager, wie sie beim Bezahlen an die Reihe kommen: erst der eigene Platz, dann die Nachbarschaft (`around`). */
function quellenVon(works: Works): Quellen {
  /** `ids`: 0 = Baulager, sonst Lagerhaus. Steht ein Lager genau auf dem Baulager, sind beide eine Quelle. */
  const liegt = new Map<string, { site: Site; ids: number[] }>();
  const jePlatz = new Map<number, Ort[]>();
  const key = ({ i, j }: Ort): string => `${i},${j}`;
  for (const { site, area } of works.hills) {
    const orte: Ort[] = [];
    const lager = [...site.buildings.values()].filter((b) => b.type.kind === 'store').sort((a, b) => a.id - b.id);
    for (const [id, ort] of [[0, lagerOrt(area)] as const, ...lager.map((b) => [b.id, hausOrt(area, b.type.id, b.at)] as const)]) {
      const schon = liegt.get(key(ort));
      if (schon) schon.ids.push(id);
      else {
        liegt.set(key(ort), { site, ids: [id] });
        orte.push(ort);
      }
    }
    jePlatz.set(site.id, orte);
  }
  const menge = (site: Site, id: number, ware: WareId): number => Math.max(0, id === 0 ? site.stock[ware]! : site.buildings.get(id)!.input[ware]!);
  const reihen = new Map<Hill, readonly Ort[]>();
  return {
    orte({ nach }: Tragen) {
      const hill = platzAn(works, nach);
      if (!hill) return [];
      let reihe = reihen.get(hill);
      if (!reihe) reihen.set(hill, (reihe = [hill.site, ...around(works, hill.area)].flatMap((site) => jePlatz.get(site.id)!)));
      return reihe;
    },
    vorrat(ort: Ort, last: Last) {
      const quelle = liegt.get(key(ort));
      return quelle && 'ware' in last ? quelle.ids.reduce((n, id) => n + menge(quelle.site, id, last.ware), 0) * UNITS_PER_WARE : 0;
    },
    nimm(ort: Ort, last: Last, einheiten: number) {
      const { site, ids } = liegt.get(key(ort))!;
      const { ware } = last as { ware: WareId };
      let offen = einheiten / UNITS_PER_WARE;
      for (const id of ids) {
        const n = Math.min(offen, menge(site, id, ware));
        if (n <= 0) continue;
        if (id === 0) changeStock(site, ware, -n);
        else takeOutStore(site, id, ware, n);
        offen -= n;
      }
    },
    gib(ort: Ort, last: Last, einheiten: number) {
      const site = platzAn(works, ort)?.site;
      if (site && 'ware' in last) changeStock(site, last.ware, einheiten / UNITS_PER_WARE);
    },
  };
}

/** Alle Fuhren gehören zu Bestellungen; Arbeit im Gelände schließt erst P9 an. */
const KEINE_ZIELE: Ziele = { gib: () => {}, arbeite: () => {} };

// ---------------------------------------------------------------- Setzen und abbrechen

/** Was dem Haus genau auf diesem Feld im Weg steht, sonst `null`. Ausweichen würde es an eine andere Stelle setzen. */
export function hindernis(hill: Hill, { type, at, ware }: Vorhaben): string | null {
  const place = hill.foresee(type, at, ware);
  if (typeof place === 'string') return place;
  return place.at === at ? null : GRUENDE.occupied;
}

/** Wird aus diesem Haus zuerst eine Baustelle? Kostenloses steht immer sofort. */
export const wirdBaustelle = (works: Works, type: number): boolean => works.fuhrwerk !== null && priceOf(type).length > 0;

/** Legt die Baustelle an: Was im Beutel ist, liegt gleich dort, der Rest wird bestellt. `null` oder warum es nicht geht. */
export function setzeBaustelle(works: Works, hill: Hill, haus: Vorhaben, purse: Purse, owner: string): string | null {
  const werk = works.fuhrwerk!;
  const no = hindernis(hill, haus);
  if (no) return no;
  const probe = haus.recipe === undefined ? null : tradeWare(haus.recipe);
  if (probe !== null && !works.samples.includes(probe)) return needsSample(probe);
  const da: Waren = {};
  const fehlt: Waren = {};
  for (const [ware, n] of priceOf(haus.type)) {
    const { key } = WARES[ware]!;
    const taken = purse.take(key, n);
    if (taken > 0) da[key] = taken;
    if (taken < n) fehlt[key] = n - taken;
  }
  const ort = hausOrt(hill.area, haus.type, haus.at);
  const id = werk.naechste++;
  const bestellung = Object.keys(fehlt).length > 0 ? bestelle(werk, ort, fehlt) : 0;
  const { type, at, ware, recipe } = haus;
  hill.baustellen = [...hill.baustellen, { id, type, at, ware, ...(recipe === undefined ? {} : { recipe }), da, bestellung, owner, grund: null }];
  if (!werk.arbeiter.some(({ heim }) => erreicht(heim, ort))) for (const stufe of MANNSCHAFT) stelleEin(werk, stufe, lagerOrt(hill.area));
  return null;
}

/** Räumt die Baustelle weg. Was dort liegt oder unterwegs ist, kommt ins Baulager des Platzes. */
export function brichBaustelleAb(works: Works, hill: Hill, baustelle: Baustelle): void {
  hill.baustellen = hill.baustellen.filter((b) => b !== baustelle);
  for (const waren of [baustelle.da, ziehZurueck(works.fuhrwerk!, baustelle.bestellung)]) {
    for (const { id, key } of WARES) if (waren[key]) changeStock(hill.site, id, waren[key]);
  }
}

export const BAUSTELLE_WEG = 'Diese Baustelle gibt es nicht mehr.';

/** „Zuerst bauen“: Die Träger nehmen diese Baustelle vor den anderen. `null` oder warum es nicht geht. */
export function eile(works: Works, hill: Hill, id: number): string | null {
  const baustelle = hill.baustellen.find((b) => b.id === id);
  if (!baustelle) return BAUSTELLE_WEG;
  zuerst(works.fuhrwerk!, baustelle.bestellung);
  return null;
}

export const eilt = (werk: Fuhrwerk, { bestellung }: Baustelle): boolean =>
  bestellung !== 0 && werk.auftraege.some((a) => a.art === 'tragen' && a.bestellung === bestellung && a.prio === 2);

/** Warum hier nichts mehr kommt oder das Haus trotz allem nicht steht; `null`, solange es vorangeht. Ändert nichts. */
export function warumWartet(works: Works, baustelle: Baustelle): string | null {
  if (baustelle.grund !== null) return baustelle.grund;
  const { auftraege, arbeiter } = works.fuhrwerk!;
  const quellen = quellenVon(works);
  const fehlt = auftraege.flatMap((a) => {
    if (a.art !== 'tragen' || !('ware' in a.last) || baustelle.bestellung === 0 || a.bestellung !== baustelle.bestellung || a.da >= a.menge) return [];
    if (arbeiter.some(({ fuhre }) => fuhre?.auftrag === a.id) || quellen.orte(a).some((ort) => quellen.vorrat(ort, a.last) > 0)) return [];
    return [WARES[a.last.ware]!.name];
  });
  return fehlt.length > 0 ? `Es fehlt ${fehlt.join(' und ')} im Lager.` : null;
}

/** Je Ware des Preises, wie viel schon auf der Baustelle liegt und wie viel es braucht. */
export function gebracht(werk: Fuhrwerk, { type, da, bestellung }: Baustelle): { ware: WareId; da: number; braucht: number }[] {
  const geholt = geliefert(werk, bestellung);
  return priceOf(type).map(([ware, braucht]) => {
    const { key } = WARES[ware]!;
    return { ware, da: (da[key] ?? 0) + (geholt[key] ?? 0), braucht };
  });
}

// ---------------------------------------------------------------- Laufen

/**
 * Schickt die Arbeiter bis zum Takt der Fabrik weiter und baut zu jeder vollen Sekunde, wofür alles da ist. Aufzurufen zu jeder
 * vollen Sekunde und vor jedem Zug. `true`, wenn ein Haus dazukam.
 */
export function beliefere(works: Works): boolean {
  const werk = works.fuhrwerk;
  if (!werk) return false;
  const { tick } = works.hills[0]!.site;
  if (tick <= werk.tick) return false;
  verteile(werk, tick, quellenVon(works), KEINE_ZIELE);
  // Dazwischen nie: Sonst hinge der Zeitpunkt daran, in welchen Schritten ein Gerät rechnet.
  if (tick % TICKS_PER_SECOND !== 0) return false;
  const fertig = works.hills.flatMap((hill) => hill.baustellen.filter((b) => gebracht(werk, b).every(({ da, braucht }) => da >= braucht)).map((b) => ({ hill, b })));
  if (fertig.length === 0) return false;
  return counted(works.hills, () => fertig.filter(({ hill, b }) => baue(works, werk, hill, b)).length > 0, () => null);
}

/** Stellt das Haus hin und verbaut das Material. Geht es nicht, bleibt die Baustelle mit dem Grund stehen. */
function baue(works: Works, werk: Fuhrwerk, hill: Hill, baustelle: Baustelle): boolean {
  const { type, at, ware, recipe } = baustelle;
  const vorher = hill.baustellen;
  hill.baustellen = vorher.filter((b) => b !== baustelle);
  const grund = hindernis(hill, baustelle) ?? hill.build({ art: 'haus', type, feld: at, ware, ...(recipe === undefined ? {} : { recipe }) });
  if (grund !== null) {
    hill.baustellen = vorher;
    baustelle.grund = grund;
    return false;
  }
  works.builders.note(hill.site, hill.ort.gegen!, baustelle.owner, false);
  ziehZurueck(werk, baustelle.bestellung);
  return true;
}
