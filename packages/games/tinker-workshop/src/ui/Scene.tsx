/** Zeichnet Bau und Geisterbild als SVG, 10 Einheiten je Feld. */
import { BUILDING, BUILDINGS, defaultRecipe, DX, DY, laneDir, RECIPES, WARES, type Dir, type Site } from '@brett-und-blatt/fabrik';
import { feedOf } from '../path';
import { HEIGHT, WIDTH, type Puzzle } from '../puzzles';
import type { TinkerMove, TinkerState } from '../rules';
import { RouterIcon, WareIcon } from './icons';

/** Ansicht des Bretts. Im flachen Querformat liegt es auf der Seite; gedreht wird nur das Bild. */
export interface Geometry {
  turned: boolean;
  cols: number;
  rows: number;
}
export const geometry = (turned: boolean): Geometry => (turned ? { turned, cols: HEIGHT, rows: WIDTH } : { turned, cols: WIDTH, rows: HEIGHT });
export const cellOf = (g: Geometry, col: number, row: number): number => (g.turned ? col * WIDTH + row : row * WIDTH + col);
export const spotOf = (g: Geometry, cell: number): [col: number, row: number] => {
  const x = cell % WIDTH;
  const y = Math.floor(cell / WIDTH);
  return g.turned ? [y, x] : [x, y];
};
/** Richtung auf dem Bildschirm zur Richtung auf dem Brett und umgekehrt. */
export const turnDir = (g: Geometry, dir: Dir): Dir => (g.turned ? ([1, 0, 3, 2] as const)[dir] : dir);

const middle = (g: Geometry, cell: number): [number, number] => {
  const [col, row] = spotOf(g, cell);
  return [col * 10 + 5, row * 10 + 5];
};
const edge = (g: Geometry, cell: number, dir: Dir, by: number): string => {
  const [x, y] = middle(g, cell);
  const shown = turnDir(g, dir);
  return `${x + DX[shown] * by} ${y + DY[shown] * by}`;
};

function Chevron({ g, cell, dir }: { g: Geometry; cell: number; dir: Dir }) {
  const [x, y] = middle(g, cell);
  return <path className="tuw-chevron" d="M-1-1.6.8 0-1 1.6" transform={`translate(${x} ${y}) rotate(${turnDir(g, dir) * 90})`} />;
}

function Belts({ g, site }: { g: Geometry; site: Site }) {
  const lanes = [...site.lanes.keys()].filter((lane) => site.lanes[lane]);
  const line = (lane: number): string => {
    const cell = lane >> 1;
    const dir = laneDir(site.lanes[lane]!);
    const feed = feedOf(site, lane);
    return `M${feed ? edge(g, cell, feed.dir, -5) : edge(g, cell, dir, -2)}L${middle(g, cell).join(' ')}L${edge(g, cell, dir, 5)}`;
  };
  const level = (bridge: 0 | 1) => {
    const list = lanes.filter((lane) => (lane & 1) === bridge);
    return (
      <g className={bridge ? 'tuw-bridge' : 'tuw-belt'}>
        {list.map((lane) => <path key={lane} className="tuw-rail" d={line(lane)} />)}
        {list.map((lane) => <path key={lane} className="tuw-plank" d={line(lane)} />)}
        {list.filter((lane) => bridge || !site.lanes[lane + 1]).map((lane) => <Chevron key={lane} g={g} cell={lane >> 1} dir={laneDir(site.lanes[lane]!)} />)}
      </g>
    );
  };
  return <>{level(0)}{level(1)}</>;
}

function Building({ g, type, at, recipe, filter, note }: { g: Geometry; type: number; at: number; recipe: number; filter: number; note?: string }) {
  const { name, kind, key, width, height } = BUILDINGS[type]!;
  const [col, row] = spotOf(g, at);
  const w = (g.turned ? height : width) * 10;
  const h = (g.turned ? width : height) * 10;
  const { inputs = [], outputs = [] } = RECIPES[recipe] ?? {};
  const goods = kind === 'target' || kind === 'store';
  const title = goods ? `${name}: ${WARES[filter]?.name ?? ''}` : name;
  const look = kind === 'machine' && inputs.length === 0 ? 'source' : kind;
  return (
    <g transform={`translate(${col * 10} ${row * 10})`} className={`tuw-building tuw-${look}`}>
      <rect x={0.6} y={0.6} width={w - 1.2} height={h - 1.2} rx={kind === 'router' || kind === 'sorter' ? 4.4 : 2} />
      {kind === 'router' ? (
        <g transform="translate(5 5)"><RouterIcon merge={key === 'merger'} /></g>
      ) : kind === 'sorter' ? (
        <g className="tuw-sorter-ware">
          <circle cx={5} cy={5} r={3.4} />
          <WareIcon ware={filter} x={5} y={5} size={5} />
        </g>
      ) : (
        <>
          {inputs.map(([ware], i) => <WareIcon key={ware} ware={ware} x={4.6} y={inputs.length === 1 ? 7.4 : 4.8 + i * 5.4} size={4.6} />)}
          {inputs.length > 0 && <path className="tuw-chevron" d="M8 6.2 9.4 7.4 8 8.6" />}
          {outputs.map(([ware]) => <WareIcon key={ware} ware={ware} x={inputs.length > 0 ? 14.2 : 10} y={7.4} size={8} />)}
          {goods && filter >= 0 && <WareIcon ware={filter} x={10} y={note ? 8.4 : 7.4} size={note ? 6.6 : 8} />}
          {note && <text className="tuw-note" x={w / 2} y={3.9} textAnchor="middle">{note}</text>}
          <text className={title.length > 12 ? 'tuw-long' : undefined} x={w / 2} y={h - 3} textAnchor="middle">{title}</text>
        </>
      )}
    </g>
  );
}

export function Scene({ g, site, view, puzzle }: { g: Geometry; site: Site; view: TinkerState; puzzle: Puzzle }) {
  return (
    <>
      {Array.from({ length: WIDTH * HEIGHT }, (_, cell) => {
        const [col, row] = spotOf(g, cell);
        return <rect key={cell} className="tuw-field" x={col * 10 + 0.25} y={row * 10 + 0.25} width={9.5} height={9.5} rx={1} />;
      })}
      {puzzle.blocked.map((cell) => {
        const [x, y] = middle(g, cell);
        return <path key={cell} className="tuw-rock" transform={`translate(${x} ${y})`} d="M-4 3.4-3.2-1.4-.6-3.6 2.6-2.4 4 1 3.6 3.4ZM-.6-3.6 0 0-3.2-1.4M0 0 4 1" />;
      })}
      <Belts g={g} site={site} />
      {view.buildings.map(([id, type, at, recipe, filter]) => {
        const wagon = puzzle.goals.find((goal) => goal.target === id)?.wagon;
        return <Building key={id} g={g} type={type} at={at} recipe={recipe} filter={filter} note={wagon && `${wagon.amount} in ${wagon.every} min`} />;
      })}
    </>
  );
}

/** Was einer Werkstatt noch fehlt, als Bild über ihrer oberen rechten Ecke. */
export function Missing({ g, at, wares }: { g: Geometry; at: number; wares: readonly number[] }) {
  const [col, row] = spotOf(g, at);
  return (
    <g className="tuw-missing">
      {wares.map((ware, i) => (
        <g key={ware} transform={`translate(${col * 10 + 17.4 - i * 5.4} ${row * 10 + 2.6})`}>
          <circle r={2.6} />
          <WareIcon ware={ware} x={0} y={0} size={3.6} />
        </g>
      ))}
    </g>
  );
}

/** Zeigt den ersten Zug: ein Finger fährt den Weg entlang. */
export function Finger({ g, move }: { g: Geometry; move: TinkerMove }) {
  if (move.type !== 'belt') return null;
  const path = move.cells.map((c, i) => `${i === 0 ? 'M' : 'L'}${middle(g, c.at).join(' ')}`).join('');
  return (
    <g className="tuw-finger">
      <path d={path} />
      <circle r={3.2}>
        <animateMotion dur={`${Math.max(2, move.cells.length / 4)}s`} repeatCount="indefinite" path={path} />
      </circle>
    </g>
  );
}

/** Geisterbild eines Zugs, der noch nicht gebaut ist. */
export function Ghost({ g, move }: { g: Geometry; move: TinkerMove }) {
  if (move.type === 'remove') return <>{move.cells.map((cell) => <Mark key={cell} g={g} cell={cell} kind="remove" />)}</>;
  if (move.type === 'place') {
    return <g className="tuw-ghost"><Building g={g} type={BUILDING[move.part]} at={move.at} recipe={defaultRecipe(BUILDING[move.part])} filter={move.filter ?? -1} /></g>;
  }
  if (move.type !== 'belt') return null;
  return (
    <g className="tuw-ghost-belt">
      {move.cells.map((c, i) => {
        const before = move.cells[i - 1];
        return <path key={i} d={`M${before ? edge(g, c.at, before.dir, -5) : edge(g, c.at, c.dir, -3)}L${middle(g, c.at).join(' ')}L${edge(g, c.at, c.dir, 5)}`} />;
      })}
      {move.cells.map((c, i) => <Chevron key={i} g={g} cell={c.at} dir={c.dir} />)}
      {move.routers?.map((r) => <Building key={r.at} g={g} type={BUILDING[r.part]} at={r.at} recipe={-1} filter={-1} />)}
    </g>
  );
}

export function Mark({ g, cell, kind }: { g: Geometry; cell: number; kind: 'anchor' | 'wrong' | 'remove' }) {
  const [x, y] = middle(g, cell);
  return (
    <g className={`tuw-mark tuw-mark-${kind}`} transform={`translate(${x} ${y})`}>
      <rect x={-4.4} y={-4.4} width={8.8} height={8.8} rx={1.4} />
      {kind !== 'anchor' && <path d="M-2-2 2 2M2-2-2 2" />}
    </g>
  );
}
