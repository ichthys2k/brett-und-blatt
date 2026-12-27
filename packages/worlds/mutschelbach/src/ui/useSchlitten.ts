/*
 * Probefahrt auf der Schlittenbahn: Ablauf (Countdown, Fahrt, Ziel), Uhr, Bestzeit und Geist. Die Physik läuft in festen
 * Schritten (`../schlitten/fahrt.ts`); die Bühne ruft `bild` je Frame, die Anzeigen lesen `stand`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBestTime } from '@brett-und-blatt/hud';
import { schlittenBahn } from '../relief';
import { flaeche, punktBei, weltOrt, type Bahn } from '../schlitten/bahn';
import { TAKT, schritt, startSchlitten, type Lenkung, type Schlitten } from '../schlitten/fahrt';

const GEIST_SPEICHER = 'brett-und-blatt:schlitten-geist';
const BEST_KEY = 'mutschelbach:schlitten';
const COUNTDOWN = 3;
/** Alle so viele Schritte wird der Geist aufgezeichnet. */
const GEIST_TAKTE = 6;

export type Spur = readonly (readonly [s: number, d: number, y: number])[];

export interface SchlittenLage {
  aktiv: boolean;
  /** Sekunden bis zum Start. */
  wartet: number;
  f: Schlitten;
  /** Stand des vorigen Schritts, zum weichen Zeichnen. */
  rest: number;
  lenkung: Lenkung;
  spur: [number, number, number][];
  geist: Spur;
}

export interface SchlittenStand {
  aktiv: boolean;
  wartet: number;
  zeitMs: number;
  zwischen: number;
  kmh: number;
}

export interface SchlittenErgebnis {
  ms: number;
  newBest: boolean;
  zwischen: readonly number[];
  flug: number;
}

const AUS: SchlittenStand = { aktiv: false, wartet: 0, zeitMs: 0, zwischen: 0, kmh: 0 };

function geistLaden(): Spur {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(GEIST_SPEICHER) ?? '[]');
    return Array.isArray(roh) ? (roh.filter((p) => Array.isArray(p) && p.length === 3) as unknown as Spur) : [];
  } catch {
    return [];
  }
}

export function useSchlitten() {
  const bahn = useMemo<Bahn>(() => schlittenBahn(), []);
  const lageRef = useRef<SchlittenLage>({ aktiv: false, wartet: 0, f: startSchlitten(bahn), rest: 0, lenkung: { seite: 0, ducken: false, bremsen: false, sprung: false }, spur: [], geist: [] });
  const [stand, setStand] = useState<SchlittenStand>(AUS);
  const [ergebnis, setErgebnis] = useState<SchlittenErgebnis | null>(null);
  const { best, record } = useBestTime(BEST_KEY);
  const gemeldet = useRef('');
  // Für Bildproben und Messungen, wie `__mutschelWarp`.
  useEffect(() => {
    Object.assign(window, {
      __schlitten: lageRef,
      __schlittenSetze: (s: number, v: number) => Object.assign(lageRef.current.f, { s, v, d: 0, quer: 0, vy: 0, luft: false, y: flaeche(bahn, s, 0).y }),
    });
  }, [bahn]);

  const start = useCallback(() => {
    const l = lageRef.current;
    Object.assign(l, { aktiv: true, wartet: COUNTDOWN, f: startSchlitten(bahn), rest: 0, spur: [], geist: geistLaden() });
    l.lenkung = { seite: 0, ducken: false, bremsen: false, sprung: false };
    setErgebnis(null);
  }, [bahn]);

  /** Beendet die Fahrt; die Bühne stellt die Figur danach an die Talstation. */
  const ende = useCallback(() => {
    lageRef.current.aktiv = false;
    gemeldet.current = '';
    setStand(AUS);
    setErgebnis(null);
  }, []);

  const bild = useCallback(
    (dt: number, eingabe: Lenkung) => {
      const l = lageRef.current;
      l.lenkung = { ...eingabe, sprung: l.lenkung.sprung || eingabe.sprung };
      if (l.wartet > 0) {
        l.wartet = Math.max(0, l.wartet - dt);
        l.lenkung.sprung = false;
      } else {
        l.rest = Math.min(l.rest + dt, 0.2);
        while (l.rest >= TAKT) {
          l.rest -= TAKT;
          const vorher = l.f.ziel;
          schritt(bahn, l.f, l.lenkung);
          l.lenkung.sprung = false;
          if (vorher === null && l.f.takte % GEIST_TAKTE === 0) l.spur.push([+l.f.s.toFixed(1), +l.f.d.toFixed(2), +l.f.y.toFixed(1)]);
          if (vorher === null && l.f.ziel !== null) {
            const ms = Math.round(l.f.ziel * 1000);
            const { newBest } = record(ms);
            if (newBest) {
              try {
                localStorage.setItem(GEIST_SPEICHER, JSON.stringify(l.spur));
              } catch {
                // Ohne Speicherplatz gibt es eben keinen Geist.
              }
            }
            setErgebnis({ ms, newBest, zwischen: [...l.f.zwischen], flug: l.f.weitesterFlug });
          }
        }
      }
      const neu: SchlittenStand = {
        aktiv: true,
        wartet: Math.ceil(l.wartet),
        zeitMs: Math.round((l.f.ziel ?? l.f.takte * TAKT) * 10) * 100,
        zwischen: l.f.zwischen.length,
        kmh: Math.round((l.f.v * 3.6) / 2) * 2,
      };
      const key = `${neu.wartet}|${neu.zeitMs}|${neu.zwischen}|${neu.kmh}`;
      if (key !== gemeldet.current) {
        gemeldet.current = key;
        setStand(neu);
      }
    },
    [bahn, record],
  );

  return { bahn, lageRef, stand, ergebnis, bestMs: best?.ms ?? null, start, ende, bild };
}

export type SchlittenSzene = ReturnType<typeof useSchlitten>;

/** Ort und Blickrichtung des Schlittens in der Welt. */
export function schlittenOrt(bahn: Bahn, s: number, d: number, y: number): { pos: [number, number, number]; vor: [number, number] } {
  const [x, z] = weltOrt(bahn, s, d);
  const p = punktBei(bahn, s);
  const l = Math.hypot(p.tx, p.tz) || 1;
  return { pos: [x, y, z], vor: [p.tx / l, p.tz / l] };
}
