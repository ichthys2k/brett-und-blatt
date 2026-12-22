/** Oberfläche der Schatzleiter für viele (#1141): Team auf einer Leiter, Team gegen Team und Klassenmodus (Tafel). */
import { AnswerPad, answerPartKind, answerSpeechParts, askConfirm, type BoardProps, math, optionOfPart, QuestionMedia, questionSpeechParts, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { OPTION_LETTERS } from '../describe';
import { groupLifelines, helpOf, isDeciding, laneIndexOf, speakerOf, type Ballot, type LadderGroupView, type LadderLane } from '../group';
import { meta } from '../meta';
import { LIFELINE_NAMES, PRIZES, STAGES, fallbackPrize, formatTaler, prizeBefore, type LadderMove } from '../rules';
import { lifelineImage, paintImage } from './bilder';
import { AudienceBars, LIFELINE_ICONS, Ladder } from './parts';
import { mathToPlain, toolDrawsImage } from '@brett-und-blatt/engine';

const TEAM_NAMES = meta.teams!.names;
const sameMove = (a: LadderMove, b: LadderMove) => JSON.stringify(a) === JSON.stringify(b);

/** Name einer Leiter: das Team, der Platz oder „Dein Team“. */
export function laneName(view: LadderGroupView, lane: LadderLane, seatNames: readonly string[]): string {
  if (view.mode === 'duel') return TEAM_NAMES[lane.team] ?? `Team ${lane.team + 1}`;
  if (view.mode === 'class') return seatNames[lane.seats[0]!] || `Platz ${lane.seats[0]! + 1}`;
  return 'Team';
}

function ballotText(ballot: Ballot | null): string {
  if (!ballot) return 'denkt nach …';
  switch (ballot.type) {
    case 'answer':
      return ballot.said !== undefined ? `„${mathToPlain(ballot.said)}“` : `Antwort ${OPTION_LETTERS[ballot.option]}`;
    case 'lifeline':
      return `Joker ${LIFELINE_NAMES[ballot.lifeline]}`;
    case 'quit':
      return 'Aussteigen';
    case 'pass':
      return 'enthält sich';
  }
}

function laneStatus(lane: LadderLane, stage: number): string {
  if (lane.outcome === 'won') return `ganz oben: ${formatTaler(lane.winnings)} Taler`;
  if (lane.outcome === 'quit') return `ausgestiegen mit ${formatTaler(lane.winnings)} Talern`;
  if (lane.outcome === 'lost') return `gefallen, ${formatTaler(lane.winnings)} Taler gesichert`;
  return `dabei auf Stufe ${stage}`;
}

function TallyBars({ tally, correct }: { tally: number[]; correct: number }) {
  const most = Math.max(1, ...tally);
  return (
    <div className="sl-audience sl-tally bub-game-panel" role="img" aria-label={`Antworten der Klasse: ${tally.map((n, i) => `${OPTION_LETTERS[i]} ${n}`).join(', ')}`}>
      {tally.map((n, index) => (
        <div key={index} className="sl-audience-col" data-right={index === correct || undefined}>
          <span className="sl-audience-pct">{n}</span>
          <span className="sl-audience-bar" style={{ height: `${Math.max(2, Math.round((100 * n) / most))}%` }} />
          <span className="sl-audience-letter">{OPTION_LETTERS[index]}</span>
        </div>
      ))}
    </div>
  );
}

/** Wer führt? Sortiert nach Talern, dann nach Stufe (Gleichstand bleibt in Tischreihenfolge). */
function ranking(view: LadderGroupView): LadderLane[] {
  return [...view.lanes].sort((a, b) => b.winnings - a.winnings || (b.endedAt || view.stage) - (a.endedAt || view.stage));
}

/** Klassenstand für den Tisch-Bildschirm (#1141): Fortschritt der Antworten und Verteilung auf der Leiter, ohne Namen. */
function ClassOverview({ view }: { view: LadderGroupView }) {
  const total = view.lanes.length;
  const active = view.lanes.filter((lane) => lane.outcome === null);
  const answered = active.filter((lane) => lane.locked).length;
  const out = view.lanes.filter((lane) => lane.outcome === 'lost' || lane.outcome === 'quit');
  const won = view.lanes.filter((lane) => lane.outcome === 'won').length;
  const open = view.phase === 'question';
  const best = Math.max(0, ...view.lanes.map((lane) => lane.winnings));
  const cells = [
    { label: 'noch auf der Leiter', value: active.length },
    { label: 'ausgestiegen oder gefallen', value: out.length },
    { label: 'ganz oben', value: won },
    { label: 'höchster Gewinn', value: `${formatTaler(best)} Taler` },
  ];
  return (
    <section className="sl-overview bub-game-panel" aria-label="Klassenstand">
      <h3 className="sl-overview-title">Klassenstand</h3>
      {open && (
        <div className="sl-progress" role="progressbar" aria-valuemin={0} aria-valuemax={active.length} aria-valuenow={answered} aria-label="Eingeloggte Antworten">
          <span className="sl-progress-fill" style={{ width: `${active.length ? Math.round((100 * answered) / active.length) : 100}%` }} />
          <span className="sl-progress-text">{answered} von {active.length} eingeloggt</span>
        </div>
      )}
      <dl className="sl-overview-cells">
        {cells.map((cell) => (
          <div key={cell.label} className="sl-overview-cell">
            <dt>{cell.label}</dt>
            <dd>{cell.value}</dd>
          </div>
        ))}
      </dl>
      <p className="sl-overview-note">{total} Plätze</p>
    </section>
  );
}

function Standings({ view, seatNames, me }: { view: LadderGroupView; seatNames: readonly string[]; me: number | null }) {
  const open = view.phase === 'question';
  const rows = view.mode === 'class' && view.phase !== 'over' ? view.lanes : ranking(view);
  return (
    <ol className="sl-standings bub-game-panel" aria-label={view.mode === 'class' ? 'Stand der Klasse' : 'Stand der Teams'} data-many={rows.length > 8 || undefined}>
      {rows.map((lane) => (
        <li key={lane.seats[0]} className="sl-standing" data-own={(me !== null && lane.seats.includes(me)) || undefined} data-out={lane.outcome !== null || undefined}>
          <span className="sl-standing-name">{laneName(view, lane, seatNames)}</span>
          <span className="sl-standing-detail">
            {laneStatus(lane, view.stage)}
            {open && lane.outcome === null && lane.locked ? ' ✓' : ''}
            {view.mode === 'duel' && lane.outcome === null ? ` · Joker ${lane.help.lifelines.length}` : ''}
            {view.phase !== 'question' && view.mode === 'duel' && lane.chosen !== null && lane.chosen >= 0 ? ` · ${OPTION_LETTERS[lane.chosen]}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function GroupBoard({ view, legalMoves, onMove, seatNames, display }: BoardProps<LadderGroupView, LadderMove>) {
  const me = display ? null : view.viewer;
  const mine = view.lanes[laneIndexOf(view, me)] ?? null;
  const q = view.question;
  const open = view.phase === 'question';
  const revealed = !open;
  const typing = view.typed === true && open;
  const canType = legalMoves.some((m) => m.type === 'typed');
  const proposals = legalMoves.filter((m): m is Extract<LadderMove, { type: 'answer' }> => m.type === 'answer' && m.said !== undefined);
  const canMove = (move: LadderMove) => legalMoves.some((legal) => sameMove(legal, move));
  const canNext = legalMoves.some((m) => m.type === 'next');
  const canQuit = canMove({ type: 'quit' });
  const deciding = me !== null && isDeciding(view, me);
  const help = mine ? helpOf(view, mine) : view.shared;
  const prizeNow = PRIZES[view.stage - 1]!;
  const secured = prizeBefore(view.stage);
  const active = view.lanes.filter((lane) => lane.outcome === null);
  const answered = active.filter((lane) => lane.locked).length;
  const team = mine !== null && mine.seats.length > 1;
  const coin = paintImage('taler');
  const hostess = paintImage('wirtin');

  // Vorlesen (#1508): Frage mit Antworten (entfernte Antworten stumm), nach der Auflösung Urteil (nur mit eigener Leiter), Lösung, Erklärung.
  const right = mine ? mine.chosen === q.correct : true;
  const correctText = q.options[q.correct] ?? '';
  const speechParts = !revealed
    ? questionSpeechParts(q.prompt, typing ? [] : q.options.map((text, i) => (help?.removed.includes(i) ? '' : text)))
    : mine
      ? answerSpeechParts(right, correctText, q.info || undefined)
      : ['Richtig war:', correctText, ...(q.info ? [q.info] : [])];
  const speech = useSpokenParts(speechParts, `${revealed ? 'a' : 'q'}:${q.id}:${view.stage}`);
  const speakingOption = revealed ? null : optionOfPart(speech.part);
  // Ohne eigene Leiter fehlt das Urteil: Teil 0 ist dann „Richtig war:“, Teil 1 die Lösung.
  const revealKind = !revealed ? null : mine ? answerPartKind(speech.part, right, Boolean(q.info)) : speech.part === null ? null : speech.part === 0 ? 'verdict' : speech.part === 1 ? 'correct' : q.info ? 'info' : null;

  const quit = async () => {
    if (!canQuit) return;
    if (deciding || !team) {
      const ok = await askConfirm({
        title: `${team ? 'Mit dem Team aussteigen' : 'Aussteigen'} und ${formatTaler(secured)} Taler mitnehmen?`,
        text: `Bei einer falschen Antwort blieben ${formatTaler(fallbackPrize(view.variant, view.stage))} Taler.`,
        action: 'Aussteigen',
      });
      if (!ok) return;
    }
    onMove({ type: 'quit' });
  };

  const votes = (option: number) => (mine ? mine.ballots.filter((b) => b?.type === 'answer' && b.option === option).length : 0);

  let hint: string | null = null;
  if (me !== null && mine && open && mine.outcome === null) {
    const speaker = speakerOf(mine, view.stage);
    const name = seatNames[speaker] || `Platz ${speaker + 1}`;
    if (mine.locked) hint = view.mode === 'duel' ? 'Eingeloggt – die anderen Teams antworten noch.' : 'Eingeloggt – die anderen antworten noch.';
    else if (mine.tie) hint = me === speaker ? 'Gleichstand! Du entscheidest für das Team.' : `Gleichstand – ${name} entscheidet.`;
    else if (legalMoves.length > 0) hint = !team ? null : deciding ? 'Du bist Sprecher und loggst für das Team ein.' : view.decide === 'speaker' ? `Schlag etwas vor – ${name} loggt ein.` : 'Schlag etwas vor – die Mehrheit entscheidet, bei Gleichstand der Sprecher.';
    else if (team) hint = mine.ballots[mine.seats.indexOf(me)] ? 'Vorschlag abgegeben – das Team berät noch.' : view.decide === 'speaker' ? `${name} wartet auf die Vorschläge.` : null;
  } else if (mine && mine.outcome !== null && open) {
    hint = `Du schaust zu: ${laneStatus(mine, mine.endedAt)}.`;
  }

  const over = view.phase === 'over';
  const top = ranking(view);
  const best = top[0]?.winnings ?? 0;
  const winnersText = view.mode === 'team' ? null : best > 0 ? top.filter((lane) => lane.winnings === best).map((lane) => laneName(view, lane, seatNames)).join(', ') : null;

  const resultTitle = (): string => {
    if (view.mode === 'team' && mine) {
      return mine.outcome === 'won'
        ? 'Ganz oben! Eine Million Goldtaler!'
        : mine.outcome === 'quit'
          ? `Ausgestiegen mit ${formatTaler(mine.winnings)} Talern`
          : mine.winnings > 0
            ? `Gefallen – ${formatTaler(mine.winnings)} Taler gesichert`
            : 'Leider falsch – diesmal ohne Taler';
    }
    if (winnersText) return `${view.mode === 'class' ? 'Spitze' : 'Sieger'}: ${winnersText} mit ${formatTaler(best)} Talern`;
    return 'Niemand hat Goldtaler gesichert';
  };

  return (
    <div className="sl-root" data-display={display || undefined}>
      <div className="sl-layout">
        <div className="sl-main">
          <div className="sl-header">
            <span className="sl-pill">Stufe {view.stage} von {STAGES}</span>
            <span className="sl-pill sl-pill-gold">
              {coin && <img className="sl-art sl-coin" src={coin} alt="" draggable={false} />}
              Frage um {formatTaler(prizeNow)} Taler
            </span>
            {mine && mine.outcome === null && <span className="sl-pill" title="So viel nimmt dein Team mit, wenn es jetzt aussteigt">Sicher: {formatTaler(secured)}</span>}
            {view.mode !== 'team' && (
              <span className="sl-pill" aria-live="polite">
                {open ? `${answered} von ${active.length} eingeloggt` : `${active.length} noch auf der Leiter`}
              </span>
            )}
          </div>

          {over && (
            <div className="sl-result bub-game-panel" role="status" data-outcome={mine?.outcome ?? undefined}>
              <div className="sl-result-icon" aria-hidden="true">
                <span className="sl-glyph">{view.lanes.some((lane) => lane.outcome === 'won') ? '👑' : best > 0 ? '💰' : '🕳️'}</span>
              </div>
              <div>
                <h2 className="sl-result-title">{resultTitle()}</h2>
                {mine && view.mode !== 'team' && <p className="sl-result-sub">{laneName(view, mine, seatNames)}: {formatTaler(mine.winnings)} Taler gesichert.</p>}
              </div>
            </div>
          )}

          <div className="sl-question bub-game-panel" aria-live="polite">
            {hostess && <img className="sl-art sl-hostess" src={hostess} alt="" draggable={false} />}
            <span className="sl-category">{q.category}</span>
            <p className="sl-prompt bub-speaking-target" data-speaking={(!revealed && speech.part === 0) || undefined}>{math(q.prompt)}</p>
            <SpeakButton speak={speech.speak} label={revealed ? 'Auflösung vorlesen' : 'Frage vorlesen'} />
            {!(typing && toolDrawsImage(q.tool)) && <QuestionMedia image={q.image} alt={q.prompt} title={q.category} wrapClassName="sl-q-image-wrap" imgClassName="sl-q-image" />}
            <QuestionMedia image={q.emojis} alt={q.prompt} title={q.category} figureClassName="sl-figure" emojiClassName="sl-emojis" />
          </div>

          {hint && <p className="sl-hint" role="status">{hint}</p>}

          {team && open && mine!.outcome === null && (
            <ul className="sl-members bub-game-panel" aria-label="Das Team">
              {mine!.seats.map((seat, i) => (
                <li key={seat} className="sl-member" data-you={seat === me || undefined}>
                  <span className="sl-member-name">
                    {seatNames[seat] || `Platz ${seat + 1}`}
                    {seat === speakerOf(mine!, view.stage) && <span title="Sprecher" aria-label="Sprecher"> 🎤</span>}
                  </span>
                  <span className="sl-member-ballot">{ballotText(mine!.ballots[i] ?? null)}</span>
                </li>
              ))}
            </ul>
          )}

          {open && (mine ? mine.outcome === null : view.mode === 'class') && (
            <div className="sl-actions">
              <div className="sl-lifelines" role="group" aria-label={view.mode === 'class' ? 'Gemeinsame Joker' : 'Joker'}>
                {groupLifelines(view.mode, view.variant).map((lifeline) => {
                  const move: LadderMove = { type: 'lifeline', lifeline };
                  const used = !help?.lifelines.includes(lifeline);
                  return (
                    <button
                      key={lifeline}
                      type="button"
                      className="sl-lifeline bub-game-button"
                      data-used={used || undefined}
                      disabled={!canMove(move)}
                      aria-label={`Joker ${LIFELINE_NAMES[lifeline]}${used ? ' (verbraucht)' : ''}`}
                      title={LIFELINE_NAMES[lifeline]}
                      onClick={() => onMove(move)}
                    >
                      <span className="sl-lifeline-icon" aria-hidden="true">
                        {lifelineImage(lifeline) && <img className="sl-art sl-lifeline-art" src={lifelineImage(lifeline)} alt="" draggable={false} />}
                        <span className="sl-glyph">{LIFELINE_ICONS[lifeline]}</span>
                      </span>
                      <span className="sl-lifeline-name">{LIFELINE_NAMES[lifeline]}</span>
                    </button>
                  );
                })}
              </div>
              {mine && (
                <div className="sl-lifelines">
                  {canMove({ type: 'pass' }) && (
                    <button type="button" className="sl-pass bub-game-button" onClick={() => onMove({ type: 'pass' })}>
                      Enthalten
                    </button>
                  )}
                  <button type="button" className="sl-quit bub-game-button bub-game-danger" disabled={!canQuit} onClick={() => void quit()}>
                    {team && !deciding ? 'Vorschlag: Aussteigen' : 'Aussteigen'} ({formatTaler(secured)})
                  </button>
                </div>
              )}
            </div>
          )}

          {typing && mine && mine.outcome === null && (
            <>
              {proposals.length > 0 && (
                <div className="sl-lifelines" role="group" aria-label="Vorschläge des Teams">
                  {proposals.map((move) => (
                    <button key={`${move.option}:${move.key ?? ''}`} type="button" className="bub-game-button" onClick={() => onMove(move)}>
                      {math(move.said!)}
                    </button>
                  ))}
                </div>
              )}
              {canType && (
                <AnswerPad
                  questionKey={`${q.id}:${view.stage}`}
                  question={q.prompt}
                  image={q.image}
                  tool={q.tool}
                  form={q.form}
                  hint={q.hint}
                  signs={q.signs}
                  numeric={q.numeric} words={q.words}
                  onSubmit={(text) => onMove({ type: 'typed', text })}
                />
              )}
            </>
          )}

          <div className="sl-options" role="group" aria-label="Antworten" style={typing ? { display: 'none' } : undefined}>
            {q.options.map((text, index) => {
              const removed = help?.removed.includes(index) ?? false;
              const move: LadderMove = { type: 'answer', option: index };
              let state: string | undefined;
              if (revealed && index === q.correct) state = 'correct';
              else if (revealed && mine?.chosen === index) state = 'wrong';
              else if (mine?.chosen === index) state = 'chosen';
              const count = votes(index);
              return (
                <button
                  key={`${q.id}-${index}`}
                  type="button"
                  className="sl-option bub-speaking-target"
                  data-speaking={speakingOption === index || (revealKind === 'correct' && index === q.correct) || undefined}
                  data-state={state}
                  data-removed={removed || undefined}
                  disabled={removed || !canMove(move)}
                  aria-label={`${OPTION_LETTERS[index]}: ${removed ? 'entfernt' : mathToPlain(text)}${count > 0 ? `, ${count} Vorschläge im Team` : ''}`}
                  onClick={() => onMove(move)}
                >
                  <span className="sl-option-letter">{OPTION_LETTERS[index]}</span>
                  <span className="sl-option-text">{removed ? '' : math(text)}</span>
                  {count > 0 && open && <span className="sl-option-votes" aria-hidden="true">{count}×</span>}
                  {revealed && view.mode === 'duel' && (
                    <span className="sl-option-picks" aria-hidden="true">
                      {view.lanes.filter((lane) => lane.chosen === index).map((lane) => TEAM_NAMES[lane.team]?.[0] ?? '·').join(' ')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {help && (help.audience || help.advice) && (
            <div className="sl-help">
              {help.audience && <AudienceBars votes={help.audience} removed={help.removed} />}
              {help.advice && (
                <p className="sl-advice bub-game-panel">
                  <span aria-hidden="true">🦉 </span>
                  {help.advice.confidence >= 60 ? 'Ich bin mir ziemlich sicher' : 'Ich weiß es nicht genau'} ({help.advice.confidence} %):{' '}
                  <strong>
                    {OPTION_LETTERS[help.advice.option]}: {math(q.options[help.advice.option])}
                  </strong>
                </p>
              )}
            </div>
          )}

          {revealed && view.tally && <TallyBars tally={view.tally} correct={q.correct} />}

          {revealed && (
            <div className="sl-reveal bub-game-panel" data-correct={(mine ? mine.chosen === q.correct : true) || undefined}>
              <h3 className="sl-reveal-title bub-speaking-target" data-speaking={revealKind === 'verdict' || undefined}>
                {!mine || mine.chosen === null
                  ? `Richtig ${over ? 'war' : 'ist'} ${OPTION_LETTERS[q.correct]}.`
                  : mine.chosen === q.correct
                    ? 'Richtig! ✅'
                    : `Leider falsch ❌ – richtig ist ${OPTION_LETTERS[q.correct]}.`}
              </h3>
              {q.info && <p className="sl-info bub-speaking-target" data-speaking={revealKind === 'info' || undefined}>{math(q.info)}</p>}
              <div className="sl-reveal-actions">
                {q.link ? (
                  <a className="sl-link" href={q.link} target="_blank" rel="noopener noreferrer">
                    Nachlesen ↗
                  </a>
                ) : (
                  <span />
                )}
                {canNext && (
                  <button type="button" className="sl-next bub-game-button bub-game-primary" onClick={() => onMove({ type: 'next' })}>
                    {active.length === 0 ? 'Zur Auswertung' : `Nächste Frage um ${formatTaler(PRIZES[view.stage]!)} Taler`}
                  </button>
                )}
              </div>
            </div>
          )}

          {display && view.mode === 'class' && <ClassOverview view={view} />}
          {(view.mode !== 'team' || display) && <Standings view={view} seatNames={seatNames} me={me} />}
        </div>
        <Ladder
          variant={view.variant}
          stage={mine && mine.outcome !== null ? mine.endedAt : view.stage}
          phase={mine && mine.outcome !== null ? 'reveal' : view.phase}
          outcome={mine?.outcome ?? null}
        />
      </div>
    </div>
  );
}
