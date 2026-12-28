/**
 * Was man absteckt. Gespeichert wird nur das: Punkte, Gleishöhen, Bogenhalbmesser und die Bauweise je Abschnitt. Alles andere
 * (Verlauf, Erdmengen, Kosten) rechnet `surveyTrack` daraus. Nichts davon legt sich von selbst: Wer keinen Halbmesser, keinen Damm
 * oder keine Brücke wählt, bekommt eine Meldung und keine stillschweigende Lösung.
 */
import { HEIGHT_MAX, HEIGHT_MIN, type Cm } from '@brett-und-blatt/gelaende';

/** Wegarten vom Trampelpfad bis zur Eisenbahn; `trail` ist der Erdweg, `path` der Schotterweg, `road` die Pflasterstraße. */
export type TrackKind = 'trail' | 'path' | 'road' | 'wood' | 'rail';
export const TRACK_KINDS: readonly TrackKind[] = ['trail', 'path', 'road', 'wood', 'rail'];

/**
 * `earth`: Damm und Einschnitt mit Böschung. `wall`: Stützmauern statt Böschung. `bridge`: die Erde bleibt, wie sie ist.
 * `ground`: kein Bau, der Weg folgt dem Gelände (nur Trampelpfad).
 */
export type LegBuild = 'earth' | 'wall' | 'bridge' | 'ground';

export interface TrackPoint {
  /** Lage in ganzen Zentimetern (x nach Osten, z nach Süden). Bei einem Bogen der Knick der Geraden, nicht ein Punkt am Gleis. */
  x: number;
  z: number;
  /** Höhe des Gleises; gilt in der Bogenmitte, sonst am Punkt. Dazwischen steigt es gleichmäßig (außer bei `ground`). */
  y: Cm;
  /** Bogenhalbmesser in Zentimetern. Am ersten und letzten Punkt ohne Wirkung. */
  radius?: number;
  /** Bauweise des Abschnitts von hier zum nächsten Punkt; ohne Angabe `earth`. */
  build?: LegBuild;
  /** Zahnstange auf diesem Abschnitt (nur Eisenbahn). */
  rack?: boolean;
}

export interface Track {
  format: number;
  kind: TrackKind;
  points: readonly TrackPoint[];
}

export const TRACK_FORMAT = 1;
export const MAX_POINTS = 64;
/** Größte Luftlinie je Abschnitt und aller Abschnitte zusammen, damit die Rechnung begrenzt bleibt. */
export const MAX_TRACK_CM = 600_000;
/** Die Welt ist rund 6 × 6 km; weiter draußen liegt kein Punkt. */
export const MAX_COORD_CM = 2_000_000;

const isInt = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Prüft eine Strecke aus fremden Daten (Speicher, Netz) auf ihre Form. Ob man sie bauen kann, sagt erst `surveyTrack`. */
export function validTrack(v: unknown): v is Track {
  if (typeof v !== 'object' || v === null) return false;
  const t = v as Record<string, unknown>;
  if (t.format !== TRACK_FORMAT || !TRACK_KINDS.includes(t.kind as TrackKind)) return false;
  if (!Array.isArray(t.points) || t.points.length > MAX_POINTS) return false;
  // `Array.from` macht aus Löchern `undefined`; `every` allein überspränge sie.
  return Array.from(t.points as unknown[]).every((p) => {
    if (typeof p !== 'object' || p === null) return false;
    const q = p as Record<string, unknown>;
    return isInt(q.x, -MAX_COORD_CM, MAX_COORD_CM) && isInt(q.z, -MAX_COORD_CM, MAX_COORD_CM) && isInt(q.y, HEIGHT_MIN, HEIGHT_MAX)
      && (q.radius === undefined || isInt(q.radius, 1, MAX_TRACK_CM))
      && (q.build === undefined || q.build === 'earth' || q.build === 'wall' || q.build === 'bridge' || q.build === 'ground')
      && (q.rack === undefined || typeof q.rack === 'boolean');
  });
}
