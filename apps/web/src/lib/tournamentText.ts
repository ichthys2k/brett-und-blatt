import { tournamentCapabilities, type TournamentView } from '@brett-und-blatt/online';
import { useMemo } from 'react';
import { t } from '../i18n';
import { findGame } from './registry';
import type { useTournament } from './tournament';

/*
 * Texte und Ableitungen der Turnierseite (#646): Rundennamen, Fristen, Partie-Titel, Ergebnisse, Rechte. Aus
 * `screens/Tournament.tsx` herausgelöst, damit klassische Seite und Konsole dieselben Texte zeigen.
 */

export type Match = TournamentView['matches'][number];
export type Slot = Match['slots'][number];

export const GROUP_LETTERS = 'ABCDEFGHIJKLMNOP';

export function roundName(round: number): string {
  const names = ['tournament.final.name', 'tournament.semi', 'tournament.quarter', 'tournament.eighth', 'tournament.sixteenth'] as const;
  return t(names[round - 1] ?? 'tournament.sixteenth');
}

/** „Halbfinale 2“ aus der Kennung `k2-1`. */
export function koMatchName(id: string): string {
  if (id === 'k-3') return t('tournament.thirdPlace');
  if (id === 'gf') return t('tournament.grandFinal');
  if (id === 'gf2') return t('tournament.decider');
  if (id.startsWith('w') || id.startsWith('l')) {
    const [round, index] = id.slice(1).split('-').map(Number) as [number, number];
    return `${t(id.startsWith('w') ? 'tournament.upper' : 'tournament.lower')} ${round}.${index + 1}`;
  }
  const [round, index] = id.slice(1).split('-').map(Number) as [number, number];
  return round === 1 ? roundName(1) : `${roundName(round)} ${index + 1}`;
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
}

/** Vor Ort (W-058 Stufe 1): Die Leitung trägt ein, es gibt keine Stichtage. */
export const isLocalView = (view: TournamentView) => view.settings.mode === 'local';

export const capsOf = (view: TournamentView) => tournamentCapabilities({ isLeader: view.isLeader, helperRole: view.helperRole, mayDelete: view.mayDelete, orgRoles: view.orgRoles, local: view.settings.mode === 'local' });
/** Wird ein Spielstand gezählt (Tore, Sätze, Punkte)? */
export const withScore = (view: TournamentView) => isLocalView(view) && view.settings.result !== undefined && view.settings.result !== 'winner';
/** Best of N (Stufe 3 Teil 5): Begegnungen über mehrere Partien, Stand in gewonnenen Partien. */
export const hasSeries = (view: TournamentView) => (view.settings.bestOf ?? 1) > 1 || (view.settings.bestOfKo ?? 1) > 1;

/** Turnierabend (Stufe 3): Minuten je Partie, die Leitung startet jede Runde. */
export const isEveningView = (view: TournamentView) => !isLocalView(view) && (view.settings.minutes ?? 0) > 0;

export function deadlineNote(view: TournamentView, ms: number): string {
  if (isLocalView(view)) return '';
  if (isEveningView(view)) return ms > 0 ? t('tournament.until', { time: clock(ms) }) : t('tournament.waitingStart');
  return t('tournament.deadline', { date: formatDate(ms) });
}

/** Kurz für Spalten im Baum: Datum oder am Turnierabend die Uhrzeit. */
export function deadlineShort(view: TournamentView, ms: number): string {
  if (isEveningView(view)) return ms > 0 ? clock(ms) : '–';
  return formatDate(ms);
}

/** Spieleabend (Stufe 3 Teil 2): Name einer Disziplin – online ein Spiel, vor Ort ein freier Name. */
export function disciplineName(view: TournamentView, id: string): string {
  if (isLocalView(view)) return id;
  const game = findGame(id);
  return game ? `${game.emoji} ${game.name}` : id;
}

/** Die Disziplin eines Spieltags; null ohne Spieleabend. */
export function disciplineOfStage(view: TournamentView, stage: number): string | null {
  // Bei freier Spielwahl (#1644) wählt jedes Paar selbst; der Spieltag hat keine feste Disziplin.
  return view.disciplines.length > 0 && view.settings.pairChoice !== true ? view.disciplines[stage % view.disciplines.length]!.id : null;
}

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export function fieldName(view: TournamentView, field: number): string {
  return t('tournament.field', { label: view.settings.fieldLabel ?? 'Tisch', n: field + 1 });
}

/** Remis nur, wenn die Leitung es erlaubt und die Form an dieser Stelle keinen Sieger braucht. */
export function drawAllowed(view: TournamentView, m: Match): boolean {
  return view.settings.draws === true && (m.group !== null || view.settings.format === 'swiss' || view.settings.format === 'league');
}

/** Alles, was die Teile der Seite gemeinsam brauchen. */
export function useLookup(view: TournamentView) {
  return useMemo(() => {
    const players = new Map(view.players.map((p) => [p.id, p]));
    const label = (id: string | null) => {
      const p = id ? players.get(id) : undefined;
      return p ? `${p.avatar} ${p.name}` : t('tournament.nobody');
    };
    const slotLabel = (slot: Slot) => {
      if (slot.player) return label(slot.player);
      const from = slot.from;
      if (!from) return t('tournament.nobody');
      if (from.kind === 'groupPlace') return t('tournament.from.group', { place: from.place + 1, group: GROUP_LETTERS[from.group]! });
      if (from.kind === 'bestThird') return t('tournament.from.bestThird', { n: from.rank + 1 });
      const source = view.matches.find((m) => m.id === from.match);
      if (source?.outcome) return t('tournament.nobody');
      return t(from.kind === 'winner' ? 'tournament.from.winner' : 'tournament.from.loser', { match: koMatchName(from.match) });
    };
    return { players, label, slotLabel };
  }, [view]);
}


export type Send = ReturnType<typeof useTournament>[1];

export function seriesNote(view: TournamentView): string {
  const all = view.settings.bestOf ?? 1;
  const ko = view.settings.bestOfKo;
  return ko && ko !== all ? t('tournament.seriesSplit', { all, ko }) : t('tournament.seriesAll', { n: all });
}

export function matchdayName(view: TournamentView, stage: number): string {
  const startsAt = view.stages[stage]?.startsAt;
  if (view.stages[stage]?.catchUp) return t('tournament.catchUpDay');
  if (startsAt === undefined) return t('tournament.matchday', { n: stage + 1 });
  return t('tournament.matchdayDate', { n: stage + 1, date: new Date(startsAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) });
}

export function matchTitle(view: TournamentView, m: Match): string {
  if (m.group !== null) return t('tournament.group', { name: GROUP_LETTERS[m.group]! });
  if (view.stages[m.stage]?.kind === 'swiss') return t('tournament.round', { n: m.stage + 1 });
  if (view.stages[m.stage]?.kind === 'league') {
    const discipline = m.gameId ?? disciplineOfStage(view, m.stage);
    return `${matchdayName(view, m.stage)}${discipline ? ` · ${disciplineName(view, discipline)}` : ''}`;
  }
  return koMatchName(m.id);
}

export function outcomeNote(m: Match): string | null {
  const o = m.outcome;
  if (!o) return null;
  if (o.bye) return t('tournament.bye');
  if (o.byLeader) return t('tournament.byLeader');
  if (o.draw) return t('tournament.draw');
  if (o.walkover) return o.winner === null ? t('tournament.bothLost') : t('tournament.walkover');
  return null;
}

export function printableMatches(view: TournamentView): Match[] {
  return view.matches.filter((m) => !m.outcome?.bye && !(m.status === 'done' && (!m.slots[0].player || !m.slots[1].player))).sort((a, b) => a.stage - b.stage);
}

export function stageTitle(view: TournamentView, index: number): string {
  const stage = view.stages[index];
  if (!stage) return '';
  if (stage.kind === 'group') return t('tournament.groups');
  if (stage.kind === 'league') return matchdayName(view, index);
  if (stage.kind === 'ko') return roundName(stage.round);
  return t('tournament.round', { n: stage.round });
}

export function resultText(m: Match): string {
  const o = m.outcome;
  if (!o) return '';
  if (o.score) return o.score.join(':');
  if (o.draw) return t('tournament.draw');
  return o.winner === null ? '–' : o.winner === 0 ? '1:0' : '0:1';
}

