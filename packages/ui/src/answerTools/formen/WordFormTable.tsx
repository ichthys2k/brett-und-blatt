import { useMemo, useRef, useState } from 'react';
import type { FormCell, FormTable } from '@brett-und-blatt/engine';
import { CharacterKeys } from '../zeichen/CharacterKeys';
import { keyIntoField } from '../zeichen/insertKey';
import { cellRight, cellsOf, tableScore, type CellState } from './formTableModel';

const CELL_MAX = 40;
const STATE_TEXT: Readonly<Record<CellState, string>> = { empty: '', open: '', right: 'richtig', wrong: 'noch nicht richtig', shown: 'Lösung gezeigt' };

export interface WordFormTableProps {
  /** Teiltabellen aus `wordFormTables` (Engine). */
  tables: readonly FormTable[];
  /** Sprache für Sonderzeichen und Aussprache, z. B. `fr`. */
  language: string;
  /** Meldet einmal, wenn alle Zellen gelöst oder gezeigt sind. */
  onDone?: (right: number, total: number) => void;
}

/**
 * Formentabelle zum Ausfüllen (#2006): Eingabe je Zelle, geprüft beim Verlassen oder mit Enter, falsche Zellen bleiben änderbar. Die Leiste
 * darunter schreibt in die zuletzt gewählte Zelle; so geht es auch mit Steuerkreuz und A.
 */
export function WordFormTable({ tables, language, onDone }: WordFormTableProps) {
  const cells = useMemo(() => cellsOf(tables), [tables]);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, CellState>>({});
  const [active, setActive] = useState<string | null>(cells[0]?.key ?? null);
  const fields = useRef(new Map<string, HTMLInputElement>());
  const reported = useRef(false);
  const score = tableScore(cells, states);
  const current = cells.find((c) => c.key === active) ?? null;
  const fixed = (key: string): boolean => states[key] === 'right' || states[key] === 'shown';

  const update = (key: string, state: CellState): void => {
    const next = { ...states, [key]: state };
    setStates(next);
    const now = tableScore(cells, next);
    if (now.done && !reported.current) {
      reported.current = true;
      onDone?.(now.right, now.total);
    }
  };
  const check = (cell: FormCell): boolean => {
    const text = texts[cell.key]?.trim() ?? '';
    if (fixed(cell.key)) return true;
    const right = text !== '' && cellRight(text, cell);
    update(cell.key, text === '' ? 'empty' : right ? 'right' : 'wrong');
    return right;
  };
  const write = (key: string, text: string): void => {
    setTexts((t) => ({ ...t, [key]: text }));
    if (states[key] === 'wrong') setStates((s) => ({ ...s, [key]: 'open' }));
  };
  const next = (key: string): void => {
    const at = cells.findIndex((c) => c.key === key);
    const target = [...cells.slice(at + 1), ...cells.slice(0, at)].find((c) => !fixed(c.key));
    if (target) fields.current.get(target.key)?.focus();
  };

  return (
    <div className="bub-ft">
      {tables.map((t) => {
        const headed = t.columns.some(Boolean);
        return (
          <table key={t.title} className="bub-ft-table">
            <caption>{t.title}</caption>
            {headed && (
              <thead>
                <tr>
                  <td />
                  {t.columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {r.cells.map((c, i) =>
                    c ? (
                      <td key={c.key} data-state={states[c.key] ?? 'empty'}>
                        <input
                          ref={(el) => {
                            if (el) fields.current.set(c.key, el);
                            else fields.current.delete(c.key);
                          }}
                          className="bub-ft-input"
                          lang={language}
                          value={states[c.key] === 'shown' ? c.forms.join(' / ') : (texts[c.key] ?? '')}
                          readOnly={fixed(c.key)}
                          maxLength={CELL_MAX}
                          aria-label={`${c.label}${STATE_TEXT[states[c.key] ?? 'empty'] ? `, ${STATE_TEXT[states[c.key]!]}` : ''}`}
                          aria-invalid={states[c.key] === 'wrong'}
                          autoComplete="off"
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          onFocus={() => setActive(c.key)}
                          onChange={(e) => write(c.key, e.target.value)}
                          onBlur={(e) => {
                            // Der Wechsel zur Zeichenleiste darunter ist noch kein Verlassen der Zelle.
                            if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('.bub-ft-tools'))) check(c);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            if (check(c)) next(c.key);
                          }}
                        />
                        <span className="bub-ft-mark" aria-hidden="true">
                          {states[c.key] === 'right' ? '✓' : states[c.key] === 'wrong' ? '✗' : ''}
                        </span>
                      </td>
                    ) : (
                      <td key={`leer-${i}`}>–</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
      <div className="bub-ft-tools">
        <p className="bub-ft-status" role="status">
          {score.done ? `Fertig: ${score.right} von ${score.total} selbst gewusst.` : `${score.right} von ${score.total} richtig${current ? ` · Zelle: ${current.label}` : ''}`}
        </p>
        <CharacterKeys
          language={language}
          disabled={!current || fixed(current.key)}
          onKey={(key) => {
            if (!current) return;
            const el = fields.current.get(current.key) ?? null;
            write(current.key, keyIntoField(el, texts[current.key] ?? '', key, CELL_MAX).text);
          }}
        />
        <div className="bub-ft-actions">
          <button type="button" className="bub-game-button bub-game-primary" disabled={!current || fixed(current.key) || !(texts[current.key] ?? '').trim()} onClick={() => current && check(current) && next(current.key)}>
            Zelle prüfen
          </button>
          <button type="button" className="bub-game-button" disabled={!current || fixed(current.key)} onClick={() => current && update(current.key, 'shown')}>
            Lösung zeigen
          </button>
          <button
            type="button"
            className="bub-game-button"
            onClick={() => {
              setTexts({});
              setStates({});
              reported.current = false;
              setActive(cells[0]?.key ?? null);
            }}
          >
            Von vorn
          </button>
        </div>
      </div>
    </div>
  );
}
