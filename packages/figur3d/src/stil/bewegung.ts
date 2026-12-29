/*
 * Bewegungen der gezeichneten Stile. Häufige Clips haben eine eigene, lebendige Fassung (Ausholen, Stauchen und
 * Strecken, Nachfedern, Blinzeln); alle übrigen Clips des Katalogs übernehmen die Gelenkspuren der Engine.
 */
import { figureClipFor, type FigureBone, type FigurePose } from '@brett-und-blatt/engine';
import type { Group } from 'three';
import type { Mood } from './gesicht';
import type { HumanRig } from './mensch';
import type { PetRig } from './tier';

export type Move = 'stehen' | 'gehen' | 'laufen' | 'huepfen' | 'sprung' | 'winken' | 'jubeln' | 'tanzen' | 'sitzen' | 'schlafen' | 'zeigen' | 'nicken' | 'schuetteln' | 'denken' | 'schade' | 'staunen' | 'fliegen' | 'schwimmen' | 'buecken' | 'werfen' | 'taumeln';

const MAP: Record<Move, readonly string[]> = {
  stehen: [],
  gehen: ['gehen', 'kriechen', 'klettern', 'hangeln', 'umschauen', 'schnueffeln'],
  laufen: ['laufen', 'heimlaufen', 'wandlauf', 'rollen'],
  huepfen: ['huepfen'],
  sprung: ['springen', 'doppelsprung', 'hecht', 'hochziehen', 'kante_greifen'],
  winken: ['winken'],
  jubeln: ['jubeln', 'daumen_hoch'],
  tanzen: ['tanzen'],
  sitzen: ['sitzen'],
  schlafen: ['schlafen'],
  zeigen: ['zeigen', 'karte_spielen'],
  nicken: ['nicken'],
  schuetteln: ['kopfschuetteln'],
  denken: ['nachdenken', 'kratzen'],
  schade: ['schade'],
  staunen: ['staunen'],
  fliegen: ['fliegen', 'gleiten'],
  schwimmen: ['schwimmen', 'tauchen'],
  buecken: ['aufheben', 'tragen'],
  werfen: ['werfen', 'wuerfeln'],
  taumeln: ['getroffen', 'schwindelig', 'stolpern', 'ausrutschen'],
};
const LOOKUP = new Map<string, Move>(Object.entries(MAP).flatMap(([move, ids]) => ids.map((id) => [id, move as Move] as const)));

/** Lebendige Fassung eines Clips, `null` = Gelenkspuren der Engine; Unbekanntes steht. */
export function moveFor(clipId: string): Move | null {
  const id = figureClipFor(clipId)?.id ?? clipId;
  if (clipId === 'stehen' || !figureClipFor(clipId)) return 'stehen';
  return LOOKUP.get(clipId) ?? LOOKUP.get(id) ?? null;
}

const TAU = Math.PI * 2;
const ease = (t: number) => t * t * (3 - 2 * t);
const span = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
/** Ausschlag mit Nachfedern, klingt nach `t = 0` ab. */
const spring = (t: number, k = 7, f = 18) => (t < 0 ? 0 : Math.exp(-k * t) * Math.sin(f * t));
/** Stauchen und Strecken bei gleichem Rauminhalt. */
function squash(all: Group, k: number, base = 1): void {
  const side = base / Math.sqrt(k);
  all.scale.set(side, base * k, side);
}

/** Ein Sprung: ausholen, strecken, fliegen, stauchend landen. `u` läuft 0–1. */
function hop(u: number) {
  const crouch = span(u, 0, 0.18) * (1 - span(u, 0.18, 0.26));
  const air = u > 0.2 && u < 0.72 ? (u - 0.2) / 0.52 : 0;
  const land = u > 0.72 ? spring((u - 0.72) * 1.1, 9, 17) : 0;
  return { crouch, air, height: air ? 4 * air * (1 - air) : 0, stretch: 1 - crouch * 0.22 + (air ? 0.18 * Math.abs(1 - 2 * air) : 0) - land * 0.34 };
}

function arm(h: HumanRig, i: 0 | 1, x: number, out: number, bend = -0.2, inward = 0): void {
  const s = i ? 1 : -1;
  h.arms[i].rotation.set(x, 0, s * out);
  h.elbows[i].rotation.set(bend, 0, s * inward);
}

export function poseHuman(h: HumanRig, move: Move, ms: number): void {
  const t = ms / 1000;
  rest([h.head, ...h.arms, ...h.elbows, ...h.legs, ...h.knees]);
  h.all.position.set(0, 0, 0);
  h.all.rotation.set(0, 0, 0);
  h.all.scale.set(1, 1, 1);
  h.hips.position.set(0, h.hipY, 0);
  for (const g of [h.hips, h.torso, h.head, ...h.legs, ...h.knees]) g.rotation.set(0, 0, 0);
  for (const i of [0, 1] as const) arm(h, i, 0, 0.16);
  if (h.cape) h.cape.rotation.set(0.06 + Math.sin(t * 2.3) * 0.03, 0, 0);
  const breath = Math.sin(t * 3.2);
  h.torso.scale.set(1 - breath * 0.008, 1 + breath * 0.018, 1 - breath * 0.008);
  // Blinzeln alle paar Sekunden
  let mood: Mood = t % 3.4 > 3.28 ? 'zu' : 'ruhig';
  const ground = () => {
    h.legs[0].rotation.z = -0.07;
    h.legs[1].rotation.z = 0.07;
  };
  switch (move) {
    case 'stehen': {
      // Federndes Gewicht, ab und zu umschauen
      const bob = Math.abs(Math.sin(t * 3.2));
      h.hips.position.y = h.hipY - bob * 0.025;
      h.hips.rotation.z = Math.sin(t * 1.3) * 0.045;
      h.torso.rotation.z = -Math.sin(t * 1.3) * 0.06;
      const look = span(t % 6, 1, 1.4) - span(t % 6, 2.6, 3) - (span(t % 6, 3.6, 4) - span(t % 6, 5, 5.4));
      h.head.rotation.set(Math.sin(t * 3.2 - 0.8) * 0.035, look * 0.45, Math.sin(t * 1.3 - 0.6) * 0.07);
      for (const i of [0, 1] as const) arm(h, i, Math.sin(t * 3.2 - 1) * 0.06, 0.18 + bob * 0.05, -0.25);
      ground();
      break;
    }
    case 'gehen':
    case 'laufen': {
      const run = move === 'laufen';
      const p = t * (run ? 13 : 8.2);
      const swing = run ? 1.0 : 0.66;
      for (const i of [0, 1] as const) {
        const q = p + i * Math.PI;
        h.legs[i].rotation.x = -Math.sin(q) * swing;
        h.knees[i].rotation.x = Math.max(0, -Math.cos(q)) * (run ? 1.7 : 1.1);
        arm(h, i, Math.sin(q) * swing * 1.1, run ? 0.34 : 0.2, run ? -1.35 : -0.4 - Math.max(0, -Math.sin(q)) * 0.5);
      }
      const step = Math.abs(Math.cos(p));
      h.hips.position.y = h.hipY + step * (run ? 0.17 : 0.09) - 0.05;
      squash(h.all, 0.95 + step * 0.09);
      h.torso.rotation.set(run ? 0.26 : 0.08, Math.sin(p) * 0.16, -Math.cos(p) * (run ? 0.03 : 0.05));
      h.head.rotation.set((run ? -0.18 : -0.03) + Math.cos(p * 2 - 1) * 0.05, -Math.sin(p) * 0.1, Math.cos(p - 0.7) * 0.05);
      if (h.cape) h.cape.rotation.x = (run ? 0.95 : 0.4) + Math.sin(p * 2) * 0.12;
      if (run) mood = 'eifer';
      break;
    }
    case 'huepfen':
    case 'sprung': {
      const full = move === 'huepfen';
      const u = full ? (t % 1.1) / 1.1 : Math.min(1, t / 0.9);
      const j = hop(u);
      h.all.position.y = j.height * (full ? 0.75 : 0.18);
      squash(h.all, j.stretch);
      h.hips.position.y = h.hipY - j.crouch * 0.18;
      h.torso.rotation.x = j.crouch * 0.24 - (j.air ? 0.08 : 0);
      const tuck = j.air ? Math.sin(j.air * Math.PI) : 0;
      for (const i of [0, 1] as const) {
        h.legs[i].rotation.x = -j.crouch * 0.8 - tuck * (i ? 1.25 : 0.25);
        h.knees[i].rotation.x = j.crouch * 1.5 + tuck * (i ? 1.9 : 1.2);
        arm(h, i, j.crouch * 0.9 - tuck * (i ? 2.6 : 0.3), 0.2 + tuck * (i ? 0.25 : 1.5), -0.3 - j.crouch * 0.5);
      }
      h.head.rotation.x = -j.crouch * 0.3 - tuck * 0.2;
      if (h.cape) h.cape.rotation.x = 0.1 + tuck * 0.8;
      mood = j.air ? 'lachen' : j.crouch > 0.3 ? 'eifer' : 'froh';
      break;
    }
    case 'winken': {
      const up = span(t, 0.05, 0.3) - span(t, 1.35, 1.6);
      const wag = Math.sin(t * 12);
      arm(h, 0, 0, 0.2 + up * 0.2, -0.3);
      arm(h, 1, -0.15 * up, 0.16 + up * (2.25 + spring(t - 0.3, 5, 16) * 0.3), -0.1, up * (0.45 + 0.55 * wag));
      h.torso.rotation.z = up * 0.1 + wag * up * 0.02;
      h.head.rotation.z = -up * 0.16;
      h.hips.position.y = h.hipY + Math.abs(Math.sin(t * 6)) * 0.05 * up;
      ground();
      if (up > 0.4) mood = 'froh';
      break;
    }
    case 'jubeln': {
      const j = hop((t % 0.62) / 0.62);
      h.all.position.y = j.height * 0.45;
      squash(h.all, j.stretch);
      for (const i of [0, 1] as const) {
        arm(h, i, -0.15, 2.5 + Math.sin(t * 14 + i * 2) * 0.28, -0.2, 0.2);
        h.legs[i].rotation.z = (i ? 1 : -1) * (0.1 + j.height * 0.35);
        h.knees[i].rotation.x = j.height * 0.9 + j.crouch;
      }
      h.head.rotation.x = -0.18;
      mood = 'lachen';
      break;
    }
    case 'tanzen': {
      const p = t * 6.6;
      const s = Math.sin(p);
      const beat = Math.abs(Math.cos(p));
      h.hips.position.set(s * 0.15, h.hipY - 0.07 + beat * 0.09, 0);
      squash(h.all, 0.94 + beat * 0.1);
      h.hips.rotation.z = -s * 0.14;
      h.torso.rotation.set(0, s * 0.35, s * 0.22);
      h.head.rotation.z = -Math.sin(p - 0.6) * 0.2;
      arm(h, 0, -0.55, 1.2 + s * 0.8, -0.5, 0.6 - s * 0.8);
      arm(h, 1, -0.55, 1.2 - s * 0.8, -0.5, 0.6 + s * 0.8);
      for (const i of [0, 1] as const) {
        const lift = Math.max(0, (i ? 1 : -1) * s);
        h.legs[i].rotation.set(-lift * 0.55, 0, (i ? 1 : -1) * 0.1);
        h.knees[i].rotation.x = lift * 1.1;
      }
      mood = s > 0 ? 'froh' : 'zwinkern';
      break;
    }
    case 'sitzen':
    case 'schlafen': {
      const settle = spring(t - 0.3, 6, 14);
      h.hips.position.y = h.hipY - (h.hipY - 0.24) * span(t, 0, 0.3);
      squash(h.all, 1 - settle * 0.2);
      for (const i of [0, 1] as const) {
        h.legs[i].rotation.set(-1.45, 0, (i ? 1 : -1) * 0.14);
        h.knees[i].rotation.x = 0.35 + (move === 'sitzen' ? Math.sin(t * 3 + i * 2.4) * 0.25 : 0);
        arm(h, i, -0.35, 0.3, -0.5);
      }
      if (move === 'schlafen') {
        h.head.rotation.set(0.35 + Math.sin(t * 1.8) * 0.07, 0, 0.18);
        mood = 'zu';
      } else h.head.rotation.z = Math.sin(t * 1.4) * 0.08;
      break;
    }
    case 'zeigen': {
      const out = span(t, 0.1, 0.35) - span(t, 1.5, 1.8);
      arm(h, 0, 0, 0.6 * out + 0.16, -0.2, -1.2 * out);
      arm(h, 1, -1.4 * out - spring(t - 0.35) * 0.4, 0.25, -0.1);
      h.torso.rotation.y = -0.2 * out;
      ground();
      mood = 'froh';
      break;
    }
    case 'nicken':
      h.head.rotation.x = Math.max(0, Math.sin(t * 11)) * 0.32 * (1 - span(t, 0.7, 0.9));
      ground();
      mood = 'froh';
      break;
    case 'schuetteln':
      h.head.rotation.y = Math.sin(t * 12) * 0.5 * (1 - span(t, 0.8, 1.1));
      ground();
      mood = 'skeptisch';
      break;
    case 'denken':
      arm(h, 0, -0.3, 0.14, -0.6, -1.2);
      arm(h, 1, -0.75, 0.12, -1.9, -0.35);
      h.head.rotation.set(-0.1, 0.15, -0.18 + Math.sin(t * 2) * 0.04);
      ground();
      mood = 'skeptisch';
      break;
    case 'schade':
      h.torso.rotation.x = 0.28;
      h.head.rotation.set(0.35, Math.sin(t * 3) * 0.14, 0);
      for (const i of [0, 1] as const) arm(h, i, -0.2, 0.08, -0.05);
      squash(h.all, 1 - 0.07 * span(t, 0, 0.3));
      ground();
      mood = 'traurig';
      break;
    case 'staunen': {
      const pop = span(t, 0, 0.12);
      h.all.position.y = hop(Math.min(1, t / 0.6)).height * 0.22;
      squash(h.all, 1 + spring(t - 0.05, 6, 16) * 0.28);
      for (const i of [0, 1] as const) arm(h, i, -0.5 * pop, 0.16 + 0.9 * pop, -1.1 * pop);
      h.head.rotation.x = -0.14 * pop;
      mood = 'staunen';
      break;
    }
    case 'fliegen':
      h.all.position.y = 0.25 + Math.sin(t * 5) * 0.08;
      h.all.rotation.x = 0.55;
      for (const i of [0, 1] as const) {
        arm(h, i, -0.2, 1.45 + Math.sin(t * 7) * 0.2, -0.1);
        h.legs[i].rotation.x = 0.25 + Math.sin(t * 7 + i * 3) * 0.14;
        h.knees[i].rotation.x = 0.4;
      }
      h.head.rotation.x = -0.45;
      if (h.cape) h.cape.rotation.x = 1.2 + Math.sin(t * 9) * 0.14;
      mood = 'lachen';
      break;
    case 'schwimmen':
      h.all.rotation.x = 0.9;
      h.all.position.y = 0.3 + Math.sin(t * 4) * 0.06;
      for (const i of [0, 1] as const) {
        arm(h, i, -((t * 4 + i * Math.PI) % TAU), 0.3, -0.3);
        h.legs[i].rotation.x = Math.sin(t * 10 + i * Math.PI) * 0.4;
      }
      h.head.rotation.x = -0.75;
      break;
    case 'buecken': {
      const down = span(t, 0, 0.25) - span(t, 0.6, 0.9);
      h.hips.position.y = h.hipY - 0.2 * down;
      h.torso.rotation.x = 0.85 * down;
      for (const i of [0, 1] as const) {
        h.legs[i].rotation.x = -0.6 * down;
        h.knees[i].rotation.x = 1.2 * down;
        arm(h, i, -0.9 * down, 0.14, -0.3);
      }
      mood = 'eifer';
      break;
    }
    case 'werfen': {
      const back = span(t, 0, 0.3) - span(t, 0.3, 0.42);
      const fling = span(t, 0.3, 0.45) - span(t, 0.7, 1);
      arm(h, 0, -0.4 * back, 0.5, -0.4);
      arm(h, 1, 2.0 * back - 1.8 * fling, 0.4, -0.8 * back - 0.1);
      h.torso.rotation.set(0.25 * fling - 0.12 * back, 0.45 * back - 0.35 * fling, 0);
      squash(h.all, 1 - 0.08 * back + 0.06 * fling);
      ground();
      mood = fling > 0.3 ? 'lachen' : 'eifer';
      break;
    }
    case 'taumeln': {
      const w = Math.sin(t * 9) * Math.exp(-t * 1.4);
      h.all.rotation.z = w * 0.3;
      h.head.rotation.set(Math.cos(t * 9) * 0.2, 0, -w * 0.4);
      for (const i of [0, 1] as const) arm(h, i, Math.sin(t * 11 + i * 3) * 0.6, 1.1, -0.4);
      mood = 'staunen';
      break;
    }
  }
  h.face.set(mood);
}

export function posePet(p: PetRig, size: number, move: Move, ms: number): void {
  const t = ms / 1000;
  rest([p.head, p.tail, ...p.paws]);
  p.all.position.y = 0;
  p.all.rotation.set(0, 0, 0);
  squash(p.all, 1 + Math.sin(t * 4.2) * 0.012, size);
  for (const g of [p.trunk, ...p.paws, ...p.ears, ...p.wings]) g.rotation.set(0, 0, 0);
  p.tail.rotation.set(0, Math.sin(t * 6) * 0.35, 0);
  p.head.rotation.set(0, 0, 0);
  let mood: Mood = (t + 1.7) % 3.9 > 3.78 ? 'zu' : 'ruhig';
  const trot = (speed: number, swing: number, lift: number) => {
    p.paws.forEach((leg, i) => (leg.rotation.x = Math.sin(t * speed + (i === 0 || i === 3 ? 0 : Math.PI)) * swing));
    const step = Math.abs(Math.cos(t * speed));
    p.all.position.y = step * lift;
    squash(p.all, 0.94 + step * 0.11, size);
    p.trunk.rotation.x = Math.sin(t * speed * 2) * 0.06;
    p.head.rotation.x = -Math.sin(t * speed * 2 - 0.8) * 0.08;
    p.ears.forEach((ear) => (ear.rotation.x = -0.15 - Math.sin(t * speed * 2 - 1.2) * 0.28));
    p.tail.rotation.set(-0.2 + Math.sin(t * speed - 1) * 0.3, Math.sin(t * speed) * 0.3, 0);
  };
  const bounce = (period: number, height: number) => {
    const j = hop((t % period) / period);
    p.all.position.y = j.height * height;
    squash(p.all, j.stretch, size);
    p.all.rotation.x = j.air ? -Math.sin(j.air * TAU) * 0.25 : 0;
    p.paws.forEach((leg, i) => (leg.rotation.x = (i < 2 ? -1 : 1) * j.height * 0.9));
    p.ears.forEach((ear) => (ear.rotation.x = j.air ? 0.5 - j.air : -j.crouch * 0.4));
    mood = j.air ? 'lachen' : mood;
  };
  if (move === 'gehen') trot(9, 0.55, 0.07);
  else if (move === 'laufen' || move === 'fliegen' || move === 'schwimmen') trot(14, 0.9, 0.18);
  else if (move === 'huepfen' || move === 'sprung') bounce(0.9, 0.55);
  else if (move === 'jubeln' || move === 'tanzen') {
    bounce(0.66, 0.38);
    p.all.rotation.y = move === 'tanzen' ? Math.sin(t * 3) * 0.9 : 0;
    p.tail.rotation.y = Math.sin(t * 18) * 0.6;
  } else if (move === 'schlafen' || move === 'schade') {
    p.all.position.y = -0.04;
    p.head.rotation.set(0.45, 0, 0.2);
    p.tail.rotation.y = 0.1;
    mood = move === 'schlafen' ? 'zu' : 'traurig';
  } else {
    // Stehen: Kopf schief legen, Ohr zucken, wedeln
    const tilt = span(t % 5, 1.2, 1.5) - span(t % 5, 2.8, 3.1);
    p.head.rotation.set(Math.sin(t * 2.1) * 0.05, Math.sin(t * 1.1) * 0.3, tilt * 0.32);
    const first = p.ears[0];
    if (first) first.rotation.z = spring((t % 2.7) - 2.2, 8, 26) * 0.6;
    if (move !== 'stehen') mood = 'froh';
  }
  const flap = move === 'gehen' || move === 'stehen' ? Math.sin(t * 3) * 0.08 : Math.sin(t * 16) * 0.7;
  p.wings.forEach((wing, i) => (wing.rotation.z = (i ? 1 : -1) * flap));
  p.face.set(mood);
}

/** Setzt die Gelenke an ihren Platz zurück; die Gelenkspuren der Engine verschieben sie. */
function rest(nodes: readonly Group[]): void {
  for (const node of nodes) node.position.copy((node.userData.rest ??= node.position.clone()) as Group['position']);
}

const DEG = Math.PI / 180;
/** Ein Bildpunkt der 2D-Figur in Metern. */
const PIXEL = 0.01;

type Track = NonNullable<FigurePose['bones'][FigureBone]>;

function track(node: Group, value: Track): void {
  node.rotation.x += -value.rx * DEG;
  node.rotation.y += value.ry * DEG;
  node.rotation.z += -value.rot * DEG;
  node.position.x += value.x * PIXEL;
  node.position.y -= value.y * PIXEL;
}

/** Legt die Gelenkspuren eines Clips über die ruhige Grundhaltung der Figur. */
export function trackHuman(h: HumanRig, pose: FigurePose): void {
  const nodes: Partial<Record<FigureBone, Group>> = { head: h.head, armL: h.arms[0], armR: h.arms[1], foreArmL: h.elbows[0], foreArmR: h.elbows[1], legL: h.legs[0], legR: h.legs[1], shinL: h.knees[0], shinR: h.knees[1] };
  const body = pose.bones.body;
  if (body) {
    h.all.position.x += body.x * PIXEL;
    h.all.position.y -= body.y * PIXEL;
    h.all.scale.set(body.sx, body.sy, body.sx);
    h.hips.rotation.set(-body.rx * DEG, body.ry * DEG, -body.rot * DEG);
  }
  for (const [bone, value] of Object.entries(pose.bones) as [FigureBone, Track][]) {
    const node = nodes[bone];
    if (node) track(node, value);
  }
}

export function trackPet(p: PetRig, size: number, pose: FigurePose): void {
  const body = pose.bones.body;
  if (body) {
    p.all.position.y -= body.y * PIXEL;
    p.all.rotation.set(-body.rx * DEG, body.ry * DEG, -body.rot * DEG);
    p.all.scale.set(size * body.sx, size * body.sy, size * body.sx);
  }
  if (pose.bones.head) track(p.head, pose.bones.head);
  if (pose.bones.tail) track(p.tail, pose.bones.tail);
  p.paws.forEach((leg, i) => {
    const value = pose.bones[i % 2 ? 'legR' : 'legL'];
    if (value) leg.rotation.x = -(value.rx + value.rot) * DEG;
  });
}
