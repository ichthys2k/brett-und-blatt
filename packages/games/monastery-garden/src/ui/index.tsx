/**
 * Die Oberfläche des Klostergartens (#1015). Sie zeigt nur die Sicht (`view`) an und meldet Züge über `onMove` – ob ein Zug
 * erlaubt ist, entscheidet allein das Regelwerk.
 *
 * Bedienung: erst ein Plättchen im Saatgutmarkt wählen, dann ein freies Feld im eigenen Garten antippen. „Kreuzen“ schaltet
 * den Garten auf die Felder um, auf die eine Kreuzung passt; grenzen dort mehrere Paare an, fragt ein kleines Fenster nach.
 * Die Bilder der Pflanzen sind dieselben wie im Brezelbach-Hof (`apps/web/src/assets/hof/`).
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { plantById, type PlantId } from '@brett-und-blatt/hof';
import { PaintedIcon, FitBox, GridBoard, useStickerLook, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { describeMove } from '../describe';
import {
  ORDERS,
  SEASONS,
  SIZE,
  cellName,
  growsNow,
  orderPoints,
  plantName,
  ruleOf,
  soloRank,
  willHarvest,
  type Cell,
  type GardenMove,
  type GardenState,
} from '../rules';
import { STECKBRIEFE } from '../steckbriefe';
import './styles.css';

const FILES = import.meta.glob<string>('../../../../../apps/web/src/assets/hof/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('../../../../../apps/web/src/assets/sticker/hof/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const imageOf = (id: PlantId, sticker: boolean): string | undefined =>
  (sticker ? STICKERS[`../../../../../apps/web/src/assets/sticker/hof/${id}.svg`] : undefined) ?? FILES[`../../../../../apps/web/src/assets/hof/${id}.webp`];

const COLORS = ['#3f8f4a', '#b5673a', '#4a6fb5', '#9a4ab5'];
const LABELS = ['Grün', 'Rost', 'Blau', 'Lila'];

function PlantPic({ plant, className = '' }: { plant: PlantId; className?: string }) {
  const url = imageOf(plant, useStickerLook());
  return url ? (
    <img className={`kg-pic ${className}`} src={url} alt="" draggable={false} />
  ) : (
    <span className={`kg-emoji ${className}`} aria-hidden="true">
      {plantById(plant)?.emoji ?? '🌱'}
    </span>
  );
}

function TileView({ cell }: { cell: Cell }) {
  if (cell === null) return null;
  if (cell === 'well') {
    return (
      <span className="kg-well" aria-hidden="true">
        <PaintedIcon name="garten-brunnen" size="80%" />
      </span>
    );
  }
  return (
    <span className={`kg-tile${cell.grown ? '' : ' kg-tile-weak'}${cell.harvested ? ' kg-tile-done' : ''}`} aria-hidden="true">
      <PlantPic plant={cell.plant} />
      {!cell.grown && <span className="kg-mark">
          <PaintedIcon name="garten-duerr" />
        </span>}
      {cell.harvested && <span className="kg-mark kg-mark-done">✓</span>}
      {!cell.harvested && willHarvest(cell) && <span className="kg-mark kg-mark-yield">+{ruleOf(cell.plant).yield}</span>}
    </span>
  );
}

function cellText(cell: Cell): string {
  if (cell === null) return 'frei';
  if (cell === 'well') return 'Brunnen';
  return `${plantName(cell.plant)}${cell.grown ? '' : ', kümmerlich'}${cell.harvested ? ', geerntet' : ''}`;
}

function Steckbrief({ plant, season }: { plant: PlantId; season: GardenState['season'] }) {
  const rule = ruleOf(plant);
  const brief = STECKBRIEFE[plant];
  const grows = growsNow(plant, season);
  return (
    <div className="kg-brief">
      <div className="kg-brief-head">
        <PlantPic plant={plant} className="kg-brief-pic" />
        <strong>{plantName(plant)}</strong>
      </div>
      <p>{brief.text}</p>
      <p className="kg-brief-rule">
        Saat: {rule.sow.map((s) => SEASONS[s]).join(', ')} · Ernte: {SEASONS[rule.harvest]} · Ertrag {rule.yield}
      </p>
      <p className={grows ? 'kg-ok' : 'kg-warn'}>{grows ? `Wächst im ${SEASONS[season]} an.` : `Im ${SEASONS[season]} bleibt sie kümmerlich: keine Ernte.`}</p>
      <details className="kg-brief-more">
        <summary>Mehr wissen</summary>
        <ul>
          {brief.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Board({ view, legalMoves, onMove, viewer, activeSeat, hint, seatNames }: BoardProps<GardenState, GardenMove>) {
  const mySeat: SeatId = viewer === 'spectator' ? (activeSeat ?? 0) : viewer;
  const [shown, setShown] = useState<SeatId>(mySeat);
  const [picked, setPicked] = useState<number | null>(null);
  const [crossing, setCrossing] = useState(false);
  const [choice, setChoice] = useState<GardenMove[] | null>(null);

  useEffect(() => setShown(mySeat), [mySeat]);
  const places = legalMoves.filter((m): m is Extract<GardenMove, { type: 'place' }> => m.type === 'place');
  const crosses = legalMoves.filter((m): m is Extract<GardenMove, { type: 'cross' }> => m.type === 'cross');
  const marketPlant = picked !== null ? (view.market[picked] ?? null) : null;
  // Ohne Wahl gilt das erste Plättchen des Marktes (bzw. der Tipp), damit Steuerkreuz und A sofort reichen.
  const hintPlant = hint?.type === 'place' ? hint.plant : null;
  const selected: PlantId | null = marketPlant ?? hintPlant ?? view.market[0] ?? null;
  const selectedIndex = marketPlant !== null ? picked! : view.market.indexOf(selected as never);
  useEffect(() => {
    if (crosses.length === 0 && crossing) setCrossing(false);
  }, [crosses.length, crossing]);
  useEffect(() => {
    if (hint?.type === 'cross') setCrossing(true);
  }, [hint]);

  const own = shown === mySeat;
  const garden = view.gardens[shown] ?? view.gardens[0]!;
  const active = useMemo(() => {
    const map = new Map<number, GardenMove[]>();
    if (!own) return map;
    for (const m of crossing ? crosses : places.filter((p) => p.plant === selected)) map.set(m.cell, [...(map.get(m.cell) ?? []), m]);
    return map;
  }, [own, crossing, crosses, places, selected]);
  const hintCell = hint && own && (crossing ? hint.type === 'cross' : hint.type === 'place' && hint.plant === selected) ? hint.cell : null;
  const parents = new Set(crossing && choice ? choice.flatMap((m) => (m.type === 'cross' ? [m.a, m.b] : [])) : []);

  const choose = (cell: number) => {
    const moves = active.get(cell) ?? [];
    if (moves.length === 1) {
      setChoice(null);
      setPicked(null);
      setCrossing(false);
      onMove(moves[0]!);
    } else if (moves.length > 1) setChoice(moves);
  };

  const myTurn = legalMoves.length > 0;
  const placed = view.placed[view.turn] ?? 0;
  const deckCount = view.deck.length;

  return (
    <div className="kg-wrap">
      <div className="kg-top">
        <ol className="kg-seasons" aria-label="Gartenjahr">
          {SEASONS.map((s, i) => (
            <li key={s} className={i === view.season && !view.finished ? 'kg-season-now' : i < view.season || view.finished ? 'kg-season-past' : ''}>
              {i === 0 ? '🌱' : <PaintedIcon name={i === 1 ? 'garten-sonne' : 'garten-laub'} />} {s}
            </li>
          ))}
        </ol>
        <p className="kg-status" aria-live="polite">
          {view.finished
            ? 'Das Gartenjahr ist vorbei.'
            : `${seatNames[view.turn] ?? `Platz ${view.turn + 1}`}: ${placed} von ${view.perSeason} Plättchen · Stapel ${deckCount}`}
        </p>
      </div>

      {view.seats > 1 && (
        <div className="kg-tabs" role="tablist" aria-label="Gärten">
          {view.gardens.map((_, s) => (
            <button key={s} type="button" role="tab" aria-selected={s === shown} className={`bub-game-button kg-tab${s === shown ? ' kg-tab-on' : ''}`} onClick={() => setShown(s)}>
              <span className="kg-dot" style={{ background: COLORS[s] }} aria-hidden="true" />
              {s === mySeat && viewer !== 'spectator' ? 'Mein Garten' : (seatNames[s] ?? `Platz ${s + 1}`)}
            </button>
          ))}
        </div>
      )}

      <div className="kg-main">
        <div className="kg-field">
          <FitBox ratio={1}>
            <GridBoard
              cols={SIZE}
              rows={SIZE}
              label={own ? 'Dein Garten' : `Garten von ${seatNames[shown] ?? `Platz ${shown + 1}`}`}
              className={`kg-board${crossing ? ' kg-board-cross' : ''}`}
              renderCell={(col, row) => <TileView cell={garden[row * SIZE + col] ?? null} />}
              isActive={(col, row) => active.has(row * SIZE + col)}
              onActivate={(col, row) => choose(row * SIZE + col)}
              cellClassName={(col, row) => {
                const cell = row * SIZE + col;
                return [cell === hintCell ? 'kg-hint' : '', parents.has(cell) ? 'kg-parent' : '', active.has(cell) && view.helper && !crossing && selected && !growsNow(selected, view.season) ? 'kg-weak-spot' : ''].join(' ');
              }}
              cellLabel={(col, row) => {
                const cell = row * SIZE + col;
                const moves = active.get(cell);
                if (moves && moves.length === 1) return describeMove(view, moves[0]!);
                if (moves) return `${cellName(cell)}: Kreuzen, ${moves.length} Paare möglich`;
                return `${cellName(cell)}: ${cellText(garden[cell] ?? null)}`;
              }}
            />
          </FitBox>
        </div>

        <div className="kg-side">
          {!view.finished && (
            <section className="kg-panel bub-game-panel" aria-label="Saatgutmarkt">
              <h3>Saatgutmarkt</h3>
              <div className="kg-market">
                {view.market.map((p, i) => {
                  const grows = growsNow(p, view.season);
                  return (
                    <button
                      key={`${i}-${p}`}
                      type="button"
                      className={`bub-game-button kg-seed${i === selectedIndex && !crossing ? ' kg-seed-on' : ''}${hintPlant === p ? ' kg-hint' : ''}`}
                      aria-pressed={i === selectedIndex && !crossing}
                      disabled={!myTurn}
                      onClick={() => {
                        setPicked(i);
                        setCrossing(false);
                        setChoice(null);
                        setShown(mySeat);
                      }}
                    >
                      <PlantPic plant={p} />
                      <span>{plantName(p)}</span>
                      {view.helper && <span className={grows ? 'kg-ok' : 'kg-warn'}>{grows ? 'wächst an' : 'kümmerlich'}</span>}
                    </button>
                  );
                })}
              </div>
              {crosses.length > 0 && (
                <button
                  type="button"
                  className={`bub-game-button bub-game-button-primary kg-cross${crossing ? ' kg-seed-on' : ''}`}
                  aria-pressed={crossing}
                  onClick={() => {
                    setCrossing((c) => !c);
                    setChoice(null);
                    setShown(mySeat);
                  }}
                >
                  🧬 {crossing ? 'Doch nicht kreuzen' : 'Kreuzen (einmal je Jahreszeit)'}
                </button>
              )}
              {crossing && <p className="kg-note">Tippe ein freies Feld zwischen zwei angewachsenen Pflanzen an.</p>}
            </section>
          )}

          {choice && (
            <section className="kg-panel bub-game-panel" aria-label="Welches Paar kreuzen?">
              <h3>Welches Paar?</h3>
              {choice.map((m, i) => (
                <button
                  key={i}
                  type="button"
                  className="bub-game-button kg-pair"
                  onClick={() => {
                    setChoice(null);
                    setCrossing(false);
                    onMove(m);
                  }}
                >
                  {describeMove(view, m)}
                </button>
              ))}
              <button type="button" className="bub-game-button" onClick={() => setChoice(null)}>
                Abbrechen
              </button>
            </section>
          )}

          {view.finished && view.final ? (
            <FinalTable view={view} seatNames={seatNames} />
          ) : (
            selected && !crossing && <Steckbrief plant={selected} season={view.season} />
          )}

          <section className="kg-panel bub-game-panel" aria-label="Klosteraufträge">
            <h3>Klosteraufträge</h3>
            <ul className="kg-orders">
              {view.orders.map((id) => {
                const order = ORDERS.find((o) => o.id === id)!;
                const claims = view.claims[id] ?? [];
                return (
                  <li key={id}>
                    <strong>{order.name}</strong> <span className="kg-pts">{claims.length === 0 ? '5' : '2'} P.</span>
                    <span className="kg-order-text">{order.text}</span>
                    {claims.length > 0 && (
                      <span className="kg-claims">
                        {claims.map((s) => (
                          <span key={s} className="kg-dot" style={{ background: COLORS[s] }} title={seatNames[s]} />
                        ))}
                        {' '}
                        erfüllt von {claims.map((s) => seatNames[s] ?? `Platz ${s + 1}`).join(', ')}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function FinalTable({ view, seatNames }: { view: GardenState; seatNames: string[] }) {
  const rows: [string, keyof NonNullable<GardenState['final']>[number]][] = [
    ['Ernte', 'harvest'],
    ['Aufträge', 'orders'],
    ['Nachbarn', 'neighbors'],
    ['Neue Kreuzungen', 'hybrids'],
    ['Junge Bäume', 'trees'],
    ['Zusammen', 'total'],
  ];
  const final = view.final!;
  return (
    <section className="kg-panel bub-game-panel" aria-label="Winterwertung">
      <h3>Winterwertung</h3>
      <table className="kg-final">
        <thead>
          <tr>
            <th />
            {final.map((_, s) => (
              <th key={s} scope="col">
                {seatNames[s] ?? `Platz ${s + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key} className={key === 'total' ? 'kg-final-total' : ''}>
              <th scope="row">{label}</th>
              {final.map((f, s) => (
                <td key={s}>{f[key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {view.seats === 1 && <p className="kg-note">Rang: {soloRank(final[0]!.total)}</p>}
    </section>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <span className={`kg-seat ${className}`} style={{ background: COLORS[seat] }} aria-hidden="true">
      🌱
    </span>
  );
}

const scoreOf = (view: GardenState, seat: SeatId): number => (view.final ? (view.final[seat]?.total ?? 0) : (view.harvest[seat] ?? 0) + orderPoints(view, seat));

export const gameUi: GameUi<GardenState, GardenMove> = {
  Board,
  SeatSymbol,
  sounds: { placed: 'plaettchen-setzen', crossed: 'nh-gold-glanz', order: 'nh-jubel', harvest: 'ansage-glocke' },
  seatLabel: (seat) => LABELS[seat] ?? `Platz ${seat + 1}`,
  seatScore: scoreOf,
  seatDetail: (view, seat) => {
    if (view.final) {
      const f = view.final[seat];
      return f ? `Ernte ${f.harvest} · Aufträge ${f.orders} · Nachbarn ${f.neighbors}` : null;
    }
    const garden = view.gardens[seat] ?? [];
    const tiles = garden.filter((c) => c !== null && c !== 'well').length;
    return `${tiles} Beete · Ernte ${view.harvest[seat] ?? 0}`;
  },
};

