/**
 * Level-Mechanik als Daten (#2109, A2 aus #2107): Schalter, Türen und Aufzüge, Rapier-frei und deterministisch.
 *
 * Nichts davon wird je Bild übertragen. Übertragen werden nur Schalter-Ereignisse (`MechSwitchEvent`: wer hat wann auf
 * einen Schalter getreten oder ihn verlassen, Zeit = gemeinsame Plattformuhr in Sekunden, also die geschätzte Serverzeit).
 * Aus dem Ereignisprotokoll (`MechanismLog`) berechnet jedes Gerät dieselbe Lage jeder Tür und jedes Aufzugs: Gleiche
 * Ereignisse und gleiche Zeit ergeben überall dieselbe Lage. Türen und Aufzüge sind dieselbe Sache (`MechMoverSpec`, `kind`
 * ist nur Darstellung): ein Quader, der zwischen `closed` und `open` fährt, solange mindestens ein (`any`) oder jeder
 * (`all`) verbundene Schalter aktiv ist. Als Plattform (`moverToPlatform`) nimmt ihn die Physik wie jede bewegte Plattform
 * (Mitfahren, Kollision).
 *
 * Schalterarten: `hold` (aktiv, solange jemand darauf steht, plus `holdSec` Nachlauf), `timer` (Druck aktiviert für
 * `holdSec` Sekunden, erneuter Druck verlängert), `toggle` (jeder Druck wechselt, Prellschutz 0,5 s).
 */
import type { WorldPlatformSpec } from './characterLight';
import type { Vec3 } from './colliders';

export type MechSwitchMode = 'hold' | 'timer' | 'toggle';

export interface MechSwitchSpec {
  id: string;
  /** Mitte der Standfläche (Oberkante des Bodens). */
  pos: Vec3;
  /** Halbe Breite und Tiefe der Fläche, `half[1]` = Höhe der Zone über dem Boden. */
  half: Vec3;
  mode: MechSwitchMode;
  /** `hold`: Nachlauf nach dem Verlassen (Standard 0,6 s); `timer`: Dauer (Standard 6 s). */
  holdSec?: number;
  label?: string;
}

export interface MechMoverSpec {
  id: string;
  kind: 'door' | 'lift';
  size: Vec3;
  /** Mittelpunkt in Ruhelage (alle Schalter aus). */
  closed: Vec3;
  /** Mittelpunkt bei vollständig offen bzw. oben. */
  open: Vec3;
  /** Fahrzeit von zu bis offen in Sekunden. */
  moveSec: number;
  switches: readonly string[];
  /** `any` (Standard): ein aktiver Schalter genügt; `all`: alle müssen gleichzeitig aktiv sein. */
  logic?: 'any' | 'all';
}

export interface MechanismSpec {
  switches: readonly MechSwitchSpec[];
  movers: readonly MechMoverSpec[];
}

export interface MechSwitchEvent {
  switchId: string;
  /** Plattformuhr in Sekunden. */
  t: number;
  press: boolean;
  by: string;
}

export const MECH_TOGGLE_DEBOUNCE_SEC = 0.5;
export const MECH_DEFAULT_HOLD_SEC = 0.6;
export const MECH_DEFAULT_TIMER_SEC = 6;
export const MECH_MAX_EVENTS = 512;

const finite = (n: unknown, d: number): number => (typeof n === 'number' && Number.isFinite(n) ? n : d);

/** Wie lange ein Schalter nach seinem letzten Ereignis noch nachwirken kann (Haltezeit bzw. Dauer). */
export function switchLingerSec(sw: MechSwitchSpec): number {
  if (sw.mode === 'toggle') return 0;
  return Math.max(0, finite(sw.holdSec, sw.mode === 'timer' ? MECH_DEFAULT_TIMER_SEC : MECH_DEFAULT_HOLD_SEC));
}

/** Ereignisprotokoll: wiederholte Ereignisse (gleiche Kennung, Zeit, Art, Absender) zählen nur einmal. */
export class MechanismLog {
  private events: MechSwitchEvent[] = [];

  /** Fügt ein Ereignis ein; `false`, wenn es schon da ist, ungültig ist oder das Protokoll voll ist. */
  add(ev: MechSwitchEvent): boolean {
    if (!Number.isFinite(ev.t) || this.events.length >= MECH_MAX_EVENTS) return false;
    if (this.events.some((e) => e.switchId === ev.switchId && e.t === ev.t && e.press === ev.press && e.by === ev.by)) return false;
    this.events.push({ switchId: ev.switchId, t: ev.t, press: ev.press, by: ev.by });
    this.events.sort((a, b) => a.t - b.t || Number(b.press) - Number(a.press));
    return true;
  }

  forSwitch(id: string): readonly MechSwitchEvent[] {
    return this.events.filter((e) => e.switchId === id);
  }

  all(): readonly MechSwitchEvent[] {
    return this.events;
  }

  clear(): void {
    this.events = [];
  }

  /** Für Nachzügler und Schnappschüsse. */
  snapshot(): MechSwitchEvent[] {
    return this.events.map((e) => ({ ...e }));
  }

  load(events: readonly MechSwitchEvent[]): void {
    this.clear();
    for (const e of events) this.add(e);
  }
}

/** Ist der Schalter zur Zeit `t` aktiv? `events` gehören zu diesem Schalter, aufsteigend nach Zeit. */
export function switchActiveAt(sw: MechSwitchSpec, events: readonly MechSwitchEvent[], t: number): boolean {
  const linger = switchLingerSec(sw);
  if (sw.mode === 'timer') {
    return events.some((e) => e.press && e.t <= t && t < e.t + linger);
  }
  if (sw.mode === 'toggle') {
    let on = false;
    let last = -Infinity;
    for (const e of events) {
      if (e.t > t) break;
      if (!e.press || e.t - last < MECH_TOGGLE_DEBOUNCE_SEC) continue;
      on = !on;
      last = e.t;
    }
    return on;
  }
  const occupants = new Set<string>();
  let emptiedAt = -Infinity;
  for (const e of events) {
    if (e.t > t) break;
    if (e.press) occupants.add(e.by);
    else if (occupants.delete(e.by) && occupants.size === 0) emptiedAt = e.t;
  }
  return occupants.size > 0 || t - emptiedAt < linger;
}

/** Zielzustand eines Fahrers (Tür/Aufzug) zur Zeit `t`: `true` = offen bzw. oben. */
export function moverTargetAt(spec: MechanismSpec, mover: MechMoverSpec, log: MechanismLog, t: number): boolean {
  const linked = mover.switches
    .map((id) => spec.switches.find((s) => s.id === id))
    .filter((s): s is MechSwitchSpec => !!s);
  if (linked.length === 0) return false;
  const active = linked.map((s) => switchActiveAt(s, log.forSwitch(s.id), t));
  return mover.logic === 'all' ? active.every(Boolean) : active.some(Boolean);
}

/** Wie weit offen (0 bis 1) ist der Fahrer zur Zeit `t`? Fährt gleichmäßig in `moveSec`, auch bei Umkehr mittendrin. */
export function moverOpenness(spec: MechanismSpec, mover: MechMoverSpec, log: MechanismLog, t: number): number {
  const rate = 1 / Math.max(0.05, finite(mover.moveSec, 1));
  const marks = new Set<number>();
  for (const id of mover.switches) {
    const sw = spec.switches.find((s) => s.id === id);
    if (!sw) continue;
    const linger = switchLingerSec(sw);
    for (const e of log.forSwitch(id)) {
      marks.add(e.t);
      if (linger > 0) marks.add(e.t + linger);
    }
  }
  const points = [...marks].filter((m) => m <= t).sort((a, b) => a - b);
  let o = 0;
  for (let i = 0; i < points.length; i++) {
    const from = points[i] as number;
    const to = i + 1 < points.length ? (points[i + 1] as number) : t;
    const target = moverTargetAt(spec, mover, log, from) ? 1 : 0;
    const step = (to - from) * rate;
    o = target > o ? Math.min(target, o + step) : Math.max(target, o - step);
  }
  return o;
}

/** Mittelpunkt des Fahrers zur Zeit `t`. */
export function moverPositionAt(spec: MechanismSpec, mover: MechMoverSpec, log: MechanismLog, t: number): Vec3 {
  const o = moverOpenness(spec, mover, log, t);
  return [
    mover.closed[0] + (mover.open[0] - mover.closed[0]) * o,
    mover.closed[1] + (mover.open[1] - mover.closed[1]) * o,
    mover.closed[2] + (mover.open[2] - mover.closed[2]) * o,
  ];
}

/** Beschreibt einen Fahrer als bewegte Plattform der Physik; die Lage liest `log` bei jedem Schritt neu. */
export function moverToPlatform(spec: MechanismSpec, mover: MechMoverSpec, log: MechanismLog): WorldPlatformSpec {
  return {
    id: mover.id,
    size: mover.size,
    start: mover.closed,
    end: mover.open,
    speed: 1,
    positionAt: (sec) => moverPositionAt(spec, mover, log, sec),
  };
}

/** Alle Fahrer eines Kurses als Plattformen. */
export function mechanismPlatforms(spec: MechanismSpec, log: MechanismLog): WorldPlatformSpec[] {
  return spec.movers.map((m) => moverToPlatform(spec, m, log));
}

/** Steht die Figur (Fußpunkt `pos`, Radius `radius`) auf der Fläche des Schalters? */
export function switchContains(sw: MechSwitchSpec, pos: Readonly<Vec3>, radius = 0.28): boolean {
  return (
    Math.abs(pos[0] - sw.pos[0]) <= sw.half[0] + radius &&
    Math.abs(pos[2] - sw.pos[2]) <= sw.half[2] + radius &&
    pos[1] >= sw.pos[1] - 0.15 &&
    pos[1] <= sw.pos[1] + Math.max(0.3, sw.half[1])
  );
}

/**
 * Merkt sich, auf welchen Schaltern die lokale Figur steht, und liefert beim Betreten und Verlassen die Ereignisse
 * (die der Aufrufer ins Protokoll legt und an die Mitspieler schickt).
 */
export class SwitchTracker {
  private readonly on = new Set<string>();

  constructor(
    private readonly spec: MechanismSpec,
    private readonly actor: string,
  ) {}

  update(pos: Readonly<Vec3>, t: number): MechSwitchEvent[] {
    const out: MechSwitchEvent[] = [];
    for (const sw of this.spec.switches) {
      const inside = switchContains(sw, pos);
      const was = this.on.has(sw.id);
      if (inside && !was) {
        this.on.add(sw.id);
        out.push({ switchId: sw.id, t, press: true, by: this.actor });
      } else if (!inside && was) {
        this.on.delete(sw.id);
        out.push({ switchId: sw.id, t, press: false, by: this.actor });
      }
    }
    return out;
  }

  /** Beim Neustart oder Kurswechsel: gedrückte Schalter ohne Ereignis vergessen (das Protokoll wird ebenfalls geleert). */
  reset(): void {
    this.on.clear();
  }
}

/** Prüft die Beschreibung: eindeutige Kennungen, bekannte Schalter, sinnvolle Maße. Gibt Fehlertexte zurück (leer = in Ordnung). */
export function validateMechanism(spec: MechanismSpec): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const s of spec.switches) {
    if (ids.has(s.id)) errs.push(`doppelte Kennung ${s.id}`);
    ids.add(s.id);
    if (!(s.half[0] > 0 && s.half[2] > 0)) errs.push(`Schalter ${s.id}: Fläche leer`);
  }
  for (const m of spec.movers) {
    if (ids.has(m.id)) errs.push(`doppelte Kennung ${m.id}`);
    ids.add(m.id);
    if (m.switches.length === 0) errs.push(`Fahrer ${m.id}: kein Schalter`);
    for (const id of m.switches) if (!spec.switches.some((s) => s.id === id)) errs.push(`Fahrer ${m.id}: unbekannter Schalter ${id}`);
    if (!(m.moveSec > 0)) errs.push(`Fahrer ${m.id}: Fahrzeit`);
    if (m.size.some((n) => !(n > 0))) errs.push(`Fahrer ${m.id}: Maße`);
  }
  return errs;
}

/** Prüft ein vom Netz kommendes Ereignis gegen die Beschreibung. */
export function isValidMechEvent(spec: MechanismSpec, ev: unknown): ev is MechSwitchEvent {
  if (!ev || typeof ev !== 'object') return false;
  const e = ev as Record<string, unknown>;
  return (
    typeof e.switchId === 'string' &&
    spec.switches.some((s) => s.id === e.switchId) &&
    typeof e.t === 'number' &&
    Number.isFinite(e.t) &&
    typeof e.press === 'boolean' &&
    typeof e.by === 'string' &&
    e.by.length > 0 &&
    e.by.length <= 64
  );
}
