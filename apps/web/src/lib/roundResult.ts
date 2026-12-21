import type { ResultCardData, TeamMember } from '@brett-und-blatt/hud/light';
import { teamTotal } from '@brett-und-blatt/hud/light';
import { teamStageResults, teamPointTotals, type RoundBoard, type RoundPlan, type RoundTeam } from '@brett-und-blatt/welt3d/light';

/*
 * Ergebnisanzeige für mehrstufige Runden (A1 #2108): macht aus dem Runden-Rahmen die Daten der `ResultCard`.
 * Eigene Zeit steht oben, darunter je Team die Teamsumme der Etappe und – bei mehreren Etappen – der Punktestand je Team.
 * Namen stehen alphabetisch, nie nach Leistung; es gibt keine Platzierung (Leitplanke „keine Ranglisten unter Kindern“).
 */

export interface RoundResultInput {
  plan: RoundPlan;
  board: RoundBoard;
  round: number;
  stage: string;
  /** Mitglieder in Beitrittsreihenfolge mit Anzeigenamen. */
  members: readonly { id: string; name: string }[];
  teamOf: Readonly<Record<string, string>>;
  teams: readonly RoundTeam[];
  me: string;
  title?: string;
}

export function roundResultCard(input: RoundResultInput): Omit<ResultCardData, 'bestMs' | 'newBest' | 'bestText'> {
  const { plan, board, round, stage, members, teamOf, teams, me } = input;
  const label = plan.stages.find((s) => s.id === stage)?.label ?? stage;
  const ids = members.map((m) => m.id);
  const nameOf = new Map(members.map((m) => [m.id, m.id === me ? 'Du' : m.name]));
  const results = teamStageResults(board, round, stage, ids, teamOf, teams);
  const mine = results.find((r) => r.members.some((m) => m.id === me));
  const myMs = mine?.members.find((m) => m.id === me)?.ms ?? null;
  const asMembers = (r: (typeof results)[number]): TeamMember[] =>
    r.members.map((m) => ({ name: nameOf.get(m.id) ?? m.id, timeMs: m.ms })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const rows = plan.stages.length > 1 ? teamPointTotals(board, teamOf, teams).map((t) => ({ label: `Team ${t.team.label}`, value: `${t.points} Punkte` })) : [];
  return {
    title: input.title ?? `${label} geschafft`,
    timeMs: myMs,
    rows,
    team: mine && members.length > 1 ? { total: teamTotal(asMembers(mine)), members: asMembers(mine) } : null,
  };
}
