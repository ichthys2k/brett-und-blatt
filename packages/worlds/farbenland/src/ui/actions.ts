import type { AlertTone } from '@brett-und-blatt/hud/light';
import type { ActorView, PingKind } from '@brett-und-blatt/strategie/light';
import type { SoundName } from '@brett-und-blatt/ui';
import { BUILDINGS } from '../data';
import { blockedFromRows, buildingCells, canPlace, snapBuilding, type Land } from '../rules';
import type { BuildingKind, LandCommand, LandAbility, ResourceKind, UnitKind, UpgradeId } from '../types';
import { UPGRADES } from '../types';
import { actorLabel, buildingOf, unitOf } from './kinds';
import { ABILITY, ABILITY_OF, buildBlock, contextOrder, gatherCommand, tapSelects, targetOrder, trainBlock, trainerFor, upgradeBlock, type Order } from './orders';
import { isFighter, type LandSession } from './session';

/*
 * Alle Handlungen der Ansicht an einer Stelle: Maus, Finger, Tasten, Controller und Knöpfe rufen dieselben Funktionen.
 */

export interface ActionHooks {
  send: (c: LandCommand) => void;
  sound: (name: SoundName, volume?: number) => void;
  /** Kurzer Hinweis, wenn etwas nicht geht. */
  say: (text: string, tone?: AlertTone) => void;
  /** Vorräte reichen nicht: Vorratsleiste rüttelt. */
  shake: () => void;
  /** Schritt der Anleitung erledigt. */
  tip: (id: string) => void;
  openMap: () => void;
  openPhrases: () => void;
}

export class LandActions {
  /** Nächster freier Bauer der Reihe nach. */
  private idleAt = -1;
  private lastGroup = { index: -1, at: 0 };
  shift = false;

  constructor(
    readonly s: LandSession,
    public land: Land,
    public hooks: ActionHooks,
  ) {}

  private send(commands: readonly LandCommand[]): void {
    for (const c of commands) this.hooks.send(c);
  }

  /* ---------- Auswahl ---------- */

  select(ids: readonly number[], add = false): void {
    this.s.targeting = null;
    this.s.select(ids, add);
    const kinds = this.s.selectedKinds();
    if (ids.length > 0) this.hooks.sound('stein-setzen', 0.35);
    if (kinds.includes('bauer')) this.hooks.tip('waehlen');
  }
  tapSelects(target: ActorView): boolean {
    return tapSelects(this.s, target);
  }
  clear(): void {
    this.s.targeting = null;
    this.s.ghost = null;
    this.s.select([]);
  }
  /** Rahmen, Lasso oder Kreis: eigene Figuren gehen vor, sonst eigene Gebäude. */
  selectArea(ids: readonly number[], add: boolean): void {
    const units = ids.filter(this.s.isOwnUnit);
    const picked = units.length > 0 ? units : ids.filter(this.s.isOwnBuilding).slice(0, 12);
    if (picked.length > 0 || !add) this.select(picked, add);
  }
  selectFighters(): void {
    const ids = this.s.ownUnits().filter((v) => isFighter(unitOf(v.kind))).map((v) => v.id);
    if (ids.length === 0) return this.hooks.say('Noch keine Figuren außer den Bauern. Stelle Läufer oder Pinselbuben her.');
    this.select(ids);
  }
  /** Alle derselben Art, die gerade zu sehen sind. */
  selectKindOnScreen(id: number, add: boolean): void {
    const v = this.s.book.byId.get(id);
    const api = this.s.api.current;
    if (!v || !api) return;
    const { width, height } = api.size();
    const ids = this.s.book.list
      .filter((o) => o.kind === v.kind && o.team === v.team && (this.s.isOwnUnit(o.id) || this.s.isOwnBuilding(o.id)))
      .filter((o) => {
        const p = api.toScreen(o.x, 0.5, o.z);
        return p && p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height;
      })
      .map((o) => o.id);
    if (ids.length > 0) this.select(ids, add);
  }
  nextIdle(): void {
    // Haben alle zu tun, geht es reihum durch alle Bauern: Der Knopf wählt immer jemanden.
    const free = this.s.idleWorkers();
    const idle = (free.length > 0 ? free : this.s.ownUnits('bauer')).map((v) => v.id).sort((a, b) => a - b);
    if (idle.length === 0) return this.hooks.say('Alle Bauern trocknen gerade.');
    this.idleAt = idle.find((id) => id > this.idleAt) ?? idle[0]!;
    this.select([this.idleAt]);
    this.look(this.idleAt);
  }
  look(id: number): void {
    const v = this.s.book.byId.get(id);
    if (v) this.s.api.current?.focus(v.x, v.z, { glide: true });
  }
  homeView(): void {
    const home = this.s.ownBuildings('haus')[0];
    const [x, z] = home ? [home.x, home.z] : this.land.homes[this.s.team];
    this.s.api.current?.focus(x, z, { glide: true });
  }
  group(i: number, store: boolean): void {
    if (store) {
      if (this.s.live.selected.size === 0) return this.hooks.say('Wähle zuerst Figuren für diese Gruppe.');
      this.s.storeGroup(i);
      this.hooks.sound('stein-setzen', 0.5);
      return;
    }
    const now = performance.now();
    const twice = this.lastGroup.index === i && now - this.lastGroup.at < 450;
    this.lastGroup = { index: i, at: now };
    if (!this.s.recallGroup(i)) {
      return this.hooks.say(this.s.groups[i]?.length ? 'Die Gruppe trocknet gerade zu Hause.' : `Gruppe ${i + 1} ist leer. Umschalt und ${i + 1} merkt die Auswahl.`);
    }
    this.hooks.sound('stein-setzen', 0.35);
    if (twice) this.lookAtSelection();
  }
  nextGroup(): void {
    const n = this.s.groups.length;
    for (let k = 1; k <= n; k += 1) {
      const i = (Math.max(-1, this.lastGroup.index) + k) % n;
      if ((this.s.groups[i]?.length ?? 0) > 0) return this.group(i, false);
    }
    // Noch keine Gruppe: die Auswahl wird die erste.
    if (this.s.live.selected.size > 0) this.group(0, true);
  }
  lookAtSelection(): void {
    const list = [...this.s.live.selected].map((id) => this.s.book.byId.get(id)).filter((v) => v !== undefined);
    if (list.length === 0) return;
    this.s.api.current?.focus(list.reduce((a, v) => a + v.x, 0) / list.length, list.reduce((a, v) => a + v.z, 0) / list.length, { glide: true });
  }

  /* ---------- Befehle ---------- */

  private order(o: Order): void {
    this.send(o.commands);
    this.s.deeds.orders += 1;
    this.s.api.current?.fx({ kind: 'order', x: o.x, z: o.z, tone: o.tone });
    this.hooks.sound(o.tone === 'nass' ? 'wasser' : 'zug-hinweis', 0.3);
    for (const c of o.commands) {
      if (c.c === 'use' && this.s.unitIds('bauer').length > 0) this.hooks.tip('sammeln');
      if ((c.c === 'go' || c.c === 'advance' || c.c === 'use') && this.s.selectedKinds().some(isFighter)) this.hooks.tip('losschicken');
    }
  }

  /** Das Naheliegende am Ziel (Rechtsklick, Antippen mit Auswahl). */
  context(targetId: number | null, x: number, z: number, q = this.shift): boolean {
    const target = targetId === null ? undefined : this.s.book.byId.get(targetId);
    const o = contextOrder(this.s, target, x, z, q);
    if (o) this.order(o);
    return o !== null;
  }

  /** Nächster freier Bauplatz um eine Stelle, damit das Geisterbild gleich passt; sonst die Stelle selbst. */
  freeSpot(kind: BuildingKind, x: number, z: number): { x: number; z: number } {
    for (let r = 0; r <= 9; r += 1) {
      for (let i = 0; i < Math.max(1, r * 6); i += 1) {
        const a = (i / Math.max(1, r * 6)) * Math.PI * 2;
        const [sx, sz] = snapBuilding(kind, x + Math.sin(a) * r, z - Math.cos(a) * r);
        if (this.canPlaceAt(kind, sx, sz)) return { x: sx, z: sz };
      }
    }
    return { x, z };
  }

  /** Klick im Zielmodus; bei gehaltener Umschalttaste bleibt er an. */
  target(x: number, z: number, targetId: number | null, keep = this.shift): void {
    const t = this.s.targeting;
    if (!t) return;
    if (t.mode === 'build') {
      this.place(t.building, x, z, keep);
      return;
    }
    const target = targetId === null ? undefined : this.s.book.byId.get(targetId);
    if (t.mode === 'ability' && !this.inRange(t.ability, x, z)) {
      this.hooks.say('Zu weit weg. Wähle ein Ziel im hellen Kreis.');
      return;
    }
    const o = targetOrder(this.s, t, x, z, target, keep);
    if (o) {
      if (t.mode === 'ping') this.send(o.commands);
      else this.order(o);
    }
    if (!keep || t.mode === 'ability' || t.mode === 'ping') this.s.targeting = null;
    this.s.publish(true);
  }
  inRange(a: LandAbility, x: number, z: number): boolean {
    return this.s.selectedUnits().some((v) => unitOf(v.kind) === ABILITY[a].unit && this.s.note(v.id).cooldown <= 0 && Math.hypot(v.x - x, v.z - z) <= ABILITY[a].range + 0.2);
  }

  canPlaceAt(b: BuildingKind, x: number, z: number): boolean {
    const blocked = blockedFromRows(this.land, this.s.book.list);
    return canPlace(this.land, b, x, z, blocked, this.s.ground.fog, this.s.team);
  }
  place(b: BuildingKind, x: number, z: number, keep = this.shift): boolean {
    const why = buildBlock(this.s, b);
    if (why) {
      this.hooks.shake();
      this.hooks.say(why);
      return false;
    }
    if (!this.canPlaceAt(b, x, z)) {
      this.hooks.say(this.placeProblem(b, x, z));
      this.hooks.sound('kenney-hud-geht-nicht', 0.4);
      return false;
    }
    const [sx, sz] = snapBuilding(b, x, z);
    const u = this.s.unitIds('bauer');
    if (u.length === 0) return false;
    this.send([{ c: 'build', u, b, x: sx, z: sz, ...(keep ? { q: true } : {}) }]);
    this.s.deeds.builds += 1;
    this.s.api.current?.fx({ kind: 'order', x: sx, z: sz, tone: 'arbeiten' });
    this.hooks.sound('block-setzen', 0.6);
    if (b === 'muehle') this.hooks.tip('muehle');
    if (!keep) {
      this.s.targeting = null;
      this.s.ghost = null;
      this.s.buildPage = false;
    }
    this.s.publish(true);
    return true;
  }
  private placeProblem(b: BuildingKind, x: number, z: number): string {
    const [sx, sz] = snapBuilding(b, x, z);
    const cells = buildingCells(this.land, b, sx, sz, 1);
    if (!cells) return 'Zu nah am Rand.';
    const fog = this.s.ground.fog!;
    if (cells.some((i) => fog[i] === 0)) return 'Diese Stelle habt ihr noch nicht erkundet.';
    const [hx, hz] = this.land.homes[this.s.team === 1 ? 2 : 1];
    if (Math.hypot(sx - hx, sz - hz) < 20 && !cells.some((i) => blockedFromRows(this.land, this.s.book.list)[i])) return 'Zu nah am Haus des anderen Teams.';
    return `Hier ist kein Platz: ${BUILDINGS[b].name} braucht ein Feld Abstand ringsum.`;
  }

  train(k: UnitKind, n = this.shift ? 5 : 1): void {
    const chosen = this.s.selectedBuildings().filter((b) => BUILDINGS[buildingOf(b.kind)!].trains.includes(k));
    const at = trainerFor(this.s, k, chosen);
    if (!at) return this.hooks.say(k === 'bauer' || k === 'laeufer' ? 'Das Haus fehlt.' : 'Dafür braucht ihr eine fertige Werkstatt.');
    const why = trainBlock(this.s, k, this.s.queueOf(at.id).jobs.length);
    if (why) {
      this.hooks.shake();
      this.hooks.say(why);
      this.hooks.sound('kenney-hud-geht-nicht', 0.4);
      return;
    }
    this.send([{ c: 'train', id: at.id, k, ...(n > 1 ? { n } : {}) }]);
    this.s.deeds.trains += n;
    this.hooks.sound('plaettchen-setzen', 0.5);
    this.hooks.tip('figuren');
  }
  upgrade(k: UpgradeId): void {
    const burg = this.s.selectedBuildings().find((b) => buildingOf(b.kind) === 'burg');
    const why = upgradeBlock(this.s, k, UPGRADES.indexOf(k));
    if (!burg || why) {
      if (why) this.hooks.say(why);
      if (why?.startsWith('Es fehlen')) this.hooks.shake();
      return;
    }
    this.send([{ c: 'upgrade', id: burg.id, k }]);
    this.hooks.sound('plaettchen-setzen', 0.5);
  }
  cancel(index?: number, id = this.s.selectedBuildings().filter((b) => this.s.queueOf(b.id).jobs.length > 0 || b.flags & 64)[0]?.id): void {
    if (id === undefined) return;
    this.send([{ c: 'cancel', id, ...(index !== undefined ? { n: index } : {}) }]);
    this.hooks.sound('stein-heraus', 0.4);
  }

  /** Vorrücken an eine Stelle (Controller RT, Kurzweg). */
  advanceTo(x: number, z: number, targetId: number | null, q = this.shift): void {
    const o = targetOrder(this.s, { mode: 'advance' }, x, z, targetId === null ? undefined : this.s.book.byId.get(targetId), q);
    if (o) this.order(o);
  }

  ping(kind: PingKind, at?: { x: number; z: number } | null): void {
    if (at) this.send([{ c: 'ping', k: kind, x: at.x, z: at.z }]);
    else {
      this.s.targeting = { mode: 'ping', ping: kind };
      this.s.publish(true);
    }
  }

  /** Abbrechen: erst der Zielmodus, dann die Bauseite, dann die Auswahl. `false`, wenn nichts offen war. */
  escape(): boolean {
    const s = this.s;
    if (s.targeting) {
      s.targeting = null;
      s.ghost = null;
    } else if (s.buildPage) s.buildPage = false;
    else if (s.live.selected.size > 0) return this.clear(), true;
    else return false;
    s.publish(true);
    return true;
  }

  /** Knopf der Befehlsleiste. */
  deck(id: string): void {
    const s = this.s;
    const u = s.unitIds();
    const [head, arg] = id.split(':') as [string, string | undefined];
    const aim = (t: NonNullable<LandSession['targeting']>) => {
      s.targeting = JSON.stringify(s.targeting) === JSON.stringify(t) ? null : t;
      s.ghost = null;
      s.publish(true);
    };
    switch (head) {
      case 'go':
      case 'advance':
      case 'patrol':
      case 'rally':
        return aim({ mode: head });
      case 'ability': {
        const lead = s.leadKind();
        const a = lead ? ABILITY_OF[lead] : undefined;
        return a ? aim({ mode: 'ability', ability: a }) : undefined;
      }
      case 'stop':
      case 'hold':
      case 'home':
        if (u.length > 0) this.send([{ c: head, u }]);
        s.targeting = null;
        this.hooks.sound('zug-hinweis', 0.3);
        return s.publish(true);
      case 'gather': {
        const w = s.unitIds('bauer');
        if (w.length > 0) this.send([gatherCommand(w, arg as ResourceKind)]);
        s.targeting = null;
        this.hooks.tip('sammeln');
        this.hooks.sound('zug-hinweis', 0.3);
        return s.publish(true);
      }
      case 'formation':
        s.formation = s.formation === 'haufen' ? 'reihe' : s.formation === 'reihe' ? 'kreis' : 'haufen';
        this.hooks.sound('stein-setzen', 0.3);
        return s.publish(true);
      case 'sub':
        return s.cycleSub();
      case 'buildPage':
        s.buildPage = true;
        s.targeting = null;
        return s.publish(true);
      case 'back':
        s.buildPage = false;
        s.targeting = null;
        s.ghost = null;
        return s.publish(true);
      case 'build':
        return aim({ mode: 'build', building: arg as BuildingKind });
      case 'train':
        return this.train(arg as UnitKind);
      case 'upgrade':
        return this.upgrade(arg as UpgradeId);
      case 'cancel':
        return this.cancel();
      case 'all':
        return this.selectFighters();
      case 'idle':
        return this.nextIdle();
      case 'homeView':
        return this.homeView();
      case 'map':
        return this.hooks.openMap();
      case 'phrases':
        return this.hooks.openPhrases();
      default:
        return undefined;
    }
  }

  /** Name und Zustand unter dem Zeiger. */
  describe(id: number): string {
    const v = this.s.book.byId.get(id);
    if (!v) return '';
    const name = actorLabel(v.kind);
    if (v.team === 0) return name;
    const dry = Math.round(v.dry * 100);
    const building = buildingOf(v.kind);
    if (building) {
      if (v.flags & 64) return `${name}: ${v.extra} % gebaut`;
      if (building === 'haus') return v.team === this.s.team ? 'Euer Haus' : 'Haus des anderen Teams (nicht umfärbbar)';
      return `${name}: ${dry} % Farbkraft${v.flags & 128 ? ' (zuletzt gesehen)' : ''}`;
    }
    return v.flags & 2 ? `${name}: nass, läuft heim` : `${name}: ${dry} % trocken`;
  }
}
