/*
 * Bildtafeln für die Lernart „Bild-Hotspot“ (#2012; Konzept `docs/spiele/lernen-hotspot.md`): selbst gezeichnete Bilder mit nummerierten Zonen,
 * z. B. eine Pflanzenzelle mit sechs Teilen. Eine Tafel ist eine Figur im Katalog von `figures.ts` (`figur:pflanzenzelle(3)`) und folgt deren
 * Regeln: Das Bild entsteht nur aus Zahlen, nutzt `currentColor` und ein festes Orange, und der Grundkörper (`body`) enthält **keine Schrift**,
 * weil Beschriftungen die Lösung verraten würden. Nur die Nummernplaketten der Ansicht `(0)` tragen Ziffern.
 *
 * Aufrufe: `pflanzenzelle()` nur das Bild, `pflanzenzelle(0)` alle Zonen mit Nummernplakette, `pflanzenzelle(3)` Zone 3 mit dicker gestrichelter
 * Linie und Pfeil. Die Lage der Zonen steht in `occlusion` im Anki-Format der Bildverdeckung (`image-occlusion`, Anteile der Bildgröße); die
 * Inhaltsdatei trägt dasselbe Feld (ein Test prüft die Übereinstimmung), damit Anki selbst die Karten zeigen kann.
 */
import { parseOcclusion, type OcclusionShape } from '../anki/occlusion';
import { zoneAnchor, zoneCenter } from '../anki/zones';
import { mapBoard, mapZoneCount } from '../geo/maps';
import { PSE_BOARDS } from '../chem/pse';
import { MathError } from './rational';
import { BIO_ZONE_BOARDS } from './zoneBoardsBio';
import { CHEMISTRY_ZONE_BOARDS } from './zoneBoardsChemie';
import { GEOGRAPHY_ZONE_BOARDS } from './zoneBoardsErdkunde';
import { HISTORY_ZONE_BOARDS } from './zoneBoardsGeschichte';
import { MUSIC_ZONE_BOARDS } from './zoneBoardsMusik';

export interface ZoneBoard {
  /** Anzeigename (verrät keine Beschriftung einer Zone). */
  label: string;
  /** Zeichenfläche in Einheiten (das SVG ist doppelt so groß, siehe `figureSvg`). */
  w: number;
  h: number;
  /** Zeichnung ohne Schrift, `currentColor` und Orange. */
  body: string;
  /** Die Zonen als Feld „Occlusion“ von Anki (Rechteck, Ellipse oder Vieleck, Anteile der Bildgröße). */
  occlusion: string;
  /** Ankerpunkt der Nummer je Zone (Anteile der Bildgröße), ohne Angabe gilt die Mitte der Form. */
  anchors?: Record<number, [number, number]>;
  /**
   * Zielpunkt der Führungslinie je Zone (Anteile der Bildgröße) für Tafeln, deren Plaketten neben dem Bild sitzen: In der Ansicht `(0)` und beim
   * Antippen führt eine Linie von der Plakette zu diesem Punkt, in der Ansicht `(n)` endet dort der Pfeil.
   */
  targets?: Record<number, [number, number]>;
  /** Viele kleine Felder dicht an dicht (Periodensystem, #2006): kleinere Plaketten, beim Antippen zählt das ganze Feld. */
  dense?: boolean;
  /** Eigene Fragetexte statt „Was ist markiert?“ und „Wo ist der Teil …?“. */
  ask?: { what: string; where: (label: string) => string };
}

const ACCENT = '#e8590c';
const INK = 'currentColor';

const fmt = (x: number): string => String(Math.round(x * 100) / 100);
const attr = (x: number): string => String(Math.round(x * 10000) / 10000).replace(/^(-?)0\./, '$1.');

type Spec = { kind: 'rect'; x: number; y: number; w: number; h: number } | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number };
const rectZone = (x: number, y: number, w: number, h: number): Spec => ({ kind: 'rect', x, y, w, h });
const ellipseZone = (cx: number, cy: number, rx: number, ry: number): Spec => ({ kind: 'ellipse', cx, cy, rx, ry });

/**
 * Baut Feld und Ankerpunkte aus Zonen in Zeicheneinheiten (die Reihenfolge ist die Nummer 1, 2, …). Ein Anker in Einheiten überschreibt die Mitte,
 * z. B. wenn eine dünne Zone (Zellwand) ihre Plakette außerhalb des Bildkörpers tragen soll.
 */
function zonesOf(w: number, h: number, zones: readonly { shape: Spec; anchor?: [number, number] }[]): Pick<ZoneBoard, 'occlusion' | 'anchors'> {
  const anchors: Record<number, [number, number]> = {};
  const parts = zones.map(({ shape, anchor }, i) => {
    const n = i + 1;
    if (anchor) anchors[n] = [Math.round(((anchor[0] + PAD) / w) * 10000) / 10000, Math.round(((anchor[1] + PAD) / h) * 10000) / 10000];
    if (shape.kind === 'rect') return `{{c${n}::image-occlusion:rect:left=${attr((shape.x + PAD) / w)}:top=${attr((shape.y + PAD) / h)}:width=${attr(shape.w / w)}:height=${attr(shape.h / h)}:oi=1}}`;
    return `{{c${n}::image-occlusion:ellipse:left=${attr((shape.cx - shape.rx + PAD) / w)}:top=${attr((shape.cy - shape.ry + PAD) / h)}:rx=${attr(shape.rx / w)}:ry=${attr(shape.ry / h)}:oi=1}}`;
  });
  return { occlusion: parts.join('<br>'), ...(Object.keys(anchors).length ? { anchors } : {}) };
}

/** Rand um die Zeichnung in Einheiten: Platz für Pfeile und Plaketten außerhalb des Bildkörpers (die Zonen sind in Einheiten der Zeichnung ohne Rand angegeben). */
const PAD = 20;

const circle = (cx: number, cy: number, r: number, extra: string): string => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" ${extra}/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, extra: string): string => `<ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(rx)}" ry="${fmt(ry)}" ${extra}/>`;

// ---------------------------------------------------------------- Pflanzenzelle (6 Zonen)

const PLANT_W = 300 + 2 * PAD;
const PLANT_H = 240 + 2 * PAD;
const PLANT_BODY =
  `<g transform="translate(${PAD} ${PAD})">` +
  `<rect x="30" y="30" width="240" height="180" rx="16" fill="none" stroke="${INK}" stroke-width="9"/>` +
  `<rect x="40" y="40" width="220" height="160" rx="10" fill="${ACCENT}" fill-opacity="0.08" stroke="${INK}" stroke-width="2"/>` +
  ellipse(190, 130, 52, 55, `fill="${INK}" fill-opacity="0.12" stroke="${INK}" stroke-width="2"`) +
  circle(85, 85, 28, `fill="${INK}" fill-opacity="0.2" stroke="${INK}" stroke-width="2.5"`) +
  circle(92, 80, 7, `fill="${INK}" fill-opacity="0.55"`) +
  ellipse(85, 165, 26, 14, `fill="${ACCENT}" fill-opacity="0.55" stroke="${INK}" stroke-width="2"`) +
  [73, 85, 97].map((x) => `<line x1="${x}" y1="157" x2="${x}" y2="173" stroke="${INK}" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round"/>`).join('') +
  '</g>';

// ---------------------------------------------------------------- Tierzelle (4 Zonen)

const ANIMAL_W = 300 + 2 * PAD;
const ANIMAL_H = 240 + 2 * PAD;
const ANIMAL_BODY =
  `<g transform="translate(${PAD} ${PAD})">` +
  ellipse(150, 120, 120, 88, `fill="${ACCENT}" fill-opacity="0.08" stroke="${INK}" stroke-width="3"`) +
  circle(125, 100, 34, `fill="${INK}" fill-opacity="0.2" stroke="${INK}" stroke-width="2.5"`) +
  circle(132, 95, 8, `fill="${INK}" fill-opacity="0.55"`) +
  ellipse(205, 150, 32, 16, `fill="${ACCENT}" fill-opacity="0.45" stroke="${INK}" stroke-width="2"`) +
  `<path d="M181 150 l6 -8 l6 16 l6 -16 l6 16 l6 -16 l6 16 l6 -8" fill="none" stroke="${INK}" stroke-opacity="0.7" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>` +
  '</g>';

/** Alle Tafeln; der Schlüssel ist der Name der Figur (`[a-z]+`). Reihenfolge der Zonen = Nummer 1, 2, … (siehe Beschriftungen in den Inhaltsdateien). */
export const ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  pflanzenzelle: {
    label: 'Pflanzenzelle',
    w: PLANT_W,
    h: PLANT_H,
    body: PLANT_BODY,
    // 1 Zellwand (oben), 2 Zellmembran (rechts), 3 Zellplasma (zwischen Kern und Vakuole), 4 Zellkern, 5 Vakuole, 6 Chloroplast
    ...zonesOf(PLANT_W, PLANT_H, [
      { shape: rectZone(95, 24, 110, 12), anchor: [150, 14] },
      { shape: rectZone(252, 90, 14, 60), anchor: [285, 120] },
      { shape: ellipseZone(127, 122, 11, 24) },
      { shape: ellipseZone(85, 85, 28, 28), anchor: [80, 80] },
      { shape: ellipseZone(190, 130, 52, 55) },
      { shape: ellipseZone(85, 165, 26, 14), anchor: [85, 168] },
    ]),
  },
  tierzelle: {
    label: 'Tierzelle',
    w: ANIMAL_W,
    h: ANIMAL_H,
    body: ANIMAL_BODY,
    // 1 Zellmembran (oben), 2 Zellplasma (unten links), 3 Zellkern, 4 Mitochondrium
    ...zonesOf(ANIMAL_W, ANIMAL_H, [
      { shape: rectZone(125, 26, 50, 12), anchor: [150, 14] },
      { shape: ellipseZone(95, 160, 30, 18) },
      { shape: ellipseZone(125, 100, 34, 34), anchor: [120, 95] },
      { shape: ellipseZone(205, 150, 32, 16) },
    ]),
  },
  // Schemata für Biologie (Blüte, Herz, Auge, Skelett …), siehe `docs/spiele/werkzeuge-schemata.md`
  ...BIO_ZONE_BOARDS,
  // Periodensystem (#2006), siehe `docs/spiele/werkzeuge-chemie.md`
  ...PSE_BOARDS,
  // Schaubilder für Geschichte, Erdkunde, Chemie und Musik (Burg, Vulkan, Titration, Orchester …), siehe `docs/spiele/werkzeuge-schemata.md`
  ...HISTORY_ZONE_BOARDS,
  ...GEOGRAPHY_ZONE_BOARDS,
  ...CHEMISTRY_ZONE_BOARDS,
  ...MUSIC_ZONE_BOARDS,
};

const hasBoard = (name: string): boolean => Object.prototype.hasOwnProperty.call(ZONE_BOARDS, name);

/**
 * Die Tafel mit diesem Namen; undefined, wenn es sie nicht gibt. Karten-Tafeln (`karteeuropa` …, `geo/maps.ts`) liegen nicht in `ZONE_BOARDS`,
 * weil ihre Daten nachgeladen werden: Sie sind erst nach `prepareFigure` da. Ob es eine Tafel gibt, sagt `zoneCount(name) > 0`.
 */
export const zoneBoard = (name: string): ZoneBoard | undefined => (hasBoard(name) ? ZONE_BOARDS[name] : mapBoard(name));

const shapeCache = new Map<string, OcclusionShape[]>();
/** Die Zonen einer Tafel (aus `occlusion`), nach Nummer sortiert; leer bei unbekannter Tafel. */
export function zoneShapes(name: string): readonly OcclusionShape[] {
  const board = zoneBoard(name);
  if (!board) return [];
  let shapes = shapeCache.get(name);
  if (!shapes) {
    shapes = parseOcclusion(board.occlusion).sort((a, b) => a.n - b.n);
    shapeCache.set(name, shapes);
  }
  return shapes;
}

/** Die Zahl der Zonen einer Tafel (0 bei unbekannter Tafel). */
export const zoneCount = (name: string): number => mapZoneCount(name) || zoneShapes(name).length;

/** Ankerpunkt je Nummer (Anteile der Bildgröße) für alle Zonen der Tafel; leer bei unbekannter Tafel. */
export function zoneAnchors(name: string): Record<number, [number, number]> {
  const board = zoneBoard(name);
  const shapes = zoneShapes(name);
  const out: Record<number, [number, number]> = {};
  for (const s of shapes) out[s.n] = zoneAnchor({ shapes, ...(board?.anchors ? { anchors: board.anchors } : {}) }, s.n)!;
  return out;
}

/** Der Name der Tafel, wenn der Bildwert (`figur:pflanzenzelle(3)`, auch ohne Klammerinhalt) eine Zonen-Tafel zeichnet, sonst null. */
export function zoneBoardOfImage(image: string | undefined | null): string | null {
  const m = /^figur:([a-z]+)\(/.exec(image ?? '');
  return m && (hasBoard(m[1]!) || mapZoneCount(m[1]!) > 0) ? m[1]! : null;
}

// ---------------------------------------------------------------- Zeichnen

const DASH = 'stroke-dasharray="7 4" stroke-linejoin="round"';

/** Umriss und Füllung einer Zone in Zeicheneinheiten: Füllung, dann ein dicker dunkler Rand, darauf der orange gestrichelte. */
function shapeMarks(shape: OcclusionShape, w: number, h: number): string {
  const open = (): string => {
    if (shape.kind === 'rect') return `<rect x="${fmt(shape.left * w)}" y="${fmt(shape.top * h)}" width="${fmt(shape.width * w)}" height="${fmt(shape.height * h)}" rx="3"`;
    if (shape.kind === 'ellipse') return `<ellipse cx="${fmt((shape.left + shape.rx) * w)}" cy="${fmt((shape.top + shape.ry) * h)}" rx="${fmt(shape.rx * w)}" ry="${fmt(shape.ry * h)}"`;
    return `<polygon points="${shape.points.map(([x, y]) => `${fmt(x * w)},${fmt(y * h)}`).join(' ')}"`;
  };
  return (
    `${open()} fill="${ACCENT}" fill-opacity="0.25"/>` +
    `${open()} fill="none" stroke="${INK}" stroke-width="6" ${DASH}/>` +
    `${open()} fill="none" stroke="${ACCENT}" stroke-width="3" ${DASH}/>`
  );
}

/** Wie weit reicht die Zone von ihrer Mitte aus in Richtung `u` (Einheitsvektor, Zeicheneinheiten)? */
function extentAlong(shape: OcclusionShape, [ux, uy]: readonly [number, number], w: number, h: number): number {
  if (shape.kind === 'rect') {
    const [hw, hh] = [(shape.width * w) / 2, (shape.height * h) / 2];
    return Math.min(Math.abs(ux) < 1e-9 ? Infinity : hw / Math.abs(ux), Math.abs(uy) < 1e-9 ? Infinity : hh / Math.abs(uy));
  }
  if (shape.kind === 'ellipse') return 1 / Math.hypot(ux / (shape.rx * w), uy / (shape.ry * h));
  const [cx, cy] = zoneCenter(shape);
  return Math.max(0, ...shape.points.map(([x, y]) => (x - cx) * w * ux + (y - cy) * h * uy));
}

/** Länge des Pfeils in Zeicheneinheiten (mindestens, wenn der Rand knapp ist). */
const ARROW_LENGTH = 34;
const ARROW_MIN = 16;

/**
 * Pfeil auf die Zone: Er kommt von der Seite des Ankers (liegt dieser außerhalb der Zone) bzw. von der Seite, die vom Bildmittelpunkt wegzeigt,
 * und endet kurz vor dem Rand der Zone. Ist am Bildrand wenig Platz, wird er kürzer; passt er dort gar nicht, kommt er von der Gegenseite.
 */
function arrow(name: string, board: ZoneBoard, shape: OcclusionShape): string {
  const [w, h] = [board.w, board.h];
  const [cx, cy] = [zoneCenter(shape)[0] * w, zoneCenter(shape)[1] * h];
  const anchor = zoneAnchors(name)[shape.n]!;
  const [ax, ay] = [anchor[0] * w, anchor[1] * h];
  let [dx, dy] = Math.hypot(ax - cx, ay - cy) > 10 ? [ax - cx, ay - cy] : [cx - w / 2, cy - h / 2];
  if (Math.hypot(dx, dy) < 1) [dx, dy] = [0, -1];
  const len = Math.hypot(dx, dy);
  const from = (u: [number, number]) => {
    const gap = extentAlong(shape, u, w, h) + 5;
    const tip: [number, number] = [cx + u[0] * gap, cy + u[1] * gap];
    // so lang wie möglich bis zum Bildrand (6 Einheiten Abstand)
    let room = ARROW_LENGTH;
    for (const [pos, d, max] of [[tip[0], u[0], w], [tip[1], u[1], h]] as const) {
      if (d > 1e-9) room = Math.min(room, (max - 6 - pos) / d);
      else if (d < -1e-9) room = Math.min(room, (6 - pos) / d);
    }
    return { tip, u, room };
  };
  const outer = from([dx / len, dy / len]);
  const inner = from([-dx / len, -dy / len]);
  // Der Abstand zum Rand darf schrumpfen, abgeschnitten werden darf der Pfeil nicht (Randspalten des Periodensystems).
  const { tip, u, room } = outer.room < ARROW_MIN - 2 && inner.room > outer.room ? inner : outer;
  return arrowMark(tip, u, Math.max(ARROW_MIN, room));
}

/** Der Pfeil selbst: Spitze bei `tip`, Schaft in Richtung `u` (Einheitsvektor), Länge in Zeicheneinheiten. */
function arrowMark(tip: readonly [number, number], u: readonly [number, number], length: number): string {
  const tail: [number, number] = [tip[0] + u[0] * length, tip[1] + u[1] * length];
  const base: [number, number] = [tip[0] + u[0] * 13, tip[1] + u[1] * 13];
  const head = `${fmt(tip[0])},${fmt(tip[1])} ${fmt(base[0] - u[1] * 7)},${fmt(base[1] + u[0] * 7)} ${fmt(base[0] + u[1] * 7)},${fmt(base[1] - u[0] * 7)}`;
  return (
    `<line x1="${fmt(tail[0])}" y1="${fmt(tail[1])}" x2="${fmt(base[0])}" y2="${fmt(base[1])}" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<line x1="${fmt(tail[0])}" y1="${fmt(tail[1])}" x2="${fmt(base[0])}" y2="${fmt(base[1])}" stroke="${ACCENT}" stroke-width="3.5" stroke-linecap="round"/>` +
    `<polygon points="${head}" fill="${ACCENT}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`
  );
}

/** Pfeil auf den Zielpunkt einer Zone, er kommt aus der Richtung der Plakette. */
function targetArrow(board: ZoneBoard, n: number, [tx, ty]: readonly [number, number]): string {
  const [ax, ay] = board.anchors![n]!;
  const [x, y] = [tx * board.w, ty * board.h];
  const [dx, dy] = [ax * board.w - x, ay * board.h - y];
  const len = Math.hypot(dx, dy);
  const u: [number, number] = [dx / len, dy / len];
  // Die Spitze endet kurz vor dem Zielpunkt, damit kleine Teile (gelber Fleck) sichtbar bleiben.
  return arrowMark([x + u[0] * 5, y + u[1] * 5], u, Math.max(ARROW_LENGTH, Math.min(len, 60)));
}

/** Führungslinien von den Plaketten zu ihren Teilen (nur Tafeln mit `targets`), mit hellem Rand und Punkt am Ziel; leer ohne Zielpunkte. */
export function zoneLeaders(name: string): string {
  const board = zoneBoard(name);
  if (!board?.targets) return '';
  return Object.entries(board.targets)
    .map(([key, [tx, ty]]) => {
      const [ax, ay] = board.anchors![Number(key)]!;
      const ends = `x1="${fmt(ax * board.w)}" y1="${fmt(ay * board.h)}" x2="${fmt(tx * board.w)}" y2="${fmt(ty * board.h)}"`;
      const dot = (r: number, fill: string): string => `<circle cx="${fmt(tx * board.w)}" cy="${fmt(ty * board.h)}" r="${r}" fill="${fill}"/>`;
      return `<line ${ends} stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/>${dot(4, '#ffffff')}<line ${ends} stroke="#1f2328" stroke-width="1.6" stroke-linecap="round"/>${dot(2.8, '#1f2328')}`;
    })
    .join('');
}

/** Nummernplakette: weißer Grund, orangener Rand, dunkle Ziffer (liest sich in hellem und dunklem Modus). */
const badge = (n: number, x: number, y: number, dense = false): string =>
  `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${dense ? 8.5 : 11}" fill="#ffffff" stroke="${ACCENT}" stroke-width="2.5"/>` +
  `<text x="${fmt(x)}" y="${fmt(y + (dense ? 3.6 : 4.6))}" font-size="${dense ? 10.5 : 13}" font-weight="700" text-anchor="middle" fill="#1f2328" font-family="system-ui, sans-serif">${n}</text>`;

interface ZoneFigureDef {
  label: string;
  usage: string;
  min: number;
  max: number;
  check: (a: number[]) => void;
  draw: (a: number[]) => { w: number; h: number; body: string };
  alt: (a: number[]) => string;
}

function figureOf(name: string, board: ZoneBoard): ZoneFigureDef {
  const k = zoneCount(name);
  return {
    label: board.label,
    usage: `${name}() – nur das Bild; ${name}(0) – alle Teile mit Nummer; ${name}(n) – Teil n (1 bis ${k}) markiert`,
    min: 0,
    max: 1,
    check: ([n]) => {
      if (n === undefined) return;
      if (!Number.isInteger(n) || n < 0 || n > k) throw new MathError(`Teil muss eine ganze Zahl von 0 bis ${k} sein, nicht ${String(n).replace('.', ',')}`);
    },
    draw: ([n]) => {
      const shapes = zoneShapes(name);
      let body = board.body;
      if (n === 0) {
        const anchors = zoneAnchors(name);
        body += zoneLeaders(name);
        for (const s of shapes) body += badge(s.n, anchors[s.n]![0] * board.w, anchors[s.n]![1] * board.h, board.dense);
      } else if (n !== undefined) {
        const shape = shapes.find((s) => s.n === n)!;
        const target = board.targets?.[n];
        body += shapeMarks(shape, board.w, board.h) + (target ? targetArrow(board, n, target) : arrow(name, board, shape));
      }
      return { w: board.w, h: board.h, body };
    },
    // Verrät nie die Beschriftung der Zone.
    alt: ([n]) => (n === undefined ? board.label : n === 0 ? `${board.label} mit Teilen 1 bis ${k}` : `${board.label}, Teil ${n} markiert`),
  };
}

/** Die Tafeln als Figuren für den Katalog von `figures.ts`. */
export const ZONE_FIGURES: Record<string, ZoneFigureDef> = Object.fromEntries(Object.entries(ZONE_BOARDS).map(([name, board]) => [name, figureOf(name, board)]));
