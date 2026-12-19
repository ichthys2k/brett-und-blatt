import { DEFAULT_FIGURE, parsePlayerFigure, petIdForAvatar, withPassPet, type FigureSpec } from '@brett-und-blatt/engine';
import { FIGURE_KEY } from './figureStore';
import { passBook } from './passes';

/*
 * Begleittiere der Stillarbeits-Wiese (#1771): Die Wiese zeigt die Passtiere der Pässe, die zuletzt auf diesem Gerät benutzt wurden
 * (zuletzt benutzter zuerst). Quelle ist nur der lokale Passspeicher (`passBook`, `usedAt`) und die dort liegende Spielfigur (Fell, Muster, Zubehör
 * des Tiers); es wird nichts an den Server geschickt und kein Name gezeigt. Gäste und Pässe ohne Tierbild zählen nicht.
 */

const MAX_COMPANIONS = 12;

/** Spielfigur eines Passes: der aktive liegt unter dem gewohnten Schlüssel, die übrigen beiseite (`pass:<Kennung>:<Schlüssel>`). */
function storedFigure(id: string, active: boolean): FigureSpec | null {
  try {
    const key = active ? FIGURE_KEY : `brett-und-blatt:pass:${id}:${FIGURE_KEY}`;
    return parsePlayerFigure(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Die Begleittiere (Figur-Beschreibungen; gezeichnet wird nur das Tier) der zuletzt benutzten Pässe, neueste zuerst. */
export function recentCompanions(limit = MAX_COMPANIONS): FigureSpec[] {
  const activeId = passBook.activeId();
  const entries = passBook
    .list()
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !entry.guest && petIdForAvatar(entry.avatar) !== null)
    // Ohne Zeitstempel (ältere Pässe) gilt die Reihenfolge der Liste: später angelegt = jünger.
    .sort((a, b) => (b.entry.usedAt ?? 0) - (a.entry.usedAt ?? 0) || b.index - a.index);
  return entries.slice(0, limit).map(({ entry }) => withPassPet(storedFigure(entry.id, entry.id === activeId) ?? DEFAULT_FIGURE, entry.avatar));
}
