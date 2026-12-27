import type { TafelModel, TafelRow } from '@brett-und-blatt/hud/light';
import { phrasesOfGroup, PHRASE_GROUPS } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { EMOTES_BASIC, EMOTES_MORE } from '@brett-und-blatt/welt3d/sozial/emotes';

/*
 * VR in Mutschelbach (#2161), ohne three, React und DOM: Sichtweiten, die nur in der Sitzung gelten, und die Tafeln zu
 * „Sagen und Gesten“ und zum nahen Ort. Wie am Bildschirm nur feste Bausteine (Schnellsätze, Gesten), nie Freitext.
 */

/**
 * Sichtweiten in Metern und Größe der Kenney-Zellen: am Bildschirm wie bisher. In der VR-Sitzung kürzer und feiner gerastert
 * (Budget je Auge; kleine Zellen fallen außerhalb des Blickfelds weg), der Wald steht lichter und der Nebel verdeckt den Rand.
 */
export const SICHT = {
  bildschirm: { fern: 800, nah: 380, gelaende: 800, zelleFern: 160, zelleNah: 64, nebel: [440, 1040], jederBaum: 1, zelleAue: 64, aue: 180 },
  vr: { fern: 400, nah: 48, gelaende: 220, zelleFern: 160, zelleNah: 14, nebel: [60, 260], jederBaum: 3, zelleAue: 32, aue: 45 },
} as const;

/** Sichtweiten der Pflanzen im fernen Land (#2257) in Metern: Bäume und Felsen, Gras; am Handy gilt `HANDY_FERN`. */
export const SICHT_FERN = { bildschirm: { gross: 420, klein: 130 }, vr: { gross: 130, klein: 45 } } as const;

/** Teure Fensterwände (286 Dreiecke) werden in VR durch das schlichte Fenster desselben Pakets (102) ersetzt. */
const VR_ERSATZ: Readonly<Record<string, string>> = { 'wall-window-shutters': 'wall-window-small' };

/** Die Stadt für die Brille: vom Wald nur jeder `jederBaum`-te Baum, teure Fensterwände schlichter; sonst alles wie am Bildschirm. */
export function vrTeile<T extends { from: string; model: string }>(teile: readonly T[], jederBaum: number): T[] {
  let baum = 0;
  const out: T[] = [];
  for (const t of teile) {
    if (t.from === 'wald' && baum++ % jederBaum !== 0) continue;
    const ersatz = VR_ERSATZ[t.model];
    out.push(ersatz ? { ...t, model: ersatz } : t);
  }
  return out;
}

export type VrSagenAnsicht = 'main' | 'gesten' | 'mehr' | { gruppe: string };

/** Ein Ziel der Schnellreise oder eines Greifenflugs. */
export interface VrZiel {
  id: string;
  name: string;
}

/** Zerlegt in Reihen zu je `n`. */
function reihen(knoepfe: readonly { id: string; label: string }[], n: number): TafelRow[] {
  const out: TafelRow[] = [];
  for (let i = 0; i < knoepfe.length; i += n) out.push({ kind: 'buttons', buttons: knoepfe.slice(i, i + n) });
  return out;
}

/** Tafel „Sagen und Gesten“. Kennungen: `reise`, `karte`, `buch`, `ziele`, `g:<Gruppe>`, `p:<Satznummer>`, `e:<Geste>`, `gesten`, `mehr`, `blase`, `ruhe`, `hilfe`, `zurueck`, `zu`. „VR verlassen“ steht im gemeinsamen VR-Menü (`XrHud`). */
export function sagenTafel(ansicht: VrSagenAnsicht, schutz: { blase: boolean; ruhe: boolean }): TafelModel {
  if (ansicht === 'main') {
    return {
      id: 'sagen',
      title: 'Sagen und Gesten',
      rows: [
        ...reihen(PHRASE_GROUPS.map((g) => ({ id: `g:${g.id}`, label: g.label })), 4),
        ...reihen([{ id: 'gesten', label: 'Gesten' }, { id: 'mehr', label: 'Mehr Gesten' }, { id: 'reise', label: 'Schnellreise' }], 3),
        ...reihen([{ id: 'karte', label: 'Karte' }, { id: 'buch', label: 'Stempelbuch' }, { id: 'ziele', label: 'Wohin?' }], 3),
        ...reihen(
          [
            { id: 'blase', label: schutz.blase ? 'Schutzblase: an' : 'Schutzblase: aus' },
            { id: 'ruhe', label: schutz.ruhe ? 'Ruhemodus: an' : 'Ruhemodus: aus' },
            { id: 'hilfe', label: 'Anlaufstellen' },
          ],
          3,
        ),
        { kind: 'gap' },
        ...reihen([{ id: 'zu', label: 'Schließen' }], 1),
      ],
    };
  }
  const zurueck: TafelRow[] = [{ kind: 'gap' }, ...reihen([{ id: 'zurueck', label: 'Zurück' }, { id: 'zu', label: 'Schließen' }], 2)];
  if (typeof ansicht === 'object') {
    const gruppe = PHRASE_GROUPS.find((g) => g.id === ansicht.gruppe) ?? PHRASE_GROUPS[0]!;
    return { id: `sagen-${gruppe.id}`, title: `Sagen: ${gruppe.label}`, rows: [...reihen(phrasesOfGroup(gruppe.id).map((p) => ({ id: `p:${p.id}`, label: p.text })), 2), ...zurueck] };
  }
  // Wie am Bildschirm ohne Passtier-Gesten.
  const liste = (ansicht === 'gesten' ? EMOTES_BASIC : EMOTES_MORE).filter((e) => !e.needsPet);
  return { id: `sagen-${ansicht}`, title: ansicht === 'gesten' ? 'Gesten' : 'Mehr Gesten', rows: [...reihen(liste.map((e) => ({ id: `e:${e.id}`, label: e.label })), 3), ...zurueck] };
}

/** Schnellreise in der Brille: Stadtteile (`stadt`) oder Ziele im Land (`land`). Kennungen: `reise:<Ziel>`, `reise`, `reise-land`, `zurueck`, `zu`. */
export function reiseTafel(blatt: 'stadt' | 'land', ziele: readonly VrZiel[]): TafelModel {
  return {
    id: `reise-${blatt}`,
    title: blatt === 'stadt' ? 'Schnellreise' : 'Schnellreise ins Land',
    rows: [
      ...reihen(ziele.map((z) => ({ id: `reise:${z.id}`, label: z.name })), 3),
      { kind: 'gap' },
      ...reihen([blatt === 'stadt' ? { id: 'reise-land', label: 'Ins Land' } : { id: 'reise', label: 'Stadtteile' }, { id: 'zurueck', label: 'Zurück' }, { id: 'zu', label: 'Schließen' }], 3),
    ],
  };
}

/** Flugziele am Greifenhorst. Kennungen: `flug:<Station>`, `zu`. */
export function greifTafel(von: string, ziele: readonly VrZiel[]): TafelModel {
  return {
    id: `greif-${von}`,
    title: 'Wohin soll der Greif fliegen?',
    rows: [...reihen(ziele.map((z) => ({ id: `flug:${z.id}`, label: z.name })), 3), { kind: 'gap' }, ...reihen([{ id: 'zu', label: 'Schließen' }], 1)],
  };
}

/** Tafel zum nahen Ort: Name, Text und alle Knöpfe des Orts-Panels (`ort:<Index>`). */
export function ortTafel(titel: string, text: string | undefined, knoepfe: readonly string[]): TafelModel {
  return {
    id: `ort-${titel}`,
    title: titel,
    rows: [
      ...(text ? [{ kind: 'text', text } as const] : []),
      ...reihen(knoepfe.map((label, i) => ({ id: `ort:${i}`, label })), 2),
      { kind: 'gap' },
      ...reihen([{ id: 'zu', label: 'Schließen' }], 1),
    ],
  };
}
