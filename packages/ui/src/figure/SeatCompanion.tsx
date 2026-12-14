import { companionClipFor, type CompanionReaction, type FigureSpec } from '@brett-und-blatt/engine';
import { PlayerFigure } from './PlayerFigure';

/**
 * Begleittier am Spielerplatz (#1600): nur die Tierhälfte der Spielfigur, ruhig im Stehen, bei einer Reaktion spielt
 * sie die zugehörige Bewegung einmal. `n` zählt hoch, damit dieselbe Reaktion noch einmal läuft.
 */
export function SeatCompanion({ spec, reaction, n = 0, size = 44, label }: { spec: FigureSpec; reaction?: CompanionReaction | null; n?: number; size?: number; label?: string }) {
  return <PlayerFigure spec={spec} view="pet" who="pet" person={false} size={size} clip={reaction ? companionClipFor(reaction) : '-'} play={n} label={label} className="bub-companion" />;
}
