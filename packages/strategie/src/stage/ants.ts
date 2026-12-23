import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, polyShape, type Paint, type Vec3 } from './geo';

/*
 * Ameisenbau: Ameisen, Kammern, Erdblöcke und Futter. Gleiche Machart wie `figures.ts` und `structures.ts`: Blick nach +z,
 * Fußpunkt im Ursprung, Teamfarbe oben und außen.
 */

type Draw = (b: GeoBuilder) => void;

const SHELL = '#7a3f24';
const SHELL_LIGHT = '#a45a32';
const LEG = '#4c2717';
const CREAM = '#fff3dc';
const GOLD = '#ffc93c';
const BLUSH = '#ff9d8f';
const EARTH = '#7d5232';
const EARTH_DARK = '#5f3c24';
const LEAF = '#6cb84a';
const CRUST = '#c98a45';
const CRUMB = '#f0c987';
const DEW = '#7fd3f5';

/** Sechs Beine; die Dreiergruppen gehen im Wechsel wie bei echten Ameisen. */
function legs(b: GeoBuilder, y: number, reach: number, thick: number): void {
  for (const s of [1, -1]) {
    [0.26, 0, -0.26].forEach((z, i) => {
      b.moving((i + (s > 0 ? 0 : 1)) % 2 === 0 ? MOVE.footL : MOVE.footR, [0, y, 0], () => {
        const lean = z * 1.1;
        b.tube(thick, thick, reach * 0.62, LEG, { at: [s * reach * 0.42, y + 0.09, z + lean * 0.4], rot: [0, -s * lean * 1.6, s * 1.15] }, 4, true);
        b.tube(thick * 0.9, thick * 0.6, y + 0.16, LEG, { at: [s * reach * 0.8, y * 0.55, z + lean], rot: [0, 0, s * 0.32] }, 4, true);
      });
    });
  }
}

/** Kopf mit großen Augen, Fühlern und Lächeln; Mitte bei `at`. */
function head(b: GeoBuilder, at: Vec3, R: number, coat: string): void {
  const [x, y, z] = at;
  b.ball(R, coat, { at, scale: [1.08, 0.98, 0.95] }, 11, 7);
  for (const s of [1, -1]) {
    b.eye([x + s * R * 0.44, y + R * 0.3, z + R * 0.8], R * 0.34, [-0.42, s * 0.42, 0], [-0.1 * s, 0, 0]);
    b.cap(R * 0.15, BLUSH, { at: [x + s * R * 0.68, y - R * 0.18, z + R * 0.66], scale: [1, 0.7, 0.4], rot: [0, s * 0.7, 0] }, 6, 1);
    b.moving(MOVE.soft, [x, y + R * 0.6, z], () => {
      b.tube(0.022, 0.03, R * 1.1, LEG, { at: [x + s * R * 0.5, y + R * 1.25, z + R * 0.3], rot: [0.35, 0, -s * 0.4] }, 4, true);
      b.ball(R * 0.17, TEAM_LIGHT, { at: [x + s * R * 0.74, y + R * 1.75, z + R * 0.5] }, 6, 4);
    });
  }
  b.ring(R * 0.2, R * 0.05, '#3a1a10', { at: [x, y - R * 0.2, z + R * 0.9], rot: [0.1, 0, Math.PI] }, 6, 3, Math.PI);
}

function band(b: GeoBuilder, at: Vec3, r: number, thick: number, paint: Paint = TEAM): void {
  b.ring(r, thick, paint, { at, rot: [0.25, 0, 0], scale: [1, 0.95, 1.6] }, 12, 4);
}

export const ANT_FIGURES = {
  /** Arbeiterin: rundlich, Halstuch und Ringel am Hinterleib in Teamfarbe. */
  ameise(b) {
    legs(b, 0.34, 0.62, 0.035);
    b.ball(0.36, SHELL, { at: [0, 0.52, -0.52], scale: [0.95, 0.9, 1.2], rot: [0.25, 0, 0] }, 11, 7);
    band(b, [0, 0.53, -0.5], 0.335, 0.055);
    band(b, [0, 0.58, -0.74], 0.25, 0.045, TEAM_LIGHT);
    b.ball(0.22, SHELL_LIGHT, { at: [0, 0.46, 0], scale: [1, 0.95, 1.2] }, 9, 6);
    b.ring(0.2, 0.085, TEAM, { at: [0, 0.56, 0.2], rot: [Math.PI / 2 - 0.5, 0, 0] }, 10, 4);
    head(b, [0, 0.74, 0.42], 0.34, SHELL_LIGHT);
  },
  /** Wächterin: größer, mit Helm aus einer Nussschale und einem Tautropfen am Stab. */
  waechterin(b) {
    legs(b, 0.42, 0.74, 0.045);
    b.ball(0.42, '#5d2f1d', { at: [0, 0.64, -0.6], scale: [0.95, 0.9, 1.2], rot: [0.25, 0, 0] }, 11, 7);
    band(b, [0, 0.65, -0.58], 0.39, 0.075);
    b.ball(0.27, SHELL, { at: [0, 0.6, 0], scale: [1.05, 1, 1.15] }, 9, 6);
    // Umhang.
    b.moving(MOVE.soft, [0, 0.8, 0], () => b.slab(polyShape([[-0.2, 0.12], [0.2, 0.12], [0.36, -0.5], [-0.36, -0.5]]), 0.05, TEAM, { at: [0, 0.98, -0.3], rot: [1.05, 0, 0] }));
    head(b, [0, 0.98, 0.42], 0.36, SHELL);
    b.dome(0.4, TEAM, { at: [0, 1.08, 0.38], rot: [-0.22, 0, 0], scale: [1.02, 0.82, 1] }, 11, 3);
    b.ring(0.385, 0.05, CREAM, { at: [0, 1.09, 0.38], rot: [Math.PI / 2 - 0.22, 0, 0] }, 11, 3);
    b.moving(MOVE.tool, [-0.3, 0.7, 0.2], () => {
      b.tube(0.03, 0.03, 0.9, '#8fbf4d', { at: [-0.52, 0.72, 0.36], rot: [0.25, 0, 0.1] }, 4);
      b.ball(0.15, DEW, { at: [-0.56, 1.24, 0.48], scale: [1, 1.15, 1] }, 8, 5);
    });
  },
} satisfies Record<string, Draw>;

/** Kante eines Erdblocks: etwas kleiner als das Feld, damit Fugen die Blöcke zeigen. */
const EDGE = 2.94;

function pennant(b: GeoBuilder, x: number, z: number): void {
  b.tube(0.035, 0.045, 1.25, '#8a5a30', { at: [x, 0.62, z] }, 5);
  b.moving(MOVE.cloth, [x, 1.05, z], () => b.slab(polyShape([[0, 0.17], [0.5, 0], [0, -0.17]]), 0.04, TEAM, { at: [x, 1.06, z] }));
}
/** Wall aus Erdklumpen mit Teamring: der gemeinsame Rand aller Kammern. */
function rim(b: GeoBuilder): void {
  b.ring(1.22, 0.1, TEAM_DARK, { at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0] }, 18, 4);
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    b.ball(0.17 + (i % 3) * 0.035, i % 2 ? EARTH : '#93643f', { at: [Math.sin(a) * 1.32, 0.08, Math.cos(a) * 1.32], scale: [1, 0.8, 1] }, 6, 4);
  }
}
function mushroom(b: GeoBuilder, x: number, z: number, h: number, r: number, cap: Paint): void {
  b.lathe([[r * 0.42, 0], [r * 0.28, h * 0.4], [r * 0.32, h * 0.8]], CREAM, { at: [x, 0, z] }, 8);
  b.dome(r, cap, { at: [x, h * 0.72, z], scale: [1, 0.75, 1] }, 11, 4);
  b.tube(r * 0.98, r * 0.4, 0.06, '#e9d3b0', { at: [x, h * 0.7, z] }, 11);
  for (const [a, u] of [[0.4, 0.6], [2.4, 0.55], [4.4, 0.62], [0, 0]] as const) b.ball(r * 0.15, '#ffffff', { at: [x + Math.sin(a) * r * u, h * 0.72 + r * 0.75 * Math.sqrt(1 - u * u), z + Math.cos(a) * r * u], scale: [1, 0.5, 1] }, 6, 3);
}

export const ANT_STRUCTURE_SIZE = {
  koenigin: { side: 2.6, height: 2.1, round: true },
  kinderstube: { side: 2.7, height: 1.25, round: true },
  vorratskammer: { side: 2.7, height: 1.25, round: true },
  pilzgarten: { side: 2.7, height: 1.4, round: true },
  wachstube: { side: 2.7, height: 1.4, round: true },
  platz: { side: 2.6, height: 0.2, round: true },
  erde: { side: 3, height: 1.5 },
  stein: { side: 3, height: 1.7 },
  kruemel: { side: 1.8, height: 1.1, round: true },
  beere: { side: 2.4, height: 2, round: true },
} as const;

export const ANT_STRUCTURES = {
  /** Königin auf einem Blatt, mit Krone. */
  koenigin(b) {
    b.ball(1.35, LEAF, { at: [0, 0.05, 0], scale: [1, 0.07, 1.05] }, 14, 4);
    b.ring(1.28, 0.08, TEAM, { at: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1.05, 1] }, 18, 4);
    b.moving(MOVE.breathe, [0, 0, -0.5], () => {
      b.ball(0.68, SHELL, { at: [0, 0.68, -0.58], scale: [1, 0.86, 1.15] }, 14, 9);
      for (const [z, r] of [[-0.3, 0.63], [-0.62, 0.67], [-0.94, 0.54]] as const) b.ring(r, 0.06, z === -0.62 ? TEAM_LIGHT : TEAM, { at: [0, 0.68, z], scale: [1, 0.86, 1.4] }, 16, 4);
    });
    legs(b, 0.45, 0.85, 0.05);
    b.ball(0.36, SHELL_LIGHT, { at: [0, 0.66, 0.2] }, 10, 7);
    b.ring(0.33, 0.13, '#ffffff', { at: [0, 0.92, 0.36], rot: [Math.PI / 2 - 0.4, 0, 0] }, 12, 5);
    head(b, [0, 1.2, 0.52], 0.44, SHELL_LIGHT);
    b.group({ at: [0, 1.58, 0.44], rot: [-0.15, 0, 0] }, () => {
      b.tube(0.3, 0.25, 0.16, GOLD, { at: [0, 0.06, 0] }, 12, true);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.6;
        b.tube(0, 0.08, 0.2, GOLD, { at: [Math.sin(a) * 0.28, 0.2, Math.cos(a) * 0.28] }, 4);
      }
    });
  },
  /** Kinderstube: Eier in einer Blattwiege. */
  kinderstube(b) {
    rim(b);
    for (const [x, z, a] of [[-0.45, -0.3, 0.3], [0.5, -0.25, -0.5], [0, 0.45, 1.4]] as const) {
      b.ball(0.52, LEAF, { at: [x, 0.08, z], scale: [1.1, 0.24, 0.8], rot: [0, a, 0] }, 10, 4);
      for (const [dx, dz, t] of [[-0.18, 0, 0.3], [0.17, 0.06, -0.4], [0, -0.2, 0]] as const) b.ball(0.2, '#fffaf0', { at: [x + dx, 0.34, z + dz], scale: [0.85, 1.25, 0.85], rot: [t, 0, t] }, 9, 6);
    }
    b.ring(0.2, 0.04, TEAM, { at: [0, 0.34, 0.45], rot: [Math.PI / 2, 0, 0] }, 9, 4);
    pennant(b, -1.0, -0.85);
  },
  /** Vorratskammer: Eichelnäpfe voller Krümel und Körner. */
  vorratskammer(b) {
    rim(b);
    for (const [x, z, r, c] of [[-0.42, -0.3, 0.52, CRUMB], [0.55, -0.1, 0.44, '#e2584f'], [-0.05, 0.62, 0.38, '#f3d255']] as const) {
      b.lathe([[r * 0.5, 0], [r * 0.95, r * 0.3], [r, r * 0.8], [r * 0.86, r * 0.82], [r * 0.7, r * 0.6]], '#8f6236', { at: [x, 0, z] }, 12);
      for (let i = 0; i < 7; i += 1) {
        const a = i * 2.4;
        const d = r * 0.6 * Math.sqrt(i / 7);
        b.ball(r * 0.26, c, { at: [x + Math.sin(a) * d, r * (1.12 - i * 0.05), z + Math.cos(a) * d], rot: [a, a, 0], scale: [1, 0.85, 1.1] }, 6, 4);
      }
    }
    pennant(b, -1.0, -0.85);
  },
  pilzgarten(b) {
    rim(b);
    b.ball(1.1, '#a9c96b', { at: [0, 0.03, 0], scale: [1, 0.1, 1] }, 12, 4);
    mushroom(b, -0.4, -0.35, 1.15, 0.56, TEAM);
    mushroom(b, 0.52, -0.12, 0.85, 0.42, '#f0a04b');
    mushroom(b, -0.08, 0.62, 0.6, 0.34, TEAM_LIGHT);
    mushroom(b, 0.72, 0.6, 0.42, 0.22, '#f0a04b');
  },
  /** Wachstube: Schale mit Tautropfen, daneben Helm und Schild. */
  wachstube(b) {
    rim(b);
    b.lathe([[0.3, 0], [0.62, 0.22], [0.7, 0.5], [0.6, 0.5], [0.5, 0.3]], LEAF, { at: [-0.3, 0, -0.25] }, 12);
    for (const [x, y, z, r] of [[-0.5, 0.58, -0.3, 0.24], [-0.1, 0.56, -0.3, 0.22], [-0.3, 0.6, 0.02, 0.22], [-0.3, 0.88, -0.22, 0.22]] as const) {
      b.ball(r, DEW, { at: [x, y, z] }, 9, 6);
      b.ball(r * 0.35, '#ffffff', { at: [x + r * 0.35, y + r * 0.6, z + r * 0.45] }, 5, 3);
    }
    b.group({ at: [0.72, 0.42, 0.45], rot: [-0.5, 0.35, 0] }, () => {
      b.tube(0.44, 0.44, 0.09, CREAM, { rot: [Math.PI / 2, 0, 0] }, 14);
      b.tube(0.37, 0.37, 0.13, TEAM, { rot: [Math.PI / 2, 0, 0] }, 14);
      b.ball(0.12, GOLD, { at: [0, 0, 0.07], scale: [1, 1, 0.6] }, 7, 4);
    });
    b.dome(0.3, TEAM, { at: [-0.2, 0, 0.85] }, 10, 3);
    pennant(b, 0.85, -0.85);
  },
  /** Freier Raum: Kiesel im Kreis und vier Halme als Platzhalter. */
  platz(b) {
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      b.ball(0.11 + (i % 3) * 0.02, i % 2 ? '#e9d2a5' : '#d5b680', { at: [Math.sin(a) * 1.05, 0.05, Math.cos(a) * 1.05], scale: [1, 0.8, 1] }, 6, 4);
    }
    b.box(0.75, 0.05, 0.16, TEAM_LIGHT, { at: [0, 0.04, 0] });
    b.box(0.16, 0.05, 0.75, TEAM_LIGHT, { at: [0, 0.04, 0] });
  },
  /** Erdblock; die Krume obenauf nimmt die Farbe des Eintrags an (hell = hier lässt sich graben). */
  erde(b) {
    b.box(EDGE, 1.22, EDGE, EARTH, { at: [0, 0.61, 0] });
    b.box(EDGE + 0.05, 0.24, EDGE + 0.05, EARTH_DARK, { at: [0, 0.12, 0] });
    b.box(EDGE - 0.1, 0.12, EDGE - 0.1, TEAM, { at: [0, 1.27, 0] });
    for (const [x, z, r] of [[-0.9, -0.7, 0.3], [0.6, -0.95, 0.24], [0.95, 0.5, 0.32], [-0.45, 0.85, 0.27], [0.05, -0.1, 0.22]] as const) b.ball(r, TEAM_DARK, { at: [x, 1.3, z], scale: [1.2, 0.6, 1] }, 7, 4);
    for (const [x, y, s] of [[-0.9, 0.8, 0.13], [0.2, 0.5, 0.17], [0.95, 0.85, 0.11]] as const) {
      b.ball(s, '#b99b78', { at: [x, y, EDGE / 2], scale: [1.2, 0.8, 0.5] }, 6, 4);
      b.ball(s, '#b99b78', { at: [EDGE / 2, y, -x], scale: [0.5, 0.8, 1.2] }, 6, 4);
    }
  },
  stein(b) {
    b.box(EDGE, 0.9, EDGE, EARTH, { at: [0, 0.45, 0] });
    b.ball(1.35, '#a5a19b', { at: [-0.05, 0.85, 0], scale: [1.02, 0.62, 0.98] }, 8, 5);
    b.ball(0.6, '#bdb8b0', { at: [0.75, 1.05, 0.65], scale: [1, 0.8, 1] }, 7, 4);
    b.ball(0.45, '#8f8a84', { at: [-0.95, 1.05, 0.7], scale: [1, 0.8, 1] }, 7, 4);
  },
  /** Kuchenkrümel mit einem Zuckerstück. */
  kruemel(b) {
    for (const [x, y, z, r, c] of [[0, 0.38, 0, 0.5, CRUST], [0.45, 0.22, 0.25, 0.32, CRUMB], [-0.45, 0.24, 0.22, 0.34, CRUMB], [0.1, 0.24, 0.55, 0.28, CRUST], [-0.2, 0.25, -0.5, 0.34, CRUMB], [0.45, 0.22, -0.35, 0.3, CRUST], [0.02, 0.74, 0.05, 0.3, CRUMB]] as const) b.ball(r, c, { at: [x, y, z], scale: [1.05, 0.9, 1], rot: [x * 3, z * 4, 0] }, 7, 4);
    b.box(0.36, 0.36, 0.36, '#ffffff', { at: [0.3, 0.66, 0.36], rot: [0.3, 0.6, 0.2] });
    for (const [x, z] of [[0.85, 0.1], [-0.8, -0.15], [-0.55, 0.65], [0.3, -0.78]] as const) b.ball(0.09, CRUMB, { at: [x, 0.07, z] }, 5, 3);
  },
  /** Heruntergefallene Erdbeere. */
  beere(b) {
    b.group({ at: [0, 0.86, 0], rot: [0.5, 0.3, 0.25] }, () => {
      b.lathe([[0, -1.05], [0.42, -0.8], [0.82, -0.2], [0.92, 0.25], [0.72, 0.6], [0.3, 0.72], [0, 0.72]], '#e5404b', {}, 14);
      for (let i = 0; i < 18; i += 1) {
        const y = -0.7 + (i / 18) * 1.15;
        const a = i * 2.4;
        const r = y < -0.2 ? 0.82 + (y + 0.2) * 0.68 : 0.85 + (y + 0.2) * 0.12;
        b.ball(0.065, '#ffd98a', { at: [Math.sin(a) * r, y, Math.cos(a) * r], scale: [1, 1.4, 1] }, 5, 3);
      }
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.ball(0.32, LEAF, { at: [Math.sin(a) * 0.36, 0.74, Math.cos(a) * 0.36], scale: [0.5, 0.16, 1.2], rot: [0.3, a, 0] }, 7, 4);
      }
      b.tube(0.05, 0.07, 0.35, '#4f8f35', { at: [0, 0.9, 0], rot: [0.2, 0, 0.2] }, 6);
    });
  },
} satisfies Record<string, Draw>;

export type AntFigureId = keyof typeof ANT_FIGURES;
export type AntStructureId = keyof typeof ANT_STRUCTURES;
