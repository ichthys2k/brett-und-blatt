import type { SoundName } from '@brett-und-blatt/ui';

import { ITEMS } from '../items';
import { areaSize, heightAt } from '../map';
import { isOuter } from '../modi';
import { headingOf, isDriver, seatOf, sledOf } from '../schlitten';
import { PHRASES, type FigureState, type PingKind, type Sled, type SledKind, type Pose } from '../types';
import type { Ack, Held } from '../net';
import { Predictor, SNAP, createTrack, retarget, stepTrack, type Track } from '../predict';
import { busyOf, helpersOf, type Busy, type SquadView } from '../view';
import { LOOPS, loopLevels, type LoopName } from './ambience';
import { announceSquad } from './announce';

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
  /** Zwischenwerte von Rahmen zu Rahmen. */
  track: Track;
  vx: number;
  vy: number;
  vz: number;
  duck: boolean;
  pose?: Pose;
  /** Eigenes Squad oder verbündet. */
  own: boolean;
  umbrella: boolean;
  /** Restzeit des weißen Belags (s). */
  flash: number;
  /** Restzeit der Wurfbewegung (s). */
  throwT: number;
  busy: Busy;
  /** Sitzplatz auf einem Schlitten (0 = lenkt) oder `null`. */
  ride: { sled: number; seat: number } | null;
}

/** Schlitten im Bild, weich nachgeführt. */
export interface SledActor {
  id: number;
  kind: SledKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Gezeigtes Tempo (m/s). */
  v: number;
  riders: number[];
  track: Track;
  /** Letzte Marke der Spur. */
  mark: { x: number; z: number };
}

/** Stück der Fahrspur im Schnee. */
export interface SledTrack {
  x: number;
  y: number;
  z: number;
  yaw: number;
  age: number;
}
/** Abstand der Marken (m), Dauer (s) und Vorrat für alle Schlitten zusammen. */
export const TRACK_GAP = 1.2;
export const TRACK_SECONDS = 14;
export const MAX_TRACKS = 480;
/** Ab diesem Tempo stäubt der Schnee. */
const DUST_SPEED = 5;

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
  /** Lautstärke eines Dauerklangs; 0 beendet ihn. */
  loop: (name: LoopName, volume: number) => void;
}

export const PING_TEXT: Readonly<Record<PingKind, string>> = { hier: 'Hier', dahin: 'Dahin', gesehen: 'Gesehen', hilfe: 'Hilfe' };
export const PUFF_SECONDS = 0.45;
export const FLASH_SECONDS = 1;
/** So lange läuft die Wurfbewegung (Clip `schneewurf`). */
const THROW_SECONDS = 0.5;
/** So nah am neuen Ball steht, wer ihn geworfen hat. */
const THROW_NEAR = 3.5;
/** So nah (m) ist das Einschneien anderer Figuren zu hören, die man sieht. */
const SNOWED_HEAR = 40;
/** Abstand (s), in dem die Dauerklänge nachgeführt werden, und ab wann ohne neuen Rahmen die Runde als angehalten gilt (ms). */
const LOOP_EVERY = 0.1;
/** So viele Sekunden vor Schluss läutet in der Arena die Glocke. */
const ARENA_LAST = 30;
const STALE_MS = 700;
/** Ab diesem Tempo (m/s) gilt die eigene Fahrt als begonnen, darunter als zu Ende; dazwischen ändert sich nichts. */
const SLED_GO = 2.5;
const SLED_HALT = 0.4;

/** Wird hier jemand warmgerieben: Die Figur hilft, löst eine Mütze ein oder wird selbst aufgetaut. */
const rubbing = (v: SquadView, id: number): boolean => helpersOf([...v.own, ...v.friends]).has(id) || v.own.some((f) => f.id === id && (f.redeemT > 0 || f.thaw !== null));

export class ClientStore {
  view: SquadView | null = null;
  me = -1;
  /** Zeit des letzten Rahmens (für die Vorausschau der Bälle). */
  at = 0;
  readonly actors = new Map<number, Actor>();
  readonly sleds = new Map<number, SledActor>();
  tracks: SledTrack[] = [];
  puffs: Puff[] = [];
  /** Zuletzt gesehene Blickrichtung des eigenen Kreises (für die Eule). */
  spectate = 0;
  /** Weich nachgeführte Lage des Luftschiffs (Schiff, Mitfahrende und Kamera nehmen dieselbe). */
  readonly ship = { x: 0, z: 0 };
  /** Ort der Kamera und Stärke des Schnitts durch die Bauten (Messung). */
  readonly eye = { x: 0, y: 0, z: 0, cut: 0 };
  /** Zeichenaufrufe und Dreiecke des letzten Bilds (Messung). */
  render: { calls: number; triangles: number } | null = null;
  /** Man steckt mit der Brille in der eigenen Figur: Sie wird nicht gezeichnet. */
  inside = false;
  /** Ich-Ansicht: Die eigene Figur wird nicht gezeichnet. */
  firstPerson = false;
  /** Vorhersage der eigenen Figur; nur bei Gästen, die Leitung rechnet selbst. */
  predictor: Predictor | null = null;
  /** Gehaltene Eingaben für die Vorhersage. */
  held: () => Held = () => ({});
  /** Üblicher Abstand der Rahmen (s). */
  private gap = 0.1;
  version = 0;
  private lastEmit = 0;
  private readonly listeners = new Set<() => void>();
  hooks: StoreHooks = { note: () => undefined, sound: () => undefined, loop: () => undefined };
  private loopT = 0;
  /** Ist der eigene Schlitten in Fahrt gekommen? Dann klingt das Anhalten einmal. */
  private sliding = false;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = (): number => this.version;

  reset(): void {
    this.view = null;
    this.me = -1;
    this.actors.clear();
    this.sleds.clear();
    this.tracks = [];
    this.puffs = [];
    this.spectate = 0;
    this.sliding = false;
    this.predictor?.reset();
    this.emit();
  }

  private emit(): void {
    this.version += 1;
    this.lastEmit = performance.now();
    for (const l of this.listeners) l();
  }

  /** Ausgeblendete Mitglieder (Leuteband): ihre Zeichen und Sätze erscheinen nicht. */
  hidden: (memberId: string) => boolean = () => false;

  apply(seenView: SquadView, me: number, ack?: Ack): void {
    const shown = (by: number): boolean => {
      const member = (seenView.own.find((f) => f.id === by) ?? seenView.friends.find((f) => f.id === by))?.by;
      return !member || by === me || !this.hidden(member);
    };
    const view: SquadView = { ...seenView, pings: seenView.pings.filter((p) => shown(p.by)), says: seenView.says.filter((p) => shown(p.by)) };
    const before = this.view;
    this.view = view;
    this.me = me;
    const now = performance.now();
    if (before) this.gap += (Math.min(0.4, (now - this.at) / 1000) - this.gap) * 0.1;
    this.at = now;
    const mine = view.own.find((f) => f.id === me);
    if (mine) this.predictor?.correct({ map: view.map, walls: view.walls, mode: view.mode }, mine, ack, view.sleds);
    if (before) this.compare(before, view, me);
    const helping = helpersOf([...view.own, ...view.friends]);
    const seen = new Set<number>();
    const put = (id: number, squad: number, state: FigureState, x: number, y: number, z: number, yaw: number, own: boolean, umbrella: boolean, busy: Busy, duck = false, pose?: Pose): void => {
      seen.add(id);
      const a = this.actors.get(id);
      // Zurück an einem Startpunkt der Arena: nicht quer durch die Häuser hinübergleiten.
      // Völkerball: Der Wechsel zwischen Feld und Außenstreifen ist ein Sprung, kein Weg.
      const moved = view.mode === 'voelkerball' && a !== undefined && isOuter(squad, a.z) !== isOuter(squad, z);
      if (!a || moved || before?.arena?.freeze?.round !== view.arena?.freeze?.round || Math.hypot(a.x - x, a.z - z) > (a.state === 'snowed' && state === 'up' && view.arena ? 1 : 40)) {
        this.actors.set(id, { id, squad, state, x, y, z, yaw, track: createTrack({ x, y, z, yaw }), vx: 0, vy: 0, vz: 0, duck, own, umbrella, busy, pose, flash: a?.flash ?? 0, throwT: 0, ride: null });
        return;
      }
      retarget(a.track, { x, y, z, yaw }, this.gap);
      Object.assign(a, { squad, state, own, umbrella, busy, duck, pose });
    };
    for (const f of view.own) if (f.state !== 'out') put(f.id, f.squad, f.state, f.x, f.y, f.z, f.yaw, true, f.shield >= 0, busyOf(f, helping), f.duck, f.pose);
    for (const o of view.friends) if (o.state !== 'out') put(o.id, o.squad, o.state, o.x, o.y, o.z, o.yaw, true, o.umbrella, o.busy, o.duck, o.pose);
    for (const o of [...view.others, ...view.veiled]) put(o.id, o.squad, o.state, o.x, o.y, o.z, o.yaw, false, o.umbrella, o.busy, o.duck, o.pose);
    for (const id of this.actors.keys()) if (!seen.has(id)) this.actors.delete(id);
    this.applySleds(view.sleds);
    if (!before || before.phase !== view.phase || before.place !== view.place || this.at - this.lastEmit > 120) this.emit();
  }

  private applySleds(list: readonly Sled[]): void {
    for (const a of this.actors.values()) a.ride = null;
    const known = new Set(list.map((s) => s.id));
    for (const id of this.sleds.keys()) if (!known.has(id)) this.sleds.delete(id);
    for (const s of list) {
      const { x, y, z, yaw } = s;
      let a = this.sleds.get(s.id);
      if (!a || Math.hypot(a.x - x, a.z - z) > 40) this.sleds.set(s.id, (a = { id: s.id, kind: s.kind, x, y, z, yaw, v: s.v, riders: [], track: createTrack({ x, y, z, yaw }), mark: { x, z } }));
      else retarget(a.track, { x, y, z, yaw }, this.gap);
      a.v = s.v;
      a.riders = [...s.riders];
      s.riders.forEach((id, seat) => {
        const actor = this.actors.get(id);
        if (actor) actor.ride = { sled: s.id, seat };
      });
    }
  }

  /** Weltpunkt zu einer Stelle der Karte (0..1 von links oben). */
  mapPoint(x: number, y: number): { x: number; z: number } {
    const area = this.view!.area;
    const span = areaSize(area);
    return { x: area.x + (x - 0.5) * span, z: area.z + (y - 0.5) * span };
  }

  /** Lenkt die eigene Figur? */
  driving(): boolean {
    const me = this.view?.own.find((f) => f.id === this.me);
    return Boolean(me && isDriver(sledOf(this.view!.sleds, me), me.id));
  }

  /** Schlitten je Bild: am Lenker ausgerichtet, damit Figur und Schlitten nie auseinanderlaufen; dazu Spur und Staub. */
  private stepSleds(dt: number): void {
    const own = this.predictor?.ride() ?? null;
    for (const s of this.sleds.values()) {
      stepTrack(s.track, dt);
      Object.assign(s, { x: s.track.x, y: s.track.y, z: s.track.z, yaw: own?.id === s.id ? own.yaw : s.track.yaw });
      const driver = this.actors.get(s.riders[0] ?? -1);
      if (driver) {
        const seat = seatOf(s, 0);
        Object.assign(s, { x: s.x + driver.x - seat.x, y: driver.y, z: s.z + driver.z - seat.z });
      }
      // Wer hinten sitzt, folgt dem gezeigten Schlitten.
      const back = this.actors.get(s.riders[1] ?? -1);
      if (back) {
        const seat = seatOf(s, 1);
        Object.assign(back, { x: seat.x, y: s.y, z: seat.z });
      }
      for (const id of s.riders) {
        const a = this.actors.get(id);
        if (a) a.yaw = s.yaw;
      }
      const gone = Math.hypot(s.x - s.mark.x, s.z - s.mark.z);
      if (gone < TRACK_GAP) continue;
      if (gone < 8 && this.view) {
        const n = Math.floor(gone / TRACK_GAP);
        const yaw = Math.atan2(s.x - s.mark.x, -(s.z - s.mark.z));
        const h = headingOf(yaw);
        for (let i = 1; i <= n; i += 1) {
          const [x, z] = [s.mark.x + h.x * TRACK_GAP * (i - 0.5), s.mark.z + h.z * TRACK_GAP * (i - 0.5)];
          this.tracks.push({ x, y: heightAt(this.view.map, x, z), z, yaw, age: 0 });
        }
        if (s.v > DUST_SPEED) this.puffs.push({ x: s.x - h.x, y: s.y + 0.1, z: s.z - h.z, age: 0.12 });
        s.mark = { x: s.mark.x + h.x * TRACK_GAP * n, z: s.mark.z + h.z * TRACK_GAP * n };
      } else s.mark = { x: s.x, z: s.z };
    }
    for (const t of this.tracks) t.age += dt;
    if (this.tracks.length > MAX_TRACKS || (this.tracks[0]?.age ?? 0) > TRACK_SECONDS) this.tracks = this.tracks.filter((t) => t.age <= TRACK_SECONDS).slice(-MAX_TRACKS);
  }

  private compare(a: SquadView, b: SquadView, me: number): void {
    const { note, sound } = this.hooks;
    const now = new Set(b.balls.map((x) => x.id));
    const age = (performance.now() - this.at) / 1000;
    const [was, self] = [a, b].map((v) => v.own.find((f) => f.id === me));
    // Ein Ball mehr mitten in der Abklingzeit, ohne zu formen: gefangen.
    const caught = Boolean(was && self && self.balls > was.balls && was.packT === 0 && self.packT === 0 && self.catchCooldown > 0);
    /** Der Aufschlag bei der eigenen Figur klingt je Rahmen nur einmal. */
    let thud = false;
    for (const ball of a.balls) {
      if (now.has(ball.id)) continue;
      const p = { x: ball.x + ball.vx * Math.max(0.05, age), y: Math.max(0.1, ball.y + ball.vy * 0.05), z: ball.z + ball.vz * Math.max(0.05, age), age: 0 };
      this.puffs.push(p);
      for (const actor of this.actors.values()) {
        if (Math.hypot(actor.x - p.x, actor.z - p.z) < 1.4 && Math.abs(actor.y + 1 - p.y) < 1.6 && actor.state === 'up') {
          actor.flash = FLASH_SECONDS;
          if (actor.id !== me) sound('sg-treffer', ball.own ? 0.4 : 0.2);
          else if (!caught) {
            thud = true;
            sound('sg-treffer', 0.6);
          }
          break;
        }
      }
    }
    const known = new Set(a.balls.map((x) => x.id));
    for (const ball of b.balls) {
      if (known.has(ball.id)) continue;
      if (ball.own) sound('sg-wurf', 0.4);
      // Wer hat geworfen? Der Rahmen sagt es nicht; die nächste Figur auf der passenden Seite macht die Wurfbewegung.
      let best: Actor | null = null;
      let near = THROW_NEAR;
      for (const actor of this.actors.values()) {
        const far = Math.hypot(actor.x - ball.x, actor.z - ball.z);
        if (actor.own === ball.own && actor.state === 'up' && far < near) [best, near] = [actor, far];
      }
      if (best) best.throwT = THROW_SECONDS;
    }
    const old = new Map(a.own.map((f) => [f.id, f]));
    for (const f of b.own) {
      const o = old.get(f.id);
      if (!o) continue;
      const mine = f.id === me;
      if (mine && (f.score ?? 0) > (o.score ?? 0)) {
        note({ text: 'Eingeschneit! Ein Punkt für dich.', tone: 'success' });
        sound('sieg', 0.3);
      }
      if (mine && f.state === 'up' && (f.warmth < o.warmth || f.clothing < o.clothing)) {
        const actor = this.actors.get(f.id);
        if (actor) actor.flash = FLASH_SECONDS;
        note({ text: f.clothing < o.clothing ? 'Kleidung fängt Treffer ab.' : 'Brr! Eine Stufe kälter.', tone: 'warning' });
        if (!thud) sound('sg-treffer', 0.6);
      }
      if (b.mode === 'voelkerball' && isOuter(f.squad, f.z) !== isOuter(o.squad, o.z) && b.arena?.freeze?.round === a.arena?.freeze?.round) {
        const out = isOuter(f.squad, f.z);
        if (mine) {
          note(out ? { text: 'Getroffen! Wirf jetzt von außen weiter.', tone: 'warning' } : { text: 'Volltreffer! Du bist zurück im Feld.', tone: 'success' });
          sound(out ? 'sg-einschneien' : 'sg-auftauen', 0.6);
        } else note(out ? { text: 'Jemand aus deinem Team ist getroffen.', tone: 'warning' } : { text: 'Jemand aus deinem Team ist zurück!', tone: 'success' });
      }
      // Im Getümmel der Arena zählt nur das eigene Auf und Ab, sonst reißen die Meldungen nicht ab.
      if (b.mode === 'frost' && f.state !== o.state && b.arena?.freeze?.round === a.arena?.freeze?.round) {
        if (f.state === 'snowed') {
          note({ text: mine ? 'Du bist eingeschneit. Warte auf Hilfe.' : 'Mitglied eingeschneit!', tone: 'warning' });
          sound('sg-einschneien', mine ? 0.7 : 0.35);
        } else if (o.state === 'snowed' && f.state === 'up') {
          note({ text: mine ? 'Aufgetaut! Weiter geht’s.' : 'Aufgetaut!', tone: 'success' });
          sound('sg-auftauen', mine || o.thaw?.by === me ? 0.6 : 0.35);
        }
      } else if (b.arena && b.mode !== 'frost' && f.state !== o.state) {
        if (mine && f.state === 'snowed') {
          note({ text: 'Du bist eingeschneit.', tone: 'warning' });
          sound('sg-einschneien', 0.7);
        } else if (mine && f.state === 'up') {
          note({ text: 'Weiter geht’s! Du bist kurz geschützt.', tone: 'success' });
          sound('sg-auftauen', 0.6);
        }
      } else if (b.mode !== 'frost' && f.state !== o.state) {
        if (f.state === 'snowed') {
          note({ text: mine ? 'Du bist eingeschneit.' : 'Mitglied eingeschneit!', tone: 'warning' });
          sound('sg-einschneien', mine ? 0.7 : 0.35);
        }
        else if (o.state === 'snowed' && f.state === 'up') {
          note({ text: mine ? 'Aufgetaut! Weiter geht’s.' : 'Aufgetaut!', tone: 'success' });
          sound('sg-auftauen', mine || o.thaw?.by === me ? 0.6 : 0.35);
        } else if (f.state === 'out') note({ text: mine ? 'Du bist ausgeschieden.' : 'Mitglied ausgeschieden.', tone: 'warning' });
        else if (o.state === 'out' && f.state === 'gliding') {
          note({ text: mine ? 'Du bist zurück!' : 'Dein Mitglied ist zurück!', tone: 'success' });
          sound('sieg', 0.3);
        }
        else if (f.state === 'up' && o.state === 'gliding' && mine) sound('sg-landen', 0.6);
      }
      if (mine && f.dazeT > o.dazeT) {
        note({ text: 'Hoppla! Du bist vom Schlitten gepurzelt.', tone: 'info' });
      } else if (mine && f.sled >= 0 && o.sled < 0) sound('schritt-schnee', 0.5);
      if (mine) {
        const count = (x: typeof f) => x.bar.reduce((n, s) => n + (s ? s.count : 0), 0) + x.clothing;
        const got = f.bar.find((s, i) => s && (o.bar[i]?.type !== s.type || o.bar[i]!.count < s.count));
        if (count(f) > count(o) || (got && !o.bar.some((s) => s?.type === got.type))) {
          note({ text: got ? `Gefunden: ${ITEMS[got.type].name}` : 'Warme Kleidung angezogen.', tone: 'success' });
          sound('stein-setzen', 0.5);
        }
        if (f.balls > o.balls) {
          if (caught) {
            note({ text: b.mode === 'vorrat' ? 'Gefangen! Dein Beutel ist wieder voll.' : 'Gefangen! Ein Ball mehr.', tone: 'success' });
            sound('stein-setzen', 0.5);
          } else sound('schritt-schnee', 0.35);
        }
        if (f.caps.length > o.caps.length) note({ text: 'Mütze dabei! Ab zum Lagerfeuer.', tone: 'success' });
      }
    }
    const [before, after] = [a.arena?.freeze, b.arena?.freeze];
    // Die Pause beginnt: Der Durchgang ist entschieden.
    if (after && after.pause > 0 && !before?.pause) {
      note({ text: after.last < 0 ? 'Unentschieden in diesem Durchgang.' : after.last === b.squad ? 'Der Durchgang geht an euch!' : 'Der Durchgang geht an das andere Team.', tone: after.last === b.squad ? 'success' : 'info' });
      sound('ansage-glocke', 0.5);
    }
    if (before && after && after.round > before.round) sound('los-pfiff', 0.5);
    this.hearOthers(a, b, me);
    if (rubbing(b, me) && !rubbing(a, me)) sound('sg-warmreiben', 0.5);
    this.hearSled(b, was?.sled ?? -1, self);
    if (a.phase !== b.phase && b.phase === (b.arena ? 'play' : 'flight')) sound('los-pfiff', 0.5);
    if (a.arena && b.arena && a.arena.left > ARENA_LAST && b.arena.left <= ARENA_LAST && b.phase === 'play') {
      note({ text: `Noch ${ARENA_LAST} Sekunden!`, tone: 'warning' });
      sound('ansage-glocke', 0.5);
    }
    if (b.phase === 'play' && a.storm.stage !== b.storm.stage && b.storm.stage === 'shrink') {
      note({ text: 'Der Sturm zieht sich zu.', tone: 'warning' });
      sound('ansage-glocke', 0.5);
    }
    if (b.drops.length > a.drops.length) note({ text: 'Ein Paketballon sinkt. Schau auf die Karte.', tone: 'info' });
    for (const p of b.pings) {
      if (p.by !== me && !a.pings.some((q) => q.by === p.by && q.x === p.x && q.z === p.z)) {
        note({ text: `${b.friends.some((f) => f.id === p.by) ? 'Team' : 'Squad'} zeigt: ${PING_TEXT[p.kind]}`, tone: 'info' });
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
    announceSquad(a, b, me);
  }

  /** Einschneien und Auftauen bei Verbündeten und sichtbaren Fremden in der Nähe. */
  private hearOthers(a: SquadView, b: SquadView, me: number): void {
    const self = b.own.find((f) => f.id === me);
    if (!self) return;
    const old = new Map([...a.friends, ...a.others, ...a.veiled].map((o) => [o.id, o]));
    const thawed = new Set(a.friends.filter((f) => f.thaw?.by === me).map((f) => f.id));
    for (const o of [...b.friends, ...b.others, ...b.veiled]) {
      const state = old.get(o.id)?.state;
      if (state === 'up' && o.state === 'snowed' && Math.hypot(o.x - self.x, o.z - self.z) < SNOWED_HEAR) this.hooks.sound('sg-einschneien', 0.25);
      else if (state === 'snowed' && o.state === 'up' && thawed.has(o.id)) this.hooks.sound('sg-auftauen', 0.6);
    }
  }

  /** Einmal der Bremsklang, wenn die eigene Fahrt endet: angehalten, in voller Fahrt abgestiegen oder heruntergepurzelt. */
  private hearSled(view: SquadView, before: number, me: SquadView['own'][number] | undefined): void {
    const sled = me && me.sled >= 0 ? view.sleds.find((s) => s.id === me.sled) : undefined;
    if (sled && sled.v > SLED_GO) this.sliding = true;
    else if (sled ? sled.v < SLED_HALT : true) {
      // Eingeschneit vom Schlitten: Dafür gibt es schon einen Klang.
      if (this.sliding && me?.state === 'up') this.hooks.sound('sg-schlitten-stopp', 0.5);
      else if (!sled && before >= 0 && me?.state === 'up') this.hooks.sound('schritt-schnee', 0.4);
      this.sliding = false;
    }
  }

  /** Alle Dauerklänge aus (Runde verlassen, Reiter verborgen). */
  silence(): void {
    for (const name of LOOPS) this.hooks.loop(name, 0);
  }

  private stepLoops(dt: number): void {
    this.loopT -= dt;
    if (this.loopT > 0) return;
    this.loopT = LOOP_EVERY;
    if (!this.view) return this.silence();
    const levels = loopLevels(this.view, this.me);
    // Allein hält ein offenes Fenster die Runde an, dann gleiten auch die Kufen nicht.
    if (performance.now() - this.at > STALE_MS) levels['sg-schlitten-fahrt'] = 0;
    for (const name of LOOPS) this.hooks.loop(name, levels[name]);
  }

  /** Je Bild: Bewegung nachführen, Belag und Puffs altern. */
  step(dt: number): void {
    const view = this.view;
    this.stepLoops(dt);
    if (view) this.predictor?.advance({ map: view.map, walls: view.walls, mode: view.mode }, this.held(), dt);
    const mine = this.predictor?.spot() ?? null;
    for (const a of this.actors.values()) {
      const [ox, oy, oz] = [a.x, a.y, a.z];
      stepTrack(a.track, dt);
      const to = a.id === this.me && mine ? { ...mine, yaw: this.held().look ?? a.track.yaw } : a.track;
      // Höchstens einen Schritt neben der Strecke; nach Aussetzern gleitet die Figur schnell heran.
      const k = Math.hypot(to.x - a.x, to.z - a.z) > SNAP ? 1 : Math.min(1, dt * 40);
      a.x += (to.x - a.x) * k;
      a.y += (to.y - a.y) * k;
      a.z += (to.z - a.z) * k;
      a.yaw += Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)) * k;
      if (dt > 0) {
        const s = Math.min(1, dt * 15);
        a.vx += ((a.x - ox) / dt - a.vx) * s;
        a.vz += ((a.z - oz) / dt - a.vz) * s;
        a.vy += ((a.y - oy) / dt - a.vy) * s;
      }
      if (a.throwT > 0) a.throwT = Math.max(0, a.throwT - dt);
      if (a.flash > 0) a.flash = Math.max(0, a.flash - dt);
    }
    this.stepSleds(dt);
    const ship = view?.ship;
    if (ship) {
      const near = Math.hypot(ship.x - this.ship.x, ship.z - this.ship.z) < 40 ? Math.min(1, dt * 8) : 1;
      this.ship.x += (ship.x - this.ship.x) * near;
      this.ship.z += (ship.z - this.ship.z) * near;
    }
    for (const p of this.puffs) p.age += dt;
    if (this.puffs.some((p) => p.age > PUFF_SECONDS)) this.puffs = this.puffs.filter((p) => p.age <= PUFF_SECONDS);
  }
}
