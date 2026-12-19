import { useCallback, useEffect, useRef, useState } from 'react';
import { latexToAnswer } from '@brett-und-blatt/engine';
import { FORMULA_PAGES, KEYPAD, PAGE_LABELS, type FormulaKey, type FormulaPage } from './keypad';

/*
 * Formeleditor (#1893, Pilot des Studyly-Ersatzes #1890): Bruchstrich, Hochzahl, Wurzel und Variablen wie im Heft, mit MathLive (MIT).
 * Die Bildschirmtastatur ist unsere eigene (Zielgrößen ab 44 px, Controller und Finger); die Systemtastatur bleibt zu
 * (`inputmode="none"`), die Tastatur des Geräts schreibt aber weiter direkt ins Feld. Die Antwort geht als Text an `onSubmit`
 * (`latexToAnswer`), geprüft wird sie wie jede getippte Antwort mit `checkTypedAnswer`. Lädt MathLive nicht, bleibt das einfache
 * Eingabefeld `TypedAnswer` (siehe `AnswerInput`).
 */

type Field = HTMLElement & {
  value: string;
  getValue: (format?: string) => string;
  insert: (s: string, o?: { focus?: boolean }) => boolean;
  executeCommand: (c: string | [string, ...unknown[]]) => boolean;
  mathVirtualKeyboardPolicy: string;
  menuItems: unknown[];
};

let loading: Promise<void> | null = null;
/** Lädt MathLive einmal; stellt Schriften (die der KaTeX) und Töne auf „von außen“ um, damit nichts nachgeladen wird. */
function loadMathLive(): Promise<void> {
  loading ??= Promise.all([import('mathlive'), import('katex/dist/katex.min.css')]).then(([ml]) => {
    ml.MathfieldElement.fontsDirectory = null;
    ml.MathfieldElement.soundsDirectory = null;
    ml.MathfieldElement.plonkSound = null;
    ml.MathfieldElement.keypressSound = null;
  });
  loading.catch(() => (loading = null));
  return loading;
}

export interface FormulaInputProps {
  onSubmit: (answer: string) => void;
  /** Meldet, dass der Editor nicht lädt – `AnswerInput` zeigt dann das einfache Feld. */
  onUnavailable?: () => void;
  disabled?: boolean;
  label?: string;
  pages?: readonly FormulaPage[];
  autoFocus?: boolean;
}

export function FormulaInput({ onSubmit, onUnavailable, disabled = false, label = 'Deine Antwort', pages = FORMULA_PAGES, autoFocus = true }: FormulaInputProps) {
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<Field | null>(null);
  const submitRef = useRef<() => void>(() => undefined);
  const unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState<FormulaPage>(pages[0] ?? 'zahlen');
  const [reading, setReading] = useState<{ text: string | null; empty: boolean }>({ text: null, empty: true });

  /** Die Antwort aus dem Feld, so wie es jetzt aussieht (nie aus einem älteren Stand). */
  const current = useCallback(() => {
    const f = field.current;
    const latex = f ? f.getValue('latex-expanded').trim() : '';
    return { text: latex ? latexToAnswer(latex) : null, empty: !latex };
  }, []);
  const refresh = useCallback(() => setReading(current()), [current]);

  useEffect(() => {
    let alive = true;
    loadMathLive()
      .then(() => {
        if (!alive || !host.current) return;
        const f = document.createElement('math-field') as Field;
        f.className = 'bub-fm-field';
        f.mathVirtualKeyboardPolicy = 'manual';
        f.setAttribute('inputmode', 'none');
        f.setAttribute('aria-label', label);
        f.setAttribute('smart-fence', 'true');
        // MathLive meldet `input`, bevor das Modell fertig ist: erst danach lesen
        f.addEventListener('input', () => setTimeout(refresh, 0));
        // Enter gibt ab und kommt vor MathLive an (im LaTeX-Modus würde es dort einen halben Befehl umwandeln und scheitern)
        f.addEventListener(
          'keydown',
          (e) => {
            const key = (e as KeyboardEvent).key;
            if (key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              submitRef.current();
            } else if (key === '\\') {
              // Der LaTeX-Modus („\sqrt“ tippen) ist für Kinder eine Falle und bringt MathLive bei halben Befehlen zum Absturz
              e.preventDefault();
              e.stopPropagation();
            }
          },
          true,
        );
        host.current.appendChild(f);
        f.menuItems = [];
        field.current = f;
        setReady(true);
        if (autoFocus) requestAnimationFrame(() => f.focus());
      })
      .catch(() => {
        if (alive) unavailable.current?.();
      });
    return () => {
      alive = false;
      field.current?.remove();
      field.current = null;
    };
  }, [label, autoFocus, refresh]);

  useEffect(() => {
    if (field.current) (field.current as unknown as { disabled: boolean }).disabled = disabled;
  }, [disabled, ready]);

  const submit = useCallback(() => {
    const { text } = current();
    if (disabled || !text) return;
    onSubmit(text);
    field.current?.executeCommand('deleteAll');
    refresh();
  }, [disabled, current, onSubmit, refresh]);

  submitRef.current = submit;

  const press = (key: FormulaKey) => {
    const f = field.current;
    if (!f || disabled) return;
    if (key.command) f.executeCommand(key.command);
    else if (key.insert) f.insert(key.insert, { focus: true });
    f.focus();
    setTimeout(refresh, 0);
  };

  return (
    <div className="bub-fm" data-ready={ready ? 'true' : 'false'}>
      <div className="bub-fm-label">{label}</div>
      <div className="bub-fm-host" ref={host}>
        {!ready && <span className="bub-fm-loading" role="status">Editor wird geladen …</span>}
      </div>
      <p className="bub-fm-reading" aria-live="polite">
        {reading.empty ? 'Tippe oder nutze die Tasten.' : reading.text ? <>Ich lese: <code>{reading.text}</code></> : 'Das kann ich noch nicht lesen – fehlt ein Feld oder ein Zeichen?'}
      </p>
      {pages.length > 1 && (
        <div className="bub-fm-pages" role="tablist" aria-label="Tastaturseite">
          {pages.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={p === page} className="bub-game-button bub-fm-page" onClick={() => setPage(p)}>
              {PAGE_LABELS[p]}
            </button>
          ))}
        </div>
      )}
      <div className="bub-fm-keys" role="group" aria-label={`Tasten ${PAGE_LABELS[page]}`}>
        {KEYPAD[page].map((key) => (
          <button
            key={key.id}
            type="button"
            className={`bub-game-button bub-fm-key${key.accent ? ' bub-fm-key-accent' : ''}`}
            aria-label={key.aria}
            disabled={disabled || !ready}
            // Die Taste soll den Fokus des Feldes nicht stehlen (sonst klappt die Systemtastatur auf dem Handy auf)
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => press(key)}
          >
            {key.label}
          </button>
        ))}
      </div>
      <button type="button" className="bub-game-button bub-game-primary bub-fm-send" disabled={disabled || !reading.text} onClick={submit}>
        Antworten
      </button>
    </div>
  );
}
