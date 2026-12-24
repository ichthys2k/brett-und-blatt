import { AVATAR_FRAME_IDS, setFrameImageResolver, type AvatarFrameId } from '@brett-und-blatt/ui';
import { readFrameChoice, setFrameRules } from './avatarFrameStore';
import { passBook } from './passes';
import { currentProgress, rewardsHidden } from './rewards';
import { levelOf } from './stufen';

/*
 * Avatar-Rahmen des Spielerpasses (#598, Belohnungskonzept #324): vier Rahmen, einer je Stufe ab „Stammgast“. Gewählt wird
 * im Pass (Schlüssel `rahmen`, Teil des Einstellungsblocks; Speicher in `avatarFrameStore.ts`); ohne Wahl gibt es keinen
 * Rahmen. Ob ein Rahmen verdient ist, rechnet nur das eigene Gerät aus den Zählern – der Server sieht nur die Kennung.
 * Gezeichnet wird er nie bei „Belohnungen nicht anzeigen“, im Aussehen „Schlicht“ und bei erhöhtem Kontrast (in jedem anderen Aussehen).
 */

const FILES = import.meta.glob<string>('../assets/sticker/rahmen/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const imageOf = (frame: AvatarFrameId): string | undefined => FILES[`../assets/sticker/rahmen/${frame}.svg`];

/** Welche Stufe (Rang) einen Rahmen freischaltet: Rahmen 1 ab Rang 1 und so fort. */
export const frameRank = (frame: AvatarFrameId): number => AVATAR_FRAME_IDS.indexOf(frame) + 1;

/** Die Rahmen, die dieser Pass schon hat (Gäste: keine). */
export function unlockedFrames(): AvatarFrameId[] {
  if (passBook.activeIsGuest()) return [];
  const rank = levelOf(currentProgress()).rank;
  return AVATAR_FRAME_IDS.filter((frame) => frameRank(frame) <= rank);
}

/** Der gewählte Rahmen, falls er verdient ist; sonst kein Rahmen. */
function earnedChoice(): AvatarFrameId | null {
  const choice = readFrameChoice();
  return choice && unlockedFrames().includes(choice) ? choice : null;
}

/** Darf diese Seite Rahmen zeigen (eigene und fremde)? `data-look` an `<html>` ist das geltende Aussehen (erhöhter Kontrast setzt „plain“, siehe `look.ts`). */
export const framesVisible = (): boolean => !rewardsHidden() && typeof document !== 'undefined' && document.documentElement.dataset.look !== 'plain';

setFrameRules({ chosen: earnedChoice, hidden: rewardsHidden });
setFrameImageResolver((frame) => (framesVisible() ? imageOf(frame) : undefined));
