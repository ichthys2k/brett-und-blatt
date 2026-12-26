import { bingoNeeds, bingoSheets, dominoStones, questionCards, quartettCards, type PrintCard, type LearnMappings } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsSection, KnsStepperRow, math, topicGroup, topicLabel } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { TopicSummary } from '../../lib/topicList';
import { useFullTopic } from './useLearnSources';

/*
 * Druckvorlagen im Lernen-Hub (#1173, H8a): Bingo-Bögen, Domino-Steine, Fragekarten und Quartett aus einem Stapel.
 * Der Erzeuger liegt in `packages/engine/src/anki/printSheets.ts`; hier nur Auswahl und Druckansicht. Die Ansicht liegt als
 * eigene Schicht über der Seite und blendet beim Drucken alles andere aus. Nichts verlässt das Gerät.
 */

type Template = 'bingo' | 'domino' | 'fragen' | 'quartett';

const TEMPLATES = [
  { value: 'bingo', label: 'Bingo' },
  { value: 'domino', label: 'Domino' },
  { value: 'fragen', label: 'Fragekarten' },
  { value: 'quartett', label: 'Quartett' },
] as const;

const HINTS: Record<Template, string> = {
  bingo: 'Die Spielleitung liest die linke Seite eines Paares vor, auf den Bögen steht die rechte. Braucht Paare.',
  domino: 'Eine Kette aus Steinen: Angelegt wird, was zusammengehört. Braucht mindestens drei Paare.',
  fragen: 'Frage mit vier Antworten, die Lösung steht klein darunter. Braucht Fragen, Paare oder Begriffe.',
  quartett: 'Je vier Karten eines Satzes, mit Werten zum Vergleichen. Braucht Steckbriefe.',
};

export function PrintSection({ entries, mappings }: { entries: readonly TopicSummary[]; mappings: LearnMappings }) {
  const [deckKey, setDeckKey] = useState('');
  const [template, setTemplate] = useState<Template>('bingo');
  const [size, setSize] = useState(4);
  const [cards, setCards] = useState(6);
  const [amount, setAmount] = useState(20);
  const [open, setOpen] = useState<ReactNode>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const entry = entries.find((e) => e.key === deckKey) ?? entries[0];
  const full = useFullTopic(entry, mappings);
  const choices = useMemo(() => entries.map((e) => ({ value: e.key, label: `${topicGroup(e)}: ${topicLabel(e)}`, searchText: `${e.subject} ${e.grade} ${e.topic}` })), [entries]);

  const create = () => {
    if (!full.entry) return;
    // Alle Quellen des Themas zusammen (#1186).
    const items = full.entry.parts.flatMap((p) => p.items);
    const label = topicLabel(entry);
    const seed = `${entry.key}:${Date.now()}`;
    setProblem(null);
    if (template === 'bingo') {
      const sheets = bingoSheets(items, { size, cards, seed });
      if (!sheets) return setProblem(`Für ein Bingo mit ${size} × ${size} Feldern braucht der Stoff mindestens ${bingoNeeds(size)} verschiedene Paare (je Seite ohne Doppelte).`);
      return setOpen(<PrintLayer title={`Bingo: ${label}`} onClose={() => setOpen(null)}><BingoPages sheets={sheets} title={label} /></PrintLayer>);
    }
    if (template === 'domino') {
      const set = dominoStones(items, { max: amount, seed });
      if (!set) return setProblem('Für Domino braucht der Stoff mindestens drei Paare.');
      return setOpen(<PrintLayer title={`Domino: ${label}`} onClose={() => setOpen(null)}><DominoPages stones={set.stones} /></PrintLayer>);
    }
    if (template === 'fragen') {
      const list = questionCards(items, { max: amount, seed });
      if (!list) return setProblem('Aus diesem Stoff lassen sich keine Fragekarten machen.');
      return setOpen(<PrintLayer title={`Fragekarten: ${label}`} onClose={() => setOpen(null)}><CardPages cards={list} /></PrintLayer>);
    }
    const quartett = quartettCards(items);
    if (!quartett) return setProblem('Für Quartett braucht der Stoff Steckbriefe, mindestens vier je Satz.');
    setOpen(
      <PrintLayer title={`Quartett: ${label}`} onClose={() => setOpen(null)}>
        <CardPages cards={quartett.sets.flatMap((s) => s.cards)} />
      </PrintLayer>,
    );
  };

  return (
    <KnsSection title="Druckvorlagen" hint="Zum Ausschneiden und Spielen ohne Geräte. Wird im Browser erzeugt und gedruckt, nichts wird hochgeladen.">
      {entries.length === 0 ? (
        <KnsBanner title="Noch kein Stoff">Lege unter „Erstellen“ Karten an oder übernimm ein offizielles Paket unter „Stoffe“.</KnsBanner>
      ) : (
        <>
          <KnsChoiceRow label="Stoff" value={entry?.key ?? ''} choices={choices} onChange={setDeckKey} search="Thema suchen" />
          <KnsChoiceRow label="Vorlage" hint={HINTS[template]} value={template} choices={TEMPLATES} onChange={setTemplate} />
          {template === 'bingo' && (
            <>
              <KnsStepperRow label="Felder je Seite" value={size} min={3} max={5} onChange={setSize} format={(n) => `${n} × ${n}`} />
              <KnsStepperRow label="Anzahl Bögen" value={cards} min={1} max={40} onChange={setCards} />
            </>
          )}
          {(template === 'domino' || template === 'fragen') && <KnsStepperRow label={template === 'domino' ? 'Paare (Steine = Paare + 1)' : 'Karten'} value={amount} min={template === 'domino' ? 3 : 4} max={template === 'domino' ? 40 : 120} onChange={setAmount} />}
          {problem && <KnsBanner title="Nicht möglich">{problem}</KnsBanner>}
          <KnsActionRow label="🖨️ Vorschau und drucken" hint={full.failed ? 'Das Thema ließ sich nicht laden.' : undefined} action={full.failed ? 'Erneut' : full.loading ? '…' : 'Öffnen'} disabled={full.loading} onAction={full.failed ? full.retry : create} />
        </>
      )}
      {open}
    </KnsSection>
  );
}

/** Vollbild-Schicht mit Druckknopf; beim Drucken bleibt nur sie sichtbar. */
export function PrintLayer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="bub-druck" role="dialog" aria-modal="true" aria-label={title}>
      <style>{PRINT_CSS}</style>
      <div className="bub-druck-bar">
        <strong>{title}</strong>
        <KnsButton onClick={() => window.print()}>🖨️ Drucken</KnsButton>
        <KnsButton onClick={onClose}>Schließen</KnsButton>
      </div>
      <div className="bub-druck-seiten">{children}</div>
    </div>,
    document.body,
  );
}

function BingoPages({ sheets, title }: { sheets: ReturnType<typeof bingoSheets> & object; title: string }) {
  return (
    <>
      {sheets.cards.map((card, i) => (
        <section key={i} className="bub-druck-seite">
          <h2>
            Bingo – {title} <span>Bogen {i + 1}</span>
          </h2>
          <div className="bub-druck-bingo" style={{ gridTemplateColumns: `repeat(${sheets.size}, 1fr)` }}>
            {card.flat().map((cell, j) => (
              <div key={j} className="bub-druck-feld">
                {math(cell)}
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="bub-druck-seite">
        <h2>Für die Spielleitung – bitte nicht austeilen</h2>
        <p>Lies die linke Seite vor, in dieser Reihenfolge. Rechts steht, was auf den Bögen zu streichen ist.</p>
        <ol className="bub-druck-liste">
          {sheets.calls.map((c, i) => (
            <li key={i}>
              {math(c.call)} → <strong>{math(c.answer)}</strong>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function DominoPages({ stones }: { stones: { left: string; right: string; start: boolean; end: boolean }[] }) {
  return (
    <section className="bub-druck-seite">
      <h2>Domino – an den gestrichelten Linien ausschneiden</h2>
      <div className="bub-druck-steine">
        {stones.map((s, i) => (
          <div key={i} className={`bub-druck-stein${s.start || s.end ? ' bub-druck-stein-rand' : ''}`}>
            <span>{math(s.left)}</span>
            <span>{math(s.right)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function CardPages({ cards }: { cards: PrintCard[] }) {
  return (
    <section className="bub-druck-seite">
      <h2>Karten – an den gestrichelten Linien ausschneiden</h2>
      <div className="bub-druck-karten">
        {cards.map((c, i) => (
          <article key={i} className="bub-druck-karte">
            {c.tag && <small>{c.tag}</small>}
            <strong>{math(c.title)}</strong>
            {c.lines.map((line, j) => (
              <span key={j}>{math(line)}</span>
            ))}
            {c.answer && <em>{math(c.answer)}</em>}
          </article>
        ))}
      </div>
    </section>
  );
}

const PRINT_CSS = `
.bub-druck{position:fixed;inset:0;z-index:9999;overflow:auto;background:#fff;color:#000;font-family:system-ui,sans-serif}
.bub-druck-bar{position:sticky;top:0;display:flex;gap:.75rem;align-items:center;padding:.6rem 1rem;background:#f3f3f3;border-bottom:1px solid #999}
.bub-druck-bar strong{flex:1}
.bub-druck-seiten{padding:1rem}
.bub-druck-seite{max-width:190mm;margin:0 auto 2rem}
.bub-druck-seite h2{font-size:14pt;margin:0 0 .5rem;display:flex;justify-content:space-between}
.bub-druck-seite h2 span{font-weight:400}
.bub-druck-bingo{display:grid;gap:0;border:2px solid #000}
.bub-druck-feld{border:1px solid #000;min-height:34mm;padding:2mm;display:flex;align-items:center;justify-content:center;text-align:center;font-size:12pt;overflow-wrap:anywhere}
.bub-druck-liste{columns:2;font-size:10pt;padding-left:1.4rem}
.bub-druck-liste li{break-inside:avoid;margin-bottom:.2rem}
.bub-druck-steine{display:grid;grid-template-columns:repeat(2,1fr)}
.bub-druck-stein{display:grid;grid-template-columns:1fr 1fr;border:1px dashed #000;min-height:22mm;break-inside:avoid}
.bub-druck-stein span{padding:2mm;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11pt;overflow-wrap:anywhere}
.bub-druck-stein span+span{border-left:2px solid #000}
.bub-druck-stein-rand{background:#eee}
.bub-druck-karten{display:grid;grid-template-columns:repeat(2,1fr)}
.bub-druck-karte{border:1px dashed #000;padding:3mm;min-height:52mm;display:flex;flex-direction:column;gap:1mm;break-inside:avoid;font-size:10pt}
.bub-druck-karte strong{font-size:12pt;margin-bottom:1mm}
.bub-druck-karte small{color:#555}
.bub-druck-karte em{margin-top:auto;font-size:8pt;color:#555}
@media print{
  html,body{background:#fff!important}
  body>*:not(.bub-druck){display:none!important}
  .bub-druck{position:static;overflow:visible}
  .bub-druck-bar{display:none}
  .bub-druck-seiten{padding:0}
  .bub-druck-seite{margin:0;max-width:none;break-after:page}
  @page{margin:10mm}
}
`;
