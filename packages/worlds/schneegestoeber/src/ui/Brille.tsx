import { HudPanel3D, XrHud, xrPulse, type XrHudProps } from '@brett-und-blatt/hud/xr';
import { WorldVrArms, readVrAimRay, type VrForearm, type WorldVrStore, type WorldVrWalkApi } from '@brett-und-blatt/welt3d';
import { teleportAimFrom, type Vec3, type VrArmLook } from '@brett-und-blatt/welt3d/light';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type * as THREE from 'three';

import { ThrowHand, throwFromRay, throwFromSwing, type HandEvent } from '../brille';
import type { MapSpec } from '../map';
import type { Controller } from './controller';
import { drawMap } from './MapCanvas';
import { ringOf } from './progress';
import type { ClientStore } from './store';

/*
 * Alles, was es nur in der Sitzung mit der Brille gibt (erst dann nachgeladen): Arme, Ball in der Wurfhand, Tafeln und zuletzt der
 * Schritt, der den Kopf über die Füße der Figur setzt. Die Rechnung steht in `src/brille.ts`.
 */

/** Lage des Spielbereichs, von `Camera` in `Scene.tsx` je Bild geführt. */
export interface VrRig {
  /** Fußpunkt und Drehung nach diesem Bild. */
  feet: Vec3 | null;
  yaw: number;
  /** Fußpunkt und Drehung, mit denen dieses Bild gezeichnet wird. */
  shown: { current: Vec3 | null };
  shownYaw: number;
}

export type SnowXrHud = Omit<XrHudProps, 'carrier' | 'mapPanel' | 'onCapture' | 'forearms'>;

export interface VrProps {
  vr: WorldVrStore;
  walk: WorldVrWalkApi;
  rig: VrRig;
  hud: SnowXrHud;
  /** Eigene Arme; `null` = ohne. */
  arms: { look: VrArmLook; build?: string } | null;
}

/** Radius des Balls in der Hand (m), etwas kleiner als im Flug, damit er nicht die Sicht nimmt. */
const HELD = 0.055;
/** So weit (m) vor dem Griff liegt er, also auf den Fingern. */
const HELD_AHEAD = 0.08;
const THROW_HAND = 'right' as const;

function HandBall({ vr, walk, rig, store, controller, busy }: Pick<VrProps, 'vr' | 'walk' | 'rig'> & { store: ClientStore; controller: Controller; busy: RefObject<boolean> }) {
  const gl = useThree((s) => s.gl);
  const ball = useRef<THREE.Mesh>(null);
  const hand = useMemo(() => new ThrowHand(), []);
  const felt = useRef({ flash: 0, cue: false });
  useEffect(() => {
    hand.reset();
    return () => {
      controller.handAim = null;
    };
  }, [hand, controller]);
  useFrame((_, __, raw) => {
    const frame = raw as XRFrame | undefined;
    const session = gl.xr.getSession();
    const mesh = ball.current!;
    mesh.visible = false;
    controller.handAim = null;
    const feet = rig.shown.current;
    if (!session || !frame || !feet) return;
    feel(session);
    const source = [...session.inputSources].find((s) => s.handedness === THROW_HAND);
    const down = (i: number): boolean => Boolean(source?.gamepad?.buttons[i]?.pressed || (source?.gamepad?.buttons[i]?.value ?? 0) > 0.5);
    const ray = readVrAimRay(vr, frame, THROW_HAND);
    if (controller.frozen) return hand.reset();
    const event = hand.step({ t: performance.now() / 1000, trigger: down(0), grip: down(1), busy: busy.current, pos: ray?.pos ?? null });
    const head = walk.walk.lastHead;
    const world = ray && head ? teleportAimFrom(feet, head, ray, rig.shownYaw) : null;
    const straight = world ? throwFromRay(world.origin, world.dir, feet) : null;
    if (event) act(event, straight, session);
    if (!hand.holding || !world || !controller.ballReady()) return;
    // Der Ball liegt in der Hand; die Punkte zeigen, wohin er ohne Schwung flöge.
    const [o, d] = [world.origin, world.dir];
    mesh.position.set(o[0] + d[0] * HELD_AHEAD, o[1] + d[1] * HELD_AHEAD, o[2] + d[2] * HELD_AHEAD);
    mesh.visible = true;
    if (hand.holding === 'trigger') controller.handAim = straight;
  });

  const act = (event: NonNullable<HandEvent>, straight: ReturnType<typeof throwFromRay>, session: XRSession): void => {
    if (event.kind === 'back') return;
    const ready = controller.ballReady();
    if (event.kind === 'grab') {
      xrPulse(session, THROW_HAND, ready ? 'select' : 'error');
      const me = store.view?.own.find((f) => f.id === store.me);
      if (!ready && me?.state === 'up' && me.balls === 0 && me.ammo < 0) store.hooks.note({ text: 'Kein Schneeball mehr. X links formt neue.', tone: 'info' });
      return;
    }
    const aim = event.kind === 'swing' ? throwFromSwing(event.velocity, rig.shownYaw) : straight;
    if (!ready || !aim) return;
    controller.throwBall(aim);
    xrPulse(session, THROW_HAND, 'move');
  };

  /** Treffer und Fanghinweis spürt man, weil es in der Brille keine Bildmitte dafür gibt. */
  const feel = (session: XRSession): void => {
    const flash = store.actors.get(store.me)?.flash ?? 0;
    const me = store.view?.own.find((f) => f.id === store.me);
    const cue = Boolean(me && store.view && ringOf(store.view, me)?.tone === 'catch');
    if (flash > felt.current.flash + 0.2) xrPulse(session, null, 'move');
    if (cue && !felt.current.cue) xrPulse(session, null, 'turn');
    felt.current = { flash, cue };
  };

  return (
    <mesh ref={ball} visible={false} frustumCulled={false}>
      <sphereGeometry args={[HELD, 12, 10]} />
      <meshLambertMaterial emissive="#8899aa" />
    </mesh>
  );
}

const MAP_SIZE = 0.5;
const MAP_MS = 500;

/** Karte als Tafel links: dasselbe Bild wie am Bildschirm, höchstens zweimal je Sekunde neu; der Strahl wählt eine Stelle. */
function MapTafel({ panel, map, store, controller }: { panel: Parameters<NonNullable<XrHudProps['mapPanel']>>[0]; map: MapSpec; store: ClientStore; controller: Controller }) {
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setStamp((n) => n + 1), MAP_MS);
    return () => window.clearInterval(id);
  }, []);
  return (
    <HudPanel3D
      panel={panel}
      width={MAP_SIZE}
      height={MAP_SIZE}
      version={stamp}
      onPress={(_, at) => at && controller.pickOnMap(store.mapPoint(at.x, at.y))}
      draw={(g, w, h) => {
        g.save();
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        drawMap(g, w, { map, store, controller, names: w / 27 });
        g.restore();
        return [{ id: 'karte', x: 0, y: 0, w, h }];
      }}
    />
  );
}

/** Zuletzt im Bild: Kopf über die neuen Füße setzen (wirkt ab dem nächsten Bild). */
function Follow({ walk, rig }: Pick<VrProps, 'walk' | 'rig'>) {
  useFrame((_, __, frame) => {
    if (rig.feet) walk.end({ active: true, session: true, feet: rig.feet, rigYaw: rig.yaw, xrFrame: frame as XRFrame | undefined });
  });
  return null;
}

export function Brille({ vr, walk, rig, hud, arms, store, controller, map }: VrProps & { store: ClientStore; controller: Controller; map: MapSpec }) {
  const forearms = useRef<{ left?: VrForearm | null; right?: VrForearm | null }>({});
  const busy = useRef(false);
  const left = useRef(false);
  useEffect(
    () => () => {
      for (const h of ['left', 'right'] as const) controller.manager.setXrCapture(h, false);
    },
    [controller],
  );
  return (
    <>
      {arms && <WorldVrArms look={arms.look} {...(arms.build !== undefined ? { build: arms.build } : {})} forearmsRef={forearms} />}
      <HandBall vr={vr} walk={walk} rig={rig} store={store} controller={controller} busy={busy} />
      <XrHud
        {...hud}
        carrier={rig.shown}
        forearms={arms ? forearms : null}
        mapPanel={(panel) => <MapTafel panel={panel} map={map} store={store} controller={controller} />}
        onCapture={(hand, captured) => {
          controller.manager.setXrCapture(hand, captured);
          (hand === THROW_HAND ? busy : left).current = captured;
        }}
        // Zeigt links gerade auf eine Tafel, gehört ihr der Abzug.
        onAction={(id) => !(left.current && id === 'benutzen') && hud.onAction(id)}
      />
      <Follow walk={walk} rig={rig} />
    </>
  );
}
