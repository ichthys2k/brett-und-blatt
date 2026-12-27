import type { AlertTone, HudIcon } from '@brett-und-blatt/hud/light';
import { FLAG_WET, PING_KINDS, PING_SECONDS, TEAM_INFO, TEAM_PHRASES, unpackActors, unpackGrid, type PingKind } from '@brett-und-blatt/strategie/light';
import type { GroundLayer, GroundMark, StageApi, StageLive } from '@brett-und-blatt/strategie/stage';
import type { SoundName } from '@brett-und-blatt/ui';

import { ARENA_SIZE, spawnOf, stoveOf } from '../arena';
import { BELL_SPOTS, MANTLE_SPOT, FIRE_SPOTS } from '../yards';
import { MAPS, type MapSpec } from '../maps';
import { NEWS } from '../core';
import type { ArenaFrame, ArenaOwn } from '../game';
import { HEROES, HERO_IDS, SLOTS, type AbilityDef } from '../heroes';
import { BUFF_KINDS, kindIndex, type ArenaCommand } from '../types';
import { abilitiesFor, aimShapes, freshRows, newsText, readArea, readFx, type ArenaAreaView } from '../view';
import { ICON } from './icons';
import { ArenaBook, OwnMotion } from './predict';
import type { ArenaSettings } from './settings';
import { canThrowAt, friendNear, nearestTarget } from './targets';
import { announce, announceTimeLeft } from '@brett-und-blatt/ui/announcer';

/*
 * Laufzeit einer Runde außerhalb von React: Rahmen entgegennehmen, Bühne füttern, Kamera, Zielen, Befehle und Klänge.
 * React bekommt nur Bescheid (`subscribe`), höchstens etwa sieben Mal je Sekunde.
 */

export type AimSource = 'taste' | 'daumen' | 'pad';
export interface Aiming {
  slot: number;
  source: AimSource;
  /** Zielpunkt (Daumen und Controller: Richtung und Weite ab der Figur). */
  dx: number;
  dz: number;
  far: number;
}

export interface ArenaNote {
  id: string;
  text: string;
  tone: AlertTone;
  icon?: HudIcon;
  at?: readonly [number, number];
}

export interface SessionHooks {
  command: (c: ArenaCommand) => void;
  note: (n: ArenaNote) => void;
  sound: (name: SoundName, volume: number) => void;
  /** Eigene Aktionen für Hinweise und Quests. */
  did: (what: string) => void;
}

const NOTIFY_MS = 140;
const PEEK_MS = 1300;
const STICK_MS = 210;
const DUCK = HERO_IDS.indexOf('ente');
const BELL = HERO_IDS.indexOf('klara');

const AREA_COLOR: Readonly<Record<ArenaAreaView['kind'], string>> = {
  platscher: '#4fbdf0', konfetti: '#c77bff', wuerfel: '#59c08f', stampfer: '#9fb4d6', mischen: '#a06be0',
  teppich: '#ff9a62', herzregen: '#ff7fa3', spur: '#aee4fb', rutsche: '#8fdcff', festung: '#f2c14e',
  laterne: '#ffd76a', ausruf: '#ffd76a', banane: '#f7dc4a', ofentuer: '#ff9a3c', mehlsack: '#f4ead2', mutschel: '#e0a24c', mutscheltag: '#e0a24c', schneewirbel: '#cfe8ff', mehlstaub: '#f4ead2', erdbeben: '#a87b4a', sicher: '#7ee08a', wende: '#c9a2ff', matsch: '#8fb0c8',
};

/** Warum eine Fähigkeit gerade nicht geht, in Worten; leer, wenn sie geht. */
export function whyNot(own: ArenaOwn, slot: number): string {
  const def = abilitiesFor(own)[slot];
  if (own.giant) {
    if (!def) return 'Als Schneeriese hast du nur Riesenball und Riesenstampfer';
    return own.giant[1 + slot]! > 0 ? `Bereit in ${Math.ceil(own.giant[1 + slot]!)} s` : '';
  }
  if (!def) return 'Gerade nicht möglich';
  if (own.ranks[slot]! <= 0) return slot === 3 ? 'Ab Stufe 4' : 'Noch nicht gelernt';
  if (own.wet > 0) return 'Erst wieder trocken werden';
  if (own.cd[slot]! > 0) return `Bereit in ${Math.ceil(own.cd[slot]!)} s`;
  if (own.buffs.some(([k]) => BUFF_KINDS[k!] === 'aussetzen')) return 'Du setzt gerade aus';
  if (own.puste < (def.cost[own.ranks[slot]! - 1] ?? 0)) return 'Zu wenig Puste';
  return own.ready[slot] ? '' : 'Gerade nicht möglich';
}

export class ArenaSession {
  readonly motion = new OwnMotion();
  readonly book = new ArenaBook(this.motion);
  readonly ground: GroundLayer = { paint: null, fog: new Uint8Array(ARENA_SIZE * ARENA_SIZE), version: 0 };
  readonly live: StageLive = { selected: new Set(), hovered: null, own: null, aims: [], marks: [] };
  readonly apiRef: { current: StageApi | null } = { current: null };
  readonly follow: { current: number | null } = { current: null };
  /** Namensschilder der Figuren (DOM), je Bild verschoben. */
  readonly plates = new Map<number, HTMLElement>();
  frame: ArenaFrame | null = null;
  round = -1;
  version = 0;
  settings: ArenaSettings;
  hooks: SessionHooks;
  aiming: Aiming | null = null;
  /** Mauszeiger relativ zur Bühne; `null` außerhalb. */
  pointer: { x: number; y: number } | null = null;
  /** Schwenk der Pfeiltasten (−1 bis 1). */
  readonly pan = { x: 0, z: 0 };
  paused = false;
  frozen = false;

  private readonly listeners = new Set<() => void>();
  private lastNotify = 0;
  private notifyTimer: number | null = null;
  private readonly fxSeen = { last: 0 };
  private readonly newsSeen = { last: 0 };
  private readonly pingSeen = { last: 0 };
  private readonly saySeen = { last: 0 };
  private readonly pingBorn = new Map<number, number>();
  readonly says = new Map<number, { text: string; until: number }>();
  private readonly areaSpan = new Map<string, number>();
  private readonly soundAt = new Map<string, number>();
  private stick: { dx: number; dz: number } | null = null;
  private stickSent = -1e9;
  private stickLast = { dx: 0, dz: 0 };
  private stickPause = 0;
  private peekUntil = 0;
  private stepAt = 0;
  private frameMs = 0;
  private tickSecond = -1;
  /** Kamera steht schon bei der eigenen Figur (die Bühne kommt oft erst nach dem ersten Rahmen). */
  private placed = false;

  constructor(settings: ArenaSettings, hooks: SessionHooks) {
    this.settings = settings;
    this.hooks = hooks;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;

  private notify(now: number, urgent = false): void {
    const run = () => {
      this.notifyTimer = null;
      this.lastNotify = performance.now();
      this.version += 1;
      for (const fn of this.listeners) fn();
    };
    if (this.notifyTimer !== null) return;
    const wait = urgent ? 0 : this.lastNotify + NOTIFY_MS - now;
    if (wait <= 0) run();
    else this.notifyTimer = window.setTimeout(run, wait);
  }

  dispose(): void {
    if (this.notifyTimer !== null) window.clearTimeout(this.notifyTimer);
    this.listeners.clear();
  }

  /** Karte der laufenden Runde. */
  get map(): MapSpec {
    return MAPS[this.frame?.map ?? 'marktplatz'];
  }

  get own(): ArenaOwn | null {
    return this.frame?.own ?? null;
  }

  /** Gezeigter Ort der eigenen Figur. */
  get at(): readonly [number, number] {
    const v = this.live.own === null ? undefined : this.book.byId.get(this.live.own);
    return v ? [v.x, v.z] : [this.own?.x ?? 0, this.own?.z ?? 0];
  }

  /* ---------- Rahmen ---------- */

  onFrame(f: ArenaFrame, now: number, round: number): void {
    const rows = unpackActors(f.a);
    if (!rows) return;
    const first = round !== this.round || !this.frame;
    if (first) this.begin(round);
    const before = this.frame;
    this.frame = f;
    this.frameMs = now;
    this.motion.setLayout(this.map.layout);
    this.motion.ball = f.ball ? { x: f.ball[0]! / 10, z: f.ball[1]! / 10, r: f.ball[2]! / 10 } : null;
    const own = f.own;
    this.book.own = own?.id ?? null;
    this.live.own = own && own.wet <= 0 ? own.id : null;
    if (own) this.motion.frame(own, f.walls, now);
    this.book.apply(rows, now);
    if (f.fog && this.ground.fog && unpackGrid(f.fog, this.ground.fog)) this.ground.version += 1;
    if (first) {
      this.focusOwn(true);
      this.hooks.sound('los-pfiff', 0.6);
    } else if (before) this.changes(before, f);
    for (const row of freshRows(f.fx, this.fxSeen)) this.playFx(row, first);
    for (const row of freshRows(f.news, this.newsSeen)) if (!first) this.news(row, f);
    for (const row of freshRows(f.pings, this.pingSeen)) {
      this.pingBorn.set(row[0]!, now);
      if (row[4] !== own?.id) this.sound('schnellnachricht', 0.5, 600);
    }
    for (const row of freshRows(f.says, this.saySeen)) {
      this.says.set(row[2]!, { text: TEAM_PHRASES[row[1]!] ?? '', until: now + 3500 });
      if (row[2] !== own?.id) this.sound('schnellnachricht', 0.4, 600);
    }
    this.notify(now, first || Boolean(f.over) !== Boolean(before?.over));
  }

  private begin(round: number): void {
    this.round = round;
    this.book.clear();
    this.live.selected.clear();
    this.live.hovered = null;
    this.aiming = null;
    this.stick = null;
    this.fxSeen.last = 0;
    this.newsSeen.last = 0;
    this.pingSeen.last = 0;
    this.saySeen.last = 0;
    this.pingBorn.clear();
    this.says.clear();
    this.areaSpan.clear();
    this.ground.fog!.fill(0);
    this.ground.version += 1;
    this.tickSecond = -1;
    this.peekUntil = 0;
    this.placed = false;
  }

  private changes(a: ArenaFrame, b: ArenaFrame): void {
    const [x, z] = this.at;
    const fx = this.apiRef.current;
    if (a.own && b.own) {
      const cookies = b.own.cookies - a.own.cookies;
      if (cookies >= 12) {
        fx?.fx({ kind: 'float', x, z, text: `+${cookies}`, color: '#ffd98a' });
        this.sound('punkte-sammeln', 0.35, 250);
        this.hooks.did('kekse');
      }
      const dry = b.own.dry - a.own.dry;
      if (dry >= 40 && a.own.wet <= 0 && b.own.wet <= 0 && b.own.level === a.own.level) fx?.fx({ kind: 'float', x, z, text: `+${dry} trocken`, color: '#a8f0b4' });
      if (b.own.level > a.own.level) {
        fx?.fx({ kind: 'sparkle', x, z, color: '#ffd84a' });
        fx?.fx({ kind: 'float', x, z, text: `Stufe ${b.own.level}!`, color: '#ffe27a' });
        this.sound('ansage-glocke', 0.4, 400);
      }
      if (b.own.wet > 0 && a.own.wet <= 0) {
        this.sound('wasser-platschen', 0.9, 200);
        this.cancelAim();
        this.hooks.did('nass');
        announce('klatschnass');
      }
      if (b.own.wet <= 0 && a.own.wet > 0) {
        this.sound('los-pfiff', 0.35, 400);
        this.hooks.did('trocken');
      }
      const slot = b.heroes.findIndex((h) => h[0] === b.own!.id);
      const had = a.carry?.[slot] ?? 0;
      const has = b.carry?.[slot] ?? 0;
      if (has > had) {
        fx?.fx({ kind: 'float', x, z, text: `${has} ${has === 1 ? 'Zutat' : 'Zutaten'}`, color: '#ffd23f' });
        this.sound('punkte-sammeln', 0.45, 150);
      } else if (has < had && b.own.wet <= 0) {
        fx?.fx({ kind: 'float', x, z, text: 'Abgeliefert!', color: '#a8f0b4' });
        this.sound('ansage-glocke', 0.35, 400);
      }
      if (b.own.items.some((v, i) => v !== a.own!.items[i])) this.hooks.did('kauf');
      if (b.own.ranks.some((v, i) => v > a.own!.ranks[i]!)) this.hooks.did('stufe');
    }
    // Eben nass geworden: ein kurzes Wort über der Figur, auch bei anderen.
    for (const h of b.heroes) {
      const old = a.heroes.find((o) => o[0] === h[0]);
      const v = this.book.byId.get(h[0]!);
      if (old && old[4] !== 2 && h[4] === 2 && v) fx?.fx({ kind: 'float', x: v.x, z: v.z, text: 'Klatschnass!', color: '#9fe0ff' });
    }
    const left = Math.ceil(b.len - b.t);
    if (!b.over) announceTimeLeft(Math.ceil(a.len - a.t), left);
    if (left <= 10 && left > 0 && left !== this.tickSecond && !b.over) {
      this.tickSecond = left;
      this.sound('countdown-tick', 0.4, 500);
    }
    if (b.over && !a.over) this.sound(b.over.winner === 0 ? 'unentschieden' : b.over.winner === b.team ? 'sieg' : 'niederlage', 0.7, 0);
    if (b.over && !a.over) announce(b.over.winner === 0 ? 'unentschieden' : b.over.winner === b.team ? 'gewonnen' : 'verloren');
  }

  private news(row: readonly number[], f: ArenaFrame): void {
    const own = f.own?.id ?? 0;
    const map = this.map;
    const text = newsText(row, f.heroes, own, map);
    const kind = NEWS[row[1] ?? 0];
    if (!text) return;
    const team = row[2] ?? 0;
    // Dass andere nass sind, sieht man an den Bildern oben; nur eigene Freunde melden.
    // Für die eigene Figur steht es groß in der Mitte.
    if (kind === 'heldNass' && (row[3] === own || team !== f.team)) return;
    if (kind === 'stufe') return;
    if (kind === 'schneemann') announce('schneemann');
    else if (kind === 'tauwetter') announce('tauwetter');
    else if (kind === 'teamfahneOffen') announce('fahneOffen');
    const ball = kind === 'kugelKommt' || kind === 'kugelLos' || kind === 'kugelTrifft';
    const fire = kind === 'feuer' || kind === 'feuerLos' || kind === 'feuerschale' || kind === 'mantel' || kind === 'riesenEnde';
    const mechanic = fire || kind === 'riese' || kind === 'glockenKommen' || kind === 'glockenLos' || kind === 'glocke' || kind === 'lawine';
    const good = kind === 'riesenEnde' ? team !== f.team : kind === 'feuerschale' || kind === 'mantel' ? team === f.team : kind === 'kugelTrifft' || kind === 'riese' || kind === 'glocke' || kind === 'lawine' ? team === f.team : kind === 'lager' || kind === 'teamfahneOffen' || kind === 'schneemann' ? team !== f.team : false;
    const at: readonly [number, number] | undefined = kind === 'schneemann' ? [map.snowmen[row[3] ?? 0]?.x ?? 0, map.snowmen[row[3] ?? 0]?.z ?? 0] : kind === 'teamfahneOffen' && (team === 1 || team === 2) ? map.flags[team - 1] : kind === 'kugelKommt' || kind === 'kugelLos' ? [0, 0] : kind === 'riese' && (team === 1 || team === 2) ? spawnOf(team) : kind === 'glocke' ? BELL_SPOTS[row[3] ?? 0] : kind === 'feuer' || kind === 'feuerLos' ? MANTLE_SPOT : kind === 'feuerschale' ? FIRE_SPOTS[row[3] ?? 0] : undefined;
    const icon = kind === 'riese' ? ICON.keks : mechanic ? ICON.ruf : ball ? ICON.ball : kind === 'schneemann' ? ICON.schneemann : kind === 'teamfahneOffen' ? ICON.fahne : kind === 'lager' ? ICON.keks : ICON.nass;
    this.hooks.note({ id: `n${row[0]}`, text, tone: kind === 'tauwetter' || kind === 'kugelKommt' || kind === 'kugelLos' || kind === 'glockenKommen' || kind === 'glockenLos' || kind === 'feuer' || kind === 'feuerLos' ? 'info' : good || kind === 'lager' ? 'good' : 'warn', icon, ...(at ? { at } : {}) });
    if (kind === 'schneemann') this.sound(good ? 'runde-gewonnen' : 'stein-fallen', 0.35, 800);
    else if (kind === 'kugelKommt' || kind === 'kugelLos' || kind === 'riese' || kind === 'glockenKommen' || kind === 'glockenLos' || kind === 'feuer' || kind === 'feuerLos' || kind === 'mantel' || kind === 'riesenEnde') this.sound('ansage-glocke', 0.45, 800);
    else if (kind === 'lawine') this.sound('wasser', 0.6, 800);
  }

  private playFx(row: readonly number[], silent: boolean): void {
    const e = readFx(row);
    const api = this.apiRef.current;
    const [ox, oz] = this.at;
    const loud = (x: number, z: number): number => Math.max(0, 1 - Math.hypot(x - ox, z - oz) / 17);
    for (const s of e.stage) {
      api?.fx(s.kind === 'throw' && e.shot ? { ...s, id: e.shot } : s);
      if (silent || !('x' in s)) continue;
      const v = loud(s.x, s.z);
      if (v <= 0) continue;
      const mine = Math.hypot(s.x - ox, s.z - oz) < 1.1;
      if (s.kind === 'throw') {
        if (s.look === 'karte') this.sound('karte-legen', 0.4 * v, 160);
        else if (mine) this.sound('zielen', 0.28, 220);
      } else if (s.kind === 'splash') {
        if (s.look === 'wasser') this.sound('wasser-platschen', 0.45 * v, 220);
        else this.sound('treffer', (mine ? 0.45 : 0.2) * v, 180);
      } else if (s.kind === 'confetti') this.sound('emoji-konfetti', 0.5 * v, 400);
      else if (s.kind === 'wave') this.sound('wasser', 0.5 * v, 500);
      else if (s.kind === 'hearts') this.sound('emoji-herz', 0.35 * v, 700);
    }
    const cue = e.cue;
    if (!cue) return;
    if (cue.kind === 'stop') api?.fx({ kind: 'stop', id: cue.shot });
    else if (silent) return;
    else if (cue.kind === 'dice') this.sound('wuerfeln', 0.55 * loud(cue.x, cue.z), 300);
    else {
      const hero = this.frame?.heroes.find((h) => h[0] === cue.actor);
      if (hero?.[1] === BELL) this.sound('ansage-glocke', 0.35 * loud(cue.x, cue.z), 900);
      if (hero?.[1] === DUCK && cue.slot === 3) this.sound('tier-ente', 0.6 * loud(cue.x, cue.z), 900);
      if (cue.actor === this.own?.id) {
        this.sound('stein-setzen', 0.3, 120);
        this.hooks.did('faehigkeit');
      }
    }
  }

  private sound(name: SoundName, volume: number, gapMs: number): void {
    if (volume < 0.02) return;
    const now = performance.now();
    if (now - (this.soundAt.get(name) ?? -1e9) < gapMs) return;
    this.soundAt.set(name, now);
    this.hooks.sound(name, volume);
  }

  /* ---------- Befehle ---------- */

  private get able(): boolean {
    const o = this.own;
    return Boolean(o && o.wet <= 0 && !this.paused && !this.frozen && !this.frame?.over);
  }

  say(text: string): void {
    this.hooks.note({ id: `w-${text}`, text, tone: 'info' });
    this.sound('kenney-hud-geht-nicht', 0.4, 300);
  }

  moveTo(x: number, z: number, quiet = false): void {
    if (!this.able) return;
    this.hooks.command({ c: 'move', x, z });
    this.motion.setIntent({ k: 'move', x, z }, performance.now());
    this.live.selected.clear();
    if (!quiet) this.apiRef.current?.fx({ kind: 'order', x, z, tone: 'gehen' });
    this.hooks.did('laufen');
  }

  advanceTo(x: number, z: number): void {
    if (!this.able) return;
    this.hooks.command({ c: 'advance', x, z });
    this.motion.setIntent({ k: 'none' }, performance.now());
    this.apiRef.current?.fx({ kind: 'order', x, z, tone: 'nass' });
    this.hooks.did('laufen');
  }

  target(id: number): void {
    const v = this.book.byId.get(id);
    if (!this.able || !v || !this.frame) return;
    if (!canThrowAt(v, this.frame.team, this.frame.open)) {
      if (v.team !== this.frame.team && v.dry > 0 && !(v.flags & FLAG_WET)) this.say('Erst muss dort ein innerer Schneemann schmelzen.');
      return;
    }
    this.hooks.command({ c: 'target', id });
    this.motion.setIntent({ k: 'none' }, performance.now());
    this.live.selected.clear();
    this.live.selected.add(id);
    this.apiRef.current?.fx({ kind: 'order', x: v.x, z: v.z, tone: 'nass' });
    this.hooks.did('werfen');
  }

  /** Großer Knopf „Werfen“: nächstes Ziel, der Laufstick ruht dafür kurz. */
  throwNearest(): void {
    const o = this.own;
    const f = this.frame;
    if (!this.able || !o || !f) return;
    const [x, z] = this.at;
    const id = nearestTarget(this.book.list, f.team, f.open, x, z, o.range);
    if (id === null) {
      this.say('Niemand in der Nähe.');
      return;
    }
    this.stickPause = performance.now() + 650;
    this.target(id);
  }

  stop(): void {
    if (!this.able) return;
    this.hooks.command({ c: 'stop' });
    this.motion.setIntent({ k: 'none' }, performance.now());
    this.live.selected.clear();
  }

  recall(): void {
    const o = this.own;
    if (!this.able || !o) return;
    if (o.home) return this.say('Du bist schon am Ofen.');
    if (o.recall > 0) return this.stop();
    this.hooks.command({ c: 'recall' });
    this.motion.setIntent({ k: 'none' }, performance.now());
    this.hooks.did('heimweg');
  }

  /** Laufstick (Bildschirm und Controller); Länge 0 hält an. */
  setStick(dx: number, dz: number): void {
    const len = Math.hypot(dx, dz);
    if (len < 0.15 || !this.able) {
      if (this.stick) {
        this.stick = null;
        if (this.able && performance.now() > this.stickPause) {
          this.hooks.command({ c: 'stick', dx: 0, dz: 0 });
          this.motion.setIntent({ k: 'none' }, performance.now());
        }
        this.stickSent = -1e9;
      }
      return;
    }
    const k = len > 1 ? 1 / len : 1;
    if (!this.stick) this.peekUntil = 0;
    this.stick = { dx: dx * k, dz: dz * k };
  }

  private sendStick(now: number): void {
    const s = this.stick;
    if (!s || !this.able || now < this.stickPause) return;
    this.motion.setIntent({ k: 'stick', ...s }, now);
    const turned = Math.hypot(s.dx - this.stickLast.dx, s.dz - this.stickLast.dz) > 0.15;
    const gap = now - this.stickSent;
    if (gap < STICK_MS || (!turned && gap < 400)) return;
    this.stickSent = now;
    this.stickLast = { ...s };
    this.live.selected.clear();
    this.hooks.command({ c: 'stick', dx: Math.round(s.dx * 100) / 100, dz: Math.round(s.dz * 100) / 100 });
    this.hooks.did('laufen');
  }

  level(slot: number): void {
    const o = this.own;
    if (!o || o.points <= 0) return;
    this.hooks.command({ c: 'level', slot: SLOTS[slot]! });
    this.sound('punkte-sammeln', 0.3, 200);
  }

  ping(kind: PingKind, x: number, z: number): void {
    if (this.frozen) return;
    this.hooks.command({ c: 'ping', kind, x, z });
    this.hooks.did('zuruf');
  }

  /* ---------- Zielen ---------- */

  ability(slot: number): AbilityDef | null {
    const o = this.own;
    return o ? (abilitiesFor(o)[slot] ?? null) : null;
  }

  /** Beginnt zu zielen; `false`, wenn die Fähigkeit gerade nicht geht (mit Hinweis). */
  startAim(slot: number, source: AimSource): boolean {
    const o = this.own;
    if (!o || !this.able) return false;
    const why = whyNot(o, slot);
    if (why) {
      this.say(why);
      return false;
    }
    this.aiming = { slot, source, dx: Math.sin(this.motion.yaw), dz: Math.cos(this.motion.yaw), far: 0.7 };
    this.notify(performance.now());
    return true;
  }

  moveAim(dx: number, dz: number, far: number): void {
    if (this.aiming) Object.assign(this.aiming, { dx, dz, far });
  }

  cancelAim(): void {
    if (!this.aiming) return;
    this.aiming = null;
    this.live.aims = [];
    this.live.hovered = null;
    this.notify(performance.now());
  }

  /** Zielpunkt am Boden für die laufende Zielhilfe. */
  aimPoint(): readonly [number, number] | null {
    const a = this.aiming;
    const def = a && this.ability(a.slot);
    if (!a || !def) return null;
    const [x, z] = this.at;
    if (a.source === 'taste') return this.pointerGround();
    const reach = Math.max(def.range, 2.5) * (def.aim === 'linie' || def.aim === 'kegel' ? 1 : Math.max(0.12, a.far));
    return [x + a.dx * reach, z + a.dz * reach];
  }

  pointerGround(): readonly [number, number] | null {
    return this.pointer && this.apiRef.current ? this.apiRef.current.groundAt(this.pointer.x, this.pointer.y) : null;
  }

  /** Löst die gezielte Fähigkeit aus. */
  release(): void {
    const a = this.aiming;
    if (!a) return;
    const p = this.aimPoint();
    this.cancelAim();
    this.cast(a.slot, p);
  }

  /** Wirkt sofort; ohne Punkt sucht die Regel das nächste Ziel. */
  cast(slot: number, point: readonly [number, number] | null): void {
    const o = this.own;
    const def = this.ability(slot);
    if (o?.giant && !def) return this.say(whyNot(o, slot));
    if (!o || !def || !this.able) return;
    const why = whyNot(o, slot);
    if (why) return this.say(why);
    const key = SLOTS[slot]!;
    if (def.aim === 'freund') {
      const id = point ? friendNear(this.book.list, this.frame!.team, point[0], point[1], o.id) : null;
      this.hooks.command({ c: 'cast', slot: key, ...(id !== null ? { id } : {}) });
    } else if (point && def.aim !== 'selbst') {
      const lim = (v: number) => Math.max(-59, Math.min(59, Math.round(v * 100) / 100));
      this.hooks.command({ c: 'cast', slot: key, x: lim(point[0]), z: lim(point[1]) });
    } else this.hooks.command({ c: 'cast', slot: key });
  }

  /* ---------- Kamera ---------- */

  focusOwn(jump = false): void {
    const [x, z] = this.at;
    this.peekUntil = 0;
    this.apiRef.current?.focus(x, z, { glide: !jump });
    this.follow.current = this.settings.follow ? (this.own?.id ?? null) : null;
  }

  /** Kurz woanders hinsehen (Karte, Meldung); bei folgender Kamera geht es danach von selbst zurück. */
  look(x: number, z: number): void {
    this.apiRef.current?.focus(x, z, { glide: true });
    this.peekUntil = performance.now() + PEEK_MS;
  }

  /* ---------- Je Bild ---------- */

  tick = (dt: number, now: number): void => {
    const f = this.frame;
    const api = this.apiRef.current;
    if (!f || !api) return;
    if (!this.placed && this.live.own !== null) {
      this.placed = true;
      this.focusOwn(true);
    }
    this.sendStick(now);
    this.moveCamera(api, dt, now);
    this.hover(api);
    this.drawMarks(f, now);
    this.drawAims();
    this.placePlates(api);
    if (this.motion.moving && now - this.stepAt > 330) {
      this.stepAt = now;
      this.sound('schritt-schnee', 0.14, 200);
    }
  };

  private moveCamera(api: StageApi, dt: number, now: number): void {
    let { x, z } = this.pan;
    if (!this.settings.follow && this.pointer && !this.frozen && document.hasFocus()) {
      const { width, height } = api.size();
      if (this.pointer.x < 10) x = -1;
      else if (this.pointer.x > width - 10) x = 1;
      if (this.pointer.y < 10) z = -1;
      else if (this.pointer.y > height - 10) z = 1;
    }
    if (x || z) {
      const pace = Math.max(10, api.camera().dist * 0.9) * dt;
      api.pan(x * pace, z * pace);
      this.peekUntil = now + PEEK_MS;
      return;
    }
    if (this.settings.follow && now > this.peekUntil) this.follow.current = this.book.own;
    else if (!this.settings.follow) this.follow.current = null;
  }

  private hover(api: StageApi): void {
    const f = this.frame!;
    if (this.aiming) {
      const def = this.ability(this.aiming.slot);
      const p = this.aimPoint();
      this.live.hovered = def?.aim === 'freund' && p ? friendNear(this.book.list, f.team, p[0], p[1], f.own?.id ?? 0) : null;
      return;
    }
    this.live.hovered = this.pointer && !this.frozen ? api.actorAt(this.pointer.x, this.pointer.y, (id) => canThrowAt(this.book.byId.get(id)!, f.team, f.open), 6) : null;
  }

  private drawAims(): void {
    const a = this.aiming;
    const def = a && this.ability(a.slot);
    const p = this.aimPoint();
    if (!a || !def || !p) {
      if (this.live.aims.length) this.live.aims = [];
      return;
    }
    const [x, z] = this.at;
    this.live.aims = aimShapes(def, x, z, p[0], p[1]);
  }

  private drawMarks(f: ArenaFrame, now: number): void {
    const marks: GroundMark[] = [];
    for (const team of [1, 2] as const) {
      const [x, z] = stoveOf(team);
      marks.push({ id: `ofen${team}`, kind: 'thing', look: 'ofen', x, z, yaw: team === 1 ? Math.PI / 2 : -Math.PI / 2 });
    }
    this.map.boons.forEach((b, i) => {
      if (f.boons[i]) marks.push({ id: `bonus${i}`, kind: 'pickup', x: b.x, z: b.z, look: b.kind });
    });
    for (const c of f.walls) marks.push({ id: `w${c}`, kind: 'thing', look: 'schneemauer', x: (c % ARENA_SIZE) + 0.5 - ARENA_SIZE / 2, z: Math.floor(c / ARENA_SIZE) + 0.5 - ARENA_SIZE / 2 });
    const gone = (now - this.frameMs) / 1000;
    const alive = new Set<string>();
    f.areas.forEach((row) => {
      const a = readArea(row);
      const key = `${row[0]}|${row[1]}|${row[2]}|${row[5]}`;
      alive.add(key);
      const span = Math.max(this.areaSpan.get(key) ?? 0, a.left);
      this.areaSpan.set(key, span);
      const color = AREA_COLOR[a.kind];
      if (a.kind === 'rutsche' && a.x2 !== null && a.z2 !== null) {
        marks.push({ id: key, kind: 'strip', x: a.x, z: a.z, tx: a.x2, tz: a.z2, width: a.r * 2, color });
        return;
      }
      // Mutschel und Laterne liegen als Ding am Boden.
      if (a.kind === 'mutschel') {
        marks.push({ id: key, kind: 'pickup', x: a.x, z: a.z, look: 'keks' });
        return;
      }
      if (a.kind === 'laterne') marks.push({ id: `${key}l`, kind: 'pickup', x: a.x, z: a.z, look: 'stern' });
      marks.push({ id: key, kind: 'zone', x: a.x, z: a.z, r: a.r, color: a.warn && a.team !== f.team ? '#ff6b5e' : color });
      // Ankündigung: Der innere Kreis füllt sich, bis es platscht.
      if (a.warn && span > 0) marks.push({ id: `${key}i`, kind: 'zone', x: a.x, z: a.z, r: Math.max(0.25, a.r * Math.min(1, 1 - Math.max(0, a.left - gone) / span)), color });
    });
    for (const k of [...this.areaSpan.keys()]) if (!alive.has(k)) this.areaSpan.delete(k);
    for (const p of f.pings) {
      const born = this.pingBorn.get(p[0]!);
      if (born !== undefined && now - born < PING_SECONDS * 1000) marks.push({ id: `p${p[0]}`, kind: 'ping', x: p[2]! / 10, z: p[3]! / 10, ping: PING_KINDS[p[1]!] ?? 'hierhin', bornMs: born });
    }
    this.live.marks = marks;
  }

  private placePlates(api: StageApi): void {
    const { width, height } = api.size();
    for (const [id, el] of this.plates) {
      const v = this.book.byId.get(id);
      const at = v ? api.toScreen(v.x, v.kind === kindIndex('schneeriese') ? 4.3 : 2.35, v.z) : null;
      const seen = at && at.x > -40 && at.x < width + 40 && at.y > 0 && at.y < height + 20;
      el.style.visibility = seen ? 'visible' : 'hidden';
      if (seen) el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    }
  }

  /** Spielstand für Agenten und Proben. */
  context(): unknown {
    const f = this.frame;
    const [x, z] = this.at;
    return {
      worldId: 'schneeball-arena',
      camera: 'topdown',
      tick: f?.n ?? 0,
      player: f?.own ? { pos: [x, 0, z], vel: [0, 0, 0], grounded: true, clip: f.own.wet > 0 ? 'nass' : this.motion.moving ? 'gehen' : 'stehen', score: f.own.level } : null,
      nearbyObjects: this.book.list
        .filter((v) => v.id !== f?.own?.id)
        .map((v) => ({ id: `figur-${v.id}`, kind: v.flags & 32 ? 'building' : 'npc', pos: [v.x, 0, v.z], dist: Math.hypot(v.x - x, v.z - z) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 12),
    };
  }
}

export const heroShort = (index: number): string => HEROES[HERO_IDS[index] ?? 'roessel'].short;
export const teamName = (team: number): string => (team === 1 || team === 2 ? TEAM_INFO[team].name : '');
