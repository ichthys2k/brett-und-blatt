import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { writtenLayout, writtenTaskText, type WrittenAnswerTool, type WrittenLayout } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import { findNextFocusTarget } from '../../input/spatialNav';
import type { AnswerToolProps } from '../types';
import {
  backStep,
  cellLabel,
  cellViews,
  checkAll,
  confirmKey,
  eraseKey,
  expectsComma,
  expectsRemainder,
  feedbackText,
  initialCalcState,
  isFinished,
  moveSelection,
  pressKey,
  selectCell,
  submitText,
  visibleCommas,
  visibleLines,
  type CalcState,
  type WrittenMode,
} from './writtenModel';

/*
 * Schriftlich rechnen (#1776): das Antwort-Werkzeug `schriftlich` als Karopapier. Rechnen, Raster und Schritte kommen aus der Engine
 * (`writtenLayout`), der Zustand aus `writtenModel.ts`; diese Datei zeichnet und nimmt Eingaben an (Ziffernblock, Tastatur, Steuerkreuz).
 * Modi: Zuschauen (`watch`), Geführt (`guided`, Standard im Spiel), Allein (`free`). Am Ende kommt die Antwort über `onSubmit`.
 */

const COLLAPSED = 0.35;
const PLAY_MS = 1700;

export interface WrittenCalcProps extends AnswerToolProps {
  /** Standard: Geführt. */
  mode?: WrittenMode;
  /** Beim Einbau den Fokus aufs Werkzeug setzen, damit Tastatureingaben gleich ankommen (Standard: ja). */
  autoFocus?: boolean;
  /** Zuschauen: Schritte laufen von selbst (Standard: nein, mit „Abspielen“ startbar). */
  autoPlay?: boolean;
  /** Wird bei jeder falschen Eingabe gerufen (mit der Fehlerkennung aus `errors.ts`, wenn erkennbar) – für Übungen (#1777); „noch leer“ zählt nicht. */
  onMistake?: (error?: string) => void;
}

const taskText = (layout: WrittenLayout): string => writtenTaskText(layout.task);

export function WrittenCalc(props: WrittenCalcProps) {
  // Nur für Aufgaben des schriftlichen Rechnens (das Register ruft es nur dafür).
  return props.tool.kind === 'schriftlich' ? <WrittenCalcFor {...props} tool={props.tool} /> : null;
}

function WrittenCalcFor({ tool, onSubmit, disabled = false, settings, mode = 'guided', autoFocus = true, autoPlay = false, onMistake }: Omit<WrittenCalcProps, 'tool'> & { tool: WrittenAnswerTool }) {
  const layout = useMemo(() => {
    const task = tool.task;
    return writtenLayout(task.op === 'sub' && settings?.subtractionMethod ? { ...task, method: settings.subtractionMethod } : task);
  }, [tool, settings?.subtractionMethod]);
  // Neue Aufgabe, neues Verfahren oder neuer Modus: von vorn (die Eltern geben der Komponente dafür einen Schlüssel, hier zur Sicherheit).
  const key = `${taskText(layout)}|${layout.task.method ?? ''}|${mode}`;
  return <Calc key={key} layout={layout} mode={mode} onSubmit={onSubmit} disabled={disabled} autoFocus={autoFocus} autoPlay={autoPlay} onMistake={onMistake} />;
}

function Calc({ layout, mode, onSubmit, disabled, autoFocus, autoPlay, onMistake }: { layout: WrittenLayout; mode: WrittenMode; onSubmit: (answer: string) => void; disabled: boolean; autoFocus: boolean; autoPlay: boolean; onMistake?: (error?: string) => void }) {
  const [state, setState] = useState<CalcState>(() => initialCalcState(layout, mode));
  const [playing, setPlaying] = useState(autoPlay);
  const rootRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const views = cellViews(layout, state, mode);
  const lines = visibleLines(layout, state, mode);
  const commas = visibleCommas(layout, state, mode);
  const finished = isFinished(layout, state, mode);
  const remainder = expectsRemainder(layout);
  const comma = expectsComma(layout);
  const free = mode === 'free';

  const apply = (f: (s: CalcState) => CalcState) => {
    if (!disabled) setState(f);
  };
  const press = (k: string) => apply((s) => pressKey(layout, s, mode, k));
  const erase = () => apply((s) => eraseKey(layout, s, mode));
  const confirm = () => apply((s) => confirmKey(layout, s, mode));
  const submit = () => {
    if (disabled || sent.current) return;
    const text = submitText(layout, state, mode);
    if (!text) return;
    sent.current = true;
    onSubmit(text);
  };

  // Falsche Eingaben melden (jede Rückmeldung ist ein neues Objekt, also zählt jede einmal).
  const mistakeRef = useRef(onMistake);
  mistakeRef.current = onMistake;
  useEffect(() => {
    if (state.feedback?.kind === 'wrong') mistakeRef.current?.(state.feedback.error);
  }, [state.feedback]);

  useEffect(() => {
    if (autoFocus) rootRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  // Geführt: nach dem letzten Schritt kurz das fertige Ergebnis zeigen, dann abgeben.
  useEffect(() => {
    if (mode !== 'guided' || !finished || disabled) return;
    const t = setTimeout(submit, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, finished, disabled]);

  // Zuschauen: Abspielen.
  useEffect(() => {
    if (mode !== 'watch' || !playing) return;
    if (finished) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setState((s) => confirmKey(layout, s, 'watch')), PLAY_MS);
    return () => clearTimeout(t);
  }, [mode, playing, state.step, finished, layout]);

  // Allein: Der Fokus folgt dem gewählten Kästchen, solange er auf dem Papier ist (nicht auf dem Ziffernblock).
  useEffect(() => {
    const root = rootRef.current;
    if (!free || !state.selected || !root) return;
    const active = document.activeElement;
    if (active && active !== root && !active.hasAttribute('data-wcell')) return;
    root.querySelector<HTMLElement>(`[data-wcell="${state.selected}"]`)?.focus({ preventScroll: true });
  }, [free, state.selected]);

  /**
   * Steuerkreuz im Modus Allein: zum nächsten Kästchen in der Richtung; false, wenn dort keines ist (dann darf die Oberfläche weiterziehen,
   * z. B. zum Ziffernblock). Mit Tastatur folgt die Auswahl dem Fokus; mit dem Controller nicht – sonst würde der Weg zum Ziffernblock die
   * Kästchen dazwischen auswählen und die Ziffern landeten im falschen Kästchen. Dort wählt A das Kästchen (siehe unten).
   */
  const moveFocus = (direction: 'up' | 'down' | 'left' | 'right', source: string = 'keyboard'): boolean => {
    const root = rootRef.current;
    const active = document.activeElement;
    if (!free || !root || !(active instanceof HTMLElement) || !active.hasAttribute('data-wcell')) return false;
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const buttons = [...root.querySelectorAll<HTMLElement>('[data-wcell]')];
    const id = findNextFocusTarget(
      rect(active),
      buttons.filter((b) => b !== active).map((b) => ({ id: b.dataset.wcell!, rect: rect(b) })),
      direction,
    );
    if (!id) return false;
    if (source === 'gamepad') root.querySelector<HTMLElement>(`[data-wcell="${id}"]`)?.focus({ preventScroll: true });
    else setState((s) => selectCell(layout, s, id));
    return true;
  };
  useInputIntent((intent, source) => {
    if (intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right') return moveFocus(intent, source);
    // Controller, Modus Allein: A auf einem Kästchen wählt es und springt zum Ziffernblock; mit „OK“ geht die Auswahl zum nächsten Kästchen.
    const active = document.activeElement;
    if (intent === 'confirm' && source === 'gamepad' && free && !disabled && active instanceof HTMLElement && active.dataset.wcell && rootRef.current?.contains(active)) {
      setState((s) => selectCell(layout, s, active.dataset.wcell!));
      rootRef.current.querySelector<HTMLElement>('.bub-wcalc-key')?.focus({ preventScroll: true });
      return true;
    }
    return false;
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    const onButton = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON' && !e.target.hasAttribute('data-wcell');
    if (/^\d$/.test(e.key) || (remainder && e.key.toLowerCase() === 'r') || (comma && (e.key === ',' || e.key === '.'))) {
      e.preventDefault();
      press(e.key);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      erase();
    } else if (e.key === 'Enter' && !onButton) {
      e.preventDefault();
      confirm();
    } else if (e.key.startsWith('Arrow') && moveFocus(e.key.slice(5).toLowerCase() as 'up' | 'down' | 'left' | 'right')) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Maße: leere Spalten (z. B. vor dem R der Division) werden schmal.
  const used = new Set(layout.cells.map((c) => c.col));
  const widths = Array.from({ length: layout.cols }, (_, c) => (used.has(c) ? 1 : COLLAPSED));
  const paperStyle = {
    '--wc-eff': widths.reduce((a, b) => a + b, 0),
    gridTemplateColumns: widths.map((w) => (w === 1 ? 'var(--wc-size)' : `calc(var(--wc-size) * ${w})`)).join(' '),
    gridTemplateRows: `repeat(${layout.rows}, var(--wc-size))`,
  } as CSSProperties;

  const step = mode === 'watch' ? layout.steps[state.step - 1] : layout.steps[state.step];
  let message: string;
  if (mode === 'watch') message = finished ? `Fertig: ${layout.result}` : step ? step.speech : 'Schau zu, wie schriftlich gerechnet wird. Mit „Weiter“ geht es Schritt für Schritt.';
  else if (mode === 'guided') message = state.feedback ? feedbackText(state.feedback) : finished ? `Richtig gerechnet: ${layout.result}` : (step?.prompt ?? '');
  else if (state.feedback) message = feedbackText(state.feedback);
  else if (state.checked) message = 'Alles richtig! Gib deine Antwort ab.';
  else message = 'Schreibe die Ziffern in die Kästchen. Wähle ein Kästchen mit Tippen oder den Pfeiltasten, „OK“ springt weiter.';

  const keys = [...'1234567890', ...(remainder ? ['R'] : []), ...(comma ? [','] : [])];
  const padVisible = mode !== 'watch' && !(mode === 'guided' && finished);

  return (
    <div ref={rootRef} className="bub-wcalc" data-mode={mode} tabIndex={0} onKeyDown={onKeyDown} aria-label={`Schriftlich rechnen: ${taskText(layout)}`}>
      <div className="bub-wcalc-scroll">
        <div className="bub-wcalc-paper" style={paperStyle} role="group" aria-label={`Rechnung ${taskText(layout)}`}>
          {Array.from({ length: layout.rows * layout.cols }, (_, i) => (
            <span key={`k${i}`} className="bub-wcalc-karo" aria-hidden="true" style={{ gridRow: Math.floor(i / layout.cols) + 1, gridColumn: (i % layout.cols) + 1 }} />
          ))}
          {views
            .filter((v) => v.visible)
            .map((v) => {
              const { cell } = v;
              const className = ['bub-wcalc-cell', `bub-wcalc-${cell.role}`, cell.small ? 'bub-wcalc-small' : '', cell.given ? 'bub-wcalc-given' : 'bub-wcalc-written', cell.pad ? 'bub-wcalc-zero' : '', v.slot ? 'bub-wcalc-slot' : '', v.current ? 'bub-wcalc-current' : '', v.struck ? 'bub-wcalc-struck' : '', v.marked ? 'bub-wcalc-marked' : ''].filter(Boolean).join(' ');
              const place = { gridRow: cell.row + 1, gridColumn: cell.col + 1 };
              if (free && v.slot) {
                return (
                  <button key={cell.id} type="button" className={className} style={place} data-cell={cell.id} data-wcell={cell.id} aria-label={`${cellLabel(layout, cell)}${v.text ? `: ${v.text}` : ', leer'}`} aria-current={v.current ? 'true' : undefined} disabled={disabled} onClick={() => apply((s) => selectCell(layout, s, cell.id))}>
                    {v.text}
                  </button>
                );
              }
              return (
                <span key={cell.id} className={className} style={place} data-cell={cell.id} aria-label={cell.given ? undefined : `${cellLabel(layout, cell)}: ${v.text || 'leer'}`}>
                  {v.text}
                  {v.slot && !v.text && <span className="bub-wcalc-caret" aria-hidden="true" />}
                </span>
              );
            })}
          {commas.map((c, i) => (
            <span key={`m${i}`} className={`bub-wcalc-dot${c.result ? ' bub-wcalc-dot-result' : ''}`} aria-hidden="true" style={{ gridRow: c.row + 1, gridColumn: c.col + 1 }}>
              ,
            </span>
          ))}
          {lines.map((l, i) => (
            <span key={`l${i}`} className="bub-wcalc-line" aria-hidden="true" style={{ gridRow: l.row + 1, gridColumn: `${l.fromCol + 1} / ${l.toCol + 2}` }} />
          ))}
        </div>
      </div>
      <p className="bub-wcalc-message" role="status" aria-live="polite" data-kind={state.feedback ? 'hint' : 'info'}>
        {message}
      </p>
      {padVisible && (
        <div className="bub-wcalc-pad" role="group" aria-label="Ziffernblock">
          {keys.map((k) => (
            <button key={k} type="button" className="bub-game-button bub-wcalc-key" disabled={disabled} onClick={() => press(k)} aria-label={k === 'R' ? 'Rest' : k === ',' ? 'Komma' : k}>
              {k}
            </button>
          ))}
          <button type="button" className="bub-game-button bub-wcalc-key" disabled={disabled} onClick={erase} aria-label="Zeichen löschen">
            ⌫
          </button>
          <button type="button" className="bub-game-button bub-game-primary bub-wcalc-key bub-wcalc-ok" disabled={disabled} onClick={confirm} aria-label={free ? 'Weiter zum nächsten Kästchen' : 'Prüfen'}>
            OK
          </button>
        </div>
      )}
      {mode === 'watch' && (
        <div className="bub-wcalc-actions">
          <button type="button" className="bub-game-button" disabled={disabled || state.step === 0} onClick={() => apply(backStep)}>
            Zurück
          </button>
          {!finished && (
            <button type="button" className="bub-game-button" disabled={disabled} onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
              {playing ? 'Pause' : 'Abspielen'}
            </button>
          )}
          {finished ? (
            <button type="button" className="bub-game-button bub-game-primary" disabled={disabled} onClick={submit}>
              Fertig
            </button>
          ) : (
            <button type="button" className="bub-game-button bub-game-primary" disabled={disabled} onClick={() => apply((s) => confirmKey(layout, s, 'watch'))}>
              Weiter
            </button>
          )}
        </div>
      )}
      {free && (
        <div className="bub-wcalc-actions">
          <button type="button" className="bub-game-button" disabled={disabled} onClick={() => apply((s) => checkAll(layout, s))}>
            Prüfen
          </button>
          <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !submitText(layout, state, mode)} onClick={submit}>
            Abgeben
          </button>
        </div>
      )}
    </div>
  );
}
