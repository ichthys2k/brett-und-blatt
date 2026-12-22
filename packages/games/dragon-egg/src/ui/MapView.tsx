/** Die Wegkarte: unten der Anfang, oben der Wächter. Wählbar sind nur die nächsten Felder. */
import { NODE_NAMES, openNodes, type MapNode, type NodeType } from '@brett-und-blatt/abenteuer';
import { useEffect, useRef } from 'react';

/** Kleine Zeichen je Feldart aus Grundformen. */
function NodeIcon({ type }: { type: NodeType }) {
  const shapes: Record<NodeType, React.ReactNode> = {
    encounter: <path d="M4 5h16v10H11l-5 5v-5H4Z" />,
    event: <path d="M3 5q5-2 9 1q4-3 9-1v14q-5-2-9 1q-4-3-9-1ZM12 6v14" />,
    campfire: <path d="M12 3q7 7 3 12q-3 3-6 0q-3-4 1-7q0 3 2 3q2-3 0-8ZM4 18l16 4M20 18l-16 4" />,
    merchant: <path d="M5 9h14l-2 12H7ZM8 9q4-9 8 0" />,
    trial: <path d="M12 3l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L3 10l6-1Z" />,
    treasure: <path d="M4 11q0-6 8-6t8 6v9H4ZM4 12h16M12 10v5" />,
    guardian: <path d="M12 3q7 7 7 12a7 6 0 0 1-14 0q0-5 7-12ZM9 13h.1M14 17h.1M15 11h.1" />,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {shapes[type]}
    </svg>
  );
}

export interface MapViewProps {
  map: MapNode[][];
  position: string | null;
  /** Stimmen je Platz. */
  votes: (string | null)[];
  /** Felder, die der Platz wählen darf. */
  choices: string[];
  onVote?: (node: string) => void;
  hint?: string;
}

export function MapView({ map, position, votes, choices, onVote, hint }: MapViewProps) {
  const rows = map.length;
  const at = (node: MapNode) => ({ x: ((node.col + 0.5) / map[node.row]!.length) * 100, y: 100 - ((node.row + 0.5) / rows) * 100 });
  const nodes = map.flat();
  const open = new Set(openNodes({ map, position }).map((n) => n.id));
  const current = nodes.find((n) => n.id === position);
  const scroller = useRef<HTMLDivElement>(null);
  // Die nächsten Felder in Sicht holen.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const row = current ? current.row + 1 : 0;
    box.scrollTop = box.scrollHeight * (1 - (row + 0.5) / rows) - box.clientHeight * 0.6;
  }, [current, rows]);
  return (
    <div className="degg-map" ref={scroller}>
      <div className="degg-map-field">
        <svg className="degg-paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {nodes.flatMap((node) =>
            node.next.map((id) => {
              const to = nodes.find((n) => n.id === id)!;
              return <line key={`${node.id}-${id}`} x1={at(node).x} y1={at(node).y} x2={at(to).x} y2={at(to).y} data-open={node.id === position || undefined} />;
            }),
          )}
        </svg>
        {nodes.map((node) => {
          const { x, y } = at(node);
          const voters = votes.flatMap((v, seat) => (v === node.id ? [seat + 1] : []));
          const choice = choices.includes(node.id) && onVote;
          const state = node.id === position ? 'here' : open.has(node.id) ? 'open' : current && node.row <= current.row ? 'past' : 'far';
          const label = `${NODE_NAMES[node.type]}, Reihe ${node.row + 1}, Feld ${node.col + 1}${node.id === position ? ', hier steht ihr' : ''}${voters.length ? `, gewählt von Platz ${voters.join(' und ')}` : ''}`;
          const props = { className: 'degg-node', 'data-state': state, 'data-type': node.type, style: { left: `${x}%`, top: `${y}%` }, title: NODE_NAMES[node.type] };
          const body = (
            <>
              <NodeIcon type={node.type} />
              {voters.length > 0 && <span className="degg-votes">{voters.join(' ')}</span>}
            </>
          );
          return choice ? (
            <button key={node.id} type="button" {...props} data-hint={hint === node.id || undefined} aria-label={`${label}. Hierhin gehen.`} onClick={() => onVote(node.id)}>
              {body}
              <span className="degg-node-name">{NODE_NAMES[node.type]}</span>
            </button>
          ) : (
            <span key={node.id} {...props} role="img" aria-label={label}>
              {body}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function MapLegend() {
  return (
    <ul className="degg-legend">
      {(Object.keys(NODE_NAMES) as NodeType[]).map((type) => (
        <li key={type}>
          <NodeIcon type={type} />
          {NODE_NAMES[type]}
        </li>
      ))}
    </ul>
  );
}
