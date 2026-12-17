/*
 * Feste Emotes für Klötzchenland (#1689): nur eine geschlossene Auswahl, nie Freitext.
 * Reine Logik ohne three, React und DOM; die Netzprüfung steht in `net.ts`.
 */

export interface EmoteDef {
  id: string;
  /** Beschriftung auf dem Knopf und im Hinweis. */
  label: string;
  /** Satz für die anderen: „<Name> <verb>“. */
  verb: string;
  /** Animationsaktion der Figur (siehe `resolveWorldActionClip`). */
  action: string;
}

export const EMOTES: readonly EmoteDef[] = [
  { id: 'winken', label: 'Winken', verb: 'winkt', action: 'zeigen' },
  { id: 'jubeln', label: 'Jubeln', verb: 'jubelt', action: 'werfen' },
  { id: 'danke', label: 'Danke', verb: 'sagt Danke', action: 'zeigen' },
  { id: 'hilfe', label: 'Hilfe', verb: 'braucht Hilfe', action: 'zeigen' },
  { id: 'bauen', label: 'Los, bauen', verb: 'will bauen', action: 'werfen' },
];

export const EMOTE_IDS: readonly string[] = EMOTES.map((e) => e.id);

/** Mindestabstand zwischen zwei eigenen Emotes (Millisekunden). */
export const EMOTE_COOLDOWN_MS = 1500;
/** So lange bleibt ein Emote in der Anzeige (Millisekunden). */
export const EMOTE_SHOW_MS = 3500;

export function isEmoteId(v: unknown): v is string {
  return typeof v === 'string' && EMOTE_IDS.includes(v);
}

export function emoteById(id: string): EmoteDef | null {
  return EMOTES.find((e) => e.id === id) ?? null;
}

/** Darf jetzt ein Emote gesendet werden? `last` = Zeitpunkt des letzten eigenen Emotes. */
export function emoteReady(last: number | null, now: number): boolean {
  return last === null || now - last >= EMOTE_COOLDOWN_MS;
}

/** Hinweistext für die anderen („Anna winkt“). Der Name kommt aus dem Raum, nicht aus dem Ereignis. */
export function emoteText(name: string, id: string): string | null {
  const e = emoteById(id);
  return e ? `${name} ${e.verb}` : null;
}

/** So lange spielt die Figur die Emote-Animation (Millisekunden). */
export const EMOTE_ANIM_MS = 1200;

/** Merkt, welche fremde Figur gerade ein Emote zeigt (#1714); nur Kennungen, nie Freitext. */
export class RemoteEmotes {
  private readonly active = new Map<string, { action: string; until: number }>();

  /** Ein fremdes Emote beginnt; unbekannte Kennungen werden ignoriert. */
  start(memberId: string, emoteId: string, nowMs: number): boolean {
    const e = emoteById(emoteId);
    if (!e) return false;
    this.active.set(memberId, { action: e.action, until: nowMs + EMOTE_ANIM_MS });
    return true;
  }

  /** Animationsaktion der Figur, solange das Emote läuft, sonst `null` (dann zählt die Pose). */
  actionFor(memberId: string, nowMs: number): string | null {
    const a = this.active.get(memberId);
    if (!a) return null;
    if (nowMs >= a.until) {
      this.active.delete(memberId);
      return null;
    }
    return a.action;
  }

  forget(memberId: string): void {
    this.active.delete(memberId);
  }
}
