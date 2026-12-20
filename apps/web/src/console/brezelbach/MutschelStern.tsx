import { EPOCHS, ZACKEN, starOfRank } from '@brett-und-blatt/brezelbach';
import { mutschelUrl } from './art';
import { KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';

/**
 * Der Mutschelstern (#2081): acht Zacken, acht Epochen. Jeder Aufstieg füllt eine Zacke, nach der achten gibt es den
 * Goldenen Stern. Reine Anzeige, die Zahl der Aufstiege kommt von `rankOf`.
 */
export function MutschelStern({ rank }: { rank: number }) {
  const star = starOfRank(rank);
  const hint = star.golden
    ? `Alle ${ZACKEN} Zacken sind gefüllt: der Goldene Stern${star.beyond > 0 ? `, dazu ${star.beyond} Jubiläen` : ''}.`
    : `${star.filled} von ${ZACKEN} Zacken gefüllt. Jeder Aufstieg füllt eine Zacke, wie bei der Mutschel mit ihren acht Zacken.`;
  return (
    <KnsSection data-bzb-anchor="stern" title="Mutschelstern" hint={hint}>
      <KnsList>
        {EPOCHS.map((e, i) => {
          const done = i < star.filled;
          const now = star.current === e;
          return (
            <KnsListItem
              key={e.id}
              title={`${i + 1}. ${e.name}`}
              meta={done || now ? e.text : `${e.years} · noch verborgen`}
              trailing={done ? 'gefüllt' : now ? 'du backst hier' : e.years}
              leading={mutschelUrl(`epoche-${i + 1}`) ? <img className={done || now ? 'bzb-stern-icon' : 'bzb-stern-icon bzb-stern-icon-dim'} src={mutschelUrl(`epoche-${i + 1}`)} alt="" width={40} height={40} decoding="async" draggable={false} /> : undefined}
              label={`Zacke ${i + 1}, ${e.name}, ${e.years}: ${done ? 'gefüllt' : now ? 'hier backst du gerade' : 'noch nicht erreicht'}`}
            />
          );
        })}
      </KnsList>
    </KnsSection>
  );
}
