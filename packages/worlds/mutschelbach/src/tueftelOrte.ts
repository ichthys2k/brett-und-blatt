/*
 * Wo die Tüftelrätsel (#2577, Z2) in der Stadt stehen: je Rätsel eine Tafel auf freiem Grund, die ersten Kapitel nah am Markt,
 * die späteren weiter draußen. Die Kennungen sind die des Pakets `tueftelraetsel`; ein Test prüft, dass jedes Rätsel einen
 * freien Platz hat. Verschieben ist erlaubt, gespeichert wird nur, was gelöst ist.
 */

import { STADT_NEU } from './stadtNeu/an';

// In der neuen Stadt rücken zwei Tafeln, die sonst im Kirchberg bzw. im Nordtor stünden.
export const TUEFTEL_PLAETZE: Readonly<Record<string, readonly [number, number]>> = {
  'erste-bretter': [-61, 83],
  'flinke-saege': [-94, -13],
  'ueber-kreuz': [81, -33],
  'halbe-baeckerei': [-88, 57],
  'luecke-in-der-mauer': STADT_NEU ? [29, -87] : [33, -87],
  'ein-esel-fuer-zwei': [101, -50],
  'stufe-am-steinbruch': [-82, 78],
  'holz-fuer-zwei-oefen': [51, -92],
  'stehende-muehle': [97, 62],
  'felsentor': [-98, -52],
  'platz-fuer-den-esel': [52, -111],
  'erdtreppe': [-107, 51],
  'zwei-raeder': STADT_NEU ? [-38, -113] : [-31, -111],
  'holz-fuer-zwei': [-72, 98],
  'kreuzung-am-ofen': [-112, -16],
  'wind-fuer-den-ofen': [23, -115],
  'kraft-fuer-die-alb': [88, 92],
  'das-enge-tor': [-69, -97],
  'wind-fuer-zwei': [116, 69],
  'glas-fuer-die-kirche': [-96, -77],
  'kupfer-auf-der-stufe': [114, 18],
  'tinte-am-kreuzweg': [132, 18],
  'rad-unter-der-stufe': [-51, -114],
  'esel-im-papierwinkel': [70, -113],
  'damm-mit-luecke': [-63, 124],
  'vertauschte-kiste': [-120, -70],
  'rampe-zum-steinmetz': [90, 111],
  'wind-fuer-die-schienen': [-88, 125],
  'loch-in-der-felswand': [49, -149],
  'wasser-von-oben': [-108, 108],
  'knappe-baender': [-141, -60],
};

/** Ankunftsort beim Rückweg von einem Rätsel (`ankunftMerken`): kurz vor der Tafel. */
export const TUEFTEL_ANKUNFT = 'tueftel-';
/** So weit vor der Tafel kommt man an und so nah muss man für die Karte am Bildschirm stehen. */
export const TUEFTEL_ABSTAND_M = 2.2;
export const TUEFTEL_NAH_M = 4.5;

export interface TueftelTafel {
  id: string;
  title: string;
  done: boolean;
}

export const tueftelNah = (tafeln: readonly TueftelTafel[], x: number, z: number): TueftelTafel | null =>
  tafeln.find((t) => {
    const p = TUEFTEL_PLAETZE[t.id];
    return p !== undefined && Math.hypot(p[0] - x, p[1] - z) <= TUEFTEL_NAH_M;
  }) ?? null;
