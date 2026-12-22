import {
  BUILDINGS,
  LEVEL_MAX,
  LEVEL_PERCENT,
  SOURDOUGH_JAR,
  SOURDOUGH_UNLOCK,
  canLevelUp,
  dayKey,
  everOwned,
  fedOn,
  formatDuration,
  formatPretzels,
  harvestSourdough,
  isBigNext,
  jarCount,
  levelCost,
  levelOf,
  levelUp,
  nextRipeIn,
  ripeShare,
  sourdoughActive,
  sourdoughBalance,
  sourdoughHarvested,
  totalEarned,
  type BrezelbachState,
  type BuildingId,
  activePastry,
  pastryText,
} from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';
import { buildingArt, jarArt, levelBadgeUrl } from './art';

/** Reifezeit grob, ohne Sekunden-Countdown: „etwa 6 Std.“, „unter einer Stunde“. */
export function roughLeft(ms: number): string {
  const hours = Math.round(ms / 3_600_000);
  return hours >= 1 ? `etwa ${formatDuration(hours * 3600)}` : 'unter einer Stunde';
}

/**
 * Sauerteig und Gebäudestufen (#928): Topf mit reifen Ansätzen, Ernten, Stufen je Gebäude. Kein Countdown, keine
 * Mahnung; wer lange nicht kommt, findet einen vollen Topf.
 */
export function SourdoughSection({ state, device, now }: { state: BrezelbachState; device: string; now: number }) {
  if (!sourdoughActive(state)) {
    // Erst kurz vor der Million zeigen, damit Anfänger nicht von Dingen lesen, die noch weit weg sind.
    if (totalEarned(state) < SOURDOUGH_UNLOCK / 10) return null;
    return (
      <KnsSection title="Sauerteig" hint={pastryText(`Ab ${formatPretzels(SOURDOUGH_UNLOCK)} gebackenen Mutscheln stellt die Bäckerin den ersten Sauerteig an.`, activePastry(state))}>
        <p className="bzb-hidden">{pastryText(`Noch ${formatPretzels(Math.max(0, SOURDOUGH_UNLOCK - totalEarned(state)))} Mutscheln bis zum ersten Ansatz.`, activePastry(state))}</p>
      </KnsSection>
    );
  }
  const jar = jarCount(state, now);
  const share = ripeShare(state, now);
  const left = nextRipeIn(state, now);
  const units = sourdoughBalance(state);
  const fedToday = fedOn(state, dayKey(now));
  const big = isBigNext(sourdoughHarvested(state) + Math.max(0, jar - 1));

  const harvest = () => {
    let got = 0;
    updateBrezelbach((s) => {
      const r = harvestSourdough(s, device, Date.now());
      got = r.count;
      return r.state;
    });
    if (got > 0) {
      sound.play('poker-call');
      passSyncSoon(3000);
    }
  };
  const raise = (id: BuildingId) => {
    let changed = false;
    updateBrezelbach((s) => {
      const next = levelUp(s, device, id);
      changed = next !== s;
      return next;
    });
    if (changed) {
      sound.play('poker-call');
      passSyncSoon(3000);
    }
  };

  const known = BUILDINGS.filter((b) => everOwned(state, b.id) > 0 || levelOf(state, b.id) > 0);
  return (
    <KnsSection title="Sauerteig" hint="Ein Ansatz reift etwa 16 Stunden. Im Topf warten bis zu drei, nichts verdirbt. Die erste Partie des Tages füttert den Sauerteig.">
      <div className="bzb-dough">
        <div className="bzb-dough-jar" role="img" aria-label={`Im Topf: ${jar} von ${SOURDOUGH_JAR} reifen Ansätzen`}>
          {Array.from({ length: SOURDOUGH_JAR }, (_, i) => (
            <span key={i} className={`bzb-dough-slot${i < jar ? ' bzb-dough-slot-full' : ''}`} aria-hidden="true">
              {jarArt()}
            </span>
          ))}
        </div>
        <div className="bzb-dough-text">
          <p>
            <strong>
              {jar === 0 ? 'Der Ansatz reift.' : jar === 1 ? 'Ein Ansatz ist reif.' : `${jar} Ansätze sind reif.`}
            </strong>{' '}
            {left === null ? 'Der Topf ist voll – ernte, damit der nächste reifen kann.' : `Der nächste ist in ${roughLeft(left)} reif.`}
          </p>
          <span className="bzb-bonus-track" aria-hidden="true">
            <span className="bzb-bonus-fill" style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
          <p className="bzb-hidden">
            {fedToday ? 'Heute schon gefüttert. ' : 'Spiel eine Partie, um den Sauerteig heute zu füttern (4 Stunden schneller). '}
            {big && jar > 0 ? 'Unter der Ernte ist ein Großvater-Ansatz – er zählt doppelt. ' : 'Jeder siebte Ansatz ist ein Großvater-Ansatz und zählt doppelt. '}
            Bereit für Stufen: {units} {units === 1 ? 'Ansatz' : 'Ansätze'}.
          </p>
        </div>
        <KnsButton variant="primary" data-kns-id="dough-harvest" disabled={jar === 0} onClick={harvest}>
          {jar > 0 ? `${jar === 1 ? 'Ansatz' : `${jar} Ansätze`} ernten` : 'Noch nichts zu ernten'}
        </KnsButton>
      </div>
      {known.length > 0 && (
        <KnsList className="bzb-levels">
          {known.map((b) => {
            const level = levelOf(state, b.id);
            const maxed = level >= LEVEL_MAX;
            const cost = levelCost(level + 1);
            const can = canLevelUp(state, b.id);
            return (
              <KnsListItem
                key={b.id}
                focusId={`level:${b.id}`}
                leading={buildingArt(b)}
                title={`${b.name} · Stufe ${level}`}
                meta={level > 0 ? `backt ${level * LEVEL_PERCENT} % mehr` : `jede Stufe +${LEVEL_PERCENT} %`}
                trailing={
                  <>
                    {levelBadgeUrl(level) && <img className="bzb-level-badge" src={levelBadgeUrl(level)} alt="" decoding="async" draggable={false} />}
                    <span className={can ? 'bzb-price' : 'bzb-price bzb-price-short'}>{maxed ? 'höchste Stufe' : `${cost} 🫙`}</span>
                  </>
                }
                onActivate={() => raise(b.id)}
                disabled={!can}
                label={maxed ? `${b.name} hat die höchste Stufe ${LEVEL_MAX}` : `${b.name} auf Stufe ${level + 1} heben für ${cost} ${cost === 1 ? 'Ansatz' : 'Ansätze'}${can ? '' : ' – noch zu wenige Ansätze'}`}
              />
            );
          })}
        </KnsList>
      )}
    </KnsSection>
  );
}
