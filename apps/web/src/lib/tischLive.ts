import { useEffect, useState } from 'react';
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { useRoomConnection, type RoomConnection, type RoomState } from './online';
import { pickRunningRoom } from './dorfTische';

/*
 * Zuschauen am Tisch in Mutschelbach: Die Stadt zeigt eine laufende öffentliche Tischrunde über einen Tisch-Bildschirm
 * (`{ type: 'display' }`, #100) – kein Mitglied, kein Name, nur die Zuschauersicht. Nichts wird gespeichert; Spielende sehen
 * wie bisher nur die Zahl der Tisch-Bildschirme.
 */

/** Dieses Gerät hält höchstens eine solche Verbindung; wer sie hält, steht hier. */
let holder: symbol | null = null;

/** Beansprucht die einzige Zuschauer-Verbindung dieses Geräts; false, wenn schon eine andere Komponente sie hält. */
export function claimTischLive(token: symbol): boolean {
  if (holder !== null && holder !== token) return false;
  holder = token;
  return true;
}

export function releaseTischLive(token: symbol): void {
  if (holder === token) holder = null;
}

/** Der Server lehnt den neunten Bildschirm einer Tischrunde mit dieser Meldung ab. */
export function isCrowdedError(error: string | null): boolean {
  return error !== null && /genug Tisch-Bildschirme/.test(error);
}

/** Der Raum, den man am Tisch zu sehen bekommt: laufende Runde des Spiels mit den meisten Spielenden. */
export function liveRoomCode(rooms: readonly OpenRoomListing[] | null, gameId: string): string | null {
  return rooms ? (pickRunningRoom(rooms, gameId)?.code ?? null) : null;
}

export interface LiveSummary {
  /** Namen der Plätze in Sitzreihenfolge. */
  names: string[];
  /** Namen der Spielenden, die am Zug sind. */
  turn: string[];
  finished: boolean;
  /** Kurzzeile für den schmalen Bildschirm: „Anna gegen Ben, Ben am Zug“. */
  line: string;
}

export function summarizeLive(seats: readonly { name: string }[], current: readonly number[], finished: boolean): LiveSummary {
  const names = seats.map((s) => s.name);
  const turn = finished ? [] : current.map((i) => names[i]).filter((n): n is string => Boolean(n));
  const versus = names.length <= 3 ? names.join(' gegen ') : `${names.slice(0, 3).join(', ')} und ${names.length - 3} weitere`;
  const tail = finished ? 'Partie beendet' : turn.length > 0 ? `${turn.join(' und ')} am Zug` : '';
  return { names, turn, finished, line: tail ? `${versus}, ${tail}` : versus };
}

export interface TischLive {
  state: RoomState | null;
  connection: RoomConnection | null;
  /** Dieses Gerät hält schon eine andere Zuschauer-Verbindung. */
  blocked: boolean;
  /** Der Tisch hat schon die erlaubte Zahl Zuschauer. */
  crowded: boolean;
  code: string | null;
}

/** Verbindet sich als Tisch-Bildschirm mit der laufenden Runde und trennt beim Verschwinden der Komponente wieder. */
export function useTischLive(rooms: readonly OpenRoomListing[] | null, gameId: string): TischLive {
  const code = liveRoomCode(rooms, gameId);
  const [token] = useState(() => Symbol('tisch-live'));
  const [held, setHeld] = useState(false);
  const [crowdedFor, setCrowdedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!code) {
      setHeld(false);
      return;
    }
    const ok = claimTischLive(token);
    setHeld(ok);
    return () => releaseTischLive(token);
  }, [code, token]);
  const crowded = crowdedFor === code && code !== null;
  const active = code !== null && held && !crowded;
  const [state, connection] = useRoomConnection(active ? code : '', null, active);
  useEffect(() => {
    if (code && isCrowdedError(state?.error ?? null)) setCrowdedFor(code);
  }, [code, state?.error]);
  return { state: active ? state : null, connection: active ? connection : null, blocked: code !== null && !held, crowded, code };
}
