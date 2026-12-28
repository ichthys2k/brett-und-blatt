/*
 * Gebiete und Wege der fernen Länder in Weltkoordinaten. Brücken und Bauten dazu stehen in `../lande.ts`.
 */
import { BAMBUS_GEBIET, bambusWegDistance } from './bambus';
import { FERN_GEBIET, type Rechteck } from './ferne';
import { LAGEN, rectWelt, toLokal } from './lage';
import { REGEN_GEBIET, urwaldWegDistance } from './regenwald';
import { WUESTE_GEBIET, wuestenWegDistance } from './wueste';

/** Die Länder als Rechtecke in der Welt (grob: ihr Umriss ist verrauscht). */
export const BAMBUS_WELT: Rechteck = rectWelt(LAGEN.bambus, BAMBUS_GEBIET);
export const REGEN_WELT: Rechteck = rectWelt(LAGEN.regen, REGEN_GEBIET);
export const WUESTE_WELT: Rechteck = rectWelt(LAGEN.wueste, WUESTE_GEBIET);
/** Alle vier Länder, die Savanne (mit Albpass) zuerst. */
export const FERN_GEBIETE: readonly Rechteck[] = [FERN_GEBIET, BAMBUS_WELT, REGEN_WELT, WUESTE_WELT];

export const bambusWegWelt = (x: number, z: number): number => bambusWegDistance(...toLokal(LAGEN.bambus, x, z));
export const urwaldWegWelt = (x: number, z: number): number => urwaldWegDistance(...toLokal(LAGEN.regen, x, z));
export const wuestenWegWelt = (x: number, z: number): number => wuestenWegDistance(...toLokal(LAGEN.wueste, x, z));
