import { SeatReactionFigure } from './SeatReactionFigure';

/*
 * Mitspieler-Reaktionen am 3D-Tisch (#1585): Der 3D-Tisch zeichnet nur Spielsteine, keine Mitglieder. Deshalb steht über
 * ihm eine schmale Leiste mit dem Namen je Online-Mitglied; schickt jemand eine Reaktion aus dem Rad, erscheint die
 * Figur kurz über dem Namen (`SeatReactionFigure`, wie am Chip im 2D-Tisch). Ohne Zeigerereignisse, nimmt keinen Platz.
 */
export function Table3DReactions({
  seats,
  memberIds,
  figures,
}: {
  seats: readonly { name: string }[];
  memberIds: readonly (string | null)[] | undefined;
  figures: readonly (string | null)[] | undefined;
}) {
  if (!memberIds) return null;
  const slots = seats.flatMap((seat, index) => {
    const memberId = memberIds[index];
    return memberId ? [{ key: memberId, name: seat.name, memberId, figure: figures?.[index] }] : [];
  });
  if (slots.length < 2) return null;
  return (
    <div className="bub-t3d-reactions" aria-hidden="true">
      {slots.map((slot) => (
        <span key={slot.key} className="bub-t3d-reaction-slot">
          <SeatReactionFigure memberId={slot.memberId} figure={slot.figure} name={slot.name} />
          <span className="bub-t3d-reaction-name">{slot.name}</span>
        </span>
      ))}
    </div>
  );
}
