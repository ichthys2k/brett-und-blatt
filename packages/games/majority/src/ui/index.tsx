import { SharedGoalBar, type BoardProps, type GameUi, LearnPicker, math, optionOfPart, questionSpeechParts, RoundFrame, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { frequencyCsv, frequencyTable, MAJORITY_LEARN_MIN, type MajorityMove, type MajorityQuestion, type MajorityState } from '../rules';
import './styles.css';
import { mathToPlain } from '@brett-und-blatt/engine';

// ---------------------------------------------------------------- Klassendaten (#1133)

const percent = (share: number) => `${(Math.round(share * 1000) / 10).toString().replace('.', ',')} %`;
const fileName = (text: string, ext: string) => `mehrheitsfrage-${text.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'daten'}.${ext}`;

function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Strichliste: je fünf ein Bündel aus vier Strichen mit Querstrich. */
function Tally({ n }: { n: number }) {
  const groups = Array.from({ length: Math.ceil(n / 5) }, (_, g) => Math.min(5, n - g * 5));
  return (
    <span className="maj-tally" aria-label={`${n} Striche`}>
      {groups.map((size, g) => (
        <svg key={g} viewBox="0 0 26 20" width="26" height="20" aria-hidden="true">
          {Array.from({ length: Math.min(size, 4) }, (_, i) => (
            <line key={i} x1={4 + i * 5} y1="2" x2={4 + i * 5} y2="18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ))}
          {size === 5 && <line x1="1" y1="15" x2="22" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        </svg>
      ))}
    </span>
  );
}

/** Säulendiagramm als SVG (auch zum Herunterladen); schwarz-weiß lesbar: Zahl über jeder Säule. */
function columnChartSvg(question: MajorityQuestion, answers: readonly (number | null)[]): string {
  const { rows } = frequencyTable(question, answers);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const colW = 70;
  const w = 40 + rows.length * colW;
  const h = 260;
  const base = 200;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const label = (tex: string) => {
    const t = mathToPlain(tex);
    return t.length > 11 ? `${t.slice(0, 10)}…` : t;
  };
  const ticks = Array.from({ length: Math.min(max, 5) + 1 }, (_, i) => Math.round((i * max) / Math.min(max, 5)));
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif" font-size="12">`,
    `<rect width="${w}" height="${h}" fill="#fff"/>`,
    ...[...new Set(ticks)].map((t) => `<line x1="34" x2="${w - 6}" y1="${base - (t / max) * 170}" y2="${base - (t / max) * 170}" stroke="#ccc"/><text x="28" y="${base - (t / max) * 170 + 4}" text-anchor="end" fill="#333">${t}</text>`),
    ...rows.map((r, i) => {
      const x = 44 + i * colW;
      const bh = (r.count / max) * 170;
      return `<rect x="${x}" y="${base - bh}" width="${colW - 20}" height="${bh}" fill="#3b6fd8" stroke="#1f2328"/><text x="${x + (colW - 20) / 2}" y="${base - bh - 5}" text-anchor="middle" font-weight="bold" fill="#1f2328">${r.count}</text><text x="${x + (colW - 20) / 2}" y="${base + 16}" text-anchor="middle" fill="#1f2328">${esc(label(r.option))}</text>`;
    }),
    `<line x1="34" x2="${w - 6}" y1="${base}" y2="${base}" stroke="#1f2328" stroke-width="1.5"/>`,
    `<text x="${w / 2}" y="${h - 16}" text-anchor="middle" fill="#555">absolute Häufigkeit</text>`,
    '</svg>',
  ];
  return parts.join('');
}

function savePng(name: string, svg: string) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width * 2;
    canvas.height = img.height * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);
    canvas.toBlob((blob) => blob && saveBlob(name, blob), 'image/png');
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Klassendaten einer aufgelösten Frage: Strichliste, Häufigkeitstabelle, Säulendiagramm; nur Anzahlen, keine Namen. */
function ClassData({ question, answers, downloads }: { question: MajorityQuestion; answers: (number | null)[]; downloads: boolean }) {
  const { rows, total } = frequencyTable(question, answers);
  const svg = columnChartSvg(question, answers);
  return (
    <div className="maj-data">
      <table className="maj-table">
        <thead>
          <tr>
            <th scope="col">Antwort</th>
            <th scope="col">Strichliste</th>
            <th scope="col">absolut</th>
            <th scope="col">relativ</th>
            <th scope="col">Prozent</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.option}>
              <th scope="row">{math(r.option)}</th>
              <td>
                <Tally n={r.count} />
              </td>
              <td>{r.count}</td>
              <td>{total ? `${r.count}/${total}` : '–'}</td>
              <td>{total ? percent(r.share) : '–'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Summe</th>
            <td />
            <td>{total}</td>
            <td>{total ? `${total}/${total}` : '–'}</td>
            <td>{total ? '100 %' : '–'}</td>
          </tr>
        </tfoot>
      </table>
      <img className="maj-chart" alt={`Säulendiagramm: ${rows.map((r) => `${mathToPlain(r.option)} ${r.count}`).join(', ')}`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
      {downloads && (
        <div className="maj-downloads">
          <button type="button" className="bub-game-button" onClick={() => saveBlob(fileName(mathToPlain(question.text), 'csv'), new Blob([`\ufeff${frequencyCsv(question, answers)}`], { type: 'text/csv;charset=utf-8' }))}>
            ⬇️ Tabelle (CSV)
          </button>
          <button type="button" className="bub-game-button" onClick={() => savePng(fileName(mathToPlain(question.text), 'png'), svg)}>
            ⬇️ Diagramm (Bild)
          </button>
        </div>
      )}
    </div>
  );
}

function Bars({ question, answers, me }: { question: MajorityQuestion; answers: (number | null)[]; me: number | null }) {
  const given = answers.filter((a) => a !== null).length;
  return (
    <ul className="maj-bars">
      {question.options.map((option, i) => {
        const count = answers.filter((a) => a === i).length;
        return (
          <li key={option} data-mine={(me !== null && answers[me] === i) || undefined}>
            <span className="maj-fill" style={{ width: `${given ? (count / given) * 100 : 0}%` }} />
            <span className="maj-label">{math(option)}</span>
            <strong>{count}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<MajorityState, MajorityMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const question = view.questions[view.round]!;
  const canAnswer = view.phase === 'answer' && me !== null && !view.answered[me] && legalMoves.length > 0;
  const [showData, setShowData] = useState(false);
  useEffect(() => setShowData(false), [view.round]);
  // Vorlesen (#1508): Frage und Antworten als Folge; es gibt keine richtige Antwort, die Auflösung bleibt still.
  const speech = useSpokenParts(questionSpeechParts(question.text, question.options), `q:${view.round}`);
  const speakingOption = optionOfPart(speech.part);
  // Klassenziel (#2346): Anteil der möglichen Punkte in den schon aufgelösten Runden.
  const counted = view.round + (view.phase === 'answer' ? 0 : 1) - (view.skippedRounds ?? 0);
  const goal =
    view.shared === undefined ? null : <SharedGoalBar done={view.scores.reduce((sum, s) => sum + s, 0)} max={view.seats * 10 * counted} target={view.shared} label="Punkte der Klasse" over={view.phase === 'finished'} />;
  return (
    <RoundFrame
      view={view}
      seatNames={seatNames}
      viewer={viewer}
      title="🙋 Mehrheitsfrage"
      invite={invite}
      canNext={view.phase === 'reveal' && legalMoves.some((m) => m.type === 'next')}
      onNext={() => onMove({ type: 'next' })}
      wall={
        <>
          {goal}
          <p className="maj-question">{math(question.text)}</p>
          {view.phase === 'answer' ? (
            <ul className="maj-list">
              {question.options.map((option) => (
                <li key={option}>{math(option)}</li>
              ))}
            </ul>
          ) : (
            <>
              <Bars question={question} answers={view.answers} me={null} />
              <ClassData question={question} answers={view.answers} downloads={false} />
            </>
          )}
        </>
      }
    >
      {goal}
      <p className="maj-question bub-speaking-target" data-speaking={speech.part === 0 || undefined}>
        {math(question.text)}
      </p>
      <SpeakButton speak={speech.speak} label="Frage und Antworten vorlesen" />
      {view.phase === 'answer' && canAnswer && (
        <div className="maj-options" role="group" aria-label="Antworten">
          {question.options.map((option, i) => (
            <button key={option} type="button" className="maj-option bub-speaking-target" data-speaking={speakingOption === i || undefined} onClick={() => onMove({ type: 'answer', answer: i })}>
              {math(option)}
            </button>
          ))}
        </div>
      )}
      {view.phase === 'answer' && !canAnswer && <p className="maj-wait">Warte auf die anderen …</p>}
      {view.phase !== 'answer' && (
        <>
          <Bars question={question} answers={view.answers} me={me} />
          {me !== null && <p className="maj-wait">+{view.gained[me] ?? 0} Punkte</p>}
          <button type="button" className="maj-data-toggle bub-game-button" aria-expanded={showData} onClick={() => setShowData((v) => !v)}>
            📊 Klassendaten {showData ? 'ausblenden' : 'zeigen'}
          </button>
          {showData && <ClassData question={question} answers={view.answers} downloads />}
        </>
      )}
    </RoundFrame>
  );
}

export const gameUi: GameUi<MajorityState, MajorityMove> = {
  Board,
  // Eigene Umfragen (#1138): kein Lernstand, weil es keine richtige Antwort gibt.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="poll" min={MAJORITY_LEARN_MIN} />,
  SeatSymbol: ({ className = '' }) => <span className={className}>🙋</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  seatDetail: (view, seat) => (view.phase === 'answer' && view.answered[seat] ? 'fertig' : null),
  sounds: { answered: 'quiz-seite', revealed: 'quiz-aufloesung' },
};
