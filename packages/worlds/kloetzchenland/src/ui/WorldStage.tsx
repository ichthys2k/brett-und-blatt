/*
 * Lazy-geladene 3D-Voxel-Bühne für „Klötzchenland“ (#1611, W8 #1620):
 * Verbindet 16×16×16-Chunks + Greedy Meshing (Web Worker), Voxel-AABB-Sweep-Physik + DDA-Raycast,
 * Ego-/3rd-Person-/VR-Diorama + optionalen VR-Ego-Komfort, `AvatarRig3D` mit Hand-Block,
 * 9er-Bauliste, lokale Persistenz und `WorldNet` mit Baurechten.
 */
import { createPushSender, detectPushHits, tickPushSender, type PushEvent, type PushNeighbor } from '@brett-und-blatt/physik3d/push';
import { nearestPlace, tablesEnabled, type DorfPlaceInfo, type DorfPortal } from '../dorfTische';
import { KARTEN_RASTER, himmelsrichtung, imAusschnitt, kartenAusschnitt, naechsterKartenOrt, type KartenOrt } from '../wegpunkt';
import { clearReturnSpot, onBackToSpawn, peekReturnSpot, requestBackToSpawn, saveReturnSpot } from '../dorfOrt';
import { bubbleBlocksPush, bubbleDistance, bubbleOpacity, getBubblePref, inBubble, subscribeBubblePref } from '../schutzblase';
import { KLOETZCHEN_VARIANT, lobbyBuildEnabled, nearestSiteIndex, startFromSearch, startHeightFromSearch, type KloetzchenDecor, type KloetzchenVariant } from '../variante';
import { DEKOR_SWITCH_KEY, dekorEnabled } from '../dekor';
import { GelaendeDekor, KLOTZ_STIL_SWITCH_KEY, klotzStilEnabled } from '../kenneyStil';
import { KenneyMerged, type KenneyOutline } from '@brett-und-blatt/kenney3d';
import { Himmel } from '@brett-und-blatt/welt3d/himmel';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { GrafikRegler, useGrafikDpr, useGrafik, useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { katalogEnabled, vorlagenWahl } from './vorlagenWahl';
import { VorlagenKatalog } from './VorlagenKatalog';
import {
  DEFAULT_FIGURE,
  FIGURE_COLORS,
  FIGURE_SKIN,
  figureFromSeed,
  parsePlayerFigure,
  type FigureSpec,
} from '@brett-und-blatt/engine';
import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { ChestView, ClassChatEntry, TradeView, ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import {
  CollectionBook,
  ContainerWindow,
  Crosshair,
  StatusBars,
  type StatusBar,
  EventFeed,
  GoalChip,
  Hotbar,
  HudActionButton,
  HudRoot,
  KeyLegend,
  Minimap,
  MinimapWindow,
  PeopleBand,
  QuestChip,
  WorldChip,
  WorldMenu,
  type PeopleBandProps,
  type WorldMenuItem,
  type WorldMenuSection,
  RadialMenu,
  RecipeBook,
  TouchCluster,
  keyHint,
  loadBestBook,
  markCollected,
  saveBestTime,
  useCollected,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useHudPrefs,
  useInputDevice,
  type FeedTone,
  type HudPlacement,
} from '@brett-und-blatt/hud';
import { bindingsFor, bringToSlot, reconcileSlots, slotContainer, type SlotLayout, type SlotPrefer, beutelToContainer, bulkIntents, daypartOfPhase, hintFor, legendEntries, resolveHotbar, wearMeter, type ActionDef, type Container, type HudIntent, type IntentRefusal, type MinimapPoint, type QuestChipData, type SlotRef, type WorldChipDaypart, type WorldChipWeather } from '@brett-und-blatt/hud/light';
import { askConfirm, KnsButton, type SoundName, padPointerActive } from '@brett-und-blatt/ui';
import {
  AvatarRig3D,
  type HeldToolSpec,
  BLOCK_AIR,
  BLOCK_ORE,
  BLOCK_WERKBANK,
  BLOCK_TABLE,
  ChunkMesh,
  vorlageInWelt,
  type Vorlage,
  BauVerlauf,
  bauZelleSetzen,
  placementMeta,
  shapeOf,
  umkehrZellen,
  type Auswahl,
  type BauAenderung,
  type BauLeser,
  type BauPunkt,
  type BauZelle,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  MeshHostTransport,
  voxelBoundsFor,
  type VoxelGeneratorVersion,
  WorldPushGuard,
  terrainForSeed,
  applyVoxelPush,
  decodePushPayload,
  encodePushPayload,
  isPushPayload,
  PLACEABLE_VOXEL_BLOCKS,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_RIDE,
  WORLD_POSE_FLAG_SIT,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_WAVE,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  VoxelMesherPool,
  VoxelWorldGrid,
  chunkKey,
  createVoxelCharacterState,
  enumerateChunkCoords,
  getVoxelBlockDef,
  raycastVoxel,
  isContainerBlock,
  isUsableBlock,
  isSignBlock,
  metaOpen,
  BLOCK_KISTE,
  stepVoxelMotionFrame,
  stepLiftOffset,
  useBlockAtlasTexture,
  setTexturPaket,
  useTexturPaket,
  wouldBlockOverlapPlayer,
  type AvatarPoseRefState,
  type ChunkCoord,
  type VoxelDeltaTuple,
  type ChunkMeshData,
  type ChunkNeighborSlices,
  type Vec3,
  type VoxelCharacterState,
  type WorldCameraMode,
  type WorldCameraTarget,
  type WorldContext,
  type WorldContextMetrics,
  type WorldNetChannelMode,
  type WorldRoomBridge,
  WorldVrButton,
  XrBubbles,
  WorldVrReturn,
  useWorldVrWindowGuard,
  readVrWorldRay,
  WorldVrWalkScene,
  createWorldVrStore,
  useVrLocomotionSettings,
  useWorldVrWalk,
  type WorldVrWalkApi,
  prefersReducedMotion,
  useWorldVrPresenting,
  type WorldVrStore,
  VoiceMarks,
} from '@brett-und-blatt/welt3d';
import {
  dungeonSiegBlock,
  dungeonZelle, DEFAULT_VR_LOCOMOTION, vrArmLook, vrLocomotionToggles, type VrLocomotionSettings, CHUNK_SIZE, FluidUpdateQueue, collectLightRegion, hideBoxesNear, type VoxelHideBox, lightCandidateChunks, ChunkSight, ownReactionClip, VOXEL_BLOCK_DEFS, VOXEL_BIOME_NAMES, biomeAt, hashVoxelSeed, terrainShift, WorldMessageBudget, type ItemViewer, type WorldItemsMessage, type WorldReaction, type WorldReactionChoice, GRAB_REACH, GrabLink, grabNoticeText, grabWhyText, type GrabEffect, type GrabEnv } from '@brett-und-blatt/welt3d/light';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import type { TafelModel } from '@brett-und-blatt/hud/light';
import {
  BoxGeometry,
  Color,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  DoubleSide,
  Vector3,
  type AmbientLight,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
  type ShaderMaterial,
  Raycaster,
  Vector2,
} from 'three';
import {
  ITEM_NAMES,
  RECIPES,
  collectDrops,
  ITEM_KEYS,
  craft,
  createKreislaufState,
  gameEventName,
  goalOf,
  itemOfBlock,
  missingOf,
  repairTools,
  swapBucket,
  wearToolSwing,
  autoTool,
  autoToolEnabled,
  stationsAround,
  toolLabel,
  wearStageOf,
  isToolKey,
  type ToolKey,
  kreislaufEnabled,
  countOf,
  dropsOf,
  ITEM_BLOCK,
  facingBlock,
  placeFromBeutel,
  useFromBeutel as takeFromBeutel,
  receiveIntoBeutel,
  stepMining,
  withBeutel,
  targetKey,
  type Beutel,
  type ItemKey,
  type KreislaufState,
} from '../kreislauf';
import { useSpecMitSymbolen } from './useSymbole';
import { pinText, readPin, writePin } from './anheften';
import { BEUTEL_ID, EIGENE_KISTE_ID, KISTE_ID, KISTENBLOCK_ID, KREIS_KISTE_ID, KLOETZCHEN_HUD, KLOETZCHEN_HUD_UEBERLEBEN, KLOETZCHEN_ITEMS, isSurvivalItem, mitSetzen } from '../hud';
import { SAMMELBUCH_TIERE, SAMMELBUCH_WORLD, gesehenTierarten, kloetzchenSammelbuch } from '../sammelbuch';
import { GEAR_KEYS, STATION_WERKBANK, TOOL_KEYS, TOOL_TIER_COLORS, WEAR_LABELS, gearName, isGearKey, needsRepair, toolName, type WearKey } from '../werkzeug';
import { OfenClient, OFEN_NAMES, OFEN_NOTICE_FULL, OFEN_REFUSALS, WERKBANK_NOTICE_FULL, debitOfen, ofenAnzeige, ofenArtOfBlock, ofenLocal, ofenOpId, ofenRecipeDef, ofenRecipesOf, type OfenMessage } from '../ofen';
import { OFEN_JOBS_MAX, OFEN_TIMES_MAX, WERKBANK_MAX_STUFE, WERKBANK_UPGRADES, emptyOfenStand, ofenCost, type OfenAction, type OfenArt, type OfenStand, type WerkbankStufe, type Werkbaenke } from '@brett-und-blatt/online';
import { OfenPanel } from './OfenPanel';
import { aimFromHand, anglesOfDirection, type AimAngles } from '../vrZielen';
import { chestTafel, craftTafel, ovenTafel, type VrRecipe, type VrStack } from '../vrTafeln';
import { createKisteNet, KISTE_STORAGE_KEY, type KisteNet } from '../kiste';
import { KISTE_NOTICE_FULL, applyKistenLocal, containerOfSlots, kistenKeyOf, type KisteSlots } from '../kisten';
import { applyEigeneKiste, containerOfEigene, loadEigeneKiste, saveEigeneKiste } from '../eigeneKiste';
import { bauplanName, bauplanReason, neueBauplaene } from '../bauplaene';
import { chestsAround, chestStock, craftWithChests, EIGENE_SOURCE, withStock, type ChestSource } from '../kistenBasteln';
import { KreisKisteClient, containerOfKreis, debitBeutel, kreisStepOf, localStorageGrantLog, type ChestMessage } from '../kreisKiste';
import { KreisKistePanel } from './KreisKistePanel';
import { TauschClient, containerOfTausch, localStorageTradeLog, tauschStepOf, type TradeMessage } from '../tausch';
import { TauschEdit, TauschLobby, TauschReview } from './TauschPanel';
import { createKistenNet, type KistenAccess } from '../kistenNet';
import { assignLeiste, clearLeiste, swapLeiste, isLeisteItem, LEISTE_ITEMS, loadKreislaufWithInventory, loadLeiste, loadPlaetze, savePlaetze, loadVitals, onBeutelChange, sameBeutel, saveKreislaufWithInventory, saveLeiste, saveVitals, storedBeutel } from '../inventar';
import { MiningFx } from './miningFx';
import { AbbauRing, abbauRuetteln, kameraStoss } from './abbauWirkung';
import { freiliegendesErz } from './erzFunkeln';
import { FingerHold, idlePlaceRepeat, stepPlaceRepeat } from './halten';
import { aimedLabel, useBeute, type ItemsBridge } from './beuteBridge';
import { WorldBeute } from './WorldBeute';
import { Teilchen, TEILCHEN_ABBAUEN, TEILCHEN_SETZEN } from './teilchen';
import { WorldWetter, type WetterAnzeige } from './WorldWetter';
import { JAHRESZEITEN_SWITCH_KEY, himmelMitJahreszeit, jahreszeitStimmung, jahreszeitenEnabled } from '../jahreszeiten';
import { WETTER_NAMEN, WETTER_SWITCH_KEY, WETTER_SYNC_INTERVAL_MS, WetterSync, wetterEnabled, wetterStimmung, type WetterArt } from '../wetter';
import {
  BAUWERKZEUGE_SWITCH_KEY,
  BAU_WERKZEUGE,
  BUILD_LEVEL_LABELS,
  BUILD_LEVEL_NOTICES,
  BauSitzung,
  bauSchutz,
  bauwerkzeugeEnabled,
  bloeckeText,
  buildLevelOf,
  hasKloetzchenToolPermission,
  nextBuildLevel,
  rightsOfLevel,
  type BauWerkzeug,
} from '../bauwerkzeuge';
import { BUCKET_NOTICE_FILLED, BUCKET_NOTICE_NO_WATER, BUCKET_NOTICE_POURED, aimPourCell, aimWaterSource, planBucketFill, planBucketPour } from '../eimer';
import { FORMEN_SWITCH_KEY, formenEnabled, isFormItem, planBreakExtras, planPlacement, planUse, operateLabel, type FormCell } from '../formen';
import { WorldAnimals } from './WorldAnimals';
import { WorldMobs, createMobLink, type MobLink } from './WorldMobs';
import { ModusLeiste } from './ModusLeiste';
import { HitBudget, MOB_HANDOVER_MS, MOB_LIMIT_DESKTOP, MOB_LIMIT_SMALL, MOB_SYNC_MS } from '../mobs';
import { emptyHand, handParts, itemInHand, type HandKey, type HeldState } from '../hand';
import { HAENDE_SWITCH, HaendeNetz } from '../haendeNetz';
import { NUR_IM_BEUTEL, switchEnabled } from '../beute';
import { WorldHaende } from './WorldHaende';
import { WorldMitspielerHaende } from './WorldMitspielerHaende';
import { NightHandReader, NightMouse, type NightBridge } from './nachtSteuerung';
import { NEST_DARK_NOTICE, nestIsDark } from '../nest';
import { BOSS_GRUSS, BOSS_HINWEIS, DUNGEON_SCHUTZ, SIEG_TEXT, dungeonGeschuetzt, dungeonOffen, dungeonOrt, dungeonOrtText, dungeonTruhe, rastMitte, schildHinweis, truheZu } from '../dungeon';
import { NightRun } from '../nacht';
import { MUT_HIGHFIVE } from '../mut';
import { bestShield, isFood, isHandGear } from '../ausruestung';
import { LightProbe } from '../dunkel';
import { MUT_MAX, SATT_MAX } from '../mut';
import { worldForRoom } from '../raumWelt';
import { SURVIVAL_DAY_MS, SURVIVAL_SWITCH_KEY, WORLD_MODE_NAMES, survivalEnabled, type WorldMode } from '../ueberleben';
import { modeOfDoc, withModeInDoc } from '../storage';
import { WorldUmgebung } from './WorldUmgebung';
import { UMGEBUNG_SWITCH_KEY, umgebungEnabled } from '../umgebungsklang';
import { ErzFolge, WELTKLAENGE_SWITCH_KEY, abbauKlangOf, setzKlangOf, tuerKlangOf, weltKlangFilter, weltklaengeEnabled } from '../weltklaenge';
import { WorldSchritte } from './WorldSchritte';
import { PlatzProps, type AngelnProps, type SitzKarte } from './PlatzProps';
import { ParcoursProps, type ParcoursKarte } from './ParcoursProps';
import {
  BESTZEIT_KEY,
  parcoursAnsicht,
  parcoursAnsichtKey,
  nahBeiParcours,
  parcoursEnabled,
  parcoursErgebnisText,
  parcoursSchritt,
  parcoursStart,
  parcoursSterne,
  parcoursText,
  parcoursTreffer,
  TREFFER_PAUSE_MS,
  type ParcoursAnsicht,
  type ParcoursEreignis,
  type ParcoursLauf,
} from '../parcours';
import {
  ANGEL_STELLE_TEXT,
  angelAktion,
  angelAnsicht,
  angelPhase,
  angelnEnabled,
  angelnStart,
  auswerfen as angelAuswerfen,
  einholen as angelEinholen,
  naechsteStelle,
  stelleAn,
  type AngelKarte,
  type AngelLauf,
  type AngelPhase,
  type Angelstelle,
} from '../angeln';
import { FEUER, FEUER_WAERME_RADIUS, SITZ_GLEITEN, naechsterSitz, nahBeiTafel, platzEnabled, sitzAn, sollAufstehen, tafelAnsicht, tafelAnzahl, type PortalId, type Sitz, type SitzHalt } from '../platz';
import { animalsEnabled, ANIMALS_SWITCH_KEY } from '../tiere';
import { WorldBewohner } from './WorldBewohner';
import { WorldOrte } from './WorldOrte';
import { STAND_ID, TRUHE_ID, orteEnabled, type TruhenZustand } from '../orte';
import { canRideKind, dismountPosition, rideMotionConfig, rideText, riderPosition, stillRiding, tryMount } from '../reiten';
import { createLifeShared, lifeTargetKey, parseLifeTarget, type LifeShared } from '../leben';
import {
  TAMING_SWITCH_KEY,
  animalKindName,
  applyTierAction,
  foodOf,
  nextNameIndex,
  TAME_FEEDINGS,
  tamedName,
  tamingEnabled,
  tierResultText,
  tiereField,
  type TierAction,
  type TierEvent,
} from '../zaehmen';
import { bewohnerById, bewohnerEventName, bewohnerLine, gibAuftrag, tausche, tauschText } from '../bewohner';
import { LIGHT_SWITCH_KEY, NIGHT_BRIGHTER_KEY, lightEnabled, minLightOf } from '../licht';
import { WATER_SWITCH_KEY, waterEnabled } from '../wasser';
import {
  DAY_LENGTH_MS,
  DAY_NIGHT_SWITCH_KEY,
  DAY_SYNC_INTERVAL_MS,
  DaySync,
  dayNightEnabled,
  dayPartName,
  skyAt,
} from '../tageszeit';
import { EMOTES, RemoteEmotes, emoteById, emoteDuration, emoteReady, emoteText, emotesAvailable } from '../emotes';
import { POINT_MAX, PointMarks, pointTarget } from '../zeigen';
import { HIGHFIVE_ACTION, GROUP_COLOR_LOOK, Zusammen, bandText, type Effect, type SocialCtx } from '../zusammen';
import { BUBBLE_MAX, PhraseBubbles, phraseReady } from '../phrasen';
import { readCalmMode, writeCalmMode } from '../phrasen';
import { isHiddenFor, toggleHidden, worldPeople } from '../personen';
import { KlassenChat } from './KlassenChat';
import { chatPlatz } from './chatPlatz';
import { EinladungsLeiste, SozialMenue, type SocialView, type ZusammenActions } from './SozialMenue';
import { isSocialType, phraseText, worldModeAllowed } from '@brett-und-blatt/online';
import { MitspielerNamen, useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import {
  STREAM_CHUNKS_PER_FRAME,
  STREAM_BUDGET_MS,
  STREAM_FOG,
  STREAM_RADIUS,
  STREAM_RADIUS_MAX,
  STREAM_RADIUS_VR,
  STREAMING_SWITCH_KEY,
  chunkOfPoint,
  createViewDistance,
  easeFog,
  fogForRadius,
  FAR_CENTERS_DESKTOP,
  FAR_CENTERS_SMALL,
  FAR_RADIUS,
  farCenters,
  streamKeeps,
  streamWanted,
  streamingEnabled,
} from '../streaming';
import { meta } from '../meta';
import {
  KLOETZCHEN_BAU_MAX,
  blockFormatOf,
  isOutdatedForDoc,
  KLOETZCHEN_NEWER_WORLD_NOTICE,
  KLOETZCHEN_WORLD_BOUNDS,
  applyKloetzchenEvent,
  isNewerKloetzchenEvent,
  changesFixedGround,
  hasKloetzchenBuildPermission,
  isValidKloetzchenEvent,
  isValidKloetzchenSnapshot,
  mergeKloetzchenSnapshot,
  resetEventOf,
  KLOETZCHEN_BLOCK_FORMAT,
  snapshotFromKloetzchenDoc,
  type KloetzchenNetDiagnostics,
  type KloetzchenNetEvent,
  type KloetzchenNetSnapshot,
  type KloetzchenRemoteDiagnostics,
} from '../net';
import { CHUNK_REQUEST_INTERVAL_MS, ChunkFetcher, parseServerChunkMessage, type ServerChunkMessage } from '../chunkNet';
import {
  KLOETZCHEN_FULL_NOTICE,
  KLOETZCHEN_NEARLY_FULL_NOTICE,
  KLOETZCHEN_STORAGE_FULL_NOTICE,
  appendDeltasToDoc,
  createStarterKloetzchenDoc,
  genOfDoc,
  kloetzchenNearlyFull,
  loadStoredKloetzchenDoc,
  saveStoredKloetzchenDoc,
  storedKloetzchenGen,
  rememberRoomOfWorld,
  isRoomOfWorld,
  withKisteInDoc,
  withOfenInDoc,
  ofenStandOfDoc,
  type KloetzchenDocument,
} from '../storage';
import {
  buildKloetzchenContext,
  computeTargetBlockForPlayer,
  lookDirectionFromYawPitch,
} from '../world';
import { CAVE_DEPTH, caveGloom, depthBelow, fundAt, fundKey, fundText, landschaftenEnabled, loadFunde, saveFunde, withFund } from '../landschaften';
import { useKarte, useWegpunkte, type KartenQuelle } from './useKarte';
import { WorldLichtsaeule, type Lichtsaeule } from './WorldLichtsaeule';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import './kloetzchenland.css';
import { AnsichtenFeld, AnsichtenTafel, Biber } from './Ansichten';
import { ansichtenAn, feldVor } from '../ansichten';
import { UEBUNGSWIESE_VARIANT } from '../variante';

/** Vor dem Startplatz der Übungswiese, Blick nach Norden. */
const ANSICHTEN_FELD = feldVor([8.5, 8, 8.5], [0, -1]);

function writeWindowWorldContext(ctx?: WorldContext): void {
  const win = window as unknown as { __worldContext?: WorldContext };
  if (ctx) win.__worldContext = ctx;
  else delete win.__worldContext;
}

function writeWindowWorldNet(diag?: KloetzchenNetDiagnostics): void {
  const win = window as unknown as { __worldNet?: KloetzchenNetDiagnostics };
  if (diag) win.__worldNet = diag;
  else delete win.__worldNet;
}

function resolveRemoteFigureSpec(rawFigure: string | undefined, name: string, id: string): FigureSpec {
  if (rawFigure) {
    try {
      const parsed = parsePlayerFigure(rawFigure);
      if (parsed) return parsed;
    } catch {
      // deterministischer Fallback
    }
  }
  return figureFromSeed(`${id}:${name}`);
}

function approachAngle(current: number, target: number, alpha: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, alpha);
}

/** Abstand zweier Bau-Stapel online: 64 Blöcke bei 120 Blöcken je Sekunde (Server `WORLD_BLOCKS_PER_SECOND`), mit Reserve. */
const STEMPEL_BAU_INTERVAL_MS = 550;

/** Ruft `onFrame` einmal je Bild auf (innerhalb der Canvas). */
function FrameHook({ onFrame }: { onFrame: () => void }): null {
  useFrame(() => onFrame());
  return null;
}

function neighborSlicesOf(grid: VoxelWorldGrid, coord: ChunkCoord): ChunkNeighborSlices {
  const [cx, cy, cz] = coord;
  return {
    px: grid.getChunk([cx + 1, cy, cz])?.blocks ?? null,
    nx: grid.getChunk([cx - 1, cy, cz])?.blocks ?? null,
    py: grid.getChunk([cx, cy + 1, cz])?.blocks ?? null,
    ny: grid.getChunk([cx, cy - 1, cz])?.blocks ?? null,
    pz: grid.getChunk([cx, cy, cz + 1])?.blocks ?? null,
    nz: grid.getChunk([cx, cy, cz - 1])?.blocks ?? null,
  };
}

/** Blöcke, die etwas halten können (Kiste, Ofen, Werkbank): vor dem Abbauen prüfen, „Benutzen“ öffnet sie. */
const canKeepContent = (block: number): boolean => block === BLOCK_KISTE || block === BLOCK_WERKBANK || ofenArtOfBlock(block) !== null;

/** Reichweite für „Benutzen“ (Blöcke ab Augenhöhe, #1843). */
const USE_REACH = 4;

/** Ist am ersten Controller gerade A (Süd-Taste) gedrückt? Nur für „A benutzt beim Blick auf eine Tür“ (#1843). */
function gamepadSouthDown(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return false;
  const pad = [...navigator.getGamepads()].find((p) => p && p.connected);
  const a = padPointerActive() ? undefined : pad?.buttons[0];
  return Boolean(a && (a.pressed || a.value > 0.5));
}

function findSafeFallbackPlaceCell(
  grid: VoxelWorldGrid,
  pos: Vec3,
  yaw: number,
  pitch: number,
): readonly [number, number, number] | null {
  const hit = computeTargetBlockForPlayer(pos, yaw, pitch, grid.blockQuery());
  if (hit) {
    const [px, py, pz] = hit.placePos;
    if (grid.isInsideWorld(px, py, pz) && !wouldBlockOverlapPlayer(px, py, pz, pos) && grid.getBlock(px, py, pz) === BLOCK_AIR) {
      return [px, py, pz];
    }
  }

  // Fallback vor der Blickrichtung (z. B. wenn der Blick geradeaus über flache Wiese geht)
  const dir = lookDirectionFromYawPitch(yaw, 0);
  for (const dist of [2.2, 1.8, 2.8]) {
    const bx = Math.floor(pos[0] + dir[0] * dist);
    const bz = Math.floor(pos[2] + dir[2] * dist);
    for (const dy of [0, 1, -1]) {
      const by = Math.max(1, Math.floor(pos[1]) + dy);
      if (grid.isInsideWorld(bx, by, bz) && !wouldBlockOverlapPlayer(bx, by, bz, pos) && grid.getBlock(bx, by, bz) === BLOCK_AIR) {
        return [bx, by, bz];
      }
    }
  }
  return null;
}

export interface KloetzchenRoomInfo {
  status: string;
  you: string | null;
  room: RoomMessage | null;
  /** Klassenchat (#1865): Verlauf vom Server, nur in geschlossenen Welt-Räumen. */
  classChat?: readonly ClassChatEntry[];
  /** Klassenstadt: dieses Gerät gehört einer Klassenleitung (vom Server geprüft); sie darf auch bei „Ruhe bitte“ schreiben. */
  classLead?: boolean;
  /** Letzte Ablehnung des Servers (verschwindet nach wenigen Sekunden). */
  error?: string | null;
}

export interface KloetzchenRoomConnection {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
  /** Weltgegenstände (#2039); fehlt bei Verbindungen ohne Item-System. */
  onWorldItems?(listener: (message: WorldItemsMessage) => void): () => void;
  /** Kreiskiste (#2040); fehlt bei Verbindungen ohne Item-System. */
  onWorldOfen?(listener: (message: OfenMessage) => void): () => void;
  onWorldChest?(listener: (message: ChestMessage) => void): () => void;
  /** Tauschfenster (#2041); fehlt bei Verbindungen ohne Item-System. */
  onWorldTrade?(listener: (message: TradeMessage) => void): () => void;
  leave?(): void;
}

export interface KloetzchenHudSnapshot {
  deltaCount: number;
  clip: string;
  grounded: boolean;
  inWater: boolean;
  aimingBlock: string | null;
  /** Benutzbarer Block in Reichweite (#1843), als Text fürs Ereignisband, z. B. „Tür: öffnen“. */
  useTarget: string | null;
  /** Tier vor der Figur oder Bewohner in Sprechweite (3.G, #1846), als Schlüssel aus `lifeTargetKey`. */
  lifeTarget?: string | null;
  fps: number;
  drawCalls: number;
  triangles: number;
  lights: number;
  isHost: boolean;
  netMode: WorldNetChannelMode;
  peerCount: number;
  warnings: string[];
  /** Standort des eigenen Spielers (für Dorf-Tische). */
  pos: readonly [number, number, number];
  /** Lage der anderen Spieler im Raum (Minikarte, G4-Nachtrag #1964); höchstens 4 Hz wie der übrige Schnappschuss. */
  others?: readonly { id: string; x: number; y: number; z: number }[];
}

export interface KloetzchenStageProps {
  doc: KloetzchenDocument;
  /** Dekorschicht (K4 #1851): Kenney-Modelle über der Voxel-Welt, Blöcke darunter unsichtbar; `null` = reine Voxel-Optik. */
  decor?: KloetzchenDecor | null;
  /** Kenney-Stil für das erzeugte Gelände (K6 #1851): Bäume und Zierdekor als Modelle, die Voxel bleiben darunter (Standard aus). */
  kenneyStil?: boolean;
  /** Gemeinsame Kiste im Raum (H4 #1807); die Bühne verbindet sie mit dem Welt-Transport. */
  kiste?: KisteNet | null;
  /** Kisten als Blöcke (3.C, #1843): Netz im Raum, Inhaltsabfrage und Öffnen des Fensters; die Bühne verbindet das Netz mit dem Transport. */
  kisten?: KistenAccess | null;
  docRef: RefObject<KloetzchenDocument>;
  playerFigure: FigureSpec;
  cameraMode: WorldCameraMode;
  vrEgoComfort: boolean;
  /** Gehen in VR (#1974): Gleiten oder Teleport, Drehen, Abdunklung; Standard aus `DEFAULT_VR_LOCOMOTION`. */
  vrLoco?: VrLocomotionSettings;
  dioramaSpin: number;
  quality: Figure3dQuality;
  forceTouch: boolean;
  /** Gewählter Platz der Schnellleiste (0-basiert) und Zahl der Plätze (LB/RB, Mausrad blättern). */
  selectedSlot: number;
  slotCount: number;
  /** Block, den „Setzen“ legt (aus dem gewählten Leistenplatz), und sein Fundstück im Beutel. */
  placeBlockId: number;
  placeItem: ItemKey | null;
  /** HUD-Modus: bestimmt die drei Daumenknöpfe (Laufen: Hecht, Bauen: Setzen). */
  buildMode?: boolean;
  /**
   * Bauwerkzeuge (3.E, #1845): Modus „Großbauen“. „Setzen“ baut dann nicht, sondern ruft `onToolSecondary` (Ecke setzen
   * bzw. Ziel der Kopie); `selection` zeigt den Rahmen als Drahtrahmen; `onBauDone` meldet jeden fertigen Vorgang.
   */
  toolMode?: boolean;
  onToolSecondary?: () => void;
  selection?: Auswahl | null;
  onBauDone?: (kind: BauVorgang, geaendert: BauAenderung[], fremd: number) => void;
  canBuildHere: boolean;
  /** Startpunkt `[x, z]` (Klötzchenland: Dorfplatz bei 8, 8; Dorf Brezelbach: südlich vom Brunnen). */
  spawn?: readonly [number, number];
  /** Startpunkt der Karte, wohin „Zurück an meinen Platz“ führt (D2 #1896); fehlt er, gilt `spawn`. */
  home?: readonly [number, number];
  /** Welt-id im Szenenkontext (Standard `kloetzchenland`). */
  worldId?: string;
  /** Lobby (Dorf Brezelbach): Bauen ist aus, die Meldung sagt es. */
  lobby?: boolean;
  /** Rätsel-Truhe und Brezelstand zeichnen (`orte.ts`): `null` = aus, sonst Zustand der Truhe. */
  orte?: TruhenZustand | null;
  /** Schutzblase an (#1837, öffentliches Dorf): Fremde in der Nähe durchsichtig, kein Stolpern, keine Emotes. */
  bubble?: boolean;
  kreislauf?: KreislaufBridge | null;
  connection?: KloetzchenRoomConnection | null;
  roomState?: KloetzchenRoomInfo | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onHudUpdate: (hud: KloetzchenHudSnapshot) => void;
  onDocumentChanged: (nextDoc: KloetzchenDocument, syncEvent?: KloetzchenNetEvent) => void;
  /** Die Bühne trägt hier ein, wie ein eigenes Ereignis an den Raum geht. */
  netSendRef: RefObject<((ev: KloetzchenNetEvent) => void) | null>;
  onHostRightsChange: (allow: boolean) => void;
  onSound?: (name: SoundName, opts?: { volume?: number; rate?: number }) => void;
  /** Meldet echte eigene Aktionen (nicht Fernänderungen, nicht jeden Frame). */
  /** „Drei Ansichten“: liest eine Zeile des Bibers vor. */
  onSagt?: ((sprecher: string, satz: string) => void) | undefined;
  onGameEvent?: (name: string) => void;
  onSelectSlot: (slot: number) => void;
  /** „Benutzen“ an der Werkbank; `false`, wenn es hier nichts zu basteln gibt. */
  onWorkbench: (key?: string) => boolean;
  onNotice: (text: string, tone?: FeedTone) => void;
  actionTriggerRef: RefObject<KloetzchenActions | null>;
  /** Bietet die Welt gerade eine Kontexthandlung an? Dann ist LT „Benutzen“ und setzt nicht (#1964, `WorldInputManagerOptions.padContext`). */
  padContextRef?: RefObject<boolean>;
  /** Portale (D3 #1897, nur mit `variant.portalSites`): Ziele in der Reihenfolge der Torbögen; fehlen sie, sind die Bögen nur Kulisse. */
  portals?: readonly DorfPortal[];
  /** Hindurchgehen: die Web-App navigiert zum Ziel (die Bühne merkt sich vorher den Ort). */
  onUsePortal?: (portalId: string) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Uhr der Tageszeit; die Ansicht zeigt daraus den Tagesabschnitt in der Kopfzeile. */
  daySync?: DaySync;
  /** Wetter der Bühne zum Mitlesen (Ortsanzeige, G2 #1967); ohne Angabe führt die Bühne ihr eigenes. */
  wetterAnzeigeRef?: RefObject<WetterAnzeige>;
  /** Aufstellung des HUD (H2 #1805): Zonen für Sticks und Daumengruppe, Linkshänder, Größe. */
  touchPlacement?: HudPlacement | null;
  /** Daumenknöpfe des aktuellen Modus (`touchActions` aus `KLOETZCHEN_HUD`). */
  touchActions?: readonly ActionDef[];
  /** Daumenknopf ohne Welt-Eingabe (z. B. Drehen) wurde gedrückt. */
  onTouchAction?: (id: string) => void;
  /** Ein HUD-Fenster ist offen: Laufen, Blick und Bauen ruhen (Abschnitt 3.3). */
  inputSuspended?: boolean;
  /** VR-Sitzung (H3 #1806): Renderer-Brücke für den Knopf „In VR betreten“ und das HUD in VR. */
  vrStore?: WorldVrStore;
  xrHud?: KloetzchenXrHud | null;
  /** Name des anvisierten Blocks für den Zielrahmen in VR. */
  aimLabel?: string | null;
  /** „Nacht heller“ aus den Welt-Einstellungen (#1842): hebt die Mindesthelligkeit an. */
  nightBrighter?: boolean;
  /** Wetter und kleine Teilchen (3.H, #1849), aus den Welt-Einstellungen bzw. `?wetter=1`. */
  wetterOn?: boolean;
  /** Jahreszeiten (3.H), aus den Welt-Einstellungen; Standard an, `?jahreszeiten=0` schaltet aus. */
  jahreszeitenOn?: boolean;
  /** Umgebungsklänge (3.H, #1851), aus den Welt-Einstellungen bzw. `?umgebung=1`. */
  umgebungOn?: boolean;
  /** Aktiver Wegpunkt als Lichtsäule. */
  lichtsaeule?: Lichtsaeule | null;
  /** Klötzchen-Wesen (#2230), nur wo der Raum sie erlaubt (`worldModeAllowed`). */
  mobsOn?: boolean;
  /** Überlebensmodus läuft (#2230, Etappe 2): Ablauf der Nacht und Rückruf bei neuem Mut oder Hunger; `null` = friedlich. */
  /** `morning`: der Modus begann gerade hier (nicht nur dazugekommen), der Tag fängt am Morgen an. */
  night?: { run: NightRun; onVitals: () => void; morning: boolean } | null;
  /** Schritte und Weltklänge (3.H, #1851), aus den Welt-Einstellungen bzw. `?weltklaenge=0`. */
  weltklaengeOn?: boolean;
  /** Für mich ausgeblendete Personen (#1869): Figur, Emotes und Blasen entfallen, nur lokal. */
  hiddenIds?: ReadonlySet<string>;
  /** Ruhemodus (#1868): fremde Blasen und Emotes entfallen. */
  calm?: boolean;
  /** Highfive und Gruppe (#1870/#1871): Zustand der Ansicht; ohne Angabe führt die Bühne ihren eigenen. */
  zusammen?: Zusammen;
  /** Der Zustand von Highfive oder Gruppe hat sich geändert (Oberfläche neu zeichnen). */
  onSocialChange?: () => void;
  /** Mitnehmen an der Hand (#2064): Zustand der Ansicht; ohne Angabe (kein privater Raum) gibt es kein Mitnehmen. */
  grab?: GrabLink;
  /** Die eigene Figur setzt sich oder steht auf (L5 #1872). */
  onSitChange?: (sitzt: boolean) => void;
  /** Der Angelzustand der eigenen Figur wechselt (#1944); `null` = nicht am Angeln. */
  onAngelChange?: (phase: AngelPhase | null, stelle: string | null) => void;
  /** Der Parcours-Lauf der eigenen Figur ändert seine Anzeige (#2047, höchstens einmal je Sekunde); `null` = ohne Parcours. */
  onParcoursChange?: (ansicht: ParcoursAnsicht | null) => void;
  /** Die eigene Figur steigt auf ein zahmes Tier (Art des Tiers) oder wieder ab (`null`), Reiten 3.G. */
  onRideChange?: (kind: string | null) => void;
}

/** Art eines Bau-Vorgangs der Warteschlange: neuer Schritt, Rückgängig, Wiederholen (3.E, #1845). */
export type BauVorgang = 'neu' | 'rueck' | 'wieder';

/** Was die Bauwerkzeuge von der Bühne brauchen (3.E, #1845). */
export interface KloetzchenBauAccess {
  /** Anvisierter Block (Zelle), Zelle davor, Blockart und Blickwinkel; `null` ohne Ziel in Reichweite. */
  aim: () => { block: BauPunkt; place: BauPunkt; blockId: number; yaw: number } | null;
  read: BauLeser;
  /** Ist der Kisteninhalt an diesem Ort nicht leer? */
  hasContent: (x: number, y: number, z: number) => boolean;
  /** Zellen nach und nach setzen (online in Stapeln zu 64 im erlaubten Tempo); `false`, solange noch ein Vorgang läuft. */
  run: (cells: readonly BauZelle[], kind: BauVorgang) => boolean;
  busy: () => boolean;
}

/** Handlungen der Bühne, die Knöpfe außerhalb der Leinwand auslösen. */
export interface KloetzchenActions {
  /** Bauwerkzeuge (3.E, #1845). */
  bau: KloetzchenBauAccess;
  /** Geländekarte: geladene Blöcke, Sichtweite und eigene Lage mit Blickrichtung. */
  mapSource: () => KartenQuelle;
  interact: (kind: 'break' | 'place') => void;
  /** Tür, Zauntor oder Falltür im Blick öffnen bzw. schließen (#1843). */
  use: () => void;
  /** Tiere und Bewohner (3.G, #1846): Wunsch an ein Tier bzw. Ansprechen, Tauschen, Abgeben bei einem Bewohner. */
  life?: (action: KloetzchenLifeAction) => void;
  snapTurn: (dir: 1 | -1) => void;
  rebuildFromDoc: (nextDoc: KloetzchenDocument) => void;
  /** Anderes Gelände übernehmen (tiefe Welt eines Raums) und die Änderungen neu beim Server holen. */
  adoptWorld: (nextDoc: KloetzchenDocument) => void;
  /** Festes Emote senden (nur im Raum, #1714). */
  emote: (id: string) => void;
  /** Festen Schnellsatz senden (nur im Raum, #1868). */
  phrase: (id: number) => void;
  /** Highfive und Gruppe (#1870/#1871): Einladungen, Zustimmung, Verlassen; Gründe erscheinen als Hinweis. */
  social: {
    highfive: (id: string) => void;
    highfiveNearest: () => void;
    acceptHighfive: (id: string) => void;
    inviteGroup: (id: string) => void;
    acceptGroup: (id: string) => void;
    leaveGroup: () => void;
    offerRoom: (code: string, key?: string) => void;
  };
  /** Mitnehmen an der Hand (#2064): nur in privaten Räumen; Gründe erscheinen als feste Hinweise. */
  grab: {
    invite: (id: string) => void;
    inviteNearest: () => void;
    accept: (id: string) => void;
    decline: (id: string) => void;
    release: () => void;
  };
  /** Sitzplätze (L5 #1872): nächster freier Sitz in Reichweite und Hinsetzen bzw. Aufstehen. */
  sitzen: {
    naechster: (x: number, z: number) => Sitz | null;
    umschalten: () => void;
    sitzt: () => boolean;
    /** Zahl der Personen im Umkreis der Tafel (eigene eingeschlossen, Ausgeblendete nicht). */
    tafelAnzahl: () => number;
  };
  /** Angeln (#1944): dieselbe Taste wie Hinsetzen, je nach Ort. */
  angeln: {
    /** Nächste freie Angelstelle in Reichweite (nicht bei Sitz oder Ritt). */
    naechste: (x: number, z: number) => Angelstelle | null;
    /** Tut das Passende (an die Stelle treten, auswerfen, einholen) und meldet, ob die Taste damit verbraucht ist. */
    behandeln: () => boolean;
    /** Leine weg und von der Stelle weggehen (ohne Bewegung). */
    beenden: () => void;
    aktiv: () => boolean;
  };
}

/** Handlung an einem Tier oder Bewohner (3.G, #1846). */
export type KloetzchenLifeAction =
  | { kind: 'tier'; id: string; action: TierAction | 'streicheln' | 'aufsteigen' | 'absteigen'; name?: number }
  | { kind: 'bewohner'; id: string; action: 'reden' | 'abgeben' }
  | { kind: 'bewohner'; id: string; action: 'tauschen'; trade: string };

/**
 * Anbindung des Spielkreislaufs (#1637) an die Bühne; nur vorhanden, wenn der Schalter
 * `?kreislauf=1` gesetzt ist. Der Zustand lebt in `stateRef`, `onChange` meldet der Oberfläche
 * Änderungen am Beutel, damit sie neu zeichnet und speichert.
 */
export interface KreislaufBridge {
  stateRef: { current: KreislaufState };
  tapRef: { current: boolean };
  fx: MiningFx;
  onChange: (next: KreislaufState) => void;
  /** Werkzeuge (#1841): automatische Wahl, zuletzt benutztes Werkzeug in der Hand (bis man einen Leistenplatz wählt). */
  autoTool: boolean;
  held: HeldState;
  onHeldTool: (tool: WearKey | null) => void;
  onToolNotice: (text: string) => void;
  /** Stationen (Werkbank) in Reichweite des Spielers; die Bühne setzt das, die Beutelansicht liest es. */
  getStations: () => string[];
  /** Stufen der Werkbänke nach Ort (#1802); die Ansicht setzt das, `getStations` liest es. */
  benches: () => Werkbaenke;
  /** Von diesen Kisten-Orten die, die in Reichweite stehen (Basteln aus Kisten). */
  getChestsAround: (keys: readonly string[]) => string[];
  /** Liegende Beute (Item-System A2 #2039, `beuteBridge.ts`); ohne sie wandert Abgebautes direkt in den Beutel. */
  items?: ItemsBridge | null;
}

interface RemoteMemberAvatar {
  id: string;
  name: string;
  spec: FigureSpec;
}

/** Nahe Spieler (Meter), die für Stöße und weiche Kollision zählen. */
const PUSH_NEIGHBOR_RADIUS = 8;

const NO_HIDDEN: ReadonlySet<string> = new Set();

/**
 * Ohne HUD-Aufstellung (erster Frame) dieselben drei Daumenknöpfe wie `touchActions` der Modi in `KLOETZCHEN_HUD`:
 * im Modus „Laufen“ Sprung, Hecht und Abbauen, im Modus „Bauen“ Sprung, Setzen und Abbauen. Das Hecht-Zeichen ist der
 * Aktionsknopf aus M3 (#1762).
 */
const TOUCH_ACTIONS_LAUFEN = [
  { id: 'jump' as const, label: 'Sprung' },
  { id: 'action' as const, label: 'Hecht' },
  { id: 'primary' as const, label: 'Abbauen' },
];
const TOUCH_ACTIONS_BAUEN = [
  { id: 'jump' as const, label: 'Sprung' },
  { id: 'secondary' as const, label: 'Setzen' },
  { id: 'primary' as const, label: 'Abbauen' },
];

/** Controller in Klötzchenland (H2 #1805): RT/LT bauen ab und setzen, L3 sprintet, das Steuerkreuz gehört dem HUD. */
const PAD_LAYOUT = { hud: true, dpad: 'hud' as const };

/** VR-HUD (H3 #1806): nur in einer laufenden XR-Sitzung nachgeladen (Leitplanke 10). */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));

/** Was die Ansicht dem VR-HUD gibt; Zielrahmen und Strahl-Fang ergänzt die Bühne. */
export type KloetzchenXrHud = Omit<XrHudProps, 'marker' | 'onCapture'>;

interface KloetzchenSceneControllerProps {
  docRef: RefObject<KloetzchenDocument>;
  gridRef: RefObject<VoxelWorldGrid>;
  manager: WorldInputManager;
  cameraMode: WorldCameraMode;
  vrEgoComfort: boolean;
  vrLoco: VrLocomotionSettings;
  vrWalk: WorldVrWalkApi;
  /** Ziel der Hand bzw. des Kopfes in VR; `null` am Bildschirm. */
  vrAimRef: RefObject<AimAngles | null>;
  /** Modellgruppe der Welt: Der Handstrahl wird in ihre Koordinaten gerechnet. */
  dioramaGroupRef: RefObject<Group | null>;
  dioramaSpin: number;
  hasLocalPet: boolean;
  selectedSlotRef: RefObject<number>;
  canBuildHereRef: RefObject<boolean>;
  /** Welt-id im `window.__worldContext` (Klötzchenland oder Dorf, #1836). */
  worldId: string;
  youIdRef: RefObject<string>;
  charStateRef: RefObject<VoxelCharacterState>;
  /** Eingehende Stöße anderer Spieler (vom Transport gefüllt, im nächsten Schritt angewendet). */
  incomingPushRef: RefObject<PushEvent[]>;
  /** Mitnehmen (#2064): Zielplatz neben dem Halter, solange ich an der Hand gehe; sonst `null`. */
  grabFollowRef: RefObject<{ x: number; z: number } | null>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  comfortVignetteRef: RefObject<number | null>;
  targetHighlightRef: RefObject<LineSegments | null>;
  /** Zielrahmen des VR-HUD (H3 #1806): folgt dem Ziel; in VR ersetzt er den Rahmen der Welt. */
  vrMarkerRef: RefObject<Group | null>;
  transportRef: RefObject<MeshHostTransport<KloetzchenNetEvent, KloetzchenNetSnapshot> | null>;
  kisteRef: RefObject<KisteNet | null>;
  kistenRef: RefObject<KistenAccess | null>;
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  remoteEmotes: RemoteEmotes;
  ownEmoteRef: RefObject<{ action: string; until: number } | null>;
  /** Schutzblase an (#1837): nur im öffentlichen Dorf mit eingeschaltetem Gerätewert. */
  bubbleRef: RefObject<boolean>;
  getRemoteFadeRef: (id: string) => RefObject<number>;
  /** Eigener Sitzplatz (L5 #1872): Ziel und Fortschritt; `null` = steht. */
  sitRef: RefObject<SitzHalt | null>;
  /** Eigener Angellauf (#1944) und Meldung, wenn sich der Zustand ändert (`null` = nicht am Angeln). */
  angelRef: RefObject<AngelLauf | null>;
  onAngelPhase: (phase: AngelPhase | null) => void;
  /** Parcours-Kurzstrecke (#2047): eigener Lauf, geteilte Karte (Boden) und Meldung von Start, Ziel und Abbruch; `null` = aus. */
  parcours: { lauf: RefObject<ParcoursLauf>; karte: RefObject<ParcoursKarte>; onEreignis: (ereignis: ParcoursEreignis, lauf: ParcoursLauf, jetzt: number) => void; onAnsicht: (jetzt: number) => void } | null;
  /** Die Person steht auf (Bewegung oder Sprung): die Bühne meldet es der Oberfläche. */
  onStand: () => void;
  /** Der Ritt endet von selbst (Tier freigelassen oder nicht mehr deins). */
  onRideEnd: (why: 'frei') => void;
  kreislauf: KreislaufBridge | null;
  /** Tiere und Bewohner (3.G): sichtbare Tiere fürs Ziel im Ereignisband. */
  life?: LifeShared | null;
  /** Bewohner im Dorf zeigen (nur Klötzchenland, nicht im Dorf Brezelbach). */
  withBewohner?: boolean;
  onStream?: (px: number, pz: number) => void;
  onSound?: (name: SoundName, opts?: { volume?: number; rate?: number }) => void;
  onInteract: (kind: 'break' | 'place', force?: boolean, target?: ReturnType<typeof raycastVoxel>) => void;
  /** Benutzen (#1843); `true`, wenn etwas benutzt wurde. */
  onUse: () => boolean;
  onHudUpdate: (hud: KloetzchenHudSnapshot) => void;
  onRequestRenderFrame: () => void;
  onYawBumpRef: RefObject<((deltaYaw: number) => void) | null>;
  /** Überlebensmodus (#2230): Schlagen, Schild, Bogen, Essen, Mut und Hunger; `null` = friedlich, dann bleibt alles wie zuvor. */
  night?: NightBridge | null;
  mobLink: MobLink;
  /** Ein HUD-Fenster ist offen: keine Schläge und keine Schubser. */
  stillRef: RefObject<boolean>;
}

function KloetzchenSceneController({
  docRef,
  gridRef,
  manager,
  cameraMode,
  vrEgoComfort,
  vrLoco,
  vrWalk,
  dioramaSpin,
  hasLocalPet,
  selectedSlotRef,
  canBuildHereRef,
  worldId,
  youIdRef,
  charStateRef,
  incomingPushRef,
  grabFollowRef,
  playerPoseRef,
  playerClipRef,
  reaction = null,
  cameraTargetRef,
  comfortVignetteRef,
  targetHighlightRef,
  vrMarkerRef,
  transportRef,
  kisteRef,
  kistenRef,
  getRemotePoseRef,
  remoteEmotes,
  ownEmoteRef,
  bubbleRef,
  getRemoteFadeRef,
  sitRef,
  onStand,
  angelRef,
  onAngelPhase,
  parcours,
  onRideEnd,
  kreislauf,
  life = null,
  withBewohner = false,
  onStream,
  onSound,
  onInteract,
  onUse,
  onHudUpdate,
  onRequestRenderFrame,
  onYawBumpRef,
  night = null,
  mobLink,
  stillRef,
  vrAimRef,
  dioramaGroupRef,
}: KloetzchenSceneControllerProps) {
  const nightMouse = useMemo(() => new NightMouse(), []);
  const nightHands = useMemo(() => new NightHandReader(), []);
  const fingerHold = useMemo(() => new FingerHold(), []);
  /** Ein Fingerdruck hat schon abgebaut: der Klick beim Loslassen zählt nicht noch einmal. */
  const fingerUsedRef = useRef(0);
  const fingerRay = useMemo(() => new Raycaster(), []);
  const fingerNdc = useMemo(() => new Vector2(), []);
  const ringPoint = useMemo(() => new Vector3(), []);
  const placeRepeatRef = useRef(idlePlaceRepeat());
  const abbauRing = useMemo(() => new AbbauRing(), []);
  useEffect(() => () => abbauRing.dispose(), [abbauRing]);
  /** Freiliegende Erzblöcke in der Nähe (Block und freie Seite), für das Funkeln. */
  const glintRef = useRef({ scan: 0, next: 0, spots: [] as { pos: Vec3; face: Vec3 }[] });
  /** Ziel des letzten Bildes ist benutzbar und nah genug (Controller A benutzt dann statt zu springen, #1843). */
  const usableAimRef = useRef(false);
  const { gl, scene, camera } = useThree();
  const reactionRef = useRef(reaction);
  reactionRef.current = reaction;
  const tickRef = useRef(0);
  const clockRef = useRef(0);
  const lastPoseSentRef = useRef(-Infinity);
  const lastHudSentRef = useRef(-Infinity);
  const othersRef = useRef<readonly { id: string; x: number; y: number; z: number }[]>([]);
  const lastClipSentRef = useRef('stehen');
  const lastFlagsSentRef = useRef(0);
  const actionUntilRef = useRef<{ action: string; until: number } | null>(null);
  const manualYawOffsetRef = useRef(0);
  const vignettePulseRef = useRef(0);
  const fpsAccRef = useRef({ frames: 0, sec: 0, fps: 60 });
  const stepAccRef = useRef(0);
  const stepLiftRef = useRef(0);
  const lastAngelPhaseRef = useRef<AngelPhase | null>(null);
  const parcoursLetzterTrefferRef = useRef(-Infinity);
  // `C` gehört im HUD dem Moduswechsel (Laufen/Bauen); der Hecht läuft hier nur über `X`, Touch und Gamepad.
  const modeKeyAtRef = useRef(-Infinity);
  // Sprung- und Hechtflanken warten auf den nächsten festen Schritt: in einem Bild ohne Schritt (kurzes Bild, hohe Bildrate)
  // gingen sie sonst verloren, und ein kurzes Antippen bliebe ohne Sprung.
  const pendingEdgesRef = useRef({ jump: false, action: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyC' && !e.repeat) modeKeyAtRef.current = performance.now();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const pushSenderRef = useRef(createPushSender());
  const neighborsRef = useRef<PushNeighbor[]>([]);
  const vrActive = vrEgoComfort && cameraMode === 'vrDiorama';
  useEffect(() => {
    manager.setConfig({ xrMoveMode: vrLoco.move, xrTurnMode: vrLoco.turn });
  }, [manager, vrLoco.move, vrLoco.turn]);

  useEffect(() => {
    const cleanup = manager.attach(gl.domElement, window);
    return () => {
      cleanup();
    };
  }, [gl.domElement, manager]);
  useEffect(() => nightMouse.attach(gl.domElement), [gl.domElement, nightMouse]);
  useEffect(() => fingerHold.attach(window, gl.domElement), [gl.domElement, fingerHold]);

  useEffect(() => {
    onYawBumpRef.current = (deltaYaw: number) => {
      manualYawOffsetRef.current += deltaYaw;
      vignettePulseRef.current = 0.85;
    };
    return () => {
      onYawBumpRef.current = null;
    };
  }, [onYawBumpRef]);

  useFrame((_, rawDt, xrFrame) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    clockRef.current += dt;
    tickRef.current += 1;

    const xrSession = gl.xr.isPresenting ? gl.xr.getSession?.() ?? null : null;
    const sample = manager.sample(dt, xrSession as never);
    // Ich-Ansicht in der Sitzung (#1974, gemeinsam für alle Welten #2063): der Kopf steht über der Figur, der Bezugsraum folgt ihr.

    if (vignettePulseRef.current > 0) {
      vignettePulseRef.current = Math.max(0, vignettePulseRef.current - dt * 2.4);
    }
    const grid = gridRef.current;
    // Bewegung folgt in VR dem Blick des Kopfes, sonst dem Körperwinkel der Eingabe. Teleport: Zielbogen von der Zeigehand,
    // beim Loslassen des Sticks springt die Figur dorthin.
    const walk = vrWalk.begin({
      active: vrActive,
      session: xrSession !== null,
      xrFrame: xrFrame as XRFrame | undefined,
      settings: vrLoco,
      dt,
      sample: { lookYaw: sample.input.lookYaw, lookDeltaX: sample.input.lookDelta[0], comfortVignette: sample.comfortVignette, teleportAiming: sample.teleportAiming },
      manualYaw: manualYawOffsetRef.current,
      feet: charStateRef.current.pos,
      canTeleport: !sitRef.current,
      solidAt: (x, y, z) => getVoxelBlockDef(grid.getBlock(x, y, z)).solid,
      reducedMotion: prefersReducedMotion(),
    });
    const inVrEgo = walk.inEgo;
    if (!inVrEgo) {
      comfortVignetteRef.current = vrEgoComfort
        ? Math.max(vignettePulseRef.current, sample.comfortVignette, Math.hypot(sample.input.move[0], sample.input.move[1]) > 0.2 ? 0.38 : 0)
        : 0;
    } else {
      comfortVignetteRef.current = walk.comfort;
    }
    const rigYaw = walk.rigYaw;
    const viewYaw = walk.viewYaw;
    const viewPitch = sample.lookPitch;
    // In der Brille zielt die rechte Hand (ohne Hand der Kopf); am Bildschirm bleibt `vrAimRef` leer.
    vrAimRef.current = null;
    if (xrSession) {
      const ray = readVrWorldRay(gl.xr, xrFrame as XRFrame | undefined);
      if (ray) {
        const origin = new Vector3(...ray.pos);
        const dir = new Vector3(...ray.dir);
        const group = dioramaGroupRef.current;
        if (group) {
          group.updateWorldMatrix(true, false);
          const inverse = group.matrixWorld.clone().invert();
          origin.applyMatrix4(inverse);
          dir.transformDirection(inverse);
        }
        vrAimRef.current = aimFromHand([origin.x, origin.y, origin.z], [dir.x, dir.y, dir.z], charStateRef.current.pos, gridRef.current.blockQuery());
      } else {
        const head = vrWalk.walk.headDirWorld();
        vrAimRef.current = head ? anglesOfDirection([head[0], head[1], head[2]]) : null;
      }
    }
    const aimYaw = vrAimRef.current?.yaw ?? viewYaw;
    const aimPitch = vrAimRef.current?.pitch ?? viewPitch;
    if (walk.teleportTo) {
      charStateRef.current = createVoxelCharacterState([walk.teleportTo[0], walk.teleportTo[1], walk.teleportTo[2]]);
    }
    // Stöße anderer Spieler: das Opfer rechnet selbst (Stolpern 0,6 s, kein Schaden).
    let charNow = charStateRef.current;
    const incoming = incomingPushRef.current;
    while (incoming && incoming.length > 0) {
      const push = incoming.shift()!;
      // Schutzblase (#1837): Stolpern wirkt nicht auf dich.
      if (bubbleBlocksPush(bubbleRef.current)) continue;
      charNow = applyVoxelPush(charNow, push).state;
    }
    // Mitnehmen (#2064): wer an der Hand geht, folgt dem Halter in festem Maß (kein Schleudern, höchstens Laufgeschwindigkeit).
    const hand = grabFollowRef.current;
    if (hand && !sitRef.current) {
      const dx = hand.x - charNow.pos[0];
      const dz = hand.z - charNow.pos[2];
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        const k = Math.min(1, (GRAB_FOLLOW_SPEED * dt) / dist);
        charNow = { ...charNow, pos: [charNow.pos[0] + dx * k, charNow.pos[1], charNow.pos[2] + dz * k] };
      }
    }
    // Parcours-Kurzstrecke (#2047): Start und Ziel erkennen, Hindernisse prüfen (nur hier, nichts geht übers Netz).
    if (parcours && parcours.karte.current.boden !== null && !parcours.karte.current.fehlt && !sitRef.current) {
      const jetzt = Date.now();
      const schritt = parcoursSchritt(parcours.lauf.current, charNow.pos[0], charNow.pos[2], jetzt);
      parcours.lauf.current = schritt.lauf;
      if (schritt.ereignis) parcours.onEreignis(schritt.ereignis, schritt.lauf, jetzt);
      const treffer = jetzt - parcoursLetzterTrefferRef.current >= TREFFER_PAUSE_MS ? parcoursTreffer(charNow.pos, jetzt, parcours.karte.current.boden) : null;
      if (treffer) {
        const gestossen = applyVoxelPush(charNow, treffer);
        if (gestossen.applied) {
          charNow = gestossen.state;
          parcoursLetzterTrefferRef.current = jetzt;
          onSound?.('parcours-stups');
        }
      }
      parcours.onAnsicht(jetzt);
    }
    const transportNow = transportRef.current;
    const selfId = transportNow?.localMemberId || youIdRef.current || undefined;
    // Fester 60-Hz-Schritt (Welten M7): Coyote, Sprungpuffer, Hecht, Wand, Kante, Leiter, Eis, Pilz, Band.
    const modeKeyJustPressed = performance.now() - modeKeyAtRef.current < 120;
    const pending = pendingEdgesRef.current;
    // Controller A beim Blick auf Tür, Tor oder Falltür benutzt statt zu springen (#1843); Leertaste springt weiter.
    const usedWithA = sample.input.jumpPressed && usableAimRef.current && gamepadSouthDown() && onUse();
    pending.jump ||= sample.input.jumpPressed && !usedWithA;
    pending.action ||= Boolean(sample.input.actionPressed) && !modeKeyJustPressed;
    let motionInput = { ...sample.input, jumpPressed: pending.jump, actionPressed: pending.action };
    // Sitzen (L5 #1872): Bewegung oder Sprung stehen auf; sonst gleitet die Figur zum Platz und bleibt dort.
    if (sitRef.current && sollAufstehen(sample.input.move, sample.input.jumpPressed)) {
      sitRef.current = null;
      onStand();
    }
    // Überlebensmodus (#2230, Etappe 4): Teig oder Schlamm an den Füßen macht kurz langsamer, Springen bleibt gleich.
    const pace = night?.run.pace ?? 1;
    if (pace < 1) {
      const k = pace / Math.max(1, Math.hypot(motionInput.move[0], motionInput.move[1]));
      motionInput = { ...motionInput, move: [motionInput.move[0] * k, motionInput.move[1] * k] };
    }
    const sitting = sitRef.current;
    let glideVel: [number, number, number] | null = null;
    if (sitting) {
      const dx = sitting.x - charNow.pos[0];
      const dz = sitting.z - charNow.pos[2];
      const dist = Math.hypot(dx, dz);
      const stepLen = SITZ_GLEITEN * dt;
      if (dist <= Math.max(0.02, stepLen)) {
        sitting.angekommen = true;
        charNow = { ...charNow, pos: [sitting.x, sitting.y, sitting.z], vel: [0, 0, 0] };
      } else {
        sitting.angekommen = false;
        glideVel = [(dx / dist) * SITZ_GLEITEN, 0, (dz / dist) * SITZ_GLEITEN];
        charNow = { ...charNow, pos: [charNow.pos[0] + (dx / dist) * stepLen, sitting.y, charNow.pos[2] + (dz / dist) * stepLen], vel: glideVel };
      }
      motionInput = { ...motionInput, move: [0, 0], jumpPressed: false, actionPressed: false };
    }
    // Reiten (3.G): nur auf dem eigenen zahmen Tier; wurde es freigelassen, steigt die Figur still ab.
    let riding = life?.riding ?? null;
    if (riding && life && !stillRiding(life.state(), riding, youIdRef.current)) {
      onRideEnd('frei');
      riding = null;
    }
    const rideConfig = riding ? rideMotionConfig(riding) : null;
    const frame = stepVoxelMotionFrame(
      charNow,
      stepAccRef.current,
      motionInput,
      viewYaw,
      dt,
      grid.blockQuery(),
      { ...(selfId ? { selfId, neighbors: neighborsRef.current } : {}), ...(rideConfig ? { config: rideConfig } : { paraglider: true }) },
    );
    stepAccRef.current = frame.accumulator;
    if (frame.steps > 0) pendingEdgesRef.current = { jump: false, action: false };
    let nextChar = frame.state;
    if (sitting) {
      nextChar = { ...nextChar, pos: [charNow.pos[0], charNow.pos[1], charNow.pos[2]], vel: glideVel ?? [0, 0, 0] };
    }
    if (frame.bounced) onSound?.('stein-setzen');
    if (transportNow && selfId && nextChar.motion) {
      pushSenderRef.current = tickPushSender(pushSenderRef.current, dt * 1000);
      const hits = detectPushHits(selfId, nextChar.motion, neighborsRef.current, pushSenderRef.current);
      pushSenderRef.current = hits.sender;
      // Schutzblase (#1837): Stolpern wirkt nicht von dir (die Gegenseite verwirft es ohnehin, wenn ihre Blase an ist).
      if (!bubbleBlocksPush(bubbleRef.current)) for (const push of hits.events) transportNow.sendEventTo(push.toId, encodePushPayload(push) as unknown as KloetzchenNetEvent);
    }
    charStateRef.current = nextChar;
    // Stufen weich: Figur, Kamera und Reittier holen die Höhe nach, die Physik steht schon oben.
    stepLiftRef.current = sitting || walk.teleportTo ? 0 : stepLiftOffset(stepLiftRef.current, charNow, nextChar, dt);
    const shownY = nextChar.pos[1] + stepLiftRef.current;
    onStream?.(nextChar.pos[0], nextChar.pos[2]);

    const pose = playerPoseRef.current;
    pose.pos = [nextChar.pos[0], shownY, nextChar.pos[2]];
    pose.vel = [nextChar.vel[0], nextChar.vel[1], nextChar.vel[2]];
    pose.grounded = nextChar.grounded || nextChar.inWater;
    pose.motion = nextChar.motion;
    pose.clip = ownReactionClip(reactionRef.current, Date.now(), {
      speedXZ: Math.hypot(pose.vel[0], pose.vel[2]),
      grounded: pose.grounded,
    });

    const speedXZ = Math.hypot(nextChar.vel[0], nextChar.vel[2]);
    if (sitting?.angekommen && !(cameraMode === 'first' || (cameraMode === 'vrDiorama' && vrEgoComfort))) {
      pose.yaw = sitting.yaw;
    } else if (cameraMode === 'first' || (cameraMode === 'vrDiorama' && vrEgoComfort)) {
      pose.yaw = viewYaw + Math.PI;
    } else if (speedXZ > 0.15) {
      pose.yaw = approachAngle(pose.yaw, Math.atan2(nextChar.vel[0], nextChar.vel[2]), dt * 12);
    }

    /** Abnutzung ist nur Anzeige: Stufe merken, bei einer neuen Stufe freundlich sagen, wo man pflegt (gespeichert wird bei der nächsten Änderung). */
    const noteWear = (used: WearKey) => {
      if (!kreislauf) return;
      const before = wearStageOf(kreislauf.stateRef.current.abnutzung[used] ?? 0);
      kreislauf.stateRef.current = wearToolSwing(kreislauf.stateRef.current, used);
      const after = wearStageOf(kreislauf.stateRef.current.abnutzung[used] ?? 0);
      if (after > before) kreislauf.onToolNotice(after === 3 ? `${toolLabel(used, kreislauf.stateRef.current.abnutzung)} – an der Werkbank wird sie wieder wie neu.` : toolLabel(used, kreislauf.stateRef.current.abnutzung));
      if (kreislauf.held.tool !== used) {
        kreislauf.held.tool = used;
        kreislauf.onHeldTool(used);
      }
    };
    // Überlebensmodus (#2230): Schläge, Schild, Bogen und Essen gehen dem Abbauen und Setzen vor.
    let nightTook = false;
    let handy = false;
    if (night && kreislauf) {
      const item = night.item();
      handy = isHandGear(item);
      const session = inVrEgo ? xrSession : null;
      const space = session ? gl.xr.getReferenceSpace() : null;
      const hands = session && space && xrFrame ? nightHands.read(session, xrFrame as unknown as XRFrame, space, dt) : null;
      const click = nightMouse.take();
      const aim = item?.startsWith('bogen-') ? hands?.aim : null;
      const mobs = mobLink.world?.list() ?? [];
      const before = night.run.vitals;
      const res = night.run.step({
        dt,
        feet: [nextChar.pos[0], nextChar.pos[1], nextChar.pos[2]],
        eye: aim?.from ?? [nextChar.pos[0], nextChar.pos[1] + 1.5, nextChar.pos[2]],
        look: aim?.look ?? lookDirectionFromYawPitch(aimYaw, aimPitch),
        // Essen erst beim Loslassen ohne Ziehen, damit Umsehen mit der Maus nichts verbraucht.
        pressed: isFood(item) ? sample.input.primaryPressed : click || (sample.input.primaryPressed && !nightMouse.echo),
        held: sample.edge.primaryHeld || nightMouse.held,
        shield: sample.edge.secondaryHeld || nightMouse.shield || hands?.shield === true,
        swing: hands?.swing ?? false,
        draw: hands?.draw ?? null,
        item,
        beutel: kreislauf.stateRef.current.beutel,
        mobs,
        solid: (x, y, z) => getVoxelBlockDef(grid.getBlock(x, y, z)).solid,
        nearFire: night.nearFire(nextChar.pos),
        resting: Boolean(sitting || riding || hand || stillRef.current),
        together: mobLink.others().length > 0,
        lamp: mobLink.night?.lamp,
      });
      if (res.consumed && nightMouse.held) nightMouse.swallow = true;
      nightTook = res.consumed || (nightMouse.swallow && nightMouse.echo);
      if (res.act) {
        kreislauf.held.swing = 0;
        actionUntilRef.current = { action: 'werfen', until: clockRef.current + 0.3 };
        if (res.act === 'schuss') onSound?.('angeln-wurf', { volume: 0.6 });
        else if (res.strikes.length > 0) onSound?.('stein-schlagen', { volume: 0.6 });
      }
      for (const strike of res.strikes) night.hit(strike);
      if (res.worn) noteWear(res.worn);
      let bag = kreislauf.stateRef.current;
      for (const used of res.used) bag = takeFromBeutel(bag, used as ItemKey) ?? bag;
      if (res.found.length > 0) onSound?.('stein-fallen', { volume: 0.6 });
      // Fund aufgelöster Wesen fällt an Ort und Stelle zu Boden; ohne liegende Beute oder zu weit weg geht er in den Beutel.
      const direct = res.found.filter((f) => !kreislauf.items?.find(f.drops, f.pos, nextChar.pos)).flatMap((f) => f.drops);
      if (direct.length > 0) {
        bag = collectDrops(bag, direct);
        kreislauf.onToolNotice(`Gefunden: ${direct.map((d) => `${d.count}× ${ITEM_NAMES[d.item]}`).join(', ')}`);
      }
      if (bag !== kreislauf.stateRef.current) kreislauf.onChange(bag);
      if (res.ate) {
        onSound?.('basteln-fertig', { volume: 0.5 });
        kreislauf.onToolNotice(`${ITEM_NAMES[res.ate as ItemKey]} gegessen.`);
      }
      if (res.blocked) onSound?.('stein-setzen');
      if (res.notice) kreislauf.onToolNotice(res.notice === 'satt' ? 'Du bist gerade satt.' : res.notice === 'ofen' ? 'Er glüht noch! Locke oder schubse ihn an die Wasserbecken, bis alle vier Klappen nass sind.' : res.notice === 'schatten' ? 'Im Schatten ist sie kaum zu fassen. Locke sie ins Licht oder stell Lichter auf.' : res.notice === 'glut' ? 'Den Glutling löscht nur Wasser: Eimer ausgießen oder in den Teich schubsen.' : 'Keine Pfeile im Beutel – aus Zweig und Pflaster werden neue.');
      if (res.bumped) {
        onSound?.('parcours-stups');
        // In der Brille bewegt ein Schubser die Kamera nie; dort zeigt nur kurz der Rand des Blickfelds, dass etwas war.
        const l = Math.hypot(res.bumped[0], res.bumped[1]);
        if (inVrEgo) vignettePulseRef.current = 0.6;
        else if (l > 1e-6) charStateRef.current = applyVoxelPush(charStateRef.current, { dir: [res.bumped[0] / l, res.bumped[1] / l], strength: 3 * res.bumpForce }).state;
      }
      if (res.down) night.onDown();
      const now = night.run.vitals;
      if (now.mut !== before.mut || now.satt !== before.satt) night.onVitals();
    }

    if (sample.input.primaryPressed && !kreislauf) {
      actionUntilRef.current = { action: 'werfen', until: clockRef.current + 0.45 };
      onInteract('break');
    } else if (sample.input.secondaryPressed && handy) {
      // Mit Ausrüstung oder Essen in der Hand: Türen und Kisten gehen weiter auf, gebaut wird nichts.
      onUse();
    } else if (sample.input.secondaryPressed && !placeRepeatRef.current.placed) {
      actionUntilRef.current = { action: 'zeigen', until: clockRef.current + 0.45 };
      onInteract('place');
    }
    {
      // Rechte Taste halten setzt weiter, nur mit gefangener Maus (sonst sieht Ziehen um) und nie an Türen oder Kisten.
      const repeat = placeRepeatRef.current;
      const holding = nightMouse.shield && document.pointerLockElement === gl.domElement && !handy && !usableAimRef.current && !manager.isSuspended();
      if (!nightMouse.shield && !sample.input.secondaryPressed) repeat.placed = false;
      if (stepPlaceRepeat(repeat, holding, dt)) {
        actionUntilRef.current = { action: 'zeigen', until: clockRef.current + 0.45 };
        onInteract('place');
      }
    }

    if (actionUntilRef.current && clockRef.current < actionUntilRef.current.until) {
      pose.action = actionUntilRef.current.action;
    } else {
      actionUntilRef.current = null;
      pose.action = null;
    }
    // Eigenes Emote (#1714): spielt die Aktion kurz, auch wenn nichts gebaut wird.
    const ownEmote = ownEmoteRef.current;
    if (ownEmote && Date.now() < ownEmote.until) pose.action ??= ownEmote.action;
    if (sitting?.angekommen && !sitting.angeln) pose.action = 'sitzen';
    // Angeln (#1944): Zustand ist eine Funktion der Zeit; die Oberfläche erfährt nur Wechsel.
    {
      const lauf = angelRef.current;
      const ph = lauf ? angelPhase(lauf, Date.now()) : null;
      if (ph !== lastAngelPhaseRef.current) {
        lastAngelPhaseRef.current = ph;
        onAngelPhase(ph);
      }
    }
    // Reiten: Figur sitzt auf dem Rücken, das Tier steht unter ihr und schaut mit ihr in dieselbe Richtung.
    if (riding && life) {
      pose.action = 'sitzen';
      life.herd.place(riding.animal, nextChar.pos[0], shownY, nextChar.pos[2], pose.yaw);
      pose.pos = riderPosition(riding.kind, [nextChar.pos[0], shownY, nextChar.pos[2]]);
    }

    const dioramaYaw = cameraMode === 'vrDiorama' && !vrEgoComfort ? dioramaSpin * (Math.PI / 2) + 0.45 : viewYaw;
    cameraTargetRef.current = {
      pos: pose.pos,
      vel: pose.vel,
      yaw: dioramaYaw,
      pitch: viewPitch,
    };

    const crossHit = raycastVoxel(
      [pose.pos[0], pose.pos[1] + 1.5, pose.pos[2]],
      lookDirectionFromYawPitch(aimYaw, aimPitch),
      6,
      grid.blockQuery(),
      false,
    );
    let fingerHit: ReturnType<typeof raycastVoxel> = null;
    const finger = kreislauf && !handy && !manager.isSuspended() ? fingerHold.at(performance.now()) : null;
    if (finger) {
      // Strahl von der Kamera durch den Finger; erreichbar ist, was höchstens 6 Blöcke von den Augen der Figur liegt.
      const box = gl.domElement.getBoundingClientRect();
      fingerNdc.set(((finger.x - box.left) / box.width) * 2 - 1, 1 - ((finger.y - box.top) / box.height) * 2);
      fingerRay.setFromCamera(fingerNdc, camera);
      const under = raycastVoxel(fingerRay.ray.origin.toArray(), fingerRay.ray.direction.toArray(), 40, grid.blockQuery(), false);
      if (under && Math.hypot(under.blockPos[0] + 0.5 - pose.pos[0], under.blockPos[1] + 0.5 - pose.pos[1] - 1.5, under.blockPos[2] + 0.5 - pose.pos[2]) <= 6) {
        fingerHit = under;
      }
    }
    const hit = finger ? fingerHit : crossHit;
    usableAimRef.current = Boolean(hit && hit.distance <= USE_REACH && canBuildHereRef.current && (isUsableBlock(hit.blockId) || isContainerBlock(hit.blockId) || isSignBlock(hit.blockId) || canKeepContent(hit.blockId)));

    const hl = targetHighlightRef.current;
    const marker = vrMarkerRef.current;
    const aimed = Boolean(hit && canBuildHereRef.current);
    if (hl) {
      if (hit && aimed) {
        hl.visible = !marker;
        hl.position.set(hit.blockPos[0] + 0.5, hit.blockPos[1] + 0.5, hit.blockPos[2] + 0.5);
      } else {
        hl.visible = false;
      }
    }
    if (marker) {
      marker.visible = aimed;
      if (hit && aimed) marker.position.set(hit.blockPos[0] + 0.5, hit.blockPos[1] + 0.5, hit.blockPos[2] + 0.5);
    }

    if (kreislauf) {
      // Kiste oder Ofen mit Inhalt und ausgebaute Werkbank lassen sich nicht abbauen (3.C, #1802): gar nicht erst schlagen.
      const fullNotice = hit && canKeepContent(hit.blockId) ? (kistenRef.current?.fullNotice(kistenKeyOf(hit.blockPos), hit.blockId) ?? null) : null;
      const fullKiste = fullNotice !== null;
      // Mauern eines Dungeons halten bis zum Sieg (#2230, Etappe 6).
      const fest = Boolean(hit && dungeonGeschuetzt(grid, hit.blockPos[0], hit.blockPos[1], hit.blockPos[2]));
      const mineTarget =
        hit && canBuildHereRef.current && !fullKiste && !fest ? { key: targetKey(hit.blockPos), blockId: hit.blockId } : null;
      // Wer gehalten hat, baut beim Loslassen nicht noch einmal ab.
      const echo = (nightMouse.used && nightMouse.echo) || performance.now() - fingerUsedRef.current < 150;
      const tap = kreislauf.tapRef.current || (sample.input.primaryPressed && !nightTook && !echo);
      if (fullNotice && tap && canBuildHereRef.current) kreislauf.onToolNotice(fullNotice);
      else if (fest && tap && canBuildHereRef.current) kreislauf.onToolNotice(DUNGEON_SCHUTZ);
      kreislauf.tapRef.current = false;
      const mouseHeld = nightMouse.held && !nightMouse.swallow && !manager.isSuspended();
      const held = (sample.edge.primaryHeld || mouseHeld || finger !== null) && !nightTook;
      const tool = kreislauf.autoTool && mineTarget ? autoTool(kreislauf.stateRef.current.beutel, mineTarget.blockId) : null;
      const result = stepMining(
        kreislauf.stateRef.current.mining,
        { target: mineTarget, tool, held, tap },
        dt,
      );
      kreislauf.stateRef.current = { ...kreislauf.stateRef.current, mining: result.mining };
      if (result.swung && mouseHeld) nightMouse.used = true;
      if (finger && (result.swung || result.mining.progress > 0)) fingerUsedRef.current = performance.now();
      if (result.swung && result.toolUsed) noteWear(result.toolUsed);
      // Ein Tippen ins Leere schwingt nur; abgebaut wird im Takt von `stepMining`.
      if (result.swung || tap) kreislauf.held.swing = 0;
      if (hit && mineTarget) {
        const color = getVoxelBlockDef(hit.blockId).handColor;
        if (result.swung) {
          actionUntilRef.current = { action: 'werfen', until: clockRef.current + 0.3 };
          // Von der getroffenen Seite; mit passendem Werkzeug spritzt mehr, der Bruch ist ein ganzer Schwall.
          const face: Vec3 = [hit.placePos[0] - hit.blockPos[0], hit.placePos[1] - hit.blockPos[1], hit.placePos[2] - hit.blockPos[2]];
          if (result.broken) kreislauf.fx.burst(hit.blockPos, color, 16);
          else kreislauf.fx.burst(hit.blockPos, color, result.toolUsed ? 7 : 4, face);
          kreislauf.fx.hit();
          abbauRuetteln(result.broken, inVrEgo ? xrSession : null);
          if (result.broken && !inVrEgo) kameraStoss(gl.domElement);
          // Den Bruch vertont `interactAtPlayer`, damit er nur einmal klingt.
          if (!result.broken) onSound?.(abbauKlangOf(getVoxelBlockDef(hit.blockId).key, 'schlag'));
        }
        kreislauf.fx.setCrack(result.broken ? null : hit.blockPos, result.crackStage);
        // Gebrochen wird genau der bearbeitete Block, auch wenn der Finger ihn gewählt hat.
        if (result.broken) onInteract('break', true, hit);
      } else {
        kreislauf.fx.setCrack(null, 0);
      }
      {
        // Ring am Finger bzw. am getroffenen Block (in jeder Kameraansicht), nicht in der Brille.
        let at: { x: number; y: number } | null = null;
        if (hit && mineTarget && !inVrEgo && result.mining.progress > 0) {
          if (finger) {
            const box = gl.domElement.getBoundingClientRect();
            at = { x: finger.x - box.left, y: finger.y - box.top };
          } else {
            ringPoint.set((hit.blockPos[0] + hit.placePos[0]) / 2 + 0.5, (hit.blockPos[1] + hit.placePos[1]) / 2 + 0.5, (hit.blockPos[2] + hit.placePos[2]) / 2 + 0.5).project(camera);
            if (ringPoint.z < 1) at = { x: ((ringPoint.x + 1) / 2) * gl.domElement.clientWidth, y: ((1 - ringPoint.y) / 2) * gl.domElement.clientHeight };
          }
        }
        abbauRing.show(gl.domElement, at, result.mining.progress, finger !== null);
      }
      {
        const g = glintRef.current;
        g.scan -= dt;
        g.next -= dt;
        if (g.scan <= 0) {
          g.scan = 3;
          g.spots = freiliegendesErz(grid, nextChar.pos);
        }
        if (g.next <= 0 && g.spots.length > 0) {
          g.next = 0.25 + Math.random() * 0.5;
          const spot = g.spots[Math.floor(Math.random() * g.spots.length)]!;
          if (grid.getBlock(spot.pos[0], spot.pos[1], spot.pos[2]) === BLOCK_ORE) kreislauf.fx.glint(spot.pos, spot.face);
        }
      }
      kreislauf.fx.update(dt);
    }

    const transport = transportRef.current;
    if (transport) {
      const clipNow = playerClipRef.current || 'stehen';
      let flags = pose.grounded ? WORLD_POSE_FLAG_GROUNDED : 0;
      if (sample.input.sprintHeld) flags |= WORLD_POSE_FLAG_SPRINT;
      if (pose.action === 'zeigen') flags |= WORLD_POSE_FLAG_WAVE;
      if (pose.action === 'sitzen') flags |= WORLD_POSE_FLAG_SIT;
      if (hasLocalPet) flags |= WORLD_POSE_FLAG_PET;
      if (riding) flags |= WORLD_POSE_FLAG_RIDE;

      const moving = Math.hypot(pose.vel[0], pose.vel[1], pose.vel[2]) > 0.05;
      const changed = clipNow !== lastClipSentRef.current || flags !== lastFlagsSentRef.current;
      const heartbeat = clockRef.current - lastPoseSentRef.current >= 0.25;
      if (moving || changed || heartbeat) {
        lastPoseSentRef.current = clockRef.current;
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
      const remoteDiag: Record<string, KloetzchenRemoteDiagnostics> = {};
      const neighbors: PushNeighbor[] = [];
      othersRef.current = [...sampled].map(([id, remote]) => ({ id, x: remote.pos[0], y: remote.pos[1], z: remote.pos[2] }));
      for (const [id, remote] of sampled) {
        if (!bubbleBlocksPush(bubbleRef.current) && Math.hypot(remote.pos[0] - pose.pos[0], remote.pos[2] - pose.pos[2]) <= PUSH_NEIGHBOR_RADIUS) {
          neighbors.push({ id, pos: [remote.pos[0], remote.pos[1], remote.pos[2]], vel: [remote.vel[0], remote.vel[1], remote.vel[2]] });
        }
        const ref = getRemotePoseRef(id);
        const bubbleOn = bubbleRef.current;
        const dist = bubbleDistance(remote.pos, pose.pos);
        getRemoteFadeRef(id).current = bubbleOpacity(dist, bubbleOn);
        ref.current = {
          pos: remote.pos,
          vel: remote.vel,
          yaw: remote.yaw,
          grounded: remote.grounded,
          action: (inBubble(dist, bubbleOn) ? null : remoteEmotes.actionFor(id, Date.now())) ?? remote.action,
          clip: remote.clip,
        };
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

      const docNow = docRef.current;
      writeWindowWorldNet({
        localMemberId: transport.localMemberId || youIdRef.current,
        hostMemberId: transport.hostMemberId,
        isHost: transport.isHost,
        peers: [...transport.peers],
        mode: transport.getPrimaryMode(),
        fallbackForced: transport.isFallbackForced,
        relayOnly: transport.isRelayOnly,
        allowGuestsBuild: docNow.allowGuestsBuild,
        deltaCount: docNow.deltas.length,
        rev: docNow.rev,
        remotePlayers: remoteDiag,
        ...(kisteRef.current ? { kiste: kisteRef.current.diagnostics() } : {}),
        ...(kistenRef.current?.net ? { kisten: kistenRef.current.net.activeCount() } : {}),
      });
    }

    fpsAccRef.current.frames += 1;
    fpsAccRef.current.sec += rawDt;
    if (fpsAccRef.current.sec >= 0.4) {
      fpsAccRef.current.fps = Math.round(fpsAccRef.current.frames / fpsAccRef.current.sec);
      fpsAccRef.current.frames = 0;
      fpsAccRef.current.sec = 0;
    }

    let lightsCount = 0;
    scene.traverse((obj) => {
      if ((obj as { isLight?: boolean }).isLight) lightsCount += 1;
    });

    const metrics: WorldContextMetrics = {
      fps: fpsAccRef.current.fps,
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lights: lightsCount,
    };

    const effectiveCam: WorldCameraMode =
      cameraMode === 'vrDiorama' && vrEgoComfort ? 'first' : cameraMode;

    writeWindowWorldContext(
      buildKloetzchenContext(
        {
          tick: tickRef.current,
          camera: effectiveCam,
          doc: docRef.current,
        },
        {
          pos: pose.pos,
          vel: pose.vel,
          clip: playerClipRef.current || (nextChar.inWater ? 'laufen' : 'stehen'),
          grounded: pose.grounded,
        },
        metrics,
        worldId,
      ),
    );

    // Anzeigen aus der Simulation höchstens 4 Hz (Leitplanke 8 der HUD-Spezifikation).
    if (clockRef.current - lastHudSentRef.current >= 0.25) {
      lastHudSentRef.current = clockRef.current;
      const hitBlock = hit ? PLACEABLE_VOXEL_BLOCKS.find((b) => b.id === hit.blockId)?.name ?? null : null;
      const useTarget = hit && usableAimRef.current ? operateLabel(grid, hit.blockPos[0], hit.blockPos[1], hit.blockPos[2]) : aimedLabel(kreislauf?.items?.aimed);
      const warnings: string[] = [];
      if (metrics.drawCalls > 100) warnings.push(`Draw Calls hoch (${metrics.drawCalls})`);
      if (metrics.triangles > 150_000) warnings.push(`Dreiecke hoch (${metrics.triangles})`);
      onHudUpdate({
        deltaCount: docRef.current.deltas.length,
        clip: playerClipRef.current || 'stehen',
        grounded: pose.grounded,
        inWater: nextChar.inWater,
        aimingBlock: hitBlock,
        useTarget,
        lifeTarget: life ? lifeTargetKey(life, nextChar.pos, cameraTargetRef.current.yaw, withBewohner) : null,
        fps: metrics.fps,
        drawCalls: metrics.drawCalls,
        triangles: metrics.triangles,
        lights: metrics.lights,
        isHost: transport?.isHost ?? true,
        netMode: transport?.getPrimaryMode() ?? 'offline',
        peerCount: transport?.peers.length ?? 0,
        warnings,
        pos: [nextChar.pos[0], nextChar.pos[1], nextChar.pos[2]],
        others: othersRef.current,
      });
    }

    // Ich-Ansicht in VR (#1974): Kopf über die Füße der Figur, Welt um den Kopf gedreht; wirkt ab dem nächsten Bild.
    vrWalk.end({ active: vrActive, session: xrSession !== null, feet: [nextChar.pos[0], shownY, nextChar.pos[2]], rigYaw, xrFrame: xrFrame as XRFrame | undefined });

    onRequestRenderFrame();
    void selectedSlotRef.current;
  });

  return null;
}

const NO_HIDE_BOXES: readonly VoxelHideBox[] = [];

/** Tuschekontur um die Dorfmodelle wie in Mutschelbach; flache Bodenteile bleiben ohne Linie. */
const DEKOR_KONTUR: KenneyOutline = { color: '#2b2233', width: 2.2, maxDistance: 60, matches: (p) => !/road|path|floor|ground|planks|grass|flower/.test(p.model) };

function VoxelSceneContent({
  chunkMeshes,
  decor = null,
  dioramaGroupRef,
  targetHighlightRef,
  cameraMode,
  vrEgoComfort,
  cameraTargetRef,
  comfortVignetteRef,
  playerFigure,
  playerPoseRef,
  playerClipRef,
  quality,
  heldBlockColor,
  heldTool,
  miningFx,
  blockMaterialRef,
  streaming,
  lichtsaeule,
  remoteMembers,
  getRemotePoseRef,
  getRemoteFadeRef,
  dayNight,
  daySync,
  wetter = null,
  jahreszeiten = true,
  teilchen = null,
  animals,
  life = null,
  bewohner = false,
  mobs = null,
  orte = null,
  gridRef,
  minLight,
  bubbleLayer,
  bandLayer,
  pointMarks,
  selection = null,
  platz,
  onViewRadius,
  haendeNetz,
  getHandBoneRef,
}: {
  /** Werkzeuge in den Händen der anderen; `null` = ausgeschaltet. */
  haendeNetz: HaendeNetz | null;
  getHandBoneRef: (id: string) => RefObject<Object3D | null>;
  /** Meldet einen neuen Sichtradius (Chunks), wenn die dynamische Sichtweite ihn ändert. */
  onViewRadius?: (radius: number) => void;
  /** Rahmen der Bauwerkzeuge (3.E, #1845), als Drahtrahmen in einem Zeichenaufruf. */
  selection?: Auswahl | null;
  minLight: number;
  /** Bänke, Feuer und Tafel (L5 #1872); `null` = ausgeschaltet. */
  platz: { karteRef: RefObject<SitzKarte>; onKarte: () => void; angeln: AngelnProps | null; parcoursKarteRef: RefObject<ParcoursKarte> | null } | null;
  bubbleLayer: PhraseBubbleLayerProps;
  bandLayer: GroupBandLayerProps;
  pointMarks: PointMarks;
  dayNight: boolean;
  daySync: DaySync;
  /** Wetter und Teilchen (3.H, #1849): nur mit Schalter. */
  wetter?: { sync: WetterSync; anzeigeRef: RefObject<WetterAnzeige>; jahreszeiten: boolean } | null;
  /** Jahreszeiten (3.H): Tönung von Gras, Laub und Himmel nach dem Datum; Standard an. */
  jahreszeiten?: boolean;
  teilchen?: Teilchen | null;
  animals: boolean;
  /** Zähmen und Schlafen (3.G, #1846). */
  life?: LifeShared | null;
  /** Bewohner im Dorf zeichnen (3.G). */
  bewohner?: boolean;
  /** Klötzchen-Wesen (#2230); `null` = ausgeschaltet. */
  mobs?: { link: MobLink; limit: number; home: readonly [number, number] } | null;
  /** Rätsel-Truhe und Brezelstand zeichnen (`orte.ts`); `null` = ausgeschaltet, sonst der Zustand der Truhe. */
  orte?: TruhenZustand | null;
  gridRef: RefObject<VoxelWorldGrid>;
  chunkMeshes: readonly ChunkMeshData[];
  /** Dekorschicht (K4 #1851): Kenney-Modelle, je Zelle ein Netz, außerhalb des Nebels ausgeblendet. */
  decor?: KloetzchenDecor | null;
  dioramaGroupRef: RefObject<Group | null>;
  targetHighlightRef: RefObject<LineSegments | null>;
  cameraMode: WorldCameraMode;
  vrEgoComfort: boolean;
  cameraTargetRef: RefObject<WorldCameraTarget>;
  comfortVignetteRef: RefObject<number | null>;
  playerFigure: FigureSpec;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  playerClipRef: RefObject<string>;
  quality: Figure3dQuality;
  heldBlockColor: string;
  heldTool: HeldToolSpec | null;
  miningFx: MiningFx | null;
  /** Block-Material für die liegende Beute (Kacheln, Nebel, Tageslicht). */
  blockMaterialRef: RefObject<ShaderMaterial | null>;
  streaming: boolean;
  /** Aktiver Wegpunkt als Lichtsäule. */
  lichtsaeule?: Lichtsaeule | null;
  remoteMembers: readonly RemoteMemberAvatar[];
  getRemotePoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  getRemoteFadeRef: (id: string) => RefObject<number>;
}) {
  const materials = useBlockAtlasTexture('#cde9fb', streaming ? STREAM_FOG : undefined);
  blockMaterialRef.current = materials.opaque;
  useEffect(() => {
    materials.opaque.uniforms.uMinLight!.value = minLight;
    materials.water.uniforms.uMinLight!.value = minLight;
  }, [materials, minLight]);

  const highlightObj = useMemo(() => {
    const box = new BoxGeometry(1.01, 1.01, 1.01);
    const edges = new EdgesGeometry(box);
    box.dispose();
    const mat = new LineBasicMaterial({ color: '#1b2631' });
    const lines = new LineSegments(edges, mat);
    lines.visible = false;
    lines.renderOrder = 5;
    return lines;
  }, []);

  useEffect(() => {
    targetHighlightRef.current = highlightObj;
    return () => {
      targetHighlightRef.current = null;
      highlightObj.geometry.dispose();
      (highlightObj.material as LineBasicMaterial).dispose();
    };
  }, [highlightObj, targetHighlightRef]);

  // Rahmen der Bauwerkzeuge: ein Würfel aus Kanten, verschoben und gestreckt auf die Auswahl (ein Zeichenaufruf).
  const selectionObj = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    const edges = new EdgesGeometry(box);
    box.dispose();
    const lines = new LineSegments(edges, new LineBasicMaterial({ color: '#f4d35e' }));
    lines.visible = false;
    lines.renderOrder = 6;
    return lines;
  }, []);
  useEffect(
    () => () => {
      selectionObj.geometry.dispose();
      (selectionObj.material as LineBasicMaterial).dispose();
    },
    [selectionObj],
  );
  useEffect(() => {
    if (!selection) {
      selectionObj.visible = false;
      return;
    }
    const [x0, y0, z0] = selection.min;
    const [x1, y1, z1] = selection.max;
    selectionObj.position.set((x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, (z0 + z1 + 1) / 2);
    selectionObj.scale.set(x1 - x0 + 1.04, y1 - y0 + 1.04, z1 - z0 + 1.04);
    selectionObj.visible = true;
  }, [selection, selectionObj]);

  const effectiveCamera: WorldCameraMode =
    cameraMode === 'vrDiorama' && vrEgoComfort ? 'first' : cameraMode;

  // Tiefe Welt (#2230): Chunks, die durch keinen Hohlraum zu sehen sind, kosten keinen Zeichenaufruf (`voxel/sicht.ts`).
  const chunkGroupRef = useRef<Group>(null);
  const decorGroupRef = useRef<Group>(null);
  const sightRef = useRef<{ grid: VoxelWorldGrid; sight: ChunkSight; at: string; meshes: readonly ChunkMeshData[]; age: number } | null>(null);
  const sightEye = useMemo(() => new Vector3(), []);
  useFrame(({ camera }, dt) => {
    const grid = gridRef.current;
    const group = chunkGroupRef.current;
    if (!group || grid.gen !== 3) return;
    let st = sightRef.current;
    if (!st || st.grid !== grid) sightRef.current = st = { grid, sight: new ChunkSight((c) => grid.getChunk(c), grid.bounds), at: '', meshes: [], age: 1 };
    st.age += dt;
    group.worldToLocal(camera.getWorldPosition(sightEye));
    const at = effectiveCamera === 'vrDiorama' ? 'alle' : [sightEye.x, sightEye.y, sightEye.z].map((v) => Math.floor(v / CHUNK_SIZE)).join();
    // Neue Netze (Laden, Bauen) warten kurz, damit beim Laden nicht jedes Bild neu gerechnet wird; bis dahin sind sie sichtbar.
    if (at === st.at && (st.meshes === chunkMeshes || st.age < 0.15)) return;
    st.at = at;
    st.meshes = chunkMeshes;
    st.age = 0;
    const seen = at === 'alle' ? null : st.sight.visibleFrom([sightEye.x, sightEye.y, sightEye.z], STREAM_RADIUS_MAX + 1);
    let above = seen === null;
    if (seen) for (const key of seen) above ||= key.split(',')[1] !== '0';
    for (const child of group.children) child.visible = seen === null || seen.has(child.name.slice('voxel-chunk-'.length));
    if (decorGroupRef.current) decorGroupRef.current.visible = above;
  });

  // Tag und Nacht (#1689): nur mit Schalter; Himmel, Nebel, Licht und Blockhelligkeit folgen der gemeinsamen Uhr.
  const scene = useThree((st) => st.scene);
  const ambientRef = useRef<AmbientLight>(null);
  const hemiRef = useRef<HemisphereLight>(null);
  const sunRef = useRef<DirectionalLight>(null);
  const skyColor = useMemo(() => new Color('#cde9fb'), []);
  // Dynamische Sichtweite: wächst bei Bildrate-Reserve, schrumpft bei Einbruch (Handy: höchstens 4 Chunks).
  // Ziel 60 Bilder am Rechner (dort weiter und früher), 30 am Handy.
  const viewDistance = useMemo(() => {
    const handy = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    return handy
      ? createViewDistance(4, STREAM_RADIUS, { growFps: 45, shrinkFps: 27 })
      : createViewDistance(STREAM_RADIUS_MAX, STREAM_RADIUS, { growFps: 57, shrinkFps: 50, growAfterS: 3 });
  }, []);
  const sparsam = useGrafik().sparsam;
  // Sticker-Stil (Etappe 1): Tuschekontur um Figuren, Wesen und Dorfmodelle. Nicht in der Brille und nicht im Sparmodus.
  const stickerTexturen = useTexturPaket() === 'sticker';
  const [inBrille, setInBrille] = useState(false);
  useFrame(({ gl }) => {
    if (gl.xr.isPresenting !== inBrille) setInBrille(gl.xr.isPresenting);
  });
  const tusche = stickerTexturen && !sparsam && !inBrille;
  // Der Nebel gleitet zum Ziel: bei mehr Sicht zieht er sich langsam zurück (Chunks laden sofort dahinter),
  // bei weniger Sicht rückt er erst heran, dann werden die äußeren Chunks entladen.
  const fogNow = useRef<readonly [number, number]>(fogForRadius(STREAM_RADIUS));
  const fogTarget = useRef<readonly [number, number]>(fogForRadius(STREAM_RADIUS));
  const shrinkTo = useRef<number | null>(null);
  useFrame((state, delta) => {
    if (!streaming) return;
    // In der Brille höchstens `STREAM_RADIUS_VR` Chunks weit (Zeichenaufrufe je Auge, #2111).
    const capped = viewDistance.cap(state.gl.xr.isPresenting ? STREAM_RADIUS_VR : sparsam ? STREAM_RADIUS : null);
    const next = capped ?? viewDistance.frame(delta);
    if (next !== null) {
      const t = fogForRadius(next);
      if (t[1] > fogTarget.current[1]) {
        shrinkTo.current = null;
        onViewRadius?.(next);
      } else {
        shrinkTo.current = next;
      }
      fogTarget.current = t;
    }
    if (fogNow.current[1] === fogTarget.current[1]) return;
    const [near, far] = easeFog(fogNow.current, fogTarget.current, delta);
    fogNow.current = [near, far];
    materials.opaque.uniforms.uFogNear!.value = near;
    materials.opaque.uniforms.uFogFar!.value = far;
    materials.water.uniforms.uFogNear!.value = near;
    materials.water.uniforms.uFogFar!.value = far;
    if (scene.fog && 'near' in scene.fog) {
      scene.fog.near = near;
      scene.fog.far = far;
    }
    if (shrinkTo.current !== null && far <= fogTarget.current[1]) {
      onViewRadius?.(shrinkTo.current);
      shrinkTo.current = null;
    }
  });
  const grey = useMemo(() => new Color('#9aa5b0'), []);
  // Unter der Erde einer tiefen Welt (#2230) sind Nebel und Hintergrund dunkel statt himmelblau.
  const gloomRef = useRef(0);
  const gloomEye = useMemo(() => new Vector3(), []);
  const caveColor = useMemo(() => new Color('#1b1d24'), []);
  const gen3Hash = useMemo(() => (gridRef.current.gen === 3 ? hashVoxelSeed(gridRef.current.seed) : null), [chunkMeshes]);
  useFrame(({ camera }, dt) => {
    teilchen?.update(Math.min(dt, 0.1));
    // Jahreszeiten (3.H): nur Tönung über zwei Uniforms (Gras, Laub, Schnee-Hauch) und ein Hauch Himmelsfarbe, nie dunkler als 0,9.
    const jz = jahreszeiten ? jahreszeitStimmung(Date.now()) : null;
    const tint = materials.opaque.uniforms.uSeasonTint!.value as Vector3;
    if (jz) tint.set(jz.gruen[0], jz.gruen[1], jz.gruen[2]);
    else tint.set(1, 1, 1);
    materials.opaque.uniforms.uSeasonSnow!.value = jz ? jz.weiss : 0;
    const deep = gen3Hash !== null && chunkGroupRef.current !== null;
    if (!dayNight && !wetter && !jz && !deep) return;
    if (deep) {
      chunkGroupRef.current!.worldToLocal(camera.getWorldPosition(gloomEye));
      const want = effectiveCamera === 'vrDiorama' ? 0 : caveGloom(depthBelow(3, [gloomEye.x, gloomEye.y, gloomEye.z], gen3Hash));
      gloomRef.current += (want - gloomRef.current) * (1 - Math.exp(-dt * 4));
    } else gloomRef.current = 0;
    const gloom = gloomRef.current;
    const sky = dayNight ? skyAt(daySync.phase(Date.now())) : null;
    // Wetter dämpft nur Licht und Nebel über die vorhandenen Uniforms; nie dunkler als 0,78 des Tageswerts.
    const mood = wetter ? wetterStimmung(wetter.anzeigeRef.current.zustand) : { hell: 1, grau: 0, nebel: 1 };
    skyColor.set(sky ? sky.sky : '#cde9fb');
    if (jz) skyColor.set(himmelMitJahreszeit(`#${skyColor.getHexString()}`, jz));
    if (mood.grau > 0) skyColor.lerp(grey, mood.grau);
    if (gloom > 0) skyColor.lerp(caveColor, gloom);
    scene.background = skyColor;
    if (scene.fog) scene.fog.color.copy(skyColor);
    (materials.opaque.uniforms.uFogColor!.value as Color).copy(skyColor);
    const daylight = (sky ? sky.daylight : 1) * mood.hell * (jz ? jz.hell : 1);
    materials.opaque.uniforms.uDaylight!.value = daylight;
    const nass = wetter?.anzeigeRef.current.zustand;
    materials.opaque.uniforms.uWet!.value = nass && !nass.schnee ? nass.staerke : 0;
    materials.water.uniforms.uDaylight!.value = daylight;
    if (sky) {
      if (ambientRef.current) ambientRef.current.intensity = sky.ambient * mood.hell * (1 - gloom * 0.35);
      if (hemiRef.current) hemiRef.current.intensity = (0.15 + 0.3 * sky.daylight) * mood.hell * (1 - gloom * 0.5);
      if (sunRef.current) sunRef.current.intensity = sky.sun * mood.hell * (1 - gloom * 0.7);
    }
  });

  return (
    <>
      <color attach="background" args={['#cde9fb']} />
      <Himmel
        lies={(stand) => {
          if (scene.background instanceof Color) stand.horizont.copy(scene.background);
          else stand.horizont.set('#cde9fb');
          const z = wetter?.anzeigeRef.current.zustand;
          stand.grau = z ? Math.min(1, Math.max(z.wolken * 0.7, z.staerke)) : 0;
          stand.wolken = 1 - gloomRef.current;
        }}
      />
      {streaming && <fog attach="fog" args={['#cde9fb', STREAM_FOG[0], STREAM_FOG[1]]} />}
      {/* Genau 3 Lichter (PERF_BUDGET <= 4) */}
      <ambientLight ref={ambientRef} intensity={0.75} color="#fff7ec" />
      <hemisphereLight ref={hemiRef} args={['#dff4ff', '#6a8254', 0.45]} />
      <directionalLight ref={sunRef} position={[18, 28, 12]} intensity={1.15} color="#fff6e0" />

      <WorldCameraRig
        mode={effectiveCamera}
        targetRef={cameraTargetRef}
        dioramaGroupRef={dioramaGroupRef}
        comfortVignetteRef={comfortVignetteRef}
        dioramaBounds={{
          center: [8, 8, 8],
          span: 48,
          tableCenter: [0, 0.85, -0.3],
          tableWidth: 1.4,
        }}
        config={{
          firstEyeHeight: 1.55,
          firstFov: 70,
          thirdDistance: 5.4,
          thirdHeight: 1.5,
          dioramaCenter: [8, 8, 8],
          dioramaDistance: 34,
        }}
      />

      <PhraseBubbleLayer {...bubbleLayer} />
      <GroupBandLayer {...bandLayer} />

      <group ref={dioramaGroupRef}>
        <XrBubbles bubbles={bubbleLayer.bubbles} poseOf={bubbleLayer.poseOf} ownId={bubbleLayer.ownId} hiddenRef={bubbleLayer.hiddenRef} calmRef={bubbleLayer.calmRef} />
        <group ref={chunkGroupRef}>
          {chunkMeshes.map((mesh) => (
            <ChunkMesh key={chunkKey(mesh.coord)} meshData={mesh} materials={materials} />
          ))}
        </group>
        {decor && (
          <group ref={decorGroupRef}>
            <KenneyMerged
              placements={decor.placements}
              cellSize={decor.cellSize ?? 32}
              focusRef={playerPoseRef}
              maxDistance={() => (streaming ? fogNow.current[1] : 200)}
              outline={tusche ? DEKOR_KONTUR : undefined}
            />
          </group>
        )}

        <primitive object={highlightObj} />
        <primitive object={selectionObj} />
        {animals && <WorldAnimals key={tusche ? 'tiere-tusche' : 'tiere'} tusche={tusche} gridRef={gridRef} playerPoseRef={playerPoseRef} quality={quality} life={life} />}
        {mobs && <WorldMobs tusche={tusche} gridRef={gridRef} playerPoseRef={playerPoseRef} link={mobs.link} limit={mobs.limit} home={mobs.home} />}
        {orte && <WorldOrte gridRef={gridRef} playerPoseRef={playerPoseRef} truhe={orte} />}
        {bewohner && life && <WorldBewohner key={tusche ? 'leute-tusche' : 'leute'} tusche={tusche} gridRef={gridRef} playerPoseRef={playerPoseRef} quality={quality} night={life.night} />}
        {platz && (
          <PlatzProps
            gridRef={gridRef}
            playerPoseRef={playerPoseRef}
            remoteIds={remoteMembers.map((m) => m.id)}
            getPoseRef={getRemotePoseRef}
            hiddenRef={bubbleLayer.hiddenRef}
            calmRef={bubbleLayer.calmRef}
            quality={quality}
            karteRef={platz.karteRef}
            onKarte={platz.onKarte}
            angeln={platz.angeln}
          />
        )}
        {platz?.parcoursKarteRef && <ParcoursProps gridRef={gridRef} karteRef={platz.parcoursKarteRef} />}
        {miningFx && <primitive object={miningFx.group} />}
        {teilchen && <primitive object={teilchen.points} />}
        {wetter && <WorldWetter gridRef={gridRef} sync={wetter.sync} anzeigeRef={wetter.anzeigeRef} jahreszeiten={wetter.jahreszeiten} />}
        <PointMarkLayer marks={pointMarks} />
        {lichtsaeule && <WorldLichtsaeule punkt={lichtsaeule} playerPoseRef={playerPoseRef} tisch={effectiveCamera === 'vrDiorama'} />}

        <AvatarRig3D
          spec={playerFigure}
          poseRef={playerPoseRef}
          clipRef={playerClipRef}
          hidePerson={effectiveCamera === 'first'}
          quality={quality}
          tusche={tusche}
          heldBlockColor={heldBlockColor}
          heldTool={heldTool}
        />

        {remoteMembers.map((member) => (
          <AvatarRig3D
            key={member.id}
            spec={member.spec}
            poseRef={getRemotePoseRef(member.id)}
            quality={quality}
            tusche={tusche}
            fadeRef={getRemoteFadeRef(member.id)}
            handBoneRef={getHandBoneRef(member.id)}
          />
        ))}
        {haendeNetz && <WorldMitspielerHaende netz={haendeNetz} members={remoteMembers} boneRef={getHandBoneRef} fadeRef={getRemoteFadeRef} playerPoseRef={playerPoseRef} poseRef={getRemotePoseRef} />}
        <VoiceMarks selfPoseRef={playerPoseRef} memberIds={remoteMembers.map((m) => m.id)} getPoseRef={getRemotePoseRef} />
        <MitspielerNamen members={remoteMembers} getPoseRef={getRemotePoseRef} selfPoseRef={playerPoseRef} />
      </group>
    </>
  );
}

interface PhraseBubbleLayerProps {
  bubbles: PhraseBubbles;
  poseOf: (id: string) => readonly [number, number, number] | null;
  ownId: string | null;
  hiddenRef: RefObject<ReadonlySet<string>>;
  calmRef: RefObject<boolean>;
  overlayRef: RefObject<HTMLDivElement | null>;
}

/** Schiebt die Blasen-Elemente über die Köpfe der Sprechenden (Projektion je Bild, ohne React-Zustand). */
function PhraseBubbleLayer({ bubbles, poseOf, ownId, hiddenRef, calmRef, overlayRef }: PhraseBubbleLayerProps) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const root = overlayRef.current;
    if (!root) return;
    const now = Date.now();
    const mine = ownId ? poseOf(ownId) : null;
    const list = bubbles.size === 0 ? [] : bubbles.visible(now, {
      pos: (id) => {
        const p = poseOf(id);
        return p ? [p[0], p[2]] : null;
      },
      from: mine ? [mine[0], mine[2]] : [0, 0],
      hidden: hiddenRef.current ?? NO_HIDDEN,
      calm: calmRef.current === true,
      own: ownId,
    });
    for (let i = 0; i < root.children.length; i += 1) {
      const slot = root.children[i] as HTMLElement;
      const b = list[i];
      const p = b ? poseOf(b.memberId) : null;
      if (!b || !p) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      v.set(p[0], p[1] + 2.35, p[2]).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      if (slot.textContent !== b.text) slot.textContent = b.text;
      slot.style.display = '';
      slot.style.opacity = b.age > 3000 ? String(Math.max(0, (3500 - b.age) / 500)) : '1';
      slot.style.transform = `translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height).toFixed(1)}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

interface GroupBandLayerProps {
  zusammenRef: RefObject<Zusammen>;
  poseOf: (id: string) => readonly [number, number, number] | null;
  ownId: string | null;
  hiddenRef: RefObject<ReadonlySet<string>>;
  overlayRef: RefObject<HTMLDivElement | null>;
}

/**
 * Schiebt das Namensband der eigenen Gruppe über die Köpfe ihrer Mitglieder (#1871). Es gibt nur diese eine Gruppe, die
 * andere Gruppen sieht niemand; ausgeblendete Personen bekommen kein Band, die eigene Figur trägt keins (sie sieht es
 * in der Kopfzeile).
 */
function GroupBandLayer({ zusammenRef, poseOf, ownId, hiddenRef, overlayRef }: GroupBandLayerProps) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const root = overlayRef.current;
    if (!root) return;
    const g = zusammenRef.current?.group ?? null;
    const members = g ? g.members.filter((m) => m !== ownId && !(hiddenRef.current ?? NO_HIDDEN).has(m)) : [];
    for (let i = 0; i < root.children.length; i += 1) {
      const slot = root.children[i] as HTMLElement;
      const id = members[i];
      const p = id ? poseOf(id) : null;
      if (!g || !p) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      v.set(p[0], p[1] + 2.05, p[2]).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      const text = bandText(g);
      if (slot.textContent !== text) slot.textContent = text;
      const look = GROUP_COLOR_LOOK[g.color];
      slot.style.background = look.bg;
      slot.style.color = look.fg;
      slot.style.display = '';
      slot.style.transform = `translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height).toFixed(1)}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

/** Zeigt die Zeigemarken der Emote „Zeigen“ als Ring am Boden (#1870); höchstens `POINT_MAX`, nur Lagen. */
function PointMarkLayer({ marks }: { marks: PointMarks }) {
  const refs = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    const list = marks.size === 0 ? [] : marks.visible(Date.now());
    for (let i = 0; i < POINT_MAX; i += 1) {
      const m = refs.current[i];
      if (!m) continue;
      const p = list[i];
      if (!p) {
        if (m.visible) m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(p.x, p.y + 0.04, p.z);
      m.scale.setScalar(0.8 + 0.5 * Math.sin(p.age * Math.PI * 3) ** 2);
      (m.material as MeshBasicMaterial).opacity = Math.max(0, 1 - p.age);
    }
  });
  return (
    <>
      {Array.from({ length: POINT_MAX }, (_, i) => (
        <mesh key={i} ref={(el) => { refs.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}>
          <ringGeometry args={[0.32, 0.5, 24]} />
          <meshBasicMaterial color="#ffd23f" transparent depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </>
  );
}

/** Zeigt die Tageszeit als Wort (nur mit Tag-Nacht-Schalter); alle 10 s neu gelesen. */
function DayPartBadge({ daySync }: { daySync: DaySync }) {
  const [name, setName] = useState(() => dayPartName(daySync.phase(Date.now())));
  useEffect(() => {
    const id = window.setInterval(() => setName(dayPartName(daySync.phase(Date.now()))), 10_000);
    return () => window.clearInterval(id);
  }, [daySync]);
  return (
    <span className="kzl-daypart" data-testid="kzl-daypart">
      {name}
    </span>
  );
}

/** Wetter der Bühne als Baustein der Ortsanzeige: Wort aus `WETTER_NAMEN`, Art für das Symbol. */
const CHIP_WETTER: Readonly<Record<WetterArt, WorldChipWeather['id']>> = { klar: 'clear', bewoelkt: 'cloudy', regen: 'rain', schnee: 'snow' };

/**
 * Ortsanzeige (G2 #1967) für Welten mit eigener HUD-Belegung (Dorf): Ort, Tageszeit (nur mit Tag-Nacht-Schalter) und Wetter
 * (nur mit Wetter-Schalter) als Symbol und Wort, dazu „Zurück an meinen Platz“. Liest Tageszeit und Wetter alle 10 s.
 */
function WorldChipView({ place, dayNight, daySync, wetterRef, note, onHome }: { place: string; dayNight: boolean; daySync: DaySync; wetterRef: RefObject<WetterAnzeige> | null; note?: string | null; onHome?: () => void }) {
  const read = (): { daypart: WorldChipDaypart | null; weather: WorldChipWeather | null } => {
    const phase = daySync.phase(Date.now());
    const art = wetterRef?.current?.zustand.art ?? null;
    return {
      daypart: dayNight ? { id: daypartOfPhase(phase), label: dayPartName(phase) } : null,
      weather: art ? { id: CHIP_WETTER[art], label: WETTER_NAMEN[art] } : null,
    };
  };
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => {
      const next = read();
      setState((cur) => (cur.daypart?.id === next.daypart?.id && cur.weather?.id === next.weather?.id ? cur : next));
    };
    // Sofort, wenn der Tageslauf mit dem Überlebensmodus an- oder ausgeht, danach im Takt.
    update();
    const id = window.setInterval(update, 10_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daySync, dayNight, wetterRef]);
  return <WorldChip place={place} daypart={state.daypart} weather={state.weather} note={note ?? null} {...(onHome ? { onHome } : {})} />;
}

/** Namen der Zeichen auf der Minikarte des Dorfs (Vorleser und Fenster). */
const MAP_NAMES = { item: 'Spieltische', goal: 'Orte und Tore', target: 'Wegpunkt', player: 'Mitspieler' } as const;

const DEFAULT_SPAWN: readonly [number, number] = [8, 8];

/** Liest einen Schalter aus Adresse und Browser-Speicher (außerhalb des Renderns, auch für die HUD-Ebene). */
function readSwitchValue(key: string, on: (loc: { search: string; hash: string }, stored: string | null) => boolean): boolean {
  if (typeof window === 'undefined') return false;
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(key);
  } catch {
    stored = null;
  }
  return on(window.location, stored);
}

export function KloetzchenStage({
  doc,
  decor: decorProp = null,
  kenneyStil = false,
  kiste = null,
  kisten = null,
  docRef,
  playerFigure,
  cameraMode,
  vrEgoComfort,
  vrLoco = DEFAULT_VR_LOCOMOTION,
  dioramaSpin,
  quality,
  forceTouch,
  selectedSlot,
  slotCount,
  placeBlockId,
  placeItem,
  buildMode = false,
  toolMode = false,
  onToolSecondary,
  selection = null,
  onBauDone,
  canBuildHere,
  spawn: spawnXZ = DEFAULT_SPAWN,
  home: homeProp,
  worldId = meta.id,
  lobby = false,
  orte = null,
  bubble = false,
  kreislauf = null,
  connection,
  roomState,
  iceServerUrl,
  forceFallback,
  onHudUpdate,
  onDocumentChanged,
  netSendRef,
  onHostRightsChange,
  onSound,
  onSagt,
  onGameEvent,
  onSelectSlot,
  onWorkbench,
  onNotice,
  actionTriggerRef,
  padContextRef,
  reaction = null,
  daySync: daySyncProp,
  wetterAnzeigeRef,
  touchPlacement = null,
  touchActions,
  onTouchAction,
  inputSuspended = false,
  vrStore,
  xrHud = null,
  aimLabel = null,
  nightBrighter = false,
  wetterOn = false,
  jahreszeitenOn = true,
  umgebungOn = false,
  lichtsaeule,
  mobsOn = false,
  night: nightProp = null,
  weltklaengeOn = false,
  hiddenIds = NO_HIDDEN,
  calm = false,
  zusammen: zusammenProp,
  onSocialChange,
  grab: grabProp,
  onSitChange,
  onAngelChange,
  onParcoursChange,
  onRideChange,
}: KloetzchenStageProps) {
  const streaming = useMemo(() => {
    if (typeof window === 'undefined') return false;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STREAMING_SWITCH_KEY);
    } catch {
      stored = null;
    }
    return streamingEnabled(window.location, stored);
  }, []);
  const readSwitch = useCallback((key: string, on: (loc: { search: string; hash: string }, stored: string | null) => boolean) => {
    if (typeof window === 'undefined') return false;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(key);
    } catch {
      stored = null;
    }
    return on(window.location, stored);
  }, []);
  // Tag und Nacht laufen mit Schalter, im Überlebensmodus immer (#2230).
  const survival = nightProp !== null;
  const daySwitch = useMemo(() => readSwitch(DAY_NIGHT_SWITCH_KEY, dayNightEnabled), [readSwitch]);
  const dayNight = daySwitch || survival;
  const dayNightRef = useRef(dayNight);
  dayNightRef.current = dayNight;
  const survivalRef = useRef(survival);
  survivalRef.current = survival;
  const sendDayRef = useRef<() => void>(() => undefined);
  const hitBudget = useMemo(() => new HitBudget(), []);
  // „Drei Ansichten“ (`?ansichten=1`): Feld und Biber stehen auf der Übungswiese fest vor dem Startplatz; sonst nichts.
  const [ansichtenOn] = useState(() => typeof window !== 'undefined' && ansichtenAn(window.location) && !lobby);
  const [ansichtenJubel, setAnsichtenJubel] = useState(false);
  const animalsSwitch = useMemo(() => readSwitch(ANIMALS_SWITCH_KEY, animalsEnabled), [readSwitch]);
  // Zähmen und Bewohner (3.G, #1846): `?zaehmen=1` schaltet auch die Tiere ein; nie im Dorf Brezelbach (Lobby).
  const taming = useMemo(() => readSwitch(TAMING_SWITCH_KEY, tamingEnabled), [readSwitch]) && !lobby && !ansichtenOn;
  const animals = (animalsSwitch || taming) && !ansichtenOn;
  // Klötzchen-Wesen (#2230): im Raum rechnet nur die Führung der Welt, vor der Verbindung niemand.
  const mobLink = useMemo(() => createMobLink(), []);
  const mobsOnRef = useRef(mobsOn);
  mobsOnRef.current = mobsOn;
  const life = useMemo(() => createLifeShared(), []);
  const voxelLight = useMemo(() => readSwitch(LIGHT_SWITCH_KEY, lightEnabled), [readSwitch]);
  // Fließendes Wasser (3.B, #1848): berechnetes Gleichgewicht im Mesher-Worker, ohne Netzverkehr.
  const voxelWater = useMemo(() => readSwitch(WATER_SWITCH_KEY, waterEnabled), [readSwitch]);
  const needsRegion = voxelLight || voxelWater;
  const ownDaySync = useMemo(() => new DaySync(), []);
  const daySync = daySyncProp ?? ownDaySync;
  // Wetter (3.H, #1849): folgt der Raumleitung wie die Tageszeit; Teilchen-Effekte teilen sich einen Puffer.
  const wetterSync = useMemo(() => new WetterSync(), []);
  const ownWetterAnzeige = useRef<WetterAnzeige>({ zustand: { art: 'klar', wolken: 0, staerke: 0, schnee: false } });
  const wetterAnzeige = wetterAnzeigeRef ?? ownWetterAnzeige;
  const wetterBinding = useMemo(() => (wetterOn && !ansichtenOn ? { sync: wetterSync, anzeigeRef: wetterAnzeige, jahreszeiten: jahreszeitenOn } : null), [wetterOn, ansichtenOn, wetterSync, wetterAnzeige, jahreszeitenOn]);
  const stillRef = useRef(false);
  stillRef.current = inputSuspended;
  const wetterOnRef = useRef(wetterOn);
  wetterOnRef.current = wetterOn;
  const teilchen = useMemo(() => (wetterOn ? new Teilchen() : null), [wetterOn]);
  const teilchenRef = useRef<Teilchen | null>(null);
  teilchenRef.current = teilchen;
  useEffect(() => () => teilchen?.dispose(), [teilchen]);
  const ownEmoteRef = useRef<{ action: string; until: number } | null>(null);
  const remoteEmotes = useMemo(() => new RemoteEmotes(), []);
  const lastEmoteAtRef = useRef<number | null>(null);
  // Schnellsätze und Personenkarte (#1868/#1869): Blasen, Ruhemodus und lokal ausgeblendete Personen.
  const bubbles = useMemo(() => new PhraseBubbles(), []);
  const lastPhraseAtRef = useRef<number | null>(null);
  const hiddenRef = useRef<ReadonlySet<string>>(hiddenIds);
  hiddenRef.current = hiddenIds;
  const calmRef = useRef(calm);
  calmRef.current = calm;
  const bubbleOverlayRef = useRef<HTMLDivElement>(null);
  const bandOverlayRef = useRef<HTMLDivElement>(null);
  const ownZusammen = useMemo(() => new Zusammen(), []);
  const zusammen = zusammenProp ?? ownZusammen;
  const zusammenRef = useRef(zusammen);
  zusammenRef.current = zusammen;
  const onSocialChangeRef = useRef(onSocialChange);
  onSocialChangeRef.current = onSocialChange;
  const onSitChangeRef = useRef(onSitChange);
  onSitChangeRef.current = onSitChange;
  const onAngelChangeRef = useRef(onAngelChange);
  onAngelChangeRef.current = onAngelChange;
  const onParcoursChangeRef = useRef(onParcoursChange);
  onParcoursChangeRef.current = onParcoursChange;
  const onRideChangeRef = useRef(onRideChange);
  onRideChangeRef.current = onRideChange;
  // Sitzplätze, Lagerfeuer und Tafel (L5 #1872); Rückschalter `?platz=0`.
  const platzOn = useMemo(() => platzEnabled(), []);
  const sitRef = useRef<SitzHalt | null>(null);
  const sitzKarteRef = useRef<SitzKarte>({ hoehe: new Map(), fehlt: new Set() });
  // Angelstellen am Seeufer (#1944); Rückschalter `?angeln=0`, gilt nur zusammen mit den Plätzen.
  const angelnOn = useMemo(() => platzOn && angelnEnabled(), [platzOn]);
  const angelRef = useRef<AngelLauf | null>(null);
  const angelKarteRef = useRef<AngelKarte>({ stand: new Map(), wasser: new Map(), fehlt: new Set() });
  // Parcours-Kurzstrecke (#2047); Rückschalter `?parcours=0`, gilt nur zusammen mit den Plätzen.
  const parcoursOn = useMemo(() => platzOn && parcoursEnabled(), [platzOn]);
  const parcoursLaufRef = useRef<ParcoursLauf>(parcoursStart());
  const parcoursKarteRef = useRef<ParcoursKarte>({ boden: null, fehlt: false });
  const parcoursErgebnisRef = useRef<string | null>(null);
  const parcoursAnsichtKeyRef = useRef('');
  const pointMarks = useMemo(() => new PointMarks(), []);
  const remoteNamesRef = useRef(new Map<string, string>());
  // Emote-Hinweise laufen über das Ereignisband des HUD (H1 #1804).
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;
  const showEmote = useCallback((text: string) => onNoticeRef.current(text, 'info'), []);
  const gridRef = useRef<VoxelWorldGrid>(
    streaming
      ? new VoxelWorldGrid(doc.seed, voxelBoundsFor(genOfDoc(doc), true), doc.deltas, { streaming: true, gen: genOfDoc(doc) })
      : new VoxelWorldGrid(doc.seed, voxelBoundsFor(genOfDoc(doc), false), doc.deltas, { gen: genOfDoc(doc) }),
  );
  const viewRadiusRef = useRef(STREAM_RADIUS);
  const onViewRadius = useCallback((radius: number) => {
    viewRadiusRef.current = radius;
    streamRef.current.cx = Number.NaN; // Planung beim nächsten Schritt neu
  }, []);
  const streamRef = useRef({ cx: Number.NaN, cz: Number.NaN, queue: [] as ChunkCoord[], meshed: new Set<string>(), far: [] as (readonly [number, number])[], farQueue: [] as ChunkCoord[] });
  const poolRef = useRef<VoxelMesherPool | null>(null);
  const [chunkMeshes, setChunkMeshes] = useState<Record<string, ChunkMeshData>>({});
  const dioramaGroupRef = useRef<Group | null>(null);
  const blockMaterialRef = useRef<ShaderMaterial | null>(null);
  const targetHighlightRef = useRef<LineSegments | null>(null);
  const vrMarkerRef = useRef<Group | null>(null);
  const ownVrStore = useMemo(() => createWorldVrStore(), []);
  const vr = vrStore ?? ownVrStore;
  const vrPresenting = useWorldVrPresenting(vr);
  const comfortVignetteRef = useRef<number | null>(0);
  const vrWalk = useWorldVrWalk(vr);
  const vrAimRef = useRef<AimAngles | null>(null);
  const onYawBumpRef = useRef<((deltaYaw: number) => void) | null>(null);

  const home = homeProp ?? spawnXZ;
  const initialSpawn = useMemo<Vec3>(() => {
    const y = lobby ? null : startHeightFromSearch();
    return y === null ? gridRef.current.findSpawnPoint(spawnXZ[0], spawnXZ[1]) : [spawnXZ[0] + 0.5, y, spawnXZ[1] + 0.5];
  }, []);
  const incomingPushRef = useRef<PushEvent[]>([]);
  const grabFollowRef = useRef<{ x: number; z: number } | null>(null);
  const charStateRef = useRef<VoxelCharacterState>(
    createVoxelCharacterState([initialSpawn[0], initialSpawn[1], initialSpawn[2]]),
  );
  const playerPoseRef = useRef<AvatarPoseRefState>({
    pos: [initialSpawn[0], initialSpawn[1], initialSpawn[2]],
    vel: [0, 0, 0],
    yaw: Math.PI,
    grounded: true,
    action: null,
  });
  // Sammelbuch (G5 #1970): gesehene Tierarten merkt dieses Gerät sich (nur Kennungen, nichts geht ans Netz).
  useEffect(() => {
    if (!animals || lobby) return undefined;
    const timer = window.setInterval(() => {
      const pos = playerPoseRef.current?.pos;
      if (!pos) return;
      const seen = gesehenTierarten(life.visible, { x: pos[0], z: pos[2] });
      if (seen.length > 0) markCollected(SAMMELBUCH_WORLD, SAMMELBUCH_TIERE, seen);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [animals, lobby, life, playerPoseRef]);
  const playerClipRef = useRef('stehen');
  const cameraTargetRef = useRef<WorldCameraTarget>({
    pos: [initialSpawn[0], initialSpawn[1], initialSpawn[2]],
    vel: [0, 0, 0],
    yaw: 0,
    pitch: -0.2,
  });

  const selectedSlotRef = useRef(selectedSlot);
  selectedSlotRef.current = selectedSlot;
  const slotCountRef = useRef(slotCount);
  slotCountRef.current = slotCount;
  const placeRef = useRef({ blockId: placeBlockId, item: placeItem });
  placeRef.current = { blockId: placeBlockId, item: placeItem };
  const lobbyRef = useRef(lobby);
  lobbyRef.current = lobby;
  const canBuildHereRef = useRef(canBuildHere);
  canBuildHereRef.current = canBuildHere;

  const you = roomState?.you ?? null;
  const youIdRef = useRef(you ?? 'lokal');
  youIdRef.current = you ?? 'lokal';

  const transportRef = useRef<MeshHostTransport<KloetzchenNetEvent, KloetzchenNetSnapshot> | null>(null);
  /** Welt-Räume (WA-I1): fragt geladene Chunks beim Server an; `null` außerhalb von Welt-Räumen. */
  const chunkFetchRef = useRef<ChunkFetcher | null>(null);
  const kisteRef = useRef<KisteNet | null>(kiste);
  kisteRef.current = kiste;
  const kistenRef = useRef<KistenAccess | null>(kisten);
  kistenRef.current = kisten;
  const remotePoseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  mobLink.authority = () => (connection ? transportRef.current?.isHost === true : true);
  mobLink.others = () => [...remotePoseRefs.current.values()].map((r) => r.current.pos);
  const [homeX, homeZ] = homeProp ?? spawnXZ;
  const mobLimit = useMemo(() => (coarsePointer() || /OculusBrowser/.test(navigator.userAgent) ? MOB_LIMIT_SMALL : MOB_LIMIT_DESKTOP), []);
  const mobs = useMemo(() => (mobsOn ? { link: mobLink, limit: mobLimit, home: [homeX, homeZ] as const } : null), [mobsOn, mobLimit, mobLink, homeX, homeZ]);
  // Die Nacht (#2230, Etappe 2): Licht für die Wesen, Treffer an die Führung, Aufwachen am Lagerfeuer.
  const onNightNotice = useRef(onNotice);
  onNightNotice.current = onNotice;
  const onVitalsRef = useRef(nightProp?.onVitals);
  onVitalsRef.current = nightProp?.onVitals;
  const nightRun = nightProp?.run ?? null;
  const nightRunRef = useRef(nightRun);
  nightRunRef.current = nightRun;
  const night = useMemo<NightBridge | null>(() => {
    if (!nightRun) return null;
    const fireDistance = (x: number, z: number) => (platzOn ? Math.hypot(x - FEUER.x, z - FEUER.z) : Infinity);
    return {
      run: nightRun,
      item: () => placeRef.current.item,
      nearFire: (pos) => {
        if (fireDistance(pos[0], pos[2]) <= FEUER_WAERME_RADIUS) return true;
        // Der Rastplatz eines Dungeons macht genauso schnell wieder Mut wie das Lagerfeuer.
        const o = dungeonOrt(gridRef.current.gen, pos, hashVoxelSeed(gridRef.current.seed));
        return o?.ort === 'rast';
      },
      hit: ({ nr, power, dir, push }) => {
        const world = mobLink.world;
        const mob = world?.mobs.get(nr);
        if (!world || !mob) return;
        const transport = transportRef.current;
        if (mobLink.authority()) {
          world.hit(nr, power, dir, push);
          return;
        }
        // Gast: Aufblitzen sofort zeigen, entscheiden tut die Führung.
        if (power > 0) mob.flash = 0.3;
        const l = Math.hypot(dir[0], dir[1]) || 1;
        if (transport?.hostMemberId) transport.sendEventTo(transport.hostMemberId, { type: 'mobtreffer', n: nr, k: Math.round(power * 10), x: Math.round((dir[0] / l) * 100), z: Math.round((dir[1] / l) * 100), s: Math.round(push * 10), by: youIdRef.current });
      },
      onVitals: () => onVitalsRef.current?.(),
      onDown: () => {
        // Im Dungeon wacht man auf dem Rastplatz auf, damit der Weg nicht von vorn beginnt.
        const o = dungeonOrt(gridRef.current.gen, charStateRef.current.pos, hashVoxelSeed(gridRef.current.seed));
        const at = o ? rastMitte(o.plan) : gridRef.current.findSpawnPoint(homeX, homeZ);
        charStateRef.current = createVoxelCharacterState([at[0], at[1], at[2]]);
        if (o) {
          onNightNotice.current('Das war aufregend! Du wachst ausgeruht auf dem Rastplatz auf, dein Beutel ist noch voll.', 'info');
          return;
        }
        onNightNotice.current('Das war aufregend! Du wachst ausgeruht am Startplatz auf, dein Beutel ist noch voll.', 'info');
      },
    };
  }, [homeX, homeZ, mobLink, nightRun, platzOn]);
  const probeRef = useRef<{ grid: VoxelWorldGrid; probe: LightProbe } | null>(null);
  useEffect(() => {
    if (!nightRun) return undefined;
    const probe = () => {
      if (probeRef.current?.grid !== gridRef.current) probeRef.current = { grid: gridRef.current, probe: new LightProbe(gridRef.current) };
      return probeRef.current.probe;
    };
    let daylight = 1;
    // Das Lagerfeuer am Startplatz ist kein Block, leuchtet hier aber wie eine Laterne.
    const fire = (x: number, z: number) => (platzOn ? 15 - Math.hypot(x + 0.5 - FEUER.x, z + 0.5 - FEUER.z) : 0);
    mobLink.night = {
      arrows: nightRun.arrows.list,
      balls: nightRun.throws.list,
      tick: (dt) => {
        daylight = skyAt(daySync.phase(Date.now())).daylight;
        probe().tick(dt);
      },
      light: (x, y, z) => Math.max(probe().at(x, y, z, daylight), fire(x, z)),
      lamp: (x, y, z) => Math.max(probe().block(x, y, z), fire(x, z)),
    };
    return () => {
      mobLink.night = null;
      probeRef.current = null;
    };
  }, [daySync, mobLink, nightRun, platzOn]);
  // Ein Tag dauert hier zwölf Minuten und beginnt für die Führung (oder allein) am Morgen; Gäste folgen ihr wie immer.
  const leadsDay = !connection || (you !== null && roomState?.room?.hostId === you);
  const leadsDayRef = useRef(leadsDay);
  leadsDayRef.current = leadsDay;
  const morningRef = useRef(true);
  morningRef.current = nightProp?.morning ?? true;
  useEffect(() => {
    if (!survival) return undefined;
    daySync.setLength(SURVIVAL_DAY_MS, Date.now());
    // Wer in eine laufende Nacht (zurück-)kommt, dreht die Uhr nicht zurück; er bekommt sie mit der Übergabe.
    if (morningRef.current && (transportRef.current?.isHost ?? leadsDayRef.current)) {
      daySync.receive(0.3, Date.now());
      sendDayRef.current();
    }
    return () => daySync.setLength(DAY_LENGTH_MS, Date.now());
  }, [daySync, survival]);
  // Tiere (3.G, #1846): Stand, Lage der Besitzer und Nacht für Zeichnung und Ereignisband (lesen immer die aktuellen Refs).
  life.taming = taming;
  life.state = () => docRef.current.tiere;
  life.ownerPos = (owner) => {
    const p = owner === youIdRef.current ? playerPoseRef.current.pos : remotePoseRefs.current.get(owner)?.current?.pos;
    return p ? { x: p[0], z: p[2] } : null;
  };
  life.night = () => dayNight && skyAt(daySync.phase(Date.now())).night;
  const receiveTierRef = useRef<(ev: TierEvent) => void>(() => undefined);
  const remoteFadeRefs = useRef(new Map<string, RefObject<number>>());
  const getRemoteFadeRef = useCallback((id: string): RefObject<number> => {
    let ref = remoteFadeRefs.current.get(id);
    if (!ref) {
      ref = { current: 1 };
      remoteFadeRefs.current.set(id, ref);
    }
    return ref;
  }, []);
  const bubbleRef = useRef(bubble);
  bubbleRef.current = bubble;
  const [remoteMembers, setRemoteMembers] = useState<readonly RemoteMemberAvatar[]>([]);
  const lastRemoteSigRef = useRef('');
  const latestRoomRef = useRef<RoomMessage | null>(null);
  latestRoomRef.current = roomState?.room ?? null;

  const getRemotePoseRef = useCallback((id: string): RefObject<AvatarPoseRefState> => {
    let ref = remotePoseRefs.current.get(id);
    if (!ref) {
      ref = {
        current: {
          pos: [initialSpawn[0], initialSpawn[1], initialSpawn[2]],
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
  }, [initialSpawn]);

  // Werkzeuge in den Händen der anderen (`haendeNetz.ts`): Stand, eigene Meldung und die Unterarme der Figuren.
  const haendeNetz = useMemo(() => (switchEnabled(HAENDE_SWITCH, window.location) ? new HaendeNetz() : null), []);
  const ownHandRef = useRef<HandKey | null>(null);
  const handBoneRefs = useRef(new Map<string, RefObject<Object3D | null>>());
  const getHandBoneRef = useCallback((id: string): RefObject<Object3D | null> => {
    let ref = handBoneRefs.current.get(id);
    if (!ref) handBoneRefs.current.set(id, (ref = { current: null }));
    return ref;
  }, []);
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
        !isHiddenFor(hiddenRef.current, m, nowMs),
    );
    const sig = visiblePeers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
    if (sig === lastRemoteSigRef.current) return;
    lastRemoteSigRef.current = sig;
    remoteNamesRef.current = new Map(visiblePeers.map((m) => [m.id, m.name]));
    const activeIds = new Set(visiblePeers.map((m) => m.id));
    for (const key of [...remotePoseRefs.current.keys()]) {
      if (!activeIds.has(key)) {
        remotePoseRefs.current.delete(key);
        remoteFadeRefs.current.delete(key);
        handBoneRefs.current.delete(key);
      }
    }
    setRemoteMembers(
      visiblePeers.map((m) => ({
        id: m.id,
        name: m.name,
        spec: resolveRemoteFigureSpec(m.figure, m.name, m.id),
      })),
    );
  }, []);

  /** Fingerabdruck des Lichts je gezeichnetem Chunk (#1842): Nachbarn ohne neues Licht werden nicht neu gebaut. */
  const lightHashRef = useRef(new Map<string, number>());
  /** Ebenso für das Fließwasser (#1848); 0 = kein Fließwasser. Ein Eintrag heißt: schon einmal gezeichnet. */
  const fluidHashRef = useRef(new Map<string, number>());
  /** Wasser-Neuberechnungen, über Bilder verteilt (höchstens 2000 Zellen je Bild). */
  const fluidQueueRef = useRef(new FluidUpdateQueue());
  /** Unsichtbare, feste Blöcke unter der Dekorschicht (K4 #1851); gehen mit jedem Mesh-Auftrag an den Worker. */
  const hideRef = useRef<readonly VoxelHideBox[]>(decorProp?.hide ?? NO_HIDE_BOXES);
  // Kenney-Stil des Geländes (K6 #1851): Bäume und Zierdekor aus dem Generator; die Kästen der Bäume kommen je Chunk beim Vernetzen.
  const gelaende = useMemo(
    () =>
      kenneyStil
        ? new GelaendeDekor(doc.seed, genOfDoc(doc), voxelBoundsFor(genOfDoc(doc), streaming), doc.deltas)
        : null,
    // Die Änderungen des Dokuments kennt `gelaende` über `noteChanges`; nur Seed, Version und Modus bauen es neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kenneyStil, doc.seed, doc.gen, streaming],
  );
  const gelaendeRef = useRef<GelaendeDekor | null>(gelaende);
  gelaendeRef.current = gelaende;
  /** Mitte und Sichtweite (Chunks) des Streamings, damit die Modelle genau die gezeichneten Spalten abdecken. */
  const [gelaendeMitte, setGelaendeMitte] = useState<{ cx: number; cz: number; r: number } | null>(null);
  /** Zählt Änderungen am Dekor (ein Stück ist gefallen), damit die Platzierungen neu berechnet werden. */
  const [gelaendeRev, setGelaendeRev] = useState(0);
  const gelaendeDecor = useMemo<KloetzchenDecor | null>(() => {
    if (!gelaende || !gelaende.available) return null;
    const b = streaming ? null : DEFAULT_VOXEL_WORLD_BOUNDS;
    if (!b && !gelaendeMitte) return null;
    const [x0, z0, x1, z1] = b
      ? [b.minCx, b.minCz, b.maxCx, b.maxCz]
      : [gelaendeMitte!.cx - gelaendeMitte!.r, gelaendeMitte!.cz - gelaendeMitte!.r, gelaendeMitte!.cx + gelaendeMitte!.r, gelaendeMitte!.cz + gelaendeMitte!.r];
    return { placements: gelaende.placementsIn(x0, z0, x1, z1), hide: NO_HIDE_BOXES, cellSize: 32 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gelaende, gelaendeMitte, gelaendeRev, streaming]);
  const decor = decorProp ?? gelaendeDecor;
  const meshChunkList = useCallback((coords: readonly ChunkCoord[], checkOnly = false) => {
    const pool = poolRef.current;
    const grid = gridRef.current;
    if (!pool) return;
    const seen = new Set<string>();
    for (const coord of coords) {
      const key = chunkKey(coord);
      if (seen.has(key)) continue;
      seen.add(key);
      const chunk = grid.getChunk(coord);
      if (!chunk) continue;
      const region = needsRegion ? collectLightRegion(coord, (c) => grid.getChunk(c), grid.bounds.minCy, grid.bounds.maxCy) : null;
      const knownLight = lightHashRef.current.get(key);
      const knownFluid = fluidHashRef.current.get(key);
      const meshedBefore = voxelWater ? knownFluid !== undefined : knownLight !== undefined;
      if (checkOnly && !meshedBefore) continue;
      // Wachsen nur nach einer Änderung, nicht beim ersten Laden eines Chunks.
      const fluidFrom = voxelWater && meshedBefore ? (grid.getFluidField(coord) ?? null) : undefined;
      pool.requestMesh(
        chunk,
        neighborSlicesOf(grid, coord),
        (meshData) => {
          if (meshData.lightHash !== undefined) lightHashRef.current.set(key, meshData.lightHash);
          if (voxelWater) {
            const before = fluidHashRef.current.get(key);
            const after = meshData.fluidHash ?? 0;
            fluidHashRef.current.set(key, after);
            gridRef.current.setFluidField(coord, meshData.fluid ?? null);
            // Anderes Wasser kann über die Chunkgrenze weiterlaufen: Nachbarn prüfen (bis nichts mehr wechselt).
            if (before !== undefined && before !== after) {
              const b = gridRef.current.bounds;
              for (let dz = -1; dz <= 1; dz += 1)
                for (let dy = -1; dy <= 1; dy += 1)
                  for (let dx = -1; dx <= 1; dx += 1) {
                    if (dx === 0 && dy === 0 && dz === 0) continue;
                    const n: ChunkCoord = [coord[0] + dx, coord[1] + dy, coord[2] + dz];
                    if (n[1] < b.minCy || n[1] > b.maxCy || !gridRef.current.getChunk(n)) continue;
                    fluidQueueRef.current.add(n);
                  }
            }
          }
          setChunkMeshes((prev) => ({
            ...prev,
            [key]: meshData,
          }));
        },
        {
          region,
          mesh: {
            light: voxelLight,
            fluid: voxelWater,
            ...(fluidFrom !== undefined ? { fluidFrom } : {}),
            ...(() => {
              const hide = [...(hideRef.current.length > 0 ? hideBoxesNear(hideRef.current, coord) : []), ...(gelaendeRef.current?.hideNear(coord) ?? [])];
              return hide.length > 0 ? { hide } : {};
            })(),
          },
          ...(checkOnly && voxelLight && knownLight !== undefined ? { unlessLightHash: knownLight } : {}),
          ...(checkOnly && voxelWater ? { unlessFluidHash: knownFluid ?? 0 } : {}),
        },
      );
    }
  }, [needsRegion, voxelLight, voxelWater]);
  // Schalter „Kenney-Stil“ (K6 #1851): ein- oder ausgeschaltet → alle gezeichneten Chunks neu bauen.
  const gelaendeGesehen = useRef(gelaende);
  useEffect(() => {
    if (gelaendeGesehen.current === gelaende) return;
    gelaendeGesehen.current = gelaende;
    meshChunkList(Object.values(chunkMeshes).map((m) => m.coord));
  }, [gelaende, meshChunkList, chunkMeshes]);
  // Schalter „Kenney-Optik“ (K4 #1851): andere Kästen → alle gezeichneten Chunks neu bauen.
  const decorHide = decorProp?.hide ?? NO_HIDE_BOXES;
  useEffect(() => {
    if (hideRef.current === decorHide) return;
    hideRef.current = decorHide;
    meshChunkList(Object.values(chunkMeshes).map((m) => m.coord));
  }, [decorHide, meshChunkList, chunkMeshes]);

  /**
   * Nach Blockänderungen: die betroffenen Chunks neu bauen und, mit Licht, die Nachbarn in Lichtreichweite prüfen.
   * Neu gebaut wird von denen nur, wessen Licht sich wirklich ändert (Abgleich im Worker über den Fingerabdruck).
   * Mit Wasser (#1848) kommen die Chunks im Umkreis von 8 Blöcken in die Warteschlange, die je Bild ein Budget abarbeitet.
   */
  const meshAfterDeltas = useCallback(
    (dirty: readonly ChunkCoord[], deltas: readonly VoxelDeltaTuple[]) => {
      // Was die Spielerin anfasst, zeigt sich wieder in Klötzchen: gefallene Stücke des Kenney-Stils neu vernetzen.
      const fallen = gelaendeRef.current?.noteDeltas(deltas) ?? [];
      if (fallen.length > 0) {
        const have = new Set(dirty.map((c) => chunkKey(c)));
        meshChunkList([...dirty, ...fallen.filter((c) => !have.has(chunkKey(c)))]);
        setGelaendeRev((r) => r + 1);
      } else meshChunkList(dirty);
      if (deltas.length === 0) return;
      const grid = gridRef.current;
      const done = new Set(dirty.map((c) => chunkKey(c)));
      if (voxelWater) {
        for (const [cx, cy, cz, idx] of deltas) {
          fluidQueueRef.current.noteChange(cx * CHUNK_SIZE + (idx & 15), cy * CHUNK_SIZE + ((idx >> 8) & 15), cz * CHUNK_SIZE + ((idx >> 4) & 15), grid.bounds, done);
        }
      }
      if (!voxelLight) return;
      const extra = new Map<string, ChunkCoord>();
      for (const [cx, cy, cz, idx] of deltas) {
        const wx = cx * CHUNK_SIZE + (idx & 15);
        const wz = cz * CHUNK_SIZE + ((idx >> 4) & 15);
        const wy = cy * CHUNK_SIZE + ((idx >> 8) & 15);
        for (const c of lightCandidateChunks(wx, wy, wz, grid.bounds)) {
          const k = chunkKey(c);
          if (!done.has(k)) extra.set(k, c);
        }
      }
      if (extra.size > 0) meshChunkList([...extra.values()], true);
    },
    [meshChunkList, voxelLight, voxelWater],
  );

  /** Je Bild: Wasser-Neuberechnungen im Budget (#1848). */
  const onFluidFrame = useCallback(() => {
    const q = fluidQueueRef.current;
    if (q.size === 0) return;
    meshChunkList(q.take(), true);
  }, [meshChunkList]);

  const rebuildFromDoc = useCallback(
    (nextDoc: KloetzchenDocument) => {
      if (gelaendeRef.current) {
        gelaendeRef.current.reset(nextDoc.deltas);
        setGelaendeRev((r) => r + 1);
      }
      // Dieselbe Landschaft liegt in einer tiefen Welt eine Chunk-Lage höher (#2230): die Figur zieht mit, sonst steckte sie im Fels.
      const lift = terrainShift(genOfDoc(nextDoc)) - terrainShift(gridRef.current.gen);
      if (lift !== 0) {
        const { pos } = charStateRef.current;
        charStateRef.current = createVoxelCharacterState([pos[0], Math.max(1, pos[1] + lift), pos[2]]);
      }
      if (streaming) {
        gridRef.current = new VoxelWorldGrid(nextDoc.seed, voxelBoundsFor(genOfDoc(nextDoc), true), nextDoc.deltas, {
          streaming: true,
          gen: genOfDoc(nextDoc),
        });
        const st = streamRef.current;
        st.cx = Number.NaN;
        st.cz = Number.NaN;
        st.queue = [];
        st.meshed.clear();
        lightHashRef.current.clear();
        fluidHashRef.current.clear();
        fluidQueueRef.current.clear();
        setChunkMeshes({});
        return;
      }
      gridRef.current = new VoxelWorldGrid(nextDoc.seed, voxelBoundsFor(genOfDoc(nextDoc), false), nextDoc.deltas, { gen: genOfDoc(nextDoc) });
      lightHashRef.current.clear();
      fluidHashRef.current.clear();
      fluidQueueRef.current.clear();
      meshChunkList(enumerateChunkCoords(gridRef.current.bounds));
    },
    [meshChunkList, streaming],
  );

  /** Chunk-Streaming (#1639): hält die Chunks um den Spieler geladen und gezeichnet, den Rest nicht. */
  const onStream = useCallback(
    (px: number, pz: number) => {
      if (!streaming) return;
      const st = streamRef.current;
      const grid = gridRef.current;
      const [cx, cz] = chunkOfPoint(px, pz);
      // Wer die Wesen rechnet, hält auch das Gelände um entfernte Mitspieler bereit (nur Daten, nichts gezeichnet).
      const others = mobsOnRef.current && transportRef.current?.isHost ? mobLink.others() : [];
      const far = others.length > 0 ? farCenters([cx, cz], others, mobLimit === MOB_LIMIT_SMALL ? FAR_CENTERS_SMALL : FAR_CENTERS_DESKTOP, viewRadiusRef.current) : [];
      const farMoved = far.length !== st.far.length || far.some((c, i) => c[0] !== st.far[i]![0] || c[1] !== st.far[i]![1]);
      if (cx !== st.cx || cz !== st.cz || farMoved) {
        st.far = far;
        st.farQueue = far.flatMap((c) => streamWanted(c[0], c[1], FAR_RADIUS, grid.bounds.maxCy));
        st.cx = cx;
        st.cz = cz;
        if (gelaendeRef.current) setGelaendeMitte({ cx, cz, r: viewRadiusRef.current });
        st.queue = streamWanted(cx, cz, viewRadiusRef.current, grid.bounds.maxCy).filter((c) => !st.meshed.has(chunkKey(c)));
        const removed = grid.evict((c) => streamKeeps(c, cx, cz, viewRadiusRef.current) || far.some((f) => streamKeeps(c, f[0], f[1], FAR_RADIUS)));
        if (removed.length > 0) {
          for (const c of removed) {
            st.meshed.delete(chunkKey(c));
            lightHashRef.current.delete(chunkKey(c));
            fluidHashRef.current.delete(chunkKey(c));
          }
          setChunkMeshes((prev) => {
            const next: Record<string, ChunkMeshData> = {};
            for (const [k, v] of Object.entries(prev)) if (st.meshed.has(k)) next[k] = v;
            return next;
          });
        }
      }
      let budget = STREAM_CHUNKS_PER_FRAME;
      // Höchstens so viele Chunks und nur so lange, wie das Bild es verträgt; mindestens einer je Takt.
      const until = performance.now() + STREAM_BUDGET_MS;
      while (budget > 0 && st.queue.length > 0 && (budget === STREAM_CHUNKS_PER_FRAME || performance.now() < until)) {
        const c = st.queue.shift()!;
        const key = chunkKey(c);
        if (st.meshed.has(key) || !streamKeeps(c, st.cx, st.cz, viewRadiusRef.current)) continue;
        // Nachbarn laden, damit die Außenflächen des Chunks richtig weggelassen werden.
        grid.ensureChunk(c);
        // Mit Licht oder Wasser braucht die Rechnung alle 26 Nachbarn (3 × 3 × 3, #1842, #1848).
        if (needsRegion) {
          for (let dz = -1; dz <= 1; dz += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) grid.ensureChunk([c[0] + dx, c[1] + dy, c[2] + dz]);
        }
        for (const n of [
          [c[0] + 1, c[1], c[2]],
          [c[0] - 1, c[1], c[2]],
          [c[0], c[1] + 1, c[2]],
          [c[0], c[1] - 1, c[2]],
          [c[0], c[1], c[2] + 1],
          [c[0], c[1], c[2] - 1],
        ] as ChunkCoord[]) {
          grid.ensureChunk(n);
        }
        st.meshed.add(key);
        chunkFetchRef.current?.want([c]);
        meshChunkList([c]);
        budget -= 1;
      }
      while (budget > 0 && st.farQueue.length > 0) {
        const c = st.farQueue.shift()!;
        if (grid.getChunk(c)) continue;
        grid.ensureChunk(c);
        chunkFetchRef.current?.want([c]);
        budget -= 1;
      }
    },
    [meshChunkList, streaming, needsRegion, mobLimit, mobLink],
  );

  // Mesher-Pool aufbauen und alle 18 Start-Chunks meshen
  useEffect(() => {
    const pool = new VoxelMesherPool({ workerCount: 2 });
    poolRef.current = pool;
    if (!streaming) meshChunkList(enumerateChunkCoords(gridRef.current.bounds));
    return () => {
      pool.dispose();
      poolRef.current = null;
    };
  }, [meshChunkList, streaming]);

  const manager = useMemo(
    () =>
      new WorldInputManager({
        padLayout: PAD_LAYOUT,
        ...(padContextRef ? { padContext: () => padContextRef.current } : {}),
        onToolStep: (dir) => {
          const n = Math.max(1, slotCountRef.current);
          onSelectSlot((selectedSlotRef.current + dir + n) % n);
        },
        onResetView: () => {
          const spawn = gridRef.current.findSpawnPoint(home[0], home[1]);
          charStateRef.current = createVoxelCharacterState([spawn[0], spawn[1], spawn[2]]);
        },
      }),
    [onSelectSlot, home, padContextRef],
  );

  // „Zurück an meinen Platz“ (D2 #1896): Knopf im Dorf (Touch, Maus, Controller) setzt die eigene Figur an den Startpunkt.
  // Der Startpunkt der Karte, nicht der gemerkte Ort: man will weg von einem Tisch, nicht hin.
  useEffect(
    () =>
      onBackToSpawn(() => {
        const at = gridRef.current.findSpawnPoint(home[0], home[1]);
        charStateRef.current = createVoxelCharacterState([at[0], at[1], at[2]]);
      }),
    [home],
  );

  useEffect(() => {
    manager.setSuspended(inputSuspended);
  }, [manager, inputSuspended]);

  const onTouchActionRef = useRef(onTouchAction);
  onTouchActionRef.current = onTouchAction;
  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.worldInput) manager.setTouchButton(action.worldInput, down);
      else if (down) onTouchActionRef.current?.(action.id);
    },
    [manager],
  );

  // Wechselt ein Daumenknopf (Schwert, Bogen, Essen …), gilt der alte als losgelassen: sein Knopf ist dann nicht mehr da.
  const thumbIds = touchActions?.map((a) => a.id).join() ?? '';
  useEffect(() => {
    if (!survival) return;
    manager.setTouchButton('primary', false);
    manager.setTouchButton('secondary', false);
  }, [manager, survival, thumbIds]);

  /** Warteschlange der Bauvorlage: Online Stapel zu 64 Blöcken (`bau`, Rate 120 Blöcke/s des Servers), allein schneller. */
  const stempelQueueRef = useRef<BauZelle[]>([]);
  const stempelStepRef = useRef<() => void>(() => undefined);
  const stempelLastBauRef = useRef(0);
  /** Laufender Vorgang der Warteschlange (Vorlage oder Bauwerkzeug, 3.E): was wirklich geändert wurde, für Rückgängig. */
  const bauOpRef = useRef<{ kind: BauVorgang; geaendert: BauAenderung[]; fremd: number } | null>(null);
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const onToolSecondaryRef = useRef(onToolSecondary);
  onToolSecondaryRef.current = onToolSecondary;
  const onBauDoneRef = useRef(onBauDone);
  onBauDoneRef.current = onBauDone;
  /** Spieltisch, Türen und Kisten mit Inhalt fasst weder Vorlage noch Bauwerkzeug an (3.E, nichts geht verloren). */
  const bauSchutzRef = useRef(bauSchutz((x, y, z) => Boolean(kistenRef.current?.hasContent(kistenKeyOf([x, y, z])))));
  const bauRead = useCallback<BauLeser>((x, y, z) => {
    const grid = gridRef.current;
    return [grid.getBlock(x, y, z), grid.getMeta(x, y, z)];
  }, []);

  /** Mehrere Zellen auf einmal setzen (Tür, Formblöcke, #1843): ein Delta allein als `delta`, mehrere als Stapel `bau`. */
  const applyCells = useCallback(
    (cells: readonly FormCell[], sieg = false): VoxelDeltaTuple[] => {
      const grid = gridRef.current;
      if (!sieg && cells.some((c) => dungeonGeschuetzt(grid, c.x, c.y, c.z))) {
        onNoticeRef.current(DUNGEON_SCHUTZ, 'info');
        return [];
      }
      const deltas: VoxelDeltaTuple[] = [];
      const dirtyAll: ChunkCoord[] = [];
      for (const c of cells) {
        const before = teilchenRef.current ? grid.getBlock(c.x, c.y, c.z) : 0;
        const res = grid.setBlock(c.x, c.y, c.z, c.block, c.meta);
        if (!res) continue;
        // Kleine Teilchen (3.H): Brösel in Blockfarbe beim Abbauen (im Spielkreislauf kommen sie schon vom Schlag), Körnchen beim Setzen.
        const fx = teilchenRef.current;
        if (fx && cells.length <= 4) {
          if (c.block === BLOCK_AIR && before !== BLOCK_AIR && !kreislauf) fx.burst([c.x, c.y, c.z], VOXEL_BLOCK_DEFS[before]?.handColor ?? '#ffffff', TEILCHEN_ABBAUEN);
          else if (c.block !== BLOCK_AIR) fx.burst([c.x, c.y, c.z], VOXEL_BLOCK_DEFS[c.block]?.handColor ?? '#ffffff', TEILCHEN_SETZEN);
        }
        deltas.push(res.delta);
        dirtyAll.push(...res.dirty);
      }
      if (deltas.length === 0) return deltas;
      meshAfterDeltas(dirtyAll, deltas);
      chunkFetchRef.current?.noteLocal(deltas);
      const actor = youIdRef.current;
      const ev: KloetzchenNetEvent =
        deltas.length === 1
          ? { type: 'delta', delta: deltas[0]!, by: actor, requiresBuildRight: true, v: blockFormatOf(docRef.current, deltas) }
          : { type: 'bau', deltas, by: actor, v: blockFormatOf(docRef.current, deltas) };
      const nextDoc = applyKloetzchenEvent(docRef.current, ev, transportRef.current?.hostMemberId ?? null);
      onDocumentChanged(nextDoc, ev);
      return deltas;
    },
    [docRef, kreislauf, meshAfterDeltas, onDocumentChanged],
  );

  // Dungeons (#2230, Etappe 6): Der Sieg wird ein Block der Welt (Siegel → Leuchtstein), und wer den letzten Raum betritt, erfährt, worum es geht.
  useEffect(() => {
    mobLink.onSieg = (plan) => {
      const [x, y, z] = plan.siegel;
      applyCells([{ x, y, z, block: dungeonSiegBlock(), meta: 0 }], true);
    };
    let last = '';
    const timer = window.setInterval(() => {
      const grid = gridRef.current;
      const o = dungeonOrt(grid.gen, charStateRef.current.pos, hashVoxelSeed(grid.seed));
      const offen = o !== null && dungeonOffen(grid, o.plan);
      const now = o?.ort === 'arena' ? `${o.plan.region.join()}:${offen ? 'offen' : survivalRef.current ? 'ueberleben' : 'friedlich'}` : '';
      if (now === last || !mobLink.world) return;
      const before = last;
      last = now;
      if (!o || now === '') return;
      if (offen) {
        if (before.startsWith(`${o.plan.region.join()}:`)) {
          onSound?.('basteln-fertig');
          onNoticeRef.current(SIEG_TEXT, 'success');
        }
      } else onNoticeRef.current((survivalRef.current ? BOSS_HINWEIS : BOSS_GRUSS)[o.plan.thema], 'info');
    }, 500);
    return () => {
      mobLink.onSieg = null;
      window.clearInterval(timer);
    };
  }, [applyCells, mobLink, onSound]);

  /** Benutzen (#1843): Tür, Zauntor oder Falltür im Blick auf- oder zumachen; schließt nie auf einer Figur. */
  const operateAtPlayer = useCallback((): boolean => {
    if (!canBuildHereRef.current) return false;
    const grid = gridRef.current;
    const pos = charStateRef.current.pos;
    const hit = computeTargetBlockForPlayer(pos, (vrAimRef.current ?? cameraTargetRef.current).yaw, (vrAimRef.current ?? cameraTargetRef.current).pitch, grid.blockQuery(), USE_REACH);
    if (hit && isContainerBlock(hit.blockId)) {
      // Kiste: Fenster mit Beutel und Inhalt öffnen (3.C); der Inhalt liegt im Dokument bzw. beim Raumleiter.
      const dungeon = dungeonTruhe(grid.gen, hit.blockPos, hashVoxelSeed(grid.seed));
      if (dungeon && !dungeonOffen(grid, dungeon)) {
        onNotice(truheZu(dungeon.thema, survivalRef.current), 'info');
        return true;
      }
      // Nest in einer tiefen Welt: Die Kiste geht erst auf, wenn es rundum hell ist.
      if (nestIsDark(grid, hit.blockPos) && !loadFunde().includes(fundKey(grid.seed, hit.blockPos))) {
        onNotice(NEST_DARK_NOTICE, 'info');
        return true;
      }
      kistenRef.current?.open(kistenKeyOf(hit.blockPos));
      return true;
    }
    const oven = hit ? ofenArtOfBlock(hit.blockId) : null;
    if (hit && oven) {
      kistenRef.current?.openOven(kistenKeyOf(hit.blockPos), oven);
      return true;
    }
    if (hit && hit.blockId === BLOCK_WERKBANK && onWorkbench(kistenKeyOf(hit.blockPos))) return true;
    if (!hit || !(isUsableBlock(hit.blockId) || isSignBlock(hit.blockId))) return false;
    if (isSignBlock(hit.blockId) && dungeonGeschuetzt(grid, hit.blockPos[0], hit.blockPos[1], hit.blockPos[2])) {
      const plan = dungeonZelle(hit.blockPos[0], hit.blockPos[1], hit.blockPos[2], hashVoxelSeed(grid.seed))?.plan;
      if (plan) onNotice(schildHinweis(plan.thema), 'info');
      return true;
    }
    const bodies: (readonly [number, number, number])[] = [[pos[0], pos[1], pos[2]]];
    for (const ref of remotePoseRefs.current.values()) {
      const p = ref.current?.pos;
      if (p) bodies.push([p[0], p[1], p[2]]);
    }
    const plan = planUse(grid, hit.blockPos[0], hit.blockPos[1], hit.blockPos[2], bodies);
    if (!plan) return false;
    if (!plan.ok) {
      onNotice(plan.reason, 'warning');
      return true;
    }
    if (applyCells(plan.cells).length > 0) {
      // Tür, Zauntor und Falltür klingen beim Öffnen und Schließen; Schilder behalten den bisherigen Klang.
      const tuer = isUsableBlock(hit.blockId) && !isSignBlock(hit.blockId);
      onSound?.(tuer ? tuerKlangOf(metaOpen(plan.cells[0]?.meta ?? 0)) : 'stein-setzen');
    }
    return true;
  }, [applyCells, onNotice, onSound, onWorkbench]);

  /** „Benutzen“ mit liegender Beute im Blick: hebt sie auf, auch wenn man nicht daneben steht. */
  const grabLoot = useCallback((): boolean => {
    const items = kreislauf?.items;
    return Boolean(items?.aimed && items.view.grab(items.aimed.data.id, { now: performance.now(), viewer: items.viewer(), player: charStateRef.current.pos }));
  }, [kreislauf]);

  /**
   * Wasser-Eimer (3.W2) mit „Benutzen“: leer auf eine Wasserquelle gezielt nimmt sie auf, voll auf einen freien Platz gezielt
   * gießt sie aus. Nur mit Spielkreislauf (der Eimer liegt im Beutel) und mit Bau-Recht, denn beides ändert Blöcke.
   */
  const bucketAtPlayer = useCallback((): boolean => {
    if (!kreislauf || !canBuildHereRef.current) return false;
    const state = kreislauf.stateRef.current;
    const hasEmpty = countOf(state.beutel, 'eimer') > 0;
    const hasFull = countOf(state.beutel, 'eimer-wasser') > 0;
    if (!hasEmpty && !hasFull) return false;
    const grid = gridRef.current;
    const pos = charStateRef.current.pos;
    const { yaw, pitch } = vrAimRef.current ?? cameraTargetRef.current;
    const query = grid.blockQuery();
    const source = hasEmpty ? aimWaterSource(query, pos, yaw, pitch) : null;
    let plan = source ? planBucketFill(grid, source) : null;
    if (!plan && hasFull) {
      const bodies: (readonly [number, number, number])[] = [[pos[0], pos[1], pos[2]]];
      for (const ref of remotePoseRefs.current.values()) {
        const p = ref.current?.pos;
        if (p) bodies.push([p[0], p[1], p[2]]);
      }
      plan = planBucketPour(grid, aimPourCell(query, pos, yaw, pitch), bodies);
    }
    if (!plan) {
      onNotice(BUCKET_NOTICE_NO_WATER, 'warning');
      return true;
    }
    if (!plan.ok) {
      onNotice(plan.reason, 'warning');
      return true;
    }
    const next = swapBucket(state, plan.to);
    if (!next || applyCells(plan.cells).length === 0) return true;
    kreislauf.onChange(next);
    onNotice(plan.to === 'eimer-wasser' ? BUCKET_NOTICE_FILLED : BUCKET_NOTICE_POURED, 'success');
    onSound?.('stein-setzen');
    return true;
  }, [applyCells, kreislauf, onNotice, onSound]);

  const erzFolgeRef = useRef(new ErzFolge());
  const interactAtPlayer = useCallback(
    (kind: 'break' | 'place', force = false, target: ReturnType<typeof raycastVoxel> = null) => {
      if (kreislauf && kind === 'break' && !force) {
        // Im Spielkreislauf ist Abbauen ein Schlag im Rhythmus; der Bruch kommt aus der Bühne.
        kreislauf.tapRef.current = true;
        return;
      }
      if (!canBuildHereRef.current) {
        onNotice(lobbyRef.current ? 'Im Dorf wird nicht gebaut – hier trifft man sich.' : 'Nur die Tischleitung darf gerade bauen.', 'warning');
        return;
      }
      const grid = gridRef.current;
      const pos = charStateRef.current.pos;
      const { yaw, pitch } = vrAimRef.current ?? cameraTargetRef.current;

      if (kind === 'break') {
        const hit = target ?? computeTargetBlockForPlayer(pos, yaw, pitch, grid.blockQuery());
        if (!hit) {
          onNotice('Kein Block in Reichweite.', 'warning');
          return;
        }
        if (hit.blockId === BLOCK_TABLE) {
          onNotice('Der Spieltisch bleibt stehen.', 'warning');
          return;
        }
        const [bx, by, bz] = hit.blockPos;
        const fullNotice = canKeepContent(hit.blockId) ? (kistenRef.current?.fullNotice(kistenKeyOf(hit.blockPos), hit.blockId) ?? null) : null;
        if (fullNotice) {
          onNotice(fullNotice, 'warning');
          return;
        }
        // Eine Tür geht ganz: die zweite Hälfte wird mit Luft (ein Fund für die ganze Tür, #1843).
        const extras = planBreakExtras(grid, bx, by, bz);
        const deltas = applyCells([{ x: bx, y: by, z: bz, block: BLOCK_AIR, meta: 0 }, ...extras]);
        if (deltas.length === 0) return;
        if (kreislauf) {
          const drops = dropsOf(hit.blockId, hit.blockPos, survivalRef.current);
          if (drops.length > 0) {
            // Öfen (#1802) gehen immer direkt in den Beutel (`NUR_IM_BEUTEL`).
            if (kreislauf.items && !drops.some((d) => NUR_IM_BEUTEL.includes(d.item))) {
              // Die Beute fällt zu Boden; gemeldet wird sie beim Aufheben.
              kreislauf.items.drop(drops, [bx + 0.5, by + 0.5, bz + 0.5]);
            } else {
              kreislauf.onChange(collectDrops(kreislauf.stateRef.current, drops));
              onNotice(`Gefunden: ${drops.map((d) => `${d.count}× ${ITEM_NAMES[d.item]}`).join(', ')}`, 'success');
            }
          }
        }
        const blockKey = getVoxelBlockDef(hit.blockId).key;
        onSound?.(abbauKlangOf(blockKey, 'bruch'), { rate: erzFolgeRef.current.bruch(blockKey, performance.now()) });
        onGameEvent?.(gameEventName('mined', itemOfBlock(hit.blockId)));
        return;
      }

      // Großbauen (3.E, #1845): „Setzen“ setzt eine Ecke des Rahmens bzw. das Ziel der Kopie, baut selbst nichts.
      if (toolModeRef.current && onToolSecondaryRef.current) {
        onToolSecondaryRef.current();
        return;
      }
      // Rechtsklick auf Tür, Zauntor oder Falltür benutzt sie, statt davor zu bauen (#1843).
      if (!vorlagenWahl.vorlage && operateAtPlayer()) return;

      const targetCell = findSafeFallbackPlaceCell(grid, pos, yaw, pitch);
      if (!targetCell) {
        onNotice('Hier ist kein freier Bauplatz.', 'warning');
        return;
      }
      if (vorlagenWahl.vorlage) {
        // Bauvorlage: Blöcke von unten nach oben in die Warteschlange, die Bühne setzt sie nach und nach
        if (stempelQueueRef.current.length > 0) {
          onNotice('Die letzte Vorlage wird noch gebaut.', 'warning');
          return;
        }
        stempelQueueRef.current = vorlageInWelt(vorlagenWahl.vorlage, vorlagenWahl.viertel, targetCell[0], targetCell[1], targetCell[2]);
        bauOpRef.current = { kind: 'neu', geaendert: [], fremd: 0 };
        onNotice(`Baue: ${vorlagenWahl.vorlage.name}`);
        onSound?.('stein-setzen');
        onGameEvent?.('placed');
        return;
      }
      // Leerer Platz der Leiste: nichts in der Hand, also wird nichts gesetzt.
      if (!placeRef.current.item) return;
      const chosenId = facingBlock(placeRef.current.blockId, yaw);
      const itemKey = kreislauf ? placeRef.current.item : null;
      if (itemKey && ITEM_BLOCK[itemKey] === undefined) {
        onNotice(`${ITEM_NAMES[itemKey]} kann man nicht setzen.`, 'warning');
        return;
      }
      if (kreislauf && itemKey && countOf(kreislauf.stateRef.current.beutel, itemKey) < 1) {
        onNotice(`Kein ${ITEM_NAMES[itemKey]} im Beutel – schürfe oder bastle erst welches.`, 'warning');
        return;
      }
      // Formblöcke richten sich nach Blick und Trefferhöhe aus; eine Tür braucht zwei freie Zellen (#1843).
      const aim = computeTargetBlockForPlayer(pos, yaw, pitch, grid.blockQuery());
      const aimFits = aim && aim.placePos[0] === targetCell[0] && aim.placePos[1] === targetCell[1] && aim.placePos[2] === targetCell[2];
      const plan = planPlacement(grid, targetCell, chosenId, yaw, aimFits ? aim : null);
      if (!plan.ok) {
        onNotice(plan.reason, 'warning');
        return;
      }
      if (plan.cells.some((c) => wouldBlockOverlapPlayer(c.x, c.y, c.z, pos))) {
        onNotice('Hier ist kein freier Bauplatz.', 'warning');
        return;
      }
      if (applyCells(plan.cells).length === 0) return;
      if (kreislauf && itemKey) {
        const next = placeFromBeutel(kreislauf.stateRef.current, itemKey);
        if (next) kreislauf.onChange(next);
      }
      onSound?.(setzKlangOf(getVoxelBlockDef(chosenId).key));
      onGameEvent?.('placed');
    },
    [applyCells, kreislauf, onGameEvent, onNotice, onSound, operateAtPlayer],
  );

  // Highfive und Gruppe (#1870/#1871): der Zustandsautomat `Zusammen` liefert Wirkungen, die Bühne führt sie aus.
  const isHiddenId = useCallback((id: string) => {
    const m = latestRoomRef.current?.members.find((x) => x.id === id);
    return isHiddenFor(hiddenRef.current, { id, hiddenUntil: m?.hiddenUntil ?? null }, Date.now());
  }, []);
  const socialCtx = useCallback(
    (): SocialCtx => ({
      now: Date.now(),
      own: youIdRef.current,
      hidden: isHiddenId,
      calm: calmRef.current,
      distance: (id) => {
        const there = remotePoseRefs.current.get(id)?.current?.pos;
        const here = playerPoseRef.current.pos;
        return there ? Math.hypot(there[0] - here[0], there[2] - here[2]) : null;
      },
      name: (id) => remoteNamesRef.current.get(id) ?? 'Jemand',
    }),
    [isHiddenId],
  );
  const runSocial = useCallback((effects: readonly Effect[]) => {
    for (const e of effects) {
      if (e.kind === 'send') transportRef.current?.sendEventTo(e.event.to, e.event);
      else if (e.kind === 'gesture') {
        ownEmoteRef.current = { action: e.action, until: Date.now() + e.ms };
        // Überleben (Etappe 3): Ein Highfive, dem beide zugestimmt haben, macht beiden Mut – jedes Gerät nur für sich.
        if (e.action === HIGHFIVE_ACTION && nightRunRef.current?.cheer()) {
          onVitalsRef.current?.();
          onNoticeRef.current(`Zusammen seid ihr mutiger: +${MUT_HIGHFIVE} Mut!`, 'success');
        }
      }
      else onNoticeRef.current(e.text, 'info');
    }
    onSocialChangeRef.current?.();
  }, []);
  const socialInvite = useCallback(
    (run: (z: Zusammen, c: SocialCtx) => { ok: boolean; reason?: string; effects?: readonly Effect[] }) => {
      const r = run(zusammenRef.current, socialCtx());
      if (r.ok) runSocial(r.effects ?? []);
      else onNoticeRef.current(r.reason ?? 'Das geht gerade nicht.', 'warning');
    },
    [runSocial, socialCtx],
  );
  const socialActions = useMemo<KloetzchenActions['social']>(
    () => ({
      highfive: (id) => socialInvite((z, c) => z.inviteHighfive(id, c)),
      highfiveNearest: () =>
        socialInvite((z, c) => {
          const ids = [...remotePoseRefs.current.keys()];
          const id = z.nearest(ids, c);
          return id ? z.inviteHighfive(id, c) : { ok: false, reason: 'Niemand ist nah genug für ein Highfive (3 Schritte).' };
        }),
      acceptHighfive: (id) => runSocial(zusammenRef.current.acceptHighfive(id, socialCtx())),
      inviteGroup: (id) => socialInvite((z, c) => z.inviteGroup(id, c)),
      acceptGroup: (id) => runSocial(zusammenRef.current.acceptGroup(id, socialCtx())),
      leaveGroup: () => runSocial(zusammenRef.current.leaveGroup(socialCtx())),
      offerRoom: (code, key) => runSocial(zusammenRef.current.offerRoom(code, socialCtx(), key)),
    }),
    [runSocial, socialCtx, socialInvite],
  );
  // Mitnehmen an der Hand (#2064): `GrabLink` führt Einladung, Zustimmung und Loslassen; die Bühne liefert Lagen und Netz.
  const ownGrab = useMemo(() => new GrabLink(() => ({ publicWorld: true, groupOf: () => null })), []);
  const grabLink = grabProp ?? ownGrab;
  const grabRef = useRef(grabLink);
  grabRef.current = grabLink;
  const grabEnv = useCallback(
    (): GrabEnv => ({
      now: Date.now(),
      own: youIdRef.current,
      pos: (id) => (id === youIdRef.current ? playerPoseRef.current.pos : (remotePoseRefs.current.get(id)?.current?.pos ?? null)),
      yaw: (id) => (id === youIdRef.current ? playerPoseRef.current.yaw : (remotePoseRefs.current.get(id)?.current?.yaw ?? null)),
      hidden: isHiddenId,
      calm: calmRef.current,
    }),
    [isHiddenId],
  );
  const runGrab = useCallback((effects: readonly GrabEffect[]) => {
    for (const e of effects) {
      if (e.kind === 'send') transportRef.current?.sendEventTo(e.event.to, e.event);
      else onNoticeRef.current(grabNoticeText(e.key, remoteNamesRef.current.get(e.who) ?? 'Jemand'), 'info');
    }
    onSocialChangeRef.current?.();
  }, []);
  const grabActions = useMemo<KloetzchenActions['grab']>(() => {
    const fail = (why: Parameters<typeof grabWhyText>[0]) => onNoticeRef.current(grabWhyText(why), 'warning');
    const invite = (id: string) => {
      const r = grabRef.current.invite(id, grabEnv());
      if (r.ok) runGrab(r.effects);
      else fail(r.why);
    };
    return {
      invite,
      inviteNearest: () => {
        const env = grabEnv();
        const me = env.pos(env.own);
        let best: string | null = null;
        let bestD = GRAB_REACH;
        for (const id of remotePoseRefs.current.keys()) {
          const p = env.pos(id);
          if (!me || !p || isHiddenId(id)) continue;
          const d = Math.hypot(p[0] - me[0], p[2] - me[2]);
          if (d <= bestD) {
            best = id;
            bestD = d;
          }
        }
        if (best) invite(best);
        else fail('far');
      },
      accept: (id) => {
        const r = grabRef.current.accept(id, grabEnv());
        if (r.ok) runGrab(r.effects);
        else {
          fail(r.why);
          onSocialChangeRef.current?.();
        }
      },
      decline: (id) => runGrab(grabRef.current.decline(id, grabEnv())),
      release: () => runGrab(grabRef.current.release(grabEnv())),
    };
  }, [grabEnv, isHiddenId, runGrab]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const env = grabEnv();
      runGrab(grabRef.current.tick(env));
      const pose = grabRef.current.followPose(env);
      grabFollowRef.current = pose ? { x: pose.pos[0], z: pose.pos[2] } : null;
    }, 200);
    return () => {
      window.clearInterval(timer);
      grabFollowRef.current = null;
      if (grabRef.current.grip(youIdRef.current) || grabRef.current.outgoing().length > 0) runGrab(grabRef.current.release(grabEnv()));
    };
  }, [grabEnv, runGrab]);
  /** Zielmarke am Boden vor einer Person (nur Lage, nie Text). */
  const markPoint = useCallback(
    (memberId: string, pose: { pos: readonly [number, number, number]; yaw: number } | undefined) => {
      if (!pose) return;
      const grid = gridRef.current;
      const t = pointTarget([pose.pos[0], pose.pos[1], pose.pos[2]], pose.yaw, (x, y, z) => grid.getBlock(x, y, z) !== BLOCK_AIR);
      pointMarks.add({ memberId, ...t, at: Date.now() });
    },
    [pointMarks],
  );
  // Raumwechsel und Zeit: wer nicht mehr da ist, scheidet aus der Gruppe aus; Abgelaufenes verschwindet.
  useEffect(() => {
    const room = roomState?.room ?? null;
    if (!you || !room) return;
    const present = new Set(room.members.filter((m) => m.connected && Boolean(m.world)).map((m) => m.id));
    const fx = zusammenRef.current.sync(present, socialCtx());
    if (fx.length > 0) runSocial(fx);
  }, [roomState?.room, you, runSocial, socialCtx]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (zusammenRef.current.expire(Date.now())) onSocialChangeRef.current?.();
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  /** Sitzplätze (L5 #1872): benutzbar sind Plätze mit bekannter Geländehöhe, die kein anderer Sitzender belegt. */
  const sitzenActions = useMemo<KloetzchenActions['sitzen']>(() => {
    const belegt = (): Set<string> => {
      const out = new Set<string>(sitzKarteRef.current.fehlt);
      for (const ref of remotePoseRefs.current.values()) {
        const p = ref.current;
        if (!p || p.action !== 'sitzen') continue;
        const s = sitzAn(p.pos[0], p.pos[2]);
        if (s) out.add(s.id);
      }
      return out;
    };
    const naechster = (x: number, z: number): Sitz | null => {
      if (!platzOn) return null;
      const karte = sitzKarteRef.current;
      const frei = belegt();
      const s = naechsterSitz(x, z, frei);
      return s && karte.hoehe.has(s.id) ? s : null;
    };
    return {
      naechster,
      sitzt: () => sitRef.current !== null && !sitRef.current.angeln,
      umschalten: () => {
        if (sitRef.current) {
          sitRef.current = null;
          onSitChangeRef.current?.(false);
          return;
        }
        const pos = playerPoseRef.current.pos;
        const s = naechster(pos[0], pos[2]);
        const y = s ? sitzKarteRef.current.hoehe.get(s.id) : undefined;
        if (!s || y === undefined) return;
        manager.stopAutoRun();
        sitRef.current = { id: s.id, x: s.x, y, z: s.z, yaw: s.yaw, angekommen: false };
        onSitChangeRef.current?.(true);
      },
      tafelAnzahl: () =>
        tafelAnzahl(
          playerPoseRef.current.pos,
          [...remotePoseRefs.current].flatMap(([id, ref]) => (ref.current ? [{ id, pos: ref.current.pos }] : [])),
          isHiddenId,
        ),
    };
  }, [isHiddenId, platzOn]);

  /** Angeln (#1944): an die Stelle treten, auswerfen, einholen; Bewegung beendet es wie das Aufstehen vom Sitz. */
  const angelnActions = useMemo<KloetzchenActions['angeln']>(() => {
    const besetzt = (): Set<string> => {
      const out = new Set<string>(angelKarteRef.current.fehlt);
      for (const ref of remotePoseRefs.current.values()) {
        const p = ref.current;
        if (!p || p.action === 'sitzen') continue;
        const st = stelleAn(p.pos[0], p.pos[2]);
        if (st) out.add(st.id);
      }
      return out;
    };
    const naechste = (x: number, z: number): Angelstelle | null => {
      if (!angelnOn || sitRef.current) return null;
      const st = naechsteStelle(x, z, besetzt());
      return st && angelKarteRef.current.stand.has(st.id) ? st : null;
    };
    const beenden = (): void => {
      if (!angelRef.current) return;
      angelRef.current = null;
      sitRef.current = null;
      onAngelChangeRef.current?.(null, null);
    };
    return {
      naechste,
      aktiv: () => angelRef.current !== null,
      beenden,
      behandeln: () => {
        const lauf = angelRef.current;
        const jetzt = Date.now();
        if (lauf) {
          if (angelAktion(angelPhase(lauf, jetzt)) === 'auswerfen') {
            angelRef.current = angelAuswerfen(lauf, jetzt);
            sendEmoteRef.current('angeln');
            onSound?.('angeln-wurf');
          } else {
            const r = angelEinholen(lauf, jetzt);
            angelRef.current = r.lauf;
            // Der Fang ist nur ein Jubel-Emote: kein Zählen, kein Beutel, keine Wertung.
            if (r.fang) {
              sendEmoteRef.current('jubeln');
              onSound?.('angeln-fang');
            }
          }
          onAngelChangeRef.current?.(angelPhase(angelRef.current!, jetzt), angelRef.current!.stelle);
          return true;
        }
        if (sitRef.current) return false;
        const pos = playerPoseRef.current.pos;
        // Ein Sitz in Reichweite geht vor (gleiche Taste).
        if (naechsterSitz(pos[0], pos[2])) return false;
        const st = naechste(pos[0], pos[2]);
        const stand = st ? angelKarteRef.current.stand.get(st.id) : undefined;
        if (!st || stand === undefined) return false;
        manager.stopAutoRun();
        sitRef.current = { id: st.id, x: st.x, y: stand, z: st.z, yaw: st.yaw, angekommen: false, angeln: true };
        angelRef.current = angelnStart(st.id);
        onAngelChangeRef.current?.('bereit', st.id);
        return true;
      },
    };
  }, [angelnOn, onSound]);

  const sendEmoteRef = useRef<(id: string) => void>(() => undefined);

  /** Parcours (#2047): Meldungen von Start, Ziel und Abbruch sowie die Anzeige für das Ereignisband (höchstens einmal je Sekunde). */
  const parcoursSteuer = useMemo(() => {
    if (!parcoursOn) return null;
    const melden = (jetzt: number): void => {
      const a = parcoursAnsicht(parcoursLaufRef.current, jetzt, parcoursErgebnisRef.current);
      const key = parcoursAnsichtKey(a);
      if (key === parcoursAnsichtKeyRef.current) return;
      parcoursAnsichtKeyRef.current = key;
      onParcoursChangeRef.current?.(a);
    };
    return {
      lauf: parcoursLaufRef,
      karte: parcoursKarteRef,
      onAnsicht: melden,
      onEreignis: (ereignis: ParcoursEreignis, lauf: ParcoursLauf, jetzt: number): void => {
        if (ereignis === 'ziel' && lauf.zeitMs !== null) {
          // Nur die eigene Zeit, die eigenen Sterne und die eigene Bestzeit auf diesem Gerät; das Ziel wird nicht gemeldet.
          const sterne = parcoursSterne(lauf.zeitMs);
          const vorher = loadBestBook()[BESTZEIT_KEY]?.ms ?? null;
          const update = saveBestTime(BESTZEIT_KEY, lauf.zeitMs, sterne);
          parcoursErgebnisRef.current = parcoursErgebnisText(lauf.zeitMs, sterne, vorher, update.newBest && vorher !== null);
          sendEmoteRef.current('jubeln');
          // Bleibt bewusst ohne Kenney-Jingle: Cornelius hat `parcours-ziel` gewählt, beides zugleich wäre doppelt.
          onSound?.('parcours-ziel');
        } else if (ereignis === 'start') {
          parcoursErgebnisRef.current = null;
          onSound?.('parcours-start');
        }
        melden(jetzt);
      },
    };
  }, [parcoursOn, onSound]);
  const sendPhraseRef = useRef<(id: number) => void>(() => undefined);

  /** Raumleitung bzw. allein (3.G): Wunsch an ein Tier anwenden, neuer Stand ins Dokument und an alle im Raum. */
  const applyTierHere = useCallback(
    (ev: TierEvent) => {
      const doc = docRef.current;
      const r = applyTierAction(doc.tiere, ev, doc.seed);
      if (r.ok && r.kind !== 'freut-sich') {
        const { tiere: _old, ...rest } = doc;
        void _old;
        onDocumentChanged({ ...rest, rev: doc.rev + 1, ...tiereField(r.state) }, { type: 'tiere', state: r.state, by: youIdRef.current });
      }
      return r;
    },
    [docRef, onDocumentChanged],
  );
  receiveTierRef.current = (ev) => void applyTierHere(ev);
  const bewohnerTalkRef = useRef(0);

  /** Absteigen (Reiten 3.G): Figur neben das Tier stellen, Tier wieder frei laufen lassen; bei `frei` ist das Tier schon weg. */
  const endRide = useCallback(
    (why: 'ab' | 'frei') => {
      const r = life.riding;
      if (!r) return;
      const a = life.herd.get(r.animal);
      life.riding = null;
      life.herd.ridden = null;
      if (a && why === 'ab') {
        const to = dismountPosition([a.x, a.y, a.z], playerPoseRef.current.yaw);
        charStateRef.current = createVoxelCharacterState([to[0], to[1] + 0.05, to[2]]);
      }
      onRideChangeRef.current?.(null);
      onNotice(why === 'ab' ? rideText('ab', { kind: r.kind, ...(docRef.current.tiere?.tamed[r.animal]?.name !== undefined ? { name: docRef.current.tiere!.tamed[r.animal]!.name } : {}) }) : 'Dein Tier ist nicht mehr bei dir – du stehst wieder.', 'info');
    },
    [docRef, life, onNotice],
  );

  /** Tiere und Bewohner (3.G, #1846): Füttern, Folgen, Bleiben, Name, Freilassen, Streicheln; Reden, Tauschen, Abgeben. */
  const lifeAction = useCallback(
    (act: KloetzchenLifeAction) => {
      const me = youIdRef.current;
      if (act.kind === 'tier' && act.action === 'absteigen') {
        endRide('ab');
        return;
      }
      if (act.kind === 'tier') {
        const a = life.visible.find((x) => x.id === act.id) ?? life.herd.get(act.id);
        if (!a) {
          onNotice('Das Tier ist weitergelaufen.', 'info');
          return;
        }
        const tamed = docRef.current.tiere?.tamed[act.id];
        if (act.action === 'aufsteigen') {
          const r = tryMount(docRef.current.tiere, life.riding, act.id, me, charStateRef.current.pos, [a.x, a.y, a.z]);
          if (!r.ok) {
            onNotice(r.reason, 'warning');
            return;
          }
          sitRef.current = null;
          onSitChangeRef.current?.(false);
          life.riding = r.riding;
          life.herd.ridden = act.id;
          onRideChangeRef.current?.(r.riding.kind);
          onNotice(rideText('auf', { kind: a.kind, ...(tamed ? { name: tamed.name } : {}) }), 'success');
          return;
        }
        if (act.action === 'absteigen') return;
        if (act.action === 'streicheln') {
          playerPoseRef.current.action = 'zeigen';
          onNotice(`${tamed ? tamedName(tamed) : animalKindName(a.kind)} freut sich über das Streicheln.`, 'success');
          return;
        }
        // Futter kommt aus dem Beutel (Spielkreislauf); ohne Beutel pflückt die Figur es vom Wegesrand.
        let food: ItemKey | null = null;
        if (act.action === 'fuettern' && kreislauf && !tamed) {
          food = foodOf(a.kind).find((it) => countOf(kreislauf.stateRef.current.beutel, it) > 0) ?? null;
          if (!food) {
            onNotice(`${animalKindName(a.kind)} mag ${foodOf(a.kind).map((i) => ITEM_NAMES[i]).join(' oder ')} – davon ist gerade nichts im Beutel.`, 'info');
            return;
          }
        }
        const ev: TierEvent = {
          type: 'tier',
          id: act.id,
          action: act.action,
          at: [Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100, Math.round(a.z * 100) / 100],
          ...(act.name !== undefined ? { name: act.name } : {}),
          by: me,
        };
        const transport = transportRef.current;
        const host = transport?.hostMemberId ?? null;
        const local = !transport || transport.isHost || host === null;
        // Gast: Vorhersage für die Anzeige, entscheiden tut die Raumleitung.
        const r = local ? applyTierHere(ev) : applyTierAction(docRef.current.tiere, ev, docRef.current.seed);
        if (r.ok && !local && host) transport!.sendEventTo(host, ev);
        if (r.ok && food && kreislauf) {
          const st = kreislauf.stateRef.current;
          kreislauf.onChange(withBeutel(st, { ...st.beutel, [food]: countOf(st.beutel, food) - 1 }));
        }
        if (r.ok && act.action === 'fuettern') playerPoseRef.current.action = 'zeigen';
        const name = r.ok ? (r.state.tamed[act.id]?.name ?? tamed?.name) : tamed?.name;
        onNotice(tierResultText(r, { kind: a.kind, ...(name !== undefined ? { name } : {}) }), r.ok ? 'success' : 'warning');
        return;
      }
      const b = bewohnerById(act.id);
      if (!b) return;
      if (act.action === 'reden') {
        onNotice(`${b.name}: „${bewohnerLine(b, bewohnerTalkRef.current)}“`, 'info');
        bewohnerTalkRef.current += 1;
        onGameEvent?.(bewohnerEventName(b));
        return;
      }
      if (!kreislauf) {
        onNotice('Tauschen und Abgeben gehen mit dem Beutel (Spielkreislauf).', 'info');
        return;
      }
      if (act.action === 'abgeben') {
        const r = gibAuftrag(kreislauf.stateRef.current, b.task, ITEM_NAMES);
        if (!r.ok) {
          onNotice(r.reason, 'warning');
          return;
        }
        kreislauf.onChange(r.state);
        onGameEvent?.(bewohnerEventName(b, b.task));
        onNotice(`${b.name}: „${b.task.thanks}“`, 'success');
        return;
      }
      if (act.action !== 'tauschen') return;
      const trade = b.trades.find((t) => t.id === act.trade);
      if (!trade) return;
      const r = tausche(kreislauf.stateRef.current, trade, ITEM_NAMES);
      if (!r.ok) {
        onNotice(r.reason, 'warning');
        return;
      }
      kreislauf.onChange(r.state);
      onNotice(`Getauscht: ${trade.get.count}× ${ITEM_NAMES[trade.get.item]}.`, 'success');
    },
    [applyTierHere, docRef, endRide, kreislauf, life, onGameEvent, onNotice],
  );

  useEffect(() => {
    actionTriggerRef.current = {
      mapSource: () => ({ grid: gridRef.current, radius: viewRadiusRef.current, pos: playerPoseRef.current.pos, yaw: cameraTargetRef.current.yaw, animals: life.visible }),
      bau: {
        aim: () => {
          const grid = gridRef.current;
          const pos = charStateRef.current.pos;
          const { yaw, pitch } = vrAimRef.current ?? cameraTargetRef.current;
          const hit = computeTargetBlockForPlayer(pos, yaw, pitch, grid.blockQuery());
          if (!hit) {
            // Ohne Block im Blick: die freie Zelle vor der Figur (wie beim Setzen), damit Ecken auch in der Luft gehen.
            const cell = findSafeFallbackPlaceCell(grid, pos, yaw, pitch);
            if (!cell) return null;
            return { block: [cell[0], cell[1], cell[2]], place: [cell[0], cell[1], cell[2]], blockId: grid.getBlock(cell[0], cell[1], cell[2]), yaw };
          }
          const b = hit.blockPos;
          const p = hit.placePos;
          return { block: [b[0], b[1], b[2]], place: [p[0], p[1], p[2]], blockId: hit.blockId, yaw };
        },
        read: bauRead,
        hasContent: (x, y, z) => Boolean(kistenRef.current?.hasContent(kistenKeyOf([x, y, z]))),
        run: (cells, kind) => {
          if (stempelQueueRef.current.length > 0) return false;
          if (!canBuildHereRef.current) return false;
          if (cells.length === 0) {
            onBauDoneRef.current?.(kind, [], 0);
            return true;
          }
          stempelQueueRef.current = [...cells];
          bauOpRef.current = { kind, geaendert: [], fremd: 0 };
          if (cells.length > 0) onSound?.('stein-setzen');
          return true;
        },
        busy: () => stempelQueueRef.current.length > 0,
      },
      emote: (id) => sendEmoteRef.current(id),
      phrase: (id) => sendPhraseRef.current(id),
      social: socialActions,
      grab: grabActions,
      sitzen: sitzenActions,
      angeln: angelnActions,
      interact: (kind) => {
        if (kind === 'break') playerPoseRef.current.action = 'werfen';
        else playerPoseRef.current.action = 'zeigen';
        interactAtPlayer(kind);
      },
      use: () => {
        if (!operateAtPlayer() && !grabLoot() && !bucketAtPlayer()) onNotice('Schau auf eine Tür, ein Zauntor, eine Falltür, ein Schild, liegende Beute oder mit dem Eimer aufs Wasser.', 'warning');
      },
      life: lifeAction,
      snapTurn: (dir) => {
        onYawBumpRef.current?.(dir * (Math.PI / 6));
      },
      rebuildFromDoc,
      adoptWorld: (nextDoc) => {
        rebuildFromDoc(nextDoc);
        chunkFetchRef.current?.reset();
      },
    };
    return () => {
      actionTriggerRef.current = null;
    };
  }, [actionTriggerRef, bauRead, interactAtPlayer, lifeAction, onNotice, onSound, rebuildFromDoc, operateAtPlayer, grabLoot, bucketAtPlayer, sitzenActions, angelnActions, socialActions, grabActions]);

  stempelStepRef.current = () => {
    const queue = stempelQueueRef.current;
    if (queue.length === 0) return;
    const online = Boolean(transportRef.current);
    const now = Date.now();
    // Online ein Stapel zu 64 Blöcken (`bau`) im erlaubten Tempo (120 Blöcke/s), allein bis zu 60 je Schritt.
    if (online && now - stempelLastBauRef.current < STEMPEL_BAU_INTERVAL_MS) return;
    const grid = gridRef.current;
    const budget = online ? KLOETZCHEN_BAU_MAX : 60;
    const batch: VoxelDeltaTuple[] = [];
    const dirtyAll: ChunkCoord[] = [];
    const op = bauOpRef.current;
    for (let n = 0; n < budget && queue.length > 0; n += 1) {
      const next = queue.shift()!;
      // Gleiche Regeln wie `wendeBauZellenAn`: nur, was noch erwartet aussieht und nicht geschützt ist (3.E).
      const r = bauZelleSetzen(next, bauRead, (x, y, z, block, meta) => {
        const res = grid.setBlock(x, y, z, block, meta);
        if (!res) return false;
        dirtyAll.push(...res.dirty);
        batch.push(res.delta);
        return true;
      }, { geschuetzt: (x, y, z, block) => bauSchutzRef.current(x, y, z, block) || dungeonGeschuetzt(grid, x, y, z) });
      if (r === 'fremd') {
        if (op) op.fremd += 1;
      } else if (r && op) op.geaendert.push(r);
    }
    if (batch.length > 0) {
      stempelLastBauRef.current = now;
      meshAfterDeltas(dirtyAll, batch);
      chunkFetchRef.current?.noteLocal(batch);
      const ev: KloetzchenNetEvent = { type: 'bau', deltas: batch, by: youIdRef.current, v: blockFormatOf(docRef.current, batch) };
      const nextDoc = applyKloetzchenEvent(docRef.current, ev, transportRef.current?.hostMemberId ?? null);
      onDocumentChanged(nextDoc, ev);
    }
    if (queue.length === 0) {
      onNotice(op?.kind === 'rueck' ? 'Zurückgenommen.' : 'Fertig gebaut!', 'success');
      bauOpRef.current = null;
      if (op) onBauDoneRef.current?.(op.kind, op.geaendert, op.fremd);
    }
  };
  useEffect(() => {
    const timer = window.setInterval(() => stempelStepRef.current(), 40);
    return () => window.clearInterval(timer);
  }, []);

  // Ziffern 1–9 und `E` (Beutel, #2211) gehören seit H1 (#1804) dem HUD (`useHudKeys` in der Ansicht); Setzen bleibt auf Rechtsklick und `R`.

  // WorldNet-Anbindung (WebRTC-Mesh + automatischer 10-Hz-WebSocket-Fallback)
  const onDocumentChangedRef = useRef(onDocumentChanged);
  onDocumentChangedRef.current = onDocumentChanged;
  const onHostRightsChangeRef = useRef(onHostRightsChange);
  onHostRightsChangeRef.current = onHostRightsChange;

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

    const timer = window.setTimeout(() => {
      if (cancelled) return;

      // Welt-Räume (WA-I1, #1844): Chunks je Bedarf beim Server holen; Antworten tragen die eigene Kennung als Absender.
      const fetcher = latestRoomRef.current?.world === true ? new ChunkFetcher() : null;
      chunkFetchRef.current = fetcher;
      const wantLoaded = () => fetcher?.want([...gridRef.current.chunks.values()].map((c) => c.coord));
      const onServerChunks = (msg: ServerChunkMessage) => {
        if (msg.kind === 'notice') {
          onNoticeRef.current(msg.notice === 'voll' ? KLOETZCHEN_FULL_NOTICE : KLOETZCHEN_NEARLY_FULL_NOTICE, 'info');
          return;
        }
        const deltas = fetcher?.accept(msg.deltas) ?? [];
        if (deltas.length === 0) return;
        meshAfterDeltas(gridRef.current.applyDeltas(deltas), deltas);
        onDocumentChangedRef.current(appendDeltasToDoc(docRef.current, deltas));
      };
      const bridge: WorldRoomBridge = {
        send: (msg) => connection.send(msg),
        onRtc: (handler) => connection.onRtc((m) => handler({ from: m.from, signal: m.signal })),
        onWorldPose: (handler) => connection.onWorldPose((m) => handler({ from: m.from, packet: m.packet })),
        onWorldEvent: (handler) =>
          connection.onWorldEvent((m) => {
            const own = fetcher && m.from === you ? parseServerChunkMessage(m.payload) : null;
            if (own) onServerChunks(own);
            else handler({ from: m.from, payload: m.payload });
          }),
      };
      const chunkTimer = fetcher
        ? window.setInterval(() => {
            const payload = fetcher.takeRequest(you);
            if (payload) connection.send({ type: 'worldEvent', payload });
          }, CHUNK_REQUEST_INTERVAL_MS)
        : null;
      wantLoaded();

      // Treffpunkt ohne Bauen unter Fremden: Das Gelände bleibt das der Ausprägung.
      const fixedGround = (): boolean => {
        const room = latestRoomRef.current;
        return lobbyRef.current && !lobbyBuildEnabled() && (room?.lobby.isPublic === true || room?.dorf === true || room?.tavern === true);
      };
      const transport = new MeshHostTransport<KloetzchenNetEvent, KloetzchenNetSnapshot>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl,
        // Welt-Räume (#1669/#1670): bis 64 Spieler gehen nur über den Server, der Posen nach Nähe verteilt.
        forceFallback: Boolean(forceFallback) || latestRoomRef.current?.world === true,
        keepAlone: (ev) => ev.type === 'delta' || ev.type === 'bau' || ev.type === 'reset' || ev.type === 'setRights',
        allowBuild: docRef.current.allowGuestsBuild,
        plausibility: { bounds: KLOETZCHEN_WORLD_BOUNDS },
        // Stöße (#1763) prüft der Transport selbst (Wächter, Abstand zur eigenen Lage); hier nur durchlassen.
        pushGuard: new WorldPushGuard(),
        localPositionProvider: () => playerPoseRef.current.pos,
        eventFilter: (from, ev, hostId) => {
          if (isPushPayload(ev)) return true;
          // Ereignis aus einem neueren Blockformat: nicht still abweichen, sondern zum Neuladen raten.
          if (isNewerKloetzchenEvent(ev)) {
            onNoticeRef.current(KLOETZCHEN_NEWER_WORLD_NOTICE, 'warning');
            return false;
          }
          if (isOutdatedForDoc(ev, docRef.current)) return false;
          if (fixedGround() && changesFixedGround(ev)) return false;
          return isValidKloetzchenEvent(ev, from, hostId, docRef.current.allowGuestsBuild);
        },
        snapshotProvider: () => snapshotFromKloetzchenDoc(docRef.current, kisteRef.current?.snapshotState()),
      });
      transportRef.current = transport;
      const kisteNet = kisteRef.current;
      const kistenNet = kistenRef.current?.net ?? null;

      // Führung der Wesen (Etappe 3): Wer sie neu bekommt und noch keinen Stand kennt, wartet kurz auf die Übergabe.
      let mobsKnown = false;
      let wasMobHost = false;
      let handoverUntil = 0;
      const endHandover = () => {
        handoverUntil = 0;
        mobsKnown = true;
        sendDayRef.current();
      };
      const mobHostChanged = (hostId: string | null, isHost: boolean) => {
        const before = wasMobHost;
        wasMobHost = isHost;
        if (!mobsOnRef.current) return;
        if (isHost) handoverUntil = !mobsKnown && transport.getPeerStatuses().length > 0 ? Date.now() + MOB_HANDOVER_MS : 0;
        else if (before && hostId && mobLink.world) {
          mobsKnown = true;
          transport.sendEventTo(hostId, { type: 'mobstand', l: mobLink.world.pack(), ...(survivalRef.current ? { p: Math.floor(daySync.phase(Date.now()) * 10_000) } : {}), by: you });
        }
      };

      const offEvent = transport.onEvent((from, ev) => {
        if (isPushPayload(ev)) {
          // Der Absender kommt vom Transport (nicht fälschbar); das Opfer wendet den Stoß selbst an.
          const push = decodePushPayload(ev);
          if (push && push.toId === transport.localMemberId && incomingPushRef.current.length < 8) {
            incomingPushRef.current.push({ fromId: from, toId: push.toId, dir: push.dir, strength: push.strength, seq: push.seq });
          }
          return;
        }
        if (ev.type === 'emote') {
          // Schutzblase (#1837): Emotes aus der Nähe werden nicht gezeigt (weder Hinweis noch Bewegung).
          const near = bubbleRef.current && inBubble(bubbleDistance(getRemotePoseRef(from).current.pos, playerPoseRef.current.pos), true);
          if (near) return;
          // Ausgeblendete Personen und der Ruhemodus: fremde Emotes entfallen ganz (#1868/#1869).
          if (hiddenRef.current.has(from) || calmRef.current) return;
          const text = emoteText(remoteNamesRef.current.get(from) ?? 'Jemand', ev.id);
          if (text) showEmote(text);
          remoteEmotes.start(from, ev.id, Date.now());
          if (emoteById(ev.id)?.marker) markPoint(from, remotePoseRefs.current.get(from)?.current);
          return;
        }
        if (ev.type === 'grab') {
          // Mitnehmen (#2064): gerichtet; `GrabLink` prüft Raum, Kreis, Abstand und ignoriert Ausgeblendete und den Ruhemodus.
          runGrab(grabRef.current.receive(from, ev, grabEnv()));
          return;
        }
        if (isSocialType(ev.type)) {
          // Einladungen und Gruppe (#1870/#1871): gerichtet; `Zusammen` ignoriert Ausgeblendete und den Ruhemodus.
          runSocial(zusammenRef.current.receive(from, ev, socialCtx()));
          return;
        }
        if (ev.type === 'phrase') {
          // Nur die Nummer kommt an; der Text stammt aus dem Katalog (#1868).
          if (hiddenRef.current.has(from) || calmRef.current) return;
          const text = phraseText(ev.id);
          if (text === null) return;
          bubbles.add(from, ev.id, Date.now());
          showEmote(`${remoteNamesRef.current.get(from) ?? 'Jemand'}: ${text}`);
          return;
        }
        if (ev.type === 'hand') {
          haendeNetz?.receive(from, ev.i);
          return;
        }
        if (ev.type === 'tag') {
          // Nur die Raumleitung darf die Tageszeit setzen (prüft schon der Filter); ohne Schalter ignorieren.
          if (dayNightRef.current || mobsOnRef.current) daySync.receive(ev.phase, Date.now());
          return;
        }
        if (ev.type === 'wetter') {
          // Nur die Raumleitung darf die Wetteruhr setzen (prüft schon der Filter); ohne Schalter ignorieren.
          if (wetterOnRef.current) wetterSync.receive(ev.uhr, Date.now());
          return;
        }
        if (ev.type === 'mobs') {
          // Lagen der Wesen (#2230): nur von der Führung (prüft schon der Filter); ohne Schalter ignorieren.
          if (mobsOnRef.current && !transport.isHost && mobLink.world?.receive(ev.l)) mobsKnown = true;
          return;
        }
        if (ev.type === 'mobstand') {
          // Übergabe der vorigen Führung: nur, solange dieses Gerät gerade darauf wartet, und nur einmal.
          if (!transport.isHost || !mobsOnRef.current || handoverUntil === 0) return;
          mobLink.handover = ev.l;
          if (ev.p !== undefined && dayNightRef.current) daySync.receive(ev.p / 10_000, Date.now());
          endHandover();
          return;
        }
        if (ev.type === 'mobtreffer') {
          // Treffer eines Gasts auf ein Wesen: nur die Führung rechnet, mit Bremse und nur in glaubhafter Nähe.
          const mob = transport.isHost && survivalRef.current ? mobLink.world?.mobs.get(ev.n) : undefined;
          const at = remotePoseRefs.current.get(from)?.current.pos;
          if (mob && at && hitBudget.take(from, Date.now())) mobLink.world?.hitFrom(ev, at);
          return;
        }
        if (ev.type === 'kiste-zug' || ev.type === 'kiste') {
          if (ev.pos === undefined) kisteNet?.receive(from, ev);
          else if (!transport.isHost || gridRef.current.getBlock(ev.pos[0], ev.pos[1], ev.pos[2]) === BLOCK_KISTE) {
            // Kiste als Block: die Raumleitung nimmt nur Umschläge für Orte an, an denen wirklich eine Kiste steht.
            kistenNet?.receive(from, ev);
          }
          return;
        }
        if (ev.type === 'tier') {
          // Wunsch an ein Tier (3.G): nur die Raumleitung entscheidet; Ergebnis geht als `tiere` an alle.
          if (transport.isHost) receiveTierRef.current(ev);
          return;
        }
        if (ev.type === 'tierlage') {
          const st = docRef.current.tiere;
          for (const [id, x, y, z] of ev.l) if (st?.tamed[id]?.owner === from) life.herd.correct(id, x, y, z);
          return;
        }
        const nextDoc = applyKloetzchenEvent(docRef.current, ev, transport.hostMemberId);
        if (ev.type === 'delta') {
          const fxOld = teilchenRef.current ? gridRef.current.getBlock(ev.delta[0] * 16 + (ev.delta[3] & 15), ev.delta[1] * 16 + ((ev.delta[3] >> 8) & 15), ev.delta[2] * 16 + ((ev.delta[3] >> 4) & 15)) : 0;
          const dirty = gridRef.current.applyDelta(ev.delta);
          meshAfterDeltas(dirty, [ev.delta]);
          if (teilchenRef.current && ev.delta[4] === 0 && fxOld !== 0) teilchenRef.current.burst([ev.delta[0] * 16 + (ev.delta[3] & 15), ev.delta[1] * 16 + ((ev.delta[3] >> 8) & 15), ev.delta[2] * 16 + ((ev.delta[3] >> 4) & 15)], (VOXEL_BLOCK_DEFS[fxOld]?.handColor ?? '#ffffff'), TEILCHEN_ABBAUEN);
        } else if (ev.type === 'deltas' || ev.type === 'bau') {
          meshAfterDeltas(gridRef.current.applyDeltas(ev.deltas), ev.deltas);
        } else if (ev.type === 'reset') {
          rebuildFromDoc(nextDoc);
          fetcher?.reset();
          wantLoaded();
        } else if (ev.type === 'setRights') {
          transport.setAllowBuild(nextDoc.allowGuestsBuild);
          onHostRightsChangeRef.current(nextDoc.allowGuestsBuild);
        }
        onDocumentChangedRef.current(nextDoc);
      });

      const offSnapshot = transport.onSnapshot((_from, snap) => {
        if (fixedGround() || !isValidKloetzchenSnapshot(snap)) return;
        // Führt gerade ein älterer Stand den Raum, kennt er die tiefe Welt nicht (#2230): dann gilt der Stand des Servers.
        if (latestRoomRef.current?.worldGen === 3 && snap.gen !== 3) return;
        const nextDoc = mergeKloetzchenSnapshot(docRef.current, snap);
        transport.setAllowBuild(nextDoc.allowGuestsBuild);
        onHostRightsChangeRef.current(nextDoc.allowGuestsBuild);
        rebuildFromDoc(nextDoc);
        // Der Server hält den neuesten Stand je Chunk: nach dem Schnappschuss neu anfragen (WA-I1).
        fetcher?.reset();
        wantLoaded();
        onDocumentChangedRef.current(nextDoc);
        if (snap.kiste) kisteNet?.receiveSnapshot(snap.kiste);
        kistenNet?.receiveSnapshot();
      });

      // Tageszeit (#1714): Die Raumleitung schickt ihre Phase regelmäßig, bei jedem Neuen und beim Wechsel.
      const sendDay = (to?: string) => {
        if (!dayNightRef.current || !transport.isHost || handoverUntil > 0) return;
        const ev: KloetzchenNetEvent = { type: 'tag', phase: daySync.phase(Date.now()), by: you };
        if (to) transport.sendEventTo(to, ev);
        else transport.sendEvent(ev);
      };
      sendDayRef.current = () => sendDay();
      const sendWetter = (to?: string) => {
        if (!wetterOnRef.current || !transport.isHost) return;
        const ev: KloetzchenNetEvent = { type: 'wetter', uhr: wetterSync.uhr(Date.now()), by: you };
        if (to) transport.sendEventTo(to, ev);
        else transport.sendEvent(ev);
      };
      const offHost = transport.onHostChange((hostId, isHost) => {
        mobHostChanged(hostId, isHost);
        sendDay();
        sendWetter();
        kisteNet?.hostChanged();
        kistenNet?.hostChanged();
      });
      // Gemeinsame Kiste (H4): offene Umschläge ohne Bescheid regelmäßig erneut schicken.
      const kisteTimer = kisteNet || kistenNet ? window.setInterval(() => { kisteNet?.tick(Date.now()); kistenNet?.tick(Date.now()); }, 500) : null;
      const offJoin = transport.onPeerJoin((id) => {
        sendDay(id);
        sendWetter(id);
        haendeNetz?.joined(id);
      });
      const offLeave = transport.onPeerLeave((id) => haendeNetz?.left(id));
      const handTimer = haendeNetz
        ? window.setInterval(() => {
            for (const m of haendeNetz.tick(ownHandRef.current, Date.now())) {
              const ev: KloetzchenNetEvent = { type: 'hand', i: m.i, by: you };
              if (m.to) transport.sendEventTo(m.to, ev);
              else transport.sendEvent(ev);
            }
          }, 250)
        : null;
      // Wesen (#2230): die Führung schickt ihre Lagen, sobald noch jemand in der Welt ist; ein leerer Stand räumt bei den anderen auf.
      const mobTimer = window.setInterval(() => {
        if (handoverUntil > 0) {
          if (Date.now() < handoverUntil) return;
          endHandover();
        }
        if (mobsOnRef.current && transport.isHost && mobLink.world && remotePoseRefs.current.size > 0) transport.sendEvent({ type: 'mobs', l: mobLink.world.pack(), by: you });
      }, MOB_SYNC_MS);
      const wetterTimer = window.setInterval(() => sendWetter(), WETTER_SYNC_INTERVAL_MS);
      const dayTimer = window.setInterval(() => sendDay(), DAY_SYNC_INTERVAL_MS);
      // Folgende Tiere (3.G): der Besitzer meldet ihre Lage etwa einmal je Sekunde, die anderen gleichen damit ab.
      const tierTimer = window.setInterval(() => {
        if (!life.taming) return;
        const l = life.herd.followingOf(docRef.current.tiere, you);
        if (l.length > 0) transport.sendEvent({ type: 'tierlage', l, by: you });
      }, 1000);

      // Reiten: während des Ritts meldet der Besitzer die Lage seines Tiers öfter, damit es unter dem Reiter bleibt.
      const rideTimer = window.setInterval(() => {
        const r = life.riding;
        const a = r ? life.herd.get(r.animal) : undefined;
        if (r && a) transport.sendEvent({ type: 'tierlage', l: [[r.animal, Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100, Math.round(a.z * 100) / 100]], by: you });
      }, 300);

      let lastSyncedRoom: RoomMessage | null = null;
      const syncNow = (room: RoomMessage | null) => {
        if (!room || room === lastSyncedRoom) return;
        lastSyncedRoom = room;
        transport.syncRoom(room);
        syncRemoteAvatars(room, you);
      };

      const initialRoom = connection.getState().room ?? latestRoomRef.current;
      syncNow(initialRoom);
      kisteNet?.attach(transport);
      kistenNet?.attach(transport);

      const offConn = connection.subscribe(() => {
        syncNow(connection.getState().room);
      });

      cleanup = () => {
        offHost();
        offJoin();
        offLeave();
        if (handTimer !== null) window.clearInterval(handTimer);
        haendeNetz?.reset();
        sendDayRef.current = () => undefined;
        window.clearInterval(dayTimer);
        window.clearInterval(wetterTimer);
        window.clearInterval(mobTimer);
        window.clearInterval(tierTimer);
        window.clearInterval(rideTimer);
        if (kisteTimer !== null) window.clearInterval(kisteTimer);
        if (chunkTimer !== null) window.clearInterval(chunkTimer);
        if (chunkFetchRef.current === fetcher) chunkFetchRef.current = null;
        kisteNet?.attach(null);
        kistenNet?.attach(null);
        offConn();
        offEvent();
        offSnapshot();
        transport.dispose();
        if (transportRef.current === transport) transportRef.current = null;
        writeWindowWorldNet(undefined);
      };
    }, 30);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [
    connection,
    daySync,
    docRef,
    forceFallback,
    haendeNetz,
    iceServerUrl,
    meshAfterDeltas,
    rebuildFromDoc,
    remoteEmotes,
    bubbles,
    showEmote,
    markPoint,
    runSocial,
    socialCtx,
    syncRemoteAvatars,
    you,
  ]);

  const sendNetEvent = useCallback((ev: KloetzchenNetEvent) => {
    transportRef.current?.sendEvent(ev);
  }, []);

  /** Eigenes festes Emote: kurze Animation, Hinweis für alle (nie Freitext, mit Abkühlzeit). */
  const sendEmote = useCallback(
    (id: string) => {
      const def = emoteById(id);
      const now = Date.now();
      if (!def || !you || !emoteReady(lastEmoteAtRef.current, now)) return;
      if (def.needsPet && playerFigure.pet.kind === 'keins') {
        showEmote('Du hast kein Passtier zum Streicheln.');
        return;
      }
      lastEmoteAtRef.current = now;
      ownEmoteRef.current = { action: def.action, until: now + emoteDuration(def) };
      if (def.marker) markPoint(you, playerPoseRef.current);
      transportRef.current?.sendEvent({ type: 'emote', id, by: you });
      const text = emoteText('Du', id);
      if (text) showEmote(text);
    },
    [markPoint, playerFigure.pet.kind, showEmote, you],
  );
  sendEmoteRef.current = sendEmote;

  /** Eigener fester Schnellsatz (#1868): Nummer ins Netz, Blase und Hinweis lokal, Abkühlzeit wie beim Emote. */
  const sendPhrase = useCallback(
    (id: number) => {
      const text = phraseText(id);
      const now = Date.now();
      if (text === null || !you || !phraseReady(lastPhraseAtRef.current, now)) return;
      lastPhraseAtRef.current = now;
      bubbles.add(you, id, now);
      transportRef.current?.sendEvent({ type: 'phrase', id, by: you });
      showEmote(`Du: ${text}`);
    },
    [bubbles, showEmote, you],
  );
  sendPhraseRef.current = sendPhrase;

  // Person lokal aus- oder eingeblendet: Figuren sofort neu abgleichen, ihre Blasen und Emotes verschwinden.
  useEffect(() => {
    for (const id of hiddenIds) {
      bubbles.forget(id);
      remoteEmotes.forget(id);
    }
    lastRemoteSigRef.current = '';
    syncRemoteAvatars(latestRoomRef.current, you);
  }, [hiddenIds, bubbles, remoteEmotes, syncRemoteAvatars, you]);

  const poseOf = useCallback(
    (id: string): readonly [number, number, number] | null => {
      if (id === you) return playerPoseRef.current.pos;
      return remotePoseRefs.current.get(id)?.current?.pos ?? null;
    },
    [you],
  );

  // Reiche ausgehende Events direkt weiter, sobald `onDocumentChanged` mit Event aufgerufen wird
  useEffect(() => {
    netSendRef.current = sendNetEvent;
    return () => {
      netSendRef.current = null;
    };
  }, [netSendRef, sendNetEvent]);

  // Der Kontext für Proben bleibt nach dem Verlassen nicht stehen.
  useEffect(() => () => writeWindowWorldContext(undefined), []);

  const chunkList = useMemo(() => Object.values(chunkMeshes), [chunkMeshes]);
  const heldColor = VOXEL_BLOCK_DEFS.find((b) => b.id === placeBlockId)?.handColor ?? '#8a6a48';
  // Werkzeug in der Hand (#1841): das zuletzt benutzte, bis man einen Leistenplatz wählt, sonst Ausrüstung oder Block.
  const [heldToolKey, setHeldToolKey] = useState<WearKey | null>(null);
  const handKey = kreislauf ? itemInHand(heldToolKey, placeItem, kreislauf.stateRef.current.beutel, survival) : null;
  ownHandRef.current = handKey;
  const heldToolSpec = useMemo(() => (handKey ? toolHandSpec(handKey) : null), [handKey]);
  useEffect(() => {
    if (!kreislauf) return undefined;
    kreislauf.onHeldTool = setHeldToolKey;
    kreislauf.onToolNotice = (text) => onNoticeRef.current(text, 'info');
    kreislauf.getStations = () => stationsAround((x, y, z) => gridRef.current.getBlock(x, y, z), charStateRef.current.pos, kreislauf.benches());
    kreislauf.getChestsAround = (keys) => chestsAround((x, y, z) => gridRef.current.getBlock(x, y, z), charStateRef.current.pos, keys);
    return () => {
      kreislauf.onHeldTool = () => undefined;
      kreislauf.onToolNotice = () => undefined;
      kreislauf.getStations = () => [];
      kreislauf.getChestsAround = () => [];
    };
  }, [kreislauf]);
  const hasLocalPet = playerFigure.pet.kind !== 'keins';


  const dpr = useGrafikDpr();
  return (
    <div className="kzl-viewport">
      <Canvas
        camera={{ fov: 70, near: 0.1, far: 180, position: [8.5, 13, 14] }}
        dpr={dpr}
      >
        <GrafikRegler />
        {ansichtenOn && <AnsichtenFeld feld={ANSICHTEN_FELD} />}
        {ansichtenOn && <Biber feld={ANSICHTEN_FELD} jubel={ansichtenJubel} />}
        <Leuchten />
        <VoxelSceneContent
          chunkMeshes={chunkList}
          decor={decor}
          dioramaGroupRef={dioramaGroupRef}
          targetHighlightRef={targetHighlightRef}
          selection={selection}
          cameraMode={cameraMode}
          vrEgoComfort={vrEgoComfort}
          cameraTargetRef={cameraTargetRef}
          comfortVignetteRef={comfortVignetteRef}
          playerFigure={playerFigure}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          quality={quality}
          heldBlockColor={heldColor}
          heldTool={heldToolSpec}
          haendeNetz={haendeNetz}
          getHandBoneRef={getHandBoneRef}
          miningFx={kreislauf?.fx ?? null}
          blockMaterialRef={blockMaterialRef}
          streaming={streaming}
          lichtsaeule={lichtsaeule}
          onViewRadius={onViewRadius}
          remoteMembers={remoteMembers}
          getRemotePoseRef={getRemotePoseRef}
          getRemoteFadeRef={getRemoteFadeRef}
          dayNight={dayNight}
          daySync={daySync}
          wetter={wetterBinding}
          jahreszeiten={jahreszeitenOn}
          teilchen={teilchen}
          animals={animals}
          life={life}
          mobs={mobs}
          bewohner={taming}
          orte={orte}
          gridRef={gridRef}
          minLight={minLightOf(nightBrighter)}
          bubbleLayer={{ bubbles, poseOf, ownId: you, hiddenRef, calmRef, overlayRef: bubbleOverlayRef }}
          bandLayer={{ zusammenRef, poseOf, ownId: you, hiddenRef, overlayRef: bandOverlayRef }}
          pointMarks={pointMarks}
          platz={platzOn && !ansichtenOn ? { karteRef: sitzKarteRef, onKarte: () => undefined, angeln: angelnOn ? { karteRef: angelKarteRef, laufRef: angelRef } : null, parcoursKarteRef: parcoursOn ? parcoursKarteRef : null } : null}
        />
        <KloetzchenSceneController
          docRef={docRef}
          gridRef={gridRef}
          manager={manager}
          cameraMode={cameraMode}
          vrEgoComfort={vrEgoComfort}
          vrLoco={vrLoco}
          vrWalk={vrWalk}
          vrAimRef={vrAimRef}
          dioramaGroupRef={dioramaGroupRef}
          dioramaSpin={dioramaSpin}
          hasLocalPet={hasLocalPet}
          selectedSlotRef={selectedSlotRef}
          canBuildHereRef={canBuildHereRef}
          worldId={worldId}
          youIdRef={youIdRef}
          charStateRef={charStateRef}
          incomingPushRef={incomingPushRef}
          grabFollowRef={grabFollowRef}
          playerPoseRef={playerPoseRef}
          playerClipRef={playerClipRef}
          reaction={reaction}
          cameraTargetRef={cameraTargetRef}
          comfortVignetteRef={comfortVignetteRef}
          targetHighlightRef={targetHighlightRef}
          vrMarkerRef={vrMarkerRef}
          transportRef={transportRef}
          kisteRef={kisteRef}
          kistenRef={kistenRef}
          getRemotePoseRef={getRemotePoseRef}
          remoteEmotes={remoteEmotes}
          ownEmoteRef={ownEmoteRef}
          bubbleRef={bubbleRef}
          getRemoteFadeRef={getRemoteFadeRef}
          sitRef={sitRef}
          onStand={() => {
            if (angelRef.current) {
              angelRef.current = null;
              onAngelChangeRef.current?.(null, null);
            } else onSitChangeRef.current?.(false);
          }}
          angelRef={angelRef}
          onAngelPhase={(phase) => {
            if (phase === 'beisst') onSound?.('angeln-biss');
            onAngelChangeRef.current?.(phase, angelRef.current?.stelle ?? null);
          }}
          parcours={parcoursSteuer}
          onRideEnd={(why) => endRide(why)}
          kreislauf={kreislauf}
          life={taming ? life : null}
          withBewohner={taming}
          onStream={streaming ? onStream : undefined}
          onSound={onSound}
          onInteract={interactAtPlayer}
          onUse={operateAtPlayer}
          onHudUpdate={onHudUpdate}
          onRequestRenderFrame={() => {}}
          onYawBumpRef={onYawBumpRef}
          night={night}
          mobLink={mobLink}
          stillRef={stillRef}
        />
        {kreislauf && <WorldHaende item={handKey} held={kreislauf.held} night={night} busy={() => angelRef.current !== null} view={cameraMode === 'first' ? 'first' : cameraMode === 'vrDiorama' && vrEgoComfort ? 'vr' : null} />}
        {kreislauf && <WorldBeute kreislauf={kreislauf} gridRef={gridRef} playerPoseRef={playerPoseRef} cameraTargetRef={cameraTargetRef} blockMaterialRef={blockMaterialRef} hands={cameraMode === 'vrDiorama' && vrEgoComfort} />}
        {voxelWater && <FrameHook onFrame={onFluidFrame} />}
        {weltklaengeOn && !lobby && <WorldSchritte gridRef={gridRef} playerPoseRef={playerPoseRef} stillRef={stillRef} onSound={onSound} />}
        {umgebungOn && !lobby && (
          <WorldUmgebung gridRef={gridRef} playerPoseRef={playerPoseRef} life={life} tiereOn={animals} dayNight={dayNight} daySync={daySync} stillRef={stillRef} wetterRef={wetterBinding ? wetterAnzeige : null} onSound={onSound} />
        )}
        <WorldVrWalkScene
          store={vr}
          api={vrWalk}
          showArms={vrPresenting && vrEgoComfort && vrLoco.arms && Boolean(xrHud?.forearms)}
          arms={
            xrHud?.forearms
              ? {
                  look: vrArmLook(FIGURE_SKIN[playerFigure.skin] ?? FIGURE_SKIN[1], playerFigure.top.form, FIGURE_COLORS[playerFigure.top.color] ?? FIGURE_COLORS[5]),
                  build: playerFigure.build,
                  forearmsRef: xrHud.forearms,
                }
              : null
          }
        />
        {vrPresenting && xrHud && (
          <Suspense fallback={null}>
            <XrHudLazy
              {...xrHud}
              onCapture={(hand, captured) => manager.setXrCapture(hand, captured)}
              marker={{ parent: dioramaGroupRef.current, ref: vrMarkerRef, label: aimLabel }}
            />
          </Suspense>
        )}
      </Canvas>

      {ansichtenOn && (
        <AnsichtenTafel
          feld={ANSICHTEN_FELD}
          fest={(x, y, z) => getVoxelBlockDef(gridRef.current.getBlock(x, y, z)).solid}
          onPasst={setAnsichtenJubel}
          onSagt={onSagt}
        />
      )}

      {/* Blasen über den Köpfen (#1868): nur Katalogtexte, höchstens sechs Plätze, per useFrame verschoben. */}
      <div className="kzl-blasen" ref={bubbleOverlayRef} aria-hidden="true">
        {Array.from({ length: BUBBLE_MAX }, (_, i) => (
          <div key={i} className="kzl-blase" style={{ display: 'none' }} />
        ))}
      </div>

      {/* Namensbänder der eigenen Gruppe (#1871): nur Farbe und Symbol aus festen Listen, höchstens acht Plätze. */}
      <div className="kzl-baender" ref={bandOverlayRef} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="kzl-band" style={{ display: 'none' }} />
        ))}
      </div>

      <WorldTouchControls
        manager={manager}
        actions={buildMode ? TOUCH_ACTIONS_BAUEN : TOUCH_ACTIONS_LAUFEN}
        {...(forceTouch ? { forceShow: true } : {})}
        {...(touchPlacement
          ? {
              // Zonen aus der HUD-Aufstellung: Sticks und Daumengruppe liegen nie unter Leiste, Band oder Knöpfen.
              zones: {
                ...(touchPlacement.rects.touchMove ? { move: touchPlacement.rects.touchMove } : {}),
                ...(touchPlacement.rects.touchLook ? { look: touchPlacement.rects.touchLook } : {}),
                ...(touchPlacement.rects.touchActions ? { actions: touchPlacement.rects.touchActions } : {}),
              },
              mirrored: touchPlacement.mirrored,
              swipeLook: true,
              swipeHold: true,
              ...(touchActions ? { cluster: <TouchCluster actions={touchActions} onPress={pressThumb} mirrored={touchPlacement.mirrored} factor={touchPlacement.factor} /> } : {}),
            }
          : {})}
      />
    </div>
  );
}

export interface KloetzchenWorldViewProps {
  /** Ausprägung der Bühne (Standard Klötzchenland; „Dorf Brezelbach“ liefert die feste Karte, #1836). */
  variant?: KloetzchenVariant;
  playerFigure?: FigureSpec;
  code?: string;
  roomState?: KloetzchenRoomInfo | null;
  connection?: KloetzchenRoomConnection | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  /** Leuteband oben rechts (G1 #1966); Daten von der Web-App. */
  people?: PeopleBandProps;
  /** Weitere Einträge der Plattform für den Weltabschnitt des Weltmenüs (z. B. Welt-Plätze). */
  menuExtra?: WorldMenuItem[];
  /** Hinweis in der zweiten Zeile der Ortsanzeige (Dorf, G2 #1967): z. B. „Dorf 1 · 12/32“ oder „Ruhe bitte“. */
  worldNote?: string | null;
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName, opts?: { volume?: number; rate?: number }) => void;
  /** Echte eigene Aktionen für Quests o. Ä. (#1668); die Welt kennt kein Quest-Paket. */
  onSagt?: ((sprecher: string, satz: string) => void) | undefined;
  onGameEvent?: (name: string) => void;
  /** Aktive Quest dieser Welt (G5 #1970); die Web-App wählt sie aus dem Quest-Stand. `undefined`: die feste Kette `goalOf` zeigen. */
  quest?: QuestChipData | null;
  /** Dorf-Tisch (#1640): öffnet ein Brettspiel in der Web-App; fehlt die Funktion, gibt es keine Tisch-Anzeige. */
  onOpenGame?: (gameId: string, mode?: 'local' | 'online') => void;
  /** Treffpunkt-Tafel (L5 #1872): öffnet eines der festen Ziele (Rumpelpfad, Bibliothek); fehlt die Funktion, gibt es keine Knöpfe. */
  onOpenPortal?: (portal: PortalId) => void;
  /** Ob Online-Partien möglich sind (es gibt einen Spieleserver). */
  canOnline?: boolean;
  /** Tische als Räume (D2 #1896, nur mit `variant.tableRooms`): Zustand eines Tischs („1 von 2 Plätzen belegt“) und was „Platz nehmen“ tut. */
  tableStatus?: (gameId: string) => { text: string; action: 'join' | 'new' | 'watch' } | null;
  /** Setzt sich an den Tisch dieses Spiels: betritt oder legt den Raum an; die Web-App merkt sich den Rückweg. */
  onSitAtTable?: (gameId: string) => void;
  /** Portale (D3 #1897, nur mit `variant.portalSites`): Ziele in der Reihenfolge der Torbögen; fehlen sie, sind die Bögen nur Kulisse. */
  portals?: readonly DorfPortal[];
  /** Hindurchgehen: die Web-App navigiert zum Ziel (die Bühne merkt sich vorher den Ort). */
  onUsePortal?: (portalId: string) => void;
  /** Orte (D4 #1905, nur mit `variant.places`): Auskunft und Knöpfe der Web-App zu einem Ort; fehlt sie, zeigt der Ort nur seine feste Zeile und Emotes. */
  placeInfo?: (placeId: string) => DorfPlaceInfo | null;
  /** Knopf eines Orts gedrückt (die Web-App öffnet Spiegel, Questbuch, Laden …; die Bühne merkt sich vorher den Ort). */
  onPlaceAction?: (placeId: string, actionId: string) => void;
  /** Rätsel-Truhe (Refs #1770): Zustand für die Zeichnung; ohne Angabe gilt „zu“. Die Orte erscheinen nur zusammen mit `onPlaceAction`. */
  truhe?: TruhenZustand;
  /** Ein Fenster der Web-App liegt über der Welt (Rätsel, Kasse): Steuerung ruht, Mausfang gelöst, Controller-Fokus im Fenster. */
  overlayOpen?: boolean;
  /** Das Fenster gibt es in der Brille als Tafel (`ortTafel`): Die VR-Sitzung bleibt. */
  overlayInVr?: boolean;
  /** Tafel des offenen Ortes für die VR-Sitzung (Zahlenschloss, Kasse; Refs #1770, #1769): beschrieben von der App, gezeichnet raumfest in Richtung des Ortes. */
  ortTafel?: { model: TafelModel; onPress: (id: string) => void } | null;
  /** Meldet, ob gerade eine VR-Sitzung läuft (dann zeigt die App das Fenster nicht am Bildschirm). */
  onVrPresentingChange?: (presenting: boolean) => void;
  /** Eigene Reaktion aus dem Reaktionsrad (#1585); die Bühne setzt daraus `pose.clip`. */
  reaction?: WorldReaction | null;
  /** Reaktionen des eigenen Rads für das Radialmenü (H2 #1805, Taste G). */
  reactionChoices?: readonly WorldReactionChoice[];
  onReactionPick?: (id: string) => void;
  /**
   * Gruppen-Raum (#1871): legt einen privaten Welt-Raum an und gibt seinen Code zurück, ohne ihn zu betreten
   * (`null` bei Fehlern). Fehlt die Funktion (kein Server), gibt es den Knopf „Eigenen Raum öffnen“ nicht.
   */
  onCreateGroupRoom?: () => Promise<{ code: string; key?: string } | null>;
  /** Betritt den Raum mit diesem Code (für die Gruppe); der Code erscheint nie auf dem Bildschirm. */
  onEnterRoom?: (code: string, key?: string) => void;
  /**
   * Sprache im Raum (#1873): nur gesetzt, wenn die Web-App Sprache anbietet (Schalter, privater Raum, Elternschalter). Die Personenkarte
   * zeigt dann „Stumm“; Ausblenden und Melden schalten die Person auch für mich stumm.
   */
  voice?: { silenced: readonly string[]; onSilence: (id: string, on: boolean) => void };
  /** Tauschfenster unter Freunden (#2041): Schalter `welten-tausch` der Web-App; der Server prüft ihn noch einmal. */
  tradeOn?: boolean;
}

/** Landschaften (3.F, #1847): neue Welten der Version 2 nur mit Schalter und nie auf einer festen Karte (Dorf). */
const freshGenOf = (variant: KloetzchenVariant): 1 | 2 => (!terrainForSeed(variant.seed) && landschaftenEnabled() ? 2 : 1);
/**
 * Tiefe Welten (Version 3, #2230) entstehen nur neu, nicht mit der Notbremse `?ueberleben=0` und nur mit Streaming. In einem Raum beginnt
 * sie erst mit „Zurücksetzen“ der Raumleitung: vorher weiß niemand sicher, ob dort schon etwas gebaut steht.
 */
const isHostOf = (st: { you?: string | null; room?: { hostId?: string | null } | null } | null | undefined): boolean => Boolean(st?.you) && st?.room?.hostId === st?.you;
const newWorldGenOf = (variant: KloetzchenVariant): VoxelGeneratorVersion =>
  freshGenOf(variant) === 2 && !variant.lobby && readSwitchValue(SURVIVAL_SWITCH_KEY, survivalEnabled) && readStoredSwitch(STREAMING_SWITCH_KEY, streamingEnabled) ? 3 : freshGenOf(variant);

/** Form und Farbe des Werkzeugs in der Hand. */
function toolHandSpec(key: HandKey): HeldToolSpec {
  const { kind, tier } = handParts(key);
  return { kind, headColor: TOOL_TIER_COLORS[tier] };
}

/** Was unter „Basteln“ als Besitz mit Zustand steht. */

const KREISLAUF_SWITCH_KEY = 'brett-und-blatt:kreislauf';
/** Eintrag im Reaktionsrad, der das Rad „Sagen und Leute“ öffnet (#1868). */
const SOCIAL_ITEM = 'social:open';
const HIGHFIVE_ITEM = 'zusammen:highfive';
/** So schnell folgt, wer an der Hand geht, dem Halter höchstens (Blöcke je Sekunde, etwas über Laufen). */
const GRAB_FOLLOW_SPEED = 6;

/** Ohne Spielkreislauf (`?kreislauf=0`): Baukasten mit allen setzbaren Blöcken, ohne Anzahl. */
const BAUKASTEN_FORMEN = beutelToContainer(Object.fromEntries(LEISTE_ITEMS.map((k) => [k, 1])), KLOETZCHEN_ITEMS, { id: 'baukasten' });
/** Ohne Schalter `?formen=1` (#1843) bleiben die Formblöcke aus Baukasten und Bastelbuch. */
const BAUKASTEN_OHNE_FORMEN = beutelToContainer(Object.fromEntries(LEISTE_ITEMS.filter((k) => !isFormItem(k)).map((k) => [k, 1])), KLOETZCHEN_ITEMS, { id: 'baukasten' });

function readStoredSwitch(key: string, on: (loc: { search: string; hash: string }, stored: string | null) => boolean): boolean {
  if (typeof window === 'undefined') return false;
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(key);
  } catch {
    stored = null;
  }
  return on(window.location, stored);
}

function coarsePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

export function KloetzchenWorldView({
  variant: variantProp,
  playerFigure = DEFAULT_FIGURE,
  code,
  roomState,
  connection,
  iceServerUrl,
  forceFallback = false,
  onBack,
  people: peopleBand,
  menuExtra,
  worldNote,
  onCreateRoom,
  onJoinRoom,
  onCopyRoom,
  onLeaveRoom,
  roomBusy = false,
  copied = false,
  onSound: onSoundRaw,
  onSagt,
  onGameEvent,
  quest,
  onOpenGame,
  onOpenPortal,
  canOnline = false,
  tableStatus,
  onSitAtTable,
  portals,
  onUsePortal,
  placeInfo,
  onPlaceAction,
  truhe,
  overlayOpen = false,
  overlayInVr = false,
  ortTafel = null,
  onVrPresentingChange,
  reaction = null,
  reactionChoices = [],
  onReactionPick,
  onCreateGroupRoom,
  onEnterRoom,
  voice,
  tradeOn = false,
}: KloetzchenWorldViewProps) {
  const variant = variantProp ?? (!code && typeof window !== 'undefined' && ansichtenAn(window.location) ? UEBUNGSWIESE_VARIANT : KLOETZCHEN_VARIANT);
  // HUD-Belegung: eine Ausprägung (z. B. das Dorf, G2 #1967) bringt ihre eigene mit; sonst die von Klötzchenland.
  // Im Überlebensmodus (#2230) kommen Mut und Hunger dazu (`KLOETZCHEN_HUD_UEBERLEBEN`, dieselben Tasten).
  const [doc, setDoc] = useState<KloetzchenDocument>(() =>
    code ? createStarterKloetzchenDoc(variant.seed, variant.allowGuestsBuild, roomState?.room?.worldGen === 3 ? 3 : freshGenOf(variant)) : loadStoredKloetzchenDoc(variant, newWorldGenOf(variant)),
  );
  const kreislaufOn = useMemo(() => {
    // In der Lobby (Dorf) wird nicht geschürft oder gebastelt
    if (typeof window === 'undefined' || variant.lobby) return false;
    // „Drei Ansichten“ baut im Baukasten: alle Blöcke, ohne vorher zu sammeln.
    if (ansichtenAn(window.location)) return false;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(KREISLAUF_SWITCH_KEY);
    } catch {
      stored = null;
    }
    return kreislaufEnabled(window.location, stored);
  }, [variant]);
  // Spielmodus (#2230, Notbremse `?ueberleben=0`): allein steht er im Dokument, im Raum führt ihn der Server.
  const survivalOn = useMemo(() => !variant.lobby && readSwitchValue(SURVIVAL_SWITCH_KEY, survivalEnabled), [variant]);
  const modeHere = !code || (roomState?.room != null && worldModeAllowed({ isPublic: roomState.room.lobby.isPublic, strangers: roomState.room.tavern === true || roomState.room.dorf === true }));
  /** Öffentlicher Raum: Hier trifft man Fremde, die Abstimmung nennt keine Namen. */
  const modePublic = Boolean(code) && roomState?.room?.lobby.isPublic === true;
  const modeInfo = code ? roomState?.room?.worldMode : undefined;
  const worldMode: WorldMode = code ? (modeInfo?.mode ?? 'friedlich') : modeOfDoc(doc);
  const survivalActive = survivalOn && modeHere && kreislaufOn && worldMode === 'ueberleben';
  const hudSpec = useSpecMitSymbolen(variant.hud ?? (survivalActive ? KLOETZCHEN_HUD_UEBERLEBEN : KLOETZCHEN_HUD));
  const HOTBAR = hudSpec.hotbars[0] ?? null;
  /** Ortsanzeige statt Kopfzeilen-Ortsname und Tageszeit-Wort (G2 #1967). */
  const chipOn = hudSpec.widgets.includes('world');
  const actionOf = (id: string) => hudSpec.actions.find((a) => a.id === id);
  // Schutzblase (#1837): nur Ausprägungen, die sie kennen, nur in einem öffentlichen Raum, und mit dem Gerätewert.
  const bubblePref = useSyncExternalStore(subscribeBubblePref, getBubblePref, () => true);
  const bubble = variant.schutzblase === true && roomState?.room?.dorf === true && bubblePref;
  const freshGen = useMemo(() => newWorldGenOf(variant), [variant]);
  const docRef = useRef(doc);
  docRef.current = doc;

  // Eigene Welt und Raum (#2230, `raumWelt.ts`): einmal je Raum entscheiden, welche Welt gezeigt und ob sie gespeichert wird.
  const entryRef = useRef<{ code: string | null; save: boolean; carried: boolean }>({ code: null, save: !code, carried: !code });
  const entryRoom = code ? (roomState?.room ?? null) : null;
  const entryHost = isHostOf(roomState);
  useEffect(() => {
    const entry = entryRef.current;
    const show = (next: KloetzchenDocument) => {
      docRef.current = next;
      setDoc(next);
      actionTriggerRef.current?.adoptWorld(next);
    };
    if (!code) {
      if (entry.code === null && entry.carried) return;
      // Zurück aus einem fremden Raum: weiter in der eigenen Welt, nicht in der des Raums.
      if (!entry.save) show(loadStoredKloetzchenDoc(variant, newWorldGenOf(variant)));
      entryRef.current = { code: null, save: true, carried: true };
      return;
    }
    if (entry.code === code || !entryRoom || !roomState?.you) return;
    const deep = entryRoom.worldGen === 3;
    const world = worldForRoom({ carried: entry.carried, gen: genOfDoc(docRef.current), stored: storedKloetzchenGen(variant), host: entryHost, remembered: isRoomOfWorld(variant, code), deep, flat: entryRoom.worldFlat === true });
    entryRef.current = { code, save: world.save, carried: world.mine };
    if (world.mine) rememberRoomOfWorld(variant, code);
    if (world.show === 'stored') show(loadStoredKloetzchenDoc(variant));
    else if (world.show === 'fresh') show(createStarterKloetzchenDoc(variant.seed, variant.allowGuestsBuild, deep ? 3 : freshGenOf(variant)));
  }, [code, entryHost, entryRoom, roomState?.you, variant]);

  // Tiefe Welt im Raum (#2230): Der Server nennt sie im Raumstand; wer mit flachem Gelände angefangen hat, baut einmal um.
  const roomDeep = Boolean(code) && roomState?.room?.worldGen === 3;
  // Raum aus der eigenen tiefen Welt heraus: dem Server sagen, sonst finge jeder, der später (wieder) kommt, flach an.
  const tellDeep = Boolean(code && connection) && isHostOf(roomState) && !roomDeep && genOfDoc(doc) === 3;
  useEffect(() => {
    if (!tellDeep || !connection) return undefined;
    const tell = () => connection.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'welt', gen: 3, seed: docRef.current.seed, v: KLOETZCHEN_BLOCK_FORMAT } }) });
    tell();
    // Der Server hört erst zu, wenn die Verbindung in der Welt angemeldet ist: wiederholen, bis der Raumstand es bestätigt.
    let left = 20;
    const timer = window.setInterval(() => {
      tell();
      if ((left -= 1) <= 0) window.clearInterval(timer);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [connection, tellDeep]);
  useEffect(() => {
    // Erst der Eintritt in den Raum (`worldForRoom`), dann spätere Wechsel; die eigene gespeicherte Welt bleibt dabei liegen.
    if (!roomDeep || genOfDoc(docRef.current) === 3 || entryRef.current.code !== code) return;
    entryRef.current.save = storedKloetzchenGen(variant) === null;
    const next = { ...createStarterKloetzchenDoc(docRef.current.seed, docRef.current.allowGuestsBuild, 3), rev: docRef.current.rev };
    actionTriggerRef.current?.adoptWorld(next);
    docRef.current = next;
    setDoc(next);
  }, [code, roomDeep, variant]);

  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('first');
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef);
  const texturen = useTexturPaket();
  const { menuItem: namenItem } = useNamensschilder();
  const [vrEgoComfort, setVrEgoComfort] = useState(false);
  // Gehen in VR (#1974): je Gerät gespeichert und für alle Welten gemeinsam, in den Welt-Einstellungen wählbar.
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const [dioramaSpin, setDioramaSpin] = useState(0);
  // Schnellleiste und Beutel über das HUD (H1 #1804): neun Plätze aus `hud.ts`, Belegung je Gerät.
  const [selectedSlot, setSelectedSlotRaw] = useState(0);
  const [leiste, setLeiste] = useState<(ItemKey | null)[]>(() => loadLeiste(survivalActive));
  // Mut und Hunger (#2230, Etappe 2): gerechnet wird in der Bühne, hier stehen nur die Zahlen für die Anzeige.
  const nightRun = useMemo(() => (survivalActive ? new NightRun(loadVitals()) : null), [survivalActive]);
  const [vitals, setVitals] = useState<{ mut: number; satt: number } | null>(null);
  useEffect(() => {
    setLeiste(loadLeiste(survivalActive));
    setVitals(nightRun ? { mut: nightRun.vitals.mut, satt: nightRun.vitals.satt } : null);
  }, [nightRun, survivalActive]);
  const [hudMode, setHudMode] = useState<'laufen' | 'bauen' | 'werkzeuge'>('laufen');
  const hudModeRef = useRef(hudMode);
  hudModeRef.current = hudMode;
  const [bagOpen, setBagOpen] = useState(false);
  // An der Werkbank geöffnet: gleich beim Basteln und nur mit ihren Rezepten.
  const [atWorkbench, setAtWorkbench] = useState(false);
  const [benchKey, setBenchKey] = useState<string | null>(null);
  useEffect(() => {
    if (!bagOpen) {
      setAtWorkbench(false);
      setBenchKey(null);
    }
  }, [bagOpen]);
  // Sammelbuch (G5 #1970): Fenster aus dem Weltmenü; gesehene Tierarten kommen aus der Merkliste dieses Geräts.
  const [bookOpen, setBookOpen] = useState(false);
  const animalsOn = useMemo(() => !variant.lobby && (readSwitchValue(ANIMALS_SWITCH_KEY, animalsEnabled) || readSwitchValue(TAMING_SWITCH_KEY, tamingEnabled)), [variant]);
  const seenAnimals = useCollected(SAMMELBUCH_WORLD, SAMMELBUCH_TIERE);
  // Große Karte (Dorf G2 #1967, Klötzchenland im Vollbild).
  const [mapOpen, setMapOpen] = useState(false);
  // H2 (#1805): Radialmenü der Reaktionen, Einstellungen (Aufstellung) und Lage der Touch-Steuerung aus dem HUD.
  const [radialOpen, setRadialOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Schnellsätze, Leute, Ruhemodus (L1/L2 #1868/#1869): Ruhemodus bleibt im Browser, Ausblenden gilt nur für diese Sitzung.
  const [social, setSocial] = useState<SocialView>(null);
  const [calmOwn, setCalmState] = useState(() => readCalmMode(typeof window === 'undefined' ? null : window.localStorage));
  // „Ruhe bitte“ der Klassenleitung in der Klassenstadt: wirkt wie der Ruhemodus, solange der Raum es meldet; der eigene Wert bleibt unberührt.
  const calm = calmOwn || roomState?.room?.klassenstadt?.quiet === true;
  // Klassenchat (#1865): nur in geschlossenen Räumen mit Raumcode, nie in öffentlichen Räumen, Taverne oder Dorf.
  const classChatOn = !!code && roomState?.room?.lobby.isPublic === false && roomState.room.tavern !== true && roomState.room.dorf !== true;
  // Highfive und Gruppe (#1870/#1871): der Zustand lebt außerhalb von React, `socialTick` zeichnet bei Änderungen neu.
  const zusammen = useMemo(() => new Zusammen(), []);
  // Mitnehmen an der Hand (#2064): nur im privaten Raum (der Raum ist der Kreis), nie in Dorf, Taverne oder offenen Räumen.
  const grabPrivateRef = useRef(false);
  grabPrivateRef.current = roomState?.room?.lobby.isPublic === false && roomState.room.tavern !== true && roomState.room.dorf !== true;
  const grabOn = grabPrivateRef.current;
  const grab = useMemo(() => new GrabLink(() => ({ publicWorld: !grabPrivateRef.current, groupOf: () => (grabPrivateRef.current ? 'raum' : null) })), []);
  const [socialTick, setSocialTick] = useState(0);
  const onSocialChange = useCallback(() => setSocialTick((n) => n + 1), []);
  const [hiddenPeople, setHiddenPeople] = useState<ReadonlySet<string>>(() => new Set());
  const [reportedPeople, setReportedPeople] = useState<ReadonlySet<string>>(() => new Set());
  const setCalm = useCallback((on: boolean) => {
    setCalmState(on);
    writeCalmMode(typeof window === 'undefined' ? null : window.localStorage, on);
  }, []);
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const chatStelle = placement?.size ? chatPlatz(placement.size, Object.values(placement.rects)) : null;
  const [hudPrefs, setHudPrefs] = useHudPrefs();
  const [katalogOffen, setKatalogOffen] = useState(false);
  const [vorlage, setVorlageState] = useState<Vorlage | null>(null);
  const [viertel, setViertel] = useState(0);
  const katalogOn = useMemo(() => katalogEnabled(), []);
  const daySwitch = useMemo(() => readStoredSwitch(DAY_NIGHT_SWITCH_KEY, dayNightEnabled), []);
  const dayNight = daySwitch || survivalActive;
  const voxelLightOn = useMemo(() => readStoredSwitch(LIGHT_SWITCH_KEY, lightEnabled), []);
  const formenOn = useMemo(() => readStoredSwitch(FORMEN_SWITCH_KEY, formenEnabled), []);
  // Bauwerkzeuge (3.E, #1845): nur mit Schalter `?bauen=1`; Sitzung (Ecken, Werkzeug, Kopie) und Verlauf je Spieler.
  const bauOn = useMemo(() => readStoredSwitch(BAUWERKZEUGE_SWITCH_KEY, bauwerkzeugeEnabled), []);
  const bauSitzung = useMemo(() => new BauSitzung(), []);
  const bauVerlauf = useMemo(() => new BauVerlauf(), []);
  const [bauTick, setBauTick] = useState(0);
  const bauChanged = useCallback(() => setBauTick((n) => n + 1), []);
  const [bauRadOpen, setBauRadOpen] = useState(false);
  const canToolsRef = useRef(false);
  const BAUKASTEN = formenOn ? BAUKASTEN_FORMEN : BAUKASTEN_OHNE_FORMEN;
  // „Nacht heller“ (#1842): je Gerät gespeichert, hebt die Mindesthelligkeit an.
  const [nightBrighter, setNightBrighterState] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(NIGHT_BRIGHTER_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setNightBrighter = useCallback((on: boolean) => {
    setNightBrighterState(on);
    try {
      window.localStorage.setItem(NIGHT_BRIGHTER_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Wetter und Teilchen (3.H, #1849): Standard aus; `?wetter=1` bzw. gespeichert, in den Welt-Einstellungen umschaltbar.
  const [wetterOn, setWetterOnState] = useState(() => readStoredSwitch(WETTER_SWITCH_KEY, wetterEnabled));
  const setWetterOn = useCallback((on: boolean) => {
    setWetterOnState(on);
    try {
      window.localStorage.setItem(WETTER_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Jahreszeiten (3.H): Standard an; `?jahreszeiten=0` bzw. gespeichert `0`, in den Welt-Einstellungen umschaltbar.
  const [jahreszeitenOn, setJahreszeitenOnState] = useState(() => typeof window === 'undefined' || readStoredSwitch(JAHRESZEITEN_SWITCH_KEY, jahreszeitenEnabled));
  const setJahreszeitenOn = useCallback((on: boolean) => {
    setJahreszeitenOnState(on);
    try {
      window.localStorage.setItem(JAHRESZEITEN_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Umgebungsklänge (3.H, #1851): Standard aus; `?umgebung=1` bzw. gespeichert, in den Welt-Einstellungen umschaltbar.
  const [umgebungOn, setUmgebungOnState] = useState(() => readStoredSwitch(UMGEBUNG_SWITCH_KEY, umgebungEnabled));
  const setUmgebungOn = useCallback((on: boolean) => {
    setUmgebungOnState(on);
    try {
      window.localStorage.setItem(UMGEBUNG_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Kenney-Optik der Dekorschicht (K4 #1851): Standard an, `?kenneydorf=0` bzw. gespeichert `0` schaltet ab, in den Welt-Einstellungen umschaltbar.
  const [dekorOn, setDekorOnState] = useState(() => readStoredSwitch(DEKOR_SWITCH_KEY, dekorEnabled));
  const setDekorOn = useCallback((on: boolean) => {
    setDekorOnState(on);
    try {
      window.localStorage.setItem(DEKOR_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  const decor = useMemo(() => (dekorOn && variant.decor ? variant.decor() : null), [dekorOn, variant]);
  // Kenney-Stil des erzeugten Geländes (K6 #1851): Standard aus (Voxel-Look), `?kenneyklotz=1` bzw. gespeichert, im Weltmenü umschaltbar.
  const [klotzOn, setKlotzOnState] = useState(() => readStoredSwitch(KLOTZ_STIL_SWITCH_KEY, klotzStilEnabled));
  const setKlotzOn = useCallback((on: boolean) => {
    setKlotzOnState(on);
    try {
      window.localStorage.setItem(KLOTZ_STIL_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Schritte und Weltklänge (3.H, #1851): Standard an; `?weltklaenge=0` bzw. gespeichert, in den Welt-Einstellungen umschaltbar.
  const [weltklaengeOn, setWeltklaengeOnState] = useState(() => readStoredSwitch(WELTKLAENGE_SWITCH_KEY, weltklaengeEnabled));
  const setWeltklaengeOn = useCallback((on: boolean) => {
    setWeltklaengeOnState(on);
    try {
      window.localStorage.setItem(WELTKLAENGE_SWITCH_KEY, on ? '1' : '0');
    } catch {
      // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
    }
  }, []);
  // Alle Weltklänge laufen über diesen Filter: aus → nur die früheren Klänge (`stein-setzen`), keine Schritte.
  const onSound = useCallback(
    (name: SoundName, opts?: { volume?: number; rate?: number }) => {
      const gewaehlt = weltKlangFilter(name, weltklaengeOn);
      if (gewaehlt) onSoundRaw?.(gewaehlt, opts);
    },
    [onSoundRaw, weltklaengeOn],
  );
  const daySync = useMemo(() => new DaySync(), []);
  const device = useInputDevice();
  const feed = useEventFeed();
  vorlagenWahl.vorlage = vorlage;
  vorlagenWahl.viertel = viertel;
  /** Ein Block aus der Leiste wählen beendet die Vorlagen-Wahl. */
  const handBridgeRef = useRef<KreislaufBridge | null>(null);
  const setSelectedSlot = useCallback((slot: number) => {
    setVorlageState(null);
    // Wer etwas wählt, steckt das zuletzt benutzte Werkzeug weg.
    const hand = handBridgeRef.current;
    if (hand?.held.tool) {
      hand.held.tool = null;
      hand.onHeldTool(null);
    }
    setSelectedSlotRaw(slot);
  }, []);
  /** Modus „bauen“ öffnet den Vorlagenkatalog (Abschnitt 6), „laufen“ legt die Vorlage weg. */
  const toggleMode = useCallback(() => {
    // Mit Bauwerkzeugen (3.E): Laufen → Bauen → Großbauen → Laufen; sonst Laufen ⇄ Bauen.
    const cur = hudModeRef.current;
    const next = cur === 'laufen' ? 'bauen' : cur === 'bauen' && canToolsRef.current ? 'werkzeuge' : 'laufen';
    setHudMode(next);
    if (cur === 'werkzeuge') {
      bauSitzung.aufheben();
      setBauRadOpen(false);
      bauChanged();
    }
    if (next === 'laufen' || next === 'werkzeuge') {
      setVorlageState(null);
      setKatalogOffen(false);
    } else if (katalogOn) {
      setKatalogOffen(true);
    }
  }, [katalogOn, bauSitzung, bauChanged]);
  const [kreislaufState, setKreislaufState] = useState<KreislaufState>(() => {
    if (!kreislaufOn) return createKreislaufState();
    // Beutel aus dem Pass-Block `inventar` (HUD H0, #1803), Zielzähler aus dem bisherigen Schlüssel.
    return loadKreislaufWithInventory();
  });
  const kreislaufBridge = useMemo<KreislaufBridge | null>(() => {
    if (!kreislaufOn) return null;
    return {
      stateRef: { current: kreislaufState },
      tapRef: { current: false },
      fx: new MiningFx(),
      onChange: () => undefined,
      autoTool: readStoredSwitch('brett-und-blatt:werkzeug', (loc, stored) => autoToolEnabled(loc, stored)),
      held: emptyHand(),
      onHeldTool: () => undefined,
      onToolNotice: () => undefined,
      getStations: () => [],
      benches: () => ({}),
      getChestsAround: () => [],
    };
    // Die Brücke wird einmal angelegt; Zustand wandert über `stateRef`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kreislaufOn]);
  handBridgeRef.current = kreislaufBridge;
  useEffect(() => {
    if (!kreislaufBridge) return;
    kreislaufBridge.onChange = (next) => {
      const before = kreislaufBridge.stateRef.current;
      kreislaufBridge.stateRef.current = next;
      setKreislaufState(next);
      saveKreislaufWithInventory(before, next);
    };
    // Neuer Beutel aus dem Abgleich des Spielerpasses oder einem anderen Tab.
    const takeOver = (beutel: Beutel) => {
      const current = kreislaufBridge.stateRef.current;
      if (sameBeutel(current.beutel, beutel)) return;
      const next = { ...current, beutel };
      kreislaufBridge.stateRef.current = next;
      setKreislaufState(next);
    };
    const stopInventory = onBeutelChange(takeOver);
    // Die Bühne davor legt ihre liegende Beute erst beim Abbau in den Beutel, also nachdem diese hier ihn gelesen hat.
    const stored = storedBeutel();
    if (stored) takeOver(stored);
    return () => {
      stopInventory();
      kreislaufBridge.fx.dispose();
    };
  }, [kreislaufBridge]);

  const [hud, setHud] = useState<KloetzchenHudSnapshot>({
    deltaCount: doc.deltas.length,
    clip: 'stehen',
    grounded: true,
    inWater: false,
    aimingBlock: null,
    useTarget: null,
    fps: 60,
    drawCalls: 18,
    triangles: 0,
    lights: 3,
    isHost: true,
    netMode: 'offline',
    peerCount: 0,
    warnings: [],
    pos: [8.5, 12, 8.5],
  });

  const tableGame = useMemo(() => {
    if (!tablesEnabled()) return null;
    const i = nearestSiteIndex(variant.tableSites, hud.pos[0], hud.pos[2]);
    return i === null ? null : (variant.tables[i] ?? null);
  }, [hud.pos, variant]);
  // Portale (D3 #1897): Nähe zu einem Torbogen zeigt Schild und Knopf „Hindurchgehen“.
  const portalHere = useMemo(() => {
    if (!variant.portalSites || !portals || !onUsePortal) return null;
    const i = nearestSiteIndex(variant.portalSites, hud.pos[0], hud.pos[2], 3.4);
    return i === null ? null : (portals[i] ?? null);
  }, [hud.pos, variant, portals, onUsePortal]);
  const portalHereRef = useRef(portalHere);
  portalHereRef.current = portalHere;
  const onUsePortalRef = useRef(onUsePortal);
  onUsePortalRef.current = onUsePortal;
  // Orte (D4 #1905): Nähe zu Bühne, Spiegel, Rathaus, Brett und Ständen; Podest oben/unten über die Höhe der Füße.
  const orteOn = useMemo(() => !variant.lobby && Boolean(onPlaceAction) && orteEnabled() && !variant.ephemeral, [onPlaceAction, variant]);
  const activePlaces = useMemo(() => variant.places?.filter((p) => (p.id !== TRUHE_ID && p.id !== STAND_ID) || orteOn), [orteOn, variant]);
  const placeHere = useMemo(() => (activePlaces ? nearestPlace(activePlaces, hud.pos[0], hud.pos[1], hud.pos[2]) : null), [activePlaces, hud.pos]);
  /** Erster Knopf des Orts, der auch auf „Tischspiel öffnen“ (T, Steuerkreuz rechts) liegt. */
  const placePrimaryRef = useRef<(() => void) | null>(null);
  const zoneName = variant.zoneAt ? variant.zoneAt(hud.pos[0], hud.pos[2]) : null;
  // Ortsanzeige (G4 #1969): ohne eigene Zonen (Klötzchenland) nennt sie den Ort in der Nähe, sonst das Gelände (Wiese, Wald, Wüste …).
  const docGen = genOfDoc(doc);
  const docSeedHash = useMemo(() => hashVoxelSeed(doc.seed), [doc.seed]);
  const dungeonHere = !variant.zoneAt ? dungeonOrt(docGen, hud.pos, docSeedHash) : null;
  const biomeName = !variant.zoneAt && docGen >= 2 ? depthBelow(docGen, hud.pos, docSeedHash) > CAVE_DEPTH ? (dungeonHere ? dungeonOrtText(dungeonHere) : 'Höhle') : VOXEL_BIOME_NAMES[biomeAt(Math.floor(hud.pos[0]), Math.floor(hud.pos[2]), docSeedHash)] : null;
  const wege = useWegpunkte({ variant, seed: doc.seed, gen: docGen, code: code ?? null, entry: entryRef.current });
  const { waypoint, setWaypoint } = wege;
  const lichtsaeule = useMemo(() => (waypoint?.color ? { x: waypoint.x, z: waypoint.z, color: waypoint.color } : null), [waypoint]);
  // Minikarte (G2 #1967, G4 #1969): Tische, Orte und Tore als feste Zeichen, ich als Zeiger, der Wegpunkt als Kreuz. Feste Karten
  // (Dorf) haben einen festen Ausschnitt, Klötzchenland zeigt einen Ausschnitt rund um die eigene Lage (die große Karte den dreifachen).
  const mapRadius = variant.mapBounds ? null : (variant.mapRadius ?? null);
  const mapCenterX = Math.round(hud.pos[0] / KARTEN_RASTER);
  const mapCenterZ = Math.round(hud.pos[2] / KARTEN_RASTER);
  const mapBounds = useMemo(
    () => variant.mapBounds ?? (mapRadius ? kartenAusschnitt(mapCenterX * KARTEN_RASTER, mapCenterZ * KARTEN_RASTER, mapRadius) : null),
    [variant.mapBounds, mapRadius, mapCenterX, mapCenterZ],
  );
  const mapBoundsBig = useMemo(
    () => variant.mapBounds ?? (mapRadius ? kartenAusschnitt(mapCenterX * KARTEN_RASTER, mapCenterZ * KARTEN_RASTER, mapRadius * 3) : null),
    [variant.mapBounds, mapRadius, mapCenterX, mapCenterZ],
  );
  const mapOrte = useMemo<readonly KartenOrt[]>(() => {
    if (!variant.mapBounds && !mapRadius) return [];
    const tables = variant.tableSites.map(([x, z], i): KartenOrt => ({ id: `tisch-${i}`, name: variant.tables[i]?.name ?? 'Spieltisch', x: x + 0.5, z: z + 0.5, kind: 'item' }));
    const gates = (variant.portalSites ?? []).map(([x, z], i): KartenOrt => ({ id: `portal-${i}`, name: portals?.[i]?.name ?? 'Portal', x: x + 0.5, z: z + 0.5, kind: 'goal' }));
    const seen = new Set<string>();
    const places = (variant.places ?? []).flatMap((p): KartenOrt[] => {
      if (p.id.startsWith('stand-') || seen.has(p.name)) return [];
      seen.add(p.name);
      return [{ id: p.id, name: p.name, x: p.at[0] + 0.5, z: p.at[1] + 0.5, kind: 'goal' }];
    });
    return [...tables, ...gates, ...places];
  }, [variant, mapRadius, portals]);
  const mapPointsAll = useMemo<readonly MinimapPoint[]>(() => {
    if (!mapBounds) return [];
    const out: MinimapPoint[] = mapOrte.map((o) => ({ id: o.id, kind: o.kind, x: o.x, z: o.z }));
    if (waypoint) out.push({ id: 'wegpunkt', kind: 'target', x: waypoint.x, z: waypoint.z });
    for (const o of hud.others ?? []) out.push({ id: `mit-${o.id}`, kind: 'player', x: o.x, z: o.z });
    out.push({ id: 'ich', kind: 'self', x: hud.pos[0], z: hud.pos[2] });
    return out;
  }, [mapBounds, mapOrte, waypoint, hud.pos, hud.others]);
  // Nur Orte im Ausschnitt: sonst klebten sie am Kartenrand und zeigten eine falsche Lage. Ich und der Wegpunkt bleiben immer (am Rand = Richtung).
  const clipPoints = (points: readonly MinimapPoint[], bounds: typeof mapBounds): MinimapPoint[] =>
    bounds ? [...imAusschnitt(points.filter((p) => p.kind !== 'self' && p.kind !== 'target'), bounds), ...points.filter((p) => p.kind === 'self' || p.kind === 'target')] : [];
  const mapPoints = useMemo(() => clipPoints(mapPointsAll, mapBounds), [mapPointsAll, mapBounds]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapPointsBig = useMemo(() => clipPoints(mapPointsAll, mapBoundsBig), [mapPointsAll, mapBoundsBig]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapHint = waypoint ? 'Tippe auf die Karte, um den Wegpunkt zu verschieben.' : 'Tippe auf einen Ort oder eine Stelle: Dort setzt du einen Wegpunkt.';
  const pickOnMap = (x: number, z: number) => {
    const ort = naechsterKartenOrt(mapOrte, x, z);
    setWaypoint(ort ? { x: ort.x, z: ort.z, name: ort.name } : { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, name: null });
    setMapOpen(false);
  };
  const wetterRef = useRef<WetterAnzeige>({ zustand: { art: 'klar', wolken: 0, staerke: 0, schnee: false } });
  const tableGameRef = useRef(tableGame);
  tableGameRef.current = tableGame;
  const onOpenGameRef = useRef(onOpenGame);
  onOpenGameRef.current = onOpenGame;
  // Tische als Räume (D2 #1896): vor dem Verlassen der Seite merkt sich die Bühne den Ort, damit man danach hier weitermacht.
  const hudPosRef = useRef(hud.pos);
  hudPosRef.current = hud.pos;
  const rememberSpot = useCallback(() => {
    if (variant.tableRooms) saveReturnSpot(variant.id, hudPosRef.current[0], hudPosRef.current[2]);
  }, [variant]);
  const roomTables = variant.tableRooms === true && Boolean(onSitAtTable);
  const roomTablesRef = useRef(roomTables);
  roomTablesRef.current = roomTables;
  const sitAtTableRef = useRef(onSitAtTable);
  sitAtTableRef.current = onSitAtTable;
  const tableState = tableGame && tableStatus ? tableStatus(tableGame.game) : null;

  const actionTriggerRef = useRef<KloetzchenActions | null>(null);
  // Geländekarte (Klötzchenland): echte Blöcke statt nur Zeichen; feste Karten (Dorf) behalten die schlichte Minikarte.
  const karte = useKarte({
    variant,
    seed: doc.seed,
    gen: docGen,
    code: code ?? null,
    entry: entryRef.current,
    actionsRef: actionTriggerRef,
    points: mapPointsAll,
    others: hud.others,
    pos: hud.pos,
    room: roomState?.room ?? null,
    members: roomState?.room?.members,
    hidden: hiddenPeople,
    place: biomeName,
    names: MAP_NAMES,
    orte: mapOrte,
    wege,
  });
  const padContextRef = useRef(false);
  /** Führt die Kontexthandlung aus (LT „Benutzen“); gesetzt weiter unten, wo die Anlässe bekannt sind. */
  const contextRunRef = useRef<() => void>(() => undefined);
  /** Erste Handlung des Tiers bzw. Bewohners vor der Figur (aus dem Anlass „leben“). */
  const lifePrimaryRef = useRef<(() => void) | null>(null);
  // Sitzen, Lagerfeuer und Tafel (L5 #1872)
  const platzOn = useMemo(() => platzEnabled(), []);
  const [sitzt, setSitzt] = useState(false);
  // Angeln (#1944): Zustand der eigenen Figur an der Angelstelle (`null` = nicht am Angeln).
  const [angel, setAngel] = useState<{ phase: AngelPhase; stelle: string } | null>(null);
  const onAngelChange = useCallback((phase: AngelPhase | null, stelle: string | null) => setAngel(phase && stelle ? { phase, stelle } : null), []);
  // Parcours-Kurzstrecke (#2047): Anzeige des eigenen Laufs für das Ereignisband.
  const [parcoursAnsicht, setParcoursAnsicht] = useState<ParcoursAnsicht | null>(null);
  // Reiten (3.G): Art des Tiers, auf dem die eigene Figur sitzt; `mountTargetRef` = eigenes reitbares Tier vor der Figur.
  const [reitet, setReitet] = useState<string | null>(null);
  const reitetRef = useRef<string | null>(null);
  reitetRef.current = reitet;
  const mountTargetRef = useRef<string | null>(null);
  const [tafelN, setTafelN] = useState(1);

  // Meldungen laufen über das Ereignisband des HUD (Ablehnungen als `warning`, nie als Fenster).
  const showNotice = feed.push;

  // --- Liegende Beute (Item-System A2, #2039): im Raum bucht der Server, allein der Browser (`beuteBridge.ts`) ---
  const itemViewer = useCallback((): ItemViewer => {
    const room = roomState?.room;
    // Öffentlich heißt: kein gemeinsamer Kreis, Dritte dürfen spät mitnehmen; im privaten Raum ist der Raum der Kreis.
    const publicWorld = room ? room.lobby.isPublic !== false || Boolean(room.tavern) || Boolean(room.dorf) : true;
    return { id: roomState?.you ?? 'lokal', group: publicWorld ? null : 'raum', publicWorld };
  }, [roomState]);
  useBeute({ kreislauf: kreislaufBridge, room: Boolean(code), connection, viewer: itemViewer, ownColor: FIGURE_COLORS[playerFigure.top.color] ?? '#f2c84b', onSound, onNotice: showNotice });

  const youId = roomState?.you ?? 'lokal';
  const hostId = useMemo(() => {
    const members = roomState?.room?.members;
    if (!members || members.length === 0) return youId;
    return members[0]!.id;
  }, [roomState?.room?.members, youId]);

  const roomForPeople = roomState?.room ?? null;
  const people = useMemo(() => worldPeople(roomForPeople, roomState?.you ?? null, Date.now()), [roomForPeople, roomState?.you]);

  const nameOfPerson = useCallback((id: string) => (id === youId ? 'Du' : (roomForPeople?.members.find((m) => m.id === id)?.name ?? 'Jemand')), [roomForPeople, youId]);
  const isHiddenPerson = useCallback(
    (id: string) => {
      const m = roomForPeople?.members.find((x) => x.id === id);
      return isHiddenFor(hiddenPeople, { id, hiddenUntil: m?.hiddenUntil ?? null }, Date.now());
    },
    [hiddenPeople, roomForPeople],
  );
  const zusammenActions = useMemo<ZusammenActions>(() => {
    const act = () => actionTriggerRef.current?.social;
    const act2 = () => actionTriggerRef.current?.grab;
    return {
      highfive: (id) => act()?.highfive(id),
      highfiveNearest: () => act()?.highfiveNearest(),
      acceptHighfive: (id) => act()?.acceptHighfive(id),
      declineHighfive: (id) => {
        zusammen.declineHighfive(id);
        onSocialChange();
      },
      inviteGroup: (id) => act()?.inviteGroup(id),
      acceptGroup: (id) => act()?.acceptGroup(id),
      declineGroup: (id) => {
        zusammen.declineGroup(id);
        onSocialChange();
      },
      leaveGroup: () => act()?.leaveGroup(),
      ...(grabPrivateRef.current
        ? {
            grab: {
              invite: (id: string) => act2()?.invite(id),
              inviteNearest: () => act2()?.inviteNearest(),
              accept: (id: string) => act2()?.accept(id),
              decline: (id: string) => act2()?.decline(id),
              release: () => act2()?.release(),
            },
          }
        : {}),
      ...(onCreateGroupRoom && onEnterRoom
        ? {
            openGroupRoom: () => {
              void onCreateGroupRoom().then((opened) => {
                if (!opened) return;
                // Der Code geht nur gerichtet an die anderen Mitglieder; danach tritt die Leitung des Angebots selbst bei.
                act()?.offerRoom(opened.code, opened.key);
                window.setTimeout(() => onEnterRoom(opened.code), 700);
              });
            },
          }
        : {}),
      enterGroupRoom: () => {
        const offer = zusammen.roomOffer;
        if (!offer || !onEnterRoom) return;
        zusammen.clearRoomOffer();
        onSocialChange();
        onEnterRoom(offer.code, offer.key);
      },
      dismissGroupRoom: () => {
        zusammen.clearRoomOffer();
        onSocialChange();
      },
    };
  }, [onCreateGroupRoom, onEnterRoom, onSocialChange, zusammen, grabOn]);

  const isHost = !code || youId === hostId;
  // Öffentliche Welt: Niemand setzt sie zurück oder ändert das Baurecht (der Server weist beides ab).
  const leaderless = Boolean(code) && (roomState?.room?.lobby.isPublic === true || roomState?.room?.dorf === true || roomState?.room?.tavern === true);
  // Start: `?start=x,z` für Rundgänge und Messungen (auch im Klötzchenland), sonst der Ort vor dem Tisch (Rückkehr, D2 #1896), sonst der Startpunkt der Karte.
  const startXZ = useMemo(() => (variant.lobby ? startFromSearch() ?? (variant.tableRooms ? peekReturnSpot(variant.id) : null) : startFromSearch()) ?? variant.spawn, [variant]);
  useEffect(() => {
    // Der gemerkte Ort gilt für genau eine Rückkehr.
    if (variant.tableRooms) clearReturnSpot();
  }, [variant]);
  const lobbyBuild = useMemo(() => !variant.lobby || lobbyBuildEnabled(), [variant]);
  const canBuildHere = lobbyBuild && (!code || hasKloetzchenBuildPermission(doc.allowGuestsBuild, youId, hostId));
  // Bauwerkzeuge nur mit Schalter, nie im Dorf, und im Raum nur für Raumleitung oder Gäste mit Stufe „großbauen“.
  const canTools = bauOn && !variant.lobby && canBuildHere && (!code || hasKloetzchenToolPermission(doc, youId, code ? hostId : null));
  canToolsRef.current = canTools;
  useEffect(() => {
    if (canTools || hudMode !== 'werkzeuge') return;
    setHudMode('bauen');
    bauSitzung.aufheben();
    setBauRadOpen(false);
    bauChanged();
    showNotice('Die Bauwerkzeuge sind gerade nicht freigegeben.', 'info');
  }, [canTools, hudMode, bauSitzung, bauChanged, showNotice]);
  const forceTouch = typeof window !== 'undefined' && (window.location.hash.includes('touch=1') || window.location.search.includes('touch=1'));

  // Ruhiger Hinweis (Statusbereich des HUD, ohne Drucksprache), sobald 90 % der Änderungen belegt sind; einmal je Sitzung.
  const nearlyFullShownRef = useRef(false);
  const storageFullShownRef = useRef(false);
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const netSendRef = useRef<((ev: KloetzchenNetEvent) => void) | null>(null);
  const handleDocumentChanged = useCallback(
    (nextDoc: KloetzchenDocument, syncEvent?: KloetzchenNetEvent) => {
      if (!nearlyFullShownRef.current && kloetzchenNearlyFull(nextDoc)) {
        nearlyFullShownRef.current = true;
        feedRef.current.push(KLOETZCHEN_NEARLY_FULL_NOTICE, 'info');
      }
      // Setzt eine andere Leitung die Welt zurück, ist es nicht mehr die eigene: Die gespeicherte bleibt, wie sie ist.
      if (code && !isHost && (genOfDoc(nextDoc) !== genOfDoc(docRef.current) || (nextDoc.deltas.length === 0 && docRef.current.deltas.length > 0))) entryRef.current.save = storedKloetzchenGen(variant) === null;
      docRef.current = nextDoc;
      setDoc(nextDoc);
      if (!code || (isHost && entryRef.current.code === code && entryRef.current.save)) {
        // Passt die Welt nicht mehr in den Speicher des Geräts: einmal ruhig sagen statt still zu verlieren (WA-I1).
        if (!saveStoredKloetzchenDoc(nextDoc, variant) && !storageFullShownRef.current) {
          storageFullShownRef.current = true;
          feedRef.current.push(KLOETZCHEN_STORAGE_FULL_NOTICE, 'info');
        }
      }
      if (syncEvent) netSendRef.current?.(syncEvent);
    },
    [code, isHost, variant],
  );

  // Spielmodus (#2230): allein steht er im Dokument, im Raum führt ihn der Server (Abstimmung).
  const ballotKey = modeInfo?.ballot ? `${modeInfo.ballot.by}:${modeInfo.ballot.until}` : null;
  const [modeVote, setModeVote] = useState<{ key: string; yes: boolean } | null>(null);
  /** Karte für Neuankömmlinge: Hier gilt „Überleben“. */
  const [modeHint, setModeHint] = useState(false);
  const lastModeRef = useRef<{ mode: WorldMode; ballot: boolean; code: string | null } | null>(null);
  useEffect(() => {
    if (!survivalOn || (code && !roomState?.room)) return;
    const before = lastModeRef.current;
    lastModeRef.current = { mode: worldMode, ballot: ballotKey !== null, code: code ?? null };
    if (!before) {
      // Wer in eine Welt kommt, in der schon „Überleben“ gilt, erfährt es sofort.
      if (code && modeHere && worldMode === 'ueberleben') setModeHint(true);
      return;
    }
    if (before.code !== (code ?? null)) {
      setModeHint(Boolean(code) && modeHere && worldMode === 'ueberleben');
    } else if (worldMode === 'friedlich') setModeHint(false);
    if (before.mode !== worldMode) {
      showNotice(`Modus: ${WORLD_MODE_NAMES[worldMode]}`, 'info');
      // Die Raumleitung hält den Modus in ihrem Stand fest, damit er nach dem Raum noch gilt – nicht, wenn Fremde mitgestimmt haben.
      if (code && isHost && !modePublic) handleDocumentChanged(withModeInDoc(docRef.current, worldMode));
    } else if (before.ballot && ballotKey === null) showNotice(`Es bleibt beim Modus ${WORLD_MODE_NAMES[worldMode]}.`, 'info');
  }, [ballotKey, code, handleDocumentChanged, isHost, modeHere, modePublic, roomState?.room, showNotice, survivalOn, worldMode]);
  // Lehnt der Server die Frage ab, liegt das fast immer an der Pause nach einer Abstimmung.
  const modeAskedAt = useRef(0);
  const roomError = roomState?.error ?? null;
  useEffect(() => {
    if (!roomError || Date.now() - modeAskedAt.current > 4000) return;
    modeAskedAt.current = 0;
    showNotice('Nach einer Abstimmung ist kurz Pause. Frag in zwei Minuten noch einmal.', 'info');
  }, [roomError, showNotice]);
  const askMode = useCallback(async () => {
    const want: WorldMode = worldMode === 'ueberleben' ? 'friedlich' : 'ueberleben';
    const ok = await askConfirm({
      title: `Modus „${WORLD_MODE_NAMES[want]}“?`,
      text: code
        ? 'Alle in der Welt stimmen ab. Es zählt die Mehrheit; bei Gleichstand bleibt alles, wie es ist. Deine Bauten bleiben in jedem Modus erhalten.'
        : 'Du kannst jederzeit zurückwechseln. Deine Bauten bleiben in jedem Modus erhalten.',
      action: code ? 'Fragen' : 'Wechseln',
    });
    if (!ok) return;
    if (code) {
      modeAskedAt.current = Date.now();
      connection?.send({ type: 'worldMode', want });
    }
    else handleDocumentChanged(withModeInDoc(docRef.current, want));
  }, [code, connection, handleDocumentChanged, worldMode]);

  const handleResetWorld = useCallback(async () => {
    if (leaderless) return;
    if (code && !isHost) {
      showNotice('Nur die Tischleitung kann die Welt zurücksetzen.');
      return;
    }
    const ok = await askConfirm({
      title: variant.resetTitle,
      text: variant.resetText,
      action: 'Zurücksetzen',
    });
    if (!ok) return;
    karte.reset();
    // Automatischer Abgleich (`worldSync.ts` der Web-App): Die zurückgesetzte Welt überschreibt den bisherigen Welt-Platz nicht.
    if (!code) {
      try {
        window.localStorage.setItem(`${variant.storageKey}:zurueckgesetzt`, '1');
      } catch {
        /* ohne Speicher nichts zu merken */
      }
    }
    const fresh = {
      // Eine Welt behält beim Zurücksetzen ihre Version; mit Schalter wird sie zur Landschaft bzw. zur tiefen Welt, nie wieder flacher.
      ...createStarterKloetzchenDoc(docRef.current.seed, docRef.current.allowGuestsBuild, Math.max(freshGen, genOfDoc(docRef.current)) as VoxelGeneratorVersion),
      rev: docRef.current.rev + 1,
      allowGuestsBuild: docRef.current.allowGuestsBuild,
    };
    // Was in der alten Welt noch liegt, kommt vorher in den Beutel.
    kreislaufBridge?.items?.collectAll();
    actionTriggerRef.current?.rebuildFromDoc(fresh);
    if (!code) rememberRoomOfWorld(variant, null);
    handleDocumentChanged(fresh, resetEventOf(fresh, youId));
    showNotice('Startlandschaft wiederhergestellt.');
  }, [code, freshGen, handleDocumentChanged, isHost, leaderless, karte.reset, kreislaufBridge, showNotice, youId]);

  const handleToggleGuestRights = useCallback(() => {
    if (!isHost || leaderless) return;
    // Drei Stufen mit Bauwerkzeugen (3.E): nur schauen → bauen → Bauwerkzeuge; ohne Schalter nur schauen ⇄ bauen.
    const level = nextBuildLevel(buildLevelOf(docRef.current), bauOn && !variant.lobby);
    const rights = rightsOfLevel(level);
    const { guestTools: _old, ...rest } = docRef.current;
    void _old;
    const nextDoc: KloetzchenDocument = {
      ...rest,
      rev: docRef.current.rev + 1,
      allowGuestsBuild: rights.allowGuestsBuild,
      ...(rights.guestTools ? { guestTools: true as const } : {}),
    };
    handleDocumentChanged(nextDoc, {
      type: 'setRights',
      allowGuestsBuild: rights.allowGuestsBuild,
      ...(rights.guestTools ? { guestTools: true } : {}),
      by: youId,
    });
    showNotice(BUILD_LEVEL_NOTICES[level]);
  }, [bauOn, handleDocumentChanged, isHost, leaderless, showNotice, variant.lobby, youId]);

  // --- HUD (H1 #1804): Leiste, Beutel, Modus, Ziel, Fadenkreuz und Ereignisband aus `@brett-und-blatt/hud` ---
  // Echte Plätze mit Stapeln (nur mit Vorrat; der Baukasten behält die Leiste aus Verknüpfungen): Die Aufteilung wird bei jedem
  // neuen Beutel abgeglichen; Verbrauch nimmt zuerst vom gewählten bzw. angefassten Platz.
  const hasBag = Boolean(kreislaufBridge);
  const [arrangement, setArrangement] = useState<SlotLayout | null>(() => (kreislaufBridge ? loadPlaetze(kreislaufState.beutel, survivalActive) : null));
  const preferRef = useRef<SlotPrefer>({});
  const selectedRef = useRef(selectedSlot);
  selectedRef.current = selectedSlot;
  const plaetze = useMemo(() => {
    if (!hasBag) return null;
    const take = preferRef.current.take ?? selectedRef.current;
    return reconcileSlots(arrangement ?? [], kreislaufState.beutel, KLOETZCHEN_ITEMS, { ...preferRef.current, take, refill: take === selectedRef.current });
  }, [hasBag, arrangement, kreislaufState.beutel]);
  const beutelRef = useRef(kreislaufState.beutel);
  useEffect(() => {
    if (!plaetze) return;
    // Der Wunsch gilt, bis sich der Bestand wirklich geändert hat (im Raum antwortet erst die Raumleitung).
    if (beutelRef.current !== kreislaufState.beutel) preferRef.current = {};
    beutelRef.current = kreislaufState.beutel;
    if (JSON.stringify(plaetze) === JSON.stringify(arrangement)) return;
    setArrangement(plaetze);
    savePlaetze(plaetze);
  }, [plaetze, arrangement, kreislaufState.beutel]);
  const changePlaetze = useCallback((next: SlotLayout) => {
    setArrangement(next);
    savePlaetze(next);
  }, []);
  const windowSlots = useMemo(
    () =>
      plaetze
        ? {
            layout: plaetze,
            onChange: changePlaetze,
            onPrefer: (prefer: SlotPrefer) => {
              preferRef.current = prefer;
            },
            selected: selectedSlot,
          }
        : null,
    [plaetze, changePlaetze, selectedSlot],
  );
  const placeItem: ItemKey | null = plaetze ? ((plaetze[selectedSlot]?.item as ItemKey | undefined) ?? null) : (leiste[selectedSlot] ?? null);
  const placeBlockId = (placeItem ? ITEM_BLOCK[placeItem] : undefined) ?? PLACEABLE_VOXEL_BLOCKS[0]!.id;
  const hotbarDef = useMemo(() => (HOTBAR ? { ...HOTBAR, slots: leiste.map((item) => (item ? { kind: 'item' as const, item } : null)) } : null), [HOTBAR, leiste]);
  const beutelContainer = useMemo(() => beutelToContainer(kreislaufState.beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }), [kreislaufState.beutel]);
  const hotbarSlots = useMemo(() => {
    if (!hotbarDef) return [];
    if (!plaetze) return resolveHotbar(hotbarDef, { [BEUTEL_ID]: beutelContainer }, hudSpec.items, hudSpec.actions);
    const slots = hotbarDef.slots.map((_, index) => (plaetze[index] ? { kind: 'real' as const, ref: { container: 'plaetze', index } } : null));
    return resolveHotbar({ ...hotbarDef, slots }, { plaetze: slotContainer('plaetze', plaetze) }, hudSpec.items, hudSpec.actions);
  }, [hotbarDef, plaetze, beutelContainer, hudSpec.items, hudSpec.actions]);
  // Werkzeug in der Hand mit Abnutzungsbalken (G4 #1969): das zuletzt benutzte Werkzeug, solange es im Beutel liegt. Die Schläge zählt die
  // Bühne im Bild, deshalb liest eine gedrosselte Abfrage die Stufe (nur bei Wechsel der Stufe oder des Werkzeugs neu zeichnen).
  const lastToolRef = useRef<WearKey | null>(null);
  const [heldView, setHeldView] = useState<{ tool: WearKey; stage: number } | null>(null);
  useEffect(() => {
    if (!kreislaufBridge) return undefined;
    const read = () => {
      const now = kreislaufBridge.held.tool;
      if (now) lastToolRef.current = now;
      const tool = lastToolRef.current;
      const state = kreislaufBridge.stateRef.current;
      const owned = tool !== null && (state.beutel[tool] ?? 0) > 0;
      const stage = tool ? wearStageOf(state.abnutzung[tool] ?? 0) : 0;
      setHeldView((cur) => (!tool || !owned ? (cur ? null : cur) : cur && cur.tool === tool && cur.stage === stage ? cur : { tool, stage }));
    };
    read();
    const timer = window.setInterval(read, 600);
    return () => window.clearInterval(timer);
  }, [kreislaufBridge]);
  const heldTool = useMemo(
    () => (heldView ? { label: isToolKey(heldView.tool) ? toolName(heldView.tool) : isGearKey(heldView.tool) ? gearName(heldView.tool) : ITEM_NAMES[heldView.tool], icon: hudSpec.items.find((i) => i.id === heldView.tool)?.icon ?? null, meter: wearMeter(heldView.stage, WEAR_LABELS) } : null),
    [heldView, hudSpec.items],
  );
  // Geschenkte Baupläne (#1802): ein ruhiger Hinweis, sobald ein Fund einen neu freischaltet (nicht beim Laden).
  const seenFindsRef = useRef(kreislaufState.gesammelt);
  useEffect(() => {
    const before = seenFindsRef.current;
    seenFindsRef.current = kreislaufState.gesammelt;
    for (const plan of neueBauplaene(before, kreislaufState.gesammelt)) showNotice(`Neuer Bauplan: ${bauplanName(plan)}`, 'success');
  }, [kreislaufState.gesammelt, showNotice]);
  const goal = kreislaufBridge ? goalOf(kreislaufState) : null;
  const sammelbuch = useMemo(
    () => (kreislaufBridge && bookOpen ? kloetzchenSammelbuch({ gesammelt: kreislaufState.gesammelt, gebastelt: kreislaufState.gebastelt, tiere: animalsOn ? seenAnimals : null, ueberleben: survivalActive }) : null),
    [survivalActive, kreislaufBridge, bookOpen, kreislaufState.gesammelt, kreislaufState.gebastelt, animalsOn, seenAnimals],
  );
  const crosshairOn = cameraMode === 'first' || (cameraMode === 'vrDiorama' && vrEgoComfort);
  const touchShown = forceTouch || coarsePointer();

  const assignSlot = useCallback(
    (index: number, item: string) => {
      // Mit echten Plätzen darf alles in die Leiste; der erste Stapel dieser Art rückt auf den Platz.
      if (plaetze) {
        changePlaetze(bringToSlot(plaetze, KLOETZCHEN_ITEMS, item, index));
        setSelectedSlot(index);
        return;
      }
      if (!isLeisteItem(item, survivalActive)) {
        showNotice(`${ITEM_NAMES[item as ItemKey] ?? item} kann man nicht setzen – daraus wird gebastelt.`, 'warning');
        return;
      }
      const next = assignLeiste(leiste, index, item);
      setLeiste(next);
      saveLeiste(next, survivalActive);
      setSelectedSlot(index);
    },
    [leiste, plaetze, changePlaetze, setSelectedSlot, showNotice, survivalActive],
  );
  const changeLeiste = useCallback(
    (next: (ItemKey | null)[]) => {
      setLeiste(next);
      saveLeiste(next, survivalActive);
    },
    [survivalActive],
  );

  // Werkbank in der Nähe (#1841): beim offenen Beutel regelmäßig nachsehen, damit „Du brauchst: …“ stimmt.
  const [stations, setStations] = useState<string[]>([]);
  useEffect(() => {
    if (!bagOpen || !kreislaufBridge) return undefined;
    const look = () => {
      const now = kreislaufBridge.getStations();
      setStations((old) => (old.join() === now.join() ? old : now));
    };
    look();
    const timer = window.setInterval(look, 400);
    return () => window.clearInterval(timer);
  }, [bagOpen, kreislaufBridge]);

  // Angeheftetes Rezept (Gerät): steht über der Leiste, bis es reicht.
  const [pinned, setPinned] = useState<string | null>(() => readPin());
  const pinRecipe = useCallback((id: string | null) => {
    setPinned(id);
    writePin(id);
  }, []);
  // Eigene Kiste (#2039). Der Ref trägt den neuesten Inhalt: Sammelknöpfe und Basteln rechnen mehrmals hintereinander.
  const [eigeneSlots, setEigeneSlots] = useState<KisteSlots>(() => loadEigeneKiste());
  const eigeneRef = useRef(eigeneSlots);
  const storeEigene = useCallback((slots: KisteSlots) => {
    eigeneRef.current = slots;
    saveEigeneKiste(slots);
    setEigeneSlots(slots);
  }, []);
  /** Kisten, aus denen gebastelt werden darf: die eigene; Kisten als Blöcke nur allein (im Raum gehören sie allen). */
  const chestSources = useCallback((): ChestSource[] => {
    if (!kreislaufBridge) return [];
    const own: ChestSource = { key: EIGENE_SOURCE, slots: eigeneRef.current };
    if (connection) return [own];
    const kisten = docRef.current.kisten ?? {};
    return [own, ...kreislaufBridge.getChestsAround(Object.keys(kisten)).map((key) => ({ key, slots: kisten[key]! }))];
  }, [kreislaufBridge, connection]);
  const saveChestSources = useCallback(
    (changed: readonly ChestSource[]) => {
      let doc = docRef.current;
      for (const c of changed) {
        if (c.key === EIGENE_SOURCE) storeEigene(c.slots);
        else doc = withKisteInDoc(doc, c.key, c.slots);
      }
      if (doc === docRef.current) return;
      docRef.current = doc;
      handleDocumentChanged(doc);
    },
    [storeEigene, handleDocumentChanged],
  );
  const handleCraft = useCallback(
    (recipeId: string, times = 1) => {
      if (!kreislaufBridge) return;
      const recipe = RECIPES.find((r) => r.id === recipeId);
      // Kisten frisch lesen (Halten bastelt mehrmals hintereinander). Beutel zuerst, nur der Rest kommt aus den Kisten.
      const result = craftWithChests(kreislaufBridge.stateRef.current, chestSources(), recipeId, kreislaufBridge.getStations(), times);
      if (!result || !recipe) {
        const locked = bauplanReason(kreislaufBridge.stateRef.current.gesammelt, recipeId);
        showNotice(locked ? `${locked}.` : 'Dafür fehlen noch Zutaten.', 'warning');
        return;
      }
      const next = result.state;
      saveChestSources(result.changed);
      kreislaufBridge.onChange(next);
      showNotice(`Gebastelt: ${recipe.makes.count * times}× ${recipe.name}${result.changed.length > 0 ? ' (mit Zutaten aus der Kiste)' : ''}`, 'success');
      onSound?.('basteln-fertig');
      onGameEvent?.(gameEventName('crafted', recipe.id));
    },
    [kreislaufBridge, onGameEvent, onSound, showNotice, survivalActive, chestSources, saveChestSources],
  );

  /** Pflege an der Werkbank: alle Werkzeuge ohne Kosten wieder wie neu. */
  const handleRepair = useCallback(() => {
    if (!kreislaufBridge) return;
    const next = repairTools(kreislaufBridge.stateRef.current, kreislaufBridge.getStations());
    if (!next) {
      showNotice('Deine Werkzeuge sind in Ordnung.', 'info');
      return;
    }
    kreislaufBridge.onChange(next);
    showNotice('Deine Werkzeuge sind wieder wie neu.', 'success');
    onSound?.('stein-setzen');
  }, [kreislaufBridge, onSound, showNotice]);

  // --- Gemeinsame Kiste (H4 #1807): Behälter der Raumleitung, nur im Raum und mit Beutel ---
  const kisteNet = useMemo<KisteNet | null>(() => {
    if (!kreislaufOn || !connection) return null;
    const storage = typeof window === 'undefined' ? null : window.localStorage;
    return createKisteNet({
      // Ratenbremse je Gast (wie `WorldMessageBudget` des Transports, nur enger für Behälterzüge).
      budget: new WorldMessageBudget(8, 12),
      load: () => {
        try {
          return storage?.getItem(KISTE_STORAGE_KEY) ?? null;
        } catch {
          return null;
        }
      },
      save: (raw) => {
        try {
          storage?.setItem(KISTE_STORAGE_KEY, raw);
        } catch {
          // Speicher voll oder gesperrt: die Kiste lebt dann nur im Raum.
        }
      },
    });
  }, [kreislaufOn, connection]);
  const kisteView = useSyncExternalStore(
    useCallback((listener: () => void) => kisteNet?.subscribe(listener) ?? (() => undefined), [kisteNet]),
    () => kisteNet?.view() ?? null,
    () => null,
  );
  const kisteRefusal = useCallback(
    (reason: IntentRefusal | undefined) => {
      if (reason === 'busy') showNotice('Zu viele Züge auf einmal – kurz warten.', 'warning');
      else if (reason === 'full') showNotice('Die Kiste ist voll.', 'warning');
      else if (reason === 'stale') showNotice('Die Kiste hat sich gerade geändert – noch einmal versuchen.', 'warning');
      else showNotice('Das ging mit der Kiste nicht.', 'warning');
    },
    [showNotice],
  );
  useEffect(() => {
    if (!kisteNet || !kreislaufBridge) return;
    kisteNet.onGive = (stacks, ok, reason) => {
      if (stacks.length > 0) kreislaufBridge.onChange(receiveIntoBeutel(kreislaufBridge.stateRef.current, stacks));
      if (!ok) kisteRefusal(reason);
    };
    return () => {
      kisteNet.onGive = null;
    };
  }, [kisteNet, kreislaufBridge, kisteRefusal]);
  const handleKisteIntent = useCallback(
    (intent: HudIntent) => {
      if (!kisteNet || !kreislaufBridge) return;
      const r = kisteNet.submit(intent, kreislaufBridge.stateRef.current.beutel);
      if (r.ok) kreislaufBridge.onChange(withBeutel(kreislaufBridge.stateRef.current, r.beutel));
      else if (r.reason !== 'empty') kisteRefusal(r.reason);
    },
    [kisteNet, kreislaufBridge, kisteRefusal],
  );
  // --- Öfen und Werkbankstufen (#1802): allein im Dokument, im Raum bucht der Server ---
  const [ofenOpen, setOfenOpen] = useState<{ key: string; art: OfenArt } | null>(null);
  const ofenRef = useRef<OfenClient | null>(null);
  const [ofenRoom, setOfenRoom] = useState<{ stand: OfenStand; seeded: boolean } | null>(null);
  const creditRef = useRef<(stacks: readonly { item: string; count: number }[]) => boolean>(() => false);
  creditRef.current = (stacks) => {
    if (!kreislaufBridge) return false;
    kreislaufBridge.onChange(receiveIntoBeutel(kreislaufBridge.stateRef.current, stacks));
    return true;
  };
  useEffect(() => {
    if (!connection?.onWorldOfen) return undefined;
    const client = new OfenClient({
      send: (m) => connection.send(m),
      credit: (stacks) => creditRef.current(stacks),
      notice: (text) => showNotice(text, 'info'),
      grantLog: localStorageGrantLog('brett-und-blatt:welt:kloetzchenland:ofen-anteile'),
    });
    ofenRef.current = client;
    const stop = connection.onWorldOfen((m) => {
      client.receive(m);
      if (client.stand) setOfenRoom({ stand: client.stand, seeded: client.seeded });
    });
    const timer = window.setInterval(() => client.tick(), 500);
    return () => {
      stop();
      window.clearInterval(timer);
      client.dispose();
      ofenRef.current = null;
      setOfenRoom(null);
      setOfenOpen(null);
    };
  }, [connection, showNotice]);
  /** Maßgeblicher Stand: allein das Dokument, im Raum der Server (vor seinem ersten Stand: leer und gesperrt). */
  const ofenStand = useMemo<OfenStand>(
    () => (connection ? (ofenRoom?.seeded ? ofenRoom.stand : emptyOfenStand()) : ofenStandOfDoc(doc)),
    [connection, ofenRoom, doc],
  );
  const ofenStandRef = useRef(ofenStand);
  ofenStandRef.current = ofenStand;
  if (kreislaufBridge) kreislaufBridge.benches = () => ofenStandRef.current.werkbaenke;
  // Raumleitung: den Stand der mitgebrachten Welt einmal melden; danach gilt der Server, das Dokument folgt ihm.
  const seedAsked = useRef(false);
  useEffect(() => {
    if (!ofenRoom) {
      seedAsked.current = false;
      return;
    }
    if (!ofenRoom.seeded) {
      if (seedAsked.current || !entryHost || entryRef.current.code !== code || !ofenRef.current) return;
      seedAsked.current = true;
      ofenRef.current.seed(entryRef.current.carried ? ofenStandOfDoc(docRef.current) : emptyOfenStand());
      return;
    }
    const before = JSON.stringify(ofenStandOfDoc(docRef.current));
    const stand = ofenRoom.stand;
    // Zeitpunkte verschieben sich beim Umrechnen um Millisekunden: erst ab einer Sekunde Unterschied neu speichern.
    const rough = (s: string) => s.replace(/"ready":(\d+)/g, (_, n: string) => `"ready":${Math.round(Number(n) / 2000)}`);
    if (rough(before) === rough(JSON.stringify(stand))) return;
    const next = withOfenInDoc(docRef.current, stand);
    docRef.current = next;
    handleDocumentChanged(next);
  }, [ofenRoom, entryHost, code, handleDocumentChanged]);
  const ofenLocked = connection ? (ofenRoom?.seeded ? null : 'Gemeinsame Öfen sind an diesem Tisch gerade nicht bereit.') : null;
  const runOfen = useCallback(
    (action: OfenAction) => {
      if (!kreislaufBridge) return;
      const state = kreislaufBridge.stateRef.current;
      if (connection) {
        const client = ofenRef.current;
        if (!client || !client.seeded) return;
        const paid = client.canSubmit() ? debitOfen(state, ofenCost(action)) : null;
        if (!paid) {
          showNotice(client.canSubmit() ? 'Dafür fehlen noch Zutaten.' : OFEN_REFUSALS.tooFast, 'warning');
          return;
        }
        kreislaufBridge.onChange(paid);
        client.submit(action);
        return;
      }
      const r = ofenLocal(ofenStandOfDoc(docRef.current), state, action, ofenOpId(), Date.now());
      if (!r.ok) {
        showNotice(r.why === 'missing' ? 'Dafür fehlen noch Zutaten.' : OFEN_REFUSALS[r.why], 'warning');
        return;
      }
      kreislaufBridge.onChange(r.state);
      const next = withOfenInDoc(docRef.current, r.stand);
      docRef.current = next;
      handleDocumentChanged(next);
      if (action.act === 'collect') onSound?.('basteln-fertig');
    },
    [kreislaufBridge, connection, showNotice, handleDocumentChanged, onSound],
  );
  // --- Kisten als Blöcke (3.C, #1843): Inhalt im Dokument (`kisten`), im Raum entscheidet die Raumleitung ---
  const [kisteOpenKey, setKisteOpenKey] = useState<string | null>(null);
  const kistenNet = useMemo(() => {
    if (!kreislaufOn || !connection) return null;
    return createKistenNet({
      budget: new WorldMessageBudget(8, 12),
      load: (key) => docRef.current.kisten?.[key],
      onChange: (key, slots) => {
        const next = withKisteInDoc(docRef.current, key, slots);
        docRef.current = next;
        handleDocumentChanged(next);
      },
    });
    // `handleDocumentChanged` hängt nur an Raum und Rolle; das Netz entsteht je Verbindung neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kreislaufOn, connection]);
  const kistenVersion = useSyncExternalStore(
    useCallback((listener: () => void) => kistenNet?.subscribe(listener) ?? (() => undefined), [kistenNet]),
    () => kistenNet?.version() ?? 0,
    () => 0,
  );
  const kistenAccess = useMemo<KistenAccess>(
    () => ({
      net: kistenNet,
      hasContent: (key) => {
        if (ofenStandRef.current.oefen[key] || ofenStandRef.current.werkbaenke[key]) return true;
        return kistenNet ? kistenNet.hasContent(key) : Object.hasOwn(docRef.current.kisten ?? {}, key);
      },
      fullNotice: (key, block) => {
        if (block === BLOCK_WERKBANK) return ofenStandRef.current.werkbaenke[key] ? WERKBANK_NOTICE_FULL : null;
        if (ofenArtOfBlock(block)) return ofenStandRef.current.oefen[key] ? OFEN_NOTICE_FULL : null;
        const full = kistenNet ? kistenNet.hasContent(key) : Object.hasOwn(docRef.current.kisten ?? {}, key);
        return block === BLOCK_KISTE && full ? KISTE_NOTICE_FULL : null;
      },
      openOven: (key, art) => {
        if (!kreislaufBridge) {
          showNotice('Den Ofen öffnest du im Spielmodus mit Beutel.', 'info');
          return;
        }
        setOfenOpen({ key, art });
      },
      open: (key) => {
        if (!kreislaufBridge) {
          showNotice('Die Kiste öffnest du im Spielmodus mit Beutel.', 'info');
          return;
        }
        // Höhlenfund (3.F): fester Inhalt, einmal je Spieler; die Merkliste liegt auf dem Gerät.
        const pos = key.split(',').map(Number) as [number, number, number];
        const fund = pos.length === 3 && pos.every(Number.isInteger) ? fundAt(docRef.current, pos) : null;
        if (fund) {
          const taken = loadFunde();
          if (!taken.includes(fund.key)) {
            kreislaufBridge.onChange(receiveIntoBeutel(kreislaufBridge.stateRef.current, fund.stacks));
            saveFunde(withFund(taken, fund.key));
            showNotice(fundText(fund.stacks, ITEM_NAMES), 'success');
          }
        }
        setKisteOpenKey(key);
        onSound?.('kiste-auf');
      },
    }),
    [kistenNet, kreislaufBridge, showNotice, onSound],
  );
  const kisteBlockView = useMemo(() => {
    if (!kisteOpenKey) return null;
    void kistenVersion;
    return kistenNet?.view(kisteOpenKey) ?? containerOfSlots(doc.kisten?.[kisteOpenKey], kistenNet ? 'host' : 'local');
  }, [kisteOpenKey, kistenNet, kistenVersion, doc.kisten]);
  useEffect(() => {
    if (!kistenNet || !kreislaufBridge) return;
    kistenNet.onGive = (stacks, ok, reason) => {
      if (stacks.length > 0) kreislaufBridge.onChange(receiveIntoBeutel(kreislaufBridge.stateRef.current, stacks));
      if (!ok) kisteRefusal(reason);
    };
    return () => {
      kistenNet.onGive = null;
    };
  }, [kistenNet, kreislaufBridge, kisteRefusal]);
  const handleKistenIntent = useCallback(
    (intent: HudIntent) => {
      if (!kisteOpenKey || !kreislaufBridge) return;
      const state = kreislaufBridge.stateRef.current;
      if (kistenNet) {
        const r = kistenNet.submit(kisteOpenKey, intent, state.beutel);
        if (r.ok) kreislaufBridge.onChange(withBeutel(state, r.beutel));
        else if (r.reason !== 'empty') kisteRefusal(r.reason);
        return;
      }
      // Allein: Behälter mit `authority: 'local'`, Umlagern über `applyIntent` (hud-inventar.md 2.5).
      const r = applyKistenLocal(docRef.current.kisten, kisteOpenKey, state.beutel, intent);
      if (!r.ok) {
        if (r.reason !== 'empty') kisteRefusal(r.reason);
        return;
      }
      kreislaufBridge.onChange(withBeutel(state, r.beutel));
      const next = withKisteInDoc(docRef.current, kisteOpenKey, r.kisten[kisteOpenKey] ?? []);
      docRef.current = next;
      handleDocumentChanged(next);
    },
    [kisteOpenKey, kistenNet, kreislaufBridge, kisteRefusal, handleDocumentChanged],
  );
  // --- Eigene Kiste (Item-System A2, #2039): persönlich, nur der Besitzer, verfällt nie; auch allein und im Raum ---
  const [eigeneOpen, setEigeneOpen] = useState(false);
  const eigeneView = useMemo(() => containerOfEigene(eigeneSlots), [eigeneSlots]);
  const handleEigeneIntent = useCallback(
    (intent: HudIntent) => {
      if (!kreislaufBridge) return;
      const state = kreislaufBridge.stateRef.current;
      const r = applyEigeneKiste(eigeneRef.current, state.beutel, intent);
      if (!r.ok) {
        // `filter` gibt es hier nur für die Öfen (`NUR_IM_BEUTEL`).
        if (r.reason === 'filter') showNotice('Öfen bleiben in deinem Beutel.', 'info');
        else if (r.reason !== 'empty') kisteRefusal(r.reason);
        return;
      }
      kreislaufBridge.onChange(withBeutel(state, r.beutel));
      storeEigene(r.slots);
    },
    [kreislaufBridge, kisteRefusal, storeEigene, showNotice],
  );
  // --- Ablegen und Kreiskiste (Item-System B, #2040): nur im geschlossenen Kreis (privater Raum, Party, Klasse) ---
  const roomForCircle = roomState?.room ?? null;
  // Öffentlich ist alles außer einem privaten Raum; ob der Server die Kreiskiste anbietet, zeigt erst sein Stand (`kreisView`).
  const circleWorld = Boolean(roomForCircle) && roomForCircle!.lobby.isPublic === false && !roomForCircle!.tavern && !roomForCircle!.dorf;
  const creditBeutel = useCallback(
    (item: string, count: number) => {
      if (!kreislaufBridge || count < 1 || !(ITEM_KEYS as readonly string[]).includes(item)) return;
      kreislaufBridge.onChange(collectDrops(kreislaufBridge.stateRef.current, [{ item: item as (typeof ITEM_KEYS)[number], count }]));
    },
    [kreislaufBridge],
  );
  const kreisRef = useRef<KreisKisteClient | null>(null);
  const [kreisView, setKreisView] = useState<ChestView | null>(null);
  const [kreisOpen, setKreisOpen] = useState(false);
  useEffect(() => {
    if (!kreislaufBridge || !connection?.onWorldChest || !circleWorld) return;
    const client = new KreisKisteClient({
      send: (m) => connection.send(m),
      credit: creditBeutel,
      notice: (text) => showNotice(text, 'info'),
      grantLog: localStorageGrantLog(),
    });
    kreisRef.current = client;
    const stop = connection.onWorldChest((m: ChestMessage) => {
      client.receive(m);
      setKreisView(client.view);
    });
    const timer = window.setInterval(() => client.tick(performance.now()), 500);
    // Stand und offene Anteile anfordern: der erste Stand kam vielleicht, bevor die Bühne zuhörte.
    connection.send({ type: 'worldChest', op: `s${Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')}`, action: { act: 'sync' } });
    return () => {
      stop();
      window.clearInterval(timer);
      client.dispose();
      kreisRef.current = null;
      setKreisView(null);
      setKreisOpen(false);
    };
  }, [kreislaufBridge, connection, circleWorld, creditBeutel, showNotice]);
  const kreisContainer = useMemo(() => containerOfKreis(kreisView), [kreisView]);
  const handleKreisIntent = useCallback(
    (intent: HudIntent) => {
      const client = kreisRef.current;
      if (!client || !kreislaufBridge) return;
      const step = kreisStepOf(intent, beutelContainer, kreisContainer);
      if (!step) return;
      const now = performance.now();
      if (step.kind === 'take') {
        if (!client.take(step.slot, Math.min(step.count, 99), now)) showNotice('Zu viele Züge auf einmal – kurz warten.', 'warning');
        return;
      }
      if (kreisView && !kreisView.you.put) {
        showNotice('Die Leitung hat die Kreiskiste gesperrt.', 'warning');
        return;
      }
      const count = Math.min(step.count, 99);
      const state = kreislaufBridge.stateRef.current;
      const next = client.canSubmit() ? debitBeutel(state.beutel, step.item, count) : null;
      if (!next) {
        showNotice(client.canSubmit() ? 'Das ging nicht.' : 'Zu viele Züge auf einmal – kurz warten.', 'warning');
        return;
      }
      // Erst aus dem Beutel, dann der Vorgang; bei Ablehnung kommt die Menge zurück (`KreisKisteClient.receive`).
      kreislaufBridge.onChange(withBeutel(state, next));
      client.put(step.item, count, now);
    },
    [beutelContainer, kreisContainer, kreisView, kreislaufBridge, showNotice],
  );
  const kreisMembers = useMemo(() => (roomForCircle?.members ?? []).filter((m) => m.connected).map((m) => ({ id: m.id, name: m.name })), [roomForCircle?.members]);
  // Ablegen in die Welt: nur wo der Raum geschlossen ist (zur Laufzeit je Raum, nicht fest); der Server prüft es noch einmal.
  const dropOn = Boolean(kreislaufBridge?.items) && circleWorld;
  const dropSpec = useMemo(
    () =>
      dropOn
        ? {
            label: 'In die Welt ablegen',
            allowed: (ref: SlotRef) => ref.container === BEUTEL_ID,
            run: (ref: SlotRef, count: number) => {
              const bridge = kreislaufBridge;
              const items = bridge?.items;
              if (!bridge || !items) return;
              const stack = beutelContainer.slots[ref.index];
              if (!stack) return;
              const n = Math.min(count, stack.count, 99);
              const state = bridge.stateRef.current;
              const next = debitBeutel(state.beutel, stack.item, n);
              if (!next) return;
              const at = hudPosRef.current;
              // Erst aus dem Beutel; erscheint der Wurf nicht binnen 3 s (Server lehnt ab), geht er zurück (`awaiting`).
              bridge.onChange(withBeutel(state, next));
              items.send({ type: 'worldItemSpawn', items: [{ item: stack.item, count: n, pos: [at[0], at[1] + 0.6, at[2]], src: 'drop' }] });
              items.awaiting.push({ item: stack.item, count: n, at: performance.now() });
            },
          }
        : undefined,
    [dropOn, kreislaufBridge, beutelContainer],
  );
  // --- Tauschfenster unter Freunden (Item-System C, #2041): nur im geschlossenen Kreis und nur mit Schalter ---
  const tauschRef = useRef<TauschClient | null>(null);
  const [tauschView, setTauschView] = useState<TradeView | null>(null);
  const [tauschOpen, setTauschOpen] = useState(false);
  useEffect(() => {
    if (!tradeOn || !kreislaufBridge || !connection?.onWorldTrade || !circleWorld) return;
    const client = new TauschClient({
      send: (m) => connection.send(m),
      credit: creditBeutel,
      notice: (text) => showNotice(text, 'info'),
      grantLog: localStorageTradeLog(),
    });
    tauschRef.current = client;
    const stop = connection.onWorldTrade((m: TradeMessage) => {
      const before = client.view?.trade ?? null;
      client.receive(m);
      const now = client.view;
      setTauschView(now);
      const t = now?.trade ?? null;
      // Eine neue Einladung, die Annahme oder das Prüffenster öffnen das Fenster von selbst; Schließen bricht nichts ab.
      if (t && (!before || before.stage !== t.stage || before.id !== t.id)) setTauschOpen(true);
      if (!t && before) setTauschOpen(false);
    });
    const timer = window.setInterval(() => client.tick(performance.now()), 500);
    client.sync();
    return () => {
      stop();
      window.clearInterval(timer);
      client.dispose();
      tauschRef.current = null;
      setTauschView(null);
      setTauschOpen(false);
    };
  }, [tradeOn, kreislaufBridge, connection, circleWorld, creditBeutel, showNotice]);
  const tauschContainer = useMemo(() => containerOfTausch(tauschView?.trade?.mine), [tauschView]);
  const handleTauschIntent = useCallback(
    (intent: HudIntent) => {
      const client = tauschRef.current;
      if (!client || !kreislaufBridge) return;
      const step = tauschStepOf(intent, beutelContainer, tauschContainer);
      if (!step) return;
      const now = performance.now();
      const count = Math.min(step.count, 99);
      if (step.kind === 'withdraw') {
        if (!client.withdraw(step.item, count, now)) showNotice('Zu viele Züge auf einmal – kurz warten.', 'warning');
        return;
      }
      const state = kreislaufBridge.stateRef.current;
      const next = client.canSubmit() ? debitBeutel(state.beutel, step.item, count) : null;
      if (!next) {
        showNotice(client.canSubmit() ? 'Das ging nicht.' : 'Zu viele Züge auf einmal – kurz warten.', 'warning');
        return;
      }
      // Erst aus dem Beutel, dann der Vorgang; bei Ablehnung kommt die Menge zurück (`TauschClient.receive`).
      kreislaufBridge.onChange(withBeutel(state, next));
      client.offer(step.item, count, now);
    },
    [beutelContainer, tauschContainer, kreislaufBridge, showNotice],
  );
  const reportPerson = useCallback(
    (id: string) => {
      connection?.send({ type: 'reportMember', member: id });
      setReportedPeople((cur) => new Set(cur).add(id));
      setHiddenPeople((cur) => (cur.has(id) ? cur : toggleHidden(cur, id)));
    },
    [connection],
  );
  // --- Bauwerkzeuge (3.E, #1845): Rahmen, Werkzeug, Vorschau und Verlauf; die Bühne setzt die Zellen nach und nach ---
  const inRoom = Boolean(code);
  const bauSelection = useMemo(() => {
    void bauTick;
    return hudMode === 'werkzeuge' ? bauSitzung.anzeige(inRoom) : null;
  }, [bauTick, hudMode, bauSitzung, inRoom]);
  const bauPlan = useCallback(
    (ziel: BauPunkt | null) => {
      const bau = actionTriggerRef.current?.bau;
      if (!bau) return;
      const yaw = bau.aim()?.yaw ?? 0;
      // Gewählter Block der Leiste, ausgerichtet wie beim Setzen (Förderband, Treppe …); kostenfrei wie die Vorlagen.
      if (!placeItem) {
        showNotice('Wähle zuerst einen Block in der Leiste.', 'warning');
        return;
      }
      const block = facingBlock(placeBlockId, yaw);
      const r = bauSitzung.plane({ read: bau.read, block, meta: placementMeta(shapeOf(block), yaw), inRoom, schutz: bauSchutz(bau.hasContent), ziel });
      if (!r.ok) showNotice(r.reason, 'warning');
      else if (r.vorhaben.werkzeug === 'kopieren') showNotice(`${r.vorhaben.text} Jetzt „Einfügen“ wählen.`, 'success');
      else showNotice(`${r.vorhaben.text} Noch einmal „Ausführen“ zum Bauen.`);
      bauChanged();
    },
    [bauChanged, bauSitzung, inRoom, placeBlockId, placeItem, showNotice],
  );
  const bauSecondary = useCallback(() => {
    const bau = actionTriggerRef.current?.bau;
    if (!bau) return;
    const aim = bau.aim();
    if (!aim) {
      showNotice('Kein Block in Reichweite.', 'warning');
      return;
    }
    if (bauSitzung.werkzeug === 'einfuegen') {
      bauPlan(aim.place);
      return;
    }
    showNotice(bauSitzung.setzeEcke(aim.block, aim.blockId, inRoom));
    bauChanged();
  }, [bauChanged, bauPlan, bauSitzung, inRoom, showNotice]);
  const bauActionRef = useRef<(id: string) => void>(() => undefined);
  bauActionRef.current = (id: string) => {
    const bau = actionTriggerRef.current?.bau;
    if (!bau) return;
    if (id === 'aufheben') {
      bauSitzung.aufheben();
      showNotice('Rahmen aufgehoben.');
      bauChanged();
      return;
    }
    if (bau.busy()) {
      showNotice('Es wird noch gebaut – gleich geht es weiter.', 'warning');
      return;
    }
    if (id === 'ausfuehren') {
      const v = bauSitzung.vorhaben;
      if (v) {
        if (bau.run(v.zellen, 'neu')) {
          bauSitzung.vorhaben = null;
          onGameEvent?.('placed');
        } else showNotice('Bauen ist hier gerade nicht erlaubt.', 'warning');
      } else if (bauSitzung.werkzeug === 'drehen' || bauSitzung.werkzeug === 'spiegeln') {
        bauPickRef.current(bauSitzung.werkzeug);
        return;
      } else bauPlan(bauSitzung.werkzeug === 'einfuegen' ? (bau.aim()?.place ?? null) : null);
      bauChanged();
      return;
    }
    const step = id === 'rueckgaengig' ? bauVerlauf.nimmRueckgaengig() : bauVerlauf.nimmWiederholen();
    if (!step) {
      showNotice(id === 'rueckgaengig' ? 'Nichts zum Rückgängigmachen.' : 'Nichts zum Wiederholen.');
      return;
    }
    if (!bau.run(umkehrZellen(step), id === 'rueckgaengig' ? 'rueck' : 'wieder')) {
      // Nicht angenommen: Schritt bleibt, wo er war.
      if (id === 'rueckgaengig') bauVerlauf.nachWiederholen(step);
      else bauVerlauf.nachRueckgaengig(step);
      showNotice('Bauen ist hier gerade nicht erlaubt.', 'warning');
    }
    bauChanged();
  };
  const bauPickRef = useRef<(id: BauWerkzeug) => void>(() => undefined);
  bauPickRef.current = (id: BauWerkzeug) => {
    setBauRadOpen(false);
    if (id === 'drehen' || id === 'spiegeln') {
      showNotice(id === 'drehen' ? bauSitzung.dreheAblage() : bauSitzung.spiegeleAblage());
      if (bauSitzung.ablage) bauSitzung.werkzeug = 'einfuegen';
    } else {
      bauSitzung.werkzeug = id;
      bauSitzung.vorhaben = null;
      const t = BAU_WERKZEUGE.find((w) => w.id === id)!;
      showNotice(`Werkzeug: ${t.label}. ${t.note}`);
    }
    bauChanged();
  };
  const onBauDone = useCallback(
    (kind: 'neu' | 'rueck' | 'wieder', geaendert: BauAenderung[], fremd: number) => {
      if (kind === 'neu') bauVerlauf.neu(geaendert);
      else if (kind === 'rueck') bauVerlauf.nachRueckgaengig(geaendert);
      else bauVerlauf.nachWiederholen(geaendert);
      if (fremd > 0) showNotice(`${bloeckeText(fremd)} ${fremd === 1 ? 'blieb' : 'blieben'} stehen – dort hat jemand weitergebaut, oder ${fremd === 1 ? 'er ist' : 'sie sind'} geschützt.`, 'info');
      bauChanged();
    },
    [bauChanged, bauVerlauf, showNotice],
  );

  // Kisten in der Nähe nur nachsehen, solange es jemand sieht (Rezeptbuch oder angeheftetes Rezept).
  const [nearChests, setNearChests] = useState<string[]>([]);
  useEffect(() => {
    if (!(bagOpen || pinned) || !kreislaufBridge || connection) {
      setNearChests((old) => (old.length === 0 ? old : []));
      return undefined;
    }
    const look = () => {
      const now = kreislaufBridge.getChestsAround(Object.keys(docRef.current.kisten ?? {}));
      setNearChests((old) => (old.join(';') === now.join(';') ? old : now));
    };
    look();
    const timer = window.setInterval(look, 400);
    return () => window.clearInterval(timer);
  }, [bagOpen, pinned, kreislaufBridge, connection]);
  const storedStock = useMemo(
    () => chestStock([{ key: EIGENE_SOURCE, slots: eigeneSlots }, ...nearChests.map((key) => ({ key, slots: doc.kisten?.[key] ?? [] }))]),
    [eigeneSlots, nearChests, doc.kisten],
  );
  /** Beutel und Kisten zusammen: „habe / brauche“, Sperrgrund und angeheftetes Rezept. */
  const craftStock = useMemo(() => withStock(kreislaufState.beutel, storedStock), [kreislaufState.beutel, storedStock]);
  const haveForCraft = useCallback((item: string) => countOf(craftStock, item as ItemKey), [craftStock]);
  const haveInChest = useCallback((item: string) => countOf(storedStock, item as ItemKey), [storedStock]);
  const openWorkbench = useCallback((key?: string): boolean => {
    if (!kreislaufBridge) return false;
    setBenchKey(key ?? null);
    setAtWorkbench(true);
    setBagOpen(true);
    return true;
  }, [kreislaufBridge]);
  const pinRecipeDef = pinned && kreislaufBridge ? (hudSpec.recipes ?? []).find((r) => r.id === pinned) : undefined;
  const pinLocked = pinRecipeDef ? bauplanReason(kreislaufState.gesammelt, pinRecipeDef.id) : null;
  const pinNote = pinRecipeDef ? (pinLocked ? `${pinRecipeDef.name}: ${pinLocked}` : pinText(pinRecipeDef, hudSpec.items, haveForCraft)) : null;

  const vrStoreRef = useRef<WorldVrStore | null>(null);
  const hasReactions = (reactionChoices.length > 0 && Boolean(onReactionPick)) || Boolean(connection);
  const onHudAction = useCallback(
    (id: string) => {
      if (id === 'bag') setBagOpen((open) => !open);
      // In der Brille hängt die Geländekarte schon als Tafel im Raum; nur ohne sie öffnet das Fenster.
      else if (id === 'map') {
        if (!(karte.active && vrStoreRef.current?.presenting)) setMapOpen((open) => !open);
      }
      else if (id === 'radial') {
        if (hasReactions) setRadialOpen((open) => !open);
      } else if (id === 'menu') setMenuOpen((open) => !open);
      else if (id === 'mode') toggleMode();
      else if (id === 'drehen') {
        if (vorlagenWahl.vorlage) setViertel((q) => (q + 1) % 4);
      } else if (id === 'benutzen') {
        // Kontexttaste (LT, #1964): genau die Handlung, die das Ereignisband gerade anbietet.
        contextRunRef.current();
      } else if (id === 'werkzeug') {
        if (hudModeRef.current === 'werkzeuge') setBauRadOpen((open) => !open);
      } else if (id === 'ausfuehren' || id === 'rueckgaengig' || id === 'wiederholen' || id === 'aufheben') {
        if (hudModeRef.current === 'werkzeuge') bauActionRef.current(id);
      } else if (id === 'tisch') {
        const g = tableGameRef.current;
        if (g && roomTablesRef.current && sitAtTableRef.current) {
          rememberSpot();
          sitAtTableRef.current(g.game);
        } else if (g && onOpenGameRef.current) {
          rememberSpot();
          onOpenGameRef.current(g.game);
        } else if (portalHereRef.current && onUsePortalRef.current) {
          rememberSpot();
          onUsePortalRef.current(portalHereRef.current.id);
        } else {
          placePrimaryRef.current?.();
        }
      } else if (id === 'sitzen') {
        // Reiten (3.G): auf dem Tier steigt dieselbe Taste ab; vor dem eigenen Tier steigt sie auf.
        if (reitetRef.current) actionTriggerRef.current?.life?.({ kind: 'tier', id: '', action: 'absteigen' });
        else if (mountTargetRef.current) actionTriggerRef.current?.life?.({ kind: 'tier', id: mountTargetRef.current, action: 'aufsteigen' });
        else if (actionTriggerRef.current?.angeln.behandeln()) return;
        else actionTriggerRef.current?.sitzen.umschalten();
      }
    },
    [toggleMode, hasReactions, rememberSpot, karte.active],
  );
  const windowOpen = tauschOpen || kreisOpen || eigeneOpen || bagOpen || mapOpen || radialOpen || menuOpen || social !== null || ofenOpen !== null || kisteOpenKey !== null || bauRadOpen || overlayOpen;
  useHudKeys({
    spec: hudSpec,
    mode: hudMode,
    onSlot: (index) => {
      if (index < leiste.length) setSelectedSlot(index);
    },
    onAction: onHudAction,
    enabled: !windowOpen,
  });
  // `Q` legt wie in Minecraft eins aus der Hand ab, nur wo Ablegen erlaubt ist (geschlossener Raum).
  useEffect(() => {
    if (windowOpen || !dropSpec || !placeItem) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'KeyQ' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select') || document.querySelector('[aria-modal="true"]')) return;
      const index = beutelContainer.slots.findIndex((s) => s?.item === placeItem);
      if (index < 0) return;
      event.preventDefault();
      dropSpec.run({ container: BEUTEL_ID, index }, 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [windowOpen, dropSpec, placeItem, beutelContainer]);
  // Controller: Y Beutel, Steuerkreuz Modus/Reaktionen/Drehen/Tisch; B, A und LB/RB bleiben in der Welt (H2 #1805).
  useHudPad({ spec: hudSpec, mode: hudMode, onAction: onHudAction, enabled: !windowOpen });

  // Fenster offen: Mausfang lösen (Abschnitt 3.3), die Welt läuft dahinter weiter.
  useEffect(() => {
    if (windowOpen && typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
  }, [windowOpen]);

  const hasShield = survivalActive && bestShield(kreislaufState.beutel) !== null;
  const statusBars = useMemo<StatusBar[]>(
    () => (vitals ? [{ id: 'mut', label: 'Mut', value: vitals.mut, max: MUT_MAX, tone: 'good' }, { id: 'satt', label: 'Satt', value: vitals.satt, max: SATT_MAX, tone: 'paint' }] : []),
    [vitals],
  );
  const lastSattRef = useRef(SATT_MAX);
  const onVitals = useCallback(() => {
    if (!nightRun) return;
    const { mut, satt } = nightRun.vitals;
    saveVitals(nightRun.vitals);
    if (lastSattRef.current > 0 && satt === 0) feedRef.current.push('Du hast Hunger. Erst nach dem Essen kommt dein Mut zurück.', 'info');
    lastSattRef.current = satt;
    setVitals({ mut, satt });
  }, [nightRun]);
  const nightProps = useMemo(() => (nightRun ? { run: nightRun, onVitals, morning: !code || (lastModeRef.current?.mode === 'friedlich' && lastModeRef.current.code === code) } : null), [code, nightRun, onVitals]);
  // Am Finger gibt es keine rechte Maustaste: Liegt der gewählte Block im Beutel, steht „Setzen“ auch beim Laufen bereit.
  const canPlaceHeld = canBuildHere && placeItem !== null && ITEM_BLOCK[placeItem] !== undefined && (!kreislaufOn || countOf(kreislaufState.beutel, placeItem) > 0);
  const touchActions = useMemo(() => {
    let ids: readonly string[] = hudSpec.modes.find((m) => m.id === hudMode)?.touchActions ?? [];
    if (survivalActive && isHandGear(placeItem)) {
      // Mit Ausrüstung oder Essen in der Hand schlägt, spannt oder isst der Daumen; mit Schild im Beutel hebt er ihn statt des Hechts.
      const use = isFood(placeItem) ? 'essen' : placeItem?.startsWith('bogen-') ? 'spannen' : 'schlagen';
      ids = ids.map((id) => (id === 'use' ? use : (id === 'hecht' || id === 'secondary') && hasShield && use !== 'spannen' ? 'schuetzen' : id));
    } else if (hudMode === 'laufen' && canPlaceHeld) {
      ids = mitSetzen(ids);
    }
    return ids.map((id) => actionOf(id)).filter((a): a is ActionDef => Boolean(a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlaceHeld, hasShield, hudMode, hudSpec, placeItem, survivalActive]);
  const legend = useMemo(() => {
    const entries = legendEntries(hudSpec, hudMode, device);
    // Mit Ausrüstung oder Essen in der Hand nennt die Leiste, was die Taste jetzt tut.
    if (!survivalActive || !isHandGear(placeItem)) return entries;
    const verb = isFood(placeItem) ? 'Essen' : placeItem?.startsWith('bogen-') ? 'Spannen' : 'Schlagen';
    return entries.map((e) => (e.action === 'use' ? { ...e, verb } : e.action === 'secondary' && hasShield ? { ...e, verb: 'Schild' } : e));
  }, [hudSpec, hudMode, device, survivalActive, placeItem, hasShield]);

  // VR (H3 #1806): dieselben Daten als Tafeln im Raum – Fächer an der Haltehand, Anzeige-Tafel, Beutel und Reaktionen.
  const vrStore = useMemo(() => createWorldVrStore(), []);
  vrStoreRef.current = vrStore;
  const vrOn = useWorldVrPresenting(vrStore);
  useEffect(() => {
    onVrPresentingChange?.(vrOn);
  }, [onVrPresentingChange, vrOn]);
  // Unterarme der eigenen VR-Arme: die Arme schreiben sie, die Palette des HUD hängt daran.
  const vrForearmsRef = useRef<{ left?: { elbow: readonly [number, number, number]; wrist: readonly [number, number, number] } | null; right?: { elbow: readonly [number, number, number]; wrist: readonly [number, number, number] } | null }>({});
  const bagSource = kreislaufBridge ? beutelContainer : BAUKASTEN;
  /** Rezepte im Rezeptbuch: an der Werkbank nur ihre; was man schon hat oder was gerade abgeschaltet ist, fehlt. */
  const benchRecipes = (hudSpec.recipes ?? []).filter((r) => (!atWorkbench || Boolean(r.station?.startsWith(STATION_WERKBANK))) && !r.makes.some((m) => (!survivalActive && isSurvivalItem(m.item)) || ((isToolKey(m.item) || isGearKey(m.item) || m.item === 'eimer') && (countOf(kreislaufState.beutel, m.item as ItemKey) > 0 || (m.item === 'eimer' && countOf(kreislaufState.beutel, 'eimer-wasser') > 0))) || (!formenOn && isFormItem(m.item))));
  // VR-Tafeln für Basteln, Ofen und Kisten: dieselben Handlungen wie die Fenster am Bildschirm.
  const [vrCraft, setVrCraft] = useState(false);
  const [vrShared, setVrShared] = useState(false);
  const [vrPage, setVrPage] = useState({ recipes: 0, chest: 0, bag: 0 });
  const [vrRecipe, setVrRecipe] = useState<string | null>(null);
  const [vrOnlyReady, setVrOnlyReady] = useState(false);
  const [vrNow, setVrNow] = useState(() => Date.now());
  useEffect(() => {
    if (!bagOpen) {
      setVrCraft(false);
      setVrShared(false);
    }
  }, [bagOpen]);
  const vrWindow = !vrOn || !kreislaufBridge
    ? null
    : ofenOpen
      ? 'ofen'
      : kisteOpenKey && kisteBlockView
        ? 'kiste'
        : eigeneOpen
          ? 'eigene'
          : bagOpen && vrShared && kisteView
            ? 'gemeinsam'
            : bagOpen && (atWorkbench || vrCraft)
              ? 'basteln'
              : null;
  useEffect(() => {
    setVrPage({ recipes: 0, chest: 0, bag: 0 });
    setVrRecipe(null);
  }, [vrWindow]);
  useEffect(() => {
    if (vrWindow !== 'ofen') return undefined;
    setVrNow(Date.now());
    const timer = window.setInterval(() => setVrNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [vrWindow, ofenStand]);
  const closeVrWindow = () => {
    if (vrWindow === 'kiste') onSound?.('kiste-zu');
    setOfenOpen(null);
    setKisteOpenKey(null);
    setEigeneOpen(false);
    setVrShared(false);
    setVrCraft(false);
    setBagOpen(false);
  };
  const vrNote = vrWindow ? ([...feed.lines].reverse().find((l) => !l.pinned)?.text ?? null) : null;
  const needText = (needs: readonly { item: string; count: number }[]) => needs.map((n) => `${n.count} ${ITEM_NAMES[n.item as ItemKey] ?? n.item} (du hast ${haveForCraft(n.item)})`).join(', ');
  const stacksOfContainer = (c: Container): VrStack[] => c.slots.flatMap((s, index) => (s ? [{ index, label: `${s.count}× ${ITEM_NAMES[s.item as ItemKey] ?? s.item}` }] : []));
  const vrTafel = (): { model: TafelModel; onPress: (id: string) => void } | null => {
    if (!vrWindow || !kreislaufBridge) return null;
    const arg = (id: string) => id.slice(id.indexOf(':') + 1);
    /** Auswahl, Blättern und Schließen; `true`, wenn die Kennung damit erledigt ist. */
    const common = (id: string): boolean => {
      if (id === 'close') closeVrWindow();
      else if (id.startsWith('pg:')) setVrPage((p) => ({ ...p, recipes: Number(arg(id)) }));
      else if (id.startsWith('cp:')) setVrPage((p) => ({ ...p, chest: Number(arg(id)) }));
      else if (id.startsWith('bp:')) setVrPage((p) => ({ ...p, bag: Number(arg(id)) }));
      else if (id.startsWith('r:')) setVrRecipe(arg(id));
      else return false;
      return true;
    };
    if (vrWindow === 'basteln') {
      const recipes: VrRecipe[] = benchRecipes.map((r) => {
        const locked = bauplanReason(kreislaufState.gesammelt, r.id);
        const rec = RECIPES.find((x) => x.id === r.id);
        const missing = rec ? missingOf(withBeutel(kreislaufState, craftStock), rec, stations) : [];
        return { id: r.id, label: `${r.name} ×${r.makes[0]!.count}`, need: needText(r.needs), blocker: locked ?? (missing.length > 0 ? `Du brauchst: ${missing.join(', ')}` : null) };
      });
      const level = benchKey ? (ofenStand.werkbaenke[benchKey] ?? 1) : 1;
      const to = atWorkbench && benchKey && level < WERKBANK_MAX_STUFE ? ((level + 1) as WerkbankStufe) : null;
      const costs = to ? WERKBANK_UPGRADES[to] : [];
      const extras = [
        ...(to ? [{ id: 'up', label: `Ausbau Stufe ${to}: ${costs.map((c) => `${c.count} ${ITEM_NAMES[c.item as ItemKey]}`).join(', ')}`, disabled: Boolean(ofenLocked) || costs.some((c) => countOf(kreislaufState.beutel, c.item as ItemKey) < c.count) }] : []),
        ...(needsRepair(kreislaufState.abnutzung, kreislaufState.beutel) ? [{ id: 'repair', label: 'Werkzeuge pflegen', disabled: !stations.includes(STATION_WERKBANK) }] : []),
      ];
      return {
        model: craftTafel({ title: atWorkbench ? 'Werkbank' : 'Basteln', note: vrNote, recipes, page: vrPage.recipes, selected: vrRecipe, onlyReady: vrOnlyReady, extras }),
        onPress: (id) => {
          if (common(id)) return;
          if (id === 'filter') {
            setVrOnlyReady((v) => !v);
            setVrPage((p) => ({ ...p, recipes: 0 }));
          } else if (id === 'repair') handleRepair();
          else if (id === 'up' && benchKey && to) runOfen({ act: 'up', pos: benchKey, to });
          else if (id.startsWith('make:') && vrRecipe) handleCraft(vrRecipe, Number(arg(id)));
        },
      };
    }
    if (vrWindow === 'ofen') {
      const oven = ofenOpen!;
      const jobs = ofenStand.oefen[oven.key] ?? [];
      const view = ofenAnzeige(jobs, vrNow);
      const recipes: VrRecipe[] = ofenRecipesOf(oven.art)
        .filter((r) => survivalActive || !isSurvivalItem(r.makes.item))
        .map(ofenRecipeDef)
        .map((r) => {
          const lack = r.needs.filter((n) => haveForCraft(n.item) < n.count).map((n) => `${n.count - haveForCraft(n.item)} ${ITEM_NAMES[n.item as ItemKey] ?? n.item}`);
          return { id: r.id, label: `${r.name} ×${r.makes[0]!.count}`, need: needText(r.needs), blocker: jobs.length >= OFEN_JOBS_MAX ? 'Der Ofen ist voll belegt' : lack.length > 0 ? `Du brauchst: ${lack.join(', ')}` : null };
        });
      return {
        model: ovenTafel({
          title: OFEN_NAMES[oven.art],
          note: vrNote,
          locked: ofenLocked,
          recipes,
          page: vrPage.recipes,
          selected: vrRecipe,
          done: view.fertig.map((s) => `${s.count}× ${ITEM_NAMES[s.item as ItemKey] ?? s.item}`).join(', '),
          queue: view.queue.jobs.map((j) => ({ n: j.id, label: `${recipes.find((r) => r.id === j.recipe)?.label ?? j.recipe} ${Math.ceil(j.left)} s` })),
        }),
        onPress: (id) => {
          if (common(id)) return;
          if (id === 'collect') runOfen({ act: 'collect', pos: oven.key });
          else if (id.startsWith('cancel:')) {
            const job = view.ids[Number(arg(id)) - 1];
            if (job) runOfen({ act: 'cancel', pos: oven.key, job });
          } else if (id.startsWith('make:') && vrRecipe) runOfen({ act: 'add', pos: oven.key, r: vrRecipe, n: Math.min(Number(arg(id)), OFEN_TIMES_MAX) });
        },
      };
    }
    const [chest, onIntent, title] =
      vrWindow === 'kiste'
        ? [kisteBlockView!, handleKistenIntent, 'Kiste']
        : vrWindow === 'eigene'
          ? [eigeneView, handleEigeneIntent, 'Eigene Kiste']
          : [kisteView!, handleKisteIntent, 'Gemeinsame Kiste'];
    return {
      model: chestTafel({ title, note: vrNote, chest: stacksOfContainer(chest), bag: stacksOfContainer(beutelContainer), chestPage: vrPage.chest, bagPage: vrPage.bag }),
      onPress: (id) => {
        if (common(id)) return;
        // Herausnehmen wie „Alles nehmen“: nie mehr, als der Beutel fasst.
        const only = (index: number) => ({ ...chest, slots: chest.slots.map((s, i) => (i === index ? s : null)) });
        if (id === 'all') for (const intent of bulkIntents('takeAll', beutelContainer, chest, hudSpec.items)) onIntent(intent);
        else if (id.startsWith('take:')) for (const intent of bulkIntents('takeAll', beutelContainer, only(Number(arg(id))), hudSpec.items)) onIntent(intent);
        else if (id.startsWith('put:')) onIntent({ type: 'quick', from: { container: BEUTEL_ID, index: Number(arg(id)) } });
      },
    };
  };
  const vrWindowTafel = vrTafel();
  const xrHud = useMemo<KloetzchenXrHud>(
    () => ({
      spec: hudSpec,
      mode: hudMode,
      view: vrEgoComfort ? 'ego' : 'diorama',
      hotbar: { slots: hotbarSlots, selected: selectedSlot, onSelect: setSelectedSlot, hideCounts: !kreislaufBridge },
      info: { goal, feed: feed.lines, ...(statusBars.length > 0 ? { bars: statusBars } : {}) },
      map: karte.xrMap,
      bag: {
        title: kreislaufBridge ? 'Beutel' : 'Baukasten',
        hint: `Wählen legt auf Platz ${selectedSlot + 1}`,
        tiles: [
          ...(kreislaufBridge
            ? [{ id: '__basteln', label: 'Basteln' }, { id: '__eigene', label: 'Eigene Kiste' }, ...(kisteView ? [{ id: '__gemeinsam', label: 'Tisch-Kiste' }] : [])]
            : []),
          ...bagSource.slots.flatMap((stack) => {
          if (!stack) return [];
          const def = hudSpec.items.find((i) => i.id === stack.item);
          return [{ id: stack.item, image: def?.icon.kind === 'image' ? def.icon.src : null, label: def?.name ?? stack.item, count: kreislaufBridge ? stack.count : null, color: def?.icon.kind === 'swatch' || def?.icon.kind === 'image' ? (def.icon.color ?? null) : null, active: placeItem === stack.item }];
          }),
        ],
        onPick: (item) => {
          if (item === '__basteln') setVrCraft(true);
          else if (item === '__gemeinsam') setVrShared(true);
          else if (item === '__eigene') {
            setBagOpen(false);
            setEigeneOpen(true);
          } else assignSlot(selectedSlot, item);
        },
      },
      reactions: reactionChoices.length > 0 && onReactionPick
        ? {
            tiles: reactionChoices.map((c) => ({ id: c.id, label: c.label, disabled: Boolean(c.locked) })),
            onPick: (id) => {
              onReactionPick?.(id);
              setRadialOpen(false);
            },
          }
        : null,
      open: vrWindowTafel ? null : bagOpen ? 'bag' : radialOpen ? 'radial' : null,
      onOpen: (next) => {
        // Liegt eine Tafel vorn, schließt die Beutel-Taste sie zuerst.
        if (vrWindowTafel) {
          closeVrWindow();
          if (next !== 'radial') return;
        }
        setBagOpen(next === 'bag');
        setRadialOpen(next === 'radial');
      },
      onAction: onHudAction,
      onToolStep: (dir) => setSelectedSlot((selectedSlot + dir + leiste.length) % leiste.length),
      onFeedback: (kind) => {
        if (kind === 'select') onSound?.('stein-setzen');
      },
      leftHanded: hudPrefs.leftHanded,
      tafel: vrWindowTafel ? vrWindowTafel : ortTafel && vrEgoComfort && placeHere ? { model: ortTafel.model, toward: { x: placeHere.at[0] + 0.5, z: placeHere.at[1] + 0.5 }, onPress: ortTafel.onPress } : ortTafel ? { model: ortTafel.model, onPress: ortTafel.onPress } : null,
      forearms: vrEgoComfort && vrLoco.arms ? vrForearmsRef : null,
    }),
    [hudSpec, statusBars, ortTafel, placeHere, vrLoco.arms, hudMode, vrEgoComfort, hotbarSlots, selectedSlot, setSelectedSlot, kreislaufBridge, goal, feed.lines, bagSource, leiste, assignSlot, hasReactions, reactionChoices, onReactionPick, bagOpen, radialOpen, onHudAction, onSound, hudPrefs.leftHanded, karte.xrMap, vrWindowTafel, kisteView],
  );

  // Zeilen, die stehen bleiben, solange der Anlass besteht: Spieltisch in der Nähe, im Wasser, Bauvorlage in der Hand.
  const { pin } = feed;
  // Das Ereignisband zeigt bei wenig Platz nur eine angeheftete Zeile: Die Tafel geht dem Sitz-Hinweis vor (die Taste „Benutzen“ nimmt dann die Tafel), Aufstehen geht allem vor.
  const tafelNah = platzOn && Boolean(onOpenPortal) && nahBeiTafel(hud.pos[0], hud.pos[2]);
  // Sitzplatz in Reichweite: „Hinsetzen“ (L5 #1872); wer sitzt, steht bei der ersten Bewegung von selbst auf.
  const sitzNah = useMemo(() => (platzOn && !sitzt ? (actionTriggerRef.current?.sitzen.naechster(hud.pos[0], hud.pos[2]) ?? null) : null), [hud.pos, platzOn, sitzt]);
  // Angelstelle in Reichweite (#1944): gleiche Taste wie Hinsetzen, ein Sitz in Reichweite geht vor.
  const angelStelle = useMemo(() => (platzOn && !sitzt && !angel ? (actionTriggerRef.current?.angeln.naechste(hud.pos[0], hud.pos[2]) ?? null) : null), [angel, hud.pos, platzOn, sitzt]);
  // Kontexthandlung (LT „Benutzen“, #1964): der erste Anlass in dieser Reihenfolge; Aufstehen und Absteigen gehen vor, danach der Block im
  // Fadenkreuz, Tier oder Bewohner, Spieltisch, Portal, Ort, Sitzplatz. Dieselbe Reihenfolge, in der das Band die Knöpfe zeigt.
  const lifeNow = useMemo(() => {
    const t = parseLifeTarget(hud.lifeTarget ?? null);
    return Boolean(t && (t.kind === 'tier' || bewohnerById(t.id)));
  }, [hud.lifeTarget]);
  const placeFirst = Boolean(placeHere?.primaryKey && placeInfo?.(placeHere.id)?.actions[0]);
  const contextKind = useMemo<'sitzen' | 'benutzen' | 'leben' | 'tisch' | 'portal' | 'ort' | null>(() => {
    if (reitet || sitzt || angel) return 'sitzen';
    if (hud.useTarget) return 'benutzen';
    if (lifeNow) return 'leben';
    if (tableGame && onOpenGame) return 'tisch';
    if (portalHere && onUsePortal && !tableGame) return 'portal';
    if (placeHere && !tableGame && !portalHere && placeFirst) return 'ort';
    if (sitzNah && !tafelNah) return 'sitzen';
    if (angelStelle && !sitzNah && !tafelNah) return 'sitzen';
    return null;
  }, [reitet, sitzt, angel, angelStelle, hud.useTarget, lifeNow, tableGame, onOpenGame, portalHere, onUsePortal, placeHere, placeFirst, sitzNah, tafelNah]);
  padContextRef.current = contextKind !== null && hudMode !== 'werkzeuge';
  contextRunRef.current = () => {
    if (contextKind === 'sitzen') onHudAction('sitzen');
    else if (contextKind === 'benutzen') actionTriggerRef.current?.use();
    else if (contextKind === 'leben') lifePrimaryRef.current?.();
    else if (contextKind === 'tisch' || contextKind === 'portal' || contextKind === 'ort') onHudAction('tisch');
  };
  // Liegt der Beutel auf E, gehört die Taste ganz der Welt; vor einem Ding benutzt sie es (#2577). Sonst (Dorf) öffnet E
  // das Menü, wenn es nichts zum Hinsetzen oder Benutzen gibt.
  const eOnBag = bindingsFor(hudSpec, hudMode, 'keyboard').some((x) => x.action === 'bag' && x.input === 'key:KeyE');
  const eKey = eOnBag ? (false as const) : () => contextKind !== null;
  const eKindRef = useRef(contextKind);
  eKindRef.current = contextKind;
  useEffect(() => {
    if (!eOnBag) return;
    const onE = (e: KeyboardEvent) => {
      if (e.code !== 'KeyE' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[aria-modal="true"]')) return;
      // Hinsetzen und Reiten bleiben auf O.
      const kind = eKindRef.current;
      if (kind === null || kind === 'sitzen' || kind === 'leben') return;
      e.preventDefault();
      contextRunRef.current?.();
    };
    window.addEventListener('keydown', onE, true);
    return () => window.removeEventListener('keydown', onE, true);
  }, [eOnBag]);
  /** Taste im Ereignisband: am Controller trägt nur der Anlass der Kontexttaste „LT“, sonst die Taste der Aktion. */
  const contextKey = (kind: NonNullable<typeof contextKind>, action: string): string | null => (device === 'gamepad' ? (contextKind === kind ? 'LT' : null) : (keyHint(hudSpec, hudMode, action, device) ?? (contextKind === kind ? keyHint(hudSpec, hudMode, 'benutzen', device) : null)));
  /** Beschriftung: „LT Tür öffnen“ am Controller, sonst „Tür öffnen (O)“. */
  const contextLabel = (kind: NonNullable<typeof contextKind>, action: string, text: string): string => {
    const key = contextKey(kind, action);
    if (!key) return text;
    return device === 'gamepad' ? `${key} ${text}` : `${text} (${key})`;
  };
  // Wegpunkt (G2 #1967): Entfernung und Richtung als stehende Zeile; wer ankommt, löscht ihn selbst.
  useEffect(() => {
    if (!waypoint) {
      pin('wegpunkt', null);
      return;
    }
    const dx = waypoint.x - hud.pos[0];
    const dz = waypoint.z - hud.pos[2];
    const dist = Math.hypot(dx, dz);
    // Wer bei offener Karte den eigenen Standort markiert, ist erst beim Schließen „da“.
    // Mit gespeicherter Höhe ist man erst auf derselben Ebene „da“.
    const dy = waypoint.y === undefined ? 0 : waypoint.y - hud.pos[1];
    const ebene = Math.abs(dy) < 4 ? '' : `, ${Math.round(Math.abs(dy))} m ${dy > 0 ? 'höher' : 'tiefer'}`;
    if (dist < 3 && !ebene && !(mapOpen && karte.active)) {
      pin('wegpunkt', null);
      feed.push(`Du bist da${waypoint.name ? `: ${waypoint.name}` : ''}.`, 'success');
      setWaypoint(null);
      return;
    }
    pin('wegpunkt', {
      text: `Wegpunkt${waypoint.name ? ` ${waypoint.name}` : ''}: ${Math.round(dist)} m nach ${himmelsrichtung(dx, dz)}${ebene}`,
      actions: [{ label: karte.active ? 'Ausschalten' : 'Entfernen', onPress: () => setWaypoint(null), data: { 'dorf-wegpunkt': 'weg' } }],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waypoint, hud.pos, pin, mapOpen]);
  useEffect(() => {
    if (!tableGame || !onOpenGame) {
      pin('tisch', null);
      return;
    }
    if (roomTables) {
      // Dorf (D2): Tisch = Raum. Platz nehmen betritt die offene Runde dieses Spiels oder legt eine neue an; läuft die Partie, bleibt Zuschauen.
      const watch = tableState?.action === 'watch';
      const sit = watch ? 'Zuschauen' : tableState?.action === 'join' ? 'Platz nehmen' : 'Neue Runde starten';
      const info = [tableGame.rubrik, tableState?.text].filter(Boolean).join(' · ');
      pin('tisch', {
        text: `Tisch: ${tableGame.name}${info ? ` (${info})` : ''}`,
        actions: [
          { label: contextLabel('tisch', 'tisch', sit), onPress: () => { rememberSpot(); onSitAtTable?.(tableGame.game); }, data: { 'dorf-tisch-platz': tableGame.game } },
          { label: 'Allein spielen', onPress: () => { rememberSpot(); onOpenGame(tableGame.game); }, data: { 'dorf-tisch': tableGame.game } },
        ],
      });
      return;
    }
    pin('tisch', {
      text: `Spieltisch: ${tableGame.name}`,
      actions: [
        { label: contextLabel('tisch', 'tisch', 'Spielen'), onPress: () => onOpenGame(tableGame.game), data: { 'dorf-tisch': tableGame.game } },
        ...(canOnline ? [{ label: 'Online mit Freunden', onPress: () => onOpenGame(tableGame.game, 'online'), data: { 'dorf-tisch-online': tableGame.game } }] : []),
      ],
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canOnline, device, hudMode, onOpenGame, onSitAtTable, pin, rememberSpot, roomTables, tableGame, tableState?.action, tableState?.text, contextKind]);
  useEffect(() => {
    if (!portalHere || !onUsePortal || tableGame) {
      pin('portal', null);
      return;
    }
    pin('portal', {
      text: `Portal: ${portalHere.name} (${portalHere.text})`,
      ...(portalHere.image ? { image: portalHere.image } : {}),
      actions: [{ label: contextLabel('portal', 'tisch', 'Hindurchgehen'), onPress: () => { rememberSpot(); onUsePortal(portalHere.id); }, data: { 'dorf-portal': portalHere.id } }],
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, hudMode, onUsePortal, pin, portalHere, rememberSpot, tableGame, contextKind]);
  useEffect(() => {
    if (!placeHere || tableGame || portalHere) {
      placePrimaryRef.current = null;
      pin('ort', null);
      return;
    }
    const info = placeInfo?.(placeHere.id) ?? null;
    const text = info?.text ?? placeHere.text ?? placeHere.name;
    const actions = [
      ...(placeHere.emotes ?? []).map((e) => ({ label: e.label, onPress: () => actionTriggerRef.current?.emote(e.id), data: { 'dorf-emote': e.id } })),
      ...(info?.actions ?? []).map((a, i) => ({
        label: i === 0 && placeHere.primaryKey ? contextLabel('ort', 'tisch', a.label) : a.label,
        onPress: () => { rememberSpot(); onPlaceAction?.(placeHere.id, a.id); },
        data: { 'dorf-ort': placeHere.id, 'dorf-ort-aktion': a.id },
      })),
    ];
    const first = placeHere.primaryKey ? info?.actions[0] : undefined;
    placePrimaryRef.current = first ? () => { rememberSpot(); onPlaceAction?.(placeHere.id, first.id); } : null;
    pin('ort', { text, ...(actions.length > 0 ? { actions } : {}) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, hudMode, onPlaceAction, pin, placeHere, placeInfo, portalHere, rememberSpot, tableGame, contextKind]);
  // Benutzen (#1843): solange eine Tür, ein Zauntor oder eine Falltür im Blick ist, steht der Knopf im Band.
  useEffect(() => {
    if (!hud.useTarget) {
      pin('benutzen', null);
      return;
    }
    // Am Controller steht die Handlung selbst („LT Tür öffnen“), sonst „Benutzen (O)“.
    const padLine = device === 'gamepad' && contextKind === 'benutzen';
    pin('benutzen', {
      text: hud.useTarget,
      actions: [{ label: padLine ? contextLabel('benutzen', 'benutzen', hud.useTarget.replace(': ', ' ')) : contextLabel('benutzen', 'benutzen', 'Benutzen'), onPress: () => actionTriggerRef.current?.use(), data: { 'block-benutzen': '' } }],
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, hud.useTarget, hudMode, pin, contextKind]);
  // Tiere und Bewohner (3.G, #1846): Zeile mit Knöpfen, solange ein Tier vor der Figur ist oder ein Bewohner in Sprechweite.
  useEffect(() => {
    const t = parseLifeTarget(hud.lifeTarget ?? null);
    mountTargetRef.current = null;
    lifePrimaryRef.current = null;
    if (!t) {
      pin('leben', null);
      return;
    }
    const act = (a: KloetzchenLifeAction) => () => actionTriggerRef.current?.life?.(a);
    // Die erste Handlung liegt am Controller auf LT („LT Füttern“); die übrigen bleiben Knöpfe im Band.
    const pad = (text: string) => (device === 'gamepad' && contextKind === 'leben' ? `LT ${text}` : text);
    if (t.kind === 'tier') {
      const tamed = doc.tiere?.tamed[t.id];
      const art = animalKindName(t.animal);
      const petAction = act({ kind: 'tier', id: t.id, action: 'streicheln' });
      const pet = { label: 'Streicheln', onPress: petAction, data: { 'tier-streicheln': t.id } };
      if (!tamed) {
        const fed = doc.tiere?.fed[t.id];
        const n = fed && fed.by === youId ? fed.n : 0;
        const foods = foodOf(t.animal).map((i) => ITEM_NAMES[i]).join(' oder ');
        lifePrimaryRef.current = act({ kind: 'tier', id: t.id, action: 'fuettern' });
        pin('leben', {
          text: n > 0 ? `${art} – schon ${n} von ${TAME_FEEDINGS} Mal gefüttert.` : `${art} – mag ${foods}. Füttere es ${TAME_FEEDINGS} Mal, dann ist es dein Freund.`,
          actions: [{ label: pad('Füttern'), onPress: act({ kind: 'tier', id: t.id, action: 'fuettern' }), data: { 'tier-fuettern': t.id } }, pet],
        });
      } else if (tamed.owner === youId) {
        const rideKey = device === 'gamepad' ? (contextKind === 'leben' ? 'LT' : null) : (keyHint(hudSpec, hudMode, 'sitzen', device) ?? (contextKind === 'leben' ? keyHint(hudSpec, hudMode, 'benutzen', device) : null));
        const canRide = !reitet && canRideKind(tamed.kind);
        mountTargetRef.current = canRide ? t.id : null;
        lifePrimaryRef.current = canRide ? act({ kind: 'tier', id: t.id, action: 'aufsteigen' }) : petAction;
        pin('leben', {
          text: `${tamedName(tamed)} (${art}) ${tamed.follow ? 'folgt dir' : 'bleibt hier'}.`,
          actions: [
            ...(!reitet && canRideKind(tamed.kind)
              ? [{ label: rideKey ? (device === 'gamepad' ? `${rideKey} Aufsteigen` : `Aufsteigen (${rideKey})`) : 'Aufsteigen', onPress: act({ kind: 'tier', id: t.id, action: 'aufsteigen' }), data: { 'tier-aufsteigen': t.id } }]
              : []),
            tamed.follow
              ? { label: 'Bleib hier', onPress: act({ kind: 'tier', id: t.id, action: 'bleiben' }), data: { 'tier-bleiben': t.id } }
              : { label: 'Folg mir', onPress: act({ kind: 'tier', id: t.id, action: 'folgen' }), data: { 'tier-folgen': t.id } },
            { label: 'Anderer Name', onPress: act({ kind: 'tier', id: t.id, action: 'name', name: nextNameIndex(tamed.name) }), data: { 'tier-name': t.id } },
            canRide ? pet : { ...pet, label: pad('Streicheln') },
            { label: 'Freilassen', onPress: act({ kind: 'tier', id: t.id, action: 'freilassen' }), data: { 'tier-frei': t.id } },
          ],
        });
      } else {
        lifePrimaryRef.current = petAction;
        pin('leben', { text: `${tamedName(tamed)} (${art}) hat schon ein Zuhause.`, actions: [{ ...pet, label: pad('Streicheln') }] });
      }
      return;
    }
    const b = bewohnerById(t.id);
    if (!b) {
      pin('leben', null);
      return;
    }
    lifePrimaryRef.current = act({ kind: 'bewohner', id: b.id, action: 'reden' });
    pin('leben', {
      text: b.name,
      actions: [
        { label: pad('Reden'), onPress: act({ kind: 'bewohner', id: b.id, action: 'reden' }), data: { 'bewohner-reden': b.id } },
        ...b.trades.map((tr) => ({ label: tauschText(tr, ITEM_NAMES), onPress: act({ kind: 'bewohner', id: b.id, action: 'tauschen', trade: tr.id }), data: { 'bewohner-tausch': tr.id } })),
        { label: `${b.task.give.count} ${ITEM_NAMES[b.task.give.item]} abgeben`, onPress: act({ kind: 'bewohner', id: b.id, action: 'abgeben' }), data: { 'bewohner-abgeben': b.id } },
      ],
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionTriggerRef, device, doc.tiere, hud.lifeTarget, hudMode, pin, reitet, youId, contextKind]);
  useEffect(() => {
    if (reitet) {
      pin('sitzen', {
        text: `Du reitest auf deinem ${animalKindName(reitet)}.`,
        actions: [{ label: contextLabel('sitzen', 'sitzen', 'Absteigen'), onPress: () => actionTriggerRef.current?.life?.({ kind: 'tier', id: '', action: 'absteigen' }), data: { 'tier-absteigen': '' } }],
      });
    } else if (sitzt) {
      pin('sitzen', {
        text: 'Du sitzt. Bewegen oder Springen zum Aufstehen.',
        actions: [{ label: contextLabel('sitzen', 'sitzen', 'Aufstehen'), onPress: () => actionTriggerRef.current?.sitzen.umschalten(), data: { 'platz-aufstehen': '' } }],
      });
    } else if (angel) {
      const ansicht = angelAnsicht(angel.phase);
      pin('sitzen', {
        text: ansicht.text,
        actions: [
          { label: contextLabel('sitzen', 'sitzen', ansicht.knopf), onPress: () => actionTriggerRef.current?.angeln.behandeln(), data: { 'angeln-aktion': angel.phase } },
          { label: 'Aufhören', onPress: () => actionTriggerRef.current?.angeln.beenden(), data: { 'angeln-ende': '' } },
        ],
      });
    } else if (angelStelle && !sitzNah && !tafelNah) {
      pin('sitzen', {
        text: ANGEL_STELLE_TEXT,
        actions: [{ label: contextLabel('sitzen', 'sitzen', 'Angeln'), onPress: () => actionTriggerRef.current?.angeln.behandeln(), data: { 'angeln-stelle': angelStelle.id } }],
      });
    } else if (sitzNah && !tafelNah) {
      pin('sitzen', {
        text: sitzNah.art === 'bank' ? 'Eine Bank – setz dich dazu.' : 'Ein Baumstumpf zum Ausruhen.',
        actions: [{ label: contextLabel('sitzen', 'sitzen', 'Hinsetzen'), onPress: () => actionTriggerRef.current?.sitzen.umschalten(), data: { 'platz-sitz': sitzNah.id } }],
      });
    } else {
      pin('sitzen', null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [angel, angelStelle, device, hudMode, pin, reitet, sitzNah, sitzt, tafelNah, contextKind]);
  // Parcours (#2047): Hinweis in Bahnnähe, laufende Sekunden unterwegs und das eigene Ergebnis; nur feste Sätze und die eigene Zeit.
  const parcoursNah = platzOn && parcoursAnsicht !== null && (parcoursAnsicht.phase !== 'bereit' || nahBeiParcours(hud.pos[0], hud.pos[2]));
  useEffect(() => {
    if (!parcoursNah || !parcoursAnsicht || sitzt || angel || reitet) {
      pin('parcours', null);
      return;
    }
    pin('parcours', { text: parcoursText(parcoursAnsicht), actions: [] });
  }, [angel, parcoursAnsicht, parcoursNah, pin, reitet, sitzt]);
  // Treffpunkt-Tafel auf dem Marktplatz (L5 #1872): fester Satz mit der Zahl der Anwesenden und feste Knöpfe.
  useEffect(() => {
    if (!tafelNah) return;
    const lesen = () => setTafelN(actionTriggerRef.current?.sitzen.tafelAnzahl() ?? 1);
    lesen();
    const timer = window.setInterval(lesen, 1000);
    return () => window.clearInterval(timer);
  }, [tafelNah]);
  useEffect(() => {
    if (!tafelNah || !onOpenPortal || sitzt) {
      pin('tafel', null);
      return;
    }
    const ansicht = tafelAnsicht(tafelN);
    pin('tafel', {
      text: ansicht.text,
      actions: ansicht.portale.map((p) => ({ label: p.label, onPress: () => onOpenPortal(p.id), data: { 'tafel-portal': p.id } })),
    });
    return () => pin('tafel', null);
  }, [onOpenPortal, pin, sitzt, tafelN, tafelNah]);
  useEffect(() => {
    pin('wasser', hud.inWater ? { text: `Im Wasser – ${hintFor(hudSpec, 'jump', device, hudMode)} zum Auftauchen` } : null);
  }, [device, hud.inWater, hudMode, pin]);
  useEffect(() => {
    const key = keyHint(hudSpec, 'bauen', 'drehen', device);
    pin(
      'vorlage',
      vorlage
        ? {
            text: `Vorlage: ${vorlage.name}, ${viertel * 90}°`,
            // Drehen steht als Knopf im Band (statt in der Kopfzeile, H2 #1805).
            actions: [{ label: key ? `Drehen (${key})` : 'Drehen', onPress: () => setViertel((q) => (q + 1) % 4), data: { 'vorlage-drehen': '' } }],
          }
        : null,
    );
  }, [device, pin, viertel, vorlage]);

  // Großbauen (3.E): Zeile mit Stand und Knöpfen, solange der Modus läuft (Handy, Maus und VR-Strahl tippen sie an).
  useEffect(() => {
    void bauTick;
    if (hudMode !== 'werkzeuge') {
      pin('bauwerkzeug', null);
      pin('bauverlauf', null);
      return;
    }
    const k = (action: string) => keyHint(hudSpec, 'werkzeuge', action, device);
    const label = (text: string, action: string) => (k(action) ? `${text} (${k(action)})` : text);
    const tool = BAU_WERKZEUGE.find((w) => w.id === bauSitzung.werkzeug)!;
    const run = (id: string) => () => bauActionRef.current(id);
    const v = bauSitzung.vorhaben;
    const s = bauSitzung.auswahl(inRoom);
    const text = v
      ? `Vorschau: ${v.text}`
      : bauSitzung.werkzeug === 'einfuegen'
        ? bauSitzung.ablage
          ? `Einfügen: Kopie aus ${bloeckeText(bauSitzung.ablage.bloecke.length)}, ${bauSitzung.viertel * 90}° – schau auf den Platz und setze`
          : 'Einfügen: erst etwas kopieren'
        : s
          ? `Rahmen ${s.max[0] - s.min[0] + 1} × ${s.max[1] - s.min[1] + 1} × ${s.max[2] - s.min[2] + 1}`
          : bauSitzung.ecke1
            ? 'Ecke 1 gesetzt – jetzt die gegenüberliegende Ecke setzen'
            : `Großbauen: zwei Ecken setzen (${hintFor(hudSpec, 'secondary', device, 'werkzeuge')})`;
    pin('bauwerkzeug', {
      text,
      actions: v
        ? [
            { label: label('Ja, ausführen', 'ausfuehren'), onPress: run('ausfuehren'), data: { 'bau-ausfuehren': '' } },
            {
              label: 'Abbrechen',
              onPress: () => {
                bauSitzung.vorhaben = null;
                bauChanged();
              },
              data: { 'bau-abbrechen': '' },
            },
          ]
        : [
            { label: label(tool.label, 'werkzeug'), onPress: () => setBauRadOpen(true), data: { 'bau-werkzeug': '' } },
            { label: label('Ausführen', 'ausfuehren'), onPress: run('ausfuehren'), data: { 'bau-ausfuehren': '' } },
          ],
    });
    // Eine Zeile trägt höchstens zwei Knöpfe: Rückgängig und Wiederholen stehen darunter, sobald es etwas gibt.
    const undo = bauVerlauf.kannRueckgaengig;
    const redo = bauVerlauf.kannWiederholen;
    pin(
      'bauverlauf',
      undo || redo
        ? {
            text: undo ? `Eigene Schritte: ${bauVerlauf.schritte}` : 'Zurückgenommen',
            actions: [
              ...(undo ? [{ label: label('Rückgängig', 'rueckgaengig'), onPress: run('rueckgaengig'), data: { 'bau-rueckgaengig': '' } }] : []),
              ...(redo ? [{ label: label('Wiederholen', 'wiederholen'), onPress: run('wiederholen'), data: { 'bau-wiederholen': '' } }] : []),
            ],
          }
        : null,
    );
  }, [bauChanged, bauSitzung, bauTick, bauVerlauf, device, hudMode, inRoom, pin]);

  // In der Brille sieht man keine Fenster: beim Öffnen endet die Sitzung, vor dem Start schließt alles. Beutel,
  // Basteln und Werkbank, Öfen, Kisten, Reaktionen, Geländekarte und die Orte (Rätseltruhe, Stand: `ortTafel`) gibt es
  // als VR-Tafel; Kreiskiste, Tausch, Bauwerkzeuge und Vorlagen nur am Bildschirm.
  const vrWindowOpen =
    tauschOpen || kreisOpen || bauRadOpen || menuOpen || social !== null || (overlayOpen && !overlayInVr) || bookOpen || katalogOffen ||
    (mapOpen && !karte.active) || (radialOpen && reactionChoices.length === 0);
  useWorldVrWindowGuard(vrStore, vrWindowOpen);
  const enterVr = () => {
    setMenuOpen(false);
    setSocial(null);
    setMapOpen(false);
    setBagOpen(false);
    setRadialOpen(false);
    setBauRadOpen(false);
    setKisteOpenKey(null);
    setTauschOpen(false);
    setKreisOpen(false);
    setEigeneOpen(false);
    setBookOpen(false);
    setKatalogOffen(false);
    setCameraMode('vrDiorama');
    setVrEgoComfort(vrLoco.view === 'ego');
  };

  // Weltmenü (G1 #1966): die früheren Kopfzeilen (Ansicht, Maus, Kamera, VR-Komfort, Zurücksetzen, Raum, Bauen, Sagen
  // und Leute, Ruhemodus, Gruppe, Emotes) und die früheren Einstellungen (Wetter, Nacht heller) mit gleichen Funktionen.
  const viewItems: WorldMenuItem[] = [
    { id: 'cam-first', label: 'Ego', hint: 'Durch die Augen der Figur', pressed: cameraMode === 'first', onSelect: () => setCameraMode('first'), attrs: { 'data-camera': 'first' } },
    { id: 'cam-third', label: '3rd-Person', hint: 'Kamera hinter der Figur', pressed: cameraMode === 'third', onSelect: () => setCameraMode('third'), attrs: { 'data-camera': 'third' } },
    { id: 'cam-vr', label: 'VR-Tisch', hint: 'Die Welt als Modell auf dem Tisch', pressed: cameraMode === 'vrDiorama', onSelect: () => setCameraMode('vrDiorama'), attrs: { 'data-camera': 'vrDiorama' } },
    { id: 'vr-brille', label: 'VR-Brille', content: <WorldVrButton store={vrStore} className="kzl-btn" onEnter={enterVr} onError={(m) => showNotice(m, 'warning')} /> },
    ...(cameraMode === 'vrDiorama'
      ? [
          { id: 'diorama-spin', label: 'Tisch drehen', onSelect: () => setDioramaSpin((n) => (n + 1) % 4), stay: true, attrs: { 'data-action': 'diorama-spin' } },
          { id: 'vr-ego-comfort', label: 'VR-Ego: Komfort', hint: 'Drehen in 30°-Schritten statt fließend', checked: vrEgoComfort, onToggle: setVrEgoComfort, attrs: { 'data-action': 'vr-ego-comfort' } },
          ...(vrEgoComfort
            ? [
                { id: 'snap-left', label: '30° Links', onSelect: () => actionTriggerRef.current?.snapTurn(1), stay: true, attrs: { 'data-action': 'snap-left' } },
                { id: 'snap-right', label: '30° Rechts', onSelect: () => actionTriggerRef.current?.snapTurn(-1), stay: true, attrs: { 'data-action': 'snap-right' } },
              ]
            : []),
        ]
      : []),
    ...immersionMenuItems(vm, `Blick mit der Maus${chipOn ? '' : ', links abbauen, rechts setzen'}`),
  ];
  const roomItems: WorldMenuItem[] = !code
    ? [
        ...(onCreateRoom ? [{ id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', hint: 'Mit Freunden zusammen bauen', disabled: roomBusy, onSelect: onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
        ...(onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', hint: 'Mit Tischcode oder Link', onSelect: onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
      ]
    : [
        { id: 'room-code', label: 'Tischcode', value: code },
        ...(isHost && !leaderless ? [{ id: 'guest-build', label: 'Mitbauen der Gäste', value: BUILD_LEVEL_LABELS[buildLevelOf(doc)], onSelect: handleToggleGuestRights, stay: true, attrs: { 'data-action': 'toggle-guest-build' } }] : []),
        ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
        ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
      ];
  const worldItems: WorldMenuItem[] = [
    ...(survivalOn && modeHere
      ? [{ id: 'spielmodus', label: 'Spielmodus', value: WORLD_MODE_NAMES[worldMode], hint: 'Friedlich: Die Klötzchen-Wesen hüpfen nur herum. Überleben: Im Dunkeln schubsen sie und kosten Mut; Licht hält sie fern. Dann wirkt das Schwert, und beim Basteln gibt es auch Bogen und Schild. Verloren geht nie etwas. Zusammen teilt ihr die Funde, und ein Highfive macht beiden Mut.', disabled: ballotKey !== null, onSelect: () => void askMode(), attrs: { 'data-action': 'spielmodus' } }]
      : []),
    ...(kreislaufBridge && tauschView ? [{ id: 'tauschen', label: 'Tauschen', hint: 'Mit einem Freund am Tisch tauschen: ihr legt beide etwas hinein und bestätigt zweimal', onSelect: () => setTauschOpen(true), attrs: { 'data-action': 'tauschen' } }] : []),
    ...(kreislaufBridge && kreisView ? [{ id: 'kreis-kiste', label: 'Kreiskiste', hint: 'Gemeinsam mit allen am Tisch: Verlauf, Rollen, aufteilen', onSelect: () => setKreisOpen(true), attrs: { 'data-action': 'kreis-kiste' } }] : []),
    ...(kreislaufBridge ? [{ id: 'eigene-kiste', label: 'Eigene Kiste', hint: 'Dein Fach: nur du kommst heran, nichts verfällt', onSelect: () => setEigeneOpen(true), attrs: { 'data-action': 'eigene-kiste' } }] : []),
    ...(!variant.lobby
      ? [
          { id: 'place-block', label: 'Setzen', hint: 'Block vor die Figur setzen', disabled: !canBuildHere, onSelect: () => actionTriggerRef.current?.interact('place'), attrs: { 'data-action': 'place-block' } },
          { id: 'break-block', label: 'Abbauen', hint: 'Block vor der Figur abbauen', disabled: !canBuildHere, onSelect: () => actionTriggerRef.current?.interact('break'), attrs: { 'data-action': 'break-block' } },
        ]
      : []),
    ...(connection
      ? [
          { id: 'social-menu', label: 'Sagen und Leute', hint: 'Schnellsätze, Gesten, Gruppe', onSelect: () => setSocial('main'), attrs: { 'data-action': 'social-menu' } },
          { id: 'calm-mode', label: 'Ruhemodus', hint: 'Weniger Sprechblasen und Gesten der anderen', checked: calm, onToggle: () => setCalm(!calmOwn), attrs: { 'data-action': 'calm-mode' } },
          ...(zusammen.group ? [{ id: 'gruppe-verlassen', label: 'Gruppe verlassen', hint: bandText(zusammen.group), onSelect: zusammenActions.leaveGroup, attrs: { 'data-action': 'gruppe-verlassen-kopf' } }] : []),
          ...emotesAvailable(playerFigure.pet.kind !== 'keins').map((e) => ({ id: `emote-${e.id}`, label: `Geste: ${e.label}`, onSelect: () => actionTriggerRef.current?.emote(e.id), attrs: { 'data-action': `emote-${e.id}` } })),
        ]
      : []),
    {
      id: 'wetter',
      label: 'Wetter und Teilchen',
      hint: 'Sanfter Regen, Schnee im Schneeland und kleine Brösel beim Bauen. Kein Gewitter, nie laut. Bei reduzierter Bewegung nur angedeutet.',
      checked: wetterOn,
      onToggle: setWetterOn,
    },
    {
      id: 'jahreszeiten',
      label: 'Jahreszeiten',
      hint: 'Gras, Laub und Himmel tragen die Farben der Jahreszeit nach dem Datum: frisches Grün, Sommer, buntes Herbstlaub, ein Hauch Schnee. Verändert keine Blöcke. Ausschalten bringt das ganzjährige Grün zurück.',
      checked: jahreszeitenOn,
      onToggle: setJahreszeitenOn,
    },
    {
      id: 'weltklaenge',
      label: 'Schritte und Weltklänge',
      hint: 'Leise Schritte je nach Boden, Schlag beim Abbauen, Türen, Kisten und fertig gebastelte Dinge. Nie laut. Aus: nur die früheren Klänge beim Bauen.',
      checked: weltklaengeOn,
      onToggle: setWeltklaengeOn,
    },
    {
      id: 'umgebung',
      label: 'Umgebungsklänge',
      hint: 'Leise Grillen nachts, Frösche im Sumpf, Wind in der Wüste, Bach, Platschen und ab und zu eine Kuh oder Ente in der Nähe. Nie laut, höchstens zwei zugleich.',
      checked: umgebungOn,
      onToggle: setUmgebungOn,
    },
    { id: 'sticker-texturen', label: 'Sticker-Texturen', hint: 'Blöcke mit feiner Tuschekontur wie Aufkleber. Aus: die früheren Kacheln. Nur das Aussehen auf diesem Gerät.', checked: texturen === 'sticker', onToggle: (on) => setTexturPaket(on ? 'sticker' : 'klassisch'), attrs: { 'data-action': 'sticker-texturen' } },
    ...(variant.decor
      ? [{ id: 'kenney-optik', label: 'Kenney-Optik', hint: 'Häuser, Mauer, Stände und Bäume als runde Modelle. Aus (Standard): alles in Klötzchen wie bisher.', checked: dekorOn, onToggle: setDekorOn, attrs: { 'data-action': 'kenney-optik' } }]
      : []),
    ...(variant.kenneyGelaende
      ? [{ id: 'kenney-stil', label: 'Kenney-Stil', hint: 'Bäume, Blumen, Pilze und Felsen im Gelände als runde Modelle. Boden, Bauen und Abbauen bleiben Klötzchen; was du anfasst, wird wieder zum Klötzchen. Aus (Standard): alles in Klötzchen.', checked: klotzOn, onToggle: setKlotzOn, attrs: { 'data-action': 'kenney-stil' } }]
      : []),
    ...vrLocomotionToggles(vrLoco, setVrLoco),
    ...(voxelLightOn || dayNight
      ? [{ id: 'nacht-heller', label: 'Nacht heller', hint: 'Höhlen und Nächte werden nie ganz dunkel; so wird es noch etwas heller.', checked: nightBrighter, onToggle: setNightBrighter }]
      : []),
    ...(kreislaufBridge ? [{ id: 'sammelbuch', label: 'Sammelbuch', hint: 'Funde, Gebasteltes und Tiere, die du schon kennst', onSelect: () => setBookOpen(true), attrs: { 'data-action': 'sammelbuch' } }] : []),
    ...(menuExtra ?? []),
  ];
  const grafikMenue = useGrafikMenue();
  const menuSections: WorldMenuSection[] = [
    { id: 'view', items: [...viewItems, namenItem, ...karte.menuItems, ...grafikMenue] },
    { id: 'room', items: roomItems },
    ...(leaderless ? [] : [{ id: 'restart', items: [{ id: 'reset-world', label: 'Zurücksetzen', hint: 'Die Welt auf den Anfang stellen', danger: true, onSelect: () => void handleResetWorld(), attrs: { 'data-action': 'reset-world' } }] }]),
    { id: 'world', items: worldItems },
  ];
  // Umwelt im Leuteband (G1 #1966): Tageszeit, Ort und das Band der eigenen Gruppe.
  const peopleEnv =
    (!chipOn && (dayNight || zoneName)) || zusammen.group ? (
      <>
        {!chipOn && dayNight && <DayPartBadge daySync={daySync} />}
        {!chipOn && zoneName && (
          <span className="kzl-zone" data-testid="kzl-zone" aria-live="polite">
            {zoneName}
          </span>
        )}
        {zusammen.group && (
          <span className="kzl-gruppenband" data-kzl-gruppenband="" style={{ background: GROUP_COLOR_LOOK[zusammen.group.color].bg, color: GROUP_COLOR_LOOK[zusammen.group.color].fg }}>
            {bandText(zusammen.group)}
          </span>
        )}
      </>
    ) : null;

  return (
    <div
      ref={shellRef}
      className="kzl-shell"
      data-world-stage={variant.id}
      data-camera-mode={cameraMode}
      data-fullscreen={vm.rueckfall ? '1' : undefined}
    >
      <WorldVrReturn store={vrStore} blocked={vrWindowOpen} onEnter={enterVr} onError={(m) => showNotice(m, 'warning')} />
      <div className="kzl-buehne">
        <KloetzchenStage
          lichtsaeule={lichtsaeule}
          doc={doc}
          decor={decor}
          kenneyStil={klotzOn && !!variant.kenneyGelaende}
          docRef={docRef}
          playerFigure={playerFigure}
          cameraMode={cameraMode}
          vrEgoComfort={vrEgoComfort}
          vrLoco={vrLoco}
          dioramaSpin={dioramaSpin}
          quality="einfach"
          forceTouch={forceTouch}
          selectedSlot={selectedSlot}
          slotCount={leiste.length}
          placeBlockId={placeBlockId}
          placeItem={placeItem}
          buildMode={hudMode !== 'laufen'}
          toolMode={hudMode === 'werkzeuge'}
          onToolSecondary={bauSecondary}
          selection={bauSelection}
          onBauDone={onBauDone}
          canBuildHere={canBuildHere}
          spawn={startXZ}
          home={variant.spawn}
          worldId={variant.id}
          lobby={variant.lobby}
          orte={orteOn ? (truhe ?? 'zu') : null}
          bubble={bubble}
          kreislauf={kreislaufBridge}
          kiste={kisteNet}
          kisten={kistenAccess}
          onSitChange={setSitzt}
          onAngelChange={onAngelChange}
          onParcoursChange={setParcoursAnsicht}
          onRideChange={setReitet}
          connection={connection}
          roomState={roomState}
          iceServerUrl={iceServerUrl}
          forceFallback={forceFallback}
          onHudUpdate={setHud}
          onDocumentChanged={handleDocumentChanged}
          netSendRef={netSendRef}
          onHostRightsChange={(allow) => showNotice(allow ? 'Tischleitung erlaubt das Mitbauen.' : 'Tischleitung baut jetzt allein.')}
          onSound={onSound}
          onGameEvent={onGameEvent}
          onSagt={onSagt}
          onSelectSlot={setSelectedSlot}
          onNotice={showNotice}
          onWorkbench={openWorkbench}
          actionTriggerRef={actionTriggerRef}
          padContextRef={padContextRef}
          reaction={reaction}
          daySync={daySync}
          wetterAnzeigeRef={wetterRef}
          touchPlacement={placement}
          touchActions={touchActions}
          onTouchAction={onHudAction}
          inputSuspended={windowOpen || katalogOffen}
          vrStore={vrStore}
          xrHud={xrHud}
          aimLabel={hud.aimingBlock}
          nightBrighter={nightBrighter}
          wetterOn={wetterOn}
          jahreszeitenOn={jahreszeitenOn}
          umgebungOn={umgebungOn}
          mobsOn={survivalOn && modeHere}
          night={nightProps}
          weltklaengeOn={weltklaengeOn}
          hiddenIds={hiddenPeople}
          calm={calm}
          zusammen={zusammen}
          onSocialChange={onSocialChange}
          grab={grab}
        />
        <HudRoot
          spec={hudSpec}
          mode={hudMode}
          touch={touchShown}
          onPlaced={setPlacement}
          widgets={{
            hotbar: (
              <Hotbar
                slots={hotbarSlots}
                selected={selectedSlot}
                onSelect={setSelectedSlot}
                label={HOTBAR?.label ?? ''}
                note={pinNote}
                items={hudSpec.items}
                categories={hudSpec.categories}
                hideCounts={!kreislaufBridge}
                held={heldTool}
              />
            ),
            bagButton: <HudActionButton spec={hudSpec} mode={hudMode} action={actionOf('bag')} pressed={bagOpen} onPress={() => setBagOpen((open) => !open)} />,
            modeButton: <HudActionButton spec={hudSpec} mode={hudMode} action={actionOf('mode')} label={hudMode === 'werkzeuge' ? 'Großbauen' : 'Bauen'} pressed={hudMode !== 'laufen'} onPress={toggleMode} />,
            // Aktive Quest aus dem Quest-Stand (G5 #1970); ohne Quest-Stand bzw. ohne offene Quest die feste Kette aus `goalOf`.
            // Im Überlebensmodus fehlt sie auf kleinen Handys ganz, statt über Mut und Hunger zu liegen.
            goal: survivalActive && placement && !placement.rects.goal ? null : variant.ephemeral ? null : quest ? <QuestChip quest={quest} /> : goal ? <GoalChip title={goal.title} lines={goal.lines} /> : null,
            status: statusBars.length > 0 ? <StatusBars bars={statusBars} /> : null,
            crosshair: crosshairOn ? <Crosshair label={hud.aimingBlock} active={Boolean(hud.aimingBlock)} /> : null,
            feed: <EventFeed lines={feed.lines} />,
            radialButton: hasReactions ? <HudActionButton spec={hudSpec} mode={hudMode} action={actionOf('radial')} pressed={radialOpen} onPress={() => setRadialOpen((open) => !open)} /> : null,
            // Weltmenü statt Kopfzeile (G1 #1966): alle früheren Kopfzeilen-Knöpfe stehen in `menuSections`.
            menuButton: <WorldMenu title={variant.name} subtitle={zoneName ?? undefined} onBack={onBack} sections={menuSections} open={menuOpen} onOpenChange={setMenuOpen} eKey={eKey} />,
            world: chipOn ? (
              <WorldChipView place={zoneName ?? placeHere?.name ?? biomeName ?? variant.name} dayNight={dayNight} daySync={daySync} wetterRef={wetterOn ? wetterRef : null} note={worldNote ?? null} {...(variant.tableRooms ? { onHome: () => requestBackToSpawn() } : {})} />
            ) : null,
            minimap: karte.active ? karte.minimap(() => setMapOpen(true)) : mapBounds ? <Minimap points={mapPoints} bounds={mapBounds} names={MAP_NAMES} onExpand={() => setMapOpen(true)} /> : null,
            people: <PeopleBand {...(peopleBand ?? { people: [] })} env={peopleEnv} actions={[...(peopleBand?.actions ?? []), ...(connection ? [{ id: 'sozial', label: 'Sagen und Leute', hint: 'Schnellsätze, Gesten, Gruppe', onSelect: () => setSocial('main') }] : [])]} />,
            // Im Großbauen nennen die Knöpfe im Ereignisband ihre Tasten selbst; die Tastenleiste machte dort Platz (3.E).
            keyLegend: hudMode === 'werkzeuge' ? null : <KeyLegend entries={legend} />,
          }}
        >
          {mapOpen && !karte.active && mapBoundsBig && (
            <MinimapWindow
              title={`Karte: ${variant.name}`}
              hint={mapHint}
              points={mapPointsBig}
              bounds={mapBoundsBig}
              names={MAP_NAMES}
              onPick={pickOnMap}
              onClose={() => setMapOpen(false)}
            />
          )}
          {mapOpen && karte.active && karte.window({ title: `Karte: ${variant.name}`, onClose: () => setMapOpen(false) })}
          {bauRadOpen && (
            <RadialMenu
              title="Bauwerkzeuge"
              items={BAU_WERKZEUGE.map((w) => ({
                id: w.id,
                label: w.label,
                note: w.note,
                disabled: (w.id === 'einfuegen' || w.id === 'drehen' || w.id === 'spiegeln') && !bauSitzung.ablage,
              }))}
              onPick={(id) => bauPickRef.current(id as BauWerkzeug)}
              onClose={() => setBauRadOpen(false)}
            />
          )}
          {radialOpen && hasReactions && (
            <RadialMenu
              title="Reaktionen"
              items={[
                ...reactionChoices.slice(0, connection ? (survivalActive ? 6 : 7) : 8).map((c) => ({ id: c.id, label: c.label, disabled: c.locked, ...(c.note ? { note: c.note } : {}) })),
                // Im Überlebensmodus gleich vorn: Ein Highfive macht beiden Mut (Etappe 3).
                ...(connection && survivalActive ? [{ id: HIGHFIVE_ITEM, label: 'Highfive', note: 'macht beiden Mut, wenn die nächste Person zustimmt' }] : []),
                ...(connection ? [{ id: SOCIAL_ITEM, label: 'Sagen und Leute' }] : []),
              ]}
              onPick={(id) => {
                setRadialOpen(false);
                if (id === SOCIAL_ITEM) setSocial('main');
                else if (id === HIGHFIVE_ITEM) zusammenActions.highfiveNearest();
                else onReactionPick?.(id);
              }}
              onClose={() => setRadialOpen(false)}
            />
          )}
          <SozialMenue
            view={social}
            setView={setSocial}
            calm={calm}
            onToggleCalm={() => setCalm(!calmOwn)}
            onPhrase={(id) => actionTriggerRef.current?.phrase(id)}
            people={people}
            hidden={hiddenPeople}
            reported={reportedPeople}
            onEmote={(id) => actionTriggerRef.current?.emote(id)}
            hasPet={playerFigure.pet.kind !== 'keins'}
            zusammen={zusammen}
            version={socialTick}
            own={roomState?.you ?? null}
            actions={zusammenActions}
            grab={grabOn ? grab : undefined}
            voice={voice ? { silenced: new Set(voice.silenced), onSilence: voice.onSilence } : undefined}
            onToggleHidden={(id) => {
              // Ausblenden schaltet auch die Stimme stumm; Wiedereinblenden gibt sie frei, außer die Person ist gemeldet.
              const hiding = !hiddenPeople.has(id);
              setHiddenPeople((cur) => toggleHidden(cur, id));
              if (hiding) voice?.onSilence(id, true);
              else if (!reportedPeople.has(id)) voice?.onSilence(id, false);
            }}
            onReport={(id) => {
              // Melden (#1869): eine feste Nachricht ohne Text an den Server; für mich ist die Person danach ausgeblendet und stumm.
              connection?.send({ type: 'reportMember', member: id });
              voice?.onSilence(id, true);
              setReportedPeople((cur) => new Set(cur).add(id));
              setHiddenPeople((cur) => (cur.has(id) ? cur : toggleHidden(cur, id)));
            }}
          />
          {connection && classChatOn && (
            <KlassenChat
              buttonStyle={chatStelle ? { ...chatStelle, bottom: 'auto' } : undefined}
              entries={roomState?.classChat ?? []}
              own={roomState?.you ?? null}
              isHost={roomState?.room?.hostId === roomState?.you || roomState?.classLead === true}
              quiet={roomState?.room?.klassenstadt?.quiet === true}
              hidden={hiddenPeople}
              onSend={(id, sym) => connection.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', id, ...(sym ? { sym } : {}), by: roomState?.you ?? '' } }) })}
              freitext={roomState?.room?.freitext === true}
              onSendText={(txt) => connection.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', txt, by: roomState?.you ?? '' } }) })}
            />
          )}
          {connection && survivalOn && modeHere && (
            <ModusLeiste
              info={modeInfo}
              own={roomState?.you ?? null}
              nameOf={modePublic ? null : nameOfPerson}
              hint={modeHint && worldMode === 'ueberleben'}
              onHintDone={() => setModeHint(false)}
              voted={modeVote && modeVote.key === ballotKey ? modeVote.yes : modeInfo?.ballot?.by === roomState?.you ? true : null}
              onVote={(yes) => {
                if (ballotKey) setModeVote({ key: ballotKey, yes });
                connection.send({ type: 'worldModeVote', yes });
              }}
            />
          )}
          {connection && <EinladungsLeiste zusammen={zusammen} version={socialTick} nameOf={nameOfPerson} isHidden={isHiddenPerson} actions={zusammenActions} grab={grabOn ? grab : undefined} own={roomState?.you ?? null} />}
          {ofenOpen && kreislaufBridge && (
            <OfenPanel
              art={ofenOpen.art}
              jobs={ofenStand.oefen[ofenOpen.key] ?? []}
              items={hudSpec.items}
              have={(item) => countOf(kreislaufState.beutel, item as ItemKey)}
              survival={survivalActive}
              locked={ofenLocked}
              onAdd={(r, n) => runOfen({ act: 'add', pos: ofenOpen.key, r, n })}
              onCancel={(job) => runOfen({ act: 'cancel', pos: ofenOpen.key, job })}
              onCollect={() => runOfen({ act: 'collect', pos: ofenOpen.key })}
              onClose={() => setOfenOpen(null)}
            />
          )}
          {kisteOpenKey && kisteBlockView && kreislaufBridge && (
            <ContainerWindow
              {...(windowSlots ? { slots: windowSlots } : {})}
              title="Kiste"
              spec={hudSpec}
              containers={[
                { container: beutelContainer, label: 'Beutel', emptyText: 'Beutel leer – halte Abbauen auf Bäumen und Steinen.' },
                { container: kisteBlockView, label: 'Kiste', emptyText: kistenNet ? 'Noch leer – lege etwas für alle am Tisch hinein.' : 'Noch leer – lege etwas hinein.' },
              ]}
              onIntent={handleKistenIntent}
              bulk={{ bag: BEUTEL_ID, chest: KISTENBLOCK_ID }}
              onClose={() => {
                setKisteOpenKey(null);
                onSound?.('kiste-zu');
              }}
            />
          )}
          {tauschOpen && kreislaufBridge && tauschView && (() => {
            const t = tauschView.trade;
            const client = tauschRef.current;
            const stamp = () => performance.now();
            if (!t || t.stage === 'invite') {
              return (
                <TauschLobby
                  view={tauschView}
                  members={kreisMembers}
                  ownId={youId}
                  onInvite={(id) => client?.invite(id, stamp())}
                  onAccept={() => client?.accept(stamp())}
                  onDecline={() => client?.decline(stamp())}
                  onCancel={() => client?.cancel(stamp())}
                  onReport={reportPerson}
                  onClose={() => setTauschOpen(false)}
                />
              );
            }
            if (t.stage === 'review') {
              return <TauschReview view={tauschView} onConfirm={() => client?.confirm(stamp())} onCancel={() => client?.cancel(stamp())} onClose={() => setTauschOpen(false)} />;
            }
            return (
              <ContainerWindow
                {...(windowSlots ? { slots: windowSlots } : {})}
                title={`Tauschen mit ${t.partner.name}`}
                spec={hudSpec}
                containers={[
                  { container: beutelContainer, label: 'Beutel', emptyText: 'Beutel leer.' },
                  { container: tauschContainer, label: 'Mein Angebot', emptyText: 'Lege etwas aus dem Beutel hinein.' },
                ]}
                onIntent={handleTauschIntent}
                onClose={() => setTauschOpen(false)}
              >
                <TauschEdit view={tauschView} onConfirm={() => client?.confirm(stamp())} onCancel={() => client?.cancel(stamp())} onReport={reportPerson} />
              </ContainerWindow>
            );
          })()}
          {kreisOpen && kreislaufBridge && kreisView && (
            <ContainerWindow
              {...(windowSlots ? { slots: windowSlots } : {})}
              title="Kreiskiste"
              spec={hudSpec}
              containers={[
                { container: beutelContainer, label: 'Beutel', emptyText: 'Beutel leer – halte Abbauen auf Bäumen und Steinen.' },
                { container: kreisContainer, label: 'Kreiskiste', emptyText: 'Noch leer – lege etwas für alle am Tisch hinein.' },
              ]}
              onIntent={handleKreisIntent}
              // Der Server bucht jeden Schritt einzeln und bremst bei zehn je Sekunde; Sortieren kennt er nicht.
              bulk={{ bag: BEUTEL_ID, chest: KREIS_KISTE_ID, limit: 8, actions: [...(kreisView.you.take ? (['takeAll'] as const) : []), ...(kreisView.you.put ? (['deposit'] as const) : [])] }}
              onClose={() => setKreisOpen(false)}
            >
              <KreisKistePanel
                view={kreisView}
                members={kreisMembers}
                ownId={youId}
                onConfig={(config) => kreisRef.current?.setConfig(config, performance.now())}
                onRole={(member, role) => kreisRef.current?.setRole(member, role, performance.now())}
                onSplit={(slot) => kreisRef.current?.split(slot, performance.now())}
              />
            </ContainerWindow>
          )}
          {eigeneOpen && kreislaufBridge && (
            <ContainerWindow
              {...(windowSlots ? { slots: windowSlots } : {})}
              title="Eigene Kiste"
              spec={hudSpec}
              containers={[
                { container: beutelContainer, label: 'Beutel', emptyText: 'Beutel leer – halte Abbauen auf Bäumen und Steinen.' },
                { container: eigeneView, label: 'Eigene Kiste', emptyText: 'Noch leer – nur du kannst hier etwas aufbewahren, nichts verfällt.' },
              ]}
              onIntent={handleEigeneIntent}
              bulk={{ bag: BEUTEL_ID, chest: EIGENE_KISTE_ID }}
              onClose={() => setEigeneOpen(false)}
              {...(dropSpec ? { drop: dropSpec } : {})}
            />
          )}
          {sammelbuch && <CollectionBook book={sammelbuch} onClose={() => setBookOpen(false)} />}
          {bagOpen && (
            <ContainerWindow
              {...(windowSlots ? { slots: windowSlots } : {})}
              title={kreislaufBridge ? 'Beutel' : 'Baukasten'}
              spec={hudSpec}
              containers={[
                kreislaufBridge
                  ? { container: beutelContainer, label: 'Beutel', emptyText: 'Beutel leer – halte Abbauen auf Bäumen und Steinen.' }
                  : { container: BAUKASTEN, label: 'Baukasten', hideCounts: true },
                ...(kreislaufBridge && kisteView ? [{ container: kisteView, label: 'Gemeinsame Kiste', emptyText: 'Noch leer – lege etwas für alle am Tisch hinein.' }] : []),
              ]}
              // Der Zählbeutel kennt keine Plätze zum Umsortieren; Verschieben heißt hier: auf einen Leistenplatz legen.
              // Im Raum gehen Züge mit der gemeinsamen Kiste an die Raumleitung (H4).
              onIntent={kisteView ? handleKisteIntent : () => undefined}
              {...(kreislaufBridge && kisteView ? { bulk: { bag: BEUTEL_ID, chest: KISTE_ID } } : {})}
              onClose={() => setBagOpen(false)}
              {...(dropSpec ? { drop: dropSpec } : {})}
              meterOf={(item) => {
                const stage = kreislaufBridge && (isToolKey(item) || isGearKey(item) || item === 'eimer') ? wearStageOf(kreislaufState.abnutzung[item] ?? 0) : 0;
                // Der Balken erscheint erst, wenn man den Gebrauch sieht.
                return stage > 0 ? wearMeter(stage, WEAR_LABELS) : null;
              }}
              hotbar={{ slots: hotbarSlots, label: HOTBAR?.label ?? '', selected: selectedSlot, onSelect: setSelectedSlot, onAssign: assignSlot, onSwap: (a, b) => changeLeiste(swapLeiste(leiste, a, b)), onClear: (i) => changeLeiste(clearLeiste(leiste, i)), hideCounts: !kreislaufBridge }}
              {...(kreislaufBridge
                ? {
                    side: {
                      label: atWorkbench ? 'Werkbank' : 'Basteln',
                      start: atWorkbench,
                      node: (
                        <>
                  <RecipeBook
                    title={atWorkbench ? 'Werkbank' : 'Basteln'}
                    recipes={benchRecipes}
                    items={hudSpec.items}
                    have={haveForCraft}
                    inChest={haveInChest}
                    stations={hudSpec.stations}
                    near={stations}
                    blockerOf={(r) => {
                      const locked = bauplanReason(kreislaufState.gesammelt, r.id);
                      if (locked) return locked;
                      const rec = RECIPES.find((x) => x.id === r.id);
                      const missing = rec ? missingOf(withBeutel(kreislaufState, craftStock), rec, stations) : [];
                      return missing.length > 0 ? `Du brauchst: ${missing.join(', ')}` : null;
                    }}
                    onCraft={(recipe, times) => handleCraft(recipe.id, times)}
                    pinned={pinned}
                    onPin={pinRecipe}
                  />
                  {atWorkbench && benchKey && (() => {
                    const level = ofenStand.werkbaenke[benchKey] ?? 1;
                    const to = level < WERKBANK_MAX_STUFE ? ((level + 1) as WerkbankStufe) : null;
                    const cost = to ? WERKBANK_UPGRADES[to] : [];
                    const lack = cost.filter((c) => countOf(kreislaufState.beutel, c.item as ItemKey) < c.count);
                    const list = (stacks: readonly { item: string; count: number }[]) => stacks.map((c) => `${c.count} ${ITEM_NAMES[c.item as ItemKey]}`).join(', ');
                    return (
                      <div role="group" aria-label="Ausbau der Werkbank" data-kloetzchen-ausbau={level}>
                        <p className="hud-recipe-detail-text">Diese Werkbank hat Stufe {level}. Ein Ausbau bringt neue Rezepte dazu; alles bisherige bleibt.</p>
                        {ofenLocked && <p className="hud-recipe-detail-text">{ofenLocked}</p>}
                        {to && (
                          <KnsButton disabled={Boolean(ofenLocked) || lack.length > 0} onClick={() => runOfen({ act: 'up', pos: benchKey, to })}>
                            Auf Stufe {to} ausbauen ({list(cost)})
                          </KnsButton>
                        )}
                        {level > 1 && (
                          <KnsButton variant="quiet" disabled={Boolean(ofenLocked)} onClick={() => runOfen({ act: 'down', pos: benchKey })}>
                            Ausbau zurücknehmen ({list(WERKBANK_UPGRADES[level as WerkbankStufe])} zurück)
                          </KnsButton>
                        )}
                      </div>
                    );
                  })()}
                  {needsRepair(kreislaufState.abnutzung, kreislaufState.beutel) && (
                    <KnsButton className="kzl-pflege" disabled={!stations.includes(STATION_WERKBANK)} onClick={handleRepair}>
                      Werkzeuge pflegen{stations.includes(STATION_WERKBANK) ? '' : ' – Du brauchst: eine Werkbank in der Nähe'}
                    </KnsButton>
                  )}
                        </>
                      ),
                    },
                  }
                : {})}
            >
            </ContainerWindow>
          )}
        </HudRoot>
        {katalogOn && katalogOffen && (
          <VorlagenKatalog
            aktiv={vorlage?.id ?? null}
            onWaehlen={(v) => {
              setVorlageState(v);
              setViertel(0);
              setKatalogOffen(false);
            }}
            onSchliessen={() => setKatalogOffen(false)}
          />
        )}
      </div>
    </div>
  );
}
