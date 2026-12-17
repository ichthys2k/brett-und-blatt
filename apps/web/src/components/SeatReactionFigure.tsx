import { PlayerFigure, figureReduced } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { useMemberClip } from '../lib/figureSignals';
import { SEAT_REACTION_MS, seatReactionShow } from '../lib/seatReaction';
import { t } from '../i18n';

/**
 * Kleine Spielfigur über dem Chip des Absenders (#1585): spielt die Reaktion aus dem Rad etwa zwei Sekunden und
 * verschwindet dann. Absolut gesetzt und ohne Zeigerereignisse, damit Layout und Bedienung des Chips unverändert bleiben.
 */
export function SeatReactionFigure({ memberId, figure, name }: { memberId: string | null | undefined; figure: string | null | undefined; name: string }) {
  const reaction = useMemberClip(memberId ?? undefined);
  const seen = useRef(reaction?.play ?? 0);
  const [until, setUntil] = useState(0);
  const play = reaction?.play ?? 0;
  useEffect(() => {
    if (play <= seen.current) return;
    setUntil(play);
    const timer = window.setTimeout(() => {
      seen.current = play;
      setUntil(0);
    }, SEAT_REACTION_MS);
    return () => window.clearTimeout(timer);
  }, [play]);
  const show = until > 0 ? seatReactionShow(figure, reaction, seen.current, figureReduced()) : null;
  if (!show) return null;
  return (
    <span className="bub-tisch-figur" aria-hidden="true">
      <PlayerFigure spec={show.spec} view="square" size={44} clip={show.clip} play={show.play} label={t('figure.of', { name })} />
    </span>
  );
}
