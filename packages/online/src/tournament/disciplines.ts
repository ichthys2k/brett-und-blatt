import { seededShuffle } from './pairing';
import type { TournamentMatch, TournamentSnapshot } from './types';

/**
 * Spieleabend mit Wunschdisziplinen (W-058 Stufe 3 Teil 2, #129): Jeder gegen jeden im
 * Bundesliga-Modus, aber jeder Spieltag hat eine eigene Disziplin. Online sind Disziplinen
 * Spiel-ids, vor Ort freie Namen. Mit `settings.wishes` wünschen sich die Teilnehmer bei der
 * Einschreibung Disziplinen; beim Start werden die gewünschten nach Stimmen geordnet.
 */

export const DISCIPLINES_MIN = 2;
/** Praktisch ohne Grenze (mehr Spiele gibt es nicht); der Wert schützt nur vor übergroßen Nachrichten. */
export const DISCIPLINES_MAX = 200;

export function hasDisciplines(s: TournamentSnapshot): boolean {
  return (s.settings.disciplines?.length ?? 0) >= DISCIPLINES_MIN;
}

/** Stimmen je Disziplin in der Reihenfolge der Leitung. */
export function wishCounts(s: TournamentSnapshot): { id: string; wishes: number }[] {
  const counts = new Map((s.settings.disciplines ?? []).map((id) => [id, 0]));
  for (const player of s.players) for (const id of s.wishes?.[player.id] ?? []) if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  return [...counts].map(([id, wishes]) => ({ id, wishes }));
}

/**
 * Die Reihenfolge, in der die Disziplinen auf die Spieltage kommen. Ohne Wünsche die der
 * Leitung; mit Wünschen nur die gewünschten, meistgewünschte zuerst (bei Gleichstand die
 * Reihenfolge der Leitung). Wünscht niemand etwas, bleiben alle.
 */
export function chooseDisciplines(s: TournamentSnapshot): string[] {
  const all = s.settings.disciplines ?? [];
  if (!s.settings.wishes || hasPairChoice(s)) return [...all];
  const counts = wishCounts(s);
  const wished = counts.filter((c) => c.wishes > 0);
  if (wished.length === 0) return [...all];
  // `sort` ist stabil: Gleichstand behält die Reihenfolge der Leitung.
  return wished.sort((a, b) => b.wishes - a.wishes).map((c) => c.id);
}

/** Freie Spielwahl pro Paar (#1644) ist eingeschaltet. */
export function hasPairChoice(s: TournamentSnapshot): boolean {
  return hasDisciplines(s) && s.settings.pairChoice === true && s.settings.mode !== 'local';
}

/** Die Disziplin eines Spieltags: reihum über die gewählten. Bei freier Spielwahl hat der Spieltag keine. */
export function disciplineOf(s: TournamentSnapshot, stage: number): string | null {
  if (hasPairChoice(s)) return null;
  const order = s.disciplineOrder ?? s.settings.disciplines ?? [];
  return hasDisciplines(s) && order.length > 0 ? order[stage % order.length]! : null;
}

/** Wunschliste eines Teilnehmers setzen. Ein Text bedeutet: abgelehnt. */
export function setWishes(s: TournamentSnapshot, playerId: string, ids: readonly string[]): string | null {
  if (!hasDisciplines(s) || !s.settings.wishes) return 'In diesem Turnier gibt es keine Wünsche.';
  if (s.phase !== 'signup') return 'Die Einschreibung ist beendet.';
  const allowed = new Set(s.settings.disciplines);
  if (!ids.every((id) => allowed.has(id))) return 'Diese Disziplin gibt es hier nicht.';
  s.wishes = { ...s.wishes, [playerId]: [...new Set(ids)] };
  return null;
}

/** Das Spiel einer Partie: die gewählte bei freier Spielwahl, sonst die Disziplin des Spieltags; null = noch offen oder keine. */
export function matchGame(s: TournamentSnapshot, match: TournamentMatch): string | null {
  return match.gameId ?? disciplineOf(s, match.stage);
}

/** Bei freier Spielwahl hat sich das Paar noch nicht auf ein Spiel festgelegt. */
export function needsPick(s: TournamentSnapshot, match: TournamentMatch): boolean {
  return hasPairChoice(s) && match.gameId === undefined;
}

/**
 * Ein Spieler wählt das Spiel seiner Partie (#1644). Wählen beide dasselbe, gilt es; wählen sie Verschiedenes, entscheidet
 * das Los (aus dem Seed, damit es sich nicht ändert). Bis dahin lässt sich die Wahl ändern. Ein Text bedeutet: abgelehnt.
 */
export function pickGame(s: TournamentSnapshot, match: TournamentMatch, side: 0 | 1, id: string): string | null {
  if (!hasPairChoice(s)) return 'In diesem Turnier wählt nicht jedes Paar sein Spiel.';
  if (match.status !== 'open') return 'Diese Partie ist gerade nicht spielbar.';
  if (match.gameId !== undefined) return 'Das Spiel steht schon fest.';
  if (!s.settings.disciplines?.includes(id)) return 'Dieses Spiel gibt es hier nicht.';
  const picks: [string | null, string | null] = match.picks ?? [null, null];
  picks[side] = id;
  match.picks = picks;
  const [a, b] = picks;
  if (a && b) match.gameId = a === b ? a : seededShuffle([a, b], `${s.seed}/spielwahl/${match.id}`)[0]!;
  return null;
}
