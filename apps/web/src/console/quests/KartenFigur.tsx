import { geberVon } from '@brett-und-blatt/figur3d/geber';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { useGeberBild } from '../../lib/useGeberBild';

/*
 * Die Figur auf einer Geschichtenkarte: lebendig, solange die Karte zu sehen ist, sonst ein festes Bild. Jede lebendige
 * Figur braucht eine eigene 3D-Zeichenfläche, und davon erlaubt der Browser nur wenige gleichzeitig.
 */

const Buehne = lazy(() => import('@brett-und-blatt/figur3d').then((m) => ({ default: m.GeberStage })));

function useZuSehen() {
  const ref = useRef<HTMLDivElement>(null);
  const [zu, setZu] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const beobachter = new IntersectionObserver(([e]) => setZu(!!e?.isIntersecting), { threshold: 0.6 });
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);
  return { ref, zu };
}

/** `ruht`: Ein Fenster liegt darüber, dann steht hinten alles still. */
export function KartenFigur({ name, ruht }: { name: string; ruht: boolean }) {
  const { ref, zu } = useZuSehen();
  const bild = useGeberBild(name, false, QUEST_FIGURES[name]?.full);
  const geber = geberVon(name);
  const [winkt, setWinkt] = useState(0);
  const still = bild ? <img className="kns-story-giver" src={bild} alt="" /> : null;
  return (
    <div ref={ref} className="kns-story-figure" onClick={() => setWinkt((n) => n + 1)}>
      {geber && zu && !ruht && canUseWebGL() ? (
        <Suspense fallback={still}>
          <Buehne className="kns-story-stage3d" geber={geber} label={name} geste="winken" play={winkt} />
        </Suspense>
      ) : (
        still
      )}
    </div>
  );
}
