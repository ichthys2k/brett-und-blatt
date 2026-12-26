import {
  GARLANDS,
  canHangGarland,
  garlandHung,
  garlandPercent,
  hangGarland,
  CROWN_BANDS,
  HARVEST_NEEDS,
  FESTIVALS,
  bindBand,
  bringHarvestFromHof,
  canBindBand,
  canShareHarvest,
  harvestStock,
  maibaumDone,
  shareHarvest,
  RACE_MEDALS,
  RACE_SECONDS,
  FEST_GUILD_NAMES,
  FEST_GUILDS,
  birthdayWishes,
  birthdayWreathYears,
  RHYTHM_BEAT_MS,
  RHYTHM_BPM,
  RHYTHM_MEDALS,
  rhythmScore,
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
  activePastry,
  pastryText,
} from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { passSyncSoon } from '../../lib/playerPass';
import { askAlert } from '@brett-und-blatt/ui';
import { loadBook } from '../../lib/chronikStore';
import { birthdayContext } from '../../lib/brezelbachBirthday';
import { sharePartners, shareMartinWith } from '../../lib/brezelbachShare';
import { findGame } from '../../lib/registry';
import { loadRaceMode, saveRaceMode, type RaceMode, usePastry } from '../../lib/brezelbachStore';
import { sound } from '../../lib/sound';
import { classMaibaumTrees, onClassFlags } from '../../lib/classFlags';
import { takeHofHarvest } from '../../lib/hofBrezelbach';
import { stock as hofStock } from '@brett-und-blatt/hof';
import { useHof } from '../../lib/hofStore';
import { loadClasses } from '../../lib/classes';
import { updateBrezelbach } from '../../lib/brezelbachStore';
import { Avatar } from '../../components/Avatar';

/** Was der Ausrufer zu einem Wunsch nennt: den Namen des Spiels bzw. der Zunft. */
function wishTarget(index: number, target: string): string {
  if (index === 1) return findGame(target)?.name ?? target;
  return FEST_GUILD_NAMES[target as keyof typeof FEST_GUILD_NAMES] ?? target;
}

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

/**
 * Wettschlingen im Festzelt (#933, #957): 30 Sekunden, entweder möglichst schnell klicken oder im Takt tippen (Genauigkeit statt
 * Tempo, mit Klang und sichtbarem Schlag). Die eigene Bestleistung zählt, Medaillen bleiben für immer.
 */
function Race({ device }: { device: string; now: number }) {
  const pastry = usePastry();
  const [mode, setMode] = useState<RaceMode>(loadRaceMode);
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle');
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(RACE_SECONDS);
  const [beat, setBeat] = useState(0);
  const [medals, setMedals] = useState<number[]>([]);
  const taps = useRef<number[]>([]);
  const startedAt = useRef(0);
  const clicks = useRef(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (phase !== 'run') return;
    const id = window.setInterval(() => {
      const elapsed = performance.now() - startedAt.current;
      const rest = Math.max(0, Math.ceil(RACE_SECONDS - elapsed / 1000));
      setLeft(rest);
      if (modeRef.current === 'rhythm') {
        const n = Math.round(elapsed / RHYTHM_BEAT_MS);
        setBeat((prev) => {
          if (n !== prev && Math.abs(elapsed - n * RHYTHM_BEAT_MS) < 140) {
            sound.play('skat-druecken');
            return n;
          }
          return prev;
        });
      }
      if (elapsed >= RACE_SECONDS * 1000) {
        window.clearInterval(id);
        const result = modeRef.current === 'rhythm' ? rhythmScore(taps.current, RACE_SECONDS) : clicks.current;
        setScore(result);
        let won: number[] = [];
        updateBrezelbach((s) => {
          const r = winRace(s, device, result, Date.now(), modeRef.current);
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
    }, 50);
    return () => window.clearInterval(id);
  }, [phase, device]);

  const choose = (next: RaceMode) => {
    setMode(next);
    saveRaceMode(next);
  };
  const start = () => {
    taps.current = [];
    clicks.current = 0;
    startedAt.current = performance.now();
    setScore(0);
    setBeat(0);
    setLeft(RACE_SECONDS);
    setMedals([]);
    setPhase('run');
  };
  const press = () => {
    clicks.current += 1;
    taps.current.push(performance.now() - startedAt.current);
    setScore(clicks.current);
  };
  const need = mode === 'rhythm' ? RHYTHM_MEDALS : RACE_MEDALS;
  return (
    <div className="bzb-race" aria-label="Wettschlingen">
      {phase === 'idle' && (
        <>
          <div className="bzb-race-modes" role="group" aria-label="Wie willst du wettschlingen?">
            <KnsButton data-kns-id="race-mode-fast" aria-pressed={mode === 'fast'} variant={mode === 'fast' ? 'primary' : undefined} onClick={() => choose('fast')}>
              Schnell
            </KnsButton>
            <KnsButton data-kns-id="race-mode-rhythm" aria-pressed={mode === 'rhythm'} variant={mode === 'rhythm' ? 'primary' : undefined} onClick={() => choose('rhythm')}>
              Im Takt
            </KnsButton>
          </div>
          <p>
            {mode === 'rhythm'
              ? `Im Takt: ${RACE_SECONDS} Sekunden lang im Takt des Schlags tippen (${RHYTHM_BPM} Schläge je Minute). Es zählt, wie viele Schläge du triffst – nicht, wie schnell du bist.`
              : pastryText(`Schnell: ${RACE_SECONDS} Sekunden lang so viele Mutscheln wie möglich.`, pastry)}{' '}
            Bronze ab {need[0]}, Silber ab {need[1]}, Gold ab {need[2]}. Es zählt nur gegen dich selbst.
          </p>
          <KnsButton variant="primary" data-kns-id="race-start" onClick={start}>
            Wettschlingen starten
          </KnsButton>
        </>
      )}
      {phase === 'run' && (
        <>
          <p role="status">
            Noch {left} Sekunden – {mode === 'rhythm' ? `${score} getippt` : `${score} geschlungen`}.
          </p>
          {mode === 'rhythm' && (
            <p className={`bzb-race-beat${beat % 2 === 0 ? ' bzb-race-beat-on' : ''}`} aria-hidden="true">
              {beat % 2 === 0 ? '● Jetzt' : '○ …'}
            </p>
          )}
          <KnsButton variant="primary" data-kns-id="race-press" data-kns-autofocus onClick={press}>
            {mode === 'rhythm' ? '✴ Im Takt!' : '✴ Schlingen!'}
          </KnsButton>
        </>
      )}
      {phase === 'done' && (
        <>
          <p role="status">
            {mode === 'rhythm' ? `${score} Schläge getroffen` : pastryText(`${score} Mutscheln`, pastry)} in {RACE_SECONDS} Sekunden.{' '}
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
        <strong>Narrenregel heute: {rule.name}.</strong> {pastryText(rule.text, activePastry(state))}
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
                meta={o.delivered ? 'Geliefert.' : `Kostet ${formatPretzels(o.cost)} ✴, die Zunft feiert einen Zunfttag.`}
                trailing={o.delivered ? '✅' : <span className={can ? 'bzb-price' : 'bzb-price bzb-price-short'}>{formatPretzels(o.cost)} ✴</span>}
                disabled={!can}
                onActivate={() => act((s) => deliverOrder(s, device, o.slot, Date.now()))}
                label={`${o.requester.name}: ${o.requester.wish}. ${o.delivered ? 'Schon geliefert.' : `${pastryText(`Liefern für ${formatPretzels(o.cost)} Mutscheln`, activePastry(state))}${can ? '' : ' – noch zu wenig im Vorrat'}.`}`}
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
          {can ? `Gericht auftischen (${formatPretzels(cost)} ✴)` : 'Das Gericht von heute steht schon auf der Tafel'}
        </KnsButton>
        <Race device={device} now={now} />
      </div>
    );
  }

  if (id === 'martin') {
    const can = canShareMartin(state, now);
    const partners = sharePartners();
    return (
      <div className="bzb-fest-extra">
        <p>Am 10. und 11. November wird die Martinsmutschel geteilt – nach der Legende vom Mantel. Wer teilt, bekommt einen Zunfttag des Klosters.</p>
        <KnsButton data-kns-id="share-martin" disabled={!can} onClick={() => act((s) => shareMartin(s, device, Date.now()))}>
          {hasFestItem(state, 'martin', 6) ? 'Die Martinsmutschel ist geteilt' : can ? 'Mit dem Abt teilen' : 'Geteilt wird am 10. und 11. November'}
        </KnsButton>
        {partners.length > 0 && (
          <>
            <p>Oder teil sie mit jemandem von diesem Gerät: Ihr bekommt beide den Zunfttag des Klosters und das Fundstück.</p>
            <div className="bzb-share">
              {partners.map((p) => (
                <KnsButton
                  key={p.id}
                  data-kns-id={`share-with:${p.id}`}
                  disabled={!can}
                  onClick={() => {
                    const gave = shareMartinWith(p.id, Date.now());
                    act((s) => shareMartin(s, device, Date.now()));
                    if (!gave) void askAlert({ title: 'Schon geteilt', text: `${p.name} hat die Martinsmutschel dieses Jahr schon geteilt. Du hast sie trotzdem geteilt.` });
                  }}
                  aria-label={`Martinsmutschel mit ${p.name} teilen`}
                >
                  <span aria-hidden="true"><Avatar value={p.avatar} /></span> mit {p.name} teilen
                </KnsButton>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  if (id === 'mai') {
    return (
      <div className="bzb-fest-extra">
        <p>
        <span aria-hidden="true">🌳</span> Der Maibaum steht im Dorfbild: Jedes Schild hängt daran. {maibaumDone(state) ? 'Er ist fertig – alle Gebäude backen dauerhaft 3 % mehr.' : 'Mit allen sechs Zunftschildern ist er fertig (alle Gebäude dauerhaft +3 %).'} Am 30. April versteckt der Hofnarr die Spitze im Dorfbild.
        </p>
        {maibaumDone(state) && (
          <>
            <p>Girlanden vom Hof: Ähren, Apfelblüten und Honig schmücken den Maibaum – je Jahr eine von jeder Art, jede +1 % (höchstens +6 %). Derzeit +{garlandPercent(state)} %.</p>
            <HofGarlands act={act} device={device} state={state} now={now} />
          </>
        )}
        <ClassMaibaum />
      </div>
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
        <HofGifts act={act} device={device} />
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
    const ctx = birthdayContext(state, loadBook(), now);
    const wishes = birthdayWishes(state, now, ctx);
    const wreath = birthdayWreathYears(state);
    const born = bornOf(state);
    const years = Math.max(1, Math.round((now - born) / (365.25 * 24 * 3600 * 1000)));
    const year = festYear('geburtstag', new Date(now), born);
    const games = year === null ? 0 : festCounter(state, `geburtstag:${year}:games`);
    return (
      <div className="bzb-fest-extra">
        <p className="bzb-hidden">
          {wishes.map((w) => `${w.done ? '🕯️' : '▫️'} ${w.name}${w.target && !w.done ? `: ${wishTarget(w.index, w.target)}` : ''}`).join(' · ')}
          {wreath.length > 0 ? ` · Geburtstagskranz: ${wreath.join(', ')}` : ''}
        </p>
        <p>
          <strong>Hört, hört! Dein Dorf wird heute {years === 1 ? 'ein Jahr' : `${years} Jahre`} alt.</strong> Der Ausrufer blickt zurück: {pastryText(`${formatPretzels(book.totalEarned)} Mutscheln gebacken`, activePastry(state))}, {arrivedResidents(state).length} Bewohner im Dorf, {bookStampCount(state)} Striche im Stempelbuch, Stadtrecht Stufe {rankOf(state)}. In dieser Woche hast du {games} Partien gespielt.
        </p>
      </div>
    );
  }
  return null;
}

/**
 * Der Klassen-Maibaum (#987): Jedes Mitglied der Klasse, das im Mai spielt, hängt das Schild der Zunft seines Spiels an denselben
 * Baum. Der Stand kommt vom Server (`ClassView.maibaum`); die Namen der Anhänger sieht nur, wer selbst in der Klasse ist.
 */
function ClassMaibaum() {
  const [trees, setTrees] = useState(() => classMaibaumTrees());
  useEffect(() => {
    const update = () => setTrees(classMaibaumTrees());
    update();
    return onClassFlags(update);
  }, []);
  if (trees.length === 0) return null;
  const names = new Map(loadClasses().map((c) => [c.code, c.name]));
  return (
    <>
      {trees.map((tree) => {
        const hung = FEST_GUILDS.filter((_, i) => (tree.mask & (1 << i)) !== 0).length;
        return (
          <div key={tree.code} data-kns-id={`klassen-maibaum:${tree.code}`}>
            <p>
              <span aria-hidden="true">🏫</span> Klassen-Maibaum{names.get(tree.code) ? ` der Klasse ${names.get(tree.code)}` : ''} ({tree.year}): {hung} von {FEST_GUILDS.length} Schildern hängen
              {hung === FEST_GUILDS.length ? ' – der Baum ist fertig, die ganze Klasse hat ihn geschmückt.' : '.'}
            </p>
            <ul className="bzb-hidden-list">
              {FEST_GUILDS.map((g, i) => {
                const hanger = tree.hangers.find((h) => h.guild === i);
                const on = (tree.mask & (1 << i)) !== 0;
                return (
                  <li key={g}>
                    {on ? '✅' : '⬜'} {FEST_GUILD_NAMES[g]}
                    {on ? (hanger ? ` – ${hanger.name}` : ' – ein früheres Mitglied') : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

/** Girlanden aus dem Hof an den fertigen Maibaum hängen: Ähren, Apfelblüten und Honig, je Jahr eine, jede +1 % für den Maibaum. */
function HofGarlands({ act, device, state, now }: { act: (change: (s: BrezelbachState) => BrezelbachState) => void; device: string; state: BrezelbachState; now: number }) {
  const hof = useHof();
  const stored = hofStock(hof);
  return (
    <div className="bzb-share">
      {GARLANDS.map((g) => {
        const have = stored[g.id as keyof typeof stored] ?? 0;
        const hung = garlandHung(state, g.id, now);
        return (
          <KnsButton
            key={g.id}
            data-kns-id={`hof-garland:${g.id}`}
            disabled={hung || have < 1 || !canHangGarland(state, g.id, now)}
            onClick={() => {
              if (!takeHofHarvest(g.id as 'weizen' | 'aepfel' | 'honig')) return;
              act((s) => hangGarland(s, device, g.id, Date.now()));
            }}
            aria-label={`${g.name} an den Maibaum hängen${hung ? ', hängt schon' : `, ${have} im Hof-Vorrat`}`}
          >
            {g.emoji} {hung ? 'hängt' : `aus dem Hof (${have})`}
          </KnsButton>
        );
      })}
    </div>
  );
}

/** Erntegaben aus dem Hof einbringen (H-Anbindung): Die Ernte im Hof wird verbraucht, die Gabe zählt wie eine aus den Gebäuden. */
function HofGifts({ act, device }: { act: (change: (s: BrezelbachState) => BrezelbachState) => void; device: string }) {
  const hof = useHof();
  const stored = hofStock(hof);
  return (
    <div className="bzb-share">
      {HARVEST_NEEDS.map((n) => {
        const item = FESTIVALS.erntedank.items.find((i) => i.id === n.item)!;
        const have = stored[n.item as keyof typeof stored] ?? 0;
        return (
          <KnsButton
            key={n.item}
            data-kns-id={`hof-gift:${n.item}`}
            disabled={have < 1}
            onClick={() => {
              if (!takeHofHarvest(n.item as 'weizen' | 'honig' | 'salz' | 'aepfel' | 'kuerbis')) return;
              act((s) => bringHarvestFromHof(s, device, n.item, Date.now()));
            }}
            aria-label={`${item.name} aus dem Hof einbringen, ${have} im Hof-Vorrat`}
          >
            {item.emoji} aus dem Hof ({have})
          </KnsButton>
        );
      })}
    </div>
  );
}
