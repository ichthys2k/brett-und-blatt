/** Die Stationen am Weg außer der Begegnung: Beute, Schatz, Lagerfeuer, Händlerin, Märchen und das Ende. */
import { BALANCE, cardDef, EVENTS, HEROES, keepsakeDef, GUARDIANS, SNACK_SLOTS, UPGRADE_MARK, type HeroId, type RunMove, type RunView } from '@brett-und-blatt/abenteuer';
import { Figure } from '@brett-und-blatt/buehne2d/react';
import { useState } from 'react';
import { dragonPicture, landOf } from './art';
import { BookButton } from './BookView';
import { CardTile, DeckPanel, KeepsakeTile, Panel, SnackTile } from './cards';

export interface ScreenProps {
  view: RunView;
  seat: number;
  moves: RunMove[];
  act: (move: RunMove) => void;
  hint: RunMove | null;
}

/** Der Zug aus der Liste, der so aussieht; `undefined`, wenn er nicht erlaubt ist. */
const find = (moves: RunMove[], wanted: RunMove) => moves.find((m) => JSON.stringify(m, Object.keys(m).sort()) === JSON.stringify(wanted, Object.keys(wanted).sort()));
const same = (a: RunMove | null, b: RunMove) => a !== null && find([a], b) !== undefined;

function tile({ moves, act, hint }: ScreenProps, move: RunMove) {
  const allowed = find(moves, move);
  return { onPick: () => allowed && act(allowed), blocked: !allowed, hinted: same(hint, move) };
}

function Plain({ props, move, children, primary }: { props: ScreenProps; move: RunMove; children: React.ReactNode; primary?: boolean }) {
  const { onPick, blocked, hinted } = tile(props, move);
  return (
    <button type="button" className={`degg-choice bub-game-button ${primary ? 'bub-game-primary' : ''}`} aria-disabled={blocked || undefined} data-hint={hinted || undefined} onClick={onPick}>
      {children}
    </button>
  );
}

/** Wahl einer Karte aus dem eigenen Deck (verbessern, ablegen). */
function DeckPick({ props, title, type, onClose }: { props: ScreenProps; title: string; type: 'upgrade' | 'remove-card'; onClose: () => void }) {
  const player = props.view.players[props.seat]!;
  const choices = props.moves.filter((m): m is Extract<RunMove, { type: 'upgrade' | 'remove-card' }> => m.type === type);
  return (
    <Panel title={title} onClose={onClose}>
      <div className="degg-grid">
        {choices.map((move) => {
          const id = player.deck[move.index]!;
          return (
            <CardTile
              key={move.index}
              id={type === 'upgrade' ? `${id}${UPGRADE_MARK}` : id}
              hinted={same(props.hint, move)}
              onPick={() => (onClose(), props.act(move))}
            />
          );
        })}
      </div>
    </Panel>
  );
}

function Reward(props: ScreenProps & { cards: string[] }) {
  // Nach dem Wächter steht die Gruppe schon am Anfang des nächsten Akts.
  const newAct = (props.view.act ?? 1) > 1 && props.view.position === null;
  return (
    <>
      {newAct ? (
        <>
          <h2>Akt {props.view.act}: Das wackelnde Ei</h2>
          <p>Der Gähndrache lacht – da wackelt das Ei und kullert den Berg hinauf! Ihr seid ausgeruht, habt ein Andenken dazu und dürft eine seltene Karte nehmen.</p>
        </>
      ) : (
        <>
          <h2>Eine neue Karte?</h2>
          <p>Nimm eine für dein Deck – oder keine.</p>
        </>
      )}
      <div className="degg-offers">
        {props.cards.map((id, index) => (
          <CardTile key={index} id={id} {...tile(props, { type: 'take-card', index })} />
        ))}
      </div>
      <Plain props={props} move={{ type: 'skip' }}>
        Keine nehmen
      </Plain>
    </>
  );
}

function Treasure(props: ScreenProps & { keepsakes: string[] }) {
  return (
    <>
      <h2>Ein Schatz</h2>
      <p>{BALANCE.treasureCoins} Knappen sind schon eingesteckt. Such dir ein Andenken aus.</p>
      <div className="degg-offers">
        {props.keepsakes.map((id, index) => (
          <KeepsakeTile key={id} id={id} {...tile(props, { type: 'take-keepsake', index })} />
        ))}
      </div>
      <Plain props={props} move={{ type: 'skip' }}>
        Nichts nehmen
      </Plain>
    </>
  );
}

function Campfire(props: ScreenProps) {
  const [picking, setPicking] = useState(false);
  const player = props.view.players[props.seat]!;
  const bonus = player.keepsakes.reduce((sum, id) => sum + (keepsakeDef(id).restBonus ?? 0), 0);
  const gain = Math.min(player.maxCourage - player.courage, Math.round((player.maxCourage * BALANCE.restPercent) / 100) + bonus);
  const better = props.moves.some((m) => m.type === 'upgrade');
  return (
    <>
      <h2>Lagerfeuer</h2>
      <p>Die Glut knistert. Ausruhen oder an einer Karte feilen?</p>
      <div className="degg-fire" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <Plain props={props} move={{ type: 'rest' }} primary>
        Ausruhen (+{gain} Mut)
      </Plain>
      <button type="button" className="degg-choice bub-game-button" aria-disabled={!better || undefined} data-hint={props.hint?.type === 'upgrade' || undefined} onClick={() => better && setPicking(true)}>
        Eine Karte verbessern
      </button>
      {picking && <DeckPick props={props} title="Welche Karte verbessern?" type="upgrade" onClose={() => setPicking(false)} />}
    </>
  );
}

function Merchant(props: ScreenProps) {
  const [picking, setPicking] = useState(false);
  const { phase } = props.view;
  if (phase.kind !== 'merchant') return null;
  const shop = phase.shops[props.seat]!;
  const player = props.view.players[props.seat]!;
  const removable = props.moves.some((m) => m.type === 'remove-card');
  return (
    <>
      <h2>Die Händlerin</h2>
      <p>
        Du hast <b>{player.coins} Knappen</b>. Vorräte: {player.snacks.length}/{SNACK_SLOTS}.
      </p>
      <div className="degg-offers">
        {shop.cards.map((offer, index) => (
          <CardTile key={index} id={offer.id} price={offer.price} sold={offer.sold} {...tile(props, { type: 'buy-card', index })} />
        ))}
      </div>
      <div className="degg-offers">
        {shop.keepsake && <KeepsakeTile id={shop.keepsake.id} price={shop.keepsake.price} sold={shop.keepsake.sold} {...tile(props, { type: 'buy-keepsake' })} />}
        {shop.snacks.map((offer, index) => (
          <SnackTile key={index} id={offer.id} price={offer.price} sold={offer.sold} {...tile(props, { type: 'buy-snack', index })} />
        ))}
      </div>
      <button type="button" className="degg-choice bub-game-button" aria-disabled={!removable || undefined} data-hint={props.hint?.type === 'remove-card' || undefined} onClick={() => removable && setPicking(true)}>
        {shop.removed ? 'Schon abgelegt' : `Eine Karte ablegen (${shop.removePrice} Knappen)`}
      </button>
      <Plain props={props} move={{ type: 'leave' }} primary>
        Weitergehen
      </Plain>
      {picking && <DeckPick props={props} title="Welche Karte ablegen?" type="remove-card" onClose={() => setPicking(false)} />}
    </>
  );
}

function Tale(props: ScreenProps & { event: string }) {
  const tale = EVENTS[props.event]!;
  return (
    <>
      <h2>{tale.name}</h2>
      <p className="degg-tale">{tale.text}</p>
      {tale.options.map((option) => (
        <Plain key={option.id} props={props} move={{ type: 'choose', option: option.id }}>
          {option.label}
        </Plain>
      ))}
    </>
  );
}

function HeroChoice(props: ScreenProps) {
  const [peek, setPeek] = useState<HeroId | null>(null);
  return (
    <>
      <h2>Wer geht mit?</h2>
      <div className="degg-heroes">
        {(Object.keys(HEROES) as HeroId[]).map((id) => {
          const hero = HEROES[id];
          const { onPick, hinted } = tile(props, { type: 'hero', hero: id });
          return (
            <div key={id} className="degg-hero">
              <button type="button" className="degg-hero-pick" data-hint={hinted || undefined} onClick={onPick} aria-label={`${hero.name} wählen. ${hero.about} ${hero.courage} Mut.`}>
                <span className="degg-hero-figure" aria-hidden="true">
                  <Figure figure={id} mood="normal" action="idle" actionKey={0} dimension="2d" still />
                </span>
                <b>{hero.name}</b>
                <span>{hero.about}</span>
                <span className="degg-hero-facts">
                  {hero.courage} Mut · {hero.reserve.unit}
                </span>
              </button>
              <button type="button" className="degg-hero-cards bub-game-button" onClick={() => setPeek(id)} aria-label={`Karten von ${hero.name} ansehen`}>
                Karten
              </button>
            </div>
          );
        })}
      </div>
      {peek && (
        <DeckPanel
          player={{ deck: [...HEROES[peek].starterDeck].sort((a, b) => cardDef(a).name.localeCompare(cardDef(b).name, 'de')), keepsakes: [], snacks: [] }}
          name={HEROES[peek].name}
          onClose={() => setPeek(null)}
        />
      )}
    </>
  );
}

/** Die Station des Platzes; wer schon gewählt hat, wartet. */
export function Station(props: ScreenProps) {
  const { phase } = props.view;
  if (phase.kind === 'encounter' || phase.kind === 'map' || phase.kind === 'over') return null;
  if (phase.done[props.seat]) return <p className="degg-wait">Fertig. Die anderen überlegen noch.</p>;
  switch (phase.kind) {
    case 'heroes':
      return <HeroChoice {...props} />;
    case 'reward':
      return <Reward {...props} cards={phase.cards[props.seat]!} />;
    case 'treasure':
      return <Treasure {...props} keepsakes={phase.keepsakes[props.seat]!} />;
    case 'campfire':
      return <Campfire {...props} />;
    case 'merchant':
      return <Merchant {...props} />;
    case 'event':
      return <Tale {...props} event={phase.event} />;
  }
}

export function Ending({ view, name, reduced, onDeck }: { view: RunView; name: (seat: number) => string; reduced: boolean; onDeck: (seat: number) => void }) {
  const won = view.outcome === 'won';
  const row = view.position === null ? 0 : Number(view.position.split('-')[0]) + 1;
  const act = view.act ?? 1;
  const boss = GUARDIANS[act - 1] ?? 'yawn-dragon';
  return (
    <div className="degg-station">
      <h2>{won ? 'Das Drachenei ist erreicht!' : 'Der Mut ist aufgebraucht'}</h2>
      <p>{won
          ? [
              'Sogar der Gähndrache lacht mit und lässt euch das Ei bestaunen.',
              'Das Trotzküken muss selbst kichern. Jetzt hat das Drachenei sein Küken und das Küken neue Freunde.',
              'Selbst der Gezeitendrache prustet los. Die Flut trägt euch und das Küken sicher nach Hause.',
            ][act - 1]
          : `Der Weg endet ${(view.acts ?? 1) > 1 ? `in Akt ${act}, ` : ''}in Reihe ${row} von ${view.map.length}. Beim nächsten Lauf klappt es vielleicht.`}</p>
      {won && <img className="degg-hatched" src={dragonPicture(landOf(act))} alt={`Der Jungdrache von ${landOf(act).name}`} />}
      <div className="degg-cast">
        {view.players.map((player, seat) => (
          <span key={seat} className="degg-cast-one">
            <Figure figure={player.hero} mood={won ? 'won' : 'down'} action={won ? 'cheer' : 'idle'} actionKey={1} dimension="2d" still={reduced} />
          </span>
        ))}
        <span className="degg-cast-one" data-boss="">
          <Figure figure={boss} mood={won ? 'won' : 'normal'} action="idle" actionKey={1} dimension="2d" still={reduced} />
        </span>
      </div>
      {view.players.map((player, seat) => (
        <button key={seat} type="button" className="degg-choice bub-game-button" onClick={() => onDeck(seat)}>
          {name(seat)}: {player.deck.length} Karten, {player.keepsakes.length} Andenken
        </button>
      ))}
      <BookButton />
    </div>
  );
}
