/**
 * Zeichnet eine Tischbeschreibung (Tisch-Baukasten S1, #964) und macht sie bedienbar:
 * Antippen Stelle für Stelle und Greifen/Ablegen laufen über die Auswahl aus `@brett-und-blatt/engine`
 * (`select`, `drop`, `highlighted`). Regeln kennt die Darstellung keine.
 *
 * Was je Format verschieden ist (Greifen mit Hand oder Maus, Umwerfen, Knöpfe, Vibration), bringt
 * die App als `TableHost` mit. Ursprung ist die Mitte der Tischplatte, +z zeigt zum eigenen Platz.
 */
import { drop, dropTargets, focusOf, highlighted, isCard, isFigure, isPiece, isTile, nextSpots, select, selectionSets, spotKey, spotOfFocus, type TableFocus, type CardObject, type GameEvent, type FigureSpec, type FigureObject, type TileObject, type PieceLook, type PieceObject, type SelectResult, type Spot, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, type Group } from 'three';
import { BellMesh, CupMesh, DiceZoneGroup, dieSpot, type DiceSimulator } from './dice';
import { computeFigureScale, FigureModel } from './figures/FigureModel';
import { PetPiece, PieceWalkContext, type PieceWalkState } from './figures/PetPiece';
import { resolveFigureModel, type TableFigureSetId } from './figures/catalog';
import { mergeStaticMeshes } from './merge';
import { FinishedBoard, FinishedRack, TurnedPiece } from './boards';
import { CaptureLid, FallingDisc, RackLever } from './polish';
import { buildPieceWaypoints, chooseMotionStyle, edgePointFor, matchMovedPieces, samplePieceMotion, type PieceMotionStyle } from './motion';
import { SignMesh, TileMesh, benchSlot, LastMark } from './tiles';
import { SQUARE_VARIANTS, squareGeometries, useSurfaceMaps } from './kulissen/bausteine/platten';
import { FigureMesh, HeroMesh, ManaCrystals, Playmat, Socket, arenaSlot, heroSpot, manaSpot } from './arena';
import { CARD_H, CardMesh, DrawMark, deckEdgeTexture, aroundTable, buttonSlot, ChipStack, cardSpotPosition, chipsSpot, fanSlot, rowSlot, seatAngle, seatHandSlot, trickSlot } from './cards';
import { CardFlights, useCardFlights } from './flights';
import { HillBoard } from './hill';
import { BOARD_TOP, RACK_BASE, RACK_Z, gridCell, pointSpacing, rackColumnX, spotPosition, stepFocus, type FocusDirection, type FocusPoint, type Vec3 } from './layout';
import { Stoff } from './stoff';

export interface GrabTarget {
  id: string | number;
  x: number;
  z: number;
}

/** Was die App fürs Greifen bereitstellt (Form wie `useGrab` der VR-App). */
export interface GrabOptions {
  targets: (from: string) => GrabTarget[];
  radius: number;
  onDrop: (from: string, to: string | number | null) => void;
  onTap?: (from: string) => void;
  size: number;
  plane?: 'floor' | 'wall';
  alongX?: boolean;
  wallCenterY?: number;
}
export interface GrabHandle {
  /** `over`: Ziel, auf dem der Stein beim Loslassen landen würde (Web-App). */
  held: { id: string; x: number; z: number; over?: string | number } | null;
  begin: (id: string, x: number, z: number, event?: { pointerId?: number }) => void;
  layer: ReactNode;
}

/** Bausteine der App: Greifen, Umwerfen, Knöpfe, Schale, Vibration beim Überfahren, Würfel-Physik. */
/** Art eines Aufpralls für den Klang (gleiche Werte wie `ImpactKind` in physik3d). */
export type TableImpactKind = 'wood' | 'stone' | 'metal' | 'soft' | 'dice' | 'card' | 'chip';

/** Material eines Spielsteins nach seiner Form: Scheiben und Damesteine sind Chips, Murmeln und flache Steine Stein, Figuren Holz. */
export function impactKindOf(shape: PieceLook['shape']): TableImpactKind {
  switch (shape) {
    case 'disc':
    case 'checker':
      return 'chip';
    case 'stone':
    case 'marble':
      return 'stone';
    default:
      return 'wood';
  }
}

export interface TableHost {
  useGrab: (options: GrabOptions) => GrabHandle;
  Knock: ComponentType<{ id: string; impact?: TableImpactKind; children: ReactNode }>;
  Button: ComponentType<{ label: string; position: Vec3; rotation?: Vec3; width?: number; height?: number; onPress: () => void }>;
  Bowl: ComponentType<{ x: number; z: number; onGrab: (e: { pointerId?: number }) => void; children?: ReactNode }>;
  hover?: () => void;
  /**
   * Bedienung mit Zeiger oder Finger auf dem Bildschirm (Web-App, #2219): Ein Zielfeld ist auf seiner ganzen Fläche
   * antippbar, das Feld unter dem Zeiger leuchtet auf und Steine verdecken, was hinter ihnen liegt.
   */
  screenPointer?: boolean;
  /** Optionale physikalische Vorausrechnung für Würfelwürfe (#1456). Ohne Angabe läuft der einfache Fallback. */
  simulateDice?: DiceSimulator;
  /** Figurensatz für 3D-Modelle (`models` = echte 3D-Figuren aus dem Katalog, `classic` = Grundkörper, #1458). */
  figureSet?: TableFigureSetId;
  /** Optionaler Aufprallklang für fallende Scheiben (#1460) und Würfelwürfe; `kind` nennt das Material (fehlt = Stein). */
  onImpact?: (kind?: TableImpactKind) => void;
}

const HostContext = createContext<TableHost | null>(null);
export const TableHostProvider = HostContext.Provider;
function useHost(): TableHost {
  const host = useContext(HostContext);
  if (!host) throw new Error('TableView braucht einen TableHostProvider');
  return host;
}

/** Heller Ring auf Steinen mit `rim`. */
const RIM = '#e8d3a2';

export const PALETTE: Record<PieceLook['color'], string> = { light: '#efe3c8', dark: '#1f1712', red: '#a32a1c', yellow: '#e6b450', green: '#2f5d3a', blue: '#1e5bb8', orange: '#d9731a', purple: '#7b2fa8', teal: '#0d8478', turquoise: '#19b8d0', grey: '#7d7d7d' };
export const GOLD = '#e6b450';
/** Platzfarben der Zeiger anderer (Reihenfolge wie die Plätze). */
const SEAT_COLORS = ['#e0402f', '#2f7de0', '#f2c230', '#3fa35a', '#9b4fd0', '#f08030', '#12a594', '#19c2dc'];

/** Zeiger eines anderen Platzes (`tableFocus`): Stelle in gemeinsamer Zählung, `hand` = dessen verdeckte Hand. */
export interface TableMarker extends TableFocus {
  seat: number;
  /** Eigene Ringfarbe statt der Platzfarbe (Tipp-Knopf). */
  color?: string;
}
const LINE = '#2f1f12';
/** Ziele auf hellen Sechseckfeldern (Sechser-Schach): Gold ginge im Holz unter. */
const HEX_TARGET = '#17804a';

/** Prüft, ob an `(x, z)` eine Brett-Platte liegt (z. B. Ludo), damit Würfel darauf statt darin landen. */
function diceFloorY(zones: readonly Zone[], at: readonly [number, number]): number {
  for (const z of zones) {
    if (z.kind === 'grid' && z.plate[0] > 0 && z.plate[1] > 0) {
      const cx = z.at?.[0] ?? 0;
      const cz = z.at?.[1] ?? 0;
      if (Math.abs(at[0] - cx) <= z.plate[0] / 2 && Math.abs(at[1] - cz) <= z.plate[1] / 2) return BOARD_TOP;
    } else if (z.kind === 'points' && z.plate[0] > 0 && z.plate[1] > 0) {
      if (z.shape === 'round' || z.shape === 'hex') {
        if (Math.hypot(at[0], at[1]) <= z.plate[0] / 2) return BOARD_TOP;
      } else if (Math.abs(at[0]) <= z.plate[0] / 2 && Math.abs(at[1]) <= z.plate[1] / 2) return BOARD_TOP;
    }
  }
  return 0;
}

/** Dauer des Wendens (ms). */
const FLIP_MS = 480;

/**
 * Dreht seinen Inhalt plastisch um (Ease-In-Out mit Hüpfer und leichtem Nachwippen), sobald sich
 * `token` ändert – etwa wenn ein Reversi-Stein die Farbe wechselt (#1460). Beim ersten Zeigen ruhig.
 */
function Flip({ token, children }: { token: string; children: ReactNode }) {
  const group = useRef<Group>(null);
  const seen = useRef(token);
  const born = useRef(-1);
  useEffect(() => {
    if (token !== seen.current) {
      seen.current = token;
      born.current = performance.now();
    }
  }, [token]);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const k = born.current < 0 ? 1 : Math.min(1, (performance.now() - born.current) / FLIP_MS);
    if (k >= 1) {
      born.current = -1;
      g.rotation.set(0, 0, 0);
      g.position.y = 0;
      return;
    }
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    g.rotation.x = ease * Math.PI;
    g.rotation.z = Math.sin(k * Math.PI * 2) * 0.14 * (1 - k);
    g.position.y = Math.sin(k * Math.PI) * 0.036;
  });
  return <group ref={group}>{children}</group>;
}

/** Passtier als Stein mit Ring in der Spielerfarbe darunter (zeigt, wem es gehört; leuchtet, wenn wählbar). */
function PetWithRing({ spec, size, color, glow }: { spec: FigureSpec; size: number; color: string; glow: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.0015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[size * 0.36, size * 0.48, 32]} />
        <Stoff color={color} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.6 : 0} />
      </mesh>
      <PetPiece spec={spec} size={size} />
    </group>
  );
}

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Bewegt eine 3D-Spielfigur organisch (Hüpfen im Bogen, Feld-für-Feld-Hüpfen oder sanftes Gleiten)
 * statt sie hart an die neue Position zu beamen (#1477).
 */
function AnimatedPiece({
  targetPos,
  spot,
  zone,
  look,
  restYOffset,
  enterFrom,
  movedFrom,
  skipOnce,
  walker = false,
  onPointerDown,
  onClick,
  onPoint,
  children,
}: {
  targetPos: Vec3;
  spot: Spot;
  zone: Zone | undefined;
  look: PieceLook;
  restYOffset: number;
  enterFrom?: Vec3;
  movedFrom?: Vec3;
  skipOnce?: boolean;
  /** Spielfigur, die läuft statt zu hüpfen (Passtier, #1583): Feld für Feld, gleichmäßig, mit Blick in Laufrichtung. */
  walker?: boolean;
  onPointerDown: (e: { stopPropagation: () => void; pointerId?: number }) => void;
  onClick: (e: { stopPropagation: () => void }) => void;
  /** Zeiger über dem Stein bzw. weg (nur Bedienung am Bildschirm). */
  onPoint?: (on: boolean) => void;
  children: ReactNode;
}) {
  const group = useRef<Group>(null);
  const initialFrom = skipOnce ? undefined : (movedFrom ?? enterFrom);
  const mountPos = useRef<Vec3>(initialFrom ?? targetPos);
  const prevPos = useRef<Vec3>(targetPos);
  const prevSpot = useRef<Spot | undefined>(spot);
  const isFirstRender = useRef(true);
  const anim = useRef<{ waypoints: Vec3[]; style: PieceMotionStyle; startMs: number } | null>(
    initialFrom && !reducedMotion()
      ? {
          waypoints: [initialFrom, targetPos],
          style: movedFrom ? chooseMotionStyle(look, movedFrom, targetPos, 2) : 'place',
          startMs: performance.now(),
        }
      : null,
  );
  const walkState = useRef<PieceWalkState>({ walking: false, yaw: 0 });
  const posKey = `${targetPos[0].toFixed(4)}:${targetPos[1].toFixed(4)}:${targetPos[2].toFixed(4)}:${spot.zone}:${spot.at}`;

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const g = group.current;
    const from: Vec3 = g ? [g.position.x, g.position.y, g.position.z] : prevPos.current;
    const dist = Math.hypot(targetPos[0] - from[0], targetPos[1] - from[1], targetPos[2] - from[2]);
    if (dist > 0.002 && !skipOnce && !reducedMotion()) {
      const waypoints = buildPieceWaypoints(prevSpot.current, spot, from, targetPos, zone, restYOffset, walker ? 40 : 4);
      const style = walker ? 'walk' : chooseMotionStyle(look, from, targetPos, waypoints.length);
      anim.current = { waypoints, style, startMs: performance.now() };
    } else if (dist > 0.002) {
      anim.current = null;
      if (g) {
        g.position.set(targetPos[0], targetPos[1], targetPos[2]);
        g.rotation.set(0, 0, 0);
      }
    }
    prevPos.current = targetPos;
    prevSpot.current = spot;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posKey]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const a = anim.current;
    if (!a) return;
    const sample = samplePieceMotion(a.waypoints, performance.now() - a.startMs, a.style);
    g.position.set(sample.pos[0], sample.pos[1], sample.pos[2]);
    g.rotation.set(sample.tiltX, 0, sample.tiltZ);
    walkState.current.walking = a.style === 'walk' && !sample.done;
    if (sample.yaw !== undefined) walkState.current.yaw = sample.yaw;
    if (sample.done) {
      anim.current = null;
      g.rotation.set(0, 0, 0);
    }
  });

  return (
    <group
      ref={group}
      position={mountPos.current}
      onPointerDown={(e) => {
        onPoint?.(true);
        onPointerDown(e);
      }}
      onClick={onClick}
      onPointerOver={
        onPoint &&
        ((e) => {
          e.stopPropagation();
          onPoint(true);
        })
      }
      onPointerOut={onPoint && (() => onPoint(false))}
    >
      <PieceWalkContext.Provider value={walkState}>{children}</PieceWalkContext.Provider>
    </group>
  );
}

/** Vom Brett geschlagene/entfernte Figur: fliegt im Bogen zum Spielrand bzw. Vorrat (#1477). */
interface DepartingEntry {
  key: string;
  look: PieceObject;
  size: number;
  from: Vec3;
  to: Vec3;
}

function DepartingPiece({ entry, figureSet, onDone }: { entry: DepartingEntry; figureSet?: TableFigureSetId; onDone: (key: string) => void }) {
  const group = useRef<Group>(null);
  const startMs = useRef(performance.now());
  const finished = useRef(false);
  useFrame(() => {
    if (finished.current) return;
    const g = group.current;
    if (!g) return;
    const sample = samplePieceMotion([entry.from, entry.to], performance.now() - startMs.current, 'remove');
    g.position.set(sample.pos[0], sample.pos[1], sample.pos[2]);
    g.rotation.set(sample.tiltX, 0, sample.tiltZ);
    if (sample.done) {
      finished.current = true;
      onDone(entry.key);
    }
  });
  return (
    <group ref={group} position={entry.from}>
      <PieceMesh look={entry.look} size={entry.size} figureSet={figureSet} />
    </group>
  );
}

export function PieceMesh({ look, size, glow = false, win = false, figureSet, seed = '' }: { look: PieceLook; size: number; glow?: boolean; win?: boolean; figureSet?: TableFigureSetId; seed?: string }) {
  const color = PALETTE[look.color];
  const fallback = (() => {
    switch (look.shape) {
      case 'cross':
        return (
          <group rotation={[0, Math.PI / 4, 0]}>
            <mesh>
              <boxGeometry args={[size * 0.75, 0.02, size * 0.15]} />
              <Stoff color={win ? GOLD : color} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.5 : 0} />
            </mesh>
            <mesh>
              <boxGeometry args={[size * 0.15, 0.02, size * 0.75]} />
              <Stoff color={win ? GOLD : color} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.5 : 0} />
            </mesh>
          </group>
        );
      case 'ring':
        return (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[size * 0.29, size * 0.075, 12, 32]} />
            <Stoff color={win ? GOLD : color} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.5 : 0} />
          </mesh>
        );
      case 'disc':
        return (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[size * 0.42, size * 0.42, 0.012, 24]} />
            <Stoff color={color} emissive={win || glow ? GOLD : '#000000'} emissiveIntensity={win ? 0.6 : glow ? 0.5 : 0} />
          </mesh>
        );
      case 'stone':
        return (
          <mesh position={[0, size * 0.25, 0]} scale={[1, 0.38, 1]}>
            <sphereGeometry args={[size, 20, 12]} />
            <Stoff color={color} roughness={0.35} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.5 : 0} />
          </mesh>
        );
      case 'checker':
        // Damestein; als Dame mit goldener Krone obenauf. Unterkante bei 0.
        return (
          <group>
            <mesh position={[0, 0.006, 0]}>
              <cylinderGeometry args={[size * 0.38, size * 0.4, 0.012, 24]} />
              <Stoff color={color} roughness={0.4} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.45 : 0} />
            </mesh>
            {look.crowned && (
              <mesh position={[0, 0.018, 0]}>
                <cylinderGeometry args={[size * 0.32, size * 0.36, 0.012, 24]} />
                <Stoff color={GOLD} metalness={0.5} roughness={0.35} />
              </mesh>
            )}
          </group>
        );
      case 'peg':
        // Spielfigur (Nicht ärgern!): Fuß, Leib und Kopf, nach Feldgröße.
        return (
          <group scale={size / 0.03}>
            <mesh position={[0, 0.003, 0]}>
              <cylinderGeometry args={[0.009, 0.01, 0.006, 20]} />
              <Stoff color={color} roughness={0.4} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.45 : 0} />
            </mesh>
            <mesh position={[0, 0.013, 0]}>
              <coneGeometry args={[0.007, 0.018, 20]} />
              <Stoff color={color} roughness={0.4} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.45 : 0} />
            </mesh>
            <mesh position={[0, 0.024, 0]}>
              <sphereGeometry args={[0.0055, 16, 12]} />
              <Stoff color={color} roughness={0.4} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.45 : 0} />
            </mesh>
          </group>
        );
      case 'marble':
        return (
          <mesh position={[0, size * 0.36, 0]}>
            <sphereGeometry args={[size * 0.36, 18, 14]} />
            <Stoff color={color} roughness={0.2} metalness={0.1} emissive={glow || win ? GOLD : '#000000'} emissiveIntensity={glow || win ? 0.45 : 0} />
          </mesh>
        );
      default:
        return <ChessFigure type={look.shape} color={color} size={size} glow={glow || win} />;
    }
  })();

  if (look.turned) {
    const wood = look.turned === 'wood' && (look.color === 'light' || look.color === 'dark') ? look.color : null;
    const common = { color, wood, glow: glow || win, seed };
    if (look.turned === 'lens') return <TurnedPiece {...common} profile="lens" radius={size * 1.08} />;
    switch (look.shape) {
      case 'peg':
        return <TurnedPiece {...common} profile="pawn" radius={(size / 0.03) * 0.0117} />;
      case 'marble':
        return <TurnedPiece {...common} profile="ball" radius={size * 0.36} />;
      case 'disc':
        return <TurnedPiece {...common} profile="disc" radius={size * 0.42} upright />;
      case 'checker':
        return (
          <group>
            <TurnedPiece {...common} profile="disc" radius={size * 0.41} />
            {look.crowned && (
              <group position={[0, size * 0.23, 0]}>
                <TurnedPiece {...common} profile="disc" radius={size * 0.36} />
                <mesh position={[0, size * 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[size * 0.19, size * 0.035, 8, 32]} />
                  <Stoff color={GOLD} metalness={0.5} roughness={0.35} />
                </mesh>
              </group>
            )}
            {look.rim && (
              <mesh position={[0, size * (look.crowned ? 0.45 : 0.22), 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[size * 0.33, size * 0.022, 8, 40]} />
                <Stoff color={RIM} roughness={0.35} metalness={0.3} />
              </mesh>
            )}
          </group>
        );
      default:
        // Flacher Stein: `size` ist hier das Halbmesser-Maß der Zone (0,43 des Felds bzw. 18 mm).
        return <TurnedPiece {...common} profile="disc" radius={size * 0.82} />;
    }
  }
  const modelSpec = resolveFigureModel(look.model, figureSet ?? 'models');
  const rim = (top: number, radius: number) =>
    look.rim && look.shape === 'checker' ? (
      <mesh position={[0, top, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.89, size * 0.022, 8, 40]} />
        <Stoff color={RIM} roughness={0.35} metalness={0.3} />
      </mesh>
    ) : null;
  const plain = (
    <group>
      {fallback}
      {rim(look.crowned ? 0.024 : 0.012, size * (look.crowned ? 0.32 : 0.38))}
    </group>
  );
  if (!modelSpec) return plain;
  // Zielhöhe und Maximaldurchmesser passend zur Feldgröße (flache Steine wie Dame/Mühle/Go/Reversi
  // dürfen trotz kleinem Höhen-Breiten-Verhältnis niemals über ihr Feld hinauswachsen).
  const targetHeight =
    look.model === 'dragon-towers.turm'
      ? size * 1.1
      : look.shape === 'peg'
        ? size * 1.15
        : look.shape === 'marble'
          ? size * 1.05
          : look.shape === 'stone'
            ? size * 0.55
            : look.shape === 'checker'
              ? look.crowned
                ? size * 0.5
                : size * 0.24
              : size * 1.2;
  const maxDiameter =
    look.shape === 'stone'
      ? size * 1.85
      : look.shape === 'checker'
        ? size * 0.76
        : size * 0.78;
  if (look.model === 'dragon-towers.turm' && look.crowned) {
    return (
      <group>
        <FigureModel spec={modelSpec} targetHeight={targetHeight} maxDiameter={maxDiameter} color={color} glow={glow} win={win} fallback={fallback} />
        <mesh position={[0, 0.004, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[size * 0.34, size * 0.045, 10, 24]} />
          <Stoff color={GOLD} metalness={0.55} roughness={0.3} />
        </mesh>
      </group>
    );
  }
  const scale = computeFigureScale(modelSpec, targetHeight, maxDiameter);
  const radius = modelSpec.collision.form === 'cylinder' || modelSpec.collision.form === 'capsule' ? modelSpec.collision.radius * scale : maxDiameter / 2;
  return <FigureModel spec={modelSpec} targetHeight={targetHeight} maxDiameter={maxDiameter} color={color} glow={glow} win={win} fallback={plain} topping={rim(modelSpec.heightMeter * scale * (look.crowned ? 0.6 : 1), radius)} />;
}

/** Schachfigur, gebaut für ein Feld von 5 cm und auf `size` skaliert; Unterkante bei 0. */
function ChessFigure({ type, color, size, glow }: { type: PieceLook['shape']; color: string; size: number; glow: boolean }) {
  const mat = <Stoff color={color} roughness={0.45} metalness={0.05} emissive={glow ? GOLD : '#000000'} emissiveIntensity={glow ? 0.4 : 0} />;
  const gold = <Stoff color={GOLD} metalness={0.6} roughness={0.3} />;
  const body = type === 'pawn' ? 0.028 : type === 'king' || type === 'queen' ? 0.05 : 0.04;
  return (
    <group scale={size / 0.05}>
      <mesh position={[0, 0.005, 0]}>
        <cylinderGeometry args={[0.016, 0.019, 0.01, 20]} />
        {mat}
      </mesh>
      <mesh position={[0, 0.01 + body / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.014, body, 20]} />
        {mat}
      </mesh>
      {type === 'pawn' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <sphereGeometry args={[0.011, 16, 12]} />
          {mat}
        </mesh>
      )}
      {type === 'rook' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <boxGeometry args={[0.024, 0.014, 0.024]} />
          {mat}
        </mesh>
      )}
      {type === 'bishop' && (
        <mesh position={[0, 0.01 + body + 0.01, 0]}>
          <coneGeometry args={[0.011, 0.026, 16]} />
          {mat}
        </mesh>
      )}
      {type === 'knight' && (
        <mesh position={[0, 0.01 + body + 0.008, 0.004]} rotation={[0.5, 0, 0]}>
          <boxGeometry args={[0.014, 0.026, 0.02]} />
          {mat}
        </mesh>
      )}
      {type === 'queen' && (
        <mesh position={[0, 0.01 + body + 0.008, 0]}>
          <sphereGeometry args={[0.013, 16, 12]} />
          {gold}
        </mesh>
      )}
      {type === 'king' && (
        <group position={[0, 0.01 + body + 0.012, 0]}>
          <mesh>
            <boxGeometry args={[0.006, 0.026, 0.006]} />
            {gold}
          </mesh>
          <mesh position={[0, 0.004, 0]}>
            <boxGeometry args={[0.018, 0.006, 0.006]} />
            {gold}
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Figuren, deren Unterkante bei 0 liegt (stehen auf dem Brett). */
const STANDING = new Set<PieceLook['shape']>(['pawn', 'knight', 'bishop', 'rook', 'queen', 'king', 'checker', 'marble', 'peg']);

/** Größe, mit der ein Stein in seiner Zone gezeichnet wird. */
/** Steine, die am Brettrand als „geschlagen“ in einer Reihe liegen (Dame, Schach). */
const CAPTURED_SHAPES = new Set<PieceLook['shape']>(['checker', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']);

function pieceSize(zone: Zone | undefined, zones: readonly Zone[], shape?: PieceLook['shape']): number {
  if (!zone) return 0.018;
  // Steine auf einem Raster (Reversi, Go) füllen ihr Feld nicht ganz; Zeichen (X, O) schon.
  if (zone.kind === 'grid') return shape === 'stone' ? zone.cell * 0.43 : zone.cell;
  if (zone.kind === 'rack') return zone.cell;
  if (zone.kind === 'points' && zone.cell) return zone.cell;
  if (zone.kind === 'supply') {
    if (zone.style === 'row') {
      // Geschlagene Dame-Steine am Rand sind so groß wie die auf dem Brett.
      const board = zones.find((z) => z.kind === 'grid');
      return board?.kind === 'grid' && CAPTURED_SHAPES.has(zone.piece.shape) ? board.cell * (zone.piece.shape === 'checker' ? 0.85 : 0.7) : 0.014;
    }
    const rack = zones.find((z) => z.kind === 'rack');
    if (rack?.kind === 'rack' && zone.piece.shape === 'disc') return rack.cell;
    const grid = zones.find((z) => z.kind === 'grid');
    return grid?.kind === 'grid' ? (zone.piece.shape === 'stone' ? grid.cell * 0.43 : grid.cell) : 0.018;
  }
  return 0.018;
}

/** Höhe über der Tischplatte, auf der ein Stein liegt (X und O stehen etwas höher, Steine liegen auf dem Brett). */
const restY = (look: PieceLook): number => (STANDING.has(look.shape) ? BOARD_TOP : look.shape === 'cross' || look.shape === 'ring' ? 0.03 : 0.016);

/** Trefferfläche eines Ziels: ganzes Feld (`cell`) oder Kreis (`radius`). */
type HitArea = { cell: number } | { radius: number };

/** Rahmen bzw. Ring um das Feld, das ein Klick träfe (#2219). */
function HoverMark({ position, area }: { position: Vec3; area: HitArea }) {
  const square = 'cell' in area;
  const outer = square ? (area.cell / 2) * Math.SQRT2 * 0.98 : area.radius;
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, square ? Math.PI / 4 : 0]} renderOrder={4}>
      <ringGeometry args={[outer * 0.86, outer, square ? 4 : 32]} />
      <meshBasicMaterial color="#fff3b0" transparent opacity={0.95} toneMapped={false} />
    </mesh>
  );
}

function Target({ position, size, onPress, label, hover, onPoint, area, strong = false, faint = false, color = GOLD }: { position: Vec3; size: number; onPress: () => void; label?: string; hover?: () => void; onPoint?: (on: boolean) => void; area?: HitArea; strong?: boolean; faint?: boolean; color?: string }) {
  const [on, setOn] = useState(false);
  return (
    <group
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setOn(true);
        hover?.();
        onPoint?.(true);
      }}
      onPointerDown={onPoint && (() => onPoint(true))}
      onPointerOut={() => {
        setOn(false);
        onPoint?.(false);
      }}
      userData={{ label }}
    >
      <mesh>
        <circleGeometry args={[size, 32]} />
        <meshBasicMaterial color={color} transparent opacity={on ? (strong ? 0.95 : 0.85) : faint ? 0.14 : strong ? 0.6 : 0.45} toneMapped={false} />
      </mesh>
      {/* Größere, unsichtbare Trefferfläche für kleine Ziele (#585) */}
      {area && <mesh visible={false}>{'cell' in area ? <planeGeometry args={[area.cell, area.cell]} /> : <circleGeometry args={[area.radius, 24]} />}</mesh>}
      {!area && size < 0.016 && (
        <mesh visible={false}>
          <circleGeometry args={[0.016, 16]} />
        </mesh>
      )}
    </group>
  );
}

function ColumnTarget({ x, y, width, height, onPress, label, hover }: { x: number; y: number; width: number; height: number; onPress: () => void; label?: string; hover?: () => void }) {
  const [on, setOn] = useState(false);
  return (
    <mesh
      position={[x, y, 0.012]}
      userData={{ label }}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
    >
      <boxGeometry args={[width * 0.95, height, 0.02]} />
      <meshBasicMaterial color={GOLD} transparent opacity={on ? 0.3 : 0.06} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Plate({ size, color = '#7a5230', stone = false }: { size: [number, number]; color?: string; stone?: boolean }) {
  const surface = useSurfaceMaps('stein', 3);
  const rim = useSurfaceMaps('nussbaum', 4, 1);
  const w = 0.014;
  const [a, b] = size;
  return (
    <>
      <mesh position={[0, 0.008, 0]} receiveShadow>
        <boxGeometry args={[a, 0.016, b]} />
        <Stoff key={stone ? 'stein' : 'glatt'} {...(stone ? surface : null)} color={color} roughness={0.7} />
      </mesh>
      {/* Holzrahmen ringsum, etwas höher als die Spielfläche. */}
      {!stone &&
        ([
          [0, -(b + w) / 2, a + 2 * w, w],
          [0, (b + w) / 2, a + 2 * w, w],
          [-(a + w) / 2, 0, w, b],
          [(a + w) / 2, 0, w, b],
        ] as const).map(([x, z, width, depth], i) => (
          <mesh key={i} position={[x, 0.01, z]}>
            <boxGeometry args={[width, 0.02, depth]} />
            <Stoff {...rim} color="#e0b584" roughness={0.4} />
          </mesh>
        ))}
    </>
  );
}

/**
 * Schachbrettfelder mit Ahornmaserung (#1557); die Feldfarbe des Spiels färbt das Holz ein. Auch die dunklen
 * Felder nutzen das helle Holz: Auf der ohnehin dunklen Nussbaumtextur wurden sie fast schwarz.
 */
function CheckeredSquares({ zone }: { zone: Extract<Zone, { kind: 'grid' }> }) {
  const wood = useSurfaceMaps('ahorn');
  const geometries = useMemo(() => [squareGeometries(zone.cell, 0.002, zone.cell), squareGeometries(zone.cell, 0.002, zone.cell, true)], [zone.cell]);
  useEffect(() => () => geometries.flat().forEach((g) => g.dispose()), [geometries]);
  const holes = new Set(zone.holes ?? []);
  return (
    <>
      {Array.from({ length: zone.cols * zone.rows }, (_, i) => {
        if (holes.has(i)) return null;
        const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, i);
        const odd = ((i % zone.cols) + Math.floor(i / zone.cols)) % 2 === 1;
        return (
          <mesh key={`f${i}`} position={[x, BOARD_TOP - 0.0005, z]} geometry={geometries[odd ? 1 : 0]![(i * 5) % SQUARE_VARIANTS]}>
            <Stoff {...wood} color={zone.checkered![odd ? 1 : 0]} roughness={0.6} />
          </mesh>
        );
      })}
    </>
  );
}

/** Sechseckfelder eines Punktbretts: alle in einer Geometrie mit Eckfarben (ein Zeichenaufruf, auch bei 235 Feldern). */
function HexSpots({ zone }: { zone: Extract<Zone, { kind: 'points' }> }) {
  const version = JSON.stringify([zone.points, zone.spots]);
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    const tone = new Color();
    zone.spots?.forEach((spot, i) => {
      const p = zone.points[i];
      if (!spot?.hex || !p) return;
      tone.set(spot.color);
      const corner = (k: number) => [p[0] + spot.hex! * Math.sin((k * Math.PI) / 3), 0.0165, p[1] + spot.hex! * Math.cos((k * Math.PI) / 3)];
      for (let k = 0; k < 6; k++) {
        positions.push(p[0], 0.0165, p[1], ...corner(k), ...corner(k + 1));
        for (let n = 0; n < 3; n++) colors.push(tone.r, tone.g, tone.b);
      }
    });
    if (!positions.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
    // `version` fasst Punkte und Felder zusammen: Die Zone ist bei jedem Zug ein neues Objekt.
  }, [version]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry ? (
    <mesh geometry={geometry}>
      <Stoff vertexColors roughness={0.7} />
    </mesh>
  ) : null;
}

function ZoneFrame({ zone }: { zone: Zone }) {
  if (zone.kind === 'grid' && zone.finish && zone.plate[0] > 0) {
    return (
      <group position={[zone.at?.[0] ?? 0, 0, zone.at?.[1] ?? 0]}>
        <FinishedBoard zone={zone} />
      </group>
    );
  }
  if (zone.kind === 'grid') {
    const lines: ReactNode[] = [];
    const color = zone.lineColor ?? LINE;
    if (zone.lines === 'points') {
      // Linien durch die Feldmitten (Go, Gomoku), dünn nach Feldgröße.
      const w = Math.min(0.004, zone.cell * 0.08);
      const len = (zone.rows - 1) * zone.cell + w;
      const wid = (zone.cols - 1) * zone.cell + w;
      for (let i = 0; i < zone.cols; i++)
        lines.push(
          <mesh key={`c${i}`} position={[(i - (zone.cols - 1) / 2) * zone.cell, 0.0165, 0]}>
            <boxGeometry args={[w, 0.001, len]} />
            <meshBasicMaterial color={color} />
          </mesh>,
        );
      for (let i = 0; i < zone.rows; i++)
        lines.push(
          <mesh key={`r${i}`} position={[0, 0.0165, (i - (zone.rows - 1) / 2) * zone.cell]}>
            <boxGeometry args={[wid, 0.001, w]} />
            <meshBasicMaterial color={color} />
          </mesh>,
        );
    } else if (zone.lines) {
      const len = zone.rows * zone.cell * 0.97;
      const wid = zone.cols * zone.cell * 0.97;
      const thin = Math.min(0.008, zone.cell * 0.06);
      const width = (i: number) => (zone.blocks && i % zone.blocks === 0 ? thin * 2.5 : thin);
      for (let i = 1; i < zone.cols; i++) {
        const x = (i - zone.cols / 2) * zone.cell;
        lines.push(
          <mesh key={`c${i}`} position={[x, BOARD_TOP, 0]}>
            <boxGeometry args={[width(i), 0.004, len]} />
            <Stoff color={color} />
          </mesh>,
        );
      }
      for (let i = 1; i < zone.rows; i++) {
        const z = (i - zone.rows / 2) * zone.cell;
        lines.push(
          <mesh key={`r${i}`} position={[0, BOARD_TOP, z]}>
            <boxGeometry args={[wid, 0.004, width(i)]} />
            <Stoff color={color} />
          </mesh>,
        );
      }
    }
    // Schachbrettmuster und Lücken: jedes Feld einzeln.
    const holes = new Set(zone.holes ?? []);
    const squares: ReactNode[] = [];
    if (zone.tints)
      for (const [key, color] of Object.entries(zone.tints)) {
        const i = Number(key);
        if (holes.has(i)) continue;
        const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, i);
        squares.push(
          <mesh key={`t${i}`} position={[x, BOARD_TOP - 0.0003, z]}>
            <boxGeometry args={[zone.cell * 0.96, 0.002, zone.cell * 0.96]} />
            <Stoff color={color} roughness={0.7} />
          </mesh>,
        );
      }
    return (
      <group position={[zone.at?.[0] ?? 0, 0, zone.at?.[1] ?? 0]}>
        {zone.plate[0] > 0 && <Plate size={zone.plate} color={zone.color} stone={!!zone.checkered} />}
        {zone.checkered && <CheckeredSquares zone={zone} />}
        {squares}
        {lines}
      </group>
    );
  }
  if (zone.kind === 'points') {
    if (zone.hill) return <HillBoard zone={zone} />;
    if (zone.finish && zone.plate[0] > 0) return <FinishedBoard zone={zone} />;
    return (
      <group>
        {zone.plate[0] <= 0 ? null : zone.shape === 'hex' || zone.shape === 'round' ? (
          <mesh position={[0, 0.008, 0]}>
            <cylinderGeometry args={[zone.plate[0] / 2, zone.plate[0] / 2, 0.016, zone.shape === 'hex' ? 6 : 48]} />
            <Stoff color={zone.color ?? '#7a5230'} roughness={0.7} />
          </mesh>
        ) : (
          <Plate size={zone.plate} color={zone.color} />
        )}
        <HexSpots zone={zone} />
        {zone.spots?.map((spot, i) => {
          const p = zone.points[i];
          if (!spot || !p || spot.hex) return null;
          return (
            <mesh key={`s${i}`} position={[p[0], 0.0165, p[1]]} rotation={[-Math.PI / 2, 0, 0]}>
              {spot.ring ? <ringGeometry args={[0.006, 0.01, 20]} /> : <circleGeometry args={[0.011, 20]} />}
              <meshBasicMaterial color={spot.color} />
            </mesh>
          );
        })}
        {zone.holes &&
          zone.points.map(([x, z], i) => (
            <mesh key={`m${i}`} position={[x, 0.0162, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.006, 16]} />
              <meshBasicMaterial color="#3a2414" />
            </mesh>
          ))}
        {zone.lines.map(([a, b]) => {
          const [x1, z1] = zone.points[a]!;
          const [x2, z2] = zone.points[b]!;
          return (
            <mesh key={`${a}-${b}`} position={[(x1 + x2) / 2, 0.0168, (z1 + z2) / 2]}>
              <boxGeometry args={[Math.abs(x2 - x1) + 0.003, 0.001, Math.abs(z2 - z1) + 0.003]} />
              <meshBasicMaterial color={LINE} />
            </mesh>
          );
        })}
      </group>
    );
  }
  if (zone.kind === 'rack' && zone.finish) {
    return (
      <group position={[0, 0, RACK_Z]}>
        <FinishedRack zone={zone} />
      </group>
    );
  }
  if (zone.kind === 'rack') {
    const width = zone.cols * zone.cell;
    const height = zone.rows * zone.cell;
    return (
      <group position={[0, 0, RACK_Z]}>
        <mesh position={[0, RACK_BASE + height / 2, -0.012]}>
          <boxGeometry args={[width + 0.03, height + 0.03, 0.008]} />
          <Stoff color="#3f2a18" />
        </mesh>
        <mesh position={[0, 0.015, 0]}>
          <boxGeometry args={[width + 0.08, 0.03, 0.08]} />
          <Stoff color="#5a3b22" />
        </mesh>
        {/* leere Löcher */}
        {Array.from({ length: zone.cols * zone.rows }, (_, i) => {
          const p = spotPosition(zone, i);
          return (
            <mesh key={i} position={[p[0], p[1], 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[zone.cell * 0.42, zone.cell * 0.42, 0.011, 24]} />
              <Stoff color="#1d1510" />
            </mesh>
          );
        })}
      </group>
    );
  }
  return null;
}

/** Eingaben ohne Zeiger (Steuerkreuz, Pfeiltasten): Die App meldet sie, die Ansicht bewegt den Fokus. */
export type TableIntent = FocusDirection | 'confirm' | 'cancel' | { tap: Spot };
export interface TableIntents {
  subscribe(handler: (intent: TableIntent) => boolean): () => void;
}

export interface TableViewProps {
  /** Meldet, worauf man gerade zeigt oder was man greift (für die anderen; `null` = nichts). Nur Zone und Stelle. */
  onFocus?: (focus: TableFocus | null) => void;
  /** Zeiger der anderen, als Ring in Platzfarbe. */
  markers?: readonly TableMarker[];
  spec: TableSpec;
  /** Räumlicher Fokus: Pfeile springen zum nächsten Ziel, „confirm“ tippt an, „cancel“ hebt die Auswahl auf; `{ tap }` tippt eine Stelle an (2D-Leiste). */
  intents?: TableIntents;
  /** Meldet die Auswahl (gewählte Stellen und was gerade leuchtet), z. B. für eine 2D-Leiste der eigenen Hand. */
  onSelection?: (selection: { path: Spot[]; lit: Spot[]; cursor: Spot | null }) => void;
  /** Die eigene Hand nicht in der Szene zeichnen: Die App zeigt sie selbst als 2D-Fächer (Web). */
  hideOwnHand?: boolean;
  /** Knöpfe ohne feste Lage im Raum zeigen (VR); `false`, wenn die App sie selbst als 2D-Leiste zeigt (Web). */
  floatingButtons?: boolean;
  /** Zug mit diesem Index aus `legalMoves` schicken. */
  /** Zug `moveIndex` aus `legalMoves`; `set` bei freier Wahl (siehe `TableAction.set`). */
  onMove: (moveIndex: number, set?: { field: string; value: number | string | number[] | number[][] | Record<string, unknown> }) => void;
  /** Zugtexte (`moveLabels`) für Bildschirmleser und Hinweise. */
  labels?: readonly string[];
  /** Meldet einmalig nach dem Mounten, dass die 3D-Ansicht Eingaben entgegennimmt (#1393). */
  onReady?: () => void;
  /** „Begleiter am Tisch“ (#1583): Spielfigur je Platz; Steine mit `owner` zeigen dann das Passtier in 3D. */
  seatFigures?: readonly (FigureSpec | null | undefined)[];
  /** Nur zuschauen (`SpectatorTable`): kein Hebel; Brettteile und Karten je Material zusammengefasst. */
  passive?: boolean;
  /** Ereignisse des letzten Zugs: Sie sagen dem Bewegungsplan, wer ausgespielt und wer den Stich bekommen hat. */
  events?: readonly GameEvent[];
  /** Eine Figur soll groß angesehen werden (`TableObject.id`); ohne Angabe gibt es das nicht. */
  onInspectFigure?: (figureId: string) => void;
}

/** Zusammengefasste unbewegte Teile; `version` ändert sich mit ihrem Inhalt. */
function Merged({ version, children }: { version: string; children: ReactNode }) {
  const group = useRef<Group>(null);
  useLayoutEffect(() => (group.current ? mergeStaticMeshes(group.current) : undefined), [version]);
  return <group ref={group}>{children}</group>;
}

/** Zonen, deren Netze sich nie von selbst bewegen. */
const CARD_KINDS = new Set<Zone['kind']>(['hand', 'pile', 'stock', 'row', 'trick', 'seat-hand', 'chips']);

/** Tisch, auf dem außer einer Tafel nur Knöpfe und Eingaben liegen (Quiz- und Wortspiele). */
export function signOnly(spec: TableSpec): boolean {
  return spec.zones.some((z) => z.kind === 'sign') && spec.zones.every((z) => z.kind === 'sign' || z.kind === 'entry' || z.kind === 'buttons');
}

export function TableView({ onFocus, markers, spec, onMove, labels, intents, onSelection, floatingButtons = true, onReady, seatFigures, passive = false, events, hideOwnHand = false, onInspectFigure }: TableViewProps) {
  const cardFlights = useCardFlights(spec, events, passive);
  const host = useHost();
  const [path, setPath] = useState<Spot[]>([]);
  const [leverPulled, setLeverPulled] = useState(false);
  const seenRackIds = useRef<Set<string> | null>(null);
  const seenBoardPieces = useRef<Map<string, { pos: Vec3; look: PieceObject; size: number }> | null>(null);
  const [departing, setDeparting] = useState<DepartingEntry[]>([]);
  const lastDropped = useRef<{ id: string; atMs: number } | null>(null);
  useEffect(() => {
    onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const actionsKey = useMemo(() => JSON.stringify(spec.actions), [spec.actions]);
  const [buttonPage, setButtonPage] = useState(0);
  useEffect(() => {
    setPath([]);
    setButtonPage(0);
  }, [actionsKey]);
  const zones = spec.zones;
  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);
  const { supplies, unordered } = useMemo(() => selectionSets(spec), [spec]);
  const lit = useMemo(() => highlighted(spec.actions, path, supplies, unordered), [spec.actions, path, supplies, unordered]);
  const litKeys = new Set(lit.map(spotKey));
  const pathKeys = new Set(path.map(spotKey));
  // Feld unter dem Zeiger (nur Bedienung am Bildschirm, #2219).
  const [pointed, setPointed] = useState<string | null>(null);
  const point = (key: string) => (on: boolean) => setPointed((now) => (on ? key : now === key ? null : now));
  const spacings = useMemo(() => new Map(zones.flatMap((z) => (z.kind === 'points' ? [[z.id, pointSpacing(z.points)] as const] : []))), [zones]);
  /** Trefferfläche einer Stelle: im Raster das ganze Feld, bei Punkten bis zur halben Strecke zum Nachbarn. */
  const hitArea = (zone: Zone): HitArea | undefined =>
    !host.screenPointer ? undefined : zone.kind === 'grid' ? { cell: zone.cell } : zone.kind === 'points' ? { radius: Math.min(0.03, (spacings.get(zone.id) ?? 0.06) * 0.49) } : undefined;
  const starts = useMemo(() => new Set(nextSpots(spec.actions, [], unordered).map(spotKey)), [spec.actions, unordered]);
  const occupied = new Map(spec.objects.map((o) => [spotKey(o.spot), o]));
  const rack = zones.find((z) => z.kind === 'rack');
  const rackDiscIds = useMemo(
    () => spec.objects.filter((o): o is PieceObject => isPiece(o) && zoneById.get(o.spot.zone)?.kind === 'rack').map((o) => o.id),
    [spec.objects, zoneById],
  );
  // Bestehende Scheiben beim ersten Mounten nicht fallen lassen; nur neu eingeworfene fallen mit Schwerkraft.
  if (seenRackIds.current === null) {
    seenRackIds.current = new Set(rackDiscIds);
  }
  useEffect(() => {
    const set = seenRackIds.current!;
    for (const id of rackDiscIds) set.add(id);
    if (rackDiscIds.length === 0) {
      set.clear();
      setLeverPulled(false);
    }
  }, [rackDiscIds]);
  useEffect(() => {
    if (spec.actions.length > 0) setLeverPulled(false);
  }, [spec.actions.length]);

  const apply = (r: SelectResult | null) => {
    if (!r) return;
    if (r.kind === 'move') {
      setPath([]);
      onMove(r.action.move, r.action.set);
    } else if (r.kind === 'more') setPath(r.path);
    else setPath([]);
  };
  const tap = (spot: Spot) => {
    // Gewählte Herkunft nochmals antippen: Auswahl aufheben.
    if (path.length === 1 && spotKey(path[0]!) === spotKey(spot)) return setPath([]);
    apply(select(spec.actions, path, spot, supplies, unordered));
  };
  const canTake = (zoneId: string) => spec.actions.some((a) => a.kind === 'take' && a.path[0]?.zone === zoneId);
  const labelAt = (spot: Spot): string | undefined => {
    const r = select(spec.actions, path, spot, supplies, unordered);
    return r.kind === 'move' ? labels?.[r.action.move] : undefined;
  };
  const parse = (key: string): Spot => {
    const i = key.lastIndexOf(':');
    return { zone: key.slice(0, i), at: Number(key.slice(i + 1)) };
  };
  const arena = zones.some((z) => z.kind === 'arena');
  const bowlInFront = zones.some((z) => z.kind === 'supply' && z.style === 'bowl' && Math.abs(z.at[0]) < 0.08 && z.at[1] > 0.15);
  // Knöpfe ohne feste Lage: nur die gerade wählbaren, über alle Knopfgruppen durchgezählt (sonst lägen „Ausspielen“
  // und „Zug beenden“ übereinander). Sind es mehr als acht (Wortgitter: Wörter zu einem Buchstaben), blättert „weitere“.
  const litButtons = lit.filter((s) => {
    const z = zoneById.get(s.zone);
    return z?.kind === 'buttons' && !z.buttons[s.at]?.at;
  });
  const BUTTONS_PER_PAGE = 8;
  const paged = litButtons.length > BUTTONS_PER_PAGE;
  const perPage = paged ? BUTTONS_PER_PAGE - 1 : BUTTONS_PER_PAGE;
  const pages = Math.max(1, Math.ceil(litButtons.length / perPage));
  const pageNow = buttonPage % pages;
  const visibleButtons = litButtons.slice(pageNow * perPage, pageNow * perPage + perPage);
  const floating = new Map(visibleButtons.map((s, i) => [spotKey(s), i] as const));
  const floatCount = visibleButtons.length + (paged ? 1 : 0);
  /** Lage des Knopfs mit Rang `rank` unter den sichtbaren. */
  const floatSlot = (rank: number): Vec3 => {
    if (arena) return [-0.44, 0.05, -0.12 + rank * 0.05];
    const p = buttonSlot(rank, floatCount);
    // Steht vorn eine Schale (Go, Reversi), rücken die Knöpfe neben sie.
    return bowlInFront ? [p[0] + 0.12 + (floatCount - 1) * 0.06, p[1], p[2]] : p;
  };
  /** Lage einer Stelle auf dem Kampftisch (Sockel, Held, Knöpfe als Spalte links neben den Sockeln), sonst `null`. */
  const arenaPos = (zone: Zone, at: number): Vec3 | null => {
    if (zone.kind === 'arena') return arenaSlot(zone, at, spec);
    if (zone.kind === 'hero') return heroSpot(zone, spec);
    if (zone.kind === 'dice') return dieSpot(zone, at);
    if (zone.kind === 'cup' || zone.kind === 'bell') return [zone.at[0], 0, zone.at[1]];
    if (zone.kind === 'buttons' && !zone.buttons[at]?.at) return floatSlot(floating.get(spotKey({ zone: zone.id, at })) ?? 0);
    return null;
  };
  const targetPos = (spot: Spot): Vec3 => {
    const zone = zoneById.get(spot.zone);
    return zone ? (arenaPos(zone, spot.at) ?? cardSpotPosition(zone, spot.at, spec) ?? spotPosition(zone, spot.at, true)) : [0, 0, 0];
  };

  // Räumlicher Fokus (S2): alles, was man gerade antippen kann – Ziele, wählbare Steine, Knöpfe.
  const [cursor, setCursorState] = useState<string | null>(null);
  // Der Fokus gilt sofort, nicht erst nach dem nächsten Zeichnen: „Pfeil, Eingabe“ in schneller Folge (oder unter Last)
  // sonst mit dem alten Fokus bestätigt (#1499).
  const cursorRef = useRef<string | null>(null);
  const setCursor = (key: string | null) => {
    cursorRef.current = key;
    setCursorState(key);
  };
  const focusPoints: FocusPoint[] = [];
  const seenFocus = new Set<string>();
  const addFocus = (spot: Spot) => {
    const key = spotKey(spot);
    const zone = zoneById.get(spot.zone);
    if (seenFocus.has(key) || !zone || zone.kind === 'supply') return;
    seenFocus.add(key);
    const [x, y, z] = zone.kind === 'rack' ? spotPosition(zone, spot.at, true) : occupied.has(key) && !cardSpotPosition(zone, spot.at, spec) && !arenaPos(zone, spot.at) ? spotPosition(zone, spot.at) : targetPos(spot);
    focusPoints.push({ key, x, z: zone.kind === 'rack' ? -y : z });
  };
  for (const s of lit) {
    const z = zoneById.get(s.zone);
    // Knöpfe auf anderen Seiten oder nur in der 2D-Leiste der App sind im 3D-Bild nicht zu sehen und gehören nicht zum Fokus.
    if (z?.kind === 'buttons' && !z.buttons[s.at]?.at && (!floatingButtons || !floating.has(spotKey(s)))) continue;
    addFocus(s);
  }
  // Ist schon etwas gewählt, führt das Steuerkreuz nur zu dessen Zielen (und zurück zur Wahl), nicht zu anderen
  // eigenen Figuren – sonst landet „Pfeil, Eingabe“ beim Vierer-Schach auf dem nächsten Bauern statt am Ziel.
  if (path.length === 0) for (const k of starts) addFocus(parse(k));
  else for (const s of path) addFocus(s);
  const focusKey = cursor && seenFocus.has(cursor) ? cursor : null;
  const liveKey = cursorRef.current && seenFocus.has(cursorRef.current) ? cursorRef.current : focusKey;
  useEffect(() => {
    if (!intents) return;
    return intents.subscribe((intent) => {
      if (typeof intent === 'object') {
        tap(intent.tap);
        return true;
      }
      if (intent === 'cancel') {
        if (path.length === 0) return false;
        setPath([]);
        return true;
      }
      if (intent === 'confirm') {
        const key = cursorRef.current && seenFocus.has(cursorRef.current) ? cursorRef.current : liveKey;
        if (!key) return false;
        tap(parse(key));
        return true;
      }
      setCursor(stepFocus(focusPoints, cursorRef.current && seenFocus.has(cursorRef.current) ? cursorRef.current : focusKey, intent));
      return true;
    });
  });
  // Auswahl und Zeiger (Tasten, Controller) melden, damit eine 2D-Hand beides zeigen kann.
  const selectionKey = JSON.stringify([path, lit, cursor]);
  useEffect(() => {
    onSelection?.({ path, lit, cursor: cursor ? parse(cursor) : null });
    // Nur bei geänderter Auswahl melden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey]);
  /** Punkt knapp über einer Stelle (für Fokusring und Zeiger der anderen). */
  const above = (spot: Spot): Vec3 | null => {
    const zone = zoneById.get(spot.zone);
    if (!zone) return null;
    if (zone.kind === 'rack') {
      const p = spotPosition(zone, spot.at, true);
      return [p[0], RACK_BASE + zone.rows * zone.cell + 0.02, RACK_Z];
    }
    const p = arenaPos(zone, spot.at) ?? cardSpotPosition(zone, spot.at, spec) ?? spotPosition(zone, spot.at);
    return [p[0], Math.max(p[1], BOARD_TOP) + 0.004, p[2]];
  };
  // Liegt die eigene Hand als 2D-Leiste da, zeigt die Leiste den Fokus selbst – kein Ring ins Leere am Tischrand.
  const cursorPos = focusKey && !(hideOwnHand && zoneById.get(parse(focusKey).zone)?.kind === 'hand') ? above(parse(focusKey)) : null;
  /** Lage eines fremden Zeigers; `null`, wenn es die Stelle an diesem Tisch nicht gibt. */
  const markerPos = (marker: TableMarker): Vec3 | null => {
    if (marker.zone === 'hand') {
      // Ohne Sitzordnung (Brettspiele) liegt die Ablage der anderen gegenüber.
      const angle = spec.seating ? seatAngle(marker.seat, spec.seating.me, spec.seating.count) : Math.PI;
      return aroundTable(seatHandSlot(0, 1).position, angle);
    }
    const spot = spotOfFocus(spec, marker);
    const p = spot && above(spot);
    return p && p.every(Number.isFinite) ? p : null;
  };

  const bench = zones.some((z) => z.kind === 'bench');
  const floorSize = Math.max(arena || bench ? 0.75 : 0.3, ...zones.flatMap((z) => (z.kind === 'grid' || z.kind === 'points' ? [Math.max(...z.plate)] : [])));
  const grid = zones.find((z) => z.kind === 'grid');
  const grab = host.useGrab(
    rack?.kind === 'rack'
      ? {
          size: Math.max(rack.cols, rack.rows) * rack.cell + 0.1,
          plane: 'wall',
          wallCenterY: RACK_BASE + (rack.rows * rack.cell) / 2,
          alongX: true,
          radius: rack.cell * 0.55,
          targets: (from) => dropTargets(spec.actions, parse(from), unordered).map((s) => ({ id: spotKey(s), x: targetPos(s)[0], z: 0 })),
          onDrop: (from, to) => to !== null && apply(drop(spec.actions, parse(from), parse(String(to)), unordered)),
          onTap: (from) => tap(parse(from)),
        }
      : {
          size: floorSize,
          radius: grid?.kind === 'grid' ? grid.cell * 0.42 : arena ? 0.045 : bench ? 0.032 : 0.03,
          targets: (from) => dropTargets(spec.actions, parse(from), unordered).map((s) => ({ id: spotKey(s), x: targetPos(s)[0], z: targetPos(s)[2] })),
          onDrop: (from, to) => {
            if (to === null) return;
            const droppedObj = occupied.get(from);
            if (droppedObj && isPiece(droppedObj)) lastDropped.current = { id: droppedObj.id, atMs: performance.now() };
            apply(drop(spec.actions, parse(from), parse(String(to)), unordered));
          },
          onTap: (from) => tap(parse(from)),
        },
  );
  const heldSpot = grab.held ? parse(grab.held.id) : null;
  const heldObject = heldSpot ? occupied.get(spotKey(heldSpot)) : undefined;
  const heldLook: PieceLook | null = heldSpot ? (heldObject && isPiece(heldObject) ? heldObject : ((zoneById.get(heldSpot.zone) as { piece?: PieceLook } | undefined)?.piece ?? null)) : null;
  const grabbable = (spot: Spot) => starts.has(spotKey(spot)) && path.length <= 1 && dropTargets(spec.actions, spot, unordered).length > 0;

  /** Steine verdecken, was hinter ihnen liegt – außer auf Plättchen, die unter ihnen antippbar bleiben müssen. */
  const solid = !!host.screenPointer && !spec.objects.some(isTile);
  const boardObjects = spec.objects.filter((o): o is PieceObject => isPiece(o) && zoneById.get(o.spot.zone)?.kind !== 'supply');
  // Verfolgt bekannte Brett-Figuren: neu gesetzte Steine fliegen vom Rand/Vorrat ein, entfernte fliegen aus (#1477).
  const currentBoardMap = new Map<string, { pos: Vec3; look: PieceObject; size: number }>();
  for (const o of boardObjects) {
    const zone = zoneById.get(o.spot.zone);
    if (!zone || zone.kind === 'rack') continue;
    const p = spotPosition(zone, o.spot.at);
    const lifted: Vec3 = zone.kind === 'grid' && zone.lift ? [p[0], p[1] + zone.lift, p[2]] : p;
    const pos: Vec3 = [lifted[0], restY(o) + Math.max(0, lifted[1] - BOARD_TOP), lifted[2]];
    currentBoardMap.set(o.id, { pos, look: o, size: pieceSize(zone, zones, o.shape) });
  }
  const mountedBoardRef = seenBoardPieces.current !== null;
  if (seenBoardPieces.current === null) {
    seenBoardPieces.current = new Map(currentBoardMap);
  }
  const { movedFrom, removedIds } = mountedBoardRef
    ? matchMovedPieces(seenBoardPieces.current, currentBoardMap)
    : { movedFrom: new Map<string, { fromId: string; fromPos: Vec3 }>(), removedIds: new Set<string>() };
  useEffect(() => {
    const prev = seenBoardPieces.current!;
    if (!reducedMotion()) {
      const removed: DepartingEntry[] = [];
      for (const id of removedIds) {
        const info = prev.get(id);
        if (!info) continue;
        removed.push({
          key: `${id}-${performance.now()}`,
          look: info.look,
          size: info.size,
          from: info.pos,
          to: edgePointFor(info.pos, zones, info.look.color),
        });
      }
      if (removed.length > 0 && removed.length <= 12) {
        setDeparting((cur) => [...cur, ...removed]);
      }
    }
    seenBoardPieces.current = new Map(currentBoardMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.objects]);

  // Worauf man gerade zeigt: Gegriffenes (bzw. sein Ziel), sonst Zeiger, Auswahl, Fokus des Steuerkreuzes.
  const ownSpot: Spot | null = (() => {
    if (!onFocus) return null;
    if (grab.held) return parse(String(grab.held.over ?? grab.held.id));
    if (pointed && (litKeys.has(pointed) || pathKeys.has(pointed) || starts.has(pointed))) return parse(pointed);
    return path.at(-1) ?? (focusKey ? parse(focusKey) : null);
  })();
  const ownFocus = ownSpot ? focusOf(spec, ownSpot) : null;
  const ownFocusKey = ownFocus ? `${ownFocus.zone}:${ownFocus.at}` : '';
  useEffect(() => {
    onFocus?.(ownFocus);
    // Nur bei geänderter Stelle melden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownFocusKey]);

  /** Ein Objekt an seinem Platz: antippbar, greifbar, umwerfbar – und nie hart gebeamt (#1477). */
  const renderObject = (o: PieceObject, position: Vec3, size: number, extra?: { inRack?: boolean }) => {
    const key = spotKey(o.spot);
    if (grab.held && grab.held.id === key) return null;
    const active = litKeys.has(key) || pathKeys.has(key) || starts.has(key);
    const glow = pathKeys.has(key) || (path.length > 0 && litKeys.has(key));
    const pos: Vec3 = extra?.inRack ? [position[0], position[1], 0] : [position[0], restY(o) + Math.max(0, position[1] - BOARD_TOP), position[2]];
    const onPointerDown = (e: { stopPropagation: () => void; pointerId?: number }) => {
      if (!grabbable(o.spot) || (path.length > 0 && litKeys.has(key) && !pathKeys.has(key))) return;
      e.stopPropagation();
      grab.begin(key, position[0], position[2], e);
    };
    const onClick = (e: { stopPropagation: () => void }) => {
      // Am Bildschirm gilt, was man sieht: Der Klick auf einen Stein trifft nie das Feld hinter ihm (#2219).
      if (active || solid) e.stopPropagation();
      if (!active) return;
      tap(o.spot);
    };
    const pet = o.owner !== undefined && !extra?.inRack ? seatFigures?.[o.owner] : undefined;
    const body = (
      <>
        {/* Flache Steine sind bis zu 1,85-mal so breit wie ihre Größe. */}
        {o.mark === 'last' && !extra?.inRack && <LastMark size={o.shape === 'stone' ? size * 1.9 : size} />}
        <host.Knock id={o.id} impact={impactKindOf(o.shape)}>
        <Flip token={o.color}>
          {pet ? <PetWithRing spec={pet} size={size} color={PALETTE[o.color]} glow={glow} /> : <PieceMesh look={o} size={size} glow={glow} win={o.mark === 'win'} figureSet={host.figureSet} seed={String(o.id)} />}
        </Flip>
        </host.Knock>
      </>
    );
    if (extra?.inRack) {
      return (
        <group key={o.id} position={pos} onPointerDown={onPointerDown} onClick={onClick}>
          {body}
        </group>
      );
    }
    const moved = movedFrom.get(o.id);
    const isNew = mountedBoardRef && !seenBoardPieces.current!.has(o.id) && !moved;
    const droppedId = lastDropped.current && performance.now() - lastDropped.current.atMs < 350 ? lastDropped.current.id : null;
    const justDropped = droppedId !== null && (droppedId === o.id || droppedId === moved?.fromId);
    return (
      <AnimatedPiece
        key={o.id}
        targetPos={pos}
        spot={o.spot}
        zone={zoneById.get(o.spot.zone)}
        look={o}
        restYOffset={restY(o)}
        movedFrom={moved?.fromPos}
        enterFrom={isNew && !justDropped ? edgePointFor(pos, zones, o.color) : undefined}
        skipOnce={justDropped}
        walker={!!pet}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onPoint={host.screenPointer && (active || solid) ? (on) => point(key)(on && active) : undefined}
      >
        {body}
      </AnimatedPiece>
    );
  };
  const figuresAt = new Map(spec.objects.filter(isFigure).map((o) => [spotKey(o.spot), o]));
  const heldFigure: FigureObject | undefined = heldSpot ? figuresAt.get(spotKey(heldSpot)) : undefined;
  const tilesAt = new Map(spec.objects.filter(isTile).map((o) => [spotKey(o.spot), o]));
  const heldTile: TileObject | undefined = heldSpot ? tilesAt.get(spotKey(heldSpot)) : undefined;
  /** Größe eines Plättchens nach seiner Zone: Feld bzw. Punktabstand, in der Bank etwas größer. */
  const tileSize = (zone: Zone | undefined): number => (zone?.kind === 'grid' ? zone.cell : zone?.kind === 'points' ? (zone.cell ?? 0.05) : 0.075);
  /** Plättchen (S3d): antippen, greifen und aufs Ziel legen. */
  const renderTile = (o: TileObject) => {
    const key = spotKey(o.spot);
    if (grab.held?.id === key) return null;
    const zone = zoneById.get(o.spot.zone);
    if (!zone) return null;
    const inBench = zone.kind === 'bench';
    const slot = zone.kind === 'bench' ? benchSlot(o.spot.at, zone.count) : null;
    const p = slot ? slot.position : spotPosition(zone, o.spot.at);
    const position: Vec3 = slot ? p : [p[0], Math.max(p[1], BOARD_TOP - 0.006), p[2]];
    const active = litKeys.has(key) || pathKeys.has(key) || starts.has(key);
    return (
      <group
        key={o.id}
        onPointerDown={(e) => {
          if (!grabbable(o.spot) || path.length > 0) return;
          e.stopPropagation();
          grab.begin(key, p[0], p[2], e);
        }}
      >
        <TileMesh tile={o} size={tileSize(zone)} position={position} rotation={slot?.rotation ?? (o.across ? [0, Math.PI / 2, 0] : undefined)} lit={litKeys.has(key) || (path.length === 0 && starts.has(key) && inBench)} selected={pathKeys.has(key)} onPress={active ? () => tap(o.spot) : undefined} hover={host.hover} />
      </group>
    );
  };
  /** Kampftisch (S8): Figur auf ihrem Sockel – antippen; greifen und auf ein Ziel ziehen = angreifen. */
  const renderFigure = (o: FigureObject, position: Vec3) => {
    const key = spotKey(o.spot);
    if (grab.held?.id === key) return null;
    const active = litKeys.has(key) || pathKeys.has(key) || starts.has(key);
    return (
      <group
        key={o.id}
        onPointerDown={(e) => {
          if (!grabbable(o.spot) || path.length > 0) return;
          e.stopPropagation();
          grab.begin(key, position[0], position[2], e);
        }}
      >
        <FigureMesh figure={o} position={position} facing={0} onInspect={onInspectFigure && (() => onInspectFigure(o.id))} lit={litKeys.has(key) || (path.length === 0 && starts.has(key))} selected={pathKeys.has(key)} onPress={active ? () => tap(o.spot) : undefined} hover={host.hover} />
      </group>
    );
  };
  const cardsAt = new Map(spec.objects.filter(isCard).map((o) => [spotKey(o.spot), o]));
  /** Eine Karte in einer Kartenzone: antippbar, wenn sie gerade wählbar ist; gewählt = angehoben. */
  const renderCard = (spot: Spot, face: CardObject['face'], position: Vec3, rotation: Vec3, key: string, scale = 1) => {
    const k = spotKey(spot);
    // Noch in der Luft: Am Ziel liegt die Karte erst nach der Landung.
    if (cardFlights.pending(spot, cardsAt.get(k)?.card)) return null;
    const active = litKeys.has(k) || pathKeys.has(k);
    const card = <CardMesh key={key} scale={scale} face={face} position={position} rotation={rotation} lit={litKeys.has(k)} selected={pathKeys.has(k)} onPress={active ? () => tap(spot) : undefined} hover={host.hover} />;
    if (!onFocus || !host.screenPointer) return card;
    return (
      <group key={key} onPointerOver={(e) => (e.stopPropagation(), point(k)(active))} onPointerOut={() => point(k)(false)}>
        {card}
      </group>
    );
  };
  const zoneNodes = (list: readonly Zone[]) => list.flatMap((z) => {
    switch (z.kind) {
      case 'hand': {
        if (hideOwnHand) return [];
        const cards = spec.objects.filter(isCard).filter((o) => o.spot.zone === z.id).sort((a, b) => a.spot.at - b.spot.at);
        return cards.map((o) => {
          const slot = fanSlot(o.spot.at, cards.length);
          return renderCard(o.spot, o.face, slot.position, slot.rotation, o.id);
        });
      }
      case 'pile': {
        const top = cardsAt.get(spotKey({ zone: z.id, at: 0 }));
        const h = Math.min(z.count, 40) * 0.0004;
        return [
          z.count > 1 ? (
            <mesh key={`${z.id}-stapel`} position={[z.at[0], h / 2, z.at[1]]}>
              <boxGeometry args={[0.062, h, CARD_H - 0.002]} />
              <Stoff map={deckEdgeTexture()} roughness={0.8} />
            </mesh>
          ) : null,
          top ? renderCard(top.spot, top.face, [z.at[0], h + 0.001, z.at[1]], [0, 0, 0], top.id) : null,
        ];
      }
      case 'stock': {
        // Leerer Stapel, aber Ziehen erlaubt (die Ablage wird dabei neu gemischt): Eine Karte bleibt zum Antippen liegen.
        if (z.count === 0 && !canTake(z.id)) return [];
        const h = Math.min(z.count, 40) * 0.0004;
        return [
          h > 0 ? (
            <mesh key={`${z.id}-stapel`} position={[z.at[0], h / 2, z.at[1]]}>
              <boxGeometry args={[0.062, h, CARD_H - 0.002]} />
              <Stoff map={deckEdgeTexture()} roughness={0.8} />
            </mesh>
          ) : null,
          renderCard({ zone: z.id, at: 0 }, null, [z.at[0], h + 0.001, z.at[1]], [0, 0, 0], `${z.id}-oben`),
        ];
      }
      case 'row':
        return spec.objects
          .filter(isCard)
          .filter((o) => o.spot.zone === z.id)
          .map((o) => renderCard(o.spot, o.face, rowSlot(z.at, o.spot.at, z.scale), [0, 0, 0], o.id, z.scale));
      case 'trick':
        return spec.objects
          .filter(isCard)
          .filter((o) => o.spot.zone === z.id)
          .map((o) => renderCard(o.spot, o.face, trickSlot(spec, o.from ?? 0, o.spot.at), [0, seatAngle(o.from ?? 0, spec.seating?.me ?? null, spec.seating?.count ?? 1), 0], o.id));
      case 'chips':
        return [<ChipStack key={z.id} position={chipsSpot(z.seat, spec)} amount={z.amount} />];
      case 'seat-hand': {
        const angle = seatAngle(z.seat, spec.seating?.me ?? null, spec.seating?.count ?? 1);
        return [
          <group key={z.id} rotation={[0, angle, 0]}>
            {Array.from({ length: z.count }, (_, i) => {
              const open = cardsAt.get(spotKey({ zone: z.id, at: i }));
              const slot = seatHandSlot(i, z.count);
              // Am Bildschirm liegen fremde Hände als flacher Fächer auf dem Tisch; aufgestellt sähe man sie von der
              // Seite nur als Strich. In VR (schwebende Knöpfe) bleiben sie aufgestellt.
              const flat = passive || !floatingButtons;
              const position: Vec3 = flat ? [slot.position[0], 0.002 + i * 0.0006, slot.position[2]] : slot.position;
              return renderCard({ zone: z.id, at: i }, open?.face ?? null, position, flat ? [0, 0, 0] : slot.rotation, open?.id ?? `${z.id}-${i}`);
            })}
          </group>,
        ];
      }
      case 'arena':
        return Array.from({ length: z.slots }, (_, i) => {
          const spot = { zone: z.id, at: i };
          const p = arenaSlot(z, i, spec);
          const figure = figuresAt.get(spotKey(spot));
          return (
            <group key={`${z.id}-${i}`}>
              {i === 0 && z.mat && z.id === zones.find((o) => o.kind === 'arena' && o.mat)?.id && <Playmat image={z.mat} />}
              <Socket position={p} lit={!figure && litKeys.has(spotKey(spot))} />
              {figure && renderFigure(figure, p)}
            </group>
          );
        });
      case 'hero': {
        const spot = { zone: z.id, at: 0 };
        const k = spotKey(spot);
        const active = litKeys.has(k) || pathKeys.has(k) || starts.has(k);
        const p = heroSpot(z, spec);
        if (grab.held?.id === k) return [];
        return [
          <group
            key={z.id}
            onPointerDown={(e) => {
              if (!grabbable(spot) || path.length > 0) return;
              e.stopPropagation();
              grab.begin(k, p[0], p[2], e);
            }}
          >
            <HeroMesh zone={z} position={p} facing={0} lit={litKeys.has(k) || (path.length === 0 && starts.has(k))} selected={pathKeys.has(k)} onPress={active ? () => tap(spot) : undefined} hover={host.hover} />
          </group>,
        ];
      }
      case 'mana':
        return [<ManaCrystals key={z.id} zone={z} position={manaSpot(z, spec)} facing={0} />];
      case 'dice': {
        return [
          <DiceZoneGroup
            key={z.id}
            zone={z}
            floorY={diceFloorY(zones, z.at)}
            simulateDice={host.simulateDice}
            onRoll={() => host.onImpact?.('dice')}
            figureSet={host.figureSet}
            litAt={(i) => {
              const k = spotKey({ zone: z.id, at: i });
              return litKeys.has(k) || pathKeys.has(k);
            }}
            onPressAt={(i) => {
              const spot = { zone: z.id, at: i };
              const k = spotKey(spot);
              return litKeys.has(k) || pathKeys.has(k) ? () => tap(spot) : undefined;
            }}
            hover={host.hover}
          />,
        ];
      }
      case 'meter': {
        const width = z.width ?? 0.4;
        const k = Math.max(0, Math.min(1, z.max > 0 ? z.value / z.max : 0));
        const done = z.value >= z.max;
        return [
          <group key={z.id} position={[z.at[0], 0.014, z.at[1]]} userData={{ label: z.label }}>
            <mesh>
              <boxGeometry args={[width + 0.01, 0.014, 0.03]} />
              <Stoff color="#2a1c12" roughness={0.8} />
            </mesh>
            {k > 0 && (
              <mesh position={[-(width * (1 - k)) / 2, 0.009, 0]}>
                <boxGeometry args={[width * k, 0.008, 0.022]} />
                <Stoff color={done ? '#ffd76a' : (z.color ?? '#d9731a')} emissive={done ? '#e6b450' : '#000000'} emissiveIntensity={done ? 0.6 : 0} />
              </mesh>
            )}
          </group>,
        ];
      }
      case 'sign':
      {
        // Im Web steht die Tafel auf sonst leeren Tischen weiter vorn und größer.
        const alone = !floatingButtons && signOnly(spec);
        const chars = Math.min(34, Math.max(...z.lines.map((l) => [...l].length), 8));
        const width = Math.min(0.9, 0.3 + chars * 0.014) * (alone ? 1.15 : 1);
        return [<SignMesh key={z.id} lines={z.lines} position={[z.at?.[0] ?? 0, 0.02, alone ? -0.08 : floatingButtons ? (z.at?.[1] ?? -0.3) : Math.max(-0.38, z.at?.[1] ?? -0.3)]} width={width} />];
      }
      case 'bell': {
        const spot = { zone: z.id, at: 0 };
        const active = litKeys.has(spotKey(spot));
        return [<BellMesh key={z.id} position={[z.at[0], 0, z.at[1]]} lit={active} onPress={active ? () => tap(spot) : undefined} hover={host.hover} />];
      }
      case 'cup': {
        const spot = { zone: z.id, at: 0 };
        const active = litKeys.has(spotKey(spot));
        return [<CupMesh key={z.id} position={[z.at[0], 0, z.at[1]]} lit={active} figureSet={host.figureSet} onPress={active ? () => tap(spot) : undefined} hover={host.hover} />];
      }
      default:
        return [];
    }
  });
  const frames = zones.map((z) => <ZoneFrame key={z.id} zone={z} />);
  return (
    <group>
      {!passive &&
        zones.map((z) => {
          // Nachziehstapel beschriften; er leuchtet, wenn man ziehen darf oder muss.
          if ((z.kind !== 'stock' && z.kind !== 'points') || !z.takeLabel || (z.kind === 'stock' && z.count === 0 && !canTake(z.id))) return null;
          const at = z.kind === 'stock' ? z.at : z.points[0]!;
          const spot = { zone: z.id, at: 0 };
          const active = spec.actions.some((a) => a.kind === 'take' && spotKey(a.path[0]!) === spotKey(spot));
          return <DrawMark key={`${z.id}-ziehen`} at={at} label={z.takeLabel} active={active} onPress={active ? () => tap(spot) : undefined} />;
        })}
      {passive ? <Merged version={JSON.stringify(zones.filter((z) => z.kind === 'grid' || z.kind === 'points'))}>{frames}</Merged> : frames}
      {/* Karten (S4) */}
      {passive ? (
        <>
          <Merged version={JSON.stringify([zones.filter((z) => CARD_KINDS.has(z.kind)), spec.objects.filter(isCard), spec.seating, cardFlights.flights.map((f) => f.key)])}>{zoneNodes(zones.filter((z) => CARD_KINDS.has(z.kind)))}</Merged>
          {zoneNodes(zones.filter((z) => !CARD_KINDS.has(z.kind)))}
        </>
      ) : (
        zoneNodes(zones)
      )}
      <CardFlights flights={cardFlights.flights} onDone={cardFlights.done} />
      {/* Steine auf Brett und Gestell */}
      {spec.objects.filter(isTile).map(renderTile)}
      {boardObjects.map((o, idx) => {
        const zone = zoneById.get(o.spot.zone)!;
        const p = spotPosition(zone, o.spot.at);
        if (zone.kind === 'rack') {
          const isNew = seenRackIds.current !== null && !seenRackIds.current.has(o.id);
          const startY = RACK_BASE + zone.rows * zone.cell + 0.035;
          return (
            <group key={o.id} position={[0, 0, RACK_Z]}>
              <FallingDisc startY={startY} targetY={p[1]} animate={isNew} drained={leverPulled} drainIndex={idx} onImpact={() => host.onImpact?.('chip')}>
                {renderObject(o, p, zone.cell, { inRack: true })}
              </FallingDisc>
            </group>
          );
        }
        return renderObject(o, zone.kind === 'grid' && zone.lift ? [p[0], p[1] + zone.lift, p[2]] : p, pieceSize(zone, zones, o.shape));
      })}
      {/* Geschlagene/entfernte Figuren fliegen im Bogen zum Spielrand (#1477) */}
      {departing.map((entry) => (
        <DepartingPiece
          key={entry.key}
          entry={entry}
          figureSet={host.figureSet}
          onDone={(k) => setDeparting((cur) => cur.filter((d) => d.key !== k))}
        />
      ))}
      {/* Vier in einer Reihe: Auslöse-Hebel am Partieende zum Leeren des Gestells (#1460) */}
      {!passive && rack?.kind === 'rack' && spec.actions.length === 0 && rackDiscIds.length > 0 && (
        <RackLever
          x={(rack.cols * rack.cell) / 2 + 0.018}
          y={RACK_BASE + 0.025}
          z={RACK_Z}
          pulled={leverPulled}
          onToggle={() => setLeverPulled((v) => !v)}
        />
      )}
      {/* Vorräte */}
      {zones.map((z) => {
        if (z.kind !== 'supply') return null;
        const start: Spot = { zone: z.id, at: 0 };
        const isStart = starts.has(spotKey(start));
        const held = grab.held?.id === spotKey(start);
        const size = pieceSize(z, zones);
        if (z.style === 'lid') {
          return (
            <CaptureLid
              key={z.id}
              at={z.at}
              count={z.count ?? 0}
              color={z.color}
              piece={z.piece}
              renderPiece={(look) => <PieceMesh look={look} size={0.02} figureSet={host.figureSet} />}
            />
          );
        }
        if (z.style === 'bowl') {
          if (!isStart) return null;
          return (
            <host.Bowl key={z.id} x={z.at[0]} z={z.at[1]} onGrab={(e) => grab.begin(spotKey(start), z.at[0], z.at[1], e)}>
              {!held && (
                <group position={[0, 0.04, 0]}>
                  <PieceMesh look={z.piece} size={size} />
                </group>
              )}
            </host.Bowl>
          );
        }
        if (z.style === 'single') {
          if (!isStart) return null;
          const y = z.y ?? 0.1;
          return (
            <group
              key={z.id}
              position={[0, 0, RACK_Z]}
              onPointerDown={(e) => {
                e.stopPropagation();
                grab.begin(spotKey(start), z.at[0], y, e);
              }}
            >
              {!held && (
                <group position={[z.at[0], y, 0]}>
                  <PieceMesh look={z.piece} size={size} />
                </group>
              )}
              <mesh position={[z.at[0], y, 0]} visible={false}>
                <boxGeometry args={[size, size, 0.03]} />
              </mesh>
            </group>
          );
        }
        // Reihe: abzählbare Steine; der letzte ist greifbar, wenn man daraus setzen darf.
        const stones = spec.objects.filter((o): o is PieceObject => isPiece(o) && o.spot.zone === z.id);
        return (
          <group key={z.id}>
            {stones.map((o, k) => {
              const last = k === stones.length - 1;
              if (last && held) return null;
              const p = spotPosition(z, o.spot.at);
              return (
                <group
                  key={o.id}
                  position={[p[0], 0.016, p[2]]}
                  onPointerDown={(e) => {
                    if (!last || !isStart || path.length > 0) return;
                    e.stopPropagation();
                    grab.begin(spotKey(start), p[0], p[2], e);
                  }}
                >
                  <PieceMesh look={o} size={size} />
                </group>
              );
            })}
          </group>
        );
      })}
      {/* Gegriffener Stein */}
      {grab.held && heldLook && (
        rack?.kind === 'rack' ? (
          <group position={[grab.held.x, grab.held.z, RACK_Z]}>
            <PieceMesh look={heldLook} size={rack.cell} glow />
          </group>
        ) : (
          <group position={[grab.held.x, heldLook.shape === 'stone' ? 0.016 : 0.07, grab.held.z]}>
            <PieceMesh look={heldLook} size={heldSpot ? pieceSize(zoneById.get(heldSpot.zone), zones) : 0.018} glow={heldLook.shape === 'stone'} figureSet={host.figureSet} />
          </group>
        )
      )}
      {grab.held && heldTile && <TileMesh tile={heldTile} size={tileSize(zoneById.get(heldTile.spot.zone))} position={[grab.held.x, 0.03, grab.held.z]} selected />}
      {grab.held && heldFigure && <FigureMesh figure={heldFigure} position={[grab.held.x, 0.03, grab.held.z]} facing={0} selected />}
      {grab.held && heldSpot && zoneById.get(heldSpot.zone)?.kind === 'hero' && (
        <HeroMesh zone={zoneById.get(heldSpot.zone) as Extract<Zone, { kind: 'hero' }>} position={[grab.held.x, 0.02, grab.held.z]} facing={0} selected />
      )}
      {rack ? <group position={[0, 0, RACK_Z]}>{grab.layer}</group> : grab.layer}
      {/* Feld, das ein Klick bzw. das Loslassen träfe */}
      {(() => {
        const key = grab.held ? grab.held.over : pointed;
        if (!host.screenPointer || key === undefined || key === null) return null;
        const spot = parse(String(key));
        const zone = zoneById.get(spot.zone);
        const area = zone && hitArea(zone);
        if (!zone || !area || !(grab.held || litKeys.has(String(key)) || pathKeys.has(String(key)) || starts.has(String(key)))) return null;
        const p = spotPosition(zone, spot.at);
        return <HoverMark position={[p[0], p[1] + 0.003, p[2]]} area={area} />;
      })()}
      {/* Zeiger der anderen: Ring in Platzfarbe mit dunklem Rand, nimmt keine Klicks. */}
      {markers?.map((marker) => {
        const p = markerPos(marker);
        if (!p) return null;
        return (
          <group key={`zeiger-${marker.seat}-${marker.zone}-${marker.at}`} position={p} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh renderOrder={5} raycast={() => null}>
              <ringGeometry args={[0.017, 0.031, 32]} />
              <meshBasicMaterial color="#1d1510" transparent opacity={0.7} depthTest={false} toneMapped={false} />
            </mesh>
            <mesh renderOrder={6} raycast={() => null}>
              <ringGeometry args={[0.02, 0.028, 32]} />
              <meshBasicMaterial color={marker.color ?? SEAT_COLORS[marker.seat % SEAT_COLORS.length]} transparent depthTest={false} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      {/* Fokus des Steuerkreuzes */}
      {cursorPos && (
        <mesh position={cursorPos} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
          <ringGeometry args={[0.022, 0.03, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} toneMapped={false} />
        </mesh>
      )}
      {/* Ziele */}
      {(grab.held && heldSpot ? dropTargets(spec.actions, heldSpot, unordered) : lit).map((s) => {
        const zone = zoneById.get(s.zone);
        // Belegte Stellen sind selbst antippbar (Stein); Gestell-Ziele sind Spalten, keine Felder.
        if (!zone || zone.kind === 'supply' || (zone.kind !== 'rack' && occupied.has(spotKey(s)))) return null;
        // Karten leuchten selbst (Hand, Stapel, fremde Hand); nur Knöpfe brauchen ein eigenes Ziel.
        if (zone.kind === 'hand' || zone.kind === 'pile' || zone.kind === 'stock' || zone.kind === 'row' || zone.kind === 'seat-hand' || zone.kind === 'trick' || zone.kind === 'chips' || zone.kind === 'hero' || zone.kind === 'mana' || zone.kind === 'dice' || zone.kind === 'cup' || zone.kind === 'bell' || zone.kind === 'sign' || zone.kind === 'entry' || zone.kind === 'meter') return null;
        const label = labelAt(s);
        // Freier Sockel: Karte hier als Figur ausspielen.
        if (zone.kind === 'arena') {
          const p = arenaSlot(zone, s.at, spec);
          return <Target key={spotKey(s)} position={[p[0], p[1] + 0.002, p[2]]} size={0.03} onPress={() => tap(s)} label={label} hover={host.hover} />;
        }
        if (zone.kind === 'grid') return <Target key={spotKey(s)} position={[spotPosition(zone, s.at)[0], 0.02, spotPosition(zone, s.at)[2]]} size={zone.cell / 3} area={hitArea(zone)} onPoint={host.screenPointer ? point(spotKey(s)) : undefined} onPress={() => tap(s)} label={label} hover={host.hover} faint={!!zone.finish && lit.length > 30} />;
        if (zone.kind === 'points') {
          const [x, y, z] = spotPosition(zone, s.at);
          return <Target key={spotKey(s)} position={[x, y + 0.001, z]} size={host.screenPointer ? Math.min(0.018, (spacings.get(zone.id) ?? 0.06) * 0.49) : 0.018} area={hitArea(zone)} onPoint={host.screenPointer ? point(spotKey(s)) : undefined} onPress={() => tap(s)} label={label} hover={host.hover} strong color={zone.spots?.[s.at]?.hex ? HEX_TARGET : undefined} />;
        }
        if (zone.kind === 'rack')
          return (
            <group key={spotKey(s)} position={[0, 0, RACK_Z]}>
              <ColumnTarget x={rackColumnX(zone, s.at)} y={RACK_BASE + (zone.rows * zone.cell) / 2} width={zone.cell} height={zone.rows * zone.cell} onPress={() => tap(s)} label={label} hover={host.hover} />
            </group>
          );
        if (zone.kind === 'buttons') {
          const b = zone.buttons[s.at]!;
          if (!b.at && (!floatingButtons || !floating.has(spotKey(s)))) return null;
          const width = b.at ? 0.05 : arena ? 0.22 : Math.max(0.07, Math.min(0.2, [...b.label].length * 0.013 + 0.03));
          return <host.Button key={spotKey(s)} label={b.label} position={b.at ?? targetPos(s)} rotation={[-Math.PI / 3, 0, 0]} width={width} height={0.035} onPress={() => tap(s)} />;
        }
        return null;
      })}
      {paged && floatingButtons && <host.Button label={`weitere ${pageNow + 1}/${pages} ›`} position={floatSlot(visibleButtons.length)} rotation={[-Math.PI / 3, 0, 0]} width={0.16} height={0.035} onPress={() => setButtonPage((p) => p + 1)} />}
    </group>
  );
}
