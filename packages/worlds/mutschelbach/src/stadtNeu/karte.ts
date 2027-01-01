/*
 * Die neue Stadt auf den Karten (`stadt=neu`, #2577): die sieben Viertel als Namen und Farbflächen und der Mauerring mit
 * seinen Lücken an den Toren. Alles aus `plan.ts` gerechnet, rein; ob es gezeigt wird, entscheidet der Schalter.
 */
import type { MinimapArea } from '@brett-und-blatt/hud';
import type { MinimapBounds } from '@brett-und-blatt/hud/light';
import type { KartenEintrag } from '../karte/namen';
import { MAUER, NEUE_TORE, QUARTIERE, STADT_INNEN, viertelName } from './plan';

export const QUARTIER_FARBEN: Record<(typeof QUARTIERE)[number]['id'], string> = {
  markt: '#d9a441',
  brettgasse: '#c0504d',
  spielgaerten: '#8fb04a',
  kirchberg: '#8d6bb5',
  abenteuer: '#4f9d5d',
  gelehrte: '#4f7fc4',
  tor: '#c98644',
};

/** Die Namen der sieben Viertel anstelle der alten fünf. */
export function neueViertelEintraege(alle: readonly KartenEintrag[]): KartenEintrag[] {
  const viertel: KartenEintrag[] = QUARTIERE.map((q) => ({ id: `viertel-${q.kennung}`, name: q.name, x: q.ziel[0], z: q.ziel[1], von: 0.14, bis: 0.7, rang: 2, art: 'viertel' }));
  return [...viertel, ...alle.filter((e) => e.art !== 'viertel')];
}

/** Die Viertel als Rechtecke: zeilenweise im Raster abgetastet, gleiche Streifen untereinander zusammengefasst. */
function viertelFlaechen(raster: number): MinimapArea[] {
  const farbe = new Map<string, string>(QUARTIERE.map((q) => [q.name, QUARTIER_FARBEN[q.id]]));
  const out: MinimapArea[] = [];
  let offen = new Map<string, MinimapArea>();
  for (let z = STADT_INNEN.z0; z < STADT_INNEN.z1; z += raster) {
    const jetzt = new Map<string, MinimapArea>();
    let ab: number = STADT_INNEN.x0;
    let davor: string | null = null;
    for (let x: number = STADT_INNEN.x0; x <= STADT_INNEN.x1 + raster; x += raster) {
      const name = x < STADT_INNEN.x1 ? viertelName(x + raster / 2, z + raster / 2) : null;
      if (name === davor) continue;
      if (davor) {
        const bis = Math.min(x, STADT_INNEN.x1);
        const key = `${davor}:${ab}:${bis}`;
        const alt = offen.get(key);
        const flaeche = alt ?? { x0: ab, z0: z, x1: bis, z1: z, color: farbe.get(davor)!, name: davor };
        flaeche.z1 = Math.min(z + raster, STADT_INNEN.z1);
        if (!alt) out.push(flaeche);
        jetzt.set(key, flaeche);
      }
      ab = x;
      davor = name;
    }
    offen = jetzt;
  }
  return out;
}

const MAUER_FARBE = '#4a4036';
const HALB = 1.4;
/** Halbe Breite der Lücke je Tor, wie auf dem Boden (`bauten.ts`). */
const TOR_LUECKE = 10;

const klotz = (x: number, z: number, r: number, name: string): MinimapArea => ({ x0: x - r, z0: z - r, x1: x + r, z1: z + r, color: MAUER_FARBE, name });

/** Der Mauerring als kurze Stücke; an den Toren bleibt er offen, zwei Türme fassen jede Lücke ein. */
export function mauerFlaechen(): MinimapArea[] {
  const out: MinimapArea[] = [];
  MAUER.forEach(([ax, az], i) => {
    const [bx, bz] = MAUER[(i + 1) % MAUER.length]!;
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / HALB);
    for (let k = 0; k <= n; k += 1) {
      const x = ax + ((bx - ax) * k) / n;
      const z = az + ((bz - az) * k) / n;
      if (!NEUE_TORE.some((t) => Math.hypot(t.x - x, t.z - z) < TOR_LUECKE)) out.push(klotz(x, z, HALB, 'Stadtmauer'));
    }
  });
  for (const t of NEUE_TORE) {
    const waagrecht = t.seite === 'n' || t.seite === 's';
    for (const s of [-TOR_LUECKE, TOR_LUECKE]) out.push(klotz(t.x + (waagrecht ? s : 0), t.z + (waagrecht ? 0 : s), 2.6, t.name));
  }
  return out;
}

export const NEUE_GEBIETE: readonly MinimapArea[] = [...viertelFlaechen(3), ...mauerFlaechen()];

/** Ausschnitt des Stadtplans: quadratisch um den Ring. */
const KANTE = Math.max(STADT_INNEN.x1 - STADT_INNEN.x0, STADT_INNEN.z1 - STADT_INNEN.z0) + 10;
const [MX, MZ] = [(STADT_INNEN.x0 + STADT_INNEN.x1) / 2, (STADT_INNEN.z0 + STADT_INNEN.z1) / 2];
export const NEUE_GRENZEN: MinimapBounds = { minX: MX - KANTE / 2, maxX: MX + KANTE / 2, minZ: MZ - KANTE / 2, maxZ: MZ + KANTE / 2 };

export const NEUER_HINWEIS = 'Gelb: Markt, rot: Brettgasse, hellgrün: Spielgärten, lila: Kirchberg, grün: Abenteuer, blau: Gelehrtenhof, braun: Torviertel, dunkel: Mauer mit Toren. Raute: Spieltisch, Quadrat: Portal, Kreuz: Platz, Stern: deine Party.';
