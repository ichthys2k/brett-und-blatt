// Stillarbeits-Tiere (#1771): reine Logik, ohne Browser. Der Pegel wird nur aus Messwerten gerechnet, die der Browser im Arbeitsspeicher
// liest (nie aufgenommen, gespeichert oder gesendet). Nichts geht verloren: Bei Lärm ziehen Wolken auf und das Warten auf das nächste Tier
// ruht, der Fortschritt bleibt. Keine Strafe, keine Wertung einzelner Kinder.

/** Lautstärkeskala der Anzeige: 0 (still) bis 100 (sehr laut). */
export const LEVEL_MIN = 0;
export const LEVEL_MAX = 100;

/** Wie viele Tiere höchstens auf der Wiese stehen (hält die Anzeige klein). */
export const MAX_ANIMALS = 48;

export interface CalmSettings {
  /** Lautstärkeziel auf der Skala 0 bis 100: Alles darüber gilt als laut. */
  target: number;
  /** Sekunden Ruhe bis zum nächsten Tier. */
  secondsPerAnimal: number;
  /** Wie lange es laut sein darf, bevor Wolken aufziehen (Toleranz für kurze Spitzen), in Sekunden. */
  spikeSeconds: number;
}

export const DEFAULT_CALM_SETTINGS: CalmSettings = { target: 40, secondsPerAnimal: 60, spikeSeconds: 3 };
export const TARGET_RANGE = { min: 10, max: 90, step: 5 } as const;
export const SECONDS_RANGE = { min: 10, max: 300, step: 10 } as const;
export const SPIKE_RANGE = { min: 1, max: 10, step: 1 } as const;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Haltbare Einstellungen aus unbekannten Daten (Speicher): ungültige Werte fallen auf den Standard, alles liegt im Bereich. */
export function sanitizeSettings(raw: unknown): CalmSettings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pick = (key: keyof CalmSettings, range: { min: number; max: number }): number => {
    const v = o[key];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), range.min, range.max) : DEFAULT_CALM_SETTINGS[key];
  };
  return {
    target: pick('target', TARGET_RANGE),
    secondsPerAnimal: pick('secondsPerAnimal', SECONDS_RANGE),
    spikeSeconds: pick('spikeSeconds', SPIKE_RANGE),
  };
}

/** Effektivwert (RMS) von Messwerten im Bereich −1 bis 1. Leere Liste: 0. */
export function rmsOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

/** RMS (0 bis 1) auf die Skala 0 bis 100: −60 dB Vollaussteuerung ist still, −10 dB ist 100. */
export function levelFromRms(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return LEVEL_MIN;
  const db = 20 * Math.log10(rms);
  return clamp(((db + 60) / 50) * LEVEL_MAX, LEVEL_MIN, LEVEL_MAX);
}

/** Glättet den Pegel mit einem gleitenden Mittel (Zeitkonstante `tauMs`), damit einzelne Ausschläge nicht flackern. */
export function smoothLevel(previous: number, measured: number, dtMs: number, tauMs = 600): number {
  if (!(dtMs > 0)) return previous;
  const a = 1 - Math.exp(-dtMs / Math.max(1, tauMs));
  return previous + (measured - previous) * a;
}

export interface CalmState {
  /** Geglätteter Pegel 0 bis 100 (nur zur Anzeige und zum Vergleich mit dem Ziel). */
  level: number;
  /** Ruhezeit seit dem letzten Tier in Millisekunden. */
  calmMs: number;
  /** Zusammenhängende Lautzeit in Millisekunden (wird bei Ruhe wieder abgebaut). */
  loudMs: number;
  /** Zusammenhängende Ruhezeit, seit der Pegel unter dem Ziel liegt (zum Aufklaren). */
  quietMs: number;
  /** Wolken am Himmel? Solange ja, ruht das Warten auf das nächste Tier. */
  cloudy: boolean;
  /** Lärm unter den Wolken in Millisekunden (setzt sich beim Aufklaren zurück): nach jeder Welle fängt er neu an. */
  scareMs: number;
  /** Wie viele Fluchtwellen schon gelaufen sind (0 bis 3); beim Aufklaren wieder 0. */
  wave: number;
}

export const INITIAL_CALM: CalmState = { level: 0, calmMs: 0, loudMs: 0, quietMs: 0, cloudy: false, scareMs: 0, wave: 0 };

/** Wie viele Fluchtwellen es gibt: In drei Wellen verlassen alle Tiere die Wiese, wenn es zu lange laut bleibt. */
export const SCARE_WAVES = 3;
/** So lange muss es unter den Wolken weiter laut sein, bis die nächste Welle Tiere flieht. */
export const SCARE_WAVE_MS = 12_000;

/** So lange muss es nach dem Lärm ruhig sein, bis die Wolken weiterziehen. */
export const CLEAR_MS = 1500;

export interface CalmInput {
  dtMs: number;
  /** Gemessener Pegel 0 bis 100 (Mikrofon); `null` im Handmodus. */
  measured: number | null;
  /** Handmodus: ist es gerade laut? Nur ohne `measured` gelesen. */
  loudByHand?: boolean;
}

export interface CalmStep {
  state: CalmState;
  /** Wie viele Tiere in diesem Schritt dazugekommen sind (0 oder 1, bei sehr großem Schritt mehr). */
  arrived: number;
  /** Wie viele Tiere in diesem Schritt scheu geworden und gegangen sind (Fluchtwelle bei anhaltendem Lärm). */
  fled: number;
}

/**
 * Ein Schritt der Stillarbeit. Solange der geglättete Pegel unter dem Ziel bleibt (oder nur kurz darüber, höchstens `spikeSeconds`),
 * läuft die Ruhezeit; ist sie voll, kommt ein Tier. Dauert der Lärm länger, ziehen Wolken auf: Die Ruhezeit hält an, nichts geht verloren.
 * Nach `CLEAR_MS` Ruhe klart es auf. `full` (Wiese voll) hält nur das Zählen an.
 */
export function stepCalm(state: CalmState, input: CalmInput, settings: CalmSettings, full = false, animals = 0): CalmStep {
  const dt = clamp(input.dtMs, 0, 5000);
  const level = input.measured === null ? smoothLevel(state.level, input.loudByHand ? LEVEL_MAX : LEVEL_MIN, dt, 300) : smoothLevel(state.level, clamp(input.measured, LEVEL_MIN, LEVEL_MAX), dt);
  const loud = input.measured === null ? input.loudByHand === true : level > settings.target;
  let { calmMs, loudMs, quietMs, cloudy, scareMs, wave } = state;
  let fled = 0;
  if (loud) {
    loudMs += dt;
    quietMs = 0;
    if (loudMs >= settings.spikeSeconds * 1000) cloudy = true;
    // Bleibt es unter den Wolken laut, werden die Tiere scheu und gehen in Wellen (jede holt den Rest ein Stück näher an null).
    if (cloudy) scareMs += dt;
    if (cloudy && wave < SCARE_WAVES && scareMs >= SCARE_WAVE_MS) {
      scareMs -= SCARE_WAVE_MS;
      fled = Math.min(animals, Math.ceil(animals / (SCARE_WAVES - wave)));
      wave++;
      calmMs = 0;
    }
  } else {
    quietMs += dt;
    loudMs = Math.max(0, loudMs - dt * 2);
    if (cloudy && quietMs >= CLEAR_MS) {
      cloudy = false;
      loudMs = 0;
      scareMs = 0;
      wave = 0;
    }
  }
  let arrived = 0;
  // Eine kurze Spitze (Wolken noch nicht aufgezogen) lässt die Ruhezeit weiterlaufen; Wolken halten sie nur an.
  if (!cloudy && !full) calmMs += dt;
  const need = settings.secondsPerAnimal * 1000;
  while (!full && calmMs >= need && arrived < MAX_ANIMALS) {
    calmMs -= need;
    arrived++;
  }
  if (full) calmMs = Math.min(calmMs, need);
  return { state: { level, calmMs, loudMs, quietMs, cloudy, scareMs, wave }, arrived, fled };
}

/** Anteil (0 bis 1) der Ruhezeit bis zum nächsten Tier, für die Anzeige. */
export function calmProgress(state: CalmState, settings: CalmSettings): number {
  return clamp(state.calmMs / (settings.secondsPerAnimal * 1000), 0, 1);
}

/** Die Tierarten der Wiese; die Zeichnungen liegen in der Oberfläche. */
export const ANIMAL_KINDS = ['hase', 'igel', 'vogel', 'eule', 'schaf', 'fuchs'] as const;
export type AnimalKind = (typeof ANIMAL_KINDS)[number];

/** Die Art des n-ten Tiers (ab 0): feste Reihenfolge ohne Zufall. */
export function animalKind(index: number): AnimalKind {
  return ANIMAL_KINDS[((Math.floor(index) % ANIMAL_KINDS.length) + ANIMAL_KINDS.length) % ANIMAL_KINDS.length]!;
}

/** Platz des n-ten Tiers auf der Wiese in Prozent (feste Streuung ohne Zufall); Tiere weiter hinten (kleineres y) sind kleiner. */
export function animalSpot(index: number): { x: number; y: number; scale: number } {
  const i = Math.max(0, Math.floor(index));
  // Goldener Schnitt verteilt gleichmäßig; die Reihen wechseln, damit die Wiese gefüllt statt gestapelt wirkt.
  const x = 6 + ((i * 0.618033988749895) % 1) * 88;
  const row = i % 4;
  const y = 58 + row * 10 + ((i * 7) % 5);
  return { x: Math.round(x * 10) / 10, y, scale: 0.7 + (row / 3) * 0.4 };
}

/** Kennung der Wiese in Ereignissen und Quests (`animalCame`): gezählt werden nur ganze Tiere, nie Zeit, Lärm oder Kinder. */
export const STILL_MEADOW = 'wiese';
