import { auskunftStand } from './auskunft';
import type { Stimmung, WeltAuftrag, Wesen, Wirkung } from '@brett-und-blatt/weltbau';
import { Bau } from './bau';
import { brueckenHoehe, standHoehe } from './bruecke';
import { Kollision } from './kollision';
import { freieRathausTueren, raeumeRathausSaal } from './rathaus';
import { geschuetzterGrund, stelleAuf, type AltZelle } from './grund';
import { MAX_STEIGUNG, type Relief } from './relief';
import { SPAWN, WELT_R, WELT_SEED, type Blocker, type WeltTeil } from './spec';
import { baueOrte } from './orte';
import { baueOrtschaften } from './ortschaftenBau';
import { baueSchmuck } from './schmuck';
import { baueFuellung } from './fuellung';
import { baueHaeuser, baueMarkt, baueMauer, baueStrassen } from './stadt';
import { buildUmland } from './umland';
import type { Schild } from './schilder';
import { baueWegweiser } from './wegweiser';
import { baueBurg, baueWahrzeichen } from './wahrzeichen';

export interface Welt {
  teile: WeltTeil[];
  /** Die erzeugten Teile vor `grund.ts` (Bäume auf dem alten Boden): Ausgang für `weltAufGrund`. */
  basis: WeltTeil[];
  blocker: Blocker[];
  kollision: Kollision;
  relief: Relief;
  /** Geht von `(x, z)` um `(dx, dz)`: gleitet an Hindernissen entlang und bleibt vor zu steilen Hängen stehen. */
  gehe(x: number, z: number, dx: number, dz: number, radius: number): [number, number];
  /** Bretter und Pfosten der Wegweiser (nur in der gespielten Welt). */
  wegweiser?: readonly Schild[];
  /** Platz der Figur an der Auskunft (nur in der gespielten Welt). */
  auskunft?: readonly [number, number] | null;
  haeuser: number;
  baeume: number;
  /** Tageszeit und Wetter der Stadt aus dem Welt-Editor. */
  stimmung?: Stimmung;
  /** Gesetzte Wirkungen aus dem Welt-Editor (Wetter am Ort, Teilchen, Licht, Klänge). */
  wirkungen?: readonly Wirkung[];
  /** Bewohner und Tiere aus dem Welt-Editor. */
  wesen?: readonly Wesen[];
  auftraege?: readonly WeltAuftrag[];
}

/** Baut die ganze Welt: Stadt, Wahrzeichen, Umland und Burg. Deterministisch je Seed. */
export function buildWelt(seed = WELT_SEED, radius = WELT_R): Welt {
  const b = new Bau();
  baueMauer(b);
  baueStrassen(b);
  const markt = baueMarkt(b);
  const wahrzeichen = baueWahrzeichen(b);
  const orte = baueOrte(b);
  const sperren = [markt, ...wahrzeichen, ...orte];
  const haeuser = baueHaeuser(b, sperren, seed, orte);
  baueFuellung(b, [markt, wahrzeichen[0]!, ...orte], seed);
  baueSchmuck(b, seed);
  raeumeRathausSaal(b);
  baueBurg(b);
  baueOrtschaften(b);
  const grund = geschuetzterGrund([], seed);
  const u = buildUmland(seed, radius);
  const basis = [...b.teile, ...u.teile];
  const auf = stelleAuf(basis, [...b.blocker, ...u.blocker], grund, radius);
  const teile = auf.basis.filter((t) => !t.versunken);
  const blocker = auf.blocker;
  const kollision = new Kollision(blocker);
  const gehe = baueGehe(kollision, grund.relief);
  return { teile, basis, blocker, kollision, relief: grund.relief, gehe, haeuser, baeume: blocker.filter((x) => x.from === 'baum').length };
}

/**
 * Die erzeugte Welt auf dem Boden mit Bestandsschutz (`grund.ts`). `teile` enthält auch versunkene Bäume, damit das
 * Dokument des Welt-Editors darauf angewendet werden kann; ohne Dokument gehören sie nicht gezeichnet.
 */
export function weltAufGrund(welt: Welt, zellen: readonly AltZelle[] | undefined, kranz?: readonly AltZelle[], seed = WELT_SEED, radius = WELT_R): Welt {
  const grund = geschuetzterGrund(zellen ?? [], seed, kranz ?? []);
  const auf = stelleAuf(welt.basis, welt.blocker, grund, radius);
  const kollision = new Kollision(auf.blocker);
  return { ...welt, teile: auf.basis, blocker: auf.blocker, kollision, relief: grund.relief, gehe: baueGehe(kollision, grund.relief) };
}

/**
 * Tempo am Hang: bergauf wird der Schritt kürzer (bei Steigung 1 nur noch ein Drittel), bergab etwas länger (höchstens 1,25-fach).
 * Das Gefühl entsteht, ohne dass die Eingabe etwas davon weiß.
 */
export function hangTempo(relief: Relief, x: number, z: number, dx: number, dz: number): [number, number] {
  const weg = Math.hypot(dx, dz);
  if (weg < 1e-9) return [dx, dz];
  const s = (relief.y(x + dx, z + dz) - relief.y(x, z)) / weg;
  const faktor = s > 0 ? Math.max(0.33, 1 - 0.67 * Math.min(1, s)) : Math.min(1.25, 1 - 0.3 * Math.max(-1, s));
  return [dx * faktor, dz * faktor];
}

/** Höchste Stufe, die man beim einfachen Gehen an der Brücke nimmt. */
const STUFE_MAX = 0.35;

/** Gehen auf dem Relief: gleitet an Hindernissen entlang und bleibt vor zu steilen Hängen stehen. */
function baueGehe(kollision: Kollision, relief: Relief): Welt['gehe'] {
  // Auf der Brücke zählt der Steg, nicht das Flussbett darunter.
  const boden: Relief = { ...relief, y: (x, z) => standHoehe(relief, x, z) };
  return (x, z, dx0, dz0, radius) => {
    const y0 = boden.y(x, z);
    // Die Stufen der Brücke sind kein Hang: kein Tempo-Abzug, und eine Stufe darf steil ansteigen.
    const stufig = brueckenHoehe(x + dx0, z + dz0, relief.ohneBruecke) !== null;
    const [dx, dz] = stufig ? [dx0, dz0] : hangTempo(boden, x, z, dx0, dz0);
    const zuSteil = (nx: number, nz: number): boolean => {
      const weg = Math.hypot(nx - x, nz - z);
      const hoch = boden.y(nx, nz) - y0;
      if (brueckenHoehe(nx, nz, relief.ohneBruecke) !== null && hoch <= STUFE_MAX) return false;
      return weg > 1e-6 && hoch / weg > MAX_STEIGUNG;
    };
    const voll = kollision.move(x, z, dx, dz, radius);
    if (!zuSteil(voll[0], voll[1])) return voll;
    // Zu steil: an der Fallinie entlang rutschen, indem nur eine Achse versucht wird.
    for (const [ax, az] of [[dx, 0], [0, dz]] as const) {
      const teil = kollision.move(x, z, ax, az, radius);
      if (!zuSteil(teil[0], teil[1])) return teil;
    }
    return [x, z];
  };
}

/** Dieselbe Welt mit anderem Relief (Terraforming im Welt-Editor): Gehen und Steigungsgrenze folgen dem neuen Boden. */
export function mitRelief(welt: Welt, relief: Relief): Welt {
  return { ...welt, relief, gehe: baueGehe(welt.kollision, relief) };
}

/** Dieselbe Welt mit anderen Blockern (etwa nach Änderungen im Welt-Editor): Kollision und Gehen neu gebaut. */
export function mitBlockern(welt: Welt, blocker: Blocker[]): Welt {
  const kollision = new Kollision(blocker);
  return { ...welt, blocker, kollision, gehe: baueGehe(kollision, welt.relief) };
}

/**
 * Haken für den Welt-Editor (#2116): Die Web-App setzt hier eine Funktion, die aus der erzeugten Welt die bearbeitete macht
 * (das Paket der Welt kennt den Editor nicht). Ohne Haken bleibt die Welt, wie sie erzeugt wurde.
 */
let bearbeiter: ((welt: Welt) => Welt) | null = null;

let auftragMelder: ((q: WeltAuftrag) => void) | null = null;
/** Die App erfährt so, dass ein Auftrag der Stadt geschafft ist (Quest-Buch). */
export function setzeAuftragMelder(fn: ((q: WeltAuftrag) => void) | null): void {
  auftragMelder = fn;
}
export const meldeAuftrag = (q: WeltAuftrag): void => auftragMelder?.(q);

export function setzeWeltBearbeiter(fn: ((welt: Welt) => Welt) | null): void {
  bearbeiter = fn;
}

/*
 * Änderungen während des Spielens (gemeinsame Baustelle, #2116): Die Web-App meldet eine Quelle an, die bei jeder Änderung
 * ruft; die Bühne holt sich die Welt dann neu. Die Quelle läuft nur, solange jemand zuschaut.
 */
type Quelle = (melde: () => void) => () => void;
let quelle: Quelle | null = null;
let stand = 0;
let beende: (() => void) | null = null;
const zuschauer = new Set<() => void>();

export function setzeWeltQuelle(q: Quelle | null): void {
  quelle = q;
}

export function abonniereWelt(fn: () => void): () => void {
  zuschauer.add(fn);
  if (zuschauer.size === 1 && quelle) {
    beende = quelle(() => {
      stand += 1;
      for (const z of zuschauer) z();
    });
  }
  return () => {
    zuschauer.delete(fn);
    if (zuschauer.size === 0) {
      beende?.();
      beende = null;
    }
  };
}

export const weltStand = (): number => stand;

/** Ein freier Platz nahe `(x, z)`, falls dort inzwischen etwas Festes steht; sonst `(x, z)`. */
export function freierPlatz(welt: Pick<Welt, 'kollision' | 'relief'>, x: number, z: number): [number, number] {
  const frei = (px: number, pz: number) => !welt.kollision.blockedAt(px, pz, 0.35, welt.relief.y(px, pz));
  if (frei(x, z)) return [x, z];
  for (let r = 1; r <= 40; r += 1) {
    for (let i = 0; i < 16; i += 1) {
      const w = (i / 16) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(w) * r, z + Math.sin(w) * r];
      if (frei(px, pz)) return [px, pz];
    }
  }
  return [SPAWN[0], SPAWN[1]];
}

/** Die Welt, die gespielt wird: erzeugt und, falls ein Bearbeiter gesetzt ist, mit den Änderungen des Editors. */
/** Die erzeugte Welt bleibt gemerkt: beim gemeinsamen Bauen wird sie oft neu bearbeitet, aber nie neu erzeugt. */
let erzeugt: { seed: number | string; radius: number; welt: Welt } | null = null;

export function holeSpielWelt(seed = WELT_SEED, radius = WELT_R): Welt {
  if (erzeugt?.seed !== seed || erzeugt.radius !== radius) erzeugt = { seed, radius, welt: buildWelt(seed, radius) };
  const w = erzeugt.welt;
  const offen = freieRathausTueren(bearbeiter ? bearbeiter(w) : w);
  // Kollision und Gehen aus den verbliebenen Blöcken.
  return mitWegweisern(mitBlockern(offen, offen.blocker));
}

/** Wegweiser erst nach dem Editor: Sie weichen Gebautem aus. Die Pfosten sind fest. */
function mitWegweisern(w: Welt): Welt {
  const { schilder, blocker } = baueWegweiser(w, (x, z) => w.relief.y(x, z));
  const alle = [...w.blocker, ...blocker];
  let kollision = new Kollision(alle);
  const stand = auskunftStand({ ...w, kollision }, (x, z) => w.relief.y(x, z));
  if (stand) {
    const [x, z] = stand;
    schilder.push({ id: 'auskunft', text: 'Auskunft', sub: 'Wo ist …?', x, y: 2.35, z, drehung: 0, breite: 2, hoehe: 0.7, stil: '#2f6c8a' });
    alle.push({ x0: x - 0.3, z0: z - 0.3, x1: x + 0.3, z1: z + 0.3, y1: 1.6, from: 'wegweiser' });
    kollision = new Kollision(alle);
  }
  return { ...w, blocker: alle, kollision, gehe: baueGehe(kollision, w.relief), wegweiser: schilder, auskunft: stand };
}
