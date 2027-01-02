import type { WorldMenuItem } from '@brett-und-blatt/hud';
import { ladeEinladung } from '../../lib/baustelle';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { learnItemsOf, type LearnItem } from '@brett-und-blatt/engine';
import { AVATARS, DORF_CAPACITY, parseRoomCode } from '@brett-und-blatt/online';
import { KnsButton, KnsEmpty, KnsPage, askAlert, askConfirm, askText, loadLearnMappings } from '@brett-und-blatt/ui';
import { BUILDINGS, owned, stageNow } from '@brett-und-blatt/brezelbach';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFeature } from '../../lib/features';
import { useFigure } from '../../lib/figureStore';
import { loadBrezelbach } from '../../lib/brezelbachStore';
import { classVillageTotals } from '../../lib/classVillage';
import { classAct } from '../../lib/classes';
import { useWorldPlayCredit } from '../../lib/worldPlayCredit';
import { useWeltOrte } from './useWeltOrte';
import GeschichteFenster from './GeschichteFenster';
import { usePferdSpeicher } from '../../lib/pferdStore';
import { useGeschichten } from './useGeschichten';
import { useWorldAmbience } from '../../lib/worldAmbience';
import { useWorldMusic } from '../../lib/worldMusic';
import { setMusicPrefs, useMusicPrefs } from '../../lib/music';
import { useFeldflur } from './useFeldflur';
import { useCityView } from '../stadtwelt/useCityView';
import { useStadtTische } from '../stadt/useStadtTische';
import { useTurmRunde } from './useTurmRunde';
import { StadtChat } from './StadtChat';
import { loadLocalSources } from '../../lib/learnSources';
import { loadCollection } from '../../lib/library';
import { GAME_SERVER, KLASSENDORF_WEG, KLASSENSTADT_FREMD, createRoom, onlineErrorKey, roomExists, useRoomConnection, watchOpenRooms, type OpenRoomListing } from '../../lib/online';
import { readHiddenPeers, writeHiddenPeers } from '../../lib/hiddenPeers';
// Reine Datei ohne Abhängigkeiten (wie `schutzblase`): die Web-App führt die Welten nicht als Paket.
import { TISCH_SPIELE, dorfTische } from '../../../../../packages/worlds/dorf/src/tische';
import { boardEntries, pickOpenRoom, pickRunningRoom, tableStatus } from '../../lib/dorfTische';
import { askRoomPublic, threeDGames } from '../../lib/dreiD';
import { heuteZeilen, neuesteSpiele, ortAuskunft } from '../../lib/dorfMarkt';
import { heraldToday } from '../../lib/heraldToday';
import { spielabendAt, spielabendDateText } from '../../lib/spielabend';
import { currentSeasonEvent } from '../../lib/seasonEvent';
import releaseDates from '../../lib/releaseDates.json';
import { gameInfos } from '../../lib/modules';
import { stadtFensterFuer, stadtOrtAuskunft } from '../../lib/stadtOrte';
import { tischOrtVonSpiel, tischZaehlWelten } from '../../lib/stadtTische';
import { vomGraben, weltAdresse, zumGraben } from '../../lib/grabenWeg';
import { standortVergessen } from '@brett-und-blatt/world-mutschelbach/standort';
import { stadtRueckwegMerken } from '../../lib/stadtRueckweg';
import { StadtFenster, useStadtFenster } from '../stadt/StadtFenster';
import { KlassenstadtKnoepfe } from '../stadt/StadtEinstieg';
import { TurnierBand } from '../stadt/TurnierBand';
import { portalSlot, portalText, portalZiele, portalZuordnung } from '../../lib/dorfPortale';
import { openPartyDialog } from '../PartyBar';
import { useRoomVoice } from '../../components/RoomVoice';
import { useWorldPeople } from './worldPeople';
import { useFigureInvite } from './FigureInvite';
import { useWorldVoice } from '../../lib/worldVoice';
import { setPendingRoomGame } from '../../lib/pendingRoomGame';
import { t } from '../../i18n';
import { pageAddress, navigate, paths } from '../../lib/router';
import { countWorldEvent } from '../../lib/questStore';
import { useWorldQuestChip } from '../../lib/questChip';
import { useQuestVoice, type VoiceItem } from '../../lib/questVoice';
import { useHudSounds } from '../../lib/hudSound';
import { sound } from '../../lib/sound';
import { storage, type Profile } from '../../lib/storage';
import { StadtLadebild } from './StadtLadebild';
import { LOBBY_WORLD_ID, isLobbyWorld, loadWorldUi, worldInfoById, type WorldUiComponent, type WorldUiComponentProps } from '../../lib/worlds';
import { useShotImages } from '../../lib/gameShots';
import { chooseStausee, STAUSEE_GAME } from '../../lib/stauseeStart';
import { STADT_PORTALE, ankunftMerken, ankunftNehmen, nebenSpiel, stadtPortal, stadtPortale } from '../../lib/mutschelbachPortale';
import { ConsoleFrame, WORLD_RETURN_KEY, worldReturnOr } from '../ConsoleFrame';
import { DorfFenster, dorfFuellstand, useDorfFenster, useDorfMenu, withHiddenMembers } from '../dorf/DorfFenster';
import { WorldReactions, useReactionChoices } from './WorldReactions';
import { useWeltPlaetze } from './WeltPlaetze';
import { useWorldSync } from './useWorldSync';
import { party } from '../../lib/party';
import { inviteFor, rememberInvite, rememberInviteFromText, withInvite } from '../../lib/roomInvite';
import { QUIET_TEXT, klasseDerStadt, klassenFuerStadt } from '../../lib/klassenstadt';
import { KnockPage, KnockRequests, knockText } from '../../components/KnockParts';
import { hasOwnRoute, partyHref } from '../../lib/partyFollow';
import { einstiegAusLink, istEigeneAdresse, parseWorldRoomInput, weltRaumAdresse, type WeltEinstieg } from '../../lib/weltEinstieg';
import { useBringParty, wantBringParty } from '../../lib/partyBring';
import type { WorldReaction } from '@brett-und-blatt/welt3d/light';

const WeltOrtFenster = lazy(() => import('./WeltOrtFenster').then((m) => ({ default: m.WeltOrtFenster })));
const ConsoleFigure = lazy(() => import('../pass/ConsoleFigure').then((m) => ({ default: m.ConsoleFigure })));

/*
 * Generischer Lazy-Container für Echtzeit-Welten unter `#/welt/<worldId>[/<code>]` (#1611, W6 #1618).
 * Lädt die jeweilige 3D-Bühne (`WorldUiComponent`) erst bei Bedarf, damit `three` und `rapier`
 * außerhalb des Hauptbundles bleiben.
 */

const KEINE_ZEILEN: readonly VoiceItem[] = [];

export interface ConsoleWorldProps {
  /** Ankunftsort in der Stadt aus dem Link (`?ziel=…`). */
  ziel?: string;
  worldId: string;
  code?: string;
  forceFallback?: boolean;
  /** Vorgewählte Spielart der Welt aus dem Link (`?spielart=…`). */
  mode?: string | undefined;
  /** Vorgewählte Karte der Welt aus dem Link (`?karte=…`). */
  karte?: string | undefined;
  /** Ziel in dieser Welt mit eigener Adresse (Minigolf-Park): Räume und Links bleiben unter ihr. */
  einstieg?: WeltEinstieg;
  /** Zutat für die Bühne der Stadt samt Startpunkt (Echazwerk, #2577). */
  werk?: NonNullable<WorldUiComponentProps['werk']> | undefined;
  /** Graben am Probegebiet der Stadt (#2577, D1). */
  graben?: WorldUiComponentProps['graben'];
  /** Wer am eigenen Platz nur gräbt, kommt über das Weltmenü zur eigenen Fabrik. */
  toFactory?: boolean;
  /** Über der Stadt liegt eine eigene Fläche der Web-App (Baumodus der Fabrik): Figur und HUD ruhen. */
  covered?: boolean | undefined;
}

/** Nur eigener Lernstoff (Sammlung, importierte Pakete); ohne ihn fragen die Welten nach der Klassenstufe. */
async function fetchWorldLearnItems(): Promise<LearnItem[]> {
  const mappings = loadLearnMappings();
  const collected: LearnItem[] = [];
  try {
    collected.push(...learnItemsOf(loadCollection(), undefined, mappings));
  } catch {
    // eigene Sammlung optional
  }
  try {
    const sources = await loadLocalSources();
    for (const s of sources.slice(0, 8)) {
      collected.push(...learnItemsOf(s.col, undefined, mappings));
      if (collected.length >= 60) break;
    }
  } catch {
    // importierte Pakete optional
  }
  return collected;
}

export function ConsoleWorld({ worldId, code, forceFallback = false, mode, karte, ziel, einstieg, werk, graben, covered = false, toFactory = false }: ConsoleWorldProps) {
  const info = worldInfoById(worldId);
  const roomOptions = useMemo(() => ({ ...(forceFallback ? { fallback: true } : {}), ...(mode ? { mode } : {}), ...(karte ? { karte } : {}) }), [forceFallback, mode, karte]);
  useHudSounds();
  const canSaveToServer = useFeature('welten-speichern');
  const tradeOn = useFeature('welten-tausch');
  const playerFigure = useFigure();
  const questChip = useWorldQuestChip(worldId);
  // „Drei Ansichten“: Der Biber spricht mit seiner Stimme; fehlt die Aufnahme, liest der Vorleser.
  const stimme = useQuestVoice(KEINE_ZEILEN);
  // Geschichten (#2452): die Mühle an der Echaz und der Markttag in der Stadt.
  const pferde = useMemo(() => !/[?&]pferd=0(&|$)/.test(window.location.hash), []);
  const geschichten = useGeschichten(worldId === LOBBY_WORLD_ID, pferde);
  const pferdSpeicher = usePferdSpeicher();
  const [musicPlace, setMusicPlace] = useState<string | null>(null);
  const worldMusicOn = useMusicPrefs().world;
  const brezelbachBuildings = useMemo(() => {
    try {
      const state = loadBrezelbach();
      const counts: Record<string, number> = {};
      for (const b of BUILDINGS) counts[b.id] = owned(state, b.id);
      return counts;
    } catch {
      return {};
    }
  }, []);
  const brezelbachStage = useMemo(() => {
    try {
      return stageNow(loadBrezelbach());
    } catch {
      return 0;
    }
  }, []);
  const [classTotals, setClassScore] = useState<{ stamps: number; residents: number } | undefined>(undefined);
  useEffect(() => {
    if (!code) return;
    let alive = true;
    void classVillageTotals(code).then((t) => {
      if (alive && t) setClassScore(t);
    });
    return () => {
      alive = false;
    };
  }, [code]);
  const [webgl] = useState(() => canUseWebGL());
  useWorldPlayCredit(webgl && !!info);
  // Spiegel und Marktstände (D4 #1905): lokale Garderobe bzw. Auslage des Figuren-Ladens, nichts davon geht an andere.
  const [figureDialog, setFigureDialog] = useState<{ start: string; shop: boolean } | null>(null);
  // Fenster auf Abruf im Dorf (G2 #1967): Schwarzes Brett und „Heute im Dorf“.
  const dorfFenster = useDorfFenster();
  const openDorfFenster = dorfFenster.open;
  // Fenster über der Stadt (Paket D1, #2161): Rathaus und Turniertafel.
  const stadtFenster = useStadtFenster();
  // Ankunft in der Stadt (Refs #2161): kommt man von einem Portal zurück, erscheint die Figur dort; der Zettel wird gelesen und gelöscht.
  const [arrival, setArrival] = useState<string | null>(null);
  useEffect(() => {
    if (worldId !== LOBBY_WORLD_ID) return;
    const gemerkt = ankunftNehmen();
    // Ein Ziel aus einem Link geht dem gemerkten Standort vor.
    if (!gemerkt && ziel) standortVergessen();
    const ort = gemerkt ?? ziel;
    if (ort) setArrival(ort);
  }, [worldId, ziel]);
  const [WorldUi, setWorldUi] = useState<WorldUiComponent | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Ladebildschirm von Mutschelbach: Er bleibt, bis die Bühne die fertig gezeichnete Stadt meldet.
  const [ladeschritt, setLadeschritt] = useState<'bauen' | 'fertig' | null>(null);
  const [imMinispiel, setImMinispiel] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState<WorldReaction | null>(null);
  // Welten mit HUD zeigen die Reaktionen in ihrem Radialmenü (H2 #1805), die übrigen bekommen den Knopf unten links.
  const reactions = useReactionChoices(setReaction);
  // Welt-Plätze auf dem Server (#1850, Schalter `welten-speichern`): nach dem Laden die Welt neu aufbauen.
  const [worldGeneration, setWorldGeneration] = useState(0);
  const weltPlaetze = useWeltPlaetze(worldId, code, () => setWorldGeneration((n) => n + 1));
  // Automatischer Abgleich mit den zehn Welt-Plätzen (#1850): vor dem Aufbau der Bühne und danach beim Spielen.
  const worldSync = useWorldSync(worldId, code, () => setWorldGeneration((n) => n + 1));

  const profile = useMemo<Profile | null>(() => {
    if (!code) return null;
    const saved = storage.loadProfile();
    if (saved && saved.name.trim()) return saved;
    return { name: 'Gast', avatar: AVATARS[0]! };
  }, [code]);

  const [rawRoomState, connection] = useRoomConnection(code ?? '', profile);
  useBringParty(code, rawRoomState, einstieg?.id ?? worldId);
  // Öffentliches Dorf (#1837): lokal ausgeblendete Leute zählen für die Bühne als ausgeblendet.
  const [hiddenPeers, setHiddenPeers] = useState<ReadonlySet<string>>(() => readHiddenPeers(code));
  useEffect(() => setHiddenPeers(readHiddenPeers(code)), [code]);
  const publicDorf = rawRoomState?.room?.dorf === true;
  const dorfWeg =
    worldId === 'dorf' &&
    (rawRoomState?.error === KLASSENDORF_WEG || (rawRoomState?.status === 'gone' && klassenFuerStadt().length > 0));
  // Gewöhnlicher Besuch der öffentlichen Stadt oder der Klassenstadt: Was dort gemeinsam gebaut ist, steht auch hier.
  const klassenstadt = worldId === LOBBY_WORLD_ID && !werk && !graben && rawRoomState?.room?.klassenstadt !== undefined;
  const [stadtKlasse, setStadtKlasse] = useState<string | null>(null);
  useEffect(() => {
    setStadtKlasse(null);
    if (!klassenstadt || !code) return undefined;
    let gone = false;
    void klasseDerStadt(code).then((klasse) => !gone && setStadtKlasse(klasse), () => undefined);
    return () => {
      gone = true;
    };
  }, [klassenstadt, code]);
  const gemeinsameStadt = klassenstadt ? stadtKlasse : worldId === LOBBY_WORLD_ID && !werk && !graben && publicDorf ? 'offen' : null;
  const zuSehen = useCityView(gemeinsameStadt);
  const roomState = useMemo(
    () => (rawRoomState?.room && hiddenPeers.size > 0 ? { ...rawRoomState, room: withHiddenMembers(rawRoomState.room, hiddenPeers) } : rawRoomState),
    [rawRoomState, hiddenPeers],
  );
  // Sprache in privaten Welt-Räumen (#1873): nur mit Schalter `weltsprache` und Elternschalter dieses Geräts.
  const voiceControl = useWorldVoice(connection, roomState);
  // Sprachknopf und Leute stehen im Leuteband oben rechts (G1 #1966), nicht mehr als eigener Knopf über der Bühne.
  const roomVoiceNode = useRoomVoice(code && GAME_SERVER ? connection : null, roomState, voiceControl);
  // Still beim Sprechen und bei den Aufgaben der Mühle.
  useWorldMusic(musicPlace, voiceControl.voiceState.joined || geschichten.fenster !== null);
  useWorldAmbience(musicPlace, voiceControl.voiceState.joined);
  const toggleHidden = useCallback(
    (id: string) =>
      setHiddenPeers((prev) => {
        const next = prev.has(id) ? new Set([...prev].filter((x) => x !== id)) : new Set([...prev, id]);
        writeHiddenPeers(code, next);
        return next;
      }),
    [code],
  );

  // Dorf, Tische als Räume (D2 #1896): im öffentlichen Dorf und im Rundgang allein (mit Server) sind die Tische öffentliche Spielräume.
  const lobby = isLobbyWorld(worldId);
  const tableRooms = lobby && Boolean(GAME_SERVER) && (publicDorf || !code);
  const [openRooms, setOpenRooms] = useState<readonly OpenRoomListing[] | null>(null);
  useEffect(() => {
    if (!tableRooms) return;
    return watchOpenRooms(setOpenRooms);
  }, [tableRooms]);

  useEffect(() => {
    if (!info || !webgl) return;
    let cancelled = false;
    setWorldUi(null);
    setLoadError(null);
    setLadeschritt(null);
    void loadWorldUi(worldId)
      .then((cmp) => {
        if (!cancelled) setWorldUi(() => cmp);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Welt konnte nicht geladen werden.');
      });
    return () => {
      cancelled = true;
    };
  }, [info, webgl, worldId]);

  /** „Zurück“: dorthin, von wo man durch ein Portal kam (Stadt, Dorf), sonst ins Menü – wie in den übrigen 3D-Seiten. */
  const handleBack = useCallback(() => {
    connection?.leave();
    const stadtMitMats = vomGraben(window.location.hash);
    if (stadtMitMats) return navigate(stadtMitMats);
    // Nie auf die eigene Welt zurück (liegt der Zettel noch von einem Ausflug aus dieser Welt, ginge „Zurück“ sonst im Kreis).
    const ziel = worldReturnOr(paths.menu);
    navigate(istEigeneAdresse(ziel, worldId, einstieg) ? paths.menu : ziel);
  }, [connection, worldId, einstieg]);

  const leaveFor = useCallback(
    (target: string) => {
      connection?.leave();
      navigate(target);
    },
    [connection],
  );

  /** Treffpunkt-Tafel (L5 #1872): nur die festen Ziele; der Rückweg in die Welt bleibt gemerkt, der Raum wird verlassen. */
  const handleOpenPortal = useCallback(
    (portal: 'rumpelpfad' | 'bibliothek') => {
      if (portal === 'rumpelpfad') {
        try {
          sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
        } catch {
          /* ohne Speicher kein Rückweg */
        }
      }
      connection?.leave();
      navigate(portal === 'rumpelpfad' ? paths.obstacleRace : paths.library);
    },
    [connection],
  );

  /** Dorf-Tisch (#1640): Spiel an diesem Gerät oder als Online-Partie in einem neuen privaten Raum; der Rückweg ins Dorf bleibt gemerkt. */
  const handleOpenGame = useCallback(
    async (gameId: string, mode: 'local' | 'online' = 'local', params?: Readonly<Record<string, string>>, zurueckAn?: string) => {
      let target: string = paths.setup(gameId) + (params ? `?${new URLSearchParams(params)}` : '');
      if (lobby) for (const w of tischZaehlWelten(worldId)) countWorldEvent(w, 'tisch');
      if (mode === 'online') {
        if (!GAME_SERVER) return;
        try {
          const room = await createRoom({ isPublic: false });
          setPendingRoomGame(room, gameId);
          target = paths.room(room);
        } catch (e) {
          await askAlert({ title: 'Online-Tisch nicht erreichbar', text: t(onlineErrorKey(e)) });
          return;
        }
      }
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      // Stadt: nach der Partie wieder am selben Tisch stehen (Paket D1, #2161).
      if (worldId === LOBBY_WORLD_ID) {
        // Von einem Spieltisch der neuen Stadt zurück an genau diesen.
        const ort = zurueckAn ?? tischOrtVonSpiel(gameId);
        if (ort) ankunftMerken(ort);
      }
      connection?.leave();
      navigate(target);
    },
    [connection, worldId, lobby],
  );

  const stadtTische = useRef(null as unknown as ReturnType<typeof useStadtTische>);
  /** Am Tisch Platz nehmen (D2 #1896): offene Runde dieses Spiels betreten, laufende nur zuschauen, sonst einen neuen öffentlichen Raum anlegen. */
  const handleSitAtTable = useCallback(
    async (gameId: string, ortId?: string) => {
      if (!GAME_SERVER) return;
      if (lobby) for (const w of tischZaehlWelten(worldId)) countWorldEvent(w, 'tisch');
      const inStadt = worldId === LOBBY_WORLD_ID;
      const tischOrt = inStadt ? (ortId ?? tischOrtVonSpiel(gameId)) : null;
      // Party (Paket D1, #2161): Leitet man eine Party, wird der Tisch ein privater Raum, und die anderen bekommen das Angebot „Mitkommen“.
      if (inStadt && party.leads()) {
        stadtRueckwegMerken(tischOrt);
        connection?.leave();
        try {
          await party.go(gameId);
          return;
        } catch (e) {
          await askAlert({ title: 'Tisch nicht erreichbar', text: t(onlineErrorKey(e)) });
          return;
        }
      }
      const amTisch = inStadt && ortId ? ortId : null;
      // In der Stadt gehört die Runde zum Tisch; im Dorf genügt das Spiel.
      let target = amTisch
        ? (stadtTische.current.roundFor(amTisch)?.code ?? null)
        : (openRooms && (pickOpenRoom(openRooms, gameId) ?? pickRunningRoom(openRooms, gameId))?.code) || null;
      // Die Klassenstadt merkt sich ihre Runden selbst: eine, die es nicht mehr gibt, wird ersetzt.
      if (target && amTisch && stadtTische.current.isClass && !(await roomExists(target).catch(() => true))) target = null;
      if (!target) {
        try {
          const at = amTisch ? stadtTische.current.seatOf(amTisch) : null;
          if (amTisch && stadtTische.current.isClass) {
            const classCode = code ? await klasseDerStadt(code).catch(() => null) : null;
            target = await createRoom({ isPublic: false, classTable: true, ...(classCode ? { classCode } : {}) });
            await stadtTische.current.announce(amTisch, target, gameId);
          } else {
            target = await createRoom({ isPublic: true, table: true, ...(at ? { tableAt: at } : {}) });
          }
          setPendingRoomGame(target, gameId);
        } catch (e) {
          await askAlert({ title: 'Tisch nicht erreichbar', text: t(onlineErrorKey(e)) });
          return;
        }
      }
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      if (tischOrt) ankunftMerken(tischOrt);
      connection?.leave();
      navigate(paths.room(target));
    },
    [connection, openRooms, lobby, worldId, code],
  );
  const tableStatusFor = useCallback(
    (gameId: string, ortId?: string) => {
      if (ortId && worldId === LOBBY_WORLD_ID && GAME_SERVER) return stadtTische.current.status(gameId, ortId);
      if (!tableRooms) return null;
      // Platzzahl des Spiels mitgeben: sonst stünde an jedem leeren Tisch „Frei, 2 Plätze“ (Skat, Vierer-Schach, Mäxle …).
      const spiel = TISCH_SPIELE.find((s) => s.id === gameId);
      const { text, action } = tableStatus(openRooms, gameId, spiel?.min, spiel?.max);
      return { text, action };
    },
    [openRooms, tableRooms, worldId],
  );
  /** Einer offenen Runde anderswo beitreten, mit Rückweg an diesen Tisch. */
  const joinElsewhere = useCallback(
    (ortId: string, target: string) => {
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      ankunftMerken(ortId);
      connection?.leave();
      navigate(paths.room(target));
    },
    [connection],
  );
  const stadtTischeJetzt = useStadtTische({ enabled: worldId === LOBBY_WORLD_ID && Boolean(GAME_SERVER), code, room: rawRoomState?.room ?? null, openRooms, connection, onJoin: joinElsewhere });
  stadtTische.current = stadtTischeJetzt;
  // Turmbau zu mehreren am Turmplatz (nur in der Stadt); geht auch ohne Stadt-Raum, deshalb ein eigenes Profil.
  const turmProfil = useMemo<Profile>(() => profile ?? storage.loadProfile() ?? { name: 'Gast', avatar: AVATARS[0]! }, [profile]);
  const turmOnline = useTurmRunde({ aktiv: worldId === LOBBY_WORLD_ID, profile: turmProfil.name.trim() ? turmProfil : null, stadtRoom: rawRoomState?.room ?? null, lehrkraft: rawRoomState?.classLead === true, stadt: connection });
  const sitAtTable = useCallback((gameId: string, ortId?: string) => void handleSitAtTable(gameId, ortId), [handleSitAtTable]);

  /** Portale im Dorf (D3 #1897): Ziele wechseln täglich; der Rückweg ins Dorf bleibt gemerkt (`WORLD_RETURN_KEY`). */
  const portalGames = useMemo(() => (worldId === 'dorf' ? portalZuordnung(portalZiele(threeDGames()), portalSlot(Date.now())) : []), [worldId]);
  const stadt = worldId === LOBBY_WORLD_ID;
  const portalImages = useShotImages(useMemo(() => (stadt ? STADT_PORTALE.map((p) => p.id) : portalGames.map((g) => g.id)), [stadt, portalGames]));
  const portals = useMemo(
    () =>
      stadt
        ? stadtPortale(openRooms, portalImages)
        : portalGames.map((g) => ({ id: g.id, name: g.name, symbol: g.symbol, text: portalText(g, openRooms), ...(portalImages[g.id] ? { image: portalImages[g.id] } : {}) })),
    [stadt, portalGames, openRooms, portalImages],
  );
  /** Portale der Stadt (Refs #2161): Rückweg und Ankunft merken, Raum verlassen und zum Ziel; die VR-App erst nach Rückfrage in neuem Tab. */
  const useStadtPortal = useCallback(
    async (portalId: string) => {
      const drinnen = nebenSpiel(portalId);
      if (drinnen) {
        try {
          sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
        } catch {
          /* ohne Speicher kein Rückweg */
        }
        ankunftMerken(drinnen.ankunft);
        connection?.leave();
        navigate(drinnen.href);
        return;
      }
      const ziel = stadtPortal(portalId);
      if (!ziel) return;
      if (ziel.extern) {
        const ok = await askConfirm({
          title: 'Du verlässt Brett & Blatt',
          text: 'Die VR-App ist eine eigene Seite und öffnet in einem neuen Tab. Du brauchst eine VR-Brille. Du bleibst hier in der Stadt.',
          action: 'VR-App öffnen',
          cancel: 'Bleiben',
        });
        if (ok) window.open(ziel.href, '_blank', 'noopener,noreferrer');
        return;
      }
      // Party (Paket D1, #2161): Leitet man eine Party und führt das Portal in eine Welt oder ein 3D-Spiel mit Raum, geht ein privater Raum
      // voran; die anderen folgen bzw. bekommen das Angebot „Mitkommen“ (`party.announce`, `lib/partyFollow.ts`). Ohne Raum
      // (Spielwiese, Labor) geht nur man selbst.
      const ownRoute = hasOwnRoute(ziel.id);
      if (GAME_SERVER && party.leads() && (ownRoute || (ziel.hub && ziel.href.startsWith('#/welt/')))) {
        try {
          // Minigolf wie in `ConsoleGolf` ohne Hub und ohne Sprache; das Dorf bleibt ein schlichter Welt-Raum.
          const plain = ziel.id === 'dorf' || ziel.id === 'minigolf';
          const nextCode = await createRoom({ isPublic: false, world: true, ...(plain ? {} : { hub: ziel.hub!, voice: true }), ...party.roomOption() });
          party.announce(nextCode, ziel.id);
          stadtRueckwegMerken(`portal-${ziel.id}`);
          connection?.leave();
          navigate(partyHref(ziel.id, nextCode));
          return;
        } catch {
          /* der Raum ließ sich nicht anlegen: ohne Party weiter wie sonst */
        }
      }
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      ankunftMerken(`portal-${ziel.id}`);
      connection?.leave();
      navigate(ziel.href);
    },
    [connection],
  );
  const usePortal = useCallback(
    (portalId: string) => {
      if (stadt) {
        void useStadtPortal(portalId);
        return;
      }
      const target = portalGames.find((g) => g.id === portalId);
      if (!target) return;
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      connection?.leave();
      navigate(target.href);
    },
    [connection, portalGames, stadt, useStadtPortal],
  );
  /** Marktrufer „Heute“ (D4 #1905): Tagesauftrag, jüngste Spiele, Tische und Portale; nur lesend, einmal beim Betreten berechnet. */
  const spielabend = worldId === LOBBY_WORLD_ID ? spielabendDateText(spielabendAt(Date.now())) : undefined;
  const heute = useMemo(
    () =>
      lobby
        ? heuteZeilen({
            spielabend,
            herald: heraldToday(loadBrezelbach(), Date.now(), currentSeasonEvent()),
            neu: neuesteSpiele(gameInfos, releaseDates),
            tische: dorfTische().map((tisch) => `${tisch.name}${tisch.rubrik ? ` (${tisch.rubrik})` : ''}`),
            portale: worldId === LOBBY_WORLD_ID ? STADT_PORTALE.filter((p) => p.gruppe === 'abenteuer').map((p) => p.name) : portalGames.map((g) => g.name),
          })
        : [],
    [lobby, worldId, portalGames, spielabend],
  );
  const weltOrte = useWeltOrte(worldId === 'kloetzchenland');
  const placeInfo = useCallback((placeId: string) => ortAuskunft(placeId, heute), [heute]);
  const placeAction = useCallback(
    (placeId: string, actionId: string) => {
      const remember = () => {
        try {
          sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
        } catch {
          /* ohne Speicher kein Rückweg */
        }
      };
      if (actionId === 'spiegel') setFigureDialog({ start: 'haare', shop: false });
      else if (actionId.startsWith('laden:')) setFigureDialog({ start: actionId.slice('laden:'.length), shop: true });
      else if (actionId === 'heute') openDorfFenster('heute');
      else if (actionId === 'questbuch' && placeId === 'rathaus') {
        remember();
        connection?.leave();
        navigate(paths.quests);
      }
    },
    [connection, openDorfFenster],
  );
  /** Orte der Stadt (Refs #2161, Grundstufe): Rathaus, Turniertafel, Schwarzes Brett, Spiegel, Laden. Später öffnen Fenster statt Seitenwechsel. */
  const graebt = Boolean(graben);
  const stadtOrtInfo = useCallback((placeId: string, vr?: boolean) => stadtOrtAuskunft(placeId, heute, { vr, graebt }), [heute, graebt]);
  const stadtOrtAktion = useCallback(
    (placeId: string, actionId: string) => {
      const gehe = (ziel: string) => {
        try {
          sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
        } catch {
          /* ohne Speicher kein Rückweg */
        }
        connection?.leave();
        navigate(ziel);
      };
      const fenster = stadtFensterFuer(placeId, actionId);
      if (fenster) stadtFenster.open(fenster);
      else if (actionId === 'party') openPartyDialog();
      else if (actionId === 'graben') {
        const ziel = zumGraben(publicDorf ? undefined : code, window.location.hash);
        connection?.leave();
        navigate(ziel);
      } else if (actionId === 'questbuch') gehe(paths.quests);
      else if (actionId === 'turniere') gehe(paths.tournaments);
      else if (actionId === 'runden') gehe(paths.online);
      else if (actionId === 'spiegel') setFigureDialog({ start: 'haare', shop: false });
      else if (actionId.startsWith('laden:')) setFigureDialog({ start: actionId.slice('laden:'.length), shop: true });
      else if (actionId === 'gesuche' && placeId === 'brett') {
        stadtRueckwegMerken('ort-brett');
        connection?.leave();
        navigate(paths.board);
      } else if (actionId === 'heute' && placeId === 'brett') openDorfFenster('heute');
    },
    [connection, openDorfFenster, stadtFenster.open, publicDorf, code],
  );
  /** Feldflur: vom Schild zur Hof-Seite; der Rückweg bleibt gemerkt, die Figur steht danach wieder am Südtor. */
  const hofOeffnen = useCallback(() => {
    try {
      sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
    } catch {
      /* ohne Speicher kein Rückweg */
    }
    ankunftMerken('feldflur');
    connection?.leave();
    navigate(paths.hof);
  }, [connection]);
  const feld = useFeldflur(stadt, hofOeffnen);
  const board = useMemo(() => (tableRooms && openRooms ? boardEntries(openRooms) : []), [openRooms, tableRooms]);
  const boardTables = useMemo(
    () => (tableRooms ? dorfTische().map((tisch) => ({ game: tisch.game, name: tisch.name, rubrik: tisch.rubrik ?? '', text: tableStatus(openRooms, tisch.game, tisch.min, tisch.max).text })) : []),
    [openRooms, tableRooms],
  );

  // Dorf auf Abruf (G2 #1967): Brett, Heute, Schutzblase als Weltmenü-Einträge, Leuteband-Aktion und Fenster.
  const joinBoard = useCallback(
    (roomCode: string) => {
      try {
        sessionStorage.setItem(WORLD_RETURN_KEY, weltAdresse(window.location.hash));
      } catch {
        /* ohne Speicher kein Rückweg */
      }
      connection?.leave();
      navigate(paths.room(roomCode));
    },
    [connection],
  );
  const dorfDaten = useMemo(
    () => ({ room: publicDorf ? (rawRoomState?.room ?? null) : null, capacity: DORF_CAPACITY, board, tables: boardTables, heute, onJoinBoard: joinBoard, onSit: sitAtTable }),
    [publicDorf, rawRoomState?.room, board, boardTables, heute, joinBoard, sitAtTable],
  );
  const dorfMenu = useDorfMenu(dorfDaten, openDorfFenster);
  const dorfMenuItems = worldId === 'dorf' ? [...dorfMenu.items] : [];
  // Klassenstadt: „Ruhe bitte“ für alle sichtbar, der Knopf nur für die Klassenleitung (der Server prüft das bei der Klasse).
  const klassenstadtQuiet = stadt && rawRoomState?.room?.klassenstadt?.quiet === true;
  const klassenstadtItems: WorldMenuItem[] =
    stadt && rawRoomState?.room?.klassenstadt
      ? [
          ...(klassenstadtQuiet ? [{ id: 'klassenstadt-ruhe', label: 'Ruhe bitte', hint: QUIET_TEXT, value: 'an', attrs: { 'data-testid': 'klassenstadt-ruhe' } }] : []),
          ...(rawRoomState.classLead === true
            ? [{ id: 'klassenstadt-ruhe-knopf', label: 'Ruhe bitte', hint: 'Schnellsätze, Emotes, Gesten und Chat der anderen sind aus', checked: klassenstadtQuiet, onToggle: (on: boolean) => connection?.send({ type: 'setQuiet', on }), attrs: { 'data-testid': 'klassenstadt-ruhe-knopf' } }]
            : []),
        ]
      : [];
  const mitbauen = useFeature('stadtwelt', stadtKlasse) && gemeinsameStadt;
  const zumMitbauen = mitbauen
    ? () => {
        connection?.leave();
        navigate(paths.cityWorld(mitbauen));
      }
    : undefined;
  const dorfNote = rawRoomState?.room?.klassenstadt ? `Klassenstadt${klassenstadtQuiet ? ' · Ruhe bitte' : ''}` : dorfFuellstand(dorfDaten.room, DORF_CAPACITY);
  // Die eigene Fabrik (#2577): der Weg dorthin, auf der Hauptseite des Weltmenüs.
  const fabrikTuer: WorldMenuItem[] = stadt && ((!werk && !graben) || toFactory)
    ? [{ id: 'meine-fabrik', label: 'Meine Fabrik', hint: 'Du baust allein, gespeichert auf diesem Gerät', onSelect: () => leaveFor(paths.factory), attrs: { 'data-option': 'meine-fabrik' } }]
    : [];
  // Party über die Figur einladen: nur in privaten Räumen der Stadt, sonst bleibt `invite` leer (Regel auch am Server).
  const figureInvite = useFigureInvite(rawRoomState, connection, hiddenPeers);
  const people = useWorldPeople({
    roomState: rawRoomState,
    connection,
    voiceControl,
    hidden: hiddenPeers,
    onToggleHidden: code ? toggleHidden : undefined,
    onInvite: figureInvite.invite,
    tools: roomVoiceNode,
    actions: worldId === 'dorf' ? dorfMenu.actions : [],
  });

  const handleCreateRoom = useCallback(async () => {
    if (!GAME_SERVER || roomBusy) return;
    setRoomBusy(true);
    try {
      // Das Dorf hat keine öffentlichen Instanzen mehr (D2 #2161); dort ist ein eigener Raum immer privat und ohne Liste/Sprache.
      // Öffentlich ist nur die Stadt (Instanzen „Mutschelbach 1–7“, automatisch beim Öffnen); „Raum öffnen“ bleibt für eigene Runden.
      const isDorf = worldId === 'dorf';
      const isPublic = isDorf ? false : await askRoomPublic();
      const nextCode = await createRoom(isDorf ? { isPublic: false, world: true, ...party.roomOption() } : { isPublic, world: true, hub: worldId, voice: !isPublic, ...(isPublic ? {} : party.roomOption()) });
      // Die Party (#1879) geht mit, aber nur in einen privaten Raum.
      if (!isPublic && party.leads()) party.announce(nextCode, einstieg?.id ?? worldId);
      navigate(weltRaumAdresse(worldId, nextCode, einstieg, roomOptions));
    } catch {
      await askAlert({
        title: 'Online-Tisch nicht erreichbar',
        text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.',
      });
    } finally {
      setRoomBusy(false);
    }
  }, [roomOptions, roomBusy, worldId, einstieg]);

  /** Gruppen-Raum (L4 #1871): privater Welt-Raum ohne Sprachchat; der Code geht nur an die Gruppe (gerichtetes Ereignis). */
  const handleCreateGroupRoom = useCallback(async (): Promise<{ code: string; key?: string } | null> => {
    if (!GAME_SERVER) return null;
    try {
      const opened = await createRoom({ isPublic: false, world: true, hub: worldId });
      const key = inviteFor(opened);
      return { code: opened, ...(key ? { key } : {}) };
    } catch {
      await askAlert({
        title: 'Online-Tisch nicht erreichbar',
        text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.',
      });
      return null;
    }
  }, [worldId]);

  const handleEnterRoom = useCallback(
    (roomCode: string, key?: string) => {
      const parsed = parseRoomCode(roomCode);
      if (parsed) rememberInvite(parsed, key);
      if (parsed) navigate(weltRaumAdresse(worldId, parsed, einstieg, roomOptions));
    },
    [roomOptions, worldId, einstieg],
  );

  const handleJoinRoom = useCallback(async () => {
    const answer = await askText(
      {
        title: `${info?.name ?? 'Welt'}-Tisch beitreten`,
        text: 'Gib den 4-Bilder-Tischcode oder den Einladungs-Link ein.',
        action: 'Beitreten',
      },
      '',
    );
    if (!answer) return;
    const parsed = parseWorldRoomInput(answer);
    if (!parsed) {
      await askAlert({
        title: 'Ungültiger Tischcode',
        text: 'Der Code besteht aus genau vier bekannten Tisch-Bildern oder einem gültigen Welt-Link.',
      });
      return;
    }
    rememberInviteFromText(answer);
    wantBringParty(parsed);
    navigate(weltRaumAdresse(worldId, parsed, worldId === LOBBY_WORLD_ID ? einstiegAusLink(answer, einstieg) : einstieg, roomOptions));
  }, [roomOptions, info?.name, worldId, einstieg]);

  const handleCopyRoom = useCallback(() => {
    if (!code) return;
    const url = pageAddress(window.location, withInvite(weltRaumAdresse(worldId, code, einstieg), code));
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }, [code, worldId, einstieg]);

  const handleLeaveRoom = useCallback(() => {
    connection?.leave();
    navigate(einstieg?.allein ?? paths.world(worldId));
  }, [connection, worldId, einstieg]);

  if (!info) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Welt nicht gefunden" subtitle={worldId}>
          <KnsEmpty title="Unbekannte Welt" text={`Unter #/welt/${worldId} gibt es noch keine Welt.`} />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title={info.name} subtitle="3D-Welt">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  if (loadError) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title={info.name} subtitle="Ladefehler">
          <KnsEmpty title="3D-Bühne konnte nicht geladen werden" text={loadError} />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  // Beide Rückgaben unten setzen den Ladebildschirm an dieselbe Stelle, damit er beim Wechsel nicht neu beginnt.
  const ladebild =
    worldId === LOBBY_WORLD_ID ? <StadtLadebild stufe={!WorldUi ? 0 : ladeschritt === 'fertig' ? 3 : ladeschritt === 'bauen' ? 2 : 1} /> : null;

  // Erst bauen, wenn der Stand vom Server da ist (oder die Wartezeit um ist): Die Bühne liest den Speicher beim Aufbau.
  if (!WorldUi || !worldSync.ready) {
    return (
      <>
        <ConsoleFrame tab={null}>
          <KnsPage title={info.name} subtitle="3D-Welt">
            <KnsEmpty title="Wird geladen..." text={`${info.name} wird vorbereitet.`} />
          </KnsPage>
        </ConsoleFrame>
        {ladebild}
      </>
    );
  }

  // Alte Links ins abgeschaffte Klassendorf (oder ein abgelaufenes Dorf): freundlich weiter in die Klassenstadt.
  if (dorfWeg) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Das Klassendorf gibt es nicht mehr" subtitle="Eure Klasse trifft sich in der Klassenstadt">
          <KnsEmpty icon="🏘️" title="Weiter in die Klassenstadt" text={klassenFuerStadt().length > 0 ? 'Sie ist immer derselbe Ort in Mutschelbach, nur für Mitglieder eurer Klasse.' : 'Den Weg dorthin gibt es auf der Seite deiner Klasse.'} />
          <KlassenstadtKnoepfe idPrefix="klassendorf-weg" />
          <KnsButton onClick={() => navigate(paths.world(LOBBY_WORLD_ID))}>In die öffentliche Stadt</KnsButton>
        </KnsPage>
      </ConsoleFrame>
    );
  }
  if (knockText(rawRoomState?.status)) return <KnockPage title={info.name} status={rawRoomState?.status} onBack={handleLeaveRoom} />;
  if (stadt && rawRoomState?.status === 'kicked' && rawRoomState.error === KLASSENSTADT_FREMD) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Klassenstadt" subtitle="Geschlossen">
          <KnsEmpty icon="🔒" title="Das ist nicht deine Klassenstadt" text="Diese Stadt gehört einer Klasse. Deine eigene Klassenstadt findest du auf der Startseite oder auf der Seite deiner Klasse. Die öffentliche Stadt steht dir immer offen." />
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return (
    <>
      <ConsoleFrame tab={null}>
        <WorldUi
          key={worldGeneration}
          playerFigure={playerFigure}
          code={code}
          roomState={roomState}
          connection={connection}
          iceServerUrl={GAME_SERVER}
          iceProof={GAME_SERVER && code ? { room: code, token: storage.deviceToken() } : undefined}
          forceFallback={forceFallback}
          {...(mode ? { mode } : {})}
          {...(karte ? { karte } : {})}
          onBack={handleBack}
          {...(worldId === LOBBY_WORLD_ID ? { onLadeschritt: setLadeschritt, onMinispiel: setImMinispiel } : {})}
          people={people}
          {...(worldId === LOBBY_WORLD_ID ? { onPlaceMusic: setMusicPlace } : {})}
          {...(stadt || weltPlaetze || dorfMenuItems.length > 0 || klassenstadtItems.length > 0
            ? { menuExtra: [...dorfMenuItems, ...klassenstadtItems, ...(weltPlaetze ? [{ id: 'welt-plaetze', label: 'Welt-Plätze', hint: 'Welt auf dem Server sichern oder laden', content: weltPlaetze }] : []), ...(stadt ? [{ id: 'welt-musik', label: worldMusicOn ? 'Musik in der Welt: an' : 'Musik in der Welt: aus', hint: 'Ab und zu leise Stücke, auf dem Greif immer', onSelect: () => setMusicPrefs({ world: !worldMusicOn }), attrs: { 'data-option': 'welt-musik' } }] : [])] }
            : {})}
          {...(worldId === 'dorf' ? { worldNote: dorfNote } : stadt && dorfNote ? { worldNote: dorfNote } : worldSync.note ? { worldNote: worldSync.note } : {})}
          {...(fabrikTuer.length > 0 ? { menuDoors: fabrikTuer } : {})}
          onCreateRoom={GAME_SERVER ? handleCreateRoom : undefined}
          {...(GAME_SERVER && code ? { onCreateGroupRoom: handleCreateGroupRoom, onEnterRoom: handleEnterRoom } : {})}
          onJoinRoom={GAME_SERVER ? handleJoinRoom : undefined}
          onCopyRoom={publicDorf ? undefined : handleCopyRoom}
          onLeaveRoom={handleLeaveRoom}
          roomBusy={roomBusy}
          copied={copied}
          onSound={(name, opts) => sound.play(name, opts)}
          onSoundLoop={(name, volume) => sound.setLoop(name, volume)}
          onSoundPreload={(names) => sound.preload(names)}
          onGameEvent={(name) => countWorldEvent(worldId, name)}
          onSagt={(speaker: string, text: string) => stimme.speaks && stimme.say([{ speaker, text, fallback: true }])}
          {...(questChip !== undefined ? { quest: questChip } : {})}
          onOpenGame={(gameId: string, mode?: 'local' | 'online', params?: Readonly<Record<string, string>>, zurueckAn?: string) => void handleOpenGame(gameId, mode, params, zurueckAn)}
          onOpenPortal={handleOpenPortal}
          loadLearnItems={fetchWorldLearnItems}
          brezelbachBuildings={brezelbachBuildings}
          brezelbachStage={code ? undefined : brezelbachStage}
          classVillage={code ? classTotals : undefined}
          canSaveToServer={canSaveToServer}
          canOnline={Boolean(GAME_SERVER)}
          {...(tableRooms || stadtTischeJetzt.isClass ? { tableStatus: tableStatusFor, onSitAtTable: sitAtTable, ...(stadtTischeJetzt.tables ? { tables: stadtTischeJetzt.tables } : {}) } : {})}
          {...(portals.length > 0 ? { portals, onUsePortal: usePortal } : {})}
          {...(worldId === 'dorf' ? { placeInfo, onPlaceAction: placeAction, overlayOpen: dorfFenster.art !== null } : {})}
          {...(stadt && typeof window !== 'undefined' && window.matchMedia?.(ladeEinladung() ? '(pointer: fine) and (min-width: 1024px), (pointer: coarse) and (min-width: 744px) and (min-height: 600px)' : '(pointer: fine) and (min-width: 1024px)').matches ? { onEditCity: (x: number, z: number) => navigate(`${paths.mutschelbachBau}?x=${Math.round(x)}&z=${Math.round(z)}`) } : {})}
          {...(stadt ? { chatSlot: <StadtChat state={rawRoomState} connection={connection} hidden={hiddenPeers} /> } : {})}
          {...(stadt ? { placeInfo: stadtOrtInfo, onPlaceAction: stadtOrtAktion, arrival, pferdSpeicher, muehle: geschichten.muehle, markt: geschichten.markt, glocke: geschichten.glocke, auen: geschichten.auen, auftraege: geschichten.auftraege, overlayOpen: geschichten.fenster !== null || dorfFenster.art !== null || figureDialog !== null || stadtFenster.ziel !== null || figureInvite.open || covered } : {})}
          {...(stadt ? { feld } : {})}
          {...(stadt && zumMitbauen ? { onMitbauen: zumMitbauen } : {})}
          {...(stadt ? (werk ? { werk } : graben ? {} : zuSehen) : {})}
          {...(stadt && graben ? { graben } : {})}
          {...(stadt && turmOnline ? { turmOnline } : {})}
          {...(stadt
            ? {
                onStauseeFlach: () => {
                  chooseStausee(false);
                  stadtRueckwegMerken(null);
                  connection?.leave();
                  navigate(paths.setup(STAUSEE_GAME));
                },
              }
            : {})}
          {...(figureInvite.invite ? { onPickFigure: figureInvite.invite } : {})}
          {...(worldId === 'kloetzchenland' ? { placeInfo: weltOrte.auskunft, onPlaceAction: weltOrte.aktion, truhe: weltOrte.zustand, overlayOpen: weltOrte.fenster !== null, overlayInVr: true, ortTafel: weltOrte.tafel, onVrPresentingChange: weltOrte.setVr } : {})}
          reaction={reaction}
          {...(tradeOn ? { tradeOn: true } : {})}
          {...(info.hud ? { reactionChoices: reactions.choices, onReactionPick: reactions.pick } : {})}
          {...(voiceControl.voice ? { voice: { silenced: voiceControl.voiceState.silenced, onSilence: (id: string, on: boolean) => voiceControl.voice?.silence(id, on) } } : {})}
        />
        {dorfFenster.art && <DorfFenster art={dorfFenster.art} onClose={dorfFenster.close} daten={dorfDaten} {...(stadt ? { heuteTitel: 'Ausrufer' } : {})} />}
        {stadtFenster.ziel && stadt && (
          <StadtFenster
            ziel={stadtFenster.ziel}
            onClose={stadtFenster.close}
            onWeg={(ankunft) => {
              stadtRueckwegMerken(ankunft);
              connection?.leave();
            }}
          />
        )}
        {stadt && (
          <TurnierBand
            ruhig={imMinispiel}
            onWeg={(ankunft) => {
              stadtRueckwegMerken(ankunft);
              connection?.leave();
            }}
          />
        )}
        <KnockRequests room={rawRoomState?.room} you={rawRoomState?.you} connection={connection} />
        {geschichten.fenster && (
          <GeschichteFenster {...geschichten.fenster} onClose={geschichten.schliessen} />
        )}
        {figureInvite.window}
        {weltOrte.fenster && !weltOrte.vr && (
          <Suspense fallback={null}>
            <WeltOrtFenster fenster={weltOrte.fenster} onClose={weltOrte.schliessen} />
          </Suspense>
        )}
        {figureDialog && (
          <Suspense fallback={null}>
            <ConsoleFigure name={profile?.name ?? storage.loadProfile()?.name ?? 'Gast'} start={figureDialog.start} shop={figureDialog.shop} onClose={() => setFigureDialog(null)} />
          </Suspense>
        )}
        {!info.hud && <WorldReactions onReact={setReaction} />}
      </ConsoleFrame>
      {ladebild}
    </>
  );
}
