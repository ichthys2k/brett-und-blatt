import { useInputIntent, useInputSource } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { needsConfirm, pendingHolds, type PendingMove } from '../lib/moveConfirm';

interface MoveConfirmInput {
  /** Eingeschaltet und für diese Partie sinnvoll. */
  enabled: boolean;
  kinds: readonly string[] | undefined;
  /** Der Platz, der gerade an diesem Gerät zieht. */
  seat: number | undefined;
  /** Die Lage als Text; wird nur gebraucht, solange ein Zug wartet. */
  position: () => string;
  blocked: boolean;
}

/** Hält einen gewählten Zug zurück, bis er bestätigt ist (#2313). */
export function useMoveConfirm({ enabled, kinds, seat, position, blocked }: MoveConfirmInput) {
  const [pending, setPending] = useState<PendingMove | null>(null);
  const holds = pending !== null && enabled && pendingHolds(pending, { seat, position: position(), blocked });
  // Verfallenes gleich beim Zeichnen wegwerfen, damit es nie wieder auftaucht.
  if (pending !== null && !holds) setPending(null);
  return {
    pending: holds ? pending : null,
    /** true: Der Zug wartet jetzt auf „Setzen“ und darf noch nicht abgeschickt werden. */
    hold(move: unknown): boolean {
      if (!enabled || blocked || seat === undefined || !needsConfirm(kinds, move)) return false;
      setPending({ move, seat, position: position() });
      return true;
    },
    clear: () => setPending(null),
  };
}

interface ConfirmBarProps {
  /** Text des wartenden Zugs oder null. */
  text: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  /** Ein Fenster oder Menü liegt darüber: B gehört dann ihm. */
  covered: boolean;
}

/**
 * Die Leiste unter dem Spielfeld. Ihr Platz bleibt auch leer stehen, damit das Brett beim Wählen nicht springt. Mit
 * Tastatur oder Controller liegt der Fokus auf „Setzen“ (A bestätigt), B bzw. Esc bricht ab.
 */
export function ConfirmBar({ text, onConfirm, onCancel, covered }: ConfirmBarProps) {
  const { inputSource } = useInputSource();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cameFrom = useRef<HTMLElement | SVGElement | null>(null);
  const waiting = text !== null;

  useEffect(() => {
    if (!waiting || inputSource === 'pointer') return undefined;
    const active = document.activeElement;
    if (active instanceof HTMLElement || active instanceof SVGElement) cameFrom.current = active;
    // Erst im nächsten Bild: Dieselbe Taste, die den Zug wählte, soll ihn nicht gleich bestätigen.
    const frame = requestAnimationFrame(() => confirmRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [waiting, text, inputSource]);

  const cancel = () => {
    onCancel();
    const back = cameFrom.current;
    if (back?.isConnected) back.focus({ preventScroll: true });
  };
  useInputIntent((intent) => {
    if (intent !== 'cancel' || !waiting || covered) return false;
    cancel();
    return true;
  }, 30);

  return (
    <div className="bub-move-confirm" data-waiting={waiting || undefined}>
      <p className="bub-move-confirm-text" aria-live="polite">
        {text}
      </p>
      {waiting && (
        <>
          <button ref={confirmRef} type="button" className="bub-game-button bub-game-primary" onClick={onConfirm}>
            {t('play.confirm.ok')}
          </button>
          <button type="button" className="bub-game-button" onClick={cancel}>
            {t('play.confirm.cancel')}
          </button>
        </>
      )}
    </div>
  );
}
