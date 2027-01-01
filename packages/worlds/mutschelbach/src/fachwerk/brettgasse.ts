/*
 * Die neuen Häuser an der Brettgasse (#2577, Testschalter `stadt=neu`): Sie ersetzen nur das Aussehen der Kenney-Häuser auf
 * derselben Grundfläche. Die alten Teile bleiben in der Welt (Hindernisse, Dächer, Bauplätze). Rein, ohne three und DOM.
 */
import { BRETTGASSE_HAEUSER } from '../orte';
import type { WeltTeil } from '../spec';
import { STADT_NEU } from '../stadtNeu/an';
import { rueck } from '../stadtNeu/raum';
import { bauHaus, Netz, type Stufe } from './bauen';
import { hausRezept, type HausRezept } from './rezept';

export interface NeuesHaus {
  from: string;
  x: number;
  z: number;
  /** 0 = Schauseite nach +z, π = nach -z. */
  drehung: number;
  rezept: HausRezept;
}

export const NEUE_HAEUSER: readonly NeuesHaus[] = BRETTGASSE_HAEUSER.map((h, i) => ({
  from: h.from,
  x: h.cx,
  // Die neue Stadt macht die Gasse breiter (`stadtNeu/raum.ts`); die Häuser rücken mit.
  z: h.cz + (STADT_NEU ? rueck(h.cz) : 0),
  drehung: h.front === 'n' ? Math.PI : 0,
  rezept: hausRezept(4100 + i * 37, h.w, h.d, h.etagen ?? 2),
}));

const HERKUNFT = new Set(NEUE_HAEUSER.map((h) => h.from));

/** Teile, die unter `stadt=neu` nicht mehr gezeichnet werden. */
export const istErsetzt = (teil: WeltTeil): boolean => HERKUNFT.has(teil.from ?? '');

/** Die Häuser, deren alte Teile noch stehen: Wo ein Bauplatz liegt (`haeuserWeichen.ts`), steht auch kein neues. */
export function stehendeHaeuser(teile: readonly WeltTeil[]): NeuesHaus[] {
  const da = new Set(teile.filter(istErsetzt).map((t) => `${t.pos[0]},${t.pos[2]}`));
  return NEUE_HAEUSER.filter((h) => da.has(`${h.x},${h.z}`));
}

/** Das Netz eines Hauses an seinem Platz in der Welt. */
export function hausNetz(haus: NeuesHaus, stufe: Stufe): Netz {
  const n = bauHaus(haus.rezept, stufe);
  const s = haus.drehung === 0 ? 1 : -1;
  for (let i = 0; i < n.p.length; i += 3) {
    n.p[i] = haus.x + s * n.p[i]!;
    n.p[i + 2] = haus.z + s * n.p[i + 2]!;
    n.n[i] = s * n.n[i]!;
    n.n[i + 2] = s * n.n[i + 2]!;
  }
  return n;
}

/** Wie weit die Stufen reichen und wie viele Häuser höchstens nah gebaut sind, je Grafikstufe 0 bis 4. */
export const REICHWEITE = [
  { nah: 12, hoechstens: 3, mittel: 60 },
  { nah: 14, hoechstens: 4, mittel: 60 },
  { nah: 28, hoechstens: 7, mittel: 90 },
  { nah: 42, hoechstens: 10, mittel: 130 },
  { nah: 60, hoechstens: 12, mittel: 180 },
] as const;

/**
 * Stufe je Haus nach dem Abstand zur Kamera. `vorher` hält eine Stufe an der Grenze 2 m länger, damit nichts flackert.
 */
export function stufenJeHaus(haeuser: readonly NeuesHaus[], x: number, z: number, grafik: number, vorher: readonly Stufe[] = []): Stufe[] {
  const g = REICHWEITE[grafik] ?? REICHWEITE[1];
  const abstand = haeuser.map((h) => Math.hypot(h.x - x, h.z - z));
  const nah = new Set(
    abstand
      .map((d, i) => [d - (vorher[i] === 0 ? 2 : 0), i] as const)
      .filter(([d]) => d < g.nah)
      .sort((a, b) => a[0] - b[0])
      .slice(0, g.hoechstens)
      .map(([, i]) => i),
  );
  return abstand.map((d, i): Stufe => (nah.has(i) ? 0 : d - (vorher[i] === 1 ? 2 : 0) < g.mittel ? 1 : 2));
}
