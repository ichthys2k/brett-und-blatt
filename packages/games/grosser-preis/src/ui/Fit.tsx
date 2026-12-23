import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Verkleinert Schrift und Bild (`--gp-fit`), bis alles in die Fläche passt – am Beamer mit 720 Zeilen wäre sonst die Lösung
 * hinter der Knopfleiste abgeschnitten. Passt es auch dann nicht, lässt sich scrollen.
 */
export function Fit({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fit = () => {
    const box = ref.current;
    if (!box) return;
    let scale = 1;
    box.style.setProperty('--gp-fit', '1');
    while (scale > 0.45 && box.scrollHeight > box.clientHeight + 1) {
      scale -= 0.05;
      box.style.setProperty('--gp-fit', scale.toFixed(2));
    }
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    // Bilder sind erst nach dem Laden so hoch wie sie sind.
    box.addEventListener('load', fit, true);
    box.addEventListener('loadedmetadata', fit, true);
    return () => {
      observer.disconnect();
      box.removeEventListener('load', fit, true);
      box.removeEventListener('loadedmetadata', fit, true);
    };
  }, []);
  return (
    <div ref={ref} className="gp-content">
      {children}
    </div>
  );
}
