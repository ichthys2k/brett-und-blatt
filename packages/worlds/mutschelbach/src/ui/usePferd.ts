/*
 * Ablauf rund ums Reitpferd (`?pferd=0` schaltet es ab): kennenlernen, rufen, aufsteigen, reiten, pflegen, absteigen; gemerkte
 * Tastendrücke der Knöpfe und der Stand für die Anzeige. Die Rechnung liegt in `../pferd/reiten.ts`, Bindung und
 * Aussehen in `../pferd/akte.ts` (gespeichert über `PferdSpeicher`). Andere sehen das Pferd, solange man im Sattel sitzt
 * (`../pferd/fremd.ts`).
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { apfel, buerste, geritten, kennt, neueAkte, stufe, stufenWerte, waehle, type PferdAkte, type PferdSpeicher } from '../pferd/akte';
import { hufLaut, type PferdKlang } from '../pferd/klang';
import { GESTUET } from '../pferd/marbach';
import { BREITE, gangBei, hinZu, neuesPferd, reite, type Halt, type Pferd, type PferdEreignis, type PferdLenkung, type PferdUmgebung } from '../pferd/reiten';

export type PferdKnopf = 'schneller' | 'langsamer' | 'sprung';

export interface PferdStand {
  gang: number;
  kmh: number;
  puste: number;
  erschoepft: boolean;
}

export { GESTUET };
/** So weit muss man eine Gangart reiten, damit sie als geübt gilt (m). */
const GANG_WEITE = 15;
const GANG_TAT = ['', 'schritt', 'trab', '', 'galopp'] as const;
/** Schneller als so (m/s) darf man sich einem fremden Pferd nicht nähern. */
const ZU_RASCH = 4;
const SCHEU_WEITE = 7;
/** Pause zwischen zwei Äpfeln (ms). */
const KAUT = 8000;

export type Ruf = 'kommt' | 'weit' | 'fremd' | 'kein-platz';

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

/**
 * Ein freier Platz für das Pferd in `abstand` Metern, zuerst hinter der Blickrichtung `yaw`. Lieber einer, von dem es
 * geradeaus herlaufen kann (in den Gassen der Stadt läge er sonst oft hinter einer Häuserzeile).
 */
export function pferdPlatz(u: PferdUmgebung, x: number, z: number, yaw: number, abstand: number): [number, number] | null {
  const unten = u.boden(x, z) + 0.35;
  let verdeckt: [number, number] | null = null;
  for (const weit of [abstand, abstand * 0.6, abstand * 1.4, abstand * 0.3]) {
    for (let i = 0; i < 12; i += 1) {
      const w = yaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
      const [px, pz] = [x + Math.sin(w) * weit, z + Math.cos(w) * weit];
      if (u.tiefe(px, pz) !== 0 || u.blockiert(px, pz, BREITE * 2, u.boden(px, pz) + 0.35)) continue;
      let frei = true;
      for (let s = 0.6; frei && s < weit; s += 0.6) frei = !u.blockiert(x + Math.sin(w) * s, z + Math.cos(w) * s, BREITE, unten);
      if (frei) return [px, pz];
      verdeckt ??= [px, pz];
    }
  }
  return verdeckt;
}

export function usePferd(an: boolean, speicher?: PferdSpeicher, onTat?: (teil: string) => void, onKlang?: (name: PferdKlang, laut: number) => void) {
  const tatRef = useRef(onTat);
  tatRef.current = onTat;
  const klangRef = useRef(onKlang);
  klangRef.current = onKlang;
  const klang = useCallback((name: PferdKlang, laut = 1) => klangRef.current?.(name, laut), []);
  const [eigen, setEigen] = useState(neueAkte);
  const akte = speicher?.akte ?? eigen;
  const akteRef = useRef(akte);
  akteRef.current = akte;
  const speichernRef = useRef(speicher?.speichern);
  speichernRef.current = speicher?.speichern;
  const aendere = useCallback((neu: PferdAkte) => {
    if (neu === akteRef.current) return;
    akteRef.current = neu;
    if (speichernRef.current) speichernRef.current(neu);
    else setEigen(neu);
  }, []);
  const ref = useRef({
    p: null as Pferd | null,
    beritten: false,
    kommt: false,
    /** Sekunden, seit es beim Kommen nicht mehr näher kam, und der bisher kleinste Abstand. */
    fest: 0,
    naechstens: Infinity,
    gedrueckt: NICHTS(),
    vorher: { rennen: false, ducken: false, sprung: false },
    /** Gerittene Meter, die noch nicht in der Akte stehen. */
    strecke: 0,
    /** Wo die Figur im letzten Bild stand, und wie lange das fremde Pferd noch ausweicht. */
    ich: null as [number, number] | null,
    scheu: 0,
    apfelAb: 0,
    /** Je Gangart gerittene Meter seit dem Aufsteigen. */
    geuebt: {} as Record<string, number>,
    /** Zählt die Tritte, damit sich zwei Aufnahmen abwechseln. */
    tritt: 0,
    /** Wann das stehende Pferd wieder schnauben darf (ms). */
    schnaubAb: 0,
  });
  /** Setzt die Szene, damit auch Knöpfe außerhalb rufen können. */
  const umgebungRef = useRef<PferdUmgebung | null>(null);
  /** Stellt das Pferd ans Gestüt. */
  const heim = useCallback(() => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!u) return;
    const platz = u.blockiert(GESTUET[0], GESTUET[1], BREITE * 2, u.boden(...GESTUET) + 0.35) ? pferdPlatz(u, GESTUET[0], GESTUET[1], 0, 3) : GESTUET;
    if (platz) l.p = neuesPferd(platz[0], u.boden(platz[0], platz[1]), platz[1], Math.PI * 0.75);
    l.kommt = false;
  }, []);
  /** Hufschlag und was sonst beim Laufen zu hören ist; `abstand` zur Figur (m). */
  const hoere = useCallback((ereignisse: readonly PferdEreignis[], abstand: number) => {
    const l = ref.current;
    const u = umgebungRef.current;
    const p = l.p;
    if (!p || !u) return;
    const nah = Math.max(0, 1 - abstand / 40);
    for (const e of ereignisse) {
      if (e === 'huf') {
        l.tritt += 1;
        klang(`huf-${u.huf?.(p.x, p.z) ?? 'weich'}-${l.tritt % 2 ? 'a' : 'b'}`, hufLaut(p.v, abstand));
      } else if (e === 'sprung') klang('pferd-absprung', 0.8 * nah);
      else if (e === 'landung') klang('pferd-landung', 0.9 * nah);
      else if (e === 'steigen') klang('pferd-wiehern', 0.9 * nah);
      else if (e === 'erschoepft') klang('pferd-keuchen', 0.9 * nah);
      else klang('pferd-schnauben', 0.6 * nah);
    }
  }, [klang]);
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
    if (!l.p || l.beritten || !kennt(akteRef.current)) return;
    l.beritten = true;
    klang('pferd-aufsitzen', 0.8);
    l.geuebt = {};
    l.kommt = false;
    l.gedrueckt = NICHTS();
    // Eine noch gedrückte Taste zählt erst nach dem Loslassen wieder.
    l.vorher = { rennen: true, ducken: true, sprung: true };
    gemeldet.current = '';
    zeigeNah(false);
  }, [zeigeNah, klang]);

  const absteigen = useCallback(() => {
    const l = ref.current;
    if (l.beritten) {
      klang('pferd-aufsitzen', 0.5);
      klang('pferd-schnauben', 0.5);
      l.schnaubAb = performance.now() + 15000;
    }
    l.beritten = false;
    aendere(geritten(akteRef.current, l.strecke));
    l.strecke = 0;
    if (l.p) Object.assign(l.p, { v: 0, vy: 0, gang: 0, luft: false, rolle: 0, steigt: 0, y: umgebungRef.current?.boden(l.p.x, l.p.z) ?? l.p.y });
    gemeldet.current = '';
    setStand(null);
  }, [aendere, klang]);

  /** Pfiff: Das Pferd läuft herbei. Weiter weg, als die Bindung reicht, wartet es am Gestüt. */
  const rufen = useCallback((x: number, z: number, yaw: number): Ruf | null => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!an || !u || l.beritten) return null;
    if (!kennt(akteRef.current)) return 'fremd';
    if (!l.p) heim();
    if (!l.p) return 'kein-platz';
    const weg = Math.hypot(l.p.x - x, l.p.z - z);
    if (weg > stufenWerte(akteRef.current).weite) {
      heim();
      return 'weit';
    }
    if (weg > RUF_WEIT) {
      const platz = pferdPlatz(u, x, z, yaw, RUF_ABSTAND);
      if (!platz) return 'kein-platz';
      l.p = neuesPferd(platz[0], u.boden(...platz), platz[1], Math.atan2(x - platz[0], z - platz[1]));
    }
    tatRef.current?.('pfiff');
    klang('pferd-wiehern', 0.8);
    l.kommt = true;
    l.fest = 0;
    l.naechstens = Infinity;
    return 'kommt';
  }, [an, heim, klang]);

  /** Ein Apfel fürs Pferd; die Antwort ist der Satz dazu. */
  const fuettern = useCallback((): string => {
    const l = ref.current;
    const vorher = akteRef.current;
    if (!kennt(vorher) && performance.now() < l.apfelAb) return 'Das Pferd kaut noch. Warte einen Augenblick.';
    l.apfelAb = performance.now() + KAUT;
    const neu = apfel(vorher);
    if (neu !== vorher) klang('pferd-apfel', 0.9);
    aendere(neu);
    if (!kennt(vorher)) return kennt(neu) ? 'Das Pferd vertraut dir. Du darfst aufsteigen und nach ihm pfeifen.' : 'Vorsichtig nimmt es den Apfel.';
    return neu === vorher ? 'Es hat gerade keinen Hunger.' : 'Der Apfel schmeckt.';
  }, [aendere, klang]);

  const buersten = useCallback((): string => {
    const vorher = akteRef.current;
    const neu = buerste(vorher);
    klang('pferd-buersten', 0.8);
    aendere(neu);
    tatRef.current?.('putzen');
    return neu === vorher ? 'Das Fell ist sauber.' : 'Das Fell glänzt wieder.';
  }, [aendere, klang]);

  const aendereAussehen = useCallback((was: 'fell' | 'name' | 'sattel') => aendere(waehle(akteRef.current, was, Date.now())), [aendere]);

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
    const s = stufe(akteRef.current);
    const lenkung: PferdLenkung = {
      ausdauer: stufenWerte(akteRef.current).ausdauer,
      darfSteigen: s >= 2,
      rutschstopp: s >= 3,
      kurs: e.kurs,
      schneller: g.schneller || e.klick || (e.rennen && !l.vorher.rennen),
      langsamer: g.langsamer || (e.ducken && !l.vorher.ducken),
      sprung: g.sprung || (e.sprung && !l.vorher.sprung),
    };
    l.vorher = { rennen: e.rennen, ducken: e.ducken, sprung: e.sprung };
    l.gedrueckt = NICHTS();
    const [vx, vz] = [l.p.x, l.p.z];
    const ereignisse = reite(l.p, lenkung, u, dt);
    hoere(ereignisse, 0);
    const weit = Math.hypot(l.p.x - vx, l.p.z - vz);
    l.strecke += weit;
    const tat = l.p.luft ? '' : GANG_TAT[gangBei(l.p.v)];
    if (tat && l.p.v > 0.25) {
      const bisher = l.geuebt[tat] ?? 0;
      l.geuebt[tat] = bisher + weit;
      if (bisher < GANG_WEITE && l.geuebt[tat] >= GANG_WEITE) tatRef.current?.(tat);
    }
    if (ereignisse.includes('sprung')) tatRef.current?.('sprung');
    if (l.strecke >= 100) {
      aendere(geritten(akteRef.current, l.strecke));
      l.strecke = 0;
    }
    melde(l.p);
    return ereignisse;
  }, [melde, aendere, hoere]);

  /** Ein Bild zu Fuß: Das Pferd wartet, weicht aus oder kommt. `ich` ist der Platz der Figur. */
  const warte = useCallback((ich: readonly [number, number, number], yaw: number, dt: number): (PferdEreignis | 'scheu')[] => {
    const l = ref.current;
    const u = umgebungRef.current;
    if (!an || !u) return [];
    const [x, , z] = ich;
    const rasch = l.ich && dt > 0 ? Math.hypot(x - l.ich[0], z - l.ich[1]) / dt : 0;
    l.ich = [x, z];
    if (!l.p) {
      heim();
      return [];
    }
    const p = l.p;
    const d = Math.hypot(p.x - x, p.z - z);
    let ereignisse: (PferdEreignis | 'scheu')[] = [];
    // Ein fremdes Pferd weicht, wenn man angerannt kommt, bleibt aber am Gestüt.
    const fremd = !kennt(akteRef.current);
    let scheut = false;
    if (fremd && l.scheu <= 0 && d < SCHEU_WEITE && rasch > ZU_RASCH && rasch < 30) {
      l.scheu = 1.5;
      scheut = true;
    }
    if (fremd && l.scheu > 0) {
      l.scheu -= dt;
      const fort = Math.hypot(p.x - GESTUET[0], p.z - GESTUET[1]) > 8 ? Math.atan2(GESTUET[0] - p.x, GESTUET[1] - p.z) : Math.atan2(p.x - x, p.z - z);
      ereignisse = reite(p, { kurs: fort, schneller: false, langsamer: false, sprung: false, hoechstens: 1 }, u, dt);
      hoere(ereignisse as PferdEreignis[], d);
      if (scheut) {
        ereignisse.push('scheu');
        klang('pferd-wiehern', 0.6);
      }
    } else if (l.kommt || p.v > 0 || p.luft) {
      ereignisse = reite(p, l.kommt ? hinZu(p, x, z, 2.6) : { kurs: null, schneller: false, langsamer: true, sprung: false }, u, dt);
      hoere(ereignisse as PferdEreignis[], d);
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
      // Ein ruhig stehendes Pferd schnaubt ab und zu, wenn man in der Nähe ist.
      const jetzt = performance.now();
      if (d < 8 && jetzt >= l.schnaubAb) {
        if (l.schnaubAb > 0) klang('pferd-schnauben', 0.45);
        l.schnaubAb = jetzt + 12000 + Math.random() * 12000;
      }
    }
    zeigeNah(d <= AUFSTEIG_WEITE);
    return ereignisse;
  }, [an, zeigeNah, heim, hoere, klang]);

  const druecke = useCallback((knopf: PferdKnopf) => {
    ref.current.gedrueckt[knopf] = true;
  }, []);

  return useMemo(
    () => ({ an, akte, ref, umgebungRef, stand, nah, zeigeNah, aufsteigen, absteigen, rufen, reiten, warte, druecke, fuettern, buersten, aendereAussehen }),
    [an, akte, stand, nah, zeigeNah, aufsteigen, absteigen, rufen, reiten, warte, druecke, fuettern, buersten, aendereAussehen],
  );
}

export type PferdSzene = ReturnType<typeof usePferd>;
