import { useEffect, useRef, useState } from 'react';
import { checkRewriteStep, isRewriteFinal, MAX_REWRITE_LINES, rewriteProgressHint, rewriteStart, rewriteSubmitText, type RewriteAnswerTool } from '@brett-und-blatt/engine';
import { MathText } from '../../math/MathText';
import type { AnswerToolProps } from '../types';

/*
 * Termumformen (#1972): das Antwort-Werkzeug `umformen`. Das Kind schreibt Zeile für Zeile eine Umformung auf; jede Zeile wird gegen die letzte
 * richtige Zeile geprüft. Ein falscher Schritt bleibt rot markiert mit einem Hinweis stehen (die nächste Zeile baut auf der letzten richtigen
 * auf). Bei Gleichungen steht hinter einem Strich, was auf beiden Seiten gerechnet wurde („2x = 6 | −1“). Eine kleine Tastenreihe fügt die
 * Zeichen ein, die auf dem Handy mühsam sind. Steht die Endform da (x + 4 bzw. x = 3), gibt „Abgeben“ die gesuchte Zahl ab.
 */

export interface RewriteProps extends AnswerToolProps {
  autoFocus?: boolean;
}

export function Rewrite(props: RewriteProps) {
  return props.tool.kind === 'umformen' ? <Rewriter {...props} tool={props.tool} /> : null;
}

interface Row {
  text: string;
  op: string;
  ok: boolean;
  hint?: string;
}

const digit = (d: string) => ({ label: d, insert: d, aria: d });
const BASE_KEYS: readonly { label: string; insert: string; aria: string }[] = [
  digit('7'), digit('8'), digit('9'), { label: 'x', insert: 'x', aria: 'x' }, { label: '⌫', insert: '', aria: 'Zeichen löschen' },
  digit('4'), digit('5'), digit('6'), { label: '+', insert: ' + ', aria: 'plus' }, { label: '−', insert: ' − ', aria: 'minus' },
  digit('1'), digit('2'), digit('3'), { label: '·', insert: '·', aria: 'mal' }, { label: ':', insert: ':', aria: 'geteilt' },
  digit('0'), { label: '(', insert: '(', aria: 'Klammer auf' }, { label: ')', insert: ')', aria: 'Klammer zu' },
];
/** Fünf Spalten; ohne Systemtastatur (`inputMode="none"`) kommt alles Nötige von hier, auch mit Controller. Gleichungen: „=“ und der Strich vor der Umformung. */
const keysFor = (equation: boolean) => [
  ...BASE_KEYS,
  ...(equation ? [{ label: '=', insert: ' = ', aria: 'gleich' }, { label: '|', insert: ' | ', aria: 'Strich, danach die Umformung' }] : [{ label: 'x²', insert: '²', aria: 'hoch 2' }, { label: ',', insert: ',', aria: 'Komma' }]),
];

function Rewriter({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<RewriteProps, 'tool'> & { tool: RewriteAnswerTool }) {
  const task = tool.task;
  const equation = task.mode === 'gleichung';
  const start = rewriteStart(task);
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const lineRef = useRef<HTMLInputElement>(null);
  const sent = useRef(false);
  const lastOk = [...rows].reverse().find((r) => r.ok)?.text ?? start;
  const done = isRewriteFinal(task, lastOk) && lastOk !== start;

  useEffect(() => {
    if (autoFocus) lineRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const check = () => {
    if (disabled || done) return;
    // „Zeile | Umformung“: der Teil hinter dem Strich sagt, was auf beiden Seiten gerechnet wurde
    const [lineText = '', ...opParts] = text.split('|');
    const opText = equation ? opParts.join('|').trim() : '';
    if (!lineText.trim()) return setNote('Schreibe zuerst die nächste Zeile.');
    if (rows.length >= MAX_REWRITE_LINES) return setNote('Das sind schon viele Zeilen. Lösche eine falsche Zeile.');
    const result = checkRewriteStep(task, lastOk, lineText, opText);
    setRows((r) => [...r, { text: lineText.trim(), op: opText, ok: result.ok, ...(result.ok ? {} : { hint: result.hint }) }]);
    setNote('');
    if (result.ok) setText('');
    lineRef.current?.focus({ preventScroll: true });
  };
  const insert = (s: string) => {
    if (disabled) return;
    const el = lineRef.current;
    const focused = el !== null && document.activeElement === el;
    const from = focused ? (el.selectionStart ?? text.length) : text.length;
    const to = focused ? (el.selectionEnd ?? text.length) : text.length;
    setText(text.slice(0, from) + s + text.slice(to));
    if (focused) requestAnimationFrame(() => el.setSelectionRange(from + s.length, from + s.length));
  };
  const backspace = () => setText((v) => v.replace(/\s*[^\s]\s*$/, ''));
  const submit = () => {
    if (disabled || sent.current || !done) return;
    sent.current = true;
    onSubmit(rewriteSubmitText(task, lastOk));
  };
  const lastBad = rows.length > 0 && !rows[rows.length - 1]!.ok;

  return (
    <div className="bub-um" aria-label="Termumformen">
      <ol className="bub-um-lines" aria-label="Umformungen">
        <li className="bub-um-line" aria-label={`Aufgabe: ${start}`}>
          <span className="bub-um-mark" aria-hidden="true">
            ▸
          </span>
          <strong className="bub-um-text">
            <MathText text={start} />
          </strong>
        </li>
        {rows.map((r, i) => (
          <li key={i} className="bub-um-line" data-ok={r.ok || undefined} data-bad={!r.ok || undefined} aria-label={`${r.ok ? 'Richtig' : 'Falsch'}: ${r.text}${r.op ? `, Umformung ${r.op}` : ''}`}>
            <span className="bub-um-mark" aria-hidden="true">
              {r.ok ? '✓' : '✗'}
            </span>
            <span className="bub-um-text">{r.text}</span>
            {r.op && (
              <span className="bub-um-op" aria-hidden="true">
                | {r.op.replace(/^\|\s*/, '')}
              </span>
            )}
            {r.hint && (
              <span className="bub-um-hint" role="alert">
                {r.hint}
              </span>
            )}
          </li>
        ))}
      </ol>

      {!done && (
        <div className="bub-um-input">
          <label className="bub-um-field">
            <span>{equation ? 'Neue Gleichung | Umformung auf beiden Seiten' : 'Neue Zeile'}</span>
            <input ref={lineRef} type="text" value={text} disabled={disabled} autoComplete="off" autoCapitalize="off" spellCheck={false} inputMode="none" enterKeyHint="done" placeholder={equation ? 'z. B. 2x = 6 | − 1' : 'z. B. 3x + 4'} aria-label={equation ? 'Neue Gleichung, dahinter nach einem Strich die Umformung' : 'Neue Zeile'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && check()} />
          </label>
          <div className="bub-um-keys" role="group" aria-label="Zeichen einfügen">
            {keysFor(equation).map((k) => (
              <button key={k.label} type="button" className="bub-game-button bub-um-key" disabled={disabled} aria-label={k.aria} onMouseDown={(e) => e.preventDefault()} onClick={() => (k.label === '⌫' ? backspace() : insert(k.insert))}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="bub-um-message" role="status" aria-live="polite" data-ready={done || undefined}>
        {note || (done ? `Das ist die Endform: ${lastOk}. Gib sie ab.` : lastBad ? 'Diese Zeile stimmt nicht – schreibe sie neu oder lösche sie. Die nächste Zeile baut auf der letzten richtigen auf.' : rewriteProgressHint(task, lastOk))}
      </p>
      <div className="bub-um-actions">
        <button type="button" className="bub-game-button" disabled={disabled || rows.length === 0} aria-label="Letzte Zeile löschen" onClick={() => setRows((r) => r.slice(0, -1))}>
          Letzte Zeile löschen
        </button>
        {!done && (
          <button type="button" className="bub-game-button" disabled={disabled || !text.split('|')[0]!.trim()} aria-label="Zeile prüfen" onClick={check}>
            Zeile prüfen
          </button>
        )}
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !done} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
