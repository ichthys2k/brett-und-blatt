import { WorldInputManager, type XRSessionLike } from '@brett-und-blatt/welt3d';
import type { WorldInputSample } from '@brett-und-blatt/welt3d/light';

import { inward } from '../arena';
import { ITEMS } from '../items';
import { isOuter, mayThaw } from '../modi';
import { sledInReach, sledOf } from '../schlitten';
import { canReach, gliderFrom, launcherOf, noThrow, swapSlot } from '../sim';
import type { Held, OneShot } from '../net';
import * as T from '../tuning';
import type { Figure, GroundItem, PingKind, Sled, Vec2 } from '../types';
import type { ClientStore } from './store';

/*
 * Steuerung: liest je Bild Tastatur, Maus, Finger und Controller (`WorldInputManager`), führt die Kamerarichtung und
 * sammelt die Eingaben, bis die Runde sie abholt. Formen und Auftauen sind Schalter (einmal drücken, Laufen beendet sie).
 */

export const forwardOf = (yaw: number): Vec2 => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });

/** Was die Kontexttaste hier tut. */
export type Context = { kind: 'off'; sled: Sled } | { kind: 'thaw' | 'redeem' } | { kind: 'item'; item: GroundItem; slot: number } | { kind: 'sled'; sled: Sled } | null;

/** Der Wurf geht etwas steiler hinaus, als man schaut: Der Ball fällt unterwegs. */
const AIM_LIFT = 0.1;
const AIM_MAX = 0.9;
/** Blickneigung: nach unten so weit, dass der Wurf seine tiefste Steigung erreicht. */
export const LOOK_DOWN = T.THROW_PITCH_MIN - AIM_LIFT;
export const LOOK_UP = 0.8;
/** Lenkziel des Sticks im Gleitflug: weiter als jede Gleitweite. */
const GLIDE_AHEAD = 1000;
/** So lange (s) nach dem letzten Umsehen dreht die Kamera beim Lenken wieder mit dem Schlitten. */
const LOOK_REST = 0.7;

/** Sitzung mit der Brille: Sie bekommt die Eingaben des Bildes und sagt, wohin man schaut (nach rechts gezählt wie die Regeln). */
export interface Headset {
  session: XRSessionLike;
  look: (sample: WorldInputSample, turn: number) => number;
}

/** Kamerazoom: Faktor auf den üblichen Abstand; 0 = Ich-Ansicht. */
export const ZOOM_MAX = 2.2;
const ZOOM_MIN_THIRD = 0.35;
/** So weit muss der Stick (Finger oder Brille) gedrückt sein, damit die Figur rennt. */
const TOUCH_RUN = 0.97;

export function zoomCamera(zoom: number, steps: number): number {
  if (!Number.isFinite(steps) || steps === 0) return zoom;
  if (zoom <= 0) return steps > 0 ? ZOOM_MIN_THIRD : 0;
  const next = zoom * 1.18 ** steps;
  if (steps < 0 && next < ZOOM_MIN_THIRD) return 0;
  return Math.max(ZOOM_MIN_THIRD, Math.min(ZOOM_MAX, next));
}

export class Controller {
  readonly manager: WorldInputManager;
  yaw = 0;
  pitch = 0;
  packing = false;
  thawing = false;
  /** Auf der Karte gewähltes Absprungziel. */
  target: Vec2 | null = null;
  /** Platz, auf dem der Zeiger am Controller steht (LB und RB blättern, Steuerkreuz rechts nimmt ihn). */
  cursor = 0;
  /** Fenster offen: nichts steuern. */
  frozen = false;
  /** Läuft eine Sitzung mit der Brille? Dann zielt die Hand (`handAim`, nur solange sie einen Ball hält). */
  headset = false;
  handAim: { yaw: number; pitch: number } | null = null;
  zoom = 1;
  /** Am Finger gesteuert: Wer den Stick ganz drückt, rennt. */
  autoSprint = false;
  private move: Vec2 | null = null;
  private sprint = false;
  private duck = false;
  private jumpHeld = false;
  private hop = 0;
  private dive = 0;
  private queue: OneShot = {};
  private thawT = 0;
  private glideT = 0;
  /** Drehung, die die Kamera beim Fahren zum Umsehen dazubekommt. */
  private turn = 0;
  private seenYaw = 0;
  private lookT = 0;
  /** Zustand der eigenen Figur im letzten Bild (Arena: beim Aufstehen dreht sich der Blick zur Mitte). */
  private was: Figure['state'] | null = null;
  /** Durchgang im letzten Bild (Einfrieren und Auftauen). */
  private wasRound = 0;
  private wasOuter = false;

  constructor(private readonly store: ClientStore) {
    this.manager = new WorldInputManager({
      padLayout: { hud: true, dpad: 'hud' },
      padContext: () => true,
      hechtKeys: ['KeyX'],
      secondaryKeys: ['KeyQ'],
      // LB blättert, RB fängt (nur der Controller ruft das auf; das Rad zoomt).
      onToolStep: (d) => (d < 0 ? this.stepSlot(1) : this.catchBall()),
      onZoom: (steps) => (this.zoom = zoomCamera(this.zoom, steps)),
    });
  }

  private get mine(): Figure | null {
    return this.store.view?.own.find((f) => f.id === this.store.me) ?? null;
  }

  /** Neigung des Wurfs aus der Blickneigung. */
  aimPitch(): number {
    return Math.max(T.THROW_PITCH_MIN, Math.min(AIM_MAX, AIM_LIFT + this.pitch));
  }

  /** Wohin die Bahnvorschau zeigt; `null` = keine. */
  aim(): { yaw: number; pitch: number } | null {
    return this.headset ? this.handAim : { yaw: this.yaw, pitch: this.aimPitch() };
  }

  frame(dt: number, headset?: Headset): void {
    const sample = this.manager.sample(dt, headset?.session);
    const { input, lookPitch } = sample;
    this.headset = Boolean(headset);
    // Mit der Brille dreht sich nichts von selbst, auch nicht beim Lenken; vorwärts ist, wohin man schaut.
    const look = headset?.look(sample, this.turn);
    const view = this.store.view;
    if (!view) this.was = null;
    if (this.frozen || !view) {
      this.move = null;
      this.sprint = this.duck = this.jumpHeld = false;
      // Neue Runde: der Zähler beginnt von vorn.
      if (!view) {
        this.hop = this.dive = 0;
        this.manager.stopAutoRun();
      }
      return;
    }
    // `lookYaw` zählt nach links, die Regeln nach rechts.
    if (look === undefined) this.followSled(-input.lookYaw, dt);
    this.yaw = look ?? -input.lookYaw + this.turn;
    const self = this.mine;
    const durchgang = view.arena?.freeze?.round ?? 0;
    // Völkerball: Nach dem Wechsel zwischen Feld und Außenstreifen schaut man wieder zur Mitte.
    const outer = view.mode === 'voelkerball' && self !== undefined && self !== null && isOuter(self.squad, self.z);
    if (self && view.arena && self.state === 'up' && (this.was !== 'up' || durchgang !== this.wasRound || outer !== this.wasOuter)) {
      // Start und Rückkehr in der Arena: Blick zur Mitte statt in die Felswand.
      const off = inward(self) - this.yaw;
      this.turn += off;
      this.yaw += off;
    }
    this.was = self?.state ?? null;
    if (self?.state === 'snowed' || self?.state === 'out') this.manager.stopAutoRun();
    this.wasRound = durchgang;
    this.wasOuter = outer;
    this.pitch = headset ? 0 : Math.max(LOOK_DOWN, Math.min(LOOK_UP, lookPitch));
    const [mx, mz] = input.move;
    const f = forwardOf(this.yaw);
    // In der Pause zwischen zwei Durchgängen steht alles.
    this.move = !view.arena?.freeze?.pause && Math.hypot(mx, mz) >= 0.05 ? { x: Math.cos(this.yaw) * mx + f.x * mz, z: Math.sin(this.yaw) * mx + f.z * mz } : null;
    const me = this.mine;
    if (!me) return;
    // Mit der Brille liegt am Griff links das Zeigen: Dort und am Finger rennt, wer den Stick ganz drückt.
    this.sprint = (!headset && input.sprintHeld) || ((this.autoSprint || Boolean(headset)) && Math.hypot(mx, mz) >= TOUCH_RUN);
    this.duck = input.crouchHeld === true;
    this.jumpHeld = input.jumpHeld;
    if (me.state === 'ship') this.hop = this.dive = 0;
    // X-Taste und X am Controller: Hechtsprung; an Kante und Leiter lässt er los.
    if (input.actionPressed && !headset && me.state === 'up' && me.sled < 0) {
      this.dive += 1;
      this.packing = this.thawing = false;
    }
    if (input.jumpPressed) {
      if (me.state === 'ship' || me.state === 'gliding') this.jump();
      else {
        this.hop += 1;
        this.packing = this.thawing = false;
      }
    }
    // Mit der Brille wirft die Hand (`Brille.tsx`), und der Griff rechts nimmt einen Ball.
    if (input.primaryPressed && !headset) this.throwBall();
    if (input.secondaryPressed) this.queue.catch = true;
    if (this.move && me.sled < 0) {
      this.packing = false;
      this.thawing = false;
    }
    if (this.thawing) {
      this.thawT += dt;
      // Fertig oder niemand mehr da: die Hände wieder frei machen.
      if (this.thawT > 0.3 && !this.helpAt(me)) this.thawing = false;
    }
    if (me.state === 'gliding' && this.move) {
      this.glideT -= dt;
      if (this.glideT <= 0) {
        this.glideT = 0.2;
        // Weit voraus: Der Stick gibt nur die Richtung, die Gleitweite begrenzt die Spielleitung. Ein nahes Ziel hieße Sturzflug und danach Schweben knapp über dem Boden.
        this.queue.jump = { x: me.x + this.move.x * GLIDE_AHEAD, z: me.z + this.move.z * GLIDE_AHEAD };
      }
    }
  }

  /** Beim Lenken dreht die Kamera weich in Fahrtrichtung; so lenkt „links“ immer weiter nach links. */
  private followSled(look: number, dt: number): void {
    if (Math.abs(look - this.seenYaw) > 1e-4) this.lookT = LOOK_REST;
    this.seenYaw = look;
    this.lookT = Math.max(0, this.lookT - dt);
    if (this.lookT > 0 || !this.store.driving()) return;
    const sled = this.store.sleds.get(this.mine!.sled);
    if (!sled || sled.v < 1) return;
    const off = sled.yaw - look - this.turn;
    this.turn += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 1.8);
  }

  throwBall(aim: { yaw: number; pitch: number; power: number } = { yaw: this.yaw, pitch: this.aimPitch(), power: 1 }): void {
    const me = this.mine;
    if (!me || me.state !== 'up') return;
    if (this.store.driving()) return this.store.hooks.note({ text: 'Beim Lenken sind beide Hände am Schlitten.', tone: 'info' });
    this.packing = false;
    // Sagen, warum nichts fliegt.
    const cost = launcherOf(me).def.cost;
    if (me.ammo < 0 && me.balls < cost) this.store.hooks.note({ text: me.balls === 0 ? 'Keine Schneebälle mehr. Bleib stehen und forme welche (R).' : `Die Ballonschleuder braucht ${cost} Schneebälle. Forme noch einen (R).`, tone: 'info' });
    this.queue.throw = aim;
  }

  /** Liegt ein Ball wurfbereit in der Hand? */
  ballReady(): boolean {
    const me = this.mine;
    if (!me || me.state !== 'up' || me.dazeT > 0 || noThrow(me) || me.cooldown > 0.05 || this.store.driving()) return false;
    return me.ammo >= 0 || me.balls >= launcherOf(me).def.cost;
  }

  catchBall(): void {
    this.queue.catch = true;
  }

  jump(): void {
    const me = this.mine;
    if (!me || (me.state !== 'ship' && me.state !== 'gliding')) return;
    const f = forwardOf(this.yaw);
    this.queue.jump = this.target ? { ...this.target } : { x: me.x + f.x * 400, z: me.z + f.z * 400 };
    this.target = null;
  }

  /** Stelle auf der Karte gewählt: an Bord das Absprungziel, im Gleitflug die Richtung, am Boden eine Marke. */
  pickOnMap(at: Vec2): void {
    const state = this.mine?.state;
    if (state !== 'ship' && state !== 'gliding') return this.ping(at);
    this.target = at;
    if (state === 'gliding') this.jump();
  }

  /** Tauschen, auftauen, Mütze einlösen; eingeschneit: Hilfe zeigen; als Eule: zum nächsten Mitglied wechseln. */
  use(): void {
    const view = this.store.view;
    const me = this.mine;
    if (!view || !me) return;
    if (me.state === 'out') {
      this.nextMate();
      return;
    }
    // Eingeschneit: um Hilfe bitten.
    if (me.state === 'snowed') return this.ping();
    if (me.state !== 'up') return;
    const at = this.contextAt(me)?.kind;
    if (at === 'off' || at === 'sled') {
      this.queue.ride = true;
      this.packing = this.thawing = false;
      return;
    }
    // Nichts zu tun: Die Taste (am Controller LT) fängt.
    if (!at) this.queue.catch = true;
    if (at === 'item') this.queue.swap = true;
    this.thawing = this.helpAt(me) ? !this.thawing : false;
    this.thawT = 0;
  }

  /** Was „Benutzen“ hier tut: absteigen, helfen, sonst das Nähere von Fund und Schlitten. */
  contextAt(me: Figure): Context {
    const view = this.store.view;
    if (!view || me.state !== 'up') return null;
    const on = sledOf(view.sleds, me);
    if (on) return { kind: 'off', sled: on };
    const help = this.helpAt(me);
    if (help) return { kind: help };
    const far = (p: Vec2): number => Math.hypot(p.x - me.x, p.z - me.z);
    // Aufgehoben wird von selbst; zu tun bleibt nur der Tausch, wenn der Beutel voll ist.
    const item = view.items.filter((i) => far(i) <= T.PICKUP_REACH && canReach(view.map, me, i) && swapSlot(me, i) >= 0).sort((a, b) => far(a) - far(b))[0];
    const sled = sledInReach(view.map, view.sleds, me, (id) => ([...view.own, ...view.friends].some((f) => f.id === id) ? me.squad : undefined));
    if (sled && (!item || far(sled) < far(item))) return { kind: 'sled', sled };
    return item ? { kind: 'item', item, slot: swapSlot(me, item) } : null;
  }

  /** Wobei die Figur hier helfen kann: ein Mitglied auftauen oder eine Mütze einlösen. */
  helpAt(me: Figure): 'thaw' | 'redeem' | null {
    const view = this.store.view;
    // In Arena und Schneeballvorrat kommt jede Figur von selbst wieder.
    if (!view || !mayThaw(view.mode) || me.state !== 'up' || me.sled >= 0) return null;
    const near = (p: Vec2, r: number): boolean => (p.x - me.x) ** 2 + (p.z - me.z) ** 2 <= r * r;
    if ([...view.own, ...view.friends].some((m) => m.id !== me.id && m.state === 'snowed' && near(m, T.THAW_REACH))) return 'thaw';
    if (me.caps.length > 0 && view.storm.step < T.modeTune(view.mode).returnSteps && view.map.campfires.some((c) => near(c, T.REDEEM_REACH))) return 'redeem';
    return null;
  }

  nextMate(): void {
    const view = this.store.view;
    const mates = view ? [...view.own, ...view.friends].filter((m) => m.state !== 'out') : [];
    if (mates.length === 0) return;
    const i = mates.findIndex((m) => m.id === this.store.spectate);
    this.store.spectate = mates[(i + 1) % mates.length]!.id;
  }

  togglePack(): void {
    const me = this.mine;
    if (this.packing) return void (this.packing = false);
    if (me?.state !== 'up' || this.store.driving()) return;
    // Sagen, warum sich nichts tut.
    if (this.store.view?.mode === 'voelkerball') return this.store.hooks.note({ text: 'Beim Völkerball kommen die Bälle von selbst.', tone: 'info' });
    if (me.balls >= T.BAG_MAX) return this.store.hooks.note({ text: `Du hast schon ${T.BAG_MAX} Schneebälle, mehr passen nicht.`, tone: 'info' });
    if (this.move) return this.store.hooks.note({ text: 'Zum Formen kurz stehen bleiben.', tone: 'info' });
    this.packing = true;
  }

  /** Zeiger auf den nächsten belegten Platz; leere Plätze werden übersprungen. */
  stepSlot(d: -1 | 1): void {
    const bar = this.mine?.bar;
    if (!bar) return;
    for (let k = 1; k <= T.BAR_SLOTS; k++) {
      const i = (this.cursor + d * k + T.BAR_SLOTS * k) % T.BAR_SLOTS;
      if (!bar[i]) continue;
      this.cursor = i;
      return;
    }
  }

  useSlot(i: number): void {
    const me = this.mine;
    if (i < 0 || i >= T.BAR_SLOTS || !me?.bar[i]) return;
    // Der Gleitschirm trägt nur von einer Kante; sonst sagt eine Meldung, woran es liegt.
    if (me.bar[i]!.type === 'glider' && me.state === 'up') {
      if (me.gliderT > 0) return this.store.hooks.note({ text: `Der Gleitschirm trägt wieder in ${Math.ceil(me.gliderT)} Sekunden.`, tone: 'info' });
      if (!gliderFrom(this.store.view!.map, me, this.yaw)) return this.store.hooks.note({ text: 'Gleitschirm: Stell dich an eine Kante und schau ins Tal.', tone: 'info' });
    }
    this.queue.use = i;
  }

  /** Zifferntaste oder Klick mit der Maus: Platz in die Hand nehmen; noch einmal auf denselben wendet ihn an. */
  pickSlot(i: number): void {
    const me = this.mine;
    if (i < 0 || i >= T.BAR_SLOTS || !me) return;
    const again = this.cursor === i;
    this.cursor = i;
    const slot = me.bar[i];
    if (!slot) return;
    const category = ITEMS[slot.type].category;
    // Wurfgerät und Bälle sind gleich in der Hand; alles andere erst beim zweiten Mal (oder mit „Benutzen“).
    if (again || ((category === 'launcher' || category === 'ball') && me.gear !== i && me.ammo !== i)) this.applySlot(i);
  }

  /** Den gewählten Platz anwenden, mit einem Wort dazu, wenn gerade nichts passiert. */
  applySlot(i = this.cursor): void {
    const me = this.mine;
    const slot = me?.bar[i];
    if (!me || !slot) return;
    if (slot.type === 'snowshoes') return this.store.hooks.note({ text: 'Schneeschuhe wirken von selbst, solange du sie dabeihast.', tone: 'info' });
    if (ITEMS[slot.type].category === 'warm' && me.warmth >= T.MAX_WARMTH) return this.store.hooks.note({ text: 'Dir ist schon ganz warm. Heb dir das auf.', tone: 'info' });
    this.useSlot(i);
  }

  /** Den gewählten Platz auf den Boden legen. */
  dropSlot(i = this.cursor): void {
    const me = this.mine;
    if (!me?.bar[i] || me.state !== 'up') return;
    this.queue.drop = i;
  }

  /** Zeigen: eine fremde Figur oder einen Fund in Blickrichtung, sonst ein Stück voraus. */
  ping(at?: Vec2, kind?: PingKind): void {
    const view = this.store.view;
    const me = this.mine;
    if (!view || !me) return;
    if (at) {
      this.queue.ping = { x: at.x, z: at.z, kind: kind ?? 'dahin' };
      return;
    }
    if (me.state === 'snowed') {
      this.queue.ping = { x: me.x, z: me.z, kind: 'hilfe' };
      return;
    }
    const from = me.state === 'out' ? ([...view.own, ...view.friends].find((m) => m.id === this.store.spectate) ?? me) : me;
    const inSight = <P extends Vec2>(list: readonly P[], range: number, cone: number): P | undefined =>
      list
        .filter((p) => {
          const d = Math.hypot(p.x - from.x, p.z - from.z);
          const off = Math.atan2(p.x - from.x, -(p.z - from.z)) - this.yaw;
          return d > 1 && d <= range && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= cone;
        })
        .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
    const stranger = inSight(view.others, 80, 0.15);
    const item = stranger ? undefined : inSight(view.items, 30, 0.2);
    const f = forwardOf(this.yaw);
    const spot = stranger ?? item ?? { x: from.x + f.x * 20, z: from.z + f.z * 20 };
    this.queue.ping = { x: spot.x, z: spot.z, kind: stranger ? 'gesehen' : item ? 'dahin' : 'hier' };
  }

  say(phrase: number): void {
    this.queue.say = phrase;
  }

  /** Was gerade gedrückt ist (auch für die Vorhersage beim Gast). */
  held(): Held {
    return { look: this.yaw, ...(this.move ? { move: this.move } : {}), ...(this.sprint && this.move ? { sprint: true } : {}), ...(this.duck ? { duck: true } : {}), ...(this.hop ? { hop: this.hop } : {}), ...(this.dive ? { dive: this.dive } : {}), ...(this.jumpHeld ? { jumpHeld: true } : {}), ...(this.packing ? { pack: true } : {}), ...(this.thawing ? { thaw: true } : {}) };
  }

  take(): { held: Held; one: OneShot | undefined } {
    const one = Object.keys(this.queue).length ? this.queue : undefined;
    this.queue = {};
    return { held: this.held(), one };
  }
}
