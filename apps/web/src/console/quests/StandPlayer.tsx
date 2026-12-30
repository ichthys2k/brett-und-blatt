import { answerToolResult, cashierWrongHint, checkTypedAnswer, formatCents, formatEuro, parseAnswerTool, readEuroCents, standCustomer } from '@brett-und-blatt/engine';
import { CashierLazy, KnsBanner, KnsButton, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { t } from '../../i18n';
import { CUSTOMERS_PER_DAY, loadStand, newStandDay, serveCustomer, type StandState } from '../../lib/brezelstand';
import { richtigTon } from '../../lib/questSound';

/*
 * Der Brezelstand (#1769): Eine Kundin oder ein Kunde nach dem anderen kauft ein, das Kind rechnet die Summe der Waren und gibt das
 * Wechselgeld mit Münzen und Scheinen heraus (Werkzeug `kasse`). Falsche Antworten bekommen einen freundlichen Hinweis; es gibt keine Uhr, keine
 * Fehlversuche-Zähler und keine Strafe. Nach fünf richtig Bedienten ist Feierabend; einen neuen Tag beginnt das Kind freiwillig.
 */

type Step = 'sum' | 'change' | 'thanks';

export function StandPlayer({ onClose }: { onClose?: () => void }) {
  const [state, setState] = useState<StandState>(() => loadStand());
  const day = state.served >= CUSTOMERS_PER_DAY;
  return (
    <div className="kns-stand">
      {day ? (
        <KnsBanner tone="success" title={t('stand.dayDone')}>
          <p className="kns-stand-note">{t('stand.dayDoneText')}</p>
          <div className="kns-stand-bar">
            <KnsButton variant="primary" onClick={() => setState(newStandDay(state))}>
              ✴ {t('stand.newDay')}
            </KnsButton>
            <a className="kns-button" href="#/questbuch?seite=done">
              {t('stand.toDone')}
            </a>
            {onClose && <KnsButton onClick={onClose}>{t('stand.close')}</KnsButton>}
          </div>
        </KnsBanner>
      ) : (
        <Customer key={`${state.round}:${state.served}`} state={state} onServed={() => setState((s) => serveCustomer(s))} onClose={onClose} />
      )}
    </div>
  );
}

function Customer({ state, onServed, onClose }: { state: StandState; onServed: () => void; onClose?: (() => void) | undefined }) {
  const customer = useMemo(() => standCustomer(state.served + 1, state.round), [state.served, state.round]);
  const tool = useMemo(() => parseAnswerTool(customer.tool), [customer.tool]);
  const [step, setStep] = useState<Step>('sum');
  const [sum, setSum] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const change = customer.paid - customer.total;

  const checkSum = () => {
    const cents = readEuroCents(sum);
    if (cents === customer.total) {
      setNote(null);
      richtigTon();
      setStep('change');
    } else setNote(cents === null ? t('stand.sumNaN') : t('stand.sumWrong'));
  };
  const handIn = (answer: string) => {
    if (checkTypedAnswer(answer, tool ? answerToolResult(tool) : formatCents(change), false)) {
      setNote(null);
      richtigTon();
      setStep('thanks');
    } else {
      const cents = readEuroCents(answer) ?? 0;
      setNote(tool?.kind === 'kasse' ? cashierWrongHint(tool.task, cents) : t('stand.changeWrong'));
      setAttempt((a) => a + 1);
    }
  };

  return (
    <>
      <KnsSection className="kns-stand-card" title={`✴ ${t('stand.customer', { n: state.served + 1, total: CUSTOMERS_PER_DAY })}`} hint={t('stand.buys', { name: customer.name })}>
        <ul className="kns-stand-wares" aria-label={t('stand.waresLabel')}>
          {customer.wares.map((w) => (
            <li key={w.id}>
              {w.name} <strong>{formatEuro(w.cents)}</strong>
            </li>
          ))}
        </ul>
        {step !== 'sum' && (
          <p className="kns-stand-total">
            {t('stand.total')}: <strong>{formatEuro(customer.total)}</strong> · {t('stand.pays', { name: customer.name })} <strong>{formatEuro(customer.paid)}</strong>
          </p>
        )}
      </KnsSection>
      {note && <KnsBanner tone="info" title={note} onClose={() => setNote(null)} />}
      {step === 'sum' && (
        <KnsSection className="kns-stand-card" title={`🧮 ${t('stand.sumTitle')}`} hint={t('stand.sumHint')}>
          <form
            className="kns-stand-form"
            onSubmit={(e) => {
              e.preventDefault();
              checkSum();
            }}
          >
            <KnsTextRow label={t('stand.sumLabel')} value={sum} onChange={(v) => { setSum(v); setNote(null); }} autoComplete="off" />
            <KnsButton type="submit" variant="primary" disabled={!sum.trim()}>
              {t('stand.check')}
            </KnsButton>
          </form>
        </KnsSection>
      )}
      {step === 'change' && tool && (
        <KnsSection className="kns-stand-card" title={`🪙 ${t('stand.changeTitle')}`} hint={t('stand.changeHint', { name: customer.name })}>
          <div className="kns-stand-till">
            <CashierLazy key={attempt} spec={customer.tool} tool={tool} autoFocus={false} onSubmit={handIn} />
          </div>
        </KnsSection>
      )}
      {step === 'thanks' && (
        <KnsBanner tone="success" title={t('stand.thanks', { name: customer.name })}>
          <p className="kns-stand-note">{t('stand.changeWas', { amount: formatEuro(change) })}</p>
          <div className="kns-stand-bar">
            <KnsButton variant="primary" onClick={onServed}>
              {state.served + 1 >= CUSTOMERS_PER_DAY ? t('stand.closeDay') : t('stand.next')} ›
            </KnsButton>
          </div>
        </KnsBanner>
      )}
      {onClose && step !== 'thanks' && (
        <div className="kns-stand-bar">
          <KnsButton variant="quiet" onClick={onClose}>
            {t('stand.close')}
          </KnsButton>
        </div>
      )}
    </>
  );
}
