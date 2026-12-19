/**
 * Filter für Vermittlungsdaten in öffentlichen Räumen und der Taverne (Audit SRV-B-16): Fremde dürfen die
 * IP-Adresse eines Kindes nicht über Host- oder srflx-Kandidaten erfahren. Der Client setzt dort zwar nur
 * Umweg-Kandidaten (`relayOnly`) ein, ein veralteter oder fremder Client tut das vielleicht nicht – deshalb
 * lässt der Server nur Kandidaten vom Typ `relay` durch. Reine Funktion ohne Anbieterbindung.
 */
import type { RtcSignal } from './protocol';

const RELAY = /(?:^|\s)typ relay(?:\s|$)/;

/** Ist der Kandidatentext ein Umweg-Kandidat (oder das leere Ende der Kandidatenliste)? */
export function isRelayCandidate(candidate: string): boolean {
  return candidate === '' || candidate === 'end-of-candidates' || RELAY.test(candidate);
}

/** Entfernt aus einem SDP alle Kandidaten außer `relay` und blendet echte Verbindungsadressen aus. */
export function stripNonRelaySdp(sdp: string): string {
  return sdp
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('a=candidate:') || RELAY.test(line))
    .map((line) => (line.startsWith('c=IN IP4 ') ? 'c=IN IP4 0.0.0.0' : line.startsWith('c=IN IP6 ') ? 'c=IN IP6 ::' : line))
    .join('\r\n');
}

/** Das Signal, das weitergereicht werden darf – oder null, wenn es verworfen wird. */
export function relayOnlySignal(signal: RtcSignal): RtcSignal | null {
  if (signal.kind === 'ice') return isRelayCandidate(signal.candidate) ? signal : null;
  if (signal.kind === 'offer' || signal.kind === 'answer') return { kind: signal.kind, sdp: stripNonRelaySdp(signal.sdp) };
  return signal;
}
