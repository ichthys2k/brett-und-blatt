import { companionClipFor, type CompanionReaction, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';
import { PlayerFigure } from './PlayerFigure';

/**
 * Begleittier am Spielerplatz (#1600): nur die Tierhälfte der Spielfigur. Bei einer Reaktion spielt sie die zugehörige
 * Bewegung einmal (`n` zählt hoch, damit dieselbe Reaktion noch einmal läuft); dazwischen Leerlauf (#1583): atmen und
 * ab und zu umschauen, gähnen, schnüffeln …
 */
export function SeatCompanion({ spec, reaction, n = 0, size = 44, label }: { spec: FigureSpec; reaction?: CompanionReaction | null; n?: number; size?: number; label?: string }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (reaction) setBusy(true);
  }, [reaction, n]);
  const reacting = busy && !!reaction;
  return (
    <PlayerFigure
      spec={spec}
      view="pet"
      who="pet"
      person={false}
      size={size}
      clip={reacting ? companionClipFor(reaction) : 'stehen'}
      play={n}
      idle={!reacting}
      onDone={reacting ? () => setBusy(false) : undefined}
      label={label}
      className="bub-companion"
    />
  );
}
