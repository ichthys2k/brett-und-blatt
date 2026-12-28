import { DEFAULT_FIGURE, FIGURE_COLORS, FIGURE_SKIN, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { KenneyMerged, kenneyImBau, type KenneyOutline } from '@brett-und-blatt/kenney3d';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import {
  EventFeed,
  HudActionButton,
  HudRoot,
  ResultCard,
  RunTrack,
  useBestTime,
  KeyLegend,
  Minimap,
  MinimapWindow,
  PeopleBand,
  TouchCluster,
  WorldChip,
  WorldMenu,
  CollectionBook,
  markCollected,
  useCollected,
  useEventFeed,
  useHudKeys,
  useHudPad,
  useInputDevice,
  type HudPlacement,
  type PeopleBandProps,
  type WorldMenuItem,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { formatRunClock, legendEntries, starsForTime, type ActionDef } from '@brett-und-blatt/hud/light';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { WORLD_DRAGON_MAX_SPEED, WORLD_POSE_FLAG_DRAGON } from '@brett-und-blatt/online';
import {
  AvatarRig3D,
  MeshHostTransport,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_RIDE,
  WORLD_POSE_FLAG_SIT,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_TELEPORT,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  WorldVrButton,
  WorldVrReturn,
  suspendWorldVr,
  WorldVrWalkScene,
  clipForMotion,
  createWorldVrStore,
  exitWorldVr,
  XrBubbles,
  prefersReducedMotion,
  useVrLocomotionSettings,
  useWorldVrPresenting,
  useWorldVrSupported,
  useWorldVrWalk,
  type AvatarPoseRefState,
  type ReitSitz,
  type VrForearm,
  type WorldRoomBridge,
  type WorldVrStore,
  type WorldVrWalkApi,
} from '@brett-und-blatt/welt3d';
import { vrArmLook, vrLocomotionToggles, type WorldCameraTarget } from '@brett-und-blatt/welt3d/light';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ORBIT_DEFAULT, ORBIT_ELEVATION_START, ORBIT_EYE, ORBIT_EYE_CROUCHED, clampElevation, cycleOrbit, orbitCamera, zoomOrbit } from '@brett-und-blatt/welt3d/light';
import { isDucking, isInWater } from '@brett-und-blatt/physik3d/light';
import type { PushEvent } from '@brett-und-blatt/physik3d/push';
import { WorldPhysics, type CharacterMotionState, type CharacterMoveInput, type WorldPhysicsOptions } from '@brett-und-blatt/physik3d';
import { emoteById, emoteDuration, emoteReady, emoteText, RemoteEmotes } from '@brett-und-blatt/welt3d/sozial/emotes';
import { BUBBLE_MAX, PhraseBubbles, phraseReady, readCalmMode, writeCalmMode } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { bubbleDistance, getBubblePref, setBubblePref, subscribeBubblePref } from '@brett-und-blatt/welt3d/sozial/schutzblase';
import { POINT_DISTANCE, PointMarks } from '@brett-und-blatt/welt3d/sozial/zeigen';
import { MUTSCHELBACH_FLIGHT_PATHS, MUTSCHELBACH_SCENE_MAX_X, MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, phraseText } from '@brett-und-blatt/online';
import { Canvas, addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { BECKEN, BESTZEIT_KEY, BOXEN as PARCOURS_BOXEN, MUTSCHELN, PLATTFORMEN, RASTPLAETZE, RICHTZEIT_MS, SENSOREN as PARCOURS_SENSOREN, imGebiet, mutschelnLesen, mutschelnSchreiben, neuerLauf, parcoursColliders, type LaufEreignis } from '../parcours';
import { flaeche as bahnFlaeche } from '../schlitten/bahn';
import { amBahnstart, haltung } from '../schlitten/fahrt';
import { BERG as GONDEL_BERG, TAL as GONDEL_TAL } from '../schlitten/gondel';
import { Gondelbahn } from './Gondel';
import { Schlittenbahn } from './Schlitten';
import { schlittenOrt, useSchlitten, type SchlittenSzene } from './useSchlitten';
import { PLAETZE as BERG_PLAETZE } from '../gebirge';
import { Parcours, geistSpeichern, type ParcoursApi, type ParcoursStand } from './Parcours';
import { MUTSCHEL_HUD } from '../hud';
import { Golf } from './Golf';
import { GolfKarte, GolfLeiste } from './GolfHud';
import { Ruebenacker } from './Ruebenacker';
import { useRuebenacker } from './useRuebenacker';
import { ACKER_ANKUNFT, basisHoehe as ackerBasis, huegelColliders, huegelY, imAcker } from '../ruebenacker/huegel';
import { bahn as golfBahn } from '../golf/bahnen';
import { parkDeko, sichtBloecke } from '../golf/deko';
import { PARK_START, abschlagPlatz, bahnAn, imPark, imTor, parkColliders, parkLage } from '../golf/park';
import { abschlagen, bestwertLesen, bestwertMerken, ergebnisWort, naechsteBahn, neueRunde, parText, rundeFertig, summe, type Ausgang, type KartenZeile, type Runde } from '../golf/runde';
import { golfAnzeige, golfKartenTafel } from '../golf/vr';
import type { Schlag } from '../golf/schlag';
import { neueGolfApi, type GolfApi, type GolfKlang, type GolfStand } from '../golf/spiel';
import { BLOCK_H, SOCKEL, SOCKEL_H, TURM_ORT, TURM_START, amTurmplatz, anTafel, sockelVon, turmColliders } from '../turm/platz';
import { TURM_STANDARD, type TurmWahl } from '../turm/lauf';
import { ortschaftAn } from '../ortschaften';
import { GRUND_Y, imStausee } from '../stausee/form';
import { EINLAUF, SEE_GERETTET, SEE_RAUS, SEE_SOCKEL, SEE_START, STOCK_H, anSeeTafel } from '../stausee/platz';
import { SEE_STANDARD, type SeeWahl } from '../stausee/lauf';
import { FlussWasser } from './FlussWasser';
import { Stausee, neueSeeLage, type SeeLage } from './Stausee';
import { SeeGemeinsamSpiel, SeeSpiel, SeeWahlFenster, type SeeStand } from './StauseeFenster';
import { OBEN, Turm, mitteOben, neueTurmLage, type TurmLage } from './Turm';
import { TurmGemeinsamSpiel, TurmSpiel, TurmWahlFenster, TurmWarteraum, type TurmStand } from './TurmFenster';
import type { TurmOnline } from '../turm/gemeinsam';
import type { VrBruecke, VrRundenTafel } from '../vrTurm';
import { usePromptItems, type PromptItem } from '@brett-und-blatt/ui';
import './mutschelbach.css';
import { LANDZIELE, landzielAnkunft } from '../reiseziele';
import { KARTE_NAMEN, SCHNELLREISE, blattFuer, karteBauen, kartenBlaetter, schnellreiseZiel, linkAnkunft, type BlattId } from '../schnellreise';
import { KartenReise, ReiseListe } from './KartenReise';
import { LandMinikarte, Landkarte } from './Landkarte';
import type { KartenLage, Marke } from '../karte/ansicht';
import { kachelnZu } from '../karte/kacheln';
import { kartenEintraege } from '../karte/namen';
import { STIL_GEMALT } from '../karte/stil';
import { stempelBild } from '../stempelBilder';
import { karteTafel, stempelTafel, vrSichtNach, vrStartSicht, zieleTafel, type VrSicht } from '../vrKarte';
import { GREIF_STATIONEN, absteigen, flugLage, flugSchritt, flugTempo, flugStart, dachHoehe, greifHorste, greifStation, horstAn, naechsterHalt, type Flug, type Horst } from '../greifen';
import { Fahrtwind, Greife, REITHOEHE, type GreifLage } from './Greifen';
import { rausch as dracheImRausch, schritt as dracheSchritt, type Umgebung as DracheUmgebung } from '../drache/flug';
import { Drachen, type DracheLage } from './Drache';
import { DracheHud } from './DracheHud';
import { useDrache, type DracheSzene } from './useDrache';
import { Greifenkarte } from './Greifenkarte';
import { SICHT_FLUG, SICHT_FUSS, ladeErkundung, merkeErkundung } from '../karte/erkundet';
import { SITZ_HOEHE, freierSitz, sitzplaetze, type Sitzplatz } from '../sitzen';
import { emoteEvent, fremdeDarstellung, isValidMutschelEvent, phraseEvent, type MutschelEvent } from '../sozial';
import type { SchlittenNachricht } from '../schlitten/gemeinsam';
import { useSchlittenFreunde } from './useSchlittenFreunde';
import { useSchlittenKlang, type SchlittenKlang, type SchlittenSchleife } from './useSchlittenKlang';
import { Atmosphaere } from '@brett-und-blatt/welt3d/atmosphaere';
import { Wesen } from '@brett-und-blatt/welt3d/wesen';
import { Auftraege } from '@brett-und-blatt/welt3d/auftraege';
import { STIMMUNG_TAG, WIRKUNGEN, type Wirkung } from '@brett-und-blatt/weltbau';
import { echazAuen } from '../auen';
import { DAMM_STUFEN, auenOrtAn, auenOrte, dammTeile, rutscht, type AuenOrtId } from '../auenOrte';
import { Rutschbahn } from './Rutschbahn';
import { landschaftAn, landschaftenFuer, STADT_WETTER } from '../landschaften';
import { baueBiome } from '../biome';
import { mitFelsen } from '../felsen';
import { BIOME, GLEIT_ZONE } from '../biome/index';
import { FernKacheln, fernOrte } from '../fernKacheln';
import { LAGEN, toWelt } from '../lage';
import { REGEN_WELT, bambusWegWelt, haengeTeileWelt, haengeWelt, urwaldDeckWelt, urwaldTeileWelt, urwaldWegWelt, wuestenWegWelt } from '../lande';
import { SCHAUER_WIRKUNG, schauerAktiv } from '../regenwald';
import { begrenze, WELT_GRENZE } from '../ferne';
import { Flugsand } from './Flugsand';
import { FernLand } from './FernLand';
import { Nebelschwaden } from './Nebelschwaden';
import { Bodennebel } from './Bodennebel';
import { meldeAuftrag } from '../welt';
import { wesenUmgebung } from '../wesenUmgebung';
import { tierRaum } from '../tiere';
import { BOOT_AUGE, BOOT_SITZ_Y, amBoot, bootsLage, bootsRunde, bootsSchritt, imBoot, type BootsRunde, type Fahrt } from '../boot';
import { imRathausSaal, RATHAUS_DECKE, rathausDeckeCollider } from '../rathaus';
import { RathausInnen } from './RathausInnen';
import { GASTHOF_NAME, GASTHOF_TEXT, gasthof as baueGasthof, gasthofAn, type Gasthof, type GastForm } from '../gasthof';
import { STEMPEL_ABSCHNITT, STEMPEL_LAENDER, STEMPEL_WELT, alleStempel, stempelAn, stempelBuch, stempelStellen, stempelZahl, type Stempelstelle } from '../stempel';
import { Boote, Gaeste, Konfetti, Stempelstellen, type BootLage } from './Rundgang';
import { Tiere } from './Tiere';
import type { KlangRuf } from '@brett-und-blatt/weltbau';
import { MitspielerNamen, useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { HilfeFenster, SozialMenue, SprechblasenBehaelter, SprechblasenSchicht, ZeigeMarken, type SozialAnsicht } from './Sozial';
import { FIGUR_REICHWEITE, figurUnter, type FigurAufSchirm } from './figurWahl';
import { AuskunftFigur, Lotse } from './Lotse';
import { panelLage } from './panelLage';
import { TISCH_SPIELE } from '@brett-und-blatt/world-dorf/tische';
import { FELDFLUR, PARZELLEN, feldCodes, feldNah, feldSatz, freieParzellen, imFeld, nachbarNah, parzellenVerteilung, type FeldNah, type FeldflurBindung, type Nachbarfeld, type Parzelle } from '../feldflur';
import { Feldflur } from './Feldflur';
import { ORTE, ankunftVon, naechsterOrt, ortMitId, tischSpiel, type Ort } from '../orte';
import { TISCH_HOEHE } from '../tischSitze';
import { TischGaeste, type TischRunde } from './TischGaeste';
import { ZielMarke } from './ZielMarke';
import { AUSKUNFT_NAH, GRUPPEN, auskunftSeite, auskunftZiele, type Gruppe } from '../auskunft';
import { wegZiele, pfostenBei, type WegZiel } from '../wegweiser';
import { stadtteilAt } from '../stadtteile';
import { OrteZeichnung } from './Orte';
import { Silhouetten } from './Silhouetten';
import { FERNSICHT } from './fernDunst';
import { WASSER_Y } from '../relief';
import { istFerne, kameraHoehe, standHoehe, tiefeKamera, wasserSensoren } from '../bruecke';
import { blockColliders, dauerColliders, weltAbschnitte } from '../physik';
import { aufbautenColliders, dachColliders, dingColliders, pfosten } from '../festigkeit';
import { Kollision } from '../kollision';
import type { Blocker } from '../spec';
import { nebenAnkunft, nebenOrtName, nebenweltAn, nebenwelten } from '../nebenwelt/index';
import { TOR_PLAETZE, TOR_REICHWEITE, baueNebenTore, torFront } from '../nebenwelt/tore';
import type { Nebenwelt, NebenweltId } from '../nebenwelt/typen';
import { NebenweltZeichnung, TorOeffnung } from './Nebenwelt';
import { schrittKlangAt, type SchrittKlangName } from '../untergrund';
import { SPAWN, WELT_ID } from '../spec';
import { MUEHLE_ANKUNFT, MUEHLE_NAMEN, muehle as baueMuehle, muehleStationAn, type Muehle, type MuehleStation } from '../muehle';
import { MuehleZeichnung } from './Muehle';
import { MARKT_ANKUNFT, MARKT_NAMEN, MARKT_START, markt as baueMarktOrt, marktStationAn, type Markt, type MarktStation } from '../markt';
import { MarktZeichnung } from './Markt';
import { GLOCKE_ANKUNFT, GLOCKE_NAMEN, GLOCKE_START, glockeStationAn, glockenOrt, type GlockeStation, type GlockenOrt } from '../glocke';
import { GlockeZeichnung } from './Glocke';
import { FROSCH_ANKUNFT, FROSCH_NAMEN, FROSCH_START, froschOrt, froschStationAn, type FroschOrt, type FroschStation } from '../froschort';
import { FroschZeichnung } from './Froschort';
import { AuftragZeichnung, auftragAktiv } from './Auftraege';
import { GEBER, LEERE_LAGE, auftragsBau, auftragsStationAn, auftragsTafel, auftragsTeile, auftragsTun, externerTeil, lageHinweis, type ExternEreignis, type AuftragsAktion, type AuftragsBau, type Lage } from '../auftraege';
import { AUFTRAEGE, FEST_AUFTRAEGE, auftragMitId } from '../auftragsDaten';
import { FestSchmuck, type FestBild } from './FestSchmuck';
import type { Stelle } from '../geschichtsort';
import { Gelaende } from './Gelaende';
import { Trauf } from './Trauf';
import { Grasnarbe } from './Grasnarbe';
import { belegteFlaechen } from '../grasnarbe';
import { abonniereWelt, freierPlatz, holeSpielWelt, weltStand, type Welt } from '../welt';
import { meta } from '../meta';
import { HANDY_FERN, HANDY_SICHT, ORTS_SICHT_HANDY, ORTS_ZELLE, REGEN_GELAENDE, handyTeile, istOrtsTeil } from '../sicht';
import { SPARSAM_FERN, SPARSAM_KLEIN, SPARSAM_SICHT, weiterSehen } from '../grafik';
import { GrafikRegler, FARBKURVE, useGrafik, useGrafikDpr, useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { SICHT, SICHT_FERN, greifTafel, ortTafel, reiseTafel, sagenTafel, vrTeile, type VrSagenAnsicht } from '../vr';
import { FLUG_VR_TEMPO, REIT_AUGE, flugDrehen, flugVignette } from '../greifVr';
import { announce } from '@brett-und-blatt/ui/announcer';

/** VR-HUD (H3 #1806): nur in einer laufenden XR-Sitzung nachgeladen. */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));
const KAMERA_FOV = 55;
const KEINE_WESEN: readonly never[] = [];
const KEIN_ZIEL: RefObject<WorldCameraTarget | null> = { current: null };
const FLACH = () => 0;
/** Kontur im Aussehen „Sticker“: alles außer Straßen- und Bodenkacheln. */
const KONTUR: KenneyOutline = { color: '#2b2233', width: 2.2, maxDistance: 70, matches: (p) => p.kit !== 'city-kit-roads' && p.kit !== 'hexagon-kit' && p.kit !== 'felsen' && !/road|floor|ground|planks|grass|flower/.test(p.model) };

/** Höhe des Bodens: in den Nebenwelten (#2258) eben, sonst das Relief. */
const hoeheBei = (welt: Welt, x: number, z: number): number => (nebenweltAn(x, z) ? 0 : welt.relief.y(x, z));

/** Freie Höhe unter den Tropfsteinen: Höher steigt die Kamera in der Höhle nicht. */
const KAMERA_UNTER_DECKE = 2.4;

/** Ein Tor in Reichweite: wohin „Benutzen“ führt. */
interface TorNah {
  welt: NebenweltId;
  drinnen: boolean;
  /** Ziel: x, z und Kamerawinkel. */
  ziel: readonly [number, number, number];
  /** Statt eines Tors: ein Ding, das in ein eigenes Spiel führt (#2259). */
  spiel?: Nebenwelt['spiel'];
}

/*
 * Bühne von „Mutschelbach in Kenney-Optik“ (#2101, P5): eigenes, schlankes Welt-Modul ohne Voxel. Die Welt kommt als Daten aus
 * `buildWelt` und wird von zwei `KenneyMerged`-Schichten gezeichnet (Kacheln weit in großen Zellen, alles andere nah in kleinen).
 * Gehen, Rennen und Kollision rechnet `Kollision` lokal (Client-Autorität wie in den anderen Welten); Mitspieler laufen über
 * `MeshHostTransport` (WebRTC mit WebSocket-Rückfall) und werden als Kenney-Figuren gezeichnet. HUD (Lobby-HUD #2161): Weltmenü mit
 * Schnellreise, Leuteband, Minikarte, Touch-Steuerung und Controller über `WorldInputManager`; Schnellsätze, Gesten und Schutzblase wie im
 * Dorf (`../sozial.ts`). Kein Speichern.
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

/** Eine Geschichte an Stellen in der Stadt (#2452), von der Web-App: Die Welt kennt kein Quest-Paket. */
export interface OrtGeschichte<S extends string = string> {
  /** Die nächsten Ziele (Zeichen in der Welt und Punkte auf der Karte). */
  ziele: readonly S[];
  /** Kurzer Satz zum nächsten Ziel für die Ortsanzeige. */
  hinweis?: string;
  /** Was an einer Stelle zu lesen und zu tun ist; ohne `knopf` nur der Text. */
  auskunft(station: S): { text: string; knopf?: string };
  onStation(station: S): void;
}

export interface MuehleGeschichte extends OrtGeschichte<MuehleStation> {
  figuren: { biber: FigureSpec; gans: FigureSpec };
  /** Nach dem Finale: Rad dreht sich, Schieber offen. */
  offen: boolean;
  /** Bäckerin Gans steht an der Mühle. */
  gans: boolean;
}

export type MarktGeschichte = OrtGeschichte<MarktStation>;

export interface GlockeGeschichte extends OrtGeschichte<GlockeStation> {
  /** Die Geschichte führt zu Bibers Werkschuppen. */
  schuppen: boolean;
  /** Nach dem Finale: Die Glocke steht ohne Tuch da. */
  gefunden: boolean;
}

export type FroschGeschichte = OrtGeschichte<FroschStation>;

/** Ein Auftrag in der Stadt, von der Web-App: Geschichte und Stand. Die Dinge und Mechaniken kennt die Welt selbst. */
export interface AuftragAnbindung {
  /** Kennung aus `AUFTRAEGE`. */
  id: string;
  /** Erledigte Teile, solange die Tat der offene Schritt ist; sonst `null`. */
  tat: readonly string[] | null;
  /** Was die Person sagt; ohne `knopf` nur der Text. */
  geber: { text: string; knopf?: string };
  /** Zeichen über der Person (ausgeblendetes Quest-Buch: nie). */
  zeichen: boolean;
  hinweis?: string;
  onGeber(): void;
  onTeil(teil: string): void;
  /** Rundum ist alles verbaut: Der Auftrag braucht einen Weg ohne die Welt. */
  onOhneOrt(): void;
  /** Nur beim Fest: was auf der Festwiese zu sehen ist. */
  fest?: FestBild;
}

/** Ein Ort mit Geschichte, so wie die Bühne ihn braucht: Stellen, Tafel, Karte und Schnellreise. */
interface GeschichtsOrt {
  id: string;
  /** Eigene Tafel statt der Auskunft der Geschichte (Aufträge: mehrere Knöpfe). */
  tafel?: (station: string) => PanelModell | null;
  label: string;
  hint: string;
  ankunft: readonly [number, number, number];
  stationen: Readonly<Record<string, Stelle>>;
  namen: Readonly<Record<string, string>>;
  story: OrtGeschichte;
  stationAn(x: number, z: number): string | null;
}

/** Die Stelle in Reichweite, an der gerade etwas zu tun sein kann. */
interface OrtStelle {
  ort: GeschichtsOrt['id'];
  station: string;
}

export interface MutschelbachWorldViewProps {
  playerFigure: FigureSpec;
  muehle?: MuehleGeschichte;
  /** Der Markttag (#2452). */
  markt?: MarktGeschichte;
  /** Die verschwundene Glocke (#2452). */
  glocke?: GlockeGeschichte;
  /** Die Frösche der Echaz-Auen (#2452). */
  auen?: FroschGeschichte;
  /** Aufträge in der Stadt (#2452). */
  auftraege?: readonly AuftragAnbindung[];
  /** Ort für die Ambiente-Musik (`stadt`, Kennung der Landschaft) oder `null`. */
  onPlaceMusic?: (ort: string | null) => void;
  roomState?: RoomStateLike | null;
  connection?: ConnectionLike | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  /** Für den Ladebildschirm: `bauen`, sobald die Bühne steht; `fertig`, sobald die Stadt gezeichnet ist. */
  onLadeschritt?: (schritt: 'bauen' | 'fertig') => void;
  /** Meldet, ob gerade ein Spiel in der Stadt läuft (Schlitten, Golf, Glockenlauf, Turm, Stausee, Rübenhügel). */
  onMinispiel?: (laeuft: boolean) => void;
  onBack: () => void;
  /** Schrittklänge je Untergrund (`schritt-…`), Klänge der Wirkungen und das Platschen ins Wasser; ohne Rückruf bleibt es still. */
  onSound?: (name: SchrittKlangName | KlangRuf['name'] | GolfKlang | 'wasser-platschen' | 'mauer-stein' | 'quiz-falsch' | 'wasser' | 'punkte-sammeln' | 'kenney-menue-auf' | 'kenney-landen' | 'kenney-jingle-ziel' | 'kenney-jingle-bestzeit' | SchlittenKlang, opts?: { volume?: number }) => void;
  /** Dauerklänge (Kufen, Fahrtwind, Gondel): Lautstärke 0 beendet. */
  onSoundLoop?: (name: SchlittenSchleife, volume: number) => void;
  /** Klänge vorab laden, damit der erste nicht zu spät kommt. */
  onSoundPreload?: (names: (SchlittenKlang | SchlittenSchleife)[]) => void;
  /** Tisch ohne Raumanbindung: öffnet das Spiel lokal (Web-App merkt sich den Rückweg). */
  /** Turmbau zu mehreren (nur mit Spieleserver); ohne gibt es am Turmplatz nur die Runde gegen Bots. */
  turmOnline?: TurmOnline | undefined;
  onOpenGame?: (gameId: string, mode?: 'local' | 'online') => void;
  /** Portale: Kennung und Anzeige (Name, Symbol, Text); fehlt ein Portal, ist es „noch verschlossen“. `onUsePortal` geht hindurch. */
  portals?: readonly { id: string; name: string; symbol: string; text: string }[];
  onUsePortal?: (portalId: string) => void;
  /** Zustand eines Tischs zu einem Spiel (Platz nehmen, Tisch eröffnen, Zuschauen) und die Aktion dazu. */
  tableStatus?: (gameId: string, ortId?: string) => { text: string; action: 'join' | 'new' | 'watch' } | null;
  onSitAtTable?: (gameId: string, ortId?: string) => void;
  /** Zuschauen am Tisch (#2161): welche Runde an welchem Tisch liegt und wie der nächste Tisch aussieht. */
  tables?: {
    /** Spiel der Runde an diesem Tisch (sie behält ihr Spiel, auch wenn der Tisch täglich wechselt). */
    game: (ortId: string) => string | null;
    /** Besetzte Plätze je Tisch mit Runde. */
    counts: Readonly<Record<string, number>>;
    watched: TischRunde | null;
    /** Der nächste Tisch in Sichtweite (null: keiner); nur ihn verbindet die Web-App. */
    onNear: (ortId: string | null) => void;
    /** Offene Runde desselben Spiels in einer anderen Stadt, wenn dieser Tisch frei ist. */
    elsewhere?: (gameId: string, ortId: string) => { label: string; run: () => void } | null;
  };
  /** Auskunft und Knöpfe zu Rathaus, Turniertafel, Schwarzem Brett, Spiegel und Laden. */
  placeInfo?: (placeId: string) => { text?: string; actions: readonly { id: string; label: string }[] } | null;
  onPlaceAction?: (placeId: string, actionId: string) => void;
  /** Die eigenen Beete in der Feldflur vor dem Südtor (der Stand des Hofs); ohne sie gibt es dort nur die Pflöcke. */
  feld?: FeldflurBindung;
  /** Zutat der Web-App, die in Weltmaßen in der Stadt steht, und wo die Figur dafür beginnt (Echazwerk, #2577). */
  werk?: { start: { x: number; z: number; yaw: number }; inhalt: ReactNode; /** Feste Körper der Zutat; ändern sie sich, lädt die Physik neu. */ blocker?: readonly Blocker[] };
  /** Ort-Kennung (`tisch-brett-1`, `portal-minigolf`, `ort-rathaus`), an der die eigene Figur beim Start steht. */
  arrival?: string | null;
  /** Am Stausee zurück zu Turmbau in 2D (Spielseite). */
  onStauseeFlach?: (() => void) | undefined;
  /** Ein Fenster der Web-App liegt über der Welt: die Steuerung ruht. */
  overlayOpen?: boolean;
  /** Leuteband (Party, Raum, Stumm/Ausblenden/Melden) aus der Web-App. */
  people?: PeopleBandProps;
  /** Weitere Einträge des Weltmenüs aus der Web-App (Abschnitt „Diese Welt“). */
  menuExtra?: WorldMenuItem[];
  /** Öffnet den Stadt-Editor an der Stelle (Stadt-Koordinaten); nur auf dem Desktop gesetzt. */
  onEditCity?: (x: number, z: number) => void;
  /** Fenster der Web-App über der Stadt (Klassenchat in privaten Räumen). */
  chatSlot?: ReactNode;
  /** Eine fremde Figur wurde angetippt bzw. angeklickt (die Web-App setzt das nur in privaten Räumen). */
  onPickFigure?: (memberId: string) => void;
  onJoinRoom?: () => void;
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

/**
 * Sicherheitsgrenze für volle Instanzen (64 Plätze): eine Klötzchen-Figur ist dank Haut-Netz nur noch etwa 4 (mit Begleiter
 * etwa 8) Zeichenaufrufe; gezeichnet werden trotzdem höchstens die nächsten `FREMDE_FIGUREN_MAX` im Umkreis `FREMDE_REICHWEITE`,
 * Begleiter nur bei den nächsten `FREMDE_BEGLEITER_MAX`. Die Auswahl wird zweimal je Sekunde neu getroffen.
 */
/** Bis hierher (Meter) wird der nächste Tisch verbunden und in 3D gezeigt; erst weiter weg wieder getrennt. */
const TISCH_NAH = 8;
const TISCH_NAH_WEG = 10;
const HAENGE_TEILE = haengeTeileWelt();
const URWALD_TEILE = urwaldTeileWelt();
const FELS_HAENGE = mitFelsen(HAENGE_TEILE);
const FELS_URWALD = mitFelsen(URWALD_TEILE);
const [SCHAUER_X, SCHAUER_Z] = toWelt(LAGEN.regen, SCHAUER_WIRKUNG.p[0], SCHAUER_WIRKUNG.p[2]);
const SCHAUER = { ...SCHAUER_WIRKUNG, p: [SCHAUER_X, SCHAUER_WIRKUNG.p[1], SCHAUER_Z] as [number, number, number] };
/** Bis hierher sieht man an anderen Tischen Sitzende und eine flache Spielfläche (höchstens `TISCH_FERN_MAX` Tische). */
const TISCH_FERN = 25;
const TISCH_FERN_MAX = 3;
const TISCHE: readonly Ort[] = ORTE.filter((o) => o.art === 'tisch');
const FREMDE_FIGUREN_MAX = 40;
const FREMDE_BEGLEITER_MAX = 24;
const FREMDE_REICHWEITE = 120;
/**
 * So lange tragen Posen nach einem Sprung (und nach dem Betreten) das Sprung-Merkmal (#2251): länger als der Mindestabstand
 * zweier Sprünge (2 s) und als der Takt, in dem Ferne Posen bekommen (2 s).
 */
const SPRUNG_MELDEN_MS = 2500;
const NIEMAND_REF: RefObject<ReadonlySet<string>> = { current: new Set<string>() };

interface SceneProps {
  onLadeschritt?: MutschelbachWorldViewProps['onLadeschritt'];
  werkInhalt?: ReactNode;
  werkBlocker?: readonly Blocker[] | undefined;
  /** Selbst gewähltes Ziel und was beim Ankommen geschieht. */
  marke: Marke | null;
  onDa: (name: string) => void;
  /** Der Begleiter läuft voraus zum Ziel; der eigene bleibt so lange weg. */
  fuehrt: boolean;
  /** Antippen fremder Figuren: die Szene legt hier die Wahl ab (sie kennt Kamera und Lagen). */
  waehlRef: { current: FigurWahl | null };
  /** Zeile fürs Ereignisband (Aufträge). */
  onMeldung: (text: string) => void;
  welt: Welt;
  spec: FigureSpec;
  transportRef: RefObject<MeshHostTransport<unknown, unknown> | null>;
  remotes: readonly Remote[];
  poseRefs: RefObject<Map<string, RefObject<AvatarPoseRefState>>>;
  onNear: (ort: Ort | null) => void;
  /** Freier Bankplatz in Reichweite (nur ohne Ort in der Nähe und im Stehen). */
  onBank: (platz: Sitzplatz | null) => void;
  /** Der Platz, auf dem die Figur sitzt. */
  sitzRef: RefObject<Sitzplatz | null>;
  onAufstehen: () => void;
  onDistrict: (name: string) => void;
  onMusikOrt: (ort: string | null) => void;
  /** Die Figur schwimmt oder taucht (mit kurzem Nachlauf nach dem Herausspringen). */
  onWasser: (imWasser: boolean) => void;
  /** Die Kamera ist unter dem Wasserspiegel (blauer Schleier). */
  onUnterWasser: (unter: boolean) => void;
  overlayRef: RefObject<boolean>;
  start: { x: number; z: number; yaw: number };
  useKey: RefObject<(() => void) | null>;
  /** Gewünschter Kameraabstand (0 = Ich-Ansicht), von Rad, Fingern und Modus-Taste gesetzt. */
  zoomRef: RefObject<number>;
  onSound?: MutschelbachWorldViewProps['onSound'];
  manager: WorldInputManager;
  sozial: SozialLaufzeit;
  warpRef: RefObject<((x: number, z: number, yaw?: number, hoehe?: number) => void) | null>;
  onMap: (eigen: readonly [number, number], andere: readonly (readonly [number, number])[], party: readonly (readonly [number, number])[], yaw: number) => void;
  /** VR-Sitzung (#2161): läuft sie, mit den Bausteinen zum Laufen aller Welten. */
  vr: VrSzene;
  tables?: MutschelbachWorldViewProps['tables'];
  /** Blick auf den Tisch: die Kamera kreist über diesem Tisch statt hinter der Figur. */
  blickRef: RefObject<string | null>;
  onBlickEnde: () => void;
  /** Ort in den Echaz-Auen in Reichweite (#2254). */
  onAuenOrt: (id: AuenOrtId | null) => void;
  dammStufe: number;
  /** Glockenlauf: Parcours im Kirchviertel. */
  parcours: ParcoursSzene;
  /** Minigolf-Park vor dem Nordtor. */
  golf: GolfSzene;
  /** Rübenhügel östlich davon. */
  acker: ReturnType<typeof useRuebenacker>;
  /** Turmplatz vor dem Gartentor. */
  turm: TurmSzene;
  /** Stausee auf der Alb. */
  see: SeeSzene;
  /** Probefahrt auf der Schlittenbahn. */
  schlitten: SchlittenSzene;
  /** Der eigene Drache. */
  drache: DracheSzene;
  /** Ein Tor zu einer Nebenwelt (oder zurück) ist in Reichweite. */
  onTor: (tor: TorNah | null) => void;
  /** Greifenreisen (#2409): die Horste, der laufende Flug und was die Szene davon meldet. */
  greif: GreifSzene;
  /** Gasthof, Boot und Stempelrundgang (#2426). */
  mitmachen: MitmachSzene;
  /** Die Mühle an der Echaz (#2452), ihre Geschichte und die Stelle in Reichweite. */
  muehle: { bau: Muehle | null; story: MuehleGeschichte | undefined };
  /** Der Markttag (#2452). */
  markt: { bau: Markt | null; story: MarktGeschichte | undefined };
  glocke: { bau: GlockenOrt | null; story: GlockeGeschichte | undefined };
  frosch: { bau: FroschOrt | null; story: FroschGeschichte | undefined };
  auftraege: { bau: AuftragsBau; anbindung: AuftragAnbindung; lage: Lage }[];
  /** Alle Geschichtsorte dieser Welt und die Stelle in Reichweite. */
  geschichten: { orte: readonly GeschichtsOrt[]; onStelle: (stelle: OrtStelle | null) => void };
  feld: { parzellen: readonly Parzelle[]; eigene: Parzelle | null; beete: FeldflurBindung['beete']; nachbarn: readonly Nachbarfeld[]; onNah: (nah: FeldNah) => void; onNachbar: (id: string | null) => void };
  /** Die Figur hat die Szene gewechselt (`null`: Stadt). */
  onNeben: (id: NebenweltId | null) => void;
}

interface GolfSzene {
  /** Am Ball: Der Begleiter wartet, sonst säße er vor dem Ball. */
  spielt: boolean;
  apiRef: RefObject<GolfApi>;
  /** Abschlag in Reichweite (oder der eigene liegende Ball). */
  onNah: (nr: number | null) => void;
  /** Eine Reise hat das Spiel am Ball beendet. */
  onAbbruch: () => void;
  onStand: (s: GolfStand) => void;
  onSchlag: (s: Schlag) => void;
  onAusgang: (nr: number, ausgang: Ausgang, runde: Runde) => void;
}

interface SeeSzene {
  lageRef: RefObject<SeeLage>;
  aktiv: boolean;
  onNah: (nah: boolean) => void;
  onAbbruch: () => void;
}

interface TurmSzene {
  lageRef: RefObject<TurmLage>;
  /** Läuft eine Runde? Solange ruht die Physik. */
  aktiv: boolean;
  /** Die eigene Figur steht an der Tafel. */
  onNah: (da: boolean) => void;
  /** Eine Reise hat die Runde beendet. */
  onAbbruch: () => void;
}

interface GreifSzene {
  horste: readonly Horst[];
  flugRef: RefObject<Flug | null>;
  /** Läuft ein Flug? Solange ruht die Physik. */
  fliegt: boolean;
  /** Ein Horst ist in Reichweite. */
  onHorst: (horst: Horst | null) => void;
  /** Der Flug ist vorbei: gelandet oder durch eine Reise abgebrochen. */
  onEnde: (ziel: string | null) => void;
}

interface MitmachSzene {
  gasthof: Gasthof | null;
  stellen: readonly Stempelstelle[];
  gesammelt: ReadonlySet<string>;
  runde: BootsRunde | null;
  fahrtRef: RefObject<Fahrt | null>;
  /** Läuft eine Bootsfahrt? Solange ruht die Physik. */
  faehrt: boolean;
  /** Läuft das Fest am Gasthof? */
  fest: boolean;
  onStempel: (stelle: Stempelstelle | null) => void;
  onGast: (was: 'tafel' | GastForm | null) => void;
  onAmBoot: (da: boolean) => void;
  /** Die Fahrt ist vorbei: angelegt (`true`) oder durch eine Reise abgebrochen. */
  onFahrtEnde: (angelegt: boolean) => void;
}

/** Auftrags-Ziele zählen im Flug nicht: Die Figur ist dafür „weit weg“. */
const WEIT_WEG: readonly [number, number, number] = [0, -10_000, 0];

/** Was die große VR-Tafel zeigt. */
type VrTafelAnsicht = VrSagenAnsicht | 'ort' | 'greif' | 'reise' | 'reise-land' | 'karte' | 'buch' | 'ziele';

interface VrSzene {
  presenting: boolean;
  walk: WorldVrWalkApi;
  turn: 'snap' | 'smooth';
  vignette: boolean;
  comfort: RefObject<number | null>;
  /** Ein VR-Fenster ging auf oder zu: der Abzug zählt erst wieder, wenn er losgelassen war. */
  triggerSperre: RefObject<boolean>;
  /** Geflogener Weg und Drehung: daran hängen die VR-Tafeln im Greifenflug. */
  traeger: RefObject<[number, number, number, number]>;
}

/** Zustand der sozialen Funktionen, den die Szene je Bild liest (Refs, kein React-Zustand). */
/** Welche fremde Figur liegt an diesem Punkt (Bildschirmkoordinaten)? */
type FigurWahl = (clientX: number, clientY: number) => string | null;

interface SozialLaufzeit {
  blase: RefObject<boolean>;
  ruhe: RefObject<boolean>;
  remoteEmotes: RemoteEmotes;
  ownEmote: RefObject<{ action: string; until: number } | null>;
  fade: (id: string) => RefObject<number>;
  bubbles: PhraseBubbles;
  marks: PointMarks;
  bubbleOverlay: RefObject<HTMLDivElement | null>;
  /** Kennungen (im Raum) der anderen aus der eigenen Party (Stadtplan). */
  partyRef: RefObject<ReadonlySet<string>>;
  /** Eigene Lage als `{ pos }`, für die Reichweite der Namensschilder. */
  ownPoseRef: RefObject<{ pos: readonly number[] }>;
  namesRef: RefObject<ReadonlyMap<string, string>>;
  namenHoehe: RefObject<number>;
  ownId: string | null;
  poseOf: (id: string) => readonly [number, number, number] | null;
  /** Eigene Lage und Blickrichtung der Figur, von der Szene je Bild gesetzt. */
  ownPos: { current: readonly [number, number, number] };
  ownYaw: { current: number };
}

/** Tiefer fällt niemand: darunter geht es zurück zum Startplatz. */
const ABSTURZ_Y = -20;
/** Fest verbaute Teile des Parcours, gegen die auch die Kamera stößt. */
/** Einlaufturm des Stausees: Auch die Kamera bleibt außerhalb des Betons. */
const imSeeBau = (x: number, z: number, y: number): boolean => y < EINLAUF.oben + 0.2 && Math.hypot(x - EINLAUF.x, z - EINLAUF.z) < EINLAUF.r + 0.3;
const imBaustein = (x: number, z: number, y: number): boolean => PARCOURS_BOXEN.some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && y > b.y0 && y < b.y1 + 0.2);

interface ParcoursSzene {
  apiRef: RefObject<ParcoursApi | null>;
  gefunden: ReadonlySet<string>;
  onMutschel(id: string): void;
  onStand(stand: ParcoursStand): void;
  onEreignis(e: LaufEreignis, spur: readonly (readonly [number, number, number])[]): void;
}


/** Im Hochformat steht die Flugkamera weiter weg, damit die Flügel ins Bild passen. */
const flugWeite = (c: unknown): number => (c instanceof PerspectiveCamera && c.aspect < 1 ? Math.min(1.5, 1 / Math.sqrt(c.aspect)) : 1);

const KEINE_HINWEISE: readonly PromptItem[] = [];

/** Strecke zwischen zwei Schritten in Metern (Gehen); Rennen ist durch die größere Geschwindigkeit schneller im Takt. */
const SCHRITT_STRECKE = 1.7;
/** So viel Platz braucht unten die Leiste der Controller-Hinweise, damit sie keine Knöpfe der Tafel verdeckt. */
const HINWEISLEISTE = 68;

const FARBEN_GL = { antialias: true, ...FARBKURVE };

function Szene({ werkInhalt, werkBlocker, welt, spec, transportRef, remotes, poseRefs, onNear, onDistrict, onMusikOrt, onWasser, onUnterWasser, overlayRef, start, useKey, zoomRef, onSound, manager, sozial, warpRef, onMap, vr, onBank, sitzRef, onAufstehen, tables, blickRef, onBlickEnde, onMeldung, onAuenOrt, dammStufe, parcours, onTor, greif, mitmachen, onNeben, waehlRef, golf, acker, turm, see, schlitten, drache, feld, marke, onDa, fuehrt, muehle: { bau: muehlenBau, story }, markt: { bau: marktBau, story: marktStory }, glocke: { bau: glockenBau, story: glockeStory }, frosch: { bau: froschBau, story: froschStory }, auftraege, geschichten: { orte, onStelle }, onLadeschritt }: SceneProps) {
  useEffect(() => onLadeschritt?.('bauen'), [onLadeschritt]);
  const stelleRef = useRef('');
  const turmNah = useRef(false);
  const seeNah = useRef(false);
  const golfLage = useMemo(() => parkLage(welt.relief.y), [welt]);
  const golfDeko = useMemo(() => parkDeko(welt.relief.y), [welt]);
  const golfVerstellt = useMemo(() => sichtBloecke(golfDeko), [golfDeko]);
  const golfNah = useRef<number | null>(null);
  const ackerGrund = useMemo(() => ackerBasis(welt.relief.y), [welt]);
  /** Diesen Sprung hat das Spiel am Ball selbst ausgelöst: Es geht danach weiter. */
  const golfSprung = useRef(false);
  /** Wer gerade beim Abschlag als Golfer gezeichnet wird (leer = die eigene Figur). */
  const [amAbschlag, setAmAbschlag] = useState<ReadonlySet<string>>(() => new Set());
  const onAmAbschlag = useCallback((id: string, steht: boolean) => {
    setAmAbschlag((alt) => {
      if (alt.has(id) === steht) return alt;
      const neu = new Set(alt);
      if (steht) neu.add(id);
      else neu.delete(id);
      return neu;
    });
  }, []);
  const mitspieler = useRef(remotes);
  mitspieler.current = remotes;
  const specOf = useCallback((id: string) => mitspieler.current.find((r) => r.id === id)?.spec ?? null, []);
  const boote = useRef(new Map<string, BootLage>());
  const mitKennung = useRef('');
  const feldKennung = useRef('');
  const nachbarKennung = useRef<string | null>(null);
  // Fliegende Greife: der eigene („ich“) und die der anderen.
  const flieger = useRef(new Map<string, GreifLage>());
  // Eigene Drachen: der eigene („ich“) und die der anderen.
  const drachen = useRef(new Map<string, DracheLage>());
  const dracheUmgebung = useMemo<DracheUmgebung>(
    () => ({
      unter: (x, z) => Math.max(welt.relief.y(x, z), dachHoehe(welt, x, z, 2), WASSER_Y),
      boden: (x, z) => Math.max(standHoehe(welt.relief, x, z), WASSER_Y),
      frei: (x, z) => {
        const y = standHoehe(welt.relief, x, z);
        return y > WASSER_Y + 0.1 && !welt.kollision.blockedAt(x, z, 1.2, y) && dachHoehe(welt, x, z, 1.2) < y + 1.5;
      },
      hang: (x, z) => {
        const y = (px: number, pz: number) => welt.relief.y(px, pz);
        // Auf Brücken und Stegen zählt das Deck, nicht das Ufer darunter.
        if (standHoehe(welt.relief, x, z) > y(x, z) + 0.05) return 0;
        return Math.hypot(y(x + 1.5, z) - y(x - 1.5, z), y(x, z + 1.5) - y(x, z - 1.5)) / 3;
      },
      grenze: WELT_GRENZE,
    }),
    [welt],
  );
  const sitze = useRef(new Map<string, ReitSitz>());
  // 0 zu Fuß … 1 im Flug: Kamera und Blickfeld gleiten weich hinüber.
  const flugSicht = useRef(0);
  const weitwinkel = useRef(0);
  const horstKennung = useRef('');
  // Flug in der Brille: die Richtung, der der Blick schon gefolgt ist (null: kein Flug in der Sitzung).
  const flugKurs = useRef<number | null>(null);
  // Die letzten zwei Sitzplätze [x, y, z, Flugdrehung] und der Versatz, der nach dem Zeichnen dieses Bildes gesetzt wird.
  const flugSitz = useRef<(readonly [number, number, number, number])[]>([]);
  const flugDreh = useRef(0);
  const spaeter = useRef<Parameters<WorldVrWalkApi['end']>[0] | null>(null);
  useEffect(
    () =>
      addAfterEffect(() => {
        if (spaeter.current) vr.walk.end(spaeter.current);
        spaeter.current = null;
      }),
    [vr.walk],
  );
  const blickZeit = useRef(0);
  const auftragFokus = useCallback(() => (greif.flugRef.current ? WEIT_WEG : state.current.pos), [greif.flugRef]);
  // Nebenwelten (#2258): Welche Szene gilt, folgt allein aus der Lage.
  const [neben, setNeben] = useState<Nebenwelt | null>(() => nebenweltAn(start.x, start.z));
  const nebenRef = useRef(neben);
  const torKennung = useRef('');
  const tischNah = useRef<string | null>(null);
  const tischAt = useRef(0);
  const [fern, setFern] = useState<Readonly<Record<string, number>>>({});
  const fernKennung = useRef('');
  const tablesRef = useRef(tables);
  tablesRef.current = tables;
  const nearId = useRef<string | null>(null);
  const districtId = useRef('');
  const klangOrtId = useRef<string | null>(null);
  const wasser = useRef({ drin: false, zuletzt: 0, platsch: 0, unter: false });
  const tag = Math.floor(Date.now() / 86_400_000);
  const schritt = useRef({ strecke: 0, letzterMs: 0 });
  const { camera, gl } = useThree();
  waehlRef.current = (clientX, clientY) => {
    if (neben) return null;
    const rahmen = gl.domElement.getBoundingClientRect();
    const punkt = new Vector3();
    const schirm = (x: number, y: number, z: number): [number, number] | null => {
      punkt.set(x, y, z).project(camera);
      return punkt.z > 1 ? null : [rahmen.left + (punkt.x * 0.5 + 0.5) * rahmen.width, rahmen.top + (-punkt.y * 0.5 + 0.5) * rahmen.height];
    };
    const figuren: FigurAufSchirm[] = [];
    for (const r of remotes) {
      const p = poseRefs.current.get(r.id)?.current.pos;
      if (!p || !naehe.fig.has(r.id)) continue;
      const tiefe = Math.hypot(p[0] - camera.position.x, p[1] - camera.position.y, p[2] - camera.position.z);
      if (tiefe > FIGUR_REICHWEITE) continue;
      const kopf = schirm(p[0], p[1] + 1.7, p[2]);
      const fuss = schirm(p[0], p[1], p[2]);
      if (kopf && fuss) figuren.push({ id: r.id, kopf, fuss, tiefe });
    }
    return figurUnter(clientX, clientY, figuren);
  };
  const [ferne, nah] = useMemo(
    () => [welt.teile.filter(istFerne), welt.teile.filter((p) => !istFerne(p))],
    [welt],
  );
  const state = useRef({ pos: [start.x, welt.relief.y(start.x, start.z), start.z] as [number, number, number], yaw: start.yaw, pitch: ORBIT_ELEVATION_START });
  // Blickpunkt der Stadt: bleibt stehen, solange man in einer Nebenwelt ist, so ist sie beim Zurückkommen gleich da.
  const stadtFokus = useRef({ pos: [...state.current.pos] as [number, number, number] });
  const figurFokus = useRef(state.current);
  const atmoFokus = useCallback(() => state.current.pos, []);
  // Am Handy (Finger statt Maus) kürzere Sichten (`../sicht.ts`); in VR und am Rechner nicht.
  const [amFinger] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const amHandy = amFinger && !vr.presenting;
  // Grafikstufe (`../grafik.ts`): „sparsam“ nimmt die Schichten des Handys und dazu kürzere Sichten, hohe Stufen sehen weiter.
  const grafik = useGrafik();
  const sparsam = grafik.sparsam && !vr.presenting;
  const wenig = amHandy || sparsam;
  const weiter = vr.presenting ? 1 : grafik.weite;
  // Schatten und Gras kosten Zeichenzeit: nur die oberen Grafikstufen am Rechner, weder Handy noch VR.
  const zierat = !amHandy && !vr.presenting && grafik.stufe >= 3;
  const landschaften = useMemo(() => landschaftenFuer(window.location.hash, amHandy), [amHandy]);
  // „Wenn geschafft, dann …“: Wirkungen, die nur diese Person sieht, bis sie die Stadt verlässt.
  const [belohnung, setBelohnung] = useState<Wirkung[]>([]);
  const wirkungen = useMemo(() => (belohnung.length ? [...(welt.wirkungen ?? []), ...belohnung] : welt.wirkungen), [welt, belohnung]);
  const boden = useCallback((x: number, z: number) => hoeheBei(welt, x, z), [welt]);
  const festWirkungen = useMemo(() => {
    const g = mitmachen.fest ? mitmachen.gasthof : null;
    if (!g) return wirkungen;
    const p: [number, number, number] = [g.x + 6, g.y, g.z];
    return [...(wirkungen ?? []), { id: 'fest-falter', a: 'schmetterlinge' as const, p, r: 6 }, { id: 'fest-funken', a: 'gluehwuermchen' as const, p, r: 6 }];
  }, [wirkungen, mitmachen.fest, mitmachen.gasthof]);
  const tore = useMemo(() => baueNebenTore(welt), [welt]);
  const biome = useMemo(() => {
    const [nahe, ferne] = [baueBiome(welt, BIOME), fernOrte(welt)];
    // Die Streuung hält den Toren Platz frei, auch für die Kamera davor.
    const amTor = (x: number, z: number) => tore.tore.some((t) => Math.hypot(t.x - x, t.z - z) < 14);
    const frei = <T extends { pos: readonly number[] }>(teile: readonly T[]) => teile.filter((t) => !amTor(t.pos[0]!, t.pos[2]!));
    return {
      gross: [...frei(nahe.gross), ...ferne.gross, ...tore.teile],
      klein: frei(nahe.klein),
      blocker: [...nahe.blocker.filter((b) => !amTor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)), ...ferne.blocker, ...tore.blocker],
      wirkungen: [...nahe.wirkungen, ...ferne.wirkungen],
      wesen: [...nahe.wesen, ...ferne.wesen],
      schilder: [...nahe.schilder, ...ferne.schilder, ...tore.schilder],
    };
  }, [welt, tore]);
  const nebenKollision = useMemo(() => (neben ? new Kollision(neben.blocker) : null), [neben]);
  const nebenUmgebung = useMemo(() => (neben ? { frei: (x: number, z: number) => !nebenKollision!.blocked(x, z, 0.35) } : null), [neben, nebenKollision]);
  const nebenLandschaft = useMemo(() => (neben ? [neben.landschaft] : []), [neben]);
  // Pflanzen des fernen Landes entstehen erst in der Nähe, für Zeichnung und Physik aus denselben Kacheln (#2257).
  const fernKacheln = useMemo(() => new FernKacheln(welt), [welt]);
  const umgebung = useMemo(() => wesenUmgebung(welt, biome.blocker, fernKacheln), [welt, biome, fernKacheln]);
  const auen = useMemo(() => echazAuen(welt), [welt]);
  const tiere = useMemo(() => tierRaum(welt, biome.blocker, fernKacheln), [welt, biome, fernKacheln]);
  const plaetze = useMemo(() => auenOrte(welt), [welt]);
  // Schilf und Blumen der Aue weichen der Mühle.
  const aueTeile = useMemo(() => {
    const f = muehlenBau?.flaeche;
    const zierde = f ? auen.teile.filter((t) => !(t.pos[0] > f.x0 && t.pos[0] < f.x1 && t.pos[2] > f.z0 && t.pos[2] < f.z1 + 1)) : auen.teile;
    return [...zierde, ...plaetze.teile, ...biome.klein];
  }, [auen, plaetze, biome, muehlenBau]);
  const zierWesen = useMemo(() => {
    const panda = vr.presenting ? undefined : mitmachen.gasthof?.gaeste.find((g) => g.id === 'panda');
    return [...auen.wesen, ...biome.wesen, ...(panda ? [{ id: 'gasthof-panda', a: 'panda' as const, p: [panda.x, panda.y, panda.z] as [number, number, number], r: 1, n: 1 }] : [])];
  }, [auen, biome, mitmachen.gasthof, vr.presenting]);
  // Kein Gras, wo etwas steht oder liegt.
  const grasBelegt = useMemo(
    () => belegteFlaechen(welt.teile, biome.gross, aueTeile, mitmachen.gasthof?.teile ?? [], muehlenBau?.teile ?? []),
    [welt, biome, aueTeile, mitmachen.gasthof, muehlenBau],
  );
  const zierWirkungen = useMemo(() => [...auen.wirkungen, ...biome.wirkungen], [auen, biome]);
  // Gelegentlicher Schauer über dem Regenwald (#2392): nur dort, nur zum Sehen und Hören, nach der gemeinsamen Uhr.
  const [schauer, setSchauer] = useState(false);
  useEffect(() => {
    const pruefe = () => setSchauer(schauerAktiv(Date.now()) && Math.hypot(state.current.pos[0] - SCHAUER_X, state.current.pos[2] - SCHAUER_Z) < SCHAUER_WIRKUNG.r);
    pruefe();
    const takt = window.setInterval(pruefe, 1000);
    return () => window.clearInterval(takt);
  }, []);
  const damm = useMemo(() => (plaetze.orte.some((o) => o.id === 'biberdamm') ? dammTeile(dammStufe) : []), [plaetze, dammStufe]);
  const auenOrtRef = useRef<AuenOrtId | null>(null);
  const onKlang = useMemo(() => (onSound ? (ruf: KlangRuf) => onSound(ruf.name, { volume: ruf.volume }) : undefined), [onSound]);
  const schilder = useMemo(() => [...biome.schilder, ...(mitmachen.gasthof?.schilder ?? []), ...(welt.wegweiser ?? [])], [biome, mitmachen.gasthof, welt.wegweiser]);
  const abstand = useRef(zoomRef.current);
  const [ichAnsicht, setIchAnsicht] = useState(false);
  const pose = useRef<AvatarPoseRefState>({ pos: [start.x, welt.relief.y(start.x, start.z), start.z], vel: [0, 0, 0], yaw: start.yaw + Math.PI, grounded: true, action: null, clip: 'stehen' });
  const mapAt = useRef(0);
  const lastSent = useRef(0);
  const lastClip = useRef('');
  const warInVr = useRef(false);
  const sicht = useMemo(() => (vr.presenting ? SICHT.vr : sparsam ? SPARSAM_SICHT : weiterSehen(SICHT.bildschirm, weiter)), [vr.presenting, sparsam, weiter]);
  const vrGasthof = useMemo(() => {
    const teile = mitmachen.gasthof?.teile ?? [];
    return vr.presenting ? vrTeile(teile, sicht.jederBaum) : teile;
  }, [mitmachen.gasthof, vr.presenting, sicht.jederBaum]);
  // In VR läuft das Mühlenhaus in den Zellen der Stadt mit (kein eigener Zeichenaufruf).
  const vrNah = useMemo(() => (vr.presenting ? [...vrTeile(nah, sicht.jederBaum), ...(muehlenBau && story ? muehlenBau.teile : [])] : nah), [nah, vr.presenting, sicht.jederBaum, muehlenBau, Boolean(story)]);
  // Am Handy steht Gepflanztes in eigenen Schichten mit kürzerer Sicht.
  // Die Orte rund um die Stadt stehen in eigenen, größeren Zellen (weniger Zeichenaufrufe) und am Handy nur in der Nähe.
  const [orteTeile, stadtTeile] = useMemo(() => [nah.filter((t) => istOrtsTeil(t.from)), nah.filter((t) => !istOrtsTeil(t.from))], [nah]);
  const handy = useMemo(() => (wenig ? handyTeile([...stadtTeile, ...biome.gross]) : null), [wenig, stadtTeile, biome]);
  // Die Kenney-Felsen werden nur beim Zeichnen durch die eigenen ersetzt (`felsen/`); Kollision rechnet mit den alten Kästen.
  const restTeile = handy?.rest ?? (vr.presenting ? vrNah : stadtTeile);
  const felsRest = useMemo(() => mitFelsen(restTeile), [restTeile]);
  const felsFerne = useMemo(() => mitFelsen(ferne), [ferne]);
  const felsOrte = useMemo(() => mitFelsen(orteTeile), [orteTeile]);
  const felsAue = useMemo(() => mitFelsen(aueTeile), [aueTeile]);
  const felsGross = useMemo(() => mitFelsen(biome.gross), [biome]);
  // Hinter der Sichtweite der Häuser stehen ihre Silhouetten (nicht in VR).
  const orteSicht = wenig ? Math.min(ORTS_SICHT_HANDY, sicht.nah) : sicht.nah;
  const fernSchichten = useMemo(
    () => [{ teile: stadtTeile, sicht: sicht.nah }, { teile: orteTeile, sicht: orteSicht }],
    [stadtTeile, orteTeile, sicht.nah, orteSicht],
  );
  const klein = sparsam ? SPARSAM_KLEIN : { klein: HANDY_SICHT.klein * weiter, baum: HANDY_SICHT.baum * weiter };
  // Aussehen „Sticker“: Häuser und Dinge wie beim Bastelbogen mit Tuschekontur (nicht in VR, dort zählt jeder Zeichenaufruf).
  const kontur = !vr.presenting && !sparsam && document.documentElement.dataset.look === 'sticker' ? KONTUR : undefined;
  const fern0 = sparsam ? SPARSAM_FERN : amHandy ? HANDY_FERN : vr.presenting ? SICHT_FERN.vr : SICHT_FERN.bildschirm;
  const fernWeite = { gross: fern0.gross * weiter, klein: fern0.klein * weiter };
  const gelaendeWeite = useCallback(
    (x: number, z: number) => {
      if (wenig && z > HANDY_FERN.abZ) return Math.min(sicht.gelaende, HANDY_FERN.gelaende * weiter);
      // Im Becken des Regenwalds hinter den Hängen.
      return x > REGEN_WELT.x0 + 100 && x < REGEN_WELT.x1 - 100 && z > REGEN_WELT.z0 + 100 && z < REGEN_WELT.z1 - 100 ? Math.min(sicht.gelaende, REGEN_GELAENDE) : sicht.gelaende;
    },
    [wenig, weiter, sicht.gelaende],
  );
  const [naehe, setNaehe] = useState<{ ids: string; fig: ReadonlySet<string>; pet: ReadonlySet<string> }>({ ids: '', fig: new Set(), pet: new Set() });
  const naeheAt = useRef(0);

  // Tastatur, Maus (gefangen oder mit Ziehen) und Controller laufen über den Eingabeverwalter: Springen, Rennen, Ducken, Hecht,
  // Umsehen. Die Figur selbst bewegt die Rapier-Physik (Springen, Klettern an Kanten und Leitern, Ducken, Rolle).
  useEffect(() => manager.attach(gl.domElement, window), [manager, gl]);
  // Der Klick, der die Maus fängt, ist kein „Benutzen“: nach einem Fang-Wechsel zählt ein Klick kurz nicht.
  const fangAm = useRef(0);
  useEffect(() => {
    const on = () => {
      fangAm.current = performance.now();
    };
    document.addEventListener('pointerlockchange', on);
    return () => document.removeEventListener('pointerlockchange', on);
  }, []);

  // Physik: Boden als Höhenfeld, Häuser, Mauern und Bäume als Quader, abschnittsweise rund um die Figur geladen.
  const werkKollision = useMemo(() => (werkBlocker ? new Kollision(werkBlocker) : null), [werkBlocker]);
  const physikOptions = useMemo<WorldPhysicsOptions>(
    () => {
      if (neben) {
        const [x, y, z] = state.current.pos;
        const [mx, mz] = neben.mitte;
        return {
          spawn: [x, Math.max(0, y) + 0.05, z] as [number, number, number],
          colliders: [{ kind: 'cuboid' as const, id: 'neben-boden', position: [mx, -1, mz] as [number, number, number], half: [neben.halb + 10, 1, neben.halb + 10] as [number, number, number] }, ...blockColliders({ relief: { y: FLACH } as unknown as Welt['relief'], blocker: neben.blocker }, 'neben')],
          selfId: 'ich',
          character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
          paraglider: true,
        };
      }
      // Nach einem Umbau bleibt man, wo man steht; steckt man in etwas Neuem, geht es daneben weiter.
      const [sx, sz] = freierPlatz(welt, state.current.pos[0], state.current.pos[2]);
      const sy = welt.relief.y(sx, sz);
      state.current.pos = [sx, Math.max(sy, state.current.pos[1]), sz];
      return {
      spawn: [sx, state.current.pos[1] + 0.05, sz] as [number, number, number],
      colliders: [...dauerColliders(welt), ...plaetze.colliders, ...(mitmachen.gasthof?.colliders ?? []), ...(muehlenBau?.colliders ?? []), ...parcoursColliders(), ...turmColliders(welt.relief.y), ...parkColliders(golfLage, welt.relief.y, golfDeko), ...huegelColliders(welt.relief.y)],
      platforms: PLATTFORMEN,
      sections: weltAbschnitte({ relief: welt.relief, blocker: [...welt.blocker, ...biome.blocker, ...(werkBlocker ?? [])] }, undefined, (ix, iz) => fernKacheln.at(ix, iz)?.blocker ?? [], [
        // Dächer, Obergeschosse und Dinge ohne eigenen Block (`../festigkeit.ts`).
        ...dachColliders([...welt.teile, ...URWALD_TEILE, ...HAENGE_TEILE, ...plaetze.teile, ...biome.gross, ...(mitmachen.gasthof?.teile ?? []), ...(muehlenBau?.teile ?? [])]),
        ...dingColliders([...welt.teile, ...pfosten([...URWALD_TEILE, ...HAENGE_TEILE, ...plaetze.teile, ...biome.gross, ...(mitmachen.gasthof?.teile ?? [])])], [...welt.blocker, ...biome.blocker]),
        ...aufbautenColliders(welt),
        rathausDeckeCollider(),
      ]),
      sensors: [...wasserSensoren(), ...PARCOURS_SENSOREN, GLEIT_ZONE],
      selfId: 'ich',
      // Stadtmaße: etwas flotter als im Jump'n'Run-Standard, Sprung und Klettern bleiben.
      character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
      paraglider: true,
      };
    },
    // Start und Welt gelten für die ganze Sitzung; ein Teleport läuft über `warp`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [welt, neben, mitmachen.gasthof, muehlenBau, werkBlocker],
  );
  const physikRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const pushRef = useRef<PushEvent[]>([]);
  const [plattenWeg, setPlattenWeg] = useState<readonly string[]>([]);
  const uhrRef = useRef<() => number>(() => Date.now() / 1000);
  // Bänke der gerade gültigen Welt (auch nach Änderungen aus dem Welt-Editor).
  const baenke = useMemo(() => sitzplaetze([...welt.teile, ...plaetze.teile, ...biome.gross, ...golfDeko.teile, ...(mitmachen.gasthof?.teile ?? [])]), [welt, plaetze, biome, golfDeko, mitmachen.gasthof]);
  const bankId = useRef('');
  const bankAt = useRef(0);
  useEffect(() => {
    const sitz = sitzRef.current;
    if (sitz && !baenke.some((p) => Math.hypot(p.x - sitz.x, p.z - sitz.z) < 0.05)) onAufstehen();
  }, [baenke, sitzRef, onAufstehen]);
  const eingabeRef = useRef<CharacterMoveInput | null>(null);
  const teleportRef = useRef<[number, number, number] | null>(null);
  const teleportBis = useRef(0);
  const meldeSprungBis = useRef(0);
  const gemeldetFuer = useRef<object | null>(null);
  const sprungLatch = useRef(false);
  const aktionLatch = useRef(false);
  const sprungGehalten = useRef(false);
  const warSchlitten = useRef(false);
  const stationNah = useRef<'tal' | 'berg' | null>(null);
  const warFov = useRef(false);
  /** Richtung und Abstand der Drachenkamera, weich nachgeführt. */
  const dracheSicht = useRef<{ d: object; kurs: number; nick: number; weit: number } | null>(null);
  const kameraZiel = useMemo(() => new Vector3(), []);
  const vorigesPhys = useRef<CharacterMotionState | null>(null);

  // Szenenwechsel: Der Stand der alten Physik gilt nicht mehr, bis die neue läuft.
  const wechsle = useCallback(
    (nach: Nebenwelt | null) => {
      if (nach === nebenRef.current) return;
      nebenRef.current = nach;
      physikRef.current = null;
      setNeben(nach);
      onNeben(nach?.id ?? null);
    },
    [onNeben],
  );

  // Prüfhaken für Bildschirmfotos und Proben: setzt die Figur und die Kameradrehung.
  useEffect(() => {
    const w = window as unknown as { __mutschelWarp?: (x: number, z: number, yaw?: number, hoehe?: number) => void };
    const warp = (x: number, z: number, yaw?: number, hoehe?: number) => {
      const nach = nebenweltAn(x, z);
      const y = hoehe ?? (nach ? 0 : standHoehe(welt.relief, x, z));
      // Jede Reise während eines Flugs bricht ihn sauber ab.
      if (greif.flugRef.current) {
        greif.flugRef.current = null;
        physikRef.current = null;
        flieger.current.delete('ich');
        greif.onEnde(null);
      }
      if (drache.ref.current.d) {
        drache.ende();
        drachen.current.delete('ich');
        sitze.current.delete('ich');
        physikRef.current = null;
      }
      // Und Schlittenfahrt oder Gondel (ohne den Sprung an die Talstation).
      if (schlitten.lageRef.current.aktiv || schlitten.lageRef.current.gondel !== null) {
        schlitten.ende();
        warSchlitten.current = false;
      }
      // Auch die Runde am Turm.
      if (turm.lageRef.current.aktiv) {
        physikRef.current = null;
        turm.onAbbruch();
      }
      // Und die im Stausee.
      if (see.lageRef.current.reitet) {
        physikRef.current = null;
        see.onAbbruch();
      }
      // Ebenso das Spiel am Ball, außer es setzt die Figur selbst um.
      if (golf.apiRef.current.aktiv && !golfSprung.current) golf.onAbbruch();
      if (mitmachen.fahrtRef.current) {
        mitmachen.fahrtRef.current = null;
        physikRef.current = null;
        boote.current.delete('ich');
        mitmachen.onFahrtEnde(false);
      }
      wechsle(nach);
      state.current.pos = [x, y, z];
      teleportRef.current = [x, y + 0.05, z];
      onAufstehen();
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
      if (yaw !== undefined) state.current.yaw = yaw;
    };
    w.__mutschelWarp = warp;
    (w as { __mutschelPos?: () => number[] }).__mutschelPos = () => [...state.current.pos];
    warpRef.current = warp;
    return () => {
      delete w.__mutschelWarp;
      delete (w as { __mutschelPos?: () => number[] }).__mutschelPos;
      warpRef.current = null;
    };
  }, [welt, warpRef, onAufstehen, wechsle, greif.flugRef, greif.onEnde, golf.apiRef, golf.onAbbruch, mitmachen.fahrtRef, mitmachen.onFahrtEnde, turm.lageRef, turm.onAbbruch, see.lageRef, see.onAbbruch, schlitten.lageRef, schlitten.ende, drache.ref, drache.ende]);

  // In VR gleitet man mit dem linken Stick (kein Teleport: die Stadt hat kein Blockraster zum Zielen).
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vr.turn });
  }, [manager, vr.turn]);

  /** Wo die getragene Figur im letzten Bild war (VR). */
  const getragenVon = useRef<(readonly [number, number, number])[]>([]);

  useFrame((_, dtRaw, xrFrame) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = state.current;
    // Touch-Sticks, Wischfeld, Tastatur, Maus und Controller (einheitliche Belegung #1964) kommen über den Eingabeverwalter:
    // linker Stick geht, rechter Stick dreht und neigt die Kamera, A springt, B duckt, X Hecht, RT benutzt, L3 rennt.
    // In VR braucht der Verwalter die Sitzung: linker Stick geht, rechter dreht in Schritten, A springt, Griff = Hecht, Abzug benutzt.
    const xrSession = gl.xr.isPresenting ? gl.xr.getSession() : null;
    const smp = manager.sample(dt, xrSession as never);
    const flug = greif.flugRef.current;
    const fahrt = mitmachen.fahrtRef.current;
    // Auf dem Greifen und im Boot lenkt die Eingabe nicht die Figur: danach steht sie wieder.
    if (flug || fahrt) manager.stopAutoRun();
    const rodelt = schlitten.lageRef.current.aktiv;
    const gondelt = schlitten.lageRef.current.gondel !== null;
    const ritt = drache.ref.current.d;
    if (ritt) manager.stopAutoRun();
    const offen = overlayRef.current || flug !== null || fahrt !== null || rodelt || gondelt || ritt !== null;
    // Minigolf: Am Ball zielen und schlagen die Eingaben, die Figur geht von selbst mit.
    const golfApi = golf.apiRef.current;
    const amBall = golfApi.aktiv && !flug && !fahrt;
    golfApi.eingabe =
      amBall && !offen
        ? {
            // In der Brille zählt der Abzug erst, wenn er nach „Abschlagen“ einmal losgelassen war.
            schlag: !vr.triggerSperre.current && (smp.edge.primaryHeld || smp.input.jumpHeld),
            abbruch: smp.input.crouchHeld === true || smp.edge.secondaryHeld || smp.input.secondaryPressed,
            seite: smp.input.move[0],
            fein: smp.input.sprintHeld,
            schauen: Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4,
          }
        : { schlag: false, abbruch: offen, seite: 0, fein: false, schauen: false };
    // Sprung- und Hecht-Flanken gelten, bis die Physik einen neuen Stand liefert: über 60 Bildern pro Sekunde
    // hat nicht jedes Bild einen festen Physikschritt.
    const neu = physikRef.current;
    if (neu !== vorigesPhys.current) {
      vorigesPhys.current = neu;
      sprungLatch.current = false;
      aktionLatch.current = false;
    }
    if (!offen && !amBall && smp.input.jumpPressed) sprungLatch.current = true;
    if (!offen && !amBall && smp.input.actionPressed) aktionLatch.current = true;
    // VR: Der Abzug, der eben noch eine Tafel bedient hat, reicht nicht in die Welt durch.
    const abzug = [...(xrSession?.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[0]?.pressed);
    if (vr.triggerSperre.current) vr.triggerSperre.current = abzug;
    else if (!overlayRef.current && !amBall && !ritt && smp.input.primaryPressed && !((flug || fahrt) && xrSession !== null) && !((flug || fahrt) && document.pointerLockElement) && (xrSession !== null || performance.now() - fangAm.current > 350)) useKey.current?.();
    s.yaw += smp.input.lookDelta[0];
    s.pitch = clampElevation(s.pitch - smp.input.lookDelta[1]);
    // VR: „vorwärts“ folgt dem Kopf; die Lage des Kopfes über den Füßen setzt `vr.walk.end` nach der Bewegung.
    const gang = vr.walk.begin({
      active: true,
      session: xrSession !== null,
      xrFrame: xrFrame as XRFrame | undefined,
      settings: { move: 'smooth', turn: vr.turn, vignette: vr.vignette },
      dt,
      sample: { lookYaw: s.yaw, lookDeltaX: smp.input.lookDelta[0], comfortVignette: smp.comfortVignette, teleportAiming: false },
      feet: s.pos,
      canTeleport: false,
      reducedMotion: xrSession !== null && prefersReducedMotion(),
    });
    vr.comfort.current = gang.comfort ?? 0;
    const blick = gang.inEgo ? gang.viewYaw : s.yaw;
    const mx = offen || amBall ? 0 : smp.input.move[0];
    const mz = offen || amBall ? 0 : -smp.input.move[1];
    const len = Math.hypot(mx, mz);
    const steuer = amBall ? golfApi.steuer : null;
    const sprint = steuer ? steuer.rennen : !offen && !amBall && smp.input.sprintHeld;
    // Bewegung relativ zur Kamera: s.yaw zeigt von der Figur zur Kamera, vorwärts läuft von ihr weg.
    const wx = len > 0.05 ? (mx * Math.cos(blick) + mz * Math.sin(blick)) / Math.max(1, len) : 0;
    const wz = len > 0.05 ? (-mx * Math.sin(blick) + mz * Math.cos(blick)) / Math.max(1, len) : 0;
    // VR hat keine Duck-Taste im Eingabeverwalter: Getaucht wird mit B am rechten Controller oder Stick zurück.
    const vrTaucht =
      xrSession !== null &&
      physikRef.current !== null &&
      isInWater(physikRef.current) &&
      (smp.input.move[1] < -0.6 || [...(xrSession.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[5]?.pressed === true));
    // Im Glockenlauf duckt man sich in der Brille mit B am rechten Controller.
    const vrGeduckt = xrSession !== null && physikRef.current !== null && imGebiet(physikRef.current.pos[0], physikRef.current.pos[2]) && [...(xrSession.inputSources ?? [])].some((q) => q.handedness === 'right' && q.gamepad?.buttons[5]?.pressed === true);
    const duckt = !offen && !amBall && (smp.input.crouchHeld === true || vrTaucht || vrGeduckt);
    // Auf der Otterrutsche geht es von selbst bergab.
    const gleitet = rutscht(plaetze.rutsche, s.pos);
    eingabeRef.current = {
      moveX: steuer ? steuer.x : gleitet ? 0 : wx,
      moveZ: steuer ? steuer.z : gleitet ? 1 : wz,
      jumpHeld: !offen && !amBall && smp.input.jumpHeld,
      jumpPressed: sprungLatch.current,
      sprintHeld: sprint || gleitet,
      crouchHeld: duckt,
      actionPressed: aktionLatch.current,
      // Im Wasser taucht nur die Duck-Taste; Stick oder Taste zurück schwimmt einfach rückwärts.
      climbAxis: offen || amBall ? 0 : physikRef.current && isInWater(physikRef.current) ? (duckt ? -1 : 0) : smp.input.move[1],
    };
    const phys = physikRef.current;
    let clip = 'stehen';
    let vx = 0;
    let vz = 0;
    let vy = 0;
    let grounded = true;
    // Sicherung: Wer doch aus der Welt fällt, landet wieder am Startplatz.
    const hier = nebenRef.current;
    if (!flug && !fahrt && phys && phys.pos[1] < ABSTURZ_Y && performance.now() > teleportBis.current) {
      const [x, z] = hier ? [hier.ankunft[0], hier.ankunft[1]] : SPAWN;
      const y = hier ? 0 : standHoehe(welt.relief, x, z);
      s.pos = [x, y, z];
      teleportRef.current = [x, y + 0.05, z];
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    }
    let gelandet = false;
    if (flug) {
      // Der Greif trägt: die Bahn gibt Lage und Richtung vor, die Physik ruht.
      gelandet = flugSchritt(flug, xrSession !== null ? dt * FLUG_VR_TEMPO : dt);
      const lage = flugLage(flug);
      s.pos = [lage.pos[0], lage.pos[1], lage.pos[2]];
      [vx, vy, vz] = lage.vel;
      grounded = false;
      clip = 'sitzen';
      pose.current.motion = undefined;
      pose.current.yaw = lage.yaw;
      flieger.current.set('ich', { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: lage.yaw, neigung: Math.atan2(vy, Math.hypot(vx, vz) || 1) * 0.6, fliegt: true });
      if (xrSession !== null) {
        // In der Brille: beim ersten Bild nach vorn ausrichten, danach ruhig mitdrehen; Umsehen bleibt dem Kopf.
        if (flugKurs.current === null) {
          s.yaw = lage.yaw + Math.PI - (gang.viewYaw - gang.rigYaw);
          flugKurs.current = lage.yaw;
        }
        const kurs = flugDrehen(flugKurs.current, lage.yaw, dt);
        s.yaw += kurs - flugKurs.current;
        flugDreh.current += kurs - flugKurs.current;
        const rate = (kurs - flugKurs.current) / Math.max(dt, 1e-3);
        flugKurs.current = kurs;
        if (vr.vignette && !prefersReducedMotion()) vr.comfort.current = Math.max(vr.comfort.current ?? 0, flugVignette(flugTempo(flug.s, flug.ende), rate));
      } else if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4) blickZeit.current = performance.now();
      else if (performance.now() - blickZeit.current > 2500) {
        const hinten = lage.yaw + Math.PI;
        s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 2.5));
      }
      if (gelandet) {
        greif.flugRef.current = null;
        flieger.current.delete('ich');
        sitze.current.delete('ich');
        // Neben dem Greif absteigen.
        const [ax, az] = freierPlatz(welt, s.pos[0] + Math.cos(lage.yaw) * 2.2, s.pos[2] - Math.sin(lage.yaw) * 2.2);
        const y = standHoehe(welt.relief, ax, az);
        s.pos = [ax, y, az];
        teleportRef.current = [ax, y + 0.05, az];
        // Der Stand der ruhenden Physik ist der vom Abflug.
        physikRef.current = null;
        teleportBis.current = performance.now() + 250;
        clip = 'stehen';
        grounded = true;
        vx = vy = vz = 0;
        greif.onEnde(flug.ziel);
      }
    } else if (fahrt) {
      // Die Rundfahrt: das Boot gibt Lage und Richtung vor, die Physik ruht.
      const fertig = bootsSchritt(fahrt, dt);
      const lage = bootsLage(fahrt);
      s.pos = [lage.x, BOOT_SITZ_Y, lage.z];
      [vx, vy, vz] = [lage.vx, 0, lage.vz];
      clip = 'sitzen';
      pose.current.motion = undefined;
      pose.current.yaw = lage.yaw;
      boote.current.set('ich', { x: lage.x, z: lage.z, yaw: lage.yaw });
      if (Math.abs(smp.input.lookDelta[0]) + Math.abs(smp.input.lookDelta[1]) > 1e-4) blickZeit.current = performance.now();
      else if (performance.now() - blickZeit.current > 2500) {
        const hinten = lage.yaw + Math.PI;
        s.yaw += Math.atan2(Math.sin(hinten - s.yaw), Math.cos(hinten - s.yaw)) * (1 - Math.exp(-dt * 1.2));
      }
      if (fertig) {
        const [ax, ay, az] = fahrt.runde.steg;
        mitmachen.fahrtRef.current = null;
        boote.current.delete('ich');
        s.pos = [ax, ay, az];
        teleportRef.current = [ax, ay + 0.05, az];
        physikRef.current = null;
        teleportBis.current = performance.now() + 250;
        meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
        clip = 'stehen';
        vx = vz = 0;
        mitmachen.onFahrtEnde(true);
      }
    } else if (rodelt) {
      // Schlittenbahn: Die Fahrt rechnet für sich, die Figur sitzt auf dem Schlitten.
      manager.stopAutoRun();
      // Schlitten oder Drache, nie beides.
      if (ritt) drache.ende();
      schlitten.bild(dt, {
        seite: overlayRef.current ? 0 : smp.input.move[0],
        ducken: smp.input.crouchHeld === true || smp.input.move[1] > 0.5,
        bremsen: smp.input.move[1] < -0.5,
        sprung: smp.input.jumpHeld && !sprungGehalten.current,
      });
      sprungGehalten.current = smp.input.jumpHeld;
      const f = schlitten.lageRef.current.f;
      const o = schlittenOrt(schlitten.bahn, f.s, f.d, f.y);
      s.pos = o.pos;
      pose.current.motion = undefined;
      // Die Figur neigt und dreht sich mit dem Schlitten; die Kamera bleibt an der Bahn.
      const h = haltung(schlitten.bahn, f, schlitten.lageRef.current.lenkung.seite);
      sitze.current.set('ich', { pos: o.pos, tier: [o.pos[0] + o.vor[0] * 0.55, o.pos[1] + 0.3, o.pos[2] + o.vor[1] * 0.55], yaw: h.yaw, neigung: h.nick, rolle: h.rolle });
      pose.current.yaw = h.yaw;
      s.yaw = Math.atan2(o.vor[0], o.vor[1]) - Math.PI;
      clip = 'sitzen';
      grounded = !f.luft;
      physikRef.current = null;
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
      warSchlitten.current = true;
    } else if (gondelt) {
      // Seilbahn: Die Figur steht in der Kabine, die Physik ruht.
      manager.stopAutoRun();
      const g = schlitten.gondelBild(dt);
      s.pos = g.oben ? [GONDEL_BERG[0] - 6, welt.relief.y(GONDEL_BERG[0] - 6, GONDEL_BERG[1] - 6), GONDEL_BERG[1] - 6] : g.pos;
      pose.current.motion = undefined;
      pose.current.yaw = g.dreh;
      clip = 'stehen';
      physikRef.current = null;
      if (g.oben) teleportRef.current = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    } else if (warSchlitten.current) {
      // Fahrt beendet: neben die Gondel im Tal.
      warSchlitten.current = false;
      s.pos = [GONDEL_TAL[0] - 7, welt.relief.y(GONDEL_TAL[0] - 7, GONDEL_TAL[1] - 5), GONDEL_TAL[1] - 5];
      teleportRef.current = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
      physikRef.current = null;
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    } else if (ritt) {
      // Der eigene Drache: Er rechnet seinen Flug selbst, die Figur sitzt im Sattel.
      const ruht = overlayRef.current;
      const lenkung = drache.lenkung({
        blickYaw: ruht ? 0 : smp.input.lookDelta[0],
        blickNeigung: ruht ? 0 : smp.input.lookDelta[1],
        seite: ruht ? 0 : smp.input.move[0],
        vor: ruht ? 0 : smp.input.move[1],
        sprung: !ruht && smp.input.jumpHeld,
        rennen: !ruht && smp.input.sprintHeld,
        ducken: !ruht && smp.input.crouchHeld === true,
        // Der Klick, der eben erst die Maus gefangen hat, zählt nicht.
        klick: !ruht && smp.input.primaryPressed === true && performance.now() - fangAm.current > 350,
        aktion: !ruht && smp.input.actionPressed === true,
      });
      for (const e of dracheSchritt(ritt, lenkung, dracheUmgebung, dt)) {
        if (e === 'leer') onMeldung('Der Drache braucht eine Verschnaufpause: keine Kraft mehr.');
      }
      drache.melde(dracheUmgebung.boden(ritt.x, ritt.z));
      s.pos = [ritt.x, ritt.y, ritt.z];
      const flach = Math.cos(ritt.neigung) * ritt.tempo;
      [vx, vy, vz] = [Math.sin(ritt.yaw) * flach, Math.sin(ritt.neigung) * ritt.tempo, Math.cos(ritt.yaw) * flach];
      grounded = !ritt.luft;
      clip = 'sitzen';
      pose.current.motion = undefined;
      pose.current.yaw = ritt.yaw;
      drachen.current.set('ich', { x: ritt.x, y: ritt.y, z: ritt.z, yaw: ritt.yaw, neigung: ritt.neigung, rolle: ritt.rolle, luft: ritt.luft, tempo: ritt.tempo, wirbel: ritt.wirbel, schlag: ritt.schlag });
      // Die Kamera folgt der Lenkung; am Boden schaut man frei um.
      s.yaw = ritt.zielYaw + Math.PI;
      if (!ritt.luft) s.pitch = clampElevation(s.pitch - lenkung.blickNeigung);
      physikRef.current = null;
      teleportBis.current = performance.now() + 250;
      meldeSprungBis.current = performance.now() + SPRUNG_MELDEN_MS;
    } else if (see.lageRef.current.reitet) {
      // Stausee: Die Figur steht oben auf ihrem Turm, die Physik ruht.
      const platz = see.lageRef.current.ich ?? 0;
      const [x, z] = SEE_SOCKEL[platz]!;
      s.pos = [x, GRUND_Y + (see.lageRef.current.ist[platz] ?? 0) * STOCK_H, z];
      pose.current.motion = undefined;
      pose.current.yaw = Math.PI;
      clip = 'stehen';
    } else if (turm.lageRef.current.aktiv && turm.lageRef.current.ich !== null) {
      // Turmbau: Die Figur steht oben auf ihrem Turm (im Hochwasser dem gemeinsamen in der Mitte), die Physik ruht.
      const lage = turm.lageRef.current;
      if (lage.flut) {
        const [dx, dz] = OBEN[0]!;
        s.pos = [TURM_ORT.x + dx, welt.relief.y(TURM_ORT.x, TURM_ORT.z) + mitteOben(lage.flut.istTurm), TURM_ORT.z + dz];
      } else {
        const [x, z] = sockelVon(lage.ich!);
        s.pos = [x, welt.relief.y(x, z) + SOCKEL_H + (lage.ist[lage.ich!] ?? 0) * BLOCK_H, z];
      }
      pose.current.motion = undefined;
      pose.current.yaw = -Math.PI / 2;
      clip = 'stehen';
    } else if (phys && performance.now() > teleportBis.current) {
      const vorher: [number, number] = [s.pos[0], s.pos[2]];
      const fuss = viewPosRef.current ?? phys.pos;
      const [px, pz] = begrenze(fuss[0], fuss[2]);
      s.pos[0] = px;
      s.pos[1] = fuss[1];
      s.pos[2] = pz;
      [vx, vy, vz] = phys.vel;
      grounded = phys.grounded;
      const speed = Math.hypot(vx, vz);
      pose.current.motion = phys;
      clip = clipForMotion(phys, { steering: len > 0.05 || (steuer !== null && Math.hypot(steuer.x, steuer.z) > 0.05) }) ?? (speed > 0.3 ? (sprint || speed > 7 ? 'laufen' : 'gehen') : 'stehen');
      if (speed > 0.4) pose.current.yaw = Math.atan2(vx, vz);
      else if (amBall && golfApi.blick !== null) pose.current.yaw = golfApi.blick;
      // Schritte nach zurückgelegter Strecke, je Untergrund; nur am Boden, nicht nach Sprüngen (Teleport) und höchstens alle 220 ms.
      const gegangen = Math.hypot(s.pos[0] - vorher[0], s.pos[2] - vorher[1]);
      if (onSound && grounded && gegangen < 3) {
        schritt.current.strecke += gegangen;
        const jetzt = performance.now();
        if (schritt.current.strecke >= SCHRITT_STRECKE && jetzt - schritt.current.letzterMs > 220) {
          schritt.current.strecke = 0;
          schritt.current.letzterMs = jetzt;
          const name = hier ? (hier.id === 'hoehlen' ? 'schritt-stein' : 'schritt-gras') : schrittKlangAt(welt.relief, s.pos[0], s.pos[2]);
          if (name) onSound(name, { volume: sprint ? 0.5 : 0.4 });
        }
      }
    }
    const nass = phys ? isInWater(phys) : false;
    const nun = performance.now();
    if (nass) {
      // Platschen beim Hineinfallen oder -laufen, nicht bei jedem Hüpfer.
      if (!wasser.current.drin && nun - wasser.current.platsch > 1500) {
        wasser.current.platsch = nun;
        onSound?.('wasser-platschen', { volume: 0.4 });
      }
      wasser.current.zuletzt = nun;
    }
    // Ein Hüpfer im Wasser beendet den Schwimm-Modus nicht sofort.
    const drin = nass || (wasser.current.drin && !grounded && nun - wasser.current.zuletzt < 1200);
    if (drin !== wasser.current.drin) {
      wasser.current.drin = drin;
      onWasser(drin);
    }
    // Sitzen: Die Physikfigur bleibt neben der Bank stehen, gezeigt wird die Figur auf dem Platz. Loslaufen oder Springen steht auf.
    if (sitzRef.current && (flug || fahrt || ritt || len > 0.2 || sprungLatch.current)) onAufstehen();
    if (blickRef.current && (len > 0.2 || sprungLatch.current)) onBlickEnde();
    const sitz = sitzRef.current;
    if (sitz) {
      s.pos = [sitz.x, welt.relief.y(sitz.x, sitz.z) + SITZ_HOEHE, sitz.z];
      pose.current.yaw = sitz.yaw;
      pose.current.motion = undefined;
      clip = 'sitzen';
      vx = vy = vz = 0;
      grounded = true;
    }
    if (gleitet) clip = 'sitzen';
    pose.current.pos = [s.pos[0], s.pos[1] + ((flug && !gelandet) || ritt ? REITHOEHE : 0), s.pos[2]];
    pose.current.sitz = (flug && !gelandet) || ritt || schlitten.lageRef.current.aktiv ? (sitze.current.get('ich') ?? null) : null;
    drache.ortRef.current = [s.pos[0], s.pos[1], s.pos[2], pose.current.yaw];
    sozial.ownPos.current = pose.current.pos;
    sozial.ownYaw.current = pose.current.yaw;
    pose.current.vel = [vx, vy, vz];
    pose.current.grounded = grounded;
    pose.current.clip = clip;
    const eigenEmote = sozial.ownEmote.current;
    pose.current.action = (flug && !gelandet) || mitmachen.fahrtRef.current ? 'sitzen' : eigenEmote && Date.now() < eigenEmote.until ? eigenEmote.action : sitz || gleitet ? 'sitzen' : null;
    const dort = nebenweltAn(s.pos[0], s.pos[2]);
    wechsle(dort);
    if (!dort) {
      // Im Flug blickt die Welt voraus, damit Kacheln und Gelände da sind, bevor man sie erreicht.
      const [fx, fy, fz] = flug && !gelandet ? flugLage(flug, flug.s + 90).pos : s.pos;
      stadtFokus.current.pos[0] = fx;
      stadtFokus.current.pos[1] = fy;
      stadtFokus.current.pos[2] = fz;
    }
    const teil = dort ? nebenOrtName(dort, s.pos[0], s.pos[2]) : (imPark(s.pos[0], s.pos[2]) ? 'Minigolf-Park' : imAcker(s.pos[0], s.pos[2]) ? 'Königsgarten' : amTurmplatz(s.pos[0], s.pos[2]) ? 'Turmplatz' : imStausee(s.pos[0], s.pos[2], 0) ? 'Stausee Glems' : stadtteilAt(s.pos[0], s.pos[2])?.name ?? ortschaftAn(s.pos[0], s.pos[2])?.name ?? (imFeld(s.pos[0], s.pos[2]) ? 'Feldflur' : undefined) ?? landschaftAn(s.pos[0], s.pos[2])?.name ?? (bambusWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Westschlucht' : urwaldWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Nordschlucht' : wuestenWegWelt(s.pos[0], s.pos[2]) < 70 ? 'Sandschlucht' : 'Vor den Toren'));
    let tor: TorNah | null = null;
    if (flug || fahrt) {
      // Unterwegs ist nichts in Reichweite.
    } else if (dort) {
      if (Math.hypot(dort.ausgang[0] - s.pos[0], dort.ausgang[1] - s.pos[2]) <= TOR_REICHWEITE) {
        const draussen = tore.tore.find((t) => t.welt === dort.id);
        const [fx, fz] = draussen?.front ?? torFront(TOR_PLAETZE[dort.id][0]!);
        const [tx, tz] = draussen ? [draussen.x, draussen.z] : TOR_PLAETZE[dort.id][0]!;
        tor = { welt: dort.id, drinnen: true, ziel: [fx, fz, Math.atan2(fx - tx, fz - tz)] };
      } else if (dort.spiel && Math.hypot(dort.spiel.x - s.pos[0], dort.spiel.z - s.pos[2]) <= dort.spiel.r) {
        tor = { welt: dort.id, drinnen: true, ziel: dort.ankunft, spiel: dort.spiel };
      }
    } else {
      const t = tore.tore.find((e) => Math.hypot(e.x - s.pos[0], e.z - s.pos[2]) <= TOR_REICHWEITE);
      if (t) tor = { welt: t.welt, drinnen: false, ziel: nebenwelten()[t.welt].ankunft };
    }
    const torJetzt = tor ? `${tor.welt}:${tor.drinnen}:${tor.spiel?.id ?? ''}` : '';
    if (torJetzt !== torKennung.current) {
      torKennung.current = torJetzt;
      onTor(tor);
    }
    // Ort für die Ambiente-Musik: die Stadt samt Turmplatz oder die Landschaft, sonst keiner (auch nicht beim Minigolf).
    const klangOrt = dort || imPark(s.pos[0], s.pos[2]) ? null : amTurmplatz(s.pos[0], s.pos[2]) || stadtteilAt(s.pos[0], s.pos[2]) ? 'stadt' : landschaftAn(s.pos[0], s.pos[2])?.id ?? null;
    if (klangOrt !== klangOrtId.current) {
      klangOrtId.current = klangOrt;
      onMusikOrt(klangOrt);
    }
    if (teil !== districtId.current) {
      districtId.current = teil;
      onDistrict(teil);
    }
    const near = flug || fahrt ? null : naechsterOrt(s.pos[0], s.pos[2]);
    if ((near?.id ?? null) !== nearId.current) {
      nearId.current = near?.id ?? null;
      onNear(near);
    }
    // Abschlag in Reichweite, oder der eigene Ball, der noch auf der Bahn liegt.
    let abschlag = flug || fahrt || dort || amBall ? null : bahnAn(s.pos[0], s.pos[2]);
    const liegt = golfApi.runde;
    if (abschlag === null && !flug && !fahrt && !dort && !amBall && liegt.bahn !== null && liegt.schlaege > 0) {
      const o = golfLage.bahnen[liegt.bahn - 1]!;
      if (Math.hypot(o[0] + liegt.ball[0] / 1024 - s.pos[0], o[2] + liegt.ball[2] / 1024 - s.pos[2]) < 2.3) abschlag = liegt.bahn;
    }
    const bei = (o: readonly [number, number]): boolean => Math.hypot(s.pos[0] - o[0], s.pos[2] - o[1]) < 14;
    const station = flug || fahrt || dort || rodelt || gondelt ? null : bei(GONDEL_TAL) ? 'tal' : bei(GONDEL_BERG) || amBahnstart(schlitten.bahn, s.pos[0], s.pos[2]) ? 'berg' : null;
    if (station !== stationNah.current) {
      stationNah.current = station;
      schlitten.setStation(station);
    }
    const amSee = !flug && !fahrt && !dort && !see.lageRef.current.aktiv && anSeeTafel(s.pos[0], s.pos[2]);
    if (amSee !== seeNah.current) {
      seeNah.current = amSee;
      see.onNah(amSee);
    }
    const tafel = !flug && !fahrt && !dort && !turm.lageRef.current.aktiv && anTafel(s.pos[0], s.pos[2]);
    if (tafel !== turmNah.current) {
      turmNah.current = tafel;
      turm.onNah(tafel);
    }
    if (abschlag !== golfNah.current) {
      golfNah.current = abschlag;
      golf.onNah(abschlag);
    }
    const amOrt = flug || fahrt ? null : auenOrtAn(plaetze.orte, s.pos[0], s.pos[2]);
    if (amOrt !== auenOrtRef.current) {
      auenOrtRef.current = amOrt;
      onAuenOrt(amOrt);
    }
    if (tablesRef.current && performance.now() - tischAt.current > 400) {
      tischAt.current = performance.now();
      const nach = TISCHE.map((o) => ({ id: o.id, d: Math.hypot(o.x - s.pos[0], o.z - s.pos[2]) })).sort((a, b) => a.d - b.d);
      const bisher = nach.find((t) => t.id === tischNah.current);
      const erster = nach[0];
      const nahId = xrSession !== null ? null : bisher && bisher.d < TISCH_NAH_WEG && !(erster && erster.d < bisher.d - 1.5) ? bisher.id : erster && erster.d < TISCH_NAH ? erster.id : null;
      if (nahId !== tischNah.current) {
        tischNah.current = nahId;
        tablesRef.current.onNear(nahId);
      }
      const weit: Record<string, number> = {};
      if (xrSession === null) {
        for (const t of nach.filter((e) => e.d < TISCH_FERN && (tablesRef.current?.counts[e.id] ?? 0) > 0).slice(0, TISCH_FERN_MAX)) weit[t.id] = tablesRef.current.counts[t.id]!;
      }
      const kennung = JSON.stringify(weit);
      if (kennung !== fernKennung.current) {
        fernKennung.current = kennung;
        setFern(weit);
      }
    }
    const frei = !flug && !fahrt && !dort;
    const amFeld = frei && feld.eigene ? feldNah(feld.eigene, feld.beete.length, s.pos[0], s.pos[2]) : null;
    const feldJetzt = amFeld ? (amFeld.art === 'beet' ? `beet-${amFeld.index}` : 'schild') : '';
    if (feldJetzt !== feldKennung.current) {
      feldKennung.current = feldJetzt;
      feld.onNah(amFeld);
    }
    const beimNachbarn = frei ? nachbarNah(feld.nachbarn, s.pos[0], s.pos[2]) : null;
    if (beimNachbarn !== nachbarKennung.current) {
      nachbarKennung.current = beimNachbarn;
      feld.onNachbar(beimNachbarn);
    }
    const stelle = frei ? stempelAn(mitmachen.stellen, s.pos[0], s.pos[2]) : null;
    const gast = frei ? gasthofAn(mitmachen.gasthof, s.pos[0], s.pos[2]) : null;
    const boot = frei && amBoot(mitmachen.runde, s.pos[0], s.pos[2]);
    const mit = `${stelle?.id ?? ''}|${gast ?? ''}|${boot}`;
    if (mit !== mitKennung.current) {
      mitKennung.current = mit;
      mitmachen.onStempel(stelle);
      mitmachen.onGast(gast);
      mitmachen.onAmBoot(boot);
    }
    let stelleDort: OrtStelle | null = null;
    if (frei) {
      for (const ort of orte) {
        const station = ort.stationAn(s.pos[0], s.pos[2]);
        if (station) stelleDort = { ort: ort.id, station };
      }
    }
    const stelleKennung = stelleDort ? `${stelleDort.ort}-${stelleDort.station}` : '';
    if (stelleKennung !== stelleRef.current) {
      stelleRef.current = stelleKennung;
      onStelle(stelleDort);
    }
    const horst = flug || fahrt || ritt || dort ? null : horstAn(greif.horste, s.pos[0], s.pos[2]);
    if ((horst?.id ?? '') !== horstKennung.current) {
      horstKennung.current = horst?.id ?? '';
      greif.onHorst(horst);
    }
    if (performance.now() - bankAt.current > 200) {
      bankAt.current = performance.now();
      let platz: Sitzplatz | null = null;
      if (!near && !sitz && !flug && !fahrt && !ritt) {
        const besetzt: [number, number][] = [];
        for (const r of remotes) {
          const p = poseRefs.current.get(r.id)?.current.pos;
          if (p) besetzt.push([p[0], p[2]]);
        }
        platz = freierSitz(baenke, s.pos[0], s.pos[2], besetzt);
      }
      const kennung = platz ? `${platz.x.toFixed(2)}:${platz.z.toFixed(2)}:${platz.yaw.toFixed(2)}` : '';
      if (kennung !== bankId.current) {
        bankId.current = kennung;
        onBank(platz);
      }
    }
    const reitet = greif.flugRef.current !== null && xrSession !== null;
    // Im Flug wird der Sitz erst nach dem Zeichnen versetzt (`addAfterEffect`): So liegen Blick, Hände und Tafeln im laufenden Bild
    // im selben Bezugsraum, sonst verfehlt der Zeigestrahl in voller Fahrt die Tafeln. Darum um ein Bild vorausschauen.
    if (reitet) {
      const vor = gelandet ? 0 : dt * FLUG_VR_TEMPO;
      const [davor, jetzt] = flugSitz.current;
      // Die VR-Tafeln rücken um den Weg und die Drehung nach, die seit dem letzten Bild gelten.
      if (davor && jetzt) for (const i of [0, 1, 2, 3] as const) vr.traeger.current[i] += jetzt[i] - davor[i];
      const sitzen = [s.pos[0] + vx * vor, s.pos[1] + vy * vor, s.pos[2] + vz * vor, flugDreh.current] as const;
      flugSitz.current = [...flugSitz.current, sitzen].slice(-2);
      spaeter.current = { active: true, session: true, feet: [sitzen[0], sitzen[1], sitzen[2]], rigYaw: s.yaw, eyeY: sitzen[1] + REIT_AUGE, xrFrame: xrFrame as XRFrame | undefined };
    } else {
      flugKurs.current = null;
      flugSitz.current = [];
      spaeter.current = null;
      // Turm, Stausee und Boot tragen die Figur: Die VR-Tafeln fahren mit, beim Heben und Sinken dunkeln die Ränder ab.
      const getragen = xrSession !== null && (turm.lageRef.current.aktiv || see.lageRef.current.aktiv || mitmachen.fahrtRef.current !== null);
      const [davor, jetzt] = getragenVon.current;
      // Der neue Sitz gilt erst im nächsten Bild: Die Tafeln rücken um den Weg des letzten Bildes nach (wie im Flug).
      if (getragen && davor && jetzt) {
        for (const i of [0, 1, 2] as const) vr.traeger.current[i] += jetzt[i] - davor[i];
        const hub = Math.abs(jetzt[1] - davor[1]);
        // Sprünge (Reisen) sind keine Fahrt.
        if (vr.vignette && !prefersReducedMotion() && hub < 1 && dt > 0 && hub / dt > 0.6) vr.comfort.current = Math.max(vr.comfort.current ?? 0, Math.min(0.7, (hub / dt) * 0.15));
      }
      getragenVon.current = getragen ? [...getragenVon.current, [s.pos[0], s.pos[1], s.pos[2]] as const].slice(-2) : [];
      vr.walk.end({
        active: true,
        session: xrSession !== null,
        feet: s.pos,
        rigYaw: gang.rigYaw,
        xrFrame: xrFrame as XRFrame | undefined,
        // Im Boot sitzt man, egal ob man wirklich sitzt oder steht.
        ...(mitmachen.fahrtRef.current ? { eyeY: BOOT_SITZ_Y + BOOT_AUGE } : {}),
      });
    }
    if (xrSession === null) {
      // Die Brille hat den Bildwinkel der Kamera überschrieben: nach der Sitzung wieder wie vorher.
      if (warInVr.current && camera instanceof PerspectiveCamera) {
        camera.fov = KAMERA_FOV;
        camera.updateProjectionMatrix();
      }
      // Kamera wie bei Roblox: Abstand gleitet zum Ziel, ganz nah ist die Ich-Ansicht; Wände schieben sie heran.
      abstand.current += (zoomRef.current - abstand.current) * (1 - Math.exp(-dt * 14));
      if (Math.abs(zoomRef.current - abstand.current) < 0.05) abstand.current = zoomRef.current;
      const taucht = phys !== null && isInWater(phys) && phys.swim?.mode === 'dive';
      const schwimmt = !flug && !fahrt && phys !== null && isInWater(phys);
      flugSicht.current += ((flug ? 1 : 0) - flugSicht.current) * (1 - Math.exp(-dt * 2.5));
      const hoch = flug ? flugSicht.current : 0;
      const kamera = orbitCamera({
        feet: flug ? [s.pos[0], s.pos[1] + REITHOEHE * hoch, s.pos[2]] : s.pos,
        yaw: s.yaw,
        elevation: s.pitch,
        // Im Flug weiter weg, damit der Greif ganz im Bild ist.
        distance: flug ? abstand.current + (Math.max(10, abstand.current) * flugWeite(camera) - abstand.current) * hoch : fahrt ? Math.max(6.5, abstand.current) : abstand.current,
        eye: phys && isDucking(phys) ? ORBIT_EYE_CROUCHED : ORBIT_EYE,
        blocked: (x, z, y) =>
          dort
            ? nebenKollision!.blockedAt(x, z, 0.2, y) || (dort.decke !== undefined && y > dort.decke - KAMERA_UNTER_DECKE)
            : (imRathausSaal(s.pos[0], s.pos[2]) && y > RATHAUS_DECKE - 0.4) || welt.kollision.blockedAt(x, z, 0.2, y) || Boolean(werkKollision?.blockedAt(x, z, 0.2, y)) || imBaustein(x, z, y) || imTor(x, z, y) || imSeeBau(x, z, y) || (imPark(x, z) && golfVerstellt(x, z, y)) || Boolean(mitmachen.gasthof?.kollision.blockedAt(x, z, 0.2, y)),
        // Über Wasser bleibt die Kamera über Spiegel und Steg; im Wasser zählt der Steg nicht (man ist darunter).
        ground: (x, z) => {
          if (dort) return 0;
          // Unter Hängebrücken, Stegen und Plattformen zählt der Boden, nicht das Deck darüber.
          const deck = haengeWelt(x, z) ?? urwaldDeckWelt(x, z);
          if (taucht || schwimmt || (deck !== null && s.pos[1] < deck - 2)) return Math.max(welt.relief.y(x, z), taucht ? -Infinity : WASSER_Y);
          return Math.max(standHoehe(welt.relief, x, z), huegelY(ackerGrund, x, z), WASSER_Y);
        },
      });
      // Beim Tauchen und beim Schwimmen nahe der Brücke geht die Kamera tief mit, sonst verdeckt Wasser oder Steg die Figur.
      // In der Ich-Ansicht bleibt die Kamera am Auge (sonst blickte sie senkrecht nach unten).
      // Im Becken des Parcours bleibt die Kamera oben: Es liegt über dem Boden, nicht im Fluss.
      const imBecken = s.pos[0] > BECKEN.x0 && s.pos[0] < BECKEN.x1 && s.pos[2] > BECKEN.z0 && s.pos[2] < BECKEN.z1;
      const tief = !flug && schwimmt && !imBecken && !kamera.hideFigure ? kameraHoehe(taucht, s.pos[0], s.pos[2]) : null;
      if (tief !== null) {
        const figur: [number, number, number] = [s.pos[0], s.pos[1] + 0.7, s.pos[2]];
        camera.position.set(...tiefeKamera(welt.relief, kamera.position, figur, tief));
        camera.lookAt(...figur);
      } else {
        camera.position.set(...kamera.position);
        // Das Ziel liegt 1 m vor der Kamera, 0,22 m tiefer sind gut 12 Grad.
        // Beim Turmbau unter die Figur schauen: Sie rückt nach oben, ihr Turm bleibt über der Fragetafel sichtbar.
        const [zx, zy, zz] = kamera.target;
        const lage = turm.lageRef.current;
        // Wer nur leitet oder zuschaut, schaut zum gemeinsamen Turm statt zur eigenen Figur.
        if (lage.aktiv && lage.ich === null && lage.flut) camera.lookAt(TURM_ORT.x, welt.relief.y(TURM_ORT.x, TURM_ORT.z) + mitteOben(lage.flut.istTurm) * 0.7, TURM_ORT.z);
        else camera.lookAt(zx, ((lage.aktiv && lage.ich !== null) || see.lageRef.current.reitet) && !kamera.hideFigure ? zy - 0.22 : zy, zz);
      }
      const tisch = blickRef.current && !dort ? ortMitId(blickRef.current) : null;
      if (tisch) {
        // Blick auf den Tisch: Umsehen dreht um das Brett, das Mausrad holt näher heran.
        const hoch = Math.min(1.45, Math.max(0.55, s.pitch + 0.75));
        // Im Hochformat weiter weg, sonst ragt das Brett seitlich aus dem Bild.
        const schmal = camera instanceof PerspectiveCamera ? Math.max(1, 1 / camera.aspect) : 1;
        const weg = (1.3 + Math.min(8, zoomRef.current) * 0.16) * schmal;
        const oben = welt.relief.y(tisch.x, tisch.z) + TISCH_HOEHE;
        camera.position.set(tisch.x + Math.sin(s.yaw) * Math.cos(hoch) * weg, oben + Math.sin(hoch) * weg, tisch.z + Math.cos(s.yaw) * Math.cos(hoch) * weg);
        camera.lookAt(tisch.x, oben, tisch.z);
      }
      // Im schnellen Flug weitet sich das Blickfeld ein wenig (nicht in VR und nicht bei „weniger Bewegung“).
      if (camera instanceof PerspectiveCamera && xrSession === null) {
        const tempo = flug ? Math.max(0, Math.min(1, (flugTempo(flug.s, flug.ende) - 6) / 24)) : 0;
        const ziel = prefersReducedMotion() ? 0 : tempo * 10;
        const neu = weitwinkel.current + (ziel - weitwinkel.current) * (1 - Math.exp(-dt * 3));
        const wert = neu < 0.02 && ziel === 0 ? 0 : neu;
        if (wert !== weitwinkel.current) {
          camera.fov += wert - weitwinkel.current;
          weitwinkel.current = wert;
          camera.updateProjectionMatrix();
        }
      }
      const reiter = drache.ref.current.d;
      if (schlitten.lageRef.current.aktiv) {
        // Rennkamera: tief hinter dem Schlitten, mit wachsendem Tempo weiter Blickwinkel.
        const f = schlitten.lageRef.current.f;
        const hinten = schlittenOrt(schlitten.bahn, Math.max(0, f.s - 7), f.d * 0.55, 0);
        const bodenHinten = bahnFlaeche(schlitten.bahn, f.s - 7, f.d * 0.55).y;
        const ziel: [number, number, number] = [hinten.pos[0], Math.max(bodenHinten + 1.6, f.y + 2.6), hinten.pos[2]];
        const [vx0, vz0] = hinten.vor;
        if (f.s < 12) ziel[0] -= vx0 * 6, (ziel[2] -= vz0 * 6);
        const nah = camera.position.distanceToSquared(kameraZiel.set(...ziel)) < 900;
        camera.position.lerp(kameraZiel, nah ? 1 - Math.exp(-dt * 9) : 1);
        const vorn = schlittenOrt(schlitten.bahn, f.s + 9, f.d * 0.4, 0);
        camera.lookAt(vorn.pos[0], f.y + 0.2 + (bahnFlaeche(schlitten.bahn, f.s + 9, f.d * 0.4).y - bahnFlaeche(schlitten.bahn, f.s, f.d).y) * 0.7, vorn.pos[2]);
        if (camera instanceof PerspectiveCamera) {
          const fov = KAMERA_FOV + (prefersReducedMotion() ? 0 : Math.min(22, Math.max(0, f.v - 8) * 0.9));
          camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4));
          camera.updateProjectionMatrix();
        }
        warFov.current = true;
      } else if (!reiter && warFov.current && camera instanceof PerspectiveCamera) {
        warFov.current = false;
        camera.fov = KAMERA_FOV;
        camera.updateProjectionMatrix();
      }
      if (reiter) {
        // Drachenkamera: hinter dem Drachen, mit dem Tempo weiter weg und mit weiterem Blickwinkel.
        const schnell = reiter.luft ? Math.max(0, Math.min(1, (reiter.tempo - 18) / 40)) : 0;
        const weitZiel = (reiter.luft ? 12 + schnell * 5 : 11) * flugWeite(camera) + Math.max(0, abstand.current - ORBIT_DEFAULT);
        const nickZiel = reiter.luft ? Math.max(-1, Math.min(0.8, reiter.neigung * 0.75 + (reiter.zielNeigung - reiter.neigung) * 0.4)) - 0.22 : -s.pitch * 0.6 - 0.25;
        // In der Kurve bleibt die Kamera hinter dem Drachen und schaut nur ein Stück voraus.
        const kursZiel = reiter.luft ? reiter.yaw + Math.atan2(Math.sin(reiter.zielYaw - reiter.yaw), Math.cos(reiter.zielYaw - reiter.yaw)) * 0.3 : s.yaw - Math.PI;
        // Geglättet werden Richtung und Abstand, nicht der Ort: So fällt die Kamera auch bei hohem Tempo nicht zurück.
        let sicht = dracheSicht.current;
        if (sicht?.d !== reiter) sicht = dracheSicht.current = { d: reiter, kurs: kursZiel, nick: nickZiel, weit: weitZiel };
        sicht.kurs += Math.atan2(Math.sin(kursZiel - sicht.kurs), Math.cos(kursZiel - sicht.kurs)) * (1 - Math.exp(-dt * 7));
        sicht.nick += (nickZiel - sicht.nick) * (1 - Math.exp(-dt * 6));
        sicht.weit += (weitZiel - sicht.weit) * (1 - Math.exp(-dt * 3));
        const { kurs, nick, weit } = sicht;
        const [kx, kz] = [Math.sin(kurs), Math.cos(kurs)];
        const hx = reiter.x - kx * Math.cos(nick) * weit;
        const hz = reiter.z - kz * Math.cos(nick) * weit;
        camera.position.set(hx, Math.max(reiter.y + 3.4 - Math.sin(nick) * weit, dracheUmgebung.unter(hx, hz) + 1), hz);
        camera.lookAt(reiter.x + kx * 6, reiter.y + 2.4 + Math.sin(nick) * 6, reiter.z + kz * 6);
        if (camera instanceof PerspectiveCamera) {
          const fov = KAMERA_FOV + (prefersReducedMotion() ? 0 : schnell * 24);
          camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3));
          camera.updateProjectionMatrix();
        }
        warFov.current = true;
      }
      // Die eigene Figur steht dann nicht im Bild.
      const verdeckt = !amBall && !reiter && !schlitten.lageRef.current.aktiv && (kamera.hideFigure || Boolean(tisch));
      if (verdeckt !== ichAnsicht) setIchAnsicht(verdeckt);
      // In der Ich-Ansicht blickt die Figur dorthin, wohin man schaut.
      if (zoomRef.current === 0 && !flug && !amBall && !reiter && !schlitten.lageRef.current.aktiv) pose.current.yaw = s.yaw + Math.PI;
    }
    warInVr.current = xrSession !== null;
    const unter = !dort && xrSession === null && camera.position.y < WASSER_Y && welt.relief.y(camera.position.x, camera.position.z) < WASSER_Y;
    if (unter !== wasser.current.unter) {
      wasser.current.unter = unter;
      onUnterWasser(unter);
    }

    const transport = transportRef.current;
    if (transport) {
      const now = performance.now();
      // Neu verbunden (Betreten, Neuladen): Die Figur steht am Start, der Raum kennt vielleicht noch eine ferne Lage.
      if (gemeldetFuer.current !== transport) {
        gemeldetFuer.current = transport;
        meldeSprungBis.current = now + SPRUNG_MELDEN_MS;
      }
      if (clip !== lastClip.current || ((clip !== 'stehen' || !grounded) && now - lastSent.current > 100) || now - lastSent.current > 250) {
        lastSent.current = now;
        lastClip.current = clip;
        const flags = (mitmachen.fahrtRef.current ? WORLD_POSE_FLAG_SIT : 0) | (flug && !gelandet ? WORLD_POSE_FLAG_RIDE | WORLD_POSE_FLAG_SIT : 0) | (ritt ? WORLD_POSE_FLAG_DRAGON | WORLD_POSE_FLAG_SIT : 0) | (grounded ? WORLD_POSE_FLAG_GROUNDED : 0) | (sprint ? WORLD_POSE_FLAG_SPRINT : 0) | (performance.now() < meldeSprungBis.current ? WORLD_POSE_FLAG_TELEPORT : 0) | (sitz ? WORLD_POSE_FLAG_SIT : 0);
        // Am Turm sehen die anderen keinen Turm: Für sie bleibt die Figur unten auf dem Sockel.
        const amTurm = turm.lageRef.current.aktiv ? turm.lageRef.current.ich : null;
        const sockel = amTurm === null ? null : sockelVon(amTurm);
        const gesendet: AvatarPoseRefState['pos'] = sockel ? [sockel[0], welt.relief.y(sockel[0], sockel[1]) + SOCKEL_H, sockel[1]] : see.lageRef.current.reitet ? [pose.current.pos[0], GRUND_Y, pose.current.pos[2]] : pose.current.pos;
        transport.sendPose({ seat: 0, pos: gesendet, vel: pose.current.vel, yaw: pose.current.yaw, clip, flags, seq: 0 });
      }
      for (const [id, remote] of transport.sampleRemotePoses(Date.now())) {
        let ref = poseRefs.current.get(id);
        if (!ref) {
          ref = { current: { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
          poseRefs.current.set(id, ref);
        }
        // Schutz (Dorf-Regeln): in der Schutzblase durchsichtig, ihre Emotes entfallen; Ruhemodus nimmt Emotes aller Fremden.
        const darstellung = fremdeDarstellung({ distance: bubbleDistance(remote.pos, s.pos), blase: sozial.blase.current === true, ruhe: sozial.ruhe.current === true, versteckt: false });
        sozial.fade(id).current = darstellung.opacity;
        const emote = darstellung.emotes ? sozial.remoteEmotes.actionFor(id, Date.now()) : null;
        // Wer mit Flug-Merkmal kommt, sitzt auf einem Greif.
        const aufDrache = (remote.flags & WORLD_POSE_FLAG_DRAGON) === WORLD_POSE_FLAG_DRAGON;
        if (aufDrache) {
          const eben = Math.hypot(remote.vel[0], remote.vel[2]);
          const luft = !remote.grounded;
          const vorher = drachen.current.get(id);
          const dreh = vorher ? Math.atan2(Math.sin(remote.yaw - vorher.yaw), Math.cos(remote.yaw - vorher.yaw)) : 0;
          drachen.current.set(id, {
            x: remote.pos[0],
            y: remote.pos[1] - REITHOEHE,
            z: remote.pos[2],
            yaw: remote.yaw,
            neigung: luft ? Math.atan2(remote.vel[1], eben || 1) : 0,
            rolle: luft ? (vorher?.rolle ?? 0) * 0.9 - Math.max(-0.1, Math.min(0.1, dreh * 2)) : 0,
            luft,
            tempo: Math.hypot(eben, remote.vel[1]),
            wirbel: 0,
            schlag: 10,
          });
        } else if (drachen.current.delete(id)) sitze.current.delete(id);
        if (!aufDrache && (remote.flags & WORLD_POSE_FLAG_RIDE) !== 0) {
          flieger.current.set(id, { x: remote.pos[0], y: remote.pos[1] - REITHOEHE, z: remote.pos[2], yaw: remote.yaw, neigung: Math.atan2(remote.vel[1], Math.hypot(remote.vel[0], remote.vel[2]) || 1) * 0.6, fliegt: true });
        } else {
          flieger.current.delete(id);
          if (!aufDrache) sitze.current.delete(id);
        }
        // Wer sitzend (ohne Flug) auf der Bootsrunde ist, sitzt in einem Boot.
        if (imBoot(remote.pos, (remote.flags & WORLD_POSE_FLAG_SIT) !== 0 && (remote.flags & WORLD_POSE_FLAG_RIDE) === 0)) boote.current.set(id, { x: remote.pos[0], z: remote.pos[2], yaw: remote.yaw });
        else boote.current.delete(id);
        ref.current = { pos: remote.pos, vel: remote.vel, yaw: remote.yaw, grounded: remote.grounded, action: emote ?? remote.action, clip: remote.clip, sitz: sitze.current.get(id) ?? null };
      }
    }
    // Nahbereich: welche fremden Figuren (und Begleiter) gezeichnet werden.
    const jetzt = performance.now();
    if (jetzt - naeheAt.current > 500) {
      naeheAt.current = jetzt;
      // Gegangene nehmen ihren Greif mit.
      for (const map of [flieger.current, drachen.current, boote.current, sitze.current]) for (const id of map.keys()) if (id !== 'ich' && !remotes.some((r) => r.id === id)) map.delete(id);
      const nahe = remotes
        .map((r) => {
          const p = poseRefs.current.get(r.id)?.current.pos;
          return { id: r.id, d: p ? Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]) : Infinity };
        })
        .filter((e) => e.d <= FREMDE_REICHWEITE)
        .sort((a, b) => a.d - b.d)
        .slice(0, FREMDE_FIGUREN_MAX);
      const ids = nahe.map((e) => e.id).sort().join('|') + '#' + nahe.slice(0, FREMDE_BEGLEITER_MAX).map((e) => e.id).sort().join('|');
      if (ids !== naehe.ids) setNaehe({ ids, fig: new Set(nahe.map((e) => e.id)), pet: new Set(nahe.slice(0, FREMDE_BEGLEITER_MAX).map((e) => e.id)) });
    }
    // Minikarte: höchstens viermal je Sekunde neue Punkte.
    if (jetzt - mapAt.current > 250) {
      mapAt.current = jetzt;
      const andere: [number, number][] = [];
      const party: [number, number][] = [];
      for (const r of remotes) {
        const p = poseRefs.current.get(r.id)?.current.pos;
        if (p) (sozial.partyRef.current.has(r.id) ? party : andere).push([p[0], p[2]]);
      }
      onMap([s.pos[0], s.pos[2]], andere, party, s.yaw);
    }
    // Nach der Physik (-2), vor Figur und Kamera (0): sonst zeigen diese den Stand des vorigen Bildes.
  }, -1);

  return (
    <>
      {/* Die Stadt ruht unsichtbar, solange man in einer Nebenwelt ist. */}
      <group visible={!neben}>
      {werkInhalt}
      {welt.auftraege && (
        <Auftraege
          auftraege={welt.auftraege}
          boden={boden}
          fokus={auftragFokus}
          onMeldung={onMeldung}
          onFertig={(q) => {
            meldeAuftrag(q);
            const [p, art] = [q.s[q.s.length - 1]!, q.w];
            if (art) setBelohnung((b) => [...b.filter((e) => e.id !== q.id), { id: q.id, a: art, p: [p[0], p[1], p[2]], r: WIRKUNGEN[art].radius[0] }]);
          }}
        />
      )}
      <Wesen wesen={welt.wesen ?? KEINE_WESEN} zierde={zierWesen} umgebung={umgebung} boden={boden} fokus={atmoFokus} reagiert={!vr.presenting} />
      <Tiere raum={tiere} fokus={atmoFokus} handy={wenig} />
      <FlussWasser schlicht={vr.presenting || sparsam} />
      <Gondelbahn seil={schlitten.seil} lageRef={schlitten.lageRef} />
      <Schlittenbahn bahn={schlitten.bahn} lageRef={schlitten.lageRef} boden={welt.relief.y} vr={vr.presenting} />
      <Parcours
        physikRef={physikRef}
        pushRef={pushRef}
        apiRef={parcours.apiRef}
        vr={vr.presenting}
        gefunden={parcours.gefunden}
        onMutschel={parcours.onMutschel}
        onPlatten={setPlattenWeg}
        onStand={parcours.onStand}
        onEreignis={(e, spur) => {
          // Zurück zum Rastplatz läuft wie eine Schnellreise, damit die Mitspieler den Sprung richtig lesen.
          if (e.art === 'sturz') warpRef.current?.(e.ziel[0], e.ziel[2], undefined, e.ziel[1]);
          parcours.onEreignis(e, spur);
        }}
      />
      <Suspense fallback={null}>
        <Golf
          apiRef={golf.apiRef}
          lage={golfLage}
          deko={golfDeko}
          hoehe={welt.relief.y}
          figur={state}
          zoomRef={zoomRef}
          warp={(x, z, yaw, y) => {
            golfSprung.current = true;
            warpRef.current?.(x, z, yaw, y);
            golfSprung.current = false;
          }}
          poseOf={sozial.poseOf}
          vr={vr.presenting}
          spec={spec}
          outline={Boolean(kontur)}
          specOf={specOf}
          onSteht={onAmAbschlag}
          {...(onSound ? { onSound } : {})}
          onStand={golf.onStand}
          onSchlag={golf.onSchlag}
          onAusgang={golf.onAusgang}
        />
      </Suspense>
      <Ruebenacker partie={acker.partie} hoehe={welt.relief.y} figur={state} vr={vr.presenting} onNah={acker.setNah} onWeg={acker.ende} onHase={acker.zieh ? (hare) => acker.zieh?.({ type: 'hop', hare }) : undefined} />
      <Turm y={welt.relief.y} lageRef={turm.lageRef} />
      <Stausee y={welt.relief.y} lageRef={see.lageRef} nebelEnde={sicht.nebel[1]} schlicht={vr.presenting || sparsam} />
      <Gelaende relief={welt.relief} focusRef={stadtFokus} weite={gelaendeWeite} detail={!vr.presenting} />
      {!vr.presenting && <Trauf relief={welt.relief} />}
      {zierat && <Grasnarbe relief={welt.relief} focusRef={stadtFokus} belegt={grasBelegt} weite={grafik.stufe >= 4 ? 48 : 34} />}
      <Suspense fallback={null}>
        <OrteZeichnung relief={welt.relief} tag={tag} schilder={schilder} />
        <RathausInnen vr={vr.presenting} focusRef={stadtFokus} />
        {mitmachen.gasthof && (
          <>
            <KenneyMerged placements={vrGasthof} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} />
            <Gaeste gasthof={mitmachen.gasthof} fest={mitmachen.fest} weit={vr.presenting ? 22 : undefined} />
            {mitmachen.fest && <Konfetti x={mitmachen.gasthof.x + 6} y={mitmachen.gasthof.y} z={mitmachen.gasthof.z} />}
          </>
        )}
        {muehlenBau && story && (
          <>
            {!vr.presenting && <KenneyMerged placements={muehlenBau.teile} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} />}
            <MuehleZeichnung muehle={muehlenBau} offen={story.offen} gans={story.gans} figuren={story.figuren} ziele={story.ziele} vr={vr.presenting} />
          </>
        )}
        {marktBau && marktStory && <MarktZeichnung markt={marktBau} ziele={marktStory.ziele} vr={vr.presenting} />}
        {glockenBau && glockeStory && <GlockeZeichnung ort={glockenBau} ziele={glockeStory.ziele} schuppen={glockeStory.schuppen} gefunden={glockeStory.gefunden} vr={vr.presenting} />}
        {auftraege.map((a) => (
          <AuftragZeichnung key={a.bau.daten.id} bau={a.bau} erledigt={a.anbindung.tat} lage={a.lage} zeichen={a.anbindung.zeichen} figur={state} vr={vr.presenting} />
        ))}
        {auftraege.map((a) => a.anbindung.fest && <FestSchmuck key="fest-schmuck" welt={welt} bild={a.anbindung.fest} />)}
        {froschBau && froschStory && <FroschZeichnung ort={froschBau} hoehe={welt.relief.y} ziele={froschStory.ziele} vr={vr.presenting} />}
        {tore.tore.map((t) => (
          <TorOeffnung key={t.welt} welt={t.welt} x={t.x} y={welt.relief.y(t.x, t.z)} z={t.z} drehung={t.drehung} />
        ))}
        <KenneyMerged placements={felsFerne} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={sicht.fern} />
        <KenneyMerged placements={felsRest} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} detail={!vr.presenting} blenden={FERNSICHT && !vr.presenting} />
        {!vr.presenting && <KenneyMerged placements={felsOrte} cellSize={ORTS_ZELLE} focusRef={stadtFokus} maxDistance={orteSicht} outline={kontur} detail blenden={FERNSICHT} />}
        {FERNSICHT && !vr.presenting && <Silhouetten schichten={fernSchichten} focusRef={stadtFokus} stimmung={welt.stimmung} />}
        {handy && (
          <>
            <KenneyMerged placements={handy.klein} cellSize={HANDY_SICHT.zelleKlein} focusRef={stadtFokus} maxDistance={klein.klein} />
            <KenneyMerged placements={handy.baumNah} cellSize={HANDY_SICHT.zelleBaum} focusRef={stadtFokus} maxDistance={klein.baum} />
            <KenneyMerged placements={handy.baumFern} cellSize={HANDY_SICHT.zelleBaumFern} focusRef={stadtFokus} maxDistance={sicht.nah} />
          </>
        )}
        <KenneyMerged placements={felsAue} detail={!vr.presenting} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.aue} />
        {!handy && <KenneyMerged placements={felsGross} detail={!vr.presenting} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} />}
        {/* Eigene Grenze: Lädt hier ein neues Modell, blinkt die Stadt nicht weg. */}
        <Suspense fallback={null}>
          <FernLand kacheln={fernKacheln} focusRef={stadtFokus} gross={fernWeite.gross} klein={fernWeite.klein} zelleKlein={wenig ? HANDY_FERN.zelleKlein : sicht.zelleAue} duenn={wenig} />
        </Suspense>
        <KenneyMerged placements={FELS_HAENGE} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={fernWeite.gross} />
        <KenneyMerged placements={FELS_URWALD} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={fernWeite.gross} />
        <Nebelschwaden />
        {!neben && !vr.presenting && !sparsam && <Bodennebel relief={welt.relief} fokus={atmoFokus} schwaden={amHandy ? 9 : 28} />}
        <Flugsand fokus={atmoFokus} anzahl={wenig ? 60 : 160} />
        {damm.length > 0 && <KenneyMerged placements={damm} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.aue} />}
        {plaetze.rutsche && <Rutschbahn rutsche={plaetze.rutsche} />}
        {tables && !vr.presenting && <TischGaeste welt={welt} tische={TISCHE} watched={tables.watched} fern={fern} blickRef={blickRef} />}
        {onLadeschritt && <StadtFertig onLadeschritt={onLadeschritt} />}
      </Suspense>
      </group>
      <Atmosphaere
        schatten={zierat}
        stimmung={neben ? STIMMUNG_TAG : welt.stimmung}
        wirkungen={neben ? neben.wirkungen : schauer ? [...(wirkungen ?? []), SCHAUER] : festWirkungen}
        niederschlag={schauer ? (wenig ? 0.25 : 0.45) : 1}
        zierde={neben ? undefined : zierWirkungen}
        landschaften={neben ? nebenLandschaft : landschaften}
        fokus={atmoFokus}
        nebel={sicht.nebel}
        wolken={!neben}
        grundWetter={neben ? undefined : STADT_WETTER}
        onKlang={onKlang}
      />
      <Drachen drachen={drachen} sitze={sitze} schlicht={vr.presenting || wenig} />
      {!wenig && <Fahrtwind flieger={drachen} farbe={() => (drache.ref.current.d && dracheImRausch(drache.ref.current.d) ? '#8fd8ff' : '#ffffff')} />}
      {!neben && <Greife horste={greif.horste} flieger={flieger} sitze={sitze} boden={(x, z) => standHoehe(welt.relief, x, z)} spieler={() => state.current.pos} schlicht={vr.presenting || wenig} brille={vr.presenting} />}
      {!neben && !vr.presenting && !prefersReducedMotion() && <Fahrtwind flieger={flieger} />}
      {!neben && <Feldflur welt={welt} parzellen={feld.parzellen} eigene={feld.eigene} beete={feld.beete} nachbarn={feld.nachbarn} zaeune={!vr.presenting} />}
      {!neben && <Boote runde={mitmachen.runde} boote={boote} />}
      {!neben && <Stempelstellen stellen={mitmachen.stellen} gesammelt={mitmachen.gesammelt} weit={vr.presenting ? 22 : undefined} />}
      <WorldPhysics paused={drache.stand !== null || greif.fliegt || mitmachen.faehrt || turm.aktiv} options={physikOptions} inputRef={eingabeRef} stateRef={physikRef} viewRef={viewPosRef} teleportRef={teleportRef} incomingPushRef={pushRef} platformClockRef={uhrRef} disabledColliderIds={plattenWeg} />
      {neben && (
        <>
          <NebenweltZeichnung welt={neben} focusRef={figurFokus} />
          <Wesen wesen={KEINE_WESEN} zierde={neben.wesen} umgebung={nebenUmgebung!} boden={FLACH} fokus={atmoFokus} reagiert={!vr.presenting} />
          <Suspense fallback={null}>
            <TorOeffnung welt={neben.id} x={neben.ausgang[0]} y={0} z={neben.ausgang[1]} drehung={180} drinnen />
          </Suspense>
        </>
      )}
      <Suspense fallback={null}>
        {/* In VR steht der Kopf in der eigenen Figur: dort wird sie nicht gezeichnet (andere sehen sie weiter). */}
        {!vr.presenting && <AvatarRig3D spec={spec} poseRef={{ get current() { return pose.current; } } as RefObject<AvatarPoseRefState>} quality="einfach" showPet={!golf.spielt && !acker.partie && !(fuehrt && marke)} hidePerson={ichAnsicht || amAbschlag.has('')} outline={Boolean(kontur)} />}
        {remotes.filter((r) => naehe.fig.has(r.id) && !schlitten.mitfahrer.includes(r.id)).map((r) => {
          let ref = poseRefs.current.get(r.id);
          if (!ref) {
            ref = { current: { pos: [SPAWN[0], 0, SPAWN[1]], vel: [0, 0, 0], yaw: 0, grounded: true, action: null, clip: 'stehen' } };
            poseRefs.current.set(r.id, ref);
          }
          return <AvatarRig3D key={r.id} spec={r.spec} poseRef={ref} quality="einfach" showPet={naehe.pet.has(r.id) && r.spec.pet.kind !== 'keins'} hidePerson={amAbschlag.has(r.id)} outline={Boolean(kontur)} seed={seedOf(r.id)} fadeRef={sozial.fade(r.id)} />;
        })}
        <ZeigeMarken marks={sozial.marks} />
        <ZielMarke welt={welt} marke={marke} figur={state} hoehe={boden} onDa={onDa} />
        {!neben && <AuskunftFigur welt={welt} figur={state} />}
        {fuehrt && marke && <Lotse welt={welt} spec={spec} marke={marke} figur={state} outline={Boolean(kontur)} />}
        <SprechblasenSchicht bubbles={sozial.bubbles} poseOf={sozial.poseOf} ownId={sozial.ownId} hiddenRef={NIEMAND_REF} calmRef={sozial.ruhe} overlayRef={sozial.bubbleOverlay} liftRef={sozial.namenHoehe} />
        <XrBubbles bubbles={sozial.bubbles} poseOf={sozial.poseOf} ownId={sozial.ownId} hiddenRef={NIEMAND_REF} calmRef={sozial.ruhe} />
        <MitspielerNamen
          members={remotes.map((r) => ({ id: r.id, name: sozial.namesRef.current.get(r.id) ?? '' }))}
          getPoseRef={(id) => poseRefs.current.get(id) ?? { current: null }}
          selfPoseRef={sozial.ownPoseRef}
        />
      </Suspense>
    </>
  );
}

/**
 * Steht als Letztes in der Suspense-Grenze der Stadt, läuft also erst, wenn deren Modelle da sind. Meldet `fertig`,
 * sobald alle Kenney-Schichten ihre Netze gebaut haben und danach ein paar Bilder gezeichnet wurden.
 */
function StadtFertig({ onLadeschritt }: { onLadeschritt: (schritt: 'bauen' | 'fertig') => void }) {
  const ruhig = useRef(0);
  useFrame(() => {
    if (ruhig.current < 0) return;
    ruhig.current = kenneyImBau() === 0 ? ruhig.current + 1 : 0;
    if (ruhig.current < 4) return;
    ruhig.current = -1;
    onLadeschritt('fertig');
  });
  return null;
}

interface PanelRueckrufe {
  portals?: MutschelbachWorldViewProps['portals'];
  onUsePortal?: MutschelbachWorldViewProps['onUsePortal'];
  tableStatus?: MutschelbachWorldViewProps['tableStatus'];
  onSitAtTable?: MutschelbachWorldViewProps['onSitAtTable'];
  tables?: MutschelbachWorldViewProps['tables'];
  onBlick?: (ortId: string) => void;
  placeInfo?: MutschelbachWorldViewProps['placeInfo'];
  onPlaceAction?: MutschelbachWorldViewProps['onPlaceAction'];
  onOpenGame?: MutschelbachWorldViewProps['onOpenGame'];
}

interface PanelModell {
  titel: string;
  untertitel?: string;
  text?: string;
  /** `bleibt`: die Aktion bleibt in der Welt. */
  buttons: { label: string; run: () => void; bleibt?: boolean }[];
}

const TISCH_KNOPF = { join: 'Platz nehmen', new: 'Tisch eröffnen', watch: 'Zuschauen' } as const;

/** Was das Panel in der Nähe eines Ortes zeigt: Name, Text und Knöpfe; der erste Knopf gehört zu E und Controller A. */
export function panelFor(o: Ort, r: PanelRueckrufe): PanelModell {
  if (o.art === 'tisch') {
    const gameId = r.tables?.game(o.id) ?? tischSpiel(o);
    const spiel = TISCH_SPIELE.find((s) => s.id === gameId);
    const titel = spiel?.name ?? o.name;
    const untertitel = `${o.name}${spiel ? ` (${spiel.min === spiel.max ? `${spiel.min} Spieler` : `${spiel.min}–${spiel.max} Spieler`})` : ''}`;
    const status = r.tableStatus?.(gameId, o.id) ?? null;
    if (!r.tableStatus || !status) {
      return { titel, untertitel, buttons: r.onOpenGame ? [{ label: 'Spielen', run: () => r.onOpenGame?.(gameId, 'local') }] : [] };
    }
    const sitzen = { label: TISCH_KNOPF[status.action], run: () => r.onSitAtTable?.(gameId, o.id) };
    const schauen = r.tables?.watched?.ortId === o.id ? [{ label: 'Auf den Tisch schauen', run: () => r.onBlick?.(o.id), bleibt: true }] : [];
    const anderswo = status.action === 'new' ? r.tables?.elsewhere?.(gameId, o.id) : null;
    return {
      titel,
      untertitel,
      text: status.text,
      // Läuft eine Partie, kommt zuerst der Blick aufs Brett (E, Controller A), dann der Weg zur Partie.
      buttons: status.action === 'watch' ? [...schauen, { ...sitzen, label: schauen.length > 0 ? 'Zur Partie' : sitzen.label }] : [sitzen, ...schauen, ...(anderswo ? [anderswo] : [])],
    };
  }
  if (o.art === 'portal') {
    const p = r.portals?.find((x) => x.id === o.ziel);
    if (!p) return { titel: o.name, text: 'Dieses Portal ist noch verschlossen.', buttons: [] };
    return { titel: `${p.symbol} ${p.name}`.trim(), text: p.text, buttons: [{ label: 'Hindurchgehen', run: () => r.onUsePortal?.(o.ziel), ...(o.ziel === 'minigolf' ? { bleibt: true } : {}) }] };
  }
  const info = r.placeInfo?.(o.ort) ?? null;
  return {
    titel: o.name,
    text: info?.text,
    buttons: (info?.actions ?? []).map((a) => ({ label: a.label, run: () => r.onPlaceAction?.(o.ort, a.id) })),
  };
}

const TOR_PANEL: Record<NebenweltId, { hinein: [titel: string, text: string, knopf: string]; zurueck: [string, string, string] }> = {
  hoehlen: {
    hinein: ['Albhöhlen', 'Hinter dem Felsentor liegt eine Tropfsteinhöhle mit Fledermäusen, Kristallen und einem See.', 'Hineingehen'],
    zurueck: ['Höhlenausgang', 'Hier geht es zurück ans Tageslicht.', 'Hinausgehen'],
  },
  miniatur: {
    hinein: ['Schrumpftor', 'Wer hindurchgeht, wird so klein wie ein Käfer. Zurück geht es durch dasselbe Tor.', 'Schrumpfen'],
    zurueck: ['Wachstumstor', 'Hier wirst du wieder so groß wie vorher.', 'Wieder groß werden'],
  },
};

/** Fenster an den Toren der Nebenwelten (#2258). */
export function torPanelFor(tor: Pick<TorNah, 'welt' | 'drinnen'>, run: () => void): PanelModell {
  const [titel, text, label] = TOR_PANEL[tor.welt][tor.drinnen ? 'zurueck' : 'hinein'];
  return { titel, text, buttons: [{ label, run, bleibt: true }] };
}

interface AuenPanelRueckrufe {
  holz: boolean;
  stufe: number;
  onOpenGame?: MutschelbachWorldViewProps['onOpenGame'];
  nimmHolz: () => void;
  legeHolz: () => void;
}

/** Fenster an den Orten der Echaz-Auen (#2254). */
export function auenPanelFor(id: AuenOrtId, r: AuenPanelRueckrufe): PanelModell {
  const voll = r.stufe >= DAMM_STUFEN;
  if (id === 'brueckenhaus') {
    return {
      titel: 'Brückenhaus',
      text: 'Willkommen in den Echaz-Auen. Westlich der Brücke: Seerosen, Otterrutsche und ganz hinten der Biberdamm. Östlich: der Entensteg mit dem Boot. Nach Süden führt der Albweg über den Pass bis in die Savanne.',
      buttons: [],
    };
  }
  if (id === 'otterrutsche') return { titel: 'Otterrutsche', text: 'Lauf auf die Bahn und rutsch ins tiefe Wasser.', buttons: [] };
  if (id === 'seerosen') return { titel: 'Seerosen', text: 'Spring von Blatt zu Blatt bis ans andere Ufer. Wer hineinfällt, schwimmt einfach.', buttons: [] };
  if (id === 'entensteg') {
    return {
      titel: 'Entensteg',
      text: 'Am Tisch auf dem Steg treffen sich die Enten.',
      buttons: r.onOpenGame ? [{ label: 'Enten-Rallye spielen', run: () => r.onOpenGame?.('duck-rally', 'local') }] : [],
    };
  }
  const stand = `Damm: ${r.stufe} von ${DAMM_STUFEN} Stämmen.`;
  if (id === 'holzstapel') {
    return {
      titel: 'Holzstapel',
      text: voll ? 'Der Damm ist fertig.' : r.holz ? 'Du trägst schon einen Stamm. Bring ihn flussabwärts zum Damm.' : stand,
      buttons: voll || r.holz ? [] : [{ label: 'Stamm nehmen', run: r.nimmHolz, bleibt: true }],
    };
  }
  return {
    titel: 'Biberdamm',
    text: voll ? 'Fertig! Danke fürs Helfen.' : `${stand} ${r.holz ? '' : 'Holz liegt am Stapel oben am Ufer.'}`.trim(),
    buttons: !voll && r.holz ? [{ label: 'Stamm einbauen', run: r.legeHolz, bleibt: true }] : [],
  };
}

export function MutschelbachWorldView({ playerFigure, roomState, connection, iceServerUrl, forceFallback, onBack, onSound, onSoundLoop, onSoundPreload, onOpenGame, portals, onUsePortal, tableStatus, onSitAtTable, tables, placeInfo, onPlaceAction, feld, arrival, overlayOpen, people, menuExtra, chatSlot, onEditCity, onPickFigure, onJoinRoom, onCreateRoom, onCopyRoom, onLeaveRoom, roomBusy, copied, muehle: story, markt: marktStory, glocke: glockeStory, auen: froschStory, auftraege: anbindungen, onPlaceMusic, turmOnline, werk, onLadeschritt, onStauseeFlach, onMinispiel }: MutschelbachWorldViewProps) {
  const [near, setNear] = useState<Ort | null>(null);
  const device = useInputDevice();
  const pushRef = useRef<(text: string, tone: 'info') => void>(() => {});
  const stageRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(stageRef);
  const useKey = useRef<(() => void) | null>(null);
  const zoomRef = useRef(ORBIT_DEFAULT);
  const [district, setDistrict] = useState('Markt');
  const [klangOrt, setKlangOrt] = useState<string | null>(null);
  const [imWasser, setImWasser] = useState(false);
  const [unterWasser, setUnterWasser] = useState(false);
  const acker = useRuebenacker();
  const [golfSpielt, setGolfSpielt] = useState(false);
  // Im Glockenlauf zeigt das HUD „Ducken“.
  const [imParcours, setImParcours] = useState(false);
  const modus = golfSpielt ? 'golf' : imWasser ? 'schwimmen' : imParcours ? 'parcours' : 'laufen';
  const overlayRef = useRef(false);
  overlayRef.current = Boolean(overlayOpen);
  const werkStart = werk?.start;
  const start = useMemo(() => {
    if (werkStart) return { ...werkStart };
    // Aus dem Quest-Buch: vor der Mühle ankommen, mit Blick nach Osten auf sie.
    const vorMuehle = arrival === MUEHLE_ANKUNFT ? baueMuehle(holeSpielWelt())?.ankunft : null;
    if (vorMuehle) return { x: vorMuehle[0], z: vorMuehle[1], yaw: -Math.PI / 2 };
    if (arrival === GLOCKE_ANKUNFT) return { x: GLOCKE_START[0], z: GLOCKE_START[1], yaw: GLOCKE_START[2] };
    if (arrival === FROSCH_ANKUNFT) return { x: FROSCH_START[0], z: FROSCH_START[1], yaw: FROSCH_START[2] };
    const auftrag = arrival ? auftragMitId(arrival) : undefined;
    if (auftrag) return { x: auftrag.ankunft[0], z: auftrag.ankunft[1], yaw: auftrag.ankunft[2] };
    if (arrival === MARKT_ANKUNFT) return { x: MARKT_START[0], z: MARKT_START[1], yaw: MARKT_START[2] };
    // Von der Spielseite Turmbau: auf die Dammkrone, das Fenster zur Runde geht gleich auf.
    if (arrival === 'stausee') return { x: SEE_START.x, z: SEE_START.z, yaw: SEE_START.yaw };
    // Aus einem Link („Hin da“ unter „Was ist neu?“): Turmplatz oder ein Ziel der Schnellreise.
    const link = arrival && (arrival === 'turmplatz' || arrival === 'ruebenacker' || arrival.startsWith('reise-')) ? linkAnkunft(holeSpielWelt(), arrival) : null;
    if (link) return { x: link.x, z: link.z, yaw: link.yaw };
    // Zurück vom Hof: am Schild der eigenen Parzelle, die Beete vor sich. Weiter nördlich stünde die Kamera in der Mauer.
    if (arrival === 'feldflur') {
      const p = PARZELLEN[0]!;
      return { x: p.x, z: p.z - FELDFLUR.tiefe / 2 + 0.5, yaw: Math.PI };
    }
    const g = arrival ? /^golf-(\d)$/.exec(arrival) : null;
    if (g) return g[1] === '1' ? PARK_START : abschlagPlatz(Number(g[1]));
    const n = arrival ? nebenAnkunft(arrival) : null;
    if (n) return { x: n.x, z: n.z, yaw: Math.atan2(n.x - n.ziel[0], n.z - n.ziel[1]) };
    const a = arrival ? ankunftVon(arrival) : null;
    const o = arrival ? ortMitId(arrival) : null;
    if (!a || !o) return { x: SPAWN[0], z: SPAWN[1], yaw: Math.PI };
    // Die Figur blickt zum Ort: die Kamera steht hinter ihr, `yaw` zeigt von der Figur zur Kamera.
    return { x: a[0], z: a[1], yaw: Math.atan2(a[0] - o.x, a[1] - o.z) };
  }, [arrival, werkStart]);
  const [bank, setBank] = useState<Sitzplatz | null>(null);
  const [sitzt, setSitzt] = useState(false);
  const sitzRef = useRef<Sitzplatz | null>(null);
  const aufstehen = useCallback(() => {
    if (!sitzRef.current) return;
    sitzRef.current = null;
    setSitzt(false);
  }, []);
  const hinsetzen = (platz: Sitzplatz) => {
    sitzRef.current = platz;
    manager.stopAutoRun();
    setSitzt(true);
    setBank(null);
  };
  const [blick, setBlick] = useState<string | null>(null);
  const blickRef = useRef<string | null>(null);
  blickRef.current = blick;
  const blickEnde = useCallback(() => setBlick(null), []);
  // Trennt die Web-App die Runde (weggegangen, Partie weg), endet auch der Blick.
  const gezeigt = tables?.watched?.ortId ?? null;
  useEffect(() => {
    setBlick((b) => (b && b !== gezeigt ? null : b));
  }, [gezeigt]);
  // Orte in den Auen (#2254). Der Biberdamm zählt nur bis zum Verlassen der Welt: nichts wird gespeichert.
  const [auenOrt, setAuenOrt] = useState<AuenOrtId | null>(null);
  const [holz, setHolz] = useState(false);
  const [dammStufe, setDammStufe] = useState(0);
  // Tore zu den Nebenwelten (#2258).
  const [tor, setTor] = useState<TorNah | null>(null);
  const [neben, setNebenId] = useState<NebenweltId | null>(() => nebenweltAn(start.x, start.z)?.id ?? null);
  // Bank geht vor nichts: Orte (Tische, Portale) haben Vorrang, sitzend gibt es nur „Aufstehen“.
  const bankPanel: PanelModell | null = sitzt
    ? { titel: 'Bank', buttons: [{ label: 'Aufstehen', run: aufstehen }] }
    : !near && bank
      ? { titel: 'Bank', buttons: [{ label: 'Hinsetzen', run: () => hinsetzen(bank) }] }
      : null;
  const blickPanel: PanelModell | null = blick
    ? { titel: 'Blick auf den Tisch', text: 'Umsehen dreht um das Brett, das Mausrad holt näher heran.', buttons: [{ label: 'Zurück', run: blickEnde, bleibt: true }] }
    : null;
  const auenPanel = auenOrt
    ? auenPanelFor(auenOrt, {
        holz,
        stufe: dammStufe,
        onOpenGame,
        nimmHolz: () => setHolz(true),
        legeHolz: () => {
          setHolz(false);
          setDammStufe((n) => Math.min(DAMM_STUFEN, n + 1));
          if (dammStufe + 1 === DAMM_STUFEN) pushRef.current('Der Biberdamm ist fertig. Die Biber freuen sich!', 'info');
        },
      })
    : null;
  // Orte der Stadt und Bänke gehen vor den Orten in den Auen.
  const vrStore = useMemo<WorldVrStore>(() => createWorldVrStore(), []);
  const vrSupported = useWorldVrSupported();
  const vrPresenting = useWorldVrPresenting(vrStore);
  // --- Greifenreisen (#2409): nichts wird gespeichert. ---
  // Selbst gewähltes Ziel (Karte, Wegweiser oder Weltmenü); gilt nur für diesen Besuch.
  const [marke, setMarke] = useState<Marke | null>(null);
  const [fuehrt, setFuehrt] = useState(false);
  // Ohne Ziel gibt es nichts zu führen.
  useEffect(() => {
    if (!marke) setFuehrt(false);
  }, [marke]);
  /** Stand des Gesprächs an der Auskunft. */
  const [frage, setFrage] = useState<{ gruppe: Gruppe; seite: number; ziel?: WegZiel } | null>(null);
  const zielErreicht = useCallback((name: string) => {
    setMarke(null);
    pushRef.current(`Du bist da: ${name}`, 'info');
  }, []);
  const [figuren, setFiguren] = useState<{ eigen: readonly [number, number]; andere: readonly (readonly [number, number])[]; party: readonly (readonly [number, number])[]; yaw: number }>(() => ({ eigen: [SPAWN[0], SPAWN[1]], andere: [], party: [], yaw: 0 }));
  const onMap = useCallback((eigen: readonly [number, number], andere: readonly (readonly [number, number])[], party: readonly (readonly [number, number])[], yaw: number) => setFiguren({ eigen, andere, party, yaw }), []);
  const flugRef = useRef<Flug | null>(null);
  const [flug, setFlug] = useState<{ ziel: string; halt: string } | null>(null);
  const [horst, setHorst] = useState<Horst | null>(null);
  const [flugkarte, setFlugkarte] = useState<string | null>(null);
  const flugMelden = () => {
    const f = flugRef.current;
    setFlug(f ? { ziel: f.ziel, halt: naechsterHalt(f).id } : null);
  };
  const flugEnde = useCallback((ziel: string | null) => {
    setFlug(null);
    if (ziel) pushRef.current(`Gelandet: ${greifStation(ziel)!.name}`, 'info');
  }, []);
  // Die Stadt ändert sich, während man in ihr ist (gemeinsame Baustelle, #2116).
  const stadtStand = useSyncExternalStore(abonniereWelt, weltStand, weltStand);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const welt = useMemo(() => holeSpielWelt(), [stadtStand]);
  const weltRef = useRef(welt);
  weltRef.current = welt;
  const gastAus = useMemo(() => baueGasthof(welt), [welt]);
  const stellen = useMemo(() => stempelStellen(welt), [welt]);
  const parzellen = useMemo(() => freieParzellen(welt), [welt]);
  // Felder der anderen nur in geschlossenen Runden (privater Raum, Klassenstadt), nie in der öffentlichen Stadt.
  const feldRunde = Boolean(feld && roomState?.room && !roomState.room.dorf && !roomState.room.tavern && roomState.room.voiceOff !== 'public');
  // Aus der ungefilterten Liste, damit „Ausblenden“ die Verteilung nicht verschiebt.
  const feldMitglieder = feldRunde ? (connection?.getState().room?.members ?? []).map((m) => m.id) : [];
  const verteilung = parzellenVerteilung(parzellen, feldMitglieder, roomState?.you ?? null);
  const eigeneParzelle = feld ? verteilung.eigene : null;
  const [fremdeFelder, setFremdeFelder] = useState<ReadonlyMap<string, readonly number[]>>(new Map());
  const nachbarn: Nachbarfeld[] = !feldRunde
    ? []
    : (roomState?.room?.members ?? []).flatMap((m) => {
        const parzelle = verteilung.von.get(m.id);
        const codes = fremdeFelder.get(m.id);
        return m.id !== roomState?.you && m.connected && parzelle && codes ? [{ id: m.id, name: m.name, parzelle, codes }] : [];
      });
  const [beiNachbar, setBeiNachbar] = useState<string | null>(null);
  // Zurück vom Hof in einer Runde: Die eigene Parzelle steht erst fest, wenn der Raum da ist. Dann einmal dorthin.
  const beimEigenen = useRef(false);
  useEffect(() => {
    if (arrival !== 'feldflur' || beimEigenen.current || !feldRunde || !eigeneParzelle || !warpRef.current) return;
    beimEigenen.current = true;
    if (eigeneParzelle.nr !== PARZELLEN[0]!.nr) warpRef.current(eigeneParzelle.x, eigeneParzelle.z - FELDFLUR.tiefe / 2 + 0.5, Math.PI);
  });
  const runde = useMemo(() => bootsRunde(welt, auenOrte(welt).orte.some((o) => o.id === 'entensteg')), [welt]);
  const muehlenBau = useMemo(() => baueMuehle(welt), [welt]);
  const marktBau = useMemo(() => baueMarktOrt(welt), [welt]);
  const glockenBau = useMemo(() => glockenOrt(welt), [welt]);
  const froschBau = useMemo(() => froschOrt(welt), [welt]);
  // --- Aufträge (#2452): Was man trägt, gilt nur für diesen Besuch; gemeldet werden nur erledigte Teile. ---
  const auftragsBauten = useMemo(() => new Map([...AUFTRAEGE, ...FEST_AUFTRAEGE].map((d) => [d.id, auftragsBau(welt, d)])), [welt]);
  const [lagen, setLagen] = useState<Readonly<Record<string, Lage>>>({});
  const auftraege = useMemo(
    () =>
      (anbindungen ?? []).flatMap((anbindung) => {
        const bau = auftragsBauten.get(anbindung.id);
        return bau ? [{ bau, anbindung, lage: (anbindung.tat && lagen[anbindung.id]) || LEERE_LAGE }] : [];
      }),
    [anbindungen, auftragsBauten, lagen],
  );
  // Kein Platz in der Stadt: Die App erfährt es, und das Quest-Buch bietet einen Weg ohne die Welt.
  useEffect(() => {
    for (const anbindung of anbindungen ?? []) if (anbindung.tat && auftragsBauten.get(anbindung.id) === null) anbindung.onOhneOrt();
  }, [anbindungen, auftragsBauten]);
  // Ein vorhandenes System (Boot, Glockenlauf, Minigolf) meldet etwas: Wer darauf wartet, hakt den Teil ab.
  const externRef = useRef<(ereignis: ExternEreignis) => void>(() => {});
  externRef.current = (ereignis) => {
    for (const a of auftraege) {
      if (!a.anbindung.tat) continue;
      const r = externerTeil(a.bau.daten, new Set(a.anbindung.tat), ereignis);
      if (!r) continue;
      a.anbindung.onTeil(r.teil);
      pushRef.current(r.meldung, 'info');
    }
  };
  const auftragTu = (id: string, aktion: AuftragsAktion) => {
    const a = auftraege.find((x) => x.anbindung.id === id);
    if (!a?.anbindung.tat) return;
    const r = auftragsTun(a.bau.daten, new Set(a.anbindung.tat), a.lage, aktion, a.bau.stationen);
    // Man hat nur zwei Hände: Wer etwas Neues nimmt, legt bei einem anderen Auftrag Getragenes zurück.
    setLagen((alt) => ({ ...(r.lage.traegt ? Object.fromEntries(Object.entries(alt).map(([k, l]) => [k, { ...l, traegt: null }])) : alt), [id]: r.lage }));
    if (r.meldung) pushRef.current(r.meldung, 'info');
    if (!r.teil) return;
    a.anbindung.onTeil(r.teil);
    const fertig = new Set([...a.anbindung.tat, r.teil]);
    if (auftragsTeile(a.bau.daten).every((t) => fertig.has(t))) pushRef.current(`Geschafft! Geh zu ${a.bau.daten.geber.name}.`, 'info');
  };
  const auftragOrte: readonly GeschichtsOrt[] = auftraege.map(({ bau, anbindung, lage }) => {
    const { daten } = bau;
    const erledigt = anbindung.tat;
    const aktiv = auftragAktiv(bau, erledigt, lage);
    const zurueck = { label: daten.mechanik.art === 'huetten' ? 'Schaf stehen lassen' : 'Zurücklegen', bleibt: true, run: () => auftragTu(daten.id, { art: 'zuruecklegen' }) };
    const traegt = lageHinweis(daten, lage, erledigt ? new Set(erledigt) : undefined);
    // Auf der Karte stehen die Person oder, während der Tat, ihre Stellen; Gesuchtes nicht.
    const ziele = anbindung.zeichen ? [GEBER] : erledigt && daten.mechanik.art !== 'suchen' && daten.mechanik.art !== 'bestimmen' ? aktiv : [];
    return {
      id: daten.id,
      label: daten.titel,
      hint: daten.hinweis,
      ankunft: daten.ankunft,
      stationen: bau.stationen,
      namen: {},
      story: { ziele, ...(traegt ? { hinweis: traegt } : anbindung.hinweis ? { hinweis: anbindung.hinweis } : {}), auskunft: () => anbindung.geber, onStation: anbindung.onGeber },
      stationAn: (x, z) => auftragsStationAn(bau, aktiv, x, z),
      tafel: (station) => {
        if (station === GEBER) {
          const knoepfe = anbindung.geber.knopf ? [{ label: anbindung.geber.knopf, run: anbindung.onGeber }] : [];
          return { titel: daten.geber.name, text: anbindung.geber.text, buttons: lage.traegt ? [...knoepfe, zurueck] : knoepfe };
        }
        const t = erledigt ? auftragsTafel(daten, new Set(erledigt), lage, station, bau.stationen) : null;
        return t ? { titel: t.titel, text: t.text, buttons: t.knoepfe.map((k) => ({ label: k.label, bleibt: true, run: () => auftragTu(daten.id, k.aktion) })) } : null;
      },
    } satisfies GeschichtsOrt;
  });
  const geschichtsOrte = useMemo<readonly GeschichtsOrt[]>(
    () => [
      ...(story && muehlenBau
        ? [
            {
              id: 'muehle' as const,
              label: 'Mühle an der Echaz',
              hint: 'Zu Baumeister Biber am Wasserrad',
              ankunft: [muehlenBau.ankunft[0], muehlenBau.ankunft[1], -Math.PI / 2] as const,
              stationen: muehlenBau.stationen,
              namen: MUEHLE_NAMEN,
              story,
              stationAn: (x: number, z: number) => muehleStationAn(muehlenBau, x, z, story.gans),
            },
          ]
        : []),
      ...(marktStory && marktBau
        ? [
            {
              id: 'markttag' as const,
              label: 'Markttag am Brunnen',
              hint: 'Zu Bäckerin Gans auf dem Markt',
              ankunft: MARKT_START,
              stationen: marktBau.stationen,
              namen: MARKT_NAMEN,
              story: marktStory,
              stationAn: (x: number, z: number) => marktStationAn(marktBau, x, z),
            },
          ]
        : []),
      ...(glockeStory && glockenBau
        ? [
            {
              id: 'glocke' as const,
              label: 'Die verschwundene Glocke',
              hint: 'Zu Küsterin Eule ins Kirchviertel',
              ankunft: GLOCKE_START,
              stationen: glockenBau.stationen,
              namen: GLOCKE_NAMEN,
              story: glockeStory,
              stationAn: (x: number, z: number) => glockeStationAn(glockenBau, x, z, glockeStory.schuppen),
            },
          ]
        : []),
      ...(froschStory && froschBau
        ? [
            {
              id: 'auen' as const,
              label: 'Die Frösche der Echaz-Auen',
              hint: 'Zu Herrn Igel an den Fluss',
              ankunft: FROSCH_START,
              stationen: froschBau.stationen,
              namen: FROSCH_NAMEN,
              story: froschStory,
              stationAn: (x: number, z: number) => froschStationAn(froschBau, x, z),
            },
          ]
        : []),
    ],
    [muehlenBau, story, marktBau, marktStory, glockenBau, glockeStory, froschBau, froschStory],
  );
  // Die Aufträge werden nicht zwischengespeichert: Ihre Knöpfe lesen, was man gerade trägt.
  const orte: readonly GeschichtsOrt[] = [...geschichtsOrte, ...auftragOrte];
  // Unter dem Ortsnamen steht eine Zeile; was man gerade trägt, geht vor.
  const notizOrt = [...auftragOrte, ...geschichtsOrte].find((o) => o.story.hinweis);
  // --- Gasthof, Boot und Stempelrundgang (#2426): gemerkt werden nur die Stempel, nur auf diesem Gerät. ---
  const gesammelt = useCollected(STEMPEL_WELT, STEMPEL_ABSCHNITT);
  const [stempel, setStempel] = useState<Stempelstelle | null>(null);
  const [gast, setGast] = useState<'tafel' | GastForm | null>(null);
  const [beimBoot, setBeimBoot] = useState(false);
  const fahrtRef = useRef<Fahrt | null>(null);
  const [faehrt, setFaehrt] = useState(false);
  const [fest, setFest] = useState(false);
  const [buchOffen, setBuchOffen] = useState(false);
  // --- Feldflur: die eigene Parzelle ist in Etappe 1 die erste freie am Tor. ---
  const [feldAn, setFeldAn] = useState<FeldNah>(null);
  const fahrtEnde = useCallback((angelegt: boolean) => {
    setFaehrt(false);
    if (angelegt) {
      pushRef.current('Wieder am Steg.', 'info');
      externRef.current({ art: 'boot' });
    }
  }, []);
  const stempelHolen = (stelle: Stempelstelle) => {
    markCollected(STEMPEL_WELT, STEMPEL_ABSCHNITT, [stelle.id]);
    const neu = new Set(gesammelt).add(stelle.id);
    pushRef.current(alleStempel(neu) ? 'Alle neun Stempel! Komm zum Gasthof und feiere.' : `Stempel ${stelle.name} (${stempelZahl(neu)} von ${STEMPEL_LAENDER.length})`, 'info');
  };
  const einsteigen = () => {
    if (!runde) return;
    golfEnde();
    setGolfFertig(null);
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    fahrtRef.current = { runde, s: 0 };
    setBeimBoot(false);
    setFaehrt(true);
    pushRef.current('Leinen los! Eine ruhige Runde auf der Echaz.', 'info');
  };
  const aussteigen = () => {
    const steg = fahrtRef.current?.runde.steg;
    // Die Reise beendet die Fahrt und setzt zurück an den Steg.
    if (steg) warpRef.current?.(steg[0], steg[2], undefined, steg[1]);
  };
  const fahrtPanel: PanelModell | null = faehrt ? { titel: 'Rundfahrt auf der Echaz', buttons: [{ label: 'Aussteigen', run: aussteigen, bleibt: true }] } : null;
  const mitmachPanel = (): PanelModell | null => {
    if (stempel) {
      const hat = gesammelt.has(stempel.id);
      return {
        titel: `Stempelstelle ${stempel.name}`,
        text: hat ? `Schon gestempelt (${stempelZahl(gesammelt)} von ${STEMPEL_LAENDER.length}).` : 'Hol dir den Stempel für dein Stempelbuch.',
        buttons: [hat ? { label: 'Stempelbuch', run: () => buchOeffnen(), bleibt: true } : { label: 'Stempel holen', run: () => stempelHolen(stempel), bleibt: true }],
      };
    }
    if (gast === 'tafel') {
      const voll = alleStempel(gesammelt);
      return {
        titel: GASTHOF_NAME,
        text: voll ? 'Du hast alle neun Stempel. Die Gäste wollen mit dir feiern!' : `${GASTHOF_TEXT} Stempel: ${stempelZahl(gesammelt)} von ${STEMPEL_LAENDER.length}.`,
        buttons: [
          voll
            ? {
                label: 'Feiern',
                bleibt: true,
                run: () => {
                  setFest(true);
                  pushRef.current('Ein Hoch auf den Stempelrundgang!', 'info');
                },
              }
            : { label: 'Stempelbuch', run: () => buchOeffnen(), bleibt: true },
        ],
      };
    }
    const g = gast ? gastAus?.gaeste.find((x) => x.id === gast) : null;
    if (g) return { titel: g.name, untertitel: g.herkunft, text: fest ? 'Hurra! Du warst wirklich überall!' : g.satz, buttons: [] };
    if (beimBoot) {
      return {
        titel: 'Boot',
        text: 'Eine ruhige Rundfahrt auf der Echaz. Aussteigen geht jederzeit.',
        buttons: [{ label: 'Einsteigen', run: einsteigen, bleibt: true }, ...(auenOrt === 'entensteg' && onOpenGame ? [{ label: 'Enten-Rallye spielen', run: () => onOpenGame('duck-rally', 'local') }] : [])],
      };
    }
    return null;
  };
  const durchsTor = (t: TorNah) => {
    parcoursApi.current?.abbrechen();
    aufstehen();
    warpRef.current?.(t.ziel[0], t.ziel[1], t.ziel[2]);
  };
  const torPanel: PanelModell | null = tor?.spiel
    ? { titel: tor.spiel.titel, text: tor.spiel.text, buttons: onUsePortal ? [{ label: tor.spiel.knopf, run: () => onUsePortal(tor.spiel!.id) }] : [] }
    : tor ? torPanelFor(tor, () => durchsTor(tor)) : null;
  const greifPanel: PanelModell | null = horst
    ? { titel: `Greifenhorst ${greifStation(horst.id)!.name}`, text: 'Von hier fliegt der Greif zu jeder anderen Station.', buttons: [vrPresenting ? { label: 'Flugziele', run: () => setVrTafel('greif'), bleibt: true } : { label: 'Flugkarte', run: () => setFlugkarte(horst.id), bleibt: true }] }
    : null;
  const flugPanel: PanelModell | null = flug
    ? {
        titel: `Flug: ${greifStation(flug.ziel)!.name}`,
        buttons:
          flug.halt === flug.ziel
            ? []
            : [
                {
                  label: 'Am nächsten Halt absteigen',
                  bleibt: true,
                  run: () => {
                    if (!flugRef.current) return;
                    absteigen(flugRef.current);
                    pushRef.current(`Der Greif landet: ${greifStation(flugRef.current.ziel)!.name}`, 'info');
                    flugMelden();
                  },
                },
              ],
      }
    : null;
  // --- Turmplatz: Wahl, Runde gegen Bots und Turmhöhen; gespeichert wird nur der höchste Turm auf diesem Gerät. ---
  const turmLage = useRef<TurmLage>(neueTurmLage());
  const [turmNah, setTurmNah] = useState(false);
  const [turmWahlOffen, setTurmWahlOffen] = useState(false);
  const [turmWahl, setTurmWahl] = useState<TurmWahl>(TURM_STANDARD);
  /** Nummer der laufenden Runde; `null`: keine. */
  const [turmRunde, setTurmRunde] = useState<number | null>(null);
  const turmAbbruch = useCallback(() => {
    turmLage.current.aktiv = false;
    setTurmRunde(null);
  }, []);
  const turmStand = useCallback((stand: TurmStand) => {
    const lage = turmLage.current;
    lage.ich = stand.ich;
    lage.ziel = stand.hoehen;
    lage.flut = stand.flut ? { ...stand.flut, istTurm: lage.flut?.istTurm ?? 0, istWasser: lage.flut?.istWasser ?? 0 } : null;
  }, []);
  const turmStart = () => {
    setTurmWahlOffen(false);
    parcoursApi.current?.abbrechen();
    golfEnde();
    aufstehen();
    setBlick(null);
    const [x, z] = SOCKEL[0]!;
    warpRef.current?.(x, z, -Math.PI / 2);
    zoomRef.current = 9;
    turmLage.current = Object.assign(turmLage.current, { aktiv: true, ich: 0, ziel: [], ist: [], flut: null });
    setTurmRunde((n) => (n ?? 0) + 1);
  };
  /** Zurück auf den Boden, neben den eigenen Sockel. */
  const turmEnde = () => {
    turmAbbruch();
    zoomRef.current = ORBIT_DEFAULT;
    const [x, z] = sockelVon(turmLage.current.ich ?? 0);
    warpRef.current?.(x - 2.5, z, -Math.PI / 2);
  };
  const turmNochmal = () => {
    turmLage.current.ist = [];
    turmLage.current.ziel = [];
    setTurmRunde((n) => (n ?? 0) + 1);
  };
  // Zu mehreren: Läuft die Partie, stehen wir am Turm; vorher und danach wartet der Warteraum.
  const gemeinsam = turmOnline?.runde ?? null;
  const gemeinsamSpiel = gemeinsam?.status === 'spiel' && gemeinsam.sitzung !== null && !gemeinsam.see;
  const seeSpielt = gemeinsam?.status === 'spiel' && gemeinsam.sitzung !== null && gemeinsam.see;
  const gemeinsamIch = gemeinsamSpiel ? gemeinsam.ich : null;
  useEffect(() => {
    if (!gemeinsamSpiel) return;
    parcoursApi.current?.abbrechen();
    golfEnde();
    aufstehen();
    setBlick(null);
    const [x, z] = sockelVon(gemeinsamIch ?? 0);
    warpRef.current?.(x, z, -Math.PI / 2);
    zoomRef.current = 11;
    Object.assign(turmLage.current, { aktiv: true, ich: gemeinsamIch, ist: [] });
    return () => {
      turmLage.current.aktiv = false;
      turmLage.current.flut = null;
      zoomRef.current = ORBIT_DEFAULT;
      const [zx, zz] = sockelVon(gemeinsamIch ?? 0);
      warpRef.current?.(zx - 2.5, zz, -Math.PI / 2);
    };
    // Nur beim Beginn und Ende einer Partie; alles andere sind stabile Verweise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gemeinsamSpiel, gemeinsamIch]);
  const turmLaeuft = turmRunde !== null || (gemeinsamSpiel && gemeinsamIch !== null);
  // --- Stausee: Wahl, Runde gegen Bots, Wasserstand und Turmhöhen; nichts wird gespeichert. ---
  const namesRef = useRef(new Map<string, string>());
  const schlitten = useSchlitten(welt.relief.y);
  useSchlittenKlang(schlitten, onSound, onSoundLoop, onSoundPreload);
  // Rennen mit Freunden: nur in privaten Räumen (Code, Klassenstadt) oder mit Leuten aus der eigenen Party.
  const freundePrivat = roomState?.room ? !roomState.room.dorf && roomState.room.voiceOff !== 'public' : false;
  const freundeParty = new Set((people?.people ?? []).filter((p) => p.party).map((p) => p.name));
  const freundeDa = Boolean(
    roomState?.room?.members.some((m) => m.id !== roomState.you && m.connected && m.world && (freundePrivat || freundeParty.has(m.name))),
  );
  const freundeSende = (n: SchlittenNachricht) => {
    const by = roomState?.you;
    if (by) transportRef.current?.sendEvent({ type: 'schlitten', by, ...n });
  };
  schlitten.funkRef.current = freundeSende;
  const freunde = useSchlittenFreunde({
    ich: roomState?.you ?? null,
    erlaubt: (id) => freundePrivat || freundeParty.has(namesRef.current.get(id) ?? ''),
    name: (id) => namesRef.current.get(id),
    sende: freundeSende,
    melde: (text) => pushRef.current(text, 'info'),
    unterwegs: () => schlitten.lageRef.current.aktiv,
    starte: (wer) => {
      const ich = roomState?.you;
      if (!ich) return;
      golfEnde();
      aufstehen();
      schlitten.startFreunde(ich, wer);
    },
    fahrt: schlitten.empfang,
  });
  const freundeApi = useRef(freunde.empfang);
  freundeApi.current = freunde.empfang;
  const drache = useDrache();
  // Aus einem Link (`?ziel=schlittenbahn` oder `?ziel=schlittenrennen`): gleich losfahren. Andere Parameter gehen beim
  // Umschreiben auf den Raumcode verloren.
  const schlittenStart = schlitten.start;
  useEffect(() => {
    if (arrival === 'schlittenbahn') schlittenStart('zeit');
    else if (arrival === 'schlittenrennen') schlittenStart('rennen');
  }, [arrival, schlittenStart]);
  const seeLage = useRef<SeeLage>(neueSeeLage());
  const [seeNahDran, setSeeNah] = useState(false);
  const [seeWahlOffen, setSeeWahlOffen] = useState(false);
  const [seeWahl, setSeeWahl] = useState<SeeWahl>(SEE_STANDARD);
  const [seeRunde, setSeeRunde] = useState<number | null>(null);
  useEffect(() => {
    if (arrival === 'stausee') setSeeWahlOffen(true);
  }, [arrival]);
  // Steht die eigene Figur auf ihrem Turm im Becken? Dann gibt es nichts zu steuern, und die Daumenknöpfe bleiben weg.
  const [seeReitet, setSeeReitet] = useState(false);
  const seeAbbruch = useCallback(() => {
    Object.assign(seeLage.current, neueSeeLage());
    setSeeRunde(null);
    setSeeReitet(false);
  }, []);
  const seeStand = useCallback((stand: SeeStand) => {
    const lage = seeLage.current;
    if (!lage.aktiv) return;
    lage.ziel = stand.hoehen;
    lage.nass = stand.nass;
    lage.wasser = stand.wasser;
    lage.ich = stand.ich;
    // Nass oder gerettet: hinauf auf den Damm und von dort zuschauen.
    if (lage.reitet && !stand.reitet) {
      lage.reitet = false;
      const ziel = stand.gerettet ? SEE_GERETTET : SEE_RAUS;
      zoomRef.current = ORBIT_DEFAULT;
      warpRef.current?.(ziel.x, ziel.z, ziel.yaw);
    }
    setSeeReitet(lage.reitet);
  }, []);
  const seeBeginn = () => {
    const [x, z] = SEE_SOCKEL[0]!;
    Object.assign(seeLage.current, neueSeeLage());
    warpRef.current?.(x, z, 0);
    zoomRef.current = 9;
    Object.assign(seeLage.current, { aktiv: true, reitet: true });
    setSeeReitet(true);
    setSeeRunde((n) => (n ?? 0) + 1);
  };
  const seeStart = () => {
    setSeeWahlOffen(false);
    parcoursApi.current?.abbrechen();
    golfEnde();
    aufstehen();
    setBlick(null);
    seeBeginn();
  };
  const seeEnde = () => {
    const ritt = seeLage.current.reitet;
    seeAbbruch();
    zoomRef.current = ORBIT_DEFAULT;
    if (ritt) warpRef.current?.(SEE_RAUS.x, SEE_RAUS.z, SEE_RAUS.yaw);
  };
  const seeLaeuft = seeRunde !== null;
  // Zusammen im Stausee: Läuft die Partie, steht die eigene Figur auf ihrem Turm; wer leitet oder zuschaut, auf der Krone.
  const seeIch = seeSpielt ? gemeinsam.ich : null;
  const seeLeitet = seeSpielt && seeIch !== null && gemeinsam.sitzung!.view(seeIch).climbers[seeIch]?.plays === false;
  useEffect(() => {
    if (!seeSpielt) return;
    parcoursApi.current?.abbrechen();
    golfEnde();
    aufstehen();
    setBlick(null);
    Object.assign(seeLage.current, neueSeeLage());
    const platz = seeLeitet ? null : seeIch;
    if (platz !== null) {
      const [x, z] = SEE_SOCKEL[platz]!;
      warpRef.current?.(x, z, 0);
      zoomRef.current = 9;
    } else {
      warpRef.current?.(SEE_START.x, SEE_START.z, SEE_START.yaw);
    }
    Object.assign(seeLage.current, { aktiv: true, ich: platz, reitet: platz !== null });
    setSeeReitet(platz !== null);
    return () => {
      const ritt = seeLage.current.reitet;
      Object.assign(seeLage.current, neueSeeLage());
      setSeeReitet(false);
      zoomRef.current = ORBIT_DEFAULT;
      if (ritt) warpRef.current?.(SEE_RAUS.x, SEE_RAUS.z, SEE_RAUS.yaw);
    };
    // Nur beim Beginn und Ende einer Partie; alles andere sind stabile Verweise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeSpielt, seeIch]);
  // --- Minigolf-Park (#2112): Runde, Ball und Karte; gespeichert wird nur die eigene beste Runde auf diesem Gerät. ---
  const golfApi = useRef<GolfApi>(null as unknown as GolfApi);
  golfApi.current ??= neueGolfApi(neueRunde());
  const [golfRunde, setGolfRunde] = useState<Runde>(() => golfApi.current.runde);
  const [golfStand, setGolfStand] = useState<GolfStand>({ phase: 'zielen', kraft: 0 });
  const [golfNah, setGolfNah] = useState<number | null>(null);
  const [golfFertig, setGolfFertig] = useState<{ nr: number; schlaege: number } | null>(null);
  const [golfKarteOffen, setGolfKarteOffen] = useState(false);
  const [golfKarten, setGolfKarten] = useState<ReadonlyMap<string, readonly number[]>>(new Map());
  const [golfBest, setGolfBest] = useState<number | null>(bestwertLesen);
  const golfEnde = useCallback(() => {
    golfApi.current.aktiv = false;
    setGolfSpielt(false);
  }, []);
  const golfSpiele = (nr: number) => {
    if (fahrtRef.current || flugRef.current) return;
    const api = golfApi.current;
    api.runde = abschlagen(api.runde, nr);
    api.aktiv = true;
    api.ausrichten = true;
    if (vrPresenting) triggerSperre.current = true;
    parcoursApi.current?.abbrechen();
    aufstehen();
    if (zoomRef.current === 0) zoomRef.current = ORBIT_DEFAULT;
    setGolfRunde(api.runde);
    setGolfStand({ phase: 'zielen', kraft: 0 });
    setGolfFertig(null);
    setGolfSpielt(true);
  };
  const golfGehe = (nr: number) => {
    const p = nr === 1 ? PARK_START : abschlagPlatz(nr);
    golfEnde();
    setGolfFertig(null);
    warpRef.current?.(p.x, p.z, p.yaw);
  };
  const golfNeu = () => {
    golfEnde();
    golfApi.current.runde = neueRunde();
    setGolfRunde(golfApi.current.runde);
    setGolfFertig(null);
    setGolfKarteOffen(false);
  };
  const golfAusgang = (nr: number, ausgang: Ausgang, runde: Runde) => {
    setGolfRunde(runde);
    if (ausgang.art === 'aus') pushRef.current('Aus der Bahn: ein Schlag dazu, weiter von der alten Stelle.', 'info');
    if (ausgang.art !== 'loch' && ausgang.art !== 'schluss') return;
    externRef.current({ art: 'bahn' });
    if (ausgang.art === 'loch') announce(ausgang.schlaege === 1 ? 'ass' : 'eingelocht');
    setGolfSpielt(false);
    setGolfFertig({ nr, schlaege: ausgang.schlaege });
    const par = golfBahn(nr)!.plan.par;
    pushRef.current(ausgang.art === 'loch' ? `Bahn ${nr}: ${ergebnisWort(ausgang.schlaege, par)}` : `Bahn ${nr} zu Ende. Weiter geht es!`, 'info');
    if (you) transportRef.current?.sendEvent({ type: 'golfkarte', by: you, k: [...runde.karte] });
    if (rundeFertig(runde.karte)) {
      const { best } = bestwertMerken(summe(runde.karte));
      setGolfBest(best);
      setGolfKarteOffen(true);
      onSound?.('kenney-jingle-stern', { volume: 0.5 });
    }
  };
  // Wer nach der Bahn weitergeht, braucht das Ergebnis nicht mehr.
  useEffect(() => {
    if (golfFertig && ((golfNah !== null && golfNah !== golfFertig.nr) || district !== 'Minigolf-Park')) setGolfFertig(null);
  }, [golfNah, golfFertig, district]);
  useEffect(() => {
    if (!golfFertig) return;
    const t = window.setTimeout(() => setGolfFertig(null), 25_000);
    return () => window.clearTimeout(t);
  }, [golfFertig]);
  const golfPanel = ((): PanelModell | null => {
    const karte = { label: 'Karte', run: () => setGolfKarteOffen(true), bleibt: true };
    if (golfSpielt) return { titel: 'Minigolf', buttons: [{ label: 'Aufhören', run: golfEnde, bleibt: true }, ...(vrPresenting ? [karte] : [])] };
    if (golfFertig) {
      const b = golfBahn(golfFertig.nr)!;
      const weiter = naechsteBahn(golfRunde.karte, golfFertig.nr);
      return {
        titel: ergebnisWort(golfFertig.schlaege, b.plan.par),
        untertitel: `Bahn ${golfFertig.nr} · ${golfFertig.schlaege === 1 ? 'ein Schlag' : `${golfFertig.schlaege} Schläge`}, ${parText(golfFertig.schlaege, b.plan.par)}`,
        buttons: [...(weiter !== null ? [{ label: `Zu Bahn ${weiter}`, run: () => golfGehe(weiter), bleibt: true }] : []), karte, { label: 'Nochmal', run: () => golfGehe(golfFertig.nr), bleibt: true }],
      };
    }
    if (golfNah === null) return null;
    const b = golfBahn(golfNah)!;
    const offen = golfRunde.bahn === golfNah && golfRunde.schlaege > 0;
    const gespielt = golfRunde.karte[golfNah - 1]!;
    return {
      titel: `Bahn ${golfNah}: ${b.plan.name}`,
      untertitel: `Par ${b.plan.par}${gespielt ? ` · bisher ${gespielt === 1 ? 'ein Schlag' : `${gespielt} Schläge`}` : ''}`,
      text: offen ? 'Dein Ball liegt noch auf der Bahn.' : vrPresenting ? 'Schwing den Schläger durch den Ball. Im Sitzen: Der linke Stick zielt, Abzug halten lädt auf, Loslassen schlägt. Griff drücken wechselt die Hand.' : device === 'touch' ? 'Wischen zielt. „Schlagen“ halten lädt auf, Loslassen schlägt.' : device === 'gamepad' ? 'Der rechte Stick zielt. RT halten lädt auf, Loslassen schlägt.' : 'Die Maus oder A und D zielen. Maustaste oder Leertaste halten lädt auf, Loslassen schlägt.',
      buttons: [{ label: offen ? 'Weiterspielen' : 'Abschlagen', run: () => golfSpiele(golfNah), bleibt: true }, karte],
    };
  })();
  const turmPanel: PanelModell | null =
    turmNah && !turmLaeuft && !gemeinsam
      ? {
          titel: 'Turmbau',
          text: turmOnline ? 'Richtig antworten und höher bauen, allein oder zusammen.' : 'Richtig antworten und höher bauen, allein gegen Bots.',
          buttons: [{ label: 'Turm bauen', run: () => setTurmWahlOffen(true), bleibt: true }],
        }
      : null;
  const seePanel: PanelModell | null =
    seeNahDran && !seeLaeuft && !gemeinsam
      ? {
          titel: 'Stausee Glems',
          text: turmOnline ? 'Das Becken läuft voll: Rechne dich nach oben, allein oder zusammen.' : 'Das Becken läuft voll: Rechne dich auf deinem Turm nach oben.',
          buttons: [{ label: 'Ins Becken', run: () => setSeeWahlOffen(true), bleibt: true }],
        }
      : null;
  const gondelPanel: PanelModell | null =
    schlitten.station === 'tal' && !schlitten.stand.aktiv && !schlitten.inGondel
      ? { titel: 'Gondel aufs Mutschelhorn', text: 'Oben beginnt die Schlittenbahn.', buttons: [{ label: 'Hochfahren', run: schlitten.einsteigen }] }
      : schlitten.station === 'berg' && !schlitten.stand.aktiv
        ? {
            titel: 'Schlittenbahn',
            text: '2,4 Kilometer bis ins Tal. Sammle Sterne und spring über die Schanzen.',
            buttons: [
              { label: 'Rennen gegen 3', run: () => schlitten.start('rennen') },
              { label: 'Zeitfahren', run: () => schlitten.start('zeit') },
              ...(freundeDa && freunde.ruf.art === 'aus' ? [{ label: 'Freunde einladen', run: freunde.rufen, bleibt: true }] : []),
            ],
          }
        : null;
  // Rennen mit Freunden: die Einladung geht vor allem anderen.
  const rufName = (id: string) => namesRef.current.get(id) ?? 'Jemand';
  const rufPanel: PanelModell | null =
    freunde.ruf.art === 'eingeladen'
      ? { titel: 'Schlittenrennen', text: `${rufName(freunde.ruf.von)} lädt dich ein.`, buttons: [{ label: 'Mitfahren', run: freunde.mitfahren, bleibt: true }, { label: 'Nicht jetzt', run: freunde.abbrechen, bleibt: true }] }
      : freunde.ruf.art === 'zugesagt'
        ? { titel: 'Schlittenrennen', text: `Gleich geht es los. Warte auf ${rufName(freunde.ruf.von)}.`, buttons: [{ label: 'Doch nicht', run: freunde.abbrechen, bleibt: true }] }
        : freunde.ruf.art === 'ruft'
          ? {
              titel: 'Schlittenrennen',
              text: freunde.ruf.dabei.length ? `Dabei: ${freunde.ruf.dabei.map(rufName).join(', ')}` : 'Deine Einladung läuft. Noch ist niemand dabei.',
              buttons: [...(freunde.ruf.dabei.length ? [{ label: 'Jetzt los', run: freunde.los, bleibt: true }] : []), { label: 'Abbrechen', run: freunde.abbrechen, bleibt: true }],
            }
          : null;
  const golfPortal = (id: string) => {
    if (id === 'minigolf') golfGehe(1);
    else onUsePortal?.(id);
  };
  const mitPanel = mitmachPanel();
  const [ortStelle, setOrtStelle] = useState<OrtStelle | null>(null);
  // Trittsteine und Gatter (#2452) wirken schon beim Hinlaufen, ohne Knopf.
  const betretenRef = useRef<(stelle: OrtStelle) => void>(() => {});
  betretenRef.current = ({ ort, station }) => {
    const art = auftraege.find((a) => a.anbindung.id === ort)?.bau.daten.mechanik.art;
    if (art === 'trittsteine' || art === 'huetten' || art === 'weg') auftragTu(ort, { art: 'betreten', station });
  };
  useEffect(() => {
    if (ortStelle) betretenRef.current(ortStelle);
  }, [ortStelle]);
  const geschichtsPanel: PanelModell | null = (() => {
    const ort = orte.find((o) => o.id === ortStelle?.ort);
    if (!ort || !ortStelle) return null;
    if (ort.tafel) return ort.tafel(ortStelle.station);
    const a = ort.story.auskunft(ortStelle.station);
    return { titel: ort.namen[ortStelle.station]!, text: a.text, buttons: a.knopf ? [{ label: a.knopf, run: () => ort.story.onStation(ortStelle.station) }] : [] };
  })();
  const zeigeWeg = (z: WegZiel) => {
    setMarke({ x: z.x, z: z.z, name: z.name });
    pushRef.current(`Ziel: ${z.name}. Folge der roten Fahne.`, 'info');
  };
  const beiAuskunft = welt.auskunft ? Math.hypot(figuren.eigen[0] - welt.auskunft[0], figuren.eigen[1] - welt.auskunft[1]) < AUSKUNFT_NAH : false;
  if (!beiAuskunft && frage) setFrage(null);
  const fuehreHin = (z: WegZiel) => {
    setMarke({ x: z.x, z: z.z, name: z.name });
    setFuehrt(true);
    setFrage(null);
    pushRef.current(`Ziel: ${z.name}. Folge deinem Begleiter.`, 'info');
  };
  const auskunftPanel = ((): PanelModell | null => {
    if (!beiAuskunft) return null;
    if (frage?.ziel) {
      const z = frage.ziel;
      return {
        titel: 'Auskunft',
        text: `${z.name}: Soll dich dein Begleiter hinführen?`,
        buttons: [
          { label: 'Führ mich hin', run: () => fuehreHin(z), bleibt: true },
          { label: 'Nur die Fahne', run: () => { setFuehrt(false); zeigeWeg(z); setFrage(null); }, bleibt: true },
          { label: 'Zurück', run: () => setFrage({ gruppe: frage.gruppe, seite: frage.seite }), bleibt: true },
        ],
      };
    }
    if (frage) {
      const { ziele: liste, mehr } = auskunftSeite(auskunftZiele(welt, frage.gruppe), frage.seite);
      return {
        titel: 'Auskunft',
        text: 'Wo möchtest du hin?',
        buttons: [
          ...liste.map((z) => ({ label: z.name, run: () => setFrage({ ...frage, ziel: z }), bleibt: true })),
          ...(mehr ? [{ label: 'Mehr …', run: () => setFrage({ ...frage, seite: frage.seite + 1 }), bleibt: true }] : []),
          { label: 'Zurück', run: () => setFrage(null), bleibt: true },
        ],
      };
    }
    return { titel: 'Auskunft', text: 'Wo ist …? Frag mich.', buttons: GRUPPEN.map((g) => ({ label: g.name, run: () => setFrage({ gruppe: g.id, seite: 0 }), bleibt: true })) };
  })();
  const pfosten = pfostenBei(welt, figuren.eigen[0], figuren.eigen[1]);
  const wegPanel: PanelModell | null = pfosten
    ? { titel: 'Wegweiser', text: 'Wohin möchtest du? Eine Fahne zeigt dir den Weg.', buttons: wegZiele(welt).filter((z) => pfosten.ziele.includes(z.id) && z.name !== marke?.name).map((z) => ({ label: z.name, run: () => zeigeWeg(z), bleibt: true })) }
    : null;
  const feldPanel = ((): PanelModell | null => {
    if (!feld || !feldAn) return null;
    if (feldAn.art === 'schild') {
      return {
        titel: 'Deine Parzelle',
        text: `${feld.wasser} Wasser in der Gießkanne. Gespielte Partien füllen sie.`,
        buttons: [{ label: 'Hof öffnen', run: feld.hofOeffnen }],
      };
    }
    const beet = feld.beete[feldAn.index];
    return beet ? { titel: beet.titel, text: beet.text, buttons: beet.knoepfe.map((k) => ({ ...k, bleibt: true })) } : null;
  })();
  // Beim Drachenritt bleiben die Orte still; E bzw. LT steigt am Boden ab.
  const drachePanel: PanelModell | null = drache.stand ? { titel: 'Drache', buttons: drache.stand.luft ? [] : [{ label: 'Absteigen', bleibt: true, run: () => absteigenVomDrachen() }] } : null;
  const nachbar = nachbarn.find((n) => n.id === beiNachbar);
  const nachbarPanel: PanelModell | null = nachbar ? { titel: `Feld von ${nachbar.name}`, text: feldSatz(nachbar.codes), buttons: [] } : null;
  const panel = rufPanel ?? drachePanel ?? flugPanel ?? fahrtPanel ?? (golfSpielt || golfFertig ? golfPanel : null) ?? acker.panel ?? blickPanel ?? bankPanel ?? torPanel ?? golfPanel ?? gondelPanel ?? turmPanel ?? seePanel ?? (near ? panelFor(near, { portals, ...(onUsePortal ? { onUsePortal: golfPortal } : {}), tableStatus, onSitAtTable, tables, onBlick: setBlick, placeInfo, onPlaceAction, onOpenGame }) : (greifPanel ?? mitPanel ?? geschichtsPanel ?? feldPanel ?? nachbarPanel ?? auenPanel ?? auskunftPanel ?? wegPanel));
  /** Nur der Knopf, ohne Tafel: Flug, Bootsfahrt und Spiel am Ball sollen zu sehen bleiben. */
  const schlank = panel === flugPanel || panel === fahrtPanel || (golfSpielt && panel === golfPanel);
  // Feier am Gasthof: endet von selbst.
  useEffect(() => {
    if (!fest) return;
    const t = window.setTimeout(() => setFest(false), 12_000);
    return () => window.clearTimeout(t);
  }, [fest]);
  // Unterwegs zählt der nächste mögliche Halt weiter.
  useEffect(() => {
    if (!flug) return;
    const takt = window.setInterval(flugMelden, 500);
    return () => window.clearInterval(takt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flug !== null]);
  // --- VR (#2161): Knopf im Weltmenü, Laufen wie in den anderen Welten, HUD-Tafeln nur in der Sitzung. ---
  const vrWalk = useWorldVrWalk(vrStore);
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const vrForearms = useRef<{ left?: VrForearm | null; right?: VrForearm | null }>({});
  const vrComfort = useRef<number | null>(0);
  const vrTraeger = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const triggerSperre = useRef(false);
  const rundeLaeuft = turmLaeuft || seeLaeuft || seeSpielt;
  const [vrTafel, setVrTafelState] = useState<VrTafelAnsicht | null>(null);
  const setVrTafel = useCallback((next: VrTafelAnsicht | null) => {
    triggerSperre.current = true;
    setVrTafelState(next);
  }, []);
  // Turmbau und Stausee: Die Fenster am Bildschirm führen die Runde und melden ihre Tafel für die Brille.
  const [vrRunde, setVrRunde] = useState<VrRundenTafel | null>(null);
  const vrBruecke = useMemo<VrBruecke>(() => ({ zeigen: setVrRunde, amBildschirm: () => suspendWorldVr(vrStore) }), [vrStore]);
  const vrFenster = vrPresenting ? vrBruecke : undefined;
  /** Beginnt oder endet eine Runde, wird die Figur versetzt: Die Tafel kommt erst danach, dann liegt sie vor einem. */
  const rundenKennung = `${turmRunde}|${seeRunde}|${gemeinsamSpiel}|${seeSpielt}`;
  const [ruhigeKennung, setRuhigeKennung] = useState(rundenKennung);
  useEffect(() => {
    const t = window.setTimeout(() => setRuhigeKennung(rundenKennung), 400);
    return () => window.clearTimeout(t);
  }, [rundenKennung]);
  // Große Karte, Stempelbuch und „Wohin?“ in der Brille (`vrKarte.ts`).
  const [vrSicht, setVrSicht] = useState<VrSicht>(() => vrStartSicht([SPAWN[0], SPAWN[1]]));
  const [vrStempel, setVrStempel] = useState<string | null>(null);
  const [vrSeite, setVrSeite] = useState(0);
  const [vrKachelStand, setVrKachelStand] = useState(0);
  const vrStempelBilder = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    if (vrTafel !== 'karte') return;
    const ab = kachelnZu(welt, STIL_GEMALT).abonniere(() => setVrKachelStand((n) => n + 1));
    // Erst mit Zuhörer rechnet die Karte Kacheln: einmal neu malen.
    setVrKachelStand((n) => n + 1);
    return ab;
  }, [vrTafel, welt]);
  useEffect(() => {
    if (vrTafel !== 'buch') return;
    for (const l of STEMPEL_LAENDER) {
      const src = stempelBild(l.id, l.farbe);
      if (!src || vrStempelBilder.current.has(l.id)) continue;
      const bild = new Image();
      bild.onload = () => {
        vrStempelBilder.current.set(l.id, bild);
        setVrKachelStand((n) => n + 1);
      };
      bild.src = src;
    }
  }, [vrTafel]);
  const karteOeffnen = () => {
    if (nebenHier) {
      pushRef.current('In dieser Nebenwelt gibt es in der Brille keine Karte.', 'info');
      return;
    }
    setVrSicht(vrStartSicht(figuren.eigen));
    setVrTafel('karte');
  };
  /** In der Brille als Tafel, sonst als Fenster. */
  const buchOeffnen = () => {
    if (vrPresenting) {
      setVrStempel(null);
      setVrTafel('buch');
    } else setBuchOffen(true);
  };
  const vrKarteUmschalten = useRef<(() => void) | null>(null);
  vrKarteUmschalten.current = vrPresenting ? () => (vrTafel === 'karte' ? setVrTafel(null) : karteOeffnen()) : null;
  /** Fenster: erst die Sitzung sauber beenden, dann dieselbe Aktion wie am Bildschirm. */
  const nachVr = useCallback((tu: () => void) => suspendWorldVr(vrStore, tu), [vrStore]);
  const act = () => {
    if (overlayRef.current) return;
    const knopf = panel?.buttons[0];
    // Hinsetzen und Aufstehen bleiben in der Welt, alles andere öffnet Seiten und beendet darum die VR-Sitzung.
    if (knopf) (bankPanel || knopf.bleibt ? knopf.run : () => nachVr(knopf.run))();
  };
  useKey.current = act;
  // Der zweite Knopf der Ortstafel („Andere Pflanze“, „Karte“ …) ohne Maus: Taste R oder Steuerkreuz rechts.
  const zweiterKnopf = useRef<(() => void) | null>(null);
  zweiterKnopf.current = () => {
    if (overlayRef.current) return;
    const knopf = panel?.buttons[1];
    if (knopf) (knopf.bleibt ? knopf.run : () => nachVr(knopf.run))();
  };
  // Öffnet die Web-App von sich aus ein Fenster, wäre es in der Brille unsichtbar.
  useEffect(() => {
    if (overlayOpen) suspendWorldVr(vrStore);
  }, [overlayOpen, vrStore]);
  useEffect(() => {
    if (!vrPresenting) setVrTafelState(null);
  }, [vrPresenting]);
  useEffect(() => () => exitWorldVr(vrStore), [vrStore]);
  // Außer Reichweite: die Orts-Tafel schließt.
  useEffect(() => {
    setVrTafelState((t) => (t === 'ort' || t === 'greif' ? null : t));
  }, [horst?.id, near?.id, auenOrt, tor, stempel?.id, gast, beimBoot, feldAn, ortStelle]);
  // Minigolf in der Brille (`golf/vr.ts`): Offene Tafeln halten den Schwung an; das Ergebnis einer Bahn kommt als Tafel.
  golfApi.current.vrRuht = vrTafel !== null || golfKarteOffen;
  useEffect(() => {
    if (vrPresenting && golfFertig && !golfKarteOffen) setVrTafel('ort');
    // Nur beim Ende einer Bahn, nicht jedes Mal, wenn die Tafel zugeht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [golfFertig]);
  const transportRef = useRef<MeshHostTransport<MutschelEvent, unknown> | null>(null);
  const poseRefs = useRef(new Map<string, RefObject<AvatarPoseRefState>>());
  const [remotes, setRemotes] = useState<readonly Remote[]>([]);
  const you = roomState?.you ?? null;

  // --- HUD: Eingabe, Ereignisband, Zonen, Fenster ---
  const feed = useEventFeed();
  const { push } = feed;
  pushRef.current = push;
  const [forceTouch, setForceTouch] = useState(false);
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [ansicht, setAnsicht] = useState<SozialAnsicht>(null);
  const [karteOffen, setKarteOffen] = useState(false);
  const [hilfeOffen, setHilfeOffen] = useState(false);
  const [menuOffen, setMenuOffen] = useState(false);
  // --- Glockenlauf: Stand, Bestzeit, Mutscheln, Ergebnis ---
  const [laufStand, setLaufStand] = useState<ParcoursStand>({ lauf: neuerLauf(), zeitMs: 0, imGebiet: false });
  // Ambiente-Musik: Auf dem Greif läuft immer Flugmusik; in den Minispielen (Turm, Glockenlauf) bleibt es still.
  const musikOrt = flug || drache.stand?.luft ? 'greif' : turmLaeuft || laufStand.lauf.phase === 'running' ? null : klangOrt;
  useEffect(() => onPlaceMusic?.(musikOrt), [musikOrt, onPlaceMusic]);
  const [ergebnis, setErgebnis] = useState<{ ms: number; stars: number; newBest: boolean; stuerze: number } | null>(null);
  const [gefunden, setGefunden] = useState<ReadonlySet<string>>(mutschelnLesen);
  const { best, record } = useBestTime(BESTZEIT_KEY);
  const parcoursApi = useRef<ParcoursApi | null>(null);
  // Läuft ein Spiel (samt Ergebnis), hält die App ihre Meldungen zurück, etwa das Turnier-Band.
  const imSpiel =
    schlitten.stand.aktiv || schlitten.ergebnis !== null || golfSpielt || golfFertig !== null || golfKarteOffen || laufStand.lauf.phase === 'running' || ergebnis !== null || turmLaeuft || seeLaeuft || gemeinsam?.status === 'spiel' || acker.partie !== null;
  useEffect(() => onMinispiel?.(imSpiel), [imSpiel, onMinispiel]);
  const fensterOffen = buchOffen || flugkarte !== null || ansicht !== null || karteOffen || hilfeOffen || menuOffen || ergebnis !== null || golfKarteOffen || turmWahlOffen || turmLaeuft || gemeinsam !== null || seeWahlOffen || (seeLaeuft && seeLage.current.reitet);
  // Ohne offenes Fenster keine Leiste mit Menü-Tasten („A Auswählen“): In der Welt springt A, und die Leiste verdeckte Knöpfe
  // wie „Am nächsten Halt absteigen“. Die Welt nennt ihre Tasten selbst.
  usePromptItems(fensterOffen || overlayOpen ? null : KEINE_HINWEISE);
  const manager = useMemo(
    () =>
      new WorldInputManager({
        padLayout: { hud: true, dpad: 'hud' },
        padContext: () => nearIdRef.current !== null,
        // `C` schaltet hier die Ansicht (Modus-Taste), der Hecht bleibt auf `X`.
        hechtKeys: ['KeyX'],
        crouchKeys: ['KeyZ', 'KeyY'],
        onZoom: (steps) => {
          zoomRef.current = zoomOrbit(zoomRef.current, steps);
        },
      }),
    [],
  );
  const nearIdRef = useRef<string | null>(null);
  nearIdRef.current = drache.stand && !drache.stand.luft ? 'drache' : golfSpielt || golfFertig || golfNah !== null ? 'golf' : acker.panel ? 'ruebenacker' : turmNah ? 'turm' : gondelPanel ? 'gondel' : seeNahDran ? 'stausee' : near?.id ?? (tor ? `tor-${tor.welt}` : horst ? `greif-${horst.id}` : flug ? 'greif' : faehrt ? 'boot' : stempel ? `stempel-${stempel.id}` : gast ? `gast-${gast}` : beimBoot ? 'boot' : ortStelle ? `${ortStelle.ort}-${ortStelle.station}` : feldAn ? `feld-${feldAn.art === 'beet' ? feldAn.index : 'schild'}` : null);
  useEffect(() => {
    // In der Brille halten nur offene Tafeln an; in der Runde selbst bleibt das Drehen frei.
    const vrWartet = vrTafel !== null || golfKarteOffen || turmWahlOffen || seeWahlOffen || (gemeinsam !== null && !gemeinsamSpiel && !seeSpielt);
    manager.setSuspended(Boolean(overlayOpen) || (vrPresenting ? vrWartet : fensterOffen));
  }, [manager, overlayOpen, fensterOffen, vrPresenting, vrTafel, golfKarteOffen, turmWahlOffen, seeWahlOffen, gemeinsam, gemeinsamSpiel, seeSpielt]);
  // Wie in Minecraft: Ein offenes Fenster oder Menü gibt die Maus frei, damit man es anklicken kann; danach fängt ein Klick ins Spiel sie neu.
  useEffect(() => {
    if ((overlayOpen || fensterOffen) && typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
  }, [overlayOpen, fensterOffen]);
  const warpRef = useRef<((x: number, z: number, yaw?: number, hoehe?: number) => void) | null>(null);
  // Fremde Figur antippen oder anklicken (kurz, ohne Ziehen). Mit gefangener Maus zählt die Bildmitte.
  const waehlRef = useRef<FigurWahl | null>(null);
  const pickRef = useRef(onPickFigure);
  pickRef.current = overlayOpen || fensterOffen || vrPresenting ? undefined : onPickFigure;
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let start: { id: number; x: number; y: number; at: number } | null = null;
    const ziel = (t: EventTarget | null): boolean => t instanceof HTMLCanvasElement || (t instanceof HTMLElement && t.classList.contains('w3d-touch-swipe'));
    const down = (e: PointerEvent) => {
      // Ein zweiter Finger (Zoomen) ist kein Antippen.
      start = !start && e.button === 0 && ziel(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
    };
    const up = (e: PointerEvent) => {
      const s = start;
      start = null;
      const pick = pickRef.current;
      if (!pick || !s || s.id !== e.pointerId || e.timeStamp - s.at > 500 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) return;
      const gefangen = document.pointerLockElement;
      const rahmen = gefangen?.getBoundingClientRect();
      const id = waehlRef.current?.(rahmen ? rahmen.left + rahmen.width / 2 : e.clientX, rahmen ? rahmen.top + rahmen.height / 2 : e.clientY);
      if (!id) return;
      // Derselbe Klick soll nicht zugleich „Benutzen“ auslösen.
      window.setTimeout(() => manager.reset(), 0);
      pick(id);
    };
    const cancel = () => {
      start = null;
    };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('pointerup', up, true);
    el.addEventListener('pointercancel', cancel, true);
    return () => {
      el.removeEventListener('pointerdown', down, true);
      el.removeEventListener('pointerup', up, true);
      el.removeEventListener('pointercancel', cancel, true);
    };
  }, [manager]);
  const zumStart = () => {
    parcoursApi.current?.abbrechen();
    const p = RASTPLAETZE[0]!.pos;
    warpRef.current?.(p[0], p[2], -Math.PI / 2, p[1]);
  };
  const parcours: ParcoursSzene = {
    apiRef: parcoursApi,
    gefunden,
    onStand: (stand) => {
      setLaufStand(stand);
      setImParcours(stand.imGebiet);
    },
    onMutschel: (id) => {
      if (gefunden.has(id)) return;
      const neu = new Set(gefunden).add(id);
      mutschelnSchreiben(neu);
      setGefunden(neu);
      push(neu.size === MUTSCHELN.length ? 'Alle acht Mutscheln gefunden!' : `Mutschel gefunden (${neu.size} von ${MUTSCHELN.length})`, 'info');
    },
    onEreignis: (e, spur) => {
      if (e.art === 'start') {
        setErgebnis(null);
        push('Glockenlauf: Die Uhr läuft!', 'info');
        onSound?.('kenney-menue-auf', { volume: 0.6 });
      } else if (e.art === 'rast') {
        externRef.current({ art: 'rast', index: e.index });
        push(`${RASTPLAETZE[e.index]!.name}: ${formatRunClock(e.zeitMs)}`, 'info');
        onSound?.('kenney-jingle-stern', { volume: 0.5 });
        announce('rastplatz');
      } else if (e.art === 'sturz') {
        onSound?.('kenney-landen', { volume: 0.6 });
        announce('abgestuerzt');
      }
      else if (e.art === 'abbruch') push('Glockenlauf abgebrochen.', 'info');
      else if (e.art === 'ziel') {
        const stars = starsForTime(e.zeitMs, RICHTZEIT_MS);
        const update = record(e.zeitMs, stars);
        if (update.newBest) geistSpeichern(spur);
        onSound?.(update.newBest ? 'kenney-jingle-bestzeit' : 'kenney-jingle-ziel', { volume: 0.6 });
        announce(update.newBest ? 'bestzeit' : 'imZiel');
        setErgebnis({ ms: e.zeitMs, stars, newBest: update.newBest, stuerze: laufStand.lauf.stuerze });
      }
    },
  };
  // Lage der Figuren; die Punkte der Karte hängen davon ab, welches Blatt gezeigt wird.
  const horste = useMemo(() => greifHorste(welt), [welt]);
  const fliege = (nach: string, von: string | null = flugkarte) => {
    setFlugkarte(null);
    const f = von ? flugStart(welt, von, nach) : null;
    if (!f) return;
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    flugRef.current = f;
    setHorst(null);
    flugMelden();
    push(`Der Greif fliegt nach ${greifStation(nach)!.name}.`, 'info');
  };
  const tore = useMemo(() => baueNebenTore(welt).tore, [welt]);
  const hierBlatt = blattFuer(figuren.eigen[0], figuren.eigen[1], tore).id;
  // Die Blätter ändern sich nur mit der Stadt oder beim Wechsel in eine Nebenwelt.
  const nebenHier = nebenweltAn(figuren.eigen[0], figuren.eigen[1])?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blaetter = useMemo(() => kartenBlaetter(figuren.eigen[0], figuren.eigen[1], tore), [nebenHier, tore]);
  const [blattWahl, setBlattWahl] = useState<BlattId | null>(null);
  useEffect(() => {
    if (!karteOffen) setBlattWahl(null);
  }, [karteOffen]);
  const kartenBlatt = blaetter.find((b) => b.id === hierBlatt)!;
  const fensterBlatt = blaetter.find((b) => b.id === blattWahl) ?? kartenBlatt;
  const karte = karteBauen(figuren.eigen, figuren.andere, figuren.party, kartenBlatt);
  // Die nächsten Ziele der Geschichte; auf der Minikarte am Rand, wenn sie außerhalb liegen.
  const ziele = useMemo<readonly (readonly [number, number])[]>(
    () => (nebenHier ? [] : orte.flatMap((o) => o.story.ziele.map((id) => [o.stationen[id]!.x, o.stationen[id]!.z] as const))),
    [orte, nebenHier],
  );
  // Erkundetes: nur auf diesem Gerät. Nebenwelten liegen abseits und zählen nicht.
  const [erkundet] = useState(ladeErkundung);
  useEffect(() => {
    const [x, z] = figuren.eigen;
    if (!nebenHier && erkundet.aufdecken(x, z, flugRef.current ? SICHT_FLUG : SICHT_FUSS)) merkeErkundung(erkundet);
  }, [figuren, erkundet, nebenHier]);
  const kartenLage = useMemo<KartenLage>(() => ({ ...figuren, marke, ziele, erkundet }), [figuren, marke, ziele, erkundet]);

  // --- Soziales und Schutz ---
  const blasePref = useSyncExternalStore(subscribeBubblePref, getBubblePref, () => true);
  const blaseRef = useRef(blasePref);
  blaseRef.current = blasePref;
  const [ruhe, setRuheState] = useState(() => readCalmMode(typeof localStorage === 'undefined' ? null : localStorage));
  // Klassenstadt: „Ruhe bitte“ der Klassenleitung wirkt wie der eigene Ruhemodus (der Server hält die Sätze der anderen ohnehin an).
  const ruheKlasse = roomState?.room?.klassenstadt?.quiet === true;
  const ruheRef = useRef(ruhe || ruheKlasse);
  ruheRef.current = ruhe || ruheKlasse;
  const setRuhe = (on: boolean) => {
    setRuheState(on);
    writeCalmMode(typeof localStorage === 'undefined' ? null : localStorage, on);
  };
  const remoteEmotes = useMemo(() => new RemoteEmotes(), []);
  const ownEmote = useRef<{ action: string; until: number } | null>(null);
  const bubbles = useMemo(() => new PhraseBubbles(), []);
  const marks = useMemo(() => new PointMarks(), []);
  const bubbleOverlay = useRef<HTMLDivElement>(null);
  const { show: namen, menuItem: namenItem } = useNamensschilder();
  const namenHoehe = useRef(0);
  namenHoehe.current = namen ? 22 : 0;
  const lastEmoteAt = useRef<number | null>(null);
  const lastPhraseAt = useRef<number | null>(null);
  // Party und Raum haben verschiedene Kennungen; wie im Leuteband gilt der Name als Brücke.
  const partyRef = useRef<ReadonlySet<string>>(new Set());
  const partyNamen = new Set((people?.people ?? []).filter((p) => p.party).map((p) => p.name));
  partyRef.current = new Set(remotes.flatMap((r) => (partyNamen.has(namesRef.current.get(r.id) ?? '') ? [r.id] : [])));
  const fades = useRef(new Map<string, RefObject<number>>());
  const fade = useCallback((id: string): RefObject<number> => {
    let ref = fades.current.get(id);
    if (!ref) {
      ref = { current: 1 };
      fades.current.set(id, ref);
    }
    return ref;
  }, []);
  const ownId = you ?? 'ich';
  const golfPrivat = roomState?.room ? !roomState.room.dorf && roomState.room.voiceOff !== 'public' : false;
  const ownPos = useRef<readonly [number, number, number]>([SPAWN[0], 0, SPAWN[1]]);
  const ownPoseRef = useMemo<RefObject<{ pos: readonly number[] }>>(() => ({ get current() { return { pos: ownPos.current }; } }), []);
  const ownYaw = useRef(0);
  const poseOf = useCallback(
    (id: string): readonly [number, number, number] | null => (id === ownId ? ownPos.current : poseRefs.current.get(id)?.current.pos ?? null),
    [ownId],
  );

  const sendEmote = useCallback(
    (id: string) => {
      const def = emoteById(id);
      const now = Date.now();
      if (!def || def.needsPet || !emoteReady(lastEmoteAt.current, now)) return;
      lastEmoteAt.current = now;
      ownEmote.current = { action: def.action, until: now + emoteDuration(def) };
      if (you) transportRef.current?.sendEvent(emoteEvent(id, you));
      const text = emoteText('Du', id);
      if (text) push(text, 'info');
      if (def.marker) {
        const p = ownPos.current;
        const yaw = ownYaw.current;
        const x = p[0] + Math.sin(yaw) * POINT_DISTANCE;
        const z = p[2] + Math.cos(yaw) * POINT_DISTANCE;
        marks.add({ memberId: ownId, x, y: hoeheBei(welt, x, z), z, at: now });
      }
    },
    [marks, ownId, push, welt, you],
  );
  const sendPhrase = useCallback(
    (id: number) => {
      const text = phraseText(id);
      const now = Date.now();
      if (text === null || !phraseReady(lastPhraseAt.current, now)) return;
      lastPhraseAt.current = now;
      bubbles.add(ownId, id, now);
      if (you) transportRef.current?.sendEvent(phraseEvent(id, you));
      push(`Du: ${text}`, 'info');
    },
    [bubbles, ownId, push, you],
  );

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
      const transport = new MeshHostTransport<MutschelEvent, unknown>({
        bridge,
        localMemberId: you,
        serverUrl: iceServerUrl ?? undefined,
        forceFallback: Boolean(forceFallback),
        plausibility: { bounds: { minX: -WORLD_NET_RADIUS, maxX: MUTSCHELBACH_SCENE_MAX_X, minY: -20, maxY: 700, minZ: -WORLD_NET_RADIUS, maxZ: WORLD_NET_RADIUS }, dragonSpeed: WORLD_DRAGON_MAX_SPEED },
        travelTargets: MUTSCHELBACH_TRAVEL_TARGETS,
        flightPaths: MUTSCHELBACH_FLIGHT_PATHS,
        // Nur Emotes und Schnellsätze mit fester Kennung; der Absender kommt vom Transport und ist nicht fälschbar.
        eventFilter: (from, ev) => isValidMutschelEvent(ev, from),
        snapshotProvider: () => null,
      });
      transportRef.current = transport;
      (window as unknown as { __mutschelNet?: unknown }).__mutschelNet = {
        get peers() {
          return [...poseRefs.current.entries()].map(([id, r]) => ({ id, pos: r.current.pos }));
        },
      };
      const offEvent = transport.onEvent((from, ev) => {
        // Minigolf: nur Zahlen. Bälle sieht, wer in der Nähe steht; die Karte zählt nur unter Bekannten.
        if (ev.type === 'feld') {
          if (namesRef.current.has(from)) setFremdeFelder((alt) => (alt.get(from)?.join() === ev.b.join() ? alt : new Map(alt).set(from, ev.b)));
          return;
        }
        if (ev.type === 'golf') {
          if (namesRef.current.has(from)) golfApi.current.fremd?.(from, ev.s);
          return;
        }
        if (ev.type === 'schlitten') {
          if (namesRef.current.has(from)) freundeApi.current(from, ev);
          return;
        }
        if (ev.type === 'golfkarte') {
          if (namesRef.current.has(from)) setGolfKarten((m) => new Map(m).set(from, ev.k));
          return;
        }
        // Ausgeblendete Personen stehen nicht mehr im Raum der Web-App: ihre Ereignisse entfallen.
        const pose = poseRefs.current.get(from);
        if (!pose || !namesRef.current.has(from)) return;
        const name = namesRef.current.get(from) ?? 'Jemand';
        const d = fremdeDarstellung({ distance: bubbleDistance(pose.current.pos, ownPos.current), blase: blaseRef.current, ruhe: ruheRef.current, versteckt: false });
        if (ev.type === 'emote') {
          if (!d.emotes) return;
          const text = emoteText(name, ev.id);
          if (text) push(text, 'info');
          remoteEmotes.start(from, ev.id, Date.now());
          if (emoteById(ev.id)?.marker) {
            const x = pose.current.pos[0] + Math.sin(pose.current.yaw) * POINT_DISTANCE;
            const z = pose.current.pos[2] + Math.cos(pose.current.yaw) * POINT_DISTANCE;
            marks.add({ memberId: from, x, y: hoeheBei(weltRef.current, x, z), z, at: Date.now() });
          }
          return;
        }
        if (ev.type === 'phrase') {
          if (!d.saetze) return;
          const text = phraseText(ev.id);
          if (text === null) return;
          bubbles.add(from, ev.id, Date.now());
          push(`${name}: ${text}`, 'info');
        }
      });
      let last = '';
      const sync = (room: RoomMessage | null) => {
        if (!room) return;
        transport.syncRoom(room);
        const peers = room.members.filter((m) => m.id !== you && m.connected && Boolean(m.world));
        const sig = peers.map((m) => `${m.id}:${m.name}:${m.figure ?? ''}`).join('|');
        if (sig === last) return;
        last = sig;
        const ids = new Set(peers.map((m) => m.id));
        namesRef.current = new Map(peers.map((m) => [m.id, m.name]));
        for (const key of [...poseRefs.current.keys()]) {
          if (ids.has(key)) continue;
          poseRefs.current.delete(key);
          remoteEmotes.forget(key);
          bubbles.forget(key);
          marks.forget(key);
          fades.current.delete(key);
        }
        setRemotes(peers.map((m) => ({ id: m.id, spec: remoteSpec(m.figure, m.name, m.id) })));
      };
      sync(connection.getState().room);
      const off = connection.subscribe(() => sync(connection.getState().room));
      const offCorr = transport.onCorrection(() => {});
      cleanup = () => {
        off();
        offEvent();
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
  }, [connection, you, iceServerUrl, forceFallback, push, remoteEmotes, bubbles, marks, ownPos]);

  // Das eigene Feld an die Runde: bei jeder Änderung, wenn jemand dazukommt, und zur Sicherheit alle paar Sekunden.
  const feldStand = feldRunde && feld ? feldCodes(feld.beete).join() : '';
  const rundeGroesse = remotes.length;
  useEffect(() => {
    if (!feldStand || !you || rundeGroesse === 0) return;
    const senden = () => transportRef.current?.sendEvent({ type: 'feld', by: you, b: feldStand.split(',').map(Number) });
    const bald = window.setTimeout(senden, 800);
    const oft = window.setInterval(senden, 10_000);
    return () => {
      window.clearTimeout(bald);
      window.clearInterval(oft);
    };
  }, [feldStand, you, rundeGroesse]);

  // --- Tasten und Controller des HUD ---
  const onHudAction = useCallback(
    (id: string) => {
      if (id === 'benutzen') useKey.current?.();
      else if (id === 'wahl') zweiterKnopf.current?.();
      else if (id === 'mode') zoomRef.current = cycleOrbit(zoomRef.current);
      else if (id === 'radial') setAnsicht((a) => (a === null ? 'main' : null));
      else if (id === 'map') {
        if (vrKarteUmschalten.current) vrKarteUmschalten.current();
        else setKarteOffen((o) => !o);
      }
    },
    [],
  );
  // Beim Wechsel zwischen Land und Wasser verschwinden Daumenknöpfe: nichts darf gedrückt bleiben.
  useEffect(() => {
    manager.setTouchButton('crouch', false);
    manager.setTouchButton('sprint', false);
    manager.setTouchButton('primary', false);
  }, [manager, imWasser, golfSpielt, imParcours]);
  const wasserHinweis = useRef(false);
  useEffect(() => {
    if (!imWasser || wasserHinweis.current) return;
    wasserHinweis.current = true;
    push('Du schwimmst. Mit Tauchen geht es hinunter, mit Springen wieder hinauf.', 'info');
  }, [imWasser, push]);
  useHudKeys({ spec: MUTSCHEL_HUD, mode: modus, onAction: onHudAction, enabled: !fensterOffen && !overlayOpen && !vrPresenting });
  useHudPad({ spec: MUTSCHEL_HUD, mode: modus, onAction: onHudAction, enabled: !fensterOffen && !overlayOpen && !vrPresenting });
  const legende = useMemo(
    () =>
      // Im Glockenlauf zählt das Ducken: Die Leiste nennt es, sonst fiele es hinten herunter.
      modus === 'parcours' && device !== 'touch'
        ? device === 'gamepad'
          ? [{ key: 'A', verb: 'Springen', action: 'jump' }, { key: 'B', verb: 'Ducken', action: 'ducken' }, { key: 'L3', verb: 'Rennen', action: 'sprint' }, { key: 'Start', verb: 'Menü', action: null }]
          : [{ key: 'WASD', verb: 'Laufen', action: null }, { key: 'Leertaste', verb: 'Springen', action: 'jump' }, { key: 'Z', verb: 'Ducken', action: 'ducken' }, { key: 'Umschalt', verb: 'Rennen', action: 'sprint' }, { key: 'C', verb: 'Ansicht', action: 'mode' }]
        : modus !== 'golf' || device === 'touch'
        ? legendEntries(MUTSCHEL_HUD, modus, device)
        : device === 'gamepad'
          ? [{ key: 'R-Stick', verb: 'Zielen', action: null }, { key: 'RT', verb: 'Schlagen', action: 'schlag' }, { key: 'LT', verb: 'Aufhören', action: 'benutzen' }]
          : [{ key: 'A D', verb: 'Zielen', action: null }, { key: 'Leertaste', verb: 'Schlagen', action: 'schlag' }, { key: 'E', verb: 'Aufhören', action: 'benutzen' }],
    [modus, device],
  );
  const thumbs = useMemo(
    () => (MUTSCHEL_HUD.modes.find((m) => m.id === modus)!.touchActions ?? []).map((id) => MUTSCHEL_HUD.actions.find((a) => a.id === id)).filter((a): a is ActionDef => Boolean(a)),
    [modus],
  );
  const pressThumb = useCallback(
    (action: ActionDef, down: boolean) => {
      if (action.worldInput) manager.setTouchButton(action.worldInput, down);
      else if (action.id === 'tauchen' || action.id === 'ducken') manager.setTouchButton('crouch', down);
      else if (down && action.id === 'benutzen') useKey.current?.();
      else if (down && action.id === 'mode') zoomRef.current = cycleOrbit(zoomRef.current);
    },
    [manager],
  );

  const rufeDrachen = () => {
    if (drache.ref.current.d || flugRef.current || nebenHier || vrPresenting || schlitten.lageRef.current.aktiv || schlitten.lageRef.current.gondel !== null || rundeLaeuft || turmLaeuft || golfSpielt || fahrtRef.current) return;
    const [x, y, z, yaw] = drache.ortRef.current;
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    setMenuOffen(false);
    manager.stopAutoRun();
    // Wer hoch in der Luft ist (Gleitschirm, Sturz), steigt im Flug auf.
    drache.rufen(x, y, z, yaw, y - standHoehe(welt.relief, x, z) > 5);
    push('Dein Drache ist da. Springen hebt ab, Klick oder Umschalt gibt Schwung.', 'info');
  };
  const absteigenVomDrachen = () => {
    const d = drache.ref.current.d;
    if (!d || d.luft) return;
    // Neben dem Drachen absteigen (der Sprung dorthin räumt den Drachen weg).
    const [ax, az] = freierPlatz(welt, d.x + Math.cos(d.yaw) * 2.2, d.z - Math.sin(d.yaw) * 2.2);
    warpRef.current?.(ax, az);
  };
  // Taste V ruft den Drachen.
  const rufRef = useRef(rufeDrachen);
  rufRef.current = rufeDrachen;
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || overlayRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      rufRef.current();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, []);
  const reisen = (id: string) => {
    parcoursApi.current?.abbrechen();
    const z = schnellreiseZiel(id) ?? landzielAnkunft(welt, id, tore);
    if (z) warpRef.current?.(z.x, z.z, z.yaw);
    else push('Dort ist gerade alles verbaut.', 'warning');
  };
  const grafik = useGrafik();
  /** Vor dem Start der Sitzung schließt, was am Bildschirm offen ist. */
  const enterVr = () => {
    setMenuOffen(false);
    setAnsicht(null);
    setKarteOffen(false);
    setHilfeOffen(false);
  };

  const grafikMenue = useGrafikMenue();
  const dpr = useGrafikDpr();
  const menuSections: WorldMenuSection[] = [
    {
      id: 'view',
      items: [
        ...immersionMenuItems(vm, 'Blick mit der Maus, Mausrad zoomt, Klick benutzt'),
        ...grafikMenue,
        { id: 'ansicht', label: 'Ansicht wechseln', hint: 'Ich-Ansicht, normal, weit: Mausrad, zwei Finger, Taste C oder Steuerkreuz hoch', onSelect: () => (zoomRef.current = cycleOrbit(zoomRef.current)), stay: true, attrs: { 'data-option': 'ansicht' } },
        { id: 'karte', label: 'Karte', hint: 'Mit Schnellreise; Taste M, Select am Controller', onSelect: () => setKarteOffen(true) },
        { id: 'stempelbuch', label: `Stempelbuch (${stempelZahl(gesammelt)} von ${STEMPEL_LAENDER.length})`, hint: 'In jedem Land wartet ein Stempel', onSelect: () => setBuchOffen(true), attrs: { 'data-action': 'stempelbuch' } },
        namenItem,
        { id: 'schutzblase', label: 'Schutzblase', hint: 'Fremde in der Nähe werden durchsichtig, ihre Gesten entfallen', checked: blasePref, onToggle: setBubblePref, attrs: { 'data-option': 'schutzblase' } },
        { id: 'ruhe', label: 'Ruhemodus', hint: 'Blendet Sprechblasen und Gesten anderer aus', checked: ruhe, onToggle: setRuhe, attrs: { 'data-option': 'ruhemodus' } },
        // Nur mit VR-fähigem Browser, wie in den anderen Welten; sonst ändert sich das Menü nicht.
        ...(vrSupported
          ? [
              {
                id: 'vr-brille',
                label: 'VR-Brille',
                content: (
                  <WorldVrButton
                    store={vrStore}
                    className="bub-game-button"
                    onEnter={enterVr}
                    onError={(m) => push(m, 'warning')}
                  />
                ),
              },
              ...vrLocomotionToggles(vrLoco, setVrLoco, { noView: true, noTeleport: true, palette: false }),
            ]
          : []),
      ],
    },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Stick und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !you
        ? [
            ...(onCreateRoom ? [{ id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
            ...(onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
          ]
        : [
            ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
            ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
          ],
    },
    {
      id: 'weg-zeigen',
      title: 'Zeig mir den Weg',
      hint: 'Du läufst selbst, eine Fahne zeigt, wohin',
      items: [
        ...(marke ? [{ id: 'ziel-weg', label: `Ziel entfernen (${marke.name})`, onSelect: () => setMarke(null), attrs: { 'data-option': 'ziel-weg' } }] : []),
        ...(marke ? [{ id: 'ziel-fuehren', label: fuehrt ? 'Begleiter zurückrufen' : 'Begleiter führt mich', onSelect: () => setFuehrt((f) => !f), attrs: { 'data-option': 'ziel-fuehren' } }] : []),
        ...wegZiele(welt).map((z) => ({ id: `weg-${z.id}`, label: z.name, onSelect: () => zeigeWeg(z), attrs: { 'data-weg': z.id } })),
      ],
    },
    {
      id: 'schnellreise',
      title: 'Schnellreise',
      hint: 'Setzt dich an den Eingang des Stadtteils',
      items: [
        ...(drache.stand || nebenHier ? [] : [{ id: 'drache', label: 'Drache rufen', hint: 'Selbst fliegen: gleiten, stürzen, steigen', onSelect: rufeDrachen, attrs: { 'data-option': 'drache' } }]),
        ...(drache.stand && !drache.stand.luft ? [{ id: 'drache-ab', label: 'Vom Drachen absteigen', onSelect: absteigenVomDrachen, attrs: { 'data-option': 'drache-ab' } }] : []),
        ...SCHNELLREISE.map((z) => ({ id: `reise-${z.id}`, label: z.name, onSelect: () => reisen(z.id), attrs: { 'data-schnellreise': z.id } })),
        ...orte.map((o) => ({ id: o.id, label: o.label, hint: o.hint, onSelect: () => warpRef.current?.(...o.ankunft), attrs: { 'data-schnellreise': o.id } })),
        { id: 'minigolf', label: 'Minigolf-Park', hint: 'Vor dem Nordtor, an die erste Bahn', onSelect: () => golfGehe(1), attrs: { 'data-schnellreise': 'minigolf' } },
        ...(golfSpielt || golfRunde.karte.some((n) => n > 0) ? [{ id: 'golfkarte', label: 'Minigolf: Ergebniskarte', onSelect: () => setGolfKarteOffen(true), attrs: { 'data-option': 'golfkarte' } }] : []),
        { id: 'turmplatz', label: 'Turmplatz (Turmbau)', hint: 'Vor dem Gartentor, an die Tafel', onSelect: () => { golfEnde(); aufstehen(); warpRef.current?.(TURM_START.x, TURM_START.z, TURM_START.yaw); }, attrs: { 'data-schnellreise': 'turmplatz' } },
        { id: 'ruebenacker', label: 'Königsgarten (Rübenacker)', hint: 'Bei der Streuobstwiese, an den Spieltisch', onSelect: () => { golfEnde(); aufstehen(); warpRef.current?.(ACKER_ANKUNFT.x, ACKER_ANKUNFT.z, ACKER_ANKUNFT.yaw); }, attrs: { 'data-schnellreise': 'ruebenacker' } },
        { id: 'stausee', label: 'Stausee Glems', hint: 'Auf die Alb an die Infotafel', onSelect: () => { golfEnde(); aufstehen(); warpRef.current?.(SEE_START.x, SEE_START.z, SEE_START.yaw); }, attrs: { 'data-schnellreise': 'stausee' } },
        { id: 'schlittenbahn', label: 'Schlittenbahn (Probefahrt)', hint: 'Vom Mutschelhorn ins Tal gegen die Uhr', onSelect: () => { golfEnde(); aufstehen(); schlitten.start('zeit'); }, attrs: { 'data-schnellreise': 'schlitten' } },
        { id: 'schlittenrennen', label: 'Schlittenrennen', hint: 'Gegen drei Computergegner', onSelect: () => { golfEnde(); aufstehen(); schlitten.start('rennen'); }, attrs: { 'data-schnellreise': 'schlittenrennen' } },
        ...(freundeDa && freunde.ruf.art === 'aus' && !schlitten.stand.aktiv
          ? [{ id: 'schlittenfreunde', label: 'Schlittenrennen mit Freunden', hint: 'Lädt die anderen im privaten Raum oder in deiner Party ein', onSelect: freunde.rufen, attrs: { 'data-option': 'schlittenfreunde' } }]
          : []),
        { id: 'gondel', label: 'Gondel (Talstation)', hint: 'Zur Seilbahn aufs Mutschelhorn', onSelect: () => { golfEnde(); aufstehen(); warpRef.current?.(GONDEL_TAL[0] - 6, GONDEL_TAL[1] - 4); }, attrs: { 'data-schnellreise': 'gondel' } },
        ...(schlitten.stand.aktiv ? [{ id: 'schlitten-ende', label: 'Schlittenfahrt abbrechen', onSelect: schlitten.ende, attrs: { 'data-option': 'schlitten-ende' } }] : []),
        { id: 'glockenlauf', label: 'Glockenlauf (Parcours)', hint: 'An den Start bei der Marienkirche', onSelect: zumStart, attrs: { 'data-schnellreise': 'glockenlauf' } },
        // Während des Laufs: aufhören, ohne wegzureisen; dann setzt ein Sturz nicht mehr zurück.
        ...(laufStand.lauf.phase === 'running' ? [{ id: 'glockenlauf-ende', label: 'Lauf abbrechen', hint: 'Danach kannst du frei üben', onSelect: () => parcoursApi.current?.abbrechen(), attrs: { 'data-option': 'glockenlauf-ende' } }] : []),
      ],
    },
    {
      id: 'schnellreise-land',
      title: 'Schnellreise ins Land',
      hint: 'Setzt dich in die Landschaft oder vor das Tor',
      items: LANDZIELE.map((z) => ({ id: `reise-${z.id}`, label: z.name, onSelect: () => reisen(z.id), attrs: { 'data-schnellreise': z.id } })),
    },
    {
      id: 'world',
      items: [...(menuExtra ?? []), ...(onEditCity && !neben ? [{ id: 'stadt-bearbeiten', label: 'Stadt bearbeiten', hint: 'Öffnet den Editor dort, wo du stehst (nur auf diesem Gerät sichtbar, solange du nichts veröffentlichst)', onSelect: () => onEditCity(ownPos.current[0], ownPos.current[2]) }] : []), { id: 'hilfe', label: 'Hilfe', hint: 'Anlaufstellen, wenn dich etwas ärgert', onSelect: () => setHilfeOffen(true) }],
    },
  ];

  const lage = useMemo(() => {
    const r = placement?.rects;
    const el = stageRef.current;
    const w = el?.clientWidth ?? 1280;
    const h = el?.clientHeight ?? 800;
    return panelLage(w, h, [r?.touchMove, r?.touchActions, r?.keyLegend]);
  }, [placement]);

  const golfZeilen = (): KartenZeile[] => [
    { id: ownId, name: 'Du', karte: golfRunde.karte, ich: true },
    // Öffentlich nur die eigene Party; in privaten Räumen alle, die mitspielen.
    ...remotes.flatMap((r) => {
      const k = golfKarten.get(r.id);
      const name = namesRef.current.get(r.id);
      return k && name && (golfPrivat || partyRef.current.has(r.id)) ? [{ id: r.id, name, karte: k }] : [];
    }),
  ];

  // --- VR-Tafeln: Ortsanzeige mit Ereignisband (Anzeige-Tafel), „Sagen und Gesten“ und Ortsknöpfe (Ort-Tafel). ---
  const vrWahl = (id: string) => {
    if (id === 'zu') setVrTafel(null);
    else if (id === 'zurueck') setVrTafel('main');
    else if (id === 'golf:zu' || id === 'golf:neu') {
      triggerSperre.current = true;
      if (id === 'golf:neu') golfNeu();
      else setGolfKarteOffen(false);
    }
    else if (id === 'gesten' || id === 'mehr' || id === 'reise' || id === 'reise-land') setVrTafel(id);
    else if (id === 'karte') karteOeffnen();
    else if (id === 'buch') buchOeffnen();
    else if (id === 'ziele') {
      setVrSeite(0);
      setVrTafel('ziele');
    } else if (id === 'marke-weg') {
      triggerSperre.current = true;
      setMarke(null);
    } else if (id.startsWith('k:')) {
      triggerSperre.current = true;
      setVrSicht((s) => vrSichtNach(id, s, figuren.eigen));
    } else if (id.startsWith('ziel:')) {
      triggerSperre.current = true;
      const e = kartenEintraege(welt).find((x) => x.id === id.slice(5));
      if (e) zeigeWeg({ ...e, zeichen: e.zeichen ?? 'flagge', farbe: e.farbe ?? '#c62f1c' });
    } else if (id.startsWith('z:')) {
      const z = wegZiele(welt).find((x) => x.id === id.slice(2));
      setVrTafel(null);
      if (z) zeigeWeg(z);
    } else if (id.startsWith('seite:')) {
      triggerSperre.current = true;
      setVrSeite(Number(id.slice(6)));
    } else if (id.startsWith('stempel:')) {
      triggerSperre.current = true;
      setVrStempel(id.slice(8));
    } else if (id === 'stempel-weg') {
      const stelle = stellen.find((s) => s.id === vrStempel);
      setVrTafel(null);
      if (stelle) zeigeWeg({ id: `stempel-${stelle.id}`, name: `Stempel ${stelle.name}`, x: stelle.x, z: stelle.z, zeichen: 'flagge', farbe: '#2f6c3d' });
    }
    else if (id.startsWith('reise:')) {
      setVrTafel(null);
      const ziel = id.slice(6);
      if (ziel === 'muehle' && muehlenBau) warpRef.current?.(muehlenBau.ankunft[0], muehlenBau.ankunft[1], -Math.PI / 2);
      else reisen(ziel);
    } else if (id.startsWith('flug:')) {
      setVrTafel(null);
      if (horst) fliege(id.slice(5), horst.id);
    }
    else if (id === 'blase') setBubblePref(!blasePref);
    else if (id === 'ruhe') setRuhe(!ruhe);
    else if (id === 'hilfe') nachVr(() => setHilfeOffen(true));
    else if (id.startsWith('g:')) setVrTafel({ gruppe: id.slice(2) });
    else if (id.startsWith('p:')) {
      sendPhrase(Number(id.slice(2)));
      setVrTafel(null);
    } else if (id.startsWith('e:')) {
      sendEmote(id.slice(2));
      setVrTafel(null);
    } else if (id.startsWith('ort:')) {
      const knopf = panel?.buttons[Number(id.slice(4))];
      setVrTafel(null);
      if (knopf) (knopf.bleibt ? knopf.run : () => nachVr(knopf.run))();
    }
  };
  const vrHud = (): Omit<XrHudProps, 'onCapture'> => {
    const zeilen: NonNullable<XrHudProps['info']['feed']>[number][] = [];
    if (panel) {
      // Der Abzug, der den Knopf drückt, gilt danach nicht noch einmal in der Welt (z. B. Aussteigen und sofort wieder Einsteigen).
      const druecken = () => {
        triggerSperre.current = true;
        act();
      };
      const knoepfe = panel.buttons.slice(0, 1).map((b) => ({ label: b.label, onPress: druecken }));
      // Mehr Knöpfe oder ein Text, der nicht in eine Zeile passt: die große Tafel zeigt alles.
      if (panel.buttons.length > 1 || (panel.text?.length ?? 0) > 0) knoepfe.push({ label: 'Mehr', onPress: () => setVrTafel('ort') });
      zeilen.push({ id: 'ort', text: panel.titel, ...(knoepfe.length > 0 ? { actions: knoepfe } : {}) });
    }
    zeilen.push(...feed.lines.slice(-1));
    return {
      spec: MUTSCHEL_HUD,
      mode: golfSpielt ? 'golf' : 'laufen',
      view: 'ego',
      carrier: vrTraeger,
      info: {
        goal: golfSpielt && golfRunde.bahn !== null
          ? golfAnzeige(golfRunde, golfStand)
          : { title: district, note: you ? `Raum mit ${remotes.length + 1} ${remotes.length === 0 ? 'Person' : 'Personen'}` : meta.name },
        feed: zeilen,
      },
      // Keine Fenster-Tafel: der linke Stick und der Knopf öffnen die Ort-Tafel mit allen Schnellsätzen.
      reactions: { label: 'Sagen und Gesten', tiles: [], onPick: () => {} },
      open: null,
      onOpen: (next) => {
        if (next === 'radial') setVrTafel(vrTafel === null || vrTafel === 'ort' ? 'main' : null);
      },
      // X links wäre „Ansicht“: in der Brille gibt es nur die Ich-Ansicht, die Bildschirm-Kamera bleibt, wie sie war.
      onAction: (id) => {
        if (id !== 'mode') onHudAction(id);
      },
      tafel: golfKarteOffen
        ? { model: golfKartenTafel(golfZeilen(), golfBest), onPress: vrWahl }
        : vrTafel === null
          ? vrRunde && ruhigeKennung === rundenKennung
            ? {
                model: vrRunde.model,
                onPress: (id: string) => {
                  triggerSperre.current = true;
                  vrRunde.onPress(id);
                },
              }
            : null
          : vrTafel === 'ort'
            ? panel
              ? { model: ortTafel(panel.titel, panel.text, panel.buttons.map((b) => b.label)), onPress: vrWahl }
              : null
            : vrTafel === 'greif'
              ? horst
                ? { model: greifTafel(horst.id, GREIF_STATIONEN.filter((z) => z.id !== horst.id)), onPress: vrWahl }
                : null
              : vrTafel === 'reise'
                ? { model: reiseTafel('stadt', [...SCHNELLREISE, ...(story && muehlenBau ? [{ id: 'muehle', name: 'Mühle an der Echaz' }] : [])]), onPress: vrWahl }
                : vrTafel === 'reise-land'
                  ? { model: reiseTafel('land', LANDZIELE), onPress: vrWahl }
                  : vrTafel === 'karte'
                    ? { model: karteTafel(kachelnZu(welt, STIL_GEMALT), kartenEintraege(welt), vrSicht, kartenLage, vrKachelStand), onPress: vrWahl }
                    : vrTafel === 'buch'
                      ? { model: stempelTafel(gesammelt, vrStempel, vrStempelBilder.current, (id) => stellen.some((s) => s.id === id)), onPress: vrWahl }
                      : vrTafel === 'ziele'
                        ? { model: zieleTafel(wegZiele(welt), vrSeite, marke?.name), onPress: vrWahl }
            : { model: sagenTafel(vrTafel, { blase: blasePref, ruhe }), onPress: vrWahl },
    };
  };

  return (
    <div ref={stageRef} className="mutschelbach-stage" data-world={WELT_ID} style={{ background: '#bfe3f2' }}>
      <WorldVrReturn store={vrStore} blocked={fensterOffen || Boolean(overlayOpen)} onEnter={enterVr} onError={(m) => push(m, 'warning')} />
      <Canvas camera={{ fov: KAMERA_FOV, near: 0.2, far: 4000 }} dpr={dpr} gl={FARBEN_GL}>
        <GrafikRegler />
        <Leuchten />
        <Szene
          {...(onLadeschritt ? { onLadeschritt } : {})}
          werkInhalt={werk?.inhalt}
          werkBlocker={werk?.blocker}
          marke={marke}
          onDa={zielErreicht}
          fuehrt={fuehrt}
          onMeldung={push}
          welt={welt}
          spec={playerFigure}
          transportRef={transportRef as RefObject<MeshHostTransport<unknown, unknown> | null>}
          remotes={remotes}
          poseRefs={poseRefs}
          onNear={setNear}
          onBank={setBank}
          sitzRef={sitzRef}
          onAufstehen={aufstehen}
          onDistrict={setDistrict}
          onMusikOrt={setKlangOrt}
          onWasser={setImWasser}
          onUnterWasser={setUnterWasser}
          overlayRef={overlayRef}
          start={start}
          useKey={useKey}
          zoomRef={zoomRef}
          onSound={onSound}
          manager={manager}
          waehlRef={waehlRef}
          warpRef={warpRef}
          parcours={parcours}
          onMap={onMap}
          sozial={{ blase: blaseRef, ruhe: ruheRef, remoteEmotes, ownEmote, fade, bubbles, marks, bubbleOverlay, partyRef, ownPoseRef, namesRef, namenHoehe, ownId, poseOf, ownPos, ownYaw }}
          {...(tables ? { tables } : {})}
          blickRef={blickRef}
          onBlickEnde={blickEnde}
          onAuenOrt={setAuenOrt}
          onTor={setTor}
          acker={acker}
          golf={{
            spielt: golfSpielt,
            apiRef: golfApi,
            onNah: setGolfNah,
            onAbbruch: golfEnde,
            onStand: setGolfStand,
            onSchlag: (s) => {
              if (you) transportRef.current?.sendEvent({ type: 'golf', by: you, s });
            },
            onAusgang: golfAusgang,
          }}
          turm={{ lageRef: turmLage, aktiv: turmLaeuft, onNah: setTurmNah, onAbbruch: turmAbbruch }}
          schlitten={schlitten}
          drache={drache}
          see={{ lageRef: seeLage, aktiv: seeLaeuft, onNah: setSeeNah, onAbbruch: seeAbbruch }}
          greif={{ horste, flugRef, fliegt: flug !== null, onHorst: setHorst, onEnde: flugEnde }}
          feld={{ parzellen, eigene: eigeneParzelle, beete: feld?.beete ?? [], nachbarn, onNah: setFeldAn, onNachbar: setBeiNachbar }}
          muehle={{ bau: muehlenBau, story }}
          markt={{ bau: marktBau, story: marktStory }}
          glocke={{ bau: glockenBau, story: glockeStory }}
          frosch={{ bau: froschBau, story: froschStory }}
          auftraege={auftraege}
          geschichten={{ orte, onStelle: setOrtStelle }}
          mitmachen={{ gasthof: gastAus, stellen, gesammelt, runde, fahrtRef, faehrt, fest, onStempel: setStempel, onGast: setGast, onAmBoot: setBeimBoot, onFahrtEnde: fahrtEnde }}
          onNeben={setNebenId}
          dammStufe={dammStufe}
          vr={{ presenting: vrPresenting, walk: vrWalk, turn: vrLoco.turn, vignette: vrLoco.vignette, comfort: vrComfort, triggerSperre, traeger: vrTraeger }}
        />
        {vrSupported && (
          <WorldVrWalkScene
            store={vrStore}
            api={vrWalk}
            showArms={vrPresenting && vrLoco.arms}
            arms={{
              look: vrArmLook(FIGURE_SKIN[playerFigure.skin] ?? FIGURE_SKIN[1], playerFigure.top.form, FIGURE_COLORS[playerFigure.top.color] ?? FIGURE_COLORS[5]),
              build: playerFigure.build,
              forearmsRef: vrForearms,
            }}
          />
        )}
        {vrPresenting && (
          <>
            {/* Nur die Komfort-Abdunklung; die Kamera lenkt die Brille. */}
            <WorldCameraRig mode="first" targetRef={KEIN_ZIEL} comfortVignetteRef={vrComfort} />
            <Suspense fallback={null}>
              <XrHudLazy {...vrHud()} onCapture={(hand, captured) => manager.setXrCapture(hand, captured)} />
            </Suspense>
          </>
        )}
      </Canvas>
      {unterWasser && <div aria-hidden className="mutschelbach-unterwasser" />}
      <SprechblasenBehaelter overlayRef={bubbleOverlay} plaetze={BUBBLE_MAX} />
      <HudRoot
        spec={MUTSCHEL_HUD}
        mode={modus}
        touch={touchShown}
        onPlaced={setPlacement}
        widgets={{
          menuButton: <WorldMenu title={meta.name} subtitle={district} onBack={onBack} sections={menuSections} open={menuOffen} onOpenChange={setMenuOffen} />,
          people: <PeopleBand {...(people ?? { people: [] })} actions={[...(people?.actions ?? []), { id: 'sozial', label: 'Sagen und Gesten', hint: 'Schnellsätze, Gesten, Schutz', onSelect: () => setAnsicht('main') }, { id: 'hilfe', label: 'Hilfe', hint: 'Anlaufstellen', onSelect: () => setHilfeOffen(true) }]} />,
          // In der Runde am Turm oder im Stausee steht dort der Stand bzw. der Pegel: Ortsanzeige und Minikarte weichen.
          world: rundeLaeuft ? null : <WorldChip place={flug ? `Flug: ${greifStation(flug.ziel)!.name}` : faehrt ? 'Auf der Echaz' : district} {...(notizOrt ? { note: notizOrt.story.hinweis! } : you ? { note: `Raum mit ${remotes.length + 1} ${remotes.length === 0 ? 'Person' : 'Personen'}` } : {})} />,
          minimap: rundeLaeuft ? null : nebenHier ? (
            <Minimap points={karte} areas={kartenBlatt.gebiete} bounds={kartenBlatt.grenzen} names={KARTE_NAMEN} onExpand={() => setKarteOffen(true)} />
          ) : (
            <LandMinikarte welt={welt} lage={kartenLage} ruht={karteOffen} onOpen={() => setKarteOffen(true)} />
          ),
          feed: <EventFeed lines={feed.lines} />,
          radialButton: <HudActionButton spec={MUTSCHEL_HUD} mode={modus} action={MUTSCHEL_HUD.actions.find((a) => a.id === 'radial')} pressed={ansicht !== null} onPress={() => setAnsicht((a) => (a === null ? 'main' : null))} />,
          modeButton: <HudActionButton spec={MUTSCHEL_HUD} mode={modus} action={MUTSCHEL_HUD.actions.find((a) => a.id === 'mode')} onPress={() => (zoomRef.current = cycleOrbit(zoomRef.current))} />,
          keyLegend: drache.stand ? null : <KeyLegend entries={legende} />,
          run: schlitten.stand.aktiv ? (
            <RunTrack
              phase={schlitten.stand.wartet > 0 ? 'ready' : 'running'}
              timeMs={schlitten.stand.wartet > 0 ? null : schlitten.stand.zeitMs}
              label={schlitten.stand.art === 'zeit' ? 'Zeitfahren' : `Rennen: Platz ${schlitten.stand.platz} von ${schlitten.stand.teilnehmer}`}
              progress={{ done: schlitten.stand.zwischen, total: 3, noun: 'Zwischenzeiten' }}
              bestMs={schlitten.stand.art === 'zeit' ? schlitten.bestMs : null}
              note={schlitten.stand.wartet > 0 ? `Gleich geht’s los: ${schlitten.stand.wartet} · links/rechts lenken, vor ducken, zurück bremsen` : `${schlitten.stand.kmh} km/h · ${schlitten.stand.sterne} Sterne`}
            />
          ) : golfSpielt ? (
            <GolfLeiste runde={golfRunde} stand={golfStand} />
          ) : laufStand.lauf.phase === 'running' || laufStand.imGebiet ? (
              <RunTrack
                phase={laufStand.lauf.phase}
                timeMs={laufStand.lauf.phase === 'ready' ? null : laufStand.zeitMs}
                label="Glockenlauf"
                progress={{ done: laufStand.lauf.rast, total: RASTPLAETZE.length - 1, noun: 'Rastplätze' }}
                bestMs={best?.ms ?? null}
                note={`Mutscheln ${gefunden.size} von ${MUTSCHELN.length}`}
              />
            ) : null,
          result: schlitten.ergebnis ? (
            <ResultCard
              title={schlitten.ergebnis.art !== 'zeit' ? `Platz ${schlitten.ergebnis.platz} von ${schlitten.ergebnis.teilnehmer}!` : 'Im Ziel!'}
              timeMs={schlitten.ergebnis.ms}
              bestMs={schlitten.ergebnis.art === 'zeit' ? (schlitten.bestMs ?? schlitten.ergebnis.ms) : null}
              newBest={schlitten.ergebnis.newBest}
              note={`${schlitten.ergebnis.punkte.summe} Punkte: Sterne ${schlitten.ergebnis.punkte.sterne}, Sprünge ${schlitten.ergebnis.punkte.sprung}, Tempo ${schlitten.ergebnis.punkte.tempo}${schlitten.ergebnis.punkte.sauber ? `, ohne Rempler ${schlitten.ergebnis.punkte.sauber}` : ''}${schlitten.ergebnis.punkte.platz ? `, Platz ${schlitten.ergebnis.punkte.platz}` : ''}${schlitten.ergebnis.liste.length > 1 ? `. Im Ziel: ${schlitten.ergebnis.liste.map((z, i) => `${i + 1}. ${z.name} ${formatRunClock(z.ms)}`).join(' · ')}` : ''}`}
              againLabel="Nochmal"
              backLabel="Absteigen"
              onAgain={() => {
                const art = schlitten.ergebnis?.art;
                if (art !== 'freunde') return schlitten.start(art);
                schlitten.ende();
                if (freundeDa) freunde.rufen();
              }}
              onBack={schlitten.ende}
            />
          ) : ergebnis ? (
            <ResultCard
              title="Die Glocke läutet!"
              timeMs={ergebnis.ms}
              bestMs={best?.ms ?? ergebnis.ms}
              newBest={ergebnis.newBest}
              stars={{ have: ergebnis.stars, total: 3 }}
              note="Zurück gleiten: Sprung halten."
              againLabel="Nochmal"
              backLabel="Weiter"
              onAgain={() => {
                setErgebnis(null);
                zumStart();
              }}
              onBack={() => setErgebnis(null)}
            />
          ) : null,
        }}
      >
        <SozialMenue ansicht={ansicht} setAnsicht={setAnsicht} ruhe={ruhe} onRuhe={() => setRuhe(!ruhe)} blase={blasePref} onBlase={() => setBubblePref(!blasePref)} onSatz={sendPhrase} onEmote={sendEmote} onHilfe={() => setHilfeOffen(true)} />
        {karteOffen && !nebenHier && (
          <Landkarte welt={welt} lage={kartenLage} onMarke={setMarke} onClose={() => setKarteOffen(false)}>
            <ReiseListe
              onReise={(id) => {
                setKarteOffen(false);
                reisen(id);
              }}
            />
          </Landkarte>
        )}
        {karteOffen && nebenHier && (
          <MinimapWindow
            title={fensterBlatt.titel}
            hint={fensterBlatt.hinweis}
            points={fensterBlatt === kartenBlatt ? karte : karteBauen(figuren.eigen, figuren.andere, figuren.party, fensterBlatt)}
            areas={fensterBlatt.gebiete}
            bounds={fensterBlatt.grenzen}
            names={KARTE_NAMEN}
            onClose={() => setKarteOffen(false)}
          >
            <KartenReise
              blaetter={blaetter}
              blatt={fensterBlatt.id}
              onBlatt={setBlattWahl}
              onReise={(id) => {
                setKarteOffen(false);
                reisen(id);
              }}
            />
          </MinimapWindow>
        )}
        {buchOffen && <CollectionBook book={stempelBuch(gesammelt)} onClose={() => setBuchOffen(false)} />}
        {flugkarte && <Greifenkarte welt={welt} lage={kartenLage} hier={flugkarte} horste={horste} onClose={() => setFlugkarte(null)} onFlug={fliege} />}
        {golfKarteOffen && (
          <GolfKarte
            zeilen={golfZeilen()}
            best={golfBest}
            onNeu={golfNeu}
            onClose={() => setGolfKarteOffen(false)}
          />
        )}
        {turmWahlOffen && <TurmWahlFenster wahl={turmWahl} onWahl={setTurmWahl} onStart={turmStart} onClose={() => setTurmWahlOffen(false)} online={turmOnline} vr={vrFenster} />}
        {seeWahlOffen && <SeeWahlFenster wahl={seeWahl} onWahl={setSeeWahl} onStart={seeStart} onClose={() => setSeeWahlOffen(false)} online={turmOnline} vr={vrFenster} onFlach={onStauseeFlach} />}
        {seeRunde !== null && <SeeSpiel key={seeRunde} wahl={seeWahl} onStand={seeStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onNochmal={seeBeginn} onEnde={seeEnde} vr={vrFenster} />}
        {turmRunde !== null && <TurmSpiel key={turmRunde} wahl={turmWahl} onStand={turmStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onNochmal={turmNochmal} onEnde={turmEnde} vr={vrFenster} />}
        {gemeinsam && !gemeinsamSpiel && !seeSpielt && <TurmWarteraum runde={gemeinsam} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {gemeinsam && seeSpielt && <SeeGemeinsamSpiel runde={gemeinsam} onStand={seeStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {gemeinsam && gemeinsamSpiel && <TurmGemeinsamSpiel runde={gemeinsam} onStand={turmStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {hilfeOffen && <HilfeFenster onClose={() => setHilfeOffen(false)} />}
        {chatSlot}
      </HudRoot>
      {drache.stand && <DracheHud stand={drache.stand} geraet={device === 'touch' || touchShown ? 'touch' : device === 'gamepad' ? 'gamepad' : 'tastatur'} onKnopf={drache.druecke} onAbsteigen={absteigenVomDrachen} />}
      {!drache.stand && !flug && !faehrt && !nebenHier && !rundeLaeuft && !turmLaeuft && !golfSpielt && !schlitten.stand.aktiv && !schlitten.inGondel && !vrPresenting && !overlayOpen && !fensterOffen && (
        <button type="button" className="mutschelbach-drache-ruf" data-drache="rufen" onClick={rufeDrachen}>
          Drache rufen{device === 'touch' || device === 'gamepad' ? '' : ' (V)'}
        </button>
      )}
      {!turmLaeuft && !seeReitet && <WorldTouchControls
        manager={manager}
        showLookStick={false}
        swipeLook
        actions={
          drache.stand
            ? []
            : [
                { id: 'jump', label: 'Sprung' },
                imWasser ? { id: 'crouch', label: 'Tauchen' } : { id: 'sprint', label: 'Rennen' },
                { id: 'primary', label: golfSpielt ? 'Schlagen' : 'Benutzen' },
              ]
        }
        {...(forceTouch ? { forceShow: true } : {})}
        {...(placement
          ? {
              zones: {
                ...(placement.rects.touchMove ? { move: placement.rects.touchMove } : {}),
                ...(placement.rects.touchActions ? { actions: placement.rects.touchActions } : {}),
              },
              mirrored: placement.mirrored,
              ...(drache.stand ? {} : { cluster: <TouchCluster actions={thumbs} onPress={pressThumb} mirrored={placement.mirrored} factor={placement.factor} /> }),
            }
          : {})}
      />}
      {/* Orts-Panel: z-index 10 liegt über der Wisch-Ebene (7) und dem HUD (8), sonst fängt `w3d-touch-swipe` jeden Tipp auf die Knöpfe ab (Abnahme G, #2161). */}
      {panel && !drache.stand && !golfKarteOffen && !turmLaeuft && !seeReitet && (
        <div className="mutschelbach-panel" role="dialog" aria-label={panel.titel} {...(golfFertig && panel.buttons.length > 0 ? { 'data-maus-frei': '' } : {})} style={{ position: 'absolute', left: lage.left, bottom: device === 'gamepad' ? Math.max(lage.bottom, HINWEISLEISTE) : lage.bottom, width: lage.width, maxHeight: '60%', overflowY: 'auto', padding: '12px 14px', borderRadius: 14, background: 'rgba(30,22,14,.92)', color: '#fff4d8', font: '14px/1.4 system-ui', boxShadow: '0 6px 24px rgba(0,0,0,.4)', zIndex: 10,
          // Im Flug nur der Knopf, damit der Greif zu sehen bleibt; wohin es geht, steht oben in der Ortsanzeige.
          ...(schlank ? { padding: 0, background: 'none', boxShadow: 'none', display: panel.buttons.length > 0 ? 'flex' : 'none', justifyContent: 'center' } : {}) }}>
          {!schlank && <div style={{ font: '700 17px system-ui' }}>{panel.titel}</div>}
          {panel.untertitel && <div style={{ opacity: 0.75, fontSize: 13 }}>{panel.untertitel}</div>}
          {panel.text && <div style={{ marginTop: 6 }}>{panel.text}</div>}
          {panel.buttons.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: schlank ? 0 : 10 }}>
              {panel.buttons.map((bt, i) => (
                <button key={bt.label} type="button" data-action={i === 0 ? 'primary' : undefined} onClick={bt.run} style={{ padding: '10px 16px', minHeight: 44, borderRadius: 10, border: 0, background: i === 0 ? '#e0684b' : 'rgba(255,255,255,.18)', color: '#fff', font: '700 15px system-ui' }}>
                  {bt.label}{device === 'touch' || i > 1 ? '' : device === 'gamepad' ? (i === 0 ? ' (LT)' : ' (→)') : i === 0 ? ' (E)' : ' (R)'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
