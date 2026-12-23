/**
 * Die Oberfläche von Flüsterwald: ein Wald im Hochformat mit Dorf unten und Schloss in der Mitte,
 * Wegen, 13 Bäumen und den Figuren. Würfeln, dann für jeden Würfel ein Ziel antippen. Auf einem
 * Baumfeld hebt sich die Krone nur für den, der schaut, und senkt sich nach ein paar Sekunden.
 */
import { isTextImage, type GameEvent, type SeatId } from '@brett-und-blatt/engine';
import { pawnImage } from '@brett-und-blatt/game-ludo/figuren';
import { Die3D, FitBox, LearnPicker, QuestionMedia, TintFilter, paperPawn, paperSvg, paperUri, tintFilter, usePieceSet, useEventCounter, useInspectProps, useLatestEvent, useRollCounter, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent, type SVGProps } from 'react';
import { BOARD_HEIGHT, BOARD_WIDTH, CASTLE, NODES, PATHS_DRAWN, TREE_SPOTS, VILLAGE } from '../board';
import { fieldName } from '../describe';
import {
  ITEM_NAMES,
  WOOD_LEARN_KINDS,
  WOOD_LEARN_MIN,
  isDouble,
  itemClue,
  itemLabel,
  learningReport,
  wanted,
  type Item,
  type OwnWoodItem,
  type WoodMove,
  type WoodState,
} from '../rules';
import { TREE_KINDS, itemImage, partImage } from './bilder';
import './styles.css';
import { mathToPlain } from '@brett-und-blatt/engine';

const PLAYERS = [
  { name: 'Rot', fill: '#DC2626', mark: '●' },
  { name: 'Blau', fill: '#2563EB', mark: '▲' },
  { name: 'Grün', fill: '#15803D', mark: '■' },
  { name: 'Gelb', fill: '#CA8A04', mark: '★' },
  { name: 'Lila', fill: '#9333EA', mark: '◆' },
  { name: 'Türkis', fill: '#0D9488', mark: '✚' },
] as const;

/** Die verlorenen Dinge als Zeichen (gemalte Medaillons folgen später, Plan F6). */
export const ITEM_EMOJI: Record<Item, string> = {
  crown: '👑',
  key: '🗝️',
  lute: '🪕',
  wand: '🪄',
  spoon: '🥄',
  glasses: '👓',
  bell: '🔔',
  spyglass: '🔭',
  quill: '🪶',
  lantern: '🏮',
  ring: '💍',
  musicbox: '🎵',
  honey: '🍯',
};

/** Farben der Ziele je Würfel (erster, zweiter). */
const DIE_CLASS = ['fw-target-a', 'fw-target-b'] as const;

const CASTLE_POS = { x: NODES[CASTLE]!.x, y: NODES[CASTLE]!.y - 170 };

function activate(handler: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: handler,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler();
      }
    },
  };
}

/** Die Großansicht liefert Ereignisse für HTML-Elemente; im SVG funktionieren sie genauso. */
const svgProps = (props: object) => props as SVGProps<SVGGElement>;

function shortText(text: string, max: number): string {
  // Im SVG-Plättchen ist für gesetzte Formeln kein Platz: lesbarer Ersatz (#1181); die Großansicht setzt sie.
  const t = mathToPlain(text).trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

function itemInspect(item: Item, own?: OwnWoodItem) {
  if (own) {
    const picture = own.clueImage ?? (own.label ? own.image : undefined);
    const drawn = picture && !isTextImage(picture) ? picture : undefined;
    return {
      title: own.label || 'Gesuchtes Ding',
      emoji: picture && !drawn ? picture : drawn ? undefined : '📖',
      body: drawn ? <QuestionMedia image={drawn} alt={own.clue} enlarge={false} /> : undefined,
      lines: [own.clue],
    };
  }
  const src = itemImage(item);
  return { title: ITEM_NAMES[item], emoji: ITEM_EMOJI[item], image: src ? { src } : undefined, lines: ['Eines der 13 Dinge, die die Königin im Flüsterwald verloren hat.'] };
}

/**
 * Ein Ding: gemaltes Medaillon (rund zugeschnitten, nur im Aussehen „Taverne“), das Emoji
 * oder bei eigenem Lernstoff ein Text-/Emoji-Plättchen (auf der Wunschkarte die Erklärung).
 */
function ItemFace({ item, r, clip, own, mode = 'tile' }: { item: Item; r: number; clip: string; own?: OwnWoodItem; mode?: 'tile' | 'wish' }) {
  if (own) {
    const text = mode === 'wish' ? own.clue : own.label || own.clue;
    const isEmoji = mode === 'tile' && isTextImage(own.image) && [...own.image!].length <= 4;
    if (isEmoji) {
      return (
        <>
          <text className="fw-emoji" y={r * 0.12} fontSize={r * 0.9}>
            {own.image}
          </text>
          <text textAnchor="middle" y={r * 0.62} fontSize={Math.max(9, r * 0.3)} fontWeight={700} fill="currentColor">
            {shortText(text, 10)}
          </text>
        </>
      );
    }
    const maxChars = mode === 'wish' ? 18 : 11;
    return (
      <text textAnchor="middle" y={r * 0.18} fontSize={Math.max(10, r * (mode === 'wish' ? 0.36 : 0.34))} fontWeight={700} fill="currentColor">
        {shortText(text, maxChars)}
      </text>
    );
  }
  const src = itemImage(item);
  return (
    <>
      {src && <image className="fw-art" href={src} x={-r * 1.12} y={-r * 1.12} width={r * 2.24} height={r * 2.24} clipPath={`url(#${clip})`} />}
      <text className="fw-emoji fw-shape" y={r * 0.38} fontSize={r * 1.25}>
        {ITEM_EMOJI[item]}
      </text>
    </>
  );
}

/** Ein Ding auf einer kleinen Tafel (gefunden oder im Merkzettel). */
function ItemBadge({ item, x, y, small, clip, own }: { item: Item; x: number; y: number; small?: boolean; clip: string; own?: OwnWoodItem }) {
  const inspect = useInspectProps(() => itemInspect(item, own));
  const r = small ? 22 : 30;
  return (
    <g className={`fw-badge${small ? ' fw-badge-small' : ''}`} transform={`translate(${x} ${y})`} {...svgProps(inspect)}>
      <circle r={r} />
      <ItemFace item={item} r={r - 2} clip={clip} own={own} />
    </g>
  );
}

/** Ein Baum: Stamm und Krone, Nummer auf der Krone. */
function Tree({ number, lifted, wiggle }: { number: number; lifted: boolean; wiggle: boolean }) {
  const art = partImage(TREE_KINDS[(number - 1) % TREE_KINDS.length]!);
  return (
    <g className={`fw-tree-shape${lifted ? ' fw-tree-lifted' : ''}${wiggle ? ' fw-tree-wiggle' : ''}`}>
      <ellipse className="fw-tree-shadow" cx="0" cy="34" rx="44" ry="12" />
      <g className="fw-crown">
        {art && <ellipse className="fw-art fw-tree-halo" cx="0" cy="-20" rx="58" ry="60" />}
        {art && <image className="fw-art" href={art} x={-76} y={-108} width={152} height={152} />}
        <g className="fw-shape">
        <rect className="fw-trunk" x="-9" y="6" width="18" height="30" rx="4" />
        <circle className="fw-leaves" cx="0" cy="-14" r="40" />
        <circle className="fw-leaves fw-leaves-light" cx="-16" cy="-26" r="20" />
        <circle className="fw-leaves" cx="20" cy="-6" r="22" />
        </g>
        <text className="fw-tree-number" y="-6">
          {number}
        </text>
      </g>
    </g>
  );
}

/**
 * Eine Figur: die gemalte Spielfigur aus „Nicht ärgern!“ (Holz, Metall oder Märchen, wie dort gewählt),
 * in die Platzfarbe getönt; bei „Klassisch“, erhöhtem Kontrast und im Aussehen „Schlicht“ die gezeichnete.
 */
function Pawn({ seat, image, paper }: { seat: SeatId; image: string | undefined; paper?: boolean }) {
  const style = PLAYERS[seat % PLAYERS.length]!;
  if (paper) {
    return (
      <g className="fw-pawn-shape">
        <ellipse cx="0" cy="18" rx="20" ry="7" className="fw-pawn-shadow" />
        <image href={paperUri(paperSvg(paperPawn(style.fill)))} x={-43} y={-57} width={86} height={83} />
        <text y="4" className="fw-pawn-mark fw-pawn-mark-painted">
          {style.mark}
        </text>
      </g>
    );
  }
  if (image) {
    return (
      <g className="fw-pawn-shape">
        <defs>
          <TintFilter color={style.fill} />
        </defs>
        <ellipse cx="0" cy="18" rx="20" ry="7" className="fw-pawn-shadow" />
        <image href={image} x={-42} y={-58} width={84} height={84} filter={tintFilter(style.fill)} />
        <text y="12" className="fw-pawn-mark fw-pawn-mark-painted">
          {style.mark}
        </text>
      </g>
    );
  }
  return (
    <g className="fw-pawn-shape">
      <ellipse cx="0" cy="18" rx="18" ry="6" className="fw-pawn-shadow" />
      <path d="M-15 16 q15 -50 30 0 z" fill={style.fill} stroke="#1f2937" strokeWidth="2.5" />
      <circle cy="-16" r="12" fill={style.fill} stroke="#1f2937" strokeWidth="2.5" />
      <text y="10" className="fw-pawn-mark">
        {style.mark}
      </text>
    </g>
  );
}

/** Versatz mehrerer Figuren auf einem Feld (im Dorf in einer Reihe). */
function crowdOffset(index: number, count: number, wide: boolean): { dx: number; dy: number } {
  if (count <= 1) return { dx: 0, dy: 0 };
  const spread = wide ? 46 : 20;
  return { dx: (index - (count - 1) / 2) * spread, dy: wide ? 0 : (index % 2) * 8 - 4 };
}

interface PeekShow {
  key: number;
  tree: number;
  item: Item | null;
  own: boolean;
}

function Board({ view, legalMoves, onMove, events, viewer, seatNames }: BoardProps<WoodState, WoodMove>) {
  const [selectedDie, setSelectedDie] = useState(0);
  const [magicTree, setMagicTree] = useState(false);
  const [peek, setPeek] = useState<PeekShow | null>(null);

  const me = viewer === 'spectator' ? null : viewer;
  // Runder Zuschnitt der Medaillons und abgerundeter Waldboden (Kennungen je Brett eindeutig).
  const uid = useId().replace(/:/g, '');
  const clip = `fw-clip-${uid}`;
  const groundClip = `fw-ground-${uid}`;
  const ground = partImage('waldboden');
  const castleArt = partImage('schloss');
  const villageArt = partImage('dorf');
  // Gleiche Figurenwahl wie bei „Nicht ärgern!“ (Profil → Figuren).
  const pieceSet = usePieceSet('ludo');
  const pawn = pawnImage(pieceSet);
  const name = (seat: SeatId) => seatNames[seat] ?? PLAYERS[seat % PLAYERS.length]!.name;
  const canRoll = legalMoves.some((m) => m.type === 'roll');
  const guessing = legalMoves.some((m) => m.type === 'guess');
  const stepMoves = legalMoves.filter((m): m is Extract<WoodMove, { type: 'step' }> => m.type === 'step');
  const magicMoves = legalMoves.filter((m) => m.type === 'magic');
  const canSkip = legalMoves.some((m) => m.type === 'skip');
  const item = wanted(view);

  // Würfel dieses Zugs mit ihrem Platz (0/1) und ob sie noch zu ziehen sind.
  const dice = view.dice ?? null;
  const usable = (index: number) => {
    if (!dice) return false;
    const value = dice[index]!;
    const before = index === 1 && dice[0] === dice[1] ? 1 : 0;
    return view.left.filter((d) => d === value).length > before;
  };
  const usableDice = [0, 1].filter(usable);
  const activeDie = usableDice.includes(selectedDie) ? selectedDie : (usableDice[0] ?? 0);
  const activeValue = dice?.[activeDie] ?? null;
  const targets = stepMoves.filter((m) => m.die === activeValue);

  useEffect(() => {
    if (!guessing && magicMoves.length === 0) setMagicTree(false);
  }, [guessing, magicMoves.length]);

  // Würfel und Wurf-Zähler für die Animation.
  const rollKey = useRollCounter(events);
  useEffect(() => setSelectedDie(0), [rollKey]);

  // Blick unter den Baum: eigener Blick zeigt das Ding, fremder lässt die Krone wackeln.
  const peekEvent = useLatestEvent(events, (e) => e.type === 'peeked');
  useEffect(() => {
    const e = peekEvent.event;
    if (!e || peekEvent.count === 0) return;
    const own = me !== null && e.seat === me && typeof e.item === 'string';
    setPeek({ key: peekEvent.count, tree: e.tree as number, item: own ? (e.item as Item) : null, own });
    const timer = setTimeout(() => setPeek((p) => (p?.key === peekEvent.count ? null : p)), own ? view.peekSeconds * 1000 : 900);
    return () => clearTimeout(timer);
    // Nur bei einem neuen Blick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peekEvent.count]);

  const windKey = useEventCounter(events, (e) => e.type === 'wind');
  const guessEvent = useLatestEvent(events, (e) => e.type === 'guessed');
  const fresh = (type: string) => events.find((e: GameEvent) => e.type === type);

  // Was gerade geschah (Meldung im Schloss, Figur ins Dorf) und was jetzt zu tun ist.
  const news = (() => {
    const guessed = fresh('guessed');
    if (guessed) {
      const who = name(guessed.seat as SeatId);
      if (guessed.correct) return `${who} hat ${itemLabel(view, guessed.item as Item)} unter Baum ${(guessed.tree as number) + 1} gefunden!${fresh('wind') ? ' Ein Wirbelwind fegt durch den Wald …' : ''}`;
      return `${who} lag falsch: Unter Baum ${(guessed.tree as number) + 1} liegt etwas anderes.`;
    }
    const home = fresh('sentHome');
    if (home) return `${name(home.seat as SeatId)} muss zurück ins Dorf.`;
    const shuffled = fresh('wishShuffled');
    if (shuffled) return 'Die Wunschkarte ist weggezaubert.';
    return '';
  })();
  const todo = (() => {
    if (view.winners !== null) {
      if (view.winners.length === 0) return 'Die Abendglocke läutet – niemand hat etwas gefunden.';
      return `${view.winners.map(name).join(' und ')} ${view.winners.length > 1 ? 'gewinnen' : 'gewinnt'}!`;
    }
    if (guessing) return item ? `Am Schlosstor! Unter welchem Baum liegt „${itemClue(view, item)}“?` : 'Am Schlosstor!';
    if (magicTree) return 'Zauber: Tipp einen Baum an.';
    if (canRoll) return 'Würfle!';
    if (canSkip) return 'Kein Zug möglich.';
    if (stepMoves.length > 0) return `Zieh ${activeValue} ${activeValue === 1 ? 'Feld' : 'Felder'}: Tipp ein leuchtendes Ziel an.${isDouble(view) ? ' Pasch – du darfst auch zaubern!' : ''}`;
    return news ? '' : `${name(view.turn)} ist dran.`;
  })();
  const status = view.winners !== null ? todo : [news, todo].filter(Boolean).join(' ');

  // Figuren nach Feld gruppieren.
  const crowds = new Map<number, SeatId[]>();
  view.pos.forEach((field, seat) => crowds.set(field, [...(crowds.get(field) ?? []), seat]));

  const ownKnown = me !== null ? (view.known[me] ?? []) : [];
  const guessTargets = new Set(legalMoves.flatMap((m) => (m.type === 'guess' ? [m.tree] : [])));
  const magicTargets = new Set(magicMoves.flatMap((m) => (m.type === 'magic' && m.kind === 'tree' ? [m.tree] : [])));
  const lastGuess = guessEvent.event && fresh('guessed') ? (guessEvent.event.tree as number) : null;

  const wishInspect = useInspectProps(item ? () => itemInspect(item, view.ownItems?.[item]) : undefined);

  return (
    <div className="fw-wrap">
      <div className="fw-board-area">
        <FitBox ratio={BOARD_WIDTH / BOARD_HEIGHT}>
          <svg className="fw-board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} role="group" aria-label="Flüsterwald">
            <defs>
              <clipPath id={clip} clipPathUnits="objectBoundingBox">
                <circle cx="0.5" cy="0.5" r="0.43" />
              </clipPath>
              <clipPath id={groundClip}>
                <rect x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} rx="40" />
              </clipPath>
            </defs>
            <rect className="fw-ground" x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} rx="40" />
            {ground && <image className="fw-art fw-ground-art" href={ground} x="6" y="6" width={BOARD_WIDTH - 12} height={BOARD_HEIGHT - 12} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${groundClip})`} />}
            {/* Wege */}
            {PATHS_DRAWN.map((path, i) => (
              <polyline key={i} className="fw-path" points={path.fields.map((f) => `${NODES[f]!.x},${NODES[f]!.y}`).join(' ')} />
            ))}
            {/* Dorf */}
            <g className="fw-village" transform={`translate(${NODES[VILLAGE]!.x} ${NODES[VILLAGE]!.y})`}>
              {villageArt && <image className="fw-art" href={villageArt} x="-200" y="-230" width="400" height="400" />}
              <g className="fw-shape">
              <ellipse rx="150" ry="52" className="fw-village-ground" />
              {[-120, 96].map((dx) => (
                <g key={dx} transform={`translate(${dx} -20)`} className="fw-house">
                  <rect x="-22" y="-10" width="44" height="34" />
                  <path d="M-28 -8 L0 -34 L28 -8 z" />
                </g>
              ))}
              </g>
              <text className="fw-label" y="44">
                Dorf
              </text>
            </g>
            {/* Schloss */}
            <g className="fw-castle" transform={`translate(${CASTLE_POS.x} ${CASTLE_POS.y})`}>
              {castleArt && <image className="fw-art" href={castleArt} x="-190" y="-250" width="380" height="380" />}
              <g className="fw-shape">
              <rect className="fw-wall" x="-120" y="-60" width="240" height="150" rx="6" />
              {[-130, 92].map((x) => (
                <g key={x}>
                  <rect className="fw-tower" x={x} y="-110" width="38" height="200" rx="4" />
                  <path className="fw-roof" d={`M${x - 6} -108 L${x + 19} -160 L${x + 44} -108 z`} />
                </g>
              ))}
              <path className="fw-gate" d="M-34 90 v-50 a34 34 0 0 1 68 0 v50 z" />
              </g>
              <g className="fw-wish" aria-label={item ? `Gesucht: ${itemClue(view, item)}` : 'Keine Wunschkarte mehr'} {...svgProps(wishInspect)}>
                <rect x="-74" y="-48" width="148" height="80" rx="12" />
                <text className="fw-wish-title" y="-26">
                  Gesucht
                </text>
                {item ? (
                  <g transform="translate(0 6)">
                    <ItemFace item={item} r={28} clip={clip} own={view.ownItems?.[item]} mode="wish" />
                  </g>
                ) : (
                  <text className="fw-emoji" y="22" fontSize="44">
                    –
                  </text>
                )}
              </g>
            </g>
            {/* Felder */}
            {NODES.filter((n) => n.kind === 'path' || n.kind === 'junction').map((node) => (
              <circle key={node.id} className={`fw-field${node.tree !== null ? ' fw-field-tree' : ''}`} cx={node.x} cy={node.y} r={node.tree !== null ? 25 : 21} />
            ))}
            <g className="fw-key" transform={`translate(${NODES[CASTLE]!.x} ${NODES[CASTLE]!.y})`}>
              <circle r="30" />
              <text className="fw-emoji" y="10" fontSize="30">
                🔑
              </text>
            </g>
            {/* Bäume */}
            {TREE_SPOTS.map((spot, tree) => {
              const node = NODES[spot.field]!;
              const found = view.found[tree];
              const foundItem = found ? view.trees[tree] : null;
              const memoItem = view.memo && !found ? (ownKnown[tree] ?? null) : null;
              const lifted = peek !== null && peek.tree === tree && peek.own;
              const wiggle = peek !== null && peek.tree === tree && !peek.own;
              const clickable = (guessing && guessTargets.has(tree)) || (magicTree && magicTargets.has(tree));
              const wind = view.lastWind?.includes(tree) ? view.lastWind : null;
              const other = wind ? TREE_SPOTS[wind[0] === tree ? wind[1] : wind[0]]! : null;
              const windStyle = other ? ({ '--fw-dx': `${other.x - spot.x}px`, '--fw-dy': `${other.y - spot.y}px` } as CSSProperties) : undefined;
              const label = `Baum ${tree + 1}${found && foundItem ? `, gefunden: ${itemLabel(view, foundItem)}` : ''}${memoItem ? `, gesehen: ${itemLabel(view, memoItem)}` : ''}`;
              const onPick = () => {
                if (guessing) onMove({ type: 'guess', tree });
                else {
                  setMagicTree(false);
                  onMove({ type: 'magic', kind: 'tree', tree });
                }
              };
              return (
                <g key={tree}>
                  <line className="fw-tree-link" x1={node.x} y1={node.y} x2={spot.x} y2={spot.y} />
                  <g transform={`translate(${spot.x} ${spot.y})`}>
                    <g key={wind ? `w${windKey}` : 'still'} className={wind ? 'fw-tree-wind' : undefined} style={windStyle}>
                      <g
                        className={`fw-tree${clickable ? ' fw-tree-pick' : ''}${found ? ' fw-tree-found' : ''}${lastGuess === tree ? ' fw-tree-guessed' : ''}`}
                        aria-label={clickable ? `${label} – ${guessing ? 'melden' : 'hinzaubern'}` : label}
                        {...(clickable ? activate(onPick) : { role: 'img' })}
                      >
                        {clickable && <circle className="fw-tree-ring" r="56" cy="-8" />}
                        {lifted && peek?.item && (
                          <g className="fw-peek-item">
                            <circle r="50" cy="4" />
                            <g transform="translate(0 4)">
                              <ItemFace item={peek.item} r={48} clip={clip} own={view.ownItems?.[peek.item]} />
                            </g>
                          </g>
                        )}
                        <Tree number={tree + 1} lifted={lifted || found} wiggle={wiggle} />
                        {foundItem && <ItemBadge item={foundItem} x={0} y={8} clip={clip} own={view.ownItems?.[foundItem]} />}
                        {memoItem && <ItemBadge item={memoItem} x={32} y={22} small clip={clip} own={view.ownItems?.[memoItem]} />}
                      </g>
                    </g>
                  </g>
                </g>
              );
            })}
            {/* Ziele des gewählten Würfels */}
            {targets.map((move) => {
              const node = NODES[move.to]!;
              return (
                <g key={`t${move.to}`} className={`fw-target ${DIE_CLASS[activeDie]}`} aria-label={`Mit der ${move.die} zu ${fieldName(move.to)}`} {...activate(() => onMove(move))}>
                  {/* Unsichtbare, größere Trefferfläche für Finger. */}
                  <circle className="fw-target-hit" cx={node.x} cy={node.y} r="46" />
                  <circle className="fw-target-ring" cx={node.x} cy={node.y} r={move.to === CASTLE ? 38 : 30} />
                </g>
              );
            })}
            {/* Figuren */}
            {[...crowds.entries()].flatMap(([field, seats]) =>
              seats.map((seat, index) => {
                const node = NODES[field]!;
                const { dx, dy } = crowdOffset(index, seats.length, field === VILLAGE);
                return (
                  <g
                    key={`p${seat}`}
                    className={`fw-pawn${seat === view.turn && view.winners === null ? ' fw-pawn-turn' : ''}`}
                    style={{ transform: `translate(${node.x + dx}px, ${node.y + dy - 14}px)` }}
                    aria-label={`${name(seat)}: ${fieldName(field)}`}
                    role="img"
                  >
                    <Pawn seat={seat} image={pawn} paper={pieceSet === 'paper'} />
                  </g>
                );
              }),
            )}
          </svg>
        </FitBox>
      </div>
      <div className="fw-controls">
        <div className="fw-dice" role="group" aria-label="Würfel">
          {[0, 1].map((index) => {
            const value = dice?.[index] ?? null;
            const selectable = !canRoll && usable(index) && stepMoves.length > 0;
            const label = canRoll ? 'Würfeln' : value === null ? 'Würfel' : `Würfel ${value}${usable(index) ? (activeDie === index ? ', gewählt' : ', wählen') : ', gezogen'}`;
            return (
              <button
                key={index}
                type="button"
                className={`fw-die${activeDie === index && selectable ? ' fw-die-active' : ''}${dice && !usable(index) ? ' fw-die-used' : ''} ${DIE_CLASS[index]}`}
                onClick={canRoll ? () => onMove({ type: 'roll' }) : selectable ? () => setSelectedDie(index) : undefined}
                disabled={!canRoll && !selectable}
                aria-label={label}
              >
                <Die3D value={value} rollKey={rollKey} delayMs={index * 90} inviting={canRoll} crit={dice !== null && dice[0] === dice[1]} />
              </button>
            );
          })}
        </div>
        <div className="fw-info">
          <p className="fw-status" aria-live="polite">
            {status}
          </p>
          {item && view.ownItems?.[item]?.clueImage && (
            <QuestionMedia image={view.ownItems[item]!.clueImage} alt={view.ownItems[item]!.clue} compact />
          )}
          <p className="fw-cards">
            Wunschkarten: {view.wishes.length} · {me !== null ? `Deine Karten: ${view.cards[me]!.map((c) => ITEM_EMOJI[c]).join(' ') || '–'}` : `Runde ${view.round}`}
          </p>
        </div>
        <div className="fw-actions">
          {magicMoves.some((m) => m.type === 'magic' && m.kind === 'castle') && (
            <button type="button" className="bub-game-button fw-action" onClick={() => onMove({ type: 'magic', kind: 'castle' })}>
              🏰 Zum Schloss
            </button>
          )}
          {magicTargets.size > 0 && (
            <button type="button" className={`bub-game-button fw-action${magicTree ? ' bub-game-button-primary' : ''}`} aria-pressed={magicTree} onClick={() => setMagicTree((v) => !v)}>
              🌳 Zu einem Baum
            </button>
          )}
          {magicMoves.some((m) => m.type === 'magic' && m.kind === 'shuffle') && (
            <button type="button" className="bub-game-button fw-action" onClick={() => onMove({ type: 'magic', kind: 'shuffle' })}>
              🃏 Karte wegzaubern
            </button>
          )}
          {guessing && (
            <button type="button" className="bub-game-button fw-action" onClick={() => onMove({ type: 'wait' })}>
              Nicht melden
            </button>
          )}
          {canSkip && (
            <button type="button" className="bub-game-button bub-game-button-primary fw-action" onClick={() => onMove({ type: 'skip' })}>
              Weiter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; seats?: number; className?: string }) {
  const style = PLAYERS[Number(seat) % PLAYERS.length]!;
  return (
    <span className={`fw-symbol ${className}`} style={{ background: style.fill }} aria-hidden="true">
      {style.mark}
    </span>
  );
}

export const gameUi: GameUi<WoodState, WoodMove> = {
  Board,
  // Eigener Lernstoff (#1138): 13 verlorene Begriffe mit Erklärung auf der Wunschkarte, Meldung an den Karteikasten.
  SetupExtra: ({ options, setOption }) => (
    <LearnPicker options={options} setOption={setOption} kind={WOOD_LEARN_KINDS} min={WOOD_LEARN_MIN} images="files" />
  ),
  learning: { report: learningReport },
  SeatSymbol,
  seatLabel: (seat) => PLAYERS[Number(seat) % PLAYERS.length]!.name,
  seatDetail: (view, seat) => {
    const field = view.pos[seat];
    return field === undefined ? null : fieldName(field);
  },
  seatScore: (view, seat) => view.cards[seat]?.length ?? 0,
  sounds: {
    rolled: 'wuerfeln',
    moved: 'stein-ziehen',
    sentHome: 'stein-schlagen',
    peeked: 'karte-umdrehen',
    found: 'nh-jubel',
    missed: 'stein-fallen',
    wind: 'steine-wenden',
    win: 'sieg',
  },
};
