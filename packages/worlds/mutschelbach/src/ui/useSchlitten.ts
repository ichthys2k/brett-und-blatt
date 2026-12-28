/*
 * Probefahrt auf der Schlittenbahn: Ablauf (Countdown, Fahrt, Ziel), Uhr, Bestzeit und Geist. Die Physik läuft in festen
 * Schritten (`../schlitten/fahrt.ts`); die Bühne ruft `bild` je Frame, die Anzeigen lesen `stand`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBestTime } from '@brett-und-blatt/hud';
import { schlittenBahn } from '../relief';
import { flaeche, punktBei, weltOrt, type Bahn } from '../schlitten/bahn';
import { TAKT, zielS, type Lenkung, type Schlitten } from '../schlitten/fahrt';
import { dazwischen, sicht, type Sicht } from '../schlitten/kamera';
import { GONDEL_TEMPO, SITZ_FIGUR, SITZ_TIER, imUmlauf, inKabine, stuetzenBis, trasse, type Trasse } from '../schlitten/gondel';
import { platz, punkte, rennSchritt, startFreundeRennen, startRennen, type Punkte, type Rennen } from '../schlitten/rennen';
import { STAND_TAKTE, type SchlittenNachricht } from '../schlitten/gemeinsam';

const GEIST_SPEICHER = 'brett-und-blatt:schlitten-geist';
const BEST_KEY = 'mutschelbach:schlitten';
const COUNTDOWN = 3;
/** Alle so viele Schritte wird der Geist aufgezeichnet. */
export const GEIST_TAKTE = 6;

export type Spur = readonly (readonly [s: number, d: number, y: number])[];

export type Fahrart = 'zeit' | 'rennen' | 'freunde';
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
  /** Zeit seit dem letzten Physikschritt. */
  rest: number;
  /** Stand je Schlitten vor dem letzten Schritt: zuerst der eigene, dann die Gegner. */
  alt: Sicht[];
  /** Was die Bühne zeichnet, zwischen zwei Schritten gemittelt, in derselben Reihenfolge. */
  zeig: Sicht[];
  /** Das eigene Bild davor: Die Schlitten sind beim nächsten Bild erst so weit, wenn die Kamera schaut. */
  vorig: Sicht;
  /** Zeit, die in `vorig` und in `zeig` zuletzt vergangen ist: Die Kamera rechnet mit der ersten. */
  vorigDt: number;
  zeigDt: number;
  lenkung: Lenkung;
  spur: [number, number, number][];
  geist: Spur;
  /** Schritte im laufenden Sprung. */
  flug: number;
  /** Landungen seit dem Start (für den Klang). */
  landungen: number;
}

export interface SchlittenStand {
  aktiv: boolean;
  wartet: number;
  zeitMs: number;
  zwischen: number;
  kmh: number;
  art: Fahrart;
  platz: number;
  teilnehmer: number;
  sterne: number;
  luft: boolean;
  landungen: number;
}

export interface SchlittenErgebnis {
  ms: number;
  newBest: boolean;
  art: Fahrart;
  platz: number;
  teilnehmer: number;
  punkte: Punkte;
  /** Mit Freunden: wer schon im Ziel ist, die Schnellsten zuerst. */
  liste: { name: string; ms: number; ich?: true }[];
}

const AUS: SchlittenStand = { aktiv: false, wartet: 0, zeitMs: 0, zwischen: 0, kmh: 0, art: 'zeit', platz: 1, teilnehmer: 1, sterne: 0, luft: false, landungen: 0 };

function geistLaden(): Spur {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(GEIST_SPEICHER) ?? '[]');
    return Array.isArray(roh) ? (roh.filter((p) => Array.isArray(p) && p.length === 3) as unknown as Spur) : [];
  } catch {
    return [];
  }
}

/** Ergebnis aus dem Stand des Rennens; bei Freunden ändert es sich, wenn weitere ankommen. */
function auswertung(r: Rennen, art: Fahrart): Pick<SchlittenErgebnis, 'platz' | 'teilnehmer' | 'punkte' | 'liste'> {
  const liste: SchlittenErgebnis['liste'] = [];
  if (art === 'freunde') {
    if (r.f.ziel !== null) liste.push({ name: 'Du', ms: Math.round(r.f.ziel * 1000), ich: true });
    for (const g of r.gegner) if (g.f.ziel !== null) liste.push({ name: g.name, ms: Math.round(g.f.ziel * 1000) });
    liste.sort((a, b) => a.ms - b.ms);
  }
  return { platz: platz(r), teilnehmer: r.gegner.length + 1, punkte: punkte(r), liste };
}

export function useSchlitten(boden: (x: number, z: number) => number) {
  const bahn = useMemo<Bahn>(() => schlittenBahn(), []);
  const seil = useMemo<Trasse>(() => trasse(boden), [boden]);
  const [leer] = useState(() => startRennen(bahn, false));
  const [station, setStation] = useState<Station>(null);
  const [inGondel, setInGondel] = useState(false);
  /** Zähler für die Klänge: überfahrene Stützen und Ankünfte oben. */
  const [masten, setMasten] = useState(0);
  const [ankunft, setAnkunft] = useState(0);
  const mastenRef = useRef(0);
  const lageRef = useRef<SchlittenLage>({ aktiv: false, art: 'zeit', r: leer, gondel: null, wartet: 0, f: leer.f, rest: 0, alt: [], zeig: [], vorig: sicht(leer.f), vorigDt: 0, zeigDt: 0, lenkung: { seite: 0, ducken: false, bremsen: false, sprung: false }, spur: [], geist: [], flug: 0, landungen: 0 });
  const [stand, setStand] = useState<SchlittenStand>(AUS);
  const [ergebnis, setErgebnis] = useState<SchlittenErgebnis | null>(null);
  const { best, record } = useBestTime(BEST_KEY);
  const gemeldet = useRef('');
  /** Schickt Meldungen an die Mitfahrer; setzt die Bühne. */
  const funkRef = useRef<(n: SchlittenNachricht) => void>(() => {});
  /** Freunde, die gerade als Schlitten gezeichnet werden: Ihre Figur blendet die Bühne so lange aus. */
  const [mitfahrer, setMitfahrer] = useState<readonly string[]>([]);
  const zeigeMitfahrer = useCallback(() => {
    const l = lageRef.current;
    const ids = l.aktiv ? l.r.gegner.flatMap((g) => (g.fern && !g.fern.weg ? [g.fern.id] : [])) : [];
    setMitfahrer((alt) => (alt.join() === ids.join() ? alt : ids));
  }, []);
  // Für Bildproben und Messungen, wie `__mutschelWarp`.
  useEffect(() => {
    Object.assign(window, {
      __schlitten: lageRef,
      __schlittenSetze: (s: number, v: number) => Object.assign(lageRef.current.f, { s, v, d: 0, quer: 0, vy: 0, luft: false, y: flaeche(bahn, s, 0).y }),
    });
  }, [bahn]);

  const tasten = useRef(typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches);
  const beginne = useCallback((art: Fahrart, r: Rennen) => {
    const l = lageRef.current;
    if (l.aktiv && l.art === 'freunde') funkRef.current({ k: 'raus' });
    Object.assign(l, { aktiv: true, art, r, gondel: null, wartet: COUNTDOWN, f: r.f, rest: 0, alt: [], zeig: [], vorig: sicht(r.f), vorigDt: 0, zeigDt: 0, spur: [], geist: art === 'zeit' ? geistLaden() : [], flug: 0, landungen: 0 });
    setInGondel(false);
    l.lenkung = { seite: 0, ducken: false, bremsen: false, sprung: false };
    setErgebnis(null);
    zeigeMitfahrer();
  }, [zeigeMitfahrer]);
  const start = useCallback((art: 'zeit' | 'rennen' = 'zeit') => beginne(art, startRennen(bahn, art === 'rennen')), [bahn, beginne]);
  const startFreunde = useCallback(
    (ich: string, wer: readonly { id: string; name: string }[]) => beginne('freunde', startFreundeRennen(bahn, ich, wer)),
    [bahn, beginne],
  );

  /** Stand, Ziel oder Abstieg eines Freundes. */
  const empfang = useCallback(
    (von: string, n: SchlittenNachricht) => {
      const l = lageRef.current;
      if (!l.aktiv || l.art !== 'freunde') return;
      const g = l.r.gegner.find((x) => x.fern?.id === von);
      if (!g?.fern) return;
      if (n.k === 'stand') Object.assign(g.fern, { s: n.s, d: n.d, y: n.y, v: n.v, alter: 0 });
      else if (n.k === 'ziel' && g.f.ziel === null) {
        g.f.ziel = n.ms / 1000;
        g.f.s = g.fern.s = zielS(bahn);
        g.f.v = 0;
        setErgebnis((e) => (e ? { ...e, ...auswertung(l.r, l.art) } : e));
      } else if (n.k === 'raus') {
        if (g.f.ziel === null) {
          l.r.gegner = l.r.gegner.filter((x) => x !== g);
          l.alt = [];
          l.zeig = [];
        }
        else g.fern.weg = true;
        zeigeMitfahrer();
      }
    },
    [bahn, zeigeMitfahrer],
  );

  /** Beendet die Fahrt; die Bühne stellt die Figur danach an die Talstation. */
  const ende = useCallback(() => {
    if (lageRef.current.aktiv && lageRef.current.art === 'freunde') funkRef.current({ k: 'raus' });
    lageRef.current.aktiv = false;
    setMitfahrer([]);
    lageRef.current.gondel = null;
    setInGondel(false);
    gemeldet.current = '';
    setStand(AUS);
    setErgebnis(null);
  }, []);

  const einsteigen = useCallback(() => {
    lageRef.current.gondel = 0;
    mastenRef.current = 0;
    setMasten(0);
    setInGondel(true);
  }, []);

  /** Ein Bild in der Gondel: Sitzplätze von Figur und Begleiter und ob man oben ist. */
  const gondelBild = useCallback(
    (dt: number): { pos: [number, number, number]; tier: [number, number, number]; dreh: number; oben: boolean } => {
      const l = lageRef.current;
      l.gondel = Math.min(seil.laenge, (l.gondel ?? 0) + Math.min(dt, 0.2) * GONDEL_TEMPO);
      const k = imUmlauf(seil, Math.min(l.gondel, seil.laenge - 0.01));
      const oben = l.gondel >= seil.laenge;
      const vorbei = stuetzenBis(seil, l.gondel);
      if (vorbei !== mastenRef.current) {
        mastenRef.current = vorbei;
        setMasten(vorbei);
      }
      if (oben) {
        l.gondel = null;
        setInGondel(false);
        setAnkunft((n) => n + 1);
      }
      return { pos: inKabine(k, SITZ_FIGUR), tier: inKabine(k, SITZ_TIER), dreh: k.dreh, oben };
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
          l.alt = [l.f, ...l.r.gegner.map((g) => g.f)].map(sicht);
          rennSchritt(bahn, l.r, l.lenkung);
          l.lenkung.sprung = false;
          if (l.f.luft) l.flug += 1;
          else {
            // Kleine Hüpfer auf Buckeln bleiben stumm.
            if (l.flug >= 15) l.landungen += 1;
            l.flug = 0;
          }
          if (l.art === 'freunde' && l.f.ziel === null && l.f.takte % STAND_TAKTE === 0) {
            funkRef.current({ k: 'stand', s: +l.f.s.toFixed(1), d: +l.f.d.toFixed(2), y: +l.f.y.toFixed(1), v: +l.f.v.toFixed(1) });
          }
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
            if (l.art === 'freunde') funkRef.current({ k: 'ziel', ms });
            setErgebnis({ ms, newBest, art: l.art, ...auswertung(l.r, l.art) });
          }
        }
      }
      const t = l.rest / TAKT;
      l.vorig = l.zeig[0] ?? sicht(l.f);
      l.vorigDt = l.zeigDt;
      l.zeigDt = dt;
      l.zeig = [l.f, ...l.r.gegner.map((g) => g.f)].map((f, i) => dazwischen(l.alt[i] ?? sicht(f), sicht(f), t));
      const neu: SchlittenStand = {
        aktiv: true,
        wartet: Math.ceil(l.wartet),
        zeitMs: Math.round((l.f.ziel ?? l.f.takte * TAKT) * 10) * 100,
        zwischen: l.f.zwischen.length,
        kmh: Math.round((l.f.v * 3.6) / 2) * 2,
        art: l.art,
        platz: platz(l.r),
        teilnehmer: l.r.gegner.length + 1,
        sterne: l.r.geholt.size,
        luft: l.f.luft,
        landungen: l.landungen,
      };
      const key = `${neu.wartet}|${neu.zeitMs}|${neu.zwischen}|${neu.kmh}|${neu.platz}|${neu.teilnehmer}|${neu.sterne}|${neu.luft}|${neu.landungen}`;
      if (key !== gemeldet.current) {
        gemeldet.current = key;
        setStand(neu);
        // Wer lange nichts meldet, fällt aus dem Rennen: dann auch die Figur wieder zeigen.
        zeigeMitfahrer();
      }
    },
    [bahn, record, zeigeMitfahrer],
  );

  return { bahn, seil, lageRef, masten, ankunft, stand, ergebnis, bestMs: best?.ms ?? null, start, startFreunde, empfang, funkRef, mitfahrer, ende, bild, station, setStation, inGondel, einsteigen, gondelBild };
}

export type SchlittenSzene = ReturnType<typeof useSchlitten>;

/** Ort und Blickrichtung des Schlittens in der Welt. */
export function schlittenOrt(bahn: Bahn, s: number, d: number, y: number): { pos: [number, number, number]; vor: [number, number] } {
  const [x, z] = weltOrt(bahn, s, d);
  const p = punktBei(bahn, s);
  const l = Math.hypot(p.tx, p.tz) || 1;
  return { pos: [x, y, z], vor: [p.tx / l, p.tz / l] };
}
