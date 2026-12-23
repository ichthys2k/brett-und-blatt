import type { AlertTone } from '@brett-und-blatt/hud/light';
import { FLAG_REMEMBERED, FLAG_UNBUILT, FLAG_WET, type ActorView } from '@brett-und-blatt/strategie/light';
import type { StratInputActions } from '@brett-und-blatt/strategie/ui';
import type { SoundName } from '@brett-und-blatt/ui';
import { HOMES, QUEUE_MAX, ROOMS, SOURCES, UNITS, actorLabel, kindOf, roomOf, sourceOf, unitOf, type AntCommand, type RoomKind, type UnitKind } from '../rules';
import type { AntSession, Targeting } from './session';

/* Alle Handlungen der Ansicht an einer Stelle: Maus, Finger, Tasten, Controller und Knöpfe rufen dieselben Funktionen. */

export interface ActionHooks {
  send: (c: AntCommand) => void;
  sound: (name: SoundName, volume?: number) => void;
  say: (text: string, tone?: AlertTone) => void;
  shake: () => void;
  /** Schritt der Anleitung erledigt. */
  tip: (id: string) => void;
  openMap: () => void;
}

/** Warum gerade keine Ameise schlüpfen kann; `null` = geht. */
export function hatchBlock(s: AntSession, k: UnitKind): string | null {
  const [crumbs, used, supply] = s.frame?.v ?? [0, 0, 0];
  if (k === 'waechterin' && !s.hasRoom('wachstube')) return 'Braucht eine fertige Wachstube';
  if ((s.frame?.q.length ?? 0) - 1 >= QUEUE_MAX) return 'Es warten schon 5 Eier';
  if (used >= supply) return 'Kein Platz: Richte eine Kinderstube ein';
  return crumbs < UNITS[k].cost ? `Es fehlen ${UNITS[k].cost - crumbs} Krümel` : null;
}
export function roomBlock(s: AntSession, k: RoomKind): string | null {
  const crumbs = s.frame?.v[0] ?? 0;
  if (crumbs < ROOMS[k].cost) return `Es fehlen ${ROOMS[k].cost - crumbs} Krümel`;
  return s.ownUnits('arbeiterin').length === 0 ? 'Gerade ist keine Arbeiterin frei' : null;
}

export class AntActions implements StratInputActions {
  shift = false;
  private idleAt = -1;
  private spotAt = -1;
  constructor(
    readonly s: AntSession,
    public hooks: ActionHooks,
  ) {}

  private order(c: AntCommand, x: number, z: number, tone: 'gehen' | 'nass' | 'arbeiten'): true {
    this.hooks.send(c);
    this.s.api.current?.fx({ kind: 'order', x, z, tone });
    this.hooks.sound('zug-hinweis', 0.3);
    return true;
  }
  private no(why: string): false {
    this.hooks.say(why);
    this.hooks.sound('kenney-hud-geht-nicht', 0.4);
    if (why.startsWith('Es fehlen') || why.startsWith('Kein Platz')) this.hooks.shake();
    return false;
  }

  /* ---------- Auswahl ---------- */

  select(ids: readonly number[], add = false): void {
    this.s.targeting = null;
    this.s.select(ids, add);
    if (ids.length > 0) this.hooks.sound('stein-setzen', 0.35);
    if (this.s.unitIds('arbeiterin').length > 0) this.hooks.tip('waehlen');
  }
  clear(): void {
    this.s.targeting = null;
    this.s.select([]);
  }
  selectArea(ids: readonly number[], add: boolean): void {
    const units = ids.filter(this.s.isOwnUnit);
    if (units.length > 0 || !add) this.select(units, add);
  }
  selectFighters(): void {
    const ids = this.s.ownUnits('waechterin').map((v) => v.id);
    if (ids.length === 0) return void this.no('Noch keine Wächterinnen. Dafür braucht ihr eine Wachstube.');
    this.select(ids);
  }
  selectWorkers(): void {
    this.select(this.s.ownUnits('arbeiterin').map((v) => v.id));
  }
  selectKindOnScreen(id: number, add: boolean): void {
    const v = this.s.book.byId.get(id);
    const k = v && this.s.isOwnUnit(id) ? unitOf(v.kind) : null;
    if (!k) return this.select([id], add);
    this.select(this.s.ownUnits(k).map((o) => o.id), add);
  }
  nextIdle(): void {
    const free = this.s.idleWorkers();
    const list = (free.length > 0 ? free : this.s.ownUnits('arbeiterin')).map((v) => v.id).sort((a, b) => a - b);
    if (list.length === 0) return void this.no('Alle Arbeiterinnen trocknen gerade.');
    this.idleAt = list.find((id) => id > this.idleAt) ?? list[0]!;
    this.select([this.idleAt]);
    this.look(this.idleAt);
  }
  /** Freie Räume zuerst, sonst Erdblöcke, an die ein Gang führt; reihum. */
  nextSpot(): void {
    const at = (k: string) => this.s.book.list.filter((v) => kindOf(v.kind) === k && (k === 'platz' || v.extra === 1)).map((v) => v.id).sort((a, b) => a - b);
    const free = at('platz');
    const list = free.length > 0 ? free : at('erde');
    if (list.length === 0) return void this.no('Hier ist alles gegraben und belegt.');
    this.spotAt = list.find((id) => id > this.spotAt) ?? list[0]!;
    this.select([this.spotAt]);
    this.look(this.spotAt);
  }
  nextGroup(): void {
    this.nextSpot();
  }
  look(id: number): void {
    const v = this.s.book.byId.get(id);
    if (v) this.s.api.current?.focus(v.x, v.z, { glide: true });
  }
  homeView(): void {
    const [x, z] = HOMES[this.s.team];
    this.s.api.current?.focus(x, z, { glide: true });
  }
  /** Orte zum Entscheiden (Königin, fertige Kammer, freier Raum) werden gewählt, Arbeit und Futter sind Ziele. */
  tapSelects(v: ActorView): boolean {
    const k = kindOf(v.kind);
    if (k === 'platz' || k === 'stein') return true;
    if (k === 'koenigin') return v.team === this.s.team && !this.s.selectedUnits().some((u) => this.s.note(u.id).load > 0);
    return this.s.isOwnBuilding(v.id) && !(v.flags & FLAG_UNBUILT);
  }

  /* ---------- Befehle ---------- */

  /** Das Naheliegende am Ziel (Rechtsklick, Antippen mit Auswahl). Graben und Einrichten geht auch ohne Auswahl. */
  context(targetId: number | null, x: number, z: number, q = this.shift): boolean {
    const s = this.s;
    const v = targetId === null ? undefined : s.book.byId.get(targetId);
    const u = s.unitIds();
    const workers = s.unitIds('arbeiterin');
    const more = q ? { q: true as const } : {};
    if (!v) return u.length > 0 && this.order({ c: s.unitIds('waechterin').length > 0 ? 'adv' : 'go', u, x, z, ...more }, x, z, 'gehen');
    const k = kindOf(v.kind);
    const use = (tone: 'nass' | 'arbeiten', who = u): true => this.order({ c: 'use', u: who, id: v.id, ...more }, v.x, v.z, tone);
    if (k === 'platz') return this.select([v.id]), true;
    if (k === 'erde') {
      // Nur der eigene Bau; der andere bleibt dem anderen Volk.
      if (Math.sign(v.x) !== Math.sign(HOMES[s.team][0])) return this.no('Diese Erde gehört zum Bau des anderen Volks.');
      if (v.extra !== 1 && !q) return this.no('Dahin führt noch kein Gang. Grabt zuerst den Block davor.');
      if (u.length > 0 && workers.length === 0) return this.no('Graben können nur Arbeiterinnen.');
      this.hooks.tip('graben');
      return use('arbeiten', workers);
    }
    if (k === 'stein') return this.no('Stein lässt sich nicht graben.');
    if (sourceOf(v.kind)) {
      if (workers.length === 0) return u.length > 0 && this.order({ c: 'adv', u, x: v.x, z: v.z, ...more }, v.x, v.z, 'gehen');
      this.hooks.tip('sammeln');
      return use('arbeiten', workers);
    }
    if (v.team === s.team) {
      if (roomOf(v.kind) && v.flags & FLAG_UNBUILT) return use('arbeiten', workers);
      if (u.length === 0) return this.select([v.id]), true;
      if (k === 'koenigin' && u.some((id) => s.note(id).load > 0)) return use('arbeiten', workers);
      return this.order({ c: 'go', u, x: v.x, z: v.z, ...more }, v.x, v.z, 'gehen');
    }
    const guards = s.unitIds('waechterin');
    if (unitOf(v.kind) && !(v.flags & (FLAG_WET | FLAG_REMEMBERED)) && guards.length > 0) return use('nass', guards);
    return u.length > 0 && this.order({ c: 'go', u, x, z, ...more }, x, z, 'gehen');
  }

  target(x: number, z: number, targetId: number | null, keep = this.shift): void {
    const t = this.s.targeting;
    if (!t) return;
    const u = this.s.unitIds();
    const v = targetId === null ? undefined : this.s.book.byId.get(targetId);
    if (u.length > 0) this.order({ c: t.mode, u, x: v?.x ?? x, z: v?.z ?? z, ...(keep ? { q: true } : {}) }, v?.x ?? x, v?.z ?? z, 'gehen');
    if (!keep) this.s.targeting = null;
    this.s.publish(true);
  }
  advanceTo(x: number, z: number, _targetId: number | null): void {
    const u = this.s.unitIds();
    if (u.length > 0) this.order({ c: 'adv', u, x, z, ...(this.shift ? { q: true } : {}) }, x, z, 'gehen');
  }

  build(k: RoomKind): void {
    const at = this.s.picked();
    if (!at || kindOf(at.kind) !== 'platz') return;
    const why = roomBlock(this.s, k);
    if (why) return void this.no(why);
    this.order({ c: 'build', u: [], id: at.id, k }, at.x, at.z, 'arbeiten');
    this.hooks.tip('kammer');
  }
  hatch(k: UnitKind): void {
    const why = hatchBlock(this.s, k);
    if (why) return void this.no(why);
    this.hooks.send({ c: 'train', k });
    this.hooks.sound('plaettchen-setzen', 0.5);
    this.hooks.tip('schluepfen');
  }

  /** `false`, wenn nichts offen war. */
  escape(): boolean {
    if (this.s.targeting) this.s.targeting = null;
    else if (this.s.live.selected.size > 0) return this.clear(), true;
    else return false;
    this.s.publish(true);
    return true;
  }

  /** Knopf der Befehlsleiste. */
  deck(id: string): void {
    const s = this.s;
    const [head, arg] = id.split(':') as [string, string | undefined];
    const aim = (mode: Targeting['mode']) => {
      s.targeting = s.targeting?.mode === mode ? null : { mode };
      s.publish(true);
    };
    const at = s.picked();
    switch (head) {
      case 'go':
      case 'adv':
        return aim(head);
      case 'gather':
        this.hooks.send({ c: 'gather', u: s.unitIds('arbeiterin') });
        this.hooks.tip('sammeln');
        return this.hooks.sound('zug-hinweis', 0.3);
      case 'stop':
      case 'home':
        this.hooks.send({ c: head, u: s.unitIds() });
        return this.hooks.sound('zug-hinweis', 0.3);
      case 'build':
        return this.build(arg as RoomKind);
      case 'dig':
      case 'help':
        return at ? void this.context(at.id, at.x, at.z, false) : undefined;
      case 'train':
        return this.hatch(arg as UnitKind);
      case 'cancel':
        this.hooks.send(at && at.flags & FLAG_UNBUILT ? { c: 'cancel', id: at.id } : { c: 'cancel' });
        return this.hooks.sound('stein-heraus', 0.4);
      case 'workers':
        return this.selectWorkers();
      case 'guards':
        return this.selectFighters();
      case 'spot':
        return this.nextSpot();
      case 'idle':
        return this.nextIdle();
      case 'homeView':
        return this.homeView();
      case 'map':
        return this.hooks.openMap();
      default:
        return undefined;
    }
  }

  /** Name und Zustand unter dem Zeiger. */
  describe(id: number): string {
    const v = this.s.book.byId.get(id);
    if (!v) return '';
    const name = actorLabel(v.kind);
    const src = sourceOf(v.kind);
    if (src) return v.extra === 0 ? `${name}: leer, wächst nach` : `${name}: noch ${Math.max(1, Math.round((v.extra / 255) * SOURCES[src].max))} Krümel`;
    const k = kindOf(v.kind);
    if (k === 'erde') return v.dry < 0.99 ? `Erde: ${Math.round((1 - v.dry) * 100)} % gegraben` : v.extra === 1 ? 'Erde: hier könnt ihr graben' : 'Erde';
    if (k === 'platz') return 'Freier Raum: Kammer einrichten';
    if (unitOf(v.kind)) return v.flags & FLAG_WET ? `${name}: nass, läuft heim` : `${name}${v.team === this.s.team ? '' : ' vom anderen Volk'}: ${Math.round(v.dry * 100)} % trocken`;
    if (v.flags & FLAG_UNBUILT) return `${name}: ${v.extra} % fertig`;
    return v.team && v.team !== this.s.team ? `${name} des anderen Volks` : name;
  }
}
