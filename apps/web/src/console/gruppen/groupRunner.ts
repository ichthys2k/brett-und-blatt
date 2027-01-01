/*
 * Die Fabrik einer Gruppe für die Bedienung (#2577, D5): derselbe `Runner` wie allein, aber er ändert nichts. Jeder Umbau geht als
 * Zug in die gemeinsame Reihe und gilt erst, wenn er von dort zurückkommt; gerechnet wird in der Reihe (`GroupSite.tick`).
 * „Zurück“ und „Vor“ gelten nur für die eigenen Umbauten. Rein, ohne React und three.
 */
import type { Track } from '@brett-und-blatt/bahn';
import { BAUSTELLE_WEG } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import type { StufeNr } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import { quarryRecipe } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Purse, Stow } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { newPlace, placeFor, projectsOn } from '../fabrikGelaende/projectSite';
import { Runner } from '../fabrikGelaende/runner';
import type { FoundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import type { Crossing } from '@brett-und-blatt/fabrik-gelaende/uebergabe';
import type { Rail, RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';
import { cleanTrack, refOf } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import type { AreaIndex, FactoryMove, UndoMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { crossMove, lineMove, moveFor } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import type { Draft, StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';
import type { Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import type { FactoryNews, GroupSite } from './groupSite';

/** So viele eigene Umbauten lassen sich zurücknehmen. */
const KEEP = 50;
const ON_THE_WAY = 'Dein letzter Umbau ist noch unterwegs.';
const TOO_BIG = 'Das lässt sich nicht zurücknehmen.';

/** `build`: ein neuer Umbau; `undo`, `redo`: über die Knöpfe; `other`: Einstellungen, Linien, Halden, Ebnen; `auto`: schickt das Gerät von sich aus. */
type Kind = 'build' | 'undo' | 'redo' | 'other' | 'auto';
const BUILDS: readonly FactoryMove['k'][] = ['house', 'belt', 'cross', 'shafts', 'ditch', 'demolish', 'turn'];

/** Was die eigene Person getan hat. Nur Züge, keine Teile der Fabrik; darum bleibt es, wenn eine neue die alte ablöst. */
export interface OwnMoves {
  /** `null`: dieser Umbau lässt sich nicht zurücknehmen. */
  undo: (UndoMove | null)[];
  redo: (UndoMove | null)[];
  /** Offene Baustellen, die von hier aus gesetzt wurden (`Baustelle.id`): In der Klasse steht im Stand nicht, wessen es sind. */
  sites: Set<number>;
  /** Abgeschickt und noch nicht zurück. */
  sent: { key: string; kind: Kind; done?: (() => void) | undefined }[];
}
export const noMoves = (): OwnMoves => ({ undo: [], redo: [], sites: new Set(), sent: [] });

/** Wie das Gerät den Zug abgeschickt hat: Den Preis eines geplanten Gleises setzt erst der Server ein. */
const sentAs = (move: FactoryMove): string => JSON.stringify(move.k === 'railBuild' ? { k: move.k, ref: move.ref, ware: move.ware } : move);

export class GroupRunner extends Runner {
  /** `purse`: der eigene Beutel, nur zum Anzeigen; abgebucht wird in der Reihe. */
  constructor(private readonly site: Pick<GroupSite, 'factory' | 'build' | 'foreignSite'>, private readonly own: OwnMoves, purse: Purse | null = null) {
    super(site.factory!.works);
    this.purse = purse;
    this.open = this.openSites();
  }

  /** Offene Baustellen beim letzten Hinsehen. */
  private open: number;

  /** Die Reihe rechnet; hier läuft nur die Uhr fürs Bild mit. */
  protected override advance(seconds: number): void {
    this.time = Math.max(this.time + seconds * 20, this.works.hills[0]!.site.tick);
    const open = this.openSites();
    if (open === this.open) return;
    // In der Reihe ist ein Haus fertig geworden: gleich zeigen.
    this.open = open;
    this.changes++;
    this.beat();
  }

  /** Ein Zug an der Fabrik ist durch. Von den anderen ändert sich nur das Bild, ihre Ablehnungen bleiben bei ihnen. */
  receive({ mine, move, result }: FactoryNews): void {
    if (result.ok) this.changes++;
    this.open = this.openSites();
    if (!mine) return this.beat();
    const planned = result.ok && move.k === 'house' ? this.works.hills[move.area]!.baustelleAt(move.at) : null;
    if (planned) this.own.sites.add(planned.id);
    const at = this.own.sent.findIndex((s) => s.key === sentAs(move));
    // Nach dem Neuladen kommt an, was vorher abgeschickt wurde: Dann zählt nur, was für ein Zug es ist.
    const sent = at < 0 ? undefined : this.own.sent.splice(at, 1)[0];
    const kind = sent?.kind ?? (BUILDS.includes(move.k) ? 'build' : 'other');
    if (kind !== 'auto') this.message = result.ok ? null : { text: result.reason };
    if (result.ok && kind !== 'other' && kind !== 'auto') {
      const list = kind === 'undo' ? this.own.redo : this.own.undo;
      list.push(result.undo);
      if (list.length > KEEP) list.shift();
      if (kind === 'build') this.own.redo.length = 0;
    }
    this.beat();
    if (kind !== 'auto') this.resettle();
    if (!result.ok) return;
    this.onOwn?.(move);
    sent?.done?.();
  }

  /** `move`: der Zug oder warum er nicht geht. `true`, wenn er abgeschickt ist. */
  private send(move: FactoryMove | string, kind: Kind, done?: () => void): boolean {
    if (typeof move === 'string') {
      this.message = { text: move };
      this.beat();
      return false;
    }
    this.own.sent.push({ key: JSON.stringify(move), kind, done });
    if (kind !== 'auto') this.message = null;
    this.site.build(move);
    this.beat();
    return true;
  }

  /** Eine Baustelle ohne Platz, etwa weil gerade jemand darauf gebaut hat: Dieses Gerät sucht ihr einen neuen. */
  private resettle(): void {
    if (!projectsOn() || this.waiting('auto')) return;
    this.works.hills.forEach((hill, area) => {
      const { project } = hill;
      const place = project && !project.place && placeFor(hill, project.kind);
      if (place) this.send({ k: 'project', area, kind: project.kind, place }, 'auto');
    });
  }

  override isOwnSite(id: number): boolean {
    return this.own.sites.has(id);
  }

  private waiting(...kinds: Kind[]): boolean {
    return this.own.sent.some((s) => kinds.includes(s.kind));
  }

  override get canUndo(): boolean {
    return this.own.undo.length > 0 || this.waiting('build', 'redo');
  }

  override build(area: number, zug: Zug, done?: () => void): boolean {
    return this.send(moveFor(this.works, area as AreaIndex, zug), 'build', done);
  }

  override cross(area: number, crossing: Crossing, done?: () => void): boolean {
    return this.send(crossMove(this.works, area as AreaIndex, crossing), 'build', done);
  }

  override found(move: FoundMove, done?: () => void): boolean {
    return this.send(move, 'other', done);
  }

  override foreignSite(owner: string): boolean {
    return this.site.foreignSite(owner);
  }

  override rush(area: number, id: number): boolean {
    return this.send({ k: 'rush', area: area as AreaIndex, id }, 'other');
  }

  override upgrade(area: number, id: number, stufe: StufeNr, done?: () => void): boolean {
    return this.send({ k: 'upgrade', area: area as AreaIndex, id, stufe }, 'other', done);
  }

  override cancel(area: number, id: number): boolean {
    const baustelle = this.works.hills[area]!.baustellen.find((b) => b.id === id);
    return this.send(baustelle ? { k: 'demolish', area: area as AreaIndex, cells: [baustelle.at] } : BAUSTELLE_WEG, 'other');
  }

  override level(area: number, cell: number, done?: () => void): boolean {
    return this.send({ k: 'level', area: area as AreaIndex, cell }, 'other', done);
  }

  override dig(area: number, cell: number, done?: () => void): boolean {
    const plan = this.works.hills[area]!.ditch(cell);
    return this.send(typeof plan === 'string' ? plan : { k: 'ditch', area: area as AreaIndex, cell }, 'build', done);
  }

  override markHeap(area: number, cell: number, points: number, done?: () => void): boolean {
    const trouble = this.works.hills[area]!.foreseeHeap(cell, points);
    return this.send(trouble ?? { k: 'heap', area: area as AreaIndex, cell, points }, 'other', done);
  }

  override removeHeap(area: number, id: number): boolean {
    const hill = this.works.hills[area]!;
    const heap = hill.heaps.find((h) => h.id === id);
    return this.send(heap ? { k: 'unheap', area: area as AreaIndex, cell: heap.y * hill.area.side + heap.x } : 'Hier liegt keine Halde.', 'other');
  }

  override setSoil({ area, id }: StoreRef, soil: boolean): boolean {
    return this.send({ k: 'set', area: area as AreaIndex, id, recipe: quarryRecipe(soil) }, 'other');
  }

  override startProject(area: number, kind: ProjectId, done?: () => void): boolean {
    const hill = this.works.hills[area]!;
    const place = hill.project ? 'Hier gibt es schon ein Großprojekt.' : newPlace(hill, kind);
    return this.send(typeof place === 'string' ? place : { k: 'project', area, kind, place }, 'other', done);
  }

  override bringToProject(area: number, done?: () => void): boolean {
    return this.send({ k: 'bring', area }, 'other', done);
  }

  override placeProjectSection(area: number, done?: () => void): boolean {
    return this.send({ k: 'placed', area }, 'other', done);
  }

  override dropProject(area: number, done?: () => void): boolean {
    return this.send({ k: 'unproject', area }, 'other', done);
  }

  override stow(area: number, what: Stow, done?: () => void): boolean {
    return this.send({ k: 'stow', area: area as AreaIndex, id: what.id, ware: what.ware, n: what.n }, 'other', done);
  }

  override fetch(area: number, what: Stow, done?: () => void): boolean {
    return this.send({ k: 'fetch', area: area as AreaIndex, id: what.id, ware: what.ware, n: what.n }, 'other', done);
  }

  override unload(area: number, done?: () => void): boolean {
    return this.send({ k: 'unload', area: area as AreaIndex }, 'other', done);
  }

  override sort({ area, id }: StoreRef, ware: number): boolean {
    return this.send({ k: 'set', area: area as AreaIndex, id, ware }, 'other');
  }

  override saveLine(draft: Draft, old?: { area: number; id: number }, done?: () => void): boolean {
    return this.send(lineMove(this.works, draft, old), 'other', done);
  }

  override takeSample(ware: number, done?: () => void): boolean {
    return this.send({ k: 'sample', ware }, 'other', done);
  }

  override removeLine({ area, id }: { area: number; id: number }, done?: () => void): void {
    this.send({ k: 'unline', area: area as AreaIndex, id }, 'other', done);
  }

  /** Was für das Gleis geliefert wurde, gibt die Reihe selbst zurück. */
  override removeRail({ line }: Rail, done: () => void): void {
    this.removeLine(line, done);
  }

  /** Das Gleis steht danach in `works.rails`; Linie und Fahrzeit rechnet die Reihe selbst. */
  override saveRail(from: StoreRef, to: StoreRef, ware: number, _travel: { there: number; back: number }, track: Track, done: (line: { area: number; id: number }) => void): boolean {
    return this.send(
      { k: 'rail', from: [from.area as AreaIndex, from.id], to: [to.area as AreaIndex, to.id], ware, track },
      'other', () => done(this.works.rails.at(-1)!.line),
    );
  }

  /** Legt eine Planung in den gemeinsamen Stand; `instead`: die, die sie ersetzt. `done` bekommt ihre Kennung. */
  planRail({ from, to, track }: Pick<Rail, 'from' | 'to' | 'track'>, instead?: RailPlan, done?: (ref: string) => void): boolean {
    const clean = cleanTrack(track);
    const site = (area: number): number => this.works.hills[area]!.site.id;
    const ref = refOf({ track: clean, from: { site: site(from.area), id: from.id }, to: { site: site(to.area), id: to.id } });
    return this.send(
      { k: 'railPlan', from: [from.area, from.id], to: [to.area, to.id], track: clean, ...(instead ? { instead: refOf(instead) } : {}) },
      'other', () => done?.(ref),
    );
  }

  dropPlan(ref: string): boolean {
    return this.send({ k: 'railDrop', ref }, 'other');
  }

  buildPlan(ref: string, ware: number): boolean {
    return this.send({ k: 'railBuild', ref, ware }, 'other');
  }

  /** Darf man diese Planung ändern? Öffentlich plant man nur ab einem eigenen Lager, also sagt es das Lager. */
  isOwnPlan({ from }: RailPlan): boolean {
    const hill = this.works.hills.find(({ site }) => site.id === from.site);
    return hill !== undefined && (this.purse?.mine?.(hill.site, from.id) ?? true);
  }

  override undo(): boolean {
    // Sonst ginge der vorletzte Umbau zurück statt des letzten.
    if (this.waiting('build', 'redo')) return this.send(ON_THE_WAY, 'undo');
    if (this.own.undo.length === 0) return this.send('Du hast nichts zum Zurücknehmen.', 'undo');
    return this.send(this.own.undo.pop() ?? TOO_BIG, 'undo');
  }

  override redo(): boolean {
    if (this.waiting('undo')) return this.send(ON_THE_WAY, 'redo');
    if (this.own.redo.length === 0) return this.send('Es gibt nichts zu wiederholen.', 'redo');
    return this.send(this.own.redo.pop() ?? TOO_BIG, 'redo');
  }
}
