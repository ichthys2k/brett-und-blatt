import type { HudIcon } from './items';

/*
 * Infokarte `InfoCard` (Vorhaben #1964, G4 #1969), leichter Teil: Daten, Kürzen und Vorlesetext. Ohne React und DOM
 * (Leitplanke 10). Die Karte zeigt zu dem, was man gerade anschaut (Bauwerk, Bewohner, Ort), den Namen, bis zu drei
 * Angaben (z. B. Größe, Kosten) und – wenn etwas nicht geht – die Sperrgründe in Worten. Sie liest keinen Weltzustand:
 * die Welt baut `InfoCardData` aus ihren eigenen Regeln (nie aus Verdecktem) und reicht sie an den Baustein.
 */

export type InfoCardKind = 'object' | 'person' | 'place';

/** Name der Art für Anzeige und Vorleser (eine Karte zeigt nie nur ein Symbol). */
export const INFO_CARD_KIND_LABELS: Readonly<Record<InfoCardKind, string>> = { object: 'Bauwerk', person: 'Bewohner', place: 'Ort' };

export interface InfoCardRow {
  label: string;
  value: string;
}

export interface InfoCardData {
  /** Wechselt, sobald man etwas anderes anschaut; der Vorleser sagt nur dann etwas Neues. */
  id: string;
  kind: InfoCardKind;
  title: string;
  /** Eigene Bezeichnung der Art (z. B. „Haus“); fehlt sie, gilt `INFO_CARD_KIND_LABELS`. */
  subtitle?: string;
  icon?: HudIcon | null;
  rows?: readonly InfoCardRow[];
  /** Warum es hier gerade nicht geht (Sperrgründe, je ein kurzer Satz). */
  blocked?: readonly string[];
  /** Aussage, wenn nichts sperrt („Passt hier“). Wird bei Sperrgründen nicht gezeigt. */
  ok?: string;
}

/** Höchstens so viele Angaben und Sperrgründe zeigt die Karte (sie soll klein bleiben). */
export const INFO_CARD_MAX_ROWS = 3;
export const INFO_CARD_MAX_BLOCKED = 2;

export interface InfoCardLines {
  rows: readonly InfoCardRow[];
  blocked: readonly string[];
  ok: string | null;
}

/** Was die Karte wirklich zeigt: leere Angaben fallen weg, Sperrgründe haben Vorrang vor Angaben und vor „passt“. */
export function infoCardLines(card: InfoCardData, maxRows = INFO_CARD_MAX_ROWS): InfoCardLines {
  const blocked = (card.blocked ?? []).map((s) => s.trim()).filter(Boolean).slice(0, INFO_CARD_MAX_BLOCKED);
  const rows = (card.rows ?? []).filter((r) => r.label.trim() !== '' && r.value.trim() !== '');
  const room = Math.max(0, maxRows - blocked.length);
  return { rows: rows.slice(0, room), blocked, ok: blocked.length === 0 && card.ok?.trim() ? card.ok.trim() : null };
}

/** Satz für den Vorleser: „Bauwerk: Brunnen. Größe: 2×2 Felder. Kosten: 3 Sterne. Geht nicht: Feld ist bereits belegt.“ */
export function infoCardSpeech(card: InfoCardData, maxRows = INFO_CARD_MAX_ROWS): string {
  const lines = infoCardLines(card, maxRows);
  const head = `${card.subtitle?.trim() || INFO_CARD_KIND_LABELS[card.kind]}: ${card.title}`;
  const parts = [head, ...lines.rows.map((r) => `${r.label}: ${r.value}`)];
  if (lines.blocked.length > 0) parts.push(`Geht nicht: ${lines.blocked.join('; ')}`);
  else if (lines.ok) parts.push(lines.ok);
  return parts.join('. ');
}

/** Schlüssel, der sich ändert, wenn die Karte etwas Neues sagt (Ziel gewechselt oder Sperrgründe anders). */
export function infoCardKey(card: InfoCardData | null | undefined): string {
  return card ? `${card.id}|${(card.blocked ?? []).join('/')}` : '';
}

/** Kosten als Wort: „frei“, „1 Stern“, „3 Sterne“. */
export function starCostLabel(cost: number, free = false): string {
  if (free || cost <= 0) return 'frei';
  return cost === 1 ? '1 Stern' : `${cost} Sterne`;
}
