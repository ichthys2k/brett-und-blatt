/*
 * Tafel im Raum (HUD H3 #1806, Abschnitt 3.5 und 5): eine Fläche mit Canvas-Textur, gelegt nach `HudPanel3D`
 * (Tischkante raumfest, vor dem Körper träge mitlaufend; nie kopffest). Strahl und – bei Tafeln in Armreichweite –
 * direktes Antippen über den `XrPointerHub`. Ein Zeichenaufruf, zwei Dreiecke, kein Licht.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Camera, type Group, type Vector2 } from 'three';
import { XR_FOLLOW, isDirectPanel, needsFollow, panelPose, type HeadPose, type PanelPose } from '../light/panels';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import type { XrPointerHub } from './pointer';
import { PanelSurface, type Region } from './surface';

export const XrHudContext = createContext<XrPointerHub | null>(null);

export function useXrPointerHub(): XrPointerHub | null {
  return useContext(XrHudContext);
}

const tmpDir = new Vector3();
const tmpPos = new Vector3();

/** Kopflage aus der Kamera (in VR führt three sie aus der Brille nach). */
export function headPoseOf(camera: Camera): HeadPose {
  camera.getWorldPosition(tmpPos);
  camera.getWorldDirection(tmpDir);
  return { x: tmpPos.x, y: tmpPos.y, z: tmpPos.z, yaw: Math.atan2(-tmpDir.x, -tmpDir.z) };
}

/**
 * Legt eine Gruppe nach der Tafel-Beschreibung: beim Erscheinen an der gemerkten Kopflage, danach raumfest; mitlaufende
 * Tafeln ziehen erst nach mehr als 1,5 m Weg oder 60° Drehung träge (0,3 s) nach. Die laufende Kopflage wird nie direkt
 * übernommen (kein kopffestes Element, Abschnitt 3.5).
 */
export function usePanelPose(panel: HudPanel3DSpec, ref: RefObject<Group | null>, shown: boolean): void {
  const camera = useThree((s) => s.camera);
  const anchor = useRef<HeadPose | null>(null);
  const target = useRef<PanelPose | null>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!shown) {
      anchor.current = null;
      return;
    }
    const head = headPoseOf(camera);
    const rule = panel.mount === 'body' ? XR_FOLLOW : { distance: XR_FOLLOW.distance, turnDeg: 181 };
    const first = !anchor.current;
    if (first || needsFollow(anchor.current!, head, rule)) {
      anchor.current = { ...head };
      target.current = panelPose(panel, anchor.current);
    }
    const t = target.current!;
    const k = first ? 1 : Math.min(1, dt / (XR_FOLLOW.seconds / 3));
    g.position.x += (t.position[0] - g.position.x) * k;
    g.position.y += (t.position[1] - g.position.y) * k;
    g.position.z += (t.position[2] - g.position.z) * k;
    g.rotation.set(t.pitch, t.yaw, 0, 'YXZ');
  });
}

export interface HudPanel3DProps {
  panel: HudPanel3DSpec;
  /** Größe der Tafel in Metern. */
  width: number;
  height: number;
  /** Zeichnet die Tafel und gibt die Bereiche (in Bildpunkten) zurück; `hovered` = Bereich unter dem Strahl. */
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, hovered: string | null) => Region[];
  /** Neu zeichnen, sobald sich dieser Wert ändert (sonst nie, Leitplanke 8). */
  version: unknown;
  onPress?: (region: string) => void;
  shown?: boolean;
  /** Zeichenfolge über der Welt (Fenster liegen über Fächer und Anzeige). */
  renderOrder?: number;
  /** Feste Lage im Raum (raumfest, einmal gelegt); ersetzt die Lage nach `panel`. */
  fixedPose?: { position: [number, number, number]; yaw: number; pitch: number } | null;
  children?: ReactNode;
}

/** Tafel mit Canvas-Text, gelegt nach `panel`. */
export function HudPanel3D({ panel, width, height, draw, version, onPress, shown = true, renderOrder = 20, fixedPose = null, children }: HudPanel3DProps) {
  const hub = useXrPointerHub();
  const group = useRef<Group>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pxW, pxH] = PanelSurface.sizeFor(width, height);
  const surface = useMemo(() => new PanelSurface(pxW, pxH), [pxW, pxH]);
  const mesh = useMemo(() => {
    const m = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: surface.texture, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
    m.renderOrder = renderOrder;
    m.name = 'tafel';
    return m;
  }, [surface, width, height, renderOrder]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      surface.dispose();
    },
    [mesh, surface],
  );
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    surface.draw((ctx, w, h) => drawRef.current(ctx, w, h, hovered));
  }, [surface, version, hovered]);
  const pressRef = useRef(onPress);
  pressRef.current = onPress;
  useEffect(() => {
    if (!hub) return;
    const direct = isDirectPanel(panel);
    return hub.add({
      mesh,
      regionAtUv: (uv: Vector2) => surface.regionAt(uv.x * surface.width, (1 - uv.y) * surface.height),
      ...(direct
        ? { regionAtLocal: (p: Vector3) => (Math.abs(p.x) <= width / 2 && Math.abs(p.y) <= height / 2 ? surface.regionAt((p.x / width + 0.5) * surface.width, (0.5 - p.y / height) * surface.height) : null) }
        : {}),
      onHover: (region) => setHovered(region),
      onPress: (region) => pressRef.current?.(region),
    });
  }, [hub, mesh, surface, panel, width, height]);
  usePanelPose(panel, group, shown && !fixedPose);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g || !fixedPose) return;
    g.position.set(...fixedPose.position);
    g.rotation.set(fixedPose.pitch, fixedPose.yaw, 0, 'YXZ');
  }, [fixedPose]);
  return (
    <group ref={group} visible={shown} userData={{ hud: 'root' }}>
      <primitive object={mesh} />
      {children}
    </group>
  );
}
