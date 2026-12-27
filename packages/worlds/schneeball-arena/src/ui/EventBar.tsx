import { TEAM_INFO } from '@brett-und-blatt/strategie/light';

import type { ArenaFrame } from '../game';

/*
 * Die Leiste unter den Fahnen zeigt, was die Karte gerade tut: die große Kugel, die Glocken mit ihrem Balken oder die
 * Zutaten beider Öfen.
 */

const PUSH_TEXT = ['Die Kugel liegt still', `${TEAM_INFO[1].name} rollt!`, `${TEAM_INFO[2].name} rollt!`, 'Gerangel: Die Kugel steht'] as const;
const colors = { ['--sba-left' as string]: TEAM_INFO[1].color, ['--sba-right' as string]: TEAM_INFO[2].color };

/** Winterbäckerei: was in beiden Öfen liegt und was man selbst trägt. */
function BakeryBar({ f }: { f: ArenaFrame }) {
  const [one = 0, need1 = 1, two = 0, need2 = 1] = f.stock ?? [];
  const slot = f.heroes.findIndex((h) => h[0] === f.own?.id);
  const carry = f.carry?.[slot] ?? 0;
  const side = (team: 1 | 2, have: number, need: number) => (
    <span className="sba-oven" role="img" aria-label={`Ofen ${TEAM_INFO[team].name}: ${have} von ${need} Zutaten`}>
      <b style={{ color: TEAM_INFO[team].color }}>{TEAM_INFO[team].name}</b> {have}/{need}
      <span className="sba-oven-track">
        <span style={{ width: `${Math.min(100, (100 * have) / need)}%`, background: TEAM_INFO[team].color }} />
      </span>
    </span>
  );
  return (
    <div className="sba-event bub-game-panel" data-arena-bakery="">
      <span className="sba-ovens">
        {side(1, one, need1)}
        {side(2, two, need2)}
      </span>
      {f.own && <span className="sba-carry-line">{carry > 0 ? `Du trägst ${carry} ${carry === 1 ? 'Zutat' : 'Zutaten'}: Ab zum Ofen!` : 'Sammle Zutaten für den Ofen'}</span>}
    </div>
  );
}

/** Lawinenglocken: Countdown, dann wem die Glocken gehören und wie voll der gemeinsame Balken ist. */
function BellBar({ f }: { f: ArenaFrame }) {
  const [phase = 0, seconds = 0] = f.event ?? [];
  if (phase === 0) return <p className="sba-event sba-event-wait bub-game-panel">{f.slides?.length ? 'Lawinen rollen!' : `Nächstes Glockenläuten in ${seconds} s`}</p>;
  const [o1 = 0, o2 = 0, , , one = 0, two = 0] = f.bells ?? [];
  const owner = (o: number) => (o === 1 || o === 2 ? TEAM_INFO[o].name : 'frei');
  const mine = [o1, o2].filter((o) => o === f.team).length;
  return (
    <div className="sba-event bub-game-panel" data-arena-bells={phase} style={colors}>
      <span>{phase === 1 ? `Die Glocken läuten in ${seconds} s` : mine === 2 ? 'Beide Glocken sind euer!' : mine === 1 ? 'Holt auch die andere Glocke!' : 'Holt euch die Glocken!'}</span>
      {phase === 2 && (
        <>
          <span className="sba-event-track sba-bell-track" role="img" aria-label={`Balken: ${TEAM_INFO[1].name} ${one} Prozent, ${TEAM_INFO[2].name} ${two} Prozent`}>
            <span style={{ left: 0, width: `${one}%`, background: TEAM_INFO[1].color }} />
            <span style={{ right: 0, width: `${two}%`, background: TEAM_INFO[2].color }} />
          </span>
          <small>
            Oben: {owner(o1)} · Unten: {owner(o2)}
          </small>
        </>
      )}
    </div>
  );
}

/** Schneeriese: Countdown, wem die Feuerschalen gehören, der Mantel bzw. der Riese selbst. */
function GiantBar({ f }: { f: ArenaFrame }) {
  const [phase = 0, seconds = 0] = f.event ?? [];
  const [o1 = 0, o2 = 0, , , take = 0, takeBy = 0, id = 0, left = 0, team = 0, dry = 0] = f.giant ?? [];
  if (id && (team === 1 || team === 2)) {
    return (
      <div className="sba-event bub-game-panel" data-arena-giant="riese">
        <span>{id === f.own?.id ? `Du bist Schneeriese: noch ${left} s` : `${team === f.team ? 'Euer' : 'Deren'} Schneeriese: noch ${left} s`}</span>
        <span className="sba-oven-track" role="img" aria-label={`Schneeriese von ${TEAM_INFO[team].name}: ${dry} Prozent trocken`}>
          <span style={{ left: 0, width: `${dry}%`, background: TEAM_INFO[team].color }} />
        </span>
      </div>
    );
  }
  if (phase === 0) return <p className="sba-event sba-event-wait bub-game-panel">Nächste Feuerschalen in {seconds} s</p>;
  const owner = (o: number) => (o === 1 || o === 2 ? TEAM_INFO[o].name : 'frei');
  const mine = [o1, o2].filter((o) => o === f.team).length;
  const theirs = takeBy === 1 || takeBy === 2 ? takeBy : 0;
  return (
    <div className="sba-event bub-game-panel" data-arena-giant={phase}>
      <span>{phase === 1 ? `Die Feuerschalen brennen in ${seconds} s` : theirs ? (theirs === f.team ? 'Beide Schalen sind euer: Ab zum Mantel!' : `${TEAM_INFO[theirs].name} greift zum Mantel!`) : mine === 1 ? 'Haltet auch die andere Schale!' : 'Haltet beide Feuerschalen!'}</span>
      {phase === 2 && (
        <>
          {theirs !== 0 && (
            <span className="sba-oven-track" role="img" aria-label={`Mantel: ${take} Prozent`}>
              <span style={{ left: 0, width: `${take}%`, background: TEAM_INFO[theirs].color }} />
            </span>
          )}
          <small>
            Oben: {owner(o1)} · Unten: {owner(o2)}
          </small>
        </>
      )}
    </div>
  );
}

export function EventBar({ f }: { f: ArenaFrame }) {
  if (f.giant) return <GiantBar f={f} />;
  if (f.stock) return <BakeryBar f={f} />;
  if (f.bells) return <BellBar f={f} />;
  const [phase = 0, seconds = 0] = f.event ?? [];
  if (phase === 0 && !f.ball) {
    return <p className="sba-event sba-event-wait bub-game-panel">Nächste große Kugel in {seconds} s</p>;
  }
  const push = f.ball?.[3] ?? 0;
  const at = f.ball?.[4] ?? 50;
  return (
    <div className="sba-event bub-game-panel" data-arena-ball={phase} style={colors}>
      <span>{phase === 1 ? `Die große Kugel kommt: los in ${seconds} s` : PUSH_TEXT[push]}</span>
      <span className="sba-event-track" role="img" aria-label={`Die Kugel ist bei ${at} Prozent auf dem Weg von ${TEAM_INFO[1].name} zu ${TEAM_INFO[2].name}`}>
        <span className={`sba-event-ball${push === 3 ? ' sba-event-stuck' : ''}`} style={{ left: `${Math.max(0, Math.min(100, at))}%` }} />
      </span>
    </div>
  );
}
