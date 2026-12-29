/*
 * Die Küstenlinie der Welt als Abstand in Metern (aus `kranz.ts` ausgelagert, damit auch die Tübinger Landschaft und die
 * Ammerauen sie kennen). Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { NEUE_LANDSCHAFT } from './landschaft';

/**
 * Abstand zur Küste in Metern (positiv: draußen im Meer). Die Welt ist eine verrauschte Scheibe, an der im Süden eine
 * rundliche Halbinsel mit Albpass und Savanne hängt (mit Meer davor, nicht am Weltrand abgeschnitten); dazwischen, im Südwesten und Südosten, greifen Buchten ins Land.
 */
function festland(seed: number, x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 1800) return -1000;
  // Rauschen auf einem Kreis, damit der Radius der Scheibe nur von der Richtung abhängt.
  const [u, v] = [(x / r) * 2000, (z / r) * 2000];
  const scheibe = r - (2330 + 420 * (valueNoise(seed + 111, u, v, 520) - 0.5) + 160 * (valueNoise(seed + 112, u, v, 170) - 0.5));
  const rauschen = 240 * (valueNoise(seed + 118, x, z, 280) - 0.5) + 100 * (valueNoise(seed + 119, x, z, 110) - 0.5);
  // Die neue Landschaft braucht im Süden mehr Platz, weil die Savanne hinter der breiteren Alb liegt.
  const [mitte, tief] = NEUE_LANDSCHAFT ? [1400, 1530] : [1340, 1450];
  const halbinsel = (Math.hypot((x + 200) / 1500, (z - mitte) / tief) - 1) * tief + rauschen;
  // Im Südosten füllt eine runde Ausbuchtung die Bucht: Land für die Steppe zwischen Wüste und Savanne.
  const steppe = Math.hypot(x - 1150, z - 1150) - 750 + rauschen;
  // Im Südwesten trägt ein zweiter Buckel die Hochalb.
  const hochalb = Math.hypot(x + 1450, z - 1400) - 870 + rauschen;
  return weich(weich(weich(scheibe, halbinsel), steppe), hochalb);
}

/** Zwei Küstenformen weich vereinigt, damit am Ansatz keine Ecke bleibt. */
function weich(a: number, b: number): number {
  const t = Math.max(0, 160 - Math.abs(a - b)) / 160;
  return Math.min(a, b) - t * t * 40;
}

/**
 * Die Ammerauen: eine Ausbuchtung im Nordwesten, um die das Ammertal nach Norden und Westen weiterreicht.
 */
export const AMMER_KUESTE = { x: -1680, z: -1800, rx: 340, rz: 390 } as const;

/** Abstand zum Rand der Ausbuchtung allein (negativ: drinnen). */
export function ammerForm(x: number, z: number): number {
  const { x: cx, z: cz, rx, rz } = AMMER_KUESTE;
  if (Math.abs(x - cx) > rx + 250 || Math.abs(z - cz) > rz + 250) return 1000;
  return (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz) + 60 * (valueNoise(8841, x, z, 90) - 0.5);
}

/** Abstand zur Küste ohne die Ammerauen: Was hier an Land liegt, war schon vorher Land. */
export const altesLand = festland;

/** Abstand zur Küste in Metern (positiv: draußen im Meer), samt den Ammerauen. */
export function vorDerKueste(seed: number, x: number, z: number): number {
  // Die neue Landschaft hat kein Meer mehr: Sie ist ringsum durch Land begrenzt.
  return NEUE_LANDSCHAFT ? -1000 : festland(seed, x, z);
}
