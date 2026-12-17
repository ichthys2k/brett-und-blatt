import { parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import type { MemberClip } from './figureSignals';

/** Wie lange die kleine Figur am Spielerchip zu sehen ist (#1585). */
export const SEAT_REACTION_MS = 2000;

export interface SeatReactionShow {
  spec: FigureSpec;
  clip: string;
  play: number;
}

/**
 * Entscheidet, ob am Chip eines Platzes gerade die Figur des Absenders gezeigt wird: nur mit gültiger Figurenbeschreibung,
 * mit einem Clip, der nach dem Einhängen des Chips neu kam (`seenPlay` = Zähler beim Einhängen), und nicht bei
 * „Bewegung reduzieren“ – dann bleibt es beim Emoji-Signal.
 */
export function seatReactionShow(figure: string | null | undefined, reaction: MemberClip | undefined, seenPlay: number, reduced: boolean): SeatReactionShow | null {
  if (!figure || !reaction || reduced || reaction.play <= seenPlay) return null;
  const spec = parsePlayerFigure(figure);
  return spec ? { spec, clip: reaction.clip, play: reaction.play } : null;
}
