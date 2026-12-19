import { guidFromSeed } from '../anki/ids';

/*
 * Fragen-Import (#1767): Wandelt Fragenbanken aus anderen Werkzeugen (Kahoot, Blooket, Quizlet, Moodle, QTI, Respondus …) in Anki-Text um,
 * den der vorhandene Text-Import liest. Reine Logik: Die Dateien liest die Oberfläche mit `@teacherdotdev/question-commons`
 * (Apache-2.0, im Browser nachgeladen); hier kommen schon die gelesenen Fragenbanken an. Die Typen unten sind die Teilmenge des
 * Fragenbank-Formats (`question-commons/question-bank` 1.0.0), die wir brauchen – so hängt die Engine nicht an der Bibliothek.
 *
 * Abbildung: Einfachwahl und Wahr/Falsch → Quizfrage, Kurzantwort und Zahl → Begriff, Lückentext → Lückentext (Cloze), Zuordnung → Paare
 * (Einfach, eigener Stapel). Alles andere (Mehrfachwahl mit mehreren richtigen Antworten, Reihenfolge, Frage ohne Antwort) wird mit
 * Grund im Bericht gemeldet. Bilder werden nicht übernommen (Hinweis im Bericht). HTML wird erst beim Import bereinigt; wir erzeugen nur
 * eine kleine feste Menge an Tags (p, br, strong, em, sub, sup, code, ul/ol/li).
 */

export interface QcRichNode {
  type: string;
  content?: QcRichNode[];
  text?: string;
  marks?: { type: string }[];
  source?: string;
  start?: number;
  asset?: string;
}
export type QcRich = QcRichNode[];
export interface QcChoice {
  content: QcRich;
  correct: boolean;
}
export type QcQuestion = {
  stem: QcRich;
  explanation?: QcRich;
  provenance: { line?: number; number: number };
} & (
  | { type: 'multiple-choice' | 'multiple-answer'; choices: QcChoice[] }
  | { type: 'true-false'; answer: boolean }
  | { type: 'matching'; pairs: { left: QcRich | null; right: QcRich | null }[] }
  | { type: 'fill-in-the-blank'; blanks: { accepted: string[] }[] }
  | { type: 'short-answer'; suggestedAnswer?: QcRich }
  | { type: 'numeric'; answers: { value: string; tolerance?: string }[] }
  | { type: 'ordering'; items: QcRich[] }
);
export interface QcBank {
  name: string;
  provenance: { formatLabel: string; fileName: string };
  questions: QcQuestion[];
}
export interface QcIssue {
  code?: string;
  message: string;
  line?: number;
  excerpt?: string;
}

export interface QuestionImportSkipped {
  title: string;
  reason: string;
}
export interface QuestionImportConversion {
  /** Anki-Text mit Kopfzeilen, bereit für `parseTextFile`. */
  text: string;
  /** Name des Pakets (Stapelname ohne Vorspann). */
  name: string;
  /** Übernommene Fragen. */
  questions: number;
  /** Notizen im Text (eine Zuordnung ergibt mehrere Paare). */
  notes: number;
  /** Übernommene Fragen je Art, mit deutschem Namen. */
  byKind: { label: string; count: number }[];
  skipped: QuestionImportSkipped[];
  /** Übernommen, aber mit Einschränkung (Bild weggelassen, zu viele Falschantworten …). */
  notices: QuestionImportSkipped[];
}

const QUIZ = 'Brett & Blatt: Quizfrage';
const TERM = 'Brett & Blatt: Begriff';
const CLOZE = 'Lückentext';
const BASIC = 'Einfach';
/** Anzahl der Feldspalten im Text: so viele wie der Notiztyp mit den meisten Feldern (Quizfrage). */
const FIELD_COLUMNS = 11;
export const QUESTION_IMPORT_DECK_ROOT = 'Fragen-Import';

const KIND_LABEL: Record<string, string> = {
  quiz: 'Auswahlfragen',
  truefalse: 'Wahr/Falsch',
  term: 'Kurzantworten und Zahlen',
  cloze: 'Lückentexte',
  pairs: 'Zuordnungen (als Paare)',
  cards: 'Karteikarten (als Paare)',
};

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cell = (value: string): string => value.replace(/[\t\r\n]+/g, ' ').trim();

interface RenderState {
  /** Ein Bild stand in der Frage und wurde weggelassen. */
  droppedImage: boolean;
  /** `blank` wird so ersetzt (Lückentext); ohne Ersatz bleibt eine Lücke als „…“. */
  blank?: (index: number) => string;
  blanks: number;
}

function inline(node: QcRichNode, st: RenderState): string {
  switch (node.type) {
    case 'text': {
      let out = escapeHtml(node.text ?? '');
      const types = new Set((node.marks ?? []).map((m) => m.type));
      if (types.has('inline-code')) out = `<code>${out}</code>`;
      if (types.has('subscript')) out = `<sub>${out}</sub>`;
      if (types.has('superscript')) out = `<sup>${out}</sup>`;
      if (types.has('emphasis')) out = `<em>${out}</em>`;
      if (types.has('strong')) out = `<strong>${out}</strong>`;
      return out;
    }
    case 'hard-break':
      return '<br>';
    case 'inline-math':
      return node.source ? `\\(${escapeHtml(node.source)}\\)` : '';
    case 'block-image':
      st.droppedImage = true;
      return '';
    case 'blank': {
      const i = st.blanks++;
      return st.blank ? st.blank(i) : '…';
    }
    default:
      return children(node, st);
  }
}

const children = (node: QcRichNode, st: RenderState): string => (node.content ?? []).map((c) => inline(c, st)).join('');

function block(node: QcRichNode, st: RenderState): string {
  switch (node.type) {
    case 'paragraph':
    case 'heading':
      return `<p>${children(node, st)}</p>`;
    case 'blockquote':
      return `<p>${children(node, st)}</p>`;
    case 'bullet-list':
    case 'ordered-list':
      return `<${node.type === 'bullet-list' ? 'ul' : 'ol'}>${(node.content ?? []).map((li) => `<li>${children(li, st)}</li>`).join('')}</${node.type === 'bullet-list' ? 'ul' : 'ol'}>`;
    case 'code-block':
      return `<pre>${escapeHtml(plainOf([node]))}</pre>`;
    case 'rule':
      return '';
    case 'table':
      return `<p>${(node.content ?? []).map((row) => (row.content ?? []).map((c) => children(c, st)).join(' | ')).join('<br>')}</p>`;
    default:
      return inline(node, st);
  }
}

/** Text ohne Auszeichnung (Blöcke mit Leerzeichen getrennt). */
export function plainOf(rich: QcRich | null | undefined): string {
  const walk = (n: QcRichNode): string => {
    if (n.type === 'text') return n.text ?? '';
    if (n.type === 'inline-math') return n.source ?? '';
    if (n.type === 'hard-break') return ' ';
    if (n.type === 'block-image') return '';
    return (n.content ?? []).map(walk).join(n.type === 'table-row' || n.type === 'paragraph' || n.type === 'list-item' ? ' ' : '');
  };
  return (rich ?? []).map(walk).join(' ').replace(/\s+/g, ' ').trim();
}

/** Reiche Texte als schlankes HTML; ein einzelner Absatz wird ohne `<p>` ausgegeben. */
function html(rich: QcRich | null | undefined, st: RenderState): string {
  const nodes = rich ?? [];
  if (nodes.length === 1 && nodes[0]!.type === 'paragraph') return children(nodes[0]!, st);
  return nodes.map((n) => block(n, st)).join('');
}

const newState = (blank?: (i: number) => string): RenderState => ({ droppedImage: false, blank, blanks: 0 });

interface Row {
  notetype: string;
  deck: string;
  fields: string[];
  seed: string;
  kind: keyof typeof KIND_LABEL;
}

function pad(fields: string[]): string[] {
  return [...fields, ...Array<string>(Math.max(0, FIELD_COLUMNS - fields.length)).fill('')];
}

const mathPlain = (rich: QcRich | null | undefined): string => cell(plainOf(rich));

/**
 * `banks` und `issues` stammen aus `readQuestionFile` der Bibliothek. `shortAnswerAsPairs`: Kurzantworten als Paare (Vorderseite, Rückseite)
 * statt als Begriffe, so für Karteikarten-Exporte wie Quizlet. `deckName`: Stapel für die Fragen; Zuordnungen kommen in einen
 * Schwesterstapel „… (Paare)“, damit sie unter „Meine Pakete“ als Paare erscheinen.
 */
export function convertQuestionBanks(banks: readonly QcBank[], issues: readonly QcIssue[] = [], deckName?: string, options: { shortAnswerAsPairs?: boolean } = {}): QuestionImportConversion {
  const skipped: QuestionImportSkipped[] = issues.map((i) => ({
    title: [i.line ? `Zeile ${i.line}` : '', i.excerpt ? `„${cell(i.excerpt).slice(0, 80)}“` : ''].filter(Boolean).join(': ') || 'Eintrag in der Datei',
    reason: i.message,
  }));
  const notices: QuestionImportSkipped[] = [];
  const rows: Row[] = [];
  const seen = new Set<string>();
  const name = cell(deckName?.trim() || banks.map((b) => b.name).filter(Boolean).join(', ') || 'Fragenbank');
  const questionDeck = `${QUESTION_IMPORT_DECK_ROOT}::${name}`;
  const pairDeck = `${QUESTION_IMPORT_DECK_ROOT}::${name} (Paare)`;
  const counts = new Map<string, number>();
  let questions = 0;

  for (const bank of banks) {
    const source = cell(`${bank.provenance.formatLabel}: ${bank.provenance.fileName}`);
    for (const q of bank.questions) {
      const at = `Frage ${q.provenance.number}${q.provenance.line ? ` (Zeile ${q.provenance.line})` : ''}: ${cell(plainOf(q.stem)).slice(0, 70) || 'ohne Text'}`;
      const skip = (reason: string): void => void skipped.push({ title: at, reason });
      const st = newState();
      const stem = cell(html(q.stem, st));
      const explanation = cell(html(q.explanation, st));
      const made: Row[] = [];
      let kind: keyof typeof KIND_LABEL | null = null;
      const quizRow = (right: string, wrong: string[]): string[] => {
        const f = pad([stem, right, ...wrong.slice(0, 3)]);
        f[5] = explanation;
        f[6] = source;
        return f;
      };

      switch (q.type) {
        case 'multiple-choice':
        case 'multiple-answer': {
          const right = q.choices.filter((c) => c.correct);
          const wrong = q.choices.filter((c) => !c.correct);
          if (!mathPlain(q.stem)) {
            skip('Frage ohne Text');
            break;
          }
          if (right.length === 0) {
            skip('keine richtige Antwort markiert');
            break;
          }
          if (right.length > 1) {
            skip('mehrere richtige Antworten (die Quizfrage hat genau eine)');
            break;
          }
          if (wrong.length === 0) {
            skip('keine falsche Antwort');
            break;
          }
          const sub = newState();
          const rightHtml = cell(html(right[0]!.content, sub));
          const wrongHtml = wrong.map((w) => cell(html(w.content, sub)));
          if (!rightHtml || wrongHtml.some((w) => !w)) {
            if (sub.droppedImage) skip('Antwort besteht nur aus einem Bild (Bilder werden nicht übernommen)');
            else skip('leere Antwort');
            break;
          }
          if (wrongHtml.length > 3) notices.push({ title: at, reason: `${wrongHtml.length} falsche Antworten, nur die ersten drei übernommen` });
          st.droppedImage ||= sub.droppedImage;
          made.push({ notetype: QUIZ, deck: questionDeck, fields: quizRow(rightHtml, wrongHtml), seed: `${stem}|${rightHtml}`, kind: 'quiz' });
          kind = 'quiz';
          break;
        }
        case 'true-false':
          if (!mathPlain(q.stem)) {
            skip('Frage ohne Text');
            break;
          }
          made.push({ notetype: QUIZ, deck: questionDeck, fields: quizRow(q.answer ? 'Wahr' : 'Falsch', [q.answer ? 'Falsch' : 'Wahr']), seed: `${stem}|${q.answer}`, kind: 'truefalse' });
          kind = 'truefalse';
          break;
        case 'short-answer': {
          const answer = cell(html(q.suggestedAnswer, st));
          if (!mathPlain(q.stem)) skip('Frage ohne Text');
          else if (!plainOf(q.suggestedAnswer)) skip('Freitext ohne Musterantwort (nichts, womit man prüfen könnte)');
          else if (options.shortAnswerAsPairs) {
            made.push({ notetype: BASIC, deck: pairDeck, fields: pad([stem, answer]), seed: `${stem}|${answer}`, kind: 'cards' });
            kind = 'cards';
          } else {
            made.push({ notetype: TERM, deck: questionDeck, fields: pad([answer, stem, '', explanation]), seed: `${stem}|${answer}`, kind: 'term' });
            kind = 'term';
          }
          break;
        }
        case 'numeric': {
          const answers = q.answers.filter((a) => a.value.trim());
          if (!mathPlain(q.stem)) skip('Frage ohne Text');
          else if (answers.length === 0) skip('Zahlenfrage ohne Lösung');
          else {
            const [first, ...rest] = answers;
            const tol = answers.filter((a) => a.tolerance && a.tolerance !== '0');
            if (tol.length) notices.push({ title: at, reason: 'Toleranz der Zahl wird beim Lernen nicht ausgewertet, sie steht im Hinweis' });
            const hint = [explanation, tol.length ? `Toleranz: ± ${tol.map((a) => a.tolerance).join(', ± ')}` : ''].filter(Boolean).join(' · ');
            const fields = pad([escapeHtml(first!.value.trim()), stem, '', hint]);
            fields[5] = rest.map((a) => escapeHtml(a.value.trim())).join(', ');
            made.push({ notetype: TERM, deck: questionDeck, fields, seed: `${stem}|${first!.value}`, kind: 'term' });
            kind = 'term';
          }
          break;
        }
        case 'fill-in-the-blank': {
          const sub = newState((i) => {
            const accepted = q.blanks[i]?.accepted.map((a) => a.trim()).filter(Boolean) ?? [];
            return accepted.length ? `{{c${i + 1}::${escapeHtml(accepted[0]!)}}}` : '…';
          });
          const text = cell(html(q.stem, sub));
          // Schreibvarianten (Paris / paris) zählen als eine Antwort: Der Lernstoff vergleicht ohnehin ohne Groß- und Kleinschreibung.
          const accepted = (q.blanks[0]?.accepted ?? []).map((a) => a.trim()).filter((a, i, all) => a && all.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i);
          if (sub.blanks === 0 && q.blanks.length === 1 && accepted.length > 0) {
            // Kurzantwort in GIFT oder Moodle XML: die Datei sagt nicht, wo die Lücke steht, also ist es eine Frage mit getippter Antwort.
            const fields = pad([escapeHtml(accepted[0]!), stem, '', explanation]);
            fields[5] = accepted.slice(1).map(escapeHtml).join(', ');
            made.push({ notetype: options.shortAnswerAsPairs ? BASIC : TERM, deck: options.shortAnswerAsPairs ? pairDeck : questionDeck, fields: options.shortAnswerAsPairs ? pad([stem, escapeHtml(accepted[0]!)]) : fields, seed: `${stem}|${accepted[0]}`, kind: 'term' });
            kind = 'term';
          } else if (sub.blanks === 0) skip('im Fragetext ist nicht markiert, wo die Lücke steht');
          else if (q.blanks.some((b, i) => i < sub.blanks && !b.accepted.some((a) => a.trim()))) skip('Lücke ohne Antwort');
          else {
            const f = [text, [explanation, source].filter(Boolean).join(' · ')];
            if (q.blanks.some((b) => b.accepted.filter((a) => a.trim()).length > 1)) notices.push({ title: at, reason: 'Es gilt nur die erste von mehreren erlaubten Antworten je Lücke' });
            made.push({ notetype: CLOZE, deck: questionDeck, fields: pad(f), seed: text, kind: 'cloze' });
            kind = 'cloze';
          }
          st.droppedImage ||= sub.droppedImage;
          break;
        }
        case 'matching': {
          const pairs = q.pairs.filter((p) => plainOf(p.left) && plainOf(p.right));
          const loose = q.pairs.length - pairs.length;
          if (pairs.length < 2) skip('weniger als zwei vollständige Paare');
          else {
            if (loose > 0) notices.push({ title: at, reason: `${loose} Eintrag/Einträge ohne Gegenstück weggelassen` });
            for (const p of pairs) {
              const sub = newState();
              const a = cell(html(p.left, sub));
              const b = cell(html(p.right, sub));
              st.droppedImage ||= sub.droppedImage;
              if (a && b) made.push({ notetype: BASIC, deck: pairDeck, fields: pad([a, b]), seed: `${a}|${b}`, kind: 'pairs' });
            }
            kind = 'pairs';
          }
          break;
        }
        case 'ordering':
          skip('Reihenfolge-Fragen kennt Brett & Blatt noch nicht');
          break;
        default:
          skip('Fragenart wird nicht unterstützt');
      }
      if (!kind || made.length === 0) continue;
      if (st.droppedImage) notices.push({ title: at, reason: 'enthielt ein Bild, das nicht übernommen wurde' });
      questions++;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      rows.push(...made.map((r) => ({ ...r, fields: r.fields.map(cell) })));
    }
  }

  const lines: string[] = [];
  for (const row of rows) {
    const guid = `bub:import:${guidFromSeed(`${row.deck}|${row.seed}`)}`;
    if (seen.has(guid)) continue;
    seen.add(guid);
    lines.push([guid, row.notetype, row.deck, ...pad(row.fields)].join('\t'));
  }
  const header = [
    '#separator:tab',
    '#html:true',
    `#columns:guid\tNotiztyp\tStapel${Array.from({ length: FIELD_COLUMNS }, (_, i) => `\tFeld ${i + 1}`).join('')}`,
    '#guid column:1',
    '#notetype column:2',
    '#deck column:3',
  ];
  return {
    text: [...header, ...lines].join('\n') + '\n',
    name,
    questions,
    notes: lines.length,
    byKind: [...counts].map(([k, count]) => ({ label: KIND_LABEL[k]!, count })),
    skipped,
    notices,
  };
}
