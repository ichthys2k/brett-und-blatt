import type { GameEvent, SeatId } from '@brett-und-blatt/engine';
import { FIGURE_LINES, HOST_LINES } from './lines';

/**
 * Erzähler des Märchenstammtischs (#1069, F1): macht aus den öffentlichen Ereignissen eines Zugs die Sprechzeilen
 * der Figuren und des Gastgebers. Rein und ohne React; den Zufall bekommt er von außen (Oberfläche: Math.random,
 * Tests: fester Zufall). Er liest nur Ereignisse, nie verdeckte Karten, und verrät deshalb nichts.
 */
export type ChatLineKind =
  | 'begruessung'
  | 'passen'
  | 'schieben'
  | 'mitgehen'
  | 'erhoehen'
  | 'allIn'
  | 'gewinnt'
  | 'verliert'
  | 'ausgeschieden'
  | 'blinds'
  | 'pause'
  | 'sieg';

/** Wie gesprächig der Tisch ist (Einstellung in `#/ton`). */
export type Chattiness = 'chatty' | 'sometimes' | 'quiet';

export interface Utterance {
  /** Platz der sprechenden Figur oder `'host'` für den Gastgeber. */
  speaker: SeatId | 'host';
  /** Kennung der Figur (beim Gastgeber `'ruebezahl'`). */
  figure: string;
  kind: ChatLineKind;
  text: string;
}

export interface NarratorOptions {
  /** Figur je Platz (`null` = Mensch oder gewöhnlicher Bot). */
  figures: readonly (string | null)[];
  /** Namen der Plätze, für Platzhalter wie `{name}`. */
  names: readonly string[];
  chattiness: Chattiness;
  /** Zufall zwischen 0 und 1. */
  random?: () => number;
  /** Kennung des Gastgebers. */
  host?: string;
  /** Kakao beim Wirt (F3): solange `true`, reden die Figuren öfter. */
  boosted?: () => boolean;
}

/** Wahrscheinlichkeit, dass eine Figur auf einen gewöhnlichen Zug reagiert. Große Anlässe kommen immer. */
const CHANCE: Record<Chattiness, number> = { chatty: 0.55, sometimes: 0.22, quiet: 0 };
/** Nach einem Kakao beim Wirt (F3). */
const BOOSTED: Record<Chattiness, number> = { chatty: 0.75, sometimes: 0.5, quiet: 0 };
const BIG: ReadonlySet<ChatLineKind> = new Set(['begruessung', 'allIn', 'gewinnt', 'verliert', 'ausgeschieden', 'blinds', 'sieg']);
/** So viele zuletzt gesagte Zeilen je Figur werden nicht wiederholt. */
const MEMORY = 20;

/** Figur aus einer Bot-Kennung: `mst-wolf` → `wolf`. */
export function figureOfBot(botId: string | undefined | null): string | null {
  return botId && botId.startsWith('mst-') ? botId.slice(4) : null;
}

export function createNarrator(options: NarratorOptions) {
  const random = options.random ?? Math.random;
  const host = options.host ?? 'ruebezahl';
  const recent = new Map<string, string[]>();
  let greeted = false;
  /** Plätze, die in der laufenden Hand Chips gesetzt haben (für „verliert“). */
  let committed = new Set<SeatId>();

  const pick = (figure: string, kind: ChatLineKind, fill: Record<string, string> = {}): string | null => {
    const pool = (figure === host ? HOST_LINES[kind] : FIGURE_LINES[figure]?.[kind]) ?? [];
    if (pool.length === 0) return null;
    const used = recent.get(figure) ?? [];
    const fresh = pool.filter((line) => !used.includes(line));
    const choice = (fresh.length > 0 ? fresh : pool)[Math.floor(random() * (fresh.length > 0 ? fresh.length : pool.length))]!;
    recent.set(figure, [...used, choice].slice(-MEMORY));
    return choice.replace(/\{(\w+)\}/g, (_, key: string) => fill[key] ?? '');
  };

  const figureAt = (seat: SeatId | undefined): string | null => (seat === undefined ? null : (options.figures[seat] ?? null));
  const anyFigure = options.figures.some((f) => f !== null);

  return {
    /** Zeilen zu den Ereignissen eines Zugs; höchstens eine Figur und der Gastgeber sprechen. */
    handle(events: readonly GameEvent[]): Utterance[] {
      if (!anyFigure || options.chattiness === 'quiet') return [];
      const out: Utterance[] = [];
      let figureSpoke = false;
      const say = (seat: SeatId, kind: ChatLineKind) => {
        const figure = figureAt(seat);
        if (!figure || figureSpoke) return;
        const chance = (options.boosted?.() ? BOOSTED : CHANCE)[options.chattiness];
        if (!BIG.has(kind) && random() >= chance) return;
        const text = pick(figure, kind);
        if (text) {
          out.push({ speaker: seat, figure, kind, text });
          figureSpoke = true;
        }
      };
      const hostSays = (kind: ChatLineKind, fill: Record<string, string> = {}) => {
        const text = pick(host, kind, fill);
        if (text) out.push({ speaker: 'host', figure: host, kind, text });
      };

      for (const event of events) {
        const seat = typeof event.seat === 'number' ? (event.seat as SeatId) : undefined;
        switch (event.type) {
          case 'deal':
            committed = new Set();
            if (!greeted) {
              greeted = true;
              hostSays('begruessung');
              const first = options.figures.findIndex((f) => f !== null);
              if (first >= 0) say(first, 'begruessung');
            }
            break;
          case 'fold':
            if (seat !== undefined) say(seat, 'passen');
            break;
          case 'check':
            if (seat !== undefined) say(seat, 'schieben');
            break;
          case 'call':
            if (seat !== undefined) {
              committed.add(seat);
              say(seat, 'mitgehen');
            }
            break;
          case 'bet':
          case 'raise':
            if (seat !== undefined) {
              committed.add(seat);
              say(seat, 'erhoehen');
            }
            break;
          case 'allIn':
            if (seat !== undefined) {
              committed.add(seat);
              say(seat, 'allIn');
            }
            break;
          case 'blindLevelUp':
            hostSays('blinds');
            break;
          case 'handEnd': {
            const winners = Array.isArray(event.winners) ? (event.winners as SeatId[]) : [];
            const winner = winners.find((w) => figureAt(w) !== null);
            if (event.showdown && winner !== undefined) say(winner, 'gewinnt');
            else if (event.showdown) {
              const loser = [...committed].find((s) => !winners.includes(s) && figureAt(s) !== null);
              if (loser !== undefined) say(loser, 'verliert');
            }
            break;
          }
          case 'eliminated': {
            const seats = Array.isArray(event.seats) ? (event.seats as SeatId[]) : [];
            for (const gone of seats) {
              say(gone, 'ausgeschieden');
              hostSays('ausgeschieden', { name: options.names[gone] ?? '' });
            }
            break;
          }
          default:
            break;
        }
      }
      return out;
    },
    /** Am Ende der Partie: der Gastgeber ehrt den Sieger. */
    finish(winner: SeatId | null): Utterance[] {
      if (!anyFigure || options.chattiness === 'quiet' || winner === null) return [];
      const text = pick(host, 'sieg', { name: options.names[winner] ?? '' });
      return text ? [{ speaker: 'host', figure: host, kind: 'sieg', text }] : [];
    },
  };
}

/** Lesezeit einer Zeile in Millisekunden: mindestens 2,5 s, dazu 55 ms je Zeichen, höchstens 7 s. */
export const readingTimeMs = (text: string): number => Math.min(7000, Math.max(2500, 1200 + text.length * 55));
