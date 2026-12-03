/**
 * Turnier-Leinwand in der Taverne (#1122): Gehört der Raum zu einem Turnier, hängt an der
 * vorderen Wand eine Leinwand mit Turniername, dieser Partie (Runde, Serienstand) und – wenn der
 * Server die Tabelle zeigen darf – den ersten Plätzen. Online-Turniere zeigen ihre Tabelle nach dem
 * Start nur Teilnehmenden (`Tournament.maySee`); allen anderen bleibt der Name. Daran ändert die
 * Leinwand nichts.
 *
 * Hier: Lage an der Wand und die Zeilen als reine Rechnung (ohne three.js und ohne Netz).
 */
import type { RoomMessage, TournamentView } from '@brett-und-blatt/online';
import { ROOM, type Vec3 } from './world';

/** Vordere Wand rechts neben dem Fenster (frei von Fenster und Kisten), Blick in den Raum (−z). */
export const SCREEN = { position: [0.9, 1.75, ROOM.halfZ - 0.03] as Vec3, yaw: Math.PI, width: 1.6, height: 0.95 };

/** So viele Tabellenzeilen passen lesbar auf die Leinwand. */
export const SCREEN_ROWS = 6;

export type MatchInfo = NonNullable<RoomMessage['match']>;

const MAX_CHARS = 42;
const cut = (text: string) => (text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text);

/** Die Zeilen der Leinwand (Überschrift zuerst). `name` kommt vom Server, auch wenn die Tabelle verborgen ist. */
export function screenLines(match: MatchInfo, name: string | null, view: TournamentView | null): string[] {
  const lines = [cut(`🏆 ${view?.settings.name ?? name ?? 'Turnier'}`), cut(`Diese Partie: ${match.label}`)];
  if (match.series) {
    const [a, b] = match.series.score;
    lines.push(`Serie: ${a} : ${b} (Best of ${match.series.bestOf})${match.series.done ? ' – entschieden' : ''}`);
  }
  if (!view) {
    lines.push('', 'Die Tabelle sehen nur Teilnehmende.');
    return lines;
  }
  const rows = view.table.length > 0 ? view.table : view.swissTable.length > 0 ? view.swissTable : (view.groups.find((g) => g.table.length > 0)?.table ?? []);
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? '?';
  if (view.phase === 'finished' && view.podium.length > 0) {
    lines.push('', ...view.podium.slice(0, 3).map((id, i) => cut(`${['🥇', '🥈', '🥉'][i]} ${nameOf(id)}`)));
    return lines;
  }
  const running = view.matches.filter((m) => m.status === 'running').length;
  if (running > 0) lines.push(`Gerade laufen ${running} ${running === 1 ? 'Partie' : 'Partien'}.`);
  if (rows.length > 0) {
    lines.push('');
    rows.slice(0, SCREEN_ROWS).forEach((r, i) => lines.push(cut(`${i + 1}. ${nameOf(r.player)} – ${r.points} Pkt.`)));
  }
  return lines;
}
