/** Zeichenaufgabe: frei zeichnen, die Musterlösung ansehen und sich selbst bewerten. Nichts verlässt das Gerät. */
import { LearnFigure } from '@brett-und-blatt/ui';
import { useRef, useState, type PointerEvent } from 'react';

const SIZE = 600;

export function DrawTask({ question, solution, onRate }: { question: string; solution: string; onRate: (ok: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const [shown, setShown] = useState(false);

  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * SIZE, ((event.clientY - box.top) / box.height) * SIZE];
  };
  const draw = (from: [number, number], to: [number, number]) => {
    const context = canvas.current!.getContext('2d')!;
    context.strokeStyle = getComputedStyle(canvas.current!).color;
    context.lineWidth = 6;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(...from);
    context.lineTo(...to);
    context.stroke();
  };

  return (
    <div className="degg-draw">
      <p>
        <b>{question}</b>
      </p>
      <canvas
        ref={canvas}
        className="degg-draw-pad"
        width={SIZE}
        height={SIZE}
        role="img"
        aria-label="Zeichenfläche"
        onPointerDown={(event) => {
          if (shown) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = at(event);
          draw(last.current, last.current);
        }}
        onPointerMove={(event) => {
          if (!last.current) return;
          const to = at(event);
          draw(last.current, to);
          last.current = to;
        }}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      {shown ? (
        <>
          <p>So könnte es aussehen:</p>
          <LearnFigure code={solution} className="degg-draw-solution" />
          <p>Passt deine Zeichnung dazu? Schau ehrlich hin.</p>
          <div className="degg-draw-actions">
            <button type="button" className="bub-game-button bub-game-primary" onClick={() => onRate(true)}>
              Passt
            </button>
            <button type="button" className="bub-game-button" onClick={() => onRate(false)}>
              Noch nicht
            </button>
          </div>
        </>
      ) : (
        <div className="degg-draw-actions">
          <button type="button" className="bub-game-button" onClick={() => canvas.current!.getContext('2d')!.clearRect(0, 0, SIZE, SIZE)}>
            Löschen
          </button>
          <button type="button" className="bub-game-button bub-game-primary" onClick={() => setShown(true)}>
            Lösung zeigen
          </button>
        </div>
      )}
    </div>
  );
}
