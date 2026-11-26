import {
  BUILDINGS,
  OFFLINE_CAP_SECONDS,
  balance,
  buy,
  canBuy,
  click,
  formatDuration,
  formatPretzels,
  formatRate,
  owned,
  priceOf,
  production,
  tick,
  totalClicks,
  type Building,
} from '@brett-und-blatt/brezelbach';
import { KnsBanner, KnsButton, KnsList, KnsListItem, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { deviceCounterId } from '../../lib/deviceCounter';
import { passSyncSoon } from '../../lib/playerPass';
import { updateBrezelbach, useBrezelbach } from '../../lib/brezelbachStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { useInitialFocus } from '../useInitialFocus';
import { BrezelbachArt, buildingArt } from './art';
import './brezelbach.css';

/** Ab dieser Pause zeigt die Seite „Während du weg warst“. */
const AWAY_NOTICE_SECONDS = 60;

/** So viele noch nicht gekaufte Gebäude sind schon zu sehen (die übrigen bleiben eine Überraschung). */
const PREVIEW_AHEAD = 2;

interface AwayNotice {
  gained: number;
  seconds: number;
  capped: boolean;
}

/** Sichtbare Gebäude: alle gekauften und die nächsten `PREVIEW_AHEAD` dahinter. */
function visibleBuildings(isOwned: (b: Building) => boolean): Building[] {
  let last = -1;
  BUILDINGS.forEach((b, index) => {
    if (isOwned(b)) last = index;
  });
  return BUILDINGS.slice(0, Math.max(last + 1 + PREVIEW_AHEAD, PREVIEW_AHEAD + 1));
}

/**
 * Brezelbach blüht (#823): Brezeln schlingen, Gebäude kaufen, die Backstube backt von selbst. Der Stand liegt im
 * Browser (`lib/brezelbachStore.ts`), die Logik in `packages/brezelbach`.
 */
export function ConsoleBrezelbach() {
  const ref = useRef<HTMLDivElement>(null);
  const device = useRef(deviceCounterId()).current;
  const state = useBrezelbach();
  const [away, setAway] = useState<AwayNotice | null>(null);
  const [pulse, setPulse] = useState(0);
  useInitialFocus(ref, 'brezelbach', true, true);

  // Beim Öffnen den Ertrag seit dem letzten Besuch gutschreiben, danach jede Sekunde.
  useEffect(() => {
    let first = true;
    const step = () => {
      let result: ReturnType<typeof tick> | null = null;
      updateBrezelbach((s) => {
        result = tick(s, device, Date.now());
        return result.state;
      });
      const r = result as ReturnType<typeof tick> | null;
      if (first && r && r.gained > 0 && r.seconds >= AWAY_NOTICE_SECONDS) setAway({ gained: r.gained, seconds: r.seconds, capped: r.capped });
      first = false;
    };
    step();
    const id = window.setInterval(step, 1000);
    // Beim Verlassen der Seite einmal festhalten, damit die Abwesenheit danach richtig zählt.
    return () => {
      window.clearInterval(id);
      updateBrezelbach((s) => tick(s, device, Date.now()).state);
      passSyncSoon();
    };
  }, [device]);

  const stock = balance(state);
  const rate = production(state);
  const clicks = totalClicks(state);

  const knead = () => {
    updateBrezelbach((s) => click(s, device));
    setPulse((n) => n + 1);
  };

  const purchase = (building: Building) => {
    // Vor dem Kauf die laufende Sekunde gutschreiben, damit der Preis mit dem aktuellen Vorrat verglichen wird.
    updateBrezelbach((s) => buy(tick(s, device, Date.now()).state, device, building.id));
    // Käufe bald mit den anderen Geräten abgleichen (Klicks und Produktion beim Verlassen der Seite).
    passSyncSoon(5000);
  };

  const list = visibleBuildings((b) => owned(state, b.id) > 0);
  const hidden = BUILDINGS.length - list.length;
  // Jede zehnte Brezel geht in die Lauge und bekommt Salz.
  const salted = clicks > 0 && clicks % 10 === 0;

  return (
    <ConsoleFrame tab="start">
      <div ref={ref}>
        <KnsPage className="bzb-page" title="Brezelbach blüht" subtitle="Der Emoji-Clicker von Brett & Blatt">
          {away && (
            <KnsBanner className="bzb-away" tone="success" title={`Während du weg warst: +${formatPretzels(away.gained)} 🥨`} onClose={() => setAway(null)}>
              {away.capped
                ? `Deine Backstube hat ${formatDuration(OFFLINE_CAP_SECONDS)} lang gebacken – länger backen die Öfen ohne dich nicht.`
                : `Deine Backstube hat ${formatDuration(away.seconds)} lang gebacken.`}
            </KnsBanner>
          )}

          <section className="bzb-bakery" aria-label="Backstube">
            <BrezelbachArt kind="backdrop" />
            <div className="bzb-stock">
              <p className="bzb-stock-label">Vorrat in der Backstube</p>
              <p className="bzb-stock-value">
                {formatPretzels(stock)} <span aria-hidden="true">🥨</span>
              </p>
              <p className="bzb-stock-rate">{rate > 0 ? `${formatRate(rate)} aus deinen Öfen` : 'Noch backt kein Ofen – schling Brezeln und kauf eine Teigschüssel.'}</p>
            </div>
            <button
              type="button"
              className="bzb-knead"
              data-kns-autofocus
              data-kns-id="knead"
              aria-label="Brezel schlingen: eine Brezel mehr"
              onClick={knead}
            >
              <span key={pulse} className={`bzb-knead-art${pulse > 0 ? ' bzb-knead-pop' : ''}${salted ? ' bzb-knead-salt' : ''}`} aria-hidden="true">
                <BrezelbachArt kind={salted ? 'lye-pretzel' : 'pretzel'} />
              </span>
              <span className="bzb-knead-hint" aria-hidden="true">
                Antippen: Brezel schlingen
              </span>
            </button>
            <p className="bzb-clicks">{clicks === 1 ? '1 Brezel geschlungen' : `${formatPretzels(clicks)} Brezeln geschlungen`}</p>
          </section>

          <KnsSection title="Gebäude" hint="Jedes Gebäude backt von selbst. Jedes weitere Stück derselben Art kostet etwas mehr.">
            <KnsList className="bzb-buildings">
              {list.map((building) => {
                const count = owned(state, building.id);
                const price = priceOf(state, building.id);
                const affordable = canBuy(state, building.id);
                return (
                  <KnsListItem
                    key={building.id}
                    focusId={`building:${building.id}`}
                    leading={buildingArt(building)}
                    title={count > 0 ? `${building.name} · ${count}` : building.name}
                    meta={count > 0 ? `backt ${formatRate(building.rate * count)}` : `${formatRate(building.rate)} je Stück`}
                    trailing={<span className={affordable ? 'bzb-price' : 'bzb-price bzb-price-short'}>{formatPretzels(price)} 🥨</span>}
                    onActivate={() => purchase(building)}
                    disabled={!affordable}
                    label={`${building.name} kaufen für ${formatPretzels(price)} Brezeln${count > 0 ? `, du hast ${count}` : ''}${affordable ? '' : ' – noch zu wenig im Vorrat'}`}
                  />
                );
              })}
            </KnsList>
            {hidden > 0 && <p className="bzb-hidden">Noch {hidden} Gebäude warten darauf, entdeckt zu werden.</p>}
          </KnsSection>

          <KnsSection title="Backzeit verdienen">
            <div className="bzb-earn">
              <p>Spiele eine Partie, um Backzeit zu verdienen: Nach jeder Partie backt deine Backstube ein paar Minuten extra – auch wenn du verlierst.</p>
              <KnsButton variant="primary" data-kns-id="to-games" onClick={() => navigate(paths.home)}>
                Zu den Spielen
              </KnsButton>
            </div>
          </KnsSection>
        </KnsPage>
      </div>
    </ConsoleFrame>
  );
}
