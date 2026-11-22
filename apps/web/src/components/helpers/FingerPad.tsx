import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { randomInt } from '../../lib/helpers';
import { sound } from '../../lib/sound';

/*
 * Finger auflegen (#106): eine Spielfläche, auf die alle gleichzeitig einen Finger legen; nach zwei Sekunden lost sie
 * einen Finger aus. Aus `StarterHelper.tsx` herausgelöst, damit klassische Seite und Konsole (#651) dieselbe Fläche
 * nutzen. Ohne Touch lassen sich Test-Finger hinzufügen.
 */

interface TouchFinger {
  id: number;
  x: number;
  y: number;
  color: string;
  simulated?: boolean;
}

const FINGER_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];

/** Zustand und Gesten der Fläche. */
export function useFingerPad() {
  const padRef = useRef<HTMLDivElement>(null);
  const [fingers, setFingers] = useState<TouchFinger[]>([]);
  const [winnerFingerId, setWinnerFingerId] = useState<number | null>(null);
  const [countdownMs, setCountdownMs] = useState<number | null>(null);

  useEffect(() => {
    if (winnerFingerId !== null) return;
    if (fingers.length < 2) {
      setCountdownMs(null);
      return;
    }
    const started = Date.now();
    const duration = 2000;
    setCountdownMs(duration);

    const timer = window.setInterval(() => {
      const left = duration - (Date.now() - started);
      if (left <= 0) {
        window.clearInterval(timer);
        setCountdownMs(0);
        setFingers((current) => {
          if (current.length >= 2) {
            const picked = current[randomInt(0, current.length - 1)]!;
            setWinnerFingerId(picked.id);
            sound.play('sieg');
          }
          return current;
        });
      } else {
        setCountdownMs(left);
      }
    }, 80);

    return () => window.clearInterval(timer);
  }, [fingers.length, winnerFingerId]);

  const toLocalPercent = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 50, y: 50 };
    return {
      x: Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(12, Math.min(88, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (winnerFingerId !== null) {
      // Nach einem Ergebnis startet ein neuer Tipp eine frische Runde.
      setWinnerFingerId(null);
      setFingers([]);
    }
    const pos = toLocalPercent(e.clientX, e.clientY);
    setFingers((prev) => {
      if (prev.some((f) => f.id === e.pointerId)) return prev;
      const color = FINGER_COLORS[prev.length % FINGER_COLORS.length]!;
      return [...prev, { id: e.pointerId, x: pos.x, y: pos.y, color }];
    });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (winnerFingerId !== null) return;
    const pos = toLocalPercent(e.clientX, e.clientY);
    setFingers((prev) => prev.map((f) => (f.id === e.pointerId ? { ...f, x: pos.x, y: pos.y } : f)));
  };

  const onPointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (winnerFingerId !== null) return;
    setFingers((prev) => prev.filter((f) => f.id !== e.pointerId || f.simulated));
  };

  const addSimulatedFinger = () => {
    setWinnerFingerId(null);
    setFingers((prev) => {
      if (prev.length >= 6) return prev;
      const id = -1 - prev.length;
      const angle = (prev.length / 6) * Math.PI * 2;
      const x = 50 + Math.cos(angle) * 26;
      const y = 50 + Math.sin(angle) * 26;
      const color = FINGER_COLORS[prev.length % FINGER_COLORS.length]!;
      return [...prev, { id, x, y, color, simulated: true }];
    });
  };

  const resetFingers = () => {
    setFingers([]);
    setWinnerFingerId(null);
    setCountdownMs(null);
  };

  return { padRef, fingers, winnerFingerId, countdownMs, onPointerDown, onPointerMove, onPointerUpOrCancel, addSimulatedFinger, resetFingers };
}

export type FingerPad = ReturnType<typeof useFingerPad>;

/** Die Fläche selbst. */
export function FingerPadView({ pad }: { pad: FingerPad }) {
  const { padRef, fingers, winnerFingerId, countdownMs, onPointerDown, onPointerMove, onPointerUpOrCancel } = pad;
  return (
    <div
      ref={padRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUpOrCancel}
      onPointerCancel={onPointerUpOrCancel}
      style={{ touchAction: 'none' }}
      className="relative h-72 w-full select-none overflow-hidden rounded-2xl border-2 border-dashed border-accent/60 bg-surface-2"
    >
      {fingers.length === 0 && (
        <div className="pointer-events-none flex h-full flex-col items-center justify-center gap-1 p-4 text-center text-sm text-muted">
          <span className="text-3xl" aria-hidden="true">🖐️</span>
          <span>Mindestens 2 Finger auf das Feld legen und kurz halten</span>
        </div>
      )}

      {countdownMs !== null && countdownMs > 0 && winnerFingerId === null && (
        <div className="pointer-events-none absolute inset-x-0 top-3 text-center">
          <span className="rounded-full bg-surface/90 px-3 py-1 text-xs font-bold tabular-nums shadow">
            Auswahl in {(countdownMs / 1000).toFixed(1)} s …
          </span>
        </div>
      )}

      {winnerFingerId !== null && (
        <div className="pointer-events-none absolute inset-x-0 top-3 text-center">
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink shadow">
            👑 Dieser Finger beginnt! (Tippen für neue Runde)
          </span>
        </div>
      )}

      {fingers.map((f, idx) => {
        const isWinner = winnerFingerId === f.id;
        const faded = winnerFingerId !== null && !isWinner;
        return (
          <div
            key={f.id}
            style={{
              left: `${f.x}%`,
              top: `${f.y}%`,
              backgroundColor: f.color,
            }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-200 flex items-center justify-center font-bold text-white shadow-lg ${
              isWinner ? 'h-20 w-20 ring-4 ring-white scale-110' : 'h-16 w-16'
            } ${faded ? 'opacity-25 scale-75' : 'opacity-95'}`}
          >
            {isWinner ? '👑' : idx + 1}
          </div>
        );
      })}
    </div>
  );
}
