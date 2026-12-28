/*
 * Wirkungen für Spiele in 3D-Welten (#2112): Staub, Funken, Spritzer und Konfetti in einem gemeinsamen Vorrat, dazu
 * Kamerastoß und Vibration. Reine Rechnung ohne three und React; gezeichnet wird mit `<EffektSchicht>` (`./Effekte.tsx`) in
 * einem einzigen Zeichenaufruf. Licht, Schatten, Himmel und Wetter fasst das Modul nicht an.
 *
 * Bei „weniger Bewegung“ bleiben Kamerastoß und Konfettiregen aus, Funken und Staub werden sparsam.
 */

export type EffektPunkt = readonly [number, number, number];

export interface Teilchen {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Fallbeschleunigung (m/s²); Staub schwebt mit kleinen Werten. */
  g: number;
  /** Luftwiderstand je Sekunde. */
  bremse: number;
  groesse: number;
  /** Dicke im Verhältnis zur Größe: Konfetti ist flach. */
  flach: number;
  /** Farbe als 0xRRGGBB. */
  farbe: number;
  alter: number;
  dauer: number;
  dreh: number;
  drehTempo: number;
}

export const EFFEKT_MAX = 240;
export const KONFETTI_FARBEN: readonly number[] = [0xe0483a, 0xf2b632, 0x3f8fd8, 0x4caf6d, 0x9b5fc0, 0xffffff];

export interface EffektOptionen {
  /** Weniger Bewegung gewünscht. */
  ruhig?: boolean;
  zufall?: () => number;
}

export class EffektVorrat {
  readonly teilchen: Teilchen[] = [];
  private readonly ruhig: boolean;
  private readonly zufall: () => number;
  private stossRest = 0;
  private stossZeit = 0;

  constructor({ ruhig = false, zufall = Math.random }: EffektOptionen = {}) {
    this.ruhig = ruhig;
    this.zufall = zufall;
  }

  private streue(n: number, mach: (w: () => number, i: number) => Omit<Teilchen, 'alter' | 'dreh' | 'drehTempo'>): void {
    const w = () => this.zufall() * 2 - 1;
    for (let i = 0; i < n; i += 1) {
      if (this.teilchen.length >= EFFEKT_MAX) this.teilchen.shift();
      this.teilchen.push({ ...mach(w, i), alter: 0, dreh: this.zufall() * 6.28, drehTempo: w() * 9 });
    }
  }

  /** Staubwolke am Boden: Landung, Anlauf, rollende Kugel. */
  staub(p: EffektPunkt, { staerke = 1, farbe = 0xd8c8a8, groesse = 0.09 }: { staerke?: number; farbe?: number; groesse?: number } = {}): void {
    this.streue(Math.ceil((this.ruhig ? 3 : 8) * staerke), (w) => ({ x: p[0], y: p[1], z: p[2], vx: w() * 1.1 * staerke, vy: 0.35 + Math.abs(w()) * 0.5, vz: w() * 1.1 * staerke, g: -0.2, bremse: 3, groesse: groesse * (0.7 + Math.abs(w()) * 0.8), flach: 1, farbe, dauer: 0.55 }));
  }

  /** Funken an einer Bande; `weg` zeigt von der Wand weg. */
  funken(p: EffektPunkt, { staerke = 1, weg = [0, 1, 0], farbe = 0xffd15c, groesse = 0.028 }: { staerke?: number; weg?: EffektPunkt; farbe?: number; groesse?: number } = {}): void {
    this.streue(Math.ceil((this.ruhig ? 3 : 9) * Math.min(1.6, staerke)), (w) => ({ x: p[0], y: p[1], z: p[2], vx: weg[0] * 1.6 + w() * 1.7, vy: 1.2 + w() * 0.9, vz: weg[2] * 1.6 + w() * 1.7, g: 7, bremse: 1.2, groesse, flach: 0.5, farbe, dauer: 0.4 }));
  }

  /** Spritzer beim Sturz ins Wasser. */
  spritzer(p: EffektPunkt, farbe = 0x9fdcf5): void {
    this.streue(this.ruhig ? 8 : 22, (w) => ({ x: p[0], y: p[1], z: p[2], vx: w() * 1.3, vy: 2.4 + w() * 1.1, vz: w() * 1.3, g: 9, bremse: 0.4, groesse: 0.05, flach: 1, farbe, dauer: 0.8 }));
  }

  /** Konfetti aus einem Punkt nach oben, für Geschafftes. */
  konfetti(p: EffektPunkt, menge = 90): void {
    this.streue(this.ruhig ? 14 : menge, (w, i) => ({ x: p[0], y: p[1], z: p[2], vx: w() * 2.2, vy: 4.6 + w() * 1.7, vz: w() * 2.2, g: 5.2, bremse: 1.1, groesse: 0.07, flach: 0.12, farbe: KONFETTI_FARBEN[i % KONFETTI_FARBEN.length]!, dauer: 2.2 + Math.abs(w()) * 0.8 }));
  }

  /** Stößt die Kamera an; `staerke` ist der größte Ausschlag in Metern. */
  stoss(staerke: number, sekunden = 0.3): void {
    if (this.ruhig) return;
    this.stossRest = Math.max(this.stossRest, Math.min(0.25, staerke));
    this.stossZeit = Math.max(this.stossZeit, sekunden);
  }

  /** Versatz der Kamera in diesem Bild (Meter). */
  kameraVersatz(zeit: number): [number, number] {
    if (this.stossZeit <= 0) return [0, 0];
    return [Math.sin(zeit * 71) * this.stossRest, Math.cos(zeit * 57) * this.stossRest];
  }

  schritt(dt: number): void {
    if (this.stossZeit > 0) {
      this.stossZeit -= dt;
      this.stossRest *= Math.exp(-dt * 7);
      if (this.stossZeit <= 0) this.stossRest = 0;
    }
    let bleibt = 0;
    for (const t of this.teilchen) {
      t.alter += dt;
      if (t.alter >= t.dauer) continue;
      const f = Math.exp(-t.bremse * dt);
      t.vx *= f;
      t.vz *= f;
      t.vy = t.vy * f - t.g * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      t.dreh += t.drehTempo * dt;
      this.teilchen[bleibt] = t;
      bleibt += 1;
    }
    this.teilchen.length = bleibt;
  }
}

/** Vibration: Stärke 0…1 und Dauer in Millisekunden. */
export interface Ruettler {
  staerke: number;
  ms: number;
}
export const RUETTLER = {
  tipp: { staerke: 0.18, ms: 18 },
  stoss: { staerke: 0.4, ms: 45 },
  wumms: { staerke: 0.7, ms: 110 },
  jubel: { staerke: 0.55, ms: 180 },
} as const satisfies Record<string, Ruettler>;
export type RuettlerArt = keyof typeof RUETTLER;

/** Schalter „Vibration“ der App (`#/ton`, `apps/web/src/lib/haptics.ts`): gilt auch hier. */
const VIBRATION_KEY = 'brett-und-blatt:vibration';

/** Controller und Handy kurz rütteln, wo das Gerät es kann und der Schalter an ist. */
export function ruettle(art: RuettlerArt): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (localStorage.getItem(VIBRATION_KEY) === 'aus') return;
  } catch {
    /* ohne Speicher gilt der Standard: an */
  }
  const { staerke, ms } = RUETTLER[art];
  try {
    navigator.vibrate?.(ms);
    for (const pad of navigator.getGamepads?.() ?? []) {
      void pad?.vibrationActuator?.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: staerke * 0.8, weakMagnitude: staerke }).catch(() => {});
    }
  } catch {
    /* Manche Browser melden fehlende Unterstützung als Fehler. */
  }
}
