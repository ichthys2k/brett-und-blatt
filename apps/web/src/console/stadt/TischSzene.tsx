/**
 * Laufende Partie auf der Platte eines Spieltischs in Mutschelbach, nur zum Zusehen. Wird lazy geladen und lebt im
 * R3F-Canvas der Welt: nur three-Elemente, kein DOM. Fehler bleiben beim Tisch und reißen die Stadt nicht mit.
 */
import { mathToPlain, type TableOf } from '@brett-und-blatt/engine';
import { SpectatorTable } from '@brett-und-blatt/tisch3d/spectator';
import { Component, Suspense, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { loadSpectatorTable } from '../../components/table3d/tables';
import { reportError } from '../../lib/errorReport';
import type { RoomState } from '../../lib/online';
import { showsBoard, signLines, spectatorSpec } from './tischSzeneInhalt';

export interface TischSzeneProps {
  /** Raumzustand einer Zuschauer-Verbindung (Tisch-Bildschirm). */
  state: RoomState;
  /** Kantenlänge der Tischfläche in Welteinheiten. */
  size: number;
}

export default function TischSzene({ state, size }: TischSzeneProps) {
  return state.game ? <Partie key={state.game.session.id} game={state.game} size={size} /> : null;
}

function Partie({ game, size }: { game: NonNullable<RoomState['game']>; size: number }) {
  const { session, loaded } = game;
  const version = useSyncExternalStore(
    (changed) => session.subscribe(changed),
    () => session.version,
  );
  const id = loaded.info.id;
  // `undefined` = lädt noch, `null` = kein Tisch.
  const [table, setTable] = useState<TableOf | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    loadSpectatorTable(id).then(
      (t) => alive && setTable(() => t),
      () => alive && setTable(null),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  // Nie die Sicht eines Platzes zeigen: Wer selbst mitspielt, sähe sonst seine Hand auf dem Tisch liegen.
  const spec = useMemo(() => (table && session.yourSeat === null ? spectatorSpec(table, session.view()) : null), [table, session, version]);
  if (table === undefined) return null;
  const sign = (
    <Schild
      size={size}
      lines={signLines(loaded.info.name, spec, { names: session.config.seats.map((s) => s.name), turn: session.currentSeats(), finished: session.result !== null })}
    />
  );
  if (!showsBoard(spec)) return sign;
  return (
    <Grenze fallback={sign}>
      <Suspense fallback={null}>
        <SpectatorTable spec={spec} size={size} />
      </Suspense>
    </Grenze>
  );
}

class Grenze extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn('Zuschauertisch: Zeichnen fehlgeschlagen', error);
    reportError(error);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const W = 1024;
const H = 512;

function signTexture(lines: readonly string[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f2a18';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#e6b450';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const row = (H - 60) / Math.max(1, lines.length);
  lines.forEach((line, i) => {
    const text = mathToPlain(line);
    let px = Math.min(i === 0 ? 96 : 64, Math.floor(row * 0.75));
    const font = () => `${i === 0 ? 800 : 500} ${px}px system-ui, "Noto Color Emoji", sans-serif`;
    ctx.font = font();
    while (ctx.measureText(text).width > W - 70 && px > 22) {
      px -= 4;
      ctx.font = font();
    }
    ctx.fillStyle = i === 0 ? '#e6b450' : '#fbf5e6';
    ctx.fillText(text, W / 2, 30 + (i + 0.5) * row, W - 70);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const noRaycast = () => {};

/** Aufgestelltes Schild in der Tischmitte, von beiden Seiten lesbar. */
function Schild({ lines, size }: { lines: readonly string[]; size: number }) {
  const key = lines.join('\n');
  const map = useMemo(() => signTexture(key.split('\n')), [key]);
  useEffect(() => () => map.dispose(), [map]);
  const width = size * 0.8;
  const height = (width * H) / W;
  return (
    <group position={[0, height / 2 + size * 0.02, 0]}>
      {[0, Math.PI].map((turn) => (
        <mesh key={turn} rotation={[0, turn, 0]} raycast={noRaycast}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
