import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n';
import { ALBUM_KEY, sanitizeAlbum, type Album } from '../../lib/album';
import { printCertificate } from '../../lib/certificate';
import { levelLabel } from '../../lib/format';
import { motionAllowed } from '../../lib/motionAllowed';
import { passBook } from '../../lib/passes';
import { TROPHIES_KEY } from '../../lib/passRecorder';
import { sanitizeTrophies, type Trophy } from '../../lib/pokale';
import { findGame } from '../../lib/registry';
import { useRewardsHidden } from '../../lib/rewards';
import { storage } from '../../lib/storage';
import { allStickers, countOf, earnedIds, matches, type BookFilter, type Chapter, type Spread, type Sticker } from '../../lib/stickerbook/catalog';
import { currentBook } from '../../lib/stickerbook/collect';
import { firstStickers, pickStickers, splitChapters, splitSpreads } from '../../lib/stickerbook/layout';
import { goalIds, MAX_PINS, openBook, setPin, type StickerState } from '../../lib/stickerbook/state';
import { loadStickerState, saveStickerState } from '../../lib/stickerbook/store';
import { AlbumChapter, ConsoleAlbum, ConsoleCardBacks, ConsoleLevel } from '../pass/PassRewards';
import { StickerArt, tiltOf } from './StickerArt';
import './stickerbook.css';

/*
 * Stickerbuch (Etappe 2): alle Erfolge des Passes in einem Buch. Inhaltsverzeichnis → Kapitel → Doppelseite; vorn die
 * selbst gewählten Ziele. Alles mit Steuerkreuz und A bedienbar (nur Knöpfe und Links). Das Buch zeigt nur dem Kind
 * selbst seine Sticker und ändert keine Stände.
 */

type View = { kind: 'toc' } | { kind: 'chapter'; chapter: string } | { kind: 'page'; chapter: string; page: string } | { kind: 'collections' } | { kind: 'backs' };

/** Zuletzt offene Seite: Wer über „Dorthin“ geht und zurückkommt, landet wieder dort. */
let lastView: View = { kind: 'toc' };
/** Aufgeklappte Bereiche („Noch nicht gespielt“, „Mehr anzeigen“) bleiben beim Blättern offen. */
const unfolded = new Set<string>();

function useFold(id: string): [boolean, () => void] {
  const [, setVersion] = useState(0);
  const open = unfolded.has(id);
  return [
    open,
    () => {
      if (open) unfolded.delete(id);
      else unfolded.add(id);
      setVersion((v) => v + 1);
    },
  ];
}

/** Zugeklappter Bereich: ein Knopf, darunter erst auf Wunsch der Inhalt. */
function Fold({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const [open, toggle] = useFold(id);
  return (
    <section className="kns-sb-fold">
      <KnsButton aria-expanded={open} onClick={toggle}>
        {open ? '▾' : '▸'} {label}
      </KnsButton>
      {open && children}
    </section>
  );
}

const day = (at: number) => new Date(at).toLocaleDateString('de-DE', { dateStyle: 'medium' });
const FILTERS: readonly { id: BookFilter; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'got', label: 'Habe ich' },
  { id: 'missing', label: 'Fehlt mir' },
];
/** So viele neue Sticker zeigt die Einklebe-Seite einzeln. */
const PASTE_MAX = 12;

const progressText = (x: Sticker) => (x.progress ? `${Math.min(x.progress.have, x.progress.need)} von ${x.progress.need}` : null);
const labelOf = (x: Sticker, page: string) => `${page}: ${x.name}, ${x.got ? 'eingeklebt' : 'fehlt noch'}${progressText(x) ? `, ${progressText(x)}` : ''}`;

function Slot({ sticker, page, onOpen, goal = false, caption }: { sticker: Sticker; page: string; onOpen: () => void; goal?: boolean; caption?: string }) {
  return (
    <button type="button" className={`kns-sb-slot${sticker.got ? ' kns-sb-got' : ' kns-sb-open'}${sticker.surprise ? ' kns-sb-surprise' : ''}`} aria-label={labelOf(sticker, page)} onClick={onOpen} data-sticker={sticker.id}>
      <span className="kns-sb-place" style={{ '--tilt': `${sticker.got ? tiltOf(sticker) : 0}deg` } as CSSProperties}>
        <StickerArt art={sticker.art} />
        {sticker.got && sticker.badge && <span className="kns-sb-count">{sticker.badge}</span>}
        {goal && (
          <span className="kns-sb-pin" aria-hidden="true">
            📌
          </span>
        )}
      </span>
      <span className="kns-sb-name">{sticker.name}</span>
      {caption && <span className="kns-sb-sub">{caption}</span>}
      {progressText(sticker) && <span className="kns-sb-sub">{progressText(sticker)}</span>}
    </button>
  );
}

function Bar({ got, total }: { got: number; total: number }) {
  return (
    <span className="kns-sb-bar" aria-hidden="true">
      <span style={{ width: `${total ? Math.round((got / total) * 100) : 0}%` }} />
    </span>
  );
}

export function StickerBook({ start }: { start?: 'collections' }) {
  const rewardsOff = useRewardsHidden();
  const [view, setViewState] = useState<View>(() => (start ? { kind: start } : lastView));
  const [filter, setFilter] = useState<BookFilter>('all');
  const [state, setState] = useState<StickerState>(() => loadStickerState());
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [backfilled, setBackfilled] = useState(0);
  const [fresh, setFresh] = useState<string[]>([]);
  const [album, setAlbum] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const chapters = useMemo(() => {
    void rewardsOff; // Stufen erscheinen und verschwinden mit dem Schalter.
    return currentBook();
  }, [rewardsOff]);
  const byId = useMemo(() => new Map(chapters.flatMap((c) => c.spreads.flatMap((p) => p.stickers.map((x) => [x.id, { sticker: x, chapter: c, spread: p }] as const)))), [chapters]);

  // Beim Öffnen einkleben: genau einmal.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (passBook.activeIsGuest()) return;
    const result = openBook(loadStickerState(), earnedIds(chapters), Date.now());
    saveStickerState(result.state);
    setState(result.state);
    if (rewardsOff) return;
    setBackfilled(result.backfilled);
    setFresh(result.fresh);
  }, [chapters, rewardsOff]);

  const setView = (next: View) => {
    lastView = next;
    setViewState(next);
    setMessage(null);
    // Nach dem Umblättern steht der Fokus oben auf der neuen Seite, auch für Steuerkreuz und Tastatur.
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ block: 'nearest' });
      top.current?.querySelector<HTMLElement>('button, a[href]')?.focus({ preventScroll: true });
    });
  };

  const stillOpen = (id: string) => byId.get(id)?.sticker.got === false;
  const goals = goalIds(state, stillOpen);
  const isGoal = (id: string) => goals.includes(id);
  const pin = (id: string, on: boolean) => {
    const next = setPin(state, id, on, stillOpen, Date.now());
    if (!next) return setMessage(`Du hast schon ${MAX_PINS} Ziele. Löse erst eines davon.`);
    saveStickerState(next);
    setState(next);
    setMessage(on ? 'Gemerkt. Dein Ziel steht jetzt vorn im Buch.' : null);
  };

  const all = allStickers(chapters);
  const total = countOf(all);
  const goalSet = new Set(goals);
  const toc = splitChapters(chapters, goalSet);
  const first = firstStickers(chapters);
  const firstGot = first.filter((x) => x.sticker.got).length;
  const chapter = 'chapter' in view ? chapters.find((c) => c.id === view.chapter) : undefined;
  const spread = view.kind === 'page' ? chapter?.spreads.find((p) => p.id === view.page) : chapter?.spreads.length === 1 ? chapter.spreads[0] : undefined;
  const current: View = 'chapter' in view && !chapter ? { kind: 'toc' } : view;
  const shown = open ? byId.get(open) : undefined;

  const filterRow = (
    <div className="kns-sb-filter" role="group" aria-label="Sticker filtern">
      {FILTERS.map((f) => (
        <KnsButton key={f.id} aria-pressed={filter === f.id} variant={filter === f.id ? 'primary' : 'secondary'} onClick={() => setFilter(f.id)}>
          {f.label}
        </KnsButton>
      ))}
    </div>
  );

  const back = (to: View, label: string) => (
    <KnsButton className="kns-sb-back" onClick={() => setView(to)}>
      ‹ {label}
    </KnsButton>
  );

  return (
    <div className="kns-sb" ref={top}>
      {current.kind === 'toc' && (
        <div className="kns-sb-book">
          <header className="kns-sb-cover">
            <h2 className="kns-title">📖 Mein Stickerbuch</h2>
            <p>{total.got === 0 ? 'Noch klebt nichts. Hol dir deinen ersten Sticker!' : `${total.got} Sticker eingeklebt`}</p>
          </header>
          {passBook.activeIsGuest() && <KnsBanner tone="info">Als Gast wird nichts eingeklebt.</KnsBanner>}
          {backfilled > 0 && (
            <KnsBanner tone="info" onClose={() => setBackfilled(0)} title={`${backfilled} Sticker ${backfilled === 1 ? 'ist' : 'sind'} schon eingeklebt.`} />
          )}
          {goals.length > 0 && (
            <section className="kns-sb-goals" aria-label="Meine Ziele">
              <h3>📌 Meine Ziele</h3>
              <div className="kns-sb-grid">
                {goals.map((id) => {
                  const { sticker, spread: page } = byId.get(id)!;
                  return <Slot key={id} sticker={sticker} page={page.title} caption={page.title} goal onOpen={() => setOpen(id)} />;
                })}
              </div>
            </section>
          )}
          {firstGot < first.length && (
            <section className="kns-sb-first" aria-label="Deine ersten Sticker">
              <h3>⭐ Deine ersten Sticker</h3>
              <p className="kns-sb-hint">
                {firstGot} von {first.length}. Tippe auf einen Sticker, dann siehst du, wie du ihn bekommst.
              </p>
              <div className="kns-sb-grid">
                {first.map(({ sticker, spread: page }) => (
                  <Slot key={sticker.id} sticker={sticker} page={page.title} caption={sticker.id.startsWith('g:') || sticker.id.startsWith('a:') ? page.title : undefined} goal={isGoal(sticker.id)} onOpen={() => setOpen(sticker.id)} />
                ))}
              </div>
            </section>
          )}
          <nav aria-label="Inhaltsverzeichnis" className="kns-sb-nav">
            {toc.started.length > 0 && (
              <>
                <h3>Meine Kapitel</h3>
                <Chapters chapters={toc.started} goals={goalSet} onOpen={(id) => setView({ kind: 'chapter', chapter: id })} />
              </>
            )}
            {[
              { id: 'games', label: 'Noch nicht gespielt', list: toc.rest.filter((c) => c.id.startsWith('spiele-')) },
              { id: 'other', label: 'Noch mehr zu entdecken', list: toc.rest.filter((c) => !c.id.startsWith('spiele-')) },
            ].map(
              (group) =>
                group.list.length > 0 && (
                  <Fold key={group.id} id={`toc-${group.id}`} label={group.label}>
                    <Chapters chapters={group.list} goals={goalSet} onOpen={(id) => setView({ kind: 'chapter', chapter: id })} />
                  </Fold>
                ),
            )}
          </nav>
          <div className="kns-sb-extras">
            <KnsButton onClick={() => setView({ kind: 'collections' })}>🖼️ Meine Sammlungen</KnsButton>
            <KnsButton onClick={() => setView({ kind: 'backs' })}>🃏 Kartenrücken wählen</KnsButton>
          </div>
        </div>
      )}
      {current.kind === 'toc' && <ConsoleLevel />}

      {chapter && !spread && (
        <div className="kns-sb-book">
          {back({ kind: 'toc' }, 'Inhalt')}
          <header className="kns-sb-head">
            <h2 className="kns-title">
              {chapter.icon} {chapter.title}
            </h2>
            <ChapterCount chapter={chapter} goals={goalSet} />
          </header>
          {filterRow}
          <PageIndex chapter={chapter} goals={goalSet} filter={filter} onOpen={(page) => setView({ kind: 'page', chapter: chapter.id, page })} />
        </div>
      )}

      {chapter && spread && (
        <Page
          chapter={chapter}
          spread={spread}
          filter={filter}
          filterRow={filterRow}
          back={chapter.spreads.length > 1 ? back({ kind: 'chapter', chapter: chapter.id }, chapter.title) : back({ kind: 'toc' }, 'Inhalt')}
          onTurn={(page) => setView({ kind: 'page', chapter: chapter.id, page })}
          onOpen={setOpen}
          goals={goalSet}
        />
      )}

      {current.kind === 'collections' && (
        <>
          {back({ kind: 'toc' }, 'Stickerbuch')}
          <ConsoleAlbum />
        </>
      )}
      {current.kind === 'backs' && (
        <>
          {back({ kind: 'toc' }, 'Stickerbuch')}
          <ConsoleCardBacks />
        </>
      )}

      {shown &&
        createPortal(
          <Detail
            sticker={shown.sticker}
            page={shown.spread.title}
            where={shown.chapter.title}
            goal={isGoal(shown.sticker.id)}
            message={message}
            onPin={(on) => pin(shown.sticker.id, on)}
            onAlbum={(id) => setAlbum(id)}
            onClose={() => {
              const id = shown.sticker.id;
              setOpen(null);
              setMessage(null);
              // Zurück auf den Platz, von dem man kam (Steuerkreuz und Tastatur).
              // Ist er nach „Ziel lösen“ nicht mehr zu sehen, steht der Fokus oben auf der Seite.
              requestAnimationFrame(() => (top.current?.querySelector<HTMLElement>(`[data-sticker="${id}"]`) ?? top.current?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true }));
            }}
          />,
          document.body,
        )}
      {album && createPortal(<AlbumChapter gameId={album} album={loadAlbum()} onClose={() => setAlbum(null)} />, document.body)}
      {fresh.length > 0 && createPortal(<Pasting stickers={fresh.flatMap((id) => byId.get(id) ?? [])} onDone={() => setFresh([])} />, document.body)}
    </div>
  );
}

/** „x von y“ nur über die begonnenen Seiten, sonst wirkt ein großes Kapitel unschaffbar. */
function startedCount(chapter: Chapter, goals: ReadonlySet<string>) {
  const { started } = splitSpreads(chapter, goals);
  return countOf(started.flatMap((p) => p.stickers));
}

function ChapterCount({ chapter, goals }: { chapter: Chapter; goals: ReadonlySet<string> }) {
  const count = startedCount(chapter, goals);
  if (count.total === 0) return <p>Hier hast du noch nicht angefangen.</p>;
  return (
    <p>
      {count.got} von {count.total} eingeklebt
    </p>
  );
}

function Chapters({ chapters, goals, onOpen }: { chapters: readonly Chapter[]; goals: ReadonlySet<string>; onOpen: (id: string) => void }) {
  return (
    <ul className="kns-sb-toc">
      {chapters.map((c) => {
        const count = startedCount(c, goals);
        return (
          <li key={c.id}>
            <button type="button" className="kns-sb-entry" onClick={() => onOpen(c.id)}>
              <span className="kns-sb-entry-icon" aria-hidden="true">
                {c.icon}
              </span>
              <span className="kns-sb-entry-text">
                <span className="kns-sb-entry-title">{c.title}</span>
                {count.total > 0 && <Bar got={count.got} total={count.total} />}
              </span>
              {count.total > 0 && (
                <span className="kns-sb-entry-count">
                  {count.got} von {count.total}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PageList({ pages, onOpen }: { pages: readonly Spread[]; onOpen: (page: string) => void }) {
  return (
    <ul className="kns-sb-pages">
      {pages.map((page) => {
        const count = countOf(page.stickers);
        return (
          <li key={page.id}>
            <button type="button" className="kns-sb-tab" onClick={() => onOpen(page.id)} data-page={page.id}>
              <StickerArt art={page.art} size="s" />
              <span className="kns-sb-entry-text">
                <span className="kns-sb-entry-title">{page.title}</span>
                {count.got > 0 && (
                  <span className="kns-sb-sub">
                    {count.got} von {count.total}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PageIndex({ chapter, goals, filter, onOpen }: { chapter: Chapter; goals: ReadonlySet<string>; filter: BookFilter; onOpen: (page: string) => void }) {
  const split = splitSpreads(chapter, goals);
  const fits = (p: Spread) => p.stickers.some((x) => matches(x, filter));
  const started = split.started.filter(fits);
  const rest = split.rest.filter(fits);
  if (started.length === 0 && rest.length === 0) return <p className="kns-sb-hint">{filter === 'got' ? 'Hier klebt noch nichts.' : 'Hier fehlt dir nichts mehr.'}</p>;
  const label = chapter.id.startsWith('spiele-') ? 'Noch nicht gespielt' : 'Noch nicht begonnen';
  // Ganz neues Kapitel: die Seiten gleich zeigen, man ist ja schon bewusst hierher gegangen.
  if (split.started.length === 0)
    return (
      <>
        <h3>{label}</h3>
        <PageList pages={rest} onOpen={onOpen} />
      </>
    );
  return (
    <>
      <PageList pages={started} onOpen={onOpen} />
      {rest.length > 0 && (
        <Fold id={`chapter-${chapter.id}`} label={label}>
          <PageList pages={rest} onOpen={onOpen} />
        </Fold>
      )}
    </>
  );
}

function Page({ chapter, spread, filter, filterRow, back, onTurn, onOpen, goals }: { chapter: Chapter; spread: Spread; filter: BookFilter; filterRow: ReactNode; back: ReactNode; onTurn: (page: string) => void; onOpen: (id: string) => void; goals: ReadonlySet<string> }) {
  // Geblättert wird nur unter seinesgleichen: begonnene Seiten oder die übrigen.
  const split = splitSpreads(chapter, goals);
  const pages = split.started.includes(spread) ? split.started : split.rest;
  const index = pages.indexOf(spread);
  const count = countOf(spread.stickers);
  const [expanded, toggle] = useFold(`page-${spread.id}`);
  const { shown: list, hidden } = pickStickers(spread.stickers, filter, goals, expanded);
  // Doppelseite: links die erste, rechts die zweite Hälfte.
  const half = Math.ceil(list.length / 2);
  return (
    <div className="kns-sb-book">
      {back}
      <header className="kns-sb-head">
        <StickerArt art={spread.art} size="s" />
        <div>
          <h2 className="kns-title">{spread.title}</h2>
          <p>
            {chapter.title} · {count.got} von {count.total}
          </p>
        </div>
      </header>
      {filterRow}
      {list.length === 0 ? (
        <p className="kns-sb-hint">{filter === 'got' ? 'Auf dieser Seite klebt noch nichts.' : 'Diese Seite ist voll. Toll!'}</p>
      ) : (
        <div className="kns-sb-spread">
          {[list.slice(0, half), list.slice(half)].map((side, i) => (
            <div key={i} className="kns-sb-leaf">
              {side.map((x) => (
                <Slot key={x.id} sticker={x} page={spread.title} goal={goals.has(x.id)} onOpen={() => onOpen(x.id)} />
              ))}
            </div>
          ))}
        </div>
      )}
      {hidden > 0 && (
        <KnsButton className="kns-sb-back" aria-expanded={expanded} onClick={toggle}>
          {expanded ? 'Weniger anzeigen' : 'Mehr anzeigen'}
        </KnsButton>
      )}
      {pages.length > 1 && (
        <div className="kns-sb-turn">
          <KnsButton disabled={index <= 0} onClick={() => onTurn(pages[index - 1]!.id)}>
            ‹ Zurückblättern
          </KnsButton>
          <span>
            Seite {index + 1} von {pages.length}
          </span>
          <KnsButton disabled={index >= pages.length - 1} onClick={() => onTurn(pages[index + 1]!.id)}>
            Weiterblättern ›
          </KnsButton>
        </div>
      )}
    </div>
  );
}

function loadList<T>(key: string, sanitize: (value: unknown) => T): T {
  try {
    return sanitize(JSON.parse(window.localStorage.getItem(key) ?? 'null'));
  } catch {
    return sanitize(null);
  }
}
const loadAlbum = (): Album => loadList(ALBUM_KEY, sanitizeAlbum);

/** Fenster zu einem Sticker: wie man ihn bekommt, „Dorthin“, „Als Ziel merken“; beim Pokal die letzten Siege. */
function Detail({ sticker, page, where, goal, message, onPin, onAlbum, onClose }: { sticker: Sticker; page: string; where: string; goal: boolean; message: string | null; onPin: (on: boolean) => void; onAlbum: (chapter: string) => void; onClose: () => void }) {
  const trophies: Trophy[] = sticker.trophiesOf ? loadList(TROPHIES_KEY, sanitizeTrophies).filter((x) => x.gameId === sticker.trophiesOf) : [];
  const gameName = sticker.trophiesOf ? (findGame(sticker.trophiesOf)?.name ?? page) : page;
  return (
    <KnsDialog
      title={sticker.name}
      size="m"
      onClose={onClose}
      actions={
        <>
          {sticker.href && (
            <a className="kns-button kns-button-primary" href={sticker.href}>
              Dorthin
            </a>
          )}
          {!sticker.got && !sticker.surprise && (
            <KnsButton aria-pressed={goal} onClick={() => onPin(!goal)}>
              📌 {goal ? 'Ziel lösen' : 'Als Ziel merken'}
            </KnsButton>
          )}
          {sticker.albumChapter && <KnsButton onClick={() => onAlbum(sticker.albumChapter!)}>Sammlung ansehen</KnsButton>}
        </>
      }
    >
      <div className={`kns-sb-detail ${sticker.got ? 'kns-sb-got' : 'kns-sb-open'}`}>
        <StickerArt art={sticker.art} size="l" />
        <p className="kns-sb-where">
          {where} · {page}
        </p>
        <p className="kns-sb-how">{sticker.how}</p>
        <p className="kns-sb-state">
          {sticker.got ? `✓ Eingeklebt${sticker.at ? ` · ${day(sticker.at)}` : ''}` : progressText(sticker) ? `Fehlt noch: ${progressText(sticker)}` : 'Fehlt noch'}
          {sticker.got && sticker.badge ? ` · ${sticker.badge}` : ''}
        </p>
        {message && <p role="status">{message}</p>}
      </div>
      {trophies.length > 0 && (
        <KnsSection title="Meine letzten Siege">
          {trophies.map((trophy) => {
            const text = [day(trophy.at), t(`pass.chronik.mode.${trophy.mode}`), trophy.level ? levelLabel(trophy.level) : '', trophy.opponents.length > 0 ? t('pass.trophy.against', { names: trophy.opponents.join(', ') }) : ''].filter(Boolean).join(' · ');
            return trophy.cert ? (
              <KnsActionRow key={trophy.id} label={text} action={`📜 ${t('pass.trophy.certificate')}`} onAction={() => printCertificate(trophy, gameName, storage.loadProfile()?.name ?? '')} />
            ) : (
              <KnsInfoRow key={trophy.id} label={text} value="🏆" />
            );
          })}
        </KnsSection>
      )}
    </KnsDialog>
  );
}

/** Die Einklebe-Seite: neue Sticker landen nacheinander im Buch; jederzeit zu überspringen. */
function Pasting({ stickers, onDone }: { stickers: { sticker: Sticker; spread: Spread }[]; onDone: () => void }) {
  const [moving] = useState(() => motionAllowed());
  if (stickers.length === 0) return null;
  return (
    <KnsDialog title={stickers.length === 1 ? 'Ein neuer Sticker!' : `${stickers.length} neue Sticker!`} size="l" onClose={onDone} actions={<KnsButton variant="primary" onClick={onDone}>Weiter zum Buch</KnsButton>}>
      <div className={`kns-sb-paste${moving ? ' kns-sb-moving' : ''}`}>
        <ul>
          {stickers.slice(0, PASTE_MAX).map(({ sticker, spread }, i) => (
            <li key={sticker.id} style={{ '--i': i, '--tilt': `${tiltOf(sticker)}deg` } as CSSProperties}>
              <span className="kns-sb-place">
                <StickerArt art={sticker.art} />
              </span>
              <span className="kns-sb-name">{sticker.name}</span>
              <span className="kns-sb-sub">{spread.title}</span>
            </li>
          ))}
        </ul>
        {stickers.length > PASTE_MAX && <p>Und {stickers.length - PASTE_MAX} weitere kleben schon auf ihren Seiten.</p>}
      </div>
    </KnsDialog>
  );
}
