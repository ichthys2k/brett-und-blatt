/*
 * Ablauf rund ums Reitpferd (Reitprobe, nur mit `?pferd=1`): hinstellen, rufen, aufsteigen, reiten, absteigen; gemerkte
 * Tastendrücke der Knöpfe und der Stand für die Anzeige. Die Rechnung liegt in `../pferd/reiten.ts`. Nichts wird
 * gespeichert, und andere sehen das Pferd nicht.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { BREITE, gangBei, hinZu, neuesPferd, reite, type Halt, type Pferd, type PferdEreignis, type PferdLenkung, type PferdUmgebung } from '../pferd/reiten';

export type PferdKnopf = 'schneller' | 'langsamer' | 'sprung';

export interface PferdStand {
  gang: number;
  kmh: number;
  puste: number;
  erschoepft: boolean;
}

/** So nah muss man stehen, um aufzusteigen. */
export const AUFSTEIG_WEITE = 3.4;
/** Ist es weiter weg, taucht es beim Rufen erst in der Nähe auf. */
const RUF_WEIT = 45;
const RUF_ABSTAND = 24;

export const HALT_SATZ: Record<Halt, string> = {
  steil: 'Hier ist es dem Pferd zu steil.',
  kante: 'An der Kante bleibt das Pferd stehen.',
  wasser: 'Das Wasser ist zu tief. Such eine Brücke oder eine flache Stelle.',
  hindernis: 'Hier kommt das Pferd nicht durch.',
};

export interface PferdEingabe {
  kurs: number | null;
  rennen: boolean;
  ducken: boolean;
  sprung: boolean;
  klick: boolean;
}

const NICHTS = (): Record<PferdKnopf, boolean> => ({ schneller: false, langsamer: false, sprung: false });

/** Ein freier Platz für das Pferd in `abstand` Metern, zuerst hinter der Blickrichtung `yaw`. */
export function pferdPlatz(u: PferdUmgebung, x: number, z: number, yaw: number, abstand: number): [number, number] | null {
  for (const weit of [abstand, abstand * 0.6, abstand * 1.4]) {
    for (let i = 0; i < 12; i += 1) {
      const w = yaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
      const [px, pz] = [x + Math.sin(w) * weit, z + Math.cos(w) * weit];
      if (u.tiefe(px, pz) === 0 && !u.blockiert(px, pz, BREITE * 2, u.boden(px, pz) + 0.35)) return [px, pz];
    }
  }
  return null;
}

export function usePferd(an: boolean) {
  const ref = useRef({
    p: null as Pferd | null,
    beritten: false,
    kommt: false,
    /** Sekunden, seit es beim Kommen nicht mehr näher kam, und der bisher kleinste Abstand. */
    fest: 0,
    naechstens: Infinity,
    gedrueckt: NICHTS(),
    vorher: { rennen: false, ducken: false, sprung: false },
  });
  /** Setzt die Szene, damit auch Knöpfe außerhalb rufen können. */
  const umgebungRef = useRef<PferdUmgebung | null>(null);
  const [stand, setStand] = useState<PferdStand | null>(null);
  /** Zu Fuß nah genug zum Aufsteigen. */
  const [nah, setNah] = useState(false);
  const gemeldet = useRef('');
  const nahRef = useRef(false);

  const zeigeNah = useCallback((v: boolean) => {
    if (nahRef.current === v) return;
    nahRef.current = v;
    setNah(v);
  }, []);

  const aufsteigen = useCallback(() => {
    const l = ref.current;
    if (!l.p || l.beritten) return;
    l.beritten = true;
    l.kommt = false;
    l.gedrueckt = NICHTS();
    // Eine noch gedrückte Taste zählt erst nach dem Loslassen wieder.
    l.vorher = { rennen: true, ducken: true, sprung: true };
    gemeldet.current = '';
    zeigeNah(false);
  }, [zeigeNah]);

  const absteigen = useCallback(() => {
    const l = ref.current;
    l.beritten = false;
    if (l.p) Object.assign(l.p, { v: 0, vy: 0, gang: 0, luft: false, rolle: 0, y: umgebungRef.current?.boden(l.p.x, l.p.z) ?? l.p.y });
    gemeldet.current = '';
    setStand(null);
  }, []);

  /** Pfiff: Das Pferd läuft herbei, von weit weg taucht es erst in der Nähe auf. */
  const rufen = useCallback((x: number, z: number, yaw: number): boolean => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!an || !u || l.beritten) return false;
    if (!l.p || Math.hypot(l.p.x - x, l.p.z - z) > RUF_WEIT) {
      const platz = pferdPlatz(u, x, z, yaw, RUF_ABSTAND);
      if (!platz) return false;
      l.p = neuesPferd(platz[0], u.boden(...platz), platz[1], Math.atan2(x - platz[0], z - platz[1]));
    }
    l.kommt = true;
    l.fest = 0;
    l.naechstens = Infinity;
    return true;
  }, [an]);

  const melde = useCallback((p: Pferd) => {
    const neu: PferdStand = { gang: p.v < 0.25 ? 0 : Math.max(p.gang, gangBei(p.v)), kmh: Math.round(p.v * 3.6), puste: Math.round(p.puste * 25) / 25, erschoepft: p.erschoepft };
    const key = Object.values(neu).join('|');
    if (key !== gemeldet.current) {
      gemeldet.current = key;
      setStand(neu);
    }
  }, []);

  /** Ein Bild im Sattel. */
  const reiten = useCallback((e: PferdEingabe, dt: number): PferdEreignis[] => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!l.p || !u) return [];
    const g = l.gedrueckt;
    const lenkung: PferdLenkung = {
      kurs: e.kurs,
      schneller: g.schneller || e.klick || (e.rennen && !l.vorher.rennen),
      langsamer: g.langsamer || (e.ducken && !l.vorher.ducken),
      sprung: g.sprung || (e.sprung && !l.vorher.sprung),
    };
    l.vorher = { rennen: e.rennen, ducken: e.ducken, sprung: e.sprung };
    l.gedrueckt = NICHTS();
    const ereignisse = reite(l.p, lenkung, u, dt);
    melde(l.p);
    return ereignisse;
  }, [melde]);

  /** Ein Bild zu Fuß: Das Pferd wartet oder kommt. `ich` ist der Platz der Figur. */
  const warte = useCallback((ich: readonly [number, number, number], yaw: number, dt: number): PferdEreignis[] => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!an || !u) return [];
    const [x, , z] = ich;
    if (!l.p) {
      const platz = pferdPlatz(u, x, z, yaw + Math.PI * 0.8, 6);
      if (platz) l.p = neuesPferd(platz[0], u.boden(...platz), platz[1], yaw + Math.PI / 2);
      return [];
    }
    const p = l.p;
    const d = Math.hypot(p.x - x, p.z - z);
    let ereignisse: PferdEreignis[] = [];
    if (l.kommt || p.v > 0 || p.luft) {
      ereignisse = reite(p, l.kommt ? hinZu(p, x, z, 2.6) : { kurs: null, schneller: false, langsamer: true, sprung: false }, u, dt);
      if (l.kommt) {
        if (d < l.naechstens - 0.5) {
          l.naechstens = d;
          l.fest = 0;
        } else l.fest += dt;
        if (d <= 3 && p.v < 0.6) l.kommt = false;
        else if (l.fest > 3.5) {
          // Hängt es an einer Mauer, steht es gleich neben einem.
          const platz = pferdPlatz(u, x, z, yaw, 3);
          if (platz) Object.assign(p, { x: platz[0], z: platz[1], y: u.boden(...platz), v: 0, gang: 0, luft: false });
          l.kommt = false;
        }
      }
    } else {
      p.takt = (p.takt + dt * 0.25) % 1;
    }
    zeigeNah(d <= AUFSTEIG_WEITE);
    return ereignisse;
  }, [an, zeigeNah]);

  const druecke = useCallback((knopf: PferdKnopf) => {
    ref.current.gedrueckt[knopf] = true;
  }, []);

  return useMemo(() => ({ an, ref, umgebungRef, stand, nah, zeigeNah, aufsteigen, absteigen, rufen, reiten, warte, druecke }), [an, stand, nah, zeigeNah, aufsteigen, absteigen, rufen, reiten, warte, druecke]);
}

export type PferdSzene = ReturnType<typeof usePferd>;
