import { Fragment, useRef, useState } from 'react';
import { atomBalance, formulaSpeech, formulaText, reactionText, type EquationAnswerTool } from '@brett-und-blatt/engine';
import { hintsLocked } from '../hints';
import type { AnswerToolProps } from '../types';

/*
 * Reaktionsgleichung ausgleichen (#2006): das Antwort-Werkzeug `gleichung(g)`. Vor jedem Stoff steht ein Koeffizient mit den Knöpfen „mehr“ und
 * „weniger“ (Maus, Finger, Tab bzw. Steuerkreuz und A); die Formeln selbst lassen sich nicht ändern. „Atome zählen“ zeigt auf Wunsch die Bilanz
 * beider Seiten (gesperrt, wenn die Lehrkraft Hinweise sperrt). Abgegeben wird die ganze Gleichung als Text, auch eine falsche.
 */

export type EquationProps = AnswerToolProps;

/** Größter einstellbarer Koeffizient; die Aufgaben brauchen höchstens 13. */
export const MAX_COEFFICIENT = 20;

export function Equation(props: EquationProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'gleichung' ? <Balance {...props} tool={props.tool} /> : null;
}

function Balance({ tool, onSubmit, disabled = false }: Omit<EquationProps, 'tool'> & { tool: EquationAnswerTool }) {
  const { reaction, words } = tool.task;
  const species = [...reaction.left, ...reaction.right];
  const [counts, setCounts] = useState<readonly number[]>(() => species.map(() => 1));
  const [table, setTable] = useState(false);
  const sent = useRef(false);
  const change = (i: number, delta: 1 | -1) => {
    if (!disabled) setCounts((c) => c.map((n, k) => (k === i ? Math.min(MAX_COEFFICIENT, Math.max(1, n + delta)) : n)));
  };
  const submit = () => {
    if (disabled || sent.current) return;
    sent.current = true;
    onSubmit(reactionText(reaction, counts));
  };
  const rows = atomBalance(reaction, counts);
  return (
    <div className="bub-rg" aria-label={`Reaktionsgleichung ausgleichen: ${words}`}>
      <p className="bub-rg-words">{words}</p>
      <div className="bub-rg-line">
        {species.map((s, i) => {
          const name = formulaSpeech(s.formula);
          return (
            <Fragment key={`${i}-${s.key}`}>
              {i > 0 && (
                <span className="bub-rg-sign" aria-hidden="true">
                  {i === reaction.left.length ? '→' : '+'}
                </span>
              )}
              <div className="bub-rg-term" role="group" aria-label={`${i < reaction.left.length ? 'Links' : 'Rechts'}: ${counts[i]} mal ${name}`}>
                <button type="button" className="bub-rg-step" disabled={disabled || counts[i]! >= MAX_COEFFICIENT} onClick={() => change(i, 1)} aria-label={`${name}: eins mehr, jetzt ${counts[i]}`}>
                  +
                </button>
                <span className="bub-rg-formula">
                  <strong className="bub-rg-count">{counts[i]}</strong> {formulaText(s.formula)}
                </span>
                {/* bleibt bei 1 bedienbar, damit der Fokus nicht verloren geht */}
                <button type="button" className="bub-rg-step" disabled={disabled} data-end={counts[i] === 1 || undefined} onClick={() => change(i, -1)} aria-label={`${name}: eins weniger, jetzt ${counts[i]}`}>
                  −
                </button>
              </div>
            </Fragment>
          );
        })}
      </div>
      {table && (
        <table className="bub-rg-table">
          <caption>Atome auf beiden Seiten</caption>
          <thead>
            <tr>
              <th scope="col">Atom</th>
              <th scope="col">links</th>
              <th scope="col">rechts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} data-equal={r.left === r.right || undefined}>
                <th scope="row">{r.name}</th>
                <td>{String(r.left).replace('-', '−')}</td>
                <td>
                  {String(r.right).replace('-', '−')} {r.left === r.right ? '✓' : '≠'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="bub-rg-actions">
        {!hintsLocked() && (
          <button type="button" className="bub-game-button" disabled={disabled} aria-pressed={table} onClick={() => setTable((t) => !t)}>
            {table ? 'Atome ausblenden' : 'Atome zählen'}
          </button>
        )}
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
