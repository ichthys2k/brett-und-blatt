import { Icon, KnsButton } from '@brett-und-blatt/ui';
import type { StoryWord } from '@brett-und-blatt/quests';
import { t } from '../../i18n';
import { sprichEnglisch } from '../../lib/questSound';

const K = '#2b2233';

/** Die Wortbilder, selbst gezeichnet (40 × 40): So sehen sie auf jedem Gerät gleich aus. */
const BILDER: Readonly<Record<string, string>> = {
  glocke: `<path d="M20 5c-7 0-10 6-10 13v8l-4 5h28l-4-5v-8c0-7-3-13-10-13z" fill="#f0b429"/><circle cx="20" cy="34" r="3" fill="#7a4a24"/>`,
  bruecke: `<path d="M2 14h36v18h-6c0-7-5-11-12-11S8 25 8 32H2z" fill="#c9bfae"/><path d="M2 35q5-4 9 0t9 0t9 0t9 0" fill="none" stroke="#2b7bbd"/>`,
  turm: `<path d="M11 38V15h18v23z" fill="#c9bfae"/><path d="M8 16 20 2l12 14z" fill="#b23a48"/><circle cx="20" cy="22" r="3.5" fill="#fff8e6"/><path d="M16 38v-6a4 4 0 0 1 8 0v6z" fill="#7a4a24"/>`,
  links: `<path d="M3 17 17 4v7h9a10 10 0 0 1 10 10v15H24V23H17v7z" fill="#3f9d4a"/>`,
  rechts: `<path d="M37 17 23 4v7h-9A10 10 0 0 0 4 21v15h12V23h7v7z" fill="#3f9d4a"/>`,
  geradeaus: `<path d="M20 2 34 18h-8v20H14V18H6z" fill="#3f9d4a"/>`,
  sonne: `<circle cx="20" cy="20" r="9" fill="#f0b429"/><path d="M20 2v6M20 32v6M2 20h6M32 20h6M7 7l4 4M29 29l4 4M7 33l4-4M29 11l4-4" fill="none"/>`,
  kalt: `<path d="M20 3v34M5 11.5l30 17M5 28.5l30-17M15 5l5 5 5-5M15 35l5-5 5 5" fill="none" stroke="#2b7bbd"/>`,
  essen: `<path d="M4 30 20 8l16 22z" fill="#e8c27a"/><path d="M5 30h30v5H5z" fill="#3f9d4a"/><path d="M4 35h32v3H4z" fill="#e8c27a"/>`,
  handschuhe: `<path d="M11 38V26L5 18c-2-4 2-6 5-3l3 4V7c0-4 6-4 6 0V5c0-4 6-4 6 0v3c0-3 6-3 6 1v18l-4 6v5z" fill="#b23a48"/>`,
  schuhe: `<path d="M9 5h13v15c5 3 15 4 15 11v3H6z" fill="#9a6234"/><path d="M5 34h33v4H5z" fill="#2b2233"/><path d="M15 12h7M15 17h7" fill="none" stroke="#fff8e6"/>`,
  jacke: `<path d="M14 4h12l12 9-4 8-4-2v19H10V19l-4 2-4-8z" fill="#e0771f"/><path d="M20 8v30" fill="none"/>`,
};

/** Bild eines Worts: eine Zeichnung aus `BILDER` oder eine Uhr (`uhr:2:15`). */
export function WordPicture({ picture }: { picture: string }) {
  if (BILDER[picture] !== undefined)
    return <svg className="kns-word-picture" viewBox="0 0 40 40" aria-hidden="true" stroke={K} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" dangerouslySetInnerHTML={{ __html: BILDER[picture] }} />;
  const uhr = /^uhr:(\d+):(\d+)$/.exec(picture);
  if (!uhr) return null;
  const [h, m] = [Number(uhr[1]), Number(uhr[2])];
  const zeiger = (anteil: number, laenge: number) => ({ x2: 20 + laenge * Math.sin(anteil * 2 * Math.PI), y2: 20 - laenge * Math.cos(anteil * 2 * Math.PI) });
  return (
    <svg className="kns-word-picture" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#fff8e6" stroke="#2b2233" strokeWidth="2.5" />
      {[0, 1, 2, 3].map((q) => {
        const p = zeiger(q / 4, 15);
        return <circle key={q} cx={p.x2} cy={p.y2} r="1.4" fill="#2b2233" />;
      })}
      <line x1="20" y1="20" {...zeiger((h + m / 60) / 12, 9)} stroke="#2b2233" strokeWidth="3" strokeLinecap="round" />
      <line x1="20" y1="20" {...zeiger(m / 60, 14)} stroke="#b23a48" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Die Wörter einmal kennenlernen: Bild, englisches Wort, Bedeutung; antippen liest das Wort englisch vor. */
export function WordCards({ words, onDone }: { words: readonly StoryWord[]; onDone: () => void }) {
  return (
    <div className="kns-words">
      <div className="kns-words-head">
        <p className="kns-story-prompt">{t('story.words')}</p>
        <KnsButton variant="primary" size="l" onClick={onDone}>
          {t('story.wordsDone')} ›
        </KnsButton>
      </div>
      <div className="kns-words-grid">
        {words.map((w) => (
          <KnsButton key={w.en} className="kns-word" onClick={() => sprichEnglisch(w.en)}>
            <WordPicture picture={w.picture} />
            <strong lang="en">{w.en}</strong>
            <span>
              {w.de} <Icon name="lautsprecher" />
            </span>
          </KnsButton>
        ))}
      </div>
    </div>
  );
}
