/*
 * Stil-Demos hinter `?figurstil=…`: dieselbe Schnittstelle wie die Klötzchen (`Figure3d`), damit Bühne und Welten sie
 * ohne Umbau zeichnen. Die gespeicherte Figur wird nur gelesen. Gegenstände und Effekte der Clips fehlen noch.
 */
import { figureClipFor, passPet, PET_OFFSET_X, type FigureSpec } from '@brett-und-blatt/engine';
import { Box3, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { Figure3d, Figure3dMix, Figure3dOptions } from '../build';
import { demoMoveFor, poseHuman, posePet } from './bewegung';
import { buildHuman, type HumanRig } from './mensch';
import { DEMO_STYLES, type DemoStyleId } from './stile';
import { Kit } from './teile';
import { buildPet, type PetRig } from './tier';

/** Meter der Demo in Figur-Einheiten (die Klötzchen-Figur ist etwa 32 hoch). */
const SCALE = 10.5;

interface Snapshot {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
}

const snapshot = (nodes: readonly Group[]): Snapshot[] => nodes.map((n) => ({ position: n.position.clone(), quaternion: n.quaternion.clone(), scale: n.scale.clone() }));

/** Mischt die gemerkte Stellung mit Gewicht `w` zurück über die jetzige. */
function mixBack(nodes: readonly Group[], from: readonly Snapshot[], w: number): void {
  nodes.forEach((node, i) => {
    const old = from[i]!;
    node.position.lerp(old.position, w);
    node.quaternion.slerp(old.quaternion, w);
    node.scale.lerp(old.scale, w);
  });
}

export function buildDemoFigure(spec: FigureSpec, style: DemoStyleId, options: Figure3dOptions = {}): Figure3d {
  const who = options.who ?? 'both';
  const kit = new Kit(DEMO_STYLES[style]);
  const root = new Group();
  root.name = `spielfigur-${style}`;
  const holder = new Group();
  holder.scale.setScalar(SCALE);
  root.add(holder);

  let human: HumanRig | null = null;
  let pet: PetRig | null = null;
  let petSize = 1;
  if (who !== 'pet') human = buildHuman(spec, kit, holder);
  if (who !== 'person' && spec.pet.kind !== 'keins') {
    pet = buildPet(spec, kit, holder);
    petSize = passPet(spec.pet.kind).size;
    if (human) pet.all.position.x = (PET_OFFSET_X * 1.05) / SCALE;
  }
  kit.build();
  const petX = pet?.all.position.x ?? 0;

  const humanNodes = human ? [human.all, human.hips, human.torso, human.head, ...human.arms, ...human.elbows, ...human.legs, ...human.knees, ...(human.cape ? [human.cape] : [])] : [];
  const lower = human ? [human.all, human.hips, ...human.legs, ...human.knees] : [];
  const petNodes = pet ? [pet.all, pet.trunk, pet.head, pet.tail, ...pet.paws, ...pet.ears, ...pet.wings] : [];

  const set = (clipId: string, ms: number) => {
    if (human) poseHuman(human, demoMoveFor(clipId), ms);
    if (pet) {
      posePet(pet, petSize, demoMoveFor(clipId), ms);
      pet.all.position.x = petX;
    }
  };

  const pose = (clipId: string, ms: number, mix: Figure3dMix = {}): boolean => {
    const blend = mix.from && mix.from.t < 1 ? mix.from : null;
    if (blend) {
      set(blend.clip, blend.ms);
      const old = snapshot([...humanNodes, ...petNodes]);
      set(clipId, ms);
      mixBack([...humanNodes, ...petNodes], old, 1 - Math.max(0, blend.t));
    } else set(clipId, ms);
    const over = mix.over ? figureClipFor(mix.over.clip) : undefined;
    if (human && over && mix.over!.ms < over.ms * over.loops) {
      // Obere Schicht: Beine (bzw. alles außer dem Kopf) bleiben bei der Grundbewegung.
      const keep = over.layer === 'gesicht' ? humanNodes.filter((n) => n !== human!.head) : over.layer === 'oben' ? lower : [];
      const old = snapshot(keep);
      poseHuman(human, demoMoveFor(mix.over!.clip), mix.over!.ms);
      mixBack(keep, old, 1);
    }
    const clip = figureClipFor(clipId);
    return !!clip && Number.isFinite(clip.loops) && ms >= clip.ms * clip.loops;
  };

  pose('stehen', 0);
  const bounds = new Box3();
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (object instanceof Mesh && !object.name.endsWith('.umriss') && object.name !== 'gesicht') bounds.expandByObject(object, true);
  });

  return {
    root,
    person: null,
    pet: null,
    bounds,
    pose,
    dispose() {
      human?.face.dispose();
      pet?.face.dispose();
      kit.dispose();
      root.clear();
    },
  };
}
