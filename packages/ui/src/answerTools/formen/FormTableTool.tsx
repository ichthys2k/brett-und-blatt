import { useRef, useState } from 'react';
import { formTableSubmit } from '@brett-und-blatt/engine';
import { CharacterKeys } from '../zeichen/CharacterKeys';
import { keyIntoField } from '../zeichen/insertKey';
import type { AnswerToolProps } from '../types';

const CELL_MAX = 40;

export type FormTableToolProps = AnswerToolProps;

/**
 * Formentabelle als Antwort-Werkzeug (#2216): alle Zellen ausfüllen und einmal abgeben. Anders als die Übungstabelle auf der
 * Werkzeugseite gibt es vorher keine Rückmeldung je Zelle (es zählt eine Antwort).
 */
export function FormTableTool(props: FormTableToolProps) {
  return props.tool.kind === 'formen' ? <Table {...props} tool={props.tool} /> : null;
}

function Table({ tool, onSubmit, disabled = false }: AnswerToolProps & { tool: Extract<AnswerToolProps['tool'], { kind: 'formen' }> }) {
  const { language, title, columns, rows } = tool.task;
  const count = rows.flatMap((r) => r.cells).filter(Boolean).length;
  const [texts, setTexts] = useState<string[]>(() => new Array<string>(count).fill(''));
  const [active, setActive] = useState(0);
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  const write = (at: number, text: string) => setTexts((all) => all.map((t, i) => (i === at ? text : t)));
  const complete = texts.every((t) => t.trim());
  const submit = () => {
    if (complete && !disabled) onSubmit(formTableSubmit(tool.task, texts));
  };
  let next = 0;
  return (
    <div className="bub-ft">
      <table className="bub-ft-table">
        <caption>{title}</caption>
        {columns.some(Boolean) && (
          <thead>
            <tr>
              <td />
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {r.cells.map((c, i) => {
                if (!c) return <td key={i}>–</td>;
                const at = next++;
                return (
                  <td key={i}>
                    <input
                      ref={(el) => {
                        fields.current[at] = el;
                      }}
                      className="bub-ft-input"
                      lang={language}
                      value={texts[at] ?? ''}
                      disabled={disabled}
                      maxLength={CELL_MAX}
                      aria-label={[r.label, columns[i]].filter(Boolean).join(', ')}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      onFocus={() => setActive(at)}
                      onChange={(e) => write(at, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        if (at < count - 1) fields.current[at + 1]?.focus();
                        else submit();
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bub-ft-tools">
        <CharacterKeys
          language={language}
          disabled={disabled}
          onKey={(key) => write(active, keyIntoField(fields.current[active] ?? null, texts[active] ?? '', key, CELL_MAX).text)}
        />
        <div className="bub-ft-actions">
          <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !complete} onClick={submit}>
            Tabelle abgeben
          </button>
        </div>
      </div>
    </div>
  );
}
