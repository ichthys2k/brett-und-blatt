/*
 * Die Karte als Bild samt allem Beweglichen: Kacheln, Namen und Zeichen, Mitspieler, Party, die eigene Marke und der
 * eigene Pfeil. Für Minikarte und große Karte gleich. Dazu die Grenzen fürs Verschieben und Zoomen.
 */
import { imFeld } from '../feldflur';
import { imStausee } from '../stausee/form';
import { amTurmplatz } from '../turm/platz';
import { maleUnbekanntes, type Erkundung } from './erkundet';
import { drawMapMarker, drawSelfArrow } from '@brett-und-blatt/hud';
import { landschaftAn } from '../landschaften';
import { WELT_R, WELT_SUED } from '../spec';
import { stadtteilAt } from '../stadtteile';
import { STADT_NEU } from '../stadtNeu/an';
import { neueViertelEintraege } from '../stadtNeu/karte';
import { viertelName } from '../stadtNeu/plan';
import type { KartenKacheln, Sicht } from './kacheln';
import { maleEintraege, sichtbareEintraege, type KartenEintrag } from './namen';

/** Die ganze Welt bis an ihre Ränder. */
export const WELT_KARTE = { x0: -WELT_R, z0: -WELT_R, x1: WELT_R, z1: WELT_SUED } as const;
export const MPP_MIN = 0.08;
export const MPP_MAX = 13;

export const begrenzeMpp = (mpp: number): number => Math.max(MPP_MIN, Math.min(MPP_MAX, mpp));

export function begrenzeSicht(x: number, z: number): [number, number] {
  return [Math.max(WELT_KARTE.x0, Math.min(WELT_KARTE.x1, x)), Math.max(WELT_KARTE.z0, Math.min(WELT_KARTE.z1, z))];
}

/** Meter je Punkt, bei dem die ganze Welt auf die Fläche passt. */
export const mppGanz = (breite: number, hoehe: number): number =>
  begrenzeMpp(Math.max((WELT_KARTE.x1 - WELT_KARTE.x0) / Math.max(1, breite), (WELT_KARTE.z1 - WELT_KARTE.z0) / Math.max(1, hoehe)));

/** Wo ist das? Stadtviertel, Landschaft oder „Unterwegs“. */
export function ortsName(x: number, z: number): string {
  return (STADT_NEU ? viertelName(x, z) : null) ?? stadtteilAt(x, z)?.name ?? (amTurmplatz(x, z) ? 'Turmplatz' : imStausee(x, z, 0) ? 'Stausee Glems' : imFeld(x, z) ? 'Feldflur' : undefined) ?? landschaftAn(x, z)?.name ?? 'Mutschelland';
}

export { entfernung } from './entfernung';

export interface Marke {
  x: number;
  z: number;
  name: string;
}

export interface KartenLage {
  eigen: readonly [number, number];
  /** Blickrichtung (Kamerawinkel der Welt). */
  yaw: number;
  andere: readonly (readonly [number, number])[];
  party: readonly (readonly [number, number])[];
  marke: Marke | null;
  /** Ziele von Geschichten (etwa die Mühle); auf der Minikarte bleiben ferne am Rand stehen. */
  ziele?: readonly (readonly [number, number])[];
  /** Was schon erkundet ist; darüber hinaus zeigt die Karte nur Pergament. */
  erkundet?: Erkundung;
  /** Rohstofflager (`lagerEintraege`) und Aufträge der Leute, wo man graben kann; auch sie zeigt die Karte erst, wenn man dort war. */
  lager?: readonly KartenEintrag[];
}

/** Nur, was man kennt; die Greifenhorste, die Abbauberge und die Stadt stehen immer auf der Karte, damit man ein Ziel hat. */
export function bekannteEintraege(alle: readonly KartenEintrag[], erkundet: Erkundung | undefined): readonly KartenEintrag[] {
  return erkundet ? alle.filter((e) => e.immer || e.id === 'land-stadt' || e.id.startsWith('greif-') || erkundet.kennt(e.x, e.z)) : alle;
}

/** Was die Karte in dieser Lage kennt: Orte und Lager. */
export const kartenInhalt = (alle: readonly KartenEintrag[], { lager = [], erkundet }: Pick<KartenLage, 'lager' | 'erkundet'>): readonly KartenEintrag[] =>
  bekannteEintraege(lager.length > 0 ? [...(STADT_NEU ? neueViertelEintraege(alle) : alle), ...lager] : STADT_NEU ? neueViertelEintraege(alle) : alle, erkundet);

function flagge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 20);
  ctx.lineTo(x + 13, y - 15.5);
  ctx.lineTo(x, y - 11);
  ctx.stroke();
  ctx.strokeStyle = '#1f2a33';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c62f1c';
  ctx.fill();
  ctx.restore();
}

export interface AnsichtWahl {
  /** Minikarte: rund, nur Zeichen ohne Namen, Fernes wird an den Rand geholt. */
  mini?: boolean;
  schaerfe?: number;
  /** Zusätzliches über Karte und Schrift, aber unter den Figuren (Flugnetz der Greifenreisen). */
  davor?: () => void;
}

export function maleKarte(ctx: CanvasRenderingContext2D, kacheln: KartenKacheln, eintraege: readonly KartenEintrag[], sicht: Sicht, lage: KartenLage, { mini = false, schaerfe = 1, davor }: AnsichtWahl = {}): void {
  const { breite, hoehe, mpp } = sicht;
  kacheln.maleSicht(ctx, sicht, schaerfe);
  if (lage.erkundet) maleUnbekanntes(ctx, lage.erkundet, sicht, kacheln.stil.papier);
  const sichtbar = sichtbareEintraege(kartenInhalt(eintraege, lage), sicht.x, sicht.z, mpp, breite, hoehe);
  maleEintraege(ctx, mini ? sichtbar.filter((e) => e.zeichen).map((e) => ({ ...e, schrift: false })) : sichtbar, kacheln.stil);
  davor?.();
  const punkt = (x: number, z: number) => {
    let px = breite / 2 + (x - sicht.x) / mpp;
    let py = hoehe / 2 + (z - sicht.z) / mpp;
    let fern = false;
    if (mini) {
      const d = Math.hypot(px - breite / 2, py - hoehe / 2);
      const rand = breite / 2 - 11;
      if (d > rand) {
        fern = true;
        px = breite / 2 + ((px - breite / 2) / d) * rand;
        py = hoehe / 2 + ((py - hoehe / 2) / d) * rand;
      }
    }
    return { px, py, fern };
  };
  for (const [x, z] of lage.andere) {
    const p = punkt(x, z);
    if (!p.fern) drawMapMarker(ctx, 'player', p.px, p.py, 1.3);
  }
  for (const [x, z] of lage.party) {
    const p = punkt(x, z);
    drawMapMarker(ctx, 'friend', p.px, p.py, 1.2);
  }
  for (const [x, z] of lage.ziele ?? []) {
    const p = punkt(x, z);
    drawMapMarker(ctx, 'target', p.px, p.py, 1.2);
  }
  if (lage.marke) {
    const p = punkt(lage.marke.x, lage.marke.z);
    const ich = punkt(lage.eigen[0], lage.eigen[1]);
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgb(198 47 28 / 0.75)';
    ctx.beginPath();
    ctx.moveTo(ich.px, ich.py);
    ctx.lineTo(p.px, p.py);
    ctx.stroke();
    ctx.restore();
    flagge(ctx, p.px, p.py + (p.fern ? 9 : 0));
  }
  const ich = punkt(lage.eigen[0], lage.eigen[1]);
  drawSelfArrow(ctx, ich.px, ich.py, -lage.yaw, mini ? 1.1 : 1.4);
}
