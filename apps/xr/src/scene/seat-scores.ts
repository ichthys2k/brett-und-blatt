/**
 * Punkte je Platz für die Ergebnisliste, nur aus der Sicht. Die Web-App holt sie aus `GameUi.seatScore`
 * (React-Oberflächen der Spiele, die die VR-App nicht lädt); hier stehen dieselben Regeln für die Felder
 * der Sicht. Spiele ohne passendes Feld zeigen keine Punkte.
 */
import { baseGameId } from '@brett-und-blatt/engine';

type View = Record<string, unknown>;
type Read = (view: View, seat: number) => unknown;

const rec = (v: unknown): View => (typeof v === 'object' && v !== null ? (v as View) : {});
const at = (v: unknown, i: number | string): unknown => rec(v)[i as string];
const length = (v: unknown): number | null => (Array.isArray(v) ? v.length : null);
const player = (view: View, seat: number): View => rec(at(view.players, seat));

const COLORS = ['r', 'b', 'y', 'g'];

const SPECIAL: Record<string, Read> = {
  'describe-duel': (v, seat) => at(v.scores, Number(at(v.teams, seat) ?? 0)),
  'four-player-chess': (v, seat) => (v.mode === 'ffa' ? at(v.scores, COLORS[seat] ?? 'r') : null),
  'fruit-bell': (v, seat) => Number(player(v, seat).down) + Number(player(v, seat).up),
  'knowledge-wheel': (v, seat) => length(at(v.wedges, seat)),
  'low-flight': (v, seat) => player(v, seat).total,
  'mole-tunnels': (v, seat) => at(v.harvested, seat),
  mutscheltag: (v, seat) => at(v.strokes, seat),
  'record-year': (v, seat) => length(at(v.lines, Number(at(v.parties, seat)))),
  'symbol-match': (v, seat) => at(rec(v.options).mode === 'hotPotato' ? v.losses : v.hits, seat),
  tafelrunde: (v, seat) => player(v, seat).courage,
  'team-relay': (v, seat) => rec(at(v.groups, Number(at(v.groupOf, seat)))).streak,
  'whisper-wood': (v, seat) => length(at(v.cards, seat)),
  'who-has': (v, seat) => at(v.right, seat),
};

/** Punkte des Platzes oder `null`, wenn die Sicht keine nennt. */
export function seatScore(gameId: string, view: unknown, seat: number, seats: number): number | null {
  const v = rec(view);
  const special = SPECIAL[baseGameId(gameId)];
  let value: unknown;
  if (special) value = special(v, seat);
  else if (Array.isArray(v.scores) && v.scores.length === seats) value = v.scores[seat];
  else {
    const p = player(v, seat);
    value = p.total ?? p.score;
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** „Mit Fragen“ (Quiz-Hülle) legt die Sicht des Spiels unter `inner` ab. */
export function innerView(view: unknown): unknown {
  return rec(view).inner ?? view;
}
