import { useState } from 'react';
import { XMAS_FEASTS, canCelebrate, canOpenDoor, celebrate, doorIsOpen, doorsOpen, doorsTaken, eventYear, feastIsDone, feastsOpen, formatPretzels, openDoor, tick, type XmasReward, type BrezelbachState, activePastry, pastryText, type Pastry } from '@brett-und-blatt/brezelbach';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { updateBrezelbach, usePastry } from '../../lib/brezelbachStore';
import { passSyncSoon } from '../../lib/playerPass';
import { announceReward } from '../../lib/rewardFx';
import { sound } from '../../lib/sound';

/*
 * Adventskalender und Feste der Weihnachtsbäckerei (W3, #888): 24 Türchen, Nikolaustag und Neujahrsbrezel.
 * Nur sichtbar, solange die Saison läuft. Verpasste Türchen lassen sich bis Dreikönig nachholen, ohne Druck.
 */

function message(reward: XmasReward, pastry: Pastry): string {
  const got = reward.pretzels > 0 ? pastryText(` Dazu ${formatPretzels(reward.pretzels)} Festmutscheln im Vorrat.`, pastry) : '';
  if (reward.kind === 'door') return reward.door === 24 ? `Heiligabend! Das letzte Türchen ist offen, und alle Zünfte feiern.${got}` : `Türchen ${reward.door} ist offen.${got}`;
  return `${XMAS_FEASTS.find((f) => f.id === reward.kind)!.text}${got}`;
}

/** Karte des Belohnungs-Effekts zu einem Türchen oder Fest. */
function fxFor(reward: XmasReward) {
  const minutes = Math.round(reward.seconds / 60);
  if (reward.kind === 'door') {
    return { kind: 'bake' as const, pretzels: reward.pretzels, title: reward.door === 24 ? 'Heiligabend! Das letzte Türchen' : `Türchen ${reward.door} ist offen!`, detail: `${minutes} Min. Backzeit als Festmutscheln${reward.guilds ? ' · alle Zünfte feiern' : ''}` };
  }
  const feast = XMAS_FEASTS.find((f) => f.id === reward.kind)!;
  return { kind: 'bake' as const, pretzels: reward.pretzels, title: `${feast.name}!`, detail: `${minutes} Min. Backzeit als Festmutscheln · alle Zünfte feiern` };
}

export function AdventCalendar({ state, now, device }: { state: BrezelbachState; now: number; device: string }) {
  const [notice, setNotice] = useState<string | null>(null);
  const pastry = usePastry();
  const date = new Date(now);
  const year = eventYear(date);
  if (year === null) return null;
  const open = doorsOpen(date);
  const taken = doorsTaken(state, year);
  const feasts = feastsOpen(date);

  const act = (run: (s: BrezelbachState) => { state: BrezelbachState; reward: XmasReward | null }) => {
    let reward: XmasReward | null = null;
    updateBrezelbach((s) => {
      const t = tick(s, device, Date.now()).state;
      const r = run(t);
      reward = r.reward;
      // Belohnungs-Effekt: vor dem Speichern anmelden, damit der Vorrat die Brezeln erst beim Eintreffen zeigt.
      if (r.reward) announceReward(fxFor(r.reward));
      return r.state;
    });
    const got = reward as XmasReward | null;
    if (!got) return;
    setNotice(message(got, pastry));
    sound.play(got.kind === 'door' ? 'nh-schellen-kurz' : 'nh-schellen-lang');
    passSyncSoon(2000);
  };

  return (
    <KnsSection title="Adventskalender" hint={`${taken} von 24 Türchen offen – verpasste lassen sich bis Dreikönig nachholen.`}>
      {notice && (
        <KnsBanner tone="success" title={notice} onClose={() => setNotice(null)} />
      )}
      {feasts.map((id) => {
        const feast = XMAS_FEASTS.find((f) => f.id === id)!;
        const done = feastIsDone(state, year, id);
        return (
          <div key={id} className="bzb-feast">
            <span aria-hidden="true">{feast.emoji}</span> <strong>{feast.name}</strong>{' '}
            {done ? (
              <span>Gefeiert ✅</span>
            ) : (
              <KnsButton disabled={!canCelebrate(state, now, id)} onClick={() => act((s) => celebrate(s, device, Date.now(), id))}>
                Feiern
              </KnsButton>
            )}
          </div>
        );
      })}
      <ul className="bzb-doors" aria-label="Türchen des Adventskalenders">
        {Array.from({ length: 24 }, (_, i) => i + 1).map((door) => {
          const done = doorIsOpen(state, year, door);
          const ready = canOpenDoor(state, now, door);
          const label = done ? `Türchen ${door}, offen` : ready ? `Türchen ${door} öffnen` : door > open ? `Türchen ${door}, erst am ${door}. Dezember` : `Türchen ${door}, heute ist die Tagesration voll`;
          return (
            <li key={door}>
              <button type="button" className={`bzb-door${done ? ' bzb-door-open' : ''}${ready ? ' bzb-door-ready' : ''}`} disabled={!ready} aria-label={label} onClick={() => act((s) => openDoor(s, device, Date.now(), door))}>
                <span aria-hidden="true">{done ? '🎁' : door}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </KnsSection>
  );
}
