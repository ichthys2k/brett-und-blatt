import type { SoundName } from '@brett-und-blatt/ui';

import { ITEMS } from '../items';
import { PHRASES, type FigureState, type PingKind } from '../types';
import type { SquadView } from '../view';

/*
 * Zwischenspeicher zwischen Rahmen (höchstens 20 je Sekunde) und Bildschleife: weiche Bewegung, Schnee-Puffs, weißer
 * Belag nach einem Treffer und die Meldungen, die sich aus dem Unterschied zweier Rahmen ergeben. Kein React, kein three.
 */

export interface Actor {
  id: number;
  squad: number;
  state: FigureState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tx: number;
  ty: number;
  tz: number;
  tyaw: number;
  vx: number;
  vz: number;
  own: boolean;
  umbrella: boolean;
  /** Restzeit des weißen Belags (s). */
  flash: number;
}

export interface Puff {
  x: number;
  y: number;
  z: number;
  age: number;
}

export interface Note {
  text: string;
  tone: 'info' | 'success' | 'warning';
}

export interface StoreHooks {
  note: (n: Note) => void;
  sound: (name: SoundName, volume?: number) => void;
}

export const PING_TEXT: Readonly<Record<PingKind, string>> = { hier: 'Hier', dahin: 'Dahin', gesehen: 'Gesehen', hilfe: 'Hilfe' };
export const PUFF_SECONDS = 0.45;
const FLASH_SECONDS = 1;

export class ClientStore {
  view: SquadView | null = null;
  me = -1;
  /** Zeit des letzten Rahmens (für die Vorausschau der Bälle). */
  at = 0;
  readonly actors = new Map<number, Actor>();
  puffs: Puff[] = [];
  /** Zuletzt gesehene Blickrichtung des eigenen Kreises (für die Eule). */
  spectate = 0;
  /** Weich nachgeführte Lage des Luftschiffs (Schiff, Mitfahrende und Kamera nehmen dieselbe). */
  readonly ship = { x: 0, z: 0 };
  /** Zeichenaufrufe und Dreiecke des letzten Bilds (Messung). */
  render: { calls: number; triangles: number } | null = null;
  version = 0;
  private lastEmit = 0;
  private readonly listeners = new Set<() => void>();
  hooks: StoreHooks = { note: () => undefined, sound: () => undefined };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = (): number => this.version;

  reset(): void {
    this.view = null;
    this.me = -1;
    this.actors.clear();
    this.puffs = [];
    this.spectate = 0;
    this.emit();
  }

  private emit(): void {
    this.version += 1;
    this.lastEmit = performance.now();
    for (const l of this.listeners) l();
  }

  /** Ausgeblendete Mitglieder (Leuteband): ihre Zeichen und Sätze erscheinen nicht. */
  hidden: (memberId: string) => boolean = () => false;

  apply(seenView: SquadView, me: number): void {
    const shown = (by: number): boolean => {
      const member = seenView.own.find((f) => f.id === by)?.by;
      return !member || by === me || !this.hidden(member);
    };
    const view: SquadView = { ...seenView, pings: seenView.pings.filter((p) => shown(p.by)), says: seenView.says.filter((p) => shown(p.by)) };
    const before = this.view;
    this.view = view;
    this.me = me;
    this.at = performance.now();
    if (before) this.compare(before, view, me);
    const seen = new Set<number>();
    const put = (id: number, squad: number, state: FigureState, x: number, y: number, z: number, yaw: number, own: boolean, umbrella: boolean): void => {
      seen.add(id);
      const a = this.actors.get(id);
      if (!a || Math.hypot(a.x - x, a.z - z) > 40) {
        this.actors.set(id, { id, squad, state, x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, vx: 0, vz: 0, own, umbrella, flash: a?.flash ?? 0 });
        return;
      }
      Object.assign(a, { squad, state, tx: x, ty: y, tz: z, tyaw: yaw, own, umbrella });
    };
    for (const f of view.own) if (f.state !== 'out') put(f.id, f.squad, f.state, f.x, f.y, f.z, f.yaw, true, f.shield >= 0);
    for (const o of view.others) put(o.id, o.squad, o.state, o.x, o.y, o.z, o.yaw, false, o.umbrella);
    for (const id of this.actors.keys()) if (!seen.has(id)) this.actors.delete(id);
    if (!before || before.phase !== view.phase || before.place !== view.place || this.at - this.lastEmit > 120) this.emit();
  }

  private compare(a: SquadView, b: SquadView, me: number): void {
    const { note, sound } = this.hooks;
    const now = new Set(b.balls.map((x) => x.id));
    const age = (performance.now() - this.at) / 1000;
    for (const ball of a.balls) {
      if (now.has(ball.id)) continue;
      const p = { x: ball.x + ball.vx * Math.max(0.05, age), y: Math.max(0.1, ball.y + ball.vy * 0.05), z: ball.z + ball.vz * Math.max(0.05, age), age: 0 };
      this.puffs.push(p);
      for (const actor of this.actors.values()) {
        if (Math.hypot(actor.x - p.x, actor.z - p.z) < 1.4 && Math.abs(actor.y + 1 - p.y) < 1.6 && actor.state === 'up') {
          actor.flash = FLASH_SECONDS;
          sound('wasser-platschen', actor.id === me ? 0.6 : 0.25);
          break;
        }
      }
    }
    if (b.balls.some((x) => x.own && !a.balls.some((y) => y.id === x.id))) sound('zielen', 0.3);
    const old = new Map(a.own.map((f) => [f.id, f]));
    for (const f of b.own) {
      const o = old.get(f.id);
      if (!o) continue;
      const mine = f.id === me;
      if (mine && f.state === 'up' && (f.warmth < o.warmth || f.clothing < o.clothing)) {
        const actor = this.actors.get(f.id);
        if (actor) actor.flash = FLASH_SECONDS;
        note({ text: f.clothing < o.clothing ? 'Deine Kleidung hat den Treffer abgefangen.' : 'Brr! Eine Wärmestufe weniger.', tone: 'warning' });
        sound('treffer', 0.5);
      }
      if (f.state !== o.state) {
        if (f.state === 'snowed') note({ text: mine ? 'Du bist eingeschneit. Warte, bis dich jemand auftaut.' : 'Ein Mitglied deines Squads ist eingeschneit.', tone: 'warning' });
        else if (o.state === 'snowed' && f.state === 'up') {
          note({ text: mine ? 'Aufgetaut! Weiter geht’s.' : 'Aufgetaut!', tone: 'success' });
          sound('sieg', 0.3);
        } else if (f.state === 'out') note({ text: mine ? (b.own.length > 1 ? 'Für dich ist die Runde vorbei. Du fliegst als Eule mit.' : 'Für dich ist die Runde vorbei.') : 'Ein Mitglied deines Squads ist ausgeschieden.', tone: 'warning' });
        else if (f.state === 'up' && o.state === 'gliding' && mine) sound('schritt-schnee', 0.6);
      }
      if (mine) {
        const count = (x: typeof f) => x.bar.reduce((n, s) => n + (s ? s.count : 0), 0) + x.clothing;
        if (count(f) > count(o)) {
          const got = f.bar.find((s, i) => s && (!o.bar[i] || o.bar[i]!.count < s.count));
          note({ text: got ? `Gefunden: ${ITEMS[got.type].name}` : 'Warme Kleidung angezogen.', tone: 'success' });
          sound('stein-setzen', 0.5);
        }
        if (f.balls > o.balls) sound('schritt-schnee', 0.35);
        if (f.caps.length > o.caps.length) note({ text: 'Mütze eingesammelt: am Lagerfeuer einlösen (Benutzen halten).', tone: 'success' });
      }
    }
    if (a.phase !== b.phase && b.phase === 'flight') sound('los-pfiff', 0.5);
    if (b.phase === 'play' && a.storm.stage !== b.storm.stage && b.storm.stage === 'shrink') {
      note({ text: 'Der Sturm zieht sich zu.', tone: 'warning' });
      sound('ansage-glocke', 0.5);
    }
    if (b.drops.length > a.drops.length) note({ text: 'Ein Paketballon sinkt. Schau auf die Karte.', tone: 'info' });
    for (const p of b.pings) {
      if (p.by !== me && !a.pings.some((q) => q.by === p.by && q.x === p.x && q.z === p.z)) {
        note({ text: `Squad zeigt: ${PING_TEXT[p.kind]}`, tone: 'info' });
        sound('schnellnachricht', 0.4);
      }
    }
    for (const s of b.says) {
      if (!a.says.some((q) => q.by === s.by && q.phrase === s.phrase)) {
        note({ text: `${s.by === me ? 'Du' : 'Squad'}: ${PHRASES[s.phrase] ?? ''}`, tone: 'info' });
        sound('schnellnachricht', 0.4);
      }
    }
    if (a.place === 0 && b.place > 0) sound(b.place === 1 ? 'sieg' : 'niederlage', 0.6);
  }

  /** Je Bild: Bewegung nachführen, Belag und Puffs altern. */
  step(dt: number): void {
    const k = Math.min(1, dt * 14);
    for (const a of this.actors.values()) {
      const [ox, oz] = [a.x, a.z];
      a.x += (a.tx - a.x) * k;
      a.y += (a.ty - a.y) * k;
      a.z += (a.tz - a.z) * k;
      const turn = Math.atan2(Math.sin(a.tyaw - a.yaw), Math.cos(a.tyaw - a.yaw));
      a.yaw += turn * k;
      if (dt > 0) {
        a.vx = (a.x - ox) / dt;
        a.vz = (a.z - oz) / dt;
      }
      if (a.flash > 0) a.flash = Math.max(0, a.flash - dt);
    }
    const ship = this.view?.ship;
    if (ship) {
      const near = Math.hypot(ship.x - this.ship.x, ship.z - this.ship.z) < 40 ? Math.min(1, dt * 8) : 1;
      this.ship.x += (ship.x - this.ship.x) * near;
      this.ship.z += (ship.z - this.ship.z) * near;
    }
    for (const p of this.puffs) p.age += dt;
    if (this.puffs.some((p) => p.age > PUFF_SECONDS)) this.puffs = this.puffs.filter((p) => p.age <= PUFF_SECONDS);
  }
}
