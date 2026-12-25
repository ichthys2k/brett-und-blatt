/*
 * Laufen in VR für alle Welten (#2063): Bausteine, die jede Bühne mit Ich-Ansicht gleich benutzt. Die Rechnung steht
 * ohne three in `light/vrWalk.ts`.
 * - `useWorldVrWalk`: eine `VrWalk`-Zustandsmaschine mit Lesen von Kopf und Zeigehand aus dem Bild der Sitzung.
 * - `WorldVrWalkScene`: Brücke zum Renderer, Zielbogen und eigene Arme im Canvas.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import {
  VrWalk,
  type VrAimRay,
  type VrArmLook,
  type VrWalkBeginInput,
  type VrWalkBeginResult,
  type Vec3,
} from '../light';
import { WorldVrArms, type VrForearm } from './WorldVrArms';
import { WorldVrBridge, WorldVrTeleportMarker, applyVrRigOffset, readVrAimRay, readVrHead, type WorldVrStore } from './WorldVr';

export interface WorldVrWalkApi {
  walk: VrWalk;
  /** Zielbogen für `WorldVrTeleportMarker`; wird von `begin` gesetzt. */
  aimRef: RefObject<ReturnType<VrWalk['begin']>['aim']>;
  /** Vor der Bewegung der Figur (Kopf und Zeigehand liest der Baustein aus dem Bild selbst). */
  begin(input: Omit<VrWalkBeginInput, 'session' | 'aimHand'> & { xrFrame?: XRFrame | undefined; session: boolean }): VrWalkBeginResult;
  /** Nach der Bewegung: Kopf über die neuen Füße setzen. */
  end(input: { active: boolean; session: boolean; feet: Vec3; rigYaw: number; xrFrame?: XRFrame | undefined; eyeY?: number }): void;
}

/** Zeigehand beim Teleport ist die Gleit-Hand (links), wie `WorldInputManager`; Linkshänder tauschen im Manager nichts. */
const AIM_HAND = 'left' as const;

export function useWorldVrWalk(store: WorldVrStore): WorldVrWalkApi {
  const walk = useMemo(() => new VrWalk(), []);
  const aimRef = useRef<ReturnType<VrWalk['begin']>['aim']>(null);
  return useMemo<WorldVrWalkApi>(
    () => ({
      walk,
      aimRef,
      begin: ({ xrFrame, ...rest }) => {
        const hand: VrAimRay | null = rest.session && rest.sample.teleportAiming ? readVrAimRay(store, xrFrame, AIM_HAND) : null;
        const result = walk.begin({ ...rest, aimHand: hand });
        aimRef.current = result.aim;
        return result;
      },
      end: ({ xrFrame, ...rest }) => {
        const head = rest.active && rest.session ? readVrHead(store, xrFrame) : null;
        walk.end({ ...rest, head }, (off) => applyVrRigOffset(store, off));
        if (!(rest.active && rest.session)) aimRef.current = null;
      },
    }),
    [store, walk],
  );
}

export interface WorldVrWalkSceneProps {
  store: WorldVrStore;
  api: WorldVrWalkApi;
  /** Eigene Arme zeigen; `null` ohne Arme. Die Palette hängt an `forearmsRef`. */
  arms?: { look: VrArmLook; build?: string; forearmsRef: RefObject<{ left?: VrForearm | null; right?: VrForearm | null }> } | null;
  /** Arme nur in der Sitzung und in der Ich-Ansicht. */
  showArms: boolean;
}

/** Im Canvas: Brücke zum Renderer, Zielbogen und eigene Arme. */
export function WorldVrWalkScene({ store, api, arms, showArms }: WorldVrWalkSceneProps) {
  return (
    <>
      <WorldVrBridge store={store} />
      <WorldVrTeleportMarker aimRef={api.aimRef} />
      {showArms && arms && <WorldVrArms look={arms.look} {...(arms.build !== undefined ? { build: arms.build } : {})} forearmsRef={arms.forearmsRef} />}
    </>
  );
}

/** Was die Bühne vor dem Physikschritt für `WorldVrFollow` hinterlegt: Ich-Ansicht gewünscht und Körperwinkel dieses Bildes. */
export interface WorldVrWalkState {
  want: boolean;
  rigYaw: number;
}

/**
 * Im Canvas, hinter dem Baustein der Physik (die Reihenfolge der `useFrame`-Aufrufe zählt): setzt den Kopf nach dem
 * Physikschritt über die neuen Füße der Figur. `stateRef.current.pos` ist der Fußpunkt (`CharacterMotionState`).
 */
export function WorldVrFollow({ api, walkRef, stateRef }: { api: WorldVrWalkApi; walkRef: RefObject<WorldVrWalkState>; stateRef: RefObject<{ pos: readonly [number, number, number] } | null> }) {
  const gl = useThree((st) => st.gl);
  useFrame((_, __, xrFrame) => {
    const phys = stateRef.current;
    api.end({
      active: walkRef.current.want && phys !== null,
      session: gl.xr.isPresenting,
      feet: phys ? [phys.pos[0], phys.pos[1], phys.pos[2]] : [0, 0, 0],
      rigYaw: walkRef.current.rigYaw,
      xrFrame: xrFrame as XRFrame | undefined,
    });
  });
  return null;
}
