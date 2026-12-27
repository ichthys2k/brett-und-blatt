/*
 * Haupteinstieg `@brett-und-blatt/welt3d` (#1611, W0 #1612).
 * Nur über `React.lazy` oder `import()` laden, sobald W1–W4 hier `WorldCanvas`,
 * `WorldCameraRig`, `AvatarRig3D`, `LevelLoader`, `BoxBuilder` und `WorldNet` ergänzen.
 * Für Tests, Worker und Server steht `@brett-und-blatt/welt3d/light` bereit.
 */

export * from './light';
export { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
export {
  EMPTY_GAMEPAD_READING,
  pollFirstGamepad,
  readGamepadSnapshot,
  type GamepadButtonLike,
  type GamepadLayout,
  type GamepadLike,
  type GamepadReading,
} from './input/GamepadSource';
export {
  WorldInputManager,
  type WorldInputManagerOptions,
  type XRInputSourceLike,
  type XRSessionLike,
} from './input/WorldInputManager';
export {
  DEFAULT_TOUCH_ACTIONS,
  MAX_TOUCH_ACTIONS,
  TOUCH_STICK_RADIUS,
  WorldTouchControls,
  type TouchActionSpec,
  type TouchZone,
  type WorldTouchControlsProps,
} from './input/TouchSticks';
export { renderItemIcon, renderItemTurn } from './items/itemIcon';
export { TEXTURPAKETE, setTexturPaket, useTexturPaket, type TexturPaket } from './voxel/pakete';
export { WorldItemsFx, ITEMS_DRAW_DISTANCE, ITEMS_MAX_BOXES, ITEMS_MAX_RINGS, type ItemPart, type ItemTileRect, type WorldItemsFxOptions } from './items/WorldItemsFx';
export { WorldCameraRig, prefersReducedMotion, type WorldCameraRigProps } from './camera/WorldCameraRig';
export {
  WorldVrBridge,
  WorldVrButton,
  WorldVrReturn,
  suspendWorldVr,
  useWorldVrWindowGuard,
  createWorldVrStore,
  WorldVrTeleportMarker,
  applyVrRigOffset,
  enterWorldVr,
  readVrHead,
  readVrAimRay,
  type VrHeadPose,
  exitWorldVr,
  useWorldVrPresenting,
  useWorldVrSupported,
  readVrWorldRay,
  type WorldVrButtonProps,
  type WorldVrStore,
} from './xr/WorldVr';
export { WorldVrArms, type VrForearm, type WorldVrArmsProps } from './xr/WorldVrArms';
export { XrBubbles, type XrBubblesProps } from './xr/XrBubbles';
export { useVrLocomotionSettings } from './vrSettings';
export { ComfortShade } from './camera/ComfortShade';
export { WorldVrFollow, WorldVrWalkScene, useWorldVrWalk, type WorldVrWalkApi, type WorldVrWalkSceneProps, type WorldVrWalkState } from './xr/WorldVrWalk';
export {
  AvatarRig3D,
  createAvatarRigRuntime,
  disposeAvatarRigRuntime,
  stepAvatarRigRuntime,
  type AvatarPoseRefState,
  type ReitSitz,
  type AvatarRig3DProps,
  type AvatarRigRuntime,
  type AvatarRigRuntimeOptions,
} from './avatar/AvatarRig3D';
export { VoiceMarks, type VoiceMarksProps } from './voice/VoiceMarks';
export { GroundMarker, type GroundMarkerProps } from './avatar/GroundMarker';
export {
  LevelLoader,
  extractLevelFromScene,
  loadLevelGlb,
  type ExtractLevelOptions,
  type ExtractedLevel,
  type LevelLoaderProps,
} from './level/LevelLoader';
export {
  DEFAULT_VOXEL_OUTLINE_THICKNESS,
  VOXEL_OUTLINE_COLOR,
  buildVoxelBlueprint,
  buildVoxelBoxes,
  buildVoxelInstances,
  type BoxBuilderOptions,
  type BuiltVoxelObject,
  type VoxelBuildMode,
} from './voxel/BoxBuilder';
export {
  DEFAULT_FALLBACK_AFTER_MS,
  DEFAULT_FALLBACK_POSE_INTERVAL_MS,
  STAR_RETRY_MS,
  DEFAULT_RTC_POSE_INTERVAL_MS,
  MeshHostTransport,
  type MeshHostTransportOptions,
  type WorldRoomBridge,
} from './net/MeshHostTransport';
export { DEFAULT_WORLD_PUSH_GUARD, WorldPushGuard, type PushValidationResult, type WorldPushGuardConfig } from './net/authority';
export { MAX_PUSH_STRENGTH, decodePushPayload, encodePushPayload, isPushPayload, type WorldPushPayload } from './net/protocol';
export {
  ChunkMesh,
  VoxelMesherPool,
  useBlockAtlasTexture,
  type ChunkMeshProps,
  type VoxelChunkMaterials,
  type VoxelMesherPoolOptions,
  type VoxelMeshRequestOptions,
} from './voxel/ChunkMesh';
export {
  createHeldBlockAttachment,
  syncHeldBlockOnAvatar,
  type HeldBlockHandle,
  type HeldToolSpec,
} from './avatar/heldBlock';

export const WELT3D_VERSION = 1;
export * from './input/immersion';
