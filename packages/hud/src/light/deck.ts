/*
 * Fußleiste der Strategie-Oberfläche (Vorhaben #2126, S1 #2127): Beschreibung der Modi (Befehlen, Fabrik, Werkstatt) mit
 * je einem 3 × 3-Raster aus Symbolknöpfen. Nur Daten und Prüfungen; gezeichnet wird in `CommandDeck`.
 */
import { HOTGRID_SIZE } from './hotgrid';
import type { HudIcon } from './items';

export interface DeckCommand {
  /** Kennung des Befehls (stabil, auch für Proben). */
  id: string;
  /** Name für Vorleser und Tipp, nie als sichtbare Beschriftung. */
  label: string;
  icon: HudIcon;
  /** Kurzer Zusatz („Dann Ziel anklicken“). */
  hint?: string;
  /** Kosten für den Tipp, z. B. `{ holz: 6 }` nach Anzeigenamen. */
  cost?: Readonly<Record<string, number>>;
  /** Preis als kleine Zahlen am Knopf (am Finger gibt es keinen Tipp): je Vorrat ein Farbpunkt, `short` = reicht nicht. */
  price?: readonly { value: number; color: string; short?: boolean }[];
  disabled?: boolean;
  /** Pflicht bei `disabled`: sagt in Worten, warum („Es fehlen 2 Holz“). */
  reason?: string;
  pressed?: boolean;
}

export interface DeckMode {
  id: string;
  label: string;
  icon: HudIcon;
  /** Genau die Plätze des Rasters, höchstens neun; `null` lässt einen Platz leer. */
  grid: readonly (DeckCommand | null)[];
}

export interface DeckSpec {
  modes: readonly DeckMode[];
}

/** Tipp-Text für Vorleser (aria-label): Name, Zusatz, Kosten, Grund. */
export function deckSpeech(c: DeckCommand): string {
  const cost = c.cost ? Object.entries(c.cost).map(([k, n]) => `${n} ${k}`).join(', ') : '';
  return [c.label, c.hint, cost ? `Kosten ${cost}` : '', c.disabled ? c.reason : ''].filter(Boolean).join('. ');
}

/** Prüft eine Fußleisten-Beschreibung; leere Liste = in Ordnung. */
export function deckProblems(spec: DeckSpec, violenceWords: readonly string[] = []): string[] {
  const out: string[] = [];
  if (!spec.modes.length) out.push('Keine Modi.');
  const ids = new Set<string>();
  for (const m of spec.modes) {
    if (ids.has(m.id)) out.push(`Modus ${m.id} doppelt.`);
    ids.add(m.id);
    if (m.grid.length > HOTGRID_SIZE) out.push(`Modus ${m.id}: ${m.grid.length} Plätze, höchstens ${HOTGRID_SIZE}.`);
    const cmdIds = new Set<string>();
    m.grid.forEach((c, i) => {
      if (!c) return;
      const where = `Modus ${m.id}, Platz ${i + 1}`;
      if (!c.label.trim()) out.push(`${where}: Name fehlt.`);
      if (cmdIds.has(c.id)) out.push(`${where}: Befehl ${c.id} doppelt.`);
      cmdIds.add(c.id);
      if (c.disabled && !c.reason?.trim()) out.push(`${where}: gesperrt ohne Grund.`);
      const text = `${c.label} ${c.hint ?? ''} ${c.reason ?? ''}`.toLowerCase();
      for (const w of violenceWords) if (text.includes(w.toLowerCase())) out.push(`${where}: Wort „${w}“ ist nicht erlaubt.`);
    });
  }
  return out;
}
