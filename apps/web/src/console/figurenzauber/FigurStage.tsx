/*
 * Lazy geladene 3D-Bühne für `#/figurenzauber/<code>`: Bewegungskern aus `physik3d` (Springen, Klettern, Leiter, Kante,
 * Ducken, Hecht, Rolle), Verfolgerkamera, eigene Figur, Mitspielende, Holzfiguren und schwebende Geister. Regeln rechnet
 * allein der Server; hier werden Posen gesendet und seine Sicht gezeichnet.
 */
import type { FigureSpec } from '@brett-und-blatt/engine';
import { TouchCluster, type HudPlacement } from '@brett-und-blatt/hud';
import type { ActionDef } from '@brett-und-blatt/hud/light';
import { WorldPhysics, type CharacterMotionState, type CharacterMoveInput, type WorldPhysicsOptions } from '@brett-und-blatt/physik3d';
import { MechanismLog, moverPositionAt, moverToPlatform } from '@brett-und-blatt/physik3d/mechanism';
import {
  AvatarRig3D,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  prefersReducedMotion,
  type AvatarPoseRefState,
  type WorldCameraTarget,
} from '@brett-und-blatt/welt3d';
import { HilfeFenster, SprechblasenBehaelter, SprechblasenSchicht } from '@brett-und-blatt/world-mutschelbach/sozial-ui';
import { RemoteEmotes } from '@brett-und-blatt/welt3d/sozial/emotes';
import { BUBBLE_MAX, PhraseBubbles } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { distance, fzSayText, fzSaying, mapById, sees, type FzBox, type FzMap, type FzView, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { Canvas, useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Group, Mesh, PointLight } from 'three';
import type { RoomConnection } from '../../lib/online';
import { projectMoveToWorld } from '../spielwiese/playgroundCourse';
import { approachAngle, resolveRemoteFigureSpec } from '../spielwiese/PlaygroundStage';
import { AltstadtKarte, BurgKarte, Gatter, SchuleKarte } from '@brett-und-blatt/world-figurenzauber/karten';
import { KartenKulisse, hatKartenKulisse } from '@brett-und-blatt/world-mutschelbach/karten-kulisse';
import { Hinweise, useFigurSounds } from './FigurSounds';
import { HolzFigur, Laterne, Name, Siegel, TestKarte, Wirkungen, type LiveEffect } from './FigurProps';
import { FIGUR_HUD } from './hud';
import { clearFraction, inCrawl, liftClear, mechanismSpec, movers, openNow, pickTarget, sensors, staticColliders, syncMechanism, usable, walls, type Use } from './logic';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { GrafikRegler } from '@brett-und-blatt/welt3d/grafik';

/** Schwebetempo der Geister (m/s). */
const GHOST_SPEED = 7;
/** Kamera: nah genug für Gänge; die Höhe des Blickpunkts sinkt beim Ducken. */
const CAMERA = { thirdMinDistance: 0.6, thirdHeight: 1.45 };

/** Was gerade ginge (nur Anzeige und Zielwahl; der Server entscheidet). */
export interface FigurAim {
  touch: string | null;
  card: string | null;
  lantern: string | null;
  use: Use['act'] | null;
  seal: string | null;
}

export const NO_AIM: FigurAim = { touch: null, card: null, lantern: null, use: null, seal: null };

export interface FigurMember {
  id: string;
  name: string;
  figure?: string | undefined;
}

export interface FigurStageProps {
  connection: RoomConnection;
  view: FzView | null;
  /** Serverzeit minus Gerätezeit (ms). */
  offsetRef: RefObject<number>;
  you: string;
  members: readonly FigurMember[];
  playerFigure: FigureSpec;
  /** Ein Fenster ist offen: Die Figur ruht. */
  suspended: boolean;
  forceTouch: boolean;
  modeId: string;
  touchPlacement: HudPlacement | null;
  /** Haupt- bzw. Zweithandlung (Klick, F, RT, Daumenknopf). */
  onMain: () => void;
  onSecondary: () => void;
  onAim: (aim: FigurAim) => void;
  /** Ansage ohne Ort (Rundenstart, Zeit …) ins Ereignisband. */
  onNotice: (text: string) => void;
  /** Sätze und Gesten: für mich ausgeblendete Figuren, Ruhemodus und das Hilfefenster. */
  hiddenRef: RefObject<ReadonlySet<string>>;
  calmRef: RefObject<boolean>;
  help: boolean;
  onHelpClose: () => void;
}

interface Remote {
  target: Vec3;
  yaw: number;
  clip: string;
  ref: RefObject<AvatarPoseRefState>;
}

function remoteOf(map: Map<string, Remote>, id: string, pos: Vec3, yaw = 0): Remote {
  let r = map.get(id);
  if (!r) {
    r = { target: [...pos], yaw, clip: 'stehen', ref: { current: { pos: [...pos], vel: [0, 0, 0], yaw, grounded: true, action: null, clip: 'stehen' } } };
    map.set(id, r);
  }
  return r;
}

const ghostly = (view: FzView | null): boolean => !!view && view.phase !== 'waiting' && view.you.state !== 'alive';

/**
 * Zieht die Kamera vor die erste Wand zwischen Kopf und Kamera (läuft nach dem Kamera-Rig). Eigene Rechnung gegen die
 * Kästen der Karte statt Strahlen gegen die Netze, und auch beim weichen Nachziehen nie dahinter.
 */
function CameraGuard({ targetRef, boxesRef, physicsRef, off }: { targetRef: RefObject<WorldCameraTarget>; boxesRef: RefObject<readonly FzBox[]>; physicsRef: RefObject<CharacterMotionState | null>; off: boolean }) {
  useFrame(({ camera }) => {
    const low = physicsRef.current?.crouch?.ducking === true;
    CAMERA.thirdHeight = low ? 0.7 : 1.45;
    if (off) return;
    const [x, y, z] = targetRef.current.pos;
    const boxes = boxesRef.current;
    const head: Vec3 = [x, y + (low ? 0.65 : 1.5), z];
    // Im Kriechgang flach hinterher: Von schräg oben stünde sofort die Decke im Weg.
    const want: Vec3 = [camera.position.x, low ? head[1] + 0.15 : camera.position.y, camera.position.z];
    const toward = (to: Vec3, f: number): Vec3 => [head[0] + (to[0] - head[0]) * f, head[1] + (to[1] - head[1]) * f, head[2] + (to[2] - head[2]) * f];
    const f = clearFraction(head, want, boxes);
    if (f >= 1 && !low) return;
    let pos = toward(want, Math.max(0.05, Math.min(1, f)));
    const dist = distance(head, pos);
    // Wand im Rücken: höher gehen und von oben schauen, statt in den Hinterkopf zu kriechen.
    if (!low && dist < 2.6) {
      const up: Vec3 = [pos[0], pos[1] + (2.6 - dist) * 0.9, pos[2]];
      pos = toward(up, clearFraction(head, up, boxes));
    }
    camera.position.set(...pos);
    camera.lookAt(x, y + (low ? 0.55 : 1.1), z);
  });
  return null;
}

interface LoopProps extends Pick<FigurStageProps, 'connection' | 'offsetRef' | 'onMain' | 'onSecondary' | 'onAim'> {
  map: FzMap;
  /** Wird mit dem Finger gespielt? */
  touch: boolean;
  boxesRef: RefObject<readonly FzBox[]>;
  view: RefObject<FzView | null>;
  manager: WorldInputManager;
  inputRef: RefObject<CharacterMoveInput>;
  physicsRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<Vec3 | null>;
  teleportRef: RefObject<Vec3 | null>;
  poseRef: RefObject<AvatarPoseRefState>;
  clipRef: RefObject<string>;
  cameraRef: RefObject<WorldCameraTarget>;
  ghostRef: RefObject<Vec3>;
  remotes: RefObject<Map<string, Remote>>;
  log: MechanismLog;
  doorRefs: RefObject<Map<string, Group>>;
  markerRef: RefObject<Mesh | null>;
  lampRef: RefObject<Group | null>;
  /** Laufende Gesten (auch die eigene): Animation der oberen Körperhälfte. */
  emotes: RemoteEmotes;
  you: string;
}

/** Der Aufzug: eine Plattform mit niedrigem Rand. */
function Plattform({ box }: { box: FzBox }) {
  return (
    <>
      <mesh>
        <boxGeometry args={[box.w, box.h, box.d]} />
        <meshToonMaterial color="#5b6472" />
      </mesh>
      <mesh position={[0, box.h / 2 + 0.01, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.55, 0.75, 4]} />
        <meshBasicMaterial color="#e9b52c" />
      </mesh>
    </>
  );
}

/**
 * Im Dunkeln leuchten nur die Laternen: je getragener ein warmes Licht samt Laterne, dazu ein schwacher Schein um die
 * eigene Figur. Die Zahl der Lichter bleibt fest, damit beim Umschalten nichts neu übersetzt werden muss.
 */
function Lampen({ view, poseRef, remotes, you }: { view: RefObject<FzView | null>; poseRef: RefObject<AvatarPoseRefState>; remotes: RefObject<Map<string, Remote>>; you: string }) {
  const lights = useRef<(PointLight | null)[]>([]);
  const lamps = useRef<(Group | null)[]>([]);
  const own = useRef<PointLight>(null);
  useFrame(() => {
    const v = view.current;
    const dark = Boolean(v?.dark);
    const ids = v?.glowing ?? [];
    [0, 1].forEach((i) => {
      const id = ids[i];
      const pos = id === you ? poseRef.current.pos : id ? remotes.current.get(id)?.ref.current.pos : undefined;
      const light = lights.current[i];
      if (light) light.intensity = dark && pos ? 14 : 0;
      if (pos) light?.position.set(pos[0]!, pos[1]! + 1.3, pos[2]!);
      const lamp = lamps.current[i];
      if (!lamp) return;
      lamp.visible = Boolean(dark && pos && id !== you);
      if (pos) lamp.position.set(pos[0]! + 0.4, pos[1]! + 0.55, pos[2]!);
    });
    if (own.current) {
      own.current.intensity = dark ? 3 : 0;
      own.current.position.set(poseRef.current.pos[0]!, poseRef.current.pos[1]! + 2, poseRef.current.pos[2]!);
    }
  });
  return (
    <>
      {[0, 1].map((i) => (
        <group key={i}>
          <pointLight ref={(l) => void (lights.current[i] = l)} color="#ffc95e" intensity={0} distance={11} decay={1.6} />
          <group ref={(g) => void (lamps.current[i] = g)} visible={false}>
            <Laterne scale={0.8} />
          </group>
        </group>
      ))}
      <pointLight ref={own} color="#cdd8ff" intensity={0} distance={7} decay={1.6} />
    </>
  );
}

function Loop(props: LoopProps) {
  const { view, manager, inputRef, physicsRef, viewPosRef, teleportRef, poseRef, clipRef, cameraRef, ghostRef, remotes, log, doorRefs, markerRef, lampRef } = props;
  const latest = useRef(props);
  latest.current = props;
  const { map: MAP } = props;
  const spec = useMemo(() => mechanismSpec(MAP), [MAP]);
  const opened = useRef(new Set<string>());
  const latched = useRef({ jump: false, action: false, state: null as CharacterMotionState | null });
  const sent = useRef({ at: 0, key: '' });
  const aimKey = useRef('');
  const time = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.1);
    time.current += dt;
    const cur = view.current;
    const now = Date.now() + latest.current.offsetRef.current;
    const ghost = ghostly(cur);

    // Eingabe
    const l = latched.current;
    if (physicsRef.current !== l.state) {
      l.state = physicsRef.current;
      l.jump = l.action = false;
    }
    const sample = manager.sample(dt);
    if (sample.input.jumpPressed) l.jump = true;
    if (sample.input.actionPressed) l.action = true;
    const move = projectMoveToWorld(sample.input.move, 'third', sample.input.lookYaw);
    inputRef.current = {
      moveX: ghost ? 0 : move.x,
      moveZ: ghost ? 0 : move.z,
      jumpHeld: sample.input.jumpHeld,
      jumpPressed: l.jump,
      sprintHeld: sample.input.sprintHeld,
      // Mit dem Finger geht Ducken im Kriechgang von selbst (dafür fehlt der Platz für einen Knopf in jeder Rolle).
      crouchHeld: sample.input.crouchHeld === true || (latest.current.touch && inCrawl(MAP, physicsRef.current?.pos ?? [0, -99, 0])),
      actionPressed: l.action,
      climbAxis: sample.input.move[1],
    };

    // Tore fahren nach dem Stand des Servers.
    const open = openNow(MAP, cur, now);
    syncMechanism(log, MAP, opened.current, open, now);
    latest.current.boxesRef.current = walls(MAP, open);
    for (const mover of spec.movers) {
      const at = moverPositionAt(spec, mover, log, now / 1000);
      const lift = MAP.lifts?.find((l) => l.id === mover.id);
      doorRefs.current.get(mover.id)?.position.set(...(lift ? liftClear(lift.box, at, poseRef.current.pos as Vec3) : at));
    }

    // Eigene Figur
    const pose = poseRef.current;
    const phys = physicsRef.current;
    if (ghost) {
      const g = ghostRef.current;
      const up = (sample.input.jumpHeld ? 1 : 0) - (sample.input.crouchHeld ? 1 : 0);
      const { min, max } = MAP.bounds;
      g[0] = Math.max(min[0], Math.min(max[0], g[0] + move.x * GHOST_SPEED * dt));
      g[1] = Math.max(min[1], Math.min(max[1], g[1] + up * GHOST_SPEED * 0.7 * dt));
      g[2] = Math.max(min[2], Math.min(max[2], g[2] + move.z * GHOST_SPEED * dt));
      pose.pos = [g[0], g[1], g[2]];
      pose.vel = [move.x * GHOST_SPEED, 0, move.z * GHOST_SPEED];
      pose.grounded = false;
      pose.motion = null;
      pose.clip = 'stehen';
      if (Math.hypot(move.x, move.z) > 0.1) pose.yaw = approachAngle(pose.yaw, Math.atan2(move.x, move.z), dt * 10);
    } else if (phys) {
      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      pose.motion = phys;
      pose.clip = null;
      if (Math.hypot(phys.vel[0], phys.vel[2]) > 0.2) pose.yaw = approachAngle(pose.yaw, Math.atan2(phys.vel[0], phys.vel[2]), dt * 12);
    }
    pose.action = latest.current.emotes.actionFor(latest.current.you, Date.now());
    cameraRef.current = { pos: pose.pos, vel: pose.vel, yaw: sample.input.lookYaw, pitch: Math.max(-1.05, Math.min(0.85, sample.lookPitch)) };

    // Posen senden (höchstens 10 je Sekunde, im Stand etwa eine).
    if (cur && phys && !ghost && !teleportRef.current) {
      const p: Vec3 = [phys.pos[0], phys.pos[1], phys.pos[2]];
      const clip = clipRef.current || 'stehen';
      const key = `${cur.round}|${p.map((v) => v.toFixed(2)).join()}|${pose.yaw.toFixed(1)}|${clip}`;
      const since = time.current - sent.current.at;
      if (since >= 0.1 && (key !== sent.current.key || since >= 0.8)) {
        sent.current = { at: time.current, key };
        latest.current.connection.send({ type: 'figurPose', round: cur.round, p, yaw: Math.atan2(Math.sin(pose.yaw), Math.cos(pose.yaw)), a: clip });
      }
    }

    // Mitspielende weich nachführen
    for (const [id, r] of remotes.current) {
      const s = r.ref.current;
      s.action = latest.current.emotes.actionFor(id, Date.now());
      // Computerspieler kommen nur viermal je Sekunde: etwas weicher nachführen.
      const k = 1 - Math.exp(-dt * (r.clip ? 12 : 5));
      const prev = s.pos;
      const jump = Math.hypot(r.target[0] - prev[0], r.target[2] - prev[2]) > 6;
      const next: Vec3 = jump ? [...r.target] : [prev[0] + (r.target[0] - prev[0]) * k, prev[1] + (r.target[1] - prev[1]) * k, prev[2] + (r.target[2] - prev[2]) * k];
      s.vel = jump ? [0, 0, 0] : [(next[0] - prev[0]) / dt, (next[1] - prev[1]) / dt, (next[2] - prev[2]) / dt];
      s.pos = next;
      s.yaw = approachAngle(s.yaw, r.yaw, dt * 12);
      s.clip = r.clip;
    }

    // Ziele und „Benutzen“
    const aim: FigurAim = { ...NO_AIM };
    if (cur && !ghost && cur.phase === 'play') {
      const boxes = latest.current.boxesRef.current;
      const allies = new Set(cur.you.allies ?? []);
      const others = cur.players.filter((o) => o.state === 'alive' && o.id !== cur.you.id && !allies.has(o.id)).map((o) => ({ id: o.id, pos: remotes.current.get(o.id)?.target ?? o.pos! }));
      const me: Vec3 = [pose.pos[0], pose.pos[1], pose.pos[2]];
      if (cur.you.role === 'verwandler') {
        aim.touch = pickTarget('touch', me, sample.input.lookYaw, others, boxes);
        aim.card = pickTarget('card', me, sample.input.lookYaw, others, boxes);
      }
      if (cur.you.lantern) aim.lantern = pickTarget('lantern', me, sample.input.lookYaw, others, boxes);
      const use = usable(MAP, cur, me, boxes);
      aim.use = use?.act ?? null;
      aim.seal = use?.act === 'seal' ? use.seal : null;
    }
    const marked = aim.touch ?? aim.card ?? aim.lantern;
    const marker = markerRef.current;
    if (marker) {
      const target = marked ? remotes.current.get(marked)?.ref.current.pos : undefined;
      marker.visible = Boolean(target);
      if (target) marker.position.set(target[0], target[1] + 0.05, target[2]);
    }
    const nextAimKey = Object.values(aim).join();
    if (nextAimKey !== aimKey.current) {
      aimKey.current = nextAimKey;
      latest.current.onAim(aim);
    }
    lampRef.current?.position.set(pose.pos[0] + Math.cos(pose.yaw) * 0.42, pose.pos[1] + 0.45, pose.pos[2] - Math.sin(pose.yaw) * 0.42);

    // Nach dem Senden der Eingabe: Haupt- und Zweithandlung.
    if (sample.input.primaryPressed) latest.current.onMain();
    if (sample.input.secondaryPressed) latest.current.onSecondary();
  }, -1);

  return null;
}

export function FigurStage(props: FigurStageProps) {
  const { connection, view, you, members, playerFigure, suspended, forceTouch, modeId, touchPlacement } = props;
  const MAP = useMemo(() => mapById(view?.map ?? ''), [view?.map]);
  // Die Open World als Kulisse, wo die Karte dort einen Platz hat.
  const welt = hatKartenKulisse(MAP.id);
  const grey = MAP.id === 'testkarte';
  const dark = Boolean(view?.dark);
  const boxesRef = useRef<readonly FzBox[]>(MAP.solids);
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const inputRef = useRef<CharacterMoveInput>({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false });
  const physicsRef = useRef<CharacterMotionState | null>(null);
  const viewPosRef = useRef<Vec3 | null>(null);
  const teleportRef = useRef<Vec3 | null>(null);
  const spawn = useMemo<Vec3>(() => {
    const index = Math.max(0, members.findIndex((m) => m.id === you));
    return [...(view?.you.pos ?? MAP.spawns[index % MAP.spawns.length]!)];
    // Nur beim ersten Aufbau; später setzt `teleportRef` um.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const poseRef = useRef<AvatarPoseRefState>({ pos: [...spawn], vel: [0, 0, 0], yaw: Math.PI, grounded: true, action: null });
  const clipRef = useRef('stehen');
  const cameraRef = useRef<WorldCameraTarget>({ pos: [...spawn], vel: [0, 0, 0], yaw: 0, pitch: 0 });
  const ghostRef = useRef<Vec3>([...spawn]);
  const remotes = useRef(new Map<string, Remote>());
  const effects = useRef<LiveEffect[]>([]);
  const doorRefs = useRef(new Map<string, Group>());
  const markerRef = useRef<Mesh>(null);
  const lampRef = useRef<Group>(null);
  /** Wer schon eine Pose geschickt hat (im Warteraum gibt es keine Sicht mit Plätzen). */
  const [seen, setSeen] = useState<readonly string[]>([]);
  const log = useMemo(() => new MechanismLog(), []);
  const bubbles = useMemo(() => new PhraseBubbles(fzSayText), []);
  const emotes = useMemo(() => new RemoteEmotes(), []);
  const bubbleOverlay = useRef<HTMLDivElement>(null);

  const manager = useMemo(() => new WorldInputManager({ padLayout: { hud: true, dpad: 'hud' }, reducedMotion: prefersReducedMotion() }), []);
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    manager.setLookAngles(0, 0);
    el.focus();
    return manager.attach(el);
  }, [manager]);
  useEffect(() => manager.setSuspended(suspended), [manager, suspended]);

  // Neue Runde: eigene Figur auf den Startplatz, alle anderen ebenso.
  const roundRef = useRef(-1);
  useEffect(() => {
    if (!view || view.phase === 'waiting') return;
    const fresh = roundRef.current !== view.round;
    roundRef.current = view.round;
    for (const p of view.players) {
      if (p.id === you || !p.pos) continue;
      const r = remoteOf(remotes.current, p.id, p.pos, p.yaw);
      if (fresh || p.state !== 'alive') {
        r.target = [...p.pos];
        r.yaw = p.yaw ?? 0;
      }
    }
    if (fresh && view.you.pos) {
      teleportRef.current = [...view.you.pos];
      ghostRef.current = [...view.you.pos];
      poseRef.current.pos = [...view.you.pos];
    }
  }, [view, you]);

  // Geist: ab dem Ausscheiden frei schweben, von der eigenen Stelle aus.
  const ghost = ghostly(view);
  useEffect(() => {
    if (ghost) ghostRef.current = [poseRef.current.pos[0], poseRef.current.pos[1] + 0.6, poseRef.current.pos[2]];
    else teleportRef.current = [...poseRef.current.pos];
  }, [ghost]);

  useEffect(() => {
    let effectId = 0;
    const offFigur = connection.onFigur((m) => {
      if (m.effect) effects.current.push({ ...m.effect, id: (effectId += 1) });
      if (m.said && (m.said.from === you || (!props.calmRef.current && !props.hiddenRef.current.has(m.said.from)))) {
        bubbles.add(m.said.from, m.said.say, Date.now());
        const gesture = fzSaying(m.said.say)?.gesture;
        if (gesture) emotes.start(m.said.from, gesture, Date.now());
      }
      if (m.correct) {
        teleportRef.current = [...m.correct.p];
        poseRef.current.pos = [...m.correct.p];
      }
    });
    const offPose = connection.onFigurPose((m) => {
      const r = remoteOf(remotes.current, m.from, m.p, m.yaw);
      r.target = [...m.p];
      r.yaw = m.yaw;
      // Ohne Angabe (Computerspieler) wählt die Figur die Bewegung selbst nach dem Tempo.
      r.clip = m.a ?? '';
      setSeen((prev) => (prev.includes(m.from) ? prev : [...prev, m.from]));
    });
    return () => {
      offFigur();
      offPose();
    };
  }, [connection, you, bubbles, emotes, props.calmRef, props.hiddenRef]);

  // Blasen nie durch Wände: nur über Figuren, die man gerade sieht.
  const poseOf = useCallback(
    (id: string) => {
      if (id === you) return poseRef.current.pos;
      const other = remotes.current.get(id)?.ref.current.pos;
      return other && sees(poseRef.current.pos as Vec3, other as Vec3, boxesRef.current) ? other : null;
    },
    [you],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(() => {
    const spec = mechanismSpec(MAP);
    const platforms = spec.movers.map((m) => {
      const platform = moverToPlatform(spec, m, log);
      const lift = MAP.lifts?.find((l) => l.id === m.id);
      // Der Aufzug drückt die eigene Figur nie in den Boden.
      return lift ? { ...platform, positionAt: (sec: number) => liftClear(lift.box, moverPositionAt(spec, m, log, sec), physicsRef.current?.pos ?? spawn) } : platform;
    });
    return { spawn: [...spawn], colliders: staticColliders(MAP), platforms, sensors: sensors(MAP), paraglider: true };
  }, [MAP, spawn, log]);

  const hints = useFigurSounds({ connection, view, map: MAP, offsetRef: props.offsetRef, poseRef, cameraRef, physicsRef, remotes, onNotice: props.onNotice });
  const platformClockRef = useRef<(() => number | undefined) | null>(() => (Date.now() + props.offsetRef.current) / 1000);

  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.id === 'sinken' || action.id === 'ducken') manager.setTouchButton('crouch', down);
      else if (action.worldInput) manager.setTouchButton(action.worldInput, down);
    },
    [manager],
  );
  const thumbs = useMemo(
    () => (FIGUR_HUD.modes.find((m) => m.id === modeId)?.touchActions ?? []).map((id) => FIGUR_HUD.actions.find((a) => a.id === id)!),
    [modeId],
  );

  const running = !!view && view.phase !== 'waiting';
  const byId = new Map(members.map((m) => [m.id, m]));
  const others = running
    ? view.players.filter((p) => p.id !== you && p.state === 'alive').map((p) => p.id)
    : seen.filter((id) => id !== you && byId.has(id));
  const figures = running ? view.players.filter((p) => p.state === 'figure' && p.pos) : [];
  const allies = new Set(view?.you.allies ?? []);
  const selfFigure = running && view.you.state === 'figure';

  return (
    <div ref={hostRef} className="fzb-stage" tabIndex={0} aria-label="Figurenzauber, 3D-Spielfeld" data-ghost={ghost ? '1' : undefined}>
      <Canvas dpr={[1, 2]} camera={{ position: [0, 3, 14], fov: 58, near: 0.1, far: 700 }}>
        <GrafikRegler />
        <Leuchten />
        {/* Strom beim Aufzug: dämmrig, nicht schwarz – Wege und Figuren bleiben erkennbar. */}
        <color attach="background" args={[dark ? '#33415f' : grey ? '#c4ccd6' : '#bfe0f5']} />
        <fog attach="fog" args={dark ? ['#33415f', 14, 70] : grey ? ['#c4ccd6', 45, 110] : welt ? ['#bfe0f5', 90, 330] : ['#bfe0f5', 60, 230]} />
        <ambientLight color={dark ? '#aebbe8' : '#ffffff'} intensity={dark ? 0.45 : 0.7} />
        <hemisphereLight args={['#ffffff', '#7d8070', 0.8]} intensity={dark ? 0.3 : 0.8} />
        <directionalLight position={[-12, 20, 10]} intensity={dark ? 0.25 : 1.4} />
        <Lampen view={viewRef} poseRef={poseRef} remotes={remotes} you={you} />
        <Loop
          map={MAP}
          touch={forceTouch || matchMedia('(pointer: coarse)').matches}
          boxesRef={boxesRef}
          view={viewRef}
          connection={connection}
          offsetRef={props.offsetRef}
          onMain={props.onMain}
          onSecondary={props.onSecondary}
          onAim={props.onAim}
          manager={manager}
          inputRef={inputRef}
          physicsRef={physicsRef}
          viewPosRef={viewPosRef}
          teleportRef={teleportRef}
          poseRef={poseRef}
          clipRef={clipRef}
          cameraRef={cameraRef}
          ghostRef={ghostRef}
          remotes={remotes}
          log={log}
          doorRefs={doorRefs}
          markerRef={markerRef}
          lampRef={lampRef}
          emotes={emotes}
          you={you}
        />
        <WorldPhysics
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsRef}
          viewRef={viewPosRef}
          teleportRef={teleportRef}
          platformClockRef={platformClockRef}
          paused={ghost}
        />
        <WorldCameraRig mode="third" targetRef={cameraRef} config={CAMERA} />
        <CameraGuard targetRef={cameraRef} boxesRef={boxesRef} physicsRef={physicsRef} off={ghost} />

        {!view || grey ? <TestKarte map={MAP} /> : MAP.id === 'schule' ? <SchuleKarte map={MAP} view={view} kulisse={!welt} /> : MAP.id === 'altstadt' ? <AltstadtKarte map={MAP} view={view} kulisse={!welt} /> : <BurgKarte map={MAP} view={view} kulisse={!welt} />}
        {view && !grey && welt && <KartenKulisse mapId={MAP.id} />}
        {movers(MAP).map((m) => (
          <group
            key={m.id}
            position={[m.box.x, m.box.y + m.box.h / 2, m.box.z]}
            ref={(g) => {
              if (g) doorRefs.current.set(m.id, g);
              else doorRefs.current.delete(m.id);
            }}
          >
            {m.open ? (
              <Plattform box={m.box} />
            ) : !grey ? (
              <Gatter box={m.box} />
            ) : (
              <mesh>
                <boxGeometry args={[m.box.w, m.box.h, m.box.d]} />
                <meshToonMaterial color={m.id === 'ausgang' ? '#5b4a8a' : m.id === 'zeittor' ? '#3f7f8c' : '#b0762f'} />
              </mesh>
            )}
          </group>
        ))}
        {view?.gateOpen && (
          <mesh position={[MAP.exit.pos[0], 0.03, MAP.exit.pos[2]]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[MAP.exit.radius - 0.25, MAP.exit.radius, 32]} />
            <meshBasicMaterial color="#59c36a" />
          </mesh>
        )}
        {MAP.seals.filter((s) => !view?.seals.includes(s.id)).map((s) => (
          <Siegel key={s.id} pos={s.pos} />
        ))}
        {view?.lanterns.map((l) => (
          <group key={l.id} position={l.pos}>
            <Laterne scale={1.4} />
          </group>
        ))}
        {view?.you.lantern && !ghost && (
          <group ref={lampRef}>
            <Laterne scale={0.7} />
          </group>
        )}

        <AvatarRig3D key={ghost ? 'geist' : 'da'} spec={playerFigure} poseRef={poseRef} clipRef={clipRef} showPet={false} outline={false} {...(ghost ? { opacity: 0.4 } : {})} />
        {others.map((id) => {
          const m = byId.get(id);
          const start = view?.players.find((p) => p.id === id)?.pos ?? MAP.spawns[0]!;
          return (
            <Mitspieler
              key={id}
              remote={remoteOf(remotes.current, id, start)}
              name={m?.name ?? '?'}
              spec={resolveRemoteFigureSpec(m?.figure, m?.name ?? '', id)}
              ally={allies.has(id)}
              hidden={() => dark && !view?.glowing?.includes(id) && distance(poseRef.current.pos as Vec3, remoteOf(remotes.current, id, start).ref.current.pos as Vec3) > DARK_NAME_RANGE}
            />
          );
        })}
        {figures.map((p) => (
          <group key={p.id}>
            <HolzFigur pos={p.pos!} yaw={p.yaw ?? 0} />
            <group position={p.pos!}>
              <Name text={p.id === you && selfFigure ? 'Deine Holzfigur' : (byId.get(p.id)?.name ?? '?')} color="#6e4726" />
            </group>
          </group>
        ))}
        <mesh ref={markerRef} visible={false} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.45, 0.62, 28]} />
          <meshBasicMaterial color={view?.you.role === 'verwandler' ? '#8d4fd0' : '#e7a400'} />
        </mesh>
        <Wirkungen queue={effects} />
        <SprechblasenSchicht bubbles={bubbles} poseOf={poseOf} ownId={you} hiddenRef={props.hiddenRef} calmRef={props.calmRef} overlayRef={bubbleOverlay} />
      </Canvas>

      <SprechblasenBehaelter overlayRef={bubbleOverlay} plaetze={BUBBLE_MAX} />
      {props.help && <HilfeFenster onClose={props.onHelpClose} />}
      <Hinweise hints={hints} poseRef={poseRef} cameraRef={cameraRef} />

      <WorldTouchControls
        manager={manager}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchLook ? { look: touchPlacement.rects.touchLook } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: true,
              cluster: <TouchCluster key={modeId} actions={thumbs} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} />,
            }
          : {})}
      />
    </div>
  );
}

/** Im Dunkeln liest man Namen nur aus der Nähe (Schilder würden sonst leuchten). */
const DARK_NAME_RANGE = 6;

function Mitspieler({ remote, name, spec, ally, hidden }: { remote: Remote; name: string; spec: FigureSpec; ally: boolean; hidden: () => boolean }) {
  const label = useRef<Group>(null);
  useFrame(() => {
    if (!label.current) return;
    label.current.position.set(...remote.ref.current.pos);
    label.current.visible = !hidden();
  });
  return (
    <>
      <AvatarRig3D spec={spec} poseRef={remote.ref} showPet={false} outline={false} />
      <group ref={label}>
        <Name text={ally ? `${name} (verbündet)` : name} color={ally ? '#6b2fa8' : '#2a2016'} />
      </group>
    </>
  );
}
