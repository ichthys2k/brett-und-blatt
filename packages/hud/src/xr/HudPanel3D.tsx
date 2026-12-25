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

/**
 * Fußpunkt des Bezugsraums, wie er im laufenden Bild gezeichnet wird. Welten, die die Figur schnell tragen (Gleitflug, Schlitten),
 * reichen ihn herein: Die Tafeln fahren dann mit dem Körper mit, statt der Bewegung hinterherzulaufen; der Drehung und dem Kopf
 * folgen sie weiter nur träge. Ohne Angabe liegen sie wie bisher fest im Raum. Ein vierter Wert ist die Drehung, um die der Träger
 * den Körper inzwischen gedreht hat (Greifenflug): Fest gelegte Tafeln drehen sich dann mit. Ein solcher Träger mit vier Werten ist
 * schon vor dem Bild-Schritt des HUD gesetzt; die Tafeln ziehen dann vor dem Zeigestrahl nach, damit er sie auch in voller Fahrt trifft.
 */
export type XrCarrier = RefObject<readonly [number, number, number, number?] | null>;
export const XrCarrierContext = createContext<XrCarrier | null>(null);

export function useXrPointerHub(): XrPointerHub | null {
  return useContext(XrHudContext);
}

const tmpDir = new Vector3();
const tmpPos = new Vector3();

/** Bild-Schritt der Tafeln: mit vierwertigem Träger vor dem Zeigestrahl (nach der Welt, −1), sonst wie alle. */
const vorDemStrahl = (carrier: XrCarrier | null): number => (carrier?.current?.length === 4 ? -0.5 : 0);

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
  const carrier = useContext(XrCarrierContext);
  /** Lage bezogen auf den Fußpunkt (ohne `carrier` gleich der Lage im Raum). */
  const local = useRef(new Vector3());
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!shown) {
      anchor.current = null;
      return;
    }
    const [cx, cy, cz] = carrier?.current ?? [0, 0, 0];
    const world = headPoseOf(camera);
    const head = { ...world, x: world.x - cx, y: world.y - cy, z: world.z - cz };
    const rule = panel.mount === 'body' ? XR_FOLLOW : { distance: XR_FOLLOW.distance, turnDeg: 181 };
    const first = !anchor.current;
    if (first || needsFollow(anchor.current!, head, rule)) {
      anchor.current = { ...head };
      target.current = panelPose(panel, anchor.current);
    }
    const t = target.current!;
    const k = first ? 1 : Math.min(1, dt / (XR_FOLLOW.seconds / 3));
    const at = local.current;
    at.x += (t.position[0] - at.x) * k;
    at.y += (t.position[1] - at.y) * k;
    at.z += (t.position[2] - at.z) * k;
    g.position.set(at.x + cx, at.y + cy, at.z + cz);
    g.rotation.set(t.pitch, t.yaw, 0, 'YXZ');
    g.updateMatrixWorld(true);
  }, vorDemStrahl(carrier));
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
  /** `at`: getroffene Stelle der Tafel (0..1, von links oben), nur beim Strahl. */
  onPress?: (region: string, at: { x: number; y: number } | null) => void;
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
    let at: { x: number; y: number } | null = null;
    return hub.add({
      mesh,
      regionAtUv: (uv: Vector2) => {
        at = { x: uv.x, y: 1 - uv.y };
        return surface.regionAt(at.x * surface.width, at.y * surface.height);
      },
      ...(direct
        ? { regionAtLocal: (p: Vector3) => (Math.abs(p.x) <= width / 2 && Math.abs(p.y) <= height / 2 ? surface.regionAt((p.x / width + 0.5) * surface.width, (0.5 - p.y / height) * surface.height) : null) }
        : {}),
      onHover: (region) => setHovered(region),
      onPress: (region) => pressRef.current?.(region, at),
    });
  }, [hub, mesh, surface, panel, width, height]);
  usePanelPose(panel, group, shown && !fixedPose);
  const carrier = useContext(XrCarrierContext);
  const camera = useThree((s) => s.camera);
  /** Träger und Kopf beim Legen der festen Tafel. */
  const gelegt = useRef<{ traeger: readonly [number, number, number, number?]; kopf: HeadPose } | null>(null);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g || !fixedPose) return;
    g.position.set(...fixedPose.position);
    g.rotation.set(fixedPose.pitch, fixedPose.yaw, 0, 'YXZ');
    const t = carrier?.current;
    gelegt.current = t ? { traeger: [...t], kopf: headPoseOf(camera) } : null;
  }, [fixedPose, carrier, camera]);
  useFrame(() => {
    const g = group.current;
    const t = carrier?.current;
    const von = gelegt.current;
    if (!g || !fixedPose || !t || !von) return;
    const dreh = (t[3] ?? 0) - (von.traeger[3] ?? 0);
    const [c, s] = [Math.cos(dreh), Math.sin(dreh)];
    const [x, y, z] = fixedPose.position;
    const [rx, rz] = [x - von.kopf.x, z - von.kopf.z];
    g.position.set(
      von.kopf.x + rx * c + rz * s + t[0] - von.traeger[0],
      y + t[1] - von.traeger[1],
      von.kopf.z - rx * s + rz * c + t[2] - von.traeger[2],
    );
    g.rotation.set(fixedPose.pitch, fixedPose.yaw + dreh, 0, 'YXZ');
    g.updateMatrixWorld(true);
  }, vorDemStrahl(carrier));
  return (
    <group ref={group} visible={shown} userData={{ hud: 'root' }}>
      <primitive object={mesh} />
      {children}
    </group>
  );
}
