/**
 * Verbindungsabgleich von `RtcMesh` (#351, Fehler gefunden in VR-Taverne T4 #911): Kommt das Signal
 * einer Brille vor der Raumnachricht, entsteht die Verbindung erst ohne Datenkanal. Der Abgleich muss
 * sie genau einmal mit Datenkanal neu aufbauen – nicht in einer Schleife bis zur Höchstzahl.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RtcMesh } from '../packages/rtc/src/mesh';

interface FakeChannel {
  label: string;
  options: { id: number; ordered?: boolean; maxRetransmits?: number };
  onmessage: ((event: { data: string }) => void) | null;
  onopen: (() => void) | null;
  readyState: string;
  sent: string[];
  send(text: string): void;
  close(): void;
}
let lastPc: FakePeerConnection | null = null;
let created = 0;
let lastConfig: { iceTransportPolicy?: string } = {};
class FakePeerConnection {
  connectionState = 'new';
  remoteDescription: unknown = null;
  localDescription: { type: string; sdp: string } | null = null;
  onicecandidate: unknown = null;
  onnegotiationneeded: unknown = null;
  ontrack: unknown = null;
  onconnectionstatechange: unknown = null;
  constructor(config: { iceTransportPolicy?: string }) {
    lastConfig = config;
    created += 1;
    if (created > 50) throw new Error('zu viele Verbindungen');
  }
  readonly channels: FakeChannel[] = [];
  async setLocalDescription() {
    this.localDescription = { type: 'offer', sdp: 'fake' };
  }
  createDataChannel(label: string, options: { id: number; ordered?: boolean; maxRetransmits?: number }) {
    const channel: FakeChannel = { label, options, onmessage: null, onopen: null, readyState: 'connecting', sent: [], send(text: string) { this.sent.push(text); }, close() {} };
    this.channels.push(channel);
    lastPc = this;
    return channel;
  }
  close() {}
  addTrack() {
    return {};
  }
}

const globals = globalThis as unknown as { RTCPeerConnection?: unknown };
let before: unknown;
beforeEach(() => {
  created = 0;
  before = globals.RTCPeerConnection;
  globals.RTCPeerConnection = FakePeerConnection;
});
afterEach(() => {
  globals.RTCPeerConnection = before;
});

describe('RtcMesh: Abgleich der Verbindungen', () => {
  it('vorläufige Verbindung ohne Datenkanal wird genau einmal mit Datenkanal neu aufgebaut', () => {
    const mesh = new RtcMesh(() => {}, 'a', {});
    // so wie `handle`, wenn das Signal vor der Raumnachricht kommt
    (mesh as unknown as { create(id: string, wish: { id: string; data: boolean; audio: boolean }): void }).create('b', { id: 'b', data: false, audio: false });
    expect(created).toBe(1);
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    expect(created).toBe(2);
    // weitere Abgleiche ändern nichts mehr
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    expect(created).toBe(2);
  });

  it('wer geht, wird geschlossen und nicht neu aufgebaut', () => {
    const mesh = new RtcMesh(() => {}, 'a', {});
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    mesh.setPeers([]);
    expect(created).toBe(1);
    expect(Object.keys(mesh.status())).toEqual([]);
  });

  it('öffentliche Taverne (#916): nur über TURN, bestehende Verbindungen werden neu aufgebaut', () => {
    const mesh = new RtcMesh(() => {}, 'a', {});
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    expect(lastConfig.iceTransportPolicy).toBe('all');
    mesh.setRelayOnly(true);
    expect(created).toBe(2);
    expect(lastConfig.iceTransportPolicy).toBe('relay');
    mesh.setRelayOnly(true);
    expect(created).toBe(2);
  });

  it('Ausgeblendete bekommen keine Verbindung, auch nicht auf ihre Anfrage', async () => {
    const mesh = new RtcMesh(() => {}, 'a', {});
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    mesh.setBlocked(['b']);
    expect(Object.keys(mesh.status())).toEqual([]);
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    await mesh.handle('b', { kind: 'offer', sdp: 'x' });
    expect(Object.keys(mesh.status())).toEqual([]);
    expect(created).toBe(1);
  });

  it('Angebote nur von Gewünschten (Audit WEB-S-9): Fremde bekommen keine Verbindung und keine Antwort', async () => {
    const sent: unknown[] = [];
    const mesh = new RtcMesh((m) => sent.push(m), 'a', {});
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    expect(created).toBe(1);
    await mesh.handle('x', { kind: 'offer', sdp: 'x' });
    await mesh.handle('x', { kind: 'ice', candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host' });
    expect(created).toBe(1);
    expect(Object.keys(mesh.status())).toEqual(['b']);
    expect(sent).toEqual([]);
    // Ein Wunsch, der innerhalb kurzer Zeit nachkommt (Angebot vor Raumnachricht), holt es nach.
    mesh.setPeers([{ id: 'b', data: true, audio: false }, { id: 'x', data: true, audio: false }]);
    expect(created).toBe(2);
    expect(Object.keys(mesh.status()).sort()).toEqual(['b', 'x']);
    // Ein anderer Fremder, der nie gewünscht wird, verfällt.
    await mesh.handle('y', { kind: 'offer', sdp: 'x' });
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    expect(Object.keys(mesh.status())).toEqual(['b']);
  });

  it('verlässlicher Kanal „ereignis“ (#1121): neben „pose“, Senden an alle oder an eine Brille, Öffnen und Empfang', () => {
    const got: string[] = [];
    const opened: string[] = [];
    const mesh = new RtcMesh(() => {}, 'a', { onEvent: (from, text) => got.push(`${from}:${text}`), onOpen: (id) => opened.push(id) });
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    const pcB = lastPc!;
    mesh.setPeers([{ id: 'b', data: true, audio: false }, { id: 'c', data: true, audio: false }]);
    const pcC = lastPc!;
    const reliableB = pcB.channels.find((c) => c.label === 'ereignis')!;
    const reliableC = pcC.channels.find((c) => c.label === 'ereignis')!;
    expect(reliableB.options).toEqual({ negotiated: true, id: 1, ordered: true });
    expect(pcB.channels.find((c) => c.label === 'pose')!.options.id).toBe(0);
    // Erst offen, dann wird gesendet.
    expect(mesh.isReliableOpen('b')).toBe(false);
    mesh.sendEvent('x');
    expect(reliableB.sent).toEqual([]);
    reliableB.readyState = 'open';
    reliableB.onopen?.();
    reliableC.readyState = 'open';
    expect(mesh.isReliableOpen('b')).toBe(true);
    expect(mesh.isReliableOpen('c')).toBe(true);
    expect(opened).toEqual(['b']);
    mesh.sendEvent('alle');
    mesh.sendEvent('nur-c', 'c');
    expect(reliableB.sent).toEqual(['alle']);
    expect(reliableC.sent).toEqual(['alle', 'nur-c']);
    reliableB.onmessage?.({ data: 'hallo' });
    expect(got).toEqual(['b:hallo']);
  });

  it('vermeidet Offer-Kollision beim reinen Datenkanal-Erstaufbau: höflicher Peer wartet bis remoteDescription vorliegt', async () => {
    const sentPolite: unknown[] = [];
    const politeMesh = new RtcMesh((msg) => sentPolite.push(msg), 'b', {});
    politeMesh.setPeers([{ id: 'a', data: true, audio: false }]);
    const politePc = lastPc!;
    await (politePc.onnegotiationneeded as () => Promise<void>)();
    expect(sentPolite).toEqual([]);

    // Sobald eine entfernte Beschreibung existiert (Nachverhandlung), darf auch der höfliche Peer ein Offer senden.
    politePc.remoteDescription = { type: 'offer', sdp: 'remote' };
    await (politePc.onnegotiationneeded as () => Promise<void>)();
    expect(sentPolite).toHaveLength(1);

    const sentImpolite: unknown[] = [];
    const impoliteMesh = new RtcMesh((msg) => sentImpolite.push(msg), 'a', {});
    impoliteMesh.setPeers([{ id: 'b', data: true, audio: false }]);
    const impolitePc = lastPc!;
    await (impolitePc.onnegotiationneeded as () => Promise<void>)();
    expect(sentImpolite).toHaveLength(1);
  });
});

describe('ICE-Server laden (Audit SRV-B-09)', () => {
  it('ohne Nachweis ein GET, mit Nachweis ein POST mit Raumcode und Token im Rumpf', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return { json: async () => ({ iceServers: [{ urls: 'stun:x' }] }) } as Response;
    }) as typeof fetch;
    try {
      const mesh = new RtcMesh(() => {}, 'a', {});
      await mesh.loadIceServers('https://s.test');
      await mesh.loadIceServers('https://s.test', { room: 'R', token: 'T' });
    } finally {
      globalThis.fetch = original;
    }
    expect(calls[0]!.init).toBeUndefined();
    expect(calls[1]!.init?.method).toBe('POST');
    expect(calls[1]!.url).not.toContain('T');
    expect(JSON.parse(calls[1]!.init!.body as string)).toEqual({ room: 'R', token: 'T' });
  });

  it('mit Bündelung stecken die Kandidaten in der Beschreibung, spätere gehen einzeln', async () => {
    const sent: { signal: { kind: string } }[] = [];
    const mesh = new RtcMesh((m) => sent.push(m as unknown as { signal: { kind: string } }), 'a', {}, { bundleCandidatesMs: 20 });
    mesh.setPeers([{ id: 'b', data: true, audio: false }]);
    const pc = lastPc as unknown as { onnegotiationneeded(): Promise<void>; onicecandidate(e: unknown): void };
    const candidate = { candidate: { candidate: 'x', sdpMid: '0', sdpMLineIndex: 0 } };
    const offer = pc.onnegotiationneeded();
    pc.onicecandidate(candidate);
    pc.onicecandidate(candidate);
    expect(sent).toHaveLength(0);
    await offer;
    expect(sent.map((m) => m.signal.kind)).toEqual(['offer']);
    pc.onicecandidate(candidate);
    expect(sent.map((m) => m.signal.kind)).toEqual(['offer', 'ice']);
    mesh.reset('b');
    expect(sent.at(-1)!.signal.kind).toBe('bye');
    expect(mesh.status()).toEqual({});
  });
});
