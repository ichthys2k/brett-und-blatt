import { BRANCHES, DISCOVERIES, discoveryStatus, hasDiscovery, type BrezelbachState, type Branch, type Discovery } from '@brett-und-blatt/brezelbach';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { discoveryArt } from './art';

/*
 * Die Karte der Entdeckungen (#985): Jede Entdeckung ist ein Symbol auf einer Karte, die Striche zeigen, was vorher entdeckt
 * sein muss. Name und genaue Beschreibung erscheinen erst beim Daraufzeigen mit der Maus, beim Tastatur- oder Controller-Fokus
 * und bei langem Druck mit dem Finger (450 ms). Ein kurzer Tipp oder Klick entdeckt bzw. merkt vor, wie bisher in der Liste.
 * Vorlesegeräte bekommen den vollen Text als Beschriftung jedes Knopfes.
 */

/** Platz eines Symbols auf der Karte: Spalte (Mitte) und Reihe (Ebene), beides in Einheiten. */
export interface MapSpot {
  id: string;
  col: number;
  row: number;
}

export interface MapLayout {
  spots: MapSpot[];
  cols: number;
  rows: number;
  /** Spalten je Ast, von links nach rechts. */
  branches: { branch: Branch; start: number; width: number }[];
  edges: { from: string; to: string }[];
}

/**
 * Ordnet die Entdeckungen: ein Ast ist ein Streifen so breit wie seine breiteste Ebene, die Ebene bestimmt die Reihe, mehrere
 * in einer Ebene stehen nebeneinander und sind im Streifen mittig. Rein, damit es sich testen lässt.
 */
export function mapLayout(discoveries: readonly Discovery[] = DISCOVERIES): MapLayout {
  const spots: MapSpot[] = [];
  const branches: MapLayout['branches'] = [];
  let start = 0;
  let rows = 0;
  for (const b of BRANCHES) {
    const list = discoveries.filter((d) => d.branch === b.id);
    const tiers = new Map<number, Discovery[]>();
    for (const d of list) tiers.set(d.tier, [...(tiers.get(d.tier) ?? []), d]);
    const width = Math.max(1, ...[...tiers.values()].map((t) => t.length));
    for (const [tier, items] of tiers) {
      rows = Math.max(rows, tier);
      items.forEach((d, i) => spots.push({ id: d.id, col: start + (width - items.length) / 2 + i + 0.5, row: tier }));
    }
    branches.push({ branch: b.id, start, width });
    start += width;
  }
  const edges = discoveries.flatMap((d) => d.requires.map((from) => ({ from, to: d.id })));
  return { spots, cols: start, rows, branches, edges };
}

const ICONS: Record<string, string> = {
  'royal-hand': '👑',
  'starter-kit': '🧺',
  apprentices: '🧑‍🍳',
  'golden-long': '🔥',
  'click-master': '🖐️',
  'starter-kit-2': '🏘️',
  'meister-bakery': '🏅',
  'long-guild-day': '⏳',
  'guild-league': '🤝',
  'guild-day-plus': '📅',
  'long-fest': '🎪',
  'guild-cap': '💰',
  'meister-guilds': '🏅',
  'oven-1': '🪵',
  'oven-2': '🪵',
  'oven-3': '🔥',
  'oven-4': '🛷',
  'oven-5': '🔥',
  'oven-6': '🌙',
  'oven-7': '🏚️',
  'oven-8': '👑',
  'scriptorium-plus': '📜',
  'sourdough-jar': '🫙',
  'warm-ovens': '♨️',
  'night-watch': '🌙',
  'meister-village': '🏅',
};

/** Wie lange der Finger gedrückt sein muss, bis die Beschreibung erscheint (ms). */
export const LONG_PRESS_MS = 450;

export interface MapNodeInfo {
  trailing: string;
  meta: string;
  ready: boolean;
  done: boolean;
  label: string;
}

export function DiscoveryMap({
  state,
  info,
  queue,
  pick,
}: {
  state: BrezelbachState;
  /** Beschreibung je Entdeckung (Text, Zustand, Beschriftung), vom Baum geliefert. */
  info: (d: Discovery) => MapNodeInfo;
  queue: string[];
  pick: (id: string) => void;
}) {
  const layout = useMemo(() => mapLayout(), []);
  const [shown, setShown] = useState<string | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const spotOf = new Map(layout.spots.map((s) => [s.id, s]));
  const x = (col: number) => (col / layout.cols) * 100;
  const y = (row: number) => ((row - 0.5) / layout.rows) * 100;

  const startPress = (id: string, touch: boolean) => {
    longPressed.current = false;
    if (!touch) return;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      setShown(id);
    }, LONG_PRESS_MS);
  };
  const endPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  const shownDiscovery = shown ? DISCOVERIES.find((d) => d.id === shown) : undefined;
  const shownSpot = shown ? spotOf.get(shown) : undefined;
  const shownInfo = shownDiscovery ? info(shownDiscovery) : undefined;

  return (
    <div className="bzb-map-scroll">
      <div className="bzb-map" style={{ blockSize: `${layout.rows * 92}px` }} role="group" aria-label="Karte der Entdeckungen">
        <svg className="bzb-map-lines" viewBox={`0 0 100 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {layout.edges.map((e) => {
            const a = spotOf.get(e.from);
            const b = spotOf.get(e.to);
            if (!a || !b) return null;
            const x1 = x(a.col);
            const x2 = x(b.col);
            const y1 = y(a.row) + 3.2;
            const y2 = y(b.row) - 3.2;
            const mid = (y1 + y2) / 2;
            return <path key={`${e.from}>${e.to}`} d={`M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`} className={hasDiscovery(state, e.from) ? 'bzb-map-line bzb-map-line-done' : 'bzb-map-line'} />;
          })}
        </svg>
        {layout.branches.map((b) => (
          <span key={b.branch} className="bzb-map-branch" style={{ left: `${x(b.start)}%`, width: `${x(b.width)}%` }}>
            {BRANCHES.find((br) => br.id === b.branch)!.name}
          </span>
        ))}
        {layout.spots.map((spot) => {
          const d = DISCOVERIES.find((x2) => x2.id === spot.id)!;
          const st = discoveryStatus(state, d.id)!;
          const n = info(d);
          const queued = queue.indexOf(d.id) + 1;
          const stateClass = n.done ? 'bzb-map-node-done' : n.ready ? 'bzb-map-node-ready' : queued > 0 ? 'bzb-map-node-queued' : 'bzb-map-node-locked';
          return (
            <button
              key={d.id}
              type="button"
              className={`bzb-map-node ${stateClass}`}
              style={{ left: `${x(spot.col)}%`, top: `${y(spot.row)}%` }}
              data-kns-id={`discovery:${d.id}`}
              aria-label={n.label}
              aria-disabled={n.done || undefined}
              onMouseEnter={() => setShown(d.id)}
              onMouseLeave={() => setShown((s) => (s === d.id ? null : s))}
              onFocus={() => setShown(d.id)}
              onBlur={() => setShown((s) => (s === d.id ? null : s))}
              onPointerDown={(e) => startPress(d.id, e.pointerType === 'touch')}
              onPointerUp={endPress}
              onPointerLeave={endPress}
              onPointerCancel={endPress}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                if (!n.done) pick(d.id);
              }}
            >
              <span className="bzb-map-icon" aria-hidden="true">
                {discoveryArt(d.id, ICONS[d.id] ?? '📜')}
              </span>
              {n.done && !d.repeatable && (
                <span className="bzb-map-badge bzb-map-badge-done" aria-hidden="true">
                  ✓
                </span>
              )}
              {d.repeatable && st.level > 0 && (
                <span className="bzb-map-badge" aria-hidden="true">
                  {st.level}
                </span>
              )}
              {queued > 0 && !n.done && (
                <span className="bzb-map-badge bzb-map-badge-queue" aria-hidden="true">
                  {queued}
                </span>
              )}
            </button>
          );
        })}
        {shownDiscovery && shownSpot && shownInfo && <MapTip discovery={shownDiscovery} spot={shownSpot} cols={layout.cols} left={x(shownSpot.col)} top={y(shownSpot.row)} node={shownInfo} />}
      </div>
    </div>
  );
}

/** Die Beschreibung neben dem Symbol; am linken und rechten Rand so verschoben, dass sie nicht abgeschnitten wird. */
function MapTip({ discovery, spot, cols, left, top, node }: { discovery: Discovery; spot: MapSpot; cols: number; left: number; top: number; node: MapNodeInfo }): ReactNode {
  const edge = spot.col < 1.6 ? 'left' : spot.col > cols - 1.6 ? 'right' : 'mid';
  return (
    <div className={`bzb-map-tip bzb-map-tip-${edge}`} style={{ left: `${left}%`, top: `${top}%` }} aria-hidden="true">
      <strong>
        {discovery.name}
        {discovery.repeatable ? ' ∞' : ''}
      </strong>
      <span>{node.meta}</span>
      <span className="bzb-map-tip-cost">{node.done ? 'entdeckt' : node.trailing}</span>
    </div>
  );
}
