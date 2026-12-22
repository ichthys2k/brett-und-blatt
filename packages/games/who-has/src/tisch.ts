/**
 * Tischbeschreibung (Tisch-Baukasten): ein Schild mit der gesuchten Frage und der Zeit, darunter die eigenen Karten als Knöpfe.
 * Welche Karte passt, steht nie in der Sicht.
 */
import { mathToPlain, signImageLines, type TableAction, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import { elapsedSeconds, formatTime, type WhoHasMove, type WhoHasView } from './rules';

export function table(view: WhoHasView, moves: readonly WhoHasMove[], seat: number | null): TableSpec {
  const lines = [view.current ? `Wer hat ${mathToPlain(view.current).replace(/\s*\?+$/, '')}?` : 'Geschafft!', ...signImageLines(view.currentImage), `Karte ${Math.min(view.chain.length + 1, view.total)} von ${view.total} · ${formatTime(elapsedSeconds(view))}`];
  const zones: Zone[] = [{ kind: 'sign', id: 'schild', lines, at: [0, -0.12] }];
  const actions: TableAction[] = [];
  const claims = moves.flatMap((m, index) => (m.type === 'claim' ? [{ m, index }] : []));
  if (claims.length > 0) {
    zones.push({
      kind: 'buttons',
      id: 'karten',
      buttons: claims.map(({ m }) => ({ label: `Ich habe ${mathToPlain(view.hand.find((c) => c.id === (m as { card: number }).card)?.answer ?? '?')}` })),
    });
    claims.forEach(({ index }, at) => actions.push({ kind: 'choose', path: [{ zone: 'karten', at }], move: index }));
  }
  return { zones, objects: [], actions, ...tableQuestion(lines[0]!, { image: view.currentImage }), seating: { count: view.seats, me: seat } };
}
