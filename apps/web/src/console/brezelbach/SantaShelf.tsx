import { useState } from 'react';
import { SANTA_MAX, SANTA_STEPS, buySanta, canBuySanta, eventFor, formatPretzels, santaCost, santaOf, santaPercent, tick, type BrezelbachState, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { updateBrezelbach } from '../../lib/brezelbachStore';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { santaArt } from './art';

/*
 * Der Nikolaus von Brezelbach (W5, #890): ein alter Bär im Gewand des heiligen Nikolaus, der in acht Stufen wächst.
 * Gekauft wird in der Saison, jede Stufe lässt alle Gebäude dauerhaft mehr backen.
 */
export function SantaShelf({ state, now, device }: { state: BrezelbachState; now: number; device: string }) {
  const inSeason = eventFor(new Date(now)) !== null;
  const step = santaOf(state);
  const [last, setLast] = useState<string | null>(null);
  if (!inSeason && step === 0) return null;

  const current = SANTA_STEPS.find((s) => s.step === step);
  const next = SANTA_STEPS.find((s) => s.step === step + 1);
  const cost = santaCost(state);

  const buy = () => {
    let bought = false;
    updateBrezelbach((s) => {
      const t = tick(s, device, Date.now()).state;
      const after = buySanta(t, device, Date.now());
      bought = after !== t;
      return after;
    });
    if (!bought) return;
    setLast(next!.text);
    sound.play('nh-herold');
    passSyncSoon(2000);
  };

  return (
    <KnsSection title="Der Nikolaus von Mutschelland" hint={`Stufe ${step} von ${SANTA_MAX} – alle Gebäude backen ${santaPercent(step)} % mehr, dauerhaft.${inSeason ? '' : ' Weiter geht es in der Weihnachtsbäckerei.'}`}>
      <div className="bzb-santa">
        <span className="bzb-santa-art" aria-hidden="true">{santaArt(Math.max(1, step), '🎅')}</span>
        <div className="bzb-santa-text">
          <p>{last ?? current?.text ?? 'Noch ist er nicht da. Wer ihm die Bischofsmütze schenkt, bekommt Besuch.'}</p>
          {next && cost !== null ? (
            <KnsButton disabled={!canBuySanta(state, now)} onClick={buy} aria-label={`${next.name} für ${pastryText(`${formatPretzels(cost)} Mutscheln`, activePastry(state))}`}>
              {inSeason ? `${next.name}: ${formatPretzels(cost)} ✴` : 'Nur in der Saison'}
            </KnsButton>
          ) : (
            <strong>Das Gabenfest ist gefeiert. 🌟</strong>
          )}
        </div>
      </div>
    </KnsSection>
  );
}
