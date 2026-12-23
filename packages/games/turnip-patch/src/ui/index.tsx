/**
 * Die Oberfläche von Rübenacker: ein Weg, der sich als Spirale um den Rübenhügel windet, die
 * Riesenrübe in der Mitte. Das Brett liegt in Ebenen übereinander: gemalter Königsgarten, Weg,
 * Trittplatten, die Drehscheibe unter den Lochfeldern (sie dreht sich sichtbar mit der Rübe),
 * Lochränder, Rübe, Deko und Hasen. Im Aussehen „Schlicht“ dieselben Ebenen gezeichnet.
 */
import { useId, useLayoutEffect, useRef, type SVGProps } from 'react';
import type { GameEvent, SeatId } from '@brett-und-blatt/engine';
import { figureGait, type FigureSpec } from '@brett-und-blatt/engine';
import { paperHare, paperSvg, paperUri, useBoardStyle, FitBox, PlayerFigure, useFigureWalk, useLatestEvent, type BoardProps, type GameUi, useInspectProps, type WalkPoint } from '@brett-und-blatt/ui';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  DISC_STEPS,
  FIELD_POINTS,
  HILL_CENTER,
  HOLE_FIELDS,
  MEADOW_CENTER,
  openingsOf,
  type Point,
} from '../board';
import {
  FENCE_POSTS,
  MEADOW,
  OUT,
  TRACK_LENGTH,
  TURNIP,
  dangerFields,
  hillField,
  holesOpen,
  remainingCards,
  specialCard,
  targetOf,
  type Card,
  type TurnipMove,
  type TurnipState,
} from '../rules';
import { brettImage, cardImage, teilImage, type BrettName, type TeilName } from './bilder';
import './styles.css';

const PLAYERS = [
  { name: 'Rot', fill: '#DC2626', mark: '●', teil: 'hase-rot' },
  { name: 'Blau', fill: '#2563EB', mark: '▲', teil: 'hase-blau' },
  { name: 'Grün', fill: '#16A34A', mark: '■', teil: 'hase-gruen' },
  { name: 'Gelb', fill: '#CA8A04', mark: '★', teil: 'hase-gelb' },
  { name: 'Lila', fill: '#9333EA', mark: '◆', teil: 'hase-lila' },
  { name: 'Türkis', fill: '#0D9488', mark: '✚', teil: 'hase-tuerkis' },
] as const satisfies readonly { name: string; fill: string; mark: string; teil: TeilName }[];

/** Halbmesser eines Feldes im Zeichenraum. */
const FIELD_R = 31;
/** Halbmesser der Drehscheibe (größer als die äußerste Windung). */
const DISC_R = 345;
const STEP_DEG = 360 / DISC_STEPS;
const HOLES = new Set<number>(HOLE_FIELDS);
const FENCES = new Set<number>(FENCE_POSTS.filter((f) => f !== MEADOW));

/** Gemaltes Teil (nur Taverne-Aussehen, CSS in styles.css); die gezeichnete Form dahinter bleibt als Rückfall. */
function Art({ name, x, y, size }: { name: TeilName; x: number; y: number; size: number }) {
  const url = teilImage(name);
  return url ? <image className="rub-art" href={url} x={x} y={y} width={size} height={size} /> : null;
}

/** Gemalte Ebene des Bretts, nur im Taverne-Aussehen. */
function Layer({ name, x, y, w, h = w, className = '' }: { name: BrettName; x: number; y: number; w: number; h?: number; className?: string }) {
  const url = brettImage(name);
  return url ? <image className={`rub-art ${className}`} href={url} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" /> : null;
}

/** Mitte eines Feldes: Wiese, 1 … 26 auf der Spirale, Rübe in der Mitte. */
function fieldPos(field: number): Point {
  if (field === MEADOW) return MEADOW_CENTER;
  if (field >= TURNIP) return HILL_CENTER;
  return FIELD_POINTS[field - 1]!;
}

/** Punkt um die Hügelmitte gedreht (Grad, im Uhrzeigersinn). */
function rotateAround(p: Point, deg: number): Point {
  const a = (deg * Math.PI) / 180;
  const dx = p.x - HILL_CENTER.x;
  const dy = p.y - HILL_CENTER.y;
  return { x: HILL_CENTER.x + dx * Math.cos(a) - dy * Math.sin(a), y: HILL_CENTER.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

/** Punkt vom Hügel weg nach außen verschoben (für Zaunpfähle neben dem Weg). */
function outward(p: Point, by: number): Point {
  const dx = p.x - HILL_CENTER.x;
  const dy = p.y - HILL_CENTER.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: p.x + (dx / len) * by, y: p.y + (dy / len) * by };
}

/** Der Weg als weiche Linie: von der Wiese über alle Felder bis zur Rübe. */
const PATH_D = (() => {
  const pts = [MEADOW_CENTER, { x: FIELD_POINTS[0]!.x, y: FIELD_POINTS[0]!.y + 90 }, ...FIELD_POINTS, HILL_CENTER];
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
})();

/** Deko am Rand (nur gemalt): Lage und Größe im Zeichenraum. */
const DECOR: { name: BrettName; x: number; y: number; size: number }[] = [
  { name: 'vogelscheuche', x: 640, y: 92, size: 120 },
  { name: 'kohlkopf', x: 74, y: 84, size: 84 },
  { name: 'giesskanne', x: 78, y: 728, size: 92 },
  { name: 'schubkarre', x: 636, y: 724, size: 118 },
  { name: 'blumen', x: 140, y: 830, size: 78 },
  { name: 'blumen', x: 590, y: 838, size: 70 },
];

/** Mehrere Hasen auf Wiese oder Rübe nebeneinander. */
function crowdOffset(index: number, count: number, spread: number): { dx: number; dy: number } {
  if (count <= 1) return { dx: 0, dy: 0 };
  const perRow = 6;
  const row = Math.floor(index / perRow);
  const inRow = Math.min(perRow, count - row * perRow);
  const col = index % perRow;
  return { dx: (col - (inRow - 1) / 2) * spread, dy: (row - (Math.ceil(count / perRow) - 1) / 2) * spread * 0.8 };
}

/** Großansicht einer gezogenen Karte (#422); Texte aus der Kurzanleitung. */
function cardInspect(card: Card, view: TurnipState) {
  const art = cardImage(card);
  if (card === 'turn') {
    return {
      title: 'Rübe drehen',
      image: art ? { src: art } : undefined,
      emoji: '🔄',
      lines: [
        'Die Riesenrübe wird gedreht: Die Scheibe unter dem Hügel rastet weiter, Löcher gehen auf und zu.',
        view.fall === 'out' ? 'Ein Hase über einem offenen Loch fällt hinein und ist aus dem Spiel.' : 'Ein Hase über einem offenen Loch fällt hinein und muss zurück auf die Wiese.',
      ],
    };
  }
  if (card === 'mole') {
    return { title: 'Maulwurf', image: art ? { src: art } : undefined, emoji: '🕳️', lines: ['Gärtner Maulwurf taucht am Erdhügel auf: Ein Hase dort purzelt ins Loch und muss zurück zum letzten Zaunpfahl.', 'Danach wandert der Maulwurf auf seiner Spur zum nächsten Hügel.'] };
  }
  return { title: `${card} ${card === 1 ? 'Feld' : 'Felder'} vorwärts`, image: art ? { src: art } : undefined, emoji: '🐾', lines: [`Ein Hase deiner Wahl hoppelt ${card} ${card === 1 ? 'Feld' : 'Felder'} vorwärts; besetzte Felder werden übersprungen und nicht mitgezählt.`] };
}

function CardFace({ card, view }: { card: Card | null; view: TurnipState }) {
  const inspect = useInspectProps(card === null ? undefined : () => cardInspect(card, view));
  if (card === null) return <div className="rub-card rub-card-empty" aria-hidden="true" />;
  if (card === 'mole' || card === 'turn') {
    const label = card === 'mole' ? 'Maulwurf' : 'Rübe drehen';
    return (
      <div className="rub-card rub-card-mole" aria-label={`Karte: ${label}`} {...inspect}>
        {cardImage(card) && <img className="rub-card-img" src={cardImage(card)} alt="" draggable={false} />}
        <svg viewBox="-30 -30 60 60" aria-hidden="true">
          {card === 'mole' ? <Mole /> : <TurnSign />}
        </svg>
        <span>{label}</span>
      </div>
    );
  }
  return (
    <div className="rub-card" aria-label={`Karte: ${card}`} {...inspect}>
      {cardImage(card) && <img className="rub-card-img" src={cardImage(card)} alt="" draggable={false} />}
      <span className="rub-card-number">{card}</span>
      <span className="rub-card-paws" aria-hidden="true">{'🐾'.repeat(card)}</span>
    </div>
  );
}

/** Kleine Rübe mit Drehpfeilen (gezeichnete Karte „Rübe drehen“). */
function TurnSign() {
  return (
    <g>
      <path d="M-4 -16 q-8 -10 -2 -14 q4 6 5 12 q2 -9 8 -12 q4 6 -3 14 z" fill="#16a34a" />
      <path d="M-13 -8 q13 -12 26 0 q-2 14 -13 24 q-11 -10 -13 -24 z" fill="#f5f5f4" stroke="#7e22ce" strokeWidth="2.5" />
      <path d="M-24 4 a24 24 0 0 0 20 20 M24 -4 a24 24 0 0 0 -20 -20" stroke="#f97316" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M-8 24 l5 -1 l-2 -5 M8 -24 l-5 1 l2 5" stroke="#f97316" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Gärtner Maulwurf, gezeichnet um den Nullpunkt. */
function Mole() {
  return (
    <g>
      <Art name="maulwurf" x={-32} y={-34} size={64} />
      <g className="rub-shape">
        <ellipse cx="0" cy="8" rx="20" ry="16" fill="#4b3b33" />
        <circle cx="0" cy="-6" r="14" fill="#5b4a40" />
        <circle cx="-5" cy="-9" r="2.2" fill="#111" />
        <circle cx="5" cy="-9" r="2.2" fill="#111" />
        <ellipse cx="0" cy="-1" rx="5" ry="3.6" fill="#f9a8d4" />
        <path d="M-14 14 q-6 4 -10 0 M14 14 q6 4 10 0" stroke="#f9a8d4" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Was das Passtier gerade tut: unterwegs laufen, an der Rübe jubeln, sonst Leerlauf (`-` = still). */
export type PetMotion = { clip: string; loop: boolean; lean: number; idle?: boolean };
const PET_STILL: PetMotion = { clip: '-', loop: false, lean: 0 };

function Hare({ seat, pet, motion = PET_STILL }: { seat: SeatId; pet?: FigureSpec; motion?: PetMotion }) {
  const style = PLAYERS[seat % PLAYERS.length]!;
  const paper = useBoardStyle() !== 'classic';
  // Mit „Begleiter am Tisch“ ist das Passtier des Spielers der Stein; der Ring in der Spielerfarbe zeigt, wem es gehört.
  if (pet) {
    return (
      <g>
        <ellipse cx="0" cy="12" rx="26" ry="9" fill="none" stroke={style.fill} strokeWidth="5" opacity="0.9" />
        <foreignObject x="-32" y="-52" width="64" height="64" style={{ overflow: 'visible' }}>
          <div className="rub-pet-lean" style={{ transform: `rotate(${motion.lean}deg)` }}>
            <div className={motion.clip === 'laufen' ? 'rub-pet-trab' : undefined}>
              <PlayerFigure spec={pet} view="pet" who="pet" person={false} size={64} clip={motion.clip} loop={motion.loop} idle={motion.idle} gait={figureGait(pet)} />
            </div>
          </div>
        </foreignObject>
        <text y="38" className="rub-hare-mark" fill={style.fill}>
          {style.mark}
        </text>
      </g>
    );
  }
  if (paper) {
    return (
      <g>
        <image href={paperUri(paperSvg(paperHare(style.fill)))} x="-32" y="-50" width="64" height="66" />
        <text y="30" className="rub-hare-mark rub-art-mark" fill={style.fill}>
          {style.mark}
        </text>
      </g>
    );
  }
  return (
    <g>
      <Art name={style.teil} x={-36} y={-48} size={72} />
      <text y="30" className="rub-hare-mark rub-art-mark" fill={style.fill}>
        {style.mark}
      </text>
      <g className="rub-shape">
        <ellipse cx="-7" cy="-26" rx="5" ry="13" fill="#f5f5f4" stroke={style.fill} strokeWidth="3" />
        <ellipse cx="7" cy="-26" rx="5" ry="13" fill="#f5f5f4" stroke={style.fill} strokeWidth="3" />
        <circle r="17" fill="#f5f5f4" stroke={style.fill} strokeWidth="5" />
        <circle cx="-6" cy="-4" r="2.2" fill="#1f2937" />
        <circle cx="6" cy="-4" r="2.2" fill="#1f2937" />
        <ellipse cx="0" cy="3" rx="3" ry="2.2" fill="#f472b6" />
        <text y="14" className="rub-hare-mark" fill={style.fill}>
          {style.mark}
        </text>
      </g>
    </g>
  );
}

/** Die Riesenrübe in der Mitte; sie dreht sich, wenn „Rübe drehen“ gezogen wurde. */
function Turnip({ spin }: { spin: number | null }) {
  return (
    <g transform={`translate(${HILL_CENTER.x} ${HILL_CENTER.y})`} aria-label="Riesenrübe">
      <ellipse className="rub-turnip-shadow" cx="0" cy="30" rx="62" ry="20" />
      <g key={spin ?? 'still'} className={spin !== null ? 'rub-turnip rub-turnip-spin' : 'rub-turnip'}>
        <Art name="ruebe" x={-78} y={-104} size={156} />
        <g className="rub-shape">
          <path d="M-14 -40 q-18 -26 -6 -38 q8 14 10 30 q4 -22 16 -30 q8 16 -6 38 z" fill="#16a34a" />
          <path d="M-48 -18 q48 -40 96 0 q-8 44 -48 76 q-40 -32 -48 -76 z" fill="#f5f5f4" stroke="#7e22ce" strokeWidth="4" />
          <path d="M-46 -14 q46 -34 92 0 q-2 10 -6 18 q-40 -24 -80 0 q-4 -8 -6 -18 z" fill="#a855f7" opacity="0.7" />
        </g>
      </g>
    </g>
  );
}

/** Ein Lochfeld: Fenster im Weg, durch das man die Drehscheibe sieht. */
function HoleWindow({ field, turned, clipId, open, hill }: { field: number; turned: number; clipId: string; open: boolean; hill: boolean }) {
  const p = fieldPos(field);
  const pit = brettImage('loch');
  return (
    <g aria-label={`Feld ${field}, Lochfeld${open ? ': Loch offen!' : ''}`}>
      <clipPath id={clipId}>
        <circle cx={p.x} cy={p.y} r={FIELD_R - 3} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <g className="rub-disc" style={{ transform: `rotate(${turned * STEP_DEG}deg)`, transformOrigin: `${HILL_CENTER.x}px ${HILL_CENTER.y}px` }}>
          <circle className="rub-disc-soil" cx={HILL_CENTER.x} cy={HILL_CENTER.y} r={DISC_R} />
          <Layer name="scheibe" x={HILL_CENTER.x - DISC_R} y={HILL_CENTER.y - DISC_R} w={DISC_R * 2} />
          {/* Die Öffnungen der Scheibe, die unter diesem Fenster offen sein können. */}
          {openingsOf(field).map((position) => {
            const q = rotateAround(p, -position * STEP_DEG);
            return (
              <g key={position}>
                <circle className="rub-pit" cx={q.x} cy={q.y} r={FIELD_R - 5} />
                {pit && <image className="rub-art" href={pit} x={q.x - FIELD_R - 2} y={q.y - FIELD_R - 2} width={(FIELD_R + 2) * 2} height={(FIELD_R + 2) * 2} />}
              </g>
            );
          })}
        </g>
      </g>
      <circle className={`rub-rim${hill ? ' rub-field-hill' : ''}`} cx={p.x} cy={p.y} r={FIELD_R} />
      <Layer name="lochrand" x={p.x - FIELD_R - 9} y={p.y - FIELD_R - 9} w={(FIELD_R + 9) * 2} className="rub-rim-art" />
    </g>
  );
}

/** Wer in diesem Zug gefallen ist (für die Animation): Feld des Lochs und Platz. */
function fallsOf(events: GameEvent[]): { seat: SeatId; hole: number }[] {
  const list: { seat: SeatId; hole: number }[] = [];
  for (const e of events) {
    if ((e.type === 'turned' || e.type === 'mole') && Array.isArray(e.fallen)) {
      for (const f of e.fallen as { seat: SeatId; from?: number }[]) {
        const hole = f.from ?? (e.hole as number);
        list.push({ seat: f.seat, hole });
      }
    }
    if (e.type === 'fell' && typeof e.hole === 'number') list.push({ seat: e.seat as SeatId, hole: e.hole });
  }
  return list;
}

/** Platz eines Steins auf dem Brett (Feldmitte plus Versatz in der Menge). */
function hareSpot(field: number, dx: number, dy: number): WalkPoint {
  const p = fieldPos(field);
  return { x: p.x + dx, y: p.y + dy + (field === TURNIP ? 70 : -6) };
}

/**
 * Passtier als Stein (#1583): läuft Feld für Feld zum neuen Platz (auch über besetzte Felder hinweg) und spielt dabei
 * den Lauf-Clip, statt über das Brett zu gleiten. An der Rübe jubelt es, sonst Leerlauf (umschauen, gähnen …).
 */
function WalkingPet({ field, spot, seat, pet, gProps }: { field: number; spot: WalkPoint; seat: SeatId; pet: FigureSpec; gProps: SVGProps<SVGGElement> }) {
  const ref = useRef<SVGGElement>(null);
  const before = useRef(field);
  const walk = useFigureWalk(ref, spot, {
    route: () => {
      const from = before.current;
      const steps: WalkPoint[] = [];
      for (let f = Math.max(from, MEADOW) + 1; f < Math.min(field, TURNIP); f++) steps.push(hareSpot(f, 0, 0));
      return field > from ? steps : [];
    },
  });
  useLayoutEffect(() => {
    before.current = field;
  }, [field]);
  const motion: PetMotion = walk.walking ? { clip: 'laufen', loop: true, lean: walk.facing * 7 } : field === TURNIP ? { clip: 'jubeln', loop: true, lean: 0 } : { clip: 'stehen', loop: false, lean: 0, idle: true };
  return (
    <g ref={ref} {...gProps} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
      <Hare seat={seat} pet={pet} motion={motion} />
    </g>
  );
}

function Board({ view, legalMoves, onMove, events, activeSeat, hint, seatNames, seatFigures }: BoardProps<TurnipState, TurnipMove>) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const turnMode = view.variant === 'turn';
  const canDraw = legalMoves.some((m) => m.type === 'draw');
  const hopHares = new Set(legalMoves.flatMap((m) => (m.type === 'hop' ? [m.hare] : [])));
  const mover = hopHares.size > 0 ? (activeSeat ?? view.turn) : null;
  const hill = turnMode ? null : hillField(view);
  const nextHill = turnMode ? null : hillField(view, 1);
  const open = new Set(holesOpen(view));
  const danger = new Set(dangerFields(view));
  const hintHare = hint?.type === 'hop' ? hint.hare : null;
  const special = specialCard(view.variant);
  const specials = remainingCards(view).filter((c) => c === special).length;

  const drawnEvent = useLatestEvent(events, (e) => e.type === 'drawn');
  const lastCard = (drawnEvent.event?.card as Card | undefined) ?? null;
  const moleEvent = useLatestEvent(events, (e) => e.type === 'mole');
  const moleHole = (moleEvent.event?.hole as number | undefined) ?? null;
  const turnEvent = useLatestEvent(events, (e) => e.type === 'turned');
  const moleFresh = events.some((e) => e.type === 'mole');
  const turnFresh = events.some((e) => e.type === 'turned');
  const falls = fallsOf(events);
  const hopFell = events.find((e) => e.type === 'fell' && typeof e.hole === 'number');

  const name = (seat: SeatId) => seatNames[seat] ?? PLAYERS[seat % PLAYERS.length]!.name;
  const then = canDraw ? ' Jetzt du: Zieh eine Karte!' : '';
  const status = (() => {
    if (view.draw) return 'Alle Hasen sind ins Loch gefallen – unentschieden!';
    if (view.winner !== null) return `${name(view.winner)} hat die Riesenrübe erreicht!`;
    if (turnFresh) {
      const fell = (turnEvent.event?.fallen as unknown[] | undefined)?.length ?? 0;
      if (fell > 0) return `Die Rübe dreht sich! ${fell === 1 ? 'Ein Hase fällt' : `${fell} Hasen fallen`} ins Loch.${then}`;
      return `Die Rübe dreht sich! Zum Glück fällt kein Hase.${then}`;
    }
    if (moleFresh && moleHole !== null) {
      const fell = (moleEvent.event?.fallen as unknown[] | undefined)?.length ?? 0;
      if (fell > 0) return `Maulwurf! ${fell === 1 ? 'Ein Hase purzelt' : `${fell} Hasen purzeln`} ins Loch.${then}`;
      return `Maulwurf! Zum Glück saß dort kein Hase.${then}`;
    }
    if (hopFell) return `Plumps – ins offene Loch gehüpft!${then}`;
    if (canDraw) return 'Zieh eine Karte!';
    if (mover !== null) return `Welcher Hase hüpft ${view.card} ${view.card === 1 ? 'Feld' : 'Felder'}?`;
    return `${name(view.turn)} ist dran.`;
  })();

  // Wohin jeder wählbare Hase springen würde.
  const previews =
    mover === null || view.card === null
      ? []
      : [...hopHares].map((hare) => ({ hare, to: targetOf(view, view.hares[mover]![hare]!, view.card!) }));

  // Hasen nach Feld gruppieren, damit sich Wiese und Rübe teilen lassen; gefallene fehlen.
  const crowds = new Map<number, { seat: SeatId; hare: number }[]>();
  view.hares.forEach((list, seat) =>
    list.forEach((field, hare) => {
      if (field === OUT) return;
      const crowd = crowds.get(field) ?? [];
      crowd.push({ seat, hare });
      crowds.set(field, crowd);
    }),
  );

  return (
    <div className="rub-wrap">
      <div className="rub-board-area">
        <FitBox ratio={BOARD_WIDTH / BOARD_HEIGHT}>
          <svg className="rub-board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} role="group" aria-label={turnMode ? 'Rübenacker mit Drehrübe' : 'Rübenacker mit Maulwurf'}>
            <defs>
              <clipPath id={`${uid}-board`}>
                <rect x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} rx="34" />
              </clipPath>
            </defs>
            {/* Ebene 1: Königsgarten mit Rübenhügel */}
            <g clipPath={`url(#${uid}-board)`}>
              <rect className="rub-garden" x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} />
              <circle className="rub-hill" cx={HILL_CENTER.x} cy={HILL_CENTER.y} r="330" />
              <circle className="rub-hill rub-hill-top" cx={HILL_CENTER.x} cy={HILL_CENTER.y} r="150" />
              <ellipse className="rub-meadow" cx={MEADOW_CENTER.x} cy={MEADOW_CENTER.y + 20} rx="330" ry="62" />
              <Layer name="acker" x={6} y={6} w={BOARD_WIDTH - 12} h={BOARD_HEIGHT - 12} className="rub-garden-art" />
            </g>
            <rect className="rub-frame" x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} rx="34" />
            {/* Ebene 2: Deko am Rand */}
            {DECOR.map((d, i) => (
              <Layer key={i} name={d.name} x={d.x - d.size / 2} y={d.y - d.size / 2} w={d.size} className="rub-decor" />
            ))}
            {/* Ebene 3: der Weg */}
            <path className="rub-path rub-path-edge" d={PATH_D} />
            <path className="rub-path" d={PATH_D} />
            <text className="rub-label" x={MEADOW_CENTER.x} y={MEADOW_CENTER.y + 44}>Wiese</text>
            {/* Ebene 4: Felder, Lochfelder mit der Drehscheibe darunter, Zaunpfähle */}
            {Array.from({ length: TRACK_LENGTH }, (_, i) => i + 1).map((field) => {
              const p = fieldPos(field);
              const isHole = HOLES.has(field);
              return (
                <g key={field}>
                  {!turnMode && FENCES.has(field) && (
                    <g className="rub-fence" transform={`translate(${outward(p, 46).x} ${outward(p, 46).y - 18})`} aria-label="Zaunpfahl">
                      <Art name="zaunpfahl" x={-26} y={-24} size={52} />
                      <g className="rub-shape">
                        <rect x="-5" y="-6" width="10" height="38" rx="2" />
                        <path d="M-5 -6 l5 -8 l5 8 z" />
                      </g>
                    </g>
                  )}
                  {isHole ? (
                    <HoleWindow field={field} turned={view.turned} clipId={`${uid}-w${field}`} open={open.has(field)} hill={field === hill} />
                  ) : (
                    <g>
                      <circle className="rub-field" cx={p.x} cy={p.y} r={FIELD_R} />
                      <Layer name="feld" x={p.x - FIELD_R - 10} y={p.y - FIELD_R - 10} w={(FIELD_R + 10) * 2} className="rub-field-art" />
                    </g>
                  )}
                  {open.has(field) && <circle className="rub-open-ring" cx={p.x} cy={p.y} r={FIELD_R + 3} />}
                  {field === hill && (
                    <g className="rub-mound" aria-label="Erdhügel: hier taucht der Maulwurf als Nächstes auf">
                      <Art name="erdhuegel" x={p.x - 40} y={p.y - 34} size={80} />
                      <g className="rub-shape">
                        <path d={`M${p.x - 36} ${p.y + 30} q36 -52 72 0 z`} />
                      </g>
                    </g>
                  )}
                  {field === nextHill && <path className="rub-next-hill" d={`M${p.x - 24} ${p.y + 20} q24 -26 48 0 z`} aria-label="Nächster Erdhügel" />}
                  {!(open.has(field) || field === hill) && (
                    <text className={`rub-field-number${isHole ? ' rub-field-number-hole' : ''}`} x={p.x} y={p.y + (isHole ? FIELD_R + 14 : 6)}>
                      {field}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Maulwurfspur: vom Erdhügel zum nächsten Hügel */}
            {hill !== null && nextHill !== null && (
              <line className="rub-tunnel" x1={fieldPos(hill).x} y1={fieldPos(hill).y} x2={fieldPos(nextHill).x} y2={fieldPos(nextHill).y} />
            )}
            {/* Ebene 5: die Riesenrübe */}
            <Turnip spin={turnFresh ? turnEvent.count : null} />
            {/* Ziel-Vorschau der wählbaren Hasen */}
            {previews.map(({ hare, to }) => {
              const p = fieldPos(to);
              return (
                <circle
                  key={`t${hare}`}
                  className={`rub-preview${danger.has(to) ? ' rub-preview-danger' : ''}${hintHare === hare ? ' rub-preview-hint' : ''}`}
                  cx={p.x}
                  cy={p.y}
                  r={to === TURNIP ? 64 : FIELD_R}
                  onClick={() => onMove({ type: 'hop', hare })}
                />
              );
            })}
            {/* Maulwurf taucht auf */}
            {moleFresh && moleHole !== null && (
              <g key={moleEvent.count} className="rub-mole-pop" transform={`translate(${fieldPos(moleHole).x} ${fieldPos(moleHole).y})`}>
                <circle r={FIELD_R - 2} className="rub-hole" />
                <Mole />
              </g>
            )}
            {/* Ebene 6: Hasen */}
            {[...crowds.entries()].flatMap(([field, crowd]) =>
              crowd.map(({ seat, hare }, index) => {
                const wide = field === MEADOW || field === TURNIP;
                const { dx, dy } = wide ? crowdOffset(index, crowd.length, field === MEADOW ? 46 : 30) : crowdOffset(index, crowd.length, 18);
                const spot = hareSpot(field, dx, dy);
                const movable = seat === mover && hopHares.has(hare);
                const pet = seatFigures?.[seat];
                const gProps: SVGProps<SVGGElement> = {
                  className: `rub-hare${pet ? ' rub-hare-walker' : ''}${movable ? ' rub-hare-movable' : ''}${movable && hintHare === hare ? ' rub-hare-hint' : ''}`,
                  onClick: movable ? () => onMove({ type: 'hop', hare }) : undefined,
                  role: movable ? 'button' : undefined,
                  tabIndex: movable ? 0 : undefined,
                  'aria-label': `Hase ${PLAYERS[seat % PLAYERS.length]!.name}${field === MEADOW ? ' auf der Wiese' : field === TURNIP ? ' an der Rübe' : ` auf Feld ${field}`}${movable ? ', hüpfen lassen' : ''}`,
                  onKeyDown: movable ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onMove({ type: 'hop', hare })) : undefined,
                };
                if (pet) return <WalkingPet key={`h${seat}-${hare}`} field={field} spot={spot} seat={seat} pet={pet} gProps={gProps} />;
                return (
                  <g key={`h${seat}-${hare}`} {...gProps} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
                    <Hare seat={seat} />
                  </g>
                );
              }),
            )}
            {/* Gefallene Hasen verschwinden im Loch */}
            {falls.map((f, i) => {
              const p = fieldPos(f.hole);
              return (
                <g key={`f${drawnEvent.count}-${i}`} transform={`translate(${p.x} ${p.y - 6})`} aria-hidden="true">
                  <g className="rub-falling">
                    <Hare seat={f.seat} pet={seatFigures?.[f.seat]} />
                  </g>
                </g>
              );
            })}
          </svg>
        </FitBox>
      </div>
      <div className="rub-controls">
        <button
          type="button"
          className={`rub-deck${canDraw ? ' rub-deck-active' : ''}`}
          onClick={canDraw ? () => onMove({ type: 'draw' }) : undefined}
          disabled={!canDraw}
          aria-label={`Karte ziehen, ${view.deck.length} im Stapel`}
        >
          <span className="rub-deck-back" aria-hidden="true">🥕</span>
          <span className="rub-deck-count">{view.deck.length}</span>
        </button>
        <div key={drawnEvent.count} className="rub-card-slot">
          <CardFace card={lastCard} view={view} />
        </div>
        <div className="rub-info">
          <p className="rub-status" aria-live="polite">{status}</p>
          <p className="rub-moles">
            {turnMode ? `Dreh-Karten im Stapel: ${specials} · offene Löcher: ${open.size}` : `Maulwurf-Karten im Stapel: ${specials}`}
          </p>
        </div>
      </div>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; seats?: number; className?: string }) {
  const style = PLAYERS[Number(seat) % PLAYERS.length]!;
  return (
    <span className={`rub-symbol ${className}`} style={{ background: style.fill }} aria-hidden="true">
      {style.mark}
    </span>
  );
}

export const gameUi: GameUi<TurnipState, TurnipMove> = {
  Board,
  companionPieces: true,
  SeatSymbol,
  seatLabel: (seat) => PLAYERS[Number(seat) % PLAYERS.length]!.name,
  seatDetail: (view, seat) => {
    const hares = view.hares[seat] ?? [];
    const live = hares.filter((f) => f !== OUT);
    const gone = hares.length - live.length;
    const lost = gone > 0 ? ` · ${gone} im Loch` : '';
    if (live.length === 0) return 'alle Hasen im Loch';
    const best = Math.max(...live);
    return (best >= TURNIP ? 'an der Rübe' : best === MEADOW ? 'auf der Wiese' : `vorne: Feld ${best}`) + lost;
  },
  sounds: {
    drawn: 'karte-umdrehen',
    hopped: 'ruebenacker-hopps',
    fell: 'ruebenacker-maulwurf',
    arrived: 'nh-jubel',
    win: 'sieg',
  },
};
