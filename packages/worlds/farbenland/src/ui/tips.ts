import { useCallback, useState } from 'react';

/* Erste Schritte: kleine Karten, die sich beim Spielen selbst abhaken. Gemerkt je Gerät. */

export const TIPS = [
  { id: 'waehlen', title: 'Wähle Bauern', mouse: 'Zieh mit der linken Maustaste einen Rahmen um deine Bauern.', touch: 'Tippe einen Bauern an oder nimm „Bauer“ unten links.' },
  { id: 'sammeln', title: 'Lass sie sammeln', mouse: 'Rechtsklick auf eine Farbblume oder einen Baum.', touch: 'Tippe dann auf eine Farbblume oder einen Baum.' },
  { id: 'muehle', title: 'Baue eine Farbmühle', mouse: 'Bauern wählen, „Bauen“ (Q), dann die Farbmühle und ein freier Platz.', touch: 'Bauern wählen, „Bauen“, Farbmühle, Platz suchen und bestätigen.' },
  { id: 'figuren', title: 'Stelle Figuren her', mouse: 'Ohne Auswahl liegen Bauer, Läufer und Pinselbube auf Q, W und E.', touch: 'Tippe unten auf Bauer oder Läufer.' },
  { id: 'losschicken', title: 'Schick Figuren los', mouse: '„Alle Figuren“ wählen und weit in die Karte rechtsklicken: Läufer ziehen eine Farbspur.', touch: '„Alle“ wählen und ein Ziel antippen: Läufer ziehen eine Farbspur.' },
  { id: 'flaeche', title: 'Färbt zehn Prozent der Karte', mouse: 'Mühlen und Pinselbuben färben am meisten. Die Fläche steht oben in der Mitte.', touch: 'Mühlen und Pinselbuben färben am meisten. Die Fläche steht oben.' },
] as const;

export const TIPS_KEY = 'brett-und-blatt:farbenland-tipps';
interface TipState {
  done: string[];
  off: boolean;
}

export function parseTips(raw: string | null): TipState {
  try {
    const v = JSON.parse(raw ?? '') as Partial<TipState>;
    return { done: Array.isArray(v.done) ? v.done.filter((d) => TIPS.some((t) => t.id === d)) : [], off: v.off === true };
  } catch {
    return { done: [], off: false };
  }
}
export function nextTip(state: TipState): (typeof TIPS)[number] | null {
  return state.off ? null : (TIPS.find((t) => !state.done.includes(t.id)) ?? null);
}

/** Hakt einen Schritt ab. Wer schon eine Mühle baut, braucht Auswählen und Sammeln nicht mehr erklärt zu bekommen. */
export function finishTip(state: TipState, id: string): TipState {
  const ids = id === 'muehle' ? ['waehlen', 'sammeln', 'muehle'] : [id];
  const fresh = ids.filter((d) => !state.done.includes(d) && TIPS.some((t) => t.id === d));
  return fresh.length === 0 ? state : { ...state, done: [...state.done, ...fresh] };
}

const load = (): TipState => {
  try {
    return parseTips(localStorage.getItem(TIPS_KEY));
  } catch {
    return { done: [], off: false };
  }
};
const save = (s: TipState): void => {
  try {
    localStorage.setItem(TIPS_KEY, JSON.stringify(s));
  } catch {
    // Ohne Speicher gelten die Schritte nur für diese Sitzung.
  }
};

export function useTips() {
  const [state, setState] = useState(load);
  const update = useCallback((fn: (s: TipState) => TipState) => {
    setState((s) => {
      const next = fn(s);
      if (next !== s) save(next);
      return next;
    });
  }, []);
  const done = useCallback((id: string) => update((s) => finishTip(s, id)), [update]);
  const dismiss = useCallback(() => update((s) => ({ ...s, off: true })), [update]);
  const restart = useCallback(() => update(() => ({ done: [], off: false })), [update]);
  return { state, current: nextTip(state), done, dismiss, restart };
}
