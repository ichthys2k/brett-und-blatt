import {
  CROWN_BANDS,
  HARVEST_NEEDS,
  FESTIVALS,
  bindBand,
  canBindBand,
  canShareHarvest,
  harvestStock,
  maibaumDone,
  shareHarvest,
  RACE_MEDALS,
  RACE_SECONDS,
  bornOf,
  balance,
  canServeDish,
  canShareMartin,
  deliverOrder,
  dishCost,
  festCounter,
  festYear,
  foolRule,
  formatPretzels,
  hasFestItem,
  ordersFor,
  serveDish,
  shareMartin,
  winRace,
  bakeBook,
  arrivedResidents,
  bookStampCount,
  rankOf,
  type BrezelbachState,
  type FestId,
} from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';

interface ExtraProps {
  state: BrezelbachState;
  device: string;
  now: number;
}

/** Eine Änderung am Stand anwenden und melden, ob sich etwas getan hat; bei Erfolg Klang und Abgleich. */
function act(change: (s: BrezelbachState) => BrezelbachState): boolean {
  let changed = false;
  updateBrezelbach((s) => {
    const next = change(s);
    changed = next !== s;
    return next;
  });
  if (changed) {
    sound.play('poker-call');
    passSyncSoon(3000);
  }
  return changed;
}

/** Wettschlingen im Festzelt (#933): 30 Sekunden, die eigene Bestleistung zählt, Medaillen bleiben für immer. */
function Race({ device, now }: { device: string; now: number }) {
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle');
  const [clicks, setClicks] = useState(0);
  const [left, setLeft] = useState(RACE_SECONDS);
  const [medals, setMedals] = useState<number[]>([]);
  const clicksRef = useRef(0);

  useEffect(() => {
    if (phase !== 'run') return;
    const end = Date.now() + RACE_SECONDS * 1000;
    const id = window.setInterval(() => {
      const rest = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(rest);
      if (rest <= 0) {
        window.clearInterval(id);
        let won: number[] = [];
        updateBrezelbach((s) => {
          const r = winRace(s, device, clicksRef.current, Date.now());
          won = r.medals;
          return r.state;
        });
        setMedals(won);
        if (won.length > 0) {
          sound.play('nh-hoftag');
          passSyncSoon(3000);
        }
        setPhase('done');
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, device]);

  const start = () => {
    clicksRef.current = 0;
    setClicks(0);
    setLeft(RACE_SECONDS);
    setMedals([]);
    setPhase('run');
  };
  const press = () => {
    clicksRef.current += 1;
    setClicks(clicksRef.current);
  };
  void now;
  return (
    <div className="bzb-race" aria-label="Wettschlingen">
      {phase === 'idle' && (
        <>
          <p>Wettschlingen: {RACE_SECONDS} Sekunden lang so viele Brezeln wie möglich. Bronze ab {RACE_MEDALS[0]}, Silber ab {RACE_MEDALS[1]}, Gold ab {RACE_MEDALS[2]}. Es zählt nur gegen dich selbst – und ohne Eile geht es genauso.</p>
          <KnsButton variant="primary" data-kns-id="race-start" onClick={start}>
            Wettschlingen starten
          </KnsButton>
        </>
      )}
      {phase === 'run' && (
        <>
          <p role="status">
            Noch {left} Sekunden – {clicks} geschlungen.
          </p>
          <KnsButton variant="primary" data-kns-id="race-press" data-kns-autofocus onClick={press}>
            🥨 Schlingen!
          </KnsButton>
        </>
      )}
      {phase === 'done' && (
        <>
          <p role="status">
            {clicks} Brezeln in {RACE_SECONDS} Sekunden.{' '}
            {medals.length > 0 ? `Neu: ${medals.map((i) => FESTIVALS.sommer.items[i]?.name).join(', ')}!` : 'Keine neue Medaille – beim nächsten Mal.'}
          </p>
          <KnsButton data-kns-id="race-again" onClick={start}>
            Noch einmal
          </KnsButton>
        </>
      )}
    </div>
  );
}

/** Was zu einem Fest jenseits der Fundstücke gehört: Narrenregel, Bestellzettel, Festzelt, Teilen, Rückblick. */
export function FestExtras({ id, state, device, now }: ExtraProps & { id: FestId }) {
  const running = festYear(id, new Date(now), bornOf(state)) !== null;
  if (!running) return null;

  if (id === 'fasching') {
    const rule = foolRule(now);
    return rule ? (
      <p className="bzb-fest-extra">
        <strong>Narrenregel heute: {rule.name}.</strong> {rule.text}
      </p>
    ) : null;
  }

  if (id === 'brezelsonntag') {
    const orders = ordersFor(state, now);
    return (
      <div className="bzb-fest-extra">
        <p>Am Brett hängen heute drei Bestellungen. Wer liefert, bekommt einen Zunfttag der Bestellenden; nicht Gelieferte verschwinden still.</p>
        <KnsList>
          {orders.map((o) => {
            const can = !o.delivered && balance(state) >= o.cost;
            return (
              <KnsListItem
                key={o.slot}
                focusId={`order:${o.slot}`}
                leading={o.delivered ? '✅' : '📜'}
                title={`${o.requester.name}: ${o.requester.wish}`}
                meta={o.delivered ? 'Geliefert.' : `Kostet ${formatPretzels(o.cost)} 🥨, die Zunft feiert einen Zunfttag.`}
                trailing={o.delivered ? '✅' : <span className={can ? 'bzb-price' : 'bzb-price bzb-price-short'}>{formatPretzels(o.cost)} 🥨</span>}
                disabled={!can}
                onActivate={() => act((s) => deliverOrder(s, device, o.slot, Date.now()))}
                label={`${o.requester.name}: ${o.requester.wish}. ${o.delivered ? 'Schon geliefert.' : `Liefern für ${formatPretzels(o.cost)} Brezeln${can ? '' : ' – noch zu wenig im Vorrat'}.`}`}
              />
            );
          })}
        </KnsList>
      </div>
    );
  }

  if (id === 'sommer') {
    const can = canServeDish(state, now);
    const cost = dishCost(state);
    return (
      <div className="bzb-fest-extra">
        <p>Im Festzelt gibt es Kakao und Schorle. Heute steht ein Gericht auf der Tafel – tisch es auf und füll die Tafel.</p>
        <KnsButton data-kns-id="dish" disabled={!can} onClick={() => act((s) => serveDish(s, device, Date.now()))}>
          {can ? `Gericht auftischen (${formatPretzels(cost)} 🥨)` : 'Das Gericht von heute steht schon auf der Tafel'}
        </KnsButton>
        <Race device={device} now={now} />
      </div>
    );
  }

  if (id === 'martin') {
    const can = canShareMartin(state, now);
    return (
      <div className="bzb-fest-extra">
        <p>Am 10. und 11. November wird die Martinsbrezel geteilt – nach der Legende vom Mantel. Wer teilt, bekommt einen Zunfttag des Klosters.</p>
        <KnsButton data-kns-id="share-martin" disabled={!can} onClick={() => act((s) => shareMartin(s, device, Date.now()))}>
          {hasFestItem(state, 'martin', 6) ? 'Die Martinsbrezel ist geteilt' : can ? 'Martinsbrezel teilen' : 'Geteilt wird am 10. und 11. November'}
        </KnsButton>
      </div>
    );
  }

  if (id === 'mai') {
    return (
      <p className="bzb-fest-extra">
        <span aria-hidden="true">🌳</span> Der Maibaum steht im Dorfbild: Jedes Schild hängt daran. {maibaumDone(state) ? 'Er ist fertig – alle Gebäude backen dauerhaft 3 % mehr.' : 'Mit allen sechs Zunftschildern ist er fertig (alle Gebäude dauerhaft +3 %).'} Am 30. April versteckt der Hofnarr die Spitze im Dorfbild.
      </p>
    );
  }

  if (id === 'erntedank') {
    return (
      <div className="bzb-fest-extra">
        <p>
          Dein Vorrat:{' '}
          {HARVEST_NEEDS.map((n) => {
            const item = FESTIVALS.erntedank.items.find((i) => i.id === n.item)!;
            return `${item.emoji} ${harvestStock(state, n.item, now)}`;
          }).join(' · ')}
        </p>
        <p>Die Erntekrone hat fünf Bänder. Jedes braucht Gaben und lässt die Gebäude einer Zunft dauerhaft 5 % mehr backen. Was übrig ist, kannst du im Erntetisch des Klosters teilen.</p>
        <KnsList>
          {CROWN_BANDS.map((band, i) => {
            const got = hasFestItem(state, 'erntedank', 5 + i);
            const can = canBindBand(state, band.id, now);
            const recipe = Object.entries(band.recipe)
              .map(([item, n]) => `${n} ${FESTIVALS.erntedank.items.find((x) => x.id === item)?.name ?? item}`)
              .join(' + ');
            return (
              <KnsListItem
                key={band.id}
                focusId={`band:${band.id}`}
                leading={got ? '✅' : '👑'}
                title={band.name}
                meta={got ? 'Gebunden.' : `Braucht ${recipe}.`}
                trailing={got ? '✅' : <span className={can ? 'bzb-price' : 'bzb-price bzb-price-short'}>{can ? 'binden' : 'fehlt'}</span>}
                disabled={got || !can}
                onActivate={() => act((s) => bindBand(s, device, band.id, Date.now()))}
                label={got ? `${band.name}: gebunden` : `${band.name}: ${recipe}.${can ? ' Jetzt binden.' : ' Es fehlen noch Gaben.'}`}
              />
            );
          })}
        </KnsList>
        <div className="bzb-share">
          {HARVEST_NEEDS.map((n) => {
            const item = FESTIVALS.erntedank.items.find((i) => i.id === n.item)!;
            const can = canShareHarvest(state, n.item, now);
            return (
              <KnsButton key={n.item} data-kns-id={`share:${n.item}`} disabled={!can} onClick={() => act((s) => shareHarvest(s, device, n.item, Date.now()))} aria-label={`${item.name} im Erntetisch teilen${can ? '' : ' – du hast keine übrig'}`}>
                {item.emoji} teilen
              </KnsButton>
            );
          })}
        </div>
      </div>
    );
  }

  if (id === 'herbst') {
    const year = festYear('herbst', new Date(now));
    const wind = year === null ? 0 : festCounter(state, `herbst:${year}:wind`);
    return (
      <p className="bzb-fest-extra">
        <span aria-hidden="true">🌬️</span> Der Wind hat {wind} Mal aufgefrischt. Jede gewertete Partie lässt ihn stärker wehen.
      </p>
    );
  }

  if (id === 'geburtstag') {
    const book = bakeBook(state, now);
    const born = bornOf(state);
    const years = Math.max(1, Math.round((now - born) / (365.25 * 24 * 3600 * 1000)));
    const year = festYear('geburtstag', new Date(now), born);
    const games = year === null ? 0 : festCounter(state, `geburtstag:${year}:games`);
    return (
      <div className="bzb-fest-extra">
        <p>
          <strong>Hört, hört! Dein Dorf wird heute {years === 1 ? 'ein Jahr' : `${years} Jahre`} alt.</strong> Der Ausrufer blickt zurück: {formatPretzels(book.totalEarned)} Brezeln gebacken, {arrivedResidents(state).length} Bewohner im Dorf, {bookStampCount(state)} Striche im Stempelbuch, Stadtrecht Stufe {rankOf(state)}. In dieser Woche hast du {games} Partien gespielt.
        </p>
      </div>
    );
  }
  return null;
}
