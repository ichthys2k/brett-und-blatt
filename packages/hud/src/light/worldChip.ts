/*
 * Ortsanzeige `WorldChip` (Vorhaben #1964, G2 #1967), leichter Teil: Arten der Tageszeit und des Wetters und der Vorlesetext.
 * Ohne React und DOM (Leitplanke 10). Der Baustein liegt in `../WorldChip.tsx`; er zeigt Ort, Tageszeit und Wetter immer
 * als Symbol und als Wort (nie nur Symbol oder Farbe).
 */

export const WORLD_CHIP_DAYPARTS = ['morning', 'day', 'evening', 'night'] as const;
export type WorldChipDaypartId = (typeof WORLD_CHIP_DAYPARTS)[number];
export const WORLD_CHIP_WEATHERS = ['clear', 'cloudy', 'rain', 'snow'] as const;
export type WorldChipWeatherId = (typeof WORLD_CHIP_WEATHERS)[number];

export interface WorldChipDaypart {
  id: WorldChipDaypartId;
  /** Wort für Anzeige und Vorleser („Morgen“, „Tag“, „Abend“, „Nacht“). */
  label: string;
}

export interface WorldChipWeather {
  id: WorldChipWeatherId;
  label: string;
}

/** Tageszeit aus der Phase 0..1 eines Tages (0 = Mitternacht): gleiche Grenzen wie die Tageszeit-Uhr der Welten. */
export function daypartOfPhase(phase: number): WorldChipDaypartId {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.2 || p >= 0.8) return 'night';
  if (p < 0.35) return 'morning';
  if (p < 0.65) return 'day';
  return 'evening';
}

/** Satz für den Vorleser: „Ort: Brunnen. Tag, klar. Dorf 1 · 12/32.“ */
export function worldChipSpeech(chip: { place: string; daypart?: WorldChipDaypart | null; weather?: WorldChipWeather | null; note?: string | null }): string {
  const mood = [chip.daypart?.label, chip.weather?.label].filter(Boolean).join(', ');
  return [`Ort: ${chip.place}`, mood, chip.note ?? ''].filter((s) => s.trim() !== '').join('. ');
}
