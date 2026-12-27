/*
 * Probefahrt auf der Schlittenbahn: Ablauf (Countdown, Fahrt, Ziel), Uhr, Bestzeit und Geist. Die Physik läuft in festen
 * Schritten (`../schlitten/fahrt.ts`); die Bühne ruft `bild` je Frame, die Anzeigen lesen `stand`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBestTime } from '@brett-und-blatt/hud';
import { schlittenBahn } from '../relief';
import { flaeche, punktBei, weltOrt, type Bahn } from '../schlitten/bahn';
import { TAKT, type Lenkung, type Schlitten } from '../schlitten/fahrt';
import { GONDEL_TEMPO, KABINE_TIEF, amSeil, trasse, type Trasse } from '../schlitten/gondel';
import { platz, punkte, rennSchritt, startRennen, type Punkte, type Rennen } from '../schlitten/rennen';

const GEIST_SPEICHER = 'brett-und-blatt:schlitten-geist';
const BEST_KEY = 'mutschelbach:schlitten';
const COUNTDOWN = 3;
/** Alle so viele Schritte wird der Geist aufgezeichnet. */
const GEIST_TAKTE = 6;

export type Spur = readonly (readonly [s: number, d: number, y: number])[];

export type Fahrart = 'zeit' | 'rennen';
/** Wo man gerade steht: an der Gondel unten oder oben am Start. */
export type Station = 'tal' | 'berg' | null;

export interface SchlittenLage {
  aktiv: boolean;
  art: Fahrart;
  r: Rennen;
  /** Meter am Seil, solange man in der Gondel sitzt. */
  gondel: number | null;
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
  art: Fahrart;
  platz: number;
  sterne: number;
}

export interface SchlittenErgebnis {
  ms: number;
  newBest: boolean;
  art: Fahrart;
  platz: number;
  teilnehmer: number;
  punkte: Punkte;
}

const AUS: SchlittenStand = { aktiv: false, wartet: 0, zeitMs: 0, zwischen: 0, kmh: 0, art: 'zeit', platz: 1, sterne: 0 };

function geistLaden(): Spur {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(GEIST_SPEICHER) ?? '[]');
    return Array.isArray(roh) ? (roh.filter((p) => Array.isArray(p) && p.length === 3) as unknown as Spur) : [];
  } catch {
    return [];
  }
}

export function useSchlitten(boden: (x: number, z: number) => number) {
  const bahn = useMemo<Bahn>(() => schlittenBahn(), []);
  const seil = useMemo<Trasse>(() => trasse(boden), [boden]);
  const [leer] = useState(() => startRennen(bahn, false));
  const [station, setStation] = useState<Station>(null);
  const [inGondel, setInGondel] = useState(false);
  const lageRef = useRef<SchlittenLage>({ aktiv: false, art: 'zeit', r: leer, gondel: null, wartet: 0, f: leer.f, rest: 0, lenkung: { seite: 0, ducken: false, bremsen: false, sprung: false }, spur: [], geist: [] });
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

  const tasten = useRef(typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches);
  const start = useCallback((art: Fahrart = 'zeit') => {
    const l = lageRef.current;
    const r = startRennen(bahn, art === 'rennen');
    Object.assign(l, { aktiv: true, art, r, gondel: null, wartet: COUNTDOWN, f: r.f, rest: 0, spur: [], geist: art === 'zeit' ? geistLaden() : [] });
    setInGondel(false);
    l.lenkung = { seite: 0, ducken: false, bremsen: false, sprung: false };
    setErgebnis(null);
  }, [bahn]);

  /** Beendet die Fahrt; die Bühne stellt die Figur danach an die Talstation. */
  const ende = useCallback(() => {
    lageRef.current.aktiv = false;
    lageRef.current.gondel = null;
    setInGondel(false);
    gemeldet.current = '';
    setStand(AUS);
    setErgebnis(null);
  }, []);

  const einsteigen = useCallback(() => {
    lageRef.current.gondel = 0;
    setInGondel(true);
  }, []);

  /** Ein Bild in der Gondel: Ort des Kabinenbodens und ob man oben ist. */
  const gondelBild = useCallback(
    (dt: number): { pos: [number, number, number]; dreh: number; oben: boolean } => {
      const l = lageRef.current;
      l.gondel = Math.min(seil.laenge, (l.gondel ?? 0) + Math.min(dt, 0.2) * GONDEL_TEMPO);
      const o = amSeil(seil, l.gondel);
      const oben = l.gondel >= seil.laenge;
      if (oben) {
        l.gondel = null;
        setInGondel(false);
      }
      return { pos: [o.x, o.y - KABINE_TIEF, o.z], dreh: o.dreh, oben };
    },
    [seil],
  );

  const bild = useCallback(
    (dt: number, eingabe: Lenkung) => {
      const l = lageRef.current;
      // Tasten kennen nur ganz oder gar nicht: Am Rechner baut sich der Einschlag kurz auf, damit man fein lenken kann.
      let seite = eingabe.seite;
      if (tasten.current) {
        const alt = l.lenkung.seite;
        const rate = Math.abs(seite) > Math.abs(alt) && seite * alt >= 0 ? 3.2 : 9;
        seite = alt + Math.max(-rate * dt, Math.min(rate * dt, seite - alt));
      }
      l.lenkung = { ...eingabe, seite, sprung: l.lenkung.sprung || eingabe.sprung };
      if (l.wartet > 0) {
        l.wartet = Math.max(0, l.wartet - dt);
        l.lenkung.sprung = false;
      } else {
        l.rest = Math.min(l.rest + dt, 0.2);
        while (l.rest >= TAKT) {
          l.rest -= TAKT;
          const vorher = l.f.ziel;
          rennSchritt(bahn, l.r, l.lenkung);
          l.lenkung.sprung = false;
          if (vorher === null && l.f.takte % GEIST_TAKTE === 0) l.spur.push([+l.f.s.toFixed(1), +l.f.d.toFixed(2), +l.f.y.toFixed(1)]);
          if (vorher === null && l.f.ziel !== null) {
            const ms = Math.round(l.f.ziel * 1000);
            // Bestzeit und Geist gibt es nur beim Zeitfahren.
            const newBest = l.art === 'zeit' && record(ms).newBest;
            if (newBest) {
              try {
                localStorage.setItem(GEIST_SPEICHER, JSON.stringify(l.spur));
              } catch {
                // Ohne Speicherplatz gibt es eben keinen Geist.
              }
            }
            setErgebnis({ ms, newBest, art: l.art, platz: platz(l.r), teilnehmer: l.r.gegner.length + 1, punkte: punkte(l.r) });
          }
        }
      }
      const neu: SchlittenStand = {
        aktiv: true,
        wartet: Math.ceil(l.wartet),
        zeitMs: Math.round((l.f.ziel ?? l.f.takte * TAKT) * 10) * 100,
        zwischen: l.f.zwischen.length,
        kmh: Math.round((l.f.v * 3.6) / 2) * 2,
        art: l.art,
        platz: platz(l.r),
        sterne: l.r.geholt.size,
      };
      const key = `${neu.wartet}|${neu.zeitMs}|${neu.zwischen}|${neu.kmh}|${neu.platz}|${neu.sterne}`;
      if (key !== gemeldet.current) {
        gemeldet.current = key;
        setStand(neu);
      }
    },
    [bahn, record],
  );

  return { bahn, seil, lageRef, stand, ergebnis, bestMs: best?.ms ?? null, start, ende, bild, station, setStation, inGondel, einsteigen, gondelBild };
}

export type SchlittenSzene = ReturnType<typeof useSchlitten>;

/** Ort und Blickrichtung des Schlittens in der Welt. */
export function schlittenOrt(bahn: Bahn, s: number, d: number, y: number): { pos: [number, number, number]; vor: [number, number] } {
  const [x, z] = weltOrt(bahn, s, d);
  const p = punktBei(bahn, s);
  const l = Math.hypot(p.tx, p.tz) || 1;
  return { pos: [x, y, z], vor: [p.tx / l, p.tz / l] };
}
