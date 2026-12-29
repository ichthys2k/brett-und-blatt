/*
 * Der Klimakranz um die Stadt: Gebirgsgrate zwischen Heimat und den Ländern und zwischen den Ländern, die Pässe darin, die
 * Wege von der Stadt und die verrauschte Küste. Innerhalb von `HEIM_R` ändert sich nichts. Die Bodentöne dazu stehen in
 * `../kranz.ts`. Alles in Weltkoordinaten, rein, ohne three und DOM; landet auch im Spieleserver.
 */
import { valueNoise } from '../rng';
import { flussDistance } from './heimat';
import { NEUE_LANDSCHAFT } from './landschaft';
import { albGilt, kantenAbstand } from './trauf';
import { nordDesNeckars, inTuebingen, regenwaldTiefe } from './tuebingen';

/** Radius der Heimat: Darin bleiben Höhe und Inhalt, wie sie waren. */
export const HEIM_R = 960;

/** Wege von der Stadt (Ende der Landstraßen) zu den Eingängen der Länder; nach Süden führt der Albweg (`ferne.ts`). */
export const LAND_WEGE: Readonly<Record<'nord' | 'west' | 'ost' | 'tuebingen', readonly (readonly [number, number])[]>> = {
  // Zum Regenwald.
  // Über die Neckarbrücke bei x = -110.
  nord: [[0, -280], [-8, -430], [6, -600], [-110, -648], [-110, -735], [-40, -850], [26, -880], [40, -970]],
  // Zu den Bambusbergen.
  // Über die Echazbrücke bei z = -316.
  west: [[0, -280], [-72, -344], [-142, -367], [-412, -358], [-515, -316], [-580, -316], [-790, -250], [-960, -240]],
  // Zur Wüste.
  // Nördlich an Achalm und Stausee vorbei.
  ost: [[280, 0], [200, -120], [420, -240], [560, -300], [700, -290], [850, -230], [1010, -250]],
  // Hinter der Steinlachbrücke nach Norden, über den Neckar in die Tübinger Altstadt und hinauf auf den Schlossberg.
  tuebingen: NEUE_LANDSCHAFT ? [[-1075, -240], [-1074, -262], [-1065, -282], [-1065, -402], [-1125, -462], [-1126, -482], [-1165, -542], [-1165, -600], [-1160, -622], [-1118, -664], [-1110, -690], [-1110, -742], [-1145, -780], [-1172, -808], [-1190, -845], [-1175, -858], [-1139, -858], [-1103, -858], [-1070, -880], [-1048, -915], [-1078, -950], [-1128, -1002]] : [],
};

/** Abstand zu diesen Wegen in Metern; weit weg nur `Infinity`. */
export function landwegDistance(x: number, z: number): number {
  let best = Infinity;
  if (x < (NEUE_LANDSCHAFT ? -1220 : -1000) || x > 1050 || z < -1040 || z > 40) return best;
  for (const weg of Object.values(LAND_WEGE)) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Abstand zur Küste in Metern (positiv: draußen im Meer). Die Welt ist eine verrauschte Scheibe, an der im Süden eine
 * rundliche Halbinsel mit Albpass und Savanne hängt (mit Meer davor, nicht am Weltrand abgeschnitten); dazwischen, im Südwesten und Südosten, greifen Buchten ins Land.
 */
function vorDerKueste(seed: number, x: number, z: number): number {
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

/** Küste: Jenseits davon fällt der Boden ins Meer. */
export function mitKueste(seed: number, x: number, z: number, h: number): number {
  const d = vorDerKueste(seed, x, z);
  return d <= -130 ? h : h + (-7 - h) * smooth(-130, 50, d);
}

/** Abstand der Sättel in den diagonalen Graten von der Stadt. */
export const SATTEL = 1660;

/** Die vier Richtungen der Grate zwischen den Ländern (NW, NO, SO, SW). */
const DIAGONALEN = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x! * Math.SQRT1_2, z! * Math.SQRT1_2] as const);

/**
 * Höhe des Grats über dem Gelände bei `(x, z)`: ein Ring um die Heimat (im Süden übernimmt das der Albtrauf) und je ein Kamm
 * in den Diagonalen. `pass` ist der Abstand zum nächsten Weg: Dort bleibt eine Lücke.
 */
export function gratHoehe(seed: number, x: number, z: number, pass: number): number {
  const r = Math.hypot(x, z);
  if (r <= HEIM_R || pass <= 16) return 0;
  let p = 0;
  // In der neuen Landschaft begrenzen Neckar, Erms und Alb die Heimat statt eines Gratrings.
  if (!NEUE_LANDSCHAFT && z < 850 && r < 1220) {
    const ring = 1085 + 90 * (valueNoise(seed + 113, x, z, 260) - 0.5);
    p = (1 - smooth(8, 90, Math.abs(r - ring))) * (1 - smooth(600, 850, z));
  }
  if (r > 1040) {
    const zacken = (valueNoise(seed + 114, x, z, 150) - 0.5) * 150;
    for (const [dx, dz] of DIAGONALEN) {
      // Im Nordwesten liegt statt des Grats die Tübinger Landschaft.
      if (NEUE_LANDSCHAFT && dx < 0 && dz < 0) continue;
      const laengs = x * dx + z * dz;
      if (laengs <= 1040) continue;
      // Je ein Sattel führt vom einen Land ins Nachbarland.
      p = Math.max(p, (1 - smooth(8, 90, Math.abs(x * dz - z * dx + zacken))) * smooth(1040, 1150, laengs) * smooth(30, 120, Math.abs(laengs - SATTEL)));
    }
  }
  // Wo die Albhochfläche liegt, begrenzt sie die Heimat statt des Grats.
  if (NEUE_LANDSCHAFT && p > 0) p *= 1 - albGilt(x, z) * smooth(-125, -50, kantenAbstand(x, z));
  if (p <= 0) return 0;
  const hoch = 58 + 30 * valueNoise(seed + 115, x, z, 70);
  return p * hoch * smooth(HEIM_R, HEIM_R + 50, r) * smooth(16, 75, pass) * smooth(12, 80, flussDistance(x, z)) * (1 - smooth(-200, 0, vorDerKueste(seed, x, z)));
}

export type Richtung = 'nord' | 'nordost' | 'ost' | 'suedost' | 'sued' | 'suedwest' | 'west' | 'nordwest';

/** Himmelsrichtung von der Stadt aus, mit verrauschten Grenzen: vier Länder und dazwischen schmalere Übergänge. */
export function richtung(seed: number, x: number, z: number): Richtung {
  const r = rauheRichtung(seed, x, z);
  if (!NEUE_LANDSCHAFT || z > -400) return r;
  // Nördlich des Neckars trennt ein fester Rand den Regenwald von Tübingen und vom Felsland.
  if (regenwaldTiefe(x, z) > 0) return 'nord';
  if (inTuebingen(x, z)) return 'nordwest';
  return r === 'nord' && nordDesNeckars(x, z) > 0 ? (x < 0 ? 'nordwest' : 'nordost') : r;
}

function rauheRichtung(seed: number, x: number, z: number): Richtung {
  const wx = x + (valueNoise(seed + 116, x, z, 230) - 0.5) * 260 + (valueNoise(seed + 120, x, z, 70) - 0.5) * 90;
  const wz = z + (valueNoise(seed + 117, x, z, 230) - 0.5) * 260 + (valueNoise(seed + 121, x, z, 70) - 0.5) * 90;
  const [ax, az] = [Math.abs(wx), Math.abs(wz)];
  // Die Diagonalen sind je 34 Grad breit.
  if (Math.min(ax, az) > Math.max(ax, az) * 0.53) return wz < 0 ? (wx < 0 ? 'nordwest' : 'nordost') : wx < 0 ? 'suedwest' : 'suedost';
  return ax > az ? (wx > 0 ? 'ost' : 'west') : wz > 0 ? 'sued' : 'nord';
}
