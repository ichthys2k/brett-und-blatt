import { matchLetter, type RenderedExercise, type RenderedQuestion, type RenderedVersion, type SpaceStyle, type Worksheet } from '@brett-und-blatt/engine';
import { LearnFigure, math } from '@brett-und-blatt/ui';

/*
 * Das Arbeitsblatt auf Papier (#2247): dieselben Seiten für die Vorschau im Editor und für den Druck. Linien und Karo sind SVG-Striche,
 * weil Browser Hintergründe beim Drucken weglassen. Nur schwarz auf weiß, unabhängig vom Aussehen der App.
 */

export function WorksheetPage({ sheet, version, multi, solutions }: { sheet: Worksheet; version: RenderedVersion; multi: boolean; solutions: boolean }) {
  const about = [sheet.subject, sheet.grade ? `Klasse ${sheet.grade}` : ''].filter(Boolean).join(' · ');
  return (
    <section className="bub-druck-seite bub-ws">
      <style>{CSS}</style>
      <header className="bub-ws-head">
        {about && <p className="bub-ws-about">{about}</p>}
        <h2 className="bub-ws-title">
          {solutions ? 'Lösungsblatt: ' : ''}
          {sheet.title || 'Arbeitsblatt'}
          {multi && <span> – Fassung {version.label}</span>}
        </h2>
        {!solutions && (sheet.nameLine || sheet.dateLine || version.total > 0) && (
          <p className="bub-ws-name">
            {sheet.nameLine && <span>Name: ______________________</span>}
            {sheet.dateLine && <span>Datum: ____________</span>}
            {version.total > 0 && <span>Punkte: ______ / {version.total}</span>}
          </p>
        )}
        {solutions && version.total > 0 && <p className="bub-ws-name">{version.total} Punkte</p>}
        {!solutions && sheet.intro && <p className="bub-ws-text">{math(sheet.intro)}</p>}
      </header>
      {version.blocks.map((block) => {
        switch (block.type) {
          case 'heading':
            return (
              <h3 key={block.id} className="bub-ws-heading">
                {math(block.text)}
              </h3>
            );
          case 'text':
            return (
              <p key={block.id} className="bub-ws-text">
                {math(block.text)}
              </p>
            );
          case 'note':
            return (
              <div key={block.id} className="bub-ws-note">
                {block.title && <strong>{math(block.title)}</strong>}
                <p className="bub-ws-text">{math(block.text)}</p>
              </div>
            );
          case 'space':
            return <Ruled key={block.id} style={block.style} height={block.height} />;
          case 'break':
            return <div key={block.id} className="bub-ws-break" />;
          case 'exercise':
            return <Exercise key={block.id} exercise={block} solutions={solutions} />;
        }
      })}
    </section>
  );
}

const Figure = ({ code }: { code: string }) => (code.startsWith('figur:') ? <LearnFigure code={code} sound={false} /> : <span className="bub-ws-emoji">{code}</span>);
const part = (no: number) => `${no <= 26 ? String.fromCharCode(96 + no) : no})`;

function Exercise({ exercise, solutions }: { exercise: RenderedExercise; solutions: boolean }) {
  const { match } = exercise;
  return (
    <div className="bub-ws-exercise">
      <div className="bub-ws-exercise-head">
        <strong>Aufgabe {exercise.no}</strong>
        <span className="bub-ws-prompt">{math(exercise.prompt)}</span>
        {exercise.points > 0 && <span className="bub-ws-points">{solutions ? `${exercise.points} P` : `___ / ${exercise.points} P`}</span>}
      </div>
      {exercise.questions.length > 0 && (
        <ol className={`bub-ws-questions${exercise.columns === 2 ? ' bub-ws-two' : ''}`}>
          {exercise.questions.map((q) => (
            <Question key={q.no} question={q} form={exercise.form} space={exercise.space} solutions={solutions} />
          ))}
        </ol>
      )}
      {match && (
        <div className="bub-ws-match">
          <ol>
            {match.left.map((left, i) => (
              <li key={i}>
                <span>{i + 1}.</span>
                <span className="bub-ws-cell">
                  {math(left.text)}
                  {left.figure && <Figure code={left.figure} />}
                </span>
                <span className="bub-ws-box">{solutions ? matchLetter(match.solution[i]!) : ''}</span>
              </li>
            ))}
          </ol>
          <ol>
            {match.right.map((right, i) => (
              <li key={i}>
                <b>{matchLetter(i)}</b>
                <span className="bub-ws-cell">{math(right)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Question({ question: q, form, space, solutions }: { question: RenderedQuestion; form: RenderedExercise['form']; space: number; solutions: boolean }) {
  return (
    <li>
      <span>{part(q.no)}</span>
      <div className="bub-ws-cell">
        <div className="bub-ws-question">
          <span className={form === 'cloze' && !solutions ? 'bub-ws-cloze' : undefined}>{math(q.prompt)}</span>
          {q.figure && <Figure code={q.figure} />}
        </div>
        {q.options && (
          <ul className="bub-ws-options">
            {q.options.map((option, i) => (
              <li key={i} className={solutions && i === q.correct ? 'bub-ws-right' : undefined}>
                <span aria-hidden="true">{solutions && i === q.correct ? '☒' : '☐'}</span> {math(option)}
              </li>
            ))}
          </ul>
        )}
        {solutions && q.options && q.correct === undefined && <strong className="bub-ws-answer">(keine Musterlösung)</strong>}
        {solutions
          ? !q.options && <strong className="bub-ws-answer">{math(q.answer || '(keine Musterlösung)')}</strong>
          : space > 0 && (form === 'term' ? <Ruled style="lines" height={space} /> : <div className="bub-ws-gap" style={{ height: `${space}mm` }} />)}
      </div>
    </li>
  );
}

const RULED_WIDTH = 186;

/** Schreibfläche: Linien (9 mm), Karo (5 mm) oder Häuschen-Lineatur mit markiertem Mittelband (je 4 mm). */
export function Ruled({ style, height }: { style: SpaceStyle; height: number }) {
  const lines: number[] = [];
  const bands: number[] = [];
  let total = height;
  if (style === 'primary') {
    const rows = Math.max(1, Math.floor((height + 5) / 17));
    for (let r = 0; r < rows; r++) {
      const top = r * 17 + 0.2;
      bands.push(top + 4);
      lines.push(top, top + 4, top + 8, top + 12);
    }
    total = rows * 17 - 4;
  } else {
    const step = style === 'grid' ? 5 : 9;
    for (let y = style === 'grid' ? 0.2 : step; y <= height + 0.2; y += step) lines.push(Math.min(y, height - 0.2));
    if (style === 'grid') total = lines[lines.length - 1]! + 0.2;
  }
  return (
    <svg className="bub-ws-ruled" width={`${RULED_WIDTH}mm`} height={`${total}mm`} viewBox={`0 0 ${RULED_WIDTH} ${total}`} preserveAspectRatio="xMinYMin meet" aria-hidden="true">
      {bands.map((y) => (
        <rect key={y} x={0} y={y} width={RULED_WIDTH} height={4} fill="#e8e8e8" />
      ))}
      <g stroke="#888" strokeWidth={0.2}>
        {lines.map((y) => (
          <line key={y} x1={0} x2={RULED_WIDTH} y1={y} y2={y} />
        ))}
        {style === 'grid' && Array.from({ length: Math.floor(RULED_WIDTH / 5) + 1 }, (_, i) => <line key={`v${i}`} x1={i * 5 + 0.2} x2={i * 5 + 0.2} y1={0} y2={total} />)}
      </g>
    </svg>
  );
}

const CSS = `
.bub-ws{color:#000;font-size:11pt;line-height:1.4;overflow-wrap:anywhere}
.bub-ws p{margin:0 0 3mm}
.bub-ws-head{margin-bottom:4mm}
.bub-ws .bub-ws-about{margin:0;font-size:9pt;color:#444}
.bub-ws .bub-ws-title{display:block;color:#000;font-size:16pt;margin:0 0 3mm}
.bub-ws-title span{font-weight:400}
.bub-ws-name{display:flex;gap:6mm;flex-wrap:wrap;font-size:10pt}
.bub-ws-text{white-space:pre-wrap}
.bub-ws .bub-ws-heading{color:#000;font-size:13pt;margin:4mm 0 2mm;break-after:avoid}
.bub-ws-note{border:1.5px solid #000;border-radius:2mm;padding:3mm;margin:0 0 4mm;break-inside:avoid}
.bub-ws .bub-ws-note p{margin:1mm 0 0}
.bub-ws-ruled{display:block;max-width:100%;height:auto;margin:0 0 4mm}
.bub-ws-break{break-after:page;border-top:1px dashed #bbb;margin:4mm 0}
.bub-ws-exercise{margin:0 0 5mm}
.bub-ws-exercise-head{display:flex;gap:3mm;align-items:baseline;margin-bottom:2mm;break-after:avoid;break-inside:avoid}
.bub-ws-prompt{flex:1}
.bub-ws-points{font-size:9pt;white-space:nowrap}
.bub-ws ol,.bub-ws ul{list-style:none;margin:0;padding:0}
.bub-ws-questions>li{display:grid;grid-template-columns:7mm 1fr;margin-bottom:3mm;break-inside:avoid}
.bub-ws-questions.bub-ws-two{display:grid;grid-template-columns:1fr 1fr;column-gap:8mm;align-items:start}
.bub-ws-cell{min-width:0}
.bub-ws-question{display:flex;gap:4mm;align-items:center;flex-wrap:wrap;white-space:pre-wrap}
.bub-ws-cloze{line-height:2.3}
.bub-ws-gap{border-bottom:1px dotted #777}
.bub-ws-answer{display:block}
.bub-ws-options{display:flex;flex-wrap:wrap;gap:1mm 8mm;margin-top:1mm}
.bub-ws .bub-ws-options{margin-top:1mm}
.bub-ws-right{font-weight:700}
.bub-ws-emoji{font-size:18pt}
.bub-ws-match{display:grid;grid-template-columns:3fr 2fr;gap:10mm}
.bub-ws-match li{display:flex;gap:3mm;align-items:center;min-height:11mm;break-inside:avoid}
.bub-ws-match .bub-ws-cell{flex:1}
.bub-ws-box{flex:none;width:8mm;height:8mm;border:1px solid #000;display:flex;align-items:center;justify-content:center;font-weight:700}
.bub-ws .bub-figure svg{max-height:34mm;max-width:100%;width:auto}
@media screen and (max-width:600px){.bub-ws-match,.bub-ws-questions.bub-ws-two{grid-template-columns:1fr}}
`;
