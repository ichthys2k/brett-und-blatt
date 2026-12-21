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
  /** So lange läuft die Aktion (Millisekunden); ohne Angabe `EMOTE_ANIM_MS`. Schleifen wie Tanzen und Sitzen brauchen mehr. */
  ms?: number;
  /** Setzt zusätzlich eine kurze Markierung am Boden in Blickrichtung (L3 #1870). */
  marker?: true;
  /** Gibt es nur mit Passtier (der Hinweis gilt dem eigenen Tier). */
  needsPet?: true;
}

export const EMOTES: readonly EmoteDef[] = [
  { id: 'winken', label: 'Winken', verb: 'winkt', action: 'zeigen' },
  { id: 'jubeln', label: 'Jubeln', verb: 'jubelt', action: 'werfen' },
  { id: 'danke', label: 'Danke', verb: 'sagt Danke', action: 'zeigen' },
  { id: 'hilfe', label: 'Hilfe', verb: 'braucht Hilfe', action: 'zeigen' },
  { id: 'bauen', label: 'Los, bauen', verb: 'will bauen', action: 'werfen' },
  // L3 (#1870): Tanzen, Hinsetzen, Klatschen, Zeigen, Verbeugen, Streicheln; alle Clips gibt es schon im Katalog der Figuren.
  { id: 'tanzen', label: 'Tanzen', verb: 'tanzt', action: 'tanzen_1', ms: 3600 },
  { id: 'sitzen', label: 'Hinsetzen', verb: 'setzt sich hin', action: 'sitzen', ms: 3000 },
  { id: 'klatschen', label: 'Klatschen', verb: 'klatscht', action: 'klatschen' },
  { id: 'zeigen', label: 'Zeigen', verb: 'zeigt etwas', action: 'zeigen', marker: true },
  { id: 'verbeugen', label: 'Verbeugen', verb: 'verbeugt sich', action: 'verbeugen' },
  { id: 'streicheln', label: 'Streicheln', verb: 'streichelt das Passtier', action: 'streicheln', needsPet: true },
];

/**
 * Stille Emotes: nicht im Rad wählbar, nur von der Welt selbst gesendet (Angeln, #1944). Gleiche Prüfung wie alle Emotes,
 * damit andere die Person beim Auswerfen sehen und lesen („Anna angelt“). Kein Freitext.
 */
export const STILLE_EMOTES: readonly EmoteDef[] = [{ id: 'angeln', label: 'Angeln', verb: 'angelt', action: 'werfen', ms: 900 }];

/** Die Emotes der ersten Auswahl (L1) und die neuen aus L3, getrennt für zwei Räder zu je höchstens acht Einträgen. */
export const EMOTES_BASIC: readonly EmoteDef[] = EMOTES.slice(0, 5);
export const EMOTES_MORE: readonly EmoteDef[] = EMOTES.slice(5);

/** Welche Emotes stehen zur Wahl? Das Streicheln nur mit Passtier. */
export function emotesAvailable(hasPet: boolean): readonly EmoteDef[] {
  return EMOTES.filter((e) => !e.needsPet || hasPet);
}

/** Dauer der Aktion eines Emotes (Millisekunden). */
export function emoteDuration(e: EmoteDef): number {
  return e.ms ?? EMOTE_ANIM_MS;
}

export const EMOTE_IDS: readonly string[] = [...EMOTES, ...STILLE_EMOTES].map((e) => e.id);

/** Mindestabstand zwischen zwei eigenen Emotes (Millisekunden). */
export const EMOTE_COOLDOWN_MS = 1500;
/** So lange bleibt ein Emote in der Anzeige (Millisekunden). */
export const EMOTE_SHOW_MS = 3500;

export function isEmoteId(v: unknown): v is string {
  return typeof v === 'string' && EMOTE_IDS.includes(v);
}

export function emoteById(id: string): EmoteDef | null {
  return EMOTES.find((e) => e.id === id) ?? STILLE_EMOTES.find((e) => e.id === id) ?? null;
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
    this.active.set(memberId, { action: e.action, until: nowMs + emoteDuration(e) });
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
