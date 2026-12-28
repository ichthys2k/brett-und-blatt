/*
 * Ablauf rund um den eigenen Drachen: rufen, reiten, absteigen; gemerkte Tastendrücke der Knöpfe und der Stand für die
 * Anzeige. Die Flugrechnung liegt in `../drache/flug.ts`; die Bühne ruft sie je Bild. Nichts wird gespeichert.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { EffektVorrat } from '@brett-und-blatt/welt3d/effekte/light';
import type { Ankunft } from '../drache/ankunft';
import type { DracheKlang } from './useDracheKlang';
import { BREMS_PAUSE, neuerDrache, rausch, WIRBEL_PAUSE, type Drache, type Lenkung } from '../drache/flug';

export type DracheKnopf = 'aufwind' | 'schwung' | 'wirbel' | 'bremsen' | 'feuer';

/** So lange dauert ein Feuerstoß in Sekunden. */
export const FEUER_DAUER = 1.8;

export interface DracheStand {
  luft: boolean;
  kmh: number;
  tempo: number;
  kraft: number;
  /** Füllstand der nächsten Ladung (0 … 1). */
  laden: number;
  rausch: boolean;
  /** Restliche Abklingzeit in Sekunden. */
  wirbel: number;
  bremsen: number;
  hoehe: number;
}

export interface DracheLauf {
  d: Drache | null;
  /** Von den Knöpfen gedrückt, im nächsten Bild verbraucht. */
  gedrueckt: Record<DracheKnopf, boolean>;
  /** Restliche Sekunden des Feuerstoßes (nur zum Ansehen, ohne Wirkung im Spiel). */
  feuer: number;
  /** Für die Flanken von Sprung, Rennen und Ducken. */
  vorher: { sprung: boolean; rennen: boolean; ducken: boolean };
}

const NICHTS = (): Record<DracheKnopf, boolean> => ({ aufwind: false, schwung: false, wirbel: false, bremsen: false, feuer: false });

export function useDrache() {
  const ref = useRef<DracheLauf>({ d: null, gedrueckt: NICHTS(), feuer: 0, vorher: { sprung: false, rennen: false, ducken: false } });
  const [stand, setStand] = useState<DracheStand | null>(null);
  const gemeldet = useRef('');
  /** Wo die Figur gerade steht und wohin sie schaut (setzt die Bühne je Bild). */
  const ortRef = useRef<[number, number, number, number]>([0, 0, 0, 0]);

  /** Der gerufene Drache, solange er noch unterwegs ist. */
  const ankunftRef = useRef<Ankunft | null>(null);
  const [kommt, setKommt] = useState(false);
  /** Staub, Glut und Kamerastoß der Ankunft. */
  const vorrat = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);

  const ankuendigen = useCallback((a: Ankunft) => {
    ankunftRef.current = a;
    setKommt(true);
  }, []);

  const rufen = useCallback((x: number, y: number, z: number, yaw: number, luft: boolean) => {
    ref.current.d = neuerDrache(x, y, z, yaw, luft);
    ref.current.gedrueckt = NICHTS();
    // Eine noch gedrückte Taste (etwa vom Überspringen) zählt erst nach dem Loslassen wieder.
    ref.current.vorher = { sprung: true, rennen: true, ducken: true };
    ref.current.feuer = 0;
    gemeldet.current = '';
    ankunftRef.current = null;
    setKommt(false);
  }, []);

  const ende = useCallback(() => {
    ref.current.d = null;
    ankunftRef.current = null;
    setKommt(false);
    gemeldet.current = '';
    setStand(null);
  }, []);

  const druecke = useCallback((knopf: DracheKnopf) => {
    ref.current.gedrueckt[knopf] = true;
  }, []);

  /** Klänge (setzt `useDracheKlang`); ohne Empfänger bleibt es still. */
  const klang = useRef<(name: DracheKlang) => void>(() => {});

  /** Zählt den Feuerstoß herunter und startet auf Wunsch einen neuen; muss vor `lenkung` laufen. */
  const feuerSchritt = useCallback((taste: boolean, dt: number): number => {
    const l = ref.current;
    l.feuer = Math.max(0, l.feuer - dt);
    if ((taste || l.gedrueckt.feuer) && l.feuer === 0) {
      l.feuer = FEUER_DAUER;
      klang.current('drache-feuer');
    }
    return l.feuer;
  }, []);

  /** Verbindet Eingaben und Knöpfe zu einer Lenkung. */
  const lenkung = useCallback((e: { blickYaw: number; blickNeigung: number; seite: number; vor: number; sprung: boolean; rennen: boolean; ducken: boolean; klick: boolean; aktion: boolean }): Lenkung => {
    const l = ref.current;
    const g = l.gedrueckt;
    const out: Lenkung = {
      blickYaw: e.blickYaw,
      blickNeigung: e.blickNeigung,
      seite: e.seite,
      vor: e.vor,
      aufwind: g.aufwind || (e.sprung && !l.vorher.sprung),
      schwung: g.schwung || e.klick || (e.rennen && !l.vorher.rennen),
      wirbel: g.wirbel || e.aktion,
      bremsen: g.bremsen || (e.ducken && !l.vorher.ducken),
    };
    l.vorher = { sprung: e.sprung, rennen: e.rennen, ducken: e.ducken };
    l.gedrueckt = NICHTS();
    return out;
  }, []);

  const melde = useCallback((boden: number) => {
    const d = ref.current.d;
    if (!d) return;
    const neu: DracheStand = {
      luft: d.luft,
      kmh: Math.round((d.tempo * 3.6) / 5) * 5,
      tempo: Math.round(d.tempo),
      kraft: d.kraft,
      laden: Math.round(d.laden * 10) / 10,
      rausch: rausch(d),
      wirbel: Math.ceil(Math.min(WIRBEL_PAUSE, d.wirbelPause)),
      bremsen: Math.ceil(Math.min(BREMS_PAUSE, d.bremsPause)),
      hoehe: Math.max(0, Math.round(d.y - boden)),
    };
    const key = Object.values(neu).join('|');
    if (key !== gemeldet.current) {
      gemeldet.current = key;
      setStand(neu);
    }
  }, []);

  return useMemo(() => ({ ref, ortRef, ankunftRef, kommt, vorrat, klang, feuerSchritt, stand, ankuendigen, rufen, ende, druecke, lenkung, melde }), [kommt, vorrat, feuerSchritt, stand, ankuendigen, rufen, ende, druecke, lenkung, melde]);
}

export type DracheSzene = ReturnType<typeof useDrache>;
