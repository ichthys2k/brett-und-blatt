/*
 * Questanzeige `QuestChip` (Vorhaben #1964, G5 #1970), leichter Teil: Daten, Fortschritt und Vorlesetext. Ohne React und DOM
 * (Leitplanke 10) und ohne Abhängigkeit zu `packages/quests`: Die Web-App wählt die aktive Quest einer Welt aus dem Quest-Stand
 * des Passes und reicht sie als `QuestChipData` herein (die Welt kennt kein Quest-Paket, wie bei `onGameEvent`). Der Chip zeigt
 * den Titel, das nächste offene Ziel mit „n von m“ und einen Balken. Nichts verfällt, nichts zählt herunter, kein Druck.
 */

export interface QuestChipGoal {
  id: string;
  /** Satz des Ziels („Baue 20 Blöcke im Klötzchenland ab“). */
  text: string;
  /** Bisher erreicht (höchstens `target`). */
  n: number;
  target: number;
}

export interface QuestChipData {
  /** Wechselt mit der Quest; der Vorleser sagt nur dann etwas Neues. */
  id: string;
  title: string;
  /** Auftraggeber („Baumeister Biber“), wenn es einen gibt. */
  giver?: string;
  /** Kennzeichnung einer verbindlichen Aufgabe („von der Lehrkraft“). */
  binding?: string;
  goals: readonly QuestChipGoal[];
  /** Die Quest ist geschafft; der Chip sagt es freundlich und bleibt klein. */
  done?: boolean;
  /** Wie viele weitere offene Aufgaben es in dieser Welt noch gibt (nur als Zahl, nie als Druck). */
  more?: number;
}

/** Erreichtes und Soll aller Ziele zusammen. */
export function questChipTotals(d: Pick<QuestChipData, 'goals'>): { n: number; target: number } {
  let n = 0;
  let target = 0;
  for (const g of d.goals) {
    if (!(g.target > 0)) continue;
    target += g.target;
    n += Math.max(0, Math.min(g.n, g.target));
  }
  return { n, target };
}

/** Anteil 0..1 für den Balken; eine geschaffte Quest ist voll. */
export function questChipFraction(d: Pick<QuestChipData, 'goals' | 'done'>): number {
  if (d.done) return 1;
  const { n, target } = questChipTotals(d);
  return target > 0 ? n / target : 0;
}

/** Das Ziel, an dem das Kind gerade ist: das erste noch nicht erreichte; sonst das letzte. */
export function questChipCurrentGoal(d: Pick<QuestChipData, 'goals'>): QuestChipGoal | null {
  return d.goals.find((g) => g.n < g.target) ?? d.goals[d.goals.length - 1] ?? null;
}

/** Zeile unter dem Titel: „Baue 20 Blöcke ab: 7 von 20“; geschafft: „Geschafft“. */
export function questChipLine(d: QuestChipData): string {
  if (d.done) return 'Geschafft';
  const g = questChipCurrentGoal(d);
  if (!g) return '';
  return g.target > 1 ? `${g.text}: ${Math.min(g.n, g.target)} von ${g.target}` : g.text;
}

/** Kurze Zahl für die schmale Anzeige: „7/20“; bei Quests mit nur einem Schritt leer. */
export function questChipCount(d: QuestChipData): string {
  if (d.done) return '';
  const g = questChipCurrentGoal(d);
  return g && g.target > 1 ? `${Math.min(g.n, g.target)}/${g.target}` : '';
}

/** Satz für den Vorleser: „Aufgabe: Ein Häuflein Klötzchen von Baumeister Biber. Baue 20 Blöcke ab: 7 von 20.“ */
export function questChipSpeech(d: QuestChipData): string {
  const parts = [`Aufgabe: ${d.title}${d.giver ? ` von ${d.giver}` : ''}`];
  if (d.binding) parts.push(d.binding);
  const line = questChipLine(d);
  if (line) parts.push(line);
  if (d.more && d.more > 0) parts.push(d.more === 1 ? 'Noch eine weitere Aufgabe hier' : `Noch ${d.more} weitere Aufgaben hier`);
  return `${parts.join('. ')}.`;
}

/** Schlüssel, der sich ändert, wenn der Chip etwas Neues sagt (andere Quest, anderer Schritt, geschafft). */
export function questChipKey(d: QuestChipData | null | undefined): string {
  if (!d) return '';
  const g = questChipCurrentGoal(d);
  return `${d.id}|${d.done ? 'done' : (g?.id ?? '')}`;
}
