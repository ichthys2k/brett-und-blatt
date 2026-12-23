/** Reizen und Ansagen: gemeinsame Bedienung für den normalen und den ruhigen Tisch (Steuerkreuz + A und Finger). */
import { useEffect, useState } from 'react';
import { SKAT_BASE_VALUES, type SkatDeclaration, type SkatGameType, type SkatMove } from '../rules.js';
import { announcementOf, bidValues, declarableGames, declareChoices, type SkatAnnouncement } from './choices.js';

const GAME_TYPE_NAMES: Record<SkatGameType, string> = { grand: 'Grand', null: 'Null', C: 'Kreuz', S: 'Pik', H: 'Herz', D: 'Karo' };

const ANNOUNCEMENT_NAMES: Record<SkatAnnouncement, string> = { plain: 'Ohne Zusatz', schneider: 'Schneider', schwarz: 'Schwarz', ouvert: 'Ouvert' };

export function formatGameTypeName(type: SkatGameType): string {
  return GAME_TYPE_NAMES[type];
}

export function formatDeclaration(decl: SkatDeclaration): string {
  let text = formatGameTypeName(decl.gameType);
  if (decl.hand) text += ' Hand';
  if (decl.ouvert) text += ' Ouvert';
  if (decl.schneider) text += ' Schneider';
  if (decl.schwarz) text += ' Schwarz';
  return text;
}

const PRIMARY = 'px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary';
const SECONDARY = 'px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg text-sm font-medium bub-game-button';
const QUIET_PRIMARY = 'skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary';

interface ControlProps {
  legalMoves: readonly SkatMove[];
  onMove: (move: SkatMove) => void;
  /** Ruhiger Tisch des Märchenstammtischs. */
  quiet?: boolean;
  /** Vorschlag des Tipp-Knopfs: wird voreingestellt und markiert. */
  hint?: SkatMove | null;
}

/**
 * Reizwert sagen: voreingestellt ist der nächste Wert, mit − und + geht es durch alle höheren.
 * `turn` benennt die Gelegenheit, damit eine frühere Wahl nicht ins nächste Reizen wandert.
 */
export function BidControl({ legalMoves, onMove, quiet, turn, hint }: ControlProps & { turn: string }) {
  const values = bidValues(legalMoves);
  const [picked, setPicked] = useState<{ turn: string; value: number } | null>(null);
  const key = `${turn}:${values[0]}`;
  const hinted = hint?.type === 'bid' ? hint.value : null;
  useEffect(() => {
    if (hinted !== null) setPicked({ turn: key, value: hinted });
  }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  if (values.length === 0) return null;
  const index = Math.max(0, picked?.turn === key ? values.indexOf(picked.value) : 0);
  const value = values[index]!;
  // Nur `aria-disabled`: Ein abgeschalteter Knopf verlöre beim Controller den Fokus.
  const step = (by: -1 | 1, label: string, sign: string) => {
    const next = values[index + by];
    return (
      <button
        type="button"
        className={`skat-bid-step ${quiet ? 'skat-quiet-btn bub-game-button' : SECONDARY}`}
        aria-label={label}
        aria-disabled={next === undefined}
        onClick={() => {
          if (next !== undefined) setPicked({ turn: key, value: next });
        }}
      >
        {sign}
      </button>
    );
  };
  return (
    <div className="skat-bid" role="group" aria-label="Reizwert">
      {step(-1, 'Niedrigerer Reizwert', '−')}
      <button
        type="button"
        className={`skat-bid-say ${quiet ? QUIET_PRIMARY : PRIMARY}${value === hinted ? ' skat-hint' : ''}`}
        data-bub-autofocus={quiet ? 'quiet-bid' : undefined}
        aria-live="polite"
        onClick={() => {
          setPicked(null);
          onMove({ type: 'bid', value });
        }}
      >
        {value} sagen
      </button>
      {step(1, 'Höherer Reizwert', '+')}
    </div>
  );
}

/** Spiel ansagen: erst die Spielart, dann – soweit erlaubt – Schneider, Schwarz oder Ouvert. */
export function DeclareControl({ legalMoves, onMove, quiet, hint }: ControlProps) {
  const [game, setGame] = useState<SkatGameType>('grand');
  const [announcement, setAnnouncement] = useState<SkatAnnouncement>('plain');
  const hinted = hint?.type === 'declare' ? hint.declaration : null;
  useEffect(() => {
    if (!hinted) return;
    setGame(hinted.gameType);
    setAnnouncement(announcementOf(hinted));
  }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  const games = declarableGames(legalMoves);
  const gameType = games.includes(game) ? game : games[0];
  if (!gameType) return null;
  const choices = declareChoices(legalMoves, gameType);
  const chosen = choices.find((c) => c.id === announcement) ?? choices[0]!;
  // Eine Ansage gilt nur für die gewählte Spielart: Beim Wechsel beginnt man wieder ohne Zusatz.
  const pick = (g: SkatGameType) => {
    setGame(g);
    setAnnouncement('plain');
  };
  const chip = (pressed: boolean) =>
    quiet
      ? 'skat-quiet-chip bub-game-button'
      : `skat-chip rounded-lg border text-sm bub-game-button ${pressed ? 'border-amber-500 bg-amber-100 dark:bg-amber-900/40 font-bold' : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'}`;
  return (
    <div className={quiet ? 'skat-quiet-declare' : 'skat-declare'}>
      <div className={quiet ? 'skat-quiet-row' : 'grid grid-cols-3 gap-2'} role="group" aria-label="Spielart">
        {games.map((g) => (
          <button key={g} type="button" className={chip(g === gameType)} aria-pressed={g === gameType} onClick={() => pick(g)}>
            {formatGameTypeName(g)}
            {!quiet && <span className="block text-xs font-normal opacity-70 flat:hidden">Grundwert {SKAT_BASE_VALUES[g]}</span>}
          </button>
        ))}
      </div>
      {choices.length > 1 && (
        <div className={quiet ? 'skat-quiet-row' : 'flex flex-wrap gap-2'} role="group" aria-label="Zusätzliche Ansage">
          {choices.map((c) => (
            <button key={c.id} type="button" className={chip(c.id === chosen.id)} aria-pressed={c.id === chosen.id} onClick={() => setAnnouncement(c.id)}>
              {ANNOUNCEMENT_NAMES[c.id]}
            </button>
          ))}
        </div>
      )}
      <button type="button" className={`${quiet ? QUIET_PRIMARY : `${PRIMARY} justify-self-start`}${hinted && chosen.move.declaration.gameType === hinted.gameType && chosen.id === announcementOf(hinted) ? ' skat-hint' : ''}`} data-bub-autofocus={quiet ? 'quiet-declare' : undefined} onClick={() => onMove(chosen.move)}>
        {formatDeclaration(chosen.move.declaration)} ansagen
      </button>
    </div>
  );
}
