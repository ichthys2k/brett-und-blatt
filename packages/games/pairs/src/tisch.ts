/**
 * Tischbeschreibung (Tisch-Baukasten S3f, #966): gestaltete Karten im Raster auf grünem Filz. Verdeckte zeigen ihre
 * Rückseite, offene das ganze gemalte Motiv mit Namen (oder Wort bzw. Rechnung groß); gewonnene Paare bleiben offen
 * liegen und tragen die Farbe des Platzes. Aufdecken = Karte antippen.
 */
import { mathToPlain, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { faceImageOf, faceOf, spokenFaceOf } from './content';
import type { PairsMove, PairsState } from './rules';
import { SEAT_COLORS } from './seatColors';

export function table(view: PairsState, moves: readonly PairsMove[], seat: number | null): TableSpec {
  // Der 3D-Tisch läuft im Querformat: Ein hochkantes Raster liegt gekippt, so werden die Karten größer.
  const turned = view.rows > view.cols;
  const cols = turned ? view.rows : view.cols;
  const rows = turned ? view.cols : view.rows;
  /** Platz der Karte i am Tisch. */
  const place = (i: number) => (turned ? (i % view.cols) * view.rows + Math.floor(i / view.cols) : i);
  const cell = Math.min(0.135, 0.76 / cols, 0.52 / rows);
  const zones: Zone[] = [
    {
      kind: 'grid',
      id: 'karten',
      cols,
      rows,
      cell,
      plate: [cols * cell + 0.035, rows * cell + 0.035],
      color: '#2e5a45',
      finish: { felt: true },
      // Zeiger der anderen: gemeinsam ist die Nummer der Karte.
      ...(turned ? { shared: { at: Array.from({ length: cols * rows }, (_, at) => (at % cols) * view.cols + Math.floor(at / cols)) } } : {}),
    },
  ];
  const objects: TableObject[] = view.faces.map((face, i): TableObject => {
    const status = view.status[i];
    const card = { kind: 'tile', shape: 'card', id: `karte-${i}`, spot: { zone: 'karten', at: place(i) }, background: '#fbf5e6' } as const;
    if (!face) return { ...card, label: '', description: 'Verdeckte Karte', down: true };
    const text = faceOf(view.set, face.pair, face.side, view.custom);
    const image = faceImageOf(view.set, face.pair, view.custom);
    return {
      ...card,
      label: text,
      description: mathToPlain(spokenFaceOf(view.set, face.pair, face.side, view.custom)),
      ...(image ? { image } : {}),
      // Die Tiere zeigen nur ihr Bild, wie im flachen Spiel.
      ...(image && view.set !== 'tiere' ? { caption: text } : {}),
      ...(typeof status === 'object' ? { ring: SEAT_COLORS[status.takenBy % SEAT_COLORS.length] } : {}),
    };
  });
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => actions.push({ kind: 'flip', path: [{ zone: 'karten', at: place(m.card) }], move: i }));
  return { zones, objects, actions, hint: `Paare: ${view.scores.join(' : ')}` };
}
