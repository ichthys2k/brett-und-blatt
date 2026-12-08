/**
 * Umwerfen und Aufräumen (VR-Taverne T7 #914, gemeinsam ab #1455). Physik ist nur Darstellung:
 * Eine umgestoßene Figur wird als **Kopie** in die Physik-Welt gelegt, das Original (und damit der
 * Spielstand) bleibt, ist nur ausgeblendet. Aufräumen lässt die Kopien zurückgleiten und zeigt
 * die Originale wieder.
 *
 * Hier: reine Rechnung (wann stößt eine Hand eine Figur um, Stoß beim Tisch-Hauen, wann ist Ruhe)
 * und ein kleiner Speicher, den `Knockable` (Figuren) und `KnockedBodies` (Kopien) teilen.
 */
import type { Object3D } from 'three';

export type V3 = [number, number, number];

/** Ab dieser Handgeschwindigkeit (m/s) und in diesem Abstand (m) wirft eine Hand eine Figur um. */
export const KNOCK_SPEED = 0.6;
export const KNOCK_REACH = 0.045;
/** So lange müssen alle Kopien ruhen, bevor automatisch aufgeräumt wird (ms). */
export const REST_MS = 3000;
/** Dauer des Zurückgleitens (s). */
export const TIDY_SECONDS = 0.6;

/** Stößt eine Hand (Lage, Geschwindigkeit) eine Figur bei `piece` um? `scale`: Tischgröße (Mixed Reality). */
export function handKnocks(hand: V3, velocity: V3, piece: V3, scale = 1): boolean {
  const speed = Math.hypot(...velocity);
  if (speed < KNOCK_SPEED) return false;
  return Math.hypot(hand[0] - piece[0], hand[1] - piece[1], hand[2] - piece[2]) <= KNOCK_REACH * Math.max(0.3, scale) + 0.02;
}

/** Schwung einer umgestoßenen Figur: etwas weniger als die Hand, leicht nach oben. */
export function knockVelocity(handVelocity: V3): V3 {
  return [handVelocity[0] * 0.8, Math.max(0.3, handVelocity[1] * 0.5 + 0.4), handVelocity[2] * 0.8];
}

/**
 * „Auf den Tisch hauen“: jede Figur hüpft; feste Abfolge statt Zufall (gleiche Figur, gleicher Sprung),
 * damit alle Geräte dasselbe sehen und Tests stabil sind. `i` ist die laufende Nummer der Figur.
 */
export function bumpVelocity(i: number, strength = 1): { linear: V3; angular: V3 } {
  const a = i * 2.39996;
  const r = 0.25 + ((i * 7) % 5) * 0.06;
  return {
    linear: [Math.cos(a) * r * strength, (1.1 + ((i * 3) % 4) * 0.12) * strength, Math.sin(a) * r * strength],
    angular: [Math.sin(a * 1.7) * 6 * strength, Math.cos(a) * 3 * strength, Math.cos(a * 1.3) * 6 * strength],
  };
}

/** Ruhen alle Kopien? (Geschwindigkeiten in m/s) */
export const atRest = (speeds: number[], limit = 0.03): boolean => speeds.every((s) => s < limit);

/** Eine umgestoßene Figur: Kopie, Lage beim Umstoßen (Welt, mit Größe) und Anfangsschwung. */
export interface Knocked {
  id: string;
  object: Object3D;
  position: V3;
  quaternion: [number, number, number, number];
  scale: V3;
  linear: V3;
  angular: V3;
}

type Listener = () => void;

/** Gemeinsamer Speicher: umgestoßene Figuren, angemeldete Figuren (für „hauen“), Aufräumen. */
export class KnockStore {
  readonly knocked = new Map<string, Knocked>();
  /** Angemeldete Figuren: Id → Umstoßen mit gegebenem Schwung. */
  readonly pieces = new Map<string, (linear: V3, angular: V3) => void>();
  /** Gerade beim Zurückgleiten (Ids). */
  readonly returning = new Set<string>();
  private listeners = new Set<Listener>();
  /** Hochzählen bei jedem Aufräumen-Befehl (die Physik-Welt beginnt dann das Zurückgleiten). */
  tidyRequest = 0;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  add(k: Knocked): void {
    if (this.knocked.has(k.id)) return;
    this.knocked.set(k.id, k);
    this.emit();
  }

  /** Kopie ist zurück: Original wieder zeigen. */
  remove(id: string): void {
    this.returning.delete(id);
    if (this.knocked.delete(id)) this.emit();
  }

  /** Alle sofort zurück (Zug gemacht: die Originale stehen dann woanders). */
  clear(): void {
    if (this.knocked.size === 0) return;
    this.knocked.clear();
    this.returning.clear();
    this.emit();
  }

  /** Sanft zurückgleiten lassen. */
  tidy(): void {
    if (this.knocked.size === 0) return;
    this.tidyRequest += 1;
    this.emit();
  }

  /** Alle angemeldeten Figuren hüpfen lassen. */
  bump(strength = 1): void {
    let i = 0;
    for (const knock of this.pieces.values()) {
      const v = bumpVelocity(i, strength);
      knock(v.linear, v.angular);
      i += 1;
    }
  }
}

export const knockStore = new KnockStore();

/** Hände für das Umstoßen (Welt, VR): Lage und Geschwindigkeit, gesetzt von `HandProbe` in jedem Bild. */
export const hands: { points: { at: V3; velocity: V3 }[] } = { points: [] };
