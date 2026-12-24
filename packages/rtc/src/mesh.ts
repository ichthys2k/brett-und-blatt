/**
 * Direkte Verbindungen zwischen Geräten im selben Raum (WebRTC, #351, #352). Der Spieleserver
 * vermittelt nur (`rtc`-Nachrichten); Stimme und Kopf-/Handpositionen laufen von Gerät zu Gerät.
 *
 * Je Paar gibt es genau eine Verbindung. Darin:
 * - ein Datenkanal „pose“ (ausgehandelt, Kennung 0), wenn beide Seiten Brillen sind;
 * - daneben ein verlässlicher, geordneter Kanal „ereignis“ (Kennung 1) für Dinge, die ankommen
 *   müssen, etwa die letzte Lage eines geworfenen Würfels (#1121);
 * - eine Tonspur, wenn beide Seiten beim Sprachchat mitmachen.
 * Neu verhandelt wird nach dem Muster „perfect negotiation“: Die Seite mit der größeren
 * Mitglieds-Kennung ist „höflich“ und gibt bei gleichzeitigen Angeboten nach.
 */
import type { ClientMessage, RtcSignal } from '@brett-und-blatt/online';

export interface PeerWish {
  id: string;
  /** Datenkanal für Kopf und Hände (beide Seiten Brille). */
  data: boolean;
  /** Tonspur (beide Seiten im Sprachchat). */
  audio: boolean;
}

export interface RtcMeshEvents {
  /** Text auf dem Datenkanal einer anderen Brille. */
  onData?(from: string, text: string): void;
  /** Text auf dem verlässlichen Kanal „ereignis“ (#1121). */
  onEvent?(from: string, text: string): void;
  /** Der Kanal „ereignis“ zu dieser Brille ist offen (etwa, um Nachzüglern den Stand zu schicken). */
  onOpen?(id: string): void;
  /** Ton eines anderen Geräts kommt an (oder ist weg: null). */
  onAudio?(from: string, stream: MediaStream | null): void;
}

interface Peer {
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  channel: RTCDataChannel | null;
  /** Verlässlicher Kanal „ereignis“ (#1121). */
  reliable: RTCDataChannel | null;
  audioSender: RTCRtpSender | null;
  wish: PeerWish;
  started: number;
  pending: RTCIceCandidateInit[];
  /** Kandidaten stecken gerade in der nächsten Beschreibung und gehen nicht einzeln hinaus. */
  bundling: boolean;
}

/** So lange (ms) wartet die höfliche Seite beim Erstaufbau einer Tonverbindung auf das Angebot der anderen. */
export const POLITE_OFFER_MS = 2_000;

/** So lange (ms) wird ein zu früh eingetroffenes Signal aufgehoben. */
export const EARLY_SIGNAL_MS = 15_000;
const EARLY_MAX_SENDERS = 8;
const EARLY_MAX_SIGNALS = 24;

export interface RtcMeshOptions {
  /**
   * Kandidaten sammeln und zusammen mit Angebot oder Antwort in einer Nachricht schicken; gewartet wird höchstens so viele
   * Millisekunden, spätere Kandidaten gehen einzeln hinterher. Für Räume, in denen ein Gerät viele Verbindungen auf einmal
   * aufbaut: Der Raum lässt je Verbindung nur 120 Vermittlungsnachrichten je Minute durch. Ohne Angabe geht jeder Kandidat einzeln.
   */
  bundleCandidatesMs?: number;
}

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];

export class RtcMesh {
  private peers = new Map<string, Peer>();
  private iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS;
  private localTrack: MediaStreamTrack | null = null;
  private localStream: MediaStream | null = null;
  /** Nur über den Umweg-Server (TURN) verbinden: niemand sieht die eigene Netzadresse (öffentliche Taverne, #916). */
  private relayOnly = false;
  /** Ausgeblendete (gemeldet oder selbst ausgeblendet): keine Verbindung, auch nicht auf deren Anfrage. */
  private blocked = new Set<string>();
  /** Wen die letzte `setPeers`-Liste wünscht: nur von diesen nimmt `handle` Angebote an (Audit WEB-S-9). */
  private wanted = new Set<string>();
  /**
   * Signale von (noch) nicht gewünschten Absendern, kurz aufgehoben: Das Angebot kann der Raumnachricht
   * zuvorkommen, mit der unser Wunsch entsteht. Es wird nur wiedergegeben, wenn `setPeers` den Absender
   * innerhalb von `EARLY_SIGNAL_MS` aufnimmt – sonst verfällt es, und es wurde nichts beantwortet.
   */
  private early = new Map<string, { at: number; signals: RtcSignal[] }>();

  constructor(
    private readonly send: (message: ClientMessage) => void,
    private readonly you: string,
    private readonly events: RtcMeshEvents = {},
    private readonly options: RtcMeshOptions = {},
  ) {}

  /**
   * ICE-Server vom Spieleserver. STUN gibt es für jeden; TURN nur mit `proof` (Raumcode und Gerätetoken des
   * Raums, in dem man angemeldet ist, Audit SRV-B-09). Der Nachweis geht als einfacher Text im Rumpf, nie in der Adresse.
   */
  async loadIceServers(server: string, proof?: { room: string; token: string; party?: true }): Promise<void> {
    try {
      const response = proof
        ? await fetch(`${server}/rtc/ice`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(proof) })
        : await fetch(`${server}/rtc/ice`);
      const data = (await response.json()) as { iceServers?: RTCIceServer[] };
      if (Array.isArray(data.iceServers) && data.iceServers.length) this.iceServers = data.iceServers;
    } catch {
      // STUN reicht für die meisten Netze.
    }
  }

  /**
   * Nur noch über TURN verbinden. Gilt für neue Verbindungen; bestehende werden neu aufgebaut, damit
   * keine direkte Verbindung übrig bleibt.
   */
  setRelayOnly(on: boolean): void {
    if (this.relayOnly === on) return;
    this.relayOnly = on;
    for (const [id, peer] of [...this.peers]) this.drop(id, peer.wish);
  }

  /** Mit diesen Mitgliedern keine Verbindung (öffentliche Taverne, #916); bestehende werden getrennt. */
  setBlocked(ids: Iterable<string>): void {
    this.blocked = new Set(ids);
    for (const id of this.blocked) if (this.peers.has(id)) this.drop(id, null);
  }

  /** Abgleich: mit wem es eine Verbindung geben soll und wofür. */
  setPeers(wishes: PeerWish[]): void {
    const wantedWishes = new Map(wishes.filter((w) => w.id !== this.you && !this.blocked.has(w.id) && (w.data || w.audio)).map((w) => [w.id, w]));
    // Über eine Kopie laufen: `drop` legt die Verbindung neu an, und ein neu eingefügter Eintrag käme in
    // derselben Schleife sonst noch einmal dran (Endlosschleife bis zur Höchstzahl an Verbindungen, #911).
    for (const [id, peer] of [...this.peers]) {
      const wish = wantedWishes.get(id);
      if (!wish || (wish.data && !peer.wish.data)) {
        // Weg oder neu als Brille: Verbindung neu aufbauen (der Datenkanal entsteht nur beim Aufbau) – mit dem neuen Wunsch.
        this.drop(id, wish ?? null);
      }
    }
    this.wanted = new Set(wantedWishes.keys());
    for (const [id, wish] of wantedWishes) {
      const peer = this.peers.get(id);
      if (!peer) this.create(id, wish);
      else {
        peer.wish = wish;
        this.syncAudio(id, peer);
      }
    }
    // Zu früh Eingetroffenes von jetzt gewünschten Absendern nachholen, den Rest verwerfen.
    const now = Date.now();
    for (const [id, held] of [...this.early]) {
      if (!this.wanted.has(id) && now - held.at < EARLY_SIGNAL_MS) continue;
      this.early.delete(id);
      if (this.wanted.has(id) && now - held.at < EARLY_SIGNAL_MS) for (const signal of held.signals) void this.handle(id, signal);
    }
  }

  /** Signal eines Absenders, den wir (noch) nicht gewünscht haben, kurz aufheben. */
  private holdEarly(from: string, signal: RtcSignal): void {
    const now = Date.now();
    for (const [id, held] of this.early) if (now - held.at >= EARLY_SIGNAL_MS) this.early.delete(id);
    let held = this.early.get(from);
    if (!held) {
      if (this.early.size >= EARLY_MAX_SENDERS) return;
      held = { at: now, signals: [] };
      this.early.set(from, held);
    }
    if (held.signals.length < EARLY_MAX_SIGNALS) held.signals.push(signal);
  }

  private create(id: string, wish: PeerWish, rebuilding = false): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, iceTransportPolicy: this.relayOnly ? 'relay' : 'all' });
    const peer: Peer = { pc, polite: this.you > id, makingOffer: false, ignoreOffer: false, channel: null, reliable: null, audioSender: null, wish, started: Date.now(), pending: [], bundling: this.options.bundleCandidatesMs !== undefined };
    this.peers.set(id, peer);
    pc.onicecandidate = (event) => {
      if (event.candidate && !peer.bundling) this.send({ type: 'rtc', to: id, signal: { kind: 'ice', candidate: event.candidate.candidate, sdpMid: event.candidate.sdpMid, sdpMLineIndex: event.candidate.sdpMLineIndex } });
    };
    pc.onnegotiationneeded = async () => {
      // Beim symmetrischen Datenkanal-Erstaufbau startet allein der unhöfliche Peer (`you < id`),
      // damit keine Offer-Kollision samt implizitem Rollback in Chromium entsteht;
      // nach dem Erstaufbau (`pc.remoteDescription !== null`), mit Tonspur oder beim Neuaufbau verhandeln beide.
      if (peer.polite && !pc.remoteDescription && !rebuilding) {
        if (peer.wish.data && !peer.audioSender) return;
        // Auch beim Ton bietet beim Erstaufbau zuerst die unhöfliche Seite an; gleichzeitige Angebote ließen die
        // Verbindung in Chromium hängen. Bleibt ihr Angebot aus, bietet nach kurzer Zeit doch die höfliche an.
        await new Promise((resolve) => setTimeout(resolve, POLITE_OFFER_MS));
        if (this.peers.get(id) !== peer || pc.remoteDescription || pc.signalingState !== 'stable') return;
      }
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        if (peer.bundling && !(await this.gather(id, peer))) return;
        const description = pc.localDescription;
        if (description) this.send({ type: 'rtc', to: id, signal: { kind: description.type === 'answer' ? 'answer' : 'offer', sdp: description.sdp } });
      } catch {
        // Nächster Abgleich versucht es erneut.
      } finally {
        peer.makingOffer = false;
      }
    };
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      this.events.onAudio?.(id, stream);
      event.track.onended = () => this.events.onAudio?.(id, null);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.drop(id, true);
    };
    if (wish.data) {
      // Beide Seiten legen denselben ausgehandelten Kanal an – kein Wettlauf, wer ihn öffnet.
      const channel = pc.createDataChannel('pose', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
      channel.onmessage = (event) => this.events.onData?.(id, String(event.data));
      peer.channel = channel;
      const reliable = pc.createDataChannel('ereignis', { negotiated: true, id: 1, ordered: true });
      reliable.onmessage = (event) => this.events.onEvent?.(id, String(event.data));
      reliable.onopen = () => this.events.onOpen?.(id);
      peer.reliable = reliable;
    }
    this.syncAudio(id, peer);
    return peer;
  }

  /** Wartet, bis die Kandidaten in der eigenen Beschreibung stehen; `false`, wenn die Verbindung inzwischen abgelöst wurde. */
  private async gather(id: string, peer: Peer): Promise<boolean> {
    const { pc } = peer;
    if (pc.iceGatheringState !== 'complete') {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, this.options.bundleCandidatesMs);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState !== 'complete') return;
          clearTimeout(timer);
          resolve();
        };
      });
    }
    peer.bundling = false;
    return this.peers.get(id) === peer;
  }

  /** Eigene Tonspur zur Verbindung hinzufügen oder entfernen, je nach Wunsch und Mikrofon. */
  private syncAudio(id: string, peer: Peer): void {
    const want = peer.wish.audio && this.localTrack !== null;
    if (want && !peer.audioSender) {
      peer.audioSender = peer.pc.addTrack(this.localTrack!, this.localStream!);
    } else if (want && peer.audioSender && peer.audioSender.track !== this.localTrack) {
      void peer.audioSender.replaceTrack(this.localTrack);
    } else if (!want && peer.audioSender) {
      try {
        peer.pc.removeTrack(peer.audioSender);
      } catch {
        // Verbindung schon zu.
      }
      peer.audioSender = null;
      if (!peer.wish.audio) this.events.onAudio?.(id, null);
    }
  }

  /** Mikrofon an (Spur) oder aus (null) – gilt für alle Verbindungen mit Sprachwunsch. */
  setMicrophone(stream: MediaStream | null): void {
    this.localStream = stream;
    this.localTrack = stream?.getAudioTracks()[0] ?? null;
    for (const [id, peer] of this.peers) this.syncAudio(id, peer);
  }

  /** Verbindung schließen; mit `rebuild` (Wunsch) gleich neu aufbauen – `true` heißt mit dem bisherigen Wunsch. */
  private drop(id: string, rebuild: PeerWish | boolean | null): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.pc.close();
    this.peers.delete(id);
    this.events.onAudio?.(id, null);
    if (rebuild) this.create(id, rebuild === true ? peer.wish : rebuild, rebuild === true);
  }

  /** Vermittlungsdaten eines anderen Geräts. */
  async handle(from: string, signal: RtcSignal): Promise<void> {
    if (signal.kind === 'bye') {
      this.peers.get(from)?.pc.close();
      this.peers.delete(from);
      this.events.onAudio?.(from, null);
      return;
    }
    if (this.blocked.has(from)) return;
    // Nur von Gewünschten annehmen (Audit WEB-S-9): Sonst erführe jedes Raummitglied mit einer RTC-Verbindung die
    // Netzadresse, ohne dass wir mit ihm verbinden wollen. Kommt das Angebot der Raumnachricht zuvor, wird es kurz aufgehoben.
    if (!this.peers.has(from) && !this.wanted.has(from)) {
      this.holdEarly(from, signal);
      return;
    }
    const peer = this.peers.get(from) ?? this.create(from, { id: from, data: false, audio: false });
    const pc = peer.pc;
    try {
      if (signal.kind === 'offer' || signal.kind === 'answer') {
        const collision = signal.kind === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
        peer.ignoreOffer = !peer.polite && collision;
        if (peer.ignoreOffer) return;
        await pc.setRemoteDescription({ type: signal.kind, sdp: signal.sdp });
        for (const candidate of peer.pending.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
        if (signal.kind === 'offer') {
          await pc.setLocalDescription();
          if (peer.bundling && !(await this.gather(from, peer))) return;
          const answer = pc.localDescription;
          if (answer) this.send({ type: 'rtc', to: from, signal: { kind: 'answer', sdp: answer.sdp } });
        }
        return;
      }
      if (signal.kind !== 'ice') return;
      const candidate = { candidate: signal.candidate, sdpMid: signal.sdpMid ?? null, sdpMLineIndex: signal.sdpMLineIndex ?? null };
      if (!pc.remoteDescription) peer.pending.push(candidate);
      else await pc.addIceCandidate(candidate).catch(() => {});
    } catch {
      // Ein verpatzter Schritt: Beim nächsten Abgleich wird neu verhandelt.
    }
  }

  isOpen(id: string): boolean {
    return this.peers.get(id)?.channel?.readyState === 'open';
  }

  /** Ist der verlässliche Datenkanal „ereignis“ zu diesem Mitglied offen? */
  isReliableOpen(id: string): boolean {
    return this.peers.get(id)?.reliable?.readyState === 'open';
  }

  /** Wie lange schon versucht wird, ohne dass der Datenkanal offen ist (für den Rückfall). */
  waitingSince(id: string): number | null {
    const peer = this.peers.get(id);
    if (!peer || !peer.wish.data || this.isOpen(id)) return null;
    return peer.started;
  }

  /** Byte, die auf dem Kanal „ereignis“ zu diesem Mitglied noch nicht hinausgegangen sind (langsame Leitung). */
  backlog(id: string): number {
    return this.peers.get(id)?.reliable?.bufferedAmount ?? 0;
  }

  /** Verbindung aufgeben und der Gegenseite Bescheid geben; der nächste Abgleich (`setPeers`) baut sie neu auf. */
  reset(id: string): void {
    if (!this.peers.has(id)) return;
    this.send({ type: 'rtc', to: id, signal: { kind: 'bye' } });
    this.drop(id, null);
  }

  /** Text an alle offenen Datenkanäle. */
  broadcast(text: string): void {
    for (const peer of this.peers.values()) if (peer.channel?.readyState === 'open') peer.channel.send(text);
  }

  /** Text verlässlich an eine Brille oder an alle (Kanal „ereignis“). */
  sendEvent(text: string, to?: string): void {
    for (const [id, peer] of this.peers) if ((to === undefined || id === to) && peer.reliable?.readyState === 'open') peer.reliable.send(text);
  }

  status(): Record<string, string> {
    return Object.fromEntries([...this.peers].map(([id, p]) => [id, `${p.pc.connectionState}${p.channel?.readyState === 'open' ? '+daten' : ''}${p.audioSender ? '+ton' : ''}`]));
  }

  close(): void {
    for (const [id, peer] of this.peers) {
      this.send({ type: 'rtc', to: id, signal: { kind: 'bye' } });
      peer.pc.close();
    }
    this.peers.clear();
  }
}
