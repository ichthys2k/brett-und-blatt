/*
 * Die Stadt neu (#2577): neuer Mauerring mit Torhäusern, sieben Viertel hinter Trennzeilen
 * und der Kirchberg statt der Marienkirche (`plan.ts`, `bauten.ts`, `boden.ts`). Die Stadt wird weitläufiger
 * (`raum.ts`: Füllhäuser weg, Brettgasse breiter, Glockenlauf vor der Mauer). Das Wirtshausviertel an der Brettgasse ist geschlossen: Mauern füllen die Lücken
 * zwischen den Häusern, an beiden Enden der Gasse steht ein Torhaus mit geknicktem Durchgang (äußeres Tor im Süden,
 * inneres im Norden), sodass man nicht geradeaus hindurchsieht. Ohne Schalter bleibt die Welt, wie sie ist. Rein,
 * ohne three und DOM.
 */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { Bau, satteldach } from '../bau';
import { auftragsFlaeche } from '../auftraege';
import { AUFTRAEGE, FEST_AUFTRAEGE, PFERD_AUFTRAEGE } from '../auftragsDaten';
import { GLOCKE_PLAETZE } from '../glocke';
import { GOLFPARK } from '../golf/sperre';
import { MARKT_PLAETZE } from '../markt';
import { BRETTGASSE_FLAECHE, LABOR_FLAECHE, ORTE, PORTALPLATZ_FLAECHE } from '../orte';
import { schauplaetze } from '../schauplaetze';
import { STADT_PLAETZE } from './spielPlaetze';
import { CELL, type Blocker, type WeltTeil } from '../spec';
import { TUEFTEL_PLAETZE } from '../tueftelOrte';
import { TURMPLATZ } from '../turm/sperre';
import { TOR_ZELLEN } from '../stadt';
import { torUeberhang } from '../tor/bauen';
import { mitBlockern, mitRelief, type Welt } from '../welt';
import { LAUF_PLATZ, stadtFlaeche } from './an';
import { befestige } from './befestigen';
import { stadtBauten, zeilenBau, type Frei, type Kuerzungen } from './bauten';
import { neuerBoden } from './boden';
import { hindernisEntfaellt, teilEntfaellt } from './entruempeln';
import { mitDecken, type Decke } from './decken';
import { gesperrt } from './frei';
import { gruenBau } from './gruen';
import { NEUE_HAEUSER, type ZeilenHaus } from './haeuser';
import { inMauer, NEUE_TORE } from './plan';
import { mitTorPfosten, ohneTorPfosten } from './pfosten';
import { GASSE_NORD, GASSE_SUED } from './gasse';
import { raeume, vorDerMauer } from './raum';
import { hoheNachbarn, ohneSeitenplatten, spreuerhofBau, spreuerhofSchilder } from './spreuerhof';
import { stadtNeuAn } from './an';

export { stadtNeuAn };
export { NEUE_HAEUSER };
export { LAUF_PLATZ };

const CASTLE = 'castle-kit';
const TOWN = 'fantasy-town-kit';
/** Höhe der neuen Mauern in Metern: über dem Auge der gewöhnlichen Kamera (`SIEB_AUGE_MAX`). */
export const MAUER_HOCH = 6.2;
/** Dicke der Mauern. */
const DICKE = 0.6;
/** Unterkante des Torsturzes: Reiter samt Kamera passen darunter durch. */
const STURZ = 3.8;

/** Hausfronten der breiteren Brettgasse (Mitte der Füllmauern zwischen den Häusern). */
const NORD = GASSE_NORD;
const SUED = GASSE_SUED;

/** Lücken zwischen den Häusern, als Spannen in x (mit etwas Überstand in die Häuser). Bei x = -44 liegt die Spreuerhofstraße. */
const LUECKEN_NORD: readonly (readonly [number, number])[] = [[-53.8, -51.2], [-36.8, -35.2], [-28.8, -27.2], [-20.8, -19.2]];
const LUECKEN_SUED: readonly (readonly [number, number])[] = [[-53.8, -51.2], [-44.8, -43.2], [-36.8, -35.2], [-28.8, -27.2], [-20.8, -19.2], [-12.8, -11.2], [-4.8, -4.0]];

/** Ein Tor quer zur Gasse: Mauer von `z0` bis `z1` bei `x`, mit einer Öffnung von `von` bis `bis`. */
export interface Tor {
  x: number;
  z0: number;
  z1: number;
  von: number;
  bis: number;
}

/** Je Ende ein äußeres Tor (Öffnung im Süden) und dahinter eine Querwand (Öffnung im Norden). */
export const TORE_NEU: readonly Tor[] = [
  // Osten, zur Hauptstraße; die innere Wand steht westlich der Wirtshaustür.
  { x: -4.2, z0: -30.3, z1: -19.9, von: -24.2, bis: -20.4 },
  { x: -9.4, z0: -30.2, z1: -20, von: -29.4, bis: -24.8 },
  // Westen, zum Gang an der Stadtmauer.
  { x: -53.8, z0: -39.5, z1: -19.8, von: -24.2, bis: -20.4 },
  { x: -50.2, z0: -39, z1: -20, von: -35.6, bis: -31 },
];

function mauer(b: Bau, x0: number, z0: number, x1: number, z1: number, y0 = 0, solid = true): void {
  b.put(CASTLE, 'wall', [(x0 + x1) / 2, y0, (z0 + z1) / 2], 0, [x1 - x0, (MAUER_HOCH - y0) / 1.31, z1 - z0], solid);
}

/** Alle neuen Teile und Hindernisse. Der Boden der Stadt ist eben (y = 0). */
export function viertelBau(): Bau {
  const b = new Bau();
  b.stoff = 'kalk';
  b.from = 'viertel-wirtshaus-mauer';
  for (const [x0, x1] of LUECKEN_NORD) mauer(b, x0, NORD - DICKE / 2, x1, NORD + DICKE / 2);
  // Vom letzten Haus der Nordzeile hinüber zur Westwand des Gasthauses, das nicht mitgerückt ist.
  mauer(b, -12.8, NORD - DICKE / 2, -12.2, -36.6);
  for (const [x0, x1] of LUECKEN_SUED) mauer(b, x0, SUED - DICKE / 2, x1, SUED + DICKE / 2);
  for (const t of TORE_NEU) {
    b.from = 'viertel-wirtshaus-tor';
    const [a, c] = [t.x - DICKE / 2, t.x + DICKE / 2];
    if (t.von > t.z0) mauer(b, a, t.z0, c, t.von);
    if (t.bis < t.z1) mauer(b, a, t.bis, c, t.z1);
    // Sturz über der Öffnung: nur gezeichnet, kein Hindernis am Boden.
    mauer(b, a, t.von, c, t.bis, STURZ, false);
    // Zwei vorspringende Torpfosten mit Helm und ein hölzerner Bogen unter dem Sturz, damit man das Tor als Tor erkennt.
    const breite = t.bis - t.von;
    const mz = (t.von + t.bis) / 2;
    if (breite < 5) {
      for (const z of [t.von - 0.3, t.bis + 0.3]) {
        b.put(CASTLE, 'wall', [t.x, 0, z], 0, [DICKE + 0.5, (MAUER_HOCH + 0.6) / 1.31, 0.6]);
        b.put(CASTLE, 'tower-square-top-roof-high', [t.x, MAUER_HOCH + 0.6, z], 0, DICKE + 0.6);
      }
    }
    delete b.stoff;
    if (breite < 5) {
      b.put(TOWN, 'wall-wood-arch-top', [c - 1.08, 0, mz], 0, [2.4, STURZ, breite]);
      b.put(TOWN, 'wall-wood-arch-top', [a + 1.08, 0, mz], 180, [2.4, STURZ, breite]);
    }
    satteldach(b, TOWN, 'roof-high', a - 0.1, t.z0, c + 0.1, t.z1, MAUER_HOCH, 0.9);
    b.stoff = 'kalk';
  }
  delete b.stoff;
  // Das Pflaster der Gasse reicht bis an die Südzeile, damit die Durchgänge nicht über Gras führen.
  b.from = 'viertel-wirtshaus-pflaster';
  for (const [x0, x1] of [[-9.4, -3.6], [-54, -50.2]] as const) b.put(TOWN, 'road', [(x0 + x1) / 2, 0.035, -21.6], 0, [x1 - x0, 1, 3]);
  // Die breitere Gasse ist von Front zu Front gepflastert.
  for (let x = -46; x <= -8; x += 7.6) {
    b.put(TOWN, 'road', [x, 0.03, -35.8], 0, [7.8, 1, 6.8]);
    b.put(TOWN, 'road', [x, 0.03, -21.5], 0, [7.8, 1, 2.8]);
  }
  // Auf der gewonnenen Fläche: Bäume und Bänke entlang der Nordzeile.
  for (const x of [-36, -28.2, -16.8]) b.put(TOWN, 'tree', [x, 0, -36.6], 0, 2.6, true);
  for (const x of [-39.8, -22.4]) b.put(TOWN, 'stall-bench', [x, 0, -37.6], 0, 2);
  b.from = 'viertel-wirtshaus-schmuck';
  // Fahnen am äußeren Tor zur Hauptstraße.
  for (const z of [-25.6, -28.8]) b.put(TOWN, 'banner-green', [-3.6, 2.6, z], 0, 2.4);
  return b;
}

/** Was in der neuen Stadt nicht mehr steht: alte Mauer, alte Tore, Marienkirche. */
const ALT = /^(stadtmauer|tuebinger-tor|nordtor|gartentor|marienkirche)$/;
/** Zierde, die einer Trennzeile weicht. Alles andere bleibt, und die Zeile wird dort gekürzt. */
const WEICHT = /^((haus|fuell-haus)-.*|schmuck|fahnenmasten|wald|baum|strassen|stadtneu-wege)$/;

const flaeche = (name: string, x: number, z: number, r: number): Frei => ({ name, x0: x - r, z0: z - r, x1: x + r, z1: z + r });

/** Alles, was die Trennzeilen aussparen: Gebautes der Welt und die Plätze, an denen etwas geschieht. */
export function freizuhalten(teile: readonly WeltTeil[], blocker: readonly Blocker[]): Frei[] {
  const out: Frei[] = [];
  for (const t of teile) {
    if (WEICHT.test(t.from) || !inMauer(t.pos[0], t.pos[2])) continue;
    const { min, max } = placementBox(t);
    // Pflaster und Flaches darf unter den Häusern liegen.
    if (max[1] < 0.45 || (t.rotY ?? 0) % 90 !== 0) continue;
    out.push({ name: t.from, x0: min[0], z0: min[2], x1: max[0], z1: max[2] });
  }
  for (const q of blocker) if (!WEICHT.test(q.from) && inMauer(...mitte(q))) out.push({ name: q.from, x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 });
  out.push({ name: 'Minigolf-Park', ...GOLFPARK }, { name: 'Turmplatz', ...TURMPLATZ });
  // Die Plätze der bestehenden Viertel bleiben als Ganzes frei: Häuser mitten darauf sähen falsch aus.
  out.push({ name: 'Brettgasse', ...BRETTGASSE_FLAECHE }, { name: 'Portalplatz', ...PORTALPLATZ_FLAECHE }, { name: 'Forschungslabor', ...LABOR_FLAECHE });
  for (const o of ORTE) out.push(flaeche(o.id, o.x, o.z, 2.5), flaeche(o.id, o.ankunft[0], o.ankunft[1], 1.2));
  for (const d of [...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE]) {
    const f = auftragsFlaeche(d);
    if (inMauer(d.geber.platz[0], d.geber.platz[1])) out.push({ name: `auftrag-${d.id}`, ...f });
  }
  for (const [id, [x, z]] of Object.entries(TUEFTEL_PLAETZE)) out.push(flaeche(`raetsel-${id}`, x, z, 2.5));
  for (const p of Object.values(GLOCKE_PLAETZE)) out.push(flaeche('geschichte-glocke', ...p[0]!, 1.2));
  for (const p of Object.values(MARKT_PLAETZE)) out.push(flaeche('geschichte-markt', ...p[0]!, 1.2));
  // Die alten Plätze der Stadt bleiben frei (die Häuserzeilen sind darum herum gerechnet), dazu die neuen Spieltische.
  for (const p of [...schauplaetze(false), ...STADT_PLAETZE]) if (inMauer(p.x, p.z)) out.push(flaeche(`schauplatz-${p.id}`, p.x, p.z, p.halb));
  return out;
}

const mitte = (b: Blocker): [number, number] => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];

export interface NeueStadt {
  welt: Welt;
  /** Länge in Metern, um die die Zeilen je Hindernis gekürzt wurden. */
  kuerzungen: Kuerzungen;
}

export function neueStadt(welt: Welt): NeueStadt {
  const w0 = raeume(ohneTorPfosten(welt));
  const alt = (t: { from: string }, x: number, z: number) => ALT.test(t.from) || ((t.from === 'wald' || t.from === 'baum') && stadtFlaeche(x, z));
  const w1 = vorDerMauer(mitBlockern({ ...w0, teile: w0.teile.filter((t) => !alt(t, t.pos[0], t.pos[2])) }, w0.blocker.filter((q) => !alt(q, ...mitte(q)))));
  const gasse = viertelBau();
  const stadt = stadtBauten();
  const hof = spreuerhofBau();
  const teile = [...w1.teile.filter(ohneSeitenplatten), ...gasse.teile, ...stadt.teile, ...hof.teile];
  const blocker = [...w1.blocker.map(hoheNachbarn), ...gasse.blocker, ...stadt.blocker];
  const { bau, kuerzungen } = zeilenBau(freizuhalten(teile, blocker));
  const haeuser = NEUE_HAEUSER;
  // Zierde, die jetzt in einem Haus stünde, verschwindet.
  const hausBlocker: Blocker[] = haeuser.map((h) => ({ x0: h.cx - h.w / 2, z0: h.cz - h.d / 2, x1: h.cx + h.w / 2, z1: h.cz + h.d / 2, y0: 0, y1: 6, from: h.from }));
  const haeuserFlaechen = [...bau.blocker, ...hausBlocker];
  const imHaus = (x0: number, z0: number, x1: number, z1: number) => haeuserFlaechen.some((h) => x0 < h.x1 && x1 > h.x0 && z0 < h.z1 && z1 > h.z0);
  const weicht = (t: WeltTeil): boolean => {
    if (!WEICHT.test(t.from) || t.from === 'stadtneu-wege' || t.from === 'strassen') return false;
    const { min, max } = placementBox(t);
    return imHaus(min[0], min[2], max[0], max[2]);
  };
  const boden = neuerBoden(w1.relief);
  const bleibt = teile
    .filter((t) => !weicht(t) && !teilEntfaellt(t))
    // Bäume im Auslauf vor der Mauer stehen auf dem neuen Boden (verglichen mit dem Boden, auf den sie gesetzt wurden).
    .map((t): WeltTeil => (t.from === 'wald' ? { ...t, pos: [t.pos[0], t.pos[1] + boden.y(t.pos[0], t.pos[2]) - welt.relief.y(t.pos[0], t.pos[2]), t.pos[2]] } : t));
  const fest = [...blocker.filter((q) => !(WEICHT.test(q.from) && imHaus(q.x0, q.z0, q.x1, q.z1))), ...haeuserFlaechen].filter((q) => !hindernisEntfaellt(q));
  const wegweiser = [...(w1.wegweiser ?? []), ...spreuerhofSchilder()];
  const tische = aufNeuemBoden(bleibt, fest, boden.y);
  const fertig = mitRelief(mitBlockern({ ...w1, teile: [...tische.teile, ...bau.teile], zeilenHaeuser: haeuser, wegweiser }, tische.blocker), boden);
  const gruen = begruenen(mitTorPfosten(fertig), haeuser);
  return { welt: mitDecken({ ...gruen, teile: befestige(gruen.teile) }, torDecken()), kuerzungen };
}

/**
 * Die Spieltische der neuen Stadt (`spielorte/stadt.ts`) werden vor dem Umbau auf die Höhe des alten Bodens gesetzt und
 * stünden sonst eine Handbreit in der Luft: Jedes Bauwerk rückt mit seinem tiefsten Teil auf den neuen Boden.
 */
function aufNeuemBoden(teile: readonly WeltTeil[], blocker: readonly Blocker[], boden: (x: number, z: number) => number): { teile: WeltTeil[]; blocker: Blocker[] } {
  const tisch = (from: string) => from.startsWith('spielort-stadt-');
  const werke = new Map<string, WeltTeil[]>();
  for (const t of teile) {
    if (!tisch(t.from)) continue;
    const da = werke.get(t.from);
    if (da) da.push(t);
    else werke.set(t.from, [t]);
  }
  const hub = new Map<string, number>();
  for (const [from, liste] of werke) {
    const mittel = (i: 0 | 2) => liste.reduce((n, t) => n + t.pos[i], 0) / liste.length;
    hub.set(from, boden(mittel(0), mittel(2)) - Math.min(...liste.map((t) => t.pos[1])));
  }
  return {
    teile: teile.map((t): WeltTeil => (hub.has(t.from) ? { ...t, pos: [t.pos[0], t.pos[1] + hub.get(t.from)!, t.pos[2]] } : t)),
    blocker: blocker.map((q) => {
      const dy = hub.get(q.from);
      return dy === undefined ? q : { ...q, ...(q.y0 === undefined ? {} : { y0: q.y0 + dy }), ...(q.y1 === undefined ? {} : { y1: q.y1 + dy }) };
    }),
  };
}

/** Über den Öffnungen der Torhäuser: Sturz und Dach, erst am Mauerring, dann an der Brettgasse. */
export function torDecken(): Decke[] {
  const halb = (TOR_ZELLEN * CELL) / 2;
  const tief = (CELL * 1.9 * 0.8) / 2;
  const ring = NEUE_TORE.filter((t) => t.id !== 'tuebinger-tor').map((t): Decke => {
    const [rx, rz] = t.seite === 'n' || t.seite === 's' ? [halb, tief] : [tief, halb];
    return { x0: t.x - rx, z0: t.z - rz, x1: t.x + rx, z1: t.z + rz, von: STURZ, bis: 8 };
  });
  const sued = NEUE_TORE.find((t) => t.id === 'tuebinger-tor')!;
  return [...ring, ...torUeberhang(sued.x, sued.z), ...TORE_NEU.map((t): Decke => ({ x0: t.x - DICKE / 2, z0: t.von, x1: t.x + DICKE / 2, z1: t.bis, von: STURZ, bis: MAUER_HOCH + 1 }))];
}

/** Füllt die leeren Viertel (`gruen.ts`); was steht, ein Weg ist oder freizuhalten ist, bleibt frei. */
function begruenen(welt: Welt, haeuser: readonly ZeilenHaus[]): Welt {
  const maass = (t: WeltTeil) => {
    const { min, max } = placementBox(t);
    // Auch flaches Pflaster bleibt frei.
    return { x0: min[0], z0: min[2], x1: max[0], z1: max[2], hoch: t.model.startsWith('road') ? 1 : max[1] - min[1] };
  };
  const belegt = [...gesperrt(welt.teile, welt.blocker, haeuser, welt.wegweiser ?? [], maass), ...freizuhalten(welt.teile, welt.blocker)];
  const gruen = gruenBau(belegt, (x, z) => welt.relief.y(x, z));
  return mitBlockern({ ...welt, teile: [...welt.teile, ...gruen.teile] }, [...welt.blocker, ...gruen.blocker]);
}

export function mitNeuerStadt(welt: Welt, an: boolean): Welt {
  return an ? neueStadt(welt).welt : welt;
}
