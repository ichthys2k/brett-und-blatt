/**
 * Verbindungsabgleich von `RtcMesh` (#351, Fehler gefunden in VR-Taverne T4 #911): Kommt das Signal
 * einer Brille vor der Raumnachricht, entsteht die Verbindung erst ohne Datenkanal. Der Abgleich muss
 * sie genau einmal mit Datenkanal neu aufbauen – nicht in einer Schleife bis zur Höchstzahl.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RtcMesh } from '../packages/rtc/src/mesh';

let created = 0;
let lastConfig: { iceTransportPolicy?: string } = {};
class FakePeerConnection {
  connectionState = 'new';
  localDescription = null;
  onicecandidate: unknown = null;
  onnegotiationneeded: unknown = null;
  ontrack: unknown = null;
  onconnectionstatechange: unknown = null;
  constructor(config: { iceTransportPolicy?: string }) {
    lastConfig = config;
    created += 1;
    if (created > 50) throw new Error('zu viele Verbindungen');
  }
  createDataChannel() {
    return { onmessage: null, readyState: 'connecting', send() {}, close() {} };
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
});
