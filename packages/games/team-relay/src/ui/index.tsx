import { intoViewOnMount, AnswerPad, answerPartKind, answerSpeechParts, type BoardProps, type GameUi, LearnPicker, math, QuestionStem, RoundWall, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { RELAY_LEARN_MIN, relayLearningReport, writerOf, type RelayGroup, type RelayMove, type RelayState } from '../rules';
import './styles.css';

const groupName = (g: number) => `Gruppe ${g + 1}`;
const rankedGroups = (view: RelayState) =>
  view.groups.map((group, index) => ({ group, index })).sort((a, b) => b.group.streak - a.group.streak || b.group.best - a.group.best || b.group.right - a.group.right || a.index - b.index);

/** Fortschritt jeder Gruppe zur Zielserie (nur Zahlen, nie Fragen). */
function Progress({ view, mine, names }: { view: RelayState; mine: number | null; names?: string[] }) {
  return (
    <ol className="trl-progress" aria-label="Fortschritt der Gruppen">
      {rankedGroups(view).map(({ group, index }) => (
        <li key={index} data-mine={index === mine || undefined} data-winner={view.winner === index || undefined}>
          <span className="trl-name">{groupName(index)}</span>
          <span
            className="trl-bar"
            role="progressbar"
            aria-label={`${groupName(index)}: ${group.streak} von ${view.goal} in Folge`}
            aria-valuemin={0}
            aria-valuemax={view.goal}
            aria-valuenow={group.streak}
          >
            <span style={{ width: `${Math.min(100, (group.streak / view.goal) * 100)}%` }} />
          </span>
          <strong>
            {group.streak}/{view.goal}
          </strong>
          {names && <span className="trl-members">{group.members.map((m) => names[m] ?? `Platz ${m + 1}`).join(', ')}</span>}
        </li>
      ))}
    </ol>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<RelayState, RelayMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const index = me === null ? null : (view.groupOf[me] ?? null);
  const group: RelayGroup | null = index === null ? null : (view.groups[index] ?? null);
  const question = view.pool.find((q) => q) ?? null;
  const hand = me === null ? [] : (view.deal[me] ?? []);
  const [chosen, setChosen] = useState<number | null>(null);
  const [showWall, setShowWall] = useState(false);
  const step = group?.step ?? 0;
  useEffect(() => setChosen(null), [step, group?.phase]);
  const canPick = group?.phase === 'ask' && legalMoves.some((m) => m.type === 'pick');
  const writer = view.typed && group ? writerOf(group) : null;
  const writes = writer !== null && writer === me;
  const canType = legalMoves.some((m) => m.type === 'typed');
  const writerName = writer === null ? '' : (seatNames[writer] ?? `Platz ${writer + 1}`);
  const canNext = legalMoves.some((m) => m.type === 'next');
  // Vorlesen (#1508): beim Fragen nur die Frage (die Antworten sind auf die Gruppe verteilt, nichts davon verraten),
  // in der Auflösung Urteil, richtige Antwort und Erklärung.
  const asking = group?.phase === 'ask';
  const showsQuestion = Boolean(question) && !view.over && group?.phase !== 'done';
  const resolvedOk = group?.pick?.ok === true;
  const speechParts = !showsQuestion || !question ? null : asking ? (question.text ? [question.text] : null) : answerSpeechParts(resolvedOk, question.options[question.correct] ?? '', question.info);
  const speech = useSpokenParts(speechParts, `${asking ? 'q' : 'a'}:${index}:${step}`);
  const revealKind = !asking && question ? answerPartKind(speech.part, resolvedOk, Boolean(question.info)) : null;

  return (
    <div className="trl" data-phase={group?.phase ?? 'tafel'}>
      <div className="trl-bar-top">
        <span>
          {index === null ? 'Zuschauer' : groupName(index)}
          {group && ` · Frage ${Math.min(step + 1, group.order.length)} von ${group.order.length}`}
        </span>
        <button type="button" className="bub-game-button" onClick={() => setShowWall(true)}>
          📺 Tafel
        </button>
      </div>

      {group && (
        <p className="trl-mates" aria-label="Deine Gruppe">
          Mit dir in der Gruppe: {group.members.filter((m) => m !== me).map((m) => seatNames[m] ?? `Platz ${m + 1}`).join(', ')}
        </p>
      )}

      {view.over ? (
        <div className="trl-over" role="status">
          <h2>{view.winner !== null ? `${groupName(view.winner)} gewinnt!` : 'Alle Fragen sind durch'}</h2>
          {view.winner === null && <p>Es zählt die beste Serie.</p>}
        </div>
      ) : group?.phase === 'done' ? (
        <p className="trl-wait" role="status">
          Deine Gruppe hat alle Fragen beantwortet. Warte auf die anderen …
        </p>
      ) : question ? (
        <>
          <QuestionStem
            question={question.text}
            image={question.image}
            compact
            textClassName="trl-question"
            speaking={asking && speech.part === 0}
            speakButton={speechParts && <SpeakButton speak={speech.speak} label={asking ? 'Frage vorlesen' : 'Auflösung vorlesen'} />}
          />
          {group?.phase === 'ask' && view.typed ? (
            <>
              <p className="trl-hint">
                {writes
                  ? group.members.length === 1
                    ? 'Tippe deine Antwort.'
                    : 'Du tippst für deine Gruppe. Die anderen sehen die Frage: Lass sie dir vorlesen!'
                  : `${writerName} tippt und sieht die Frage nicht. Lies sie vor und rechnet gemeinsam!`}
              </p>
              {writes && (
                <AnswerPad
                  questionKey={`${question.id}:${step}`}
                  question={question.text}
                  image={question.image}
                  tool={question.tool}
                  form={question.form}
                  hint={question.hint}
                  signs={question.signs}
                  numeric={question.numeric} words={question.words}
                  disabled={!canType}
                  onSubmit={(text) => onMove({ type: 'typed', text })}
                />
              )}
            </>
          ) : group?.phase === 'ask' ? (
            <>
              <p className="trl-hint">
                Du hast {hand.length === 1 ? 'eine Antwort' : `${hand.length} Antworten`}. Die anderen Antworten haben deine Mitspieler: Sprecht darüber!
              </p>
              <div className="trl-hand" role="group" aria-label="Deine Antworten">
                {hand.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className="trl-card"
                    aria-pressed={chosen === option}
                    data-chosen={chosen === option || undefined}
                    disabled={!canPick}
                    onClick={() => setChosen(chosen === option ? null : option)}
                  >
                    {math(question.options[option] ?? '')}
                  </button>
                ))}
              </div>
              <button ref={chosen !== null ? intoViewOnMount : undefined} type="button" className="trl-submit bub-game-button bub-game-primary" disabled={!canPick || chosen === null} onClick={() => chosen !== null && onMove({ type: 'pick', option: chosen })}>
                Das ist unsere Antwort
              </button>
            </>
          ) : (
            <>
              <ul className="trl-answers" aria-label="Auflösung">
                {question.options.map((option, i) => (
                  <li key={i} className="bub-speaking-target" data-speaking={(i === question.correct && revealKind === 'correct') || undefined} data-correct={i === question.correct || undefined} data-picked={group?.pick?.option === i || undefined}>
                    {math(option ?? '')}
                  </li>
                ))}
              </ul>
              <p className="trl-verdict bub-speaking-target" data-speaking={revealKind === 'verdict' || undefined} role="status" data-ok={group?.pick?.ok || undefined}>
                {!group?.pick ? 'Die Leitung hat aufgelöst.' : group.pick.ok ? `Richtig! Die Serie wächst auf ${group.streak}.` : 'Leider falsch: Die Serie ist wieder bei null.'}
              </p>
              {question.info && <p className="trl-info bub-speaking-target" data-speaking={revealKind === 'info' || undefined}>{math(question.info)}</p>}
              {canNext && (
                <button ref={intoViewOnMount} type="button" className="trl-submit bub-game-button bub-game-primary" onClick={() => onMove({ type: 'next' })}>
                  Weiter ▸
                </button>
              )}
            </>
          )}
        </>
      ) : null}

      <Progress view={view} mine={index} />
      {showWall && (
        <RoundWall title="🏃 Teamstaffel" link={invite?.link} onClose={() => setShowWall(false)}>
          <p className="trl-wall-goal">Wer zuerst {view.goal} richtige Antworten in Folge schafft, gewinnt.</p>
          <Progress view={view} mine={null} names={seatNames} />
        </RoundWall>
      )}
    </div>
  );
}

export const gameUi: GameUi<RelayState, RelayMove> = {
  Board,
  SetupExtra: ({ options, setOption }) => <LearnPicker classRiddles="auto" options={options} setOption={setOption} kind="choice" min={RELAY_LEARN_MIN} images="files" />,
  SeatSymbol: ({ className = '' }) => <span className={className}>🏃</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.groups[view.groupOf[seat]!]?.streak ?? 0,
  seatDetail: (view, seat) => `Gruppe ${(view.groupOf[seat] ?? 0) + 1}`,
  learning: { report: relayLearningReport },
  sounds: { picked: (event) => (event.ok ? 'quiz-aufloesung' : 'quiz-seite'), gameOver: 'quiz-aufloesung' },
};
