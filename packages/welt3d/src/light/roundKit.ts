/*
 * Runden-Rahmen `RoundKit` (Vorhaben #2107, A1 #2108): Lobby → Countdown → Runde → Ergebnis → nächste Runde, mehrere
 * Etappen je Runde, Teams und Teamsumme. Reine Logik ohne React, DOM und three.js (wie alles unter `welt3d/light`).
 *
 * Grundsätze:
 * - Die Phase ist eine **Funktion der Serverzeit** (kein Host nötig, Wiedereinstieg mitten in der Runde ist von selbst richtig).
 * - **Keine Ranglisten unter Kindern** (docs/jugendschutz.md): Es gibt eigene Zeit, Sterne und die Teamsumme. Nichts hier ordnet
 *   Menschen nach Leistung; Mitglieder stehen in Beitrittsreihenfolge, Teams werden nach Beitrittsreihenfolge verteilt.
 * - Ergebnisse sind Meldungen je (Runde, Etappe, Mitglied); die erste gültige Meldung zählt, Doppeltes und Ungültiges fällt weg.
 */

export type RoundPhase = 'lobby' | 'countdown' | 'run' | 'results';

export interface RoundStage {
  /** Kennung der Etappe (`a-z`, Ziffern, `-`), nur anhängen, nie umbenennen. */
  id: string;
  /** Kurzer Name für Banner und Vorleser. */
  label: string;
  /** Vorlauf mit Countdown. */
  countdownMs: number;
  /** Dauer der Etappe (Höchstzeit). */
  runMs: number;
  /** Ergebnisanzeige nach der Etappe. */
  resultsMs: number;
}

export interface RoundPlan {
  stages: readonly RoundStage[];
  /** Zeit des Wartens in der Lobby vor Runde 0 (nur wenn die Runde nicht sofort beginnt). Standard 0. */
  lobbyMs?: number;
}

export interface RoundInfo {
  /** Laufende Nummer der Runde (alle Etappen einmal), ab 0. */
  round: number;
  /** Index der Etappe in `plan.stages`. */
  stage: number;
  stageId: string;
  phase: RoundPhase;
  /** Zeit seit Beginn der Phase und bis zu ihrem Ende (in der Lobby bis zum ersten Countdown). */
  phaseMs: number;
  remainingMs: number;
  /** Zeit seit dem Start der Etappe (0 vor ihr, `runMs` danach). */
  runMs: number;
  /** Fortlaufende Nummer über alle Runden (`round * stages + stage`), nützlich als Schlüssel. */
  slot: number;
}

export function stageDurationMs(s: RoundStage): number {
  return s.countdownMs + s.runMs + s.resultsMs;
}

export function roundDurationMs(plan: RoundPlan): number {
  return plan.stages.reduce((n, s) => n + stageDurationMs(s), 0);
}

/** Prüft einen Plan; wirft bei Unsinn (leer, doppelte Kennung, nicht endliche oder negative Zeiten). */
export function assertRoundPlan(plan: RoundPlan): void {
  if (plan.stages.length === 0) throw new Error('RoundPlan: mindestens eine Etappe');
  const seen = new Set<string>();
  for (const s of plan.stages) {
    if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(s.id)) throw new Error(`RoundPlan: ungültige Kennung ${s.id}`);
    if (seen.has(s.id)) throw new Error(`RoundPlan: doppelte Kennung ${s.id}`);
    seen.add(s.id);
    for (const v of [s.countdownMs, s.runMs, s.resultsMs]) {
      if (!Number.isFinite(v) || v < 0) throw new Error(`RoundPlan: Zeit in ${s.id} ungültig`);
    }
    if (s.runMs <= 0) throw new Error(`RoundPlan: runMs in ${s.id} muss > 0 sein`);
  }
  if (plan.lobbyMs !== undefined && (!Number.isFinite(plan.lobbyMs) || plan.lobbyMs < 0)) throw new Error('RoundPlan: lobbyMs ungültig');
}

/**
 * Phase zur (Server-)Zeit. `originMs` verschiebt den Beginn (Einzelspiel: Zeitpunkt des Betretens). Vor `originMs + lobbyMs`
 * ist Lobby (Runde 0, Etappe 0); danach läuft der Plan im Kreis.
 */
export function roundAt(plan: RoundPlan, serverMs: number, originMs = 0): RoundInfo {
  const lobby = plan.lobbyMs ?? 0;
  const t = Number.isFinite(serverMs) ? serverMs - originMs : 0;
  const first = plan.stages[0]!;
  if (t < lobby) {
    return { round: 0, stage: 0, stageId: first.id, phase: 'lobby', phaseMs: Math.max(0, t), remainingMs: lobby - Math.max(0, t), runMs: 0, slot: 0 };
  }
  const total = roundDurationMs(plan);
  const since = t - lobby;
  const round = Math.floor(since / total);
  let rest = since - round * total;
  for (let i = 0; i < plan.stages.length; i++) {
    const s = plan.stages[i]!;
    const slot = round * plan.stages.length + i;
    if (rest < s.countdownMs) return { round, stage: i, stageId: s.id, phase: 'countdown', phaseMs: rest, remainingMs: s.countdownMs - rest, runMs: 0, slot };
    rest -= s.countdownMs;
    if (rest < s.runMs) return { round, stage: i, stageId: s.id, phase: 'run', phaseMs: rest, remainingMs: s.runMs - rest, runMs: rest, slot };
    rest -= s.runMs;
    if (rest < s.resultsMs) return { round, stage: i, stageId: s.id, phase: 'results', phaseMs: rest, remainingMs: s.resultsMs - rest, runMs: s.runMs, slot };
    rest -= s.resultsMs;
  }
  // Rundungsfall am Ende des Kreises: wie der Anfang der nächsten Runde.
  return roundAt(plan, serverMs + 1, originMs);
}

/** Ansagetext über der Bühne („3“, „Los!“, „Etappe zu Ende · nächste in 4 s“); leer, wenn nichts anzusagen ist. */
export function roundBannerText(plan: RoundPlan, info: RoundInfo): string {
  const stage = plan.stages[info.stage]!;
  const secs = Math.max(1, Math.ceil(info.remainingMs / 1000));
  const many = plan.stages.length > 1;
  if (info.phase === 'lobby') return `Warten auf Mitspieler · Start in ${secs} s`;
  if (info.phase === 'countdown') return secs <= 3 ? String(secs) : many ? `${stage.label} · Start in ${secs} s` : `Start in ${secs} s`;
  if (info.phase === 'run') return info.runMs < 1200 ? 'Los!' : '';
  return `${many ? `${stage.label} zu Ende` : 'Runde zu Ende'} · weiter in ${secs} s`;
}

/* ---- Teams ---- */

export interface RoundTeam {
  id: string;
  label: string;
}

export const DEFAULT_TEAMS: readonly RoundTeam[] = [
  { id: 'rot', label: 'Rot' },
  { id: 'blau', label: 'Blau' },
  { id: 'gruen', label: 'Grün' },
  { id: 'gelb', label: 'Gelb' },
];

/**
 * Verteilt Mitglieder reihum auf Teams, streng nach Beitrittsreihenfolge (nie nach Zeit oder Können). Gleiche Eingabe gibt
 * dieselbe Verteilung; wer später dazukommt, ändert keinen früheren Platz. Mit `teamCount = 1` (oder 0) gibt es ein Team.
 */
export function assignTeams(memberIds: readonly string[], teamCount: number, teams: readonly RoundTeam[] = DEFAULT_TEAMS): Record<string, string> {
  const count = Math.max(1, Math.min(teams.length, Math.floor(Number.isFinite(teamCount) ? teamCount : 1)));
  const out: Record<string, string> = {};
  memberIds.forEach((id, i) => {
    out[id] = teams[i % count]!.id;
  });
  return out;
}

/* ---- Ergebnisse ---- */

export interface RoundReport {
  /** Mitglied, das fertig wurde. */
  by: string;
  /** Zeit seit Etappenbeginn; `null` bei Etappen ohne Zeit (z. B. nur Punkte). */
  ms: number | null;
  /** Punkte oder Sterne dieser Etappe, ≥ 0. */
  points: number;
  round: number;
  stage: string;
}

export interface RoundBoard {
  reports: RoundReport[];
}

export function createRoundBoard(): RoundBoard {
  return { reports: [] };
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;

/** Gültige Meldung? `maxMs` ist die Höchstzeit der Etappe. */
export function isValidRoundReport(r: unknown, maxMs: number): r is RoundReport {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const v = r as Record<string, unknown>;
  const msOk = v.ms === null || (typeof v.ms === 'number' && Number.isFinite(v.ms) && v.ms >= 0 && v.ms <= maxMs);
  return (
    isId(v.by) &&
    msOk &&
    typeof v.points === 'number' &&
    Number.isFinite(v.points) &&
    v.points >= 0 &&
    v.points <= 1_000_000 &&
    typeof v.round === 'number' &&
    Number.isInteger(v.round) &&
    v.round >= 0 &&
    typeof v.stage === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,31}$/.test(v.stage)
  );
}

/** Trägt eine Meldung ein; `true`, wenn sich etwas änderte. Je (Runde, Etappe, Mitglied) zählt die erste. Unbekannte Etappen fallen weg. */
export function addRoundReport(plan: RoundPlan, board: RoundBoard, report: RoundReport): boolean {
  const stage = plan.stages.find((s) => s.id === report.stage);
  if (!stage || !isValidRoundReport(report, stage.runMs)) return false;
  if (board.reports.some((r) => r.by === report.by && r.round === report.round && r.stage === report.stage)) return false;
  board.reports.push({ by: report.by, ms: report.ms === null ? null : Math.round(report.ms), points: Math.round(report.points), round: report.round, stage: report.stage });
  return true;
}

/** Übernimmt den Stand eines Mitspielers (Beitritt mitten in der Runde); nur Neues. */
export function mergeRoundReports(plan: RoundPlan, board: RoundBoard, reports: readonly unknown[]): boolean {
  let changed = false;
  for (const r of reports.slice(0, 4096)) {
    if (r && typeof r === 'object') changed = addRoundReport(plan, board, r as RoundReport) || changed;
  }
  return changed;
}

/** Meldungen einer Etappe in Meldereihenfolge der Mitglieder (`memberIds`), nie nach Leistung sortiert. */
export function stageReports(board: RoundBoard, round: number, stage: string): RoundReport[] {
  return board.reports.filter((r) => r.round === round && r.stage === stage);
}

export interface TeamStageResult {
  team: RoundTeam;
  /** Mitglieder in Beitrittsreihenfolge, mit ihrer Meldung (oder `null`, solange sie laufen). */
  members: { id: string; ms: number | null; points: number; done: boolean }[];
  /** Summe der Zeiten; `null`, solange nicht alle Mitglieder im Ziel sind (Zeit-Etappen). */
  sumMs: number | null;
  /** Summe der Punkte aller bisherigen Meldungen. */
  points: number;
  finished: number;
}

/**
 * Teamsumme einer Etappe. Teams stehen in der Reihenfolge von `teams`, Mitglieder in Beitrittsreihenfolge (`memberIds`);
 * Teams ohne Mitglieder entfallen. Es gibt bewusst weder Platz noch Sortierung nach Ergebnis.
 */
export function teamStageResults(
  board: RoundBoard,
  round: number,
  stage: string,
  memberIds: readonly string[],
  teamOf: Readonly<Record<string, string>>,
  teams: readonly RoundTeam[] = DEFAULT_TEAMS,
): TeamStageResult[] {
  const reports = stageReports(board, round, stage);
  const out: TeamStageResult[] = [];
  for (const team of teams) {
    const ids = memberIds.filter((id) => teamOf[id] === team.id);
    if (ids.length === 0) continue;
    const members = ids.map((id) => {
      const r = reports.find((x) => x.by === id);
      return { id, ms: r?.ms ?? null, points: r?.points ?? 0, done: Boolean(r) };
    });
    const finished = members.filter((m) => m.done).length;
    const timed = members.every((m) => m.done && m.ms !== null);
    out.push({
      team,
      members,
      sumMs: timed ? members.reduce((s, m) => s + (m.ms ?? 0), 0) : null,
      points: members.reduce((s, m) => s + m.points, 0),
      finished,
    });
  }
  return out;
}

/** Punkte je Team über alle Etappen und Runden (Gesamtstand der Party), in Reihenfolge von `teams`; keine Sortierung nach Stand. */
export function teamPointTotals(
  board: RoundBoard,
  teamOf: Readonly<Record<string, string>>,
  teams: readonly RoundTeam[] = DEFAULT_TEAMS,
): { team: RoundTeam; points: number }[] {
  return teams
    .map((team) => ({ team, points: board.reports.filter((r) => teamOf[r.by] === team.id).reduce((s, r) => s + r.points, 0) }))
    .filter((t) => Object.values(teamOf).includes(t.team.id));
}

/** Meldungen älterer Runden verwerfen, damit der Speicher bei langen Partien klein bleibt. */
export function pruneRoundBoard(board: RoundBoard, keepFromRound: number): void {
  board.reports = board.reports.filter((r) => r.round >= keepFromRound);
}

/* ---- Netz ---- */

export type RoundEvent = { type: 'round-report'; report: RoundReport };

export interface RoundSnapshot {
  reports: RoundReport[];
}

export function isValidRoundEvent(plan: RoundPlan, event: unknown): event is RoundEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (ev.type !== 'round-report' || !ev.report || typeof ev.report !== 'object') return false;
  const stage = plan.stages.find((s) => s.id === (ev.report as Record<string, unknown>).stage);
  return Boolean(stage) && isValidRoundReport(ev.report, stage!.runMs);
}

export function applyRoundEvent(plan: RoundPlan, board: RoundBoard, event: RoundEvent): boolean {
  return addRoundReport(plan, board, event.report);
}

/* ---- Vertragsprüfung ---- */

export interface RoundKitCheck {
  name: string;
  run: () => void;
}

/** Prüfungen für den Plan einer Welt: `for (const c of roundKitContractChecks(plan)) it(c.name, c.run)`. */
export function roundKitContractChecks(plan: RoundPlan): RoundKitCheck[] {
  const fail = (m: string): never => {
    throw new Error(m);
  };
  return [
    { name: 'Plan ist gültig', run: () => assertRoundPlan(plan) },
    {
      name: 'Phasen folgen lückenlos aufeinander, Zeiten laufen vorwärts',
      run: () => {
        const total = roundDurationMs(plan) * 2 + (plan.lobbyMs ?? 0);
        const order: RoundPhase[] = ['lobby', 'countdown', 'run', 'results'];
        let last = -1;
        let lastSlot = 0;
        for (let t = 0; t < total; t += 250) {
          const i = roundAt(plan, t);
          const rank = order.indexOf(i.phase);
          if (i.slot < lastSlot) fail(`Etappe springt zurück bei ${t}`);
          if (i.slot === lastSlot && rank < last && i.phase !== 'countdown') fail(`Phase springt zurück bei ${t}`);
          if (i.remainingMs <= 0 || i.remainingMs > Math.max(i.phaseMs + i.remainingMs, 1)) fail(`Restzeit unstimmig bei ${t}`);
          last = i.slot === lastSlot ? rank : -1;
          lastSlot = i.slot;
        }
      },
    },
    {
      name: 'Neubeitritt ändert nichts: gleiche Zeit gibt gleiche Phase, Verschiebung um eine Rundenlänge ändert nur die Rundennummer',
      run: () => {
        const len = roundDurationMs(plan);
        const a = roundAt(plan, 12_345 + (plan.lobbyMs ?? 0));
        const b = roundAt(plan, 12_345 + (plan.lobbyMs ?? 0) + len);
        if (a.phase !== b.phase || a.stage !== b.stage || b.round !== a.round + 1) fail('Takt nicht periodisch');
      },
    },
    {
      name: 'Teams: Verteilung nach Beitrittsreihenfolge, stabil beim Hinzukommen',
      run: () => {
        const ids = ['a', 'b', 'c', 'd', 'e'];
        const t3 = assignTeams(ids, 2);
        const more = assignTeams([...ids, 'f'], 2);
        for (const id of ids) if (t3[id] !== more[id]) fail('Späterer Beitritt änderte ein früheres Team');
      },
    },
    {
      name: 'Ergebnisse: Doppelte, Ungültige und unbekannte Etappen fallen weg; keine Sortierung nach Leistung',
      run: () => {
        const stage = plan.stages[0]!;
        const board = createRoundBoard();
        const ok = addRoundReport(plan, board, { by: 'b', ms: 900, points: 1, round: 0, stage: stage.id });
        if (!ok) fail('gültige Meldung abgelehnt');
        if (addRoundReport(plan, board, { by: 'b', ms: 100, points: 9, round: 0, stage: stage.id })) fail('Doppelte angenommen');
        if (addRoundReport(plan, board, { by: 'a', ms: -1, points: 0, round: 0, stage: stage.id })) fail('negative Zeit angenommen');
        if (addRoundReport(plan, board, { by: 'a', ms: 1, points: 0, round: 0, stage: 'gibt-es-nicht' })) fail('unbekannte Etappe angenommen');
        addRoundReport(plan, board, { by: 'a', ms: 100, points: 0, round: 0, stage: stage.id });
        const res = teamStageResults(board, 0, stage.id, ['b', 'a'], assignTeams(['b', 'a'], 1));
        if (res[0]!.members.map((m) => m.id).join() !== 'b,a') fail('Mitglieder nicht in Beitrittsreihenfolge');
      },
    },
  ];
}
