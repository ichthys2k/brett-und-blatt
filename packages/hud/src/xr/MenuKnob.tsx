/*
 * Knopf „Menü“ an der Haltehand (die Menütaste der Quest gehört dem System, Web-Seiten sehen sie nicht): schwebt außen
 * neben dem Controller, mit dem Strahl oder Finger der anderen Hand zu drücken. Ohne Controller liegt er raumfest unten
 * vor dem Körper. Ein Zeichenaufruf, zwei Dreiecke.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Group } from 'three';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import { XR_FOLLOW, needsFollow, panelPose, type HeadPose } from '../light/panels';
import { headPoseOf, useXrPointerHub } from './HudPanel3D';
import { PanelSurface, XR_COLORS, font, roundRect } from './surface';
import type { XrHand } from './pointer';

const W = 0.085;
const H = 0.042;
/** Lage ohne Controller. */
const REST: HudPanel3DSpec = { widget: 'feed', mount: 'body', distance: 1.0, below: 34, side: -26, slotSize: 0.05, trigger: 'always' };

export function MenuKnob({ holdHand, onPress }: { holdHand: XrHand; onPress: () => void }) {
  const hub = useXrPointerHub();
  const camera = useThree((s) => s.camera);
  const group = useRef<Group>(null);
  const [pxW, pxH] = PanelSurface.sizeFor(W, H);
  const surface = useMemo(() => new PanelSurface(pxW, pxH), [pxW, pxH]);
  const mesh = useMemo(() => {
    const m = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: surface.texture, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
    m.renderOrder = 23;
    m.name = 'menue-knopf';
    return m;
  }, [surface]);
  const draw = useRef((hot: boolean) => {
    surface.draw((ctx, w, h) => {
      ctx.fillStyle = hot ? XR_COLORS.slotHover : XR_COLORS.panel;
      roundRect(ctx, 2, 2, w - 4, h - 4, h * 0.28);
      ctx.fill();
      ctx.lineWidth = Math.max(2, h * 0.07);
      ctx.strokeStyle = hot ? XR_COLORS.selected : XR_COLORS.border;
      ctx.stroke();
      ctx.fillStyle = XR_COLORS.text;
      ctx.font = font(h * 0.5, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Menü', w / 2, h / 2);
      ctx.textAlign = 'left';
      return [{ id: 'menu', x: 0, y: 0, w, h }];
    });
  });
  useEffect(() => draw.current(false), [surface]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      surface.dispose();
    },
    [mesh, surface],
  );
  const press = useRef(onPress);
  press.current = onPress;
  useEffect(() => {
    if (!hub) return;
    return hub.add({
      mesh,
      regionAtUv: () => 'menu',
      regionAtLocal: (p: Vector3) => (Math.abs(p.x) <= W / 2 && Math.abs(p.y) <= H / 2 ? 'menu' : null),
      onHover: (region) => draw.current(region !== null),
      onPress: () => press.current(),
    });
  }, [hub, mesh]);
  const rest = useRef<HeadPose | null>(null);
  const tmp = useMemo(() => ({ at: new Vector3(), head: new Vector3() }), []);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const head = headPoseOf(camera);
    const index = hub ? [0, 1].find((i) => hub.handOf(i) === holdHand) : undefined;
    const controller = index === undefined ? null : hub!.controllers[index]!;
    if (controller?.visible) {
      controller.updateMatrixWorld(true);
      tmp.at.set(holdHand === 'left' ? -0.085 : 0.085, 0.02, 0.04).applyMatrix4(controller.matrixWorld);
      g.position.copy(tmp.at);
      rest.current = null;
    } else {
      if (!rest.current || needsFollow(rest.current, head, XR_FOLLOW)) rest.current = { ...head };
      g.position.set(...panelPose(REST, rest.current).position);
    }
    g.lookAt(tmp.head.set(head.x, head.y, head.z));
    g.updateMatrixWorld(true);
    // Für die Messung im Quest-Nachbau (wie `__ortTafel`): Lage des Knopfs und des Kopfes im Raum der Szene.
    (window as unknown as { __xrMenuKnob?: unknown }).__xrMenuKnob = { at: g.position.toArray(), head };
  });
  return (
    <group ref={group} userData={{ hud: 'root' }}>
      <primitive object={mesh} />
    </group>
  );
}
