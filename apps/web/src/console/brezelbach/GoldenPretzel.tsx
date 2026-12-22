import { GOLDEN_SHOW_MS, GOLDEN_SLOTS, canClaimGolden, goldenDelay, type BrezelbachState, pastryText } from '@brett-und-blatt/brezelbach';
import { useEffect, useRef, useState } from 'react';
import { sound } from '../../lib/sound';
import { goldenSoundEnabled, usePastry } from '../../lib/brezelbachStore';
import { BrezelbachArt } from './art';

/** Nur im Dev-Server: `?goldbrezel=sofort` lässt sie nach 3 Sekunden erscheinen. */
function quickStart(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && window.location.href.includes('goldmutschel=sofort');
}

/**
 * Zeitgeber der goldenen Brezel (#883): zählt nur sichtbare Zeit, würfelt Abstand und Stelle (`Math.random` nur hier).
 * Gibt die Stelle (0 … 4) zurück, solange sie in der Backstube liegt, sonst `null`; `claim` nach dem Antippen,
 * `dismiss` räumt sie ohne Meldung weg.
 */
export function useGoldenPretzel(state: BrezelbachState, enabled: boolean): { slot: number | null; take: () => void } {
  const [slot, setSlot] = useState<number | null>(null);
  const clock = useRef(0);
  const due = useRef(quickStart() ? 3000 : goldenDelay(Math.random(), false));
  const until = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!enabled) {
      until.current = null;
      setSlot(null);
      return;
    }
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      clock.current += 1000;
      if (until.current !== null) {
        if (clock.current >= until.current) {
          // Verpasst: still verschwinden, die nächste kommt früher.
          until.current = null;
          due.current = clock.current + goldenDelay(Math.random(), true);
          setSlot(null);
        }
      } else if (clock.current >= due.current) {
        if (canClaimGolden(stateRef.current, Date.now())) {
          until.current = clock.current + GOLDEN_SHOW_MS;
          setSlot(Math.floor(Math.random() * GOLDEN_SLOTS));
          // Hinweiston (#925), abschaltbar auf der Seite; hilft auch, wenn man nicht hinschaut.
          if (goldenSoundEnabled()) sound.play('nh-gold-glanz');
        } else {
          due.current = clock.current + goldenDelay(Math.random(), true);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  const take = () => {
    until.current = null;
    due.current = clock.current + goldenDelay(Math.random(), false);
    setSlot(null);
  };
  return { slot, take };
}

/** Die goldene Brezel an einer von fünf festen Stellen um die große Brezel; `label` nennt ihre Wirkung. */
export function GoldenPretzel({ slot, onTake, label }: { slot: number | null; onTake: () => void; label: string }) {
  const pastry = usePastry();
  return (
    <>
      <p className="bzb-sr" aria-live="polite">
        {slot !== null ? pastryText('Eine goldene Mutschel liegt in der Backstube.', pastry) : ''}
      </p>
      {slot !== null && (
        <button type="button" className={`bzb-golden bzb-golden-slot-${slot}`} data-kns-id="golden" aria-label={`${pastryText('Goldene Mutschel', pastry)}: ${pastryText(label, pastry)}`} onClick={onTake}>
          <BrezelbachArt kind="golden-pretzel" />
        </button>
      )}
    </>
  );
}
