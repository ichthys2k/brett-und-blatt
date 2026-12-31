/*
 * Züge für geplante Gleise einer gemeinsamen Stadt (Bahn B8): planen, verwerfen, bauen. Alle Geräte und der Server wenden sie gleich
 * an. Wer darf, prüft `city.ts`. Den Preis schreibt allein der Server in den Zug (`FactoryCity.stamped`), denn nur er vermisst.
 *
 * Mit Anlieferung bringen Träger das Material, und das Gleis liegt, sobald alles da ist (`verlegeFertige`). Ohne sie wird wie beim
 * Hausbau sofort bezahlt.
 */
import { bestelleGleis, verwerfeGleis } from '../baustellen';
import { MAX_CITY_PLANS, cleanTrack, goodsOf, planOf, planStores, railRef, refOf, type CityPlan } from '../railPlans';
import { MAX_RAILS, docksAt, railTravel } from '../rails';
import { TRAVEL_MAX, type StoreRef, type Works } from '../works';
import { around, lackingGoods, pay, type Purse } from './cost';
import type { RailPlanMove, Ref } from './moves';

export const PLAN_GONE = 'Diese Planung gibt es nicht mehr.';
const refStore = ([area, id]: Ref): StoreRef => ({ area, id });

export const planAt = (works: Works, ref: string): CityPlan | undefined => works.plans.find((plan) => refOf(plan) === ref);

/** Die Kennung, unter der eine neue Planung stünde; `null`, wenn es einen Platz nicht gibt. */
export function refOfMove(works: Works, { from, to, track }: Extract<RailPlanMove, { k: 'railPlan' }>): string | null {
  return works.hills[from[0]] && works.hills[to[0]] ? refOf(planOf(works, { track: cleanTrack(track), from: refStore(from), to: refStore(to) })) : null;
}

/** `null` oder warum es nicht geht. */
export function applyPlanMove(works: Works, move: RailPlanMove, purse: Purse, who: string): string | null {
  if (move.k === 'railPlan') return plan(works, move, who);
  const old = planAt(works, move.ref);
  if (!old) return PLAN_GONE;
  if (move.k === 'railBuild') return build(works, old, move, purse);
  verwerfeGleis(works, old);
  return null;
}

function plan(works: Works, move: Extract<RailPlanMove, { k: 'railPlan' }>, who: string): string | null {
  const [from, to] = [refStore(move.from), refStore(move.to)];
  if (![from, to].every((ref) => works.hills[ref.area] && works.store(ref)) || from.area === to.area) return 'Die Bahn braucht ein Lager auf jedem Platz.';
  const track = cleanTrack(move.track);
  if (!docksAt(track, works.centre(from), works.centre(to))) return 'Das Gleis muss an seinen beiden Lagern beginnen und enden.';
  const travel = railTravel(track);
  if (!travel || Math.max(travel.there, travel.back) > TRAVEL_MAX) return 'Auf dieser Strecke kann kein Zug fahren.';
  const next: CityPlan = { ...planOf(works, { track, from, to }), owner: who };
  const old = move.instead === undefined ? undefined : planAt(works, move.instead);
  if (move.instead !== undefined && !old) return PLAN_GONE;
  const ref = refOf(next);
  if (ref === move.instead) return null;
  if (planAt(works, ref) || works.rails.some((rail) => railRef(works, rail) === ref)) return 'Diese Strecke gibt es schon.';
  if (works.plans.length - (old ? 1 : 0) >= MAX_CITY_PLANS) return `Es sind schon ${MAX_CITY_PLANS} Strecken geplant. Baut oder verwerft erst eine.`;
  if (old) verwerfeGleis(works, old);
  works.plans = [...works.plans, next];
  return null;
}

function build(works: Works, old: CityPlan, { ware, cost }: Extract<RailPlanMove, { k: 'railBuild' }>, purse: Purse): string | null {
  if (old.work) return 'Dieses Gleis wird schon gebaut.';
  if (works.rails.length + works.plans.filter((p) => p.work).length >= MAX_RAILS) return `Mehr als ${MAX_RAILS} Gleise gehen nicht.`;
  const ends = planStores(works, old);
  if (!ends) return 'An einem Ende fehlt das Lager. Stell dort wieder eins auf oder ändere die Planung.';
  if (!cost) return 'Das ging gerade nicht. Versuch es gleich noch einmal.';
  if (cost.length === 0) return 'So lässt sich das Gleis hier nicht bauen. Ändere die Planung.';
  if (works.fuhrwerk) {
    const order = bestelleGleis(works, ends.from, goodsOf(cost), purse);
    if (typeof order === 'string') return order;
    works.plans = works.plans.map((p) => (p === old ? { ...p, work: { ware, order } } : p));
    return null;
  }
  const { site, area } = works.hills[ends.from.area]!;
  const near = around(works, area);
  const no = lackingGoods(site, purse, cost, near) ?? works.addRail(ends.from, ends.to, ware, railTravel(old.track)!, old.track, goodsOf(cost));
  if (no !== null) return no;
  pay(site, purse, cost, near);
  works.plans = works.plans.filter((p) => p !== old);
  return null;
}
