/*
 * Schrift und Zeichen der Karte: Namen der Länder, Viertel und Orte, je Zoomstufe nur die passenden und nie übereinander.
 * Die Auswahl (`sichtbareEintraege`) ist rein; gezeichnet wird mit `maleEintraege`.
 */
import { SCHOENBERG } from '../schoenberg/plan';
import { MAP_ICON_PATHS, type MapIconId } from '@brett-und-blatt/hud/light';
import { SHARED_MINES } from '../abbauberge';
import { TEEHAUS } from '../biome/bambusberge';
import { LAGER_REGEN, TIGERLICHTUNG } from '../biome/regenwald';
import { AUSSICHT } from '../bambus';
import { AMMER_DOERFER, AMMER_ORTE, KIRCHBERG, MUENECK, ROSECK } from '../geo/ammerauen';
import { FELDFLUR } from '../feldflur';
import { AFFENFELSEN, WASSERLOCH } from '../ferne';
import { ACHALM, AMMER, BERGE, DONAU, ECHAZ, ERMS, GOLDERSBACH, KOCHHART, NECKAR, STEINLACH, traufZ, WIESAZ } from '../geografie';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { LANDSCHAFTEN } from '../landschaften';
import { LAGEN, toWelt, type Lage } from '../lage';
import { markt } from '../markt';
import { froschOrt } from '../froschort';
import { glockenOrt } from '../glocke';
import { muehle } from '../muehle';
import { STADT_R } from '../spec';
import { gasthof, GASTHOF_NAME } from '../gasthof';
import { EINGANG } from '../golf/park';
import { TISCH } from '../ruebenacker/huegel';
import { greifHorste, greifStation } from '../greifen';
import { baueNebenTore } from '../nebenwelt/index';
import { ORTE } from '../orte';
import { BERGFARBEN } from '../reiseziele';
import { ORTSCHAFTEN, ortschaft } from '../ortschaften';
import { STADTTEILE } from '../stadtteile';
import { STADT_NEU } from '../stadtNeu/an';
import { KARAWANSEREI, OASEN, TAFELFELS } from '../wueste';
import { BOOT_PLATZ } from '../boot';
import { STEG } from '../stocherkahn/strecke';
import { FAEHRSTELLEN } from '../faehre';
import { stempelStellen } from '../stempel';
import { SEE, UNTERBECKEN } from '../stausee/form';
import { TURM_ORT } from '../turm/sperre';
import type { Welt } from '../welt';
import type { KartenStil } from './stil';

export interface KartenEintrag {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Sichtbar, solange die Karte zwischen diesen Werten (Meter je Punkt) zeigt. */
  von: number;
  bis: number;
  /** Kleinere Zahl gewinnt, wenn sich Schriften überdecken. */
  rang: number;
  art: 'land' | 'viertel' | 'ort';
  zeichen?: MapIconId;
  /** Steht beim Antippen dabei, etwa „noch viel da“. */
  zusatz?: string;
  farbe?: string;
  /** Steht auf der Karte, auch bevor man dort war. */
  immer?: true;
}

const land = (id: string, name: string, x: number, z: number): KartenEintrag => ({ id: `land-${id}`, name, x, z, von: 0.7, bis: Infinity, rang: 1, art: 'land' });
const punkt = (id: string, name: string, x: number, z: number, zeichen: MapIconId, farbe: string, rest: Partial<KartenEintrag> = {}): KartenEintrag => ({
  id,
  name,
  x,
  z,
  von: 0,
  bis: 3,
  rang: 3,
  art: 'ort',
  zeichen,
  farbe,
  ...rest,
});

/** Ein Ort aus den lokalen Koordinaten eines Landes (`lage.ts`), in der Welt. */
const imLand = (lage: Lage, id: string, name: string, o: { x: number; z: number }, zeichen: MapIconId, farbe: string): KartenEintrag => punkt(id, name, ...toWelt(lage, o.x, o.z), zeichen, farbe, { bis: 4 });

/** Namen der Länder aus den Weltdaten: jede Landschaft in der Mitte ihres Gebiets, dazu Stadt und Albtrauf. */
export function laenderNamen(): KartenEintrag[] {
  return [
    land('stadt', 'Mutschelbach', 0, -STADT_R * 1.6),
    ...LANDSCHAFTEN.map((l) => land(l.id, l.name, (l.gebiet.x0 + l.gebiet.x1) / 2, (l.gebiet.z0 + l.gebiet.z1) / 2)),
    // In der neuen Landschaft reicht die Alb vom Trauf bis zur Donau.
    NEUE_LANDSCHAFT ? land('alb', 'Schwäbische Alb', 330, 1130) : land('albtrauf', 'Albtrauf', ACHALM.x, traufZ(ACHALM.x) + 40),
  ];
}

/** Die vier Abbauberge, jeder in der Mitte seines Umrisses; man sieht sie schon von weitem, deshalb sind sie nie unbekannt. */
const abbauberge = (): KartenEintrag[] => SHARED_MINES.map(({ id, name, outline }) => {
  const mitte = (werte: number[]) => (Math.min(...werte) + Math.max(...werte)) / 2;
  return punkt(id, name, mitte(outline.map(([x]) => x)), mitte(outline.map(([, z]) => z)), 'berg', BERGFARBEN[id]!, { bis: 13, rang: 2, immer: true });
});

/** Berge, Wald und Bäche um Tübingen. */
const ammerNamen = (): KartenEintrag[] => [
  land('ammerbuch', 'Ammerbuch', -1720, -1850),
  punkt('dorf-pfaeffingen', AMMER_ORTE.pfaeffingen.name, AMMER_ORTE.pfaeffingen.x, AMMER_ORTE.pfaeffingen.z, 'haus', '#3f9a72', { bis: 13, rang: 2 }),
  punkt('dorf-entringen', AMMER_ORTE.entringen.name, AMMER_ORTE.entringen.x, AMMER_ORTE.entringen.z, 'haus', '#8fae3f', { bis: 13, rang: 2 }),
  punkt('hohenentringen', 'Hohenentringen', AMMER_ORTE.hohenentringen.x, AMMER_ORTE.hohenentringen.z, 'berg', '#a0522d', { bis: 3, rang: 3 }),
  punkt('roseck', ROSECK.name, ROSECK.x, ROSECK.z, 'berg', '#b0503a', { bis: 6, rang: 3 }),
  ...Object.entries(AMMER_DOERFER).map(([id, o]) => punkt(`dorf-${id}`, o.name, o.x, o.z, 'haus', '#8fae3f', { bis: 13, rang: 2 })),
  punkt('kraeheneck', 'Kräheneck', -1864, (KIRCHBERG.wand + KIRCHBERG.nord) / 2, 'berg', '#c99433', { bis: 3, rang: 3 }),
  punkt('mueneck', 'Müneck', MUENECK.x, MUENECK.z, 'berg', '#8a8274', { bis: 3, rang: 3 }),
  punkt('mostkrug', 'Zum Goldenen Mostkrug', -1619, -1737, 'haus', '#a0522d', { bis: 0.8, rang: 4 }),
  punkt('kochhart', 'Kochhart', ...KOCHHART[1]!, 'tropfen', '#2b7bbd', { bis: 4, rang: 4 }),
];

const tuebingerNamen = (): KartenEintrag[] => [
  punkt('altstadt', 'Altstadt', -1095, -895, 'ort', '#b5533c', { bis: 6, rang: 2 }),
  punkt('schlossberg', 'Schlossberg', -1128, -1004, 'berg', '#b5533c', { bis: 6, rang: 2 }),
  punkt('spitzberg', 'Spitzberg', -1365, -1235, 'berg', '#7a6a58', { bis: 6, rang: 3 }),
  punkt('wurmlinger-berg', 'Wurmlinger Berg', -1575, -1392, 'berg', '#7a6a58', { bis: 6, rang: 3 }),
  punkt('oesterberg', 'Österberg', -915, -785, 'berg', '#7a6a58', { bis: 6, rang: 3 }),
  punkt('schoenbuch', 'Schönbuch', -1070, -1420, 'baum', '#3f7d3a', { bis: 13, rang: 2 }),
  punkt('ammer', 'Ammer', ...AMMER[3]!, 'tropfen', '#2b7bbd', { bis: 6, rang: 3 }),
  punkt('goldersbach', 'Goldersbach', ...GOLDERSBACH[2]!, 'tropfen', '#2b7bbd', { bis: 4, rang: 4 }),
  punkt('steinlach', 'Steinlach', ...STEINLACH[Math.floor(STEINLACH.length / 2)]!, 'tropfen', '#2b7bbd', { bis: 6, rang: 3 }),
];

/*
 * Gasthof, Mühle, Markt und die übrigen Orte suchen ihren Platz im Gelände ab. Die Ansicht fragt die Einträge bei jedem
 * Neuzeichnen (mehrmals je Sekunde), auf kleinen Geräten kostete das den größten Teil jedes Bildes. Eine Welt ändert sich
 * nicht, eine geänderte Stadt ist ein neues Objekt.
 */
const eintraegeJeWelt = new WeakMap<Welt, readonly KartenEintrag[]>();

/** Alle Einträge der Welt, wie sie gerade steht. Die Liste gehört allen: nicht ändern. */
export function kartenEintraege(welt: Welt): readonly KartenEintrag[] {
  let eintraege = eintraegeJeWelt.get(welt);
  if (!eintraege) eintraegeJeWelt.set(welt, (eintraege = sammleEintraege(welt)));
  return eintraege;
}

function sammleEintraege(welt: Welt): KartenEintrag[] {
  const viertel: KartenEintrag[] = STADTTEILE.map((s) => ({ id: `viertel-${s.id}`, name: s.name, x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, von: 0.14, bis: 0.7, rang: 2, art: 'viertel' }));
  const orte = ORTE.map((o) =>
    o.art === 'tisch'
      ? punkt(o.id, o.name, o.x, o.z, 'tisch', '#c98644', { bis: 0.45, rang: 6 })
      : o.art === 'portal'
        ? punkt(o.id, o.name, o.x, o.z, 'portal', '#8a2c9e', { bis: 0.6, rang: 4 })
        : punkt(o.id, o.name, o.x, o.z, 'ort', '#3a6ea5', { bis: 0.6, rang: 4 }),
  );
  const horste = greifHorste(welt).map((h) => punkt(`greif-${h.id}`, `Greifenhorst ${greifStation(h.id)!.name}`, h.x, h.z, 'tier', '#d2562f', { bis: 13, rang: 2 }));
  const stempel = stempelStellen(welt).map((s) => punkt(`stempel-${s.id}`, `Stempel ${s.name}`, s.x, s.z, 'flagge', '#2f6c3d', { bis: 0.8, rang: 5 }));
  const tore = baueNebenTore(welt).tore.map((t) => punkt(`tor-${t.welt}`, t.welt === 'hoehlen' ? 'Albhöhlen' : 'Schrumpftor', t.x, t.z, 'hoehle', '#5d5348', { bis: 6, rang: 2 }));
  const haus = gasthof(welt);
  const muehlhaus = muehle(welt);
  const stand = markt(welt)?.stationen.gans;
  const kuesterin = glockenOrt(welt)?.stationen.eule;
  const igel = froschOrt(welt)?.stationen.igel;
  return [
    ...laenderNamen(),
    ...viertel,
    ...orte,
    ...horste,
    ...ORTSCHAFTEN.map((o) => punkt(`dorf-${o.id}`, o.name, o.x, o.z, 'haus', o.farbe, { bis: 13, rang: o.dorf ? 2 : 1 })),
    punkt('zehntscheuer', 'Zehntscheuer', ortschaft('betzingen').x, ortschaft('betzingen').z - 36, 'haus', '#a0522d', { bis: 0.8, rang: 4 }),
    punkt('schule', 'Schule', -536, -6, 'haus', '#c58a6a', { bis: 6, rang: 2 }),
    punkt('trachtenmuseum', 'Trachtenmuseum', ortschaft('pfullingen').x, ortschaft('pfullingen').z - 37, 'haus', '#a0522d', { bis: 0.8, rang: 4 }),
    punkt('keltern', 'Kelternplatz', ortschaft('metzingen').x, ortschaft('metzingen').z, 'haus', '#a0522d', { bis: 0.8, rang: 4 }),
    ...stempel,
    ...tore,
    ...(haus ? [punkt('gasthof', GASTHOF_NAME, haus.x, haus.z, 'haus', '#a0522d', { bis: 1.2, rang: 3 })] : []),
    ...(muehlhaus ? [punkt('muehle', 'Wassermühle', muehlhaus.x, muehlhaus.z, 'haus', '#a0522d', { bis: 4, rang: 3 })] : []),
    ...(stand ? [punkt('markttag', 'Marktstand der Bäckerin Gans', stand.x, stand.z, 'haus', '#c0392b', { bis: 0.6, rang: 4 })] : []),
    ...(kuesterin ? [punkt('glocke', 'Küsterin Eule', kuesterin.x, kuesterin.z, 'haus', '#8d6bb5', { bis: 0.6, rang: 4 })] : []),
    ...(igel ? [punkt('auen', 'Herr Igel bei den Fröschen', igel.x, igel.z, 'haus', '#4b7f8c', { bis: 0.6, rang: 4 })] : []),
    punkt('feldflur', 'Feldflur', FELDFLUR.x, FELDFLUR.z + (FELDFLUR.reihen * FELDFLUR.tiefe) / 2, 'baum', '#8a6b2f', { bis: 3, rang: 3 }),
    punkt('stausee', 'Stausee Glems', SEE.x, SEE.z, 'tropfen', '#2b7bbd', { bis: 6, rang: 3 }),
    ...(NEUE_LANDSCHAFT ? [punkt('unterbecken', 'Unterbecken Glems', UNTERBECKEN.x, UNTERBECKEN.z, 'tropfen', '#2b7bbd', { bis: 3, rang: 4 })] : []),
    ...(STADT_NEU ? [] : [punkt('turmplatz', 'Turmplatz', TURM_ORT.x, TURM_ORT.z, 'flagge', '#8a4b9e', { bis: 3, rang: 3 })]),
    punkt('minigolf', 'Minigolf-Park', EINGANG.x, EINGANG.z, 'flagge', '#2f8a4c', { bis: 2, rang: 3 }),
    punkt('ruebenacker', 'Rübenacker', TISCH.x, TISCH.z, 'flagge', '#9a4f86', { bis: 2, rang: 3 }),
    ...(NEUE_LANDSCHAFT ? [punkt('stocherkahn', 'Stocherkahn', STEG.x1, STEG.z, 'tropfen', '#2b7bbd', { bis: 3, rang: 3 })] : []),
    punkt('boot', 'Bootsanleger', BOOT_PLATZ[0], BOOT_PLATZ[1], 'tropfen', '#2b7bbd', { bis: 1.2 }),
    ...FAEHRSTELLEN.map((f) => punkt(f.id, 'Fähre', f.x, f.z, 'tropfen', '#2b7bbd', { bis: 1.2 })),
    punkt('burg', 'Burg Achalm', ACHALM.x, ACHALM.z + 12, 'dungeon', '#7a6a58', { bis: 3 }),
    ...BERGE.map((b) => punkt(b.id, b.id === 'rossberg' ? 'Roßberg' : 'Georgenberg', b.x, b.z, 'berg', '#7a6a58', { bis: 13, rang: 2 })),
    ...(NEUE_LANDSCHAFT ? abbauberge() : []),
    punkt('schoenbergturm', 'Schönbergturm', SCHOENBERG.x, SCHOENBERG.z, 'berg', '#5f9a80', { bis: 6, rang: 3 }),
    punkt('echaz', 'Echaz', ...ECHAZ[2]!, 'tropfen', '#2b7bbd', { bis: 6, rang: 4 }),
    punkt('neckar', 'Neckar', ...NECKAR.find(([x]) => x === 170)!, 'tropfen', '#2b7bbd', { bis: 13, rang: 2 }),
    ...(NEUE_LANDSCHAFT ? [punkt('donau', 'Donau', ...DONAU.find(([x]) => x === 280)!, 'tropfen', '#2b7bbd', { bis: 13, rang: 2 }), punkt('erms', 'Erms', ...ERMS[5]!, 'tropfen', '#2b7bbd', { bis: 6, rang: 3 }), punkt('wiesaz', 'Wiesaz', ...WIESAZ[4]!, 'tropfen', '#2b7bbd', { bis: 6, rang: 4 })] : []),
    ...(NEUE_LANDSCHAFT ? [...tuebingerNamen(), ...ammerNamen()] : []),
    imLand(LAGEN.savanne, 'wasserloch', 'Wasserloch', WASSERLOCH, 'tropfen', '#2b7bbd'),
    imLand(LAGEN.savanne, 'affenfelsen', 'Affenfelsen', AFFENFELSEN, 'berg', '#7a6a58'),
    imLand(LAGEN.bambus, 'teehaus', 'Teehaus', TEEHAUS, 'haus', '#a0522d'),
    imLand(LAGEN.bambus, 'aussicht', 'Aussicht', AUSSICHT, 'berg', '#7a6a58'),
    imLand(LAGEN.regen, 'forscherlager', 'Forscherlager', LAGER_REGEN, 'haus', '#a0522d'),
    imLand(LAGEN.regen, 'tigerlichtung', 'Tigerlichtung', TIGERLICHTUNG, 'tier', '#c2741a'),
    imLand(LAGEN.wueste, 'karawanserei', 'Karawanserei', KARAWANSEREI, 'haus', '#a0522d'),
    imLand(LAGEN.wueste, 'oase', 'Oase', OASEN[0], 'tropfen', '#2b7bbd'),
    imLand(LAGEN.wueste, 'tafelfels', 'Tafelfels', TAFELFELS, 'berg', '#a8542f'),
  ];
}

export interface Platziert extends KartenEintrag {
  /** Lage auf der Fläche in Punkten. */
  px: number;
  py: number;
  /** Steht der Name dabei (sonst nur das Zeichen)? */
  schrift: boolean;
}

interface Kasten {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const frei = (belegt: readonly Kasten[], k: Kasten): boolean => belegt.every((b) => k.x1 < b.x0 || k.x0 > b.x1 || k.y1 < b.y0 || k.y0 > b.y1);

export const schriftGroesse = (art: KartenEintrag['art']): number => (art === 'land' ? 17 : art === 'viertel' ? 14 : 12);

/** Was auf einer Fläche `breite` × `hoehe` um `(cx, cz)` bei `mpp` Metern je Punkt steht. */
export function sichtbareEintraege(alle: readonly KartenEintrag[], cx: number, cz: number, mpp: number, breite: number, hoehe: number): Platziert[] {
  const belegt: Kasten[] = [];
  const out: Platziert[] = [];
  for (const e of [...alle].sort((a, b) => a.rang - b.rang)) {
    if (mpp < e.von || mpp > e.bis) continue;
    const px = breite / 2 + (e.x - cx) / mpp;
    const py = hoehe / 2 + (e.z - cz) / mpp;
    if (px < 0 || py < 0 || px > breite || py > hoehe) continue;
    if (e.zeichen) {
      const k = { x0: px - 10, y0: py - 10, x1: px + 10, y1: py + 10 };
      if (!frei(belegt, k)) continue;
      belegt.push(k);
    }
    const g = schriftGroesse(e.art);
    const halb = (e.name.length * g * 0.28) + 2;
    const oben = e.zeichen ? py + 11 : py - g / 2;
    const k = { x0: px - halb, y0: oben, x1: px + halb, y1: oben + g + 2 };
    const schrift = frei(belegt, k);
    if (schrift) belegt.push(k);
    else if (!e.zeichen) continue;
    out.push({ ...e, px, py, schrift });
  }
  return out;
}

const pfade = new Map<MapIconId, Path2D>();

export function maleEintraege(ctx: CanvasRenderingContext2D, eintraege: readonly Platziert[], stil: KartenStil): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  // Erst alle Zeichen, dann alle Namen.
  for (const e of eintraege) {
    if (!e.zeichen) continue;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = e.farbe ?? '#1f2a33';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.px, e.py, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    let p = pfade.get(e.zeichen);
    if (!p) pfade.set(e.zeichen, (p = new Path2D(MAP_ICON_PATHS[e.zeichen])));
    ctx.save();
    ctx.translate(e.px - 6.5, e.py - 6.5);
    ctx.scale(13 / 24, 13 / 24);
    ctx.fillStyle = e.farbe ?? '#1f2a33';
    ctx.fill(p);
    ctx.restore();
  }
  for (const e of eintraege) {
    if (!e.schrift) continue;
    const g = schriftGroesse(e.art);
    ctx.font = e.art === 'ort' ? `600 ${g}px system-ui, sans-serif` : `700 ${g}px Georgia, serif`;
    const y = e.zeichen ? e.py + 11 : e.py - g / 2;
    ctx.strokeStyle = stil.schriftRand;
    ctx.lineWidth = 3.5;
    ctx.strokeText(e.name, e.px, y);
    ctx.fillStyle = stil.schrift;
    ctx.fillText(e.name, e.px, y);
  }
  ctx.restore();
}
