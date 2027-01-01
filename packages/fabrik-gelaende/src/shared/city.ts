/*
 * Der gemeinsame Stand einer Stadt (#2577, Schalter `stadtwelt`) mit Boden und Fabrik, auf Geräten und am Server gleich gerechnet.
 * Klasse: Alle dürfen alles ändern, der Stand merkt sich niemanden. Öffentlich (`own`): Abreißen, umstellen und Material nehmen
 * darf nur, wer es gebaut oder gebracht hat. Geprüft wird beim Anwenden, darum gilt es auch gegen veränderte Geräte.
 * Entschieden von Cornelius am 29.12.2026, Regeln in docs/spiele/stadtwelt.md. Rein, ohne React und three.
 */
import type { Site } from '@brett-und-blatt/fabrik';
import type { DigCommand, LiveDigWork, WorkPlace } from '@brett-und-blatt/graben';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import type { Station } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { baustellenVon, verbaueWieder, vergissBaustellen, vergissPlanungen, wirdBaustelle } from '../baustellen';
import type { Ground } from '../hill';
import type { StoreRef, Works } from '../works';
import { docksAt } from '../rails';
import { MAX_PLANS_EACH } from '../railPlans';
import { MAX_EMPTY_PLOTS, MAX_OWN_PLOTS, OWN_PLOTS_FULL } from '../plots';
import { NO_PURSE, around, type Purse } from './cost';
import { PROJECT_ID, applyMove, type MoveResult, type SharedFactory } from './factory';
import { isFactoryMove, isRailPlanMove, type FactoryMove, type RailPlanMove, type Ref } from './moves';
import { planAt } from './plannedRails';
import { SharedSite, type SiteCommand } from './site';
import { otherEnds } from '../uebergabe';

/** In der öffentlichen Stadt hat jede Person höchstens so viele offene Baustellen: Sie kosten noch nichts und sperren doch ihre Felder. */
export const MAX_SITES_EACH = 12;
export const SITES_FULL = `Du hast schon ${MAX_SITES_EACH} Baustellen. Warte, bis eine fertig ist, oder brich eine ab.`;
export const PLANS_FULL = `Du hast schon ${MAX_PLANS_EACH} Gleise geplant. Bau oder verwirf erst eins.`;
export const NOT_YOURS = 'Das hat jemand anders gebaut. In dieser Stadt darf es nur ändern, wer es gebaut hat.';

/** Werkbank und Ofen stehen nicht in der Fabrik; bei den Erbauern liegen sie unter diesem Werkort. */
const STATIONS = 0;
const HALF = 8192;
const stationId = ({ i, j }: Pick<Station, 'i' | 'j'>): number => (i + HALF) * HALF * 2 + j + HALF;

/** Rührt der Zug etwas an, das `who` nicht gebaut hat? */
function touchesOthers(works: Works, move: Exclude<FactoryMove, RailPlanMove>, who: string): boolean {
  const { builders } = works;
  /** Eine Linie nimmt Waren aus ihrem Startlager, also entscheidet dessen Erbauer. */
  const line = ([area, id]: Ref): boolean => {
    const site = works.hills[area]?.site;
    const from = site?.routes.get(id)?.from;
    return site !== undefined && from !== undefined && site.buildings.has(from) && builders.house(site.id, from) !== who;
  };
  if (move.k === 'found' || move.k === 'sample') return false;
  if (move.k === 'line' || move.k === 'rail') {
    const site = works.hills[move.from[0]]?.site;
    return (site !== undefined && builders.house(site.id, move.from[1]) !== who) || (move.k === 'line' && move.old !== undefined && line(move.old));
  }
  const site = works.hills[move.area]?.site;
  if (!site) return false;
  const house = (id: number): boolean => site.buildings.has(id) && builders.house(site.id, id) !== who;
  const lane = (key: number): boolean => (site.lanes[key] ?? 0) !== 0 && builders.lane(site.id, key) !== who;
  const planned = (at: number): boolean => (works.hills[move.area]!.baustelleAt(at)?.owner ?? who) !== who;
  const cell = (at: number): boolean => planned(at) || house(site.owner[at]!) || lane(at * 2) || lane(at * 2 + 1);
  switch (move.k) {
    case 'demolish': return move.cells.some(cell) || [...otherEnds(works.hills, move.area, move.cells)].some(([area, cells]) => cells.some((at) => {
      const there = works.hills[area]!.site;
      return builders.house(there.id, there.owner[at]!) !== who;
    }));
    case 'turn': return cell(move.cell);
    case 'set': return house(move.id);
    // Ins Baulager legt jede Person ihren eigenen Teil.
    case 'stow': return move.id !== 0 && house(move.id);
    case 'fetch': return house(move.id);
    case 'unline': return line([move.area, move.id]);
    case 'rush': return works.hills[move.area]!.baustellen.some((b) => b.id === move.id && b.owner !== who);
    // Lasttiere gehören niemandem und helfen allen; bezahlt wird aus dem eigenen Teil.
    case 'upgrade': return false;
    case 'unproject': return builders.house(site.id, PROJECT_ID) !== who;
    case 'undo': return move.gone.some(house) || move.lanes.some(([, , ...lanes]) => lanes.some(lane)) || (move.cancel?.some(([, at]) => cell(at)) ?? false)
      || (move.over?.some((part) => touchesOthers(works, { k: 'undo', ...part }, who)) ?? false);
    default: return false;
  }
}

/** Fehlt ein Lager, sagt das der Zug selbst. */
function docked(works: Works, { from, to, track }: Extract<FactoryMove, { k: 'rail' }>): boolean {
  const [a, b] = [from, to].map(([area, id]) => ({ area, id })) as [StoreRef, StoreRef];
  if (![a, b].every((ref) => works.hills[ref.area] && works.store(ref))) return true;
  return docksAt(track, works.centre(a), works.centre(b));
}

/**
 * Damit niemand alle Plätze belegt, ohne zu merken, wer einen angelegt hat: Es zählen die Plätze mit eigenen Häusern, und nur
 * wenige leere dürfen gleichzeitig offen sein.
 */
function mayFound(works: Works, who: string): string | null {
  const plots = works.hills.slice(2);
  const empty = plots.filter((hill) => hill.site.buildings.size === 0);
  if (empty.length >= MAX_EMPTY_PLOTS) return `Baut erst auf einem leeren Bauplatz wie „${empty[0]!.area.name}“, dann gibt es einen neuen.`;
  const mine = plots.filter(({ site }) => [...site.buildings.keys()].some((id) => works.builders.house(site.id, id) === who));
  return mine.length >= MAX_OWN_PLOTS ? OWN_PLOTS_FULL : null;
}

/** Der Grabplatz einer Stadt: Die Gebiete der Fabrik (`fabrik-…`, wie in `worksiteHub.ts`) gräbt das Graben nicht selbst. */
export const cityDigPlace = (place: WorkPlace): WorkPlace => ({ ...place, foreign: (region) => region.id.startsWith('fabrik-') });

export class CitySite extends SharedSite {
  constructor(work: LiveDigWork, factory: SharedFactory | null, me: string, ground: Ground, world: WorldVersions, send: (command: SiteCommand) => void, private readonly own: boolean) {
    super(work, factory, me, ground, world, send);
    // Öffentlich bliebe Abgelegtes nur mit der Kennung am Haufen liegen; das deckt der freigegebene Text (docs/datenschutz-stadtwelt.md) nicht.
    work.heapRule = own ? 'gone' : 'all';
    work.orderRule = own ? 'own' : 'all';
    this.border();
  }

  /**
   * Der Boden der Plätze gehört allein der Fabrik (`foreignPlots`); Aufträge reichen über die Naht hinein, wie beim Spiel allein.
   * Plätze kommen und gehen mit den Zügen, darum wird nach jedem nachgesehen.
   */
  private border(): void {
    this.work.grounds = this.factory?.works.hills.flatMap((hill) => hill.orderGround ?? []) ?? [];
  }

  override tick(ms: number): void {
    this.border();
    super.tick(ms);
  }

  override act(who: string, c: SiteCommand | null): void {
    super.act(who, c);
    this.border();
  }

  override away(from: number, to: number): void {
    super.away(from, to);
    this.border();
  }

  override foreignSite(owner: string): boolean {
    return this.own && owner !== this.me;
  }

  protected override dig(who: string, c: DigCommand): void {
    const builders = this.factory?.works.builders;
    if (!this.own || !builders) return super.dig(who, c);
    // Auch der Inhalt eines Ofens gehört der Person, die ihn gebaut hat.
    if (who !== LEAD && (c.k === 'clear' || c.k === 'unload') && builders.house(STATIONS, stationId(c)) !== who) return;
    const before = this.work.stations;
    super.dig(who, c);
    if (c.k !== 'put' && c.k !== 'clear' && c.k !== 'restoreStation') return;
    const { stations } = this.work;
    const same = (a: Station) => (b: Station) => a.i === b.i && a.j === b.j;
    for (const s of before) if (!stations.some(same(s))) builders.mark(STATIONS, stationId(s), null);
    for (const s of stations) if (!before.some(same(s))) builders.mark(STATIONS, stationId(s), who === LEAD ? null : who);
  }

  protected override move(shared: SharedFactory, who: string, move: FactoryMove): MoveResult {
    // Die Rücknahme der Leitung kostet nichts und bringt nichts ein.
    if (who === LEAD) {
      // `house` schickt sie nur für eine abgebrochene Baustelle: Die wird wieder eine und bestellt neu.
      const result = applyMove(shared, move, isFactoryMove(move) && move.k === 'house' ? NO_PURSE : undefined);
      // Von einem Gerät gilt `delivered` nie: Es könnte sich sonst Material erfinden.
      if (result.ok && isFactoryMove(move) && move.k === 'rail' && move.delivered) {
        const { works } = shared;
        const rail = works.rails.at(-1)!;
        works.rails = [...works.rails.slice(0, -1), { ...rail, delivered: move.delivered }];
        verbaueWieder(works, rail.from, move.delivered);
      }
      return result;
    }
    if (isFactoryMove(move) && isRailPlanMove(move)) return this.planned(shared, who, move);
    // Sonst könnte ein verändertes Gerät eine Baustelle fertig beginnen.
    if (isFactoryMove(move) && move.k === 'project' && move.since) return { ok: false, reason: 'Das geht hier nicht.' };
    // Aus der Strecke folgt die Fahrzeit; ein kurzes Gleis irgendwo wäre sonst eine Abkürzung.
    if (isFactoryMove(move) && move.k === 'rail' && !docked(shared.works, move)) return { ok: false, reason: 'Das Gleis muss an seinen beiden Lagern beginnen und enden.' };
    if (!this.own || !isFactoryMove(move)) return super.move(shared, who, move);
    const { works } = shared;
    if (touchesOthers(works, move, who)) return { ok: false, reason: NOT_YOURS };
    // Wer einen Platz angelegt hat, zählt nirgends und wird deshalb nicht gemerkt.
    if (move.k === 'found') {
      const no = mayFound(works, who);
      return no ? { ok: false, reason: no } : applyMove(shared, move);
    }
    const sites = move.k === 'undo' ? (move.plan?.length ?? 0) : Number(move.k === 'house' && wirdBaustelle(works, move.type));
    if (sites > 0 && baustellenVon(works, who) + sites > MAX_SITES_EACH) return { ok: false, reason: SITES_FULL };
    const purse = { ...this.work.purseOf(who), mine: (site: Site, store: number) => works.builders.house(site.id, store) === who };
    const run = () => applyMove(shared, move, purse, who);
    const hill = move.k === 'line' || move.k === 'rail' || move.k === 'sample' ? undefined : works.hills[move.area];
    return hill ? this.withShare(works, hill, who, run) : run();
  }

  /** Klasse: Alle dürfen jede Planung bauen und verwerfen. Öffentlich nur, wer sie angelegt hat, mit dem eigenen Material. */
  private planned(shared: SharedFactory, who: string, move: RailPlanMove): MoveResult {
    if (!this.own) return applyMove(shared, move, this.work.purseOf(who));
    const { works } = shared;
    const { builders } = works;
    const mine = (ref: string): boolean => (planAt(works, ref)?.owner ?? who) === who;
    if (move.k === 'railPlan') {
      const site = works.hills[move.from[0]]?.site;
      // Der Zug nimmt Waren aus dem Startlager.
      if ((site && builders.house(site.id, move.from[1]) !== who) || (move.instead !== undefined && !mine(move.instead))) return { ok: false, reason: NOT_YOURS };
      const others = works.plans.filter((plan) => plan.owner === who && plan !== (move.instead === undefined ? undefined : planAt(works, move.instead)));
      if (others.length >= MAX_PLANS_EACH) return { ok: false, reason: PLANS_FULL };
    } else if (!mine(move.ref)) return { ok: false, reason: NOT_YOURS };
    const purse = { ...this.work.purseOf(who), mine: (site: Site, store: number) => builders.house(site.id, store) === who };
    const run = () => applyMove(shared, move, purse, who);
    const from = move.k === 'railBuild' ? planAt(works, move.ref)?.from.site : undefined;
    const hill = works.hills.find(({ site }) => site.id === from);
    return hill ? this.withShare(works, hill, who, run) : run();
  }

  /** Aus Baulager und Nachbarschaft zählt nur der eigene Teil. */
  private withShare(works: Works, hill: Works['hills'][number], who: string, run: () => MoveResult): MoveResult {
    return [hill.site, ...around(works, hill.area)].reduceRight((inner, site) => () => works.shares.during(site, who, inner), run)();
  }

  override purse(): Purse {
    const works = () => this.factory?.works;
    if (!this.own) return super.purse();
    return {
      ...super.purse(),
      mine: (site, store) => works()?.builders.house(site.id, store) === this.me,
      stock: (site) => works()?.shares.of(site, this.me) ?? [],
    };
  }

  override left(who: string): void {
    super.left(who);
    if (this.factory) {
      vergissBaustellen(this.factory.works, who);
      vergissPlanungen(this.factory.works, who);
    }
    this.factory?.works.builders.forget(who);
    this.factory?.works.shares.forget(who);
  }
}
