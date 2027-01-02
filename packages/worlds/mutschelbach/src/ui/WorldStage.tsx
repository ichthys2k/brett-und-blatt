import { FIGURE_COLORS, FIGURE_SKIN } from '@brett-und-blatt/engine';
import { KruemmungSzene, KruemmungTafel, useKruemmungProbe } from './KruemmungProbe';
import { kruemme } from '@brett-und-blatt/welt3d/kruemmung';
import { kenneyImBau } from '@brett-und-blatt/kenney3d';
import type { RoomMessage } from '@brett-und-blatt/online';
import {
  EventFeed,
  GoalChip,
  HudActionButton,
  HudRoot,
  Hotbar,
  ResultCard,
  StatusBars,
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
  type WorldMenuItem,
  type WorldMenuPage,
  type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { formatRunClock, legendEntries, resolveHotbar, starsForTime, type ActionDef } from '@brett-und-blatt/hud/light';
import type { XrHudProps } from '@brett-und-blatt/hud/xr';
import { WORLD_DRAGON_MAX_SPEED } from '@brett-und-blatt/online';
import {
  MeshHostTransport,
  WorldCameraRig,
  WorldInputManager,
  WorldTouchControls,
  WorldVrButton,
  WorldVrReturn,
  suspendWorldVr,
  WorldVrWalkScene,
  createWorldVrStore,
  exitWorldVr,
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
  prefersReducedMotion,
} from '@brett-und-blatt/welt3d';
import { vrArmLook, vrLocomotionToggles } from '@brett-und-blatt/welt3d/light';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ORBIT_DEFAULT, ORBIT_ELEVATION_START, cycleOrbit, zoomOrbit } from '@brett-und-blatt/welt3d/light';
import type { PushEvent } from '@brett-und-blatt/physik3d/push';
import { WorldPhysics, type CharacterMotionState, type CharacterMoveInput, type WorldPhysicsOptions } from '@brett-und-blatt/physik3d';
import { emoteById, emoteDuration, emoteReady, emoteText, RemoteEmotes } from '@brett-und-blatt/welt3d/sozial/emotes';
import { BUBBLE_MAX, PhraseBubbles, phraseReady, readCalmMode, writeCalmMode } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { bubbleDistance, getBubblePref, setBubblePref, subscribeBubblePref } from '@brett-und-blatt/welt3d/sozial/schutzblase';
import { POINT_DISTANCE, PointMarks } from '@brett-und-blatt/welt3d/sozial/zeigen';
import { MUTSCHELBACH_FLIGHT_PATHS, MUTSCHELBACH_SCENE_MAX_X, MUTSCHELBACH_TRAVEL_TARGETS, WORLD_NET_RADIUS, phraseText } from '@brett-und-blatt/online';
import { Canvas, addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { inKartenOrt, kartenColliders, kartenSensoren } from '../kartenorte';
import { Kartenorte } from './Kartenorte';
import { BESTZEIT_KEY, MUTSCHELN, PLATTFORMEN, RASTPLAETZE, RICHTZEIT_MS, SENSOREN as PARCOURS_SENSOREN, mutschelnLesen, mutschelnSchreiben, neuerLauf, parcoursColliders } from '../parcours';
import type { Kamera as RennKamera } from '../schlitten/kamera';
import { TAL as GONDEL_TAL } from '../schlitten/gondel';
import { blickZiel } from './blickZiel';
import { Gondelbahn } from './Gondel';
import { Schlittenbahn } from './Schlitten';
import { useSchlitten } from './useSchlitten';
import { PLAETZE as BERG_PLAETZE } from '../gebirge';
import { Parcours, geistSpeichern, type ParcoursApi, type ParcoursStand } from './Parcours';
import { MUTSCHEL_TUEFTEL_HUD, digHud, toolInHand, type UseVerb } from '../graben';
import { BeutelFenster } from './Werkstatt';
import { MUTSCHEL_HUD } from '../hud';
import { GolfKarte, GolfLeiste } from './GolfHud';
import { useRuebenacker } from './useRuebenacker';
import { ACKER_ANKUNFT, basisHoehe as ackerBasis, huegelColliders } from '../ruebenacker/huegel';
import { bahn as golfBahn } from '../golf/bahnen';
import { parkDeko, sichtBloecke } from '../golf/deko';
import { PARK_START, abschlagPlatz, parkColliders, parkLage, imTor } from '../golf/park';
import { abschlagen, bestwertLesen, bestwertMerken, ergebnisWort, naechsteBahn, neueRunde, parText, rundeFertig, summe, type Ausgang, type KartenZeile, type Runde } from '../golf/runde';
import { golfAnzeige, golfKartenTafel } from '../golf/vr';
import { neueGolfApi, type GolfApi, type GolfStand } from '../golf/spiel';
import { SOCKEL, TURM_START, sockelVon, turmColliders } from '../turm/platz';
import { TURM_STANDARD, type TurmWahl } from '../turm/lauf';
import { SEE_GERETTET, SEE_RAUS, SEE_SOCKEL, SEE_START, seeSpiegel } from '../stausee/platz';
import { SEE_STANDARD, type SeeWahl } from '../stausee/lauf';
import { FlussWasser } from './FlussWasser';
import { neueSeeLage, type SeeLage } from './Stausee';
import { SeeGemeinsamSpiel, SeeSpiel, SeeWahlFenster, type SeeStand } from './StauseeFenster';
import { neueTurmLage, type TurmLage } from './Turm';
import { TurmGemeinsamSpiel, TurmSpiel, TurmWahlFenster, TurmWarteraum, type TurmStand } from './TurmFenster';
import type { VrBruecke, VrRundenTafel } from '../vrTurm';
import { KnsPraise, usePromptItems } from '@brett-und-blatt/ui';
import './mutschelbach.css';
import { LANDZIELE, landzielAnkunft } from '../reiseziele';
import { KARTE_NAMEN, SCHNELLREISE, blattFuer, imRaumErreichbar, karteBauen, kartenBlaetter, schnellreiseZiel, linkAnkunft, type BlattId } from '../schnellreise';
import { KartenReise, ReiseListe } from './KartenReise';
import { LandMinikarte, Landkarte } from './Landkarte';
import { kartenInhalt, type KartenLage, type Marke } from '../karte/ansicht';
import { kachelnZu } from '../karte/kacheln';
import { kartenEintraege } from '../karte/namen';
import { STIL_GEMALT } from '../karte/stil';
import { stempelBild } from '../stempelBilder';
import { karteTafel, stempelTafel, vrSichtNach, vrStartSicht, zieleTafel, type VrSicht } from '../vrKarte';
import { GREIF_STATIONEN, absteigen, flugStart, dachHoehe, greifHorste, greifStation, naechsterHalt, type Flug, type Horst } from '../greifen';
import { type GreifLage } from './Greifen';
import { type Umgebung as DracheUmgebung } from '../drache/flug';
import { type DracheLage } from './Drache';
import { DracheHud } from './DracheHud';
import { useDracheKlang } from './useDracheKlang';
import { useDrache } from './useDrache';
import { GESTUET, usePferd } from './usePferd';
import { NAMEN, kennt } from '../pferd/akte';
import { PFERD_KLAENGE, hufBoden, type PferdKlang } from '../pferd/klang';
import { pferdTafel, RUF_SATZ } from './pferdTafel';
import { PferdHud } from './PferdHud';
import type { Pferd, PferdUmgebung } from '../pferd/reiten';
import { untergrundArt } from '../wege';
import { useFolgen } from './useFolgen';
import { followLeader } from './stage/frame/folgen';
import { neueAnkunft } from '../drache/ankunft';
import { Greifenkarte } from './Greifenkarte';
import { SICHT_FLUG, SICHT_FUSS, ladeErkundung, merkeErkundung } from '../karte/erkundet';
import { sitzplaetze, type Sitzplatz } from '../sitzen';
import { emoteEvent, fremdeDarstellung, isValidMutschelEvent, phraseEvent, type MutschelEvent } from '../sozial';
import type { SchlittenNachricht } from '../schlitten/gemeinsam';
import { useSchlittenFreunde } from './useSchlittenFreunde';
import { useSchlittenKlang } from './useSchlittenKlang';
import { Atmosphaere } from '@brett-und-blatt/welt3d/atmosphaere';
import { strahlenGewaehlt } from '@brett-und-blatt/welt3d/strahlen';
import { istBaum, walddichteAus } from '../walddichte';
import { Wesen } from '@brett-und-blatt/welt3d/wesen';
import { Auftraege } from '@brett-und-blatt/welt3d/auftraege';
import { STIMMUNG_TAG, WIRKUNGEN, type Wirkung } from '@brett-und-blatt/weltbau';
import { echazAuen } from '../auen';
import { DAMM_STUFEN, auenOrte, dammTeile, type AuenOrtId } from '../auenOrte';
import { Rutschbahn } from './Rutschbahn';
import { landschaftenFuer, STADT_WETTER } from '../landschaften';
import { baueBiome } from '../biome';
import { mitFelsen } from '../felsen';
import { FERNSICHT } from './fernDunst';
import { BIOME, GLEIT_ZONE } from '../biome/index';
import { FernKacheln, fernOrte } from '../fernKacheln';
import { WildWood, clearedTrees, wildSource } from '../wildwald';
import { traufWald } from '../trauf';
import { traufRaster } from './Trauf';
import { REGEN_WELT } from '../lande';
import { SCHAUER_WIRKUNG, schauerAktiv } from '../regenwald';
import { WELT_GRENZE, begrenze } from '../ferne';
import { meldeAuftrag } from '../welt';
import { wesenUmgebung } from '../wesenUmgebung';
import { tierRaum } from '../tiere';
import { bootsRunde, type BootsRunde, type Fahrt } from '../boot';
import { faehren } from '../faehre';
import { useStocherkahn } from './useStocherkahn';
import { STEG } from '../stocherkahn/strecke';
import { StocherHud } from './StocherHud';
import { rathausDeckeCollider } from '../rathaus';
import { AMMER_SCHILDER, erdhausDeckeCollider } from '../ammerauen';
import { Ammerauen } from './Ammerauen';
import { GASTHOF_NAME, GASTHOF_TEXT, gasthof as baueGasthof, type GastForm } from '../gasthof';
import { AUFBAUBUCH } from '../aufbaubuch';
import { useLager } from './useLager';
import { useAufbaubuch } from './useAufbaubuch';
import { STEMPEL_ABSCHNITT, STEMPEL_LAENDER, STEMPEL_WELT, alleStempel, stempelBuch, stempelStellen, stempelZahl, type Stempelstelle } from '../stempel';
import { type BootLage } from './Rundgang';
import { Tiere } from './Tiere';
import type { KlangRuf } from '@brett-und-blatt/weltbau';
import { useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { HilfeFenster, SozialMenue, SprechblasenBehaelter, type SozialAnsicht } from './Sozial';
import { FIGUR_REICHWEITE, figurUnter, type FigurAufSchirm } from './figurWahl';
import { panelLage } from './panelLage';
import { FELDFLUR, PARZELLEN, feldCodes, feldSatz, freieParzellen, parzellenVerteilung, type FeldNah, type Nachbarfeld } from '../feldflur';
import { Feldflur } from './Feldflur';
import { ankunftVon, ortMitId, type Ort } from '../orte';
import { standortArt, standortLesen, standortMerken } from '../standort';
import { TUEFTEL_ABSTAND_M, TUEFTEL_ANKUNFT, TUEFTEL_PLAETZE, tueftelNah } from '../tueftelOrte';
import { TueftelKarte, tueftelEintraege } from './Tueftel';
import { TischGaeste } from './TischGaeste';
import { AUSKUNFT_NAH, GRUPPEN, auskunftSeite, auskunftZiele, type Gruppe } from '../auskunft';
import { wegZiele, pfostenBei, type WegZiel } from '../wegweiser';
import { MITMACH_WEGE, ortsGruppen } from '../menueOrte';
import { WASSER_Y } from '../relief';
import { SPAETER, stadtSteht } from './spaeter';
import { sparsameMatrizen } from './matrizen';
import { lageSpeicher, neuerStand, type Lage as Standort } from './kartenLage';
import { istFerne, standHoehe, wasserSensoren } from '../bruecke';
import { digSolids, mergeSolids } from '../grabenFest';
import { GuideCard, useDigGuide } from './DigGuide';
import { AnliegenFenster, AnliegenKarte } from './Anliegen';
import { useAnliegen } from './useAnliegen';
import { usePlanning } from './planen';
import { useTeilziele } from './useTeilziele';
import { ABSCHNITT, blockColliders, dauerColliders, weltAbschnitte } from '../physik';
import { aufbautenColliders, dachColliders, dingColliders, pfosten } from '../festigkeit';
import { Kollision } from '../kollision';
import { nebenAnkunft, nebenweltAn } from '../nebenwelt/index';
import { baueNebenTore } from '../nebenwelt/tore';
import type { Nebenwelt, NebenweltId } from '../nebenwelt/typen';
import { NebenweltZeichnung, TorOeffnung } from './Nebenwelt';
import { SPAWN, STADT_R, WELT_ID, WELT_SUED } from '../spec';
import { MUEHLE_ANKUNFT, MUEHLE_NAMEN, muehle as baueMuehle, muehleStationAn } from '../muehle';
import { MARKT_ANKUNFT, MARKT_NAMEN, MARKT_START, markt as baueMarktOrt, marktStationAn } from '../markt';
import { GLOCKE_ANKUNFT, GLOCKE_NAMEN, GLOCKE_START, glockeStationAn, glockenOrt } from '../glocke';
import { FROSCH_ANKUNFT, FROSCH_NAMEN, FROSCH_START, froschOrt, froschStationAn } from '../froschort';
import { auftragAktiv } from './Auftraege';
import { GEBER, LEERE_LAGE, auftragsBau, auftragsFlaeche, auftragsStationAn, auftragsTafel, auftragsTeile, auftragsTun, externerTeil, lageHinweis, type ExternEreignis, type AuftragsAktion, type Lage } from '../auftraege';
import { AUFTRAEGE, FEST_AUFTRAEGE, PFERD_AUFTRAEGE, auftragMitId } from '../auftragsDaten';
import { belegteFlaechen } from '../grasnarbe';
import { groundField, terrainSource, withTerrain } from '../abbau';
import { bauplaetze, fremdBauten, offeneAuftraege } from '../fremdbauten';
import { ohneHaeuser } from '../haeuserWeichen';
import { forestSource, openForest } from '../forst';
import { marbachBlocker } from '../pferd/marbach';
import { abonniereWelt, bearbeitet, freierPlatz, holeSpielWelt, holeUrWelt, mitBlockern, mitRelief, weltStand, type Welt } from '../welt';
import { meta } from '../meta';
import { SPIELORTE, spielorteAn } from '../spielorte';
import { trenneSpielorte } from '../spielorte/schichten';
import { SpielortSchicht } from './SpielortSchicht';
import { ortAmTisch, ortAnkunft } from '../spielorte/welt';
import { STADT_NEU } from '../stadtNeu/an';
import { spielStadt, StadtBauten } from './stadt';
import { istErsetzt } from '../fachwerk/brettgasse';
import { haustueren, type Haustuer } from '../nebenwelt/stuben';
import { Schoenbergturm } from './Schoenbergturm';
import { imSchoenberg, schoenbergColliders } from '../schoenberg/plan';
import { StadtSieb, type Sieb } from './StadtSieb';
import { HANDY_FERN, HANDY_SICHT, ORTS_SICHT_HANDY, REGEN_GELAENDE, handyTeile, istOrtsTeil } from '../sicht';
import { SPARSAM_FERN, SPARSAM_KLEIN, SPARSAM_SICHT, weiterSehen } from '../grafik';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { BENCH, GrafikRegler, useGrafik, useGrafikDpr, useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { SICHT, SICHT_FERN, greifTafel, ortTafel, reiseTafel, sagenTafel, vrTeile } from '../vr';
import { announce } from '@brett-und-blatt/ui/announcer';
import { auenPanelFor, panelFor, torPanelFor } from './stage/panels';
import { placeCamera } from './stage/frame/camera';
import { readInput } from './stage/frame/input';
import { moveFigure } from './stage/frame/move';
import { updateNearby } from './stage/frame/nearby';
import { syncPoses, updateProximity } from './stage/frame/net';
import { settlePose } from './stage/frame/pose';
import type { FrameEnv, SceneRefs } from './stage/frame/types';
import { placeVrRig } from './stage/frame/vr';
import { MountsLayer } from './stage/MountsLayer';
import { ShownLand } from './stage/DugLand';
import { DigLayer, type DigSpot, type DigStep } from './stage/DigLayer';
import { PeopleLayer } from './stage/PeopleLayer';
import { GameSitesLayer, StoryPlacesLayer } from './stage/PlacesLayer';
import { GroundLayer, TownLayer } from './stage/TerrainLayer';
import { KAMERA_FOV, KEINE_WESEN, KEIN_ZIEL, FLACH, hoeheBei, remoteSpec, HAENGE_TEILE, URWALD_TEILE, SCHAUER, TISCHE, SPRUNG_MELDEN_MS, WEIT_WEG, KEINE_HINWEISE, HINWEISLEISTE, FARBEN_GL, SCHAUER_X, SCHAUER_Z, imBaustein, imSeeBau } from './stage/constants';
import { BAG_CONTAINER, DIG_MODE, FOREST_HOTBAR, FOREST_ITEMS, bagBar, deedHint, forestContainer, forestHotbar, isGood, nextGoal, slotOf, type Deed, type DigWork } from '@brett-und-blatt/graben';
import type { TorNah, GeschichtsOrt, OrtStelle, MutschelbachWorldViewProps, Remote, SceneProps, VrTafelAnsicht, FigurWahl, ParcoursSzene, PanelModell } from './stage/types';

export type { AuftragAnbindung, FroschGeschichte, GlockeGeschichte, MarktGeschichte, MuehleGeschichte, OrtGeschichte, MutschelbachWorldViewProps } from './stage/types';
export { auenPanelFor, panelFor, torPanelFor };

/** VR-HUD (H3 #1806): nur in einer laufenden XR-Sitzung nachgeladen. */
const XrHudLazy = lazy(() => import('@brett-und-blatt/hud/xr').then((m) => ({ default: m.XrHud })));
/*
 * Bühne von „Mutschelbach in Kenney-Optik“ (#2101, P5): eigenes, schlankes Welt-Modul ohne Voxel. Die Welt kommt als Daten aus
 * `buildWelt` und wird von zwei `KenneyMerged`-Schichten gezeichnet (Kacheln weit in großen Zellen, alles andere nah in kleinen).
 * Gehen, Rennen und Kollision rechnet `Kollision` lokal (Client-Autorität wie in den anderen Welten); Mitspieler laufen über
 * `MeshHostTransport` (WebRTC mit WebSocket-Rückfall) und werden als Kenney-Figuren gezeichnet. HUD (Lobby-HUD #2161): Weltmenü mit
 * Schnellreise, Leuteband, Minikarte, Touch-Steuerung und Controller über `WorldInputManager`; Schnellsätze, Gesten und Schutzblase wie im
 * Dorf (`../sozial.ts`). Kein Speichern.
 */



/** Am Ziel des Einstiegs meldet nichts eine Ankunft. */
const KEINE_ANKUNFT = () => undefined;

function Szene({ graben, gebaut, werkInhalt, werkBlocker, werkSolids, werkFrei, welt, spec, transportRef, remotes, poseRefs, onNear, onDistrict, onMusikOrt, onWasser, onUnterWasser, overlayRef, start, useKey, zoomRef, onSound, manager, sozial, warpRef, onMap, vr, onBank, sitzRef, onAufstehen, tables, blickRef, onBlickEnde, onMeldung, onAuenOrt, dammStufe, parcours, onTor, greif, mitmachen, onNeben, waehlRef, golf, acker, turm, see, schlitten, drache, pferd, folgen, feld, marke, onDa, fuehrt, muehle: { bau: muehlenBau, story }, markt: { bau: marktBau, story: marktStory }, glocke: { bau: glockenBau, story: glockeStory }, frosch: { bau: froschBau, story: froschStory }, auftraege, geschichten: { orte, onStelle }, rossAussehen, onLadeschritt }: SceneProps) {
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
      sued: WELT_SUED - 20,
      rand: begrenze,
    }),
    [welt],
  );
  const sitze = useRef(new Map<string, ReitSitz>());
  // Die Pferde der anderen, die gerade im Sattel sitzen.
  const rosse = useRef(new Map<string, Pferd>());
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
      kruemme(punkt.set(x, y, z), camera.position).project(camera);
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
  // Verdeckte Blöcke im neuen Viertel weglassen (nur mit `stadt=neu`, nicht in der Brille).
  const siebAn = STADT_NEU;
  const siebRef = useRef<Sieb | null>(null);
  const sieb = siebAn && !vr.presenting ? siebRef : null;
  // Unter `stadt=neu` zeichnet `Fachwerk` die Häuser der Brettgasse; ihre alten Teile bleiben nur als Hindernis in der Welt.
  // Die Schauplätze draußen zeichnet `SpielortSchicht` erst in ihrer Nähe.
  const [ferne, nah, ortsGruppen] = useMemo(() => {
    const { rest, gruppen } = trenneSpielorte(siebAn ? welt.teile.filter((p) => !istErsetzt(p)) : welt.teile, SPIELORTE.map((o) => o.id));
    return [rest.filter(istFerne), rest.filter((p) => !istFerne(p)), gruppen];
  }, [welt, siebAn]);
  const state = useRef({ pos: [start.x, start.y ?? welt.relief.y(start.x, start.z), start.z] as [number, number, number], yaw: start.yaw, pitch: ORBIT_ELEVATION_START });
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
  const fernVorher = useRef<FernKacheln | null>(null);
  const fernKacheln = useMemo(() => (fernVorher.current = new FernKacheln(welt, werkFrei, fernVorher.current)), [welt, werkFrei]);
  // Legt jemand einen Bauplatz an, ist er für jeden Abschnitt frei, den die Physik danach lädt.
  const fernJetzt = useRef(fernKacheln);
  fernJetzt.current = fernKacheln;
  // Nur wo gegraben wird oder wurde, ist auch gefällt: Sonst entsteht nichts.
  const graebtHier = graben !== null || gebaut !== undefined;
  const schlichterWald = useSchlichterBoden();
  const wildWood = useMemo(() => (graebtHier ? new WildWood([...welt.teile, ...biome.gross], traufWald(traufRaster(schlichterWald)), welt.relief.y, fernKacheln) : null), [graebtHier, welt, biome, fernKacheln, schlichterWald]);
  // Auf Bauplätzen steht kein Baum, auch kein nachgewachsener.
  useEffect(() => {
    const frei = werkFrei ?? [];
    forestSource.clear(frei);
    wildSource.clear(clearedTrees([...welt.teile, ...biome.gross], frei.length ? traufWald(traufRaster(schlichterWald)) : [], frei));
    return () => {
      forestSource.clear([]);
      wildSource.clear(new Set());
    };
  }, [werkFrei, welt, biome, schlichterWald]);
  // Für die Lichtstrahlen (nur wo es Sonnenschatten gibt): wo außer in den Waldländern noch Bäume dicht stehen.
  const walddichte = useMemo(
    () => (zierat && strahlenGewaehlt() ? walddichteAus([{ orte: [...welt.teile, ...biome.gross].filter((p) => istBaum(p.model)).map((p) => ({ x: p.pos[0], z: p.pos[2] })), je: 1 }, { orte: traufWald(12), je: 4 }]) : undefined),
    [zierat, welt, biome],
  );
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
  const schilder = useMemo(() => [...biome.schilder, ...(mitmachen.gasthof?.schilder ?? []), ...AMMER_SCHILDER, ...(welt.wegweiser ?? [])], [biome, mitmachen.gasthof, welt.wegweiser]);
  const abstand = useRef(zoomRef.current);
  const [ichAnsicht, setIchAnsicht] = useState(false);
  const pose = useRef<AvatarPoseRefState>({ pos: [start.x, start.y ?? welt.relief.y(start.x, start.z), start.z], vel: [0, 0, 0], yaw: start.yaw + Math.PI, grounded: true, action: null, clip: 'stehen' });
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
  // Aussehen „Sticker“: Nur die Figuren bekommen die Tuschekontur (nicht in VR, dort zählt jeder Zeichenaufruf).
  const figurKontur = !vr.presenting && !sparsam && document.documentElement.dataset.look === 'sticker';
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
  const grabenJetzt = useRef(graben);
  grabenJetzt.current = graben;
  const gebautJetzt = useRef(gebaut);
  gebautJetzt.current = gebaut;
  const werkKollision = useMemo(() => (werkBlocker ? new Kollision(werkBlocker) : null), [werkBlocker]);
  // Reitpferd: Gelände, Wasser und alles, woran es hängen bleibt. Fernes (Bäume, Felsen draußen) kommt kachelweise dazu.
  const biomKollision = useMemo(() => new Kollision(biome.blocker), [biome]);
  const fernKollision = useRef(new Map<object, Kollision>());
  const pferdUmgebung = useMemo<PferdUmgebung>(
    () => ({
      boden: (x, z) => standHoehe(welt.relief, x, z),
      tiefe: (x, z) => Math.max(0, WASSER_Y - standHoehe(welt.relief, x, z)),
      art: (x, z) => untergrundArt(welt.relief, x, z),
      huf: (x, z) => hufBoden(x, z, untergrundArt(welt.relief, x, z), WASSER_Y - standHoehe(welt.relief, x, z), Math.abs(x) <= STADT_R && Math.abs(z) <= STADT_R),
      blockiert: (x, z, radius, unten) => {
        const y = unten + radius;
        const hart = welt.kollision.blockedAt(x, z, radius, y) || biomKollision.blockedAt(x, z, radius, y) || Boolean(werkKollision?.blockedAt(x, z, radius, y));
        if (hart || inKartenOrt(x, z, unten + radius, radius) || imBaustein(x, z, unten) || imTor(x, z, unten) || imSeeBau(x, z, unten) || imSchoenberg(x, z, unten + radius, welt.relief, radius)) return true;
        const fern = fernKacheln.at(Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT));
        if (!fern) return false;
        let k = fernKollision.current.get(fern);
        if (!k) fernKollision.current.set(fern, (k = new Kollision(fern.blocker)));
        return k.blockedAt(x, z, radius, y);
      },
      grenze: WELT_GRENZE,
      sued: WELT_SUED - 20,
      rand: begrenze,
    }),
    [welt, biomKollision, werkKollision, fernKacheln],
  );
  pferd.umgebungRef.current = pferdUmgebung;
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
      const fuesse = () => ({ x: state.current.pos[0], z: state.current.pos[2] });
      // Was sich beim Spielen ändert: Gegrabenes und, falls mitgegeben, die Bauten der Web-App.
      const fest = () => {
        const graeben = digSolids(() => grabenJetzt.current?.binding.work ?? gebautJetzt.current?.work ?? null, fuesse, welt.relief.y, ABSCHNITT);
        return werkSolids ? mergeSolids(graeben, werkSolids(fuesse, ABSCHNITT)) : graeben;
      };
      // Nach einem Umbau bleibt man, wo man steht; steckt man in etwas Neuem, geht es daneben weiter.
      const [sx, sz] = freierPlatz(welt, state.current.pos[0], state.current.pos[2]);
      const sy = welt.relief.y(sx, sz);
      state.current.pos = [sx, Math.max(sy, state.current.pos[1]), sz];
      return {
      spawn: [sx, state.current.pos[1] + 0.05, sz] as [number, number, number],
      colliders: [...dauerColliders(welt), ...plaetze.colliders, ...(mitmachen.gasthof?.colliders ?? []), ...(muehlenBau?.colliders ?? []), ...parcoursColliders(), ...turmColliders(welt.relief.y), ...parkColliders(golfLage, welt.relief.y, golfDeko), ...huegelColliders(welt.relief.y), ...kartenColliders(), ...schoenbergColliders(welt.relief)],
      platforms: PLATTFORMEN,
      sections: weltAbschnitte({ relief: welt.relief, blocker: [...welt.blocker, ...biome.blocker, ...(werkBlocker ?? [])] }, undefined, (ix, iz) => fernJetzt.current.at(ix, iz)?.blocker ?? [], [
        // Dächer, Obergeschosse und Dinge ohne eigenen Block (`../festigkeit.ts`).
        ...dachColliders([...welt.teile, ...URWALD_TEILE, ...HAENGE_TEILE, ...plaetze.teile, ...biome.gross, ...(mitmachen.gasthof?.teile ?? []), ...(muehlenBau?.teile ?? [])]),
        ...dingColliders([...welt.teile, ...pfosten([...URWALD_TEILE, ...HAENGE_TEILE, ...plaetze.teile, ...biome.gross, ...(mitmachen.gasthof?.teile ?? [])])], [...welt.blocker, ...biome.blocker]),
        ...aufbautenColliders(welt),
        rathausDeckeCollider(),
        erdhausDeckeCollider(),
      ], fest(), wildSource),
      sensors: [...wasserSensoren(), ...PARCOURS_SENSOREN, ...kartenSensoren(), GLEIT_ZONE],
      // Das steigende Wasser im Stausee: Wer ausgeschieden ist und hineinspringt, schwimmt.
      waterAt: (x, z) => seeSpiegel(see.lageRef.current, x, z),
      selfId: 'ich',
      // Stadtmaße: etwas flotter als im Jump'n'Run-Standard, Sprung und Klettern bleiben.
      character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
      paraglider: true,
      };
    },
    // Start und Welt gelten für die ganze Sitzung; ein Teleport läuft über `warp`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [welt, neben, mitmachen.gasthof, muehlenBau, werkBlocker, werkSolids],
  );
  const physikRef = useRef<CharacterMotionState | null>(null);
  // Lage fürs Bild (zwischen den festen Physikschritten gemittelt).
  const viewPosRef = useRef<[number, number, number] | null>(null);
  const pushRef = useRef<PushEvent[]>([]);
  // Ohne Zustand: Die Platten fallen mehrmals je Sekunde, ein Neuzeichnen der ganzen Bühne wäre viel zu teuer.
  const plattenWeg = useRef<readonly string[]>([]);
  const plattenMelden = useCallback((ids: readonly string[]) => {
    plattenWeg.current = ids;
  }, []);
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
  /** Die Rennkamera des Schlittens, weich nachgeführt. */
  const rennRef = useRef<RennKamera | null>(null);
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

  // Standort merken, wenn die Bühne verlassen wird. Die Welt-Art gilt vom Betreten an: beim Verlassen steht die Adresse schon woanders.
  const luft = useRef<() => boolean>(() => false);
  luft.current = () => Boolean(drache.ref.current.d || greif.flugRef.current);
  useEffect(() => {
    const art = standortArt(window.location.hash);
    const figur = state;
    const merke = () => {
      const [x, y, z] = figur.current.pos;
      standortMerken(art, { x, ...(luft.current() ? {} : { y }), z, yaw: figur.current.yaw });
    };
    window.addEventListener('pagehide', merke);
    return () => {
      window.removeEventListener('pagehide', merke);
      merke();
    };
  }, []);

  // Prüfhaken für Bildschirmfotos und Proben: setzt die Figur und die Kameradrehung.
  useEffect(() => {
    const w = window as unknown as { __mutschelWarp?: (x: number, z: number, yaw?: number, hoehe?: number) => void };
    const warp = (x: number, z: number, yaw?: number, hoehe?: number) => {
      // Wer selbst woanders hin reist, folgt nicht mehr.
      if (!folgen.ref.current.eigenerSprung) folgen.ende();
      const nach = nebenweltAn(x, z);
      const y = hoehe ?? (nach ? 0 : standHoehe(welt.relief, x, z));
      // Jede Reise während eines Flugs bricht ihn sauber ab.
      if (greif.flugRef.current) {
        greif.flugRef.current = null;
        physikRef.current = null;
        flieger.current.delete('ich');
        greif.onEnde(null);
      }
      if (drache.ref.current.d || drache.ankunftRef.current || drache.abschiedRef.current.sprung) {
        drache.ende();
        drachen.current.delete('ich');
        sitze.current.delete('ich');
        physikRef.current = null;
      }
      if (pferd.ref.current.beritten) {
        pferd.absteigen();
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
      if (mitmachen.stocherkahn.ref.current) {
        physikRef.current = null;
        mitmachen.stocherkahn.ende(false);
      }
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
    // Für Proben ohne Spiel: ein eigenes Feld unter die Welt legen.
    (w as { __mutschelGelaende?: object }).__mutschelGelaende = { source: terrainSource, ground: groundField(welt.relief.abbau?.grund ?? welt.relief), hoehe: welt.relief.y, forest: forestSource, openForest };
    warpRef.current = warp;
    return () => {
      delete w.__mutschelWarp;
      delete (w as { __mutschelGelaende?: object }).__mutschelGelaende;
      delete (w as { __mutschelPos?: () => number[] }).__mutschelPos;
      warpRef.current = null;
    };
  }, [welt, warpRef, onAufstehen, wechsle, greif.flugRef, greif.onEnde, golf.apiRef, golf.onAbbruch, mitmachen.fahrtRef, mitmachen.onFahrtEnde, mitmachen.stocherkahn, turm.lageRef, turm.onAbbruch, see.lageRef, see.onAbbruch, schlitten.lageRef, schlitten.ende, drache.ref, drache.ende, drache.abschiedRef, folgen.ref, folgen.ende, pferd.ref, pferd.absteigen]);

  // In VR gleitet man mit dem linken Stick (kein Teleport: die Stadt hat kein Blockraster zum Zielen).
  useEffect(() => {
    manager.setConfig({ xrMoveMode: 'smooth', xrTurnMode: vr.turn });
  }, [manager, vr.turn]);

  /** Wo die getragene Figur im letzten Bild war (VR). */
  const getragenVon = useRef<(readonly [number, number, number])[]>([]);

  const digStep = useRef<DigStep | null>(null);
  const refs: SceneRefs = { stelleRef, turmNah, seeNah, golfNah, boote, mitKennung, feldKennung, nachbarKennung, flieger, drachen, rosse, sitze, flugSicht, weitwinkel, horstKennung, flugKurs, flugSitz, flugDreh, spaeter, blickZeit, nebenRef, torKennung, tischNah, tischAt, fernKennung, tablesRef, nearId, districtId, klangOrtId, wasser, schritt, state, stadtFokus, auenOrtRef, abstand, pose, mapAt, lastSent, lastClip, warInVr, naeheAt, fangAm, physikRef, viewPosRef, bankId, bankAt, eingabeRef, teleportRef, teleportBis, meldeSprungBis, gemeldetFuer, sprungLatch, aktionLatch, sprungGehalten, warSchlitten, stationNah, warFov, rennRef, dracheSicht, vorigesPhys, getragenVon };
  const tueren = useMemo(() => (siebAn ? haustueren(welt) : []), [welt, siebAn]);
  const env: FrameEnv = { tueren, welt, transportRef, remotes, poseRefs, onNear, onDistrict, onMusikOrt, onWasser, onUnterWasser, overlayRef, useKey, zoomRef, onSound, manager, sozial, onMap, vr, onBank, sitzRef, onAufstehen, blickRef, onBlickEnde, onMeldung, onAuenOrt, onTor, greif, mitmachen, golf, turm, see, schlitten, drache, pferd, folgen, warp: warpRef, feld, orte, onStelle, golfLage, golfVerstellt, ackerGrund, dracheUmgebung, tore, graben, nebenKollision, plaetze, werkKollision, baenke, wechsle, setFern, camera, gl, ichAnsicht, setIchAnsicht, naehe, setNaehe };

  useFrame((_, dtRaw, xrFrame) => {
    const frame = readInput(env, refs, dtRaw, xrFrame);
    digStep.current?.(frame);
    followLeader(env, refs, frame);
    moveFigure(env, refs, frame);
    settlePose(env, refs, frame);
    updateNearby(env, refs, frame);
    placeVrRig(env, refs, frame);
    placeCamera(env, refs, frame);
    blickZiel.value.set(frame.s.pos[0], frame.s.pos[1] + 1.2, frame.s.pos[2]);
    syncPoses(env, refs, frame);
    updateProximity(env, refs, frame);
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
      {!neben && <Ammerauen relief={welt.relief} focusRef={state} stimmung={welt.stimmung} detail={!vr.presenting} />}
      <Gondelbahn seil={schlitten.seil} boden={welt.relief.y} lageRef={schlitten.lageRef} poseRefs={poseRefs} />
      <Schlittenbahn bahn={schlitten.bahn} lageRef={schlitten.lageRef} boden={welt.relief.y} vr={vr.presenting} />
      <Kartenorte />
      <Parcours
        physikRef={physikRef}
        pushRef={pushRef}
        apiRef={parcours.apiRef}
        vr={vr.presenting}
        gefunden={parcours.gefunden}
        onMutschel={parcours.onMutschel}
        onPlatten={plattenMelden}
        onStand={parcours.onStand}
        onEreignis={(e, spur) => {
          // Zurück zum Rastplatz läuft wie eine Schnellreise, damit die Mitspieler den Sprung richtig lesen.
          if (e.art === 'sturz') warpRef.current?.(e.ziel[0], e.ziel[2], undefined, e.ziel[1]);
          parcours.onEreignis(e, spur);
        }}
      />
      <GameSitesLayer golf={golf} acker={acker} turm={turm} see={see} sozial={sozial} vr={vr} spec={spec} zoomRef={zoomRef} warpRef={warpRef} onSound={onSound} golfLage={golfLage} golfDeko={golfDeko} welt={welt} state={state} golfSprung={golfSprung} figurKontur={figurKontur} specOf={specOf} onAmAbschlag={onAmAbschlag} sicht={sicht} sparsam={sparsam} />
      <GroundLayer welt={welt} stadtFokus={stadtFokus} gelaendeWeite={gelaendeWeite} vr={vr} zierat={zierat} grasBelegt={grasBelegt} grafik={grafik} />
      <Suspense fallback={null}>
        <StoryPlacesLayer welt={welt} tag={tag} schilder={schilder} vr={vr} stadtFokus={stadtFokus} mitmachen={mitmachen} vrGasthof={vrGasthof} sicht={sicht} muehlenBau={muehlenBau} story={story} marktBau={marktBau} marktStory={marktStory} glockenBau={glockenBau} glockeStory={glockeStory} froschBau={froschBau} froschStory={froschStory} auftraege={auftraege} state={state} tore={tore} />
        <TownLayer felsFerne={felsFerne} felsRest={felsRest} felsOrte={felsOrte} felsAue={felsAue} felsGross={felsGross} damm={damm} sicht={sicht} stadtFokus={stadtFokus} vr={vr} orteSicht={orteSicht} fernSchichten={fernSchichten} welt={welt} handy={handy} klein={klein} fernKacheln={fernKacheln} fernWeite={fernWeite} wenig={wenig} sparsam={sparsam} amHandy={amHandy} neben={neben} atmoFokus={atmoFokus} sieb={sieb ? (siebRef.current ??= { version: 0, hidden: () => false }) : undefined} />
        {!vr.presenting && <SpielortSchicht gruppen={ortsGruppen} focusRef={stadtFokus} sicht={orteSicht} blenden={FERNSICHT} />}
        {sieb && <StadtSieb welt={welt} siebRef={sieb} />}
        <StadtBauten welt={welt} sieb={sieb?.current ?? undefined} state={state} />
        <Schoenbergturm relief={welt.relief} sparsam={sparsam} />
        {plaetze.rutsche && <Rutschbahn rutsche={plaetze.rutsche} />}
        {tables && !vr.presenting && <TischGaeste welt={welt} tische={TISCHE} watched={tables.watched} fern={fern} blickRef={blickRef} />}
        {(onLadeschritt || SPAETER) && <StadtFertig onLadeschritt={onLadeschritt} />}
      </Suspense>
      </group>
      <Atmosphaere
        schatten={zierat}
        walddichte={neben ? undefined : walddichte}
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
      <MountsLayer drachen={drachen} rosse={rosse} rossAussehen={rossAussehen} sitze={sitze} flieger={flieger} vr={vr} wenig={wenig} drache={drache} pferd={pferd} neben={neben} greif={greif} welt={welt} state={state} boote={boote} mitmachen={mitmachen}>
        {!neben && <Feldflur welt={welt} parzellen={feld.parzellen} eigene={feld.eigene} beete={feld.beete} nachbarn={feld.nachbarn} zaeune={!vr.presenting} />}
      </MountsLayer>
      <WorldPhysics paused={drache.stand !== null || drache.kommt || drache.huepft || pferd.stand !== null || greif.fliegt || mitmachen.faehrt || turm.aktiv} options={physikOptions} inputRef={eingabeRef} stateRef={physikRef} viewRef={viewPosRef} teleportRef={teleportRef} incomingPushRef={pushRef} platformClockRef={uhrRef} disabledIdsRef={plattenWeg} />
      {graben && wildWood && <DigLayer {...graben} vr={vr.presenting} wood={wildWood} welt={welt} pose={pose} stepRef={digStep} />}
      {!graben && gebaut && wildWood && <ShownLand {...gebaut} vr={vr.presenting} wood={wildWood} welt={welt} pose={pose} />}
      {neben && (
        <>
          <NebenweltZeichnung welt={neben} focusRef={figurFokus} />
          <Wesen wesen={KEINE_WESEN} zierde={neben.wesen} umgebung={nebenUmgebung!} boden={FLACH} fokus={atmoFokus} reagiert={!vr.presenting} />
          {/* In der Stube ist die Tür Teil der Wand. */}
          {neben.id !== 'stube' && (
            <Suspense fallback={null}>
              <TorOeffnung welt={neben.id} x={neben.ausgang[0]} y={0} z={neben.ausgang[1]} drehung={180} drinnen />
            </Suspense>
          )}
        </>
      )}
      <Suspense fallback={null}>
        <PeopleLayer vr={vr} spec={spec} pose={pose} golf={golf} acker={acker} fuehrt={fuehrt} marke={marke} ichAnsicht={ichAnsicht} amAbschlag={amAbschlag} figurKontur={figurKontur} remotes={remotes} naehe={naehe} schlitten={schlitten} poseRefs={poseRefs} sozial={sozial} welt={welt} state={state} boden={boden} onDa={onDa} neben={neben} graebt={graben?.active ?? false} werkzeug={graben?.active ? toolInHand(graben.binding.gear, graben.verb === 'chop') : null} />
      </Suspense>
    </>
  );
}

/**
 * Steht als Letztes in der Suspense-Grenze der Stadt, läuft also erst, wenn deren Modelle da sind. Meldet `fertig`,
 * sobald alle Kenney-Schichten ihre Netze gebaut haben und danach ein paar Bilder gezeichnet wurden.
 */
/** Weltmatrizen nur dort nachrechnen, wo sich etwas bewegt hat (#2945). */
function Matrizen() {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => sparsameMatrizen(scene), [scene]);
  return null;
}

function StadtFertig({ onLadeschritt }: { onLadeschritt: ((schritt: 'bauen' | 'fertig') => void) | undefined }) {
  const ruhig = useRef(0);
  useEffect(() => () => stadtSteht(false), []);
  useFrame(() => {
    if (ruhig.current < 0) return;
    ruhig.current = kenneyImBau() === 0 ? ruhig.current + 1 : 0;
    if (ruhig.current < 4) return;
    ruhig.current = -1;
    stadtSteht(true);
    onLadeschritt?.('fertig');
  });
  return null;
}

export function MutschelbachWorldView({ playerFigure, roomState, connection, iceServerUrl, forceFallback, onBack, onSound, onSoundLoop, onSoundPreload, onOpenGame, portals, onUsePortal, tableStatus, onSitAtTable, tables, placeInfo, onPlaceAction, feld, arrival, overlayOpen, people, menuExtra, menuDoors, chatSlot, onEditCity, onPickFigure, onJoinRoom, onCreateRoom, onCopyRoom, onLeaveRoom, roomBusy, copied, muehle: story, markt: marktStory, glocke: glockeStory, auen: froschStory, auftraege: anbindungen, onPlaceMusic, turmOnline, werk, graben, gebaut, onMitbauen, onLadeschritt, onStauseeFlach, onMinispiel, pferdSpeicher }: MutschelbachWorldViewProps) {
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
  // Am Grabungsgebiet gilt ein eigenes HUD mit Leiste und Beutel; ohne `graben` ist `amGraben` immer falsch.
  // Draußen gilt es auch an fällbaren Bäumen (`tree`).
  const [grabOrt, setGrabOrt] = useState<DigSpot>(null);
  const planung = usePlanning(graben?.planning ? graben.work : undefined, () => ({ x: ownPos.current[0], z: ownPos.current[2] }), graben?.helpers);
  const amGraben = grabOrt !== null;
  const wasAnderes = useCallback(() => nearIdRef.current !== null, []);
  const [handgriff, setHandgriff] = useState<UseVerb>('dig');
  const [werkstattOffen, setWerkstattOffen] = useState(false);
  /** Der Auftrag, dessen Fenster offen ist. */
  const [anliegenOffen, setAnliegenOffen] = useState<string | null>(null);
  // Steht man vor einer Tafel der Tüftelrätsel, bekommt das HUD auch draußen den Platz für die Karte.
  const [tafelAmPlatz, setTafelAmPlatz] = useState(false);
  const hud = amGraben ? digHud(grabOrt === 'tree' && handgriff === 'dig' ? 'chop' : grabOrt === 'heap' ? 'pick' : handgriff, graben?.chosen === 'sapling') : tafelAmPlatz || planung.card ? MUTSCHEL_TUEFTEL_HUD : MUTSCHEL_HUD;
  const grabenRef = useRef(graben);
  grabenRef.current = graben;
  const modus = golfSpielt ? 'golf' : amGraben ? DIG_MODE.id : imWasser ? 'schwimmen' : imParcours ? 'parcours' : 'laufen';
  const overlayRef = useRef(false);
  overlayRef.current = Boolean(overlayOpen);
  // Solange die Figur baut, gehören Klick und „Benutzen“ der Fabrik (`werk.baut`).
  const baut = Boolean(werk?.baut);
  const bautRef = useRef(baut);
  bautRef.current = baut;
  const werkStart = werk?.start;
  // Die Spiel-Schauplätze (`spielorte/`), gelesen einmal beim Betreten.
  const spielorte = useMemo(() => spielorteAn(window.location.hash), []);
  const start = useMemo((): { x: number; y?: number; z: number; yaw: number } => {
    // Wer in diesem Tab schon hier war, steht wieder an derselben Stelle.
    const zuletzt = standortLesen(standortArt(window.location.hash));
    if (zuletzt) return zuletzt;
    const spielort = spielorte.find((o) => arrival === `spielort-${o.id}`);
    if (spielort) return ortAnkunft(spielort);
    // Zurück von einem Tüftelrätsel: vor seiner Tafel, mit Blick auf sie.
    const tafel = arrival?.startsWith(TUEFTEL_ANKUNFT) ? TUEFTEL_PLAETZE[arrival.slice(TUEFTEL_ANKUNFT.length)] : undefined;
    if (tafel) return { x: tafel[0], z: tafel[1] + TUEFTEL_ABSTAND_M, yaw: 0 };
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
    const link = arrival && (arrival === 'turmplatz' || arrival === 'ruebenacker' || arrival === 'schule' || arrival === 'stocherkahn' || arrival === 'schoenbergturm' || arrival.startsWith('reise-')) ? linkAnkunft(holeSpielWelt(), arrival) : null;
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
  }, [arrival, werkStart, spielorte]);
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
  const [figuren, setFiguren] = useState<Standort>(() => ({ eigen: [SPAWN[0], SPAWN[1]], andere: [], party: [], yaw: 0 }));
  // Wer steht oder sich nur umsieht, soll nicht viermal je Sekunde die ganze Oberfläche neu zeichnen.
  const [standLive] = useState(() => lageSpeicher(figuren));
  const stand = useRef({ lage: figuren, zeit: -Infinity });
  /** Zeigt gerade etwas außer der Minikarte die Blickrichtung (große Karte, Flugkarte, VR-Tafel)? */
  const standFein = useRef(false);
  const onMap = useCallback((eigen: Standort['eigen'], andere: Standort['andere'], party: Standort['party'], yaw: number) => {
    const neu = { eigen, andere, party, yaw };
    standLive.setze(neu);
    const jetzt = performance.now();
    if (!neuerStand(stand.current.lage, neu, jetzt - stand.current.zeit, standFein.current)) return;
    stand.current = { lage: neu, zeit: jetzt };
    setFiguren(neu);
  }, [standLive]);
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
  // Die Pferde sind für alle da (31.12.2026), samt Gestüt Marbach (`pferd/marbach.ts`); `?pferd=0` schaltet sie ab.
  const pferdAn = useMemo(() => !/[?&]pferd=0(&|$)/.test(window.location.hash), []);
  // Die Stadt ohne die Änderungen des Editors; sie ändert sich während des Besuchs nicht und wird nur einmal gebaut.
  const grundStadt = useMemo(() => {
    const stadt = holeUrWelt();
    const mitPferd = pferdAn ? mitBlockern(stadt, [...stadt.blocker, ...marbachBlocker(stadt.relief.y)]) : stadt;
    // Die Spiel-Schauplätze (`spielorte=0` lässt die draußen weg) und die neue Stadt (`stadtNeu/`).
    return spielStadt(mitPferd, spielorte);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ganzeWelt = useMemo(() => {
    const w = bearbeitet(grundStadt);
    // Offene Abbaugebiete liegen über dem Gelände; ohne Feld bleibt die Welt, wie sie ist.
    return mitRelief(w, withTerrain(w.relief));
    // `stadtStand` steht für die Änderungen des Editors, die `bearbeitet` liest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grundStadt, stadtStand]);
  // Unter Bauplätzen stehen keine Häuser (#2577). Gleiche Häuser ergeben dasselbe Objekt, sonst baute die Physik neu.
  const plaetzeBelegt = useSyncExternalStore(bauplaetze.subscribe, bauplaetze.get);
  const welt = useMemo(() => ohneHaeuser(ganzeWelt, plaetzeBelegt), [ganzeWelt, plaetzeBelegt]);
  const weltRef = useRef(welt);
  weltRef.current = welt;
  // Steht eine Fabrik im Weg, ziehen Aufträge um und die Orte der Geschichten nehmen ihren Ersatzplatz.
  const fremd = useSyncExternalStore(fremdBauten.subscribe, fremdBauten.get);
  const questWelt = useMemo(() => (fremd.length ? { ...welt, fremd } : welt), [welt, fremd]);
  const gastAus = useMemo(() => baueGasthof(questWelt), [questWelt]);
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
  const faehrenHier = useMemo(() => faehren(welt), [welt]);
  const muehlenBau = useMemo(() => baueMuehle(questWelt), [questWelt]);
  const marktBau = useMemo(() => baueMarktOrt(questWelt), [questWelt]);
  const glockenBau = useMemo(() => glockenOrt(questWelt), [questWelt]);
  const froschBau = useMemo(() => froschOrt(questWelt), [questWelt]);
  // --- Aufträge (#2452): Was man trägt, gilt nur für diesen Besuch; gemeldet werden nur erledigte Teile. ---
  const auftragsBauten = useMemo(() => new Map([...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE].map((d) => [d.id, auftragsBau(questWelt, d)])), [questWelt]);
  const [lagen, setLagen] = useState<Readonly<Record<string, Lage>>>({});
  const auftraege = useMemo(
    () =>
      (anbindungen ?? []).flatMap((anbindung) => {
        const bau = auftragsBauten.get(anbindung.id);
        return bau ? [{ bau, anbindung, lage: (anbindung.tat && lagen[anbindung.id]) || LEERE_LAGE }] : [];
      }),
    [anbindungen, auftragsBauten, lagen],
  );
  // Wo noch etwas zu tun ist, warnt der Bauzeiger. Die Meldung bleibt auch ohne diese Bühne stehen.
  useEffect(() => {
    offeneAuftraege.set(auftraege.filter(({ anbindung }) => anbindung.zeichen || anbindung.tat).map(({ bau }) => ({ id: bau.daten.id, titel: bau.daten.titel, ...auftragsFlaeche(bau.daten) })));
  }, [auftraege]);
  // Kein Platz in der Stadt: Die App erfährt es, und das Quest-Buch bietet einen Weg ohne die Welt.
  useEffect(() => {
    for (const anbindung of anbindungen ?? []) if (anbindung.tat && auftragsBauten.get(anbindung.id) === null) anbindung.onOhneOrt();
  }, [anbindungen, auftragsBauten]);
  // Ein vorhandenes System (Boot, Glockenlauf, Minigolf) meldet etwas: Wer darauf wartet, hakt den Teil ab.
  const externRef = useRef<(ereignis: ExternEreignis) => void>(() => {});
  // Deutliches Lob über der Welt, wenn ein Teil eines Auftrags geschafft ist (dasselbe Zeichen wie beim Bauen und Graben).
  const [auftragsLob, setAuftragsLob] = useState<{ id: number; title: string; text: string } | null>(null);
  const lobeAuftrag = (title: string, text: string) => setAuftragsLob((alt) => ({ id: (alt?.id ?? 0) + 1, title, text }));
  useEffect(() => {
    if (!auftragsLob) return;
    const timer = window.setTimeout(() => setAuftragsLob(null), 3500);
    return () => window.clearTimeout(timer);
  }, [auftragsLob]);
  externRef.current = (ereignis) => {
    for (const a of auftraege) {
      if (!a.anbindung.tat) continue;
      const r = externerTeil(a.bau.daten, new Set(a.anbindung.tat), ereignis);
      if (!r) continue;
      a.anbindung.onTeil(r.teil);
      onSound?.('quiz-richtig');
      lobeAuftrag('Teil geschafft!', r.meldung);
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
    onSound?.('quiz-richtig');
    const fertig = new Set([...a.anbindung.tat, r.teil]);
    const teile = auftragsTeile(a.bau.daten);
    const geschafft = teile.filter((t) => fertig.has(t)).length;
    if (geschafft === teile.length) lobeAuftrag('Geschafft!', `Geh zu ${a.bau.daten.geber.name}.`);
    else lobeAuftrag('Teil geschafft!', `${geschafft} von ${teile.length}`);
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
              hint: STADT_NEU ? 'Zu Küsterin Eule am Glockenturm' : 'Zu Küsterin Eule ins Kirchviertel',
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
  const [beimBoot, setBeimBoot] = useState<BootsRunde | null>(null);
  /** Sitzt man gerade auf einer Fähre? */
  const [ueberfahrt, setUeberfahrt] = useState(false);
  const fahrtRef = useRef<Fahrt | null>(null);
  const [bootFaehrt, setFaehrt] = useState(false);
  const kahn = useStocherkahn((satz) => pushRef.current(satz, 'info'), () => onSound?.('wasser', { volume: 0.4 }));
  const faehrt = bootFaehrt || kahn.an;
  const [fest, setFest] = useState(false);
  const [buchOffen, setBuchOffen] = useState(false);
  const [sammelOffen, setSammelOffen] = useState(false);
  // --- Feldflur: die eigene Parzelle ist in Etappe 1 die erste freie am Tor. ---
  const [feldAn, setFeldAn] = useState<FeldNah>(null);
  const fahrtEnde = useCallback((angelegt: boolean, ueber?: boolean) => {
    setFaehrt(false);
    if (angelegt && ueber) pushRef.current('Am anderen Ufer.', 'info');
    else if (angelegt) {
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
    const fahrt = beimBoot;
    if (!fahrt) return;
    golfEnde();
    setGolfFertig(null);
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    fahrtRef.current = { runde: fahrt, s: 0 };
    setBeimBoot(null);
    setUeberfahrt(!!fahrt.ziel);
    setFaehrt(true);
    pushRef.current(fahrt.ziel ? 'Leinen los! Ans andere Ufer.' : 'Leinen los! Eine ruhige Runde auf der Echaz.', 'info');
  };
  const aussteigen = () => {
    const steg = fahrtRef.current?.runde.steg;
    // Die Reise beendet die Fahrt und setzt zurück an den Steg.
    if (steg) warpRef.current?.(steg[0], steg[2], undefined, steg[1]);
  };
  const kahnLos = (tour: 'kurz' | 'gross' | null) => {
    golfEnde();
    setGolfFertig(null);
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    kahn.los(tour);
  };
  const kahnAussteigen = () => warpRef.current?.(STEG.x0 + 2, STEG.z, undefined, STEG.oben);
  const kahnPanel: PanelModell | null = kahn.stand
    ? {
        titel: 'Stocherkahn',
        buttons: [
          ...(kahn.stand.anlegen ? [{ label: 'Anlegen', run: kahnAussteigen, bleibt: true }] : []),
          { label: kahn.stand.selbst ? 'Stange abgeben' : 'Stange übernehmen', run: kahn.stange, bleibt: true },
          { label: 'Aussteigen', run: kahnAussteigen, bleibt: true },
        ],
      }
    : null;
  const stegPanel: PanelModell | null = kahn.amSteg
    ? {
        titel: 'Stocherkahn',
        text: 'Wie in Tübingen: Der Stocherer stößt den flachen Kahn mit einer langen Stange vom Grund ab. Setz dich rein oder probier es selbst.',
        buttons: [
          { label: 'Kurze Fahrt (3 Min.)', run: () => kahnLos('kurz'), bleibt: true },
          { label: 'Um die Neckarinsel (10 Min.)', run: () => kahnLos('gross'), bleibt: true },
          { label: 'Selbst stochern', run: () => kahnLos(null), bleibt: true },
        ],
      }
    : null;
  const fahrtPanel: PanelModell | null = bootFaehrt ? { titel: ueberfahrt ? 'Überfahrt' : 'Rundfahrt auf der Echaz', buttons: [{ label: 'Aussteigen', run: aussteigen, bleibt: true }] } : null;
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
      if (beimBoot.ziel) return { titel: 'Fähre', text: 'Das Boot bringt dich ans andere Ufer. Aussteigen geht jederzeit.', buttons: [{ label: 'Übersetzen', run: einsteigen, bleibt: true }] };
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
  const pferdTat = useCallback((teil: string) => externRef.current({ art: 'pferd', teil }), []);
  const pferdKlang = useCallback((name: PferdKlang, volume: number) => onSound?.(name, { volume }), [onSound]);
  const pferd = usePferd(pferdAn, pferdSpeicher, pferdTat, pferdKlang);
  const vorladen = useRef(onSoundPreload);
  vorladen.current = onSoundPreload;
  useEffect(() => {
    if (pferdAn) vorladen.current?.(PFERD_KLAENGE);
  }, []);
  // Wer neben seinem Pferd steht, hat sein Vertrauen schon gewonnen (auch wenn das vor der Reitstunde war).
  const vertraut = pferd.nah && kennt(pferd.akte);
  useEffect(() => {
    if (vertraut) pferdTat('vertraut');
  }, [vertraut, anbindungen, pferdTat]);
  const [pferdWahl, setPferdWahl] = useState(false);
  useEffect(() => {
    if (!pferd.nah) setPferdWahl(false);
  }, [pferd.nah]);
  const folgen = useFolgen((text) => pushRef.current(text, 'info'));
  useDracheKlang(drache, onSound, onSoundPreload);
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
    if (fahrtRef.current || kahn.ref.current || flugRef.current) return;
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
  // Reitpferd: E bzw. LT steigt ab, und daneben stehend auf.
  const pferdPanel: PanelModell | null = pferd.stand
    ? { titel: NAMEN[pferd.akte.name]!, buttons: [{ label: 'Absteigen', bleibt: true, run: () => absteigenVomPferd() }] }
    : pferd.nah && !drache.stand && !flug && !faehrt && !vrPresenting ? pferdTafel(pferd.akte, pferdWahl, { aufsteigen: () => aufsPferd(), fuettern: () => push(pferd.fuettern(), 'info'), buersten: () => push(pferd.buersten(), 'info'), wahl: setPferdWahl, aendere: pferd.aendereAussehen }) : null;
  const nachbar = nachbarn.find((n) => n.id === beiNachbar);
  const nachbarPanel: PanelModell | null = nachbar ? { titel: `Feld von ${nachbar.name}`, text: feldSatz(nachbar.codes), buttons: [] } : null;
  const amOrt = onOpenGame ? ortAmTisch(spielorte, figuren.eigen[0], figuren.eigen[1]) : undefined;
  const ortPanel: PanelModell | null = amOrt
    ? { titel: amOrt.name, text: amOrt.text, buttons: amOrt.spiele.map((g) => ({ label: g.knopf, run: () => onOpenGame!(g.id, 'local', g.params, amOrt.id.startsWith('stadt-') ? `spielort-${amOrt.id}` : undefined) })) }
    : null;
  const panel = rufPanel ?? drachePanel ?? pferdPanel ?? flugPanel ?? fahrtPanel ?? kahnPanel ?? stegPanel ?? (golfSpielt || golfFertig ? golfPanel : null) ?? acker.panel ?? blickPanel ?? bankPanel ?? torPanel ?? ortPanel ?? golfPanel ?? gondelPanel ?? turmPanel ?? seePanel ?? (near ? panelFor(near, { portals, ...(onUsePortal ? { onUsePortal: golfPortal } : {}), tableStatus, onSitAtTable, tables, onBlick: setBlick, vr: vrPresenting, placeInfo, onPlaceAction, onOpenGame }) : (greifPanel ?? mitPanel ?? geschichtsPanel ?? feldPanel ?? nachbarPanel ?? auenPanel ?? auskunftPanel ?? wegPanel));
  /** Nur der Knopf, ohne Tafel: Flug, Bootsfahrt und Spiel am Ball sollen zu sehen bleiben. */
  const schlank = panel === flugPanel || panel === fahrtPanel || panel === kahnPanel || (golfSpielt && panel === golfPanel);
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
    // In der Brille ist die Fabrik nicht zu sehen.
    else if (!panel && !vrPresenting) werk?.benutzen?.();
  };
  useKey.current = baut ? null : act;
  // Der zweite Knopf der Ortstafel („Andere Pflanze“, „Karte“ …) ohne Maus: Taste R oder Steuerkreuz rechts.
  const zweiterKnopf = useRef<(() => void) | null>(null);
  zweiterKnopf.current = () => {
    if (overlayRef.current || baut) return;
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
  // Fell und Sattel der Pferde der anderen.
  const rossAussehen = useRef(new Map<string, { f: number; s: number }>());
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
  standFein.current = vrPresenting || karteOffen || flugkarte !== null;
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
  const fensterOffen = planung.open || werkstattOffen || anliegenOffen !== null || sammelOffen || buchOffen || flugkarte !== null || ansicht !== null || karteOffen || hilfeOffen || menuOffen || ergebnis !== null || golfKarteOffen || turmWahlOffen || turmLaeuft || gemeinsam !== null || seeWahlOffen || (seeLaeuft && seeLage.current.reitet);
  // Ohne offenes Fenster keine Leiste mit Menü-Tasten („A Auswählen“): In der Welt springt A, und die Leiste verdeckte Knöpfe
  // wie „Am nächsten Halt absteigen“. Die Welt nennt ihre Tasten selbst.
  usePromptItems(fensterOffen || overlayOpen ? null : KEINE_HINWEISE);
  const manager = useMemo(
    () =>
      new WorldInputManager({
        padLayout: { hud: true, dpad: 'hud' },
        // Am Grabungsgebiet schüttet LT.
        padContext: () => bautRef.current || Boolean(werkRef.current?.context?.()) || (nearIdRef.current !== null && !amGrabenRef.current),
        onToolStep: (delta) => {
          if (amGrabenRef.current && !bautRef.current) grabenRef.current?.onStep(delta);
        },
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
  const werkRef = useRef(werk);
  werkRef.current = werk;
  const amGrabenRef = useRef(false);
  amGrabenRef.current = amGraben;
  nearIdRef.current = drache.stand && !drache.stand.luft ? 'drache' : pferd.stand || pferd.nah ? 'pferd' : golfSpielt || golfFertig || golfNah !== null ? 'golf' : acker.panel ? 'ruebenacker' : turmNah ? 'turm' : gondelPanel ? 'gondel' : seeNahDran ? 'stausee' : near?.id ?? (tor ? `tor-${tor.welt}` : horst ? `greif-${horst.id}` : flug ? 'greif' : bootFaehrt ? 'boot' : kahn.an || kahn.amSteg ? 'stocherkahn' : stempel ? `stempel-${stempel.id}` : gast ? `gast-${gast}` : beimBoot ? 'boot' : ortStelle ? `${ortStelle.ort}-${ortStelle.station}` : feldAn ? `feld-${feldAn.art === 'beet' ? feldAn.index : 'schild'}` : null);
  useEffect(() => {
    kahn.szene.offen.current = Boolean(overlayOpen) || fensterOffen;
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
  pickRef.current = overlayOpen || fensterOffen || vrPresenting || baut ? undefined : onPickFigure;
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
  // Benchmark `bench=flug`: immer dieselbe lange Strecke, erst wenn die Stadt steht (sonst wäre der Flug schon vorbei).
  const fliegeRef = useRef(fliege);
  fliegeRef.current = fliege;
  const ladeSchritt = useCallback(
    (schritt: 'bauen' | 'fertig') => {
      onLadeschritt?.(schritt);
      if (schritt === 'fertig' && BENCH === 'flug') fliegeRef.current('mutschelhorn', 'stadt');
    },
    [onLadeschritt],
  );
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
    // Der Benchmark deckt nichts auf: Er soll die Karte dieses Geräts nicht ändern.
    if (!BENCH && !nebenHier && erkundet.aufdecken(x, z, flugRef.current ? SICHT_FLUG : SICHT_FUSS)) merkeErkundung(erkundet);
  }, [figuren, erkundet, nebenHier]);
  // Vor der ersten Meldung der Bühne steht in `figuren` nur ein Platzhalter.
  const figurenStart = useRef(figuren);
  const zuFuss = figuren !== figurenStart.current && !flug && !faehrt && !drache.stand?.luft;
  const lager = useLager(graben?.work, zuFuss && !nebenHier ? figuren.eigen : null, erkundet, (text) => push(text, 'success'));
  const anliegen = useAnliegen(graben, zuFuss && !nebenHier && !vrPresenting ? figuren.eigen : null, (text) => push(text, 'success', 10_000));
  const tafeln = graben?.riddles?.list;
  // Vor dem ersten Schritt steht die Figur am Startplatz: So zeigt sich die Karte gleich beim Zurückkommen.
  const [tafelX, tafelZ] = figuren === figurenStart.current ? [start.x, start.z] : figuren.eigen;
  const tafelNah = tafeln && !flug && !faehrt && !drache.stand?.luft && !nebenHier && !vrPresenting ? tueftelNah(tafeln, tafelX, tafelZ) : null;
  useEffect(() => setTafelAmPlatz(tafelNah !== null), [tafelNah]);
  const tafelEintraege = useMemo(() => tueftelEintraege(tafeln), [tafeln]);
  const kartenLage = useMemo<KartenLage>(() => ({ ...figuren, marke, ziele, erkundet, lager: [...lager.eintraege, ...anliegen.eintraege, ...tafelEintraege] }), [figuren, marke, ziele, erkundet, lager.eintraege, anliegen.eintraege, tafelEintraege]);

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
  // Folgen: nur unter sich (privater Raum) oder mit Leuten aus der eigenen Party. In der Party-Liste gilt der Name als Brücke.
  const folgbar = (p: { id: string; name: string; you?: boolean; hidden?: boolean; reported?: boolean }): string | null => {
    if (p.you || p.hidden || p.reported || vrPresenting || !(freundePrivat || freundeParty.has(p.name))) return null;
    if (p.id.startsWith('room:')) return remotes.some((r) => r.id === p.id.slice(5)) ? p.id.slice(5) : null;
    const gleiche = remotes.filter((r) => namesRef.current.get(r.id) === p.name);
    return gleiche.length === 1 ? gleiche[0]!.id : null;
  };
  const leute = (people?.people ?? []).map((p) => {
    const id = folgbar(p);
    return id === null ? p : { ...p, canFollow: true, following: id === folgen.wem?.id };
  });
  const folge = (personId: string) => {
    const person = leute.find((p) => p.id === personId);
    const id = person ? folgbar(person) : null;
    if (!person || id === null) return;
    if (id === folgen.wem?.id) return folgen.ende();
    if (rundeLaeuft || turmLaeuft || golfSpielt || schlitten.lageRef.current.aktiv || schlitten.lageRef.current.gondel !== null || fahrtRef.current || kahn.ref.current || flugRef.current) return push('Gerade geht das nicht. Erst die Runde oder Fahrt beenden.', 'warning');
    setMenuOffen(false);
    aufstehen();
    setBlick(null);
    folgen.start(id, person.name);
  };
  // Wird die Person ausgeblendet oder gemeldet, endet das Folgen.
  const wem = folgen.wem?.id;
  const nichtMehr = wem !== undefined && (people?.people ?? []).some((p) => p.id === `room:${wem}` && (p.hidden || p.reported));
  useEffect(() => {
    if (nichtMehr) folgen.ende();
  }, [nichtMehr, folgen.ende]);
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
        if (ev.type === 'pferd') {
          if (namesRef.current.has(from)) rossAussehen.current.set(from, { f: ev.f, s: ev.s });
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
          rossAussehen.current.delete(key);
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

  // Fell und Sattel des eigenen Pferds an die Runde, solange man reitet (auch für neu Dazugekommene).
  const reitet = pferd.stand !== null;
  const { fell, sattel } = pferd.akte;
  useEffect(() => {
    if (!reitet || !you || rundeGroesse === 0) return;
    const senden = () => transportRef.current?.sendEvent({ type: 'pferd', by: you, f: fell, s: sattel });
    const bald = window.setTimeout(senden, 800);
    const oft = window.setInterval(senden, 10_000);
    senden();
    return () => {
      window.clearTimeout(bald);
      window.clearInterval(oft);
    };
  }, [reitet, fell, sattel, you, rundeGroesse]);

  // --- Tasten und Controller des HUD ---
  const onHudAction = useCallback(
    (id: string) => {
      if (id === 'benutzen') useKey.current?.();
      else if (id === 'wahl') zweiterKnopf.current?.();
      else if (id === 'mode') zoomRef.current = cycleOrbit(zoomRef.current);
      else if (id === 'radial') setAnsicht((a) => (a === null ? 'main' : null));
      else if (id === 'bag') {
        // Beim Bauen gehört Y dem Gebäudekatalog.
        if (!bautRef.current) setWerkstattOffen(true);
      }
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
    manager.setTouchButton('secondary', false);
  }, [manager, imWasser, golfSpielt, imParcours, amGraben, baut]);
  const wasserHinweis = useRef(false);
  useEffect(() => {
    if (!imWasser || wasserHinweis.current) return;
    wasserHinweis.current = true;
    push('Du schwimmst. Mit Tauchen geht es hinunter, mit Springen wieder hinauf.', 'info');
  }, [imWasser, push]);
  useHudKeys({ spec: hud, mode: modus, ...(amGraben && graben && !baut ? { onSlot: graben.onChoose } : {}), onAction: onHudAction, enabled: !fensterOffen && !overlayOpen && !vrPresenting });
  useHudPad({ spec: hud, mode: modus, onAction: onHudAction, enabled: !fensterOffen && !overlayOpen && !vrPresenting });
  const werkTasten = werk?.tasten;
  const legende = useMemo(
    () =>
      // Im Glockenlauf zählt das Ducken: Die Leiste nennt es, sonst fiele es hinten herunter.
      modus === 'parcours' && device !== 'touch'
        ? device === 'gamepad'
          ? [{ key: 'A', verb: 'Springen', action: 'jump' }, { key: 'B', verb: 'Ducken', action: 'ducken' }, { key: 'L3', verb: 'Rennen', action: 'sprint' }, { key: 'Start', verb: 'Menü', action: null }]
          : [{ key: 'WASD', verb: 'Laufen', action: null }, { key: 'Leertaste', verb: 'Springen', action: 'jump' }, { key: 'Z', verb: 'Ducken', action: 'ducken' }, { key: 'Umschalt', verb: 'Rennen', action: 'sprint' }, { key: 'C', verb: 'Ansicht', action: 'mode' }]
        : modus !== 'golf' || device === 'touch'
        ? legendEntries(hud, modus, device)
        : device === 'gamepad'
          ? [{ key: 'R-Stick', verb: 'Zielen', action: null }, { key: 'RT', verb: 'Schlagen', action: 'schlag' }, { key: 'LT', verb: 'Aufhören', action: 'benutzen' }]
          : [{ key: 'A D', verb: 'Zielen', action: null }, { key: 'Leertaste', verb: 'Schlagen', action: 'schlag' }, { key: 'E', verb: 'Aufhören', action: 'benutzen' }],
    [hud, modus, device],
  );
  // Beim Bauen nennt die Leiste „Benutzen“ nicht.
  const hinweise = baut ? legende.filter((e) => e.action !== 'benutzen') : legende;
  const tasten = werkTasten && device !== 'touch' && device !== 'gamepad' ? [...hinweise, ...werkTasten] : hinweise;
  const { bag: grabenBeutel, gear: grabenWerkzeug } = graben ?? {};
  const grabenZiel = graben && nextGoal(graben.bag, graben.gear, graben.work.stations, graben.work.now);
  const grabenWahl = graben?.chosen;
  // Lob samt Ton für jedes geschaffte Teilziel.
  const { lob, taten: lobeTaten } = useTeilziele(anliegen.nah, grabenZiel || null, () => onSound?.('quiz-richtig'));
  const grabenLeiste = useMemo(() => resolveHotbar(grabenBeutel && grabenWahl ? forestHotbar(grabenBeutel, grabenWahl) : FOREST_HOTBAR, grabenBeutel && grabenWerkzeug ? { [BAG_CONTAINER]: forestContainer(grabenBeutel, grabenWerkzeug, 'ich') } : {}, FOREST_ITEMS), [grabenBeutel, grabenWerkzeug, grabenWahl]);
  const meldeTaten = useCallback(
    (deeds: readonly Deed[]) => {
      for (const deed of deeds) {
        const hinweis = deedHint(deed);
        if (hinweis) push(hinweis, isGood(deed) ? 'success' : 'warning');
      }
    },
    [push],
  );
  const sammeln = useAufbaubuch({ welt, an: Boolean(graben), hier: zuFuss ? (figuren?.eigen ?? null) : null, melde: (text) => push(text, 'success') });
  const { taten: sammleTaten } = sammeln;
  const gegraben = useCallback(
    (deeds: Deed[]) => {
      grabenRef.current?.onDeeds(deeds);
      // In einer Gruppe kommt, was in der Werkstatt gebaut wurde, erst mit der gemeinsamen Reihe.
      if (deeds.some(({ kind }) => kind === 'built' || kind === 'crafted' || kind === 'cleared')) setWerkstattOffen(false);
      meldeTaten(deeds);
      sammleTaten(deeds);
      lobeTaten(deeds);
    },
    [meldeTaten, sammleTaten, lobeTaten],
  );
  const baue = (make: (work: DigWork) => Deed | null, bleibt = false) => {
    const deed = graben?.onMake(make);
    if (!deed) return;
    meldeTaten([deed]);
    sammleTaten([deed]);
    lobeTaten([deed]);
    if (!bleibt) setWerkstattOffen(false);
  };
  // Der Ofen schmilzt nach der Uhr: Das Ziel sieht darum nach, auch wenn sonst nichts geschieht.
  const [, sieheNach] = useState(0);
  const ofenBrennt = amGraben && (graben?.work.stations.some((s) => s.load > 0) ?? false);
  useEffect(() => {
    if (!ofenBrennt) return undefined;
    const timer = window.setInterval(() => sieheNach((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [ofenBrennt]);
  const { pin } = feed;
  const grabenWarnung = graben?.warning;
  useEffect(() => pin('graben', grabenWarnung ? { text: grabenWarnung, tone: 'warning' } : null), [pin, grabenWarnung]);
  const mats = useDigGuide(graben, grabOrt === 'site', figuren !== figurenStart.current && !nebenHier && !vrPresenting ? { x: figuren.eigen[0], z: figuren.eigen[1] } : null, zuFuss, (satz) => push(satz, 'info', 10_000));
  const thumbs = useMemo(
    () => (hud.modes.find((m) => m.id === modus)!.touchActions ?? []).map((id) => hud.actions.find((a) => a.id === id)).filter((a): a is ActionDef => Boolean(a)),
    [hud, modus],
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
    if (pferd.ref.current.beritten || drache.ref.current.d || drache.ankunftRef.current || drache.abschiedRef.current.sprung || flugRef.current || nebenHier || vrPresenting || schlitten.lageRef.current.aktiv || schlitten.lageRef.current.gondel !== null || rundeLaeuft || turmLaeuft || golfSpielt || fahrtRef.current || kahn.ref.current) return;
    const [x, y, z, yaw] = drache.ortRef.current;
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    setMenuOffen(false);
    manager.stopAutoRun();
    // Wer hoch in der Luft ist (Gleitschirm, Sturz), steigt im Flug auf.
    const luft = y - standHoehe(welt.relief, x, z) > 5;
    // Bei „weniger Bewegung“ ist er gleich da.
    if (prefersReducedMotion()) drache.rufen(x, y, z, yaw, luft);
    else drache.ankuendigen(neueAnkunft(x, y, z, yaw, luft));
    push('Dein Drache kommt! Die Sprungtaste holt ihn sofort her.', 'info');
  };
  const absteigenVomDrachen = () => {
    const d = drache.ref.current.d;
    if (!d || d.luft) return;
    // Neben dem Drachen herunterhüpfen; er fliegt danach davon. Bei „weniger Bewegung“ ist man gleich unten.
    const [ax, az] = freierPlatz(welt, d.x + Math.cos(d.yaw) * 2.2, d.z - Math.sin(d.yaw) * 2.2);
    if (prefersReducedMotion()) warpRef.current?.(ax, az);
    else drache.absteigen([ax, standHoehe(welt.relief, ax, az), az]);
  };
  const aufsPferd = () => {
    parcoursApi.current?.abbrechen();
    aufstehen();
    setBlick(null);
    setMenuOffen(false);
    manager.stopAutoRun();
    pferd.aufsteigen();
  };
  const absteigenVomPferd = () => {
    const p = pferd.ref.current.p;
    if (!p) return;
    pferd.absteigen();
    // Links neben dem Pferd absteigen.
    const [ax, az] = freierPlatz(welt, p.x + Math.cos(p.yaw) * 1.3, p.z - Math.sin(p.yaw) * 1.3);
    warpRef.current?.(ax, az);
  };
  const rufePferd = () => {
    if (!pferd.an || pferd.ref.current.beritten || drache.ref.current.d || drache.ankunftRef.current || flugRef.current || nebenHier || vrPresenting || schlitten.lageRef.current.aktiv || rundeLaeuft || turmLaeuft || golfSpielt || fahrtRef.current || kahn.ref.current) return;
    const [x, , z, yaw] = drache.ortRef.current;
    setMenuOffen(false);
    const ruf = pferd.rufen(x, z, yaw);
    if (ruf) push(RUF_SATZ[ruf], 'info');
  };
  const zumGestuet = () => {
    if (pferd.ref.current.beritten || drache.ref.current.d || flugRef.current || vrPresenting || rundeLaeuft || turmLaeuft || golfSpielt || fahrtRef.current || kahn.ref.current) return;
    setMenuOffen(false);
    const [ax, az] = freierPlatz(welt, GESTUET[0], GESTUET[1] + 4);
    warpRef.current?.(ax, az);
  };
  // Taste H pfeift nach dem Pferd.
  const pfiffRef = useRef(rufePferd);
  pfiffRef.current = rufePferd;
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.code !== 'KeyH' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || overlayRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      pfiffRef.current();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, []);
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
  const nurZuFuss = (id: string) => {
    const z = STADT_NEU && roomState?.room ? schnellreiseZiel(id) : null;
    return z !== null && !imRaumErreichbar(z.x, welt.relief.y(z.x, z.z), z.z);
  };
  const reisen = (id: string) => {
    parcoursApi.current?.abbrechen();
    const z = schnellreiseZiel(id) ?? landzielAnkunft(welt, id, tore);
    // Im Raum geht es zu manchen neuen Vierteln (`stadt=neu`) nur zu Fuß: dann zeigt die Fahne den Weg.
    if (z && nurZuFuss(id)) {
      const weg = wege.get(`viertel-${id}`);
      if (weg) zeigeWeg(weg);
    } else if (z) warpRef.current?.(z.x, z.z, z.yaw);
    else push('Dort ist gerade alles verbaut.', 'warning');
  };
  const werkReise = (z: { x: number; z: number; yaw: number }) => {
    parcoursApi.current?.abbrechen();
    warpRef.current?.(z.x, z.z, z.yaw);
  };
  if (werk?.reise) werk.reise.current = werkReise;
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
  // Weltkrümmung zum Ausprobieren, nur mit dem Testlink `kruemmung=…`.
  const kruemmung = useKruemmungProbe();
  // --- Weltmenü: kurze Hauptseite, alles Weitere auf Unterseiten; jeder Ort steht nur einmal. ---
  const hinZu = (ankunft: readonly [number, number, number?]) => () => {
    golfEnde();
    aufstehen();
    warpRef.current?.(...ankunft);
  };
  const wege = new Map(wegZiele(welt).map((z) => [z.id, z]));
  /** Eine Ortszeile: mit beiden Möglichkeiten klappt sie auf, mit einer führt sie gleich hin. */
  const ortZeile = (id: string, label: string, reise?: { id: string; go: () => void }, weg?: WegZiel, hint?: string): WorldMenuItem => {
    const choices: NonNullable<WorldMenuItem['choices']>[number][] = [
      ...(reise ? [{ label: 'Hinreisen', onSelect: reise.go, attrs: { 'data-schnellreise': reise.id } }] : []),
      ...(weg ? [{ label: 'Weg zeigen', onSelect: () => zeigeWeg(weg), attrs: { 'data-weg': weg.id } }] : []),
    ];
    const zeile = { id, label, ...(hint ? { hint } : !reise ? { hint: 'Zeigt dir den Weg' } : {}) };
    return choices.length > 1 ? { ...zeile, choices } : { ...zeile, ...(choices[0] ? { onSelect: choices[0].onSelect, attrs: choices[0].attrs } : {}) };
  };
  const orteNachGruppe = ortsGruppen(
    [
      ...(werk?.travel ?? []).map((z) => ({ id: `werk-${z.id}`, name: z.label, go: () => werkReise(z) })),
      ...SCHNELLREISE.filter((z) => !nurZuFuss(z.id)).map((z) => ({ id: z.id, name: z.name, go: () => reisen(z.id) })),
      ...LANDZIELE.map((z) => ({ id: z.id, name: z.name, go: () => reisen(z.id) })),
    ],
    [...wege.values()].filter((z) => !MITMACH_WEGE.has(z.id)),
  );
  const orteSeite: WorldMenuPage = {
    id: 'orte',
    title: 'Orte',
    hint: 'Hinreisen oder Weg zeigen',
    icon: 'landkarte',
    actions: [{ id: 'karte', label: 'Auf der Karte ansehen', hint: 'Taste M, Select am Controller', onSelect: () => setKarteOffen(true) }],
    tabs: orteNachGruppe.map((g) => ({
      id: g.id,
      title: g.title,
      items: g.orte.map((o) => ortZeile(`reise-${o.id}`, o.name, o.reise, o.weg)),
    })),
  };
  const mitmachZeile = (id: string, label: string, hint: string, go: () => void, wegId?: string) => ortZeile(id, label, { id, go }, wegId ? wege.get(wegId) : undefined, hint);
  const mitmachen: WorldMenuItem[] = [
    ...(onMitbauen ? [{ id: 'mitbauen', label: 'Hier mitbauen', hint: 'Mit allen zusammen graben, bauen und die Fabrik betreiben', onSelect: onMitbauen, attrs: { 'data-option': 'mitbauen' } }] : []),
    mitmachZeile('minigolf', 'Minigolf-Park', 'Vor dem Nordtor, an die erste Bahn', () => golfGehe(1), 'minigolf'),
    mitmachZeile('glockenlauf', 'Glockenlauf (Parcours)', STADT_NEU ? 'An den Start vor der Mauer beim Gartentor' : 'An den Start bei der Marienkirche', zumStart),
    mitmachZeile('schlitten', 'Schlittenbahn (Probefahrt)', 'Vom Mutschelhorn ins Tal gegen die Uhr', () => { golfEnde(); aufstehen(); schlitten.start('zeit'); }),
    mitmachZeile('schlittenrennen', 'Schlittenrennen', 'Gegen drei Computergegner', () => { golfEnde(); aufstehen(); schlitten.start('rennen'); }),
    ...(freundeDa && freunde.ruf.art === 'aus' && !schlitten.stand.aktiv
      ? [{ id: 'schlittenfreunde', label: 'Schlittenrennen mit Freunden', hint: 'Lädt die anderen im privaten Raum oder in deiner Party ein', onSelect: freunde.rufen, attrs: { 'data-option': 'schlittenfreunde' } }]
      : []),
    ...(STADT_NEU ? [] : [mitmachZeile('turmplatz', 'Turmplatz (Turmbau)', 'Vor dem Gartentor, an die Tafel', hinZu([TURM_START.x, TURM_START.z, TURM_START.yaw]), 'turmplatz')]),
    mitmachZeile('ruebenacker', 'Königsgarten (Rübenacker)', 'Bei der Streuobstwiese, an den Spieltisch', hinZu([ACKER_ANKUNFT.x, ACKER_ANKUNFT.z, ACKER_ANKUNFT.yaw])),
    mitmachZeile('stausee', 'Stausee Glems', 'Auf die Alb an die Infotafel', hinZu([SEE_START.x, SEE_START.z, SEE_START.yaw])),
    mitmachZeile('gondel', 'Gondel (Talstation)', 'Zur Seilbahn aufs Mutschelhorn', hinZu([GONDEL_TAL[0] - 6, GONDEL_TAL[1] - 4])),
    ...[...MITMACH_WEGE].filter((id) => id === 'boot' || id === 'stocherkahn' || id === 'feldflur').flatMap((id) => {
      const weg = wege.get(id);
      return weg ? [ortZeile(id, weg.name, undefined, weg)] : [];
    }),
  ];
  const auftragsZeilen: WorldMenuItem[] = orte.map((o) => ({ id: o.id, label: o.label, hint: o.hint, onSelect: () => warpRef.current?.(...o.ankunft), attrs: { 'data-schnellreise': o.id } }));
  const reittiere: WorldMenuItem[] = [
    ...(drache.stand || drache.kommt || pferd.stand || nebenHier ? [] : [{ id: 'drache', label: 'Drache rufen', hint: 'Selbst fliegen: gleiten, stürzen, steigen', onSelect: rufeDrachen, attrs: { 'data-option': 'drache' } }]),
    ...(!pferd.an || pferd.stand || nebenHier ? [] : [{ id: 'pferd', label: 'Pferd rufen', hint: 'Es kommt, wenn es dich hört', onSelect: rufePferd, attrs: { 'data-option': 'pferd' } }]),
    ...(!pferd.an || pferd.stand || nebenHier ? [] : [{ id: 'gestuet', label: 'Zum Gestüt', hint: 'Dort wartet dein Pferd', onSelect: zumGestuet, attrs: { 'data-option': 'gestuet' } }]),
  ];
  /** Was gerade läuft, steht oben auf der Hauptseite. */
  const gerade: WorldMenuItem[] = [
    ...(marke ? [{ id: 'ziel-weg', label: `Ziel entfernen (${marke.name})`, onSelect: () => setMarke(null), attrs: { 'data-option': 'ziel-weg' } }] : []),
    ...(marke ? [{ id: 'ziel-fuehren', label: fuehrt ? 'Begleiter zurückrufen' : 'Begleiter führt mich', onSelect: () => setFuehrt((f) => !f), attrs: { 'data-option': 'ziel-fuehren' } }] : []),
    ...(drache.stand && !drache.stand.luft ? [{ id: 'drache-ab', label: 'Vom Drachen absteigen', onSelect: absteigenVomDrachen, attrs: { 'data-option': 'drache-ab' } }] : []),
    ...(golfSpielt || golfRunde.karte.some((n) => n > 0) ? [{ id: 'golfkarte', label: 'Minigolf: Ergebniskarte', onSelect: () => setGolfKarteOffen(true), attrs: { 'data-option': 'golfkarte' } }] : []),
    ...(schlitten.stand.aktiv ? [{ id: 'schlitten-ende', label: 'Schlittenfahrt abbrechen', onSelect: schlitten.ende, attrs: { 'data-option': 'schlitten-ende' } }] : []),
    // Während des Laufs: aufhören, ohne wegzureisen; dann setzt ein Sturz nicht mehr zurück.
    ...(laufStand.lauf.phase === 'running' ? [{ id: 'glockenlauf-ende', label: 'Lauf abbrechen', hint: 'Danach kannst du frei üben', onSelect: () => parcoursApi.current?.abbrechen(), attrs: { 'data-option': 'glockenlauf-ende' } }] : []),
  ];
  // Steht vorn im Menü, nicht unter den Einstellungen: Dort fand es niemand.
  if (graben?.planOpener) graben.planOpener.current = graben.planning ? planung.show : null;
  if (graben?.planning) gerade.unshift({ id: 'gelaende-planen', label: 'Gelände planen', hint: 'Abtragen, aufschütten und Rampen in Auftrag geben', onSelect: planung.show, attrs: { 'data-option': 'gelaende-planen' } });
  const menuSections: WorldMenuSection[] = gerade.length > 0 ? [{ id: 'world', title: 'Gerade', items: gerade }] : [];
  const buecher: WorldMenuItem[] = [
    { id: 'stempelbuch', label: `Stempelbuch (${stempelZahl(gesammelt)} von ${STEMPEL_LAENDER.length})`, hint: 'In jedem Land wartet ein Stempel', onSelect: () => setBuchOffen(true), attrs: { 'data-action': 'stempelbuch' } },
    ...(graben ? [{ id: 'tueftel', label: 'Tüftelrätsel', hint: 'Kaputte Anlagen wieder zum Laufen bringen', onSelect: () => { window.location.hash = '#/tueftel'; }, attrs: { 'data-action': 'tueftel' } }] : []),
    ...(graben ? [{ id: 'sammelbuch', label: `Sammelbuch (${sammeln.zahl} von ${AUFBAUBUCH.length})`, hint: 'Gesteine, Pflanzen, Orte und Versuche', onSelect: () => setSammelOffen(true), attrs: { 'data-action': 'sammelbuch' } }] : []),
  ];
  const raum: WorldMenuItem[] = !you
    ? [
        ...(onCreateRoom ? [{ id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
        ...(onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
      ]
    : [
        ...(onCopyRoom ? [{ id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', onSelect: onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' } }] : []),
        ...(onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeaveRoom, attrs: { 'data-action': 'leave-room' } }] : []),
      ];
  const menuPages: WorldMenuPage[] = [
    orteSeite,
    { id: 'mitmachen', title: 'Mitmachen', hint: 'Spiele, Rennen, Feste', icon: 'zielflagge', tabs: [{ id: 'spiele', title: 'Spiele', items: mitmachen }, ...(auftragsZeilen.length > 0 ? [{ id: 'auftraege', title: 'Geschichten', items: auftragsZeilen }] : [])] },
    ...(reittiere.length > 0 ? [{ id: 'reittiere', title: 'Reittiere', hint: pferd.an ? 'Drache und Pferd rufen' : 'Drache rufen', icon: 'herz' as const, actions: reittiere }] : []),
    { id: 'buecher', title: 'Meine Bücher', hint: graben ? 'Stempel und Sammelbuch' : 'Stempel', icon: 'buch', actions: buecher },
    {
      id: 'zusammen',
      title: 'Zusammen spielen',
      hint: raum.length > 0 ? 'Online-Tisch, Namen, Ruhe, Schutzblase' : 'Namen, Ruhe, Schutzblase',
      sections: [
        { id: 'room', items: raum },
        {
          id: 'leute',
          title: 'Die anderen',
          items: [
            namenItem,
            { id: 'schutzblase', label: 'Schutzblase', hint: 'Fremde in der Nähe werden durchsichtig, ihre Gesten entfallen', checked: blasePref, onToggle: setBubblePref, attrs: { 'data-option': 'schutzblase' } },
            { id: 'ruhe', label: 'Ruhemodus', hint: 'Blendet Sprechblasen und Gesten anderer aus', checked: ruhe, onToggle: setRuhe, attrs: { 'data-option': 'ruhemodus' } },
          ],
        },
      ],
    },
    {
      id: 'einstellungen',
      title: 'Einstellungen',
      hint: 'Bild, Grafik, Steuerung, Musik',
      settings: true,
      sections: [
        {
          id: 'view',
          items: [
            ...immersionMenuItems(vm, 'Blick mit der Maus, Mausrad zoomt, Klick benutzt'),
            ...grafikMenue,
            { id: 'ansicht', label: 'Ansicht wechseln', hint: 'Ich-Ansicht, normal, weit: Mausrad, zwei Finger, Taste C oder Steuerkreuz hoch', onSelect: () => (zoomRef.current = cycleOrbit(zoomRef.current)), stay: true, attrs: { 'data-option': 'ansicht' } },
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
          id: 'world',
          items: [
            ...(menuExtra ?? []),
            ...(graben?.other ? [{ id: 'graben-anderer', ...graben.other }] : []),
            ...(graben?.onReport ? [{ id: 'bau-melden', label: 'Bauwerk hier melden', hint: 'Wenn an dieser Stelle etwas Gemeines gebaut oder gegraben ist', onSelect: () => graben.onReport?.(ownPos.current[0], ownPos.current[2]) }] : []),
            ...(graben?.onRestart ? [{ id: 'graben-neu', label: 'Neu anfangen', hint: 'Stellt Grube, Wald, Beutel und Werkzeug auf Anfang', danger: true, onSelect: graben.onRestart }] : []),
            ...(onEditCity && !neben ? [{ id: 'stadt-bearbeiten', label: 'Stadt bearbeiten', hint: 'Öffnet den Editor dort, wo du stehst (nur auf diesem Gerät sichtbar, solange du nichts veröffentlichst)', onSelect: () => onEditCity(ownPos.current[0], ownPos.current[2]) }] : []),
          ],
        },
      ],
    },
  ];
  const menuFooter: WorldMenuItem[] = [...(menuDoors ?? []), { id: 'hilfe', label: 'Hilfe', hint: 'Anlaufstellen, wenn dich etwas ärgert', onSelect: () => setHilfeOffen(true) }];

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
      const e = kartenInhalt(kartenEintraege(welt), kartenLage).find((x) => x.id === id.slice(5));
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
      const knopf = baut ? undefined : panel?.buttons[Number(id.slice(4))];
      setVrTafel(null);
      if (knopf) (knopf.bleibt ? knopf.run : () => nachVr(knopf.run))();
    }
  };
  const vrHud = (): Omit<XrHudProps, 'onCapture'> => {
    const zeilen: NonNullable<XrHudProps['info']['feed']>[number][] = [];
    if (panel && !baut) {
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
            ? panel && !baut
              ? { model: ortTafel(panel.titel, panel.text, panel.buttons.map((b) => b.label)), onPress: vrWahl }
              : null
            : vrTafel === 'greif'
              ? horst
                ? { model: greifTafel(horst.id, GREIF_STATIONEN.filter((z) => z.id !== horst.id && horste.some((h) => h.id === z.id))), onPress: vrWahl }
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
    <div ref={stageRef} className="mutschelbach-stage" data-world={WELT_ID} data-eigene-wege={werk?.wegKnopf === false ? '' : undefined} style={{ background: '#bfe3f2' }}>
      <WorldVrReturn store={vrStore} blocked={fensterOffen || Boolean(overlayOpen)} onEnter={enterVr} onError={(m) => push(m, 'warning')} />
      {kruemmung && !vrPresenting && <KruemmungTafel probe={kruemmung} />}
      <Canvas camera={{ fov: KAMERA_FOV, near: 0.2, far: 4000 }} dpr={dpr} gl={FARBEN_GL}>
        {kruemmung && <KruemmungSzene probe={kruemmung} aus={vrPresenting} />}
        <GrafikRegler />
        <Matrizen />
        <Leuchten />
        <Szene
          {...(onLadeschritt ? { onLadeschritt: ladeSchritt } : {})}
          gebaut={gebaut}
          werkInhalt={werk?.inhalt}
          werkBlocker={werk?.blocker}
          werkSolids={werk?.solids}
          werkFrei={werk?.frei}
          marke={marke ?? mats.mark}
          onDa={marke ? zielErreicht : KEINE_ANKUNFT}
          fuehrt={fuehrt}
          onMeldung={push}
          welt={welt}
          spec={playerFigure}
          transportRef={transportRef as RefObject<MeshHostTransport<unknown, unknown> | null>}
          remotes={remotes}
          poseRefs={poseRefs}
          rossAussehen={rossAussehen}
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
          graben={graben ? { binding: graben, active: amGraben, paused: fensterOffen || Boolean(overlayOpen) || baut, verb: handgriff, busy: wasAnderes, onNear: setGrabOrt, onDeeds: gegraben, onVerb: setHandgriff, marks: planung.marks, pick: planung.pick } : null}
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
          pferd={pferd}
          folgen={folgen}
          see={{ lageRef: seeLage, aktiv: seeLaeuft, onNah: setSeeNah, onAbbruch: seeAbbruch }}
          greif={{ horste, flugRef, fliegt: flug !== null, onHorst: setHorst, onEnde: flugEnde }}
          feld={{ parzellen, eigene: eigeneParzelle, beete: feld?.beete ?? [], nachbarn, onNah: setFeldAn, onNachbar: setBeiNachbar }}
          muehle={{ bau: muehlenBau, story }}
          markt={{ bau: marktBau, story: marktStory }}
          glocke={{ bau: glockenBau, story: glockeStory }}
          frosch={{ bau: froschBau, story: froschStory }}
          auftraege={auftraege}
          geschichten={{ orte, onStelle: setOrtStelle }}
          mitmachen={{ stocherkahn: kahn.szene, gasthof: gastAus, stellen, gesammelt, runde, faehren: faehrenHier, fahrtRef, faehrt, fest, onStempel: setStempel, onGast: setGast, onAmBoot: setBeimBoot, onFahrtEnde: fahrtEnde }}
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
        spec={hud}
        mode={modus}
        touch={touchShown}
        onPlaced={setPlacement}
        widgets={{
          menuButton: <WorldMenu title={meta.name} subtitle={district} onBack={onBack} sections={menuSections} pages={menuPages} footer={menuFooter} open={menuOffen} onOpenChange={setMenuOffen} eKey={() => baut || golfSpielt || Boolean(panel?.buttons[0])} onTools={werk?.werkzeuge} />,
          people: <PeopleBand {...(people ?? { people: [] })} people={leute} onFollow={folge} actions={[...(people?.actions ?? []), { id: 'sozial', label: 'Sagen und Gesten', hint: 'Schnellsätze, Gesten, Schutz', onSelect: () => setAnsicht('main') }, { id: 'hilfe', label: 'Hilfe', hint: 'Anlaufstellen', onSelect: () => setHilfeOffen(true) }]} />,
          // In der Runde am Turm oder im Stausee steht dort der Stand bzw. der Pegel: Ortsanzeige und Minikarte weichen.
          world: rundeLaeuft ? null : <WorldChip place={flug ? `Flug: ${greifStation(flug.ziel)!.name}` : bootFaehrt ? (ueberfahrt ? 'Auf der Fähre' : 'Auf der Echaz') : kahn.an ? 'Auf dem Neckar' : district} {...(lager.note ? { note: lager.note } : notizOrt ? { note: notizOrt.story.hinweis! } : you ? { note: `Raum mit ${remotes.length + 1} ${remotes.length === 0 ? 'Person' : 'Personen'}` } : {})} />,
          minimap: rundeLaeuft ? null : nebenHier ? (
            <Minimap points={karte} areas={kartenBlatt.gebiete} bounds={kartenBlatt.grenzen} names={KARTE_NAMEN} onExpand={() => setKarteOffen(true)} />
          ) : (
            <LandMinikarte welt={welt} lage={kartenLage} live={standLive} ruht={karteOffen} onOpen={() => setKarteOffen(true)} />
          ),
          feed: <EventFeed lines={feed.lines} />,
          ...(amGraben && graben
            ? {
                status: <StatusBars bars={[bagBar(graben.bag)]} />,
                hotbar: <Hotbar slots={grabenLeiste} selected={slotOf(graben.chosen)} onSelect={graben.onChoose} label={FOREST_HOTBAR.label} items={FOREST_ITEMS} categories={hud.categories} />,
                goal: planung.started && planung.card ? planung.card : mats.line ? <GuideCard line={mats.line} guide={graben.guide} /> : anliegen.nah ? <AnliegenKarte lage={anliegen.nah} work={graben.work} depot={graben.depot} portrait={graben.portrait} onOpen={() => setAnliegenOffen(anliegen.nah!.site.job.id)} /> : tafelNah ? <TueftelKarte tafel={tafelNah} onOpen={() => graben.riddles!.open(tafelNah.id)} /> : grabenZiel && <GoalChip title={grabenZiel.title} lines={grabenZiel.lines} />,
                bagButton: baut ? null : (
                  <div className={mats.workshop ? 'mutschelbach-mats-knopf' : undefined}>
                    <HudActionButton spec={hud} mode={modus} action={hud.actions.find((a) => a.id === 'bag')} pressed={werkstattOffen} onPress={() => setWerkstattOffen(true)} />
                  </div>
                ),
              }
            : {}),
          // Die Tafeln stehen auch dort, wo gerade nicht gegraben wird; beim Graben steht die Karte im Ziel oben.
          ...(!amGraben && tafelNah && graben ? { goal: <TueftelKarte tafel={tafelNah} onOpen={() => graben.riddles!.open(tafelNah.id)} /> } : {}),
          ...(!amGraben && planung.card ? { goal: planung.card } : {}),
          radialButton: <HudActionButton spec={hud} mode={modus} action={MUTSCHEL_HUD.actions.find((a) => a.id === 'radial')} pressed={ansicht !== null} onPress={() => setAnsicht((a) => (a === null ? 'main' : null))} />,
          modeButton: <HudActionButton spec={hud} mode={modus} action={MUTSCHEL_HUD.actions.find((a) => a.id === 'mode')} onPress={() => (zoomRef.current = cycleOrbit(zoomRef.current))} />,
          keyLegend: drache.stand || pferd.stand ? null : <KeyLegend entries={tasten} />,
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
        {werkstattOffen && graben && (
          <BeutelFenster
            werkstattZuerst={mats.workshop || anliegen.nah !== null || graben.work.near('oven', { x: drache.ortRef.current[0], z: drache.ortRef.current[2] }) !== null}
            work={graben.work} bag={graben.bag} gear={graben.gear} feet={{ x: drache.ortRef.current[0], z: drache.ortRef.current[2] }} yaw={drache.ortRef.current[3] + Math.PI}
            onMake={baue} onClose={() => setWerkstattOffen(false)}
            anliegen={anliegen} onAnliegen={(id) => {
              setWerkstattOffen(false);
              setAnliegenOffen(id);
            }}
          />
        )}
        {planung.window}
        {anliegenOffen && graben && (
          <AnliegenFenster depot={graben.depot} voice={graben.voice}
            work={graben.work} id={anliegenOffen} portrait={graben.portrait} hier={anliegen.nah?.site.job.id === anliegenOffen}
            onMake={(make) => baue(make, true)} onClose={() => setAnliegenOffen(null)}
            onWeg={(ziel) => {
              setAnliegenOffen(null);
              zeigeWeg(ziel);
            }}
          />
        )}
        {buchOffen && <CollectionBook book={stempelBuch(gesammelt)} onClose={() => setBuchOffen(false)} />}
        {sammelOffen && <CollectionBook book={sammeln.buch()} onClose={() => setSammelOffen(false)} />}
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
        {lob && <KnsPraise key={lob.id} title={lob.title} text={lob.text} />}
        {auftragsLob && !lob && <KnsPraise key={`a${auftragsLob.id}`} title={auftragsLob.title} text={auftragsLob.text} />}
        {seeRunde !== null && <SeeSpiel key={seeRunde} wahl={seeWahl} onStand={seeStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onNochmal={seeBeginn} onEnde={seeEnde} vr={vrFenster} />}
        {turmRunde !== null && <TurmSpiel key={turmRunde} wahl={turmWahl} onStand={turmStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onNochmal={turmNochmal} onEnde={turmEnde} vr={vrFenster} />}
        {gemeinsam && !gemeinsamSpiel && !seeSpielt && <TurmWarteraum runde={gemeinsam} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {gemeinsam && seeSpielt && <SeeGemeinsamSpiel runde={gemeinsam} onStand={seeStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {gemeinsam && gemeinsamSpiel && <TurmGemeinsamSpiel runde={gemeinsam} onStand={turmStand} onKlang={(name) => onSound?.(name, { volume: 0.5 })} onEnde={() => turmOnline?.verlassen()} vr={vrFenster} />}
        {hilfeOffen && <HilfeFenster onClose={() => setHilfeOffen(false)} />}
        {chatSlot}
      </HudRoot>
      {folgen.wem && !vrPresenting && !overlayOpen && !fensterOffen && (
        <button type="button" className="mutschelbach-drache-ruf mutschelbach-folgen" data-folgen={folgen.wem.id} aria-label={`Du folgst ${folgen.wem.name}. Folgen beenden`} onClick={() => folgen.ende()}>
          <span>Du folgst {folgen.wem.name}</span>
          <small>Beenden</small>
        </button>
      )}
      {drache.stand && <DracheHud stand={drache.stand} geraet={device === 'touch' || touchShown ? 'touch' : device === 'gamepad' ? 'gamepad' : 'tastatur'} onKnopf={drache.druecke} onAbsteigen={absteigenVomDrachen} />}
      {kahn.stand && !vrPresenting && !overlayOpen && !fensterOffen && (
        <StocherHud stand={kahn.stand} geraet={device === 'touch' || touchShown ? 'touch' : device === 'gamepad' ? 'gamepad' : 'tastatur'} onStossen={(an) => (kahn.szene.knopf.current.stossen = an)} onRuder={(r) => (kahn.szene.knopf.current.ruder = r)} />
      )}
      {pferd.stand && <PferdHud stand={pferd.stand} geraet={device === 'touch' || touchShown ? 'touch' : device === 'gamepad' ? 'gamepad' : 'tastatur'} onKnopf={pferd.druecke} onAbsteigen={absteigenVomPferd} />}
      {pferd.an && !pferd.stand && !amGraben && !baut && !gebaut && !tafelNah && !drache.stand && !drache.kommt && !flug && !faehrt && !nebenHier && !rundeLaeuft && !turmLaeuft && !golfSpielt && !schlitten.stand.aktiv && !schlitten.inGondel && !vrPresenting && !overlayOpen && !fensterOffen && (
        <button type="button" className="mutschelbach-drache-ruf mutschelbach-pferd-ruf" data-pferd="rufen" onClick={rufePferd}>
          Pferd rufen{device === 'touch' || device === 'gamepad' ? '' : ' (H)'}
        </button>
      )}
      {!amGraben && !baut && !gebaut && !tafelNah && !drache.stand && !pferd.stand && !drache.kommt && !folgen.wem && !flug && !faehrt && !nebenHier && !rundeLaeuft && !turmLaeuft && !golfSpielt && !schlitten.stand.aktiv && !schlitten.inGondel && !vrPresenting && !overlayOpen && !fensterOffen && (
        <button type="button" className="mutschelbach-drache-ruf" data-drache="rufen" onClick={rufeDrachen}>
          Drache rufen{device === 'touch' || device === 'gamepad' ? '' : ' (V)'}
        </button>
      )}
      {werk?.travel?.[0] && werk.wegKnopf !== false && !baut && !gebaut && !tafelNah && !drache.stand && !pferd.stand && !drache.kommt && !flug && !faehrt && !nebenHier && !rundeLaeuft && !turmLaeuft && !golfSpielt && !schlitten.stand.aktiv && !schlitten.inGondel && !vrPresenting && !overlayOpen && !fensterOffen && (
        <button type="button" className="mutschelbach-drache-ruf mutschelbach-werk-reise" data-werk={werk.travel[0].id} onClick={() => werkReise(werk.travel![0]!)}>
          {werk.travel[0].label}
        </button>
      )}
      {!turmLaeuft && !seeReitet && <WorldTouchControls
        manager={manager}
        showLookStick={false}
        swipeLook
        swipeHold={amGraben && !baut}
        actions={
          drache.stand || pferd.stand || kahn.stand
            ? []
            : [
                { id: 'jump', label: 'Sprung' },
                imWasser ? { id: 'crouch', label: 'Tauchen' } : { id: 'sprint', label: 'Rennen' },
                ...(baut ? [] : [{ id: 'primary' as const, label: golfSpielt ? 'Schlagen' : 'Benutzen' }]),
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
              ...(drache.stand || pferd.stand || kahn.stand ? {} : { cluster: <TouchCluster actions={baut ? thumbs.filter((a) => a.id !== 'benutzen' && a.worldInput !== 'primary') : thumbs} onPress={pressThumb} mirrored={placement.mirrored} factor={placement.factor} /> }),
            }
          : {})}
      />}
      {/* Orts-Panel: z-index 10 liegt über der Wisch-Ebene (7) und dem HUD (8), sonst fängt `w3d-touch-swipe` jeden Tipp auf die Knöpfe ab (Abnahme G, #2161). */}
      {panel && !baut && !drache.stand && !pferd.stand && !golfKarteOffen && !turmLaeuft && !seeReitet && (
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
