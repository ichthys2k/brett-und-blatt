import { FESTIVALS, FEST_PERCENT, HARVEST_FACTS, HARVEST_NEEDS, harvestRoom, harvestStock, adventStart, bornOf, bringHarvest, canBringHarvest, eventFor, festBits, festCount, festTotal, hasFestItem, yearOverview, type BrezelbachState, type FestStatus } from '@brett-und-blatt/brezelbach';
import { FestExtras } from './FestExtras';
import { festItemArt } from './art';
import { applyFestSettings } from '../../lib/festSettings';
import { KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';

const dateText = (date: Date): string => date.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

function whenText(status: FestStatus): string {
  if (status.state === 'running') return `läuft noch bis ${dateText(status.end)}`;
  if (status.daysUntil === 1) return `beginnt morgen (${dateText(status.start)})`;
  return `${dateText(status.start)} bis ${dateText(status.end)}${status.daysUntil <= 60 ? `, in ${status.daysUntil} Tagen` : ''}`;
}

/**
 * Das Jahr in Brezelbach (#929): die Feste nach dem Kalender mit ihren Fundstücken. Eine Sammlung bleibt für immer, jedes
 * Stück lässt alle Gebäude dauerhaft ein wenig mehr backen. Läuft Erntedank, lassen sich die Gaben hier einbringen.
 */
export function FestSection({ state, device, now }: { state: BrezelbachState; device: string; now: number }) {
  const date = new Date(now);
  const off = applyFestSettings();
  const overview = yearOverview(date, bornOf(state)).filter((s) => !off.includes(s.id));
  const total = festTotal(state);
  const christmas = eventFor(date) !== null;
  // Der 1. Advent dieses Jahres, oder – ist er schon vorbei und die Saison zu – der des nächsten.
  const thisAdvent = adventStart(date.getFullYear());
  const nextAdvent = date > new Date(date.getFullYear(), 11, 24) ? adventStart(date.getFullYear() + 1) : thisAdvent;
  const bring = (item: string) => {
    let changed = false;
    updateBrezelbach((s) => {
      const next = bringHarvest(s, device, item, Date.now());
      changed = next !== s;
      return next;
    });
    if (changed) {
      sound.play('poker-call');
      passSyncSoon(3000);
    }
  };
  return (
    <KnsSection
      title="Das Jahr in Brezelbach"
      hint={`Feste nach dem Kalender. Was du findest, bleibt für immer: Jedes Stück lässt alle Gebäude ${String(FEST_PERCENT).replace('.', ',')} % mehr backen (bisher ${total}).`}
    >
      <p className="bzb-hidden">
        Weihnachtsbäckerei: {christmas ? 'läuft gerade' : `ab dem 1. Advent (${dateText(nextAdvent)})`}, bis Dreikönig.
      </p>
      <div className="bzb-fests">
        {overview.map((status) => {
          const fest = FESTIVALS[status.id];
          const count = festCount(state, status.id);
          const bits = festBits(state, status.id);
          return (
            <section key={status.id} className={`bzb-fest${status.state === 'running' ? ' bzb-fest-on' : ''}`} aria-label={fest.name}>
              <h3 className="bzb-fest-title">
                <span aria-hidden="true">{fest.emoji}</span> {fest.name}
              </h3>
              <p className="bzb-hidden">
                {status.state === 'running' ? <strong>Läuft: </strong> : null}
                {whenText(status)} · {count} von {fest.items.length} {fest.noun}
              </p>
              <p className="bzb-hidden">{fest.text}</p>
              <FestExtras id={status.id} state={state} device={device} now={now} />
              <KnsList>
                {fest.items.map((item, i) => {
                  const got = (bits & (1 << i)) !== 0;
                  const harvest = status.id === 'erntedank' ? HARVEST_NEEDS.find((n) => n.item === item.id) : undefined;
                  const can = harvest ? canBringHarvest(state, item.id, now) : false;
                  return (
                    <KnsListItem
                      key={item.id}
                      focusId={`fest:${status.id}:${item.id}`}
                      leading={got ? '✅' : <span className="bzb-fest-item-art">{festItemArt(status.id, item.id, item.emoji)}</span>}
                      title={got || status.state === 'running' || fest.items.length <= 6 ? item.name : 'Noch nicht gefunden'}
                      meta={got ? HARVEST_FACTS[item.id] ?? `${item.name} gehört dir.` : item.hint}
                      trailing={
                        harvest ? (
                          can ? <span className="bzb-price">einbringen ({harvestRoom(state, item.id, now)})</span> : <span className={got ? 'bzb-price' : 'bzb-price bzb-price-short'}>{got ? `✅ ${harvestStock(state, item.id, now)}` : 'offen'}</span>
                        ) : got ? (
                          '✅'
                        ) : (
                          <span className="bzb-price bzb-price-short">offen</span>
                        )
                      }
                      disabled={!can && (got || !harvest)}
                      onActivate={harvest ? () => bring(item.id) : undefined}
                      label={got ? `${item.name}: gefunden` : `${item.name}: ${item.hint}${can ? ' Jetzt einbringen.' : ''}`}
                    />
                  );
                })}
              </KnsList>
            </section>
          );
        })}
      </div>
      {overview.every((s) => !hasFestItem(state, s.id, 0)) && total === 0 && <p className="bzb-hidden">Noch nichts gefunden – die Sammlungen füllen sich in der jeweiligen Zeit.</p>}
    </KnsSection>
  );
}
