import { useEffect, useRef, useState } from 'react';
import { placeValueOf, type PlaceValueAnswerTool } from '@brett-und-blatt/engine';
import type { AnswerToolProps } from '../types';
import { addTile, bundle, canBundle, canSubmit, canUnbundle, columnLabel, placeLetter, placeMessage, placeName, removeTile, submitText, unbundle, type PlaceCounts } from './placeModel';

/*
 * Stellenwert-Material (#1778): das Antwort-Werkzeug `stellenwert` als Stellenwerttafel mit Plättchen (Einer als Würfelchen, Zehner als
 * Stangen, Hunderter als Platten, Tausender als großer Würfel). Plättchen kommen mit „+“ und „−“ in die Spalten, „bündeln“ tauscht
 * 10 gegen 1 Plättchen der Spalte links, „entbündeln“ umgekehrt. Alle Knöpfe sind normale Schaltflächen und damit mit Finger, Tastatur
 * und Steuerkreuz (Fokus wandert, A drückt) bedienbar. Die Antwort ist die dargestellte Zahl.
 */

export interface PlaceValueProps extends AnswerToolProps {
  /** Beim Einbau den Fokus aufs Werkzeug setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function PlaceValue(props: PlaceValueProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'stellenwert' ? <Board {...props} tool={props.tool} /> : null;
}

function Board({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<PlaceValueProps, 'tool'> & { tool: PlaceValueAnswerTool }) {
  const task = tool.task;
  const [counts, setCounts] = useState<PlaceCounts>(task.start);
  const rootRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const apply = (f: (c: PlaceCounts) => PlaceCounts) => {
    if (!disabled) setCounts(f);
  };
  useEffect(() => {
    if (autoFocus) rootRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const submit = () => {
    if (disabled || sent.current || !canSubmit(counts)) return;
    sent.current = true;
    onSubmit(submitText(counts));
  };
  const message = placeMessage(task, counts);
  const columns = Array.from({ length: task.columns }, (_, k) => task.columns - 1 - k); // links der höchste Stellenwert

  return (
    <div ref={rootRef} className="bub-pv" data-mode={task.mode} tabIndex={-1} aria-label="Stellenwerttafel">
      <div className="bub-pv-board" role="group" aria-label="Stellenwerttafel">
        {columns.map((i) => {
          const count = counts[i]!;
          const left = i < task.columns - 1;
          return (
            <div key={i} className="bub-pv-col" data-place={i} role="group" aria-label={columnLabel(i, count)}>
              <div className="bub-pv-head">
                <span className="bub-pv-letter" aria-hidden="true">
                  {placeLetter(i)}
                </span>
                <span className="bub-pv-count" aria-hidden="true">
                  {count}
                </span>
              </div>
              <div className="bub-pv-tiles" role="img" aria-label={`${count} ${placeName(i)}`}>
                {Array.from({ length: count }, (_, t) => (
                  <span key={t} className={`bub-pv-tile bub-pv-tile-${i}`} />
                ))}
              </div>
              <div className="bub-pv-buttons">
                <button type="button" className="bub-game-button bub-pv-btn" disabled={disabled || removeTile(counts, i) === counts} onClick={() => apply((c) => removeTile(c, i))} aria-label={`Ein ${placeName(i)}-Plättchen wegnehmen`}>
                  −
                </button>
                <button type="button" className="bub-game-button bub-game-primary bub-pv-btn" disabled={disabled || addTile(counts, i) === counts} onClick={() => apply((c) => addTile(c, i))} aria-label={`Ein ${placeName(i)}-Plättchen dazulegen`}>
                  +
                </button>
                {/* Ohne Knopf bleibt ein leerer Platz, damit die Knöpfe aller Spalten auf einer Höhe liegen (sonst erreicht das Steuerkreuz sie nicht alle). */}
                {!left && <span className="bub-pv-btn bub-pv-swap bub-pv-gap" aria-hidden="true" />}
                {left && (
                  <button type="button" className="bub-game-button bub-pv-btn bub-pv-swap" disabled={disabled || !canBundle(counts, i)} onClick={() => apply((c) => bundle(c, i))} aria-label={`10 ${placeName(i)} zu 1 ${placeName(i + 1)} bündeln`}>
                    10→1
                  </button>
                )}
                {i === 0 && <span className="bub-pv-btn bub-pv-swap bub-pv-gap" aria-hidden="true" />}
                {i > 0 && (
                  <button type="button" className="bub-game-button bub-pv-btn bub-pv-swap" disabled={disabled || !canUnbundle(counts, i)} onClick={() => apply((c) => unbundle(c, i))} aria-label={`1 ${placeName(i)} in 10 ${placeName(i - 1)} entbündeln`}>
                    1→10
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="bub-pv-value" aria-live="polite">
        Zahl auf der Tafel: <strong>{placeValueOf(counts)}</strong>
      </p>
      <p className="bub-pv-message" role="status" aria-live="polite" data-kind={canSubmit(counts) ? 'info' : 'hint'}>
        {message}
      </p>
      <div className="bub-pv-actions">
        <button type="button" className="bub-game-button" disabled={disabled || counts.every((c, k) => c === task.start[k])} onClick={() => apply(() => task.start)} aria-label="Tafel zurücksetzen">
          Zurücksetzen
        </button>
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !canSubmit(counts)} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
