/*
 * Schnellsätze, Blasen und Ruhemodus in Klötzchenland (Vorhaben #1865, L1 #1868).
 * Reine Logik ohne three, React und DOM. Im Netz geht nur die Satz-Nummer (`packages/online/src/phrases.ts`); angezeigt
 * wird ausschließlich Text aus diesem Katalog, nie eine fremde Zeichenkette (Jugendschutz, `docs/jugendschutz.md`).
 */
import { LOBBY_PHRASES, LOBBY_PHRASE_GROUPS, PHRASE_MIN_INTERVAL_MS, phraseText, type PhraseGroup } from '@brett-und-blatt/online';

/** So lange bleibt eine Blase sichtbar (Millisekunden). */
export const BUBBLE_SHOW_MS = 3500;
/** Höchstens so viele Blasen gleichzeitig. */
export const BUBBLE_MAX = 6;
/** Abstand zweier eigener Sätze (wie am Server). */
export const PHRASE_COOLDOWN_MS = PHRASE_MIN_INTERVAL_MS;
/** Schlüssel des Ruhemodus im Browser (lokal, je Gerät). */
export const CALM_MODE_KEY = 'brett-und-blatt:ruhemodus';

/** Darf jetzt ein Satz gesendet werden? `last` = Zeitpunkt des letzten eigenen Satzes. */
export function phraseReady(last: number | null, now: number): boolean {
  return last === null || now - last >= PHRASE_COOLDOWN_MS;
}

/** Sätze einer Gruppe samt Nummer, für das Auswahlrad (höchstens acht je Gruppe, sonst passt es nicht ins Rad). */
export function phrasesOfGroup(group: PhraseGroup): { id: number; text: string }[] {
  const out: { id: number; text: string }[] = [];
  LOBBY_PHRASES.forEach((p, id) => {
    if (p.group === group) out.push({ id, text: p.text });
  });
  return out.slice(0, 8);
}

export const PHRASE_GROUPS = LOBBY_PHRASE_GROUPS;

export interface Bubble {
  memberId: string;
  phrase: number;
  at: number;
}

export interface VisibleBubble {
  memberId: string;
  /** Immer ein Satz aus dem Katalog. */
  text: string;
  /** Verstrichene Zeit (ms), für sanftes Ausblenden. */
  age: number;
}

export interface VisibleOptions {
  /** Lage (x, z) einer Person oder `null`, wenn unbekannt (dann keine Blase). */
  pos: (memberId: string) => readonly [number, number] | null;
  /** Lage der betrachtenden Person; die nächsten kommen zuerst. */
  from: readonly [number, number];
  /** Für mich ausgeblendete Personen. */
  hidden: ReadonlySet<string>;
  /** Ruhemodus: fremde Blasen entfallen, eigene bleiben. */
  calm: boolean;
  /** Eigene Kennung. */
  own: string | null;
  max?: number;
}

/** Merkt die laufenden Blasen; je Person gilt nur die jüngste. */
export class PhraseBubbles {
  private list: Bubble[] = [];

  /** `textOf`: Katalog, aus dem die Nummern stammen (Standard: Schnellsätze der Lobby). */
  constructor(private textOf: (id: number) => string | null = phraseText) {}

  /** Ein Satz beginnt; falsche Nummern werden ignoriert. */
  add(memberId: string, phrase: unknown, now: number): boolean {
    if (typeof phrase !== 'number' || this.textOf(phrase) === null || memberId.length === 0) return false;
    this.list = this.list.filter((b) => b.memberId !== memberId);
    this.list.push({ memberId, phrase, at: now });
    return true;
  }

  forget(memberId: string): void {
    this.list = this.list.filter((b) => b.memberId !== memberId);
  }

  prune(now: number): void {
    this.list = this.list.filter((b) => now - b.at < BUBBLE_SHOW_MS);
  }

  get size(): number {
    return this.list.length;
  }

  /** Welche Blasen jetzt gezeigt werden: nicht abgelaufen, nicht ausgeblendet, höchstens `max`, nächste zuerst. */
  visible(now: number, opts: VisibleOptions): VisibleBubble[] {
    this.prune(now);
    const max = opts.max ?? BUBBLE_MAX;
    const ranked: { dist: number; bubble: VisibleBubble }[] = [];
    for (const b of this.list) {
      const mine = b.memberId === opts.own;
      if (!mine && (opts.calm || opts.hidden.has(b.memberId))) continue;
      const text = this.textOf(b.phrase);
      const at = opts.pos(b.memberId);
      if (text === null || !at) continue;
      const dist = mine ? -1 : Math.hypot(at[0] - opts.from[0], at[1] - opts.from[1]);
      ranked.push({ dist, bubble: { memberId: b.memberId, text, age: now - b.at } });
    }
    ranked.sort((a, c) => a.dist - c.dist);
    return ranked.slice(0, max).map((r) => r.bubble);
  }
}

/** Liest den Ruhemodus aus einem Speicher (`localStorage`); alles außer „1“ heißt aus. */
export function readCalmMode(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage?.getItem(CALM_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeCalmMode(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, on: boolean): void {
  try {
    if (on) storage?.setItem(CALM_MODE_KEY, '1');
    else storage?.removeItem(CALM_MODE_KEY);
  } catch {
    // Speicher gesperrt: der Schalter gilt dann nur für diese Sitzung.
  }
}
