/*
 * Baumodus in der offenen Welt (#2577, D4): dieselben Werkzeuge wie in der Probe, über der Stadt. Aus der Figurensicht baut man
 * im Laufen (`FigurBau.tsx`). „Von oben“ ruht die Figur; die Fläche gilt dann als Fenster (`aria-modal`), damit Controller und
 * Tasten ihr gehören. Zurück geht es mit „Fertig“, N oder Start.
 */
import { topModal, useInputIntent, useInputSource, usePromptItems } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { BuildSlot } from './buildSlot';
import { FigurBau } from './FigurBau';
import type { AimReport } from './FigurZeiger';
import { buildKeyHint, finePointer, isBuildKey } from './buildKey';
import { PROMPTS, useHillBuild, type Founding } from './HillBuild';
import type { HillGrip } from './HillStage';
import type { Loaded } from './useFactorySave';

/** In der Figurensicht setzt `FigurBau` die eigene Leiste. */
const NO_PROMPTS: typeof PROMPTS = [];

export function WorldBuild({ runner, note, warning, guide, slot, founding, figur, onView, onWindow, onDone }: {
  runner: Loaded['runner']; note: string; slot: BuildSlot; onDone: () => void;
  founding: Founding;
  /** Baut die Figur selbst? */
  figur: boolean;
  onView: (figur: boolean) => void;
  /** Ein Fenster der Werkzeuge ist offen: Dann ruht die Welt auch in der Figurensicht. */
  onWindow: (open: boolean) => void;
  /** Steht neben allem anderen, auch wenn gerade ein Werkzeug etwas erklärt. */
  warning?: string | undefined;
  /** Mats' Karte der Starthilfe. */
  guide?: ReactNode;
}) {
  const griff = useRef<HillGrip | null>(null);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const { stage, signs, tools, hand, window: open } = useHillBuild(runner, note, griff, founding, founding.restart, figur);
  usePromptItems(figur ? NO_PROMPTS : PROMPTS);
  const [aim, setAim] = useState<AimReport | null>(null);
  useEffect(() => onWindow(open), [onWindow, open]);
  useEffect(() => () => onWindow(false), [onWindow]);
  // Der Fokus liegt auf dem Feld, nicht auf „Fertig“: Sonst verlässt das erste A den Baumodus (`ModalFocus`).
  useLayoutEffect(() => {
    if (!figur) surface?.focus({ preventScroll: true });
  }, [surface, figur]);
  useInputIntent((intent) => {
    if (figur || intent !== 'menu') return false;
    onDone();
    return true;
  }, 25);
  // N schließt wieder, außer ein weiteres Fenster liegt darüber.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (figur) return undefined;
    const key = (e: KeyboardEvent): void => {
      if (!isBuildKey(e) || topModal() !== root.current) return;
      e.preventDefault();
      onDone();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onDone, figur]);
  const { inputSource } = useInputSource();
  useLayoutEffect(() => slot.set(surface && { stage, surface, onAim: figur ? setAim : undefined }));
  useEffect(() => () => slot.set(null), [slot]);
  return (
    <div
      ref={root} className={figur ? 'ezw hill-bau fab-figur' : 'ezw hill-bau'} role={figur ? 'group' : 'dialog'} aria-modal={figur ? undefined : true} aria-label="Fabrik bauen"
      // Ein angeklickter Knopf behielte den Fokus, und die Leertaste (Springen) drückte ihn wieder.
      onClick={figur ? () => {
        if (!topModal()) (document.activeElement as HTMLElement | null)?.blur();
      } : undefined}
    >
      <div ref={setSurface} className="hill-flaeche" data-testid="hill-flaeche" tabIndex={-1} />
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" data-haupt="" onClick={onDone}>✓ Fertig{buildKeyHint(inputSource, finePointer(), '')}</button>
        {/* Mats erklärt die Beispielfabrik am Hang; anderswo passen seine Sätze nicht. */}
        {stage.active < 2 && guide}
        <button type="button" className="ezw-knopf" data-knopf="ansicht" data-taste="O" onClick={() => onView(!figur)}>{figur ? 'Von oben' : 'Zur Figur'}</button>
        {signs}
        {warning && <span className="ezw-schild" role="alert">{warning}</span>}
      </div>
      {tools}
      {figur && <FigurBau hand={hand} aim={aim} onDone={onDone} />}
    </div>
  );
}
