/**
 * Handkarte am 3D-Tisch (`GameUi.HandCard3D`): dieselbe Karte wie in der flachen Ansicht, mit gemaltem Bild,
 * Edelsteinen und Großansicht (Maus darüber, Rechtsklick bzw. lange drücken). Nur aus der Sicht.
 */
import { useCardCosmetics, useInspect, type CardCosmetics, type InspectContent } from '@brett-und-blatt/ui';
import type { DrachenspielView } from '../types';
import { uiCard } from './cardLookup';
import { CardFace, zoomContent } from './parts';

export function HandCard3D({ view, card }: { view: DrachenspielView; card: string }) {
  const inspect = useInspect();
  const cosmetics = useCardCosmetics();
  const own = view.players.flatMap((p) => p.hand ?? []).find((c) => c.uid === card);
  const def = own ? uiCard(own.defId) : undefined;
  if (!own || !def) return null;
  return (
    <span className="ds-table-card" {...inspect.props(() => zoomContent({ kind: 'card', defId: own.defId }, cosmetics))}>
      <CardFace def={def} />
    </span>
  );
}

/** Großansicht eines Tiers auf dem 3D-Tisch (`tisch.ts`: `tier-<id>`), mit seinen Werten von jetzt. */
export function figureInspect(view: DrachenspielView, figure: string, cosmetics: CardCosmetics): InspectContent | undefined {
  const minion = view.players.flatMap((p) => p.board).find((m) => `tier-${m.id}` === figure);
  return minion ? zoomContent({ kind: 'minion', minion }, cosmetics) : undefined;
}
