/*
 * Die neuen Häuser der neuen Stadt (#2577, Testschalter `stadt=neu`): die Brettgasse (`orte.ts`) und alle Zeilenhäuser
 * (`stadtNeu/haeuser.ts`). In der Brettgasse ersetzen sie nur das Aussehen der Kenney-Häuser; die alten Teile bleiben in der
 * Welt (Hindernisse, Dächer, Bauplätze). Rein, ohne three und DOM.
 */
import type { Seite } from '../bau';
import { BRETTGASSE_HAEUSER } from '../orte';
import type { WeltTeil } from '../spec';
import { STADT_NEU } from '../stadtNeu/an';
import { NEUE_HAEUSER as ZEILEN_HAEUSER } from '../stadtNeu/haeuser';
import { rueck } from '../stadtNeu/raum';
import { bauHaus, Netz, type Stufe } from './bauen';
import { hausRezept, type HausRezept } from './rezept';

export interface NeuesHaus {
  from: string;
  x: number;
  z: number;
  /** Drehung um die Hochachse: 0 = Schauseite nach +z. */
  drehung: number;
  rezept: HausRezept;
}

const DREHUNG: Record<Seite, number> = { s: 0, o: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

const GASSE: readonly NeuesHaus[] = BRETTGASSE_HAEUSER.map((h, i) => ({
  from: h.from,
  x: h.cx,
  // Die neue Stadt macht die Gasse breiter (`stadtNeu/raum.ts`); die Häuser rücken mit.
  z: h.cz + (STADT_NEU ? rueck(h.cz) : 0),
  drehung: DREHUNG[h.front ?? 's'],
  rezept: hausRezept(4100 + i * 37, h.w, h.d, h.etagen ?? 2),
}));

const ZEILEN: readonly NeuesHaus[] = ZEILEN_HAEUSER.map((h, i) => {
  // Breite ist immer die Schauseite, auch wenn sie entlang z liegt.
  const quer = h.front === 'o' || h.front === 'w';
  return { from: h.from, x: h.cx, z: h.cz, drehung: DREHUNG[h.front], rezept: hausRezept(7300 + i * 41, quer ? h.d : h.w, quer ? h.w : h.d, h.etagen) };
});

/** Alle neuen Häuser; die Stelle in der Liste ist die Nummer der Stube. */
export const NEUE_HAEUSER: readonly NeuesHaus[] = [...GASSE, ...ZEILEN];

const HERKUNFT = new Set(GASSE.map((h) => h.from));

/** Teile, die unter `stadt=neu` nicht mehr gezeichnet werden. */
export const istErsetzt = (teil: WeltTeil): boolean => HERKUNFT.has(teil.from ?? '');

/**
 * Die Häuser, die stehen: in der Brettgasse die, deren alte Teile noch da sind (wo ein Bauplatz liegt, steht auch kein
 * neues, `haeuserWeichen.ts`), dazu die Zeilenhäuser der Welt.
 */
export function stehendeHaeuser(teile: readonly WeltTeil[], zeilen: readonly { from: string }[] = []): NeuesHaus[] {
  const da = new Set(teile.filter(istErsetzt).map((t) => `${t.pos[0]},${t.pos[2]}`));
  const inZeile = new Set(zeilen.map((h) => h.from));
  return [...GASSE.filter((h) => da.has(`${h.x},${h.z}`)), ...ZEILEN.filter((h) => inZeile.has(h.from))];
}

/** Punkt aus dem Haus (x quer zur Schauseite, z nach vorn) in die Welt. */
export function inDieWelt(haus: NeuesHaus, x: number, z: number): [number, number] {
  const c = Math.round(Math.cos(haus.drehung)), s = Math.round(Math.sin(haus.drehung));
  return [haus.x + x * c + z * s, haus.z - x * s + z * c];
}

/** Das Netz eines Hauses an seinem Platz in der Welt. */
export function hausNetz(haus: NeuesHaus, stufe: Stufe): Netz {
  const n = bauHaus(haus.rezept, stufe);
  const c = Math.round(Math.cos(haus.drehung)), s = Math.round(Math.sin(haus.drehung));
  for (let i = 0; i < n.p.length; i += 3) {
    const x = n.p[i]!, z = n.p[i + 2]!, nx = n.n[i]!, nz = n.n[i + 2]!;
    n.p[i] = haus.x + x * c + z * s;
    n.p[i + 2] = haus.z - x * s + z * c;
    n.n[i] = nx * c + nz * s;
    n.n[i + 2] = -nx * s + nz * c;
  }
  return n;
}

/**
 * Wie weit die Stufen reichen und wie viele Häuser höchstens nah gebaut sind, je Grafikstufe 0 bis 4. Gemessen wird von der
 * Figur (nicht von der Kamera hinter ihr) bis zur Hauswand.
 */
export const REICHWEITE = [
  { nah: 9, hoechstens: 3, mittel: 60 },
  { nah: 12, hoechstens: 5, mittel: 60 },
  { nah: 24, hoechstens: 10, mittel: 90 },
  { nah: 36, hoechstens: 16, mittel: 130 },
  { nah: 50, hoechstens: 22, mittel: 180 },
] as const;

/** Abstand eines Punkts zur Grundfläche des Hauses. */
export function hausAbstand(h: NeuesHaus, x: number, z: number): number {
  const quer = Math.abs(Math.sin(h.drehung)) > 0.5;
  const hx = (quer ? h.rezept.d : h.rezept.w) / 2, hz = (quer ? h.rezept.w : h.rezept.d) / 2;
  return Math.hypot(Math.max(Math.abs(x - h.x) - hx, 0), Math.max(Math.abs(z - h.z) - hz, 0));
}

/**
 * Stufe je Haus nach dem Abstand zur Figur. `vorher` hält eine Stufe an der Grenze 2 m länger, damit nichts flackert.
 */
export function stufenJeHaus(haeuser: readonly NeuesHaus[], x: number, z: number, grafik: number, vorher: readonly Stufe[] = []): Stufe[] {
  const g = REICHWEITE[grafik] ?? REICHWEITE[1];
  const abstand = haeuser.map((h) => hausAbstand(h, x, z));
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
