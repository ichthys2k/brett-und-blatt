import { DEFAULT_FIGURE, figureForPetCode, parsePlayerFigure, petIdForAvatar, withPassPet, type FigureSpec } from '@brett-und-blatt/engine';
import { FIGURE_KEY } from './figureStore';
import { passBook } from './passes';
import type { ClassView } from '@brett-und-blatt/online';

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

/**
 * Die Begleittiere der Kinder einer Klasse (#1771, nur mit Schalter `stillarbeit-klassentiere`): die Mitglieder, die zuletzt angemeldet
 * waren, neueste zuerst. Der Server liefert Tier und Anmeldezeit nur der Leitung; Namen werden hier nie gelesen. Ohne Tiere: leere Liste.
 */
export function classCompanions(view: Pick<ClassView, 'members'> | null | undefined, limit = MAX_COMPANIONS): FigureSpec[] {
  const seen = (view?.members ?? [])
    .filter((m) => !m.lead && typeof m.seenAt === 'number' && typeof m.pet === 'string')
    .sort((a, b) => (b.seenAt ?? 0) - (a.seenAt ?? 0));
  const out: FigureSpec[] = [];
  for (const member of seen) {
    const figure = figureForPetCode(member.pet);
    if (figure) out.push(figure);
    if (out.length >= limit) break;
  }
  return out;
}

/** Wie viele Kinder der Klasse ein Passtier gemeldet haben (für die Anzeige in den Einstellungen; keine Namen). */
export function classCompanionStats(view: Pick<ClassView, 'members'> | null | undefined): { kids: number; reported: number } {
  const kids = (view?.members ?? []).filter((m) => !m.lead);
  return { kids: kids.length, reported: kids.filter((m) => typeof m.seenAt === 'number' && typeof m.pet === 'string').length };
}
