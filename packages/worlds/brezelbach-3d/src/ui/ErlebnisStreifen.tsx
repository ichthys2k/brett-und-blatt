/*
 * Darstellung und Verdrahtung des Erlebnisstreifens „Brezelwiese“ (Bewegungskern M0 bis M6) in der Bühne von Brezelbach 3D:
 * Boden und Bauten als ein zusammengeführtes Netz, Schilder, Wind- und Leiterzonen, Mühlenflügel (Winkel aus der Serverzeit),
 * Mehlkahn (bewegte Plattform nach Serverzeit), Uhr-Abgleich mit dem Raum sowie die Zeitnahme „Brezel-Lieferlauf“.
 * Die Leveldaten stehen in `../erlebnis.ts` (ohne three.js).
 */
import {
  GhostRecorder,
  RunRecorder,
  createRun,
  encodeGhost,
  runMs,
  stepRun,
  type RunState,
  type WorldSensorEvent,
  type WorldStepInfo,
} from '@brett-und-blatt/physik3d';
import { formatRunTime } from '@brett-und-blatt/physik3d/run';
import { ServerClock, buildVoxelBoxes, type BuiltVoxelObject } from '@brett-und-blatt/welt3d';
import type { ClientMessage } from '@brett-und-blatt/online';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { CanvasTexture, SRGBColorSpace, type Group, type Object3D } from 'three';
import type { Vec3, VoxelBox, WorldRunHooks } from '@brett-und-blatt/welt3d/light';
import {
  ERLEBNIS_BLOCKS,
  ERLEBNIS_LABELS,
  ERLEBNIS_LADDER_ZONES,
  ERLEBNIS_PLATFORMS,
  ERLEBNIS_SURFACE_RECTS,
  ERLEBNIS_WIND_ZONES,
  ERLEBNIS_ZONE,
  LIEFERLAUF_LEVEL_ID,
  LIEFERLAUF_START,
  LIEFERLAUF_STOPS,
  millSailAngle,
} from '../erlebnis';
import { LIEFERLAUF_CONFIG, isNewBest, loadBestLieferlauf, saveBestLieferlauf } from '../lieferlauf';

/* ---------------------------------------------------------------------------------------------------------------
 * Boden und Bauten
 */

/** Alle sichtbaren Kästchen des Streifens: Blöcke, Rand, Wasser, Zierrat und Haltepunkte (ein Zeichenaufruf). */
export function buildErlebnisVisualBoxes(): VoxelBox[] {
  const boxes: VoxelBox[] = ERLEBNIS_BLOCKS.map((b) => ({ at: b.center, size: b.size, color: b.color, outline: false }));
  const zoneW = ERLEBNIS_ZONE.x1 - ERLEBNIS_ZONE.x0;
  const zoneD = ERLEBNIS_ZONE.z1 - ERLEBNIS_ZONE.z0;
  const cz = (ERLEBNIS_ZONE.z0 + ERLEBNIS_ZONE.z1) / 2;
  // Sandrand und Wasserfläche unter dem Streifen (die Inselplatte hat ihren eigenen Rand bis z = 18,8).
  boxes.push({ at: [0, -1.0, cz + 0.4], size: [zoneW + 1.6, 0.7, zoneD + 1.2], color: '#d7c192', outline: false });
  boxes.push({ at: [0, -1.51, cz + 3], size: [zoneW + 12, 0.5, zoneD + 12], color: '#4d98bd', outline: false });

  // Streifen auf den Förderbändern (Laufrichtung sichtbar) und Zierauflage auf dem Teigkissen.
  const stripes = (r: { x0: number; x1: number; z0: number; z1: number }, color: string): void => {
    for (let z = r.z0 + 0.5; z < r.z1; z += 1) {
      boxes.push({ at: [(r.x0 + r.x1) / 2, 0.015, z], size: [r.x1 - r.x0 - 0.3, 0.03, 0.3], color, outline: false });
    }
  };
  stripes(ERLEBNIS_SURFACE_RECTS.bandVor, '#b3c0cd');
  stripes(ERLEBNIS_SURFACE_RECTS.bandRueck, '#c5b8d4');
  const k = ERLEBNIS_SURFACE_RECTS.kissen;
  boxes.push({ at: [(k.x0 + k.x1) / 2, 0.015, (k.z0 + k.z1) / 2], size: [k.x1 - k.x0 - 0.5, 0.03, k.z1 - k.z0 - 0.5], color: '#ff9cc0', outline: false });

  // Schilf am Eisteich.
  for (const [x, z] of [[-13.5, 21.4], [-13.5, 28.2], [-4.5, 21.3], [-4.6, 28.6], [-13.4, 24.6]] as const) {
    boxes.push({ at: [x, 0.45, z], size: [0.18, 0.9, 0.18], color: '#6f9a4c', outline: false });
    boxes.push({ at: [x + 0.22, 0.32, z + 0.1], size: [0.16, 0.64, 0.16], color: '#7fae58', outline: false });
  }

  // Startbogen am Rastplatz (rein zur Zierde, man läuft hindurch).
  for (const x of [-2.6, 2.6]) boxes.push({ at: [x, 1.3, 19.4], size: [0.28, 2.6, 0.28], color: '#8a6a4a', outline: false });
  boxes.push({ at: [0, 2.7, 19.4], size: [5.5, 0.32, 0.32], color: '#a8523a', outline: false });
  // Bänke am Rand des Rastplatzes.
  for (const x of [-9, 9]) {
    boxes.push({ at: [x, 0.22, 17.6], size: [1.6, 0.14, 0.4], color: '#8a6a4a', outline: false });
    boxes.push({ at: [x - 0.6, 0.1, 17.6], size: [0.12, 0.2, 0.3], color: '#6e4f33', outline: false });
    boxes.push({ at: [x + 0.6, 0.1, 17.6], size: [0.12, 0.2, 0.3], color: '#6e4f33', outline: false });
  }

  // Haltepunkte des Lieferlaufs: goldenes Feld mit Fähnchen auf dem jeweiligen Boden.
  for (const stop of LIEFERLAUF_STOPS) {
    const floorY = stop.position[1] - (stop.kind === 'goal' ? 0.8 : 0.3);
    const [px, , pz] = stop.position;
    boxes.push({ at: [px, floorY + 0.02, pz], size: [1.8, 0.04, 1.8], color: stop.kind === 'goal' ? '#ffb347' : '#ffd45e', outline: false });
    boxes.push({ at: [px + 0.8, floorY + 0.8, pz + 0.8], size: [0.08, 1.6, 0.08], color: '#6e4f33', outline: false });
    boxes.push({ at: [px + 0.55, floorY + 1.4, pz + 0.8], size: [0.5, 0.3, 0.04], color: stop.kind === 'goal' ? '#e2745b' : '#e0558a', outline: false });
  }
  return boxes;
}

export function ErlebnisStatics() {
  const built = useMemo<BuiltVoxelObject>(() => buildVoxelBoxes('b3d-erlebnis', buildErlebnisVisualBoxes(), { mode: 'merged', outline: false }), []);
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}

/** Schild als flache Beschriftung (Canvas-Textur, ein Zeichenaufruf je Schild). */
function Sign({ text, position }: { text: string; position: Vec3 }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      ctx.fillRect(0, 0, 256, 96);
      ctx.strokeStyle = '#6e4726';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 250, 90);
      ctx.fillStyle = '#3b2a18';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 50, 236);
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[1.6, 0.6, 1]}>
      <spriteMaterial map={texture} depthWrite={false} />
    </sprite>
  );
}

export function ErlebnisSigns() {
  return (
    <>
      {ERLEBNIS_LABELS.map((l) => (
        <Sign key={l.id} text={l.text} position={l.position} />
      ))}
    </>
  );
}

/** Wind- und Leiterzonen als zarte Kästen, damit man sieht, wo sie wirken. */
export function ErlebnisZones() {
  return (
    <>
      {ERLEBNIS_WIND_ZONES.map((z) => (
        <mesh key={z.id} name={z.id} position={z.position}>
          <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
          <meshBasicMaterial color="#9fd8ff" transparent opacity={0.18} depthWrite={false} />
        </mesh>
      ))}
      {ERLEBNIS_LADDER_ZONES.map((z) => (
        <mesh key={z.id} name={z.id} position={z.position}>
          <boxGeometry args={[z.half[0] * 2, z.half[1] * 2, z.half[2] * 2]} />
          <meshBasicMaterial color="#c99a5b" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

/** Mühlenflügel: der Winkel hängt nur von der gemeinsamen Zeit ab (alle Spieler sehen dieselbe Stellung). Ohne Kollision. */
export function MillSails({ nowMs }: { nowMs: () => number }) {
  const spinRef = useRef<Group>(null);
  const built = useMemo<BuiltVoxelObject>(() => {
    const boxes: VoxelBox[] = [
      { at: [0, 0, 0], size: [0.55, 0.55, 0.4], color: '#6e4f33', outline: false },
      { at: [0, 0, 0], size: [0.22, 4.8, 0.14], color: '#8a6a4a', outline: false },
      { at: [0, 0, 0], size: [4.8, 0.22, 0.14], color: '#8a6a4a', outline: false },
    ];
    for (const [x, y] of [[0.65, 1.55], [-0.65, -1.55], [1.55, -0.65], [-1.55, 0.65]] as const) {
      const tall = Math.abs(y) > Math.abs(x);
      boxes.push({ at: [x, y, 0.1], size: tall ? [0.9, 1.7, 0.06] : [1.7, 0.9, 0.06], color: '#f4ecd6', outline: false });
    }
    return buildVoxelBoxes('b3d-muehlenfluegel', boxes, { mode: 'merged', outline: false });
  }, []);
  useEffect(() => () => built.dispose(), [built]);
  useFrame(() => {
    if (spinRef.current) spinRef.current.rotation.z = millSailAngle(nowMs());
  });
  return (
    // An der Ostwand der Mühle (x = 11,5), Flügelebene senkrecht zur x-Achse.
    <group position={[11.65, 2.9, 23]} rotation={[0, Math.PI / 2, 0]}>
      <group ref={spinRef}>
        <primitive object={built.group} />
      </group>
    </group>
  );
}

/** Mehlkahn zwischen Mühlendach und Turm; die Physik setzt die Lage jedes Bild (`platformRefs`). */
export function ErlebnisLifts({ platformRefs }: { platformRefs: RefObject<Map<string, Object3D>> }) {
  return (
    <>
      {ERLEBNIS_PLATFORMS.map((plat) => (
        <group
          key={plat.id}
          ref={(obj) => {
            if (obj) platformRefs.current.set(plat.id, obj);
            else platformRefs.current.delete(plat.id);
          }}
          position={[plat.start[0], plat.start[1], plat.start[2]]}
        >
          <mesh name={plat.id}>
            <boxGeometry args={[plat.size[0], plat.size[1], plat.size[2]]} />
            <meshToonMaterial color="#c97d3b" />
          </mesh>
        </group>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------------------------------------------------------
 * Gemeinsame Zeit
 */

/** Verbindung, die ihre Pong-Antworten meldet (der echte `RoomConnection` kann das). */
export interface PongConnection {
  send(message: ClientMessage): void;
  onPong?(listener: (serverNow: number) => void): () => void;
}

/**
 * Uhr-Abgleich mit dem Raum (Ping/Pong, `ServerClock`): liefert `platformClockRef` für die Physik (Mehlkahn nach Serverzeit)
 * und `nowMs()` für die Flügel. Ohne Raum (oder ohne Pong) bleibt es bei der eigenen Zeit.
 */
export function useServerClock(connection: PongConnection | null): {
  platformClockRef: RefObject<(() => number | undefined) | null>;
  nowMs: () => number;
} {
  const clockRef = useRef(new ServerClock());
  const platformClockRef = useRef<(() => number | undefined) | null>(() => {
    const clock = clockRef.current;
    return clock.synced ? clock.serverTimeMs(Date.now()) / 1000 : undefined;
  });
  const nowMs = useCallback(() => {
    const clock = clockRef.current;
    return clock.synced ? clock.serverTimeMs(Date.now()) : Date.now();
  }, []);

  useEffect(() => {
    const clock = clockRef.current;
    clock.reset();
    if (!connection?.onPong) return undefined;
    const pingsSent: number[] = [];
    const offPong = connection.onPong((serverNow) => {
      const sentAt = pingsSent.shift();
      if (sentAt !== undefined) clock.addSample(sentAt, serverNow, Date.now());
    });
    const ping = () => {
      if (pingsSent.length > 4) pingsSent.length = 0;
      pingsSent.push(Date.now());
      connection.send({ type: 'ping' });
    };
    let count = 0;
    let slow: number | undefined;
    ping();
    // Anfangs dichter (schnell eine genaue Schätzung), danach alle 5 s.
    const fast = window.setInterval(() => {
      count += 1;
      ping();
      if (count === 8) {
        window.clearInterval(fast);
        slow = window.setInterval(ping, 5000);
      }
    }, 600);
    return () => {
      window.clearInterval(fast);
      if (slow !== undefined) window.clearInterval(slow);
      offPong();
    };
  }, [connection]);

  return { platformClockRef, nowMs };
}

/* ---------------------------------------------------------------------------------------------------------------
 * Brezel-Lieferlauf (Zeitnahme)
 */

export type LieferlaufStatus = 'idle' | 'arming' | 'ready' | 'running' | 'finished';

export interface LieferlaufView {
  status: LieferlaufStatus;
  ms: number;
  reached: number;
  total: number;
  respawns: number;
  bestMs: number | null;
  /** Nur im Status `finished`: war es eine neue Bestzeit? */
  newBest: boolean;
  goalBlocked: boolean;
  /** Kurzer Hinweis (z. B. „Aussicht erreicht“); leer = keiner. */
  notice: string;
}

const IDLE_VIEW: LieferlaufView = {
  status: 'idle',
  ms: 0,
  reached: 0,
  total: LIEFERLAUF_CONFIG.checkpoints.length,
  respawns: 0,
  bestMs: null,
  newBest: false,
  goalBlocked: false,
  notice: '',
};

interface RunControl {
  run: RunState | null;
  pending: boolean;
  newBest: boolean;
  finishedMs: number;
  notice: string;
  noticeUntil: number;
}

/**
 * Zeitnahme über die festen Schritte der Physik (`onStep`): ohne Start-Knopf läuft keine Uhr, und die Figur wird zum Rastplatz
 * gesetzt (`teleportRef`). Erst wenn sie dort steht, beginnt die Wartephase; die Uhr startet mit der ersten Eingabe.
 * Die Bestzeit liegt lokal (`brett-und-blatt:lauf:brezelbach-3d-lieferlauf`); Start und Ende melden `hooks` nach außen (#1824),
 * die Web-App leitet sie nur bei Schalter `speedrun-liste` und Klassenmitgliedschaft an die Klassen-Bestenliste weiter.
 */
export function useLieferlauf(teleportRef: RefObject<Vec3 | null>, hooks?: WorldRunHooks): {
  view: LieferlaufView;
  start: () => void;
  cancel: () => void;
  handleStep: (info: WorldStepInfo) => void;
  handleSensorEvent: (event: WorldSensorEvent) => void;
} {
  const ctl = useRef<RunControl>({ run: null, pending: false, newBest: false, finishedMs: 0, notice: '', noticeUntil: 0 });
  const recorder = useMemo(() => new RunRecorder(), []);
  const ghostRecorder = useMemo(() => new GhostRecorder(), []);
  const bestRef = useRef(loadBestLieferlauf());
  const hooksRef = useRef(hooks);
  hooksRef.current = hooks;
  const [view, setView] = useState<LieferlaufView>(() => ({ ...IDLE_VIEW, bestMs: bestRef.current?.ms ?? null }));

  const compute = useCallback((): LieferlaufView => {
    const c = ctl.current;
    const now = Date.now();
    const notice = now < c.noticeUntil ? c.notice : '';
    const run = c.run;
    const base: LieferlaufView = { ...IDLE_VIEW, bestMs: bestRef.current?.ms ?? null, notice };
    if (c.pending) return { ...base, status: 'arming' };
    if (!run) return base;
    return {
      ...base,
      status: run.phase === 'finished' ? 'finished' : run.phase === 'running' ? 'running' : 'ready',
      ms: runMs(run),
      reached: run.reached + 1,
      respawns: run.respawns,
      newBest: c.newBest,
      goalBlocked: run.goalBlocked,
    };
  }, []);

  // Anzeige nur ein paar Mal pro Sekunde auffrischen (kein React-Zustand je Physikschritt).
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = compute();
      setView((prev) =>
        prev.status === next.status &&
        prev.ms === next.ms &&
        prev.reached === next.reached &&
        prev.respawns === next.respawns &&
        prev.bestMs === next.bestMs &&
        prev.newBest === next.newBest &&
        prev.goalBlocked === next.goalBlocked &&
        prev.notice === next.notice
          ? prev
          : next,
      );
    }, 120);
    return () => window.clearInterval(id);
  }, [compute]);

  const start = useCallback(() => {
    const c = ctl.current;
    c.run = null;
    c.pending = true;
    c.newBest = false;
    recorder.reset();
    ghostRecorder.reset();
    teleportRef.current = [LIEFERLAUF_START[0], LIEFERLAUF_START[1], LIEFERLAUF_START[2]];
    setView(compute());
  }, [compute, ghostRecorder, recorder, teleportRef]);

  const cancel = useCallback(() => {
    const c = ctl.current;
    c.run = null;
    c.pending = false;
    setView(compute());
  }, [compute]);

  const handleStep = useCallback(
    (info: WorldStepInfo) => {
      const c = ctl.current;
      const pos = info.state.pos;
      if (c.pending) {
        // Erst wenn die Figur nach dem Zurücksetzen wirklich am Start steht, beginnt die Wartephase.
        if (Math.hypot(pos[0] - LIEFERLAUF_START[0], pos[2] - LIEFERLAUF_START[2]) < 0.7 && Math.abs(pos[1] - LIEFERLAUF_START[1]) < 0.6) {
          c.pending = false;
          c.run = createRun(pos);
          recorder.reset();
          ghostRecorder.start(pos);
        }
        return;
      }
      const run = c.run;
      if (!run || run.phase === 'finished') return;
      recorder.push(info.input);
      ghostRecorder.push(pos);
      const next = stepRun(run, LIEFERLAUF_CONFIG, { input: info.input, pos, events: info.events });
      c.run = next;
      if (run.phase === 'ready' && next.phase !== 'ready') hooksRef.current?.onRunStart?.(LIEFERLAUF_LEVEL_ID);
      if (next.phase === 'finished') {
        const ms = runMs(next);
        c.finishedMs = ms;
        c.newBest = isNewBest(ms, bestRef.current);
        const replay = recorder.encode({ level: LIEFERLAUF_LEVEL_ID, profile: 'precise', lead: next.lead });
        hooksRef.current?.onRunFinish?.({ level: LIEFERLAUF_LEVEL_ID, ms, respawns: next.respawns, replay, checkpoints: LIEFERLAUF_CONFIG.checkpoints });
        if (c.newBest) {
          const stored = {
            v: 1 as const,
            ms,
            at: Date.now(),
            replay,
            ghost: encodeGhost(ghostRecorder.track()),
            respawns: next.respawns,
          };
          bestRef.current = stored;
          saveBestLieferlauf(stored);
        }
      }
    },
    [ghostRecorder, recorder],
  );

  // Ziel ohne Lauf: kleiner Hinweis, dass hier die Aussicht ist.
  const handleSensorEvent = useCallback((event: WorldSensorEvent) => {
    const c = ctl.current;
    if (event.kind === 'goal' && !c.run && !c.pending) {
      c.notice = 'Aussicht über Brezelbach! Der Lieferlauf endet hier.';
      c.noticeUntil = Date.now() + 3500;
    }
  }, []);

  return { view, start, cancel, handleStep, handleSensorEvent };
}

const formatBest = (ms: number | null): string => (ms === null ? 'noch keine' : formatRunTime(ms));

/** Kleine Anzeige oben rechts in der Bühne: Start, Zeit, Haltepunkte, Bestzeit. */
export function LieferlaufPanel({
  view,
  onStart,
  onCancel,
}: {
  view: LieferlaufView;
  onStart: () => void;
  onCancel: () => void;
}) {
  const active = view.status !== 'idle';
  return (
    <div className="b3d-lauf" data-lauf-status={view.status} role="group" aria-label="Brezel-Lieferlauf">
      {!active && (
        <button type="button" className="b3d-btn b3d-lauf-btn" data-action="lauf-start" onClick={onStart}>
          Lieferlauf starten
        </button>
      )}
      {active && (
        <div className="b3d-lauf-body" aria-live="polite">
          <span className="b3d-lauf-time" data-lauf-time>
            {view.status === 'arming' ? 'Zum Start …' : formatRunTime(view.ms)}
          </span>
          {view.status === 'ready' && <span className="b3d-lauf-line">Bereit: lauf los, die Uhr startet mit deiner ersten Bewegung.</span>}
          {view.status === 'running' && (
            <span className="b3d-lauf-line">
              Haltepunkt {view.reached}/{view.total}
              {view.respawns > 0 ? ` · ${view.respawns}× zum letzten Haltepunkt zurück` : ''}
              {view.goalBlocked ? ' · erst alle Haltepunkte, dann die Aussicht' : ''}
            </span>
          )}
          {view.status === 'finished' && (
            <span className="b3d-lauf-line">{view.newBest ? 'Geliefert, neue Bestzeit!' : 'Geliefert!'}</span>
          )}
          <span className="b3d-lauf-line">Bestzeit: {formatBest(view.bestMs)}</span>
          <span className="b3d-lauf-row">
            {view.status === 'finished' && (
              <button type="button" className="b3d-btn b3d-lauf-btn" data-action="lauf-start" onClick={onStart}>
                Nochmal
              </button>
            )}
            <button type="button" className="b3d-btn b3d-lauf-btn" data-action="lauf-cancel" onClick={onCancel}>
              {view.status === 'finished' ? 'Schließen' : 'Abbrechen'}
            </button>
          </span>
        </div>
      )}
      {view.notice && <span className="b3d-lauf-line b3d-lauf-notice">{view.notice}</span>}
    </div>
  );
}
