/*
 * Baustellen (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P2): Mit Anlieferung (`Works.fuhrwerk`) steht ein Haus, das
 * etwas kostet, nicht sofort. Träger und Lasttiere (`fuhren.ts`) holen das Material dort, woraus sonst bezahlt wird; ist alles da,
 * wird gebaut. Bis dahin sind die Felder gesperrt (`Hill.plot`), der Rechenkern weiß nichts davon.
 *
 * In der öffentlichen Stadt holen die Träger nur aus dem Anteil und den Lagern der Person, die gesetzt hat (`owner`, `shares.ts`).
 *
 * Quelle + unterwegs + Baustelle bleibt immer gleich viel. Nur ganze Zahlen und feste Reihenfolgen. Rein, ohne React, three und DOM.
 */
import { BUILDINGS, RECIPES, TICKS_PER_SECOND, WARE, WARES, advanceFactory, changeStock, isHandover, putInStore, storeRoom, takeOutStore, takeFromStore, type SavedFactory, type Site, type Tick, type WareId, type WareKey } from '@brett-und-blatt/fabrik';
import { CELL_M, UNITS_PER_WARE, inRegion } from '@brett-und-blatt/gelaende';
import { GRUENDE } from './echazwerk/zug';
import { bestelle, bestellt, bringeOhneWege, erreicht, geliefert, istLasttier, legeHin, naechsteStufe, neuesFuhrwerk, readFuhrwerk, stelleEin, verteile, wegLaenge, ziehZurueck, zuerst, type Arbeiter, type Fuhrwerk, type Last, type Ort, type Quellen, type StufeNr, type Tragen, type Waren, type Ziele } from './fuhren';
import type { Area, Hill } from './hill';
import { counted } from './projectWork';
import { around, lackingGoods, list, pay, priceOf, upgradePrice, type Price, type Purse } from './shared/cost';
import { needsSample, tradeWare } from './trade';
import { MAX_RAILS, railTravel } from './rails';
import { planStores, type CityPlan } from './railPlans';
import type { StoreRef, Works } from './works';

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
  /** Was beim Setzen gleich da war, aus dem Beutel. Was die Träger bringen, zählt die Bestellung (`gebracht`). */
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

/** Führt `run` aus, als gehörte das Baulager `owner`; ohne Kennung gehört es allen. */
const alsOwner = <T>({ shares }: Works, site: Site, owner: string, run: () => T): T => (owner ? shares.during(site, owner, run) : run());

/** Baulager und Lager, wie sie beim Bezahlen an die Reihe kommen: erst der eigene Platz, dann die Nachbarschaft (`around`). */
function quellenVon(works: Works): Quellen {
  /** `ids`: 0 = Baulager, sonst Lagerhaus. Steht ein Lager genau auf dem Baulager, sind beide eine Quelle. */
  const liegt = new Map<string, { site: Site; ids: number[] }>();
  const jePlatz = new Map<number, Ort[]>();
  const key = ({ i, j }: Ort): string => `${i},${j}`;
  for (const { site, area } of works.hills) {
    const orte: Ort[] = [];
    const lager = [...site.buildings.values()].filter((b) => b.type.kind === 'store' && !isHandover(b.type)).sort((a, b) => a.id - b.id);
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
  const owners = new Map([
    ...works.hills.flatMap(({ baustellen }) => baustellen.map((b) => [b.bestellung, b.owner] as const)),
    ...works.plans.flatMap(({ work, owner }) => (work ? [[work.order, owner] as const] : [])),
  ]);
  const wem = ({ bestellung }: Tragen): string => owners.get(bestellung) ?? '';
  const menge = (site: Site, id: number, ware: WareId, owner: string): number => {
    if (id === 0) return Math.max(0, (owner ? works.shares.of(site, owner) : site.stock)[ware]!);
    return owner && works.builders.house(site.id, id) !== owner ? 0 : Math.max(0, site.buildings.get(id)!.input[ware]!);
  };
  const reihen = new Map<Hill, readonly Ort[]>();
  return {
    wem,
    orte({ nach }: Tragen) {
      const hill = platzAn(works, nach);
      if (!hill) return [];
      let reihe = reihen.get(hill);
      if (!reihe) reihen.set(hill, (reihe = [hill.site, ...around(works, hill.area)].flatMap((site) => jePlatz.get(site.id)!)));
      return reihe;
    },
    vorrat(ort: Ort, last: Last, auftrag: Tragen) {
      const quelle = liegt.get(key(ort));
      return quelle && 'ware' in last ? quelle.ids.reduce((n, id) => n + menge(quelle.site, id, last.ware, wem(auftrag)), 0) * UNITS_PER_WARE : 0;
    },
    nimm(ort: Ort, last: Last, einheiten: number, auftrag: Tragen) {
      const { site, ids } = liegt.get(key(ort))!;
      const { ware } = last as { ware: WareId };
      const owner = wem(auftrag);
      let offen = einheiten / UNITS_PER_WARE;
      for (const id of ids) {
        const n = Math.min(offen, menge(site, id, ware, owner));
        if (n <= 0) continue;
        if (id === 0) alsOwner(works, site, owner, () => changeStock(site, ware, -n));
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

/** Alle Fuhren gehören zu Bestellungen; Arbeit im Gelände steht nie im Fuhrwerk (`erdarbeit.ts`). */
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
  const id = werk.naechste++;
  const material = decke(werk, hill, haus, (key, n) => purse.take(key, n));
  const { type, at, ware, recipe } = haus;
  hill.baustellen = [...hill.baustellen, { id, type, at, ware, ...(recipe === undefined ? {} : { recipe }), ...material, owner, grund: null }];
  stelleMannschaft(werk, hill, hausOrt(hill.area, type, at));
  return null;
}

/** Legt hin, was `nimm` für den Preis hergibt, und bestellt den Rest. */
function decke(werk: Fuhrwerk, { area }: Hill, { type, at }: Vorhaben, nimm: (key: WareKey, n: number) => number): Pick<Baustelle, 'da' | 'bestellung'> {
  const da: Waren = {};
  const fehlt: Waren = {};
  for (const [ware, n] of priceOf(type)) {
    const { key } = WARES[ware]!;
    const taken = nimm(key, n);
    if (taken > 0) da[key] = taken;
    if (taken < n) fehlt[key] = n - taken;
  }
  return { da, bestellung: Object.keys(fehlt).length > 0 ? bestelle(werk, hausOrt(area, type, at), fehlt) : 0 };
}

/** Kommt noch niemand bis hierher, kommen neue Arbeiter dazu. */
function stelleMannschaft(werk: Fuhrwerk, { area }: Hill, ort: Ort): void {
  if (!werk.arbeiter.some(({ heim }) => erreicht(heim, ort))) for (const stufe of MANNSCHAFT) stelleEin(werk, stufe, lagerOrt(area));
}

function insBaulager(site: Site, waren: Waren): void {
  for (const { id, key } of WARES) if (waren[key]) changeStock(site, id, waren[key]);
}

/** Räumt die Baustelle weg. Was dort liegt oder unterwegs ist, kommt ins Baulager des Platzes, öffentlich zum Anteil der Person, die gesetzt hat. */
export function brichBaustelleAb(works: Works, hill: Hill, baustelle: Baustelle): void {
  hill.baustellen = hill.baustellen.filter((b) => b !== baustelle);
  const waren = ziehZurueck(works.fuhrwerk!, baustelle.bestellung);
  alsOwner(works, hill.site, baustelle.owner, () => {
    insBaulager(hill.site, baustelle.da);
    insBaulager(hill.site, waren);
  });
}

/** Die offenen Baustellen einer Person der öffentlichen Stadt. */
export const baustellenVon = ({ hills }: Works, owner: string): number =>
  hills.reduce((n, { baustellen }) => n + baustellen.filter((b) => b.owner === owner).length, 0);

/** `owner` gehört nicht mehr dazu: Die offenen Baustellen fallen weg, denn beliefern oder abbrechen könnte sie niemand mehr. */
export function vergissBaustellen(works: Works, owner: string): void {
  for (const hill of works.hills) for (const b of hill.baustellen) if (b.owner === owner) brichBaustelleAb(works, hill, b);
}

/** Teilt die Felder eines Abrisses: offene Baustellen darauf und die übrigen Felder. `steht`: Es gibt auch etwas Fertiges abzureißen, oder gar nichts. */
export function abriss(hill: Hill, cells: readonly number[]): { offen: Baustelle[]; felder: number[]; steht: boolean } {
  const { owner, lanes } = hill.site;
  const offen = [...new Set(cells.flatMap((cell) => hill.baustelleAt(cell) ?? []))];
  const felder = cells.filter((cell) => !hill.baustelleAt(cell));
  return { offen, felder, steht: offen.length === 0 || felder.some((cell) => owner[cell] || lanes[cell * 2] || lanes[cell * 2 + 1]) };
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

/** Die Lasttiere, die bis zu diesem Platz arbeiten, der Nummer nach. Auch Tiere eines Nachbarplatzes können dabei sein. */
export function lasttiereAn({ fuhrwerk }: Works, { area }: Hill): Arbeiter[] {
  return (fuhrwerk?.arbeiter ?? []).filter((a) => istLasttier(a) && erreicht(a.heim, lagerOrt(area))).sort((a, b) => a.id - b.id);
}

/**
 * Wertet ein Lasttier auf, bezahlt wie ein Haus auf diesem Platz. Es behält, was es gerade trägt. `stufe` nennt, was die Person
 * gesehen hat, damit zwei gleichzeitige Züge nicht zweimal aufwerten. Ohne `purse` kostet es nichts, und jede Stufe ist erlaubt: So
 * nimmt die Leitung einer Stadt zurück. `null` oder warum es nicht geht.
 */
export function werteAuf(works: Works, hill: Hill, id: number, stufe: StufeNr, purse: Purse | undefined): string | null {
  const tier = lasttiereAn(works, hill).find((a) => a.id === id);
  if (!tier) return 'Dieses Lasttier arbeitet hier nicht.';
  if (purse) {
    if (naechsteStufe(tier.stufe) !== stufe) return 'Dieses Lasttier ist inzwischen schon aufgewertet.';
    const [preis, near] = [upgradePrice(stufe), around(works, hill.area)];
    const short = lackingGoods(hill.site, purse, preis, near);
    if (short) return short;
    pay(hill.site, purse, preis, near);
  }
  tier.stufe = stufe;
  return null;
}

/** Warum hier nichts mehr kommt oder das Haus trotz allem nicht steht; `null`, solange es vorangeht. Ändert nichts. */
export function warumWartet(works: Works, baustelle: Baustelle): string | null {
  if (baustelle.grund !== null) return baustelle.grund;
  return fehltImLager(works, baustelle.bestellung);
}

/** Was zu dieser Bestellung gerade niemand bringen kann, weil es nirgends liegt; `null`, solange es vorangeht. Ändert nichts. */
export function fehltImLager(works: Works, bestellung: number): string | null {
  const { auftraege, arbeiter } = works.fuhrwerk!;
  const quellen = quellenVon(works);
  const fehlt = auftraege.flatMap((a) => {
    if (a.art !== 'tragen' || !('ware' in a.last) || bestellung === 0 || a.bestellung !== bestellung || a.da >= a.menge) return [];
    if (arbeiter.some(({ fuhre }) => fuhre?.auftrag === a.id) || quellen.orte(a).some((ort) => quellen.vorrat(ort, a.last, a) > 0)) return [];
    return [WARES[a.last.ware]!.name];
  });
  return fehlt.length > 0 ? `Es fehlt ${list(fehlt)} im Lager.` : null;
}

/** Je Ware des Preises, wie viel schon auf der Baustelle liegt und wie viel es braucht. */
export function gebracht(werk: Fuhrwerk, { type, da, bestellung }: Baustelle): { ware: WareId; da: number; braucht: number }[] {
  const geholt = geliefert(werk, bestellung);
  return priceOf(type).map(([ware, braucht]) => {
    const { key } = WARES[ware]!;
    return { ware, da: (da[key] ?? 0) + (geholt[key] ?? 0), braucht };
  });
}

// ---------------------------------------------------------------- Gleise

/** Eine Bestellung für ein Gleis. Wofür sie ist, weiß nur, wer die Planungen kennt (`railGoods.ts` in der Web-App). */
export interface GleisBestellung {
  id: number;
  nach: Ort;
  braucht: Waren;
}

/** Jedes Gleis braucht Schienen; daran sind seine Bestellungen auch nach dem Laden zu erkennen. */
export function gleisBestellungen({ fuhrwerk, hills }: Works): GleisBestellung[] {
  if (!fuhrwerk) return [];
  const haeuser = new Set(hills.flatMap(({ baustellen }) => baustellen.map((b) => b.bestellung)));
  const orte = new Map(fuhrwerk.auftraege.flatMap((o) => (o.art === 'tragen' && o.bestellung !== 0 && !haeuser.has(o.bestellung) ? [[o.bestellung, o.nach] as const] : [])));
  return [...orte].map(([id, nach]) => ({ id, nach, braucht: bestellt(fuhrwerk, id) })).filter(({ braucht }) => (braucht[WARES[WARE.rail]!.key] ?? 0) > 0);
}

/** Wohin Bestellungen für dieses Lager gehen; `null`, wenn es weg ist. */
export function lieferOrt(works: Works, ref: StoreRef): Ort | null {
  const lager = works.store(ref);
  return lager && hausOrt(works.hills[ref.area]!.area, lager.type.id, lager.at);
}

/**
 * Bestellt Material für ein Gleis an ein Lager: Was im Beutel ist, liegt gleich dort. Häuser gehen vor. Zurück kommt die Nummer der
 * Bestellung oder warum es nicht geht.
 */
export function bestelleGleis(works: Works, ref: StoreRef, waren: Waren, purse: Purse): number | string {
  const ort = lieferOrt(works, ref);
  if (!works.fuhrwerk || !ort) return 'Hier fehlt das Lager für das Material.';
  const id = bestelle(works.fuhrwerk, ort, waren, 0);
  legeHin(works.fuhrwerk, id, (key, n) => purse.take(key, n));
  stelleMannschaft(works.fuhrwerk, works.hills[ref.area]!, ort);
  return id;
}

/** Löst eine Bestellung für ein Gleis auf: Geliefertes und Getragenes kommt ins Baulager, öffentlich zum Anteil von `owner`. Ist der Platz weg, in das des nächsten. */
export function gibGleisZurueck(works: Works, { id, nach }: Pick<GleisBestellung, 'id' | 'nach'>, owner = ''): void {
  const waren = ziehZurueck(works.fuhrwerk!, id);
  const weit = ({ area }: Hill): number => wegLaenge(lagerOrt(area), nach);
  const hill = platzAn(works, nach) ?? [...works.hills].sort((a, b) => weit(a) - weit(b) || a.site.id - b.site.id)[0]!;
  alsOwner(works, hill.site, owner, () => insBaulager(hill.site, waren));
}

/** Wohin das Material eines abgebauten Gleises käme: ins Lager am Anfang, der Rest ins Baulager dort. Ändert nichts. */
export function gleisRueckgabe(works: Works, ref: StoreRef, waren: Waren): { lager: Price; baulager: Price } {
  const { site } = works.hills[ref.area]!;
  const lager: [WareId, number][] = [];
  const baulager: [WareId, number][] = [];
  let belegt = 0;
  for (const { id, key } of WARES) {
    const n = waren[key] ?? 0;
    if (!Number.isInteger(n) || n <= 0) continue;
    const passt = Math.min(n, Math.max(0, storeRoom(site, ref.id, id) - belegt));
    belegt += passt;
    if (passt > 0) lager.push([id, passt]);
    if (n > passt) baulager.push([id, n - passt]);
  }
  return { lager, baulager };
}

/** Gibt das verbaute Material eines abgebauten Gleises zurück, wie `gleisRueckgabe` es sagt. */
export function gibVerbautesZurueck(works: Works, ref: StoreRef, waren: Waren): void {
  const { lager, baulager } = gleisRueckgabe(works, ref, waren);
  const { site } = works.hills[ref.area]!;
  for (const [ware, n] of lager) putInStore(site, ref.id, ware, n);
  for (const [ware, n] of baulager) changeStock(site, ware, n);
}

/** Wem das Material eines Gleises gehört: wer das Lager am Anfang gebaut hat, auch wenn es nicht mehr steht. Leer außer in der öffentlichen Stadt. */
const besitzer = (works: Works, { area, id }: StoreRef): string => works.builders.house(works.hills[area]!.site.id, id) ?? '';

/** Wie `gibVerbautesZurueck` in einer gemeinsamen Stadt: Was nicht ins Lager passt, kommt zum Anteil der Person, der es gehört. */
export const gibInStadtZurueck = (works: Works, ref: StoreRef, waren: Waren): void =>
  alsOwner(works, works.hills[ref.area]!.site, besitzer(works, ref), () => gibVerbautesZurueck(works, ref, waren));

/** Das Gegenstück, wenn die Leitung einen Abbau zurücknimmt: Das Material geht wieder in das Gleis, soweit es noch dort liegt. */
export function verbaueWieder(works: Works, ref: StoreRef, waren: Waren): void {
  const { site } = works.hills[ref.area]!;
  alsOwner(works, site, besitzer(works, ref), () => {
    for (const { id, key } of WARES) {
      const n = waren[key] ?? 0;
      if (n <= 0) continue;
      const rest = Math.min(n - (works.store(ref) ? takeFromStore(site, ref.id, id, n) : 0), Math.max(0, site.stock[id]!));
      if (rest > 0) changeStock(site, id, -rest);
    }
  });
}

/** Nimmt eine Planung der gemeinsamen Stadt weg; was dafür geliefert oder unterwegs ist, geht zurück. */
export function verwerfeGleis(works: Works, plan: CityPlan): void {
  works.plans = works.plans.filter((p) => p !== plan);
  if (!plan.work || !works.fuhrwerk) return;
  const order = gleisBestellungen(works).find(({ id }) => id === plan.work!.order);
  if (order) gibGleisZurueck(works, order, plan.owner);
}

/** `owner` gehört nicht mehr dazu: Die offenen Planungen fallen weg. */
export function vergissPlanungen(works: Works, owner: string): void {
  for (const plan of works.plans) if (plan.owner === owner) verwerfeGleis(works, plan);
}

/** Verlegt, wofür alles Material da ist. Fehlt ein Lager oder sind es schon zu viele Gleise, wartet die Planung. */
function verlegeFertige(works: Works, werk: Fuhrwerk): boolean {
  let done = false;
  for (const plan of works.plans) {
    if (!plan.work || works.rails.length >= MAX_RAILS) continue;
    const { ware, order } = plan.work;
    const [da, braucht] = [geliefert(werk, order), bestellt(werk, order)];
    const ends = planStores(works, plan);
    if (!ends || !WARES.every(({ key }) => (da[key] ?? 0) >= (braucht[key] ?? 0))) continue;
    const travel = railTravel(plan.track);
    if (!travel || works.addRail(ends.from, ends.to, ware, travel, plan.track, da) !== null) continue;
    ziehZurueck(werk, order);
    works.plans = works.plans.filter((p) => p !== plan);
    done = true;
  }
  return done;
}

/**
 * Bringt nach dem Laden Planungen und ihre Bestellungen zusammen. Ohne Platz fällt eine Planung weg; ohne lesbare Bestellung ist sie
 * wieder nur geplant. Bestellungen, zu denen es keine Planung gibt, kommen ins Baulager.
 */
export function gleichePlanungenAb(works: Works): void {
  const offen = new Map(gleisBestellungen(works).map((order) => [order.id, order]));
  const plans: CityPlan[] = [];
  for (const plan of works.plans) {
    const { work, ...rest } = plan;
    const order = work && offen.get(work.order);
    const steht = [plan.from, plan.to].every(({ site }) => works.hills.some((hill) => hill.site.id === site));
    if (order) offen.delete(order.id);
    if (steht) plans.push(order ? plan : rest);
    else if (order) gibGleisZurueck(works, order, plan.owner);
  }
  works.plans = plans;
  for (const order of offen.values()) gibGleisZurueck(works, order);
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
  const gebaut = baueFertige(works, werk);
  return verlegeFertige(works, werk) || gebaut;
}

function baueFertige(works: Works, werk: Fuhrwerk): boolean {
  const fertig = works.hills.flatMap((hill) => hill.baustellen.filter((b) => gebracht(werk, b).every(({ da, braucht }) => da >= braucht)).map((b) => ({ hill, b })));
  if (fertig.length === 0) return false;
  return counted(works.hills, () => fertig.filter(({ hill, b }) => baue(works, werk, hill, b)).length > 0, () => null);
}

/** Rechnet Fabrik, Boden und Träger bis zum Takt `end`. Jede Schrittweite ergibt dasselbe. */
export function laufe(works: Works, end: Tick): void {
  const { factory, hills } = works;
  const { site } = hills[0]!;
  const settle = (): void => { for (const hill of hills) hill.settle(); };
  while (site.tick < end) {
    advanceFactory(factory, Math.min(end, (Math.floor(site.tick / TICKS_PER_SECOND) + 1) * TICKS_PER_SECOND));
    if (site.tick % TICKS_PER_SECOND === 0) settle();
    if (beliefere(works)) settle();
  }
}

/**
 * Nach einer langen Pause, wenn die Fabrik schon weitergerechnet ist: Jede Baustelle, für die alles da ist, wird fertig, ohne die Wege
 * nachzurechnen. An den anderen geht es weiter, wo es stand; wer unterwegs war, kommt mit der nächsten vollen Sekunde an.
 */
export function vollende(works: Works): void {
  const werk = works.fuhrwerk!;
  werk.tick = works.hills[0]!.site.tick;
  bringeOhneWege(werk, quellenVon(works));
  baueFertige(works, werk);
  verlegeFertige(works, werk);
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

// ---------------------------------------------------------------- Speichern

/** Kürzere Pausen werden genau nachgerechnet (Takte). */
const PAUSE = 60 * TICKS_PER_SECOND;

type Row = Baustelle & { site: number };

/** Die Einträge `anlieferung`, `fuhren` und `baustellen`; leer ohne Anlieferung. */
export function anlieferungEntries({ fuhrwerk, hills }: Works): SavedFactory {
  if (!fuhrwerk) return {};
  const rows = hills.flatMap(({ site, baustellen }) => baustellen.map((b): Row => ({ site: site.id, ...b })));
  return { anlieferung: '1', fuhren: JSON.stringify(fuhrwerk), ...(rows.length > 0 ? { baustellen: JSON.stringify(rows) } : {}) };
}

/** Das Fuhrwerk eines Stands, der bis `tick` gerechnet ist, `null` ohne Anlieferung. Sind die Fuhren nicht lesbar, beginnt es neu. */
export function fuhrwerkOf(saved: SavedFactory, tick: Tick): Fuhrwerk | null {
  if (saved.anlieferung === undefined) return null;
  const werk = readFuhrwerk(saved.fuhren);
  return werk && werk.tick <= tick ? werk : neuesFuhrwerk(tick);
}

export const kurzePause = (werk: Fuhrwerk, end: Tick): boolean => end - werk.tick <= PAUSE;

/** Setzt Fuhrwerk und Baustellen in die geladenen Plätze. Unlesbares fällt weg; daran darf kein Stand scheitern. */
export function readBaustellen(works: Works, werk: Fuhrwerk, text: string | undefined): void {
  works.fuhrwerk = werk;
  let rows: unknown = null;
  try {
    rows = JSON.parse(text ?? '[]');
  } catch {
    // Dann gibt es keine Baustellen; was für sie unterwegs war, kommt unten ins Baulager.
  }
  const vergeben = new Set<number>();
  for (const row of Array.isArray(rows) ? rows as (Row | null)[] : []) {
    const hill = works.hills.find(({ site }) => site.id === row?.site);
    const b = hill && baustelleFrom(hill.area, row!);
    if (!b || vergeben.has(b.id) || vergeben.has(b.bestellung)) continue;
    vergeben.add(b.id);
    if (b.bestellung !== 0) vergeben.add(b.bestellung);
    hill.baustellen = [...hill.baustellen, b];
    // Auch hinter die Bestellung: Eine neue mit ihrer Nummer hielte `gleicheAb` sonst für ihre.
    werk.naechste = Math.max(werk.naechste, b.id + 1, b.bestellung + 1);
  }
  gleicheAb(works, werk);
}

function baustelleFrom({ side }: Area, { id, type, at, ware, recipe, da, bestellung, owner, grund }: Row): Baustelle | null {
  const haus = BUILDINGS[type];
  const zahl = (v: number, min: number, max = Number.MAX_SAFE_INTEGER): boolean => Number.isSafeInteger(v) && v >= min && v <= max;
  if (!haus || !zahl(id, 1) || !zahl(at, 0) || (at % side) + haus.width > side || Math.floor(at / side) + haus.height > side || !zahl(ware, -1, WARES.length - 1)
    || (recipe !== undefined && !RECIPES[recipe]) || !zahl(bestellung, 0) || typeof owner !== 'string') return null;
  const waren = Object.fromEntries(Object.entries(da ?? {}).filter(([key, n]) => WARES.some((w) => w.key === key) && zahl(n, 1))) as Waren;
  return { id, type, at, ware, ...(recipe === undefined ? {} : { recipe }), da: waren, bestellung, owner, grund: typeof grund === 'string' ? grund : null };
}

/**
 * Bringt Baustellen und Bestellungen zusammen, wenn ein Eintrag beschädigt war, ein Platz wegfiel oder ein Preis sich geändert hat.
 * Passt alles, ändert sich nichts. Bestellungen für Gleise bleiben, solange ihr Platz steht: Ob es ihre Planung noch gibt, weiß erst
 * die Web-App (`railGoods.ts`).
 */
function gleicheAb(works: Works, werk: Fuhrwerk): void {
  const gleise = gleisBestellungen(works);
  for (const gleis of gleise) if (!platzAn(works, gleis.nach)) gibGleisZurueck(works, gleis, works.plans.find(({ work }) => work?.order === gleis.id)?.owner);
  const gebraucht = new Set([...works.hills.flatMap(({ baustellen }) => baustellen.map((b) => b.bestellung)), ...gleise.map(({ id }) => id)]);
  const lose = new Map(werk.auftraege.flatMap((o) => (o.art === 'tragen' && o.bestellung !== 0 && !gebraucht.has(o.bestellung) ? [[o.bestellung, o.nach] as const] : [])));
  for (const [id, ort] of lose) {
    const waren = ziehZurueck(werk, id);
    const hill = platzAn(works, ort);
    if (hill) insBaulager(hill.site, waren);
  }
  for (const hill of works.hills) for (const b of hill.baustellen) {
    const preis = new Map(priceOf(b.type));
    const kommt = bestellt(werk, b.bestellung);
    if (WARES.some(({ id, key }) => (b.da[key] ?? 0) + (kommt[key] ?? 0) !== (preis.get(id) ?? 0))) {
      const da = { ...b.da };
      for (const [key, n] of Object.entries(ziehZurueck(werk, b.bestellung)) as [WareKey, number][]) da[key] = (da[key] ?? 0) + n;
      Object.assign(b, decke(werk, hill, b, (key, n) => {
        const taken = Math.min(n, da[key] ?? 0);
        if (taken > 0) da[key]! -= taken;
        return taken;
      }));
      alsOwner(works, hill.site, b.owner, () => insBaulager(hill.site, da));
    }
    stelleMannschaft(werk, hill, hausOrt(hill.area, b.type, b.at));
  }
}
