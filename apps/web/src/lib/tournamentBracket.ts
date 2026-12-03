import type { TournamentView } from '@brett-und-blatt/online';
import { t } from '../i18n';
import { koMatchName, roundName, type Match, type Slot } from './tournamentText';

/*
 * Turnierbaum zum Drucken (#595): rechnet aus dem Turnierstand Spalten mit Paarungen, Ergebnissen und Siegern. Reine Funktion; die Druckansicht
 * (`components/TournamentPrint.tsx`) zeichnet sie. Gruppenspiele, Liga und Schweizer System haben keinen Baum.
 */

export interface BracketSide {
  /** Anzeigename oder Platzhalter („Sieger Halbfinale 1“). */
  name: string;
  winner: boolean;
  /** Spielstand dieser Seite, wenn das Turnier einen zählt. */
  score: string | null;
}

export interface BracketBox {
  id: string;
  /** Kurzer Titel der Partie („Halbfinale 2“, „Spiel um Platz 3“). */
  title: string;
  sides: [BracketSide, BracketSide];
  done: boolean;
}

export interface BracketColumn {
  key: string;
  label: string;
  boxes: BracketBox[];
}

export interface BracketTree {
  title: string;
  columns: BracketColumn[];
}

const isPlacement = (m: Match) => m.id.startsWith('c');

function box(m: Match, name: (slot: Slot) => string): BracketBox {
  const o = m.outcome;
  const side = (index: 0 | 1): BracketSide => ({ name: name(m.slots[index]), winner: !!o && !o.draw && o.winner === index, score: o?.score ? String(o.score[index]) : null });
  return { id: m.id, title: koMatchName(m.id), sides: [side(0), side(1)], done: !!o };
}

/** Partien ohne Freilos, bei dem niemand antritt (Lücken im Raster fallen weg). */
const visible = (m: Match): boolean => !(m.outcome?.bye && !m.slots[0].player && !m.slots[1].player);

/** Ob die Form einen Baum hat und er schon Partien enthält. */
export function hasBracket(view: TournamentView): boolean {
  return bracketTrees(view, () => '').length > 0;
}

/** Bäume des Turniers: K.-o. (mit Spiel um Platz 3 unter dem Finale) oder doppelter Baum (oberer, unterer, Finale). */
export function bracketTrees(view: TournamentView, name: (slot: Slot) => string): BracketTree[] {
  const format = view.settings.format;
  if (format === 'knockout' || format === 'world') {
    const columns: BracketColumn[] = [];
    view.stages.forEach((stage, index) => {
      if (stage.kind !== 'ko') return;
      const matches = view.matches.filter((m) => m.stage === index && !isPlacement(m) && visible(m));
      const main = matches.filter((m) => !m.thirdPlace);
      const third = matches.filter((m) => m.thirdPlace);
      if (main.length + third.length === 0) return;
      columns.push({ key: String(index), label: roundName(stage.round), boxes: [...main, ...third].map((m) => box(m, name)) });
    });
    return columns.length > 0 ? [{ title: t('tournament.bracket'), columns }] : [];
  }
  if (format === 'double') {
    const rounds = (prefix: 'w' | 'l'): BracketColumn[] => {
      const byRound = new Map<number, Match[]>();
      for (const m of view.matches) {
        if (!m.id.startsWith(prefix) || !visible(m)) continue;
        const round = Number(m.id.slice(1).split('-')[0]);
        byRound.set(round, [...(byRound.get(round) ?? []), m]);
      }
      return [...byRound.entries()].sort(([a], [b]) => a - b).map(([round, list]) => ({ key: `${prefix}${round}`, label: t('tournament.round', { n: round }), boxes: list.map((m) => box(m, name)) }));
    };
    const finals = view.matches.filter((m) => m.id === 'gf' || m.id === 'gf2').map((m) => box(m, name));
    const trees: BracketTree[] = [
      { title: t('tournament.upper'), columns: rounds('w') },
      { title: t('tournament.lower'), columns: rounds('l') },
      { title: t('tournament.finals'), columns: finals.length > 0 ? [{ key: 'f', label: t('tournament.finals'), boxes: finals }] : [] },
    ];
    return trees.filter((tree) => tree.columns.length > 0);
  }
  return [];
}
