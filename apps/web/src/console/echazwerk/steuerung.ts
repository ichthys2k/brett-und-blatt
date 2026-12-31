/*
 * Controller und Pfeiltasten in der Bauansicht. Zwei Orte: der Zeiger auf dem Feld (Belegung `ABSICHTEN`) und die
 * Werkzeugleiste, sobald einer ihrer Knöpfe den Fokus hat. B wechselt; wer nur Steuerkreuz und A hat, kommt in die Leiste,
 * indem er A drückt, wo es nichts zu tun gibt.
 */
import type { Dir } from '@brett-und-blatt/fabrik';
import { collectFocusableCandidates, findNextFocusTarget, topModal, useDirectGamepad, useInputIntent, useInputSource, type InputIntent } from '@brett-und-blatt/ui';
import { useEffect, useRef, type RefObject } from 'react';
import type { Bauer } from './bauer';
import { ABSICHTEN, TASTEN, type Handlung } from './bedienung';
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
/** Liegt ein Fenster darüber? Die Baufläche selbst zählt nicht: In der offenen Welt ist sie eines, damit die Welt ruht. */
const verdeckt = (): boolean => topModal()?.classList.contains('ezw') === false;
const knopf = (): HTMLElement | null => {
  const el = document.activeElement;
  return el instanceof HTMLElement && wurzel()?.contains(el) && el.matches('button') ? el : null;
};
/** Das gewählte Werkzeug; bei einem hängenden Bauplan „Bauen“. */
/** Erst nach dem Tastendruck: Sonst klickt Enter den gerade fokussierten Knopf gleich mit. */
const zurLeiste = (): void => void setTimeout(() => {
  const w = wurzel();
  (w?.querySelector<HTMLElement>('[data-bauen]:not(:disabled)') ?? w?.querySelector<HTMLElement>('.ezw-unten button[aria-pressed="true"]') ?? w?.querySelector<HTMLElement>('.ezw-werkzeug, .hfa-werkzeug'))?.focus();
});

function wandere(von: HTMLElement, richtung: (typeof RICHTUNGEN)[number]): void {
  const { candidates, byId } = collectFocusableCandidates(wurzel()!);
  const ziel = findNextFocusTarget(von.getBoundingClientRect(), candidates.filter((c) => byId.get(c.id) !== von), richtung);
  if (ziel) byId.get(ziel)?.focus();
}

/** So weit rollt ein Druck auf dem Steuerkreuz, etwa zwei Zeilen. */
const ROLLSCHRITT = 48;

/**
 * Text unter einem Knopf (etwa der Vorrat) hat nichts, worauf der Fokus wandern könnte. Solange der Kasten dieses Knopfs
 * (`section`) in die Richtung noch etwas zeigt, rollt das Steuerkreuz ihn (`data-scroll-container`), erst dann geht es weiter.
 */
export function rolle(von: Element, richtung: (typeof RICHTUNGEN)[number]): boolean {
  if (richtung !== 'up' && richtung !== 'down') return false;
  const kasten = von.closest('section')?.querySelector('[data-scroll-container]');
  if (!kasten) return false;
  const rest = richtung === 'down' ? kasten.scrollHeight - kasten.clientHeight - kasten.scrollTop : kasten.scrollTop;
  // Ein halber Bildpunkt bleibt bei Vergrößerung oft stehen.
  if (rest < 1) return false;
  kasten.scrollBy({ top: richtung === 'down' ? ROLLSCHRITT : -ROLLSCHRITT });
  return true;
}

/** Die Tasten aus `TASTEN` (Zurück, Vor, Abreißen, Zoom, Werkzeug 1 bis 6 …). */
export function useTasten(tue: (h: Handlung) => void): void {
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (verdeckt() || e.altKey) return;
      const t = TASTEN.find((x) => x.taste.toLowerCase() === e.key.toLowerCase() && Boolean(x.strg) === (e.ctrlKey || e.metaKey));
      if (!t) return;
      e.preventDefault();
      tue(t.handlung);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [tue]);
}

/** Womit sich eine andere Baufläche von der des Echazwerks unterscheidet. */
export interface SteuerungOptionen {
  /** Breite der Baufläche in Feldern. */
  breite?: number;
  /** Was A auf einem Feld tut; `false`, wenn nichts daraus wurde. Ohne Angabe wie Antippen (`bauer.tippe`). */
  tippe?: (feld: number) => boolean;
  /** Das Werkzeug sieht nur nach: Schon ein A ohne Ergebnis führt in die Leiste. */
  schaut?: () => boolean;
  /** Ruht: Die Figurensicht hat ihre eigene Belegung, Stick und Steuerkreuz gehören der Figur. */
  aus?: boolean;
}

export function useSteuerung(bauer: Bauer, tue: (h: Handlung) => void, griff: RefObject<KameraGriff | null>, optionen: SteuerungOptionen = {}): void {
  const breite = optionen.breite ?? BREITE;
  const { inputSource } = useInputSource();
  useEffect(() => bauer.setzeQuelle(inputSource), [bauer, inputSource]);
  const stickAktiv = useRef(false);
  /** Feld, auf dem A zuletzt nichts bewirkt hat. */
  const umsonst = useRef<number | null>(null);

  useDirectGamepad(({ rightStick: { x, y } }) => {
    if (optionen.aus || (!x && !y && !stickAktiv.current)) return;
    stickAktiv.current = x !== 0 || y !== 0;
    griff.current?.schiebe(x, y);
  });

  const folge = (): void => {
    const z = bauer.zeiger;
    if (z !== null) griff.current?.folge((z % breite) + 0.5, Math.floor(z / breite) + 0.5);
  };
  const benutze = (feld: number): void => {
    // Ein Bauplan wird geschoben; gesetzt wird er erst mit „Bauen“. Erst nach dem Tastendruck, sonst klickt er den Knopf gleich mit.
    if (bauer.setzt) return void setTimeout(() => wurzel()?.querySelector<HTMLElement>('[data-bauen]:not(:disabled)')?.focus());
    const nurAnfang = bauer.entwurf?.length === 1;
    const klappt = (optionen.tippe ?? ((f: number) => bauer.tippe(f)))(feld);
    if (klappt) umsonst.current = null;
    else if (nurAnfang || (optionen.schaut?.() ?? bauer.werkzeug.art === 'schauen') || umsonst.current === feld) {
      umsonst.current = null;
      zurLeiste();
    } else umsonst.current = feld;
    folge();
  };

  useInputIntent((intent, quelle) => {
    if (optionen.aus || verdeckt() || intent === 'menu' || intent === 'toggleCursor') return false;
    const taste = quelle === 'keyboard';
    if (taste && !istRichtung(intent) && intent !== 'confirm' && intent !== 'cancel') return false;
    const h = ABSICHTEN[intent];
    if (!h) return true;
    // LT und RT kommen als Rollen an, der rechte Stick auch; der schiebt schon.
    if (h.art === 'zoom' && stickAktiv.current) return true;

    const amKnopf = knopf();
    if (amKnopf) {
      if (istRichtung(intent)) {
        if (!rolle(amKnopf, intent)) wandere(amKnopf, intent);
      }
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
      bauer.setzeZeiger(Math.max(0, Math.min(breite - 1, Math.floor(y))) * breite + Math.max(0, Math.min(breite - 1, Math.floor(x))));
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
