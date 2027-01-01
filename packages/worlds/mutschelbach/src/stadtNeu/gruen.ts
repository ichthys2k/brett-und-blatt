/*
 * Begrünung und Kleinkram der leeren Viertel (`stadt=neu`, #2577): Spielgärten, Höfe, Brunnenplätze, Mauerreste und
 * Lagerplätze. Je Viertel ein paar Motive auf einem lockeren Raster; ein Motiv steht nur, wo nichts Gebautes, kein Weg
 * und kein freigehaltener Platz liegt. Gezeichnet über dieselben Kenney-Teile wie die übrige Welt. Rein.
 */
import { Bau } from '../bau';
import type { Seite } from '../bau';
import { PLAETZE, type Rechteck } from './frei';
import { inMauer } from './plan';
import { FREIE_PLAETZE, WUNSCH_HAEUSER } from './wunsch';

const TOWN = 'fantasy-town-kit';
const NATUR = 'nature-kit';
const CASTLE = 'castle-kit';

type Hoehe = (x: number, z: number) => number;

/** Ein Motiv: halbe Breite und Tiefe seiner Fläche und was darauf steht (relativ zu Mitte und Boden). */
interface Motiv {
  rx: number;
  rz: number;
  bau(m: Setzer): void;
}

interface Setzer {
  /** Nur Zierde. */
  ding(kit: string, model: string, x: number, z: number, scale: number | [number, number, number], rotY?: 0 | 90 | 180 | 270, y?: number): void;
  /** Hindernis mit halber Breite, halber Tiefe und Höhe. */
  fest(x: number, z: number, rx: number, rz: number, hoch: number): void;
}

const baum = (model: string, scale: number) => (m: Setzer, x: number, z: number): void => {
  m.ding(TOWN, model, x, z, scale);
  m.fest(x, z, 0.3, 0.3, 5);
};
const bank = (m: Setzer, x: number, z: number, rotY: 0 | 90 | 180 | 270): void => {
  m.ding(TOWN, 'stall-bench', x, z, 2, rotY);
  m.fest(x, z, rotY % 180 ? 0.95 : 0.3, rotY % 180 ? 0.3 : 0.95, 0.5);
};
const hecke = (m: Setzer, x: number, z: number, laengs: 'x' | 'z', lang: number): void => {
  const stueck = lang / Math.round(lang / 2);
  for (let s = stueck / 2; s < lang; s += stueck) {
    const [px, pz] = laengs === 'x' ? [x - lang / 2 + s, z] : [x, z - lang / 2 + s];
    m.ding(TOWN, 'hedge', px, pz, [2, 3, stueck], laengs === 'x' ? 90 : 0);
  }
  m.fest(x, z, laengs === 'x' ? lang / 2 : 0.25, laengs === 'x' ? 0.25 : lang / 2, 0.75);
};
const blumen = (m: Setzer, x: number, z: number, farbe: 'red' | 'yellow' | 'purple', n: number): void => {
  for (let i = 0; i < n; i += 1) m.ding(NATUR, `flower_${farbe}${'ABC'[i % 3]!}`, x + ((i % 4) - 1.5) * 0.8, z + Math.floor(i / 4) * 0.8 - 0.4, 3);
};

/* Spielgärten: Heckengarten mit Beeten, Baumbank, Stein zum Klettern. */
const HECKENGARTEN: Motiv = {
  rx: 4, rz: 3.5,
  bau: (m) => {
    hecke(m, 0, -3, 'x', 8);
    hecke(m, -3.75, 0, 'z', 4);
    hecke(m, 3.75, 0, 'z', 4);
    blumen(m, -1.6, -0.6, 'red', 8);
    blumen(m, 1.6, -0.6, 'yellow', 8);
    bank(m, 0, 2.4, 90);
  },
};
const BAUMBANK: Motiv = {
  rx: 2.5, rz: 2.5,
  bau: (m) => {
    baum('tree-high-round', 2.4)(m, 0, 0);
    bank(m, 0, 1.8, 90);
    m.ding(NATUR, 'plant_bushLarge', -1.6, -0.8, 3);
    m.ding(NATUR, 'plant_bush', 1.5, -1.2, 3);
  },
};
/* Gelehrtenhof: runder Brunnen mit Bänken und eine Baumreihe. */
const BRUNNEN: Motiv = {
  rx: 4.5, rz: 3,
  bau: (m) => {
    m.ding(TOWN, 'fountain-round-detail', 0, 0, 2);
    m.fest(0, 0, 1.7, 1.7, 0.9);
    bank(m, -3.6, 0, 0);
    bank(m, 3.6, 0, 180);
    blumen(m, 0, 2.4, 'purple', 4);
  },
};
const BAUMREIHE: Motiv = {
  rx: 6, rz: 1.5,
  bau: (m) => {
    for (const x of [-4.5, 0, 4.5]) baum('tree-high', 2.2)(m, x, 0);
    hecke(m, -2.25, 0, 'x', 2);
    hecke(m, 2.25, 0, 'x', 2);
  },
};
/* Torviertel: eingezäunte Höfe mit Karren und Holzstapel. */
const HOF: Motiv = {
  rx: 3.5, rz: 3,
  bau: (m) => {
    for (const x of [-2, 0, 2]) m.ding(TOWN, 'fence', x, -2.6, 2, 90);
    m.fest(0, -2.6, 3, 0.15, 0.8);
    m.ding(TOWN, 'fence', -3, -1.4, 2);
    m.ding(TOWN, 'fence-broken', -3, 0.6, 2);
    m.fest(-3, -0.4, 0.15, 2, 0.8);
    m.ding(TOWN, 'cart', 0.4, -0.6, 1.8, 90);
    m.fest(0.4, -0.6, 1.2, 0.8, 1);
    m.ding(NATUR, 'log_stack', 2.4, 1.4, 2.6);
    m.fest(2.4, 1.4, 0.5, 0.9, 1);
  },
};
const KARREN: Motiv = {
  rx: 2.5, rz: 2,
  bau: (m) => {
    m.ding(TOWN, 'cart-high', 0, 0, 1.8);
    m.fest(0, 0, 0.8, 1.25, 1.4);
    m.ding(TOWN, 'wheel', 1.3, 0.6, 1.8);
    m.ding(TOWN, 'planks', -1.6, 0, [1.2, 3, 2.4]);
  },
};
const HOLZPLATZ: Motiv = {
  rx: 1.5, rz: 3,
  bau: (m) => {
    for (const z of [-2, 0]) m.ding(TOWN, 'fence', -1.3, z, 2);
    m.fest(-1.3, -1, 0.15, 2, 0.8);
    m.ding(NATUR, 'log_stack', 0.4, -1.4, 2.6);
    m.fest(0.4, -1.4, 0.5, 0.9, 1);
    m.ding(TOWN, 'planks', 0.3, 0.8, [1.6, 4, 1.8]);
    m.ding(NATUR, 'stump_old', 0.6, 2.4, 2.4);
  },
};
/* Westliche Brettgasse: Bauerngärten. */
const BAUERNGARTEN: Motiv = {
  rx: 4, rz: 3.5,
  bau: (m) => {
    for (const z of [-1.8, 0, 1.8]) m.ding(NATUR, 'crops_dirtRow', 0, z, [6, 2, 1.8]);
    for (let x = -2.5; x <= 2.5; x += 1) {
      m.ding(NATUR, 'crops_leafsStageB', x, -1.8, 1.8);
      m.ding(NATUR, 'crops_wheatStageB', x, 0, 1.6);
      m.ding(NATUR, x % 2 ? 'plant_bushSmall' : 'plant_flatShort', x, 1.8, 2);
    }
    for (const x of [-2, 0, 2]) m.ding(TOWN, 'fence', x, -3.1, 2, 90);
    m.fest(0, -3.1, 3, 0.15, 0.8);
  },
};
/* Kirchberg: Wiese, alte Bäume, Mauerreste. */
const MAUERREST: Motiv = {
  rx: 4, rz: 3,
  bau: (m) => {
    const stueck = (x: number, z: number, w: number, d: number, h: number): void => {
      m.ding(CASTLE, 'wall', x, z, [w, h / 1.31, d]);
      m.fest(x, z, w / 2, d / 2, h);
    };
    stueck(-2.4, -2, 2.2, 0.6, 2.4);
    stueck(-0.4, -2, 1.8, 0.6, 1.4);
    stueck(1.1, -2, 1.2, 0.6, 0.6);
    stueck(-3.2, -0.6, 0.6, 2.2, 1.6);
    m.ding(TOWN, 'rock-small', 1.8, -0.6, 0.6);
    m.ding(NATUR, 'rock_smallA', 2.6, -1.6, 2.5);
    m.ding(NATUR, 'rock_smallC', 0.2, -0.8, 2.5);
    blumen(m, 0.4, 1.4, 'yellow', 7);
  },
};
const WIESE: Motiv = {
  rx: 3, rz: 2,
  bau: (m) => {
    blumen(m, -1.2, 0, 'purple', 6);
    blumen(m, 1.4, 0.4, 'red', 5);
    for (const [x, z] of [[-2.5, -1.2], [0.2, -1.4], [2.4, -0.8], [-0.6, 1.4], [2, 1.5]] as const) m.ding(NATUR, 'grass_large', x, z, 2.5);
  },
};
const ALTER_BAUM: Motiv = {
  rx: 2, rz: 2,
  bau: (m) => {
    baum('tree-crooked', 2.6)(m, 0, 0);
    m.ding(NATUR, 'plant_bushDetailed', 1.3, 0.8, 2.6);
    m.ding(NATUR, 'grass_leafsLarge', -1.2, 1.1, 2.6);
  },
};
/* Abenteuerviertel: Lagerplatz und Felsen. */
const LAGER: Motiv = {
  rx: 4, rz: 3,
  bau: (m) => {
    m.ding(NATUR, 'campfire_stones', 0, 0, 3);
    m.ding(NATUR, 'campfire_logs', 0, 0, 3, 0, 0.05);
    m.fest(0, 0, 0.8, 0.8, 0.3);
    m.ding(NATUR, 'tent_detailedOpen', -2.4, -0.8, 2.8, 90);
    m.fest(-2.4, -0.8, 0.9, 1.2, 1.5);
    m.ding(NATUR, 'log', 1.8, 0.2, 2.6);
    m.fest(1.8, 0.2, 0.3, 0.9, 0.4);
    m.ding(NATUR, 'stump_round', 0.4, 2, 2.6);
    m.ding(NATUR, 'log_stack', 2.8, -1.8, 2.4);
    m.fest(2.8, -1.8, 0.5, 0.85, 1);
  },
};
const FELSEN: Motiv = {
  rx: 2.5, rz: 2.5,
  bau: (m) => {
    m.ding(NATUR, 'rock_tallA', 0, 0, 2.6);
    m.fest(0, 0, 1.2, 0.85, 2.4);
    m.ding(NATUR, 'rock_largeB', 1.4, 1.4, 1.4);
    m.ding(NATUR, 'plant_bushLarge', -1.6, 1.2, 3);
  },
};

/** Gebiet, Motive (reihum) und Höchstzahl je Viertel. */
const VIERTEL: readonly { id: string; gebiet: Rechteck; motive: readonly Motiv[]; hoechstens: number }[] = [
  { id: 'spielgaerten', gebiet: { x0: -108, z0: -106, x1: -8, z1: -58 }, motive: [HECKENGARTEN, BAUMBANK, WIESE], hoechstens: 18 },
  { id: 'brettgasse', gebiet: { x0: -112, z0: -50, x1: -58, z1: 16 }, motive: [BAUERNGARTEN, ALTER_BAUM, WIESE], hoechstens: 18 },
  { id: 'kirchberg', gebiet: { x0: 10, z0: -108, x1: 106, z1: -34 }, motive: [MAUERREST, ALTER_BAUM, WIESE, BAUMBANK], hoechstens: 24 },
  { id: 'gelehrte', gebiet: { x0: -112, z0: 26, x1: -24, z1: 110 }, motive: [BRUNNEN, BAUMREIHE, BAUMBANK, HECKENGARTEN], hoechstens: 22 },
  { id: 'tor', gebiet: { x0: -17, z0: 46, x1: 27, z1: 108 }, motive: [HOF, HOLZPLATZ, KARREN, ALTER_BAUM], hoechstens: 8 },
  { id: 'abenteuer', gebiet: { x0: 44, z0: -24, x1: 110, z1: 110 }, motive: [LAGER, FELSEN, ALTER_BAUM, WIESE], hoechstens: 28 },
];

/** Kantenlänge der Such-Kacheln und Mindestabstand eines Motivs zu Belegtem, in Metern. */
const KACHEL = 8;
const ABSTAND = 0.9;

const trifft = (a: Rechteck, b: Rechteck, p: number): boolean => a.x0 - p < b.x1 && a.x1 + p > b.x0 && a.z0 - p < b.z1 && a.z1 + p > b.z0;

const vorDerTuer = (cx: number, cz: number, w: number, d: number, front: Seite): Rechteck => ({
  x0: cx - w / 2 - (front === 'w' ? 2.5 : 0),
  x1: cx + w / 2 + (front === 'o' ? 2.5 : 0),
  z0: cz - d / 2 - (front === 'n' ? 2.5 : 0),
  z1: cz + d / 2 + (front === 's' ? 2.5 : 0),
});

/** Die Begrünung; `gesperrt` sind die Flächen, auf denen schon etwas steht oder geschieht, `y` die Bodenhöhe. */
export function gruenBau(gesperrt: readonly Rechteck[], y: Hoehe): Bau {
  const b = new Bau();
  const belegt: Rechteck[] = [...gesperrt, ...PLAETZE, ...[...WUNSCH_HAEUSER, ...FREIE_PLAETZE].map((h) => vorDerTuer(h.cx, h.cz, h.w, h.d, h.front))];
  // Belegtes in Kacheln einsortiert: Die Suche fragt nur nach, was in der Nähe steht (sonst braucht sie Sekunden beim Laden).
  const kacheln = new Map<number, Rechteck[]>();
  const schluessel = (i: number, j: number): number => (i + 512) * 1024 + j + 512;
  const merke = (o: Rechteck): void => {
    for (let i = Math.floor(o.x0 / KACHEL); i <= Math.floor(o.x1 / KACHEL); i += 1) {
      for (let j = Math.floor(o.z0 / KACHEL); j <= Math.floor(o.z1 / KACHEL); j += 1) {
        const k = schluessel(i, j);
        const da = kacheln.get(k);
        if (da) da.push(o);
        else kacheln.set(k, [o]);
      }
    }
  };
  for (const o of belegt) merke(o);
  const frei = (f: Rechteck): boolean => {
    for (let i = Math.floor((f.x0 - ABSTAND) / KACHEL); i <= Math.floor((f.x1 + ABSTAND) / KACHEL); i += 1) {
      for (let j = Math.floor((f.z0 - ABSTAND) / KACHEL); j <= Math.floor((f.z1 + ABSTAND) / KACHEL); j += 1) {
        if (kacheln.get(schluessel(i, j))?.some((o) => trifft(f, o, ABSTAND))) return false;
      }
    }
    return true;
  };
  // Dieselben Punkte werden viele Male geprüft; die Geländehöhe ist teuer.
  const erhoeht = new Map<string, boolean>();
  const hoch = (x: number, z: number): boolean => {
    const k = `${x},${z}`;
    let h = erhoeht.get(k);
    if (h === undefined) erhoeht.set(k, (h = y(x, z) > 0.05));
    return h;
  };
  /** Frei, innerhalb der Mauer mit etwas Abstand und eben (keine Kante des Kirchbergs darunter). */
  const passt = (f: Rechteck): boolean => {
    if (!frei(f)) return false;
    const ecken = [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]] as const;
    if (!ecken.every(([x, z]) => inMauer(x - 2, z) && inMauer(x + 2, z) && inMauer(x, z - 2) && inMauer(x, z + 2))) return false;
    for (let x = f.x0; x <= f.x1; x += 1) for (let z = f.z0; z <= f.z1; z += 1) if (hoch(x, z)) return false;
    return true;
  };
  for (const v of VIERTEL) {
    b.from = `stadtneu-gruen-${v.id}`;
    let n = 0;
    // Zwei Durchgänge mit versetztem Raster, damit sich die Motive über das Viertel verteilen.
    for (const [schritt, ab] of [[14, 5], [9, 3], [4, 2]] as const) {
      for (let z = v.gebiet.z0 + ab; z < v.gebiet.z1 && n < v.hoechstens; z += schritt) {
        for (let x = v.gebiet.x0 + ab + (Math.round((z - v.gebiet.z0) / schritt) % 2) * 4; x < v.gebiet.x1 && n < v.hoechstens; x += schritt) {
          // Das fällige Motiv, sonst das nächste, das hier Platz hat.
          for (let k = 0; k < v.motive.length; k += 1) {
            const motiv = v.motive[(n + k) % v.motive.length]!;
            const flaeche = { x0: x - motiv.rx, z0: z - motiv.rz, x1: x + motiv.rx, z1: z + motiv.rz };
            if (!passt(flaeche)) continue;
            motiv.bau({
              ding: (kit, model, dx, dz, scale, rotY = 0, dy = 0) => {
                if (kit === CASTLE) b.stoff = 'kalk';
                b.put(kit, model, [x + dx, dy + 0.01, z + dz], rotY, scale);
                delete b.stoff;
              },
              fest: (dx, dz, rx, rz, hoch) => {
                b.blocker.push({ x0: x + dx - rx, z0: z + dz - rz, x1: x + dx + rx, z1: z + dz + rz, y0: 0, y1: hoch, from: b.from });
              },
            });
            merke(flaeche);
            n += 1;
            break;
          }
        }
      }
    }
  }
  return b;
}
