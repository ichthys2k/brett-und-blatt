/**
 * Nachweis für TURN-Zugangsdaten (`POST /rtc/ice`, Audit SRV-B-09): Raumcode und Gerätetoken im Rumpf. Reine Funktion,
 * damit sie ohne Worker-Umgebung prüfbar ist; ob das Token wirklich zu einem Mitglied gehört, entscheidet der Raum.
 */
import { parseRoomCode } from '@brett-und-blatt/online';

export function parseIceProof(text: string): { code: string; token: string; party: boolean } | null {
  let proof: { room?: unknown; token?: unknown; party?: unknown };
  try {
    proof = JSON.parse(text.slice(0, 512)) as typeof proof;
  } catch {
    return null;
  }
  if (!proof || typeof proof !== 'object') return null;
  const code = typeof proof.room === 'string' ? parseRoomCode(proof.room) : null;
  const token = typeof proof.token === 'string' ? proof.token : '';
  return code && token.length >= 16 && token.length <= 200 ? { code, token, party: proof.party === true } : null;
}
