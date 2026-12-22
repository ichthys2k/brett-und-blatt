import { figureSvg, matchLetter, mathToPlain, prepareFigure, renderWorksheet, type RenderedExercise, type RenderedQuestion, type RenderedVersion, type SpaceStyle, type Worksheet } from '@brett-und-blatt/engine';
import { strToU8, zipSync } from 'fflate';

/*
 * Arbeitsblatt als Word-Datei (#2247): ein kleines, eigenes OOXML (Absätze, Tabellen, Bilder) und fflate zum Packen – keine weitere
 * Bibliothek. Formeln stehen als lesbarer Text darin. Wird erst beim Herunterladen nachgeladen; alles entsteht auf dem Gerät.
 */

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface DocxImage {
  png: Uint8Array;
  /** Maße der Zeichnung (viewBox). */
  width: number;
  height: number;
}

/** Breite zwischen den Rändern in Twips (A4, 12 mm Rand). */
const PAGE = 10546;
const twips = (mm: number) => Math.round(mm * 56.69);
const emu = (mm: number) => Math.round(mm * 36000);

const xml = (text: string) =>
  text
    // In XML 1.0 verbotene Zeichen.
    .replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Lernstoff-Text ohne LaTeX; Lücken in Formeln bleiben als Striche stehen. */
export const docxPlain = (text: string): string => mathToPlain(text.replace(/\\underline\{\\qquad\}/g, '\uE000')).replace(/\uE000/g, '__________');

interface RunStyle {
  bold?: boolean;
  size?: number;
  color?: string;
}

const run = (text: string, style: RunStyle = {}) => {
  const props = `${style.bold ? '<w:b/>' : ''}${style.color ? `<w:color w:val="${style.color}"/>` : ''}${style.size ? `<w:sz w:val="${style.size * 2}"/>` : ''}`;
  const parts = text
    .split('\n')
    .map((line) => `<w:t xml:space="preserve">${xml(line)}</w:t>`)
    .join('<w:br/>');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${parts}</w:r>`;
};

interface ParaStyle {
  style?: 'Heading1' | 'Heading2';
  keepNext?: boolean;
  after?: number;
  before?: number;
  indent?: number;
  border?: 'dotted';
}

const para = (runs: string, p: ParaStyle = {}) => {
  const props = [
    p.style ? `<w:pStyle w:val="${p.style}"/>` : '',
    p.keepNext ? '<w:keepNext/>' : '',
    p.border ? '<w:pBdr><w:bottom w:val="dotted" w:sz="6" w:space="1" w:color="777777"/></w:pBdr>' : '',
    p.after !== undefined || p.before !== undefined ? `<w:spacing${p.before !== undefined ? ` w:before="${p.before}"` : ''}${p.after !== undefined ? ` w:after="${p.after}"` : ''}/>` : '',
    p.indent ? `<w:ind w:left="${p.indent}"/>` : '',
  ].join('');
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`;
};

const PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

type Edge = 'top' | 'left' | 'bottom' | 'right' | 'insideH' | 'insideV';
const borders = (tag: 'tblBorders' | 'tcBorders', edges: readonly Edge[], color = '000000') =>
  `<w:${tag}>${(['top', 'left', 'bottom', 'right', 'insideH', 'insideV'] as const)
    .filter((e) => tag === 'tblBorders' || !e.startsWith('inside'))
    .map((e) => (edges.includes(e) ? `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="${color}"/>` : `<w:${e} w:val="nil"/>`))
    .join('')}</w:${tag}>`;

interface Cell {
  body: string;
  border?: boolean;
  shade?: string;
}

/** Tabelle mit festen Spalten; `height` (Twips) macht die Zeilen genau so hoch und hält eine Schreibfläche auf einer Seite zusammen. Danach steht ein Absatz, damit Tabellen nicht verschmelzen. */
function table(widths: readonly number[], rows: readonly Cell[][], options: { edges?: readonly Edge[]; color?: string; height?: number; margin?: number } = {}): string {
  const margin = options.margin ?? 80;
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const body = rows
    .map(
      (cells, row) =>
        `<w:tr><w:trPr><w:cantSplit/>${options.height ? `<w:trHeight w:val="${options.height}" w:hRule="exact"/>` : ''}</w:trPr>${cells
          .map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${c.border ? borders('tcBorders', ['top', 'left', 'bottom', 'right']) : ''}${c.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.shade}"/>` : ''}</w:tcPr>${c.body || (options.height && row < rows.length - 1 ? KEPT_CELL : EMPTY_CELL)}</w:tc>`)
          .join('')}</w:tr>`,
    )
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>${borders('tblBorders', options.edges ?? [], options.color)}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${margin}" w:type="dxa"/><w:right w:w="${margin}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
}

const EMPTY_CELL = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="4"/></w:rPr></w:pPr></w:p>';
const KEPT_CELL = EMPTY_CELL.replace('<w:pPr>', '<w:pPr><w:keepNext/>');
const AFTER_TABLE = para('', { after: 0 });

/** Schreibfläche: Linien (9 mm), Karo (5 mm) oder Häuschen mit getöntem Mittelband (je 4 mm). */
function ruled(style: SpaceStyle, height: number): string {
  if (style === 'primary') {
    const band = table([PAGE], [[{ body: '' }], [{ body: '', shade: 'E8E8E8' }], [{ body: '' }]], { edges: ['top', 'bottom', 'insideH'], color: '888888', height: twips(4) });
    return `${band}${para('', { after: 0 })}`.repeat(Math.max(1, Math.floor((height + 5) / 17)));
  }
  if (style === 'grid') {
    const cell = twips(5);
    const columns = Math.floor(PAGE / cell);
    const rows = Math.max(1, Math.floor(height / 5));
    return table(Array<number>(columns).fill(cell), Array.from({ length: rows }, () => Array<Cell>(columns).fill({ body: '' })), { edges: ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'], color: 'AAAAAA', height: cell, margin: 0 }) + AFTER_TABLE;
  }
  const rows = Math.max(1, Math.floor(height / 9));
  return table([PAGE], Array.from({ length: rows }, () => [{ body: '' }]), { edges: ['bottom', 'insideH'], color: '888888', height: twips(9) }) + AFTER_TABLE;
}

class Builder {
  private readonly ids = new Map<string, number>();
  private drawings = 0;
  constructor(private readonly images: ReadonlyMap<string, DocxImage>) {}

  /** Die verwendeten Bilder mit ihrer Nummer. */
  get used(): [DocxImage, number][] {
    return [...this.ids].map(([code, n]) => [this.images.get(code)!, n]);
  }

  /** Bild als eigener Lauf; Emoji bleiben Text, nicht gezeichnete Bilder werden benannt. */
  figure(code: string): string {
    if (!code.startsWith('figur:')) return run(` ${code}`, { size: 18 });
    const image = this.images.get(code);
    if (!image) return run(' [Bild fehlt, siehe Druckansicht]', { color: '666666' });
    let n = this.ids.get(code);
    if (n === undefined) this.ids.set(code, (n = this.ids.size + 1));
    let width = Math.min(70, image.width * 0.35);
    let height = (width * image.height) / image.width;
    if (height > 34) {
      width *= 34 / height;
      height = 34;
    }
    const size = `cx="${emu(width)}" cy="${emu(height)}"`;
    const id = ++this.drawings;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${id}" name="Abbildung ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="bild${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  private question(q: RenderedQuestion, exercise: RenderedExercise, solutions: boolean): string {
    const letter = q.no <= 26 ? String.fromCharCode(96 + q.no) : String(q.no);
    let out = para(`${run(`${letter}) ${docxPlain(q.prompt)}`)}`, { keepNext: !!q.figure || !!q.options || exercise.space > 0, after: 60 });
    if (q.figure) out += para(this.figure(q.figure), { indent: 360, after: 60 });
    if (q.options) out += q.options.map((option, i) => para(run(`${solutions && i === q.correct ? '☒' : '☐'} ${docxPlain(option)}`, { bold: solutions && i === q.correct }), { indent: 360, after: 20 })).join('');
    if (solutions) {
      if (!q.options) out += para(run(docxPlain(q.answer || '(keine Musterlösung)'), { bold: true }), { indent: 360 });
      else if (q.correct === undefined) out += para(run('(keine Musterlösung)', { bold: true }), { indent: 360 });
    } else if (!q.options && exercise.space > 0) out += exercise.form === 'term' ? ruled('lines', exercise.space) : para('', { before: Math.max(0, twips(exercise.space) - 240), border: 'dotted' });
    return out;
  }

  private exercise(e: RenderedExercise, solutions: boolean): string {
    const points = e.points > 0 ? `   ${solutions ? `${e.points} P` : `___ / ${e.points} P`}` : '';
    let out = para(run(`Aufgabe ${e.no}  `, { bold: true }) + run(docxPlain(e.prompt)) + run(points, { size: 9 }), { keepNext: true, before: 160 });
    if (e.columns === 2 && e.questions.length > 1) {
      const rows: Cell[][] = [];
      for (let i = 0; i < e.questions.length; i += 2) rows.push([e.questions[i], e.questions[i + 1]].map((q) => ({ body: q ? this.question(q, e, solutions) : '' })));
      // Eine Zelle endet immer mit einem Absatz (nach einer Schreibfläche steht schon einer).
      out += table([PAGE / 2, PAGE / 2], rows) + AFTER_TABLE;
    } else out += e.questions.map((q) => this.question(q, e, solutions)).join('');
    const { match } = e;
    if (match) {
      const rows = Array.from({ length: Math.max(match.left.length, match.right.length) }, (_, i) => {
        const left = match.left[i];
        const right = match.right[i];
        return [
          { body: left ? para(run(`${i + 1}.`)) : '' },
          { body: left ? para(run(docxPlain(left.text)) + (left.figure ? this.figure(left.figure) : '')) : '' },
          { body: left ? para(run(solutions ? matchLetter(match.solution[i]!) : '', { bold: true })) : '', border: !!left },
          { body: '' },
          { body: right !== undefined ? para(run(matchLetter(i), { bold: true })) : '' },
          { body: right !== undefined ? para(run(docxPlain(right))) : '' },
        ];
      });
      out += table([500, 4400, 560, 700, 500, PAGE - 6660], rows) + AFTER_TABLE;
    }
    return out;
  }

  version(sheet: Worksheet, version: RenderedVersion, multi: boolean, solutions: boolean): string {
    const about = [sheet.subject, sheet.grade ? `Klasse ${sheet.grade}` : ''].filter(Boolean).join(' · ');
    let out = about ? para(run(about, { size: 9, color: '444444' }), { after: 0 }) : '';
    out += para(run(`${solutions ? 'Lösungsblatt: ' : ''}${sheet.title || 'Arbeitsblatt'}${multi ? ` – Fassung ${version.label}` : ''}`), { style: 'Heading1' });
    const line = solutions
      ? [version.total > 0 ? `${version.total} Punkte` : '']
      : [sheet.nameLine ? 'Name: ______________________' : '', sheet.dateLine ? 'Datum: ____________' : '', version.total > 0 ? `Punkte: ______ / ${version.total}` : ''];
    if (line.some(Boolean)) out += para(run(line.filter(Boolean).join('     ')));
    if (!solutions && sheet.intro) out += para(run(docxPlain(sheet.intro)));
    for (const block of version.blocks) {
      switch (block.type) {
        case 'heading':
          out += para(run(docxPlain(block.text)), { style: 'Heading2' });
          break;
        case 'text':
          out += para(run(docxPlain(block.text)));
          break;
        case 'note':
          out += table([PAGE], [[{ body: (block.title ? para(run(docxPlain(block.title), { bold: true }), { keepNext: true, after: 40 }) : '') + para(run(docxPlain(block.text)), { after: 40 }) }]], { edges: ['top', 'left', 'bottom', 'right'], margin: 160 }) + AFTER_TABLE;
          break;
        case 'space':
          out += ruled(block.style, block.height);
          break;
        case 'break':
          out += PAGE_BREAK;
          break;
        case 'exercise':
          out += this.exercise(block, solutions);
          break;
      }
    }
    return out;
  }
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const heading = (id: string, name: string, size: number, level: number, before: number) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="160"/><w:outlineLvl w:val="${level}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size * 2}"/></w:rPr></w:style>`;
const STYLES = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading('Heading1', 'heading 1', 16, 0, 0)}${heading('Heading2', 'heading 2', 13, 1, 200)}</w:styles>`;

/** Die Word-Datei mit allen Fassungen, je auf neuer Seite: entweder die Aufgaben oder die Lösungen. */
export function worksheetDocx(sheet: Worksheet, solutions: boolean, images: ReadonlyMap<string, DocxImage> = new Map()): Uint8Array {
  const { versions } = renderWorksheet(sheet);
  const builder = new Builder(images);
  const body = versions.map((v) => builder.version(sheet, v, versions.length > 1, solutions)).join(PAGE_BREAK);
  const document = `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="680" w:right="680" w:bottom="680" w:left="680" w:header="340" w:footer="340" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
  const rels = (list: string) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list}</Relationships>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(rels(rel('rId1', 'officeDocument', 'word/document.xml'))),
    'word/document.xml': strToU8(document),
    'word/styles.xml': strToU8(STYLES),
    'word/_rels/document.xml.rels': strToU8(rels(rel('rStyles', 'styles', 'styles.xml') + builder.used.map(([, n]) => rel(`rImg${n}`, 'image', `media/bild${n}.png`)).join(''))),
  };
  for (const [image, n] of builder.used) files[`word/media/bild${n}.png`] = image.png;
  return zipSync(files);
}

/** Alle erzeugten Bilder, die in den Fassungen eines Blatts vorkommen. */
export function worksheetFigures(sheet: Worksheet): string[] {
  const codes = new Set<string>();
  for (const version of renderWorksheet(sheet).versions)
    for (const block of version.blocks) {
      if (block.type !== 'exercise') continue;
      for (const item of [...block.questions, ...(block.match?.left ?? [])]) if (item.figure?.startsWith('figur:')) codes.add(item.figure);
    }
  return [...codes];
}

/** Zeichnet ein erzeugtes Bild als PNG (nur im Browser); null, wenn es nicht geht. */
async function figurePng(code: string): Promise<DocxImage | null> {
  try {
    await prepareFigure(code);
    const svg = figureSvg(code, { standalone: true });
    const box = svg && /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
    if (!svg || !box) return null;
    const width = Number(box[1]);
    const height = Number(box[2]);
    const image = new Image();
    // Die Maße im SVG bestimmen die Auflösung des Bilds.
    const scale = Math.max(2, 800 / width);
    const sized = svg.replace(/ width="[\d.]+" height="[\d.]+"/, ` width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`);
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Bild'));
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob && { png: new Uint8Array(await blob.arrayBuffer()), width, height };
  } catch {
    return null;
  }
}

/** Die Word-Datei samt gezeichneter Bilder; `missing` zählt Bilder, die nicht hineinkamen. */
export async function buildWorksheetDocx(sheet: Worksheet, solutions: boolean): Promise<{ bytes: Uint8Array; missing: number }> {
  const images = new Map<string, DocxImage>();
  let missing = 0;
  for (const code of worksheetFigures(sheet)) {
    const image = await figurePng(code);
    if (image) images.set(code, image);
    else missing++;
  }
  return { bytes: worksheetDocx(sheet, solutions, images), missing };
}
