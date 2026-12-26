/**
 * Brett & Blatt VR (#339). Die Seite zeigt immer die Taverne; davor liegt eine schlichte
 * 2D-Leiste für Anmeldung und Lobby, für Bildschirmleser und für den Browser ohne Brille.
 * In der Brille übernimmt das 2D-Fenster über dem Tisch dieselben Aufgaben.
 */
import { AVATARS, parseRoomCode } from '@brett-und-blatt/online';
import { CodeKeyboard } from './CodeKeyboard';
import { codeComplete } from './code-keys';
import { createXRStore } from '@react-three/xr';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { gameChoicesFor, LEVEL_TEXT, gameName } from './catalog';
import { createRoom, knockNext, loadProfile, openTavern, rememberInvite, saveProfile, sendMove, serverUrl, useRoom } from './net';
import { PassPanel } from './PassPanel';
import { LobbySettingsBar, ResultBar } from './BarBlocks';
import { seriesLines } from './scene/round-end';
import { loadOwnStube, saveOwnStube, showcaseOf, stubeStore, type Showcase } from './stube';
import { loadVrPass, subscribeVrPass, type VrPass } from './vr-pass';
import { markVrResigned, recordVrGame, vrSessionId, watchGame, type GameWatch } from './vr-games';
import { listedMoveIndexes } from './scene/input-spec';
import { Scene } from './scene/Scene';
import { TouchSticks } from './TouchSticks';
import { GestureWheel } from './GestureWheel';
import { FIGURES, PASS_FIGURE_ID, figureFor, figurePreview, isAvatarChoice } from './figures';
import { presence } from './presence';
import { knockStore } from './knock';
import { goHome, isTableTalk, onUiStateChange, setTableTalk } from './ui-state';
import type { VoiceControls } from './scene/Panel';
import type { GuestControls } from './scene/panel-extra';
import { placeOf, play, soundsFor, unlockAudio } from './sound';
import { music, useXrMusic } from './music';
import { useXrVorleser } from './vorleser';
import { PeerMesh } from './peers';
import { isHidden, visibleMembers } from './tavern-guard';
import { tavernNumber, type ClientMessage, type RoomMessage } from '@brett-und-blatt/online';
import { VoiceChat, type VoiceState } from '@brett-und-blatt/rtc';
import type { XrSoundName } from './sound-names';
import { toyStore } from './toys';
import { addRecent } from './game-shelf';
import { forgetLastRoom, loadLastRoom, roomExists, saveLastRoom } from './last-room';
import type { StartControls } from './scene/StartBoard';

const noSubscribe = () => () => {};
const NO_VOICE: VoiceState = { joined: false, muted: false, silenced: [], speaking: [], error: null };
const noVoice = () => NO_VOICE;

const store = createXRStore({
  // Im Entwicklungsbetrieb ohne Brille eine Quest 3 nachbilden (IWER), sonst nie.
  emulate: import.meta.env.DEV ? 'metaQuest3' : false,
  hand: { teleportPointer: false },
  controller: { teleportPointer: false },
});

const AVATAR_CHOICES = AVATARS.slice(0, 16);

function codeFromHash(): string | null {
  const [path = '', query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const code = path ? parseRoomCode(decodeURIComponent(path)) : null;
  // Einladungslink eines privaten Raums: Der Schlüssel erspart das Anklopfen.
  if (code) rememberInvite(code, new URLSearchParams(query).get('einladung'));
  return code;
}

export function App() {
  const server = useMemo(serverUrl, []);
  const [profile, setProfile] = useState(loadProfile);
  const [tableTalk, setTableTalkView] = useState(isTableTalk);
  useEffect(() => onUiStateChange(() => setTableTalkView(isTableTalk())), []);
  // Figur des Avatars (T4): gewählt (inkl. optionaler Pass-3D-Figur) oder fest aus der Gerätekennung.
  const myFigure = isAvatarChoice(profile.figure) ? profile.figure : figureFor(profile.token);
  presence.figure = myFigure;
  const [code, setCode] = useState<string | null>(codeFromHash);
  const [joining, setJoining] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [vrSupported, setVrSupported] = useState(false);
  const [arSupported, setArSupported] = useState(false);

  useEffect(() => {
    const check = () => {
      void navigator.xr?.isSessionSupported('immersive-vr').then(setVrSupported, () => setVrSupported(false));
      void navigator.xr?.isSessionSupported('immersive-ar').then(setArSupported, () => setArSupported(false));
    };
    check();
    // Später verbundene Brille; im Dev-Betrieb installiert sich der Quest-Nachbau (IWER) erst nach dem ersten Bild (#907).
    const xr = navigator.xr;
    xr?.addEventListener('devicechange', check);
    const late = window.setTimeout(check, 1500);
    const onHash = () => setCode(codeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      xr?.removeEventListener('devicechange', check);
      window.clearTimeout(late);
    };
  }, []);

  // Eingang aus der Web-App (T9b, #916): `#taverne` öffnet die öffentliche Taverne.
  useEffect(() => {
    const open = () => {
      if (decodeURIComponent(location.hash.replace(/^#\/?/, '')) !== 'taverne') return;
      openTavern(server).then(
        ({ code: next }) => {
          location.hash = next;
          setCode(next);
        },
        (error: unknown) => {
          history.replaceState(null, '', location.pathname + location.search);
          setProblem(error instanceof Error ? error.message : String(error));
        },
      );
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [server]);

  const room = useRoom(server, code, profile);
  const { game } = room;
  // Partien für den Spielerpass (vr-games.ts): Aufgeben wird hier bemerkt, das Partieende weiter unten.
  const roomSend = room.send;
  const roomState = useRef({ code: room.room?.code, round: game?.round });
  roomState.current = { code: room.room?.code, round: game?.round };
  const send = useCallback(
    (message: ClientMessage) => {
      const { code: table, round } = roomState.current;
      if (message.type === 'resign' && table && round !== undefined) markVrResigned(vrSessionId(table, round));
      roomSend(message);
    },
    [roomSend],
  );
  const watch = useRef<GameWatch | null>(null);
  useEffect(() => {
    if (!game || !room.room) return;
    const next = watchGame(watch.current, room.room.code, game, Boolean(room.room.match));
    watch.current = next.watch;
    const link = loadVrPass()?.link;
    if (next.entry && link) recordVrGame(link, next.entry);
  }, [game, room.room]);

  // VR-Treffpunkt (#351) und Sprachchat (#352): direkte Verbindungen zu den anderen Geräten im Raum.
  const [mesh, setMesh] = useState<PeerMesh | null>(null);
  const [voice, setVoice] = useState<VoiceChat | null>(null);
  useEffect(() => {
    if (!room.you || room.status !== 'open') return;
    let chat: VoiceChat | null = null;
    const next = new PeerMesh(send, room.you, (from, stream) => chat?.remoteAudio(from, stream));
    chat = new VoiceChat(next.rtc, room.you, (on) => send({ type: 'voice', on }));
    void next.loadIceServers(server, code ? { room: code, token: profile.token } : undefined);
    setMesh(next);
    setVoice(chat);
    const off = room.onXr((message) => {
      if (message.type === 'rtc') void next.handle(message.from, message.signal);
      else next.roomPose(message.from, message.head);
    });
    return () => {
      off();
      chat?.dispose();
      next.close();
      setMesh(null);
      setVoice(null);
    };
  }, [room.you, room.status === 'open', send, server]);
  const voiceState = useSyncExternalStore(voice?.subscribe ?? noSubscribe, voice?.getState ?? noVoice);
  const allMembers = room.room?.members;
  const tavern = room.room?.tavern === true;
  // Öffentliche Taverne (T9a, #916): selbst Ausgeblendete und vom Raum nach Meldungen Ausgeblendete fallen heraus.
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(() => new Set());
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!tavern) return;
    const id = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [tavern]);
  const hidden = useMemo(() => new Set((allMembers ?? []).filter((m) => m.id !== room.you && isHidden(m, blocked, clock)).map((m) => m.id)), [allMembers, blocked, clock, room.you]);
  const members = useMemo(() => (allMembers ? visibleMembers(allMembers, hidden, clock, room.you) : undefined), [allMembers, hidden, clock, room.you]);
  const xrMembers = useMemo(() => (members ?? []).filter((m) => m.xr && m.connected).map((m) => m.id), [members]);
  const mutedByRoom = members?.find((m) => m.id === room.you)?.voiceMuted === true;
  // Öffentlicher Raum, von der Raumleitung abgeschaltet oder selbst gemeldet: Sprachchat sofort beenden.
  useEffect(() => {
    if ((room.room?.voiceOff || mutedByRoom) && voiceState.joined) voice?.stopByRoom();
  }, [room.room?.voiceOff, mutedByRoom, voiceState.joined, voice]);
  useEffect(() => {
    if (!mesh) return;
    mesh.setRelayOnly(tavern);
    mesh.update(allMembers ?? [], voiceState.joined, hidden);
    // Gescheiterte Verbindungen regelmäßig neu versuchen; Zustand für Tests lesbar.
    const id = window.setInterval(() => {
      mesh.update(allMembers ?? [], voiceState.joined, hidden);
      (window as unknown as { __brettXrPeers?: unknown }).__brettXrPeers = { peers: mesh.status(), poses: [...mesh.poses.keys()], voice: voice?.getState() };
    }, 2000);
    return () => window.clearInterval(id);
  }, [mesh, allMembers, hidden, tavern, voiceState.joined, voice]);

  // Ton erst nach der ersten Berührung (Vorgabe der Browser).
  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      music.unlock();
    };
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Musik und Vorleser nur, solange am Tisch eine Partie liegt; Eingang und Lobby sind still.
  const atTable = code && room.room && room.room.phase !== 'lobby' ? game : null;
  useXrMusic(atTable);
  useXrVorleser(atTable);

  // „Zuletzt gespielt“ im Spielregal.
  useEffect(() => {
    if (game?.gameId && game.yourSeat !== null) addRecent(game.gameId);
  }, [game?.gameId, game?.round, game?.yourSeat]);

  // „Weiterspielen“ am Eingang: den Tisch merken und prüfen, ob es ihn noch gibt.
  const joined = room.you && room.room && !room.room.tavern ? code : null;
  useEffect(() => {
    if (joined) saveLastRoom(joined);
  }, [joined]);
  const [lastRoom, setLastRoom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (code) return setLastRoom(null);
    const last = loadLastRoom();
    if (!last) return;
    let alive = true;
    void roomExists(server, last).then((exists) => {
      if (!alive) return;
      if (exists) setLastRoom(last);
      else forgetLastRoom();
    });
    return () => {
      alive = false;
    };
  }, [code, server]);
  const inSession = useSyncExternalStore(store.subscribe, () => Boolean(store.getState().session));

  // Klänge zu den Ereignissen jeder neuen game-Nachricht, dazu „Du bist dran“ und Sieg.
  const heard = useRef<{ round: number; version: number; myTurn: boolean; over: boolean }>({ round: -1, version: -1, myTurn: false, over: false });
  useEffect(() => {
    if (!game) {
      heard.current = { round: -1, version: -1, myTurn: false, over: false };
      return;
    }
    const last = heard.current;
    const fresh = game.round !== last.round || game.version > last.version;
    const myTurn = game.yourSeat !== null && !game.result && game.current.includes(game.yourSeat) && game.legalMoves.length > 0;
    if (fresh && last.version >= 0) {
      // Jeder Klang einmal, am Ort des ersten Ereignisses, das ihn auslöst (in der Brille, #381).
      const names = new Map<XrSoundName, unknown>();
      for (const event of game.events) for (const name of soundsFor(game.gameId, event)) if (!names.has(name)) names.set(name, event);
      for (const [name, event] of names) play(name, placeOf(event));
      if (myTurn && !last.myTurn && game.seats.length > 1) play('dein-zug');
      // Rundenende: Fanfare, dazu Jubel für die eigenen Siege.
      if (game.result && !last.over) {
        if (game.result.kind === 'win') {
          const won = game.yourSeat !== null && game.result.winners.includes(game.yourSeat);
          play(won ? 'sieg' : 'nh-hofnarr');
          play(won ? 'nh-jubel' : 'nh-applaus');
        } else play('nh-applaus');
      }
    }
    heard.current = { round: game.round, version: game.version, myTurn, over: Boolean(game.result) };
  }, [game]);
  const host = room.room?.hostId === room.you;
  const onMove = (index: number) => {
    if (game && game.legalMoves[index] !== undefined) sendMove(send, game, game.legalMoves[index]);
  };

  const enter = (next: string) => {
    setProblem(null);
    location.hash = encodeURIComponent(next);
    setCode(next);
  };

  const open = async (target: () => Promise<string>) => {
    saveProfile(profile);
    setProblem(null);
    setBusy(true);
    try {
      enter(await target());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const openNewTable = () => void open(() => createRoom(server));
  const openPublicTavern = () => void open(async () => (await openTavern(server)).code);

  // Pass aus der Web-App (#1123): Name und Bild übernehmen.
  const pass = useSyncExternalStore(subscribeVrPass, loadVrPass);
  const onLinked = (next: VrPass) => {
    const p = { ...profile, name: next.name.slice(0, 16), avatar: next.avatar };
    setProfile(p);
    saveProfile(p);
  };
  // Nachkommen bzw. Anklopfen bei Freunden (#1120).
  const follow = (target: string, knock: boolean) => {
    if (knock) knockNext(target);
    enter(target);
  };

  // Eigene Stube (#1123): eigener privater Raum mit Pokalregal; die Tür im Schankraum führt hinein und zurück.
  const [ownStube, setOwnStube] = useState(loadOwnStube);
  const inOwnStube = Boolean(code && ownStube?.code === code);
  useEffect(() => {
    if (inOwnStube && host && room.room?.lobby.isPublic && !room.room.match) send({ type: 'setPublic', isPublic: false });
  }, [inOwnStube, host, room.room?.lobby.isPublic, room.room?.match, send]);
  const ownShowcase: Showcase = pass ? showcaseOf(pass) : { name: profile.name, avatar: profile.avatar, trophies: [], stamps: [] };
  const ownShowcaseKey = JSON.stringify(ownShowcase);
  useEffect(() => {
    stubeStore.setOwn(inOwnStube ? ownShowcase : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inOwnStube, ownShowcaseKey]);
  useEffect(() => () => stubeStore.setOwn(null), []);
  const hostShelf = useSyncExternalStore(
    (fn) => stubeStore.subscribe(fn),
    () => (room.room?.hostId && room.room.hostId !== room.you ? (stubeStore.remote.get(room.room.hostId) ?? null) : null),
  );
  const shelf = inOwnStube ? ownShowcase : hostShelf;
  const goStube = async () => {
    try {
      let target = ownStube?.code ?? null;
      if (target) {
        const known = (await fetch(`${server}/rooms/${encodeURIComponent(target)}`)
          .then((r) => r.json())
          .catch(() => null)) as { exists?: boolean } | null;
        if (!known?.exists) target = null;
      }
      target ??= await createRoom(server);
      const next = { code: target, ...(code && code !== target ? { back: code } : {}) };
      saveOwnStube(next);
      setOwnStube(next);
      enter(target);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };
  const leaveStube = () => {
    if (ownStube?.back) return enter(ownStube.back);
    location.hash = '';
    setCode(null);
  };
  // Für Probe und Messung im Browser: Stube betreten/verlassen ohne 3D-Klick (keine Geheimnisse).
  (window as unknown as { __xrStube?: unknown }).__xrStube = { go: () => void goStube(), back: leaveStube, inOwn: inOwnStube, shelf };
  const door = inOwnStube ? { label: '🚪 Zurück in die Taverne', onPress: leaveStube } : { label: '🚪 Meine Stube', onPress: () => void goStube() };

  // `feature` (Welt-Sprache ohne Freigabe, #1873) zeigt auch hier nichts an wie `public`.
  const voiceOff = (room.room?.voiceOff === 'feature' ? 'public' : room.room?.voiceOff) ?? null;
  const voiceHost = room.room?.hostId === room.you;
  const voiceMembers = (room.room?.members ?? []).filter((m) => m.voice && m.id !== room.you);
  const voiceMuted = (room.room?.members ?? []).filter((m) => m.voiceMuted);
  const voiceControls: VoiceControls = {
    joined: voiceState.joined,
    muted: voiceState.muted,
    off: voiceOff,
    mutedByRoom,
    isHost: voiceHost,
    error: voiceState.error,
    join: () => void voice?.join(),
    leave: () => voice?.leave(),
    mute: (muted) => voice?.setMuted(muted),
    allow: (allowed) => send({ type: 'setVoice', allowed }),
    others: voiceMembers.map((m) => ({ id: m.id, name: m.name })),
    mutedMembers: voiceMuted.map((m) => ({ id: m.id, name: m.name })),
    report: (member) => send({ type: 'reportVoice', member }),
    release: (member) => send({ type: 'releaseVoice', member }),
  };
  const toggleBlocked = (id: string) =>
    setBlocked((before) => {
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const reportGuest = (id: string) => {
    send({ type: 'reportMember', member: id });
    setBlocked((before) => new Set(before).add(id));
  };
  const guests: GuestControls | null = tavern
    ? {
        list: (allMembers ?? [])
          .filter((m) => m.id !== room.you && m.connected)
          .map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, blocked: blocked.has(m.id), reported: Boolean(m.hiddenUntil && m.hiddenUntil > clock) })),
        toggle: toggleBlocked,
        report: reportGuest,
      }
    : null;
  // Verlassen: Die Szene bleibt bestehen, in der Brille geht es zurück zur Tafel am Eingang.
  const leaveRoom = () => {
    setProblem(null);
    location.hash = '';
    setCode(null);
  };
  const lobby = room.room?.phase === 'lobby' ? room.room.lobby : null;
  // Zuschauer (#1122): in der laufenden Partie ohne eigenen Platz.
  const watching = Boolean(game && game.yourSeat === null);
  const mySeat = lobby?.seats.findIndex((s) => s.kind === 'human' && s.memberId === room.you) ?? -1;
  // Tafel am Eingang in der Brille: dasselbe wie die Startseite, ohne die Sitzung zu verlassen.
  const start: StartControls | null = code
    ? null
    : {
        name: profile.name,
        avatar: profile.avatar,
        lastRoom,
        busy,
        problem,
        enter,
        create: openNewTable,
        tavern: openPublicTavern,
        exit: inSession ? () => void store.getState().session?.end() : null,
      };
  // Ohne Brille braucht die Startseite keine Szene.
  const showScene = Boolean(code) || vrSupported || arSupported || inSession;
  const note = room.knock === 'waiting' ? '🚪 Angeklopft – warte auf die Tischleitung.' : room.knock === 'denied' ? 'Die Tischleitung hat dich nicht hereingelassen.' : room.knock === 'timeout' ? 'Niemand hat geantwortet.' : room.status === 'closed' ? 'Verbindung verloren.' : null;

  return (
    <div className={code ? 'xr-shell' : 'xr-root'}>
      {/* Die Leinwand bleibt beim Wechsel zwischen Eingang und Tisch dieselbe, sonst endete die VR-Sitzung. */}
      {showScene && (
        <div key="canvas" className={code ? 'xr-canvas' : inSession ? 'xr-canvas-full' : 'xr-canvas-idle'}>
          <Scene store={store} room={room.room} game={game} you={room.you} signals={hidden.size ? room.signals.filter((sig) => !hidden.has(sig.from)) : room.signals} bubble={tavern} send={send} onMove={onMove} gameAt={room.gameAt} mesh={mesh} xrMembers={xrMembers} voice={voiceControls} speaking={voiceState.speaking} voiceChat={voice} error={room.error} door={room.room ? door : null} shelf={shelf} guests={guests} onLeave={leaveRoom} start={start} note={note} after={room.after} idle={!code && !inSession} />
          {code && <TouchSticks />}
          {code && <GestureWheel send={send} />}
        </div>
      )}
      {!code ? (
        <main key="start" className="xr-start">
        <h1>Brett &amp; Blatt am Tavernentisch</h1>
        <p>Spiele mit der Meta Quest oder im Browser gegen Freunde am Handy oder gegen Bots – mit denselben Tischcodes wie auf spiele.lipponer.de.</p>
        <label>
          Dein Name
          <input value={profile.name} maxLength={16} onChange={(e) => setProfile({ ...profile, name: e.target.value })} onBlur={() => saveProfile(profile)} />
        </label>
        <fieldset className="xr-avatars">
          <legend>Dein Bild</legend>
          {AVATAR_CHOICES.map((a) => (
            <button key={a} type="button" aria-pressed={profile.avatar === a} onClick={() => { const p = { ...profile, avatar: a }; setProfile(p); saveProfile(p); }}>
              {a}
            </button>
          ))}
        </fieldset>
        <fieldset className="xr-figures">
          <legend>Deine Figur in der Taverne</legend>
          <button
            type="button"
            className="xr-figure-pass"
            aria-pressed={myFigure === PASS_FIGURE_ID}
            aria-label="Pass-Figur (3D)"
            title="Eigene Klötzchen-Figur (Pass)"
            onClick={() => {
              const p = { ...profile, figure: PASS_FIGURE_ID };
              setProfile(p);
              saveProfile(p);
            }}
          >
            Pass 3D
          </button>
          {FIGURES.map((f) => (
            <button key={f.id} type="button" aria-pressed={myFigure === f.id} aria-label={f.label} title={f.label} onClick={() => { const p = { ...profile, figure: f.id }; setProfile(p); saveProfile(p); }}>
              <img src={figurePreview(f.id)} alt="" width={56} height={56} />
            </button>
          ))}
        </fieldset>
        {vrSupported && (
          <button type="button" className="xr-primary" onClick={() => void store.enterVR()}>
            In VR betreten
          </button>
        )}
        {arSupported && (
          <button type="button" className="xr-primary" onClick={() => void store.enterAR()}>
            In Mixed Reality betreten
          </button>
        )}
        <button type="button" className="xr-primary" disabled={busy} onClick={openNewTable}>
          Neuen Tisch eröffnen
        </button>
        {lastRoom && (
          <button type="button" onClick={() => enter(lastRoom)}>
            ▶ Weiterspielen (Tisch {lastRoom})
          </button>
        )}
        <button type="button" disabled={busy} onClick={openPublicTavern}>
          🏰 Öffentliche Taverne betreten
        </button>
        <p className="xr-help">In der öffentlichen Taverne triffst du Fremde: ohne Sprachchat, höchstens 16 Gäste. Wer stört, kannst du ausblenden oder melden.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseRoomCode(joining);
            if (!parsed) return setProblem('Der Tischcode besteht aus vier Emoji.');
            saveProfile(profile);
            enter(parsed);
          }}
        >
          <label>
            Tischcode
            <input value={joining} onChange={(e) => setJoining(e.target.value)} placeholder="🐻🦊🌈🚀" />
          </label>
          <CodeKeyboard value={joining} onChange={setJoining} />
          <button type="submit" disabled={!codeComplete(joining) && !parseRoomCode(joining)}>Beitreten</button>
        </form>
        <PassPanel server={server} room={null} gameName={null} onEnter={follow} onLinked={onLinked} />
        {problem && <p role="alert">{problem}</p>}
      </main>
      ) : (
      <aside key="bar" className="xr-bar" aria-label="Tisch und Züge">
        <header>
          <strong>{tavern ? `🏰 Öffentliche Taverne ${tavernNumber(code ?? '') ?? ''}` : `Tisch ${code}`}</strong>
          <span className="xr-status">{room.status === 'open' ? '' : room.status === 'reconnecting' ? 'verbinde neu …' : room.status === 'closed' ? 'Verbindung verloren' : 'verbinde …'}</span>
          {vrSupported && (
            <button type="button" className="xr-primary" onClick={() => void store.enterVR()}>
              In VR betreten
            </button>
          )}
          {arSupported && (
            <button type="button" className="xr-primary" onClick={() => void store.enterAR()}>
              In Mixed Reality betreten
            </button>
          )}
          <button type="button" onClick={() => goHome()}>
            {watching ? '👀 Zum Zuschauerplatz' : '🪑 Zurück zum Platz'}
          </button>
          {!tavern && !room.room?.lobby.isPublic && room.room?.hostId === room.you && (
            <button type="button" onClick={() => send({ type: 'gather' })} title="Alle am Tisch kehren an ihre Plätze am Spieltisch zurück">
              📣 Alle an ihre Plätze
            </button>
          )}
          <button type="button" onClick={() => knockStore.bump()} title="Alle Figuren auf dem Tisch hüpfen lassen">
            👊 Auf den Tisch hauen
          </button>
          <button type="button" onClick={() => { knockStore.tidy(); toyStore.tidy(); }}>
            🧹 Aufräumen
          </button>
          <button type="button" onClick={leaveRoom}>
            Tisch verlassen
          </button>
        </header>
        <p className="xr-help xr-help-maus">Laufen: WASD oder Pfeiltasten · Umsehen: rechte Maustaste halten · Drehen: ← → · Hingehen: Boden anklicken · Zurück zum Platz: R · Gesten: G · mit Gamepad: linker Stick gehen, rechter umsehen.</p>
        <p className="xr-help xr-help-finger">Linker Kreis: gehen · rechter Kreis: umsehen · Boden antippen: hingehen · 🙂 unten: Gesten.</p>
        {room.error && <p role="alert">{room.error}</p>}
        {tavern && (
          <section aria-label="Gäste in der Taverne">
            <h2>Gäste</h2>
            <p className="xr-help">Hier sehen alle die gewählten Namen. Ausblenden wirkt nur für dich. Melden zwei Gäste dieselbe Person, ist sie für alle zehn Minuten ausgeblendet.</p>
            <ul className="xr-seats">
              {(allMembers ?? [])
                .filter((m) => m.id !== room.you && m.connected)
                .map((m) => (
                  <li key={m.id}>
                    <span>
                      {m.avatar} {m.name}
                      {m.hiddenUntil && m.hiddenUntil > clock ? ' (gemeldet, ausgeblendet)' : blocked.has(m.id) ? ' (von dir ausgeblendet)' : ''}
                    </span>
                    <button type="button" onClick={() => toggleBlocked(m.id)}>
                      {blocked.has(m.id) ? '👁 wieder zeigen' : '🙈 ausblenden'}
                    </button>
                    <button type="button" onClick={() => reportGuest(m.id)}>
                      ⚠ melden
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )}
        <section aria-label="Sprachchat">
          <h2>Sprachchat</h2>
          {voiceHost && voiceOff !== 'public' && (
            <>
              <label>
                <input type="checkbox" checked={voiceOff !== 'closed'} onChange={(e) => send({ type: 'setVoice', allowed: e.target.checked })} /> Sprachchat erlauben (nur du als
                Tischleitung, du bist für deine Gruppe verantwortlich)
              </label>
              {voiceMuted.length > 0 && (
                <ul className="xr-seats" aria-label="Gemeldet und stumm">
                  {voiceMuted.map((m) => (
                    <li key={m.id}>
                      <span>
                        {m.avatar} {m.name} (gemeldet, stumm)
                      </span>
                      <button type="button" onClick={() => send({ type: 'releaseVoice', member: m.id })}>
                        Freigeben
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {voiceOff ? (
            <p>{voiceOff === 'public' ? 'Sprachchat gibt es nur an privaten Tischen.' : voiceOff === 'closed' ? 'Die Tischleitung hat den Sprachchat nicht eingeschaltet.' : 'Der Sprachchat ist für diese Runde abgeschaltet.'}</p>
          ) : mutedByRoom ? (
            <p role="status">Du wurdest gemeldet und bist stumm, bis die Tischleitung dich freigibt.</p>
          ) : !voiceState.joined ? (
            <>
              {voiceState.error && <p role="alert">{voiceState.error}</p>}
              <button type="button" onClick={() => void voice?.join()}>
                🎙 Mitsprechen
              </button>
              {voiceMembers.length > 0 && <p>Es sprechen: {voiceMembers.map((m) => `${m.avatar} ${m.name}`).join(', ')}</p>}
            </>
          ) : (
            <>
              <p>
                <button type="button" aria-pressed={voiceState.muted} onClick={() => voice?.setMuted(!voiceState.muted)}>
                  {voiceState.muted ? '🎙 Mikrofon an' : '🔇 Stumm'}
                </button>{' '}
                <button type="button" onClick={() => voice?.leave()}>
                  Aussteigen
                </button>
              </p>
              <label>
                <input type="checkbox" checked={tableTalk} onChange={(e) => setTableTalk(e.target.checked)} /> Tischgespräch: andere Tische nur leise
              </label>
              <ul className="xr-seats">
                {voiceMembers.map((m) => (
                  <li key={m.id}>
                    <span>
                      {voiceState.speaking.includes(m.id) ? '🔊 ' : ''}
                      {m.avatar} {m.name}
                    </span>
                    <button type="button" aria-pressed={voiceState.silenced.includes(m.id)} onClick={() => voice?.silence(m.id, !voiceState.silenced.includes(m.id))}>
                      {voiceState.silenced.includes(m.id) ? 'Wieder hören' : 'Für mich stumm'}
                    </button>
                    <button
                      type="button"
                      aria-label={`${m.name} melden`}
                      onClick={() => {
                        if (window.confirm(`${m.name} melden? ${m.name} ist dann für alle stumm, bis die Tischleitung wieder freigibt.`)) send({ type: 'reportVoice', member: m.id });
                      }}
                    >
                      ⚠ Melden
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        {lobby && room.room && (
          <section>
            <h2>Lobby</h2>
            {host ? (
              <label>
                Spiel
                <select value={lobby.gameId ?? ''} onChange={(e) => send({ type: 'setGame', gameId: e.target.value })}>
                  <option value="" disabled>
                    wählen …
                  </option>
                  {gameChoicesFor(room.room?.noOwnTexts).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {g.board ? ' (3D)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>Spiel: {gameName(lobby.gameId)}</p>
            )}
            {host && (
              <p className="xr-count">
                Plätze: {lobby.seats.length}{' '}
                <button type="button" aria-label="Ein Platz weniger" onClick={() => send({ type: 'setSeatCount', count: lobby.seats.length - 1 })}>
                  −
                </button>{' '}
                <button type="button" aria-label="Ein Platz mehr" onClick={() => send({ type: 'setSeatCount', count: lobby.seats.length + 1 })}>
                  +
                </button>
              </p>
            )}
            <LobbySettingsBar room={room.room} host={host} send={send} />
            <ol className="xr-seats">
              {lobby.seats.map((seat, i) => {
                const member = seat.kind === 'human' ? room.room!.members.find((m) => m.id === seat.memberId) : undefined;
                return (
                  <li key={i}>
                    <span>
                      {seat.kind === 'bot' ? `🤖 Bot (${LEVEL_TEXT[seat.level]})` : member ? `${member.avatar} ${member.name}${member.id === room.you ? ' (du)' : ''}` : 'frei'}
                    </span>
                    {seat.kind === 'human' && !seat.memberId && mySeat < 0 && (
                      <button type="button" onClick={() => send({ type: 'takeSeat', index: i })}>
                        Hinsetzen
                      </button>
                    )}
                    {host && seat.kind === 'human' && !seat.memberId && (
                      <button type="button" onClick={() => send({ type: 'setSeat', index: i, seat: { bot: 'easy' } })}>
                        Bot
                      </button>
                    )}
                    {host && seat.kind === 'bot' && (
                      <button type="button" onClick={() => send({ type: 'setSeat', index: i, seat: 'open' })}>
                        Frei machen
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
            {host && (
              <button type="button" className="xr-primary" disabled={!lobby.gameId} onClick={() => send({ type: 'start' })}>
                Partie beginnen
              </button>
            )}
          </section>
        )}
        {room.knock && (
          <section aria-label="Anklopfen">
            <p role="status">{room.knock === 'waiting' ? '🚪 Du hast angeklopft. Warte, bis die Tischleitung dich hereinlässt.' : room.knock === 'denied' ? 'Die Tischleitung hat dich diesmal nicht hereingelassen.' : 'Niemand hat geantwortet. Versuch es später noch einmal.'}</p>
          </section>
        )}
        <PassPanel server={server} room={room.room} gameName={game ? gameName(game.gameId) : room.room?.lobby.gameId ? gameName(room.room.lobby.gameId) : null} onEnter={follow} onLinked={onLinked} />
        {host && room.room?.knocks && room.room.knocks.length > 0 && (
          <section aria-label="Anklopfen">
            {/* Anklopfen (#1120): Freunde aus der Web-App bitten um Einlass in den privaten Raum. */}
            {room.room.knocks.map((k) => (
              <div key={k.id} className="xr-watch">
                <p role="status">
                  {k.display ? '📺 Ein Tisch-Bildschirm möchte zuschauen.' : `🚪 ${k.avatar} ${k.name} klopft an.`}
                </p>
                <button type="button" className="xr-primary" onClick={() => send({ type: 'answerKnock', id: k.id, ok: true })}>
                  Hereinlassen
                </button>
                <button type="button" onClick={() => send({ type: 'answerKnock', id: k.id, ok: false })}>
                  Ablehnen
                </button>
              </div>
            ))}
          </section>
        )}
        {game && (
          <section>
            <h2>{gameName(game.gameId)}</h2>
            {watching && <SpectatorNote room={room.room} you={room.you} send={send} />}
            {game.tally && !game.result && <p>{seriesLines(game)[0]}</p>}
            {game.result && room.room ? (
              <ResultBar room={room.room} game={game} you={room.you} after={room.after} send={send} />
            ) : game.legalMoves.length > 0 ? (
              <>
                <p role="status">Du bist am Zug.</p>
                <ul className="xr-moves" aria-label="Deine Züge">
                  {listedMoveIndexes(game).map((i) => (
                    <li key={i}>
                      <button type="button" onClick={() => onMove(i)}>
                        {game.moveLabels?.[i] ?? JSON.stringify(game.legalMoves[i])}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p role="status">Am Zug: {game.current.map((s) => game.seats[s]?.name).join(', ') || '–'}</p>
            )}
          </section>
        )}
      </aside>
      )}
    </div>
  );
}

/**
 * Zuschauer (#1122): Hinweis und – wenn die Raumleitung Anfragen annimmt – „ab der nächsten Runde
 * mitspielen“ (#299, wie in der Web-App). Turnierpartien nehmen keine Anfragen an.
 */
function SpectatorNote({ room, you, send }: { room: RoomMessage | null; you: string | null; send: (message: ClientMessage) => void }) {
  const me = room?.members.find((m) => m.id === you);
  const allowed = Boolean(room && !room.match && (room.lobby.acceptRequests ?? room.lobby.isPublic));
  return (
    <div className="xr-watch">
      <p role="status">👀 Du schaust zu.</p>
      {allowed && me && me.join === 'queued' && <p>✅ Du spielst ab der nächsten Runde mit.</p>}
      {allowed && me && me.join === 'asking' && (
        <p>
          🙋 Angefragt …{' '}
          <button type="button" onClick={() => send({ type: 'cancelAskToJoin' })}>
            Zurückziehen
          </button>
        </p>
      )}
      {allowed && me && !me.join && (
        <button type="button" onClick={() => send({ type: 'askToJoin' })}>
          🙋 Ab der nächsten Runde mitspielen
        </button>
      )}
    </div>
  );
}
