import { boardEligible, SEEK_ANY, type SeekMood, type SeekNoteView, type SeekSeats } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { findGame, games } from './registry';

/* Texte und Hilfen des Schwarzen Bretts (#65), gemeinsam für die Konsole (`console/ConsoleBoard.tsx`); seit #696 hier statt in `screens/Board.tsx`. */

export const MOODS: Record<SeekMood, { emoji: string; label: string }> = {
  relaxed: { emoji: '😌', label: 'Locker' },
  serious: { emoji: '🎯', label: 'Ernst' },
  kids: { emoji: '🧒', label: 'Mit Kindern' },
  learning: { emoji: '📚', label: 'Lernen' },
};

export const SEATS: Record<SeekSeats, string> = { any: 'egal', '2': 'zu zweit', '3-4': '3 bis 4', '5+': '5 oder mehr' };

export const ERRORS: Record<string, string> = {
  rate: 'Bitte einen Moment warten, bevor du es noch einmal versuchst.',
  name: 'Dein Name passt nicht – bitte ändere ihn in deinem Profil.',
  games: 'Dieses Spiel ist hier nicht möglich.',
  gone: 'Das Gesuch gibt es nicht mehr.',
  own: 'Deinem eigenen Gesuch kannst du nicht zustimmen.',
  party: 'Das geht nur, wenn du die Party leitest und noch Plätze frei sind.',
  unknown: 'Das hat nicht geklappt.',
  hello: 'Die Verbindung steht noch nicht.',
  message: 'Das hat nicht geklappt.',
};

/** Spiele, die man zu mehreren online und ohne privaten Tisch spielen kann (nur sie stehen auf dem Brett zur Wahl; dieselbe Regel wie auf dem Server). */
export const BOARD_GAMES = games.filter(boardEligible).sort((a, b) => a.name.localeCompare(b.name, 'de'));

export const gameLabel = (id: string): string => {
  if (id === SEEK_ANY) return 'Egal, überrascht mich';
  const info = findGame(id);
  return info ? `${info.emoji} ${info.name}` : id;
};

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Zettel passen zur Wahl der Spielerzahl, wenn sie „egal“ sagen oder dieselbe Größe nennen. */
export const matchesSeats = (note: SeekNoteView, wanted: SeekSeats): boolean => wanted === 'any' || note.seats === 'any' || note.seats === wanted;

export function minutesLeft(note: SeekNoteView, now: number): string {
  const minutes = Math.max(0, Math.ceil((note.expiresAt - now) / 60_000));
  return minutes <= 1 ? 'noch eine Minute' : `noch ${minutes} Min.`;
}
