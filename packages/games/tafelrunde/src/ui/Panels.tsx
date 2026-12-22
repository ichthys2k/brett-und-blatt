/** Rangfolge, Auskundschaften, Bündnisse und Endstand – alles aus der Sicht. */
import type { SeatId } from '@brett-und-blatt/engine';
import { AUGMENTS, BONDS, BOND_STEPS, COACHES, FIELD_COLS, FIELD_SIZE, FIGURES } from '../data';
import type { PublicPlayer, TafelrundeView } from '../view';
import { AugmentIcon, BondIcon, CoachArt, FigureArt, ItemIcon, Stars } from './figures';
import { COST_COLOR, SEAT_COLOR } from './look';

export function SeatBadge({ seat, rank }: { seat: SeatId; rank?: number }) {
  return (
    <span className="tr-badge" style={{ background: SEAT_COLOR[seat % SEAT_COLOR.length] }} aria-hidden="true">
      {rank ?? seat + 1}
    </span>
  );
}

/** Schmale Spalten kürzen den Namen, eine Nummer am Ende („… 3“) bleibt stehen. */
function RankName({ name }: { name: string }) {
  const [, base = name, no = ''] = /^(.*?)(?:\s+(\d+))?$/.exec(name) ?? [];
  return (
    <span className="tr-rank-name">
      <span>{base}</span>
      {no && <b> {no}</b>}
    </span>
  );
}

const status = (p: PublicPlayer): string => (p.place !== null ? `Platz ${p.place}` : `Mut ${p.courage}`);

/** Die Rangfolge aller, während der Partie immer sichtbar; Antippen kundschaftet aus. */
export function Ranking({ view, names, onPick, picked }: { view: TafelrundeView; names: string[]; onPick: (seat: SeatId) => void; picked: SeatId | null }) {
  return (
    <ol className="tr-ranking" aria-label="Rangfolge">
      {view.ranking.map((seat, i) => {
        const p = view.players[seat]!;
        const me = seat === view.seat;
        const next = view.opponent?.seat === seat;
        return (
          <li key={seat}>
            <button
              type="button"
              className={['tr-rank', me && 'tr-rank-me', next && 'tr-rank-next', p.place !== null && 'tr-rank-out', picked === seat && 'tr-rank-picked'].filter(Boolean).join(' ')}
              onClick={() => onPick(seat)}
              aria-label={`${i + 1}. ${names[seat] ?? `Platz ${seat + 1}`}${me ? ' (du)' : ''}: ${status(p)}, Stufe ${p.level}${next ? ', dein Gegner' : ''}. Auskundschaften.`}
            >
              <SeatBadge seat={seat} rank={i + 1} />
              <RankName name={me ? 'Du' : (names[seat] ?? `Platz ${seat + 1}`)} />
              <span className="tr-rank-courage">{p.place !== null ? `${p.place}.` : p.courage}</span>
              <span className="tr-rank-meter" aria-hidden="true">
                <span style={{ width: `${p.place !== null ? 0 : Math.min(100, p.courage)}%`, background: SEAT_COLOR[seat % SEAT_COLOR.length] }} />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Aufstellung eines Platzes auf dem Stand des letzten Wettstreits, vordere Reihe oben. */
export function Scout({ view, names, seat, onClose }: { view: TafelrundeView; names: string[]; seat: SeatId; onClose: () => void }) {
  const p = view.players[seat]!;
  const units = new Map((p.lineup?.units ?? []).map((u) => [u.cell, u]));
  return (
    <section className="tr-sheet bub-game-panel" aria-label={`Ausgekundschaftet: ${names[seat]}`}>
      <header className="tr-sheet-head">
        <SeatBadge seat={seat} rank={p.rank} />
        <strong>{names[seat]}</strong>
        <span className="tr-muted">
          {status(p)} · Stufe {p.level}
          {p.streak > 1 ? ` · ${p.streak} Siege in Folge` : p.streak < -1 ? ` · ${-p.streak} Niederlagen in Folge` : ''}
        </span>
        <button type="button" className="tr-button bub-game-button" onClick={onClose} data-bub-autofocus="tr-scout">
          Schließen
        </button>
      </header>
      {p.coach && (
        <p className="tr-coach-line">
          <CoachArt coach={p.coach} className="tr-mini-art" />
          <span>
            <strong>{COACHES[p.coach].name}</strong> · {COACHES[p.coach].text}
          </span>
        </p>
      )}
      {p.augments.length > 0 && (
        <ul className="tr-bond-list">
          {p.augments.map((id) => (
            <li key={id}>
              <AugmentIcon augment={id} /> <strong>{AUGMENTS[id].name}</strong> {AUGMENTS[id].text}
            </li>
          ))}
        </ul>
      )}
      {p.lineup ? (
        <div className="tr-mini" role="list">
          {Array.from({ length: FIELD_SIZE }, (_, cell) => {
            const u = units.get(cell);
            return (
              <span key={cell} className="tr-mini-cell" role={u ? 'listitem' : undefined} aria-label={u ? `${FIGURES[u.figure].name}, ${u.stars} Stern(e), Reihe ${Math.floor(cell / FIELD_COLS) + 1}` : undefined}>
                {u && (
                  <>
                    <FigureArt figure={u.figure} base={COST_COLOR[FIGURES[u.figure].cost - 1]} />
                    <Stars count={u.stars} />
                    {u.item && <ItemIcon item={u.item} className="tr-worn" />}
                  </>
                )}
              </span>
            );
          })}
        </div>
      ) : (
        <p className="tr-muted">Noch kein Wettstreit gespielt.</p>
      )}
      <ul className="tr-bond-list">
        {p.bonds.map((b) => (
          <li key={b.bond}>
            <BondIcon bond={b.bond} /> <strong>{BONDS[b.bond].name}</strong> {BONDS[b.bond].text(BONDS[b.bond].values[b.step === 2 ? 1 : 0])}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BondStrip({ view, onPick }: { view: TafelrundeView; onPick: (text: string) => void }) {
  const bonds = view.own?.bonds ?? [];
  const augments = view.own?.augments ?? [];
  if (bonds.length === 0 && augments.length === 0) return <p className="tr-bonds tr-muted">Zwei Figuren einer Spielart oder Zunft auf dem Feld bilden ein Bündnis.</p>;
  return (
    <ul className="tr-bonds" aria-label="Bündnisse und Verstärkungen">
      {augments.map((id) => {
        const text = `${AUGMENTS[id].name}: ${AUGMENTS[id].text}`;
        return (
          <li key={id}>
            <button type="button" className="tr-bond" onClick={() => onPick(text)} aria-label={`Verstärkung ${text}`} title={text}>
              <AugmentIcon augment={id} />
            </button>
          </li>
        );
      })}
      {bonds.map((b) => {
        const def = BONDS[b.bond];
        const goal = b.next ?? BOND_STEPS[1];
        const text = `${def.name} ${b.count} von ${goal}: ${b.step === 0 ? `ab ${BOND_STEPS[0]} Figuren – ` : ''}${b.text}${b.step === 1 ? ` Ab ${b.next}: ${def.text(def.values[1])}` : ''}`;
        return (
          <li key={b.bond}>
            <button type="button" className={`tr-bond tr-bond-${b.step}`} onClick={() => onPick(text)} aria-label={text} title={text}>
              <BondIcon bond={b.bond} />
              <span className="tr-bond-name">{def.name}</span>
              <span className="tr-bond-count">
                {b.count}/{goal}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Standings({ view, names }: { view: TafelrundeView; names: string[] }) {
  return (
    <div className="tr-standings">
      <h2 className="tr-title">Die Tafelrunde ist entschieden</h2>
      <ol className="tr-places">
        {view.ranking.map((seat) => {
          const p = view.players[seat]!;
          return (
            <li key={seat} className={`tr-place${p.place === 1 ? ' tr-place-first' : ''}${seat === view.seat ? ' tr-place-me' : ''}`}>
              <span className="tr-place-no">{p.place}.</span>
              <SeatBadge seat={seat} />
              <span className="tr-place-name">
                {names[seat]}
                {seat === view.seat ? ' (du)' : ''}
                <small>
                  {p.coach ? COACHES[p.coach].name : ''} · Stufe {p.level} · {p.wins} {p.wins === 1 ? 'Sieg' : 'Siege'}
                </small>
              </span>
              <span className="tr-place-art" aria-hidden="true">
                {(p.lineup?.units ?? []).slice(0, 5).map((u) => (
                  <FigureArt key={u.cell} figure={u.figure} className="tr-mini-art" />
                ))}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="tr-muted">Gespielte Runden: {view.round}</p>
    </div>
  );
}
