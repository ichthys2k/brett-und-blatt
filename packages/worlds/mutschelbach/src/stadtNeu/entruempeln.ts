/*
 * Aufräumen im Stadtkern (`stadt=neu`, #2577). Rein, ohne three und DOM.
 */
import type { WeltTeil } from '../spec';

/** Steht dieses Teil der alten Stadt in der neuen nicht mehr? */
export function entfaellt(t: Pick<WeltTeil, 'from'>): boolean {
  // Säule, Münze und Fahnen im Brunnen verdeckten beim Beitritt die eigene Figur; die Schale bleibt Treffpunkt.
  return t.from === 'maximilianbrunnen';
}
