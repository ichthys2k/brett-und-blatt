/*
 * Layout-Einstellung je Gerät (H2 #1805, Entscheidung 3): feste Aufstellungen mit Größe klein, mittel, groß und einem
 * Linkshänder-Schalter, der die Daumenzonen spiegelt. Freies Verschieben kommt später. Gespeichert wird lokal auf dem
 * Gerät (`HUD_PREFS_KEY`), nicht im Spielerpass: Handy und Tablet desselben Kindes dürfen verschieden eingestellt sein.
 */

export type HudSize = 'klein' | 'mittel' | 'gross';

export interface HudPrefs {
  size: HudSize;
  /** Spiegelt die Aufstellung: Bewegen-Stick rechts, Daumenknöpfe links. */
  leftHanded: boolean;
}

/** Schlüssel im Browser-Speicher (je Gerät, kein Pass-Block). */
export const HUD_PREFS_KEY = 'brett-und-blatt:hud-layout';

export const DEFAULT_HUD_PREFS: HudPrefs = { size: 'mittel', leftHanded: false };

/** Größen mit Faktor auf die Touch-Steuerung: Sticks und Daumenknöpfe (Ziele bleiben trotzdem mindestens 44 px). */
export const HUD_SIZES: readonly { id: HudSize; label: string; factor: number }[] = [
  { id: 'klein', label: 'Klein', factor: 0.85 },
  { id: 'mittel', label: 'Mittel', factor: 1 },
  { id: 'gross', label: 'Groß', factor: 1.2 },
];

export function hudSizeFactor(size: HudSize | undefined): number {
  return HUD_SIZES.find((s) => s.id === size)?.factor ?? 1;
}

/** Liest eine gespeicherte Einstellung; Unbekanntes fällt auf die Grundeinstellung zurück. */
export function parseHudPrefs(raw: unknown): HudPrefs {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return DEFAULT_HUD_PREFS;
    }
  }
  if (!value || typeof value !== 'object') return DEFAULT_HUD_PREFS;
  const v = value as { size?: unknown; leftHanded?: unknown };
  const size = HUD_SIZES.some((s) => s.id === v.size) ? (v.size as HudSize) : DEFAULT_HUD_PREFS.size;
  return { size, leftHanded: v.leftHanded === true };
}

/** Alle Kombinationen, die die Layout-Prüfung durchläuft (Punkt 8 von `hudContractChecks`). */
export const HUD_PREF_VARIANTS: readonly HudPrefs[] = HUD_SIZES.flatMap((s) => [
  { size: s.id, leftHanded: false },
  { size: s.id, leftHanded: true },
]);
