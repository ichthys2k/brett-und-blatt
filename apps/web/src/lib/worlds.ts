import type { DigBinding, ShownWork } from '@brett-und-blatt/world-mutschelbach';
import type { FeldflurBindung, TurmOnline } from '@brett-und-blatt/world-mutschelbach';
import type { ComponentType, ReactNode } from 'react';
import type { PeopleBandProps, WorldMenuItem } from '@brett-und-blatt/hud';
import type { QuestChipData } from '@brett-und-blatt/hud/light';
import type { FigureSpec, LearnItem } from '@brett-und-blatt/engine';
import type { ClientMessage, RoomMessage, RtcSignal, ServerMessage } from '@brett-und-blatt/online';
import type { SoundName } from '@brett-und-blatt/ui';
import type { WorldItemsMessage, WorldInfo, WorldReaction, WorldReactionChoice, WorldRunHooks } from '@brett-und-blatt/welt3d/light';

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
  /** Weltgegenstände (#2039); fehlt bei Verbindungen ohne Item-System. */
  onWorldItems?(listener: (message: WorldItemsMessage) => void): () => void;
  /** Kreiskiste (#2040); fehlt bei Verbindungen ohne Item-System. */
  onWorldOfen?(listener: (message: Extract<ServerMessage, { type: 'worldOfen' }>) => void): () => void;
  onWorldChest?(listener: (message: Extract<ServerMessage, { type: 'worldChest' }>) => void): () => void;
  /** Tauschfenster (#2041); fehlt bei Verbindungen ohne Item-System. */
  onWorldTrade?(listener: (message: Extract<ServerMessage, { type: 'worldTrade' }>) => void): () => void;
  leave?(): void;
}

export interface WorldUiComponentProps extends WorldRunHooks {
  /** „Drei Ansichten“ im Klötzchenland: eine Zeile des Bibers vorlesen. */
  onSagt?: ((sprecher: string, satz: string) => void) | undefined;
  /** Mutschelbach, für den Ladebildschirm: `bauen`, sobald die Bühne steht; `fertig`, sobald die Stadt gezeichnet ist. */
  onLadeschritt?: (schritt: 'bauen' | 'fertig') => void;
  playerFigure: FigureSpec;
  /** Die Welt meldet den Ort für die Ambiente-Musik (`null`: hier keine). */
  onPlaceMusic?: (place: string | null) => void;
  code?: string;
  roomState?: WorldRoomStateLike | null;
  connection?: WorldRoomConnectionLike | null;
  iceServerUrl?: string | null;
  /** Nachweis der Raummitgliedschaft für die Umweg-Adressen (TURN); Welten, die ihn nicht nutzen, verbinden wie bisher nur über STUN. */
  iceProof?: { room: string; token: string } | undefined;
  forceFallback?: boolean;
  /** Vorgewählte Spielart aus dem Link (`?spielart=…`); Welten ohne Spielarten beachten sie nicht. */
  mode?: string;
  /** Vorgewählte Karte aus dem Link (`?karte=…`); Welten ohne Karten beachten sie nicht. */
  karte?: string;
  onBack: () => void;
  /** Mutschelbach: Zutat der Web-App in der Stadt und Startpunkt dazu (Echazwerk, #2577). */
  werk?: { start?: { x: number; z: number; yaw: number }; inhalt: ReactNode; blocker?: readonly { x0: number; z0: number; x1: number; z1: number; y1?: number; from: string }[]; solids?: (feet: () => { x: number; z: number }, size: number) => import('@brett-und-blatt/world-mutschelbach').LiveSolids; frei?: readonly { x0: number; z0: number; x1: number; z1: number }[]; /** Ziele der Zutat: im Weltmenü unter „Schnellreise“, das erste auch als Knopf in der Welt. */ travel?: readonly { id: string; label: string; x: number; z: number; yaw: number }[]; /** Damit setzt die Zutat die Figur selbst an eine Stelle; die Welt trägt die Funktion ein. */ reise?: { current: ((at: { x: number; z: number; yaw: number }) => void) | null }; /** Bietet die Zutat gerade etwas an, das am Controller auf LT liegt? Dann schüttet LT nicht. */ context?: () => boolean; /** „Benutzen“, wo die Welt selbst nichts anbietet. */ benutzen?: (() => void) | undefined; /** E, wenn nichts davor liegt: das Bau- und Werkzeugmenü der Fabrik. */ werkzeuge?: (() => void) | undefined; /** Die Figur baut gerade selbst (Fabrik aus der Figurensicht). */ baut?: boolean; /** Zusätzliche Einträge der Tastenleiste (nur Tastatur und Maus). */ tasten?: readonly { key: string; verb: string; action: null }[] | undefined; };
  /** Mutschelbach: Graben am Probegebiet (#2577, D1). */
  graben?: DigBinding | undefined;
  /** Mutschelbach: der gemeinsame Stand der Stadt, nur zum Ansehen (`console/stadtwelt/useCityView.ts`). */
  gebaut?: ShownWork | undefined;
  /** Mutschelbach: von hier in die Stadt, in der alle zusammen bauen. */
  onMitbauen?: () => void;
  /** Mutschelbach: Fenster der Web-App über der Stadt (Klassenchat in privaten Räumen). */
  chatSlot?: ReactNode;
  /** Mutschelbach: eine fremde Figur wurde angetippt (nur in privaten Räumen gesetzt, Einladung in die Party). */
  onPickFigure?: (memberId: string) => void;
  /** Leuteband oben rechts (G1 #1966): Party und Mitspieler mit Stumm, Ausblenden, Melden und dem Sprachknopf des Raums. */
  people?: PeopleBandProps;
  /** Weitere Einträge der Plattform für den Weltabschnitt des Weltmenüs (G1 #1966), z. B. die Welt-Plätze. */
  menuExtra?: WorldMenuItem[];
  /** Nur Mutschelbach: Wege woandershin als Zeilen auf der Hauptseite des Weltmenüs („Meine Fabrik“, „Zurück in die Stadt“). */
  menuDoors?: WorldMenuItem[];
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName, opts?: { volume?: number; rate?: number }) => void;
  /** Dauerklang der Welt: läuft als Schleife, solange die Lautstärke über 0 liegt. Beim Verlassen und bei verborgenem Reiter setzt die Welt ihn auf 0. */
  onSoundLoop?: (name: SoundName, volume: number) => void;
  /** Klänge vorab laden, damit der erste nicht zu spät kommt; nur die eigenen der Welt. */
  onSoundPreload?: (names: readonly SoundName[]) => void;
  /** Echte eigene Aktionen der Welt (z. B. `mined`, `placed`, `crafted`); die Web-App zählt sie für Quests (#1668). */
  onGameEvent?: (name: string) => void;
  /**
   * Aktive Quest dieser Welt für die Questanzeige (G5 #1970): die Web-App wählt sie aus dem Quest-Stand des Passes. `undefined` (kein
   * Quest-Stand: Gast, Quest-Buch aus) lässt die Welt ihre eigene Anzeige zeigen, `null` heißt: keine offene Quest hier.
   */
  quest?: QuestChipData | null;
  loadLearnItems?: () => Promise<LearnItem[]>;
  brezelbachBuildings?: Readonly<Record<string, number>>;
  /** Stadtstufe von Brezelbach (0–4); begrenzt in Brezelbach 3D das bebaubare Land (nur im eigenen Dorf, nicht in Räumen). */
  brezelbachStage?: number;
  /** Klassen-Dorf (#1749): Summen der Klassenkarten (Stempel, Einwohner) der Klasse, deren Raum offen ist. */
  classVillage?: { stamps: number; residents: number };
  /** Schalter `welten-speichern` (#1359, #1621): ohne Schalter nur lokaler Browser-Speicher + flüchtige Runden. */
  canSaveToServer?: boolean;
  /** Dorf-Tisch (#1640): öffnet das Spiel mit dieser id; die Web-App merkt sich den Rückweg ins Dorf. */
  onOpenGame?: (gameId: string, mode?: 'local' | 'online') => void;
  /** Treffpunkt-Tafel (L5 #1872): öffnet eines der festen Ziele der Welt (Rumpelpfad, Bibliothek). */
  onOpenPortal?: (portal: 'rumpelpfad' | 'bibliothek') => void;
  /** Ob am Dorf-Tisch auch „Online mit Freunden“ angeboten wird. */
  canOnline?: boolean;
  /** Dorf, Tische als Räume (D2 #1896): Zustand des Tischs zu einem Spiel und „Platz nehmen“ (betritt oder legt den Raum an). */
  tableStatus?: (gameId: string, ortId?: string) => { text: string; action: 'join' | 'new' | 'watch' } | null;
  onSitAtTable?: (gameId: string, ortId?: string) => void;
  /** Mutschelbach, Spieltische (#2161): Runden an den Tischen, Sitzende und die Partie in 3D am nächsten Tisch. */
  tables?: {
    game: (ortId: string) => string | null;
    counts: Readonly<Record<string, number>>;
    watched: { ortId: string; seats: readonly ({ name: string; figure?: string; bot: boolean; turn: boolean } | null)[]; scene: ReactNode } | null;
    onNear: (ortId: string | null) => void;
    elsewhere?: (gameId: string, ortId: string) => { label: string; run: () => void } | null;
  };
  /** Mutschelbach, Ankunft: Ort-id, an der die Figur erscheint (`portal-<kennung>` nach einem Portal, `tisch-…` nach einer Partie). */
  arrival?: string | null;
  /** Mutschelbach: am Stausee zurück zu Turmbau in 2D. */
  onStauseeFlach?: (() => void) | undefined;
  /** Mutschelbach, Feldflur vor dem Südtor: die Beete des Hofs und ihre Knöpfe. */
  feld?: FeldflurBindung;
  /** Turmbau zu mehreren am Turmplatz (Mutschelbach, nur mit Spieleserver). */
  turmOnline?: TurmOnline;
  /** Dorf, Portale (D3 #1897): Ziele der Torbögen und „Hindurchgehen“ (die Web-App navigiert und merkt den Rückweg). */
  portals?: readonly { id: string; name: string; symbol: string; text: string }[];
  onUsePortal?: (portalId: string) => void;
  /** Dorf, Orte (D4 #1905): Auskunft zu Spiegel, Rathaus, Schwarzem Brett und Marktständen und ihre Knöpfe. */
  placeInfo?: (placeId: string, vr?: boolean) => { text?: string; actions: readonly { id: string; label: string }[] } | null;
  onPlaceAction?: (placeId: string, actionId: string) => void;
  /** Klötzchenland (Refs #1770): Zustand der Rätsel-Truhe (zu, offen, leer) für die Zeichnung. */
  truhe?: 'zu' | 'offen' | 'leer';
  /** Ein Fenster der Web-App liegt über der Welt: Steuerung ruht, Mausfang wird gelöst. */
  overlayOpen?: boolean;
  /** Klötzchenland: Dieses Fenster gibt es in VR als Tafel (`ortTafel`), es beendet die Sitzung nicht. */
  overlayInVr?: boolean;
  /** Eigene Figuren-Reaktion (#1585): Die Bühne spielt sie bei der eigenen Figur; die Welt sendet den Clip an alle. */
  reaction?: WorldReaction | null;
  /** Reaktionen des eigenen Rads für Welten mit HUD (`WorldInfo.hud`): die Welt zeigt sie im Radialmenü (H2 #1805). */
  reactionChoices?: readonly WorldReactionChoice[];
  /** Wahl aus dem Radialmenü der Welt; die Web-App setzt daraus `reaction`. */
  onReactionPick?: (id: string) => void;
  /** Gruppen-Raum (L4 #1871): legt einen privaten Welt-Raum an und gibt den Code zurück, ohne ihn zu betreten. */
  onCreateGroupRoom?: () => Promise<{ code: string; key?: string } | null>;
  /** Betritt einen Raum mit Code (für die Gruppe); der Code erscheint nie auf dem Bildschirm. */
  onEnterRoom?: (code: string, key?: string) => void;
  /**
   * Sprache im Raum (#1873): nur gesetzt, wenn Sprache erlaubt ist (Schalter `weltsprache`, privater Raum, Elternschalter). Die Welt zeigt
   * dann „Stumm“ in der Personenkarte; `silenced` sind die für mich stummen Mitglieder.
   */
  voice?: { silenced: readonly string[]; onSilence: (id: string, on: boolean) => void };
  /** Tauschfenster unter Freunden (#2041): nur gesetzt, wenn der Schalter `welten-tausch` an ist (der Server prüft ihn ebenfalls). */
  tradeOn?: boolean;
}

export type WorldUiComponent = ComponentType<WorldUiComponentProps>;

const metaFiles = import.meta.glob<WorldInfo>('../../../../packages/worlds/*/src/meta.ts', {
  eager: true,
  import: 'meta',
});
const uiFiles = import.meta.glob<WorldUiComponent>('../../../../packages/worlds/*/src/ui/index.tsx', {
  import: 'worldUi',
});

/** Die Hauptlobby: die Stadt als Portalwelt (Spieltische, Portale, Orte). */
export const LOBBY_WORLD_ID = 'mutschelbach';

/**
 * Welten mit Spieltischen als Räume, Orten und Portalen der Plattform: die Hauptlobby und das Dorf (jetzt Experiment).
 * Statt verstreuter `worldId === …`-Vergleiche immer `isLobbyWorld` fragen.
 */
export const LOBBY_WORLDS: readonly string[] = [LOBBY_WORLD_ID, 'dorf'];

export function isLobbyWorld(worldId: string): boolean {
  return LOBBY_WORLDS.includes(worldId);
}

export const worldFolders = new Map<string, string>(
  Object.entries(metaFiles).map(([path, info]) => [info.id, path.replace(/\/src\/meta\.ts$/, '')]),
);

export const worldInfos: readonly WorldInfo[] = Object.values(metaFiles).sort((a, b) =>
  a.name.localeCompare(b.name, 'de'),
);

/** Freigegebene Welten ohne `draft: true` für Bibliothek, Startseite und VR-Portal (#1621). */
export const publishedWorlds: readonly WorldInfo[] = worldInfos.filter((w) => !w.draft);

/**
 * Welten für Start-Regal, Bibliothek und Systemmenü: veröffentlicht und kein „Experiment“ (Mutschelland 3D und das Dorf
 * stehen im Forschungslabor). Mutschelbach, die Hauptlobby, steht zuerst.
 */
export const featuredWorlds: readonly WorldInfo[] = publishedWorlds
  .filter((w) => !w.experiment)
  .sort((a, b) => Number(b.id === LOBBY_WORLD_ID) - Number(a.id === LOBBY_WORLD_ID));

export function worldInfoById(worldId: string): WorldInfo | undefined {
  return worldInfos.find((w) => w.id === worldId);
}

/** Zeichen je Welt-Genre für Kacheln (im Aussehen „Sticker“ ein Aufkleber). */
export function worldSymbol(info: Pick<WorldInfo, 'genre'>): string {
  switch (info.genre) {
    case 'jump-and-run':
      return '🧗';
    case 'builder':
      return '🏘';
    case 'voxel':
      return '🧱';
    case 'strategy':
      return '🏰';
    default:
      return '🌍';
  }
}

/** Kurze Genre-Bezeichnung für die Kachel-Unterzeile. */
export function worldGenreLabel(info: Pick<WorldInfo, 'genre'>): string {
  switch (info.genre) {
    case 'jump-and-run':
      return '3D-Jump’n’Run';
    case 'builder':
      return '3D-Aufbauspiel';
    case 'voxel':
      return '3D-Voxel-Welt';
    case 'strategy':
      return '3D-Strategie';
    default:
      return '3D-Welt';
  }
}

/** Filtert Welten nach Spielerzahl und Suchtext (analog zu `searchGames` / `fitsPlayers`). */
export function filterWorlds<T extends Pick<WorldInfo, 'id' | 'name' | 'description' | 'players'> & { readonly howToPlay: readonly string[] }>(
  worlds: readonly T[],
  players: number | null,
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  return worlds.filter((w) => {
    if (players !== null && (players < w.players.min || players > w.players.max)) return false;
    if (!q) return true;
    return (
      w.name.toLowerCase().includes(q) ||
      w.description.toLowerCase().includes(q) ||
      w.id.toLowerCase().includes(q) ||
      w.howToPlay.some((line) => line.toLowerCase().includes(q))
    );
  });
}

/** Hängt den Welt-Editor (#2116) in die Welt Mutschelbach ein, bevor sie lädt; schlägt das fehl, bleibt die Welt unbearbeitet. */
function anbinden(): Promise<void> {
  return import('./weltbauAnbindung').then((m) => m.anbinden()).catch(() => undefined);
}

const loadedUis = new Map<string, Promise<WorldUiComponent>>();

export function loadWorldUi(worldId: string): Promise<WorldUiComponent> {
  let promise = loadedUis.get(worldId);
  if (!promise) {
    const folder = worldFolders.get(worldId);
    const loader = folder ? uiFiles[`${folder}/src/ui/index.tsx`] : undefined;
    promise = loader ? (worldId === 'mutschelbach' ? anbinden().then(() => loader()) : loader()) : Promise.reject(new Error(`Unbekannte Welt: ${worldId}`));
    promise.catch(() => loadedUis.delete(worldId));
    loadedUis.set(worldId, promise);
  }
  return promise;
}
