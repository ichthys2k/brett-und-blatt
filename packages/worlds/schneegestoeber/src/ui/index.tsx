import { serializePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { createWorldVrStore } from '@brett-und-blatt/welt3d/light';
import type { PeopleBandProps, WorldMenuItem } from '@brett-und-blatt/hud';
import { KnsButton, KnsChoiceRow, KnsPage, KnsSection, type SoundName } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { MAPS, MAP_IDS, MAP_NOTES, REGIONS, isMutschelbach, mapById, type MapId } from '../karten';
import { stage, type Lage } from '../lagen';
import { meta } from '../meta';
import { sectionOf } from '../map';
import { SQUAD_CHOICES, coopPeople, fitSlots, mapFor, modeOf, planOf, slotsFor, slotsOf, withMode, type Ack, type RoundSetup } from '../net';
import { Predictor } from '../predict';
import { isKessel, isSeries } from '../modi';
import { MODES, MODE_IDS, isMode, modeTune, type ModeId } from '../tuning';
import type { BotLevelId, SquadSize } from '../types';
import type { SquadView } from '../view';
import { Controller } from './controller';
import { mapReady } from './laden';
import { Play } from './Play';
import { ClientStore } from './store';
import { useRound, type RoundConnection, type RoundRoomInfo } from './useRound';
import './schneegestoeber.css';

/* Schneeball Royale in der Web-App: Aufstellung (Squad-Größe, Bots, Plätze, Raum), dann die Runde in 3D. */

export interface SnowViewProps {
  playerFigure: FigureSpec;
  code?: string;
  /** Spielart aus dem Link (`?spielart=arena`), mit der die Aufstellung beginnt. */
  mode?: string | undefined;
  /** Vorgewählte Karte aus dem Link (`?karte=mutschelbach`). */
  karte?: string | undefined;
  roomState?: RoundRoomInfo | null;
  connection?: RoundConnection | null;
  iceServerUrl?: string | null;
  iceProof?: { room: string; token: string } | undefined;
  forceFallback?: boolean;
  onBack: () => void;
  people?: PeopleBandProps;
  menuExtra?: WorldMenuItem[];
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
  onSoundLoop?: (name: SoundName, volume: number) => void;
  onSoundPreload?: (names: readonly SoundName[]) => void;
  onGameEvent?: (name: string) => void;
  overlayOpen?: boolean;
}

const SQUAD_NAMES: Record<Exclude<SquadSize, 8>, string> = { 1: 'Allein', 2: 'Zu zweit', 4: 'Zu viert' };
const BOT_NAMES: Record<BotLevelId, string> = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };

export function SnowView(props: SnowViewProps) {
  const { connection = null, roomState = null, onBack, playerFigure } = props;
  const shell = useRef<HTMLDivElement>(null);
  const store = useMemo(() => new ClientStore(), []);
  const controller = useMemo(() => new Controller(store), [store]);
  const vr = useMemo(() => createWorldVrStore(), []);
  const figureText = useMemo(() => serializePlayerFigure(playerFigure), [playerFigure]);
  const onFrame = useCallback((view: SquadView, me: number, _round: number, ack?: Ack) => store.apply(view, me, ack), [store]);
  const round = useRound({
    connection,
    roomState,
    iceServerUrl: props.iceServerUrl ?? null,
    iceProof: props.iceProof,
    forceFallback: props.forceFallback ?? false,
    localName: 'Du',
    figure: figureText,
    firstMode: isMode(props.mode) ? props.mode : undefined,
    firstMap: MAP_IDS.find((id) => id === props.karte),
    takeInput: () => controller.take(),
    onFrame,
    onSent: (n) => store.predictor?.sent(n),
  });
  const { lobby } = round;
  store.held = () => controller.held();
  // Gäste rechnen die eigene Bewegung voraus; die Leitung hat keine Verzögerung.
  useEffect(() => {
    store.predictor = round.online && !round.isHost ? new Predictor() : null;
  }, [store, round.online, round.isHost]);
  const people = useRef(props.people);
  people.current = props.people;
  // Die Kennung im Leuteband trägt ein Präfix vor der Mitgliedskennung.
  store.hidden = (member) => Boolean(people.current?.people.some((p) => p.hidden && p.id.endsWith(member)));
  const map = mapFor(lobby.setup);
  const running = lobby.phase === 'run' && mapReady(map);
  const me = lobby.roster.find((r) => r.id === round.me);
  // Jede Runde hängt die Szene neu ein. Mit der Brille nicht: Mit der Szene endete die Sitzung.
  const playKey = useRef(lobby.round);
  const seenRound = useRef(lobby.round);
  if (seenRound.current !== lobby.round) {
    seenRound.current = lobby.round;
    if (!vr.presenting) playKey.current = lobby.round;
  }

  // Neue Runde oder zurück in die Aufstellung: Zwischenspeicher und Schalter leeren.
  useEffect(() => {
    store.reset();
    controller.packing = controller.thawing = false;
    controller.target = null;
    controller.pitch = 0;
  }, [lobby.round, lobby.phase, store, controller]);

  const gameEvent = useRef(props.onGameEvent);
  gameEvent.current = props.onGameEvent;
  useEffect(() => {
    if (running) gameEvent.current?.('round');
  }, [running, lobby.round]);

  // Szenenbaum für Agenten und Proben, dazu Zugriff auf die Runde für Bildschirmfotos.
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    const context = () => {
      const view = store.view;
      const own = view?.own.find((f) => f.id === store.me);
      return {
        worldId: meta.id,
        camera: 'third',
        tick: view?.tick ?? 0,
        player: own ? { pos: [own.x, own.y, own.z], vel: [0, 0, 0], grounded: own.state === 'up', clip: own.state, score: own.hits } : null,
        nearbyObjects: (view?.items ?? []).slice(0, 12).map((i) => ({ id: `fund-${i.id}`, kind: 'collectible', pos: [i.x, 0, i.z], dist: own ? Math.hypot(i.x - own.x, i.z - own.z) : 0 })),
      };
    };
    w.__worldContext = context;
    w.__schneegestoeber = {
      hostRef: round.hostRef,
      store,
      controller,
      /** Zeichenaufrufe und Dreiecke des letzten Bilds. */
      leistung: () => (store.render ? { calls: store.render.calls, triangles: store.render.triangles } : null),
      /** Für Vorschaubilder: `seconds` vorspulen, dabei spielen Bots alle Figuren. */
      demo: (seconds: number) => round.hostRef.current?.fastForward(seconds),
      /** Testlage herstellen (`LAGEN` in `src/lagen.ts`), nur bei der Raumleitung. */
      lage: (name: Lage) => (round.hostRef.current && store.me >= 0 ? stage(round.hostRef.current.state, store.me, name) : null),
    };
    return () => {
      if (w.__worldContext === context) delete w.__worldContext;
      delete w.__schneegestoeber;
    };
  }, [store, controller, round.hostRef]);

  const roomItems: WorldMenuItem[] = !props.code
    ? [
        ...(props.onCreateRoom ? [{ id: 'create-room', label: props.roomBusy ? 'Erstelle …' : 'Online-Tisch', disabled: props.roomBusy ?? false, onSelect: props.onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
        ...(props.onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: props.onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
      ]
    : [
        { id: 'room-code', label: 'Tischcode', value: props.code },
        ...(props.onCopyRoom ? [{ id: 'copy-room', label: props.copied ? 'Kopiert!' : 'Link kopieren', onSelect: props.onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' as const } }] : []),
        ...(props.onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: props.onLeaveRoom, attrs: { 'data-action': 'leave-room' as const } }] : []),
      ];

  const set = (patch: Partial<RoundSetup>) => round.setSetup({ ...lobby.setup, ...patch });
  const mode = modeOf(lobby.setup);
  const coop = mode === 'koop';
  const arena = isKessel(mode);
  const plan = planOf(lobby.setup, lobby.roster.length);
  const squads = Math.ceil(plan.slots / plan.squadSize);
  const teamSquads = Math.ceil(plan.people / plan.squadSize);
  // Bietet die Karte bei dieser Squad-Größe weniger Platzzahlen an, stehen nur die möglichen zur Wahl; die gewünschte bleibt gemerkt.
  const slotChoices = slotsFor(map, plan.squadSize);
  const slots = fitSlots(map, lobby.setup.slots, plan.squadSize);
  const note = MAP_NOTES[map.id as MapId];
  const mates = teamSquads * plan.squadSize - plan.people;

  return (
    <div className="sng-shell" ref={shell} data-world-stage={meta.id} data-phase={lobby.phase} data-mode={mode}>
      {running ? (
        <Play
          map={map}
          key={playKey.current}
          round={lobby.round}
          vr={vr}
          store={store}
          controller={controller}
          shell={shell}
          roster={lobby.roster}
          seed={lobby.seed}
          figure={playerFigure}
          isHost={round.isHost}
          onAgain={round.start}
          onLobby={round.toLobby}
          onBack={onBack}
          onPause={round.setPaused}
          roomItems={roomItems}
          menuExtra={props.menuExtra ?? []}
          people={props.people}
          overlayOpen={props.overlayOpen ?? false}
          onSound={props.onSound}
          onSoundLoop={props.onSoundLoop}
          onSoundPreload={props.onSoundPreload}
        />
      ) : (
        <div className="sng-lobby">
          <KnsPage
            title="Schneeball Royale"
            actions={
              <KnsButton onClick={onBack} data-hud-world-back="">
                Zurück
              </KnsButton>
            }
          >
            <KnsSection title="Worum geht es?">
              {mode === 'frost' && <p className="sng-text">Zwei Teams im Schneekessel: Wer getroffen wird, bis keine Wärme mehr da ist, wird zum Schneemann und bleibt es, bis jemand aus dem eigenen Team auftaut. Sind alle eines Teams eingeschneit, geht der Durchgang an das andere. Drei Durchgänge gewinnen.</p>}
              {mode === 'vorrat' && <p className="sng-text">Ein Treffer schneit ein, nach ein paar Sekunden geht es weiter. Du trägst höchstens drei Schneebälle und füllst nur an den Schneehaufen mit den blauen Ringen nach. Wer einen Ball fängt, hat den Beutel wieder voll. Jedes Einschneien ist ein Punkt.</p>}
              {mode === 'voelkerball' && <p className="sng-text">Völkerball mit Schneebällen: Ein Bach trennt die Teams, hinüber darf niemand. Wer getroffen wird, geht hinter das Feld der anderen und wirft von dort weiter. Triffst du von außen, darfst du zurück. Wer einen Ball fängt, bleibt drin. Ein Durchgang ist gewonnen, wenn das andere Feld leer ist. Drei Durchgänge gewinnen.</p>}
              {mode === 'arena' && <p className="sng-text">Schneeballschlacht im Schneekessel: Wer andere einschneit, sammelt Punkte. Eingeschneite stehen nach ein paar Sekunden an einer anderen Stelle wieder auf. In den Häusern, auf der Burg und auf den Hügeln liegt Ausrüstung.</p>}
              {!arena && <p className="sng-text">Aus dem Luftschiff abspringen, Ausrüstung suchen und als letztes Squad warm bleiben. Getroffene Figuren werden zu Schneemännern und können aufgetaut werden. Niemand wird verletzt.</p>}
              <p className="sng-hint">Mit Bots, solange Plätze frei sind. Es wird nichts gespeichert und nirgends festgehalten, wer wen getroffen hat.</p>
            </KnsSection>
            <KnsSection title="Runde">
              <KnsChoiceRow label="Spielart" hint={modeTune(mode).hint} mode="inline" disabled={!round.isHost} value={mode} choices={MODE_IDS.map((id) => ({ value: id, label: MODES[id].name }))} onChange={(v) => round.setSetup(withMode(lobby.setup, v as ModeId))} />
              {arena && !isSeries(mode) && <KnsChoiceRow label="Teams" mode="inline" disabled={!round.isHost} value={lobby.setup.squadSize === 1 ? '1' : '4'} choices={[{ value: '1', label: 'Jeder für sich' }, { value: '4', label: 'Zwei Teams' }]} onChange={(v) => set({ squadSize: Number(v) as SquadSize })} />}
              {!arena && <KnsChoiceRow label="Karte" mode="inline" disabled={!round.isHost} value={isMutschelbach(map.id) ? REGIONS[0].id : map.id} choices={MAPS.filter((m) => !isMutschelbach(m.id) || m.id === REGIONS[0].id).map((m) => ({ value: m.id, label: m.name ?? m.id }))} onChange={(v) => set({ map: v as MapId, slots: fitSlots(mapById(v), lobby.setup.slots) })} />}
              {!arena && isMutschelbach(map.id) && <KnsChoiceRow label="Gebiet" mode="inline" disabled={!round.isHost} value={map.id} choices={REGIONS.map((r) => ({ value: r.id, label: r.label }))} onChange={(v) => set({ map: v as MapId, slots: fitSlots(mapById(v), lobby.setup.slots) })} />}
              {!coop && !arena && <KnsChoiceRow label="Squad-Größe" mode="inline" disabled={!round.isHost} value={String(lobby.setup.squadSize)} choices={SQUAD_CHOICES.map((n) => ({ value: String(n), label: SQUAD_NAMES[n as keyof typeof SQUAD_NAMES] }))} onChange={(v) => set({ squadSize: Number(v) as SquadSize })} />}
              <KnsChoiceRow label={coop ? 'Bot-Squads' : 'Bots'} mode="inline" disabled={!round.isHost} value={lobby.setup.botLevel} choices={(Object.keys(BOT_NAMES) as BotLevelId[]).map((id) => ({ value: id, label: BOT_NAMES[id] }))} onChange={(botLevel) => set({ botLevel })} />
              <KnsChoiceRow label="Plätze" mode="inline" disabled={!round.isHost} hint={slotChoices.length < slotsOf(map).length ? `Zu viert braucht es auf dieser Karte mindestens ${slotChoices[0]} Plätze, damit genug Squads dabei sind.` : undefined} value={String(slots)} choices={slotChoices.map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => set({ slots: Number(v) as RoundSetup['slots'] })} />
              {coop && (
                <p className="sng-hint">
                  Dein Team: {plan.people === 1 ? '1 Mensch' : `${plan.people} Menschen`}{mates > 0 ? ` und ${mates} ${mates === 1 ? 'Bot-Mitglied' : 'Bot-Mitglieder'}` : ''} gegen {squads - teamSquads} Bot-Squads zu viert.
                  {plan.slots > slots ? ` Für so viele braucht es ${plan.slots} Plätze.` : ''}
                  {lobby.roster.length > coopPeople(map) ? ` Höchstens ${coopPeople(map)} spielen mit, die übrigen schauen zu.` : ''}
                </p>
              )}
              {!coop && <p className="sng-hint">{arena && squads === 2 ? `Zwei Teams zu ${plan.squadSize === 4 ? 'viert' : 'acht'}` : `${squads} ${lobby.setup.squadSize === 1 ? 'Spieler' : 'Squads'}`}. Freie Plätze spielen Bots.{lobby.roster.length > plan.slots ? ` Am Tisch sind ${lobby.roster.length}: Wer keinen Platz mehr hat, schaut zu.` : ''}</p>}
              {note && <p className="sng-hint">{note.text((sectionOf(map, mode, plan.slots).size / 1000).toLocaleString('de-DE'))} {note.source}.</p>}
            </KnsSection>
            <KnsSection title={round.online ? `Am Tisch (${lobby.roster.length})` : 'Allein am Gerät'}>
              <ul className="sng-roster sng-text">
                {lobby.roster.map((r, i) => (
                  <li key={r.id}>
                    {r.name}
                    {r.id === round.me && r.name !== 'Du' ? ' (du)' : ''}
                    {plan.squadSize > 1 && i < plan.people ? arena ? ` – Team ${(i % 2) + 1}` : ` – ${coop ? 'Team, ' : ''}Squad ${Math.floor(i / plan.squadSize) + 1}` : ''}
                  </li>
                ))}
              </ul>
              <div className="sng-row">
                {!props.code && props.onCreateRoom && <KnsButton data-action="create-room" onClick={props.onCreateRoom} disabled={props.roomBusy ?? false}>Online-Tisch</KnsButton>}
                {!props.code && props.onJoinRoom && <KnsButton data-action="join-room" onClick={props.onJoinRoom}>Beitreten</KnsButton>}
                {props.code && <span className="sng-code">Tischcode <b>{props.code}</b></span>}
                {props.code && props.onCopyRoom && <KnsButton data-action="copy-room" onClick={props.onCopyRoom}>{props.copied ? 'Kopiert!' : 'Link kopieren'}</KnsButton>}
                {props.code && props.onLeaveRoom && <KnsButton data-action="leave-room" onClick={props.onLeaveRoom}>Tisch verlassen</KnsButton>}
              </div>
            </KnsSection>
            <div className="sng-row">
              {round.isHost ? (
                <KnsButton variant="primary" data-action="start-round" disabled={!round.ready || round.mapState !== 'ready' || (round.online && !me)} onClick={round.start}>
                  {round.mapState === 'loading' ? 'Karte lädt …' : 'Los geht’s'}
                </KnsButton>
              ) : (
                <p role="status">{round.mapState === 'loading' ? 'Karte lädt …' : round.ready ? 'Die Tischleitung startet die Runde.' : 'Verbinde …'}</p>
              )}
              {round.mapState === 'failed' && <p role="alert">Die Karte ließ sich nicht laden. Prüfe die Verbindung und lade die Seite neu, oder wähle die Graukarte.</p>}
            </div>
          </KnsPage>
        </div>
      )}
    </div>
  );
}

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = SnowView;
