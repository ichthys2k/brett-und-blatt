import { useState } from 'react';
import { START_FEN, validateFen } from '../rules';
import { PgnSetup } from './PgnSetup';

/** Figur auf dem Editor-Brett: Kleinbuchstabe = Schwarz, Großbuchstabe = Weiß (wie im FEN-Text). */
type Cell = string | null;

const GLYPHS: Record<string, string> = { k: '♚︎', q: '♛︎', r: '♜︎', b: '♝︎', n: '♞︎', p: '♟︎' };
const NAMES: Record<string, string> = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
const PALETTE = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p'];

const pieceLabel = (ch: string) => `${ch === ch.toUpperCase() ? 'weiße' : 'schwarze'}${ch.toLowerCase() === 'q' ? '' : 'r'} ${NAMES[ch.toLowerCase()]}`;

function boardFromFen(fen: string): Cell[] {
  const cells: Cell[] = [];
  for (const ch of fen.split(' ')[0] ?? '') {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') for (let i = 0; i < Number(ch); i++) cells.push(null);
    else cells.push(ch);
  }
  return cells.length === 64 ? cells : boardFromFen(START_FEN);
}

/** Rochaderechte, die zur Stellung passen (König und Turm auf ihren Ausgangsfeldern). */
function possibleCastling(board: Cell[]): string {
  let rights = '';
  if (board[60] === 'K' && board[63] === 'R') rights += 'K';
  if (board[60] === 'K' && board[56] === 'R') rights += 'Q';
  if (board[4] === 'k' && board[7] === 'r') rights += 'k';
  if (board[4] === 'k' && board[0] === 'r') rights += 'q';
  return rights;
}

function toFen(board: Cell[], turn: 'w' | 'b', castling: string): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const cell = board[r * 8 + c];
      if (!cell) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += cell;
      }
    }
    rows.push(row + (empty || ''));
  }
  const rights = possibleCastling(board)
    .split('')
    .filter((ch) => castling.includes(ch))
    .join('');
  return `${rows.join('/')} ${turn} ${rights || '-'} - 0 1`;
}

/**
 * Sandbox: Eine Stellung selbst aufbauen – jede Figur beliebig setzen – und von dort aus spielen.
 * Schreibt die geprüfte Stellung als FEN-Text in die verborgene Option `fen` (nur am eigenen Gerät).
 */
function PositionEditor({ options, setOption }: { options: Record<string, string>; setOption: (id: string, value: string) => void }) {
  const initial = options.fen || START_FEN;
  const parts = initial.split(' ');
  const [board, setBoard] = useState<Cell[]>(() => boardFromFen(initial));
  const [turn, setTurn] = useState<'w' | 'b'>(parts[1] === 'b' ? 'b' : 'w');
  const [castling, setCastling] = useState(parts[2] && parts[2] !== '-' ? parts[2] : possibleCastling(boardFromFen(initial)));
  const [tool, setTool] = useState<string>('P');
  const [fenText, setFenText] = useState(options.fen || '');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  /** Übernimmt eine neue Stellung: prüfen, anzeigen und – wenn gültig – in die Option schreiben. */
  const commit = (next: Cell[], nextTurn: 'w' | 'b', nextCastling: string) => {
    setBoard(next);
    setTurn(nextTurn);
    setCastling(nextCastling);
    const fen = toFen(next, nextTurn, nextCastling);
    setFenText(fen);
    try {
      const valid = validateFen(fen);
      setError(null);
      const isStart = valid.split(' ').slice(0, 4).join(' ') === START_FEN.split(' ').slice(0, 4).join(' ');
      setOption('fen', isStart ? '' : valid);
      setNote(isStart ? 'Grundstellung – gespielt wird ganz normal.' : `${nextTurn === 'w' ? 'Weiß' : 'Schwarz'} beginnt aus dieser Stellung.`);
    } catch (e) {
      setOption('fen', '');
      setNote(null);
      setError(e instanceof Error ? e.message : 'Ungültige Stellung.');
    }
  };

  const tap = (i: number) => {
    const next = board.slice();
    next[i] = tool === '' || next[i] === tool ? null : tool;
    commit(next, turn, castling);
  };

  const importFen = (text: string) => {
    setFenText(text);
    const value = text.trim();
    if (!value) return;
    try {
      const fen = validateFen(value);
      const f = fen.split(' ');
      commit(boardFromFen(fen), f[1] === 'b' ? 'b' : 'w', f[2] === '-' ? '' : (f[2] ?? ''));
      setFenText(text);
    } catch (e) {
      setOption('fen', '');
      setNote(null);
      setError(e instanceof Error ? e.message : 'Ungültige Stellung.');
    }
  };

  const possible = possibleCastling(board);
  const rightsLabels: Record<string, string> = { K: 'Weiß kurz', Q: 'Weiß lang', k: 'Schwarz kurz', q: 'Schwarz lang' };

  return (
    <details className="rounded-2xl border border-line bg-surface p-4 shadow-sm" open={Boolean(options.fen)}>
      <summary className="cursor-pointer font-medium text-fg">🧪 Sandbox: Stellung selbst aufbauen</summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm text-muted">
          Setze die Figuren, wie du sie brauchst, und spiele von dort aus weiter – um eine gesehene oder ausgedachte Lage nachzustellen und auszuprobieren. Gilt nur für Partien an diesem Gerät.
        </p>
        <div className="ch-ed-palette" role="radiogroup" aria-label="Figur zum Setzen">
          {PALETTE.map((ch) => (
            <button key={ch} type="button" role="radio" aria-checked={tool === ch} aria-label={pieceLabel(ch)} className={`ch-ed-tool ${tool === ch ? 'ch-ed-on' : ''}`} onClick={() => setTool(ch)}>
              <span className={ch === ch.toUpperCase() ? 'ch-ed-w' : 'ch-ed-b'}>{GLYPHS[ch.toLowerCase()]}</span>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={tool === ''} aria-label="Figur entfernen" className={`ch-ed-tool ${tool === '' ? 'ch-ed-on' : ''}`} onClick={() => setTool('')}>
            ✖
          </button>
        </div>
        <div className="ch-ed-board" role="grid" aria-label="Stellung aufbauen">
          {board.map((cell, i) => {
            const name = `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;
            return (
              <button
                key={i}
                type="button"
                role="gridcell"
                className={`ch-ed-sq ${(Math.floor(i / 8) + (i % 8)) % 2 === 0 ? 'ch-ed-light' : 'ch-ed-dark'}`}
                aria-label={`${name}: ${cell ? pieceLabel(cell) : 'leer'}`}
                onClick={() => tap(i)}
              >
                {cell && <span className={cell === cell.toUpperCase() ? 'ch-ed-w' : 'ch-ed-b'}>{GLYPHS[cell.toLowerCase()]}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-fg">Am Zug:</span>
          {(['w', 'b'] as const).map((side) => (
            <button key={side} type="button" aria-pressed={turn === side} className={`ch-ed-pill bub-game-button ${turn === side ? 'ch-ed-on' : ''}`} onClick={() => commit(board, side, castling)}>
              {side === 'w' ? 'Weiß' : 'Schwarz'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium text-fg">Rochade noch erlaubt:</span>
          {(['K', 'Q', 'k', 'q'] as const).map((ch) => (
            <label key={ch} className={possible.includes(ch) ? 'text-fg' : 'text-muted'}>
              <input
                type="checkbox"
                disabled={!possible.includes(ch)}
                checked={possible.includes(ch) && castling.includes(ch)}
                onChange={(e) => commit(board, turn, e.target.checked ? castling + ch : castling.replace(ch, ''))}
              />{' '}
              {rightsLabels[ch]}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ch-ed-pill bub-game-button" onClick={() => commit(boardFromFen(START_FEN), 'w', 'KQkq')}>
            Grundstellung
          </button>
          <button type="button" className="ch-ed-pill bub-game-button" onClick={() => commit(Array<Cell>(64).fill(null), 'w', '')}>
            Brett leeren
          </button>
        </div>
        <label className="block text-sm text-muted">
          Stellung als Text (FEN) – zum Einfügen aus anderen Programmen oder zum Weitergeben
          <input
            className="mt-1 w-full rounded-xl border border-line bg-bg p-2 font-mono text-sm text-fg"
            value={fenText}
            onChange={(e) => importFen(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            spellCheck={false}
            aria-label="Stellung als FEN-Text"
          />
        </label>
        {note && !error && <p className="text-sm text-fg">✅ {note}</p>}
        {error && (
          <p className="text-sm text-danger" role="alert">
            ⚠️ {error} – gespielt wird sonst die Grundstellung.
          </p>
        )}
      </div>
    </details>
  );
}

/** Einrichtung für Schach: Sandbox-Stellung und PGN-Partie fortsetzen. */
export function SandboxSetup(props: { options: Record<string, string>; seats: number; setOption: (id: string, value: string) => void }) {
  return (
    <div className="space-y-3">
      <PositionEditor options={props.options} setOption={props.setOption} />
      <PgnSetup {...props} />
    </div>
  );
}
