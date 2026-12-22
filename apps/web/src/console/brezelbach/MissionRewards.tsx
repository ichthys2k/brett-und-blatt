import { choreFitsToday, formatDuration, formatPretzels, liveStock, liveValue, type BrezelbachState, pastryText } from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsLinkRow, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { seeMissionRewards, unseenSummary, useMissionRewards } from '../../lib/missionRewards';
import { paths } from '../../lib/router';
import { announceReward } from '../../lib/rewardFx';
import { usePastry } from '../../lib/brezelbachStore';
import { pastryUrl } from './art';
import { usePendingVouchers } from '../../lib/vouchers';

/*
 * Belohnungen für Missionen in Brezelbach (Wunsch von Cornelius, 13.12.2026: „deutlich zeigen“, Plan
 * `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9): Backzeit aus dem Briefkasten oder aus aufgehobenen Gutscheinen
 * wird im Hintergrund gebucht. Beim nächsten Öffnen des Dorfs steht oben eine große, leuchtende Karte, bis das Kind auf
 * „Einsammeln“ tippt – dann fliegen die Brezeln mit dem vorhandenen Belohnungs-Effekt (`RewardFx`, mit Klang) in den
 * Vorrat. Darunter: was noch wartet (volle Öfen) und eine kleine Liste der letzten Belohnungen.
 */

/** Wie viele Belohnungen die kleine Liste zeigt. */
const LIST_MAX = 5;

const mins = (minutes: number) => formatDuration(minutes * 60);

/** Große Karte und Wartehinweis oben im Dorf. */
export function MissionRewardBanner({ state, device }: { state: BrezelbachState; device: string }) {
  const rewards = useMissionRewards();
  const pending = usePendingVouchers();
  const pastry = usePastry();
  const unseen = unseenSummary(rewards);
  const now = Date.now();
  const full = pending.filter((entry) => !choreFitsToday(state, entry.minutes, now));
  const onTheWay = pending.length - full.length;

  const collect = () => {
    // Nie mehr Brezeln „zurückhalten“, als gerade im Vorrat liegen (falls schon etwas ausgegeben wurde).
    const stock = Math.max(0, Math.floor(liveValue(liveStock(state, device, Date.now()), Date.now())));
    const pretzels = Math.min(unseen.pretzels, stock);
    seeMissionRewards(unseen.ids);
    try {
      announceReward({ kind: 'bake', icon: 'gold', pretzels, title: unseen.count === 1 ? 'Belohnung für deine Mission!' : `Belohnung für ${unseen.count} Missionen!`, detail: `${mins(unseen.minutes)} Backzeit von zu Hause` });
    } catch {
      // Der Effekt ist Zugabe.
    }
  };

  return (
    <>
      {unseen.count > 0 && (
        <section className="bzb-mission" role="status" aria-live="polite" data-kns-id="mission-reward">
          <img className="bzb-mission-icon" src={pastryUrl(pastry)} alt="" draggable={false} />
          <div className="bzb-mission-text">
            <p className="bzb-mission-kicker">{unseen.count === 1 ? 'Belohnung für deine Mission!' : `Belohnung für ${unseen.count} Missionen!`}</p>
            <p className="bzb-mission-big">✴ +{mins(unseen.minutes)} Backzeit</p>
            <p className="bzb-mission-detail">{pastryText(`${formatPretzels(unseen.pretzels)} Mutscheln sind in deinem Dorf angekommen.`, pastry)}</p>
          </div>
          <KnsButton variant="primary" data-kns-id="mission-collect" onClick={collect}>
            Einsammeln!
          </KnsButton>
        </section>
      )}
      {full.length > 0 && (
        <p className="bzb-mission-waiting" role="status">
          ⏳ {full.length === 1 ? 'Ein Gutschein' : `${full.length} Gutscheine`} über {mins(full.reduce((sum, e) => sum + e.minutes, 0))} Backzeit {full.length === 1 ? 'wartet' : 'warten'} auf dich: Die Öfen
          sind für heute voll. Morgen {full.length === 1 ? 'kommt er' : 'kommen sie'} in dein Dorf – nichts verfällt.
        </p>
      )}
      {onTheWay > 0 && full.length === 0 && (
        <p className="bzb-mission-waiting" role="status">
          📨 {onTheWay === 1 ? 'Ein Gutschein ist' : `${onTheWay} Gutscheine sind`} unterwegs und {onTheWay === 1 ? 'kommt' : 'kommen'}, sobald Internet da ist.
        </p>
      )}
    </>
  );
}

/** Kleine Liste der letzten Belohnungen (nur, wenn es schon welche gibt). */
export function MissionRewardList() {
  const rewards = useMissionRewards();
  const pastry = usePastry();
  if (rewards.length === 0) return null;
  const latest = [...rewards].reverse().slice(0, LIST_MAX);
  return (
    <KnsSection title="Belohnungen für Missionen" hint="Backzeit für erledigte Aufgaben zu Hause.">
      <KnsList>
        {latest.map((entry) => (
          <KnsListItem
            key={entry.id}
            leading="✴"
            title={`+${mins(entry.minutes)} Backzeit`}
            meta={`${new Date(entry.at).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })} · ${pastryText(`${formatPretzels(entry.pretzels)} Mutscheln`, pastry)}${entry.box ? ' · aus dem Briefkasten' : ''}`}
          />
        ))}
      </KnsList>
      <KnsLinkRow label="Gutscheine und Briefkasten" href={paths.redeem()} />
    </KnsSection>
  );
}
