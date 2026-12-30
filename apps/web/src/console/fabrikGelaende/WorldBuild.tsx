/*
 * Baumodus in der offenen Welt (#2577, D4): dieselben Werkzeuge wie in der Probe, über der Stadt. Die Figur ruht; die Fläche gilt
 * als Fenster (`aria-modal`), damit Controller und Tasten ihr gehören. Zurück geht es mit „Fertig“, N oder Start.
 */
import { topModal, useInputIntent, useInputSource, usePromptItems } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { BuildSlot } from './buildSlot';
import { buildKeyHint, finePointer, isBuildKey } from './buildKey';
import { PROMPTS, useHillBuild, type Founding } from './HillBuild';
import type { HillGrip } from './HillStage';
import type { Loaded } from './useFactorySave';

export function WorldBuild({ runner, note, warning, guide, slot, founding, onDone }: {
  runner: Loaded['runner']; note: string; slot: BuildSlot; onDone: () => void;
  founding: Founding;
  /** Steht neben allem anderen, auch wenn gerade ein Werkzeug etwas erklärt. */
  warning?: string | undefined;
  /** Mats' Karte der Starthilfe. */
  guide?: ReactNode;
}) {
  const griff = useRef<HillGrip | null>(null);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const { stage, signs, tools } = useHillBuild(runner, note, griff, founding, founding.restart);
  usePromptItems(PROMPTS);
  // Der Fokus liegt auf dem Feld, nicht auf „Fertig“: Sonst verlässt das erste A den Baumodus (`ModalFocus`).
  useLayoutEffect(() => surface?.focus({ preventScroll: true }), [surface]);
  useInputIntent((intent) => {
    if (intent !== 'menu') return false;
    onDone();
    return true;
  }, 25);
  // N schließt wieder, außer ein weiteres Fenster liegt darüber.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (!isBuildKey(e) || topModal() !== root.current) return;
      e.preventDefault();
      onDone();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onDone]);
  const { inputSource } = useInputSource();
  useLayoutEffect(() => slot.set(surface && { stage, surface }));
  useEffect(() => () => slot.set(null), [slot]);
  return (
    <div ref={root} className="ezw hill-bau" role="dialog" aria-modal="true" aria-label="Fabrik bauen">
      <div ref={setSurface} className="hill-flaeche" data-testid="hill-flaeche" tabIndex={-1} />
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" data-haupt="" onClick={onDone}>✓ Fertig{buildKeyHint(inputSource, finePointer(), '')}</button>
        {/* Mats erklärt die Beispielfabrik am Hang; anderswo passen seine Sätze nicht. */}
        {stage.active < 2 && guide}
        {signs}
        {warning && <span className="ezw-schild" role="alert">{warning}</span>}
      </div>
      {tools}
    </div>
  );
}
