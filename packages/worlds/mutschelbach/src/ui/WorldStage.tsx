import { DEFAULT_FIGURE, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { figureStyle, setFigureStyle } from '@brett-und-blatt/figur3d/light';
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import { AvatarRig3D, MeshHostTransport, type AvatarPoseRefState, type WorldRoomBridge } from '@brett-und-blatt/welt3d';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { TISCH_SPIELE } from '@brett-und-blatt/world-dorf/tische';
import { ankunftVon, naechsterOrt, ortMitId, tischSpiel, type Ort } from '../orte';
import { stadtteilAt } from '../stadtteile';
import { OrteZeichnung } from './Orte';
import { WASSER_Y } from '../relief';
import { schrittKlangAt, type SchrittKlangName } from '../untergrund';
import { SPAWN, WELT_ID, WELT_R } from '../spec';
import { Gelaende } from './Gelaende';
import { holeSpielWelt, type Welt } from '../welt';
import { meta } from '../meta';

/*
 * Bühne von „Mutschelbach in Kenney-Optik“ (#2101, P5): eigenes, schlankes Welt-Modul ohne Voxel. Die Welt kommt als Daten aus
 * `buildWelt` und wird von zwei `KenneyMerged`-Schichten gezeichnet (Kacheln weit in großen Zellen, alles andere nah in kleinen).
 * Gehen, Rennen und Kollision rechnet `Kollision` lokal (Client-Autorität wie in den anderen Welten); Mitspieler laufen über
 * `MeshHostTransport` (WebRTC mit WebSocket-Rückfall) und werden als Kenney-Figuren gezeichnet. Keine Ereignisse, kein Speichern.
 */

interface RoomStateLike {
  you: string | null;
  room: RoomMessage | null;
}

interface ConnectionLike {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
}

export interface MutschelbachWorldViewProps {
  playerFigure: FigureSpec;
  roomState?: RoomStateLike | null;
  connection?: ConnectionLike | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  /** Schrittklänge je Untergrund (Katalogklänge `schritt-…`); ohne Rückruf bleibt es still. */
  onSound?: (name: SchrittKlangName, opts?: { volume?: number }) => void;
  /** Tisch ohne Raumanbindung: öffnet das Spiel lokal (Web-App merkt sich den Rückweg). */
  onOpenGame?: (gameId: string, mode?: 'local' | 'online') => void;
  /** Portale: Kennung und Anzeige (Name, Symbol, Text); fehlt ein Portal, ist es „noch verschlossen“. `onUsePortal` geht hindurch. */
  portals?: readonly { id: string; name: string; symbol: string; text: string }[];
  onUsePortal?: (portalId: string) => void;
  /** Zustand eines Tischs zu einem Spiel (Platz nehmen, Runde eröffnen, Zuschauen) und die Aktion dazu. */
  tableStatus?: (gameId: string) => { text: string; action: 'join' | 'new' | 'watch' } | null;
  onSitAtTable?: (gameId: string) => void;
  /** Live-Ansicht einer laufenden Partie; sie erscheint im Panel, wenn der Status `watch` ist. */
  tableLive?: (gameId: string) => ReactNode;
  /** Auskunft und Knöpfe zu Rathaus, Turniertafel, Schwarzem Brett, Spiegel und Laden. */
  placeInfo?: (placeId: string) => { text?: string; actions: readonly { id: string; label: string }[] } | null;
  onPlaceAction?: (placeId: string, actionId: string) => void;
  /** Ort-Kennung (`tisch-brett-1`, `portal-minigolf`, `ort-rathaus`), an der die eigene Figur beim Start steht. */
  arrival?: string | null;
  /** Ein Fenster der Web-App liegt über der Welt: die Steuerung ruht. */
  overlayOpen?: boolean;
  onCreateRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
}

interface Remote {
  id: string;
  spec: FigureSpec;
}

function remoteSpec(figure: string | undefined, name: string, id: string): FigureSpec {
  if (figure) {
    const parsed = parsePlayerFigure(figure);
    if (parsed) return parsed;
  }
  return figureFromSeed(name || id) ?? DEFAULT_FIGURE;
}

function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const WEITE = 800;

interface SceneProps {
  welt: Welt;
  spec: FigureSpec;
  transportRef: RefObject<MeshHostTransport<unknown, unknown> | null>;
  remotes: readonly Remote[];
  poseRefs: RefObject<Map<string, RefObject<AvatarPoseRefState>>>;
  onNear: (ort: Ort | null) => void;
  onDistrict: (name: string) => void;
  overlayRef: RefObject<boolean>;
  start: { x: number; z: number; yaw: number };
  useKey: RefObject<(() => void) | null>;
  onSound?: MutschelbachWorldViewProps['onSound'];
}

/** Strecke zwischen zwei Schritten in Metern (Gehen); Rennen ist durch die größere Geschwindigkeit schneller im Takt. */
const SCHRITT_STRECKE = 1.7;

function Szene({ welt, spec, transportRef, remotes, poseRefs, onNear, onDistrict, overlayRef, start, useKey, onSound }: SceneProps) {
  const nearId = useRef<string | null>(null);
  const districtId = useRef('');
  const tag = Math.floor(Date.now() / 86_400_000);
  const schritt = useRef({ strecke: 0, letzterMs: 0 });
  const { camera, gl } = useThree();
  const [ferne, nah] = useMemo(
    () => [welt.teile.filter((p) => p.from === 'umland'), welt.teile.filter((p) => p.from !== 'umland')],
    [welt],
  );
  const state = useRef({ pos: [start.x, welt.relief.y(start.x, start.z), start.z] as [number, number, number], yaw: start.yaw, pitch: 0.25 });
  const pose = useRef<AvatarPoseRefState>({ pos: [start.x, welt.relief.y(start.x, start.z), start.z], vel: [0, 0, 0], yaw: start.yaw + Math.PI, grounded: true, action: null, clip: 'stehen' });
  const keys = useRef(new Set<string>());
  const touch = useRef<{ x: number; y: number } | null>(null);
  const padA = useRef(false);
  const lastSent = useRef(0);
  const lastClip = useRef('');

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (overlayRef.current) return;
      keys.current.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === 'e' || e.key === 'Enter') useKey.current?.();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    const el = gl.domElement;
    let origin: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => {
      origin = { x: e.clientX, y: e.clientY };
      last = { x: e.clientX, y: e.clientY };
    };
    const pm = (e: PointerEvent) => {
      if (!origin || !e.buttons) return;
      if (e.pointerType === 'mouse') {
        // Maus: Ziehen dreht und neigt die Kamera um die Figur.
        const s = state.current;
        if (last) {
          s.yaw -= (e.clientX - last.x) * 0.006;
          s.pitch = Math.max(0, Math.min(1.1, s.pitch + (e.clientY - last.y) * 0.005));
        }
        last = { x: e.clientX, y: e.clientY };
        return;
      }
      touch.current = { x: (e.clientX - origin.x) / 60, y: (e.clientY - origin.y) / 60 };
    };
    const pu = () => {
      origin = null;
      touch.current = null;
    };
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
    };
  }, [gl, useKey, overlayRef]);

  // Prüfhaken für Bildschirmfotos und Proben: setzt die Figur und die Kameradrehung.
  useEffect(() => {
    const w = window as unknown as { __mutschelWarp?: (x: number, z: number, yaw?: number) => void };
    w.__mutschelWarp = (x, z, yaw) => {
      state.current.pos = [x, welt.relief.y(x, z), z];
      if (yaw !== undefined) state.current.yaw = yaw;
    };
    return () => {
      delete w.__mutschelWarp;
    };
  }, [welt]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const k = keys.current;
    const s = state.current;
    if (overlayRef.current) k.clear();
    let fx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let fz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (touch.current) {
      fx += Math.max(-1, Math.min(1, touch.current.x));
      fz += Math.max(-1, Math.min(1, touch.current.y));
    }
    // Controller: linker Stick geht, A benutzt (Spielen/Portal), rechter Trigger rennt.
    let padSprint = false;
    const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g?.connected) : undefined;
    if (pad) {
      const ax = Math.abs(pad.axes[0] ?? 0) > 0.2 ? (pad.axes[0] ?? 0) : 0;
      const az = Math.abs(pad.axes[1] ?? 0) > 0.2 ? (pad.axes[1] ?? 0) : 0;
      fx += ax;
      fz += az;
      padSprint = !!pad.buttons[7]?.pressed;
      const a = !!pad.buttons[0]?.pressed;
      if (a && !padA.current && !overlayRef.current) useKey.current?.();
      padA.current = a;
    }
    // Umsehen: Q und E drehen die Kamera, rechter Stick dreht und neigt sie.
    s.yaw += ((k.has('q') ? 1 : 0) - (k.has('r') ? 1 : 0)) * 1.8 * dt;
    if (pad) {
      const rx = Math.abs(pad.axes[2] ?? 0) > 0.2 ? (pad.axes[2] ?? 0) : 0;
      const ry = Math.abs(pad.axes[3] ?? 0) > 0.2 ? (pad.axes[3] ?? 0) : 0;
      s.yaw -= rx * 2.2 * dt;
      s.pitch = Math.max(0, Math.min(1.1, s.pitch + ry * 1.2 * dt));
    }
    const len = Math.hypot(fx, fz);
    let clip = 'stehen';
    let vx = 0;
    let vz = 0;
    if (len > 0.05) {
      const sprint = k.has('shift') || padSprint;
      const sp = (sprint ? 10 : 5.5) * Math.min(1, len);
      const wx = (fx * Math.cos(s.yaw) + fz * Math.sin(s.yaw)) / len;
      const wz = (-fx * Math.sin(s.yaw) + fz * Math.cos(s.yaw)) / len;
      const lim = WELT_R - 20;
      const vorher: [number, number] = [s.pos[0], s.pos[2]];
      const [nx, nz] = welt.gehe(s.pos[0], s.pos[2], wx * sp * dt, wz * sp * dt, 0.4);
      s.pos[0] = Math.max(-lim, Math.min(lim, nx));
      s.pos[2] = Math.max(-lim, Math.min(lim, nz));
      s.pos[1] = welt.relief.y(s.pos[0], s.pos[2]);
      // Schritte nach zurückgelegter Strecke, je Untergrund; nicht im Wasser, nicht in Sprüngen (Teleport) und höchstens alle 220 ms.
      const gegangen = Math.hypot(s.pos[0] - vorher[0], s.pos[2] - vorher[1]);
      if (onSound && gegangen < 3) {
        schritt.current.strecke += gegangen;
        const jetzt = performance.now();
        if (schritt.current.strecke >= SCHRITT_STRECKE && jetzt - schritt.current.letzterMs > 220) {
          schritt.current.strecke = 0;
          schritt.current.letzterMs = jetzt;
          const name = schrittKlangAt(welt.relief, s.pos[0], s.pos[2]);
          if (name) onSound(name, { volume: sprint ? 0.5 : 0.4 });
        }
      }
      vx = wx * sp;
      vz = wz * sp;
      pose.current.yaw = Math.atan2(wx, wz);
      clip = sprint ? 'laufen' : 'gehen';
    }
    pose.current.pos = [s.pos[0], s.pos[1], s.pos[2]];
    pose.current.vel = [vx, 0, vz];
    pose.current.clip = clip;
    const teil = stadtteilAt(s.pos[0], s.pos[2])?.name ?? 'Vor den Toren';
    if (teil !== districtId.current) {
      districtId.current = teil;
      onDistrict(teil);
    }
    const near = naechsterOrt(s.pos[0], s.pos[2]);
    if ((near?.id ?? null) !== nearId.current) {
      nearId.current = near?.id ?? null;
      onNear(near);
    }
    // Kamera hinter der Figur; Wände und Häuser schieben sie näher heran (Strahl in 0,5-m-Schritten gegen die Kollision).
    let camDist = 9;
    for (let d = 1; d <= 9; d += 0.5) {
      if (welt.kollision.blocked(s.pos[0] + Math.sin(s.yaw) * d, s.pos[2] + Math.cos(s.yaw) * d, 0.2)) {
        camDist = Math.max(1.5, d - 0.8);
        break;
      }
    }
    // Kamera nie unter das Gelände: mindestens 1,2 m über dem Boden an ihrer Stelle.
    const camX = s.pos[0] + Math.sin(s.yaw) * camDist;
    const camZ = s.pos[2] + Math.cos(s.yaw) * camDist;
    const camY = Math.max(s.pos[1] + 2.5 + (camDist / 9) * 3.5 + s.pitch * camDist * 1.2, welt.relief.y(camX, camZ) + 1.2);
    camera.position.set(camX, camY, camZ);
    camera.lookAt(s.pos[0] - Math.sin(s.yaw) * 6, s.pos[1] + 2, s.pos[2] - Math.cos(s.yaw) * 6);

    const transport = transportRef.current;
    if (transport) {
      const now = performance.now();
      if (clip !== lastClip.current || (clip !== 'stehen' && now - lastSent.current > 100) || now - lastSent.current > 250) {
        lastSent.current = now;
        lastClip.current = clip;
        transport.sendPose({ seat: 0, pos: pose.current.pos, vel: pose.current.vel, yaw: pose.current.yaw, clip, flags: 0, seq: 0 });
      }
      for (const [id, remote] of transport.sampleRemotePoses(Date.now())) {
        let ref = poseRefs.current.get(id);
        if (!ref) {
          ref = { current: { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
          poseRefs.current.set(id, ref);
        }
        ref.current = { pos: remote.pos, vel: remote.vel, yaw: remote.yaw, grounded: remote.grounded, action: remote.action, clip: remote.clip };
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#bfe3f2']} />
      <fog attach="fog" args={['#bfe3f2', WEITE * 0.55, WEITE * 1.3]} />
      <hemisphereLight args={['#ffffff', '#8fa77a', 1.0]} />
      <directionalLight position={[120, 220, 80]} intensity={1.9} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WASSER_Y, 0]}>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#4fa8d6" roughness={0.35} />
      </mesh>
      <Gelaende relief={welt.relief} focusRef={state} weite={WEITE} />
      <Suspense fallback={null}>
        <OrteZeichnung relief={welt.relief} tag={tag} />
        <KenneyMerged placements={ferne} cellSize={160} focusRef={state} maxDistance={WEITE} />
        <KenneyMerged placements={nah} cellSize={64} focusRef={state} maxDistance={380} />
        <AvatarRig3D spec={spec} poseRef={{ get current() { return pose.current; } } as RefObject<AvatarPoseRefState>} quality="einfach" showPet={false} outline={false} />
        {remotes.map((r) => {
          let ref = poseRefs.current.get(r.id);
          if (!ref) {
            ref = { current: { pos: [SPAWN[0], 0, SPAWN[1]], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
            poseRefs.current.set(r.id, ref);
          }
          return <AvatarRig3D key={r.id} spec={r.spec} poseRef={ref} quality="einfach" showPet={false} outline={false} seed={seedOf(r.id)} />;
        })}
      </Suspense>
    </>
  );
}

interface PanelRueckrufe {
  portals?: MutschelbachWorldViewProps['portals'];
  onUsePortal?: MutschelbachWorldViewProps['onUsePortal'];
  tableStatus?: MutschelbachWorldViewProps['tableStatus'];
  onSitAtTable?: MutschelbachWorldViewProps['onSitAtTable'];
  tableLive?: MutschelbachWorldViewProps['tableLive'];
  placeInfo?: MutschelbachWorldViewProps['placeInfo'];
  onPlaceAction?: MutschelbachWorldViewProps['onPlaceAction'];
  onOpenGame?: MutschelbachWorldViewProps['onOpenGame'];
}

interface PanelModell {
  titel: string;
  untertitel?: string;
  text?: string;
  live?: ReactNode;
  buttons: { label: string; run: () => void }[];
}

const TISCH_KNOPF = { join: 'Platz nehmen', new: 'Runde eröffnen', watch: 'Zuschauen' } as const;

/** Was das Panel in der Nähe eines Ortes zeigt: Name, Text und Knöpfe; der erste Knopf gehört zu E und Controller A. */
export function panelFor(o: Ort, r: PanelRueckrufe): PanelModell {
  if (o.art === 'tisch') {
    const gameId = tischSpiel(o);
    const spiel = TISCH_SPIELE.find((s) => s.id === gameId);
    const titel = spiel?.name ?? o.name;
    const untertitel = `${o.name} (${spiel ? `${spiel.min}–${spiel.max} Spieler` : ''})`;
    const status = r.tableStatus?.(gameId) ?? null;
    if (!r.tableStatus || !status) {
      return { titel, untertitel, buttons: r.onOpenGame ? [{ label: 'Spielen', run: () => r.onOpenGame?.(gameId, 'local') }] : [] };
    }
    return {
      titel,
      untertitel,
      text: status.text,
      live: status.action === 'watch' ? r.tableLive?.(gameId) : undefined,
      buttons: [{ label: TISCH_KNOPF[status.action], run: () => r.onSitAtTable?.(gameId) }],
    };
  }
  if (o.art === 'portal') {
    const p = r.portals?.find((x) => x.id === o.ziel);
    if (!p) return { titel: o.name, text: 'Dieses Portal ist noch verschlossen.', buttons: [] };
    return { titel: `${p.symbol} ${p.name}`.trim(), text: p.text, buttons: [{ label: 'Hindurchgehen', run: () => r.onUsePortal?.(o.ziel) }] };
  }
  const info = r.placeInfo?.(o.ort) ?? null;
  return {
    titel: o.name,
    text: info?.text,
    buttons: (info?.actions ?? []).map((a) => ({ label: a.label, run: () => r.onPlaceAction?.(o.ort, a.id) })),
  };
}

export function MutschelbachWorldView({ playerFigure, roomState, connection, iceServerUrl, forceFallback, onBack, onSound, onOpenGame, portals, onUsePortal, tableStatus, onSitAtTable, tableLive, placeInfo, onPlaceAction, arrival, overlayOpen, onCreateRoom, onCopyRoom, onLeaveRoom, roomBusy, copied }: MutschelbachWorldViewProps) {
  const [near, setNear] = useState<Ort | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [vollbild, setVollbild] = useState(false);
  useEffect(() => {
    const on = () => setVollbild(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleVollbild = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen?.();
  };
  const useKey = useRef<(() => void) | null>(null);
  const [district, setDistrict] = useState('Markt');
  const overlayRef = useRef(false);
  overlayRef.current = Boolean(overlayOpen);
  const start = useMemo(() => {
    const a = arrival ? ankunftVon(arrival) : null;
    const o = arrival ? ortMitId(arrival) : null;
    if (!a || !o) return { x: SPAWN[0], z: SPAWN[1], yaw: Math.PI };
    // Die Figur blickt zum Ort: die Kamera steht hinter ihr, `yaw` zeigt von der Figur zur Kamera.
    return { x: a[0], z: a[1], yaw: Math.atan2(a[0] - o.x, a[1] - o.z) };
  }, [arrival]);
  const panel = near ? panelFor(near, { portals, onUsePortal, tableStatus, onSitAtTable, tableLive, placeInfo, onPlaceAction, onOpenGame }) : null;
  const act = () => {
    if (overlayRef.current) return;
    panel?.buttons[0]?.run();
  };
  useKey.current = act;
  const welt = useMemo(() => holeSpielWelt(), []);
  const transportRef = useRef<MeshHostTransport<unknown, unknown> | null>(null);
  const poseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const [remotes, setRemotes] = useState<readonly Remote[]>([]);
  const you = roomState?.you ?? null;

  // Kenney-Figuren in dieser Welt; beim Verlassen wieder der Stil davor.
  useEffect(() => {
    const before = figureStyle();
    setFigureStyle('kenney');
    return () => setFigureStyle(before);
  }, []);

  useEffect(() => {
    if (!connection || !you) {
      transportRef.current = null;
      setRemotes([]);
      return;
    }
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    // `<StrictMode>` mountet doppelt: der 0-ms-Aufschub schützt den ersten WebRTC-Aufbau.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };
      const transport = new MeshHostTransport<unknown, unknown>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl ?? undefined,
        forceFallback: Boolean(forceFallback),
        plausibility: { bounds: { minX: -WELT_R, maxX: WELT_R, minY: -20, maxY: 200, minZ: -WELT_R, maxZ: WELT_R } },
        eventFilter: () => false,
        snapshotProvider: () => null,
      });
      transportRef.current = transport;
      (window as unknown as { __mutschelNet?: unknown }).__mutschelNet = {
        get peers() {
          return [...poseRefs.current.entries()].map(([id, r]) => ({ id, pos: r.current.pos }));
        },
      };
      let last = '';
      const sync = (room: RoomMessage | null) => {
        if (!room) return;
        transport.syncRoom(room);
        const peers = room.members.filter((m) => m.id !== you && m.connected && Boolean(m.world));
        const sig = peers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
        if (sig === last) return;
        last = sig;
        const ids = new Set(peers.map((m) => m.id));
        for (const key of [...poseRefs.current.keys()]) if (!ids.has(key)) poseRefs.current.delete(key);
        setRemotes(peers.map((m) => ({ id: m.id, spec: remoteSpec(m.figure, m.name, m.id) })));
      };
      sync(connection.getState().room);
      const off = connection.subscribe(() => sync(connection.getState().room));
      const offCorr = transport.onCorrection(() => {});
      cleanup = () => {
        off();
        offCorr();
        transport.dispose();
        delete (window as unknown as { __mutschelNet?: unknown }).__mutschelNet;
        if (transportRef.current === transport) transportRef.current = null;
        setRemotes([]);
      };
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [connection, you, iceServerUrl, forceFallback]);

  return (
    <div ref={stageRef} className="mutschelbach-stage" data-world={WELT_ID} style={{ position: 'relative', width: '100%', height: '100dvh', background: '#bfe3f2' }}>
      <Canvas camera={{ fov: 55, near: 0.2, far: 4000 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
        <Szene welt={welt} spec={playerFigure} transportRef={transportRef} remotes={remotes} poseRefs={poseRefs} onNear={setNear} onDistrict={setDistrict} overlayRef={overlayRef} start={start} useKey={useKey} onSound={onSound} />
      </Canvas>
      <button
        type="button"
        onClick={onBack}
        className="mutschelbach-back"
        style={{ position: 'absolute', left: 12, top: 12, padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', font: '600 15px system-ui' }}
      >
        ← Zurück
      </button>
      <div style={{ position: 'absolute', right: 12, top: 12, display: 'flex', gap: 8 }}>
        <button type="button" data-action="fullscreen" onClick={toggleVollbild} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', font: '600 15px system-ui' }}>
          {vollbild ? 'Vollbild beenden' : 'Vollbild'}
        </button>
        {!you && onCreateRoom && (
          <button type="button" data-action="create-room" disabled={roomBusy} onClick={onCreateRoom} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', font: '600 15px system-ui' }}>
            Raum öffnen
          </button>
        )}
        {you && onCopyRoom && (
          <button type="button" data-action="copy-room" onClick={onCopyRoom} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', font: '600 15px system-ui' }}>
            {copied ? 'Link kopiert' : 'Link kopieren'}
          </button>
        )}
        {you && onLeaveRoom && (
          <button type="button" data-action="leave-room" onClick={onLeaveRoom} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', font: '600 15px system-ui' }}>
            Raum verlassen
          </button>
        )}
      </div>
      <div className="mutschelbach-ortsanzeige" style={{ position: 'absolute', left: '50%', top: 14, transform: 'translateX(-50%)', padding: '6px 14px', borderRadius: 999, background: 'rgba(0,0,0,.55)', color: '#fff', font: '600 14px system-ui', pointerEvents: 'none' }}>
        {district}
      </div>
      {panel && (
        <div className="mutschelbach-panel" role="dialog" aria-label={panel.titel} style={{ position: 'absolute', left: '50%', bottom: 56, transform: 'translateX(-50%)', width: 'min(440px, calc(100% - 24px))', padding: '12px 14px', borderRadius: 14, background: 'rgba(30,22,14,.92)', color: '#fff4d8', font: '14px/1.4 system-ui', boxShadow: '0 6px 24px rgba(0,0,0,.4)' }}>
          <div style={{ font: '700 17px system-ui' }}>{panel.titel}</div>
          {panel.untertitel && <div style={{ opacity: 0.75, fontSize: 13 }}>{panel.untertitel}</div>}
          {panel.text && <div style={{ marginTop: 6 }}>{panel.text}</div>}
          {panel.live && <div className="mutschelbach-live" style={{ marginTop: 8 }}>{panel.live}</div>}
          {panel.buttons.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {panel.buttons.map((bt, i) => (
                <button key={bt.label} type="button" data-action={i === 0 ? 'primary' : undefined} onClick={bt.run} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: i === 0 ? '#e0684b' : 'rgba(255,255,255,.18)', color: '#fff', font: '700 15px system-ui' }}>
                  {bt.label}{i === 0 ? ' (E)' : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div style={{ position: 'absolute', left: 12, bottom: 12, padding: '6px 10px', background: 'rgba(0,0,0,.55)', color: '#fff', font: '13px/1.4 system-ui', borderRadius: 8 }}>
        {meta.name}: WASD oder Pfeiltasten gehen, Umschalt rennt, Maus ziehen oder Q/R drehen die Kamera, E benutzt Tische, Portale und Orte; am Handy mit dem Daumen ziehen.
      </div>
    </div>
  );
}
