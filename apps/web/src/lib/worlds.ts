import type { ComponentType } from 'react';
import type { FigureSpec, LearnItem } from '@brett-und-blatt/engine';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import type { SoundName } from '@brett-und-blatt/ui';
import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/*
 * Entdeckungs- und Lazy-Lademodul für Echtzeit-2D/3D-Welten unter `packages/worlds/*`
 * (#1611, W6 #1618). Die Steckbriefe (`src/meta.ts`) sind frei von `three`/Rapier;
 * die 3D-Bühne (`src/ui/index.tsx`) lädt erst beim Betreten von `#/welt/<id>`.
 */

export interface WorldRoomStateLike {
  status: string;
  you: string | null;
  room: RoomMessage | null;
}

export interface WorldRoomConnectionLike {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
  leave?(): void;
}

export interface WorldUiComponentProps {
  playerFigure: FigureSpec;
  code?: string;
  roomState?: WorldRoomStateLike | null;
  connection?: WorldRoomConnectionLike | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName) => void;
  loadLearnItems?: () => Promise<LearnItem[]>;
  brezelbachBuildings?: Readonly<Record<string, number>>;
}

export type WorldUiComponent = ComponentType<WorldUiComponentProps>;

const metaFiles = import.meta.glob<WorldInfo>('../../../../packages/worlds/*/src/meta.ts', {
  eager: true,
  import: 'meta',
});
const uiFiles = import.meta.glob<WorldUiComponent>('../../../../packages/worlds/*/src/ui/index.tsx', {
  import: 'worldUi',
});

export const worldFolders = new Map<string, string>(
  Object.entries(metaFiles).map(([path, info]) => [info.id, path.replace(/\/src\/meta\.ts$/, '')]),
);

export const worldInfos: readonly WorldInfo[] = Object.values(metaFiles).sort((a, b) =>
  a.name.localeCompare(b.name, 'de'),
);

export function worldInfoById(worldId: string): WorldInfo | undefined {
  return worldInfos.find((w) => w.id === worldId);
}

const loadedUis = new Map<string, Promise<WorldUiComponent>>();

export function loadWorldUi(worldId: string): Promise<WorldUiComponent> {
  let promise = loadedUis.get(worldId);
  if (!promise) {
    const folder = worldFolders.get(worldId);
    const loader = folder ? uiFiles[`${folder}/src/ui/index.tsx`] : undefined;
    promise = loader ? loader() : Promise.reject(new Error(`Unbekannte Welt: ${worldId}`));
    promise.catch(() => loadedUis.delete(worldId));
    loadedUis.set(worldId, promise);
  }
  return promise;
}
