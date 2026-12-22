import { useEffect, useState } from 'react';
import { CRIB_FIGURES, RESIDENTS, TREATS, TREAT_PERCENT, buyTreat, canBuyTreat, eventFor, formatPretzels, hasTreat, tick, treatCost, treatCount, type BrezelbachState, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { updateBrezelbach } from '../../lib/brezelbachStore';
import { ALBUM_KEY, sanitizeAlbum } from '../../lib/album';
import { passSyncSoon } from '../../lib/playerPass';
import { saveFinds } from '../../lib/passRecorder';
import { BREZELBACH_ALBUM_TOTAL } from '../../lib/brezelbachAlbum';
import { sound } from '../../lib/sound';
import { treatArt } from './art';

/*
 * Weihnachtsgebäck (W4, #889): acht Sorten der Weihnachtsbäckerei als Sammlung. Gekauft wird in der Saison, die Sammlung
 * bleibt für immer und lässt alle Gebäude je Sorte 1 % mehr backen. Jede Sorte kommt ins Album (Kapitel „Brezelbach“).
 */
export function TreatShelf({ state, now, device }: { state: BrezelbachState; now: number; device: string }) {
  const inSeason = eventFor(new Date(now)) !== null;
  const count = treatCount(state);
  const [last, setLast] = useState<string | null>(null);
  const owned = TREATS.filter((t) => hasTreat(state, t.id)).map((t) => t.id);
  const ownedKey = owned.join(',');

  // Gesammelte Sorten ins Album eintragen (nur neue; das Album behält den Zeitpunkt des ersten Fundes).
  useEffect(() => {
    if (owned.length === 0) return;
    let known: string[] = [];
    try {
      known = Object.keys(sanitizeAlbum(JSON.parse(window.localStorage.getItem(ALBUM_KEY) ?? 'null')).brezelbach?.found ?? {});
    } catch {
      known = [];
    }
    const fresh = owned.filter((id) => !known.includes(id));
    if (fresh.length > 0) saveFinds('brezelbach', BREZELBACH_ALBUM_TOTAL, fresh);
  }, [ownedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!inSeason && count === 0) return null;

  const buy = (id: string) => {
    let bought = false;
    updateBrezelbach((s) => {
      const t = tick(s, device, Date.now()).state;
      const next = buyTreat(t, device, Date.now(), id);
      bought = next !== t;
      return next;
    });
    if (!bought) return;
    setLast(TREATS.find((t) => t.id === id)!.name);
    sound.play('nh-wappen-stempel');
    passSyncSoon(2000);
  };

  return (
    <KnsSection title="Weihnachtsgebäck" hint={`${count} von ${TREATS.length} Sorten gesammelt – jede lässt alle Gebäude ${TREAT_PERCENT} % mehr backen und bleibt für immer.${inSeason ? '' : ' Neue Sorten gibt es wieder in der Weihnachtsbäckerei.'}`}>
      {last && <p role="status" className="bzb-treat-note">{last} ist gebacken und liegt in der Sammlung. 🎄</p>}
      <ul className="bzb-treats" aria-label="Weihnachtsgebäck">
        {/* Gesammelte Sorten und nur die nächste (#1029); die übrigen kommen nach und nach dazu. */}
        {TREATS.filter((t) => hasTreat(state, t.id) || t === TREATS.find((u) => !hasTreat(state, u.id))).map((treat) => {
          const have = hasTreat(state, treat.id);
          const cost = treatCost(state, treat);
          const can = canBuyTreat(state, now, treat.id);
          return (
            <li key={treat.id} className={`bzb-treat${have ? ' bzb-treat-have' : ''}`}>
              <span className="bzb-treat-art" aria-hidden="true">{treatArt(treat.id, treat.emoji)}</span>
              <strong>{treat.name}</strong>
              <span className="bzb-treat-text">{treat.text}</span>
              {have ? (
                <span>Gesammelt ✅</span>
              ) : (
                <KnsButton disabled={!can} onClick={() => buy(treat.id)} aria-label={`${treat.name} backen für ${pastryText(`${formatPretzels(cost)} Mutscheln`, activePastry(state))}`}>
                  {inSeason ? `${formatPretzels(cost)} ✴` : 'Nur in der Saison'}
                </KnsButton>
              )}
            </li>
          );
        })}
      </ul>
      {TREATS.length - count > 1 && <p className="bzb-hidden">Noch {TREATS.length - count - 1} weitere Sorten warten auf dich.</p>}
    </KnsSection>
  );
}
