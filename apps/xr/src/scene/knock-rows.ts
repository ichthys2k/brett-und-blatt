/*
 * Anklopfende im Raumfenster (#2467): In der Brille ist die Seitenleiste unsichtbar, deshalb steht die Bitte oben im Fenster
 * über dem Tisch. Nur die Raumleitung bekommt Zeilen; reine Daten, gezeichnet in `Panel.tsx`.
 */
import type { ClientMessage, RoomMessage } from '@brett-und-blatt/online';

export function knockRows(room: Pick<RoomMessage, 'hostId' | 'knocks'>, you: string | null, send: (m: ClientMessage) => void): { line: string; buttons: { label: string; press: () => void; active?: boolean }[] } | null {
  const knocker = room.knocks?.[0];
  if (!knocker || !you || room.hostId !== you) return null;
  const more = room.knocks!.length - 1;
  const who = knocker.display ? '📺 Ein Tisch-Bildschirm möchte zuschauen.' : `🚪 ${knocker.name} klopft an.`;
  return {
    line: more > 0 ? `${who} (+${more})` : who,
    buttons: [
      { label: 'Hereinlassen', press: () => send({ type: 'answerKnock', id: knocker.id, ok: true }), active: true },
      { label: 'Nicht jetzt', press: () => send({ type: 'answerKnock', id: knocker.id, ok: false }) },
    ],
  };
}
