import { AvatarRig3D, XrBubbles, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { Suspense, useRef, type RefObject } from 'react';
import type { Object3D } from 'three';
import { MitspielerNamen } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { SprechblasenSchicht, ZeigeMarken } from '../Sozial';
import { AuskunftFigur, Lotse } from '../Lotse';
import { ZielMarke } from '../ZielMarke';
import type { Nebenwelt } from '../../nebenwelt/typen';
import { SPAWN } from '../../spec';
import type { Welt } from '../../welt';
import { Kiepe } from './Kiepe';
import { seedOf, NIEMAND_REF } from './constants';
import type { SceneProps, FigureState } from './types';
import type { KenneyOutline } from '@brett-und-blatt/kenney3d';

export interface PeopleLayerProps {
  vr: SceneProps['vr'];
  spec: SceneProps['spec'];
  pose: RefObject<AvatarPoseRefState>;
  golf: SceneProps['golf'];
  acker: SceneProps['acker'];
  fuehrt: SceneProps['fuehrt'];
  marke: SceneProps['marke'];
  ichAnsicht: boolean;
  amAbschlag: ReadonlySet<string>;
  kontur: KenneyOutline | undefined;
  remotes: SceneProps['remotes'];
  naehe: { fig: ReadonlySet<string>; pet: ReadonlySet<string> };
  schlitten: SceneProps['schlitten'];
  poseRefs: SceneProps['poseRefs'];
  sozial: SceneProps['sozial'];
  welt: Welt;
  /** Lage der eigenen Figur. */
  state: RefObject<FigureState>;
  boden: (x: number, z: number) => number;
  onDa: SceneProps['onDa'];
  neben: Nebenwelt | null;
  /** Die eigene Figur hält eine Schaufel und trägt die Kiepe. */
  graebt: boolean;
}

const SCHAUFEL = { kind: 'schaufel', headColor: '#aeb4bb' } as const;

/** Die eigene Figur, die Mitspieler, Begleiter, Marken, Sprechblasen und Namen. */
export function PeopleLayer({ vr, spec, pose, golf, acker, fuehrt, marke, ichAnsicht, amAbschlag, kontur, remotes, naehe, schlitten, poseRefs, sozial, welt, state, boden, onDa, neben, graebt }: PeopleLayerProps) {
  const hand = useRef<Object3D | null>(null);
  return (
    <>
      {/* In VR steht der Kopf in der eigenen Figur: dort wird sie nicht gezeichnet (andere sehen sie weiter). */}
      {!vr.presenting && <AvatarRig3D spec={spec} poseRef={{ get current() { return pose.current; } } as RefObject<AvatarPoseRefState>} quality="einfach" showPet={!golf.spielt && !acker.partie && !(fuehrt && marke)} heldTool={graebt ? SCHAUFEL : null} handBoneRef={hand} hidePerson={ichAnsicht || amAbschlag.has('')} outline={Boolean(kontur)} />}
      {graebt && !vr.presenting && (
        <Suspense fallback={null}>
          <Kiepe spec={spec} bone={hand} />
        </Suspense>
      )}
      {remotes.filter((r) => naehe.fig.has(r.id) && !schlitten.mitfahrer.includes(r.id)).map((r) => {
        let ref = poseRefs.current.get(r.id);
        if (!ref) {
          ref = { current: { pos: [SPAWN[0], 0, SPAWN[1]], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
          poseRefs.current.set(r.id, ref);
        }
        return <AvatarRig3D key={r.id} spec={r.spec} poseRef={ref} quality="einfach" showPet={naehe.pet.has(r.id) && r.spec.pet.kind !== 'keins'} hidePerson={amAbschlag.has(r.id)} outline={Boolean(kontur)} seed={seedOf(r.id)} fadeRef={sozial.fade(r.id)} />;
      })}
      <ZeigeMarken marks={sozial.marks} />
      <ZielMarke welt={welt} marke={marke} figur={state} hoehe={boden} onDa={onDa} />
      {!neben && <AuskunftFigur welt={welt} figur={state} />}
      {fuehrt && marke && <Lotse welt={welt} spec={spec} marke={marke} figur={state} outline={Boolean(kontur)} />}
      <SprechblasenSchicht bubbles={sozial.bubbles} poseOf={sozial.poseOf} ownId={sozial.ownId} hiddenRef={NIEMAND_REF} calmRef={sozial.ruhe} overlayRef={sozial.bubbleOverlay} liftRef={sozial.namenHoehe} />
      <XrBubbles bubbles={sozial.bubbles} poseOf={sozial.poseOf} ownId={sozial.ownId} hiddenRef={NIEMAND_REF} calmRef={sozial.ruhe} />
      <MitspielerNamen
        members={remotes.map((r) => ({ id: r.id, name: sozial.namesRef.current.get(r.id) ?? '' }))}
        getPoseRef={(id) => poseRefs.current.get(id) ?? { current: null }}
        selfPoseRef={sozial.ownPoseRef}
      />
    </>
  );
}
