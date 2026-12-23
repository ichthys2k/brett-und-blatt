import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import {
  BOW_COOLDOWN, BOW_DRAW, BOW_MIN, FOOD, SPIN_COOLDOWN, SPIN_HOLD, SPIN_PUSH, STRIKE_CONE, arrowPower, arrowSpeed, bestShield, bestStriker, isFood, shieldBlocks, strikeStats, type Held,
} from './ausruestung';
import { bossSteine, schubsWeite, trefferFaktor } from './bosse';
import type { ItemKey } from './hud';
import { MOBS, MOB_BUMP_REACH, clearLine, type Mob } from './mobs';
import { HIGHFIVE_PAUSE, bumpVitals, cheerVitals, eatVitals, stepVitals, wakeVitals, type Vitals } from './mut';
import { Arrows, aimArrow, mobCenter } from './pfeile';
import { Throws, ballOf, type BallKind } from './wuerfe';
import { gearParts, isGearKey, type GearKey, type WearKey } from './werkzeug';

/*
 * Ablauf der Nacht auf dem eigenen Gerät (#2230, Etappe 2): aus Eingabe, Lage der Wesen und Beutel werden Schläge, Schüsse,
 * Schild, Schubser, Mut und Hunger. Reine Rechnung ohne three, React und DOM; die Bühne führt nur aus, was `step` meldet.
 * Jedes Gerät rechnet Schubser nur für die eigene Figur und meldet Treffer auf Wesen an die Führung der Welt.
 */

type Stock = Readonly<Partial<Record<string, number>>>;

export interface NightInput {
  dt: number;
  /** Füße, Augen und Blick der eigenen Figur. */
  feet: Vec3;
  eye: Vec3;
  look: Vec3;
  /** Handlung gedrückt (Flanke) und gehalten, Schild gehalten. */
  pressed: boolean;
  held: boolean;
  shield: boolean;
  /** VR: Schwung mit der Hand löst einen Schlag aus; Spannung des Bogens aus dem Abstand der Hände (0–1). */
  swing?: boolean;
  draw?: number | null;
  /** Gewählter Gegenstand der Leiste. */
  item: string | null;
  beutel: Stock;
  mobs: readonly Mob[];
  solid: (x: number, y: number, z: number) => boolean;
  nearFire: boolean;
  /** Sitzen, Reiten, offenes Fenster: nicht angreifbar und keine Schläge. */
  resting: boolean;
  /** Noch jemand in der Welt: dann bekommen alle in der Nähe den Fund (Etappe 3). */
  together?: boolean;
  /** Lampenlicht an einer Stelle, für die Schattendame (Etappe 6). */
  lamp?: (x: number, y: number, z: number) => number;
}

export interface MobStrike {
  nr: number;
  power: number;
  dir: readonly [number, number];
  push: number;
}

export interface NightResult {
  /** Bewegung für Figur und Klang. */
  act: 'schlag' | 'rund' | 'schuss' | null;
  strikes: MobStrike[];
  /** Verbraucht aus dem Beutel. */
  used: string[];
  /** Was sich dabei abnutzt (nur Anzeige). */
  worn: WearKey | null;
  /** Fundstücke aufgelöster Wesen, an denen man beteiligt war. */
  drops: { item: ItemKey; count: number }[];
  /** Dieselben Fundstücke je Wesen mit der Stelle, an der es zerfällt. */
  found: { pos: Vec3; drops: { item: ItemKey; count: number }[] }[];
  /** Die eigene Figur wird geschubst (Richtung weg vom Wesen). */
  bumped: readonly [number, number] | null;
  /** Wie weit der Schubser trägt (1 = gewöhnlich). */
  bumpForce: number;
  blocked: boolean;
  down: boolean;
  ate: string | null;
  notice: 'pfeile' | 'satt' | 'glut' | 'ofen' | 'schatten' | null;
  /** Diese Handlung gehört nicht dem Abbauen. */
  consumed: boolean;
}

/** Wer in den letzten Sekunden getroffen hat, bekommt den Fund. */
const CREDIT = 6;
/** Gemeinsame Beute: So nah am aufgelösten Wesen bekommt jede Person denselben Fund, auch ohne eigenen Treffer (Blöcke). */
export const SHARE_RADIUS = 10;

export const dropsOfMob = (kind: number): NightResult['drops'] => (MOBS[kind]?.drops ?? []).map((d) => ({ ...d }));

/** So lange klebt es an den Füßen (Sekunden) und so schnell geht man dann noch. */
export const STICKY_SECONDS = 2.5;
export const MUD_SECONDS = 1.5;
export const STICKY_PACE = 0.55;
/** Die Mehlwolke pustet weiter als ein gewöhnlicher Schubser. */
export const GUST_FORCE = 2;

export class NightRun {
  readonly arrows = new Arrows();
  /** Schneebälle und Schlammspritzer der Wesen, wie sie dieses Gerät sieht. */
  readonly throws = new Throws();
  vitals: Vitals;
  /** Schild gerade oben (für Haltung und Anzeige). */
  shieldUp: GearKey | null = null;
  /** Spannung des Bogens 0–1 (0 = nicht gespannt). */
  drawn = 0;
  private sticky = 0;
  private cooldown = 0;
  private charge = 0;
  private spun = false;
  private clock = 0;
  private cheeredAt = -Infinity;
  private readonly credit = new Map<number, number>();
  private readonly paid = new Set<number>();

  constructor(vitals: Vitals) {
    this.vitals = vitals;
  }

  /** Tempo der eigenen Figur: kleiner als 1, solange Teig oder Schlamm an den Füßen klebt. */
  get pace(): number {
    return this.sticky > 0 ? STICKY_PACE : 1;
  }

  /** Wesen, das ein Schlag jetzt treffen würde: in Reichweite, in Blickrichtung und nicht hinter einer Wand. */
  target(input: Pick<NightInput, 'eye' | 'look' | 'feet' | 'mobs' | 'solid'>, reach: number): Mob | null {
    let best: Mob | null = null;
    let bestD = Infinity;
    for (const m of input.mobs) {
      if (m.gone > 0) continue;
      const c = mobCenter(m);
      const flat = Math.hypot(c[0] - input.feet[0], c[2] - input.feet[2]) - MOBS[m.kind]!.radius;
      if (flat > reach || flat >= bestD || Math.abs(c[1] - input.eye[1]) > reach) continue;
      const to: Vec3 = [c[0] - input.eye[0], c[1] - input.eye[1], c[2] - input.eye[2]];
      const d = Math.hypot(...to);
      // Kleine Wesen direkt vor den Füßen: zählen auch ohne Blick nach unten, wenn die Richtung am Boden stimmt.
      const f = Math.hypot(input.look[0], input.look[2]) * Math.hypot(to[0], to[2]);
      const aim = Math.max((to[0] * input.look[0] + to[1] * input.look[1] + to[2] * input.look[2]) / Math.max(1e-6, d), f > 1e-6 ? (to[0] * input.look[0] + to[2] * input.look[2]) / f : 1);
      if (aim < STRIKE_CONE || !clearLine(input.eye, c, input.solid)) continue;
      best = m;
      bestD = flat;
    }
    return best;
  }

  step(input: NightInput): NightResult {
    const dt = Math.min(0.1, Math.max(0, input.dt));
    this.clock += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.sticky = Math.max(0, this.sticky - dt);
    const out: NightResult = { act: null, strikes: [], used: [], worn: null, drops: [], found: [], bumped: null, bumpForce: 1, blocked: false, down: false, ate: null, notice: null, consumed: false };
    const gear = isGearKey(input.item) ? input.item : null;
    // Gewählt, aber nicht (mehr) im Beutel: wie die bloße Hand.
    const inHand = gear && (input.beutel[gear] ?? 0) > 0 ? gear : null;
    const food = isFood(input.item) ? input.item! : null;
    const kind = inHand ? gearParts(inHand).kind : null;
    out.consumed = gear !== null || food !== null;

    // Wer den Bogen spannt, hat keine Hand für den Schild (in VR ist die linke Hand dabei ohnehin oben).
    const drawing = kind === 'bogen' && (input.held || this.drawn > 0);
    this.shieldUp = !input.resting && !drawing && input.shield && (gear !== null || food !== null) ? bestShield(input.beutel) : null;

    if (!input.resting) {
      if (food) {
        if (input.pressed) this.eat(food, input.beutel, out);
      } else if (kind === 'bogen') this.bow(inHand!, input, dt, out);
      else if (!this.shieldUp || input.pressed) this.strike(inHand, gear, kind, input, dt, out);
    } else {
      this.charge = 0;
      this.drawn = 0;
    }
    if (kind !== 'bogen') this.drawn = 0;

    for (const h of this.arrows.step(dt, input.mobs, input.solid)) this.land(out, h.nr, h.power, h.dir, 0.8);
    this.bumps(input, out);
    this.balls(input, dt, out);
    // Schläge schubsen einen Glutling nur: gleich sagen, was hilft.
    for (const s of out.strikes) {
      const m = s.power > 0 ? input.mobs.find((o) => o.nr === s.nr) : undefined;
      if (m?.def.trick === 'glut') out.notice ??= 'glut';
      else if (m?.def.boss && bossSteine(m.extra) > 0 && trefferFaktor(m, input.lamp?.(Math.floor(m.agent.pos[0]), Math.round(m.agent.pos[1]), Math.floor(m.agent.pos[2])) ?? 15) < 1) out.notice ??= m.def.trick === 'ofen' ? 'ofen' : 'schatten';
    }
    this.collect(input, out);
    this.vitals = stepVitals(this.vitals, dt, input.nearFire);
    return out;
  }

  private land(out: NightResult, nr: number, power: number, dir: readonly [number, number], push: number): void {
    out.strikes.push({ nr, power, dir, push });
    if (power > 0) this.credit.set(nr, this.clock);
  }

  private eat(food: string, beutel: Stock, out: NightResult): void {
    if ((beutel[food] ?? 0) < 1) return;
    const next = eatVitals(this.vitals, FOOD[food] ?? 0);
    if (!next) {
      out.notice = 'satt';
      return;
    }
    this.vitals = next;
    out.used.push(food);
    out.ate = food;
  }

  private strike(inHand: GearKey | null, gear: GearKey | null, kind: string | null, input: NightInput, dt: number, out: NightResult): void {
    const held: Held = inHand ?? (gear ? null : bestStriker(input.beutel));
    const stats = strikeStats(held);
    // Schwert in der Hand: gehalten lädt es den Rundschwung, der nach kurzer Zeit von selbst kommt (gleich auf allen Geräten).
    if (kind === 'schwert' && input.held) {
      this.charge += dt;
      if (this.charge >= SPIN_HOLD && this.cooldown <= 0 && !this.spun) {
        this.spun = true;
        this.cooldown = SPIN_COOLDOWN;
        out.act = 'rund';
        out.worn = inHand;
        for (const m of input.mobs) {
          const p = m.agent.pos;
          const dir = [p[0] - input.feet[0], p[2] - input.feet[2]] as const;
          if (m.gone <= 0 && Math.hypot(...dir) - MOBS[m.kind]!.radius <= stats.reach && Math.abs(p[1] - input.feet[1]) < 2 && clearLine(input.eye, mobCenter(m), input.solid)) this.land(out, m.nr, stats.power, dir, SPIN_PUSH);
        }
        return;
      }
    } else {
      this.charge = 0;
      this.spun = false;
    }
    const swing = input.swing === true;
    const mob = this.target(input, stats.reach);
    // Mit einem Block in der Hand geht ein Wesen vor dem Block: dann schlägt man, statt abzubauen.
    if (mob && (input.pressed || input.held)) out.consumed = true;
    const wants = input.pressed || swing || (input.held && mob !== null && kind !== 'schwert');
    if (!wants || this.cooldown > 0 || (!mob && !gear)) return;
    this.cooldown = stats.cooldown;
    out.act = 'schlag';
    if (!mob) return;
    out.worn = held;
    this.land(out, mob.nr, stats.power, [mob.agent.pos[0] - input.feet[0], mob.agent.pos[2] - input.feet[2]], stats.push);
  }

  private bow(key: GearKey, input: NightInput, dt: number, out: NightResult): void {
    const { tier } = gearParts(key);
    if (input.held) {
      if (this.cooldown > 0) return;
      if ((input.beutel.pfeil ?? 0) < 1) {
        if (input.pressed) out.notice = 'pfeile';
        return;
      }
      this.charge += dt;
      this.drawn = input.draw ?? Math.min(1, this.charge / BOW_DRAW);
      return;
    }
    const draw = this.drawn;
    this.charge = 0;
    this.drawn = 0;
    if (draw < BOW_MIN || (input.beutel.pfeil ?? 0) < 1) return;
    this.cooldown = BOW_COOLDOWN;
    const speed = arrowSpeed(draw);
    const from: Vec3 = [input.eye[0] + input.look[0] * 0.4, input.eye[1] - 0.12 + input.look[1] * 0.4, input.eye[2] + input.look[2] * 0.4];
    this.arrows.shoot(from, aimArrow(from, input.look, speed, input.mobs, input.solid), speed, arrowPower(tier, draw));
    out.act = 'schuss';
    out.used.push('pfeil');
    out.worn = key;
  }

  /** Schubser auf die eigene Figur: der Schild hält sie von vorn ab, sonst sinkt der Mut. */
  private bumps(input: NightInput, out: NightResult): void {
    if (input.resting) return;
    for (const m of input.mobs) {
      const def = MOBS[m.kind]!;
      if (m.bump <= 0 || m.gone > 0 || ballOf(m) !== null) continue;
      const p = m.agent.pos;
      const from = [p[0] - input.feet[0], p[2] - input.feet[2]] as const;
      if (Math.hypot(...from) > (schubsWeite(m) ?? MOB_BUMP_REACH) || Math.abs(p[1] - input.feet[1]) > 1.4) continue;
      if (this.shieldUp && shieldBlocks(gearParts(this.shieldUp).tier, [input.look[0], input.look[2]], from)) {
        out.blocked = true;
        out.worn ??= this.shieldUp;
        // Was lange schubst (Bosse), prallt trotzdem nur einmal je Schonzeit ab.
        m.bump = 0;
        this.land(out, m.nr, 0, from, 1.8);
        continue;
      }
      if (!this.knock(out, [-from[0], -from[1]], def.trick === 'pusten' ? GUST_FORCE : def.boss ? 1.5 : 1, def.trick === 'kleben' ? STICKY_SECONDS : 0)) continue;
      // Ein Boss trifft weiter auch andere; die eigene Schonzeit schützt vor dem nächsten Schubser.
      if (!def.boss) m.bump = 0;
      return;
    }
  }

  /** Die eigene Figur wird geschubst; `false` in der Schonzeit. */
  private knock(out: NightResult, dir: readonly [number, number], force: number, sticky: number): boolean {
    const hit = bumpVitals(this.vitals);
    if (!hit) return false;
    this.vitals = hit.vitals;
    out.bumped = dir;
    out.bumpForce = force;
    this.sticky = Math.max(this.sticky, sticky);
    if (hit.down) {
      out.down = true;
      this.vitals = wakeVitals(this.vitals);
      this.arrows.list.length = 0;
      this.throws.list.length = 0;
      this.sticky = 0;
    }
    return true;
  }

  /** Würfe: Jedes Gerät lässt sie selbst fliegen und prüft nur die eigene Figur; ausweichen und der Schild helfen. */
  private balls(input: NightInput, dt: number, out: NightResult): void {
    const mud = (kind: BallKind) => kind === 'schlamm';
    for (const b of this.throws.step(dt, input.mobs, input.resting ? null : input.feet, input.solid)) {
      if (this.shieldUp && shieldBlocks(gearParts(this.shieldUp).tier, [input.look[0], input.look[2]], [-b.dir[0], -b.dir[1]])) {
        out.blocked = true;
        out.worn ??= this.shieldUp;
      } else this.knock(out, b.dir, mud(b.kind) ? 0.3 : 0.6, mud(b.kind) ? MUD_SECONDS : 0);
    }
  }

  /** Ein Highfive macht Mut (beide haben zugestimmt; jede Seite rechnet nur für sich). `true`, wenn er gestiegen ist. */
  cheer(): boolean {
    if (this.clock - this.cheeredAt < HIGHFIVE_PAUSE) return false;
    const next = cheerVitals(this.vitals);
    if (!next) return false;
    this.vitals = next;
    this.cheeredAt = this.clock;
    return true;
  }

  private collect(input: NightInput, out: NightResult): void {
    for (const m of input.mobs) {
      if (m.gone <= 0 || this.paid.has(m.nr)) continue;
      this.paid.add(m.nr);
      const at = this.credit.get(m.nr);
      const p = m.agent.pos;
      // Ein Glutling geht nur im Wasser aus, nie durch einen Treffer: Wer dabeisteht, bekommt den Fund.
      const near = (input.together === true || MOBS[m.kind]!.trick === 'glut') && Math.hypot(p[0] - input.feet[0], p[2] - input.feet[2]) <= SHARE_RADIUS && Math.abs(p[1] - input.feet[1]) <= SHARE_RADIUS;
      if (near || (at !== undefined && this.clock - at <= CREDIT)) {
        const drops = dropsOfMob(m.kind);
        out.drops.push(...drops);
        out.found.push({ pos: [p[0], p[1] + 0.5, p[2]], drops });
      }
      this.credit.delete(m.nr);
    }
    if (this.paid.size > 200) this.paid.clear();
  }
}

/*
 * VR: Gesten aus den Lagen der Hände relativ zum Kopf (Meter im Raum der Brille). Rein, damit sie ohne Brille prüfbar sind.
 */
export const SWING_SPEED = 2;

/** Schwung mit der rechten Hand: löst einmal aus, wenn die Hand schnell wird, und erst wieder nach einer Pause. */
export class SwingDetector {
  private last: Vec3 | null = null;
  private armed = true;
  feed(hand: Vec3 | null, dt: number): boolean {
    const { last } = this;
    this.last = hand;
    if (!hand || !last || !(dt > 0)) return false;
    const v = Math.hypot(hand[0] - last[0], hand[1] - last[1], hand[2] - last[2]) / dt;
    if (v < SWING_SPEED * 0.5) this.armed = true;
    // Sprünge des Trackings (über 12 m/s) zählen nicht.
    if (!this.armed || v < SWING_SPEED || v > 12) return false;
    this.armed = false;
    return true;
  }
}

/** Schild: die linke Hand ist etwa auf Brusthöhe oder höher und vor dem Körper (Lage relativ zum Kopf, waagrechter Abstand). */
export const shieldRaised = (hand: Vec3 | null): boolean => hand !== null && hand[1] > -0.4 && Math.hypot(hand[0], hand[2]) > 0.22;

/** Bogen mit zwei Händen: Spannung aus dem Abstand der Hände; `null` ohne zweite Hand (dann zählt die Zeit). */
export const handDraw = (left: Vec3 | null, right: Vec3 | null): number | null => (left && right ? Math.min(1, Math.max(0, (Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2]) - 0.12) / 0.45)) : null);
