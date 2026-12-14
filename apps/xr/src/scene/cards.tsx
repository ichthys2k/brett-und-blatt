/**
 * Karten in VR (#350, S4c #967): eigener Fächer vor einem bzw. an der Haltehand, Ablage und Stich in
 * der Tischmitte, verdeckte Hände vor den Mitspielern, Holzmarken beim Poker. Keine Spielregeln: Was
 * wo liegt, kommt aus der Tischbeschreibung des Spiels (`src/tisch.ts`), was man tun kann, aus deren
 * Handlungen – Antippen und Greifen laufen über `select`/`drop` des Tisch-Baukastens, wie im Web-3D.
 * Mehrere Karten wählt man in beliebiger Reihenfolge; Reizen, Ansagen und Einsätze stehen als
 * Ansage-Tafeln neben dem Fächer. Kartenbild und Marken stammen aus `tisch3d`; VR-eigen bleiben der
 * Fächer an der Hand, Greifen und Werfen und die Kartenflüge.
 */
import { drop, dropTargets, highlighted, select, selectionSets, spotKey, type SelectResult, type Spot, type TableSpec } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { ChipStack, cardBackMaps, cardTexture } from '@brett-und-blatt/tisch3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGrab } from './grab';
import { fanSlot, isThrow, type Sample } from './fan-layout';
import { choiceOffset } from '../ui-state';
import { fanAttached, fanMode, fanYaw, handAnchor, onFanModeChange } from '../hand-fan';
import type { Group } from 'three';
import { seatAngle } from './Seats';
import { TABLE_CENTER, TABLE_RADIUS } from './Tavern';
import { GOLD } from './text';
import { Button3D, Sign } from './ui3d';
import { NO_FLIGHTS, cardViewFromTable, diffFlights, fanHint, trickCounts, type CardView, type Face, type Flights, type Origin } from './card-views';
import { tableFor } from '../tables';
import { pulse } from '../haptics';

export { isCardGame } from './card-views';


// ---------------------------------------------------------------------------
// Darstellung

const W = 0.064;
const H = 0.096;
/** Dauer eines Kartenflugs in Sekunden und Höhe des Bogens. */
const FLY_SECONDS = 0.4;
const FLY_ARC = 0.1;

type Euler3 = [number, number, number, ('XYZ' | 'YXZ')?];

export function Card({ face, position, rotation, highlight, selected, onPress, scale = 1, flyFrom, flyDelay = 0 }: { face: Face | null; position: [number, number, number]; rotation?: Euler3; highlight?: boolean; selected?: boolean; onPress?: () => void; scale?: number; flyFrom?: [number, number, number]; flyDelay?: number }) {
  const [hover, setHover] = useState(false);
  // Kartenflug (#366): Nur beim Entstehen der Karte; danach gelten wieder die Eigenschaften.
  const [landed, setLanded] = useState(!flyFrom);
  const group = useRef<Group>(null);
  const startedAt = useRef<number | null>(null);
  useFrame((state) => {
    const g = group.current;
    if (!flyFrom || landed || !g) return;
    if (startedAt.current === null) startedAt.current = state.clock.elapsedTime + flyDelay;
    const t = (state.clock.elapsedTime - startedAt.current) / FLY_SECONDS;
    if (t >= 1) {
      setLanded(true);
      return;
    }
    const k = t <= 0 ? 0 : 1 - (1 - t) * (1 - t);
    g.position.set(flyFrom[0] + (position[0] - flyFrom[0]) * k, flyFrom[1] + (position[1] - flyFrom[1]) * k + Math.sin(Math.PI * k) * FLY_ARC, flyFrom[2] + (position[2] - flyFrom[2]) * k);
    const r = rotation ?? [0, 0, 0];
    g.rotation.set(r[0] + 0.9 * (1 - k), r[1], r[2], r[3] ?? 'XYZ');
  });
  return (
    <group ref={group} position={landed ? position : flyFrom} rotation={rotation} scale={scale * (hover && onPress ? 1.08 : 1)}>
      <mesh
        onClick={
          onPress
            ? (e) => {
                e.stopPropagation();
                onPress();
              }
            : undefined
        }
        onPointerOver={(e) => {
          if (!onPress) return;
          e.stopPropagation();
          setHover(true);
        pulse('hover');
        }}
        onPointerOut={() => setHover(false)}
      >
        <planeGeometry args={[W, H]} />
        {face ? (
          <meshBasicMaterial map={cardTexture(face)} transparent toneMapped={false} />
        ) : (
          // Rückseite mit Leinen und Prägung (#1559): leuchtet größtenteils selbst, das Licht zeichnet nur das Relief.
          <meshLambertMaterial {...cardBackMaps()} map={cardTexture(null)} emissive="#ffffff" emissiveMap={cardTexture(null)} emissiveIntensity={0.9} color="#262626" transparent toneMapped={false} />
        )}
      </mesh>
      {(highlight || selected) && (
        <mesh position={[0, 0, -0.0008]}>
          <planeGeometry args={[W + 0.008, H + 0.008]} />
          <meshBasicMaterial color={selected ? '#2f5d3a' : GOLD} transparent opacity={0.9} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Merkt sich die letzte Sicht und liefert, woher die neuen Karten dieser Version kamen (#366). */
let flightMemory: { gameId: string; round: number; version: number; view: CardView; flights: Flights } | null = null;

function flightsFor(game: GameMessage, view: CardView): Flights {
  const before = flightMemory;
  if (before && before.gameId === game.gameId && before.round === game.round && before.version === game.version) return before.flights;
  const newRound = !before || before.gameId !== game.gameId || before.round !== game.round;
  const deal = newRound && game.version <= 2;
  const flights = newRound ? (deal ? diffFlights(null, view, { mySeat: game.yourSeat, deal: true }) : NO_FLIGHTS) : diffFlights(before!.view, view, { mySeat: game.yourSeat, deal: false });
  flightMemory = { gameId: game.gameId, round: game.round, version: game.version, view, flights };
  return flights;
}

/** Hand eines Gegners (#366): aufrechter Fächer an seinem Platz, die Rücken zur Tischmitte. */
function OpponentHand({ seat, angle, count, newCount, stock, y, onPress, highlight }: { seat: number; angle: number; count: number; newCount: number; stock: [number, number, number]; y: number; onPress?: (index: number) => (() => void) | undefined; highlight?: (index: number) => boolean }) {
  const shown = Math.min(count, 14);
  const spread = Math.min(0.045, 0.34 / Math.max(shown, 1));
  const r = TABLE_RADIUS - 0.06;
  const base: [number, number] = [TABLE_CENTER[0] + Math.sin(angle) * r, TABLE_CENTER[2] + Math.cos(angle) * r];
  return (
    <group>
      {Array.from({ length: shown }, (_, i) => {
        const offset = i - (shown - 1) / 2;
        const position: [number, number, number] = [base[0] + Math.cos(angle) * offset * spread, y + 0.1 - Math.abs(offset) * 0.002, base[1] - Math.sin(angle) * offset * spread];
        const fresh = i >= shown - newCount;
        return (
          <Card
            key={`${seat}-${i}`}
            face={null}
            position={position}
            rotation={[-0.3, angle + Math.PI, offset * 0.04, 'YXZ']}
            scale={0.8}
            highlight={highlight?.(i)}
            onPress={onPress?.(i)}
            flyFrom={fresh ? stock : undefined}
            flyDelay={fresh ? (i - (shown - newCount)) * 0.08 : 0}
          />
        );
      })}
    </group>
  );
}

/** Ansage-Tafeln auf einmal (Reizwerte im Skat sind über 60): mehr blättert man mit „weitere“. */
const BUTTONS_PER_PAGE = 8;
const NONE: ReadonlySet<string> = new Set();
const EMPTY_SPEC: TableSpec = { zones: [], objects: [], actions: [] };

export function CardTable({ game, onMove }: { game: GameMessage; onMove: (move: unknown) => void }) {
  const spec = useMemo(() => tableFor(game) ?? EMPTY_SPEC, [game]);
  const actions = spec.actions;
  const { supplies, unordered } = useMemo(() => selectionSets(spec), [spec]);
  // Auswahl des Tisch-Baukastens: bisher gewählte Stellen (bei Mehrkartenzügen die Karten, aufsteigend).
  const [path, setPath] = useState<Spot[]>([]);
  const [page, setPage] = useState(0);
  const actionsKey = useMemo(() => JSON.stringify(actions), [actions]);
  useEffect(() => {
    setPath([]);
    setPage(0);
  }, [actionsKey]);
  // Fächer an der Haltehand (#384): folgt der linken Hand, solange sie über dem Tisch angehoben ist.
  const fan = useRef<Group>(null);
  const [onHand, setOnHand] = useState(false);
  const [, redrawMode] = useState(0);
  useEffect(() => onFanModeChange(() => redrawMode((n) => n + 1)), []);
  useFrame(() => {
    const attached = fanAttached(fanMode(), handAnchor.active, handAnchor.y, TABLE_CENTER[1]);
    setOnHand((before) => (before === attached ? before : attached));
    if (!fan.current) return;
    if (attached) {
      fan.current.position.set(handAnchor.x, handAnchor.y + 0.1, handAnchor.z);
      fan.current.rotation.y = fanYaw([handAnchor.x, handAnchor.z], [handAnchor.headX, handAnchor.headZ]);
      fan.current.scale.setScalar(0.8);
    } else {
      fan.current.position.set(0, TABLE_CENTER[1] + 0.003 + 0.11, TABLE_CENTER[2] + TABLE_RADIUS - 0.2);
      fan.current.rotation.y = 0;
      fan.current.scale.setScalar(1);
    }
  });
  // Gewonnene Stiche (#390): verdeckter Stapel beim Gewinner; der neueste Stich gleitet aus der Tischmitte dorthin.
  const stacks = trickCounts(game);
  const stackSeen = useRef<number[] | null>(null);
  const stackBefore = stackSeen.current;
  useEffect(() => {
    stackSeen.current = stacks;
  });
  const samples = useRef<Sample[]>([]);

  const view: CardView = cardViewFromTable(spec);
  const flights = flightsFor(game, view);
  const y = TABLE_CENTER[1] + 0.003;
  const count = spec.seating?.count ?? game.seats.length;
  const me = spec.seating?.me ?? game.yourSeat;

  // Stellen des Tischs: Hand, Stapel, Ablagen, fremde Hände, Ansage-Tafeln.
  const lit = highlighted(actions, path, supplies, unordered);
  const litKeys = new Set(lit.map(spotKey));
  const pathKeys = new Set(path.map(spotKey));
  const active = (spot: Spot) => litKeys.has(spotKey(spot)) || pathKeys.has(spotKey(spot));
  const handSpot = (at: number): Spot => ({ zone: 'hand', at });
  const stockZone = spec.zones.find((z) => z.kind === 'stock');
  const stockSpot: Spot | null = stockZone ? { zone: stockZone.id, at: 0 } : null;
  const canDraw = stockSpot !== null && litKeys.has(spotKey(stockSpot));
  const pileZones = spec.zones.filter((z) => z.kind === 'pile');
  const seatHandZone = (seat: number) => spec.zones.find((z) => z.kind === 'seat-hand' && z.seat === seat);
  const buttons = spec.zones.flatMap((z) => (z.kind === 'buttons' ? z.buttons.map((b, at) => ({ spot: { zone: z.id, at }, label: b.label })) : [])).filter((b) => litKeys.has(spotKey(b.spot)));
  const pickedCount = path.filter((s) => s.zone === 'hand').length;

  const apply = (r: SelectResult | null) => {
    if (!r) return;
    if (r.kind === 'move') {
      setPath([]);
      onMove(game.legalMoves[r.action.move]);
    } else if (r.kind === 'more') setPath(r.path);
    else setPath([]);
  };
  const tap = (spot: Spot) => apply(select(actions, path, spot, supplies, unordered));
  const atOf = (id: string) => view.hand.find((c) => c.id === id)?.at;

  const n = view.hand.length;
  // An der Hand liegen die Karten weiter auseinander: Mit Strahl und Pinch trifft man sonst die Nachbarkarte.
  const widen = onHand ? 1.3 : 1;
  const fanZ = TABLE_CENTER[2] + TABLE_RADIUS - 0.2;
  const pileX = (k: number) => TABLE_CENTER[0] + 0.05 + (k - (view.piles.length - 1) / 2) * 0.1;
  // Ist der Stapel leer, darf aber gezogen werden (die Ablage wird gemischt), liegt trotzdem eine Karte da.
  const stockShown = Math.max(canDraw ? 1 : 0, Math.min(6, Math.ceil(view.stock / 5)));
  const stockPos: [number, number, number] = [TABLE_CENTER[0] - (view.rows.length ? 0.32 : 0.08) - (view.piles.length > 1 ? 0.08 : 0), y + 0.01, TABLE_CENTER[2]];
  const handPos = (index: number, total: number): [number, number, number] => {
    const slot = fanSlot(index, total);
    return [slot.x, y + 0.11 + slot.dy, fanZ + slot.dz];
  };
  /** Weltposition, von der eine Karte losfliegt (#366). */
  const startOf = (origin: Origin | null | undefined): [number, number, number] | undefined => {
    if (!origin) return undefined;
    if (origin.kind === 'stock') return stockPos;
    if (origin.kind === 'hand') return handPos(origin.index, origin.count);
    if (origin.seat === me) return handPos(0, 1);
    const a = seatAngle(origin.seat, me, count);
    const r = TABLE_RADIUS - 0.06;
    return [TABLE_CENTER[0] + Math.sin(a) * r, y + 0.1, TABLE_CENTER[2] + Math.cos(a) * r];
  };
  // Greifen (#384): Karte aus dem Fächer (oder oberste vom Stapel) nehmen und auf die Ablage bzw. in die Mitte legen.
  const grab = useGrab<string>({
    size: 1.4,
    heldKind: 'card',
    floorY: y + 0.14,
    floorCenter: [TABLE_CENTER[0], TABLE_CENTER[2]],
    radius: 0.3,
    targets: (id) => {
      const at = id === 'stock' ? undefined : atOf(id);
      // Gibt es eine Ablage als nächsten Schritt (Speed: zwei Stapel), zielt man auf sie; sonst zählt die Mitte.
      const piles = at === undefined ? [] : dropTargets(actions, handSpot(at), unordered).filter((s) => pileZones.some((z) => z.id === s.zone));
      if (piles.length) return piles.map((s) => ({ id: spotKey(s), x: pileX(pileZones.findIndex((z) => z.id === s.zone)), z: TABLE_CENTER[2] }));
      return [{ id: 'mitte', x: TABLE_CENTER[0], z: TABLE_CENTER[2] }];
    },
    onTrack: (x, z) => {
      samples.current.push({ x, z, t: performance.now() });
      if (samples.current.length > 8) samples.current.shift();
    },
    // Antippen (#585): Beim Druck verschwindet die Karte aus dem Fächer, ihr `onClick` kommt nicht mehr an.
    onTap: (id) => {
      samples.current = [];
      if (id === 'stock') {
        if (stockSpot) tap(stockSpot);
      } else {
        const at = atOf(id);
        if (at !== undefined) tap(handSpot(at));
      }
    },
    onDrop: (id, to) => {
      // Ein schneller Wurf Richtung Mitte zählt wie Ablegen (#384).
      const thrown = to === null && isThrow(samples.current, [TABLE_CENTER[0], TABLE_CENTER[2]]);
      samples.current = [];
      if (to === null && !thrown) return;
      if (id === 'stock') {
        if (stockSpot) tap(stockSpot);
        return;
      }
      const at = atOf(id);
      if (at === undefined) return;
      if (typeof to === 'string' && to !== 'mitte' && path.length === 0) {
        const [zone, spotAt] = [to.slice(0, to.lastIndexOf(':')), Number(to.slice(to.lastIndexOf(':') + 1))];
        apply(drop(actions, handSpot(at), { zone, at: spotAt }, unordered));
      } else tap(handSpot(at));
    },
  });
  if (spec === EMPTY_SPEC) return null;

  const heldFace = grab.held ? (grab.held.id === 'stock' ? null : (view.hand.find((c) => c.id === grab.held!.id)?.face ?? null)) : null;
  const playable = view.hand.some((c) => litKeys.has(spotKey(handSpot(c.at))));
  // Hinweis am Fächer (#350): Was kann ich gerade tun? Steht über dem Fächer und wandert mit ihm an die Hand.
  const hint = fanHint({
    held: Boolean(grab.held),
    playable,
    single: actions.some((a) => a.path.length >= 1 && a.path[0]!.zone === 'hand' && a.path[1]?.zone !== 'hand'),
    picked: pickedCount,
    choosing: lit.some((s) => s.zone === 'wahl'),
    canDraw,
    canDrawFromNeighbor: lit.some((s) => spec.zones.some((z) => z.kind === 'seat-hand' && z.id === s.zone)),
  });
  // Ansage-Tafeln: Wahl, „Ausspielen“, Reizen, Ansagen, Einsätze; bei vielen seitenweise.
  const paged = buttons.length > BUTTONS_PER_PAGE;
  const perPage = paged ? BUTTONS_PER_PAGE - 1 : BUTTONS_PER_PAGE;
  const pages = Math.max(1, Math.ceil(buttons.length / perPage));
  const shownButtons = buttons.slice((page % pages) * perPage, (page % pages) * perPage + perPage);
  const tiles: { key: string; label: string; onPress: () => void; active?: boolean }[] = shownButtons.map((b) => ({ key: spotKey(b.spot), label: b.label, onPress: () => tap(b.spot), active: b.spot.zone === 'ausspielen' }));
  if (paged) tiles.push({ key: 'weitere', label: `weitere ${(page % pages) + 1}/${pages} ›`, onPress: () => setPage((p) => p + 1) });
  if (path.length > 0) tiles.push({ key: 'aufheben', label: 'Auswahl aufheben', onPress: () => setPath([]) });
  const columns = tiles.length > 4 ? 2 : 1;
  const tileW = columns === 2 ? 0.21 : 0.42;
  let dealt = 0;
  return (
    <group>
      {grab.held && <Card face={heldFace} position={[grab.held.x, y + 0.16, grab.held.z]} rotation={[-Math.PI / 2.6, 0, 0]} scale={1.15} highlight />}
      {grab.layer}
      <group ref={fan}>
      {hint.length > 0 && <Sign lines={hint} position={[0, 0.12 + hint.length * 0.011, -0.01]} rotation={[-0.25, 0, 0]} width={0.3} height={hint.length * 0.022} passive />}
      <group position={[0, -(y + 0.11), -fanZ]}>
      {view.hand.map((card, i) => {
        const slot = fanSlot(i, n, widen);
        const spot = handSpot(card.at);
        const isPlayable = active(spot);
        const picked = pathKeys.has(spotKey(spot));
        if (grab.held?.id === card.id) return null;
        return (
          <group
            key={card.id}
            onPointerDown={(e) => {
              // Greifen nur, solange keine Mehrkartenwahl läuft; sonst sammelt Antippen.
              if (!isPlayable || path.length > 0) return;
              e.stopPropagation();
              grab.begin(card.id, slot.x, fanZ + slot.dz, e);
            }}
          >
          <Card
            face={card.face}
            position={[slot.x, y + 0.11 + (isPlayable ? 0.012 : 0) + (picked ? 0.02 : 0) + slot.dy, fanZ + slot.dz + i * 0.0005]}
            rotation={[-0.55, 0, slot.tilt]}
            highlight={isPlayable}
            selected={picked}
            onPress={isPlayable ? () => tap(spot) : undefined}
            flyFrom={onHand ? undefined : startOf(flights.handDraws[card.id])}
            flyDelay={flights.handDraws[card.id] ? dealt++ * 0.08 : 0}
          />
          </group>
        );
      })}
      </group>
      </group>
      {view.piles.map((face, k) => {
        const zone = pileZones[k];
        const spot = zone ? { zone: zone.id, at: 0 } : null;
        const target = spot !== null && path.length > 0 && litKeys.has(spotKey(spot));
        const position: [number, number, number] = [pileX(k), y + 0.001, TABLE_CENTER[2]];
        if (!face && !target) return null;
        return <Card key={`pile-${k}`} face={face} position={position} rotation={[-Math.PI / 2, 0, 0]} scale={1.2} highlight={target} onPress={target ? () => tap(spot!) : undefined} flyFrom={startOf(flights.piles[k])} />;
      })}
      {view.rows.map((row, r) => (
        <group key={`row-${r}`} position={[TABLE_CENTER[0], y + 0.001, TABLE_CENTER[2] - 0.05 + (r - (view.rows.length - 1) / 2) * 0.1]}>
          {row.map((face, k) => (
            <Card key={k} face={face} position={[(k - (row.length - 1) / 2) * 0.072, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={view.rows.length > 2 ? 0.85 : 1} />
          ))}
        </group>
      ))}
      {stockShown > 0 && (
        <group
          onPointerDown={(e) => {
            if (!canDraw) return;
            e.stopPropagation();
            grab.begin('stock', stockPos[0], stockPos[2], e);
          }}
        >
        <group position={[stockPos[0], y, stockPos[2]]}>
          {Array.from({ length: stockShown }, (_, k) => (
            <Card key={k} face={null} position={[0, 0.001 + k * 0.0015, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1.2} highlight={canDraw && k === stockShown - 1} onPress={canDraw && stockSpot ? () => tap(stockSpot) : undefined} />
          ))}
        </group>
        </group>
      )}
      {view.trick.map((t, k) => {
        const angle = seatAngle(t.seat, me, count);
        return t.faces.map((face, j) => (
          <Card
            key={`${t.seat}-${k}-${j}`}
            face={face}
            position={[TABLE_CENTER[0] + Math.sin(angle) * 0.09 + Math.cos(angle) * (j - (t.faces.length - 1) / 2) * 0.03, y + 0.001 + (k + j) * 0.001, TABLE_CENTER[2] + Math.cos(angle) * 0.09 - Math.sin(angle) * (j - (t.faces.length - 1) / 2) * 0.03]}
            rotation={[-Math.PI / 2, 0, angle]}
            scale={1.1}
            flyFrom={startOf(flights.trick[k])}
          />
        ));
      })}
      {stacks &&
        game.seats.map((_, seat) => {
          const won = stacks[seat] ?? 0;
          if (won === 0) return null;
          const angle = seatAngle(seat, me, count);
          const r = TABLE_RADIUS - 0.22;
          const sx = TABLE_CENTER[0] + Math.sin(angle) * r + Math.cos(angle) * 0.2;
          const sz = TABLE_CENTER[2] + Math.cos(angle) * r - Math.sin(angle) * 0.2;
          const shown = Math.min(won, 8);
          const grew = stackBefore !== null && won > (stackBefore[seat] ?? 0);
          return (
            <group key={`stack-${seat}`}>
              {Array.from({ length: shown }, (_, k) => (
                <Card
                  key={k === shown - 1 ? `top-${won}` : k}
                  face={null}
                  position={[sx, y + 0.001 + k * 0.0015, sz]}
                  rotation={[-Math.PI / 2, 0, angle]}
                  scale={0.9}
                  flyFrom={k === shown - 1 && grew ? [TABLE_CENTER[0], y + 0.05, TABLE_CENTER[2]] : undefined}
                />
              ))}
              <Sign lines={[`${won}`]} position={[sx, y + 0.03 + shown * 0.0015, sz]} rotation={[-0.6, angle + Math.PI, 0]} width={0.06} height={0.035} />
            </group>
          );
        })}
      {/* Holzmarken (Poker): vor jedem Platz zwischen Hand und Mitte, der Pot neben der Mitte; ohne Geldbild. */}
      {spec.zones.map((z) => {
        if (z.kind !== 'chips' || z.amount <= 0) return null;
        const angle = z.seat === null ? 0 : seatAngle(z.seat, me, count);
        const r = z.seat === null ? 0 : TABLE_RADIUS - 0.3;
        const side = z.seat === null ? -0.14 : -0.2;
        const at: [number, number, number] = [TABLE_CENTER[0] + Math.sin(angle) * r + Math.cos(angle) * side, y, TABLE_CENTER[2] + Math.cos(angle) * r - Math.sin(angle) * side + (z.seat === null ? 0.08 : 0)];
        return (
          <group key={z.id}>
            <ChipStack position={at} amount={z.amount} />
            <Sign lines={[`${z.amount}`]} position={[at[0], y + 0.09, at[2]]} rotation={[-0.4, angle, 0]} width={0.07} height={0.03} passive />
          </group>
        );
      })}
      {view.others.map((o) => {
        const angle = seatAngle(o.seat, me, count);
        const r = TABLE_RADIUS - 0.14;
        const position: [number, number, number] = [TABLE_CENTER[0] + Math.sin(angle) * r, y, TABLE_CENTER[2] + Math.cos(angle) * r];
        // Handkarten der anderen: aufrechter Fächer an ihrem Platz (#366); leuchtend, wo man ziehen darf (Schwarzer Peter).
        const zone = seatHandZone(o.seat);
        const spotAt = (i: number): Spot | null => (zone ? { zone: zone.id, at: i } : null);
        const drawable = (i: number) => {
          const spot = spotAt(i);
          return spot !== null && litKeys.has(spotKey(spot));
        };
        const drawing = zone !== undefined && Array.from({ length: o.count }, (_, i) => drawable(i)).some(Boolean);
        return (
          <group key={o.seat}>
            {o.count > 0 && (
              <OpponentHand
                seat={o.seat}
                angle={angle}
                count={o.count}
                newCount={flights.otherDraws[o.seat] ?? 0}
                stock={stockPos}
                y={y}
                highlight={drawing ? drawable : undefined}
                onPress={drawing ? (i) => (drawable(i) ? () => tap(spotAt(i)!) : undefined) : undefined}
              />
            )}
            {(o.open ?? []).map((face, j) => (
              <Card key={j} face={face} position={[position[0] + Math.cos(angle) * (j - ((o.open?.length ?? 1) - 1) / 2) * 0.07, y + 0.002, position[2] - Math.sin(angle) * (j - ((o.open?.length ?? 1) - 1) / 2) * 0.07]} rotation={[-Math.PI / 2, 0, angle]} />
            ))}
          </group>
        );
      })}
      {view.note && <Button3D label={view.note} position={[TABLE_CENTER[0] + 0.05, y + 0.08, TABLE_CENTER[2] - 0.12]} width={0.32} height={0.045} disabled />}
      {/* Ansage-Tafeln; zwei Spalten rücken näher zur Mitte, damit die äußere im Blickfeld bleibt. */}
      {tiles.length > 0 && (
        <group position={[TABLE_CENTER[0] + choiceOffset() * (columns === 2 ? 0.45 : 1), y + 0.36, fanZ - 0.14]} rotation={[-0.4, 0, 0]}>
          {pickedCount > 0 && !lit.some((s) => s.zone === 'ausspielen') && (
            <Button3D label={`${pickedCount} Karte${pickedCount === 1 ? '' : 'n'} gewählt – weitere antippen`} position={[0, 0.045, 0]} width={0.42} height={0.035} disabled />
          )}
          {tiles.map((t, k) => (
            <Button3D
              key={t.key}
              label={t.label}
              position={[columns === 2 ? (k % 2 === 0 ? -0.107 : 0.107) : 0, -Math.floor(k / columns) * 0.045, 0]}
              width={tileW}
              height={0.04}
              active={t.active}
              onPress={() => {
                pulse('hover');
                t.onPress();
              }}
            />
          ))}
        </group>
      )}
    </group>
  );
}
