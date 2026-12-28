import { BRUECKEN_EBENE, HAENGEBRUECKEN, SCHLUCHT } from './geo/bambus';
import type { WeltTeil } from './spec';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

/*
 * Das zweite ferne Land (#2385): die Bambusberge westlich des Savannenkessels. Eine Schlucht führt vom Kessel hinauf in ein
 * Becken aus gestaffelten Terrassen; quer hindurch liegt die Nebelschlucht mit zwei Hängebrücken. Geändert wird nur das
 * Gelände im Rechteck `BAMBUS_GEBIET` und im Einschnitt am Westrand des Kessels (`test/bambus.test.ts` hält den Rest fest).
 * Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/* Das Gelände dazu steht in `geo/bambus.ts`. */
export { AUSSICHT, BAMBUSWEGE, BAMBUS_GEBIET, BOGEN, BRUECKEN_EBENE, HAENGEBRUECKEN, SCHLUCHT, bambusHoehe, bambusWegDistance, bogen, schluchtX } from './geo/bambus';

// ---------- Hängebrücken ----------
/** Halbe Länge (über die Schlucht), halbe Breite und Durchhang. */
export const HB = { lang: 21, breit: 1.7, durchhang: 0.9, stueck: 2, dicke: 0.3, gelaender: 1.1 } as const;

export interface Bohle {
  x: number;
  lang: number;
  z: number;
  oben: number;
}

/** Eine Hängebrücke: Mitte, Höhe der Brückenköpfe und halbe Länge (sie führt nach Osten über eine Schlucht). */
export interface Haenge {
  x: number;
  z: number;
  ebene: number;
  lang: number;
}

const BRUECKEN: readonly Haenge[] = HAENGEBRUECKEN.map((z) => ({ x: SCHLUCHT.x, z, ebene: BRUECKEN_EBENE, lang: HB.lang }));

/** Die Bohlenstücke von Hängebrücken (ohne Angabe: die beiden der Nebelschlucht). */
export function haengeBohlen(bruecken: readonly Haenge[] = BRUECKEN): Bohle[] {
  return bruecken.flatMap(({ x, z, ebene, lang }) => {
    const n = Math.round((lang * 2) / HB.stueck);
    const stueck = (lang * 2) / n;
    return Array.from({ length: n }, (_, i) => {
      const d = -lang + (i + 0.5) * stueck;
      return { x: x + d, z, lang: stueck, oben: ebene + 0.08 - HB.durchhang * (1 - (d / lang) ** 2) };
    });
  });
}

const BOHLEN = haengeBohlen();

/** Oberkante einer Hängebrücke bei `(x, z)` oder `null`. */
export function haengeHoehe(x: number, z: number, bohlen: readonly Bohle[] = BOHLEN): number | null {
  return bohlen.find((b) => Math.abs(z - b.z) <= HB.breit && Math.abs(x - b.x) <= b.lang / 2)?.oben ?? null;
}

/** Feste Körper: die Bohlen und auf beiden Seiten das Halteseil. */
export function haengeColliders(bohlen: readonly Bohle[] = BOHLEN, kennung = 'haenge'): WorldStaticColliderSpec[] {
  return bohlen.flatMap((b, i) => [
    { kind: 'cuboid' as const, id: `${kennung}-${i}`, position: [b.x, b.oben - HB.dicke / 2, b.z] as [number, number, number], half: [b.lang / 2, HB.dicke / 2, HB.breit] as [number, number, number] },
    ...[-1, 1].map((seite) => ({
      kind: 'cuboid' as const,
      id: `${kennung}-${i}-seil${seite}`,
      position: [b.x, b.oben + HB.gelaender / 2, b.z + seite * (HB.breit + 0.08)] as [number, number, number],
      half: [b.lang / 2, HB.gelaender / 2, 0.08] as [number, number, number],
      wall: { noLedge: true },
    })),
  ]);
}

/** Zeichnung: Bohlen, Seile und Pfosten aus dem Fantasy-Town-Kit, an den Köpfen hohe Pfähle. */
export function haengeTeile(bruecken: readonly Haenge[] = BRUECKEN): WeltTeil[] {
  const kit = 'fantasy-town-kit';
  const teil = (model: string, x: number, y: number, z: number, scale: [number, number, number]): WeltTeil => ({ kit, model, pos: [x, y, z], scale, from: 'bruecke', solid: false });
  return haengeBohlen(bruecken).flatMap((b) => [
    teil('planks', b.x, b.oben - 0.12, b.z, [b.lang * 0.92, 2, HB.breit * 2]),
    ...[-1, 1].flatMap((seite) => {
      const z = b.z + seite * (HB.breit + 0.08);
      return [teil('planks', b.x, b.oben + HB.gelaender - 0.08, z, [b.lang, 1.4, 0.12]), teil('pillar-wood', b.x, b.oben - 0.1, z, [0.7, HB.gelaender + 0.1, 0.7])];
    }),
  ]).concat(
    bruecken.flatMap((h) =>
      [-1, 1].flatMap((ende) => [-1, 1].map((seite) => teil('pillar-wood', h.x + ende * h.lang, h.ebene - 0.2, h.z + seite * (HB.breit + 0.2), [2.2, 3.4, 2.2]))),
    ),
  );
}
