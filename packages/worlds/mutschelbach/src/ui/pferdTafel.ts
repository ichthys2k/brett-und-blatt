/* Die Tafel neben dem Pferd: kennenlernen, pflegen, aufsteigen und Aussehen wählen. */
import { AEPFEL, FELLE, hungrig, kennt, NAMEN, SAETTEL, schmutzig, stufe, STUFEN, type PferdAkte } from '../pferd/akte';
import type { PanelModell } from './stage/types';
import type { Ruf } from './usePferd';

export const RUF_SATZ: Record<Ruf, string> = {
  kommt: 'Du pfeifst. Dein Pferd kommt.',
  weit: 'Zu weit weg: Dein Pferd hört dich nicht. Es wartet am Gestüt.',
  fremd: 'Noch kennt dich kein Pferd. Eines wartet am Gestüt vor der Stadt, im Norden (Menü „Zum Gestüt“).',
  'kein-platz': 'Hier ist kein Platz für dein Pferd.',
};

export interface TafelRueckrufe {
  aufsteigen: () => void;
  fuettern: () => void;
  buersten: () => void;
  wahl: (offen: boolean) => void;
  aendere: (was: 'fell' | 'name' | 'sattel') => void;
}

const knopf = (label: string, run: () => void) => ({ label, run, bleibt: true });

export function pferdTafel(a: PferdAkte, wahl: boolean, r: TafelRueckrufe): PanelModell {
  if (!kennt(a)) {
    return { titel: 'Ein scheues Pferd', untertitel: `Vertrauen: ${a.aepfel} von ${AEPFEL}`, text: 'Gib ihm in Ruhe ein paar Äpfel.', buttons: [knopf('Apfel anbieten', r.fuettern)] };
  }
  const name = NAMEN[a.name]!;
  if (wahl) {
    return {
      titel: name,
      untertitel: `${FELLE[a.fell]!.name}, Sattel ${SAETTEL[a.sattel]!.name}`,
      buttons: [knopf('Anderes Fell', () => r.aendere('fell')), knopf('Anderer Name', () => r.aendere('name')), knopf('Andere Satteldecke', () => r.aendere('sattel')), knopf('Fertig', () => r.wahl(false))],
    };
  }
  const s = stufe(a);
  const weiter: { name: string; ab: number } | undefined = (STUFEN as readonly { name: string; ab: number }[])[s];
  const will = [schmutzig(a) ? 'gebürstet werden' : null, hungrig(a) ? 'einen Apfel' : null].filter(Boolean).join(' und ');
  return {
    titel: name,
    untertitel: `Bindung: ${STUFEN[s - 1]!.name}`,
    text: [will ? `${name} möchte ${will}.` : '', weiter ? `Noch ${weiter.ab - a.punkte} Punkte bis „${weiter.name}“. Reiten und Pflegen bringt euch näher.` : 'Ihr seid ein Herz und eine Seele.'].filter(Boolean).join(' '),
    buttons: [
      knopf('Aufsteigen', r.aufsteigen),
      ...(schmutzig(a) ? [knopf('Bürsten', r.buersten)] : []),
      ...(hungrig(a) ? [knopf('Apfel geben', r.fuettern)] : []),
      knopf('Aussehen und Name', () => r.wahl(true)),
    ],
  };
}
