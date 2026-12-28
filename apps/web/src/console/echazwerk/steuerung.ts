/*
 * Controller und Pfeiltasten in der Bauansicht. Zwei Orte: der Zeiger auf dem Feld (Belegung `ABSICHTEN`) und die
 * Werkzeugleiste, sobald einer ihrer Knöpfe den Fokus hat. B wechselt; wer nur Steuerkreuz und A hat, kommt in die Leiste,
 * indem er A drückt, wo es nichts zu tun gibt.
 */
import type { Dir } from '@brett-und-blatt/fabrik';
import { collectFocusableCandidates, findNextFocusTarget, topModal, useDirectGamepad, useInputIntent, useInputSource, type InputIntent } from '@brett-und-blatt/ui';
import { useEffect, useRef, type RefObject } from 'react';
import type { Bauer } from './bauer';
import { ABSICHTEN, type Handlung } from './bedienung';
import { FLAECHE } from './flaeche';

/** Was Leiste und Tasten von der Kamera brauchen. Orte in Feldern der Baufläche. */
export interface KameraGriff {
  /** Kleiner als 1 geht näher heran. */
  zoome: (faktor: number) => void;
  /** Fliegt zum Bahnhof (`true`) oder zurück zu dem, was man vorher sah. */
  bahnhof: (hin: boolean) => void;
  mitte: () => [number, number];
  /** Drehung der Ansicht in Vierteln. */
  viertel: () => number;
  /** Diesen Punkt im Bild halten. */
  folge: (x: number, y: number) => void;
  /** Ausschlag des rechten Sticks. */
  schiebe: (x: number, y: number) => void;
}

const BREITE = FLAECHE.x1 - FLAECHE.x0;
const RICHTUNGEN = ['up', 'down', 'left', 'right'] as const;
const istRichtung = (i: InputIntent): i is (typeof RICHTUNGEN)[number] => (RICHTUNGEN as readonly string[]).includes(i);

const wurzel = (): HTMLElement | null => document.querySelector<HTMLElement>('.ezw');
const knopf = (): HTMLElement | null => {
  const el = document.activeElement;
  return el instanceof HTMLElement && wurzel()?.contains(el) && el.matches('button') ? el : null;
};
/** Das gewählte Werkzeug; bei einem hängenden Bauplan „Bauen“. */
const zurLeiste = (): void => {
  const w = wurzel();
  (w?.querySelector<HTMLElement>('[data-bauen]:not(:disabled)') ?? w?.querySelector<HTMLElement>('.ezw-unten button[aria-pressed="true"]') ?? w?.querySelector<HTMLElement>('.ezw-werkzeug'))?.focus();
};

function wandere(von: HTMLElement, richtung: (typeof RICHTUNGEN)[number]): void {
  const { candidates, byId } = collectFocusableCandidates(wurzel()!);
  const ziel = findNextFocusTarget(von.getBoundingClientRect(), candidates.filter((c) => byId.get(c.id) !== von), richtung);
  if (ziel) byId.get(ziel)?.focus();
}

export function useSteuerung(bauer: Bauer, tue: (h: Handlung) => void, griff: RefObject<KameraGriff | null>): void {
  const { inputSource } = useInputSource();
  useEffect(() => bauer.setzeQuelle(inputSource), [bauer, inputSource]);
  const stickAktiv = useRef(false);
  /** Feld, auf dem A zuletzt nichts bewirkt hat. */
  const umsonst = useRef<number | null>(null);

  useDirectGamepad(({ rightStick: { x, y } }) => {
    if (!x && !y && !stickAktiv.current) return;
    stickAktiv.current = x !== 0 || y !== 0;
    griff.current?.schiebe(x, y);
  });

  const folge = (): void => {
    const z = bauer.zeiger;
    if (z !== null) griff.current?.folge((z % BREITE) + 0.5, Math.floor(z / BREITE) + 0.5);
  };
  const benutze = (feld: number): void => {
    // Ein Bauplan wird geschoben; gesetzt wird er erst mit „Bauen“. Erst nach dem Tastendruck, sonst klickt er den Knopf gleich mit.
    if (bauer.setzt) return void setTimeout(() => wurzel()?.querySelector<HTMLElement>('[data-bauen]:not(:disabled)')?.focus());
    const nurAnfang = bauer.entwurf?.length === 1;
    const klappt = bauer.tippe(feld);
    if (klappt) umsonst.current = null;
    else if (nurAnfang || bauer.werkzeug.art === 'schauen' || umsonst.current === feld) {
      umsonst.current = null;
      zurLeiste();
    } else umsonst.current = feld;
    folge();
  };

  useInputIntent((intent, quelle) => {
    if (topModal() || intent === 'menu' || intent === 'toggleCursor') return false;
    const taste = quelle === 'keyboard';
    if (taste && !istRichtung(intent) && intent !== 'confirm' && intent !== 'cancel') return false;
    const h = ABSICHTEN[intent];
    if (!h) return true;
    // LT und RT kommen als Rollen an, der rechte Stick auch; der schiebt schon.
    if (h.art === 'zoom' && stickAktiv.current) return true;

    const amKnopf = knopf();
    if (amKnopf) {
      if (istRichtung(intent)) wandere(amKnopf, intent);
      // Die Tastatur klickt den Knopf selbst.
      else if (intent === 'confirm') {
        if (!taste) amKnopf.click();
      } else if (intent === 'cancel') amKnopf.blur();
      else if (h.art === 'zurueck' || h.art === 'vor' || h.art === 'zoom') tue(h);
      return true;
    }

    // Der erste Druck zeigt nur, wo der Zeiger steht.
    if (bauer.zeiger === null && (h.art === 'schritt' || h.art === 'benutzen')) {
      const [x, y] = griff.current?.mitte() ?? [0, 0];
      bauer.setzeZeiger(Math.min(BREITE - 1, Math.floor(y)) * BREITE + Math.min(BREITE - 1, Math.floor(x)));
      return true;
    }
    if (h.art === 'schritt') {
      bauer.schritt(((h.dir - (griff.current?.viertel() ?? 0) + 8) & 3) as Dir);
      folge();
    } else if (h.art === 'benutzen') benutze(bauer.zeiger!);
    else if (h.art === 'abbrechen' && !taste && bauer.entwurf === null && !bauer.ecke && !bauer.setzt) zurLeiste();
    else tue(h);
    return true;
  }, 20);
}
