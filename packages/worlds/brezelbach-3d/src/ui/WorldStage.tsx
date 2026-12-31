/*
 * Lazy-geladene 3D-Bühne & Dorf-Baukasten-Oberfläche für „Brezelbach 3D“ (#1611, W7 #1619).
 * Verbindet WorldInputManager, WorldTouchControls, WorldCameraRig (topdown / third / vrDiorama),
 * WorldPhysics (Rapier auf der 32×32 m-Insel), AvatarRig3D (Figur + Passtier), tisch3d-GLB-Gebäude,
 * W5-Voxel-Module, lokale Persistenz und WorldNet mit Live-Baurechten.
 */
import { Sonne } from '@brett-und-blatt/welt3d/sonne';
import { Himmel, tagesHimmel } from '@brett-und-blatt/welt3d/himmel';
import { DEFAULT_FIGURE, Rng, deriveItems, figureFromSeed, mathToPlain, parsePlayerFigure, type FigureSpec, type LearnItem, checkTypedChoice, isSentenceAnswer, stemFromChoice, typedFieldsOf, type TypedFields } from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import {
  CommandCard,
  EventFeed,
  HudActionButton,
  HudRoot,
  InfoCard,
  KeyLegend,
  Minimap,
  MinimapWindow,
  RadialMenu,
  ResultCard,
  RunTrack,
  StatusBars,
  TouchCluster,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useInputDevice,
  PeopleBand,
  WorldMenu,
  type CardCommand,
  type HudPlacement,
  type PeopleBandProps,
  type StatusBar,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { legendEntries, type ActionDef, type MinimapBounds, type MinimapPoint, type QuestChipData } from '@brett-und-blatt/hud/light';
import { CollectionBook, QuestChip, markCollected, useCollected } from '@brett-und-blatt/hud';
import { SAMMELBUCH_BAUWERKE, SAMMELBUCH_WORLD, brezelSammelbuch } from '../sammelbuch';
import { technikOn } from '@brett-und-blatt/hud';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import {
  WorldPhysics,
  type CharacterMotionState,
  type CharacterMoveInput,
  type PushEvent,
  type PushNeighbor,
  type WorldPhysicsOptions,
} from '@brett-und-blatt/physik3d';
import { GuestsLayer } from './GuestsLayer';
import { getFigureModel } from '@brett-und-blatt/tisch3d/catalog';
import { FigureModel } from '@brett-und-blatt/tisch3d/figures';
import { classLevelName } from '@brett-und-blatt/engine/raetsel/levels';
import { ClassLevelChooser, MathText, RiddleVoice, QuestionBody, askConfirm, useRiddleStock, type SoundName } from '@brett-und-blatt/ui';
import {
  AvatarRig3D,
  MeshHostTransport,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_TELEPORT,
  WORLD_POSE_FLAG_WAVE,
  GroundMarker,
  WorldCameraRig,
  WorldInputManager,
  WorldPushGuard,
  WorldTouchControls,
  buildVoxelBoxes,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  type AvatarPoseRefState,
  type BuiltVoxelObject,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldNetChannelMode,
  type WorldRoomBridge,
  VoiceMarks,
  WorldVrBridge,
  WorldVrButton,
  WorldVrReturn,
  useWorldVrWindowGuard,
  createWorldVrStore,
  readVrWorldRay,
  useWorldVrPresenting,
  type WorldVrStore,
} from '@brett-und-blatt/welt3d';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { mitBodenKachel, useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { FARBKURVE, GrafikRegler, useGrafikDpr, useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { ownReactionClip, type WorldReaction, type WorldReactionChoice, type WorldRunHooks } from '@brett-und-blatt/welt3d/light';
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { MitspielerNamen, useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Light, Vector3, type Group, type Object3D } from 'three';
import {
  BREZEL3D_CATALOG,
  ISLAND_GRID_SIZE,
  MAX_PLACED_ITEMS,
  TILE_SIZE,
  buildAreaForStage,
  buildingSpecById,
  effectiveFootprint,
  gridToWorldCenter,
  normalizeRot,
  worldToGridCell,
  type VillageRot,
} from '../catalog';
import { baukastenTafel, cellFromRay } from '../vrBauen';
import { BREZEL3D_CARD, BREZEL3D_HUD, TOOL_ACTIONS, buildAction, buildTypeOf, type ToolAction } from '../hud';
import { villageInfoCard } from '../infokarte';
import { KENNEY_SWITCH_KEY, hasKenneyMotiv, kenneyBrezelbachEnabled, kenneyForVillage, kenneyGelaende } from '../kenney';
import { meta } from '../meta';
import {
  BREZEL3D_WORLD_BOUNDS,
  applyBrezel3dEvent,
  isValidBrezel3dEvent,
  isValidBrezel3dSnapshot,
  mergeBrezel3dSnapshot,
  snapshotFromVillage,
  type Brezel3dNetDiagnostics,
  type Brezel3dNetEvent,
  type Brezel3dNetSnapshot,
  type GuestPoseTuple,
  type Brezel3dRemoteDiagnostics,
} from '../net';
import {
  DEFAULT_VILLAGE_SPAWN,
  VILLAGE_STORAGE_KEY,
  buildIslandTerrainBoxes,
  buildVillageColliders,
  canPlaceBuilding,
  computeBrezelbachUnlocks,
  computeClassUnlocks,
  classVillageScore,
  createStarterVillage,
  effectiveBuildCost,
  findBuildingAtCell,
  findSafePlayerSpot,
  grantVillageStars,
  hasBuildPermission,
  moveBuilding,
  parseVillage,
  placeBuilding,
  removeBuilding,
  rotateBuilding,
  serializeVillage,
  type BuildMode,
  type BuildTool,
  type PlacedBuilding,
  type VillageDocument,
} from '../village';
import { buildBrezel3dContext, projectBrezel3dMove } from '../world';
import { ERLEBNIS_PLATFORMS, ERLEBNIS_SENSORS, LIEFERLAUF_STOPS, buildErlebnisColliders } from '../erlebnis';
import {
  ErlebnisLifts,
  ErlebnisSigns,
  ErlebnisStatics,
  ErlebnisZones,
  MillSails,
  useLieferlauf,
  useServerClock,
  type LieferlaufView,
} from './ErlebnisStreifen';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import './brezelbach-3d.css';

function writeWindowWorldContext(ctx?: WorldContext): void {
  const win = window as unknown as { __worldContext?: WorldContext };
  if (ctx) win.__worldContext = ctx;
  else delete win.__worldContext;
}

function writeWindowWorldNet(diag?: Brezel3dNetDiagnostics): void {
  const win = window as unknown as { __worldNet?: Brezel3dNetDiagnostics };
  if (diag) win.__worldNet = diag;
  else delete win.__worldNet;
}

/** Controller wie in allen Welten (#1964): RT baut, LT dreht, X ist der Hecht, B ducken; das Steuerkreuz bewegt die Figur. */
const PAD_LAYOUT = { hud: true, dpad: 'move' as const };

export interface Brezel3dRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface Brezel3dRoomConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
  /** Antwort auf `{type:'ping'}` mit der Serverzeit (Uhr-Abgleich für Mehlkahn und Mühlenflügel); fehlt sie, gilt die eigene Zeit. */
  onPong?(listener: (serverNow: number) => void): () => void;
  leave?(): void;
}

export interface Brezel3dHudSnapshot {
  itemCount: number;
  clip: string;
  grounded: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
  warnings: string[];
  physicsReady: boolean;
  isHost?: boolean;
  peerCount?: number;
  netMode?: WorldNetChannelMode;
  /** Eigene Lage `[x, z]` und Lage der Mitspieler für die Minikarte (G4 #1969). */
  pos?: readonly [number, number];
  others?: readonly { id: string; x: number; z: number }[];
}

export interface Brezel3dWorldViewProps {
  playerFigure: FigureSpec;
  code?: string;
  roomState?: Brezel3dRoomInfo | null;
  connection?: Brezel3dRoomConnection | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  /** Leuteband oben rechts (G1 #1966); Daten von der Web-App. */
  people?: PeopleBandProps;
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName) => void;
  /** Echte eigene Aktionen (`built`); die Web-App zählt sie für Quests (#1657), die Welt kennt das Quest-Paket nicht. */
  onGameEvent?: (name: string) => void;
  /** Aktive Quest dieser Welt (G5 #1970); die Web-App wählt sie aus dem Quest-Stand. Ohne sie zeigt die Welt keine Anzeige. */
  quest?: QuestChipData | null;
  loadLearnItems?: () => Promise<LearnItem[]>;
  brezelbachBuildings?: Readonly<Record<string, number>>;
  /** Stadtstufe von Brezelbach 0–4: bestimmt das bebaubare Land (`buildAreaForStage`); ohne Angabe ist alles offen. */
  brezelbachStage?: number;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Wahl und Auslöser der Reaktionen für das Radialmenü (G4 #1969); ohne sie gibt es keinen Reaktionsknopf. */
  reactionChoices?: readonly WorldReactionChoice[];
  onReactionPick?: (id: string) => void;
  /** Klassen-Dorf (#1749): Punktzahl der Klasse aus Klassenkarten-Summen; schaltet Gebäude im Klassenraum frei. */
  classVillage?: { stamps: number; residents: number };
  /** Start und Ende des Brezel-Lieferlaufs für die Klassen-Bestenliste (#1824); im Raum wird nichts gemeldet. */
  onRunStart?: WorldRunHooks['onRunStart'];
  onRunFinish?: WorldRunHooks['onRunFinish'];
}

interface VillageTaskQuestion extends TypedFields {
  /** Auch beim Tippen wählen (Satzantwort). */
  choose?: boolean;
  id: string;
  question: string;
  image?: string;
  options: readonly [string, string, string, string];
  correctIndex: number;
}

const BUILTIN_VILLAGE_TASKS: readonly { q: string; ok: string; wrong: [string, string, string] }[] = [
  {
    q: 'Für die Dorfbäckerei wiegt Meisterin Maja \\(3 \\cdot 250\\text{ g}\\) Mehl ab. Wie viel ist das?',
    ok: '750 g',
    wrong: ['500 g', '650 g', '1000 g'],
  },
  {
    q: 'Ein Fachwerkdach hat 2 Giebelseiten und 2 Dachflächen. Wie viele Ecken hat ein Quader?',
    ok: '8 Ecken',
    wrong: ['6 Ecken', '10 Ecken', '12 Ecken'],
  },
  {
    q: 'Der Dorfbrunnen speichert \\(\\frac{3}{4}\\) seiner 80 Liter. Wie viele Liter sind das?',
    ok: '60 Liter',
    wrong: ['40 Liter', '50 Liter', '70 Liter'],
  },
  {
    q: 'Auf dem Marktplatz stehen 6 Stände mit je 9 Mutscheln. Wie viele Mutscheln sind es insgesamt?',
    ok: '54 Mutscheln',
    wrong: ['48 Mutscheln', '56 Mutscheln', '63 Mutscheln'],
  },
  {
    q: 'Welche Breite hat ein Dorfplatz von 4 Feldern, wenn jedes Feld \\(2\\text{ m}\\) misst?',
    ok: '\\(8\\text{ m}\\)',
    wrong: ['\\(4\\text{ m}\\)', '\\(6\\text{ m}\\)', '\\(12\\text{ m}\\)'],
  },
  {
    q: 'Ein Quadrat aus Pflastersteinen hat den Umfang \\(24\\text{ m}\\). Wie lang ist eine Seite?',
    ok: '\\(6\\text{ m}\\)',
    wrong: ['\\(4\\text{ m}\\)', '\\(8\\text{ m}\\)', '\\(12\\text{ m}\\)'],
  },
];

function buildTaskQuestion(items: readonly LearnItem[], attempt: number, typed: boolean): VillageTaskQuestion {
  const rng = Rng.fromSeed(`brezelbach-3d-task/${attempt}`, 'q');
  if (items.length >= 4) {
    const derived = deriveItems(items, 'choice', rng, { wrongCount: 3 });
    for (let i = 0; i < derived.length; i += 1) {
      const c = derived[(attempt + i) % derived.length]!;
      const q = c.question.trim();
      const ok = c.correct.trim();
      const wrong = c.wrong.map((w) => w.trim()).filter((w) => w && w !== ok);
      // Beim Tippen braucht es keine drei Falschantworten.
      if ((q || c.image) && ok && (typed || wrong.length >= 3)) {
        const shuffled = rng.shuffle([{ text: ok, isOk: true }, ...wrong.slice(0, 3).map((text) => ({ text, isOk: false }))]);
        return {
          id: `learn-${attempt}`,
          question: q,
          ...(c.image ? { image: c.image } : {}),
          ...typedFieldsOf(stemFromChoice(c)),
          // Satzantworten werden auch beim Tippen gewählt.
          ...(typed && wrong.length >= 3 && isSentenceAnswer(c) ? { choose: true } : {}),
          options: shuffled.map((o) => o.text) as unknown as VillageTaskQuestion['options'],
          correctIndex: shuffled.findIndex((o) => o.isOk),
        };
      }
    }
  }

  const base = BUILTIN_VILLAGE_TASKS[attempt % BUILTIN_VILLAGE_TASKS.length]!;
  const shuffled = rng.shuffle([
    { text: base.ok, isOk: true },
    { text: base.wrong[0], isOk: false },
    { text: base.wrong[1], isOk: false },
    { text: base.wrong[2], isOk: false },
  ]);
  return {
    id: `builtin-${attempt}`,
    question: base.q,
    options: [shuffled[0]!.text, shuffled[1]!.text, shuffled[2]!.text, shuffled[3]!.text],
    correctIndex: shuffled.findIndex((o) => o.isOk),
  };
}

/** Teuerstes Bauwerk: volle Sterne-Leiste heißt „alles bezahlbar“. */
const MAX_BUILD_COST = Math.max(...BREZEL3D_CATALOG.map((s) => s.cost));

/** Daumenknöpfe aus der HudSpec; der dritte heißt in der Bauansicht „Drehen“, sonst „Kamera“ (wie bisher). */
function thumbActions(cameraMode: WorldCameraMode): ActionDef[] {
  const mode = BREZEL3D_HUD.modes.find((m) => m.id === (cameraMode === 'third' ? 'spazieren' : 'bauen'))!;
  return mode.touchActions
    .map((id) => BREZEL3D_HUD.actions.find((a) => a.id === id))
    .filter((a): a is ActionDef => Boolean(a))
    .map((a) => (a.id === 'secondary' ? { ...a, label: cameraMode === 'topdown' ? 'Drehen' : 'Kamera', verb: cameraMode === 'topdown' ? 'Drehen' : 'Kamera' } : a));
}

const CAMERA_LABELS: Readonly<Record<WorldCameraMode, string>> = {
  topdown: 'Bauansicht',
  third: 'Spaziergang',
  vrDiorama: 'VR-Diorama',
  first: 'Ego-Sicht',
  side25d: '2.5D-Seite',
};


const NEUTRAL_CHAR_INPUT: CharacterMoveInput = {
  moveX: 0,
  moveZ: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprintHeld: false,
  actionPressed: false,
  climbAxis: 0,
};

/** Posen von Figuren innerhalb dieser Entfernung (m) gehen als Nachbarn in die Physik (Hecht 1,1 m, Kontakt 0,7 m). */
const NEIGHBOR_RADIUS = 8;
/** Springt die eigene Figur in einem Bild weiter als so viel (m), war es ein Rücksprung oder Neustart (kein Höchsttempo-Fehler). */
const TELEPORT_DETECT_METERS = 4;
/** So lange (s) bleibt das Sprung-Flag in den Posen gesetzt, damit mindestens ein Paket den Raum erreicht. */
const TELEPORT_FLAG_SECONDS = 0.5;

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

function approachAngle(current: number, target: number, alpha: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, alpha)));
}

function hashMemberSeed(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

function resolveRemoteFigureSpec(figureText: string | undefined, name: string, id: string): FigureSpec {
  if (figureText) {
    const parsed = parsePlayerFigure(figureText);
    if (parsed) return parsed;
  }
  return figureFromSeed(name || id) ?? DEFAULT_FIGURE;
}

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'P2P';
  if (mode === 'fallback') return 'WS-Fallback';
  return 'Wartend';
}

function budgetWarnings(m: WorldContextMetrics): string[] {
  const w: string[] = [];
  if (m.lights > 4) w.push(`Zu viele Lichter: ${m.lights} > 4`);
  if (m.drawCalls > 100) w.push(`Zu viele Draw Calls: ${m.drawCalls} > 100`);
  if (m.triangles > 150_000) w.push(`Zu viele Dreiecke: ${m.triangles} > 150 000`);
  return w;
}

function loadStoredVillage(): VillageDocument {
  try {
    return parseVillage(localStorage.getItem(VILLAGE_STORAGE_KEY)) ?? createStarterVillage();
  } catch {
    return createStarterVillage();
  }
}

function saveStoredVillage(doc: VillageDocument): void {
  try {
    localStorage.setItem(VILLAGE_STORAGE_KEY, serializeVillage(doc));
  } catch {
    // Speicher blockiert oder voll
  }
}

function IslandTerrainMesh({ kenney = false, vr = false }: { kenney?: boolean; vr?: boolean }) {
  const plain = useSchlichterBoden(vr);
  const built = useMemo<BuiltVoxelObject>(
    () => buildVoxelBoxes('b3d-island-terrain', buildIslandTerrainBoxes(kenney), { mode: 'merged', outline: false, ...(!plain && { finish: mitBodenKachel }) }),
    [kenney, plain],
  );
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

function VoxelBlueprintMesh({ blueprint }: { blueprint: ReturnType<typeof buildingSpecById> extends infer T ? T extends { blueprint: infer B } ? B : never : never }) {
  const built = useMemo<BuiltVoxelObject>(
    () => buildVoxelBoxes(blueprint.id, blueprint.boxes, { mode: 'merged', outline: false }),
    [blueprint],
  );
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

function VillageBuildingMesh({ item, selected, kenney = false }: { item: PlacedBuilding; selected: boolean; kenney?: boolean }) {
  const spec = buildingSpecById(item.typeId);
  const modelSpec = useMemo(() => (spec?.modelKey ? getFigureModel(spec.modelKey) : null), [spec?.modelKey]);
  if (!spec) return null;

  const [cx, cz] = gridToWorldCenter(item.gx, item.gz, spec, item.rot);
  const yaw = (item.rot * Math.PI) / 2;

  return (
    <group position={[cx, 0, cz]} rotation={[0, yaw, 0]} name={`b3d-item-${item.id}`}>
      {kenney && hasKenneyMotiv(item.typeId) ? null : modelSpec ? (
        <FigureModel
          spec={modelSpec}
          targetHeight={spec.modelHeight ?? spec.heightMeters}
          color="#ffffff"
          glow={selected}
          preferLod1={true}
          castShadow={false}
          fallback={<VoxelBlueprintMesh blueprint={spec.blueprint} />}
        />
      ) : (
        <VoxelBlueprintMesh blueprint={spec.blueprint} />
      )}
      {selected && (
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.75, 1.05, 16]} />
          <meshBasicMaterial color="#f5b832" />
        </mesh>
      )}
    </group>
  );
}

interface BuildGhostPreviewProps {
  typeId: string;
  gx: number;
  gz: number;
  rot: VillageRot;
  valid: boolean;
}

function BuildGhostPreview({ typeId, gx, gz, rot, valid }: BuildGhostPreviewProps) {
  const spec = buildingSpecById(typeId);
  if (!spec) return null;
  const [effW, effD] = effectiveFootprint(spec, rot);
  const [cx, cz] = gridToWorldCenter(gx, gz, spec, rot);
  const color = valid ? '#4fb34f' : '#d64538';
  const boxW = effW * TILE_SIZE - 0.14;
  const boxD = effD * TILE_SIZE - 0.14;
  const boxH = Math.max(0.25, spec.heightMeters);

  return (
    <group position={[cx, 0, cz]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[boxW, boxD]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, boxH * 0.5 + 0.03, 0]}>
        <boxGeometry args={[boxW * 0.86, boxH, boxD * 0.86]} />
        <meshBasicMaterial color={color} transparent opacity={0.28} />
      </mesh>
    </group>
  );
}

interface ControllerProps {
  /** Vierteldrehungen des Tischmodells: der Stick folgt dem Blick, nicht der Welt. */
  dioramaSpin: number;
  docRef: RefObject<VillageDocument>;
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  hasLocalPet: boolean;
  paused: boolean;
  inputRef: RefObject<CharacterMoveInput>;
  physicsStateRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  transportRef: RefObject<MeshHostTransport<Brezel3dNetEvent, Brezel3dNetSnapshot> | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  /** Nahe Mitspieler für Schubsen und weiche Kollision (nur online mit mehreren Spielern gefüllt). */
  neighborsRef: RefObject<readonly PushNeighbor[] | null>;
  onHudUpdate: (hud: Brezel3dHudSnapshot) => void;
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
  onCameraChange: (mode: WorldCameraMode) => void;
}

/** Feld unter der rechten Hand: `undefined` ohne Handstrahl, `null`, wenn sie neben die Insel zeigt. */
type VrAimCell = [number, number] | null | undefined;

function VrBauZielen({ villageRef, aimRef, onCell }: { villageRef: RefObject<Group | null>; aimRef: RefObject<VrAimCell>; onCell: (cell: [number, number] | null) => void }) {
  const { gl } = useThree();
  const origin = useMemo(() => new Vector3(), []);
  const dir = useMemo(() => new Vector3(), []);
  useEffect(
    () => () => {
      aimRef.current = undefined;
      onCell(null);
    },
    [aimRef, onCell],
  );
  useFrame((_, __, frame) => {
    const village = villageRef.current;
    const ray = frame && village ? readVrWorldRay(gl.xr, frame) : null;
    let cell: VrAimCell = undefined;
    if (ray && village) {
      origin.set(...ray.pos);
      // Zweiter Punkt statt Richtung: Die Gruppe ist für den Tisch verkleinert und gedreht.
      dir.set(...ray.dir).add(origin);
      village.worldToLocal(origin);
      village.worldToLocal(dir).sub(origin);
      cell = cellFromRay([origin.x, origin.y, origin.z], [dir.x, dir.y, dir.z]);
    }
    const before = aimRef.current;
    aimRef.current = cell;
    if ((before ?? null)?.join() !== (cell ?? null)?.join()) onCell(cell ?? null);
  });
  return null;
}

function Brezel3dController({
  docRef,
  manager,
  cameraMode,
  hasLocalPet,
  paused,
  inputRef,
  physicsStateRef,
  viewPosRef,
  playerPoseRef,
  playerClipRef,
  reaction = null,
  cameraTargetRef,
  transportRef,
  getRemotePoseRef,
  neighborsRef,
  onHudUpdate,
  onPrimaryAction,
  onSecondaryAction,
  onCameraChange,
  dioramaSpin,
}: ControllerProps) {
  const { gl, scene } = useThree();
  const reactionRef = useRef(reaction);
  const othersRef = useRef<readonly { id: string; x: number; z: number }[]>([]);
  reactionRef.current = reaction;
  const prevPhysicsRef = useRef<CharacterMotionState | null>(null);
  const latchedJumpRef = useRef(false);
  const latchedActionRef = useRef(false);
  const lastFramePosRef = useRef<[number, number, number]>([...DEFAULT_VILLAGE_SPAWN]);
  const teleportUntilRef = useRef(-1);
  const actionUntilRef = useRef<{ action: string; until: number } | null>(null);
  const tickRef = useRef(0);
  const animClockRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const lightCountRef = useRef(3);
  const hudTimerRef = useRef(0);
  const lastPoseSentRef = useRef(-1);
  const lastClipSentRef = useRef('');
  const lastFlagsSentRef = useRef(-1);

  useEffect(() => {
    let lights = 0;
    scene.traverse((obj) => {
      if (obj instanceof Light) lights += 1;
    });
    lightCountRef.current = lights;
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 1 / 60;
    animClockRef.current += dt;

    // VR-Komfort-Regel (#1611): während einer aktiven XR-Sitzung bleibt die Diorama-Tischkamera aktiv.
    if (gl.xr.isPresenting && cameraMode !== 'vrDiorama') {
      onCameraChange('vrDiorama');
    }

    const latestPhys = physicsStateRef.current;
    if (latestPhys !== prevPhysicsRef.current) {
      prevPhysicsRef.current = latestPhys;
      latchedJumpRef.current = false;
      latchedActionRef.current = false;
    }

    // VR (#1806): Quest-Controller nur mit der Sitzung lesen; im Tischmodell geht der linke Stick fließend.
    const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const sample = manager.sample(dt, xrSession as never);
    if (!paused) {
      // Am Gamepad teilen sich „Primär“ und „Aktion“ die Taste X: dann gilt nur der Hecht, nicht auch noch Bauen.
      if (sample.input.primaryPressed && !sample.input.actionPressed) {
        onPrimaryAction();
        actionUntilRef.current = { action: 'winken', until: animClockRef.current + 0.7 };
      }
      if (sample.input.secondaryPressed) {
        // Bauansicht: Drehen (wie bisher); im Spaziergang und im Diorama schaltet derselbe Knopf die Kamera weiter.
        // In der Brille bleibt die Tischkamera: der Knopf dreht dort wie in der Bauansicht.
        if (cameraMode === 'topdown' || xrSession) onSecondaryAction();
        else onCameraChange(meta.cameras[(meta.cameras.indexOf(cameraMode) + 1) % meta.cameras.length] ?? 'topdown');
      }
    }

    if (paused) {
      inputRef.current = { ...NEUTRAL_CHAR_INPUT };
    } else {
      if (sample.input.jumpPressed) latchedJumpRef.current = true;
      if (sample.input.actionPressed) latchedActionRef.current = true;
      const worldMove = projectBrezel3dMove(sample.input.move, cameraMode, sample.input.lookYaw, dioramaSpin);
      inputRef.current = {
        moveX: worldMove.x,
        moveZ: worldMove.z,
        jumpHeld: sample.input.jumpHeld,
        jumpPressed: latchedJumpRef.current,
        sprintHeld: sample.input.sprintHeld,
        crouchHeld: sample.input.crouchHeld === true,
        // Hecht (Aktionsknopf, X/C); an Kante und Leiter lässt derselbe Knopf los.
        actionPressed: latchedActionRef.current,
        // Stick vor/zurück steuert auf der Leiter auf/ab, unabhängig von der Kamera.
        climbAxis: sample.input.move[1],
      };
    }

    const phys = physicsStateRef.current;
    const pose = playerPoseRef.current;

    if (phys) {
      if (!paused) tickRef.current += 1;
      const feet = viewPosRef.current ?? phys.pos;
      pose.pos = [feet[0], feet[1], feet[2]];
      pose.vel = paused ? [0, 0, 0] : [phys.vel[0], phys.vel[1], phys.vel[2]];
      pose.grounded = phys.grounded;
      pose.motion = phys;
      pose.clip = ownReactionClip(reactionRef.current, Date.now(), {
        speedXZ: Math.hypot(pose.vel[0], pose.vel[2]),
        grounded: pose.grounded,
      });

      const speedXZ = Math.hypot(pose.vel[0], pose.vel[2]);
      if (speedXZ > 0.2) {
        pose.yaw = approachAngle(pose.yaw, Math.atan2(pose.vel[0], pose.vel[2]), dt * 12);
      }

      if (actionUntilRef.current && animClockRef.current < actionUntilRef.current.until) {
        pose.action = actionUntilRef.current.action;
      } else {
        actionUntilRef.current = null;
        pose.action = null;
      }
    }

    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: sample.input.lookYaw,
      pitch: Math.max(-0.9, Math.min(0.85, sample.lookPitch)),
    };

    // Sprung der eigenen Figur (Rücksprung, Lieferlauf-Start): Raum und Empfänger prüfen dafür kein Höchsttempo.
    if (phys) {
      const last = lastFramePosRef.current;
      if (Math.hypot(pose.pos[0] - last[0], pose.pos[1] - last[1], pose.pos[2] - last[2]) > TELEPORT_DETECT_METERS) {
        teleportUntilRef.current = animClockRef.current + TELEPORT_FLAG_SECONDS;
      }
      last[0] = pose.pos[0];
      last[1] = pose.pos[1];
      last[2] = pose.pos[2];
    }

    const transport = transportRef.current;
    const remotePlayersForContext: { id: string; pos: readonly [number, number, number] }[] = [];
    if (transport) {
      const clipNow = playerClipRef.current || 'stehen';
      let flags = pose.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (pose.action === 'winken') flags |= WORLD_POSE_FLAG_WAVE;
      if (hasLocalPet) flags |= WORLD_POSE_FLAG_PET;
      if (animClockRef.current < teleportUntilRef.current) flags |= WORLD_POSE_FLAG_TELEPORT;

      const moving = Math.hypot(pose.vel[0], pose.vel[1], pose.vel[2]) > 0.05;
      const changed = clipNow !== lastClipSentRef.current || flags !== lastFlagsSentRef.current;
      const heartbeatDue = animClockRef.current - lastPoseSentRef.current >= 0.25;
      if (phys && (moving || changed || heartbeatDue)) {
        lastPoseSentRef.current = animClockRef.current;
        lastClipSentRef.current = clipNow;
        lastFlagsSentRef.current = flags;
        transport.sendPose({
          seat: 0,
          pos: pose.pos,
          vel: pose.vel,
          yaw: pose.yaw,
          clip: clipNow,
          flags,
          seq: 0,
        });
      }

      const sampled = transport.sampleRemotePoses(Date.now());
      const statusMap = new Map(transport.getPeerStatuses().map((s) => [s.memberId, s.mode]));
      const remoteDiag: Record<string, Brezel3dRemoteDiagnostics> = {};
      const neighbors: PushNeighbor[] = [];
      for (const [id, remote] of sampled) {
        const ref = getRemotePoseRef(id);
        ref.current = {
          pos: remote.pos,
          vel: remote.vel,
          yaw: remote.yaw,
          grounded: remote.grounded,
          action: remote.action,
          clip: remote.clip,
        };
        remotePlayersForContext.push({ id, pos: remote.pos });
        if (Math.hypot(remote.pos[0] - pose.pos[0], remote.pos[2] - pose.pos[2]) <= NEIGHBOR_RADIUS) {
          neighbors.push({ id, pos: [remote.pos[0], remote.pos[1], remote.pos[2]], vel: [remote.vel[0], remote.vel[1], remote.vel[2]] });
        }
        remoteDiag[id] = {
          pos: [remote.pos[0], remote.pos[1], remote.pos[2]],
          clip: remote.clip,
          action: remote.action,
          grounded: remote.grounded,
          hasPet: remote.hasPet,
          mode: statusMap.get(id) ?? 'offline',
        };
      }

      neighborsRef.current = neighbors;
      othersRef.current = remotePlayersForContext.map((r) => ({ id: r.id, x: r.pos[0], z: r.pos[2] }));

      const currentDoc = docRef.current;
      writeWindowWorldNet({
        localMemberId: transport.localMemberId,
        hostMemberId: transport.hostMemberId,
        isHost: transport.isHost,
        peers: [...transport.peers],
        mode: transport.getPrimaryMode(),
        fallbackForced: transport.isFallbackForced,
        relayOnly: transport.isRelayOnly,
        allowGuestsBuild: currentDoc.allowGuestsBuild,
        itemCount: currentDoc.items.length,
        rev: currentDoc.rev,
        remotePlayers: remoteDiag,
      });
    }

    fpsAccRef.current.frames += 1;
    fpsAccRef.current.sec += rawDt;
    if (fpsAccRef.current.sec >= 0.4) {
      fpsAccRef.current.fps = Math.round(fpsAccRef.current.frames / fpsAccRef.current.sec);
      fpsAccRef.current.frames = 0;
      fpsAccRef.current.sec = 0;
    }

    const metrics: WorldContextMetrics = {
      fps: fpsAccRef.current.fps,
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lights: lightCountRef.current,
    };

    if (phys) {
      writeWindowWorldContext(
        buildBrezel3dContext({
          doc: docRef.current,
          camera: cameraMode,
          tick: tickRef.current,
          playerPos: pose.pos,
          playerVel: pose.vel,
          grounded: pose.grounded,
          clip: playerClipRef.current || 'stehen',
          ...(remotePlayersForContext.length > 0 ? { remotePlayers: remotePlayersForContext } : {}),
          metrics,
        }),
      );
    }

    hudTimerRef.current += rawDt;
    if (hudTimerRef.current >= 0.25) {
      hudTimerRef.current = 0;
      onHudUpdate({
        itemCount: docRef.current.items.length,
        clip: playerClipRef.current || 'stehen',
        grounded: pose.grounded,
        fps: metrics.fps,
        drawCalls: metrics.drawCalls,
        triangles: metrics.triangles,
        lights: metrics.lights,
        warnings: budgetWarnings(metrics),
        physicsReady: Boolean(phys),
        pos: [Math.round(pose.pos[0] * 10) / 10, Math.round(pose.pos[2] * 10) / 10],
        others: othersRef.current,
        ...(transport
          ? {
              isHost: transport.isHost,
              peerCount: transport.peers.length,
              netMode: transport.getPrimaryMode(),
            }
          : {}),
      });
    }
    // Nach der Physik (-2), vor Figur und Kamera (0): sonst zeigen diese den Stand des vorigen Bildes.
  }, -1);

  return null;
}

/** VR-HUD (H3 #1806, G6 #1971): nur in einer laufenden XR-Sitzung nachgeladen (Leitplanke 10). */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));

/** Was die Ansicht dem VR-HUD gibt; den Strahl-Fang ergänzt die Bühne. */
export type Brezel3dXrHud = Omit<XrHudProps, 'marker' | 'onCapture'>;

export interface Brezel3dStageProps {
  doc: VillageDocument;
  docRef: RefObject<VillageDocument>;
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  quality: Figure3dQuality;
  forceTouch: boolean;
  topdownZoom: number;
  dioramaSpin: number;
  paused: boolean;
  tool: BuildTool;
  selectedTypeId: string;
  buildRot: VillageRot;
  movingItemId: string | null;
  unlockedIds: ReadonlySet<string>;
  buildArea?: number;
  canBuildHere: boolean;
  connection?: Brezel3dRoomConnection | null;
  roomState?: Brezel3dRoomInfo | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onCameraChange: (mode: WorldCameraMode) => void;
  onHudUpdate: (hud: Brezel3dHudSnapshot) => void;
  onCellInteract: (gx: number, gz: number) => void;
  onRotateAction: () => void;
  onCancelMove: () => void;
  onDocumentSynced: (nextDoc: VillageDocument) => void;
  onHostRightsChange: (allowGuestsBuild: boolean) => void;
  onSyncTriggerRef: RefObject<((ev: Brezel3dNetEvent) => void) | null>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Hänge für Start und Ende des Brezel-Lieferlaufs (#1824); fehlt die Angabe, bleibt die Zeit nur auf dem Gerät. */
  runHooks?: WorldRunHooks;
  /** Lage der Touch-Steuerung aus der HUD-Aufstellung (H4 #1807). */
  touchPlacement?: HudPlacement | null;
  /** Stand des Lieferlaufs für Laufleiste und Ergebniskarte des HUD (G3 #1968). */
  onLaufChange?: (view: LieferlaufView) => void;
  /** Start und Abbruch des Lieferlaufs, vom Weltmenü aus bedient (G3 #1968). */
  laufControlRef?: RefObject<{ start: () => void; cancel: () => void } | null>;
  /** LB/RB und Mausrad: Auswahl auf der Befehlskarte weiterschieben (H4 #1807). */
  onToolStep?: (delta: -1 | 1) => void;
  /** Feld unter dem Zeiger (für die Infokarte, G4 #1969); `null`, wenn der Zeiger weg ist. */
  onHoverCellChange?: (cell: readonly [number, number] | null) => void;
  /** VR-Sitzung der Ansicht (Knopf im Weltmenü) und Tafeln dazu (G6 #1971). */
  vrStore?: WorldVrStore;
  xrHud?: Brezel3dXrHud | null;
  /** Kenney-Optik der Bauwerke (K5 #1851); aus: bisherige Modelle und Klötzchen. */
  kenneyOn?: boolean;
}

export function Brezel3dStage({
  doc,
  docRef,
  playerFigure,
  cameraMode,
  quality,
  forceTouch,
  topdownZoom,
  dioramaSpin,
  paused,
  tool,
  selectedTypeId,
  buildRot,
  movingItemId,
  unlockedIds,
  buildArea,
  canBuildHere,
  connection = null,
  roomState = null,
  iceServerUrl = null,
  forceFallback = false,
  onCameraChange,
  onHudUpdate,
  onCellInteract,
  onRotateAction,
  onCancelMove,
  onDocumentSynced,
  onHostRightsChange,
  onSyncTriggerRef,
  reaction = null,
  runHooks,
  touchPlacement = null,
  onLaufChange,
  laufControlRef,
  onToolStep,
  onHoverCellChange,
  vrStore,
  xrHud = null,
  kenneyOn = false,
}: Brezel3dStageProps) {
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  const stageHostRef = useRef<HTMLDivElement>(null);
  const dioramaGroupRef = useRef<Group>(null);
  const villageGroupRef = useRef<Group>(null);
  const obstaclesRef = useRef<readonly Object3D[] | null>(null);

  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const hoverReportRef = useRef(onHoverCellChange);
  hoverReportRef.current = onHoverCellChange;
  useEffect(() => {
    hoverReportRef.current?.(hoverCell);
  }, [hoverCell]);
  const lastMouseActionAtRef = useRef(-Infinity);
  const vrAimRef = useRef<VrAimCell>(undefined);
  const inputRef = useRef<CharacterMoveInput>({ ...NEUTRAL_CHAR_INPUT });
  const physicsStateRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const kenneyPlacements = useMemo(() => (kenneyOn ? kenneyForVillage(doc.items) : []), [kenneyOn, doc.items]);
  const kenneyGround = useMemo(() => (kenneyOn ? kenneyGelaende() : []), [kenneyOn]);
  const safeInitialSpawn = useMemo(() => findSafePlayerSpot(doc.items, DEFAULT_VILLAGE_SPAWN), [doc.items]);
  const playerPoseRef = useRef<AvatarPoseRefState>({
    pos: [...safeInitialSpawn],
    vel: [0, 0, 0],
    yaw: Math.PI,
    grounded: true,
    action: null,
  });
  const playerClipRef = useRef('stehen');
  const cameraTargetRef = useRef<WorldCameraTarget>({
    pos: [...safeInitialSpawn],
    vel: [0, 0, 0],
    yaw: 0,
    pitch: 0,
  });

  const transportRef = useRef<MeshHostTransport<Brezel3dNetEvent, Brezel3dNetSnapshot> | null>(null);
  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const guestNetPosesRef = useRef<readonly GuestPoseTuple[] | null>(null);
  // Erlebnisstreifen (Bewegungskern M0 bis M6): Stöße, Rücksetzen, Mehlkahn, Boden für den Bodenkreis.
  const neighborsRef = useRef<readonly PushNeighbor[] | null>(null);
  const incomingPushRef = useRef<PushEvent[] | null>([]);
  const teleportRef = useRef<[number, number, number] | null>(null);
  const platformRefs = useRef(new Map<string, Object3D>());
  const groundGroupRef = useRef<Group>(null);
  const groundObstaclesRef = useRef<readonly Object3D[] | null>(null);

  const getRemotePoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = remotePoseRefs.current.get(id);
    if (!ref) {
      ref = {
        current: {
          pos: [...DEFAULT_VILLAGE_SPAWN],
          vel: [0, 0, 0],
          yaw: Math.PI,
          grounded: true,
          action: null,
          clip: 'stehen',
        },
      };
      remotePoseRefs.current.set(id, ref);
    }
    return ref;
  }, []);

  interface RemoteMemberAvatar {
    id: string;
    name: string;
    spec: FigureSpec;
  }

  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;

  const syncRemoteAvatars = useCallback((room: RoomMessage | null, youId: string | null) => {
    if (!room || !youId) {
      if (lastRemoteSigRef.current !== '') {
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      }
      return;
    }
    const nowMs = Date.now();
    const visiblePeers = room.members.filter(
      (m) =>
        m.id !== youId &&
        m.connected &&
        Boolean(m.world) &&
        !(typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs),
    );
    const sig = visiblePeers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
    if (sig === lastRemoteSigRef.current) return;
    lastRemoteSigRef.current = sig;
    const activeIds = new Set(visiblePeers.map((m) => m.id));
    for (const key of [...remotePoseRefs.current.keys()]) {
      if (!activeIds.has(key)) remotePoseRefs.current.delete(key);
    }
    setRemoteMembers(
      visiblePeers.map((m) => ({
        id: m.id,
        name: m.name,
        spec: resolveRemoteFigureSpec(m.figure, m.name, m.id),
      })),
    );
  }, []);

  const you = roomState?.you ?? null;
  const onDocumentSyncedRef = useRef(onDocumentSynced);
  onDocumentSyncedRef.current = onDocumentSynced;
  const onHostRightsChangeRef = useRef(onHostRightsChange);
  onHostRightsChangeRef.current = onHostRightsChange;

  useEffect(() => {
    onSyncTriggerRef.current = (ev: Brezel3dNetEvent) => {
      transportRef.current?.sendEvent(ev);
    };
    return () => {
      onSyncTriggerRef.current = null;
    };
  }, [onSyncTriggerRef]);

  useEffect(() => {
    transportRef.current?.setAllowBuild(doc.allowGuestsBuild);
  }, [doc.allowGuestsBuild]);

  useEffect(() => {
    if (!connection || !you) {
      transportRef.current = null;
      writeWindowWorldNet(undefined);
      lastRemoteSigRef.current = '';
      setRemoteMembers([]);
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | null = null;

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;

      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) => connection.onWorldEvent((m) => handler({ from: m.from, payload: m.payload })),
      };

      const transport = new MeshHostTransport<Brezel3dNetEvent, Brezel3dNetSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        forceFallback: Boolean(forceFallback),
        allowBuild: docRef.current.allowGuestsBuild,
        plausibility: { bounds: BREZEL3D_WORLD_BOUNDS },
        // Stöße (Hecht gegen Mitspieler, gewaltfrei) prüft der Transport selbst; hier nur durchlassen.
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => playerPoseRef.current.pos,
        // Öffentliche Welt ohne Leitung: Zurücksetzen und Baurecht gelten auch über direkte Verbindungen nicht.
        eventFilter: (from, ev, hostId) => isPushPayload(ev) || (!((ev.type === 'reset' || ev.type === 'setRights') && latestRoomRef.current?.lobby.isPublic === true) && isValidBrezel3dEvent(ev, from, hostId, docRef.current.allowGuestsBuild)),
        snapshotProvider: () => snapshotFromVillage(docRef.current),
      });
      transportRef.current = transport;

      const offEvent = transport.onEvent((from, ev) => {
        if (isPushPayload(ev)) {
          // Der Absender kommt vom Transport (nicht fälschbar); das Opfer wendet den Stoß selbst an.
          const push = decodePushPayload(ev);
          if (push && push.toId === transport.localMemberId) {
            const queue = incomingPushRef.current;
            if (queue && queue.length < 8) queue.push({ fromId: from, toId: push.toId, dir: push.dir, strength: push.strength, seq: push.seq });
          }
          return;
        }
        if (ev.type === 'guests') {
          guestNetPosesRef.current = ev.poses;
          return;
        }
        const current = docRef.current;
        const nextDoc = applyBrezel3dEvent(current, ev, from, transport.hostMemberId);
        if (!nextDoc) return;
        if (ev.type === 'setRights') {
          transport.setAllowBuild(nextDoc.allowGuestsBuild);
          onHostRightsChangeRef.current(nextDoc.allowGuestsBuild);
        }
        onDocumentSyncedRef.current(nextDoc);
      });

      const offSnapshot = transport.onSnapshot((_from, snap) => {
        if (!isValidBrezel3dSnapshot(snap)) return;
        const nextDoc = mergeBrezel3dSnapshot(docRef.current, snap);
        if (!nextDoc) return;
        transport.setAllowBuild(nextDoc.allowGuestsBuild);
        onHostRightsChangeRef.current(nextDoc.allowGuestsBuild);
        onDocumentSyncedRef.current(nextDoc);
      });

      let lastSyncedRoom: RoomMessage | null = null;
      const syncNow = (room: RoomMessage | null) => {
        if (!room || room === lastSyncedRoom) return;
        lastSyncedRoom = room;
        transport.syncRoom(room);
      };

      const initialRoom = connection.getState().room ?? latestRoomRef.current;
      syncNow(initialRoom);
      if (initialRoom) syncRemoteAvatars(initialRoom, you);

      const offConn = connection.subscribe(() => {
        syncNow(connection.getState().room);
      });

      // Meldet der Raum eine unplausible eigene Pose, geht es auf die letzte gültige Lage zurück (kein Strafsystem).
      const offCorrection = transport.onCorrection((restore) => {
        teleportRef.current = [restore[0], restore[1], restore[2]];
      });

      cleanup = () => {
        offCorrection();
        offConn();
        offEvent();
        offSnapshot();
        transport.dispose();
        if (transportRef.current === transport) transportRef.current = null;
        writeWindowWorldNet(undefined);
        lastRemoteSigRef.current = '';
        setRemoteMembers([]);
      };
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      cleanup?.();
      cleanup = null;
    };
  }, [connection, you, forceFallback, iceServerUrl, docRef, syncRemoteAvatars]);

  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!room || !you) return;
    syncRemoteAvatars(room, you);
  }, [roomState?.room, you, syncRemoteAvatars]);

  const toolStepRef = useRef(onToolStep);
  toolStepRef.current = onToolStep;
  const manager = useMemo(() => new WorldInputManager({ padLayout: PAD_LAYOUT, xrMoveMode: 'smooth', onToolStep: (delta) => toolStepRef.current?.(delta) }), []);
  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.worldInput) manager.setTouchButton(action.worldInput, down);
    },
    [manager],
  );

  // Uhr-Abgleich mit dem Raum (Mehlkahn und Mühlenflügel nach Serverzeit) und Zeitnahme „Brezel-Lieferlauf“ (nur lokale Bestzeit).
  const { platformClockRef, nowMs } = useServerClock(connection && you ? connection : null);
  const lauf = useLieferlauf(teleportRef, runHooks);
  const handleSensorEvent = lauf.handleSensorEvent;
  // Anzeige und Bedienung liegen im HUD der Welt (G3 #1968): Stand nach außen, Start und Abbruch von außen.
  useEffect(() => {
    onLaufChange?.(lauf.view);
  }, [lauf.view, onLaufChange]);
  useEffect(() => {
    if (laufControlRef) (laufControlRef as { current: { start: () => void; cancel: () => void } | null }).current = { start: lauf.start, cancel: lauf.cancel };
  }, [lauf.start, lauf.cancel, laufControlRef]);

  // Eigener Stoß: nur an das Opfer schicken (gerichtetes Ereignis); Prüfung und Wirkung übernehmen Raum und Opfer.
  const handleOwnPush = useCallback((push: PushEvent) => {
    transportRef.current?.sendEventTo(push.toId, encodePushPayload(push) as unknown as Brezel3dNetEvent);
  }, []);

  // Aktionsziel vor der Figur für Tastatur/Gamepad/Touch (Mausklicks gehen gezielt über R3F-Raycast)
  const triggerAtPlayer = useCallback(() => {
    if (performance.now() - lastMouseActionAtRef.current < 160) return;
    // In VR zählt das Feld unter der Hand (nur dort ist `vrAimRef` gesetzt).
    const aimed = vrAimRef.current;
    if (aimed !== undefined) {
      if (aimed) onCellInteract(aimed[0], aimed[1]);
      return;
    }
    const pose = playerPoseRef.current;
    const aheadX = pose.pos[0] + Math.sin(pose.yaw) * 2.0;
    const aheadZ = pose.pos[2] + Math.cos(pose.yaw) * 2.0;
    const [gx, gz] = worldToGridCell(aheadX, aheadZ);
    onCellInteract(gx, gz);
  }, [onCellInteract]);

  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const onPointerUpMouse = (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse' && (ev.button === 0 || ev.button === 2)) {
        lastMouseActionAtRef.current = performance.now();
      }
    };
    el.addEventListener('pointerup', onPointerUpMouse, { capture: true });
    const detach = manager.attach(el);
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (paused) return;
      // Kamera (V), Ausrichtung (Q) und die Ziffern der Befehlskarte laufen über das HUD (`useHudKeys`, H4 #1807).
      if (ev.code === 'KeyE') triggerAtPlayer();
      else if (ev.code === 'Escape') onCancelMove();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      detach();
      el.removeEventListener('pointerup', onPointerUpMouse, { capture: true });
    };
  }, [manager, paused, onCancelMove, triggerAtPlayer]);

  useEffect(() => {
    if (villageGroupRef.current) obstaclesRef.current = [villageGroupRef.current];
    if (groundGroupRef.current) groundObstaclesRef.current = [groundGroupRef.current];
  }, []);

  useEffect(
    () => () => {
      writeWindowWorldContext(undefined);
      writeWindowWorldNet(undefined);
    },
    [],
  );

  // Collider-Key ändert sich nur bei festen Gebäuden (Wege & Beete starten Rapier nicht neu!).
  const colliderKey = useMemo(
    () =>
      doc.items
        .filter((it) => {
          const spec = buildingSpecById(it.typeId);
          return spec && !spec.walkable;
        })
        .map((it) => `${it.id}:${it.typeId}:${it.gx}:${it.gz}:${it.rot}`)
        .join('|'),
    [doc.items],
  );

  const physicsOptions = useMemo<WorldPhysicsOptions>(() => {
    const safeSpawn = findSafePlayerSpot(doc.items, playerPoseRef.current.pos);
    playerPoseRef.current.pos = [...safeSpawn];
    return {
      spawn: [safeSpawn[0], safeSpawn[1], safeSpawn[2]],
      colliders: [...buildVillageColliders(doc.items), ...buildErlebnisColliders()],
      platforms: ERLEBNIS_PLATFORMS,
      sensors: [
        {
          id: 'b3d-water-hazard',
          kind: 'hazard',
          position: [0, -3.5, 0],
          half: [45, 1.5, 45],
        },
        ...ERLEBNIS_SENSORS,
      ],
      // Bewegungsprofil ausdrücklich „präzise“: sofortiges Anlaufen und Bremsen, volle Luftkontrolle (wie im Bewegungslabor).
      profile: 'precise',
      paraglider: true,
      // Kennung für Stöße (Hecht gegen Mitspieler); ohne Raum bleibt sie weg, dann gibt es nichts zu schubsen.
      ...(you ? { selfId: you } : {}),
    };
    // `colliderKey` erfasst alle kollidierenden Gebäude exakt; `doc.items` nur im Synchronisationsfall.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colliderKey, you]);

  const previewTarget = useMemo(() => {
    if (paused) return null;
    if (tool === 'build' && hoverCell) {
      const spec = buildingSpecById(selectedTypeId);
      if (!spec) return null;
      const fit = canPlaceBuilding(doc.items, selectedTypeId, hoverCell[0], hoverCell[1], buildRot, undefined, buildArea);
      const cost = effectiveBuildCost(spec, doc.mode, unlockedIds);
      const valid = canBuildHere && fit.ok && doc.stars >= cost;
      return { typeId: selectedTypeId, gx: hoverCell[0], gz: hoverCell[1], rot: buildRot, valid };
    }
    if (tool === 'move' && movingItemId && hoverCell) {
      const moving = doc.items.find((i) => i.id === movingItemId);
      if (!moving) return null;
      const fit = canPlaceBuilding(doc.items, moving.typeId, hoverCell[0], hoverCell[1], buildRot, moving.id, buildArea);
      return { typeId: moving.typeId, gx: hoverCell[0], gz: hoverCell[1], rot: buildRot, valid: canBuildHere && fit.ok };
    }
    return null;
  }, [paused, tool, hoverCell, selectedTypeId, doc.items, doc.mode, doc.stars, buildRot, unlockedIds, buildArea, canBuildHere, movingItemId]);

  const handleGroundMove = useCallback(
    (ev: ThreeEvent<PointerEvent>) => {
      if (paused || cameraMode === 'vrDiorama') return;
      setHoverCell(worldToGridCell(ev.point.x, ev.point.z));
    },
    [paused, cameraMode],
  );

  const handleGroundClick = useCallback(
    (ev: ThreeEvent<MouseEvent>) => {
      if (paused || cameraMode === 'vrDiorama') return;
      if (ev.delta > 6) return;
      ev.stopPropagation();
      const [gx, gz] = worldToGridCell(ev.point.x, ev.point.z);
      onCellInteract(gx, gz);
    },
    [paused, cameraMode, onCellInteract],
  );

  const hasLocalPet = playerFigure.pet.kind !== 'keins';
  const showBuildGrid = vrPresenting ? tool === 'build' || tool === 'move' : (cameraMode === 'topdown' || tool === 'build' || tool === 'move') && cameraMode !== 'vrDiorama';
  // In VR hebt sich das Bauwerk unter der Hand hervor, damit man sieht, was Drehen, Versetzen und Abreißen trifft.
  const vrPointedId = vrPresenting && tool !== 'build' && !movingItemId && hoverCell ? (findBuildingAtCell(doc.items, hoverCell[0], hoverCell[1])?.id ?? null) : null;

  const dpr = useGrafikDpr();
  return (
    <div
      ref={stageHostRef}
      className="b3d-stage"
      data-world-stage={meta.id}
      tabIndex={0}
      aria-label={`3D-Welt ${meta.name}`}
    >
      <Canvas
        dpr={dpr}
        camera={{ position: [0, 18, 12], fov: 48, near: 0.1, far: 180 }}
        gl={{ ...FARBKURVE, antialias: quality === 'schoen', powerPreference: 'high-performance' }}
      >
        <GrafikRegler />
        <Leuchten />
        <color attach="background" args={['#b8ddf0']} />
        <fog attach="fog" args={['#cfe8f5', 42, 115]} />
        <Himmel lies={tagesHimmel('#cfe8f5')} />

        {/* Genau 3 Lichter (PERF_BUDGET <= 4). */}
        <ambientLight intensity={0.7} />
        <hemisphereLight args={['#fff7e4', '#6d7a55', 0.65]} />
        <Sonne richtung={[14, 24, 14]} intensity={1.05} />

        <Brezel3dController
          docRef={docRef}
          manager={manager}
          cameraMode={cameraMode}
          hasLocalPet={hasLocalPet}
          paused={paused}
          inputRef={inputRef}
          physicsStateRef={physicsStateRef}
          viewPosRef={viewPosRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          reaction={reaction}
          cameraTargetRef={cameraTargetRef}
          transportRef={transportRef}
          getRemotePoseRef={getRemotePoseRef}
          neighborsRef={neighborsRef}
          onHudUpdate={onHudUpdate}
          onPrimaryAction={triggerAtPlayer}
          onSecondaryAction={onRotateAction}
          onCameraChange={onCameraChange}
          dioramaSpin={dioramaSpin}
        />

        <WorldPhysics
          key={`${colliderKey}|${you ?? ''}`}
          options={physicsOptions}
          inputRef={inputRef}
          stateRef={physicsStateRef}
          viewRef={viewPosRef}
          platformRefs={platformRefs}
          onSensorEvent={handleSensorEvent}
          onStep={lauf.handleStep}
          neighborsRef={neighborsRef}
          incomingPushRef={incomingPushRef}
          onPush={handleOwnPush}
          platformClockRef={platformClockRef}
          teleportRef={teleportRef}
          paused={paused}
        />

        <WorldCameraRig
          mode={cameraMode}
          targetRef={cameraTargetRef}
          obstaclesRef={obstaclesRef}
          dioramaGroupRef={dioramaGroupRef}
          dioramaBounds={{
            center: [0, 1.5, 0],
            span: 36,
            tableCenter: [0, 0.85, 0],
            tableWidth: 2.3,
          }}
          config={{
            topdownDistance: 22,
            topdownZoom,
            topdownPitch: -0.95,
            thirdDistance: 6.2,
            dioramaCenter: [0, 1.4, 0],
            dioramaDistance: 26,
          }}
        />

        <group ref={dioramaGroupRef}>
          <group rotation={[0, cameraMode === 'vrDiorama' ? (dioramaSpin * Math.PI) / 2 : 0, 0]}>
            <group ref={groundGroupRef} name="b3d-ground">
              <IslandTerrainMesh kenney={kenneyOn} vr={vrPresenting} />
              <ErlebnisStatics />
            </group>
            <ErlebnisSigns />
            <ErlebnisZones />
            <ErlebnisLifts platformRefs={platformRefs} />
            <MillSails nowMs={nowMs} />

            {/* Unsichtbare Bau-Klickfläche über dem 16×16-Inselraster */}
            <mesh
              position={[0, 0.02, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              onPointerMove={handleGroundMove}
              onPointerOut={() => setHoverCell(null)}
              onClick={handleGroundClick}
            >
              <planeGeometry args={[ISLAND_GRID_SIZE * TILE_SIZE, ISLAND_GRID_SIZE * TILE_SIZE]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {showBuildGrid && <gridHelper args={[ISLAND_GRID_SIZE * TILE_SIZE, ISLAND_GRID_SIZE, '#73985a', '#99b87e']} position={[0, 0.015, 0]} />}

            {previewTarget && (
              <BuildGhostPreview
                typeId={previewTarget.typeId}
                gx={previewTarget.gx}
                gz={previewTarget.gz}
                rot={previewTarget.rot}
                valid={previewTarget.valid}
              />
            )}

            {kenneyOn && <KenneyMerged placements={kenneyGround} cellSize={32} focusRef={playerPoseRef} maxDistance={200} />}
            {kenneyOn && kenneyPlacements.length > 0 && (
              <KenneyMerged placements={kenneyPlacements} cellSize={32} focusRef={playerPoseRef} maxDistance={200} />
            )}

            <group ref={villageGroupRef} name="b3d-village-items">
              {doc.items.map((item) => (
                <VillageBuildingMesh key={item.id} item={item} selected={movingItemId === item.id || vrPointedId === item.id} kenney={kenneyOn} />
              ))}
            </group>

            <AvatarRig3D
              spec={playerFigure}
              poseRef={playerPoseRef}
              clipRef={playerClipRef}
              hidePerson={false}
              quality={quality}
              showPet={true}
              outline={false}
            />
            <GroundMarker poseRef={playerPoseRef} obstaclesRef={groundObstaclesRef} enabled={cameraMode === 'third'} plumb />

            {remoteMembers.map((member) => (
              <AvatarRig3D
                key={member.id}
                spec={member.spec}
                poseRef={getRemotePoseRef(member.id)}
                quality="einfach"
                showPet={member.spec.pet.kind !== 'keins'}
                outline={false}
                seed={hashMemberSeed(member.id)}
              />
            ))}
            <GuestsLayer
              items={doc.items}
              transportRef={transportRef}
              online={Boolean(connection)}
              playerPoseRef={playerPoseRef}
              getRemotePoseRef={getRemotePoseRef}
              remoteIds={remoteMembers.map((m) => m.id)}
              netPosesRef={guestNetPosesRef}
              seed={doc.name}
            />
            <VoiceMarks selfPoseRef={playerPoseRef} memberIds={remoteMembers.map((m) => m.id)} getPoseRef={getRemotePoseRef} />
            <MitspielerNamen members={remoteMembers} getPoseRef={getRemotePoseRef} selfPoseRef={playerPoseRef} />
          </group>
        </group>
        <WorldVrBridge store={vr} />
        {vrPresenting && <VrBauZielen villageRef={villageGroupRef} aimRef={vrAimRef} onCell={setHoverCell} />}
        {vrPresenting && xrHud && (
          <Suspense fallback={null}>
            <XrHudLazy {...xrHud} onCapture={(hand, captured) => manager.setXrCapture(hand, captured)} />
          </Suspense>
        )}
      </Canvas>

      <WorldTouchControls
        manager={manager}
        showLookStick={cameraMode === 'third'}
        actions={[
          { id: 'jump', label: 'Sprung' },
          { id: 'action', label: 'Hecht' },
          // Bauansicht: Drehen wie bisher; im Spaziergang schaltet der dritte Knopf die Kamera weiter.
          { id: 'secondary', label: cameraMode === 'topdown' ? 'Drehen' : 'Kamera' },
        ]}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              // Zonen aus der HUD-Aufstellung (H4 #1807); Blick-Stick nur im Spaziergang, sonst wischen.
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchLook && cameraMode === 'third' ? { look: touchPlacement.rects.touchLook } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: cameraMode === 'third',
              cluster: (
                <TouchCluster
                  actions={thumbActions(cameraMode)}
                  onPress={pressThumb}
                  mirrored={touchPlacement.mirrored}
                  factor={touchPlacement.factor}
                />
              ),
            }
          : {})}
      />
    </div>
  );
}

/** Ausschnitt der Minikarte: die Insel (±16) und die Brezelwiese im Süden; Norden ist −z. */
const MAP_BOUNDS: MinimapBounds = { minX: -18, maxX: 18, minZ: -18, maxZ: 40 };
const MAP_NAMES = { item: 'Bauwerke', goal: 'Haltepunkte', player: 'Mitspieler' } as const;

const INITIAL_HUD: Brezel3dHudSnapshot = {
  itemCount: 0,
  clip: 'stehen',
  grounded: true,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 3,
  warnings: [],
  physicsReady: false,
};

export function Brezel3dWorldView({
  playerFigure,
  code,
  roomState = null,
  connection = null,
  iceServerUrl = null,
  forceFallback = false,
  onBack,
  people,
  onCreateRoom,
  onJoinRoom,
  onCopyRoom,
  onLeaveRoom,
  roomBusy = false,
  copied = false,
  onSound,
  onGameEvent,
  quest,
  loadLearnItems,
  brezelbachBuildings,
  brezelbachStage,
  classVillage,
  reaction = null,
  reactionChoices = [],
  onReactionPick,
  onRunStart,
  onRunFinish,
}: Brezel3dWorldViewProps) {
  const [doc, setDoc] = useState<VillageDocument>(() => loadStoredVillage());
  const docRef = useRef<VillageDocument>(doc);
  docRef.current = doc;
  // Lieferlauf melden nur allein, nicht im Raum (#1824).
  const runHooks = useMemo<WorldRunHooks | undefined>(
    () => (connection || (!onRunStart && !onRunFinish) ? undefined : { ...(onRunStart ? { onRunStart } : {}), ...(onRunFinish ? { onRunFinish } : {}) }),
    [connection, onRunStart, onRunFinish],
  );

  const [cameraMode, setCameraMode] = useState<WorldCameraMode>(meta.cameras[0] ?? 'topdown');
  const vrStore = useMemo(() => createWorldVrStore(), []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quality, setQuality] = useState<Figure3dQuality>('einfach');
  const [forceTouch, setForceTouch] = useState(false);
  // Kenney-Optik (K5 #1851): Standard aus (original), `?kenneybrezelbach=1` bzw. gespeichert, im Weltmenü umschaltbar.
  const [kenneyOn, setKenneyOnState] = useState(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(KENNEY_SWITCH_KEY);
    } catch {
      // Ohne Speicher gilt nur die Adresse.
    }
    return kenneyBrezelbachEnabled(window.location, stored);
  });
  const setKenneyOn = useCallback((on: boolean) => {
    setKenneyOnState(on);
    try {
      window.localStorage.setItem(KENNEY_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Die Wahl gilt dann nur bis zum Neuladen.
    }
  }, []);
  const [topdownZoom, setTopdownZoom] = useState(1.0);
  const [dioramaSpin, setDioramaSpin] = useState(0);
  // Seite der Befehlskarte (H4 #1807): eine je Kategorie aus `catalog.ts` und die Werkzeug-Seite.
  const [cardPage, setCardPage] = useState<string>(BREZEL3D_CARD.pages[0]!.id);
  const [tool, setTool] = useState<BuildTool>('build');
  const [selectedTypeId, setSelectedTypeId] = useState<string>('haus-giebel');
  const [buildRot, setBuildRot] = useState<VillageRot>(0);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [hud, setHud] = useState<Brezel3dHudSnapshot>(INITIAL_HUD);

  const [learnItems, setLearnItems] = useState<LearnItem[]>([]);
  const [taskAttempt, setTaskAttempt] = useState(0);
  const [taskOpen, setTaskOpen] = useState(false);
  // Ohne eigenen Lernstoff fragt die erste Dorfaufgabe nach der Klassenstufe.
  const stock = useRiddleStock(learnItems);
  const [changingLevel, setChangingLevel] = useState(false);
  const askLevel = stock.needsLevel || (stock.byClass && changingLevel);
  /** Dorfaufgaben tippen statt wählen (#2216). */
  const [typedTasks, setTypedTasks] = useState(false);
  // Sammelbuch (G5 #1970): Bauwerke, die stehen oder einmal gebaut wurden.
  const [bookOpen, setBookOpen] = useState(false);
  const builtBefore = useCollected(SAMMELBUCH_WORLD, SAMMELBUCH_BAUWERKE);
  const [taskFeedback, setTaskFeedback] = useState<string | null>(null);

  const syncTriggerRef = useRef<((ev: Brezel3dNetEvent) => void) | null>(null);
  const unlockedIds = useMemo(() => {
    const own = computeBrezelbachUnlocks(brezelbachBuildings);
    if (classVillage) for (const id of computeClassUnlocks(classVillageScore(classVillage.stamps, classVillage.residents))) own.add(id);
    return own;
  }, [brezelbachBuildings, classVillage]);
  const buildArea = brezelbachStage === undefined ? undefined : buildAreaForStage(brezelbachStage);

  // --- HUD (H4 #1807): Befehlskarte, Statusleisten, Ereignisband und Tastenleiste aus `@brett-und-blatt/hud` ---
  const device = useInputDevice();
  const feed = useEventFeed();
  const { push, pin } = feed;
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  // Infokarte (G4 #1969): Feld unter dem Zeiger; Minikarte mit großer Karte; Reaktionen im Radialmenü.
  const [hoverCell, setHoverCell] = useState<readonly [number, number] | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [radialOpen, setRadialOpen] = useState(false);
  const hasReactions = reactionChoices.length > 0 && Boolean(onReactionPick);
  const showNotice = useCallback((msg: string) => push(msg), [push]);

  useEffect(() => {
    if (!loadLearnItems) return;
    let cancelled = false;
    void loadLearnItems()
      .then((items) => {
        if (!cancelled && items.length > 0) setLearnItems(items);
      })
      .catch(() => {
        // Eingebaute Dorfaufgaben greifen automatisch
      });
    return () => {
      cancelled = true;
    };
  }, [loadLearnItems]);

  const youId = roomState?.you ?? 'lokal';
  const hostId = roomState?.room?.hostId ?? (code ? null : 'lokal');
  const isHost = !code || (Boolean(roomState?.you) && roomState?.you === roomState?.room?.hostId);
  // Öffentliche Welt: Niemand setzt sie zurück oder ändert das Baurecht (der Server weist beides ab).
  const leaderless = Boolean(code) && roomState?.room?.lobby?.isPublic === true;
  const canBuildHere = !code || hasBuildPermission(doc, youId, hostId);

  const commitDoc = useCallback(
    (nextDoc: VillageDocument, event?: Brezel3dNetEvent) => {
      docRef.current = nextDoc;
      setDoc(nextDoc);
      if (!code || isHost) {
        saveStoredVillage(nextDoc);
      }
      if (event && code) {
        syncTriggerRef.current?.(event);
      }
    },
    [code, isHost],
  );

  const handleCellInteract = useCallback(
    (gx: number, gz: number) => {
      const current = docRef.current;
      const actor = youId;
      const currentHost = hostId;

      if (tool === 'build') {
        const res = placeBuilding(current, {
          typeId: selectedTypeId,
          gx,
          gz,
          rot: buildRot,
          actorId: actor,
          hostId: currentHost,
          unlockedIds,
          area: buildArea,
        });
        if (!res.ok) {
          showNotice(res.reason);
          onSound?.('kein-paar');
          return;
        }
        onSound?.('stein-setzen');
        onGameEvent?.('built');
        markCollected(SAMMELBUCH_WORLD, SAMMELBUCH_BAUWERKE, [res.item.typeId]);
        commitDoc(res.doc, { type: 'place', item: res.item, by: actor, requiresBuildRight: true });
        showNotice(`${buildingSpecById(res.item.typeId)?.name ?? 'Bauwerk'} platziert`);
        return;
      }

      if (tool === 'rotate') {
        const target = findBuildingAtCell(current.items, gx, gz);
        if (!target) {
          showNotice('Kein Gebäude auf diesem Feld.');
          return;
        }
        const res = rotateBuilding(current, target.id, normalizeRot(target.rot + 1), actor, currentHost);
        if (!res.ok) {
          showNotice(res.reason);
          return;
        }
        onSound?.('stein-heraus');
        commitDoc(res.doc, { type: 'rotate', id: res.item.id, rot: res.item.rot, by: actor, requiresBuildRight: true });
        return;
      }

      if (tool === 'move') {
        if (!movingItemId) {
          const target = findBuildingAtCell(current.items, gx, gz);
          if (!target) {
            showNotice('Tippe zum Versetzen zuerst auf ein Gebäude.');
            return;
          }
          setMovingItemId(target.id);
          setBuildRot(target.rot);
          showNotice(`${buildingSpecById(target.typeId)?.name ?? 'Gebäude'} gewählt – Zielpunkt tippen`);
          return;
        }
        const res = moveBuilding(current, movingItemId, gx, gz, buildRot, actor, currentHost, buildArea);
        if (!res.ok) {
          showNotice(res.reason);
          return;
        }
        setMovingItemId(null);
        onSound?.('stein-setzen');
        commitDoc(res.doc, {
          type: 'move',
          id: res.item.id,
          gx: res.item.gx,
          gz: res.item.gz,
          rot: res.item.rot,
          by: actor,
          requiresBuildRight: true,
        });
        return;
      }

      if (tool === 'remove') {
        const target = findBuildingAtCell(current.items, gx, gz);
        if (!target) {
          showNotice('Kein Objekt zum Abreißen auf diesem Feld.');
          return;
        }
        const res = removeBuilding(current, target.id, actor, currentHost, unlockedIds);
        if (!res.ok) {
          showNotice(res.reason);
          return;
        }
        onSound?.('stein-fallen');
        commitDoc(res.doc, { type: 'remove', id: target.id, by: actor, requiresBuildRight: true });
        showNotice(`${buildingSpecById(target.typeId)?.name ?? 'Bauwerk'} entfernt`);
      }
    },
    [tool, selectedTypeId, buildRot, movingItemId, unlockedIds, buildArea, youId, hostId, commitDoc, showNotice, onSound, onGameEvent],
  );

  const handleRotateAction = useCallback(() => {
    setBuildRot((r) => normalizeRot(r + 1));
  }, []);

  const handleCancelMove = useCallback(() => {
    setMovingItemId(null);
    setTaskOpen(false);
    setTaskFeedback(null);
  }, []);

  const handleResetVillage = useCallback(async () => {
    if (leaderless) return;
    if (code && !isHost) {
      showNotice('Nur die Tischleitung kann das Dorf zurücksetzen.');
      return;
    }
    const confirmed = await askConfirm({
      title: 'Dorf zurücksetzen?',
      text: 'Dadurch wird die Insel wieder auf das kleine Mutschelbacher Startdorf gesetzt.',
      action: 'Zurücksetzen',
    });
    if (!confirmed) return;
    const fresh = createStarterVillage(docRef.current.mode);
    fresh.allowGuestsBuild = docRef.current.allowGuestsBuild;
    fresh.rev = docRef.current.rev + 1;
    setMovingItemId(null);
    commitDoc(fresh, { type: 'reset', mode: fresh.mode, by: youId });
    showNotice('Startdorf wiederhergestellt.');
  }, [code, isHost, leaderless, youId, commitDoc, showNotice]);

  const handleToggleGuestRights = useCallback(() => {
    if (!isHost || leaderless) return;
    const nextAllow = !docRef.current.allowGuestsBuild;
    const nextDoc: VillageDocument = {
      ...docRef.current,
      allowGuestsBuild: nextAllow,
      rev: docRef.current.rev + 1,
    };
    commitDoc(nextDoc, { type: 'setRights', allowGuestsBuild: nextAllow, by: youId });
    showNotice(nextAllow ? 'Gäste dürfen jetzt mitbauen.' : 'Nur Tischleitung darf jetzt bauen.');
  }, [isHost, leaderless, youId, commitDoc, showNotice]);

  const handleToggleMode = useCallback(() => {
    if (code && !isHost) return;
    const nextMode: BuildMode = docRef.current.mode === 'kreativ' ? 'baukasse' : 'kreativ';
    const nextDoc: VillageDocument = {
      ...docRef.current,
      mode: nextMode,
      rev: docRef.current.rev + 1,
    };
    commitDoc(nextDoc);
    showNotice(nextMode === 'kreativ' ? 'Kreativmodus aktiv (alles frei).' : 'Baukasse aktiv (Sterne nutzen).');
  }, [code, isHost, commitDoc, showNotice]);

  const currentTask = useMemo(
    () => (taskOpen ? buildTaskQuestion(stock.items, taskAttempt, typedTasks) : null),
    [taskOpen, stock.items, taskAttempt, typedTasks],
  );

  const handleAnswerTask = useCallback(
    (idx: number) => {
      if (!currentTask || askLevel || stock.loading) return;
      if (idx === currentTask.correctIndex) {
        onSound?.('paar');
        const nextDoc = grantVillageStars(docRef.current, 6);
        commitDoc(nextDoc);
        setTaskOpen(false);
        setTaskFeedback(null);
        showNotice('+6 Sterne für die Baukasse erhalten!');
      } else {
        onSound?.('kein-paar');
        setTaskFeedback('Nicht ganz – versuch die nächste Dorfaufgabe!');
        setTaskAttempt((a) => a + 1);
      }
    },
    [askLevel, currentTask, commitDoc, onSound, showNotice, stock.loading],
  );

  const handleTypedTask = useCallback(
    (text: string) => {
      if (!currentTask) return;
      const { options, correctIndex, strict, typing, aliases } = currentTask;
      handleAnswerTask(checkTypedChoice(text, { options: [...options], correct: correctIndex, strict, typing, aliases }) ? correctIndex : -1);
    },
    [currentTask, handleAnswerTask],
  );

  const hudMode = cameraMode === 'third' ? 'spazieren' : 'bauen';
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  const cycleCamera = useCallback(() => {
    setCameraMode((mode) => meta.cameras[(meta.cameras.indexOf(mode) + 1) % meta.cameras.length] ?? 'topdown');
  }, []);
  const chooseTool = useCallback((next: BuildTool) => {
    setTool(next);
    setMovingItemId(null);
  }, []);
  const chooseBuilding = useCallback((typeId: string) => {
    setSelectedTypeId(typeId);
    setTool('build');
    setMovingItemId(null);
  }, []);

  /** Befehl der Karte (Antippen, Klick, Ziffer): Bauwerk oder Werkzeug wählen, Ausrichtung drehen, Ansicht wechseln. */
  const handleCommand = useCallback(
    (action: string) => {
      const typeId = buildTypeOf(action);
      if (typeId) chooseBuilding(typeId);
      else if (action === TOOL_ACTIONS.rotate) chooseTool('rotate');
      else if (action === TOOL_ACTIONS.move) chooseTool('move');
      else if (action === TOOL_ACTIONS.remove) chooseTool('remove');
      else if (action === 'drehen') handleRotateAction();
      else if (action === 'kamera') cycleCamera();
    },
    [chooseBuilding, chooseTool, handleRotateAction, cycleCamera],
  );

  /** Gewählter Befehl der Karte (Bauwerk beim Bauen, sonst das Werkzeug). */
  const selectedAction = tool === 'build' ? buildAction(selectedTypeId) : TOOL_ACTIONS[tool];
  // Controller und Mausrad: Auswahl über alle Seiten weiterschieben (Bauwerke, dann Werkzeuge); die Seite folgt.
  const handleToolStep = useCallback(
    (delta: -1 | 1) => {
      const list = BREZEL3D_CARD.pages.flatMap((page) => page.commands.filter((c) => buildTypeOf(c) || Object.values(TOOL_ACTIONS).includes(c as ToolAction)).map((c) => ({ page: page.id, action: c })));
      const at = list.findIndex((x) => x.action === selectedAction);
      const next = list[(at + delta + list.length) % list.length]!;
      setCardPage(next.page);
      handleCommand(next.action);
    },
    [selectedAction, handleCommand],
  );

  const hudAction = useCallback(
    (id: string) => {
      if (id === 'drehen') handleRotateAction();
      else if (id === 'kamera') cycleCamera();
      else if (id === 'map') setMapOpen((open) => !open);
      else if (id === 'radial') {
        if (hasReactions) setRadialOpen((open) => !open);
      }
    },
    [handleRotateAction, cycleCamera, hasReactions],
  );
  const pageCommands = useMemo(() => BREZEL3D_CARD.pages.find((p) => p.id === cardPage)?.commands ?? [], [cardPage]);
  useHudKeys({
    spec: BREZEL3D_HUD,
    mode: hudMode,
    onSlot: (index) => {
      const action = pageCommands[index];
      if (action) handleCommand(action);
    },
    onAction: hudAction,
    enabled: !taskOpen,
  });
  // Controller: LB/RB wählen auf der Karte, B, A und das Steuerkreuz bleiben in der Welt; im Aufgabenfenster bedient die
  // Plattform das Fenster (A wählt, B schließt).
  useHudPad({ spec: BREZEL3D_HUD, mode: hudMode, onAction: hudAction, enabled: !taskOpen });

  const priceOf = (action: string): string => {
    const spec = buildingSpecById(buildTypeOf(action) ?? '');
    const cost = spec ? effectiveBuildCost(spec, doc.mode, unlockedIds) : 0;
    return cost === 0 ? 'frei' : cost === 1 ? '1 Stern' : `${cost} Sterne`;
  };
  const commands = useMemo<CardCommand[]>(
    () =>
      pageCommands.map((action): CardCommand => {
        const def = BREZEL3D_HUD.actions.find((a) => a.id === action)!;
        const typeId = buildTypeOf(action);
        if (typeId) {
          const spec = buildingSpecById(typeId)!;
          const cost = effectiveBuildCost(spec, doc.mode, unlockedIds);
          const price = doc.mode === 'kreativ' || cost === 0 ? 'frei' : cost === 1 ? '1 Stern' : `${cost} Sterne`;
          const note = [`${spec.gridSize[0]}×${spec.gridSize[1]} Felder`, price, unlockedIds.has(spec.id) ? 'aus Mutschelland' : null].filter(Boolean).join(', ');
          return { action, label: spec.name, icon: def.icon, note, pressed: selectedAction === action, data: { 'build-type': spec.id } };
        }
        const note = action === 'drehen' ? `jetzt ${buildRot * 90}°` : action === 'kamera' ? `jetzt ${CAMERA_LABELS[cameraMode]}` : undefined;
        return { action, label: def.label, icon: def.icon, ...(note ? { note } : {}), pressed: selectedAction === action, data: { 'b3d-command': action } };
      }),
    [pageCommands, doc.mode, unlockedIds, selectedAction, buildRot, cameraMode],
  );
  const selectedIndex = device === 'gamepad' ? pageCommands.indexOf(selectedAction) : -1;

  // VR: Der Baukasten ist eine Tafel mit denselben Seiten und Befehlen; die Ansicht wechselt man in der Brille nicht.
  const [vrBaukasten, setVrBaukasten] = useState(false);
  const vrTafel: Brezel3dXrHud['tafel'] = vrBaukasten
    ? {
        model: baukastenTafel({
          title: BREZEL3D_CARD.label,
          note: feed.lines.filter((l) => l.id !== 'raum').at(-1)?.text ?? null,
          pages: BREZEL3D_CARD.pages,
          page: cardPage,
          commands: commands
            .filter((c) => c.action !== 'kamera')
            .map((c) => ({ action: c.action, label: buildTypeOf(c.action) && doc.mode === 'baukasse' ? `${c.label}: ${priceOf(c.action)}` : c.label, pressed: Boolean(c.pressed) })),
        }),
        onPress: (id) => {
          if (id === 'close') setVrBaukasten(false);
          else if (id === 'tisch') setDioramaSpin((n) => (n + 1) % 4);
          else if (id.startsWith('seite:')) setCardPage(id.slice(6));
          else if (id.startsWith('befehl:')) {
            const action = id.slice(7);
            handleCommand(action);
            // Nach der Wahl ist der Weg zum Bauen frei; die Ausrichtung kann man mehrmals drehen.
            if (action !== 'drehen') setVrBaukasten(false);
          }
        },
      }
    : null;
  // Die Tafel der Brille zeigt nur die ersten drei Zeilen: Der Knopf zum Baukasten steht vorne.
  const vrFeed = [{ id: 'xr-baukasten', text: 'Trigger: auf das Feld unter der Hand', actions: [{ label: 'Baukasten', onPress: () => setVrBaukasten(true) }] }, ...feed.lines];

  // Gewählte Bauweise steht im Ereignisband (die Knöpfe der Karte tragen nur Symbole).
  useEffect(() => {
    const typeName = buildingSpecById(selectedTypeId)?.name ?? 'Bauwerk';
    const text =
      tool === 'build'
        ? `Bauen: ${typeName}, Ausrichtung ${buildRot * 90}°`
        : tool === 'move'
          ? movingItemId
            ? `Versetzen: Zielfeld wählen, Ausrichtung ${buildRot * 90}°`
            : 'Versetzen: Gebäude wählen'
          : tool === 'rotate'
            ? 'Drehen: Gebäude antippen'
            : 'Abreißen: Gebäude antippen';
    pin('auswahl', { text, tone: 'info' });
  }, [tool, selectedTypeId, buildRot, movingItemId, pin]);
  useEffect(() => {
    if (!code) {
      pin('raum', null);
      return;
    }
    const text =
      roomState?.status === 'open'
        ? `${hud.isHost ? 'Tischleitung' : canBuildHere ? 'Mitbauen' : 'Gast, nur ansehen'} · ${(hud.peerCount ?? 0) + 1} am Tisch · ${netModeLabel(hud.netMode)}`
        : roomState?.status === 'gone'
          ? 'Tisch nicht gefunden'
          : 'Verbinde …';
    pin('raum', { text, tone: roomState?.status === 'gone' ? 'warning' : 'info' });
  }, [code, roomState?.status, hud.isHost, hud.peerCount, hud.netMode, canBuildHere, pin]);
  useEffect(() => {
    // Budget-Warnungen sind Entwicklerwerte: nur mit `?technik=1` (G3 #1968); „Physik lädt“ sieht jeder.
    const tech = technikOn();
    pin('technik', hud.physicsReady && (!tech || hud.warnings.length === 0) ? null : { text: hud.physicsReady ? hud.warnings[0]! : 'Physik lädt …', tone: hud.physicsReady ? 'warning' : 'info' });
  }, [hud.physicsReady, hud.warnings, pin]);

  // Lieferlauf (G3 #1968): Stand aus der Bühne, Ergebniskarte am Ende; Hinweis „Aussicht“ im Ereignisband.
  const [lauf, setLauf] = useState<LieferlaufView | null>(null);
  const laufControlRef = useRef<{ start: () => void; cancel: () => void } | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const laufStatus = lauf?.status ?? 'idle';
  useEffect(() => {
    if (laufStatus === 'finished') setResultOpen(true);
    else setResultOpen(false);
  }, [laufStatus]);
  useEffect(() => {
    pin('lauf', lauf?.notice ? { text: lauf.notice } : null);
  }, [lauf?.notice, pin]);

  // Infokarte (G4 #1969): Bauwerk unter dem Zeiger bzw. Vorschau mit Größe, Kosten und Sperrgründen.
  const infoCard = useMemo(
    () =>
      taskOpen
        ? null
        : villageInfoCard({
            tool,
            hover: hoverCell,
            selectedTypeId,
            movingItemId,
            rot: buildRot,
            items: doc.items,
            mode: doc.mode,
            stars: doc.stars,
            unlockedIds,
            area: buildArea,
            canBuild: canBuildHere,
          }),
    [taskOpen, tool, hoverCell, selectedTypeId, movingItemId, buildRot, doc.items, doc.mode, doc.stars, unlockedIds, buildArea, canBuildHere],
  );
  // Minikarte (G4 #1969): Insel und Brezelwiese von oben; Bauwerke, Haltepunkte des Lieferlaufs, Mitspieler und ich.
  const mapPoints = useMemo<readonly MinimapPoint[]>(() => {
    const out: MinimapPoint[] = [];
    for (const item of doc.items) {
      const spec = buildingSpecById(item.typeId);
      if (!spec) continue;
      const [x, z] = gridToWorldCenter(item.gx, item.gz, spec, item.rot);
      out.push({ id: item.id, kind: 'item', x, z });
    }
    for (const stop of LIEFERLAUF_STOPS) out.push({ id: stop.id, kind: 'goal', x: stop.position[0], z: stop.position[2] });
    for (const o of hud.others ?? []) out.push({ id: `mit-${o.id}`, kind: 'player', x: o.x, z: o.z });
    if (hud.pos) out.push({ id: 'ich', kind: 'self', x: hud.pos[0], z: hud.pos[1] });
    return out;
  }, [doc.items, hud.others, hud.pos]);

  const statusBars = useMemo<StatusBar[]>(
    () => [
      { id: 'bauwerke', label: 'Bauwerke', value: doc.items.length, max: MAX_PLACED_ITEMS, tone: 'neutral' },
      // Volle Leiste: genug Sterne für das teuerste Bauwerk.
      ...(doc.mode === 'baukasse' ? [{ id: 'sterne', label: 'Sterne', value: doc.stars, max: Math.max(doc.stars, MAX_BUILD_COST), tone: 'good' as const }] : []),
    ],
    [doc.items.length, doc.mode, doc.stars],
  );
  const legend = useMemo(() => legendEntries(BREZEL3D_HUD, hudMode, device), [hudMode, device]);

  // Weltmenü (G1 #1966): Ansichten, Modus, Optionen und Raum aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode === 'third' });
  const { menuItem: namenItem } = useNamensschilder();
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  // In der Brille sieht man keine Fenster: beim Öffnen endet die Sitzung, vor dem Start schließt alles.
  const vrWindowOpen = menuOpen || taskOpen || bookOpen || mapOpen;
  useWorldVrWindowGuard(vrStore, vrWindowOpen);
  const enterVr = () => {
    setMenuOpen(false);
    setBookOpen(false);
    setMapOpen(false);
    setCameraMode('vrDiorama');
  };

  const grafikMenue = useGrafikMenue();
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    {
      id: 'view',
      items: [...grafikMenue, namenItem, 
        ...meta.cameras.map((mode) => ({ id: `cam-${mode}`, label: CAMERA_LABELS[mode], pressed: cameraMode === mode, onSelect: () => setCameraMode(mode), attrs: { 'data-camera': mode } })),
        ...(cameraMode === 'topdown'
          ? [
              { id: 'zoom-plus', label: 'Zoom +', stay: true, onSelect: () => setTopdownZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100)) },
              { id: 'zoom-minus', label: 'Zoom -', stay: true, onSelect: () => setTopdownZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100)) },
            ]
          : []),
        ...(cameraMode === 'vrDiorama' ? [{ id: 'diorama-spin', label: 'Tisch drehen', stay: true, onSelect: () => setDioramaSpin((n) => (n + 1) % 4) }] : []),
      ],
    },
    { id: 'vr', items: [{ id: 'vr-brille', label: 'VR-Brille', content: <WorldVrButton store={vrStore} className="b3d-btn" onEnter={enterVr} onError={(m) => push(m, 'warning')} /> }] },
    { id: 'figure', items: [{ id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on) => setQuality(on ? 'schoen' : 'einfach') }] },
    { id: 'kenney', items: [{ id: 'kenney-optik', label: 'Kenney-Optik', hint: 'Häuser, Markt, Bäume, Wiese und Strand als runde Modelle. Aus (Standard): bisherige Modelle und Klötzchen.', checked: kenneyOn, onToggle: setKenneyOn, attrs: { 'data-action': 'kenney-optik' } }] },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !code
        ? [
            ...(onCreateRoom ? [{ id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
            ...(onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
          ]
        : [
            { id: 'room-code', label: 'Tischcode', value: code },
            ...(isHost && !leaderless ? [{ id: 'guest-build', label: doc.allowGuestsBuild ? 'Gäste: bauen erlaubt' : 'Gäste: nur schauen', pressed: doc.allowGuestsBuild, onSelect: handleToggleGuestRights, attrs: { 'data-action': 'toggle-guest-build' } }] : []),
            ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true }] : []),
            ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom }] : []),
          ],
    },
    ...(leaderless ? [] : [{ id: 'restart', items: [{ id: 'reset-village', label: 'Zurücksetzen', hint: 'Das Dorf auf den Anfang stellen', danger: true, onSelect: () => void handleResetVillage(), attrs: { 'data-action': 'reset-village' } }] }]),
    {
      id: 'world',
      title: 'Bauen und Lieferlauf',
      items: [
        { id: 'aufgaben-tippen', label: 'Aufgaben tippen', hint: 'Antwort eingeben statt aus vier wählen', checked: typedTasks, onToggle: setTypedTasks, attrs: { 'data-option': 'tippen' } },
        { id: 'sammelbuch', label: 'Sammelbuch', hint: 'Welche Bauwerke du schon kennst', onSelect: () => setBookOpen(true), attrs: { 'data-action': 'sammelbuch' } },
        // Lieferlauf (G3 #1968): Start und Abbruch im Menü, Zeit in der Laufleiste, Ende als Ergebniskarte.
        laufStatus === 'idle'
          ? { id: 'lauf-start', label: 'Lieferlauf starten', hint: 'Zeit auf dem Erlebnisstreifen, nur deine eigene Bestzeit', onSelect: () => laufControlRef.current?.start(), attrs: { 'data-action': 'lauf-start' } }
          : { id: 'lauf-cancel', label: 'Lieferlauf abbrechen', onSelect: () => laufControlRef.current?.cancel(), attrs: { 'data-action': 'lauf-cancel' } },
        { id: 'toggle-mode', label: doc.mode === 'kreativ' ? 'Modus: Kreativ' : `Modus: Baukasse (${doc.stars})`, hint: 'Kreativ baut frei, die Baukasse kostet Sterne', pressed: doc.mode === 'baukasse', disabled: Boolean(code && !isHost), onSelect: handleToggleMode, attrs: { 'data-action': 'toggle-mode' } },
        ...(doc.mode === 'baukasse'
          ? [
              {
                id: 'earn-stars',
                label: '+ Sterne',
                hint: 'Eine Aufgabe lösen',
                onSelect: () => {
                  setTaskAttempt((n) => n + 1);
                  setTaskFeedback(null);
                  setChangingLevel(false);
                  setTaskOpen(true);
                },
                attrs: { 'data-action': 'earn-stars' },
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <div ref={shellRef} className="b3d-shell">
      <WorldVrReturn store={vrStore} blocked={vrWindowOpen} onEnter={enterVr} onError={(m) => push(m, 'warning')} />

      <div className="b3d-viewport">
        <Brezel3dStage
          kenneyOn={kenneyOn}
          doc={doc}
          docRef={docRef}
          playerFigure={playerFigure}
          cameraMode={cameraMode}
          quality={quality}
          forceTouch={forceTouch}
          topdownZoom={topdownZoom}
          dioramaSpin={dioramaSpin}
          paused={taskOpen}
          tool={tool}
          selectedTypeId={selectedTypeId}
          buildRot={buildRot}
          movingItemId={movingItemId}
          unlockedIds={unlockedIds}
          buildArea={buildArea}
          canBuildHere={canBuildHere}
          connection={connection}
          roomState={roomState}
          iceServerUrl={iceServerUrl}
          forceFallback={forceFallback}
          onCameraChange={setCameraMode}
          onHudUpdate={setHud}
          onCellInteract={handleCellInteract}
          onRotateAction={handleRotateAction}
          onCancelMove={handleCancelMove}
          onDocumentSynced={(nextDoc) => {
            docRef.current = nextDoc;
            setDoc(nextDoc);
            if (!code || isHost) saveStoredVillage(nextDoc);
          }}
          onHostRightsChange={(allow) => {
            showNotice(allow ? 'Tischleitung erlaubt das Mitbauen.' : 'Tischleitung baut jetzt allein.');
          }}
          onSyncTriggerRef={syncTriggerRef}
          reaction={reaction}
          {...(runHooks ? { runHooks } : {})}
          touchPlacement={placement}
          onLaufChange={setLauf}
          laufControlRef={laufControlRef}
          onToolStep={handleToolStep}
          onHoverCellChange={setHoverCell}
          vrStore={vrStore}
          xrHud={{
            spec: BREZEL3D_HUD,
            mode: hudMode,
            view: 'diorama',
            info: { bars: statusBars, feed: vrFeed },
            tafel: vrTafel,
            reactions: hasReactions
              ? {
                  tiles: reactionChoices.map((c) => ({ id: c.id, label: c.label, disabled: Boolean(c.locked) })),
                  onPick: (id) => {
                    onReactionPick?.(id);
                    setRadialOpen(false);
                  },
                }
              : null,
            open: null,
            onOpen: () => {},
            onAction: hudAction,
            onFeedback: (kind) => {
              if (kind === 'select') onSound?.('stein-setzen');
            },
          }}
        />

        <HudRoot
          spec={BREZEL3D_HUD}
          mode={hudMode}
          touch={touchShown}
          onPlaced={setPlacement}
          widgets={{
            goal: quest ? <QuestChip quest={quest} /> : null,
            menuButton: <WorldMenu title={meta.name} onBack={onBack} sections={menuSections} open={menuOpen} onOpenChange={setMenuOpen} eKey={false} />,
            people: <PeopleBand {...(people ?? { people: [] })} />,
            commandCard: (
              <CommandCard
                label={BREZEL3D_CARD.label}
                commands={commands}
                onCommand={handleCommand}
                pages={BREZEL3D_CARD.pages}
                page={cardPage}
                onPage={setCardPage}
                selected={selectedIndex >= 0 ? selectedIndex : null}
              />
            ),
            run:
              lauf && laufStatus !== 'idle' ? (
                <RunTrack
                  phase={laufStatus === 'finished' ? 'finished' : laufStatus === 'running' ? 'running' : 'ready'}
                  timeMs={laufStatus === 'arming' || laufStatus === 'ready' ? null : lauf.ms}
                  label="Mutschel-Lieferlauf"
                  progress={{ done: Math.max(0, lauf.reached), total: lauf.total, noun: 'Haltepunkte' }}
                  bestMs={lauf.bestMs}
                  note={laufStatus === 'arming' ? 'Zum Start …' : lauf.respawns > 0 ? `${lauf.respawns}× zurück` : lauf.goalBlocked ? 'Erst alle Haltepunkte' : null}
                />
              ) : null,
            result:
              lauf && laufStatus === 'finished' && resultOpen ? (
                <ResultCard
                  title="Geliefert!"
                  timeMs={lauf.ms}
                  bestMs={lauf.bestMs}
                  newBest={lauf.newBest}
                  againLabel="Nochmal"
                  onAgain={() => laufControlRef.current?.start()}
                  onBack={() => setResultOpen(false)}
                />
              ) : null,
            status: <StatusBars bars={statusBars} />,
            feed: <EventFeed lines={feed.lines} />,
            minimap: <Minimap points={mapPoints} bounds={MAP_BOUNDS} names={MAP_NAMES} onExpand={() => setMapOpen(true)} />,
            info: infoCard ? <InfoCard card={infoCard} /> : null,
            radialButton: hasReactions ? (
              <HudActionButton spec={BREZEL3D_HUD} mode={hudMode} action={BREZEL3D_HUD.actions.find((a) => a.id === 'radial')} pressed={radialOpen} onPress={() => setRadialOpen((open) => !open)} />
            ) : null,
            keyLegend: <KeyLegend entries={legend} />,
          }}
        >
          {radialOpen && hasReactions && (
            <RadialMenu
              title="Reaktionen"
              items={reactionChoices.map((c) => ({ id: c.id, label: c.label, disabled: c.locked, ...(c.note ? { note: c.note } : {}) }))}
              onPick={(id) => {
                setRadialOpen(false);
                onReactionPick?.(id);
              }}
              onClose={() => setRadialOpen(false)}
            />
          )}
          {mapOpen && (
            <MinimapWindow
              title="Karte: Mutschelland 3D"
              hint="Das Dreieck bist du; Rauten sind Bauwerke, Quadrate die Haltepunkte des Lieferlaufs."
              points={mapPoints}
              bounds={MAP_BOUNDS}
              names={MAP_NAMES}
              onClose={() => setMapOpen(false)}
            />
          )}
          {bookOpen && <CollectionBook book={brezelSammelbuch({ steht: new Set(doc.items.map((i) => i.typeId)), gemerkt: builtBefore })} onClose={() => setBookOpen(false)} />}
        </HudRoot>

        {taskOpen && currentTask && (
          <div className="b3d-overlay" role="dialog" aria-modal="true" aria-label="Dorfaufgabe für Baukasse-Sterne">
            <div className="bub-game-panel b3d-modal">
              <div className="b3d-modal-head">
                <h2 className="b3d-modal-title">Dorfaufgabe (+6 Sterne)</h2>
              </div>
              {askLevel ? (
                <ClassLevelChooser onPick={() => setChangingLevel(false)} />
              ) : stock.loading ? (
                <p className="b3d-modal-question" role="status">Rätsel werden geladen …</p>
              ) : (
                <>
                <div className="b3d-modal-question">
                  <QuestionBody
                    question={currentTask.question}
                    image={currentTask.image}
                    compact
                    enlarge={false}
                    typed={typedTasks && !currentTask.choose ? { questionKey: `${currentTask.id}:${taskAttempt}`, tool: currentTask.tool, form: currentTask.form, hint: currentTask.hint, onSubmit: handleTypedTask } : null}
                  />
                </div>
                <div className="b3d-task-grid" style={typedTasks && !currentTask.choose ? { display: 'none' } : undefined}>
                  {currentTask.options.map((opt, idx) => (
                    <button
                      key={`${currentTask.id}-${idx}`}
                      type="button"
                      className="bub-game-button b3d-task-opt"
                      aria-label={`Antwort ${idx + 1}: ${mathToPlain(opt)}`}
                      onClick={() => handleAnswerTask(idx)}
                    >
                      <span>
                        <strong>{idx + 1}.</strong> <MathText text={opt} />
                      </span>
                    </button>
                  ))}
                </div>
                {taskFeedback && <p className="b3d-task-hinweis">{taskFeedback}</p>}
                  <RiddleVoice question={currentTask.question} options={currentTask.options} auto={stock.byClass && stock.level === 0} />
                  {stock.byClass && stock.level !== null && (
                    <button type="button" className="bub-game-button" data-class-change onClick={() => setChangingLevel(true)}>
                      {classLevelName(stock.level)} · ändern
                    </button>
                  )}
                </>
              )}
              <div className="b3d-group" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="bub-game-button"
                  onClick={() => {
                    setTaskOpen(false);
                    setTaskFeedback(null);
                  }}
                >
                  Abbrechen
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
