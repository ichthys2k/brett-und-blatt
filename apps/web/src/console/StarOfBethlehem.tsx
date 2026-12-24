import { isStickerLook } from '@brett-und-blatt/ui';
import { STAR_FLIGHT_MS, canClaimStar, claimStar, starDelay, starsTotal, type BrezelbachState, type StarReward, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { useEffect, useRef, useState } from 'react';
import paintedStarUrl from '../assets/brezelbach/stern-bethlehem.webp';
import stickerStarUrl from '../assets/sticker/brezelbach/stern-bethlehem.svg?no-inline';
import { updateBrezelbach } from '../lib/brezelbachStore';
import { announceReward } from '../lib/rewardFx';
import { storyActive } from '../lib/seasonEvent';
import { passSyncSoon } from '../lib/playerPass';
import { sound } from '../lib/sound';

/*
 * Der Stern von Bethlehem (W6, #891): In der Saison zieht ab und zu ein Stern über die Kopfzeile – auch in der Partie,
 * nie über dem Spielfeld. Antippen gibt Festbrezeln und lässt manchmal eine Krippenfigur finden. Gezeichnet wird nur
 * mit einer CSS-Bewegung (kein Zeichnen je Bild); bei „weniger Bewegung“ steht ein ruhiger Knopf in der Ecke.
 * Der Zufall (Wartezeiten) kommt nur hier vor; das Paket bleibt rein.
 */

/** Nur im Dev-Server: `?stern=sofort` lässt ihn nach 3 Sekunden erscheinen. */
function quickStart(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && window.location.href.includes('stern=sofort');
}

const calmMotion = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bei „weniger Bewegung“ bleibt der ruhige Knopf länger stehen. */
const CALM_STAY_MS = 60_000;

export function StarOfBethlehem({ state, device, enabled }: { state: BrezelbachState; device: string; enabled: boolean }) {
  const [shown, setShown] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const clock = useRef(0);
  const due = useRef(quickStart() ? 3000 : starDelay(Math.random(), 'first'));
  const until = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!enabled) {
      until.current = null;
      setShown(false);
      return;
    }
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      clock.current += 1000;
      if (until.current !== null) {
        if (clock.current >= until.current) {
          // Verpasst: still verschwinden, der nächste kommt früher.
          until.current = null;
          due.current = clock.current + starDelay(Math.random(), 'missed');
          setShown(false);
        }
      } else if (clock.current >= due.current) {
        if (canClaimStar(stateRef.current, Date.now())) {
          until.current = clock.current + (calmMotion() ? CALM_STAY_MS : STAR_FLIGHT_MS);
          setShown(true);
        } else {
          due.current = clock.current + starDelay(Math.random(), 'missed');
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  useEffect(() => {
    if (note === null) return;
    const id = window.setTimeout(() => setNote(null), 7000);
    return () => window.clearTimeout(id);
  }, [note]);

  const take = () => {
    let reward: StarReward | null = null;
    updateBrezelbach((s) => {
      const r = claimStar(s, device, Date.now(), starsTotal(s), storyActive());
      reward = r.reward;
      // Belohnungs-Effekt: vor dem Speichern anmelden (der Vorrat zeigt die Brezeln erst beim Eintreffen).
      if (r.reward) {
        announceReward({ kind: 'bake', icon: 'star', pretzels: r.reward.pretzels, title: 'Der Stern von Bethlehem!', detail: r.reward.figure ? `Krippenfigur gefunden: ${r.reward.figure.name}` : `${Math.round(r.reward.seconds / 60)} Min. Backzeit als Festmutscheln` });
      }
      return r.state;
    });
    until.current = null;
    due.current = clock.current + starDelay(Math.random(), 'after');
    setShown(false);
    const got = reward as StarReward | null;
    if (!got) return;
    sound.play('nh-gold-glanz');
    passSyncSoon(2000);
    // Die Karte des Belohnungs-Effekts zeigt die Brezeln; der Hinweis bleibt nur für den Fund einer Krippenfigur.
    setNote(got.figure ? `Du hast eine Krippenfigur gefunden: ${got.figure.name}. ${got.figure.text}` : null);
  };

  if (!enabled) return null;
  return (
    <>
      <p className="kns-star-sr" aria-live="polite">
        {shown ? pastryText('Ein Stern zieht über die Kopfzeile. Antippen bringt Festmutscheln.', activePastry(state)) : ''}
      </p>
      {shown && (
        <button type="button" className="kns-star" data-kns-id="star" aria-label={pastryText('Stern von Bethlehem: Festmutscheln holen', activePastry(state))} onClick={take}>
          <img src={isStickerLook() ? stickerStarUrl : paintedStarUrl} alt="" decoding="async" draggable={false} />
        </button>
      )}
      {note && (
        <p className="kns-star-note" role="status">
          🌟 {note}
        </p>
      )}
    </>
  );
}
