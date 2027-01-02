/*
 * Die Questgeber im gezeichneten Stil: aufrechte Tiere mit den Gelenken der Spielfigur, deshalb bewegen sie sich wie sie
 * (stehen, winken, zeigen, nachdenken, jubeln). Maul bzw. Schnabel hängen an einem eigenen Gelenk und bewegen sich beim
 * Sprechen. Ein Haut-Netz je Figur wie bei den Kindern.
 */
import { DEFAULT_FIGURE } from '@brett-und-blatt/engine';
import { Group, SphereGeometry } from 'three';
import type { Figure3d } from '../build';
import { GEBER, type Geber, type GeberKey } from '../geber';
import { buildDrawnFigure } from './figur';
import { Face } from './gesicht';
import type { HumanRig } from './mensch';
import type { DrawnStyleId } from './stile';
import { joint, type Kit } from './teile';

const LEDER = '#6b4222';
const GOLD = '#d9a441';
const DUNKEL = '#1c1620';
const HOLZ = '#8a5a32';
const WEISS = '#f8f6ef';
const ORANGE = '#f29a2e';
const METALL = '#b9c0c9';

const VOGEL = new Set(['gans', 'ente', 'eule', 'spatz', 'specht', 'reiher', 'rabe']);

interface Maul {
  jaw: Group;
  rest: number;
  drop: number;
}

export interface GeberFigur extends Figure3d {
  /** 0 = Maul zu, 1 = weit offen. Nach `pose` aufrufen. */
  talk(open: number): void;
}

function geberRig(look: Geber, kit: Kit, root: Group, maul: { current?: Maul }): HumanRig {
  const S = kit.style;
  const art = look.art;
  const vogel = VOGEL.has(art);
  const { fell, bauch, kleid, farbe } = look;

  const langbein = art === 'reiher' ? 1.7 : art === 'gams' || art === 'hase' ? 1.1 : 1;
  const legLen = S.leg * 0.92 * langbein;
  const hipY = legLen + 0.12;
  const th = S.torso * (art === 'reiher' ? 0.9 : 1);
  const w = (S.width / 2) * (art === 'baer' ? 1.2 : art === 'reiher' ? 0.75 : art === 'maus' ? 0.85 : 1);
  const R = S.head * 0.86;

  const all = joint(root, 'all');
  const hips = joint(all, 'hips', 0, hipY, 0);
  const torso = joint(hips, 'body', 0, 0, 0);

  // Beine
  const half = legLen / 2;
  const legs = [] as unknown as [Group, Group];
  const knees = [] as unknown as [Group, Group];
  const beinFarbe = vogel ? (art === 'reiher' || art === 'rabe' ? '#8a8270' : ORANGE) : art === 'biene' ? DUNKEL : fell;
  const fussFarbe = art === 'maulwurf' || art === 'maus' ? '#e99aa8' : art === 'hase' ? bauch : art === 'gams' ? '#3a2a1c' : beinFarbe;
  const hose = kleid === 'latz' || kleid === 'anzug' ? farbe : null;
  for (const [i, s] of [-1, 1].entries()) {
    const side = i ? 'R' : 'L';
    const leg = (legs[i] = joint(hips, `leg${side}`, s * w * 0.46, 0, 0));
    const knee = (knees[i] = joint(leg, `shin${side}`, 0, -half, 0));
    const duenn = vogel || art === 'biene' || art === 'frosch';
    const dick = duenn ? S.limb * 0.24 : S.limb * 0.56;
    kit.capsule(leg, hose ?? (art === 'biene' ? DUNKEL : fell), hose ? Math.max(dick, S.limb * 0.5) : vogel ? S.limb * 0.42 : dick, half - 0.05, { at: [0, -half / 2, 0] });
    kit.capsule(knee, hose ?? beinFarbe, hose ? S.limb * 0.46 : duenn ? dick * 0.85 : dick * 0.82, half - 0.05, { at: [0, -half / 2, 0] });
    if (vogel) for (const t of [-1, 0, 1]) kit.capsule(knee, fussFarbe, 0.035, 0.16, { at: [t * 0.07, -half - 0.02, 0.09], rot: [Math.PI / 2, t * 0.5, 0] });
    else kit.egg(knee, fussFarbe, [S.limb * (art === 'frosch' ? 0.9 : 0.66), 0.1, S.limb * (art === 'frosch' || art === 'hase' ? 1.35 : 1)], { at: [0, -half - 0.02, 0.08] });
  }

  // Rumpf: unten rund, mit hellem Bauch
  const langHals = art === 'gans' || art === 'reiher';
  const koerper = kleid === 'jacke' || kleid === 'pulli' || kleid === 'streifen' || kleid === 'kittel' || kleid === 'anzug' ? farbe : fell;
  kit.tube(torso, koerper, w * 0.62, w * 0.98, th, { at: [0, th / 2, 0], scale: [1, 1, 0.82] });
  kit.egg(torso, koerper, [w * 0.62, 0.14, w * 0.52], { at: [0, th, 0] });
  kit.egg(torso, koerper, [w * 0.98, th * 0.28, w * 0.8], { at: [0, th * 0.08, 0] });
  const vorn = w * 0.66;
  if (koerper === fell) kit.egg(torso, bauch, [w * 0.62, th * 0.46, w * 0.34], { at: [0, th * 0.4, w * 0.54] });
  if (art === 'biene') for (const k of [0.2, 0.52]) kit.ring(torso, DUNKEL, w * (0.98 - 0.36 * k), 0.07, { at: [0, th * k, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.82, 1], bare: true });

  // Kleidung
  if (kleid === 'schuerze') {
    kit.box(torso, farbe, [w * 1.15, th * 0.95, 0.06], { at: [0, th * 0.3, vorn + 0.08] });
    kit.ring(torso, farbe, w * 0.9, 0.04, { at: [0, th * 0.42, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.84, 1] });
    for (const s of [-1, 1]) kit.box(torso, farbe, [0.05, th * 0.36, 0.05], { at: [s * w * 0.36, th * 0.88, vorn + 0.02], bare: true });
  }
  if (kleid === 'latz') {
    kit.egg(torso, farbe, [w * 1.01, th * 0.3, w * 0.84], { at: [0, th * 0.1, 0] });
    kit.box(torso, farbe, [w * 0.95, th * 0.5, 0.06], { at: [0, th * 0.42, vorn + 0.09] });
    for (const s of [-1, 1]) {
      kit.box(torso, farbe, [0.07, th * 0.45, 0.05], { at: [s * w * 0.34, th * 0.82, vorn + 0.01], bare: true });
      kit.egg(torso, GOLD, [0.04, 0.04, 0.03], { at: [s * w * 0.34, th * 0.64, vorn + 0.14], bare: true });
    }
  }
  if (kleid === 'weste') {
    for (const s of [-1, 1]) kit.box(torso, farbe, [w * 0.52, th * 0.72, 0.07], { at: [s * w * 0.5, th * 0.52, vorn + 0.05], rot: [0, s * 0.35, 0] });
    kit.egg(torso, farbe, [w * 0.86, th * 0.4, w * 0.6], { at: [0, th * 0.55, -w * 0.28] });
  }
  if (kleid === 'guertel') {
    kit.ring(torso, LEDER, w * 0.92, 0.07, { at: [0, th * 0.28, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.84, 1] });
    kit.box(torso, GOLD, [0.15, 0.13, 0.06], { at: [0, th * 0.28, w * 0.82] });
    for (const s of [-1, 1]) {
      kit.box(torso, farbe, [0.2, 0.22, 0.1], { at: [s * w * 0.72, th * 0.14, w * 0.56], rot: [0, s * 0.5, 0] });
      kit.capsule(torso, METALL, 0.025, 0.14, { at: [s * w * 0.74, th * 0.34, w * 0.6] });
    }
  }
  if (kleid === 'jacke') {
    kit.box(torso, shadeLight(farbe), [w * 0.4, th * 0.62, 0.05], { at: [0, th * 0.62, vorn + 0.03], bare: true });
    for (const k of [0.35, 0.55, 0.75]) kit.egg(torso, GOLD, [0.035, 0.035, 0.03], { at: [0, th * k, vorn + 0.09], bare: true });
  }
  if (kleid === 'streifen') for (const k of [0.18, 0.42, 0.66, 0.9]) kit.ring(torso, k > 0.5 && k < 0.7 ? GOLD : WEISS, w * (0.97 - 0.34 * k), 0.035, { at: [0, th * k, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.83, 1], bare: true });
  if (kleid === 'kittel') {
    kit.tube(torso, farbe, w * 0.98, w * 1.08, legLen * 0.6, { at: [0, -legLen * 0.26, 0], scale: [1, 1, 0.8] });
    kit.box(torso, '#9ec7e0', [w * 0.3, th * 0.5, 0.04], { at: [0, th * 0.74, vorn + 0.03], bare: true });
    for (const s of [-1, 1]) kit.box(torso, '#d8d4c8', [w * 0.3, th * 0.18, 0.05], { at: [s * w * 0.46, th * 0.16, vorn + 0.19], bare: true });
  }
  if (kleid === 'anzug') {
    kit.box(torso, WEISS, [w * 0.42, th * 0.55, 0.05], { at: [0, th * 0.72, vorn + 0.02], bare: true });
    kit.box(torso, '#2f4f8a', [0.08, th * 0.45, 0.05], { at: [0, th * 0.68, vorn + 0.06], bare: true });
    kit.box(torso, '#6e4a30', [w * 0.8, th * 0.3, 0.06], { at: [0, th * 0.28, vorn + 0.09] });
  }
  if (look.schal) {
    kit.ring(torso, look.schal, w * 0.56, 0.1, { at: [0, th * 1.02, 0], rot: [Math.PI / 2, 0, 0] });
    kit.box(torso, look.schal, [0.15, th * 0.6, 0.07], { at: [w * 0.28, th * 0.7, vorn + 0.12], rot: [0, 0, 0.12] });
  }
  if (look.tasche) {
    kit.box(torso, look.tasche, [0.28, 0.26, 0.13], { at: [w * 0.95, th * 0.08, w * 0.3] });
    kit.capsule(torso, look.tasche, 0.03, th * 1.05, { at: [w * 0.1, th * 0.55, vorn + 0.1], rot: [0, 0, 0.75] });
  }

  let cape: Group | null = null;
  if (kleid === 'umhang') {
    cape = joint(torso, 'cape', 0, th * 0.98, -w * 0.5);
    kit.tube(cape, farbe, w * 0.9, w * 1.45, th + legLen * 0.45, { at: [0, -(th + legLen * 0.45) / 2, -0.05], scale: [1, 1, 0.2] });
    kit.ring(torso, farbe, w * 0.6, 0.12, { at: [0, th * 0.98, 0], rot: [Math.PI / 2, 0, 0] });
    kit.egg(torso, GOLD, [0.06, 0.06, 0.04], { at: [0, th * 0.9, w * 0.72] });
  }

  schwanzUndRuecken(look, kit, torso, w, th);

  // Arme bzw. Flügel
  const arms = [] as unknown as [Group, Group];
  const elbows = [] as unknown as [Group, Group];
  const upper = th * 0.42;
  const hand = art === 'maulwurf' || art === 'maus' ? '#e99aa8' : art === 'gams' ? '#3a2a1c' : art === 'biene' ? DUNKEL : fell;
  const aermel = kleid === 'jacke' || kleid === 'pulli' || kleid === 'streifen' || kleid === 'kittel' || kleid === 'anzug' ? farbe : art === 'biene' ? DUNKEL : fell;
  for (const [i, s] of [-1, 1].entries()) {
    const side = i ? 'R' : 'L';
    const arm = (arms[i] = joint(torso, `arm${side}`, s * (w * 0.68 + S.limb * 0.4), th * 0.86, 0));
    const elbow = (elbows[i] = joint(arm, `foreArm${side}`, 0, -upper, 0));
    const duenn = art === 'biene' || art === 'frosch';
    kit.capsule(arm, aermel, S.limb * (duenn ? 0.28 : 0.5), upper - 0.06, { at: [0, -upper / 2, 0] });
    kit.capsule(elbow, aermel, S.limb * (duenn ? 0.25 : 0.44), upper - 0.1, { at: [0, -upper / 2, 0] });
    if (vogel) {
      // Flügel: eine breite Feder am Oberarm, drei Spitzen als Finger.
      kit.egg(arm, aermel, [0.09, upper * 0.75, 0.2], { at: [s * 0.04, -upper * 0.6, -0.03] });
      const spitze = art === 'gans' || art === 'reiher' ? '#d5d9de' : aermel;
      for (const k of [-1, 0, 1]) kit.egg(elbow, spitze, [0.045, 0.15, 0.06], { at: [s * 0.01, -upper - 0.08, k * 0.085], rot: [k * -0.3, 0, 0] });
    } else {
      kit.egg(elbow, hand, [S.hand, S.hand, S.hand * 0.9], { at: [0, -upper - S.hand * 0.6, 0] });
      kit.egg(elbow, hand, [S.hand * 0.38, S.hand * 0.5, S.hand * 0.38], { at: [-s * S.hand * 0.75, -upper - S.hand * 0.35, S.hand * 0.4] });
    }
  }
  ding(look, kit, elbows[0], -upper - S.hand * 0.7);

  // Kopf, bei Gans und Reiher auf langem Hals
  const hals = langHals ? (art === 'reiher' ? 0.42 : 0.3) : art === 'ente' || art === 'schildkroete' ? 0.1 : 0;
  if (hals) kit.capsule(torso, art === 'ente' && look.kleid === 'weste' ? '#2f7a4a' : fell, 0.13, hals + 0.14, { at: [0, th + hals / 2, 0.02] });
  if (hals && art === 'ente' && look.kleid === 'weste') kit.ring(torso, WEISS, 0.135, 0.03, { at: [0, th + 0.02, 0.02], rot: [Math.PI / 2, 0, 0] });
  const neck = joint(torso, 'neck', 0, th + 0.03 + hals, 0);
  const klein = art === 'gans' || art === 'reiher' ? 0.72 : art === 'ente' && look.kleid === 'weste' ? 0.82 : 1;
  const hr = R * klein;
  const head = joint(neck, 'head', 0, hr * 0.8, 0);
  const face = kopf(look, kit, head, hr, maul);
  hut(look, kit, head, hr);

  return { all, hips, torso, head, arms, elbows, legs, knees, cape, face, hipY };
}

const shadeLight = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.6);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')}`;
};

function schwanzUndRuecken(look: Geber, kit: Kit, torso: Group, w: number, th: number): void {
  const { art, fell, bauch } = look;
  const z = -w * 0.8;
  if (art === 'biber') {
    kit.egg(torso, '#4a3020', [w * 0.6, 0.07, 0.34], { at: [w * 0.55, -0.12, z - 0.24], rot: [-0.35, -0.5, 0] });
  } else if (art === 'eichhoernchen') {
    kit.egg(torso, fell, [0.24, 0.4, 0.22], { at: [0, th * 0.3, z - 0.22], rot: [-0.35, 0, 0] });
    kit.egg(torso, fell, [0.27, 0.34, 0.24], { at: [0, th * 0.95, z - 0.36], rot: [0.2, 0, 0] });
    kit.egg(torso, bauch, [0.15, 0.17, 0.14], { at: [0, th * 1.28, z - 0.26] });
  } else if (art === 'fuchs') {
    kit.egg(torso, fell, [0.2, 0.2, 0.42], { at: [w * 0.5, th * 0.05, z - 0.3], rot: [0.6, -0.4, 0] });
    kit.egg(torso, bauch, [0.13, 0.13, 0.17], { at: [w * 0.82, th * 0.34, z - 0.55], rot: [0.6, -0.4, 0] });
  } else if (art === 'maus' || art === 'hund' || art === 'katze') {
    const dicke = art === 'maus' ? 0.035 : 0.065;
    kit.capsule(torso, art === 'maus' ? '#e99aa8' : fell, dicke, 0.5, { at: [w * 0.55, th * 0.08, z - 0.2], rot: [-0.95, 0, -0.5] });
  } else if (art === 'otter') kit.cone(torso, fell, 0.19, 0.7, { at: [w * 0.4, -0.08, z - 0.26], rot: [-Math.PI / 2 - 0.25, 0, -0.3] });
  else if (art === 'hase' || art === 'gams' || art === 'murmel' || art === 'dachs' || art === 'baer') kit.egg(torso, art === 'hase' ? bauch : fell, [0.14, 0.14, 0.13], { at: [0, th * 0.08, z - 0.06] });
  else if (art === 'igel') {
    for (let i = 0; i < 22; i += 1) {
      const a = ((i % 6) / 5 - 0.5) * 2.4;
      const y = th * (0.1 + Math.floor(i / 6) * 0.3);
      kit.cone(torso, i % 2 ? '#5a4330' : fell, 0.08, 0.3, { at: [Math.sin(a) * w * 0.9, y, -Math.cos(a) * w * 0.82], rot: [-Math.PI / 2 + 0.5, -a, 0] });
    }
  } else if (art === 'schildkroete') {
    kit.egg(torso, '#7a5a2e', [w * 1.15, th * 0.62, w * 0.62], { at: [0, th * 0.45, z * 0.7] });
    kit.ring(torso, '#c9a85a', w * 0.62, 0.04, { at: [0, th * 0.45, z - 0.2] });
  } else if (art === 'biene') {
    for (const s of [-1, 1]) kit.egg(torso, '#e4f4fb', [w * 0.62, th * 0.42, 0.03], { at: [s * w * 1.05, th * 0.86, z], rot: [0, s * 0.35, s * 0.55] });
    kit.cone(torso, DUNKEL, 0.08, 0.22, { at: [0, 0, z - 0.1], rot: [-Math.PI / 2 - 0.4, 0, 0] });
  } else if (VOGEL.has(art)) {
    for (const k of [-1, 0, 1]) kit.egg(torso, fell, [0.07, 0.05, 0.24], { at: [k * 0.1, th * 0.06, z - 0.18], rot: [0.45, k * 0.3, 0] });
  }
}

/** Was die Figur in der linken Hand hält. */
function ding(look: Geber, kit: Kit, hand: Group, y: number): void {
  const d = look.ding;
  const at = (x: number, dy: number, z: number) => [x - 0.04, y + dy, z + 0.14] as const;
  if (d === 'loeffel') {
    kit.capsule(hand, HOLZ, 0.03, 0.34, { at: at(0, 0.12, 0) });
    kit.egg(hand, METALL, [0.09, 0.12, 0.035], { at: at(0, 0.36, 0) });
  } else if (d === 'holz') {
    for (const k of [0, 1]) kit.tube(hand, '#a5713a', 0.07, 0.07, 0.46, { at: at(0.02, k * 0.13, 0), rot: [0, 0, Math.PI / 2] });
  } else if (d === 'giesskanne') {
    kit.tube(hand, METALL, 0.13, 0.14, 0.24, { at: at(0, -0.1, 0) });
    kit.ring(hand, METALL, 0.1, 0.025, { at: at(0, 0.04, 0) });
    kit.capsule(hand, METALL, 0.03, 0.22, { at: at(-0.2, -0.04, 0), rot: [0, 0, 0.9] });
  } else if (d === 'sack' || d === 'korb') {
    kit.egg(hand, d === 'sack' ? '#e6d8b4' : '#b07a3a', [0.16, 0.17, 0.14], { at: at(0, -0.14, 0) });
    if (d === 'sack') kit.cone(hand, '#cdb98a', 0.08, 0.13, { at: at(0, 0.04, 0) });
    else kit.ring(hand, '#8a5a2e', 0.13, 0.025, { at: at(0, 0, 0) });
  } else if (d === 'laterne') {
    kit.box(hand, '#ffe27a', [0.15, 0.18, 0.15], { at: at(0, -0.12, 0) });
    for (const s of [-1, 1]) kit.box(hand, LEDER, [0.19, 0.04, 0.19], { at: at(0, -0.12 + s * 0.11, 0) });
    kit.ring(hand, LEDER, 0.06, 0.015, { at: at(0, 0.04, 0) });
  } else if (d === 'angel' || d === 'stab' || d === 'messlatte' || d === 'paddel') {
    const farbe = d === 'messlatte' ? '#f4ead0' : HOLZ;
    kit.capsule(hand, farbe, 0.028, d === 'angel' ? 1.5 : 1.15, { at: at(0, 0.18, 0) });
    if (d === 'paddel') kit.egg(hand, farbe, [0.12, 0.22, 0.035], { at: at(0, -0.46, 0) });
    if (d === 'stab') kit.ring(hand, farbe, 0.09, 0.028, { at: at(0.08, 0.8, 0) });
    if (d === 'messlatte') for (let i = 0; i < 4; i += 1) kit.box(hand, '#c0392b', [0.07, 0.08, 0.07], { at: at(0, -0.2 + i * 0.26, 0), bare: true });
  } else if (d === 'fernglas') {
    for (const s of [-1, 1]) kit.tube(hand, '#2b2622', 0.065, 0.08, 0.2, { at: at(s * 0.08, 0, 0), rot: [Math.PI / 2, 0, 0] });
  } else if (d === 'schluessel') {
    kit.ring(hand, GOLD, 0.1, 0.022, { at: at(0, -0.06, 0) });
    for (const x of [-0.05, 0.05]) kit.box(hand, METALL, [0.035, 0.2, 0.03], { at: at(x, -0.24, 0), rot: [0, 0, x * 3] });
  } else if (d === 'briefe' || d === 'karte' || d === 'rolle') {
    if (d === 'rolle') kit.tube(hand, '#f4e4bc', 0.06, 0.06, 0.4, { at: at(0, 0, 0), rot: [0, 0, Math.PI / 2 - 0.4] });
    else {
      kit.box(hand, d === 'karte' ? '#f4e4bc' : WEISS, [0.3, 0.24, 0.03], { at: at(0, 0.02, 0), rot: [0, 0, 0.2] });
      kit.egg(hand, '#c0392b', [0.035, 0.035, 0.02], { at: at(0, 0.02, 0.02), bare: true });
    }
  } else if (d === 'lineal') {
    kit.box(hand, '#e0a44a', [0.1, 0.62, 0.03], { at: at(0, 0.14, 0), rot: [0, 0, 0.3] });
  } else if (d === 'glocke') {
    kit.cone(hand, GOLD, 0.12, 0.2, { at: at(0, -0.14, 0) });
    kit.ring(hand, GOLD, 0.05, 0.018, { at: at(0, -0.02, 0) });
  } else if (d === 'paket') {
    kit.box(hand, '#c9984e', [0.3, 0.24, 0.24], { at: at(0, 0, 0) });
    kit.box(hand, LEDER, [0.32, 0.04, 0.26], { at: at(0, 0, 0), bare: true });
  } else if (d === 'kolben') {
    kit.egg(hand, '#7fd0f0', [0.1, 0.1, 0.1], { at: at(0, -0.04, 0) });
    kit.tube(hand, '#dff1f7', 0.035, 0.035, 0.16, { at: at(0, 0.1, 0) });
  } else if (d === 'lupe') {
    kit.ring(hand, GOLD, 0.11, 0.028, { at: at(0, 0.18, 0) });
    kit.egg(hand, '#a8e0c8', [0.09, 0.09, 0.015], { at: at(0, 0.18, 0), bare: true });
    kit.capsule(hand, LEDER, 0.028, 0.14, { at: at(0, -0.02, 0) });
  }
}

/** Kopf mit Ohren, Schnauze bzw. Schnabel, Maul zum Sprechen und gezeichnetem Gesicht. */
function kopf(look: Geber, kit: Kit, head: Group, R: number, maul: { current?: Maul }): Face {
  const { art, fell, bauch } = look;
  const r = [R * (art === 'frosch' ? 1.14 : 1), R * (art === 'frosch' ? 0.8 : 0.92), R * 0.88] as const;
  const vorn = r[2];
  const kopfFarbe = art === 'dachs' || art === 'gams' ? (art === 'dachs' ? '#eeeae4' : fell) : art === 'ente' && look.kleid === 'weste' ? '#2f7a4a' : art === 'specht' ? '#f4f1e6' : art === 'biene' ? '#f8cc3a' : fell;
  kit.egg(head, kopfFarbe, [...r]);

  // Zeichnungen
  if (art === 'dachs') for (const s of [-1, 1]) kit.egg(head, fell, [R * 0.25, R * 0.62, R * 0.62], { at: [s * R * 0.47, R * 0.22, R * 0.4], bare: true });
  if (art === 'eule') for (const s of [-1, 1]) kit.egg(head, bauch, [R * 0.46, R * 0.48, R * 0.16], { at: [s * R * 0.37, R * 0.06, vorn * 0.66], bare: true });
  if (art === 'fuchs' || art === 'katze' || art === 'hund' || art === 'otter' || art === 'murmel' || art === 'hase') for (const s of [-1, 1]) kit.egg(head, bauch, [R * 0.34, R * 0.28, R * 0.2], { at: [s * R * 0.42, -R * 0.4, vorn * 0.68], bare: true });
  if (art === 'gams') for (const s of [-1, 1]) kit.egg(head, '#3a2a1c', [R * 0.1, R * 0.5, R * 0.12], { at: [s * R * 0.42, R * 0.05, vorn * 0.84], rot: [0, 0, s * 0.35], bare: true });
  if (art === 'specht') {
    kit.egg(head, '#d8342a', [R * 0.72, R * 0.36, R * 0.72], { at: [0, R * 0.72, -R * 0.05] });
    for (const s of [-1, 1]) kit.egg(head, fell, [R * 0.2, R * 0.5, R * 0.6], { at: [s * R * 0.82, R * 0.05, -R * 0.1], bare: true });
  }
  if (art === 'spatz') kit.egg(head, '#8a5522', [R * 0.82, R * 0.36, R * 0.78], { at: [0, R * 0.66, -R * 0.08] });
  if (art === 'reiher') for (const s of [-1, 1]) kit.egg(head, '#2b2b36', [R * 0.12, R * 0.16, R * 0.75], { at: [s * R * 0.55, R * 0.62, -R * 0.35], rot: [0.3, 0, 0] });

  // Ohren, Hörner, Fühler
  for (const s of [-1, 1]) {
    if (art === 'baer' || art === 'biber' || art === 'otter' || art === 'murmel' || art === 'dachs') {
      const k = art === 'baer' ? 0.32 : 0.22;
      kit.egg(head, art === 'dachs' ? '#2b2622' : fell, [R * k, R * k, R * 0.14], { at: [s * R * 0.72, R * 0.72, -R * 0.1] });
      kit.egg(head, bauch, [R * k * 0.55, R * k * 0.55, R * 0.06], { at: [s * R * 0.72, R * 0.72, R * 0.04], bare: true });
    } else if (art === 'maus') {
      kit.egg(head, fell, [R * 0.55, R * 0.55, R * 0.1], { at: [s * R * 0.88, R * 0.82, -R * 0.1] });
      kit.egg(head, '#f0a6b4', [R * 0.36, R * 0.36, R * 0.06], { at: [s * R * 0.88, R * 0.82, R * 0.0], bare: true });
    } else if (art === 'fuchs' || art === 'katze' || art === 'eichhoernchen') {
      kit.cone(head, fell, R * 0.3, R * 0.72, { at: [s * R * 0.64, R * 0.95, -R * 0.1], rot: [0, 0, -s * 0.38] });
      kit.cone(head, art === 'eichhoernchen' ? '#8a3a1e' : '#3a2a1c', R * 0.13, R * 0.3, { at: [s * R * 0.76, R * 1.24, -R * 0.1], rot: [0, 0, -s * 0.38], bare: true });
    } else if (art === 'hase') {
      kit.capsule(head, fell, R * 0.17, R * 1.0, { at: [s * R * 0.4, R * 1.4, -R * 0.15], rot: [0, 0, -s * 0.16] });
      kit.capsule(head, '#eaa8b0', R * 0.08, R * 0.75, { at: [s * R * 0.4, R * 1.4, -R * 0.01], rot: [0, 0, -s * 0.16], bare: true });
    } else if (art === 'hund') kit.egg(head, '#9a5a22', [R * 0.22, R * 0.6, R * 0.34], { at: [s * R * 0.98, -R * 0.02, -R * 0.05], rot: [0, 0, s * 0.22] });
    else if (art === 'gams') {
      kit.cone(head, fell, R * 0.2, R * 0.55, { at: [s * R * 0.92, R * 0.42, -R * 0.1], rot: [0, 0, -s * 1.15] });
      kit.capsule(head, '#2b2622', R * 0.08, R * 0.6, { at: [s * R * 0.3, R * 1.2, -R * 0.1] });
      kit.capsule(head, '#2b2622', R * 0.07, R * 0.22, { at: [s * R * 0.32, R * 1.55, -R * 0.24], rot: [-1, 0, 0] });
    } else if (art === 'eule') kit.cone(head, fell, R * 0.2, R * 0.55, { at: [s * R * 0.68, R * 0.9, -R * 0.1], rot: [0, 0, -s * 0.6] });
    else if (art === 'igel') kit.egg(head, fell, [R * 0.2, R * 0.2, R * 0.12], { at: [s * R * 0.76, R * 0.56, R * 0.05] });
    else if (art === 'biene') {
      kit.capsule(head, DUNKEL, R * 0.045, R * 0.6, { at: [s * R * 0.34, R * 1.18, 0], rot: [0, 0, -s * 0.35] });
      kit.egg(head, DUNKEL, [R * 0.12, R * 0.12, R * 0.12], { at: [s * R * 0.46, R * 1.5, 0] });
    } else if (art === 'frosch') kit.egg(head, fell, [R * 0.34, R * 0.3, R * 0.3], { at: [s * R * 0.56, R * 0.66, R * 0.16] });
  }
  if (art === 'igel') for (let i = 0; i < 26; i += 1) {
    const ring = Math.floor(i / 9);
    const a = ((i % 9) / 8 - 0.5) * (3.4 + ring * 0.6);
    const hoch = 0.95 - ring * 0.34;
    kit.cone(head, i % 2 ? '#4a3524' : fell, R * 0.16, R * 0.55, { at: [Math.sin(a) * R * hoch, R * (0.86 - ring * 0.22) + Math.cos(a) * R * 0.14, -R * (0.12 + ring * 0.34)], rot: [-0.7 - ring * 0.35, 0, -Math.sin(a) * 1.1] });
  }

  // Schnauze bzw. Schnabel mit Unterkiefer
  const jaw = joint(head, 'jaw', 0, -R * 0.5, vorn * 0.7);
  const lippe = (color: string, rx: number, rz: number, z: number) => {
    kit.egg(jaw, color, [R * rx, R * 0.13, R * rz], { at: [0, -R * 0.04, z] });
    kit.egg(jaw, '#d8606a', [R * rx * 0.6, R * 0.03, R * rz * 0.6], { at: [0, R * 0.08, z], bare: true });
  };
  // Dunkler Rachen, sichtbar sobald der Kiefer sinkt.
  kit.egg(head, '#4a1620', [R * 0.22, R * 0.16, R * 0.12], { at: [0, -R * 0.52, vorn * 0.72], bare: true });

  if (VOGEL.has(art)) {
    const [farbe, lang, breit] = art === 'gans' || art === 'ente' ? ([ORANGE, 0.72, 0.46] as const) : art === 'eule' ? ([ORANGE, 0.46, 0.26] as const) : art === 'spatz' ? (['#e8a028', 0.52, 0.34] as const) : art === 'rabe' ? (['#55555f', 0.9, 0.34] as const) : art === 'reiher' ? (['#e8b030', 1.3, 0.2] as const) : (['#d8a040', 1.05, 0.2] as const);
    kit.cone(head, farbe, R * breit, R * lang, { at: [0, -R * 0.28, vorn * 0.82 + (R * lang) / 2], rot: [Math.PI / 2, 0, 0], scale: [1.15, 1, 0.55] });
    kit.cone(jaw, farbe, R * breit * 0.8, R * lang * 0.82, { at: [0, R * 0.06, vorn * 0.18 + (R * lang * 0.8) / 2], rot: [Math.PI / 2, 0, 0], scale: [1.1, 1, 0.4] });
  } else if (art === 'frosch' || art === 'schildkroete') {
    kit.egg(head, kopfFarbe, [R * 0.62, R * 0.16, R * 0.28], { at: [0, -R * 0.38, vorn * 0.74] });
    for (const s of [-1, 1]) kit.egg(head, DUNKEL, [R * 0.04, R * 0.035, R * 0.03], { at: [s * R * 0.14, -R * 0.3, vorn * 1.04], bare: true });
    lippe(bauch, 0.56, 0.26, R * 0.06);
  } else if (art === 'biene') {
    lippe('#f8d860', 0.26, 0.14, R * 0.14);
  } else if (art === 'maulwurf') {
    kit.egg(head, '#f08a9c', [R * 0.3, R * 0.24, R * 0.42], { at: [0, -R * 0.2, vorn * 1.02] });
    lippe(fell, 0.32, 0.22, R * 0.08);
  } else {
    const lang = art === 'fuchs' || art === 'gams' || art === 'hund' ? 0.44 : art === 'maus' || art === 'igel' || art === 'dachs' ? 0.38 : 0.26;
    const maulFarbe = art === 'dachs' ? '#eeeae4' : bauch;
    kit.egg(head, maulFarbe, [R * 0.42, R * 0.24, R * lang], { at: [0, -R * 0.29, vorn * 0.82] });
    kit.egg(head, art === 'hase' || art === 'maus' ? '#c86a78' : DUNKEL, [R * 0.14, R * 0.1, R * 0.09], { at: [0, -R * 0.16, vorn * 0.82 + R * lang - 0.02] });
    lippe(maulFarbe, 0.3, lang * 0.72, R * 0.14);
    const zaehne = art === 'biber' ? 0.2 : art === 'hase' || art === 'murmel' || art === 'eichhoernchen' ? 0.11 : 0;
    if (zaehne) for (const s of [-1, 1]) kit.box(head, '#fbf6e2', [R * 0.11, R * zaehne * 1.3, R * 0.05], { at: [s * R * 0.064, -R * (0.5 + zaehne * 0.4), vorn * 0.82 + R * lang * 0.82] });
    if (art === 'katze' || art === 'otter' || art === 'maus') for (const s of [-1, 1]) for (const k of [-0.1, 0.1]) kit.box(head, '#4a403a', [R * 0.55, R * 0.018, R * 0.018], { at: [s * R * 0.66, -R * (0.3 + k), vorn * 0.86], rot: [0, s * 0.35, s * k], bare: true });
  }
  maul.current = { jaw, rest: -R * 0.5, drop: R * 0.18 };

  const iris = art === 'fuchs' || art === 'katze' ? '#3f8f5a' : art === 'eule' ? '#d8871e' : art === 'gans' || art === 'reiher' ? '#2f6fb8' : '#5a3a1a';
  const face = new Face(head, { iris, brow: art === 'rabe' || art === 'maulwurf' ? '#c8c6d0' : '#3a2a1c', lashes: false, animal: true, noMouth: true }, [...r], R * 1.72);
  if (look.brille) {
    for (const s of [-1, 1]) kit.ring(head, art === 'maulwurf' ? GOLD : '#3a2a1c', R * 0.25, 0.022, { at: [s * R * 0.35, R * 0.02, vorn + 0.05], bare: true });
    kit.box(head, '#3a2a1c', [R * 0.2, 0.03, 0.02], { at: [0, R * 0.05, vorn + 0.06], bare: true });
  }
  return face;
}

function hut(look: Geber, kit: Kit, head: Group, R: number): void {
  const { hut: form, hutFarbe: c } = look;
  const brim = (color: string, r: number, y: number) => kit.tube(head, color, R * r, R * r, R * 0.09, { at: [0, R * y, -R * 0.04] });
  const dome = (color: string, y: number, k: number) => {
    const cap = new SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
    kit.add(head, color, cap.scale(R * k, R * k * 0.82, R * k * 0.93), { rot: [-0.22, 0, 0], at: [0, R * y, -R * 0.06] });
  };
  if (form === 'bauhelm') {
    dome(c, 0.5, 0.9);
    brim(c, 1.02, 0.66);
    kit.box(head, c, [R * 0.18, R * 0.12, R * 1.2], { at: [0, R * 1.2, -R * 0.1] });
  } else if (form === 'kochmuetze') {
    kit.tube(head, c, R * 0.55, R * 0.5, R * 0.55, { at: [0, R * 1.05, -R * 0.05] });
    for (const [x, z] of [[0, 0], [-0.36, 0], [0.36, 0], [0, -0.3], [0, 0.25]] as const) kit.egg(head, c, [R * 0.38, R * 0.3, R * 0.38], { at: [R * x, R * 1.4, R * z] });
  } else if (form === 'strohhut' || form === 'filzhut') {
    brim(c, form === 'strohhut' ? 1.4 : 1.22, 0.7);
    dome(c, 0.7, 0.72);
    kit.ring(head, form === 'strohhut' ? '#8a5a2e' : '#3a2a1c', R * 0.7, R * 0.06, { at: [0, R * 0.8, -R * 0.05], rot: [Math.PI / 2 - 0.22, 0, 0] });
  } else if (form === 'schirmmuetze' || form === 'kapitaen') {
    dome(c, 0.6, 0.9);
    kit.egg(head, form === 'kapitaen' ? DUNKEL : c, [R * 0.62, R * 0.06, R * 0.42], { at: [0, R * 0.72, R * 0.72], rot: [0.18, 0, 0] });
    if (form === 'kapitaen') kit.egg(head, GOLD, [R * 0.15, R * 0.15, R * 0.06], { at: [0, R * 0.95, R * 0.72], bare: true });
  } else if (form === 'zylinder') {
    brim(c, 1.0, 0.74);
    kit.tube(head, c, R * 0.6, R * 0.55, R * 0.9, { at: [0, R * 1.22, -R * 0.06] });
    kit.ring(head, '#6e2a2a', R * 0.57, R * 0.06, { at: [0, R * 0.9, -R * 0.06], rot: [Math.PI / 2, 0, 0] });
  } else if (form === 'kopftuch') {
    dome(c, 0.28, 1.08);
    kit.cone(head, c, R * 0.25, R * 0.6, { at: [0, R * 0.1, -R * 1.0], rot: [-2.4, 0, 0] });
  } else if (form === 'stirnband') kit.ring(head, c, R * 0.93, R * 0.09, { at: [0, R * 0.56, 0], rot: [Math.PI / 2 - 0.2, 0, 0] });
}


/** Die Figur eines Questgebers; dieselben Clips wie bei den Kindern, dazu `talk`. */
export function buildGeberFigure(who: GeberKey | Geber, style: DrawnStyleId = 'sticker', grob = false): GeberFigur {
  const look: Geber = typeof who === 'string' ? GEBER[who] : who;
  const maul: { current?: Maul } = {};
  const figure = buildDrawnFigure(DEFAULT_FIGURE, style, { who: 'person', grob }, (kit, holder) => geberRig(look, kit, holder, maul));
  return {
    ...figure,
    talk(open: number) {
      const m = maul.current;
      if (!m) return;
      const k = Math.min(1, Math.max(0, open));
      m.jaw.position.y = m.rest - k * m.drop;
      m.jaw.rotation.x = k * 0.42;
    },
  };
}
