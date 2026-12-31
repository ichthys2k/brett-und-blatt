/*
 * Material für neue Gleise (Paket B6): Mit Anlieferung bringen die Träger der Baustellen, was `Survey.cost` nennt, an das Lager am
 * Anfang der Strecke; erst wenn alles da ist, entsteht das Gleis. Nur am eigenen Stand. Rein, ohne React und three.
 *
 * Gespeichert wird allein die Bestellung im Fuhrwerk (Eintrag `fuhren`), und sie nennt keine Planung. In diesem Besuch merkt sich
 * `RailStore.orders`, was zusammengehört; nach dem Laden zählen Lieferort und Warenliste. Ist das nicht eindeutig oder gibt es die
 * Planung nicht mehr, kommt das Gelieferte ins Baulager.
 */
import { TRACK_RULES, type Survey } from '@brett-und-blatt/bahn';
import { WARE, WARES, type WareId, type WareKey } from '@brett-und-blatt/fabrik';
import { fehltImLager, gleisBestellungen, lieferOrt, type GleisBestellung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { geliefert, type Ort, type Waren } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import type { RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';
import { around, lackingGoods, type Price } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';
import type { Runner } from '../fabrikGelaende/runner';
import { refOf } from './railEarth';
import { survey } from './railModel';
import type { RailStore } from './railStore';

type Cost = Survey['cost'];

/** Der Preis einer Strecke als Waren des Katalogs, in dessen Reihenfolge. */
export function priceOf(cost: Cost): Price {
  return cost.map(({ ware, count }): [WareId, number] => {
    const id = (WARE as Readonly<Record<string, WareId | undefined>>)[ware];
    if (id === undefined) throw new Error(`Unbekannte Ware im Gleispreis: ${ware}`);
    return [id, count];
  }).sort(([a], [b]) => a - b);
}

const waresOf = (cost: Cost): Waren => Object.fromEntries(priceOf(cost).map(([ware, n]) => [WARES[ware]!.key, n]));

/** Hängt nur an Länge und Zahnstange. Quader für Brücken und Mauern hängen am Boden, und den ändert der Erdbau. */
const FIXED = Object.keys({ ...TRACK_RULES.rail.way, ...TRACK_RULES.rail.rack }) as WareKey[];
const mark = ({ i, j }: Ort, goods: Waren): string => `${i},${j}|${FIXED.map((key) => goods[key] ?? 0).join(',')}`;

/** Wie weit die Lieferung einer Planung ist. */
export interface GoodsState {
  done: boolean;
  goods: { ware: WareId; da: number; braucht: number }[];
  /** Was im Lager fehlt; `null`, solange es vorangeht. */
  why: string | null;
}

export class RailGoods {
  private readonly fixed = new WeakMap<RailPlan['track'], Waren>();
  private busy = false;

  constructor(private readonly runner: Runner, private readonly store: RailStore) {}

  /** Kosten neue Gleise hier Material? Nur mit Anlieferung, und wo auch Häuser etwas kosten. */
  get on(): boolean {
    return this.runner.works.fuhrwerk !== null && this.runner.purse !== null && !this.store.shared;
  }

  /** Wartet diese Planung auf Material, bestellt oder nicht? */
  asks(plan: RailPlan): boolean {
    return this.on || this.orderOf(plan) !== null;
  }

  private startOf({ from: { site, id } }: RailPlan): StoreRef | null {
    const area = this.runner.works.hills.findIndex((hill) => hill.site.id === site);
    return area < 0 ? null : { area, id };
  }

  /** Woran die Bestellung dieser Planung zu erkennen ist; `null` ohne Lager am Anfang. */
  private markOf(plan: RailPlan): string | null {
    const start = this.startOf(plan);
    const place = start && lieferOrt(this.runner.works, start);
    if (!place) return null;
    let goods = this.fixed.get(plan.track);
    if (!goods) this.fixed.set(plan.track, (goods = waresOf(survey(this.runner.works, plan.track).cost)));
    return mark(place, goods);
  }

  orderOf(plan: RailPlan): GleisBestellung | null {
    const id = this.store.orders.get(refOf(plan.track));
    return id === undefined ? null : gleisBestellungen(this.runner.works).find((order) => order.id === id) ?? null;
  }

  stateOf(plan: RailPlan): GoodsState | null {
    const order = this.orderOf(plan);
    if (!order) return null;
    const { works } = this.runner;
    const there = geliefert(works.fuhrwerk!, order.id);
    const goods = WARES.flatMap(({ id, key }) => (order.braucht[key] ? [{ ware: id, da: there[key] ?? 0, braucht: order.braucht[key] }] : []));
    const done = goods.every(({ da, braucht }) => da >= braucht);
    return { done, goods, why: done ? null : fehltImLager(works, order.id) };
  }

  /** Was Beutel, Baulager und Lager rund um den Anfang noch nicht hergeben. */
  missing(start: StoreRef, cost: Cost): string | null {
    const { works, purse } = this.runner;
    const hill = works.hills[start.area]!;
    return purse && lackingGoods(hill.site, purse, priceOf(cost), around(works, hill.area));
  }

  /** Bestellt, was diese gespeicherte Planung kostet. `false`: Am Anfang fehlt das Lager. */
  order(plan: RailPlan, cost: Cost): boolean {
    if (this.orderOf(plan)) return true;
    const start = this.startOf(plan);
    return start !== null && this.runner.orderRail(start, waresOf(cost), (id) => void this.store.orders.set(refOf(plan.track), id));
  }

  /** Bringt Bestellungen und Planungen zusammen; was zu keiner gehört, geht ins Baulager. Ohne Neues geschieht nichts. */
  sync(): void {
    const { runner, store } = this;
    if (this.busy || store.shared || runner.locked !== null || !runner.works.fuhrwerk) return;
    const open = new Map(gleisBestellungen(runner.works).map((order) => [order.id, order]));
    const plans = new Map(open.size > 0 ? store.get().plans.map((plan) => [refOf(plan.track), this.markOf(plan)]) : []);
    const back: GleisBestellung[] = [];
    for (const [ref, id] of [...store.orders]) {
      const order = open.get(id);
      open.delete(id);
      if (order && plans.get(ref) === mark(order.nach, order.braucht)) {
        plans.delete(ref);
        continue;
      }
      store.orders.delete(ref);
      if (order) back.push(order);
    }
    // Frisch geladen: Passen gleich viele Planungen wie Bestellungen zusammen, ist egal, welche zu welcher gehört.
    for (const key of new Set([...open.values()].map((order) => mark(order.nach, order.braucht)))) {
      const orders = [...open.values()].filter((order) => mark(order.nach, order.braucht) === key);
      const refs = [...plans].filter(([, other]) => other === key).map(([ref]) => ref);
      if (refs.length === orders.length) orders.forEach((order, n) => store.orders.set(refs[n]!, order.id));
      else back.push(...orders);
    }
    if (back.length === 0) return;
    this.busy = true;
    runner.returnRail(back);
    this.busy = false;
  }
}
