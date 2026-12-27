/*
 * VR-Sitzung der Welten in der Web-App (HUD H3 #1806): ein Knopf „In VR betreten“ startet eine WebXR-Sitzung
 * (`immersive-vr`, Boden als Bezug, Handtracking optional) auf dem Renderer der Bühne. Die Bühne hängt `WorldVrBridge`
 * in ihren Canvas und zeigt `WorldVrButton` in der Kopfzeile; der Knopf erscheint nur, wenn der Browser VR kann
 * (Meta Quest, Quest-Nachbau IWER der Messung `scripts/welt-vr-messung.mjs`). Ohne Fremdbibliothek: three spricht WebXR selbst.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { WebGLRenderer } from 'three';
import type { TeleportAim, VrRigOffset } from '../light/vrLocomotion';
import { createWorldVrStore, dismissVrReturn, suspendWorldVr, vrReturnVisible, type WorldVrStore } from '../light/vrStore';

export { createWorldVrStore, suspendWorldVr, type WorldVrStore };

function emit(store: WorldVrStore): void {
  for (const fn of store.listeners) fn();
}

/** Im Canvas: meldet den Renderer und schaltet WebXR am Renderer ein (ohne Sitzung zeichnet three wie gewohnt). */
export function WorldVrBridge({ store }: { store: WorldVrStore }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.xr.enabled = true;
    store.gl = gl;
    const start = () => {
      store.baseSpace = (gl.xr.getReferenceSpace() as XRReferenceSpace | null) ?? null;
      store.presenting = true;
      store.returnOffer = false;
      emit(store);
    };
    const end = () => {
      store.baseSpace = null;
      store.presenting = false;
      emit(store);
    };
    gl.xr.addEventListener('sessionstart', start);
    gl.xr.addEventListener('sessionend', end);
    return () => {
      gl.xr.removeEventListener('sessionstart', start);
      gl.xr.removeEventListener('sessionend', end);
      if (store.gl === gl) store.gl = null;
    };
  }, [gl, store]);
  return null;
}

/** Läuft gerade eine VR-Sitzung? */
export function useWorldVrPresenting(store: WorldVrStore): boolean {
  return useSyncExternalStore(
    (fn) => {
      store.listeners.add(fn);
      return () => void store.listeners.delete(fn);
    },
    () => store.presenting,
    () => false,
  );
}

interface NavigatorXrLike {
  isSessionSupported?: (mode: string) => Promise<boolean>;
  requestSession?: (mode: string, init?: { optionalFeatures?: string[] }) => Promise<unknown>;
}

function navigatorXr(): NavigatorXrLike | null {
  if (typeof navigator === 'undefined') return null;
  return ((navigator as unknown as { xr?: NavigatorXrLike }).xr ?? null) as NavigatorXrLike | null;
}

/** Kann der Browser eine VR-Sitzung starten? (Ergebnis kommt nach dem ersten Bild.) */
export function useWorldVrSupported(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    let alive = true;
    const xr = navigatorXr();
    void xr?.isSessionSupported?.('immersive-vr').then(
      (ok) => alive && setSupported(Boolean(ok)),
      () => alive && setSupported(false),
    );
    return () => {
      alive = false;
    };
  }, []);
  return supported;
}

/** Startet die Sitzung auf dem gemeldeten Renderer; wirft, wenn der Browser ablehnt. */
export async function enterWorldVr(store: WorldVrStore): Promise<void> {
  const xr = navigatorXr();
  const gl = store.gl;
  if (!xr?.requestSession || !gl) throw new Error('VR ist hier nicht verfügbar.');
  const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  gl.xr.setReferenceSpaceType('local-floor');
  await gl.xr.setSession(session as XRSession);
}

export function exitWorldVr(store: WorldVrStore): void {
  void store.gl?.xr.getSession()?.end();
}

export interface WorldVrButtonProps {
  store: WorldVrStore;
  className?: string;
  /** Vor dem Start: z. B. auf die VR-Kamera der Welt (`WorldInfo.vrCamera`) umschalten. */
  onEnter?: () => void;
  onError?: (message: string) => void;
}

/** Knopf „In VR betreten“ bzw. „VR verlassen“; ohne VR-fähigen Browser nicht da. */
export function WorldVrButton({ store, className, onEnter, onError }: WorldVrButtonProps) {
  const supported = useWorldVrSupported();
  const presenting = useWorldVrPresenting(store);
  const toggle = useCallback(() => {
    if (presenting) {
      exitWorldVr(store);
      return;
    }
    onEnter?.();
    enterWorldVr(store).catch((e: unknown) => onError?.(e instanceof Error ? e.message : 'VR ließ sich nicht starten.'));
  }, [presenting, store, onEnter, onError]);
  if (!supported) return null;
  return (
    <button type="button" className={className} data-world-vr={presenting ? 'aktiv' : 'bereit'} aria-pressed={presenting} onClick={toggle}>
      {presenting ? 'VR verlassen' : 'In VR betreten'}
    </button>
  );
}

/**
 * Für Welten: Geht während der Sitzung ein Fenster am Bildschirm auf (`windowOpen`), endet die Sitzung sauber, denn
 * in der Brille sieht man es nicht. Beim Verlassen der Welt endet sie ebenfalls. Fenster, die es als VR-Tafel gibt,
 * gehören nicht in `windowOpen`.
 */
export function useWorldVrWindowGuard(store: WorldVrStore, windowOpen: boolean): void {
  const presenting = useWorldVrPresenting(store);
  useEffect(() => {
    if (presenting && windowOpen) suspendWorldVr(store);
  }, [presenting, windowOpen, store]);
  useEffect(() => () => exitWorldVr(store), [store]);
}

export interface WorldVrReturnProps {
  store: WorldVrStore;
  /** Ein Fenster ist noch offen: Der Knopf wartet. */
  blocked?: boolean;
  /** Wie beim `WorldVrButton`: Kamera umschalten, offene Menüs schließen. */
  onEnter?: () => void;
  onError?: (message: string) => void;
}

/** Großer Knopf „Zurück in die Brille“, nachdem ein Fenster die Sitzung beendet hat (WebXR verlangt einen Klick). */
export function WorldVrReturn({ store, blocked = false, onEnter, onError }: WorldVrReturnProps) {
  const visible = useSyncExternalStore(
    (fn) => {
      store.listeners.add(fn);
      return () => void store.listeners.delete(fn);
    },
    () => vrReturnVisible(store, blocked),
    () => false,
  );
  if (!visible) return null;
  return (
    <div data-world-vr-return="" style={{ position: 'fixed', left: '50%', bottom: '18%', transform: 'translateX(-50%)', zIndex: 60, display: 'flex', gap: 8, whiteSpace: 'nowrap' }}>
      <button
        type="button"
        className="bub-game-button bub-game-button-primary"
        style={{ minHeight: 56, padding: '0 28px', fontSize: '1.15rem' }}
        onClick={() => {
          onEnter?.();
          enterWorldVr(store).catch((e: unknown) => onError?.(e instanceof Error ? e.message : 'VR ließ sich nicht starten.'));
        }}
      >
        Zurück in die Brille
      </button>
      <button type="button" className="bub-game-button" style={{ minWidth: 56, minHeight: 56 }} aria-label="Hinweis schließen" onClick={() => dismissVrReturn(store)}>
        ✕
      </button>
    </div>
  );
}

export interface VrHeadPose {
  /** Kopfstelle im unverschobenen Raum (Boden = 0). */
  pos: [number, number, number];
  /** Blickrichtung (nach vorn) im unverschobenen Raum. */
  dir: [number, number, number];
}

/**
 * Kopf im unverschobenen Raum aus dem Bild der Sitzung; null, wenn (noch) kein Kopf gemeldet wird.
 * Gebraucht für `vrRigOffset`, damit die Figur unter dem Kopf steht (Gehen in VR, #1974).
 */
export function readVrHead(store: WorldVrStore, frame: XRFrame | null | undefined): VrHeadPose | null {
  const base = store.baseSpace;
  if (!base || !frame) return null;
  const pose = frame.getViewerPose(base);
  if (!pose) return null;
  const p = pose.transform.position;
  const q = pose.transform.orientation;
  // (0, 0, -1) mit dem Quaternion gedreht.
  const dir: [number, number, number] = [
    -2 * (q.x * q.z + q.w * q.y),
    -2 * (q.y * q.z - q.w * q.x),
    -(1 - 2 * (q.x * q.x + q.y * q.y)),
  ];
  return { pos: [p.x, p.y, p.z], dir };
}

/** Verschiebt und dreht den Bezugsraum der laufenden Sitzung (wirkt ab dem nächsten Bild). */
export function applyVrRigOffset(store: WorldVrStore, offset: VrRigOffset): boolean {
  const base = store.baseSpace;
  const gl = store.gl;
  if (!base || !gl || typeof XRRigidTransform === 'undefined') return false;
  const [x, y, z] = offset.position;
  const [qx, qy, qz, qw] = offset.orientation;
  gl.xr.setReferenceSpace(base.getOffsetReferenceSpace(new XRRigidTransform({ x, y, z, w: 1 }, { x: qx, y: qy, z: qz, w: qw })));
  return true;
}

export interface WorldVrTeleportMarkerProps {
  /** Wird im Bild von der Welt gesetzt; null = nicht zielen. */
  aimRef: { current: TeleportAim | null };
}

const MAX_ARC_POINTS = 64;

/** Zielbogen und Ring am Zielort des Teleports (grün gültig, rot ungültig). Nur sichtbar, solange `aimRef` etwas hält. */
export function WorldVrTeleportMarker({ aimRef }: WorldVrTeleportMarkerProps) {
  const parts = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(MAX_ARC_POINTS * 3), 3));
    geometry.setDrawRange(0, 0);
    const lineMat = new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false });
    const line = new Line(geometry, lineMat);
    line.frustumCulled = false;
    line.renderOrder = 90;
    line.visible = false;
    const ringGeo = new RingGeometry(0.22, 0.34, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({ color: '#7be07b', transparent: true, opacity: 0.85, depthTest: false });
    const ring = new Mesh(ringGeo, ringMat);
    ring.renderOrder = 91;
    ring.visible = false;
    return { geometry, lineMat, line, ringGeo, ringMat, ring };
  }, []);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      parts.lineMat.dispose();
      parts.ringGeo.dispose();
      parts.ringMat.dispose();
    },
    [parts],
  );
  useFrame(() => {
    const aim = aimRef.current;
    if (!aim) {
      parts.line.visible = false;
      parts.ring.visible = false;
      return;
    }
    const attr = parts.geometry.getAttribute('position') as Float32BufferAttribute;
    const n = Math.min(MAX_ARC_POINTS, aim.points.length);
    for (let i = 0; i < n; i += 1) attr.setXYZ(i, aim.points[i]![0], aim.points[i]![1], aim.points[i]![2]);
    attr.needsUpdate = true;
    parts.geometry.setDrawRange(0, n);
    parts.line.visible = n > 1;
    const color = aim.target ? '#7be07b' : '#e07b7b';
    parts.lineMat.color.set(color);
    parts.ringMat.color.set(color);
    const end = aim.target ?? aim.points[aim.points.length - 1];
    if (end) {
      parts.ring.position.set(end[0], end[1] + 0.03, end[2]);
      parts.ring.visible = true;
    } else {
      parts.ring.visible = false;
    }
  });
  return (
    <>
      <primitive object={parts.line} />
      <primitive object={parts.ring} />
    </>
  );
}

/**
 * Zeigestrahl einer Hand (Controller oder Handtracking) im unverschobenen Raum aus dem Bild der Sitzung; null, wenn die
 * Hand keinen Strahl meldet. Gebraucht für den Teleport-Zielbogen von der Hand (`teleportAimFrom`).
 */
export function readVrAimRay(store: WorldVrStore, frame: XRFrame | null | undefined, hand: 'left' | 'right'): VrHeadPose | null {
  const base = store.baseSpace;
  const session = store.gl?.xr.getSession();
  if (!base || !frame || !session) return null;
  const source = [...session.inputSources].find((s) => s.handedness === hand && s.targetRaySpace);
  const pose = source ? frame.getPose(source.targetRaySpace, base) : undefined;
  if (!pose) return null;
  const p = pose.transform.position;
  const q = pose.transform.orientation;
  const dir: [number, number, number] = [
    -2 * (q.x * q.z + q.w * q.y),
    -2 * (q.y * q.z - q.w * q.x),
    -(1 - 2 * (q.x * q.x + q.y * q.y)),
  ];
  return { pos: [p.x, p.y, p.z], dir };
}

/**
 * Zeigestrahl einer Hand in den Koordinaten der Szene (aktueller, verschobener Bezugsraum) aus dem Bild der Sitzung – zum
 * Zielen in der Welt (Bauen in VR); null, wenn die Hand keinen Strahl meldet. Richtung ist auf Länge 1.
 */
export function readVrWorldRay(
  xr: { getSession(): XRSession | null; getReferenceSpace(): XRReferenceSpace | null },
  frame: XRFrame | null | undefined,
  hand: 'left' | 'right' = 'right',
): VrHeadPose | null {
  const session = xr.getSession();
  const space = xr.getReferenceSpace();
  if (!session || !space || !frame) return null;
  const source = [...session.inputSources].find((s) => s.handedness === hand && s.targetRaySpace);
  const pose = source ? frame.getPose(source.targetRaySpace, space) : undefined;
  if (!pose) return null;
  const m = pose.transform.matrix;
  return { pos: [m[12]!, m[13]!, m[14]!], dir: [-m[8]!, -m[9]!, -m[10]!] };
}
