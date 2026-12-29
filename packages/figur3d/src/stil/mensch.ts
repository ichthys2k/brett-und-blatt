/*
 * Die eigene Figur in einem gezeichneten Stil: gebaut aus derselben gespeicherten Beschreibung wie die Klötzchen (sie wird
 * nicht verändert), mittelalterlich gekleidet. Maße in Metern; Blick nach +z, Füße auf 0.
 */
import { FIGURE_COLORS, FIGURE_HAIR_COLORS, FIGURE_SKIN, type FigureHead, type FigureSpec } from '@brett-und-blatt/engine';
import { Color, Group, SphereGeometry } from 'three';
import { Face } from './gesicht';
import { joint, type Kit, type Put } from './teile';

export interface HumanRig {
  all: Group;
  hips: Group;
  torso: Group;
  head: Group;
  arms: [Group, Group];
  elbows: [Group, Group];
  legs: [Group, Group];
  knees: [Group, Group];
  cape: Group | null;
  face: Face;
  /** Höhe der Hüfte in Ruhe. */
  hipY: number;
}

const colour = (i: number) => FIGURE_COLORS[i] ?? '#3b82d8';
const shade = (hex: string, k: number) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;

/** Fell der Fabelköpfe (wie bei den Klötzchen). */
const HEAD_FUR: Readonly<Record<Exclude<FigureHead, 'mensch'>, string>> = { fuchs: '#e8823a', baer: '#8a5a3b', hase: '#d8cfc4', katze: '#e0a050', drache: '#4f9a5a' };

export interface HumanOptions {
  head?: FigureHead;
  /** Uhrwerk-Bot: Aufziehschlüssel auf dem Rücken. */
  bot?: boolean;
}

export function buildHuman(spec: FigureSpec, kit: Kit, root: Group, options: HumanOptions = {}): HumanRig {
  const S = kit.style;
  const beast = options.head && options.head !== 'mensch' ? options.head : null;
  const skin = beast ? HEAD_FUR[beast] : (FIGURE_SKIN[spec.skin] ?? '#e8b48a');
  const hair = FIGURE_HAIR_COLORS[spec.hair.color] ?? '#4a2e1e';
  const top = spec.top.form;
  const bottom = spec.bottom.form;
  const main = S.dusk ? shade(colour(spec.top.color), 0.45) : colour(spec.top.color);
  const trim = S.dusk ? '#5fe3ff' : top === 'narrenwams' ? '#f2c84b' : '#e9ddc0';
  const pants = S.dusk ? shade(colour(spec.bottom.color), 0.4) : colour(spec.bottom.color);
  const shoe = spec.shoes.form === 'keine' ? skin : spec.shoes.form === 'turnschuh' ? '#8a5a32' : colour(spec.shoes.color);
  const leather = '#6b4222';
  const metal = '#b9c0c9';

  const legLen = S.leg * (spec.build === 'gross' ? 1.1 : spec.build === 'klein' ? 0.85 : 1);
  const headR = S.head * (spec.build === 'gross' ? 0.92 : spec.build === 'klein' ? 1.06 : 1);
  const hipY = legLen + 0.12;
  const th = S.torso;
  const w = S.width / 2;

  const all = joint(root, 'all');
  const hips = joint(all, 'hips', 0, hipY, 0);
  const torso = joint(hips, 'body', 0, 0, 0);

  const legs = [] as unknown as [Group, Group];
  const knees = [] as unknown as [Group, Group];
  const half = legLen / 2;
  for (const [i, s] of [-1, 1].entries()) {
    const side = i ? 'R' : 'L';
    const leg = (legs[i] = joint(hips, `leg${side}`, s * w * 0.48, 0, 0));
    const knee = (knees[i] = joint(leg, `shin${side}`, 0, -half, 0));
    const thigh = bottom === 'narrenbeine' && i ? trim : pants;
    kit.capsule(leg, thigh, S.limb * 0.56, half - 0.04, { at: [0, -half / 2, 0] });
    if (bottom === 'pluderhose') kit.egg(leg, thigh, [S.limb * 0.85, half * 0.55, S.limb * 0.85], { at: [0, -half * 0.4, 0] });
    kit.capsule(knee, bottom === 'kurz' || bottom === 'rock' ? skin : thigh, S.limb * 0.46, half - 0.06, { at: [0, -half / 2, 0] });
    const boot = spec.shoes.form === 'stiefel' || spec.shoes.form === 'stulpenstiefel';
    if (boot) kit.tube(knee, shoe, S.limb * 0.6, S.limb * 0.56, half * 0.6, { at: [0, -half * 0.68, 0] });
    if (spec.shoes.form === 'stulpenstiefel') kit.ring(knee, shade(shoe, 1.35), S.limb * 0.6, 0.035, { at: [0, -half * 0.38, 0], rot: [Math.PI / 2, 0, 0] });
    kit.egg(knee, shoe, [S.limb * 0.66, 0.11, S.limb * 1.02], { at: [0, -half - 0.02, 0.07] });
    if (spec.shoes.form === 'schnabelschuhe') kit.cone(knee, shoe, 0.07, 0.26, { at: [0, -half, S.limb + 0.12], rot: [Math.PI / 2, 0, 0] });
  }

  // Rumpf: Tunika mit Gürtel; je nach Oberteil anders geschnitten
  const long = top === 'kleid' || top === 'magierrobe' || top === 'kapuzenmantel';
  const body = top === 'ruestung' ? metal : top === 'lederwams' ? leather : main;
  kit.tube(torso, body, w * 0.72, w * 0.95, th, { at: [0, th / 2, 0], scale: [1, 1, 0.74] });
  kit.egg(torso, body, [w * 0.72, 0.13, w * 0.53], { at: [0, th, 0] });
  const hem = long ? Math.min(legLen * 0.82, th) : legLen * 0.26;
  const skirt = long || bottom === 'rock';
  kit.tube(torso, bottom === 'rock' && !long ? pants : body, w * 0.93, w * (skirt ? 1.4 : 1.05), hem, { at: [0, -hem / 2 + 0.04, 0], scale: [1, 1, 0.76] });
  kit.ring(torso, leather, w * 0.92, 0.05, { at: [0, 0.1, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.74, 1] });
  kit.box(torso, '#d9a441', [0.13, 0.11, 0.06], { at: [0, 0.1, w * 0.7] });
  const front = w * 0.66;
  if (top === 'lederwams') for (const s of [-1, 1]) kit.box(torso, trim, [0.06, th * 0.6, 0.05], { at: [s * 0.07, th * 0.6, front], bare: true });
  if (top === 'wappenrock') {
    kit.box(torso, trim, [w * 0.85, th * 1.05, 0.05], { at: [0, th * 0.45, front + 0.03] });
    kit.egg(torso, main, [0.1, 0.12, 0.03], { at: [0, th * 0.6, front + 0.07], bare: true });
  }
  if (top === 'ringel') for (const k of [0.3, 0.55, 0.8]) kit.ring(torso, trim, w * (0.95 - 0.23 * k), 0.028, { at: [0, th * k, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.74, 1], bare: true });
  if (top === 'tshirt' || top === 'pulli' || top === 'kleid') kit.ring(torso, trim, w * 0.42, 0.035, { at: [0, th * 1.06, 0], rot: [Math.PI / 2, 0, 0] });
  if (top === 'narrenwams') kit.box(torso, '#f2c84b', [w * 0.7, th * 0.9, 0.05], { at: [w * 0.34, th * 0.5, front], bare: true });
  if (bottom === 'latz') {
    kit.box(torso, leather, [w * 1.1, th * 0.55, 0.05], { at: [0, th * 0.36, front + 0.02] });
    kit.box(torso, leather, [w * 1.3, legLen * 0.34, 0.05], { at: [0, -legLen * 0.15, front + 0.03] });
  }

  const arms = [] as unknown as [Group, Group];
  const elbows = [] as unknown as [Group, Group];
  const upper = th * 0.42;
  for (const [i, s] of [-1, 1].entries()) {
    const side = i ? 'R' : 'L';
    const arm = (arms[i] = joint(torso, `arm${side}`, s * (w * 0.72 + S.limb * 0.5), th * 0.9, 0));
    const elbow = (elbows[i] = joint(arm, `foreArm${side}`, 0, -upper, 0));
    const sleeve = top === 'ruestung' ? metal : top === 'lederwams' || top === 'wappenrock' ? main : top === 'narrenwams' && i ? '#f2c84b' : body;
    kit.capsule(arm, sleeve, S.limb * 0.5, upper - 0.06, { at: [0, -upper / 2, 0] });
    kit.capsule(elbow, sleeve, S.limb * (long ? 0.56 : 0.44), upper - 0.1, { at: [0, -upper / 2, 0] });
    kit.ring(elbow, S.dusk ? trim : leather, S.limb * 0.44, 0.035, { at: [0, -upper * 0.82, 0], rot: [Math.PI / 2, 0, 0] });
    kit.egg(elbow, skin, [S.hand, S.hand, S.hand * 0.9], { at: [0, -upper - S.hand * 0.6, 0] });
    kit.egg(elbow, skin, [S.hand * 0.38, S.hand * 0.5, S.hand * 0.38], { at: [-s * S.hand * 0.75, -upper - S.hand * 0.35, S.hand * 0.4] });
    if (top === 'ruestung') kit.egg(arm, metal, [S.limb * 0.8, S.limb * 0.62, S.limb * 0.8], { at: [0, -0.02, 0] });
  }

  // Kopf
  const neck = joint(torso, 'neck', 0, th + 0.03, 0);
  const head = joint(neck, 'head', 0, headR * 0.84, 0);
  const r = [headR, headR * 0.92, headR * 0.88] as const;
  kit.egg(head, skin, r);
  if (beast) {
    animalHead(kit, head, beast, headR, r);
    if (spec.hat.form !== 'keine') hairAndHat({ ...spec, hair: { ...spec.hair, form: 'keine' } }, kit, head, headR, hair, S.dusk);
  } else {
    for (const s of [-1, 1]) {
      kit.egg(head, skin, [headR * 0.12, headR * 0.2, headR * 0.12], { at: [s * headR * 0.98, -headR * 0.08, 0] });
      if (spec.ears === 'spitz') kit.cone(head, skin, headR * 0.1, headR * 0.42, { at: [s * headR * 1.1, headR * 0.14, 0], rot: [0, 0, -s * 0.8] });
    }
    kit.egg(head, shade(skin, 0.9), [headR * 0.1, headR * 0.085, headR * 0.09], { at: [0, -headR * 0.2, r[2] * 0.98] });
    hairAndHat(spec, kit, head, headR, hair, S.dusk);
  }
  if (options.bot) {
    const brass = '#d9a441';
    kit.tube(torso, brass, 0.035, 0.035, 0.3, { at: [0, th * 0.55, -w * 0.72 - 0.12], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) kit.ring(torso, brass, 0.1, 0.035, { at: [s * 0.11, th * 0.55, -w * 0.72 - 0.28] });
  }
  const iris = ['#2f6fb8', '#5a3a1a', '#2f7d4a'][(spec.skin + spec.hair.color) % 3]!;
  const lashed = spec.hair.form === 'lang' || spec.hair.form === 'zoepfe' || spec.hair.form === 'zopf';
  const face = new Face(head, { iris: S.dusk ? '#7c5cff' : iris, brow: beast ? '#2b2622' : shade(hair, 0.8), lashes: !beast && lashed, animal: !!beast, eyes: spec.eyes, brows: spec.brows, mouth: spec.mouth, skin }, r, headR * 1.72);
  glasses(kit, head, spec.glasses.form, colour(spec.glasses.color), headR * 0.34, headR * 0.02, r[2] + 0.05, headR * 0.23);

  // Extras
  let cape: Group | null = null;
  const x = colour(spec.extra.color);
  const extra = spec.extra.form;
  if (extra === 'umhang' || top === 'kapuzenmantel' || top === 'magierrobe') {
    cape = joint(torso, 'cape', 0, th * 0.98, -w * 0.55);
    kit.tube(cape, extra === 'umhang' ? x : shade(main, 0.75), w * 0.85, w * 1.35, th + legLen * 0.5, { at: [0, -(th + legLen * 0.5) / 2, -0.05], scale: [1, 1, 0.16] });
  }
  if (extra === 'schal' || extra === 'halskrause') kit.ring(torso, extra === 'schal' ? x : '#f4f1e6', w * 0.5, extra === 'schal' ? 0.09 : 0.12, { at: [0, th * 1.02, 0], rot: [Math.PI / 2, 0, 0] });
  if (extra === 'rucksack') kit.egg(torso, x, [w * 0.7, th * 0.4, w * 0.45], { at: [0, th * 0.52, -w * 0.9] });
  if (extra === 'amulett') kit.egg(torso, '#d9a441', [0.09, 0.09, 0.04], { at: [0, th * 0.66, front + 0.09] });
  if (extra === 'fluegel' || extra === 'drachenfluegel') for (const s of [-1, 1]) kit.cone(torso, x, w * 0.7, th * 0.95, { at: [s * w * 1.15, th * 0.75, -w * 0.75], rot: [0, 0, -s * 1.15], scale: [1, 1, 0.14] });
  if (extra === 'laute') {
    kit.egg(torso, '#c98a4b', [0.2, 0.25, 0.1], { at: [-0.08, th * 0.22, front + 0.13], rot: [0, 0, -0.7] });
    kit.box(torso, leather, [0.07, 0.52, 0.05], { at: [0.17, th * 0.52, front + 0.14], rot: [0, 0, -0.7] });
  }
  if (extra === 'zauberstab' || extra === 'marotte') {
    kit.tube(elbows[1], leather, 0.028, 0.028, 0.7, { at: [0, -upper - 0.05, 0.14], rot: [Math.PI / 2.4, 0, 0] });
    kit.egg(elbows[1], extra === 'marotte' ? x : '#ffe27a', [0.09, 0.09, 0.09], { at: [0, -upper + 0.08, 0.48] });
  }
  return { all, hips, torso, head, arms, elbows, legs, knees, cape, face, hipY };
}

/** Ohren, Schnauze und Hörner eines Fabelkopfs. */
function animalHead(kit: Kit, head: Group, kind: Exclude<FigureHead, 'mensch'>, R: number, r: readonly [number, number, number]): void {
  const fur = HEAD_FUR[kind];
  for (const s of [-1, 1]) {
    if (kind === 'baer') kit.egg(head, fur, [R * 0.3, R * 0.3, R * 0.16], { at: [s * R * 0.72, R * 0.74, -R * 0.1] });
    else if (kind === 'hase') {
      kit.capsule(head, fur, R * 0.16, R * 0.85, { at: [s * R * 0.42, R * 1.35, -R * 0.15], rot: [0, 0, -s * 0.15] });
      kit.capsule(head, '#e9a7b4', R * 0.07, R * 0.6, { at: [s * R * 0.42, R * 1.35, -R * 0.02], rot: [0, 0, -s * 0.15], bare: true });
    } else if (kind === 'drache') kit.cone(head, '#f2c84b', R * 0.16, R * 0.6, { at: [s * R * 0.55, R * 1.02, -R * 0.1], rot: [-0.3, 0, -s * 0.45] });
    else kit.cone(head, fur, R * 0.3, R * 0.7, { at: [s * R * 0.66, R * 0.92, -R * 0.1], rot: [0, 0, -s * 0.4] });
  }
  if (kind === 'drache') for (let i = 0; i < 3; i += 1) kit.cone(head, '#f2c84b', R * 0.12, R * 0.3, { at: [0, R * (0.98 - i * 0.2), -R * (0.3 + i * 0.3)], rot: [-0.4 - i * 0.4, 0, 0] });
  const long = kind === 'fuchs' || kind === 'drache' ? 0.42 : 0.26;
  kit.egg(head, kind === 'drache' ? '#cfe8b0' : '#fff1df', [R * 0.4, R * 0.24, R * long], { at: [0, -R * 0.36, r[2] * 0.82] });
  kit.egg(head, '#1c1620', [R * 0.12, R * 0.09, R * 0.08], { at: [0, -R * 0.23, r[2] * 0.82 + R * long - 0.02] });
}

/** Frisur und Kopfbedeckung. */
export function hairAndHat(spec: FigureSpec, kit: Kit, head: Group, R: number, hair: string, dusk: boolean): void {
  const form = spec.hair.form;
  const hat = spec.hat.form;
  const c = FIGURE_COLORS[spec.hat.color] ?? '#2f5d3a';
  const lump = (x: number, y: number, z: number, s: number, put: Put = {}) => kit.egg(head, hair, [R * s, R * s, R * s], { at: [R * x, R * y, R * z], ...put });
  const hooded = hat === 'kapuze';
  if (form !== 'keine' && !hooded) {
    // Kappe aus Haar: obere Halbkugel, nach hinten gekippt, damit die Stirn frei bleibt.
    const cap = new SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * (form === 'stoppel' ? 0.4 : 0.52));
    kit.add(head, hair, cap.scale(R * 1.07, R * 1.02, R * 0.98), { rot: [-0.5, 0, 0], at: [0, R * 0.01, -R * 0.02] });
    if (form !== 'stoppel') {
      lump(-0.3, 0.74, 0.5, 0.3, { scale: [1.2, 0.6, 1] });
      lump(0.22, 0.76, 0.48, 0.34, { scale: [1.3, 0.62, 1] });
    }
    if (form === 'lang') for (const s of [-1, 1]) kit.capsule(head, hair, R * 0.24, R * 0.9, { at: [s * R * 0.86, -R * 0.45, -R * 0.2] });
    if (form === 'lang') kit.egg(head, hair, [R * 0.85, R, R * 0.4], { at: [0, -R * 0.35, -R * 0.62] });
    if (form === 'zoepfe') for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) lump(s * (0.98 + i * 0.03), -0.2 - i * 0.3, -0.05, 0.2 - i * 0.015);
    if (form === 'zopf') for (let i = 0; i < 5; i += 1) lump(0, -0.05 - i * 0.28, -1 - i * 0.02, 0.24 - i * 0.02);
    if (form === 'dutt') lump(0, 0.98, -0.3, 0.36);
    if (form === 'locken' || form === 'wuschel') for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const fwd = Math.cos(a) > 0.4;
      lump(Math.sin(a) * 0.9, fwd ? 0.72 : 0.3 + (i % 2) * 0.3, Math.cos(a) * (fwd ? 0.62 : 0.8) - 0.1, 0.27);
    }
    if (form === 'igel') for (let i = 0; i < 9; i += 1) {
      const x = (i % 3) - 1;
      const z = Math.floor(i / 3) - 1;
      kit.cone(head, hair, R * 0.2, R * 0.55, { at: [x * R * 0.45, R * (1.06 - Math.abs(x) * 0.18), z * R * 0.4], rot: [z * 0.45, 0, -x * 0.5] });
    }
    if (form === 'seitlich' || form === 'undercut') lump(0.45, 0.9, 0.2, 0.44, { scale: [1.3, 0.6, 1.2], rot: [0, 0, -0.35] });
    // Anime und Arena: ein paar Zacken obendrauf.
    if (dusk) for (const x of [-0.45, 0, 0.45]) kit.cone(head, hair, R * 0.22, R * 0.7, { at: [x * R, R * 1.05, -R * 0.1], rot: [-0.4, 0, -x] });
  }
  const brim = (color: string, r: number, y: number) => kit.tube(head, color, R * r, R * r, R * 0.09, { at: [0, R * y, -R * 0.04] });
  const dome = (color: string, y = 0.3, k = 1.1) => {
    const cap = new SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
    kit.add(head, color, cap.scale(R * k, R * 1.05, R * k * 0.93), { rot: [-0.32, 0, 0], at: [0, R * (y - 0.24), -R * 0.02] });
  };
  if (hat === 'zauberhut') {
    brim(c, 1.35, 0.68);
    kit.cone(head, c, R * 0.78, R * 1.6, { at: [0, R * 1.47, -R * 0.08], rot: [-0.12, 0, 0.08] });
  }
  if (hat === 'muetze') {
    dome(c, 0.42);
    kit.egg(head, '#f4f1e6', [R * 0.2, R * 0.2, R * 0.2], { at: [0, R * 1.3, -R * 0.2] });
  }
  if (hat === 'kappe' || hat === 'pirat' || hat === 'barett') {
    if (hat === 'barett') kit.egg(head, c, [R * 1.12, R * 0.34, R * 1.05], { at: [R * 0.1, R * 0.82, -R * 0.1], rot: [-0.2, 0, -0.18] });
    else {
      brim(hat === 'pirat' ? '#2b2622' : c, hat === 'pirat' ? 1.3 : 1.2, 0.66);
      kit.tube(head, hat === 'pirat' ? '#2b2622' : c, R * 0.55, R * 0.86, R * 0.62, { at: [0, R * 0.98, -R * 0.08] });
      if (hat === 'kappe') kit.cone(head, '#e2574c', R * 0.09, R * 0.85, { at: [R * 0.72, R * 1.1, -R * 0.15], rot: [-0.5, 0, -0.45] });
    }
  }
  if (hat === 'schleife') for (const s of [-1, 1]) kit.cone(head, c, R * 0.22, R * 0.45, { at: [s * R * 0.22 + R * 0.45, R * 0.98, 0], rot: [0, 0, s * Math.PI / 2] });
  if (hat === 'blumen') for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    kit.egg(head, i % 2 ? c : '#f4f1e6', [R * 0.14, R * 0.14, R * 0.14], { at: [Math.sin(a) * R * 0.86, R * 0.7, Math.cos(a) * R * 0.78] });
  }
  if (hat === 'krone' || hat === 'stirnreif') {
    const gold = '#d9a441';
    kit.ring(head, gold, R * 0.84, R * 0.07, { at: [0, R * 0.66, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] });
    if (hat === 'krone') for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      kit.cone(head, gold, R * 0.14, R * 0.42, { at: [Math.sin(a) * R * 0.82, R * 0.9, Math.cos(a) * R * 0.76] });
    }
  }
  if (hat === 'helm') {
    dome('#b9c0c9', 0.36, 1.14);
    kit.box(head, '#b9c0c9', [R * 0.12, R * 0.6, R * 0.08], { at: [0, R * 0.42, R * 0.9] });
  }
  if (hat === 'kapuze') {
    const hood = new SphereGeometry(1, 22, 14, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.8);
    kit.add(head, c, hood.scale(R * 1.14, R * 1.12, R * 1.08), { at: [0, R * 0.04, -R * 0.03] });
  }
  if (hat === 'narrenkappe') {
    dome(c);
    for (const s of [-1, 1]) {
      kit.cone(head, s < 0 ? c : '#f2c84b', R * 0.3, R, { at: [s * R * 0.75, R * 1.02, 0], rot: [0, 0, -s * 1] });
      kit.egg(head, '#d9a441', [R * 0.13, R * 0.13, R * 0.13], { at: [s * R * 1.17, R * 1.3, 0] });
    }
  }
  if (hat === 'bandana') dome(c, 0.34, 1.11);
  if (hat === 'hoerner') for (const s of [-1, 1]) kit.cone(head, '#efe3c8', R * 0.18, R * 0.6, { at: [s * R * 0.62, R * 0.98, 0], rot: [0, 0, -s * 0.45] });
}

export function glasses(kit: Kit, head: Group, form: string, color: string, gap: number, y: number, z: number, r: number): void {
  if (form === 'keine') return;
  const frame = color === '#f4f1e6' ? '#2b2622' : color;
  if (form === 'maske') {
    kit.box(head, frame, [gap * 3.3, r * 1.3, 0.03], { at: [0, y + r * 1.6, z - 0.04] });
    return;
  }
  const sides = form === 'monokel' || form === 'augenklappe' ? [1] : [-1, 1];
  for (const s of sides) {
    if (form === 'augenklappe' || form === 'sonne') kit.egg(head, form === 'sonne' ? '#2b2622' : frame, [r, r, 0.035], { at: [s * gap, y, z] });
    else kit.ring(head, frame, r, 0.022, { at: [s * gap, y, z], bare: true, ...(form === 'eckig' ? { rot: [0, 0, Math.PI / 4] as const, scale: [1.1, 0.8, 1] as const } : {}) });
  }
  if (sides.length === 2) kit.box(head, frame, [gap * 2 - r * 2, 0.03, 0.02], { at: [0, y, z + 0.01], bare: true });
}
