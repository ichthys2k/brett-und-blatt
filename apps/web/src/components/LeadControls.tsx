import { mathToPlain, type GameSession, type ReviewItem } from '@brett-und-blatt/engine';
import { KnsButton, KnsDialog, math, QuestionMedia } from '@brett-und-blatt/ui';
import { t } from '../i18n';

/** Leitung der Partie (#2346): anhalten, mehr Zeit, überspringen, auflösen und getippte Antworten gelten lassen oder streichen. */
export function LeadDialog({ session, seatNames, onClose }: { session: GameSession; seatNames: string[]; onClose(): void }) {
  const lead = session.leadState?.();
  if (!lead) return null;
  const send = (command: Parameters<NonNullable<GameSession['lead']>>[0], close = true) => {
    session.lead?.(command);
    if (close) onClose();
  };
  return (
    <KnsDialog title={t('lead.title')} size="s" onClose={onClose}>
      <div className="bub-lead">
        <div className="bub-lead-actions">
          <KnsButton variant="primary" onClick={() => send({ kind: lead.paused ? 'resume' : 'pause' })}>
            {lead.paused ? `▶ ${t('play.resume')}` : `⏸ ${t('play.pause')}`}
          </KnsButton>
          <KnsButton disabled={!lead.more} onClick={() => send({ kind: 'more' }, false)}>
            ⏱ {t('lead.more')}
          </KnsButton>
          <KnsButton disabled={!lead.reveal} onClick={() => send({ kind: 'reveal' })}>
            💡 {t('lead.reveal')}
          </KnsButton>
          <KnsButton disabled={!lead.skip} onClick={() => send({ kind: 'skip' })}>
            ⏭ {t('lead.skip')}
          </KnsButton>
        </div>
        {lead.answers.length > 0 && (
          <>
            <h3 className="bub-lead-heading">{t('lead.answers')}</h3>
            <ul className="bub-lead-answers">
              {lead.answers.map((answer) => (
                <li key={answer.seat}>
                  <span className="bub-lead-answer">
                    <strong>{seatNames[answer.seat] ?? `Platz ${answer.seat + 1}`}</strong>
                    {answer.question && <span className="bub-lead-question">{math(answer.question)}</span>}
                    <span>
                      {answer.ok ? '✓' : '✗'} „{answer.said}“{answer.solution && <> – {t('lead.solution')} {math(answer.solution)}</>}
                    </span>
                  </span>
                  <KnsButton
                    aria-label={`${answer.ok ? t('lead.strike') : t('lead.accept')}: ${seatNames[answer.seat] ?? ''} „${mathToPlain(answer.said ?? '')}“`}
                    onClick={() => send({ kind: 'judge', seat: answer.seat, ok: !answer.ok }, false)}
                  >
                    {answer.ok ? t('lead.strike') : t('lead.accept')}
                  </KnsButton>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </KnsDialog>
  );
}

/** Nachlese „Das üben wir noch“ (#2346): zusammengefasst, ohne Namen; es wird nichts gespeichert. */
export function ReviewDialog({ items, onClose }: { items: ReviewItem[]; onClose(): void }) {
  return (
    <KnsDialog title={t('review.title')} size="m" onClose={onClose}>
      <ol className="bub-review">
        {items.map((item, i) => (
          <li key={i}>
            <span className="bub-review-question">{math(item.question)}</span>
            <QuestionMedia image={item.image} alt={item.question} compact />
            <span className="bub-review-answer">{math(item.answer)}</span>
            <span className="bub-review-count">
              {[item.wrong > 0 ? t('review.wrong', { n: item.wrong }) : null, item.skipped > 0 ? t('review.skipped', { n: item.skipped }) : null].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ol>
    </KnsDialog>
  );
}
