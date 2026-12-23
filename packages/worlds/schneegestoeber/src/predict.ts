import { moveStep, type MoveWorld } from './sim';
import { driveStep, isDriver, seatRider, sledOf, tumble } from './schlitten';
import * as T from './tuning';
import type { Ack, Held } from './net';
import type { Figure, Sled } from './types';

/*
 * Flüssige Bewegung zwischen den Rahmen, rein und ohne DOM.
 *
 * `Predictor`: Ein Gast rechnet nur die eigene Bewegung mit den Regeln der Runde (`moveStep`) weiter und wartet nicht auf die
 * Raumleitung. Jede Eingabe trägt eine Nummer; der Rahmen nennt die letzte angekommene und wie viele Schritte sie schon wirkt.
 * Von diesem Stand aus werden die späteren eigenen Schritte neu gerechnet. Die Leitung bleibt maßgeblich: Der Unterschied zum
 * bisher Gezeigten wird nicht gesprungen, sondern klingt ab. Wer einen Schlitten lenkt, rechnet ihn mit `driveStep` genauso voraus; der
 * Mitfahrer nicht, denn er kennt die Eingaben des Lenkers nicht.
 *
 * `Track`: Zwischenwerte für alle anderen Figuren, gleichmäßig von Rahmen zu Rahmen.
 */

/** So viele eigene Schritte werden gemerkt (3 s; länger wartet niemand auf einen Rahmen). */
const HISTORY = 60;
/** Weiter als so weit daneben: springen statt gleiten (Gleitschirm, Rückkehr, lange Aussetzer). */
export const SNAP = 4;
/** Der gezeigte Fehler klingt mit dieser Rate ab (je Sekunde; nach 0,25 s ist noch gut ein Zehntel da). */
const HEAL = 9;

type Spot = { x: number; y: number; z: number };

export class Predictor {
  /** Eigene Schritte: Nummer des Schritts und was gedrückt war. */
  private readonly past: { tick: number; held: Held }[] = [];
  /** Schritt, an dem eine nummerierte Eingabe hinausging. */
  private readonly sentAt = new Map<number, number>();
  private tick = 0;
  private acc = 0;
  private now: Figure | null = null;
  private before: Spot | null = null;
  /** Gelenkter Schlitten und seine Richtung vor dem letzten Schritt. */
  private sled: Sled | null = null;
  private yaw = 0;
  private readonly off = { x: 0, y: 0, z: 0 };

  reset(): void {
    this.now = this.before = this.sled = null;
    this.past.length = 0;
    this.sentAt.clear();
    this.off.x = this.off.y = this.off.z = 0;
  }

  /** Eine Eingabe mit dieser Nummer ist gerade unterwegs zur Leitung. */
  sent(n: number): void {
    this.sentAt.set(n, this.tick);
    this.sentAt.delete(n - 64);
  }

  /** Neuer Rahmen: ab dem bestätigten Stand die eigenen späteren Schritte neu rechnen. */
  correct(world: MoveWorld, figure: Figure, ack: Ack | undefined, sleds: readonly Sled[] = []): void {
    const at = ack ? this.sentAt.get(ack[0]) : undefined;
    if ((figure.state !== 'up' && figure.state !== 'snowed') || at === undefined) return this.follow();
    const ride = sledOf(sleds, figure);
    if (figure.sled >= 0 && !isDriver(ride, figure.id)) return this.follow();
    const shown = this.spot();
    const f: Figure = { ...figure };
    this.sled = ride ? { ...ride, riders: [...ride.riders] } : null;
    if (this.sled) this.yaw = this.sled.yaw;
    let last: Spot = { x: f.x, y: f.y, z: f.z };
    for (const p of this.past) {
      if (p.tick <= at + ack![1]) continue;
      last = { x: f.x, y: f.y, z: f.z };
      this.step(world, f, p.held);
    }
    this.now = f;
    this.before = last;
    const next = this.spot(true)!;
    if (!shown || Math.hypot(shown.x - next.x, shown.z - next.z) > SNAP) this.off.x = this.off.y = this.off.z = 0;
    else Object.assign(this.off, { x: shown.x - next.x, y: shown.y - next.y, z: shown.z - next.z });
  }

  /** Nicht vorhersagbar (Luftschiff, Gleitflug, Eule): Es gilt der Rahmen. Die Eingaben bleiben gemerkt. */
  private follow(): void {
    this.now = this.before = this.sled = null;
  }

  /** Ein eigener Schritt: zu Fuß oder als Lenker. Ein Rempler wirft auch hier gleich ab; die Leitung bestätigt ihn. */
  private step(world: MoveWorld, f: Figure, held: Held): void {
    const sled = this.sled;
    if (!sled) return moveStep(world, f, held);
    this.yaw = sled.yaw;
    if (driveStep(world, sled, held.move, true) >= T.SLED_BUMP) {
      tumble(world, sled, f);
      this.sled = null;
    } else seatRider(sled, f);
  }

  /** Je Bild: volle Schritte rechnen und den Fehler abklingen lassen. */
  advance(world: MoveWorld, held: Held, dt: number): void {
    this.acc = Math.min(this.acc + dt, 0.5);
    while (this.acc >= T.DT) {
      this.acc -= T.DT;
      this.tick += 1;
      this.past.push({ tick: this.tick, held });
      if (this.past.length > HISTORY) this.past.shift();
      if (!this.now) continue;
      this.before = { x: this.now.x, y: this.now.y, z: this.now.z };
      this.step(world, this.now, held);
    }
    const k = Math.exp(-HEAL * dt);
    this.off.x *= k;
    this.off.y *= k;
    this.off.z *= k;
  }

  /** Wo die eigene Figur gezeigt wird, zwischen zwei Schritten geglättet; `null` = der Rahmen gilt. */
  spot(raw = false): Spot | null {
    if (!this.now || !this.before) return null;
    const k = this.acc / T.DT;
    const mix = (a: number, b: number): number => a + (b - a) * k;
    const o = raw ? { x: 0, y: 0, z: 0 } : this.off;
    return { x: mix(this.before.x, this.now.x) + o.x, y: mix(this.before.y, this.now.y) + o.y, z: mix(this.before.z, this.now.z) + o.z };
  }

  /** Fahrtrichtung und Tempo des gelenkten Schlittens; seine Mitte ergibt sich aus dem Platz des Lenkers. */
  ride(): { id: number; yaw: number; v: number } | null {
    if (!this.now || !this.sled) return null;
    const turn = Math.atan2(Math.sin(this.sled.yaw - this.yaw), Math.cos(this.sled.yaw - this.yaw));
    return { id: this.sled.id, yaw: this.yaw + turn * (this.acc / T.DT), v: this.sled.v };
  }
}

/* ---------- Zwischenwerte ---------- */

export interface Track {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Ausgangspunkt, Ziel und Dauer der laufenden Strecke. */
  from: Spot & { yaw: number };
  to: Spot & { yaw: number };
  t: number;
  d: number;
  /** Zeit seit der letzten Änderung des Ziels. */
  idle: number;
}

/** Kürzeste und längste Strecke; fern stehende Figuren kommen nur alle 0,4 s. */
const TRACK_MIN = 0.05;
const TRACK_MAX = 0.45;
const angle = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const createTrack = (at: Spot & { yaw: number }): Track => ({ ...at, from: { ...at }, to: { ...at }, t: 0, d: TRACK_MIN, idle: 0 });

/** Neues Ziel aus einem Rahmen; `gap` ist der übliche Abstand der Rahmen (s). Gleiches Ziel ändert nichts. */
export function retarget(a: Track, to: Spot & { yaw: number }, gap: number): void {
  if (to.x === a.to.x && to.y === a.to.y && to.z === a.to.z && to.yaw === a.to.yaw) return;
  // Wer nach längerem Stehen losläuft, soll nicht erst schleichen: Dann gilt der Abstand der Rahmen.
  const seen = a.idle > TRACK_MAX * 1.3 ? gap : a.idle;
  a.d = Math.max(TRACK_MIN, Math.min(TRACK_MAX, Math.max(gap, seen) * 1.1));
  Object.assign(a.from, { x: a.x, y: a.y, z: a.z, yaw: a.yaw });
  Object.assign(a.to, { x: to.x, y: to.y, z: to.z, yaw: to.yaw });
  a.t = 0;
  a.idle = 0;
}

export function stepTrack(a: Track, dt: number): void {
  a.idle += dt;
  a.t = Math.min(a.d, a.t + dt);
  const k = a.t / a.d;
  a.x = a.from.x + (a.to.x - a.from.x) * k;
  a.y = a.from.y + (a.to.y - a.from.y) * k;
  a.z = a.from.z + (a.to.z - a.from.z) * k;
  a.yaw = a.from.yaw + angle(a.from.yaw, a.to.yaw) * k;
}
