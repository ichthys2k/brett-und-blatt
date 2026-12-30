/*
 * Reitprobe (Etappe 0 des Pferde-Plans): ein Pferd mit vier Gangarten, Wendekreis, Puste und Gelände. Angelehnt an Red
 * Dead Redemption 2, aber sanft: kein Abwurf, kein Schaden; wo es nicht weitergeht, bleibt das Pferd stehen.
 *
 * Reine Rechnung ohne three, React und DOM. Richtung wie überall: 0 = +z.
 */
import type { HufBoden } from './klang';

export const STEHT = 0;
export const SCHRITT = 1;
export const TRAB = 2;
export const KANTER = 3;
export const GALOPP = 4;
export type Gangart = 0 | 1 | 2 | 3 | 4;

export const GANG_NAMEN = ['Halt', 'Schritt', 'Trab', 'Kanter', 'Galopp'] as const;
/** Tempo je gewählter Gangart auf der Wiese (m/s). */
export const TEMPO = [0, 3, 7, 11, 16] as const;

/** Hufschlagfolge je Gangart: wann im Takt (0 … 1) links hinten, links vorn, rechts hinten, rechts vorn aufsetzen. */
export const FOLGE: Record<Gangart, readonly [number, number, number, number]> = {
  0: [0, 0, 0, 0],
  1: [0, 0.25, 0.5, 0.75],
  2: [0, 0.5, 0.5, 0],
  3: [0, 0.3, 0.3, 0.6],
  4: [0, 0.5, 0.12, 0.62],
};
/** Takte je Sekunde. */
export const TAKT: Record<Gangart, number> = { 0: 0.25, 1: 0.95, 2: 1.45, 3: 1.7, 4: 2.2 };

export type Untergrund = 'wiese' | 'acker' | 'sand' | 'fels' | 'weg';

export interface PferdUmgebung {
  /** Höhe, auf der man steht (auch Brücken und Stege). */
  boden(x: number, z: number): number;
  /** Wassertiefe an der Stelle, 0 an Land und auf Stegen. */
  tiefe(x: number, z: number): number;
  art(x: number, z: number): Untergrund;
  /** Worauf der Huf klingt. */
  huf?(x: number, z: number): HufBoden;
  /** Steht dort etwas im Weg, das höher als `unten` reicht? */
  blockiert(x: number, z: number, radius: number, unten: number): boolean;
  /** Halbe Kantenlänge der Welt. */
  grenze: number;
  /** So weit reicht sie nach Süden (z), wenn weiter als `grenze`. */
  sued?: number;
  /** Der nächste Punkt innerhalb der natürlichen Ränder der Welt. */
  rand?: (x: number, z: number) => [number, number];
}

export type Halt = 'steil' | 'kante' | 'wasser' | 'hindernis';

export type PferdEreignis = 'huf' | 'sprung' | 'landung' | 'erschoepft' | 'steigen' | Halt;

export interface Pferd {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Tempo nach vorn (m/s). */
  v: number;
  vy: number;
  luft: boolean;
  /** Gewählte Gangart. */
  gang: Gangart;
  /** 0 … 1. */
  puste: number;
  erschoepft: boolean;
  /** Fortschritt im Schrittzyklus (0 … 1). */
  takt: number;
  /** Nicken des Körpers (positiv: Kopf hoch) und Schräglage in der Kurve. */
  neigung: number;
  rolle: number;
  /** Warum es gerade stehen bleibt. */
  halt: Halt | null;
  /** Sekunden, die es noch auf den Hinterbeinen steht. */
  steigt: number;
}

export interface PferdLenkung {
  /** Wunschrichtung in der Welt, `null` ohne Eingabe. */
  kurs: number | null;
  schneller: boolean;
  langsamer: boolean;
  sprung: boolean;
  /** Höchste Gangart (etwa beim Herbeikommen oder in der Stadt). */
  hoechstens?: Gangart;
  /** Bindung: So viel länger reicht die Puste (1 = wie in der Probe). */
  ausdauer?: number;
  /** Bindung: Aus dem Lauf rasch stehen bleiben. */
  rutschstopp?: boolean;
  /** Bindung: Springen im Stand lässt das Pferd steigen. */
  darfSteigen?: boolean;
}

export function neuesPferd(x: number, y: number, z: number, yaw: number): Pferd {
  return { x, y, z, yaw, v: 0, vy: 0, luft: false, gang: STEHT, puste: 1, erschoepft: false, takt: 0, neigung: 0, rolle: 0, halt: null, steigt: 0 };
}

/** Welche Gangart zum gefahrenen Tempo gehört (für Beine, Klang und Puste). */
export function gangBei(v: number): Gangart {
  if (v < 0.25) return STEHT;
  if (v < 4.8) return SCHRITT;
  if (v < 9) return TRAB;
  if (v < 13) return KANTER;
  return GALOPP;
}

/** Größte Drehrate (rad/s): im Stand fast auf der Stelle, im Galopp ein weiter Bogen. */
export const drehrate = (v: number): number => Math.max(0.9, 3.4 - v * 0.17);

const ANZUG = 4.5;
const AUSLAUF = 6;
const BREMSE = 13;
const RUTSCHSTOPP = 22;
/** So lange dauert das Steigen. */
export const STEIG_DAUER = 1.4;
const SCHWERE = 18;
/** Absprung nach oben (m/s): gut 1,3 m hoch. */
const ABSPRUNG = 7;
/** Erst ab diesem Tempo wird gesprungen. */
export const SPRUNG_TEMPO = 4.5;
/** Puste je Sekunde: Galopp zehrt, Kanter hält, darunter erholt sie sich. */
const PUSTE: Record<Gangart, number> = { 0: 1 / 8, 1: 1 / 14, 2: 1 / 30, 3: 0, 4: -1 / 25 };
/** Ab dieser Puste darf nach dem Erschöpfen wieder schneller geritten werden. */
const ERHOLT = 0.3;

const BODEN_TEMPO: Record<Untergrund, number> = { weg: 1.1, wiese: 1, acker: 0.85, sand: 0.8, fels: 1 };
const BODEN_ZEHR: Record<Untergrund, number> = { weg: 0.75, wiese: 1, acker: 1.35, sand: 1.35, fels: 1.2 };

/** Ab dieser Wassertiefe wird gewatet, ab der zweiten bleibt das Pferd stehen. */
export const WATEN = 0.2;
export const ZU_TIEF = 1;
/** Steiler als so (Höhe je Meter) geht es nicht hinauf bzw. hinab. */
export const STEIL_HOCH = 0.8;
export const STEIL_AB = -1.1;
/** Vom Mittelpunkt bis zur Brust, und halbe Breite. */
const VOR = 0.9;
export const BREITE = 0.45;
/** So hoch werden Absätze ohne Sprung genommen. */
const STUFE = 0.35;

const winkel = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const zu = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));

/** Warum das Pferd nicht bis `(x, z)` gehen kann, oder `null`. */
function hindert(p: Pferd, x: number, z: number, u: PferdUmgebung): Halt | null {
  const [sx, sz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const unten = p.y + (p.luft ? 0.1 : STUFE);
  // Brust und Mitte; wer schon in etwas steckt, darf hinaus.
  for (const [ab, jetztAb] of [[VOR, VOR], [0, 0]] as const) {
    if (u.blockiert(x + sx * ab, z + sz * ab, BREITE, unten) && !u.blockiert(p.x + sx * jetztAb, p.z + sz * jetztAb, BREITE, unten)) return 'hindernis';
  }
  if (Math.abs(x) > u.grenze || z < -u.grenze || z > (u.sued ?? u.grenze)) return 'hindernis';
  const drinnen = u.rand?.(x, z) ?? [x, z];
  if (drinnen[0] !== x || drinnen[1] !== z) return 'hindernis';
  const vx = x + sx * VOR;
  const vz = z + sz * VOR;
  if (u.tiefe(vx, vz) > ZU_TIEF && u.tiefe(vx, vz) >= u.tiefe(p.x, p.z)) return 'wasser';
  if (!p.luft) {
    const weit = Math.hypot(vx - p.x, vz - p.z) || 1;
    const steigung = (u.boden(vx, vz) - p.y) / weit;
    if (steigung > STEIL_HOCH) return 'steil';
    if (steigung < STEIL_AB) return 'kante';
  }
  return null;
}

/** Schreitet das Pferd um `dt` Sekunden fort und meldet, was dabei geschieht. */
export function reite(p: Pferd, l: PferdLenkung, u: PferdUmgebung, dt: number): PferdEreignis[] {
  const ereignisse: PferdEreignis[] = [];
  const hoechste: Gangart = Math.min(l.hoechstens ?? GALOPP, p.erschoepft ? TRAB : GALOPP) as Gangart;
  if (l.darfSteigen && l.sprung && !p.luft && p.steigt <= 0 && p.v < 0.25) {
    p.steigt = STEIG_DAUER;
    ereignisse.push('steigen');
  }
  if (p.steigt > 0) {
    p.steigt = Math.max(0, p.steigt - dt);
    p.v = 0;
    p.gang = STEHT;
    p.neigung = zu(p.neigung, 0, 8, dt);
    p.rolle = zu(p.rolle, 0, 5, dt);
    return ereignisse;
  }

  if (l.kurs === null) {
    if (p.v < 0.3) p.gang = STEHT;
  } else if (p.gang === STEHT) p.gang = SCHRITT;
  if (p.gang !== STEHT) {
    if (l.schneller) p.gang = Math.min(GALOPP, p.gang + 1) as Gangart;
    if (l.langsamer) p.gang = Math.max(SCHRITT, p.gang - 1) as Gangart;
    if (p.gang > hoechste) p.gang = hoechste;
  }

  // Lenken: zur Wunschrichtung, so rasch es das Tempo erlaubt. Zurückziehen in voller Fahrt bremst.
  let dreh = 0;
  let bremst = false;
  let quer = 0;
  if (l.kurs !== null) {
    quer = winkel(l.kurs - p.yaw);
    bremst = Math.abs(quer) > 2.4 && p.v > 3.5;
    if (!bremst && !p.luft) {
      const schritt = drehrate(p.v) * dt;
      dreh = Math.max(-schritt, Math.min(schritt, quer));
      p.yaw = winkel(p.yaw + dreh);
    }
  } else if (l.langsamer) bremst = true;

  const art = u.art(p.x, p.z);
  const tiefe = u.tiefe(p.x, p.z);
  let ziel = l.kurs === null || bremst ? 0 : TEMPO[p.gang] * BODEN_TEMPO[art];
  if (art === 'fels') ziel = Math.min(ziel, TEMPO[TRAB]);
  if (tiefe > WATEN) ziel = Math.min(ziel * 0.55, TEMPO[TRAB]);
  // Wer quer zur Laufrichtung will, nimmt erst einmal Tempo heraus.
  if (Math.abs(quer) > 1.2) ziel *= 0.55;
  if (!p.luft) {
    const rate = bremst ? (l.rutschstopp ? RUTSCHSTOPP : BREMSE) : ziel > p.v ? ANZUG : AUSLAUF;
    p.v = ziel > p.v ? Math.min(ziel, p.v + rate * dt) : Math.max(ziel, p.v - rate * dt);
  }

  if (l.sprung && !p.luft && p.v >= SPRUNG_TEMPO) {
    p.luft = true;
    p.vy = ABSPRUNG;
    ereignisse.push('sprung');
  }

  // Vorwärts, notfalls achsweise am Hindernis entlang.
  const vorher = p.y;
  let halt: Halt | null = null;
  const weg = p.v * dt;
  if (weg > 0) {
    const [dx, dz] = [Math.sin(p.yaw) * weg, Math.cos(p.yaw) * weg];
    halt = hindert(p, p.x + dx, p.z + dz, u);
    if (!halt) {
      p.x += dx;
      p.z += dz;
    } else if (halt === 'hindernis' && !hindert(p, p.x + dx, p.z, u) && Math.abs(dx) > weg * 0.35) {
      p.x += dx;
      p.v = Math.min(p.v, TEMPO[TRAB]);
      halt = null;
    } else if (halt === 'hindernis' && !hindert(p, p.x, p.z + dz, u) && Math.abs(dz) > weg * 0.35) {
      p.z += dz;
      p.v = Math.min(p.v, TEMPO[TRAB]);
      halt = null;
    } else {
      p.v = 0;
      p.gang = STEHT;
    }
  }
  if (halt && p.halt !== halt) ereignisse.push(halt);
  // Die Meldung bleibt, bis das Pferd wieder ein Stück läuft.
  if (halt) p.halt = halt;
  else if (p.v > 1) p.halt = null;

  const boden = u.boden(p.x, p.z);
  if (!p.luft && boden < p.y - 0.6) {
    p.luft = true;
    p.vy = 0;
  }
  if (p.luft) {
    p.vy -= SCHWERE * dt;
    p.y += p.vy * dt;
    if (p.y <= boden && p.vy <= 0) {
      p.y = boden;
      p.vy = 0;
      p.luft = false;
      ereignisse.push('landung');
    }
  } else p.y = boden;

  const gang = gangBei(p.v);
  // Puste.
  const steigung = weg > 0 && !p.luft ? Math.max(0, (p.y - vorher) / Math.max(weg, 0.01)) : 0;
  const rate = PUSTE[gang];
  p.puste = Math.max(0, Math.min(1, p.puste + rate * dt * (rate < 0 ? (BODEN_ZEHR[art] * (1 + Math.min(1, steigung) * 2)) / (l.ausdauer ?? 1) : 1)));
  if (p.puste <= 0 && !p.erschoepft) {
    p.erschoepft = true;
    ereignisse.push('erschoepft');
  } else if (p.erschoepft && p.puste >= ERHOLT) p.erschoepft = false;

  // Takt und Hufschlag.
  const vorTakt = p.takt;
  if (!p.luft) {
    p.takt = (p.takt + dt * TAKT[gang]) % 1;
    if (gang !== STEHT) {
      const um = p.takt < vorTakt;
      if (FOLGE[gang].some((o) => (um ? o > vorTakt || o <= p.takt : o > vorTakt && o <= p.takt))) ereignisse.push('huf');
    }
  }

  // Haltung: am Hang und im Sprung nicken, in der Kurve legen.
  const [sx, sz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const hang = p.luft ? Math.atan2(p.vy, Math.max(4, p.v)) * 0.7 : Math.atan((u.boden(p.x + sx * 0.8, p.z + sz * 0.8) - u.boden(p.x - sx * 0.8, p.z - sz * 0.8)) / 1.6);
  p.neigung = zu(p.neigung, Math.max(-0.6, Math.min(0.6, hang)), 8, dt);
  p.rolle = zu(p.rolle, p.luft || dt <= 0 ? 0 : Math.max(-0.22, Math.min(0.22, -(dreh / dt) * p.v * 0.022)), 5, dt);
  return ereignisse;
}

/** Lenkung eines Pferdes, das von selbst zum Ziel läuft: weit weg im Galopp, nah im Schritt. */
export function hinZu(p: Pferd, x: number, z: number, abstand = 3): PferdLenkung {
  const d = Math.hypot(x - p.x, z - p.z);
  if (d <= abstand) return { kurs: null, schneller: false, langsamer: p.v > 1, sprung: false };
  const soll: Gangart = d > 25 ? GALOPP : d > 14 ? KANTER : d > 7 ? TRAB : SCHRITT;
  return { kurs: Math.atan2(x - p.x, z - p.z), schneller: p.gang < soll, langsamer: p.gang > soll, sprung: false, hoechstens: soll };
}
