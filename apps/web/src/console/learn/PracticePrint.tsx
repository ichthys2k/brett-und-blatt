import { PRACTICE_OP_LABELS, SUBTRACTION_METHOD_LABELS, writtenLayout, writtenTaskText, type PracticeSpec, type SubtractionMethod, type WrittenLayout, type WrittenTask } from '@brett-und-blatt/engine';
import { useMemo, type CSSProperties } from 'react';

/*
 * Arbeitsblatt und Lösungsblatt einer Rechenübung (#1777), für die Druckschicht des Lernen-Hubs (`PrintLayer`). Die Raster kommen aus
 * `writtenLayout` (deutsche Schreibweise auf Karopapier): Auf dem Arbeitsblatt steht nur die Aufgabe, auf dem Lösungsblatt das fertige Raster
 * mit Überträgen bzw. Entbündelungen im gewählten Verfahren und durchgestrichenen Ziffern.
 */

const SIZE = 7; // mm je Kästchen (höchstens)
const COLUMN_MM = 88; // Breite einer Spalte des Blatts (zwei Aufgaben nebeneinander auf A4)

function Grid({ layout, solved, extraRows }: { layout: WrittenLayout; solved: boolean; extraRows: number }) {
  const struck = useMemo(() => new Set(layout.steps.flatMap((s) => s.strikes ?? [])), [layout]);
  const used = new Set(layout.cells.map((c) => c.col));
  // Leere Spalten (vor dem R der Division) werden schmal, wie auf dem Bildschirm.
  const widths = Array.from({ length: layout.cols }, (_, c) => (used.has(c) ? 1 : 0.35));
  const rows = layout.rows + extraRows;
  // Breite Raster (Dezimaldivision) schrumpfen, bis sie in ihre Spalte passen; nichts wird abgeschnitten.
  const size = Math.min(SIZE, COLUMN_MM / widths.reduce((a, b) => a + b, 0));
  const style = { '--rp-size': `${size}mm`, gridTemplateColumns: widths.map((w) => `${size * w}mm`).join(' '), gridTemplateRows: `repeat(${rows}, ${size}mm)` } as CSSProperties;
  return (
    <div className="bub-rp-raster" style={style} role="img" aria-label={`Raster für ${writtenTaskText(layout.task)}`}>
      {Array.from({ length: rows * layout.cols }, (_, i) => (
        <span key={`k${i}`} className="bub-rp-karo" style={{ gridRow: Math.floor(i / layout.cols) + 1, gridColumn: (i % layout.cols) + 1 }} />
      ))}
      {layout.cells
        .filter((c) => solved || c.given)
        .map((c) => (
          <span key={c.id} className={`bub-rp-zelle${c.small ? ' bub-rp-klein' : ''}${c.pad ? ' bub-rp-null' : ''}${solved && struck.has(c.id) ? ' bub-rp-weg' : ''}`} style={{ gridRow: c.row + 1, gridColumn: c.col + 1 }}>
            {c.text}
          </span>
        ))}
      {layout.commas
        .filter((k) => solved || k.step === undefined)
        .map((k, i) => (
          <span key={`m${i}`} className="bub-rp-komma" style={{ gridRow: k.row + 1, gridColumn: k.col + 1 }}>
            ,
          </span>
        ))}
      {solved &&
        layout.lines.map((l, i) => (
          <span key={`l${i}`} className="bub-rp-strich" style={{ gridRow: l.row + 1, gridColumn: `${l.fromCol + 1} / ${l.toCol + 2}` }} />
        ))}
    </div>
  );
}

export function PracticePages({ spec, tasks, method, solution }: { spec: PracticeSpec; tasks: readonly WrittenTask[]; method: SubtractionMethod; solution: boolean }) {
  const layouts = useMemo(() => tasks.map((t) => writtenLayout(t.op === 'sub' ? { ...t, method } : t)), [tasks, method]);
  return (
    <section className="bub-druck-seite bub-rp">
      <style>{CSS}</style>
      <h2>
        {solution ? 'Lösungsblatt' : 'Schriftlich rechnen'} – {PRACTICE_OP_LABELS[spec.op]}
        <span>{tasks.length} Aufgaben</span>
      </h2>
      {solution && spec.op === 'sub' && <p className="bub-rp-hinweis">Verfahren: {SUBTRACTION_METHOD_LABELS[method]}</p>}
      {!solution && <p className="bub-rp-name">Name: ______________________ Datum: ____________</p>}
      <div className="bub-rp-aufgaben">
        {layouts.map((layout, i) => (
          <div key={i} className="bub-rp-aufgabe">
            <strong>{i + 1})</strong>
            <Grid layout={layout} solved={solution} extraRows={solution ? 0 : 2} />
            {solution && <small>= {layout.result}</small>}
          </div>
        ))}
      </div>
    </section>
  );
}

const CSS = `
.bub-rp h2 span{font-weight:400}
.bub-rp-hinweis,.bub-rp-name{margin:0 0 .6rem;font-size:10pt}
.bub-rp-aufgaben{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6mm 8mm}
.bub-rp-aufgabe{min-width:0;break-inside:avoid;display:flex;flex-direction:column;gap:1mm}
.bub-rp-aufgabe small{font-size:9pt;color:#444}
.bub-rp-raster{display:grid;position:relative;width:max-content}
.bub-rp-karo{border:.2mm solid #9db3c9}
.bub-rp-zelle{display:flex;align-items:center;justify-content:center;font:600 calc(var(--rp-size)*.7)/1 ui-monospace,monospace;position:relative;z-index:1}
.bub-rp-klein{font-size:calc(var(--rp-size)*.4);font-weight:500;color:#333;align-items:flex-start;justify-content:flex-end}
.bub-rp-null{color:#888;font-weight:400}
.bub-rp-komma{align-self:end;justify-self:end;transform:translate(50%,0);z-index:2;font:800 calc(var(--rp-size)*.8)/.55 ui-monospace,monospace}
.bub-rp-weg::after{content:'';position:absolute;left:12%;right:12%;top:50%;border-top:.4mm solid #000;transform:rotate(-25deg)}
.bub-rp-strich{align-self:start;border-top:.5mm solid #000;z-index:1}
`;
