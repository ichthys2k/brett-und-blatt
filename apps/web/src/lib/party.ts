/**
 * Party-Dienst (#1876): hält die Verbindung zur Party, den Sprachchat und den gemeinsamen Spielwechsel. Er liegt
 * über dem Router (kein React-Bauteil, nur ein Modul mit Zustand), darum bleibt die Stimme bei jedem
 * Seiten- und Spielwechsel bestehen. Spielräume kennen die Party nicht.
 */
import { parseServerMessage } from './serverMessage';
import { PARTY_MAX_MEMBERS, type PartyEmote, type PartyMember, type PartyServerMessage, type PartyView } from '@brett-und-blatt/online';
import { RtcMesh, VoiceChat, peerWishes, type VoiceState } from '@brett-und-blatt/rtc';
import { useSyncExternalStore } from 'react';
import { createRoom, GAME_SERVER } from './online';
import { figureForRoom } from './profilePicture';
import { setPendingRoomGame } from './pendingRoomGame';
import { ACTIVE_PASS_KEY, passBook } from './passes';
import { onPassLeft } from './passLeave';
import { partyFollow, partyHref, partyZiel, inDerStadt } from './partyFollow';
import { setReloadHold } from './reloadHold';
import { navigate, paths } from './router';
import { LOBBY_WORLD_ID } from './worlds';
import { storage } from './storage';

export type PartyStatus = 'none' | 'connecting' | 'open' | 'gone' | 'full' | 'kicked';

export interface PartyState {
  code: string | null;
  status: PartyStatus;
  view: PartyView | null;
  error: string | null;
  voice: VoiceState;
  /** Nach einem Neuladen ging das Mikrofon von selbst wieder an: Das wird sichtbar gesagt, bis man es wegklickt. */
  voiceResumed: boolean;
  /** Letzte Geste auf der Bühne; `n` zählt hoch, damit dieselbe Geste erneut spielt. */
  emote: { from: string; emote: string; n: number } | null;
}

const CODE_KEY = 'brett-und-blatt:party';
const KEY_KEY = 'brett-und-blatt:party-schluessel';
/** Nur für diesen Tab (sessionStorage): Das Mikrofon war in dieser Party an und kommt nach einem Neuladen wieder. */
const VOICE_KEY = 'brett-und-blatt:party-stimme';
/** TURN-Zugangsdaten gelten zwei Stunden; eine lange Party holt vorher neue. */
const ICE_REFRESH_MS = 90 * 60_000;
/** Verzögerung, mit der die anderen dem Gehen der Leitung folgen: Die Leitung soll zuerst im Raum sein und dort die Leitung werden. */
const FOLLOW_DELAY_MS = 1500;
const NO_VOICE: VoiceState = { joined: false, muted: false, silenced: [], speaking: [], error: null };

function readItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeItem(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt: die Party gilt dann nur bis zum Neuladen.
  }
}

function readVoiceWish(code: string): { muted: boolean } | null {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(VOICE_KEY) ?? 'null') as { code?: string; muted?: boolean } | null;
    return saved?.code === code ? { muted: saved.muted === true } : null;
  } catch {
    return null;
  }
}
function writeVoiceWish(wish: { code: string; muted: boolean } | null): void {
  try {
    if (wish) window.sessionStorage.setItem(VOICE_KEY, JSON.stringify(wish));
    else window.sessionStorage.removeItem(VOICE_KEY);
  } catch {
    // Speicher gesperrt: nach einem Neuladen schaltet man das Mikrofon selbst wieder ein.
  }
}

let memoryKey: string | null = null;
/** Eigene Kennung für Partys; getrennt von der Gerätekennung der Spielräume. */
function partyKey(): string {
  const saved = readItem(KEY_KEY);
  if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
  memoryKey ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  writeItem(KEY_KEY, memoryKey);
  return memoryKey;
}

class PartyService {
  state: PartyState = { code: null, status: 'none', view: null, error: null, voice: NO_VOICE, voiceResumed: false, emote: null };
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private retries = 0;
  private retryTimer: number | undefined;
  private mesh: RtcMesh | null = null;
  private voice: VoiceChat | null = null;
  private stopVoiceWatch: (() => void) | null = null;
  private lastRoom: string | null = null;
  /** Neu verbunden: Der Server weiß nichts mehr vom Mikrofon und muss es wieder erfahren. */
  private announceVoiceNext = false;
  private iceTimer: number | undefined;
  /** Pass, zu dem diese Party gehört (`null`: noch keiner eingetragen). Nach einem Wechsel liegt unter den Schlüsseln die Party eines anderen Passes. */
  private owner: string | null = null;
  /** Dieses Fenster wechselt gerade den Pass und lädt gleich neu. */
  private left = false;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getState = (): PartyState => this.state;

  private set(change: Partial<PartyState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private hiddenAt: number | null = null;

  /**
   * Handys pausieren das Mikrofon, wenn die Seite im Hintergrund war (#1880): Beim Zurückkommen nach mehr als fünf
   * Sekunden wird es neu geholt, die Party selbst bleibt bestehen.
   */
  private onVisible = (): void => {
    if (document.visibilityState === 'hidden') {
      this.hiddenAt = Date.now();
      return;
    }
    const away = this.hiddenAt === null ? 0 : Date.now() - this.hiddenAt;
    this.hiddenAt = null;
    if (away < 5000 || !this.voice?.getState().joined || !window.matchMedia?.('(pointer: coarse)').matches) return;
    const voice = this.voice;
    const muted = voice.getState().muted;
    voice.leave();
    void voice.join().then(() => voice.setMuted(muted));
  };

  private ownsStorage(): boolean {
    if (this.left) return false;
    this.owner ??= passBook.activeId();
    return this.owner === passBook.activeId();
  }
  private rememberCode(code: string | null): void {
    if (this.ownsStorage()) writeItem(CODE_KEY, code);
  }

  /**
   * Der Pass hat gewechselt: Die Verbindung geht zu, gemerkt bleibt die Party beim vorigen Pass und wird wieder aufgenommen, sobald er
   * zurückkommt. `gone`: Der vorige Pass verschwindet vom Gerät (Gast, entfernt) – dann verlässt er die Party auch.
   */
  passLeft(gone: boolean, reloading = true): void {
    if (gone) this.send({ type: 'leave' });
    this.left = reloading;
    this.owner = null;
    memoryKey = null;
    this.close();
    // Der Mikrofonwunsch gilt je Tab und nennt nur die Party; der nächste Pass kann in derselben sein.
    writeVoiceWish(null);
    this.set({ code: null, status: 'none', view: null, error: null, voice: NO_VOICE });
  }

  /** Ein anderer Reiter hat den Pass gewechselt. */
  private onStorage = (event: StorageEvent): void => {
    if (event.key === ACTIVE_PASS_KEY && this.state.code && !this.ownsStorage()) this.passLeft(false, false);
  };

  /** Beim Start der App: die Party vom letzten Mal wieder aufnehmen. */
  restore(): void {
    window.addEventListener('storage', this.onStorage);
    const code = readItem(CODE_KEY);
    document.addEventListener('visibilitychange', this.onVisible);
    if (code && GAME_SERVER && !this.state.code) this.join(code);
  }

  async create(): Promise<string> {
    const response = await fetch(`${GAME_SERVER}/parties`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) throw new Error(String(response.status));
    const { code } = (await response.json()) as { code: string };
    this.join(code);
    return code;
  }

  /** Party, in der man ist oder die nach dem Start wieder aufgenommen wird. */
  savedCode(): string | null {
    return this.state.code ?? readItem(CODE_KEY);
  }

  join(code: string): void {
    if (!GAME_SERVER || this.left) return;
    this.close();
    this.owner = passBook.activeId();
    writeItem(CODE_KEY, code);
    this.retries = 0;
    this.lastRoom = null;
    this.set({ code, status: 'connecting', view: null, error: null });
    this.connect();
  }

  /** Die Party verlassen: Sprache aus, Verbindung zu, nichts bleibt gemerkt. */
  leave(): void {
    this.send({ type: 'leave' });
    this.close();
    this.rememberCode(null);
    writeVoiceWish(null);
    this.set({ code: null, status: 'none', view: null, error: null, voice: NO_VOICE });
  }

  private close(): void {
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.iceTimer);
    setReloadHold('party', false);
    if (this.state.voiceResumed) this.set({ voiceResumed: false });
    this.stopVoiceWatch?.();
    this.stopVoiceWatch = null;
    this.voice?.dispose();
    this.mesh?.close();
    this.voice = null;
    this.mesh = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  send(message: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  private connect(): void {
    const code = this.state.code;
    if (!code || !GAME_SERVER) return;
    if (!this.ownsStorage()) {
      this.passLeft(false, this.left);
      return;
    }
    const ws = new WebSocket(`${GAME_SERVER.replace(/^http/, 'ws')}/parties/${encodeURIComponent(code)}`);
    this.ws = ws;
    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.retries = 0;
      this.announceVoiceNext = true;
      const profile = storage.loadProfile();
      ws.send(JSON.stringify({ type: 'hello', key: partyKey(), name: profile?.name || 'Gast', avatar: profile?.avatar ?? '', ...(figureForRoom() ? { figure: figureForRoom() } : {}) }));
    };
    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const message = parseServerMessage<PartyServerMessage>(event.data);
      if (message) this.receive(message);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.state.status === 'full' || this.state.status === 'kicked') return;
      if (!opened) {
        void fetch(`${GAME_SERVER}/parties/${encodeURIComponent(code)}`).then(
          async (response) => {
            const exists = response.ok && ((await response.json()) as { exists?: boolean }).exists;
            if (this.state.code !== code) return;
            if (exists) this.retry();
            else this.gone();
          },
          () => this.retry(),
        );
        return;
      }
      this.retry();
    };
  }

  private gone(): void {
    this.close();
    this.rememberCode(null);
    writeVoiceWish(null);
    this.set({ status: 'gone', view: null, voice: NO_VOICE });
  }

  private retry(): void {
    if (!this.state.code) return;
    this.set({ status: 'connecting' });
    const delay = Math.min(15_000, 1000 * 2 ** this.retries++);
    this.retryTimer = window.setTimeout(() => this.connect(), delay);
  }

  private receive(message: PartyServerMessage): void {
    if (message.type === 'rtc') {
      void this.mesh?.handle(message.from, message.signal);
      return;
    }
    if (message.type === 'emote') {
      this.set({ emote: { from: message.from, emote: message.emote, n: (this.state.emote?.n ?? 0) + 1 } });
      return;
    }
    if (message.type === 'error') {
      if (message.fatal) {
        const kicked = !message.message.includes('voll');
        this.close();
        this.rememberCode(null);
        writeVoiceWish(null);
        this.set({ status: kicked ? 'kicked' : 'full', error: message.message, view: null, voice: NO_VOICE });
      } else this.set({ error: message.message });
      return;
    }
    if (message.type === 'go') {
      const view = this.state.view;
      // Die Leitung ist schon im Raum (sie hat ihn angelegt); alle anderen folgen kurz danach.
      if (view && view.you !== view.leader) {
        const href = partyHref(message.world, message.room);
        // Steht man gerade in der Stadt, entscheidet man selbst, ob man mitkommt (Paket D1, #2161); sonst folgt die Party still wie bisher.
        if (inDerStadt(window.location.hash, LOBBY_WORLD_ID)) {
          window.setTimeout(() => partyFollow.set({ href, ankunft: message.world ? `portal-${message.world}` : null, ziel: partyZiel(message.world) }), FOLLOW_DELAY_MS);
        } else window.setTimeout(() => navigate(href), FOLLOW_DELAY_MS);
      }
      return;
    }
    this.ensureVoice(message);
    this.set({ status: 'open', view: message, error: null });
    this.syncPeers();
    if (this.announceVoiceNext) {
      this.announceVoiceNext = false;
      this.resumeVoice(message);
    }
    this.followStage(message);
  }

  /**
   * Erste Ansicht nach dem (Wieder-)Verbinden: Wer das Mikrofon noch an hat, meldet sich neu an (sonst hörte ihn nach
   * einem Verbindungsabriss niemand mehr); nach einem Neuladen geht es wieder an, wenn es in diesem Tab an war.
   */
  private resumeVoice(view: PartyView): void {
    const voice = this.voice;
    if (!voice) return;
    const mine = view.members.find((m) => m.id === view.you);
    const blocked = view.quiet === true || mine?.voiceMuted === true;
    if (voice.getState().joined) {
      if (!blocked) this.send({ type: 'voice', on: true });
      return;
    }
    // Noch ein Eintrag aus der alten Seite: erst abmelden, damit die anderen die Verbindung neu aufbauen.
    if (mine?.voice) this.send({ type: 'voice', on: false });
    const wish = readVoiceWish(view.code);
    if (!wish) return;
    if (blocked) writeVoiceWish(null);
    else
      void voice.join({ muted: wish.muted }).then(() => {
        if (this.voice === voice && voice.getState().joined) this.set({ voiceResumed: true });
      });
  }

  /** Kommt die Party zurück auf die Bühne, wer noch im Spielraum steht, geht mit. */
  private followStage(view: PartyView): void {
    const previous = this.lastRoom;
    this.lastRoom = view.room;
    if (previous && !view.room && window.location.hash.includes(encodeURIComponent(previous))) navigate(paths.party);
  }

  private ensureVoice(view: PartyView): void {
    if (this.mesh) return;
    const send = (message: unknown) => this.send(message);
    const mesh = new RtcMesh(send, view.you, { onAudio: (from, stream) => this.voice?.remoteAudio(from, stream) });
    const voice = new VoiceChat(mesh, view.you, (on) => this.send({ type: 'voice', on }));
    const loadIce = () => void mesh.loadIceServers(GAME_SERVER!, { room: view.code, token: partyKey(), party: true });
    loadIce();
    this.iceTimer = window.setInterval(loadIce, ICE_REFRESH_MS);
    this.mesh = mesh;
    this.voice = voice;
    this.stopVoiceWatch = voice.subscribe(() => {
      const state = voice.getState();
      setReloadHold('party', state.joined);
      if (state.joined) writeVoiceWish({ code: view.code, muted: state.muted });
      this.set({ voice: state, ...(state.joined ? {} : { voiceResumed: false }) });
      this.syncPeers();
    });
  }

  private syncPeers(): void {
    const view = this.state.view;
    if (!view || !this.mesh || !this.voice) return;
    const mine = view.members.find((m) => m.id === view.you);
    // Wer gemeldet wurde, ist stumm, bis die Leitung freigibt.
    if ((mine?.voiceMuted || view.quiet) && this.voice.getState().joined) {
      writeVoiceWish(null);
      this.voice.stopByRoom();
    }
    this.mesh.setPeers(peerWishes(view.members, view.you, false, this.voice.getState().joined));
  }

  // --- Sprache ---------------------------------------------------------------------------------------------------

  joinVoice(): void {
    void this.voice?.join();
  }
  leaveVoice(): void {
    writeVoiceWish(null);
    this.voice?.leave();
  }
  dismissVoiceResumed(): void {
    this.set({ voiceResumed: false });
  }
  setMuted(muted: boolean): void {
    this.voice?.setMuted(muted);
  }
  silence(id: string, silenced: boolean): void {
    this.voice?.silence(id, silenced);
  }
  report(member: string): void {
    this.send({ type: 'reportVoice', member });
  }
  release(member: string): void {
    this.send({ type: 'releaseVoice', member });
  }
  /** Eigener Schlüssel in der Party: weist dem Schwarzen Brett nach, dass man sie leitet. */
  memberKey(): string {
    return partyKey();
  }
  /** Nur die Leitung: Ruhemodus ein oder aus (#1880). */
  setQuiet(on: boolean): void {
    this.send({ type: 'quiet', on });
  }
  /** „Bereit“ ein oder aus (Zeichen über der Figur). */
  setReady(on: boolean): void {
    this.send({ type: 'ready', on });
  }
  /** Eine feste Geste für alle auf der Bühne. */
  emote(emote: PartyEmote): void {
    this.send({ type: 'emote', emote });
  }
  /** Nur die Leitung: das Spiel der Party wählen (oder mit `null` wieder freigeben). */
  pick(game: string | null): void {
    const view = this.state.view;
    if (!view || view.you !== view.leader) return;
    this.send({ type: 'pick', game });
  }
  kick(member: string): void {
    this.send({ type: 'kick', member });
  }

  // --- Spielwechsel ----------------------------------------------------------------------------------------------

  /** Nur die Leitung: einen privaten Spielraum anlegen, selbst hineingehen, die Party folgt. */
  async go(gameOverride?: string): Promise<void> {
    const view = this.state.view;
    if (!view || view.you !== view.leader) return;
    // Partys haben keinen eigenen Namen; der Beamer nennt sie nach der Leitung (#1971).
    const room = await createRoom({ isPublic: false, partyName: view.members.find((m) => m.id === view.leader || m.leader)?.name, ...this.roomOption() });
    // Das gewählte Spiel (Bühne) ist im Raum schon eingestellt; dort ändern kann es die Leitung weiter.
    const game = gameOverride ?? view.game;
    if (game) setPendingRoomGame(room, game);
    this.send({ type: 'go', room });
    navigate(paths.room(room));
  }

  /** Angabe für `createRoom`: Leitet man gerade eine Party, gehört der private Raum zu ihr, und ihre Mitglieder klopfen nicht an. */
  roomOption(): { party?: string } {
    return this.state.code && this.leads() ? { party: this.state.code } : {};
  }

  /**
   * Nur die Leitung: einen Raum melden, den sie schon angelegt hat und in dem sie ist (etwa einen privaten
   * 3D-Welt-Raum, #1879); die Party folgt. Öffentliche Räume meldet niemand: dorthin geht die Party nicht mit.
   */
  announce(room: string, world?: string): void {
    const view = this.state.view;
    if (!view || view.you !== view.leader) return;
    this.send({ type: 'go', room, ...(world ? { world } : {}) });
  }

  /** Ist man gerade Leitung einer Party? Dann soll ein neu angelegter privater Raum die Party mitnehmen. */
  leads(): boolean {
    const view = this.state.view;
    return this.state.status === 'open' && view !== null && view.you === view.leader;
  }

  /** Nur die Leitung: zurück zur Bühne, alle im Spielraum gehen mit. */
  stage(): void {
    this.send({ type: 'stage' });
  }
}

export const party = new PartyService();
onPassLeft((gone) => party.passLeft(gone));

export function usePartyState(): PartyState {
  return useSyncExternalStore(party.subscribe, party.getState);
}

export const PARTY_SIZE = PARTY_MAX_MEMBERS;
export type { PartyMember };

/** Ist das der Raum, in dem die eigene, dauerhaft stille Party spielt? Dann bietet auch er keine Sprache an. */
export function silentPartyRoom(state: PartyState, code: string | null, party?: string): boolean {
  return state.view?.silent === true && code !== null && (state.view.room === code || (party !== undefined && party === state.code));
}

/**
 * Reicht der Party-Sprachchat für diesen Raum? Ja, wenn es der Raum der eigenen Party ist, das Party-Mikrofon an ist
 * und niemand mehr darin sitzt als in der Party. Ein zweites Mikrofon im Raum brächte jede Stimme doppelt.
 */
export function partyVoiceCovers(state: PartyState, room: { party?: string; members: readonly { connected: boolean }[] } | null | undefined): boolean {
  if (!room?.party || room.party !== state.code || !state.voice.joined || !state.view) return false;
  return room.members.filter((m) => m.connected).length <= state.view.members.filter((m) => m.connected).length;
}
