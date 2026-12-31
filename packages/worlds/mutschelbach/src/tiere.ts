/*
 * Tiere in den Ländern (#2426): Jedes Land bekommt Tiere, die zu ihm passen und die es unter den Kenney-Tieren nicht gibt
 * (eigene Modelle in `ui/Tiere.tsx`). Sie sind reine Zierde: nichts wird gespeichert, nichts ist fest, niemand jagt. Wo ein
 * Tier gerade ist, folgt allein aus Revier und gemeinsamer Uhr. Jedes hat einen festen Heimatpunkt und zieht darum eine
 * kleine Schleife; die ganze Schleife wird beim Aufstellen geprüft (nicht in Bauten, Wegen, Horsten, Stationen oder
 * Gebautem, an Land bzw. im Wasser). Rein, ohne three und DOM.
 */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { belegt, type AuenWelt } from './auen';
import { ALLE_BIOME } from './biome/index';
import { BRUECKE_LANG, BRUECKE_Z } from './bruecke';
import { albwegDistance } from './ferne';
import { aufLandstrasse, burgwegDistance, amBerg } from './geografie';
import { greifHorste } from './greifen';
import { Kollision } from './kollision';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { LAGEN, rectWelt, toWelt, type LandId } from './lage';
import { bambusWegWelt, brueckeNah, urwaldWegWelt, wuestenWegWelt } from './lande';
import { WASSER_Y } from './relief';
import { hash2, seedNumber } from './rng';
import { STADT_R, type Blocker } from './spec';
import { neueStadtBelegt } from './stadtNeu/an';
import { stempelStellen } from './stempel';
import type { Welt } from './welt';

export type TierForm = 'otter' | 'ente' | 'frosch' | 'rotaugenfrosch' | 'fisch' | 'eichhoernchen' | 'eule' | 'eidechse' | 'schildkroete' | 'schlange' | 'igel' | 'schaf' | 'ziege' | 'adler' | 'zebra' | 'fennek' | 'skorpion';

export interface Lebensart {
  name: string;
  /** Wo es lebt. `luft` kreist über allem. */
  ort: 'land' | 'wasser' | 'luft';
  /** Platz, den es ringsum braucht (Meter). */
  halb: number;
  /** Halbe Weite der Schleife um den Heimatpunkt (Meter); 0 = sitzt. */
  schleife: number;
  /** Meter je Sekunde. */
  tempo: number;
  /** `huepft`: in Sätzen; `springt`: taucht ab und zu aus dem Wasser. */
  gang: 'laeuft' | 'huepft' | 'springt' | 'sitzt' | 'kreist';
  /** Größte Steigung des Bodens. */
  steil?: number;
}

export const LEBENSARTEN: Record<TierForm, Lebensart> = {
  otter: { name: 'Otter', ort: 'land', halb: 0.6, schleife: 3, tempo: 0.9, gang: 'laeuft' },
  ente: { name: 'Enten', ort: 'wasser', halb: 0.5, schleife: 3, tempo: 0.5, gang: 'laeuft' },
  frosch: { name: 'Frösche', ort: 'land', halb: 0.35, schleife: 1.2, tempo: 0.5, gang: 'huepft' },
  rotaugenfrosch: { name: 'Rotaugenfrösche', ort: 'land', halb: 0.4, schleife: 1.2, tempo: 0.5, gang: 'huepft' },
  fisch: { name: 'Fische', ort: 'wasser', halb: 0.3, schleife: 2, tempo: 0.8, gang: 'springt' },
  eichhoernchen: { name: 'Eichhörnchen', ort: 'land', halb: 0.5, schleife: 2, tempo: 1.4, gang: 'huepft' },
  eule: { name: 'Eulen', ort: 'land', halb: 0.8, schleife: 0, tempo: 0, gang: 'sitzt' },
  eidechse: { name: 'Eidechsen', ort: 'land', halb: 0.4, schleife: 2, tempo: 0.9, gang: 'laeuft' },
  schildkroete: { name: 'Schildkröten', ort: 'land', halb: 0.5, schleife: 1.8, tempo: 0.18, gang: 'laeuft' },
  schlange: { name: 'Ringelnattern', ort: 'land', halb: 0.4, schleife: 2.4, tempo: 0.45, gang: 'laeuft', steil: 0.35 },
  igel: { name: 'Igel', ort: 'land', halb: 0.4, schleife: 2, tempo: 0.35, gang: 'laeuft' },
  schaf: { name: 'Schafe', ort: 'land', halb: 0.7, schleife: 2.6, tempo: 0.35, gang: 'laeuft' },
  ziege: { name: 'Gämsen', ort: 'land', halb: 0.6, schleife: 2.5, tempo: 0.5, gang: 'laeuft', steil: 0.9 },
  adler: { name: 'Adler', ort: 'luft', halb: 0, schleife: 28, tempo: 5, gang: 'kreist' },
  zebra: { name: 'Zebras', ort: 'land', halb: 0.9, schleife: 3.5, tempo: 0.7, gang: 'laeuft' },
  fennek: { name: 'Wüstenfüchse', ort: 'land', halb: 0.5, schleife: 3, tempo: 1.2, gang: 'laeuft' },
  skorpion: { name: 'Skorpione', ort: 'land', halb: 0.4, schleife: 1.4, tempo: 0.3, gang: 'laeuft' },
};

export interface TierRevier {
  id: string;
  /** Kennung der Landschaft (`landschaften.ts`). */
  land: string;
  form: TierForm;
  x: number;
  z: number;
  r: number;
  n: number;
  /** Nur `kreist`: Höhe über dem Boden der Mitte. */
  hoehe?: number;
}

/** Landschaften, deren Reviere in den Koordinaten eines fernen Landes stehen (`lage.ts`). */
const LAND_DER: Readonly<Record<string, LandId>> = { albpass: 'albpass', savanne: 'savanne', bambusberge: 'bambus', regenwald: 'regen', wueste: 'wueste' };

const revier = (land: string, form: TierForm, x: number, z: number, r: number, n: number, nr = 1): TierRevier => {
  const l = LAND_DER[land];
  const [wx, wz] = l ? toWelt(LAGEN[l], x, z) : [x, z];
  return { id: `${land}-${form}-${nr}`, land, form, x: wx, z: wz, r, n };
};

export const TIER_REVIERE: readonly TierRevier[] = [
  // Die Ammerauen: Schafe auf den Wiesen, Enten auf der Ammer.
  ...(NEUE_LANDSCHAFT ? [revier('ammerauen', 'schaf', -1652, -1694, 9, 4), revier('ammerauen', 'schaf', -1545, -1680, 8, 3, 2), revier('ammerauen', 'ente', -1620, -1560, 6, 4), revier('ammerauen', 'ente', -1808, -1855, 6, 3, 2), revier('ammerauen', 'ente', -1724, -1716, 6, 3, 3), revier('ammerauen', 'schaf', -1700, -1905, 8, 3, 4)] : []),
  revier('echaz-auen', 'otter', 100, 272, 7, 3),
  revier('echaz-auen', 'otter', -105, 243, 6, 2, 2),
  revier('echaz-auen', 'ente', 60, 287, 7, 5),
  revier('echaz-auen', 'ente', -72, 274, 6, 4, 2),
  revier('echaz-auen', 'ente', 20, 283, 5, 3, 3),
  revier('echaz-auen', 'frosch', 100, 280, 4, 4),
  revier('echaz-auen', 'frosch', 160, 284, 4, 3, 2),
  revier('echaz-auen', 'fisch', -108, 265, 6, 4),
  revier('echaz-auen', 'fisch', 62, 288, 8, 4, 2),
  revier('buchenwald', 'eichhoernchen', -224, -163, 8, 3),
  revier('buchenwald', 'eichhoernchen', -306, -244, 8, 2, 2),
  revier('buchenwald', 'eule', -214, -160, 6, 1),
  revier('buchenwald', 'eule', -250, -196, 8, 1, 2),
  revier('sonnensteine', 'eidechse', -229, 138, 7, 4),
  revier('sonnensteine', 'eidechse', -266, 118, 8, 3, 2),
  revier('sonnensteine', 'schildkroete', -228, 116, 7, 3),
  revier('sonnensteine', 'schlange', -215, 145, 7, 2),
  revier('sonnensteine', 'schlange', -245, 120, 8, 1, 2),
  revier('streuobstwiese', 'schaf', 150, 90, 9, 4),
  revier('streuobstwiese', 'schaf', 205, 128, 10, 3, 2),
  revier('streuobstwiese', 'igel', 132, 70, 6, 2),
  revier('streuobstwiese', 'igel', 178, 118, 6, 2, 2),
  revier('achalm', 'ziege', ...amBerg(-40, -110), 9, 3),
  revier('achalm', 'ziege', ...amBerg(-46, 28), 10, 2, 2),
  { ...revier('achalm', 'adler', ...amBerg(0, -40), 12, 2), hoehe: 26 },
  { ...revier('achalm', 'adler', ...amBerg(-20, -110), 10, 1, 2), hoehe: 32 },
  revier('albpass', NEUE_LANDSCHAFT ? 'schaf' : 'ziege', -225, 1645, 9, 3),
  revier('savanne', 'zebra', -158, 2150, 11, 4),
  revier('savanne', 'zebra', -135, 2290, 12, 3, 2),
  revier('regenwald', 'rotaugenfrosch', 532, 2428, 6, 4),
  revier('regenwald', 'rotaugenfrosch', 712, 2476, 7, 3, 2),
  revier('wueste', 'fennek', 1468, 2488, 11, 2),
  revier('wueste', 'eidechse', 1442, 2482, 8, 3),
  revier('wueste', 'skorpion', 1455, 2516, 8, 3),
];

/** Stellen der nutzbaren Orte in den Auen (`auenOrte.ts`) und am Tor-Vorplatz, die frei bleiben. */
const FREI_HALTEN: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [-22, 235, -11, 245], // Brückenhaus
  [-65, 252, -59, 269], // Otterrutsche
  [-37, 264, -31, 292], // Seerosen
  [37, 271, 43, 284], // Entensteg
  [-99, 246, -86, 275], // Biberdamm und Holzstapel
];

function aufWeg(x: number, z: number): boolean {
  if (neueStadtBelegt(x, z)) return true;
  if (Math.max(Math.abs(x), Math.abs(z)) < STADT_R + 30) return true;
  if (Math.abs(x) < 9 && Math.abs(z - BRUECKE_Z) < BRUECKE_LANG + 6) return true;
  if (burgwegDistance(x, z) < 4 || albwegDistance(x, z) < 3 || bambusWegWelt(x, z) < 3 || urwaldWegWelt(x, z) < 3 || wuestenWegWelt(x, z) < 3) return true;
  if (brueckeNah(x, z)) return true;
  return [-3, 0, 3].some((d) => aufLandstrasse(x + d, z) || aufLandstrasse(x, z + d));
}

export interface TierRaum {
  relief: Welt['relief'];
  /** Darf ein Tier der Art mit seinem Platzbedarf dort sein? */
  frei(art: Lebensart, x: number, z: number): boolean;
}

/**
 * Wo Tiere sein dürfen. `zierde` sind die Blocker der Landschaften und Tore, `fern` die Stämme und Felsen der fernen Kacheln.
 */
export function tierRaum(welt: AuenWelt & Pick<Welt, 'kollision'>, zierde: readonly Blocker[], fern?: { belegt(x: number, z: number, r: number): boolean }): TierRaum {
  const { relief } = welt;
  const gebaut = belegt(welt, { x0: -1600, z0: -1400, x1: 2200, z1: 3000 });
  const boxen: Blocker[] = [...zierde];
  const box = (x0: number, z0: number, x1: number, z1: number) => boxen.push({ x0, z0, x1, z1, from: 'tiere' });
  // Alles, was zu einem kleinen Ort gehört (Zelte, Bänke, Kisten …), auch ohne festen Kern.
  for (const biom of ALLE_BIOME) {
    const lage = biom.land ? LAGEN[biom.land] : null;
    const kasten = (x0: number, z0: number, x1: number, z1: number) => {
      const r = lage ? rectWelt(lage, { x0, z0, x1, z1 }) : { x0, z0, x1, z1 };
      box(r.x0, r.z0, r.x1, r.z1);
    };
    for (const ort of biom.orte) {
      for (const t of ort.teile) {
        const b = placementBox({ kit: t.kit ?? 'nature-kit', model: t.model, pos: [t.x, 0, t.z], rotY: t.rotY ?? 0, scale: t.scale ?? 1 });
        // Blätter und Schilf am Wasser sind kein Hindernis.
        if (!/^(lily|grass|plant)/.test(t.model)) kasten(b.min[0], b.min[2], b.max[0], b.max[2]);
      }
    }
    for (const s of biom.schilder) kasten(s.x - 2.5, s.z - 2.5, s.x + 2.5, s.z + 2.5);
  }
  for (const h of greifHorste(welt as Welt)) box(h.x - 4, h.z - 4, h.x + 4, h.z + 4);
  for (const h of stempelStellen(welt as Welt)) box(h.x - 1.5, h.z - 1.5, h.x + 1.5, h.z + 1.5);
  for (const [x0, z0, x1, z1] of FREI_HALTEN) box(x0, z0, x1, z1);
  const stamm = new Kollision(boxen);
  return {
    relief,
    frei(art, x, z) {
      if (art.ort === 'luft') return true;
      if (aufWeg(x, z)) return false;
      const y = relief.y(x, z);
      if (art.ort === 'wasser' ? y > WASSER_Y - 0.6 : y < WASSER_Y + 0.15 || relief.steigung(x, z) > (art.steil ?? 0.6)) return false;
      if (relief.boden?.(x, z) || relief.bearbeitet?.(x - 2, z - 2, x + 2, z + 2)) return false;
      return !gebaut.blocked(x, z, art.halb) && !stamm.blocked(x, z, art.halb) && !fern?.belegt(x, z, art.halb);
    },
  };
}

/** Ein einzelnes Tier: Heimatpunkt und Schleife. */
export interface Tier {
  form: TierForm;
  x: number;
  z: number;
  /** Halbachsen der Schleife. */
  a: number;
  b: number;
  dreh: number;
  phase: number;
  /** Nur `kreist`: feste Flughöhe. */
  y: number;
}

/** Punkt der Schleife beim Winkel `s`. */
function aufSchleife(t: Tier, s: number): [number, number] {
  const [u, v] = [t.a * Math.cos(s), t.b * Math.sin(s)];
  const [c, n] = [Math.cos(t.dreh), Math.sin(t.dreh)];
  return [t.x + u * c - v * n, t.z + u * n + v * c];
}

const PROBEN = 24;
const VERSUCHE = 60;

/** Stellt die Tiere eines Reviers auf; wer keinen freien Platz findet, fehlt. Gleiche Welt, gleiches Ergebnis. */
export function stelleTiere(r: TierRevier, raum: TierRaum): Tier[] {
  const art = LEBENSARTEN[r.form];
  const seed = seedNumber(r.id);
  const out: Tier[] = [];
  for (let i = 0; i < r.n; i += 1) {
    for (let v = 0; v < VERSUCHE; v += 1) {
      const w = (k: number) => hash2(seed + k, i, v);
      const winkel = w(1) * Math.PI * 2;
      const weit = Math.sqrt(w(2)) * r.r;
      // Findet sich lange nichts, wird die Schleife enger.
      const eng = v < VERSUCHE / 2 ? 1 : 0.5;
      const t: Tier = {
        form: r.form,
        x: r.x + Math.cos(winkel) * weit,
        z: r.z + Math.sin(winkel) * weit,
        a: art.schleife * eng * (0.8 + w(3) * 0.4),
        b: art.schleife * eng * (0.45 + w(4) * 0.3),
        dreh: w(5) * Math.PI * 2,
        phase: w(6) * Math.PI * 2,
        y: r.hoehe === undefined ? 0 : raum.relief.y(r.x, r.z) + r.hoehe + w(7) * 5,
      };
      const abstand = art.halb * 2 + 0.4;
      if (art.ort !== 'luft' && out.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < abstand)) continue;
      const proben = art.schleife === 0 ? 1 : PROBEN;
      let ok = true;
      for (let k = 0; ok && k < proben; k += 1) ok = raum.frei(art, ...(proben === 1 ? ([t.x, t.z] as const) : aufSchleife(t, (k / proben) * Math.PI * 2)));
      if (!ok) continue;
      out.push(t);
      break;
    }
  }
  return out;
}

export interface TierLage {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Neigung (positiv: Kopf hoch). */
  neigung: number;
  /** Seitliches Wiegen. */
  wiegen: number;
}

/** So lange dauert die Runde eines Fischs zwischen zwei Sprüngen. */
const SPRUNG_ALLE_S = 7;
const SPRUNG_S = 1.3;

/** Wo das Tier zur Zeit `sek` (Sekunden der gemeinsamen Uhr) ist. */
export function tierLage(t: Tier, sek: number, relief: Pick<Welt['relief'], 'y'>): TierLage {
  const art = LEBENSARTEN[t.form];
  if (art.schleife === 0) {
    // Sitzende schauen zur Stadt (von dort kommt man) und drehen den Kopf.
    return { x: t.x, y: relief.y(t.x, t.z), z: t.z, yaw: Math.atan2(-t.x, -t.z) + Math.sin(sek * 0.35 + t.phase) * 0.6, neigung: 0, wiegen: 0 };
  }
  const u = (sek * art.tempo) / Math.max(1, (t.a + t.b) / 2) + t.phase;
  // An Land und im Wasser bleiben sie immer wieder fast stehen.
  const s = art.gang === 'kreist' ? u : u + 0.85 * Math.sin(u);
  const eile = art.gang === 'kreist' ? 1 : 1 + 0.85 * Math.cos(u);
  const [x, z] = aufSchleife(t, s);
  const [nx, nz] = aufSchleife(t, s + 0.02);
  const yaw = Math.atan2(nx - x, nz - z);
  let y = art.ort === 'luft' ? t.y : art.ort === 'wasser' ? WASSER_Y : relief.y(x, z);
  let neigung = 0;
  let wiegen = 0;
  if (art.gang === 'huepft') {
    const satz = Math.abs(Math.sin(sek * 5 + t.phase)) * Math.min(1, Math.max(0, eile - 0.4));
    y += satz * 0.45;
    neigung = satz * 0.25;
  } else if (art.gang === 'springt') {
    const f = ((sek + t.phase * 2) % SPRUNG_ALLE_S) / SPRUNG_S;
    y += f < 1 ? -0.3 + Math.sin(f * Math.PI) * 1.2 : -0.3;
    neigung = f < 1 ? Math.cos(f * Math.PI) * 0.9 : 0;
  } else if (art.gang === 'kreist') {
    y += Math.sin(sek * 0.5 + t.phase) * 1.5;
    wiegen = 0.25 + Math.sin(sek * 1.3 + t.phase) * 0.12;
  } else if (art.ort === 'wasser') {
    y += Math.sin(sek * 2 + t.phase) * 0.03;
  } else {
    wiegen = Math.sin(sek * art.tempo * 9 + t.phase) * 0.05 * Math.min(1, eile);
  }
  return { x, y, z, yaw, neigung, wiegen };
}
