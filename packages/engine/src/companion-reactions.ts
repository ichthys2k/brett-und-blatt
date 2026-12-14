import { figureClipFor } from './player-figure-clips';

/*
 * Begleiter am Tisch (#1600): Das Begleittier neben dem Spielerchip reagiert auf Ereignisse der Partie. Ein Spiel meldet
 * nur eine Reaktion (`GameUi.companionReaction`), welche Bewegung daraus wird, steht hier als Daten. Kinderregeln
 * (`docs/spiele/spielfigur.md`): nur freundliche Bewegungen, nie Schaden oder Umfallen; Fehler sind Kopfschütteln.
 */

export const COMPANION_REACTIONS = ['look', 'buzz', 'right', 'wrong', 'win', 'lose'] as const;
export type CompanionReaction = (typeof COMPANION_REACTIONS)[number];

/** Katalogname der Bewegung je Reaktion (Ersatz übernimmt `figureClipFor`). */
export const COMPANION_CLIPS: Readonly<Record<CompanionReaction, string>> = {
  look: 'schauen',
  buzz: 'zeigen',
  right: 'jubeln',
  wrong: 'kopfschuetteln',
  win: 'jubeln',
  lose: 'schade',
};

/** Die Bewegung zu einer Reaktion; nie leer, auch wenn der Katalog eine Bewegung (noch) nicht kennt. */
export function companionClipFor(reaction: CompanionReaction): string {
  const wanted = COMPANION_CLIPS[reaction];
  return figureClipFor(wanted) ? wanted : 'stehen';
}
