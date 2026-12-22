import { isEvening, timeIsUp } from './evening';
import { hasDisciplines } from './disciplines';
import { calendarOf, type FormatContext } from './formats';
import { pairKey, seededShuffle, swissPairing } from './pairing';
import { isLocal } from './local-play';
import { DAY_MS, type TournamentMatch, type TournamentSettings, type TournamentSnapshot } from './types';

/**
 * Späteinstieg: Wer erst nach dem Start dazukommt, spielt ab den nächsten Runden mit.
 * - Schweizer System: ab der nächsten Auslosung; verpasste Runden zählen null Punkte.
 * - Bundesliga-Modus: gegen alle; wo möglich je kommender Spieltag eine Partie, der Rest auf einem Nachholspieltag.
 * - Spieleabend: nur kommende Spieltage, dafür werden die unberührten neu gesetzt; Verpasstes zählt null Punkte.
 * Baum- und Gruppenformen kennen keinen Späteinstieg.
 */

/** Kann diese Art Turnier überhaupt Nachzügler aufnehmen? */
export function supportsLateJoin(settings: Pick<TournamentSettings, 'format' | 'teamSize'>): boolean {
  return (settings.format === 'swiss' || settings.format === 'league') && settings.teamSize === undefined;
}

/** Der Spieltag läuft noch oder kommt noch: nicht gestartet (Turnierabend) bzw. Frist offen und noch etwas zu spielen. */
function ahead(s: TournamentSnapshot, stage: number, now: number): boolean {
  const info = s.stages[stage]!;
  if (isEvening(s)) return info.startedAt === undefined;
  if (!isLocal(s) && info.deadline <= now) return false;
  return s.matches.some((m) => m.stage === stage && !m.outcome);
}

/** Noch niemand hat mit dieser Partie zu tun gehabt. */
function untouched(m: TournamentMatch): boolean {
  return !m.outcome && (m.status === 'open' || m.status === 'waiting') && m.roomCode === null && m.field === undefined && m.gameId === undefined && m.picks === undefined && !m.readyAt.some((r) => r !== null) && !m.everReady.some(Boolean);
}

/** Gibt es für jemanden, der jetzt dazukommt, noch etwas zu spielen? Der Schalter der Leitung wird hier nicht geprüft. */
export function lateJoinPossible(s: TournamentSnapshot, now: number): boolean {
  if (s.phase !== 'running' || !supportsLateJoin(s.settings) || timeIsUp(s, now)) return false;
  if (s.settings.format === 'swiss') return Math.max(...s.matches.map((m) => m.stage)) + 1 < s.stages.length;
  if (hasDisciplines(s)) return s.stages.some((_, i) => ahead(s, i, now));
  return true;
}

/**
 * Setzt die Partien eines Nachzüglers an. Er steht schon in `s.players`. Im Schweizer System ist nichts zu tun:
 * Die nächste Auslosung nimmt ihn mit.
 */
export function seatLatePlayer(ctx: FormatContext, id: string): void {
  if (ctx.s.settings.format !== 'league') return;
  if (hasDisciplines(ctx.s)) redrawEvening(ctx, id);
  else catchUp(ctx, id);
  // `currentStage` sucht die erste offene Partie in der Liste; darum wieder nach Spieltagen ordnen (stabil).
  ctx.s.matches.sort((a, b) => a.stage - b.stage);
}

function addMatch(ctx: FormatContext, matchId: string, stage: number, a: string, b: string): void {
  const startsAt = ctx.s.stages[stage]?.startsAt;
  const waiting = !isLocal(ctx.s) && startsAt !== undefined && startsAt > ctx.now();
  ctx.s.matches.push(ctx.newMatch(matchId, stage, null, [{ player: a }, { player: b }], waiting ? 'waiting' : 'open'));
}

function catchUp(ctx: FormatContext, id: string): void {
  const s = ctx.s;
  const now = ctx.now();
  const others = s.players.filter((p) => p.id !== id && !p.withdrawn).map((p) => p.id);
  // Hin- und gegebenenfalls Rückrunde; die Rückrunde tauscht das Heimrecht.
  let open: [string, string][] = others.map((other) => [id, other]);
  if (s.settings.returnRound) open = [...open, ...others.map((other): [string, string] => [other, id])];
  let n = 0;
  const next = (stage: number, [a, b]: [string, string]) => addMatch(ctx, `t${stage}-n${id}-${n++}`, stage, a, b);
  // Je kommendem Spieltag eine Partie, zuerst gegen jemanden, der dort frei ist.
  for (let stage = 0; stage < s.stages.length && open.length > 0; stage++) {
    if (s.stages[stage]!.catchUp || !ahead(s, stage, now)) continue;
    const load = (player: string) => s.matches.filter((m) => m.stage === stage && m.slots.some((slot) => slot.player === player)).length;
    const loads = open.map(([a, b]) => load(a === id ? b : a));
    const pick = loads.indexOf(Math.min(...loads));
    next(stage, open[pick]!);
    open.splice(pick, 1);
  }
  if (open.length === 0) return;
  const last = s.stages.length - 1;
  let stage = last;
  const reusable = s.stages[last]!.catchUp && (isEvening(s) ? s.stages[last]!.startedAt === undefined : isLocal(s) || s.stages[last]!.deadline > now);
  if (!reusable) {
    const step = calendarOf(s)?.step ?? s.settings.days * DAY_MS;
    stage = s.stages.length;
    s.stages.push({ kind: 'league', round: stage + 1, catchUp: true, deadline: isEvening(s) ? 0 : Math.max(s.stages[last]!.deadline, now) + step });
  }
  for (const pair of open) next(stage, pair);
}

function redrawEvening(ctx: FormatContext, id: string): void {
  const s = ctx.s;
  const now = ctx.now();
  const stages = s.stages.map((_, i) => i).filter((i) => ahead(s, i, now));
  const fresh = stages.filter((i) => s.matches.filter((m) => m.stage === i).every(untouched));
  s.matches = s.matches.filter((m) => !fresh.includes(m.stage));
  const active = s.players.filter((p) => !p.withdrawn).map((p) => p.id);
  const played = new Set<string>();
  for (const m of s.matches) {
    const [a, b] = [m.slots[0].player, m.slots[1].player];
    if (a && b) played.add(pairKey(a, b));
  }
  const plan = stages.map((stage) => {
    // Angefangene Spieltage bleiben, wie sie sind; nur wer dort frei ist, spielt gegen den Neuen.
    const busy = new Set(s.matches.filter((m) => m.stage === stage).flatMap((m) => m.slots.map((slot) => slot.player)));
    const free = active.filter((p) => !busy.has(p));
    return { stage, free: fresh.includes(stage) || free.includes(id) ? free : [] };
  });
  // Runde für Runde zu paaren kann in eine Wiederholung laufen; darum ein paar Auslosungen probieren und die beste nehmen.
  let best: { repeats: number; rounds: { stage: number; pairs: [string, string][] }[] } | null = null;
  for (let attempt = 0; attempt < 200 && (best === null || best.repeats > 0); attempt++) {
    const seen = new Set(played);
    const satOut = new Set<string>();
    let repeats = 0;
    const rounds = plan.map(({ stage, free }) => {
      const { pairs, bye } = swissPairing(seededShuffle(free, `${s.seed}/spaet/${id}/${stage}/${attempt}`), seen, satOut);
      if (bye) satOut.add(bye);
      for (const [a, b] of pairs) {
        if (seen.has(pairKey(a, b))) repeats++;
        seen.add(pairKey(a, b));
      }
      return { stage, pairs };
    });
    if (best === null || repeats < best.repeats) best = { repeats, rounds };
  }
  let n = 0;
  for (const { stage, pairs } of best!.rounds) for (const [a, b] of pairs) addMatch(ctx, `t${stage}-n${id}-${n++}`, stage, a, b);
}
