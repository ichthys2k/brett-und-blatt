/*
 * Tastenraster der Strategie-Oberfläche (Vorhaben #2126, S1 #2127; Plan docs/spiele/strategie-ui.md): Die neun Plätze der
 * Befehlskarte liegen auf festen Tastenpositionen (`KeyboardEvent.code`), nicht auf Buchstaben. So sitzt der häufigste
 * Befehl in jedem Genre oben links, auch auf QWERTZ, AZERTY oder Dvorak. Rein, ohne DOM.
 */

/** Positionen Q W E / A S D / (Y|Z) X C als `KeyboardEvent.code` (US-Lage), Reihenfolge zeilenweise. */
export const HOTGRID_CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'] as const;
export const HOTGRID_SIZE = HOTGRID_CODES.length;

/** Beschriftung, wenn das Layout unbekannt ist (QWERTZ, die Tastatur der Zielgruppe). */
export const HOTGRID_DEFAULT_LABELS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Y', 'X', 'C'] as const;

/** Platz (0–8) für einen Tastencode, sonst `null`. */
export function hotgridSlot(code: string): number | null {
  const i = (HOTGRID_CODES as readonly string[]).indexOf(code);
  return i < 0 ? null : i;
}

/** Karte Code → Zeichen, wie `navigator.keyboard.getLayoutMap()` sie liefert (kleinbuchstabig). */
export type KeyLayoutMap = { get(code: string): string | undefined };

/** Beschriftung der neun Plätze nach dem echten Layout; fehlt es, gilt `HOTGRID_DEFAULT_LABELS`. */
export function hotgridLabels(layout?: KeyLayoutMap | null): string[] {
  return HOTGRID_CODES.map((code, i) => {
    const ch = layout?.get(code);
    return ch && ch.length === 1 ? ch.toUpperCase() : HOTGRID_DEFAULT_LABELS[i]!;
  });
}

export interface HotgridKeyEvent {
  code: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
}

/**
 * Platz einer Taste oder `null`. Mit Strg, Meta oder Alt gehört die Taste dem Browser bzw. dem Betriebssystem
 * (Strg+Z, Strg+D …); eine gehaltene Taste wiederholt den Befehl nicht.
 */
export function hotgridPress(e: HotgridKeyEvent): number | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  return hotgridSlot(e.code);
}

/** Doppelbelegungen: Plätze, die mehr als einem Befehl zugeordnet sind (Platz → Anzahl ≥ 2). Für Vertragsprüfungen. */
export function hotgridClashes(slots: readonly (number | null | undefined)[]): number[] {
  const seen = new Map<number, number>();
  for (const s of slots) if (typeof s === 'number') seen.set(s, (seen.get(s) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([s]) => s);
}
