import { useCallback, useEffect, useState } from 'react';
import { MEADOW, TURNIP, targetOf } from '@brett-und-blatt/game-turnip-patch';
import { botZug, dauerMs, dran, mensch, neuePartie, platzName, vorbei, ziehe, zuege, type Aufstellung, type Partie } from '../ruebenacker/partie';

/*
 * Die Partie auf dem Rübenhügel als Zustand der Bühne: Sie läuft nur auf diesem Gerät. Bots ziehen mit Verzögerung,
 * damit man den Hasen zusehen kann; Menschen erst, wenn alles steht.
 */

const seed = (): string => `ruebe-${Math.floor(Math.random() * 1e12)}`;
const feldName = (f: number): string => (f === MEADOW ? 'Wiese' : f === TURNIP ? 'Rübe' : `${f}`);

export function useRuebenacker() {
  const [partie, setPartie] = useState<Partie | null>(null);
  const [nah, setNah] = useState(false);
  const [ruht, setRuht] = useState(true);
  const ende = useCallback(() => setPartie(null), []);
  const start = (a: Aufstellung) => {
    setRuht(true);
    setPartie(neuePartie(a, seed()));
  };
  const zieh = useCallback((move: Parameters<typeof ziehe>[1]) => {
    setRuht(false);
    setPartie((p) => (p && zuege(p).some((m) => m.type === move.type && (m.type !== 'hop' || (move.type === 'hop' && m.hare === move.hare))) ? ziehe(p, move) : p));
  }, []);

  useEffect(() => {
    if (!partie) return;
    const t = window.setTimeout(() => setRuht(true), dauerMs(partie) + 250);
    return () => window.clearTimeout(t);
  }, [partie]);

  useEffect(() => {
    if (!partie || !ruht || vorbei(partie) || mensch(partie)) return;
    const t = window.setTimeout(() => zieh(botZug(partie, seed())), 1100);
    return () => window.clearTimeout(t);
  }, [partie, ruht, zieh]);

  const panel = ((): { titel: string; untertitel?: string; text?: string; buttons: { label: string; run: () => void; bleibt?: boolean }[] } | null => {
    const knopf = (label: string, run: () => void) => ({ label, run, bleibt: true });
    if (!partie) {
      if (!nah) return null;
      return {
        titel: 'Rübenacker',
        text: 'Wer bringt zuerst einen Hasen zur Riesenrübe?',
        buttons: [
          knopf('Gegen zwei Bots', () => start({ plaetze: 3, menschen: 1, variant: 'turn' })),
          knopf('Zu zweit hier', () => start({ plaetze: 2, menschen: 2, variant: 'turn' })),
          knopf('Mit Maulwurf (leichter)', () => start({ plaetze: 3, menschen: 1, variant: 'mole' })),
        ],
      };
    }
    const aufhoeren = knopf('Aufhören', ende);
    if (vorbei(partie)) return { titel: 'Rübenacker', text: partie.meldung, buttons: [knopf('Noch einmal', () => start({ plaetze: partie.stand.seats, menschen: partie.menschen, variant: partie.stand.variant })), aufhoeren] };
    const wer = platzName(partie, dran(partie));
    const amZug = ruht && mensch(partie);
    const karte = partie.stand.card;
    const text = `${partie.meldung} ${amZug ? (karte ? `${wer === 'Du' ? 'Du hast' : `${wer} hat`} eine ${karte} gezogen. Welcher Hase?` : `${wer === 'Du' ? 'Du bist' : `${wer} ist`} dran.`) : ''}`.trim();
    const buttons = !amZug
      ? // Solange andere ziehen, liegt auf E und A nichts Folgenreiches: „Aufhören“ steht an zweiter Stelle.
        [knopf('Warten …', () => {})]
      : zuege(partie)
          .map((m) => {
            if (m.type === 'draw') return { fern: 0, ...knopf('Karte ziehen', () => zieh(m)) };
            const von = partie.stand.hares[dran(partie)]![m.hare]!;
            const hin = targetOf(partie.stand, von, karte!);
            return { fern: von, ...knopf(`Hase: ${feldName(von)} → ${feldName(hin)}`, () => zieh(m)) };
          })
          // Der vorderste Hase steht vorn (E und Controller A); gleiche Knöpfe (mehrere Hasen auf der Wiese) nur einmal.
          .sort((a, b) => b.fern - a.fern)
          .filter((b, i, alle) => alle.findIndex((x) => x.label === b.label) === i)
          .map(({ label, run, bleibt }) => ({ label, run, bleibt }));
    return { titel: 'Rübenacker', text, buttons: [...buttons, aufhoeren] };
  })();

  return { partie, panel, nah, setNah, ende, zieh: darfZiehen(partie) && ruht ? zieh : undefined };
}

const darfZiehen = (p: Partie | null): boolean => p !== null && !vorbei(p) && mensch(p);
