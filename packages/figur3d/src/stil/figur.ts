/*
 * Die gezeichneten Figurstile („Sticker“ als Standard, „Knuffig“, „Anime-Dämmerung“): dieselbe Schnittstelle wie die
 * Klötzchen (`Figure3d`), damit Bühne und Welten sie ohne Umbau zeichnen. Die gespeicherte Figur wird nur gelesen.
 */
import { figureClipFor, mixFigurePoses, passPet, PET_OFFSET_X, sampleFigureClip, type FigurePose, type FigureSpec } from '@brett-und-blatt/engine';
import { Box3, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { Figure3d, Figure3dMix, Figure3dOptions } from '../build';
import { moveFor, poseHuman, posePet, trackHuman, trackPet } from './bewegung';
import { buildHuman, type HumanRig } from './mensch';
import { DRAWN_STYLES, type DrawnStyleId } from './stile';
import { Kit } from './teile';
import { buildPet, type PetRig } from './tier';
import { Props } from './zubehoer';

/** Meter der Zeichnung in Figur-Einheiten (die Klötzchen-Figur ist etwa 32 hoch). */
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

/** Baut statt des Kindes eine andere Gestalt mit denselben Gelenken (die Tiere der Questgeber). */
export type RigBuilder = (kit: Kit, holder: Group) => HumanRig;

export function buildDrawnFigure(spec: FigureSpec, style: DrawnStyleId, options: Figure3dOptions = {}, rig?: RigBuilder): Figure3d {
  const who = options.who ?? 'both';
  const kit = new Kit(DRAWN_STYLES[style], options.grob);
  const root = new Group();
  root.name = `spielfigur-${style}`;
  const holder = new Group();
  holder.scale.setScalar(SCALE);
  root.add(holder);

  let human: HumanRig | null = null;
  let pet: PetRig | null = null;
  let petSize = 1;
  if (rig) human = rig(kit, holder);
  else if (who !== 'pet') human = buildHuman(spec, kit, holder, { ...(options.head ? { head: options.head } : {}), ...(options.bot ? { bot: true } : {}) });
  if (!rig && who !== 'person' && spec.pet.kind !== 'keins') {
    pet = buildPet(spec, kit, holder);
    petSize = passPet(spec.pet.kind).size;
    if (human) pet.all.position.x = (PET_OFFSET_X * 1.05) / SCALE;
  }
  kit.build(holder);
  const look = DRAWN_STYLES[style];
  const props = human ? new Props(kit, human, holder, look.torso * 0.42 + look.hand * 0.6) : null;
  const petX = pet?.all.position.x ?? 0;

  const humanNodes = human ? [human.all, human.hips, human.torso, human.head, ...human.arms, ...human.elbows, ...human.legs, ...human.knees, ...(human.cape ? [human.cape] : [])] : [];
  const lower = human ? [human.all, human.hips, ...human.legs, ...human.knees] : [];
  const petNodes = pet ? [pet.all, pet.trunk, pet.head, pet.tail, ...pet.paws, ...pet.ears, ...pet.wings] : [];

  const sample = (id: string, ms: number, part: 'person' | 'pet'): FigurePose => sampleFigureClip(figureClipFor(id, part) ?? figureClipFor('stehen', part)!, ms, { depth: true });

  /** Stellt die Figur auf einen Clip: lebendige Fassung oder Gelenkspuren der Engine. */
  const stand = (clipId: string, ms: number) => {
    const move = moveFor(clipId);
    poseHuman(human!, move ?? 'stehen', move ? ms : 0);
    if (!move) trackHuman(human!, sample(clipId, ms, 'person'));
  };

  const set = (clipId: string, ms: number) => {
    if (human) stand(clipId, ms);
    if (pet) {
      const petClip = figureClipFor(clipId, 'pet')?.id ?? clipId;
      const move = moveFor(petClip);
      posePet(pet, petSize, move ?? 'stehen', move ? ms : 0);
      if (!move) trackPet(pet, petSize, sample(clipId, ms, 'pet'));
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
    let now = sample(clipId, ms, 'person');
    let own = !moveFor(clipId);
    const over = mix.over ? figureClipFor(mix.over.clip) : undefined;
    if (human && over && mix.over!.ms < over.ms * over.loops) {
      // Obere Schicht: Beine (bzw. alles außer dem Kopf) bleiben bei der Grundbewegung.
      const keep = over.layer === 'gesicht' ? humanNodes.filter((n) => n !== human!.head) : over.layer === 'oben' ? lower : [];
      const old = snapshot(keep);
      stand(mix.over!.clip, mix.over!.ms);
      mixBack(keep, old, 1);
      now = mixFigurePoses(now, sample(mix.over!.clip, mix.over!.ms, 'person'), over.layer);
      own ||= !moveFor(mix.over!.clip);
    }
    if (human) {
      // Gesichter, die ein Clip der Engine kurz zeigt, gehen vor.
      if (own && now.face) human.face.set(({ zu: 'zu', weit: 'staunen', froh: 'lachen', angestrengt: 'eifer' } as const)[now.face]);
      props?.show(now.hold, now.fx, ms);
    }
    const clip = figureClipFor(clipId);
    return !!clip && Number.isFinite(clip.loops) && ms >= clip.ms * clip.loops;
  };

  // Halter für Dinge, die eine Welt in die rechte Hand gibt: in Figur-Einheiten wie bei den Klötzchen.
  if (human) {
    const hand = new Group();
    hand.name = 'hand.halter';
    hand.scale.setScalar(1 / SCALE);
    human.elbows[1].add(hand);
    // Ebenso am Rücken, dicht an der Kleidung in halber Höhe des Rumpfs; `height` ist die Höhe des Rumpfs.
    const back = new Group();
    back.name = 'ruecken.halter';
    back.userData.height = look.torso * SCALE;
    back.scale.setScalar(1 / SCALE);
    back.position.set(0, look.torso * 0.5, -look.width * 0.31);
    human.torso.add(back);
  }

  pose('stehen', 0);
  const bounds = new Box3();
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (object instanceof Mesh && !object.name.endsWith('.umriss') && object.name !== 'gesicht' && !object.name.startsWith('ding')) bounds.expandByObject(object, true);
  });

  return {
    root,
    person: null,
    pet: null,
    ...(human
      ? {
          joints: {
            nodes: new Map(humanNodes.map((node) => [node.name, node] as const)),
            foreArm: (look.torso * 0.42 + look.hand * 0.6) * SCALE,
            hip: human.hipY * SCALE,
          },
        }
      : {}),
    bounds,
    pose,
    ...(human ? { face: human.face.set.bind(human.face) } : {}),
    dispose() {
      props?.dispose();
      human?.face.dispose();
      pet?.face.dispose();
      kit.dispose();
      root.clear();
    },
  };
}
