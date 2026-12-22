import { useEffect, useState } from 'react';
import { useRoomConnection, type RoomConnection, type RoomState } from './online';

/*
 * Zuschauen am Tisch in Mutschelbach: Die Stadt zeigt die Runde eines Tisches über einen Tisch-Bildschirm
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

/** Mit dieser Meldung lehnt der Server einen Bildschirm über der Grenze des Raums ab. */
export function isCrowdedError(error: string | null): boolean {
  return error !== null && /genug Tisch-Bildschirme/.test(error);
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

/** Verbindet sich als Tisch-Bildschirm mit der Runde unter `code` und trennt beim Verschwinden der Komponente wieder. */
export function useTischLive(code: string | null): TischLive {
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
