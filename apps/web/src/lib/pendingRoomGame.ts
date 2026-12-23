import type { TimePresetId } from '@brett-und-blatt/engine';

/*
 * Online-Partie von der Spielseite (Konsole): Der neue Raum soll gleich mit diesem Spiel öffnen. Der Server legt
 * Räume ohne Spiel an; deshalb merkt sich das Gerät kurz Raumcode und Spiel, und die Raumseite stellt das Spiel als
 * Gastgeber einmal ein (`setGame`). Hält zehn Minuten und gilt nur für genau diesen Raum.
 */

const TIMES: readonly TimePresetId[] = ['relaxed', 'normal', 'fast'];
const KEY = 'brett-und-blatt:raum-spiel';
const MAX_AGE_MS = 10 * 60_000;

interface Pending {
  code: string;
  gameId: string;
  at: number;
  /** Schon gewählte verborgene Optionen (Inhalt wie eine eigene Tafel oder ein Lernpaket). */
  options?: Record<string, string>;
  time?: TimePresetId;
  /** Die Lobby soll gleich die Einladung zeigen. */
  invite?: boolean;
}

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function setPendingRoomGame(code: string, gameId: string, now = Date.now(), storage = store(), options?: Record<string, string>, more?: { time?: TimePresetId; invite?: boolean }): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ code, gameId, at: now, ...(options && Object.keys(options).length ? { options } : {}), ...more } satisfies Pending));
  } catch {
    // Ohne Speicher wählt man das Spiel eben in der Lobby.
  }
}

/** Spiel für diesen Raum, falls vorgemerkt; der Eintrag wird dabei verbraucht. */
export function takePendingRoomGame(code: string, now = Date.now(), storage = store()): string | null {
  return takePendingRoomSetup(code, now, storage)?.gameId ?? null;
}

/** Wie `takePendingRoomGame`, dazu die vorgemerkten Optionen. */
export function takePendingRoomSetup(code: string, now = Date.now(), storage = store()): { gameId: string; options: Record<string, string>; time?: TimePresetId; invite?: true } | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as Partial<Pending>;
    if (pending.code !== code) return null;
    storage?.removeItem(KEY);
    if (typeof pending.gameId !== 'string' || typeof pending.at !== 'number' || now - pending.at > MAX_AGE_MS) return null;
    const options = Object.entries(pending.options ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
    return {
      gameId: pending.gameId,
      options: Object.fromEntries(options),
      ...(pending.time && TIMES.includes(pending.time) ? { time: pending.time } : {}),
      ...(pending.invite ? { invite: true as const } : {}),
    };
  } catch {
    return null;
  }
}
