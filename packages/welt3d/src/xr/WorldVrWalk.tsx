/*
 * Laufen in VR für alle Welten (#2063): Bausteine, die jede Bühne mit Ich-Ansicht gleich benutzt. Die Rechnung steht
 * ohne three in `light/vrWalk.ts`.
 * - `useVrLocomotionSettings`: die Einstellungen (Gleiten/Teleport, Drehen, Abdunklung, Arme) je Gerät, für alle Welten
 *   gemeinsam unter `brett-und-blatt:welt-vr-gehen`.
 * - `useWorldVrWalk`: eine `VrWalk`-Zustandsmaschine mit Lesen von Kopf und Zeigehand aus dem Bild der Sitzung.
 * - `WorldVrWalkScene`: Brücke zum Renderer, Zielbogen und eigene Arme im Canvas.
 */
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import {
  DEFAULT_VR_LOCOMOTION,
  VR_LOCOMOTION_KEY,
  VrWalk,
  parseVrLocomotion,
  serializeVrLocomotion,
  type VrAimRay,
  type VrArmLook,
  type VrLocomotionSettings,
  type VrWalkBeginInput,
  type VrWalkBeginResult,
  type Vec3,
} from '../light';
import { WorldVrArms, type VrForearm } from './WorldVrArms';
import { WorldVrBridge, WorldVrTeleportMarker, applyVrRigOffset, readVrAimRay, readVrHead, type WorldVrStore } from './WorldVr';

/** Einstellungen des Laufens in VR; Änderungen werden je Gerät gespeichert und gelten in allen Welten. */
export function useVrLocomotionSettings(): [VrLocomotionSettings, (patch: Partial<VrLocomotionSettings>) => void] {
  const [settings, setSettings] = useState<VrLocomotionSettings>(() => {
    try {
      return parseVrLocomotion(typeof window === 'undefined' ? null : window.localStorage.getItem(VR_LOCOMOTION_KEY));
    } catch {
      return { ...DEFAULT_VR_LOCOMOTION };
    }
  });
  const patch = useCallback((p: Partial<VrLocomotionSettings>) => {
    setSettings((cur) => {
      const next = { ...cur, ...p };
      try {
        window.localStorage.setItem(VR_LOCOMOTION_KEY, serializeVrLocomotion(next));
      } catch {
        // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
      }
      return next;
    });
  }, []);
  return [settings, patch];
}

export interface WorldVrWalkApi {
  walk: VrWalk;
  /** Zielbogen für `WorldVrTeleportMarker`; wird von `begin` gesetzt. */
  aimRef: RefObject<ReturnType<VrWalk['begin']>['aim']>;
  /** Vor der Bewegung der Figur (Kopf und Zeigehand liest der Baustein aus dem Bild selbst). */
  begin(input: Omit<VrWalkBeginInput, 'session' | 'aimHand'> & { xrFrame?: XRFrame | undefined; session: boolean }): VrWalkBeginResult;
  /** Nach der Bewegung: Kopf über die neuen Füße setzen. */
  end(input: { active: boolean; session: boolean; feet: Vec3; rigYaw: number; xrFrame?: XRFrame | undefined }): void;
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
