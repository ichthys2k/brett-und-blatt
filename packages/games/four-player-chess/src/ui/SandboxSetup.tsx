import { useEffect, useState } from 'react';
import { COLORS, type Color, type Piece } from '../rules';
import { COLOR_NAMES, newGame, onBoard } from '../legacy/engine';
import { decodePosition, encodePosition, playingColors, validatePosition } from '../position';
import { TINTS } from './bilder';

const GLYPHS: Record<Piece['t'], string> = { K: '♚︎', Q: '♛︎', R: '♜︎', B: '♝︎', N: '♞︎', P: '♟︎' };
const NAMES: Record<Piece['t'], string> = { K: 'König', Q: 'Dame', R: 'Turm', B: 'Läufer', N: 'Springer', P: 'Bauer' };
const TYPES: Piece['t'][] = ['K', 'Q', 'R', 'B', 'N', 'P'];
/** Farbe eines Steins im Editor: eine der vier Farben oder grau (tot – ein Hindernis). */
type Hue = Color | 'x';
const HUES: Hue[] = [...COLORS, 'x'];
const HUE_NAMES: Record<Hue, string> = { ...COLOR_NAMES, x: 'Grau' };
const tint = (hue: Hue) => (hue === 'x' ? TINTS.dead : TINTS[hue]);

const START = encodePosition(newGame().board, 'r');

/**
 * Sandbox: Eine Stellung selbst aufbauen – jede Figur beliebig setzen – und von dort aus spielen.
 * Schreibt die geprüfte Stellung in die verborgene Option `position` (nur am eigenen Gerät).
 */
export function SandboxSetup({ options, setOption }: { options: Record<string, string>; seats: number; setOption: (id: string, value: string) => void }) {
  const mode = options.mode === 'teams' ? 'teams' : 'ffa';
  const promo = options.promotion === 'queen' ? 'queen' : 'any';
  const [code, setCode] = useState(options.position || START);
  const [hue, setHue] = useState<Hue>('r');
  const [type, setType] = useState<Piece['t'] | null>('P');

  const { board, turn } = decodePosition(code);
  // Fehler hängen von der Spielart ab, die man oben noch umstellen kann – deshalb bei jedem Zeichnen neu prüfen.
  const error = validatePosition(code, mode, promo);
  const isStart = code === START;
  const writes = (next: string) => setCode(next);
  // Die Option gilt nur für gültige, selbst aufgebaute Stellungen – auch wenn man oben Spielart oder Umwandlung ändert.
  const wanted = !isStart && !error ? code : '';
  const current = options.position ?? '';
  useEffect(() => {
    if (current !== wanted) setOption('position', wanted);
  }, [current, wanted, setOption]);

  const tap = (sq: number) => {
    const next = board.slice();
    const here = next[sq];
    const piece: Piece | null = type ? (hue === 'x' ? { c: 'r', t: type, d: true } : { c: hue, t: type }) : null;
    const same = here && piece && here.t === piece.t && Boolean(here.d) === Boolean(piece.d) && (piece.d || here.c === piece.c);
    next[sq] = same ? null : piece;
    writes(encodePosition(next, turn));
  };

  const playing = playingColors(board);
  const rows: number[][] = Array.from({ length: 14 }, (_, r) => Array.from({ length: 14 }, (_, c) => r * 14 + c));

  return (
    <details className="rounded-2xl border border-line bg-surface p-4 shadow-sm" open={Boolean(options.position)}>
      <summary className="cursor-pointer font-medium text-fg">🧪 Sandbox: Stellung selbst aufbauen</summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm text-muted">
          Setze die Figuren, wie du sie brauchst, und spiele von dort aus weiter. Wer einen König hat, spielt mit; Figuren ohne König bleiben als graue Hindernisse stehen. Gilt nur für Partien an diesem Gerät.
        </p>
        <div className="fc-ed-palette" role="radiogroup" aria-label="Farbe der Figur">
          {HUES.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={hue === h} className={`fc-ed-pill bub-game-button ${hue === h ? 'fc-ed-on' : ''}`} onClick={() => setHue(h)}>
              <span className="fc-ed-dot" style={{ background: tint(h) }} aria-hidden="true" /> {HUE_NAMES[h]}
            </button>
          ))}
        </div>
        <div className="fc-ed-palette" role="radiogroup" aria-label="Figur zum Setzen">
          {TYPES.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} aria-label={NAMES[t]} className={`fc-ed-tool ${type === t ? 'fc-ed-on' : ''}`} onClick={() => setType(t)}>
              <span style={{ color: tint(hue) }}>{GLYPHS[t]}</span>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={type === null} aria-label="Figur entfernen" className={`fc-ed-tool ${type === null ? 'fc-ed-on' : ''}`} onClick={() => setType(null)}>
            ✖
          </button>
        </div>
        <div className="fc-ed-board" role="grid" aria-label="Stellung aufbauen">
          {rows.flat().map((sq) => {
            const r = Math.floor(sq / 14);
            const c = sq % 14;
            if (!onBoard(r, c)) return <span key={sq} className="fc-ed-off" aria-hidden="true" />;
            const p = board[sq];
            const name = `${String.fromCharCode(97 + c)}${14 - r}`;
            return (
              <button
                key={sq}
                type="button"
                role="gridcell"
                className={`fc-ed-sq ${(r + c) % 2 === 0 ? 'fc-ed-light' : 'fc-ed-dark'}`}
                aria-label={`${name}: ${p ? `${NAMES[p.t]} ${p.d ? 'grau' : COLOR_NAMES[p.c]}` : 'leer'}`}
                onClick={() => tap(sq)}
              >
                {p && <span style={{ color: tint(p.d ? 'x' : p.c) }}>{GLYPHS[p.t]}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-fg">Am Zug:</span>
          {COLORS.map((c) => (
            <button key={c} type="button" aria-pressed={turn === c} className={`fc-ed-pill bub-game-button ${turn === c ? 'fc-ed-on' : ''}`} onClick={() => writes(encodePosition(board, c))}>
              <span className="fc-ed-dot" style={{ background: TINTS[c] }} aria-hidden="true" /> {COLOR_NAMES[c]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="fc-ed-pill bub-game-button" onClick={() => writes(START)}>
            Grundstellung
          </button>
          <button type="button" className="fc-ed-pill bub-game-button" onClick={() => writes(encodePosition(new Array(196).fill(null), turn))}>
            Brett leeren
          </button>
        </div>
        <p className="text-sm text-muted">
          Dabei: {playing.length ? playing.map((c) => COLOR_NAMES[c]).join(', ') : 'niemand'}
          {playing.length < 4 && playing.length > 0 ? ` · nicht dabei (ohne König): ${COLORS.filter((c) => !playing.includes(c)).map((c) => COLOR_NAMES[c]).join(', ')}` : ''}
        </p>
        {!error && !isStart && <p className="text-sm text-fg">✅ {COLOR_NAMES[turn]} beginnt aus dieser Stellung.</p>}
        {error && (
          <p className="text-sm text-danger" role="alert">
            ⚠️ {error} – gespielt wird sonst die Grundstellung.
          </p>
        )}
      </div>
    </details>
  );
}
