import { createBrezelbach, type BrezelbachState, sanitizeBrezelbach, shareMartin, canShareMartin } from '@brett-und-blatt/brezelbach';
import { BREZELBACH_KEY } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { passBook } from './passes';

/*
 * Die Martinsbrezel mit einem anderen Pass teilen (#958): Auf demselben Gerät (Familie, Hot-Seat) bekommen beide den
 * Zunfttag des Klosters und das Fundstück „Geteilte Martinsbrezel“. Geschrieben wird über den Pass-Speicher des Geräts
 * (`passBook.updateStored`), nichts geht über den Server. Gäste zeichnen nichts auf und sind keine Partner.
 */

export interface SharePartner {
  id: string;
  name: string;
  avatar: string;
}

/** Die anderen Pässe auf diesem Gerät, mit denen sich teilen lässt (ohne den aktiven und ohne Gäste). */
export function sharePartners(): SharePartner[] {
  const active = passBook.activeId();
  return passBook
    .list()
    .filter((entry) => entry.id !== active && !entry.guest)
    .map((entry) => ({ id: entry.id, name: entry.name, avatar: entry.avatar }));
}

/**
 * Teilt die Martinsbrezel des aktiven Passes mit `partnerId`: Der Partner bekommt Zunfttag und Fundstück, wenn er noch nicht
 * geteilt hat. Gibt zurück, ob der Partner etwas bekommen hat; der aktive Pass wird von der Seite gebucht.
 */
export function shareMartinWith(partnerId: string, now: number): boolean {
  let benefited = false;
  const device = deviceCounterId();
  passBook.updateStored(partnerId, BREZELBACH_KEY, (raw) => {
    let state: BrezelbachState = createBrezelbach();
    try {
      state = sanitizeBrezelbach(raw ? JSON.parse(raw) : null);
    } catch {
      // kaputter Stand: neu anfangen
    }
    if (!canShareMartin(state, now)) return raw ?? JSON.stringify(state);
    benefited = true;
    return JSON.stringify(shareMartin(state, device, now));
  });
  return benefited;
}
