import { DEFAULT_FIGURE, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import type { KenneyOutline } from '@brett-und-blatt/kenney3d';
import type { WorldCameraTarget } from '@brett-und-blatt/welt3d/light';
import { PerspectiveCamera } from 'three';
import type { RefObject } from 'react';
import { BOXEN as PARCOURS_BOXEN } from '../../parcours';
import { EINLAUF } from '../../stausee/platz';
import type { PromptItem } from '@brett-und-blatt/ui';
import { mitFelsen } from '../../felsen';
import { LAGEN, toWelt } from '../../lage';
import { haengeTeileWelt, urwaldTeileWelt } from '../../lande';
import { SCHAUER_WIRKUNG } from '../../regenwald';
import { ORTE, type Ort } from '../../orte';
import { nebenweltAn } from '../../nebenwelt/index';
import type { Welt } from '../../welt';
import { FARBKURVE } from '@brett-und-blatt/welt3d/grafik';

export const KAMERA_FOV = 55;
export const KEINE_WESEN: readonly never[] = [];
export const KEIN_ZIEL: RefObject<WorldCameraTarget | null> = { current: null };
export const FLACH = () => 0;
/** Kontur im Aussehen „Sticker“: alles außer Straßen- und Bodenkacheln. */
export const KONTUR: KenneyOutline = { color: '#2b2233', width: 2.2, maxDistance: 70, matches: (p) => p.kit !== 'city-kit-roads' && p.kit !== 'hexagon-kit' && p.kit !== 'felsen' && !/road|floor|ground|planks|grass|flower/.test(p.model) };

/** Höhe des Bodens: in den Nebenwelten (#2258) eben, sonst das Relief. */
export const hoeheBei = (welt: Welt, x: number, z: number): number => (nebenweltAn(x, z) ? 0 : welt.relief.y(x, z));

/** Freie Höhe unter den Tropfsteinen: Höher steigt die Kamera in der Höhle nicht. */
export const KAMERA_UNTER_DECKE = 2.4;

export function remoteSpec(figure: string | undefined, name: string, id: string): FigureSpec {
  if (figure) {
    const parsed = parsePlayerFigure(figure);
    if (parsed) return parsed;
  }
  return figureFromSeed(name || id) ?? DEFAULT_FIGURE;
}

export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Sicherheitsgrenze für volle Instanzen (64 Plätze): eine Klötzchen-Figur ist dank Haut-Netz nur noch etwa 4 (mit Begleiter
 * etwa 8) Zeichenaufrufe; gezeichnet werden trotzdem höchstens die nächsten `FREMDE_FIGUREN_MAX` im Umkreis `FREMDE_REICHWEITE`,
 * Begleiter nur bei den nächsten `FREMDE_BEGLEITER_MAX`. Die Auswahl wird zweimal je Sekunde neu getroffen.
 */
/** Bis hierher (Meter) wird der nächste Tisch verbunden und in 3D gezeigt; erst weiter weg wieder getrennt. */
export const TISCH_NAH = 8;
export const TISCH_NAH_WEG = 10;
export const HAENGE_TEILE = haengeTeileWelt();
export const URWALD_TEILE = urwaldTeileWelt();
export const FELS_HAENGE = mitFelsen(HAENGE_TEILE);
export const FELS_URWALD = mitFelsen(URWALD_TEILE);
export const [SCHAUER_X, SCHAUER_Z] = toWelt(LAGEN.regen, SCHAUER_WIRKUNG.p[0], SCHAUER_WIRKUNG.p[2]);
export const SCHAUER = { ...SCHAUER_WIRKUNG, p: [SCHAUER_X, SCHAUER_WIRKUNG.p[1], SCHAUER_Z] as [number, number, number] };
/** Bis hierher sieht man an anderen Tischen Sitzende und eine flache Spielfläche (höchstens `TISCH_FERN_MAX` Tische). */
export const TISCH_FERN = 25;
export const TISCH_FERN_MAX = 3;
export const TISCHE: readonly Ort[] = ORTE.filter((o) => o.art === 'tisch');
export const FREMDE_FIGUREN_MAX = 40;
export const FREMDE_BEGLEITER_MAX = 24;
export const FREMDE_REICHWEITE = 120;
/**
 * So lange tragen Posen nach einem Sprung (und nach dem Betreten) das Sprung-Merkmal (#2251): länger als der Mindestabstand
 * zweier Sprünge (2 s) und als der Takt, in dem Ferne Posen bekommen (2 s).
 */
export const SPRUNG_MELDEN_MS = 2500;
export const NIEMAND_REF: RefObject<ReadonlySet<string>> = { current: new Set<string>() };

/** Auftrags-Ziele zählen im Flug nicht: Die Figur ist dafür „weit weg“. */
export const WEIT_WEG: readonly [number, number, number] = [0, -10_000, 0];

/** Tiefer fällt niemand: darunter geht es zurück zum Startplatz. */
export const ABSTURZ_Y = -20;
/** Fest verbaute Teile des Parcours, gegen die auch die Kamera stößt. */
/** Einlaufturm des Stausees: Auch die Kamera bleibt außerhalb des Betons. */
export const imSeeBau = (x: number, z: number, y: number): boolean => y < EINLAUF.oben + 0.2 && Math.hypot(x - EINLAUF.x, z - EINLAUF.z) < EINLAUF.r + 0.3;
export const imBaustein = (x: number, z: number, y: number): boolean => PARCOURS_BOXEN.some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && y > b.y0 && y < b.y1 + 0.2);

/** Im Hochformat steht die Flugkamera weiter weg, damit die Flügel ins Bild passen. */
export const flugWeite = (c: unknown): number => (c instanceof PerspectiveCamera && c.aspect < 1 ? Math.min(1.5, 1 / Math.sqrt(c.aspect)) : 1);

export const KEINE_HINWEISE: readonly PromptItem[] = [];

/** Strecke zwischen zwei Schritten in Metern (Gehen); Rennen ist durch die größere Geschwindigkeit schneller im Takt. */
export const SCHRITT_STRECKE = 1.7;
/** So viel Platz braucht unten die Leiste der Controller-Hinweise, damit sie keine Knöpfe der Tafel verdeckt. */
export const HINWEISLEISTE = 68;

export const FARBEN_GL = { antialias: true, ...FARBKURVE };
