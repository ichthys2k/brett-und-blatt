/*
 * Der Begleiter in einem Demo-Stil: dieselbe Tierbeschreibung wie bei den Klötzchen (`PassPet`: Farben, Ohren,
 * Schnauze, Schwanz, Zeichnung). Vierbeiner und Vögel vollständig; Schwimmer, Krabbler und Kriecher vereinfacht.
 */
import { FIGURE_COLORS, FIGURE_FUR, passPet, type FigureSpec } from '@brett-und-blatt/engine';
import { Group } from 'three';
import { Face } from './gesicht';
import { glasses } from './mensch';
import { joint, type Kit } from './teile';

export interface PetRig {
  all: Group;
  trunk: Group;
  head: Group;
  tail: Group;
  /** Beine bzw. Flossen, abwechselnd bewegt. */
  paws: Group[];
  ears: Group[];
  wings: Group[];
  face: Face;
}

export function buildPet(spec: FigureSpec, kit: Kit, root: Group): PetRig {
  const S = kit.style;
  const pet = passPet(spec.pet.kind);
  const fur = spec.pet.fur >= 0 ? (FIGURE_FUR[spec.pet.fur] ?? pet.fur) : pet.fur;
  const belly = spec.pet.pattern === 'bauch' ? '#f4f1e6' : pet.belly;
  const plan = pet.plan;
  // Runde Stile mit großem Tierkopf, schlanke mit kleinerem.
  const big = S.head / 0.62;
  const all = joint(root, 'all');
  all.scale.setScalar(pet.size);
  const bird = plan === 'vogel';
  const legH = plan === 'kriecher' || plan === 'schwimmer' ? 0.08 : plan === 'krabbler' ? 0.18 : 0.2 + S.leg * 0.22;
  const trunk = joint(all, 'body', 0, legH + 0.24, 0);
  const paws: Group[] = [];
  const wings: Group[] = [];
  const leg = (x: number, z: number, color: string, thick = 0.1) => {
    const p = joint(all, `paw${paws.length}`, x, legH + 0.08, z);
    paws.push(p);
    kit.capsule(p, color, thick, legH - 0.1, { at: [0, -legH / 2, 0] });
    kit.egg(p, bird ? '#f29c38' : pet.accent, [thick * 1.25, 0.07, thick * 1.7], { at: [0, -legH - 0.02, 0.05] });
  };

  if (plan === 'vierbeiner') {
    for (const [x, z] of [[-0.19, 0.24], [0.19, 0.24], [-0.2, -0.26], [0.2, -0.26]] as const) leg(x, z, fur, S.limb * 0.42);
    kit.egg(trunk, fur, [0.33, 0.3, 0.46], { at: [0, 0, -0.03] });
    kit.egg(trunk, belly, [0.23, 0.22, 0.2], { at: [0, -0.05, 0.28] });
  } else if (bird) {
    leg(-0.13, 0, '#f29c38', 0.05);
    leg(0.13, 0, '#f29c38', 0.05);
    kit.egg(trunk, fur, [0.34, 0.38, 0.36]);
    kit.egg(trunk, belly, [0.25, 0.28, 0.2], { at: [0, -0.05, 0.2] });
    for (const s of [-1, 1]) {
      const wing = joint(trunk, `wing${s}`, s * 0.31, 0.1, 0);
      wings.push(wing);
      kit.egg(wing, fur, [0.09, 0.26, 0.22], { at: [s * 0.04, -0.16, -0.04] });
    }
  } else if (plan === 'schwimmer') {
    kit.egg(trunk, fur, [0.32, 0.3, 0.55]);
    kit.egg(trunk, belly, [0.26, 0.2, 0.42], { at: [0, -0.12, 0.05] });
    for (const s of [-1, 1]) {
      const fin = joint(trunk, `fin${s}`, s * 0.3, -0.05, 0.05);
      wings.push(fin);
      kit.egg(fin, pet.accent, [0.22, 0.04, 0.12], { at: [s * 0.14, 0, 0] });
    }
  } else if (plan === 'krabbler') {
    for (const z of [0.24, 0, -0.24]) for (const s of [-1, 1]) leg(s * 0.36, z, pet.accent, 0.045);
    kit.egg(trunk, fur, [0.38, 0.24, 0.38]);
  } else {
    for (let i = 0; i < 4; i += 1) {
      const seg = joint(all, `seg${i}`, 0, 0.2, 0.15 - i * 0.28);
      paws.push(seg);
      kit.egg(seg, i % 2 ? belly : fur, [0.22 - i * 0.015, 0.21 - i * 0.015, 0.2]);
    }
  }

  if (spec.pet.pattern === 'punkte' || pet.mark === 'punkte') for (const [x, y, z] of [[0.28, 0.1, -0.1], [-0.27, 0.14, -0.2], [0.1, 0.28, -0.22], [-0.3, -0.02, 0.08]] as const) kit.egg(trunk, pet.accent, [0.07, 0.07, 0.07], { at: [x, y, z], bare: true });
  if (spec.pet.pattern === 'streifen' || pet.mark === 'streifen') for (const z of [-0.26, -0.08, 0.1]) kit.ring(trunk, pet.accent, 0.29, 0.03, { at: [0, 0, z], scale: [1.06, 0.98, 1], bare: true });
  if (pet.mark === 'sattel' || pet.mark === 'ruecken') kit.egg(trunk, pet.accent, [0.27, 0.12, 0.3], { at: [0, 0.22, -0.08] });

  // Schwanz
  const tail = joint(trunk, 'tail', 0, 0.08, plan === 'schwimmer' ? -0.5 : -0.42);
  const t = pet.tail;
  if (t === 'busch') {
    kit.egg(tail, fur, [0.17, 0.17, 0.34], { at: [0, 0.18, -0.17], rot: [0.75, 0, 0] });
    kit.egg(tail, belly, [0.11, 0.11, 0.15], { at: [0, 0.38, -0.36], rot: [0.75, 0, 0] });
  } else if (t === 'duenn' || t === 'quaste' || t === 'ringel') {
    kit.capsule(tail, fur, 0.05, 0.42, { at: [0, 0.2, -0.08], rot: [-0.38, 0, 0] });
    if (t === 'quaste') kit.egg(tail, pet.accent, [0.1, 0.13, 0.1], { at: [0, 0.46, -0.18] });
    if (t === 'ringel') kit.ring(tail, fur, 0.1, 0.045, { at: [0, 0.42, -0.2], rot: [0, Math.PI / 2, 0] });
  } else if (t === 'stummel' || t === 'bommel') kit.egg(tail, t === 'bommel' ? belly : fur, [0.13, 0.13, 0.12]);
  else if (t === 'dick') kit.cone(tail, fur, 0.19, 0.7, { at: [0, 0, -0.26], rot: [-Math.PI / 2, 0, 0] });
  else if (t === 'flosse') kit.cone(tail, pet.accent, 0.24, 0.34, { at: [0, 0, -0.14], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.25] });
  else if (t === 'feder' || t === 'rad') for (const a of t === 'rad' ? [-1.1, -0.55, 0, 0.55, 1.1] : [0]) kit.egg(tail, a ? pet.accent : fur, [0.09, t === 'rad' ? 0.42 : 0.26, 0.04], { at: [Math.sin(a) * 0.3, 0.1 + Math.cos(a) * 0.3, -0.06], rot: [-0.5, 0, -a] });
  else if (t === 'stachel') kit.cone(tail, pet.accent, 0.08, 0.3, { at: [0, 0.2, -0.05], rot: [-0.5, 0, 0] });

  // Kopf
  const R = 0.33 * big * (plan === 'kriecher' ? 0.85 : 1);
  const tall = pet.extras.includes('hals');
  const head = joint(trunk, 'head', 0, (plan === 'schwimmer' ? 0.14 : bird ? 0.46 : 0.34) + (tall ? 0.45 : 0), plan === 'vierbeiner' ? 0.36 : plan === 'schwimmer' ? 0.46 : 0.22);
  if (tall) kit.capsule(trunk, fur, 0.11, 0.45, { at: [0, 0.4, 0.3], rot: [0.2, 0, 0] });
  const headColor = pet.head ?? fur;
  const r = [R * 1.05, R * 0.92, R * 0.9] as const;
  kit.egg(head, headColor, r);
  if (pet.mark === 'panda' || pet.mark === 'maske') for (const s of [-1, 1]) kit.egg(head, pet.accent, [R * 0.3, R * 0.36, R * 0.1], { at: [s * R * 0.42, R * 0.04, R * 0.83], rot: [0, s * 0.45, s * 0.35] });

  const sn = pet.snout;
  if (sn === 'schnabel') kit.cone(head, '#f29c38', R * 0.24, R * 0.55, { at: [0, -R * 0.2, R * 1.03], rot: [Math.PI / 2, 0, 0], scale: [1.2, 1, 0.75] });
  else if (sn === 'ruessel') {
    kit.capsule(head, fur, R * 0.17, R * 0.8, { at: [0, -R * 0.55, R * 0.98], rot: [-0.35, 0, 0] });
  } else if (sn === 'scheibe') kit.tube(head, belly, R * 0.32, R * 0.32, R * 0.28, { at: [0, -R * 0.3, R * 0.88], rot: [Math.PI / 2, 0, 0] });
  else if (sn !== 'keine') {
    const len = sn === 'spitz' || sn === 'lang' ? 0.52 : 0.3;
    const wide = sn === 'breit' ? 0.55 : 0.36;
    kit.egg(head, belly, [R * wide, R * 0.26, R * len], { at: [0, -R * 0.34, R * 0.74] });
    kit.egg(head, '#1c1620', [R * 0.14, R * 0.1, R * 0.09], { at: [0, -R * 0.2, R * (0.74 + len) - 0.01] });
  }

  const ears: Group[] = [];
  for (const s of [-1, 1]) {
    const ear = joint(head, `ear${s}`, s * R * 0.64, R * 0.66, -R * 0.1);
    ears.push(ear);
    const e = pet.ears;
    if (e === 'spitz') {
      kit.cone(ear, headColor, R * 0.28, R * 0.66, { at: [s * R * 0.08, R * 0.3, 0], rot: [0, 0, -s * 0.3] });
      kit.cone(ear, pet.accent, R * 0.14, R * 0.36, { at: [s * R * 0.08, R * 0.26, R * 0.19], rot: [0, 0, -s * 0.3], bare: true });
    } else if (e === 'rund' || e === 'klein') {
      const k = e === 'rund' ? 0.32 : 0.2;
      kit.egg(ear, pet.mark === 'panda' ? pet.accent : headColor, [R * k, R * k, R * 0.14], { at: [s * R * 0.14, R * 0.16, 0] });
    } else if (e === 'lang') {
      kit.capsule(ear, headColor, R * 0.17, R * 0.95, { at: [s * R * 0.08, R * 0.66, 0], rot: [0, 0, -s * 0.12] });
      kit.capsule(ear, pet.accent, R * 0.07, R * 0.7, { at: [s * R * 0.08, R * 0.66, R * 0.13], rot: [0, 0, -s * 0.12], bare: true });
    } else if (e === 'haengend') kit.egg(ear, pet.accent, [R * 0.2, R * 0.52, R * 0.3], { at: [s * R * 0.36, -R * 0.35, 0], rot: [0, 0, s * 0.3] });
    else if (e === 'segel') kit.egg(ear, fur, [R * 0.6, R * 0.72, R * 0.08], { at: [s * R * 0.66, -R * 0.3, -R * 0.2] });
  }

  const x = pet.extras;
  if (x.includes('hoerner') || x.includes('knubbel')) for (const s of [-1, 1]) kit.cone(head, '#efe3c8', R * 0.14, R * 0.45, { at: [s * R * 0.32, R * 0.98, 0], rot: [0, 0, -s * 0.3] });
  if (x.includes('horn') || x.includes('nasenhorn')) kit.cone(head, x.includes('horn') ? '#f2c84b' : '#efe3c8', R * 0.14, R * 0.6, { at: [0, x.includes('horn') ? R * 1.1 : R * 0.15, x.includes('horn') ? R * 0.3 : R * 1.05], rot: [0.35, 0, 0] });
  if (x.includes('kringelhoerner')) for (const s of [-1, 1]) kit.ring(head, pet.accent, R * 0.3, R * 0.11, { at: [s * R * 0.9, R * 0.45, -R * 0.1], rot: [0, Math.PI / 2, 0] });
  if (x.includes('geweih')) for (const s of [-1, 1]) {
    kit.capsule(head, pet.accent, R * 0.07, R * 0.8, { at: [s * R * 0.5, R * 1.3, -R * 0.1], rot: [0, 0, -s * 0.4] });
    kit.capsule(head, pet.accent, R * 0.06, R * 0.35, { at: [s * R * 0.9, R * 1.45, -R * 0.1], rot: [0, 0, -s * 1.3] });
  }
  if (x.includes('maehne')) kit.ring(head, pet.accent, R * 0.96, R * 0.3, { at: [0, 0, -R * 0.12] });
  if (x.includes('kamm') || x.includes('zacken') || x.includes('stacheln')) for (let i = 0; i < 4; i += 1) kit.cone(trunk, pet.accent, 0.07, 0.19, { at: [0, 0.32 - Math.abs(i - 1.5) * 0.03, 0.14 - i * 0.18] });
  if (x.includes('hahnenkamm')) for (let i = 0; i < 3; i += 1) kit.egg(head, '#e2574c', [R * 0.1, R * 0.2, R * 0.14], { at: [0, R * (1 - Math.abs(i - 1) * 0.08), R * (0.3 - i * 0.28)] });
  if (x.includes('hoecker')) kit.egg(trunk, fur, [0.2, 0.22, 0.2], { at: [0, 0.27, -0.08] });
  if (x.includes('hoecker2')) for (const z of [0.08, -0.24]) kit.egg(trunk, fur, [0.15, 0.2, 0.14], { at: [0, 0.27, z] });
  if (x.includes('wolle')) for (let i = 0; i < 14; i += 1) kit.egg(trunk, fur, [0.14, 0.13, 0.14], { at: [Math.sin(i * 2.4) * 0.27, 0.06 + Math.cos(i * 1.7) * 0.2, -0.36 + (i / 14) * 0.55] });
  if (x.includes('panzer')) kit.egg(trunk, pet.accent, [0.38, 0.32, 0.42], { at: [0, 0.1, -0.06] });
  if (x.includes('fluegel') || x.includes('falterfluegel')) for (const s of [-1, 1]) {
    const wing = joint(trunk, `wing${s}`, s * 0.24, 0.18, -0.06);
    wings.push(wing);
    kit.cone(wing, pet.accent, 0.24, 0.5, { at: [s * 0.24, 0.14, -0.05], rot: [0, 0, -s * 1.1], scale: [1, 1, 0.14] });
  }
  if (x.includes('fuehler') || x.includes('stielaugen')) for (const s of [-1, 1]) {
    kit.capsule(head, pet.accent, R * 0.05, R * 0.55, { at: [s * R * 0.35, R * 1.1, 0], rot: [0, 0, -s * 0.3] });
    kit.egg(head, pet.accent, [R * 0.12, R * 0.12, R * 0.12], { at: [s * R * 0.45, R * 1.42, 0] });
  }
  if (x.includes('scheren')) for (const s of [-1, 1]) kit.egg(trunk, fur, [0.15, 0.11, 0.18], { at: [s * 0.42, 0.04, 0.36] });
  if (x.includes('tentakel')) for (let i = 0; i < 6; i += 1) kit.capsule(trunk, fur, 0.06, 0.3, { at: [Math.sin(i) * 0.24, -0.22, Math.cos(i) * 0.24], rot: [Math.cos(i) * 0.6, 0, -Math.sin(i) * 0.6] });
  if (x.includes('bart') || x.includes('kehllappen')) kit.cone(head, x.includes('bart') ? pet.accent : '#e2574c', R * 0.14, R * 0.45, { at: [0, -R * 0.9, R * 0.5], rot: [Math.PI, 0, 0] });
  if (x.includes('finne')) kit.cone(trunk, pet.accent, 0.16, 0.3, { at: [0, 0.36, -0.08], rot: [-0.3, 0, 0], scale: [0.25, 1, 1] });
  if (x.includes('fontaene')) kit.egg(trunk, '#8fd8e8', [0.1, 0.18, 0.1], { at: [0, 0.48, 0.1] });

  // Halstuch, Hut und Brille des Begleiters
  const neck = spec.pet.neck.form;
  if (neck !== 'keine' && plan !== 'kriecher') {
    const color = FIGURE_COLORS[spec.pet.neck.color] ?? '#e2574c';
    kit.ring(trunk, color, 0.24, 0.055, { at: [0, bird ? 0.3 : 0.14, plan === 'vierbeiner' ? 0.28 : 0.1], rot: [Math.PI / 2.4, 0, 0] });
    if (neck === 'amulett' || neck === 'fliege') kit.egg(trunk, neck === 'amulett' ? '#d9a441' : color, [0.08, 0.06, 0.04], { at: [0, bird ? 0.22 : 0.02, 0.52] });
  }
  const hat = spec.pet.hat.form;
  if (hat !== 'keine') {
    const color = FIGURE_COLORS[spec.pet.hat.color] ?? '#6a5acd';
    if (hat === 'krone' || hat === 'stirnreif' || hat === 'blumen') kit.ring(head, hat === 'blumen' ? color : '#d9a441', R * 0.45, R * 0.09, { at: [0, R * 0.88, 0], rot: [Math.PI / 2, 0, 0] });
    else {
      kit.tube(head, color, R * 0.62, R * 0.62, R * 0.08, { at: [0, R * 0.86, 0] });
      kit.cone(head, color, R * 0.4, R * (hat === 'zauberhut' ? 0.95 : 0.45), { at: [0, R * (hat === 'zauberhut' ? 1.35 : 1.08), 0] });
    }
  }
  const face = new Face(head, { iris: pet.id === 'fuchs' ? '#2f9e6b' : '#5a3a1a', brow: pet.accent === '#ffffff' ? '#2b2622' : pet.accent, lashes: false, animal: true }, r, R * 1.75, S.facet ? R * 0.07 : 0.012);
  glasses(kit, head, spec.pet.glasses.form, FIGURE_COLORS[spec.pet.glasses.color] ?? '#2b2622', R * 0.42, R * 0.04, r[2] + 0.04, R * 0.27);
  return { all, trunk, head, tail, paws, ears, wings, face };
}
