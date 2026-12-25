import type { AlbumItem } from '@brett-und-blatt/ui';
import { GameCard, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsToggleRow, PlayerCrest } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { useLevelTitle } from '../../components/LevelPanel';
import { t } from '../../i18n';
import { ALBUM_GAMES, ALBUM_KEY, foundCount, sanitizeAlbum, type Album } from '../../lib/album';
import { formKey, formOf, formPointsText, levelStats, ratingOf, winRate } from '../../lib/botRating';
import { CARD_BACK_CATALOG, currentUnlockState, setActiveCardBack, useActiveCardBack } from '../../lib/cardBacks';
import { printCertificate } from '../../lib/certificate';
import { loadBook } from '../../lib/chronikStore';
import { crestUrl } from '../../lib/crest';
import { useActiveLook } from '../../lib/look';
import { useCrest } from '../../lib/crestStore';
import { levelLabel } from '../../lib/format';
import { loadLearnBook } from '../../lib/learnStore';
import { totals } from '../../lib/partiebuch';
import { passBook } from '../../lib/passes';
import { TROPHIES_KEY } from '../../lib/passRecorder';
import { sanitizeTrophies, shelves } from '../../lib/pokale';
import { findGame, games, loadGame } from '../../lib/registry';
import { currentProgress, setRewardsHidden, useRewardsHidden } from '../../lib/rewards';
import { tileArtUrl } from '../GameTile';
import { categoryStamp, learnStampDescription, learnStamps, STAMP_ICON, stampCount, stampDescription, stampsFor } from '../../lib/stamps';
import { storage } from '../../lib/storage';
import { levelOf, LEVELS, nextLevelGaps } from '../../lib/stufen';
import { CategoryIcon } from '../../components/CategoryIcon';
import { CATEGORIES } from '../../lib/rubriken';
import { ConsoleCrest } from './ConsoleCrest';
import { ConsoleFigure } from './ConsoleFigure';
import { hasFigure, useFigure } from '../../lib/figureStore';
import { PlayerFigure } from '@brett-und-blatt/ui';
import { ACHIEVEMENTS, CRIB_FIGURES, RESIDENTS, TREATS, stampOverview } from '@brett-und-blatt/brezelbach';
import { loadBrezelbach } from '../../lib/brezelbachStore';
import { useHomeNotes } from '../../lib/homeNotes';
import { NOTE_STAMP_ICON, type NoteStamp } from '@brett-und-blatt/online';
import { festAlbumItems } from '../../lib/brezelbachAlbum';
import { stammtischAlbumItems } from '../../lib/stammtischAlbum';
import { ALBUM_CHAPTER_STAMMTISCH } from '@brett-und-blatt/ui';

/** Album-Kapitel der Bewohner von Brezelbach (#836). */
const BREZELBACH_CHAPTER = 'brezelbach';
import { ConsoleLoading } from '../ConsoleState';

/*
 * Belohnungen des Passes in der Konsole (#644, Nachbau nach „kompletter Neubau“): Deckblatt mit Wappen, Stufe,
 * Stempel, Pokale, Album, Kartenrücken und Bot-Wertung aus `Kns…`-Teilen statt `StampBook`, `LevelPanel`,
 * `TrophyCabinet`, `AlbumBook`, `CardBackPicker` und `BotRating` der klassischen Seite. Die Daten kommen aus
 * denselben `lib/`-Modulen.
 */

const day = (at: number | null) => (at ? new Date(at).toLocaleDateString('de-DE', { dateStyle: 'medium' }) : null);

/** Lob von zu Hause (#1578): Stempel und Worte aus dem Familienrat, die der Briefkasten gebracht hat. Ohne Lob unsichtbar. */
function HomeNotesSection({ onExplain }: { onExplain: (e: { title: string; text: string }) => void }) {
  const notes = useHomeNotes();
  if (notes.length === 0) return null;
  const stamped = notes.filter((n) => n.stamp);
  const words = notes.filter((n) => n.text);
  return (
    <KnsSection title="💌 Lob von zu Hause" hint={`${notes.length} ${notes.length === 1 ? 'Lob' : 'Lobe'} aus dem Familienrat`}>
      {stamped.length > 0 && (
        <div className="kns-stamp-row">
          {stamped.map((n) => {
            const text = `${n.text || 'Ein Stempel von zu Hause'} (${day(n.at) ?? 'ohne Datum'})`;
            return (
              <button key={n.id} type="button" className="kns-stamp kns-stamp-l" aria-pressed={true} aria-label={text} onClick={() => onExplain({ title: '💌 Lob von zu Hause', text })}>
                <span aria-hidden="true">{NOTE_STAMP_ICON[n.stamp as NoteStamp] ?? '💌'}</span>
              </button>
            );
          })}
        </div>
      )}
      {words.length > 0 && (
        <KnsList>
          {words.slice(0, 30).map((n) => (
            <KnsListItem key={n.id} title={`„${n.text}“`} trailing={day(n.at) ?? ''} label={`Lob: ${n.text}, ${day(n.at) ?? ''}`} />
          ))}
        </KnsList>
      )}
    </KnsSection>
  );
}

/** Deckblatt, Stufe, Lernstempel und Stempelseiten je Rubrik. */
export function ConsoleStamps() {
  const look = useActiveLook();
  const crest = useCrest();
  const [designing, setDesigning] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const figure = useFigure();
  const [explained, setExplained] = useState<{ title: string; text: string } | null>(null);
  const book = loadBook();
  const profile = storage.loadProfile();
  const name = profile?.name || t('pass.cover.noName');
  const known = new Map(games.map((game) => [game.id, game]));
  const pages = CATEGORIES.map((category) => ({ category, list: category.gameIds.flatMap((id) => known.get(id) ?? []) }));
  const allIds = pages.flatMap((page) => page.list.map((game) => game.id));
  const sum = totals(book);
  const learn = learnStamps(loadLearnBook().days);
  const levelTitle = useLevelTitle();
  return (
    <>
      <section className="kns-pass-cover" aria-label={t('pass.cover.title')}>
        <PlayerCrest spec={crest} size={112} label={t('crest.of', { name })} />
        {hasFigure() && <PlayerFigure spec={figure} view="all" size={112} clip="stehen" idle label={t('figure.of', { name })} />}
        <div className="kns-pass-cover-text">
          <h2 className="kns-title">{name}</h2>
          {levelTitle && <p className="kns-pass-cover-level">{levelTitle}</p>}
          <p className="kns-row-hint">{t('pass.cover.numbers', { stamps: stampCount(book, allIds), played: sum.played, won: sum.won })}</p>
          <KnsButton onClick={() => setDesigning(!designing)} aria-expanded={designing}>
            🛡️ {t('crest.change')}
          </KnsButton>
          <KnsButton onClick={() => setPreviewing(!previewing)} aria-expanded={previewing}>🧊 {t('figure.showroom')}</KnsButton>
        </div>
      </section>
      {designing && <ConsoleCrest name={name} onClose={() => setDesigning(false)} />}
      {previewing && <ConsoleFigure name={name} onClose={() => setPreviewing(false)} />}
      <ConsoleLevel />
      <KnsSection title={`📚 ${t('console.pass.learnStamps')}`} hint={t('console.pass.learnStampsHint')}>
        <div className="kns-stamp-row">
          {learn.map((stamp) => (
            <button key={stamp.days} type="button" className="kns-stamp kns-stamp-l" aria-pressed={stamp.earned} aria-label={learnStampDescription(stamp)} onClick={() => setExplained({ title: '📚', text: learnStampDescription(stamp) })}>
              <span aria-hidden="true">{stamp.icon}</span>
            </button>
          ))}
        </div>
      </KnsSection>
      {/* Brezelbach (#837): Erfolge als Stempel neben denen der Spiele. */}
      {(() => {
        const village = loadBrezelbach();
        const overview = stampOverview(village);
        const got = overview.groups.reduce((n, g) => n + g.earned.length, 0);
        const shown = overview.groups.flatMap((g) => [...g.earned.map((a) => ({ a, earned: true })), ...g.open.map((a) => ({ a, earned: false }))]);
        return (
          <KnsSection title="✴ Mutschelland" hint={`${got} von ${ACHIEVEMENTS.length} Stempeln`}>
            <div className="kns-stamp-row">
              {shown.map(({ a, earned }) => {
                const text = `${a.name}: ${a.text}${earned ? '' : ' (noch offen)'}`;
                return (
                  <button key={a.id} type="button" className="kns-stamp kns-stamp-l" aria-pressed={earned} aria-label={text} onClick={() => setExplained({ title: '✴ Mutschelland', text })}>
                    <span aria-hidden="true">{earned ? a.icon : '?'}</span>
                  </button>
                );
              })}
            </div>
            {overview.hiddenCount > 0 && <p className="kns-row-hint">Noch {overview.hiddenCount} weitere Stempel warten.</p>}
          </KnsSection>
        );
      })()}
      <HomeNotesSection onExplain={setExplained} />
      {pages.map(({ category, list }) => {
        const banner = categoryStamp(book, list.map((game) => game.id));
        return (
          <KnsSection
            key={category.id}
            title={<><CategoryIcon id={category.id} icon={category.icon} /> {category.title}</>}
            hint={banner.earned ? `✅ ${t('pass.stamps.categoryDone')}${banner.at ? ` · ${day(banner.at)}` : ''}` : t('pass.stamps.categoryProgress', { played: banner.played, total: banner.total })}
          >
            {list.map((game) => {
              const stamps = stampsFor(book, game.id);
              const earned = stamps.filter((stamp) => stamp.earned).length;
              const art = tileArtUrl(look, game.id) ?? crestUrl(game.id);
              return (
                <div key={game.id} className="kns-row kns-stamp-game">
                  <span className={`kns-stamp-crest${earned === 0 ? ' kns-stamp-none' : ''}`} aria-hidden="true">
                    {art ? <img src={art} alt="" loading="lazy" /> : game.emoji}
                  </span>
                  <span className="kns-row-text">
                    <span className="kns-row-label">{game.name}</span>
                  </span>
                  <span className="kns-row-control kns-stamp-row">
                    {stamps.map((stamp) => {
                      const text = stampDescription(stamp, day(stamp.at), t('pass.stamps.open'));
                      return (
                        <button key={stamp.kind} type="button" className="kns-stamp" aria-pressed={stamp.earned} aria-label={`${game.name}: ${text}`} onClick={() => setExplained({ title: game.name, text })}>
                          <span aria-hidden="true">{STAMP_ICON[stamp.kind]}</span>
                        </button>
                      );
                    })}
                  </span>
                </div>
              );
            })}
          </KnsSection>
        );
      })}
      {explained && (
        <KnsDialog title={explained.title} size="s" onClose={() => setExplained(null)}>
          <p className="kns-online-text">{explained.text}</p>
        </KnsDialog>
      )}
    </>
  );
}

/** Stufe und Titel; was bis zur nächsten Stufe fehlt; „Belohnungen nicht anzeigen“. */
function ConsoleLevel() {
  const hidden = useRewardsHidden();
  if (passBook.activeIsGuest()) return <KnsSection title={t('pass.level.title')} hint={t('pass.level.guest')}>{null}</KnsSection>;
  const progress = currentProgress();
  const level = levelOf(progress);
  const next = nextLevelGaps(progress);
  const open = next ? next.gaps.filter((gap) => !gap.done) : [];
  return (
    <KnsSection
      title={`${t('pass.level.title')}${hidden ? '' : `: ${level.title}`}`}
      hint={hidden ? t('pass.level.hidden') : `Stufe ${level.rank} von ${LEVELS.length - 1}: ${level.title}. ${next ? `Noch ${open.length} ${open.length === 1 ? 'Schritt' : 'Schritte'} bis ${next.level.title}.` : t('pass.level.top')}`}
    >
      {!hidden &&
        next?.gaps.map((gap) => (
          <div key={gap.label} className="kns-row kns-level-gap">
            <span className="kns-row-text">
              <span className="kns-row-label">
                {gap.done ? '✓ ' : '○ '}
                {gap.label}
              </span>
              <span className="kns-row-hint">{gap.done ? 'geschafft' : `${Math.min(gap.have, gap.min)} von ${gap.min}, ${gap.text}`}</span>
            </span>
            <span className="kns-level-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.round((gap.have / gap.min) * 100))}%` }} />
            </span>
          </div>
        ))}
      <KnsToggleRow label={t('pass.level.hide')} checked={hidden} onChange={setRewardsHidden} />
    </KnsSection>
  );
}

function loadTrophies() {
  try {
    return sanitizeTrophies(JSON.parse(window.localStorage.getItem(TROPHIES_KEY) ?? 'null'));
  } catch {
    return [];
  }
}

/** Pokalschrank: je Spiel ein Fach; A öffnet die letzten Pokale mit Urkunden. */
export function ConsoleTrophies() {
  const look = useActiveLook();
  const [open, setOpen] = useState<string | null>(null);
  const list = shelves(loadBook(), loadTrophies());
  const total = list.reduce((sum, shelf) => sum + shelf.wins, 0);
  const player = storage.loadProfile()?.name ?? '';
  const shelf = list.find((entry) => entry.gameId === open);
  const shelfName = (gameId: string) => findGame(gameId)?.name ?? gameId;
  return (
    <KnsSection title={`🏆 ${t('pass.trophy.title')}`} hint={list.length === 0 ? t('pass.trophy.intro') : `${t('pass.trophy.intro')} ${t('pass.trophy.total', { n: total })}`}>
      {list.length === 0 ? (
        <KnsEmpty icon="🏆" title={t('pass.trophy.empty')} />
      ) : (
        <div className="kns-tournament-list">
          <KnsList>
            {list.map((entry) => {
              const art = tileArtUrl(look, entry.gameId) ?? crestUrl(entry.gameId);
              return (
                <KnsListItem
                  key={entry.gameId}
                  leading={art ? <img className="kns-shelf-crest" src={art} alt="" loading="lazy" /> : (findGame(entry.gameId)?.emoji ?? '🎲')}
                  title={shelfName(entry.gameId)}
                  trailing={`🏆 × ${entry.wins}`}
                  label={`${shelfName(entry.gameId)}: ${t('pass.trophy.total', { n: entry.wins })}`}
                  onActivate={() => setOpen(entry.gameId)}
                />
              );
            })}
          </KnsList>
        </div>
      )}
      {shelf && (
        <KnsDialog title={`🏆 ${shelfName(shelf.gameId)}`} size="m" onClose={() => setOpen(null)}>
          <KnsSection hint={shelf.wins > shelf.trophies.length ? t('pass.trophy.older') : undefined}>
            {shelf.trophies.map((trophy) => {
              const text = [day(trophy.at), t(`pass.chronik.mode.${trophy.mode}`), trophy.level ? levelLabel(trophy.level) : '', trophy.opponents.length > 0 ? t('pass.trophy.against', { names: trophy.opponents.join(', ') }) : ''].filter(Boolean).join(' · ');
              return trophy.cert ? (
                <KnsActionRow key={trophy.id} label={text} action={`📜 ${t('pass.trophy.certificate')}`} onAction={() => printCertificate(trophy, shelfName(shelf.gameId), player)} />
              ) : (
                <KnsInfoRow key={trophy.id} label={text} value="🏆" />
              );
            })}
          </KnsSection>
        </KnsDialog>
      )}
    </KnsSection>
  );
}

function loadAlbum(): Album {
  try {
    return sanitizeAlbum(JSON.parse(window.localStorage.getItem(ALBUM_KEY) ?? 'null'));
  } catch {
    return {};
  }
}

/** Sammelalbum: je Spiel ein Kapitel; A öffnet es (der Katalog wird erst dann nachgeladen). */
export function ConsoleAlbum() {
  const album = loadAlbum();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <KnsSection title={`📖 ${t('album.title')}`} hint={t('album.intro')}>
      <div className="kns-tournament-list">
        <KnsList>
          {[...ALBUM_GAMES, BREZELBACH_CHAPTER, ALBUM_CHAPTER_STAMMTISCH].map((id) => {
            const info = id === BREZELBACH_CHAPTER ? { emoji: '✴', name: 'Mutschelland' } : id === ALBUM_CHAPTER_STAMMTISCH ? { emoji: '🕯️', name: 'Märchenstammtisch' } : findGame(id);
            const chapter = album[id];
            const found = foundCount(album, id);
            return (
              <KnsListItem
                key={id}
                leading={info?.emoji ?? '📖'}
                title={info?.name ?? id}
                meta={chapter ? (chapter.total > 0 ? t('album.of', { found, total: chapter.total }) : t('album.foundOnly', { found })) : t('album.never')}
                trailing="›"
                onActivate={() => setOpen(id)}
              />
            );
          })}
        </KnsList>
      </div>
      {open && <AlbumChapter gameId={open} album={album} onClose={() => setOpen(null)} />}
    </KnsSection>
  );
}

function AlbumChapter({ gameId, album, onClose }: { gameId: string; album: Album; onClose: () => void }) {
  const [items, setItems] = useState<AlbumItem[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Brezelbach (#836) ist kein Spiel: seine Bewohner stehen im Logikpaket.
    // Märchenstammtisch (#1069, F3): Lieblingsstücke der Figuren, kein eigenes Spiel.
    if (gameId === ALBUM_CHAPTER_STAMMTISCH) setItems(stammtischAlbumItems());
    else if (gameId === BREZELBACH_CHAPTER) setItems([...RESIDENTS.map((r) => ({ id: r.id, label: r.name, icon: r.emoji, group: 'Bewohner' })), ...TREATS.map((t) => ({ id: t.id, label: t.name, icon: t.emoji, group: 'Weihnachtsgebäck' })), ...CRIB_FIGURES.map((f) => ({ id: f.id, label: f.name, icon: f.emoji, group: 'Krippenfiguren' })), ...festAlbumItems()]);
    else
      void loadGame(gameId).then((game) => {
        if (!cancelled) setItems(game.ui.album?.catalog() ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId]);
  const chapter = album[gameId];
  const groups = new Map<string, AlbumItem[]>();
  for (const item of items ?? []) groups.set(item.group ?? '', [...(groups.get(item.group ?? '') ?? []), item]);
  return (
    <KnsDialog title={`📖 ${gameId === BREZELBACH_CHAPTER ? 'Mutschelland' : gameId === ALBUM_CHAPTER_STAMMTISCH ? 'Märchenstammtisch' : (findGame(gameId)?.name ?? gameId)}`} size="l" onClose={onClose}>
      {!items ? (
        <ConsoleLoading title={t('album.loading')} />
      ) : (
        [...groups.entries()].map(([group, list]) => {
          const have = list.filter((item) => chapter && item.id in chapter.found).length;
          return (
            <KnsSection key={group} title={group ? `${group} (${t('album.of', { found: have, total: list.length })})` : undefined}>
              <ul className="kns-album-grid">
                {list.map((item) => {
                  const at = chapter?.found[item.id];
                  return at ? (
                    <li key={item.id} className={`kns-album-item kns-album-found ${item.image ? 'kns-album-pictured' : ''}`} title={`${item.label}${item.text ? ` – ${item.text}` : ''} · ${day(at)}`}>
                      {item.image ? <img src={item.image} alt="" loading="lazy" /> : item.icon && <span aria-hidden="true">{item.icon}</span>}
                      <span>{item.label}</span>
                    </li>
                  ) : (
                    <li key={item.id} className="kns-album-item">
                      <span aria-hidden="true">?</span>
                      <span className="sr-only">{t('album.missing')}</span>
                    </li>
                  );
                })}
              </ul>
            </KnsSection>
          );
        })
      )}
    </KnsDialog>
  );
}

/** Kartenrücken: Vorschau (A dreht um), Auswählen; gesperrte sagen, was fehlt. */
export function ConsoleCardBacks() {
  const active = useActiveCardBack();
  const crest = useCrest();
  const unlockState = currentUnlockState();
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  return (
    <KnsSection title="🃏 Kartenrücken" hint="Wähle das Aussehen verdeckter Karten für alle Spiele. Die Vorschau dreht sich beim Antippen um.">
      {CARD_BACK_CATALOG.map((entry) => {
        const { unlocked, progressLabel } = entry.unlockCheck(unlockState);
        const selected = active === entry.id;
        const faceDown = flipped[entry.id] ?? true;
        return (
          <div key={entry.id} className={`kns-row kns-cardback${selected ? ' kns-match-mine' : ''}${unlocked ? '' : ' kns-cardback-locked'}`}>
            <button type="button" className="kns-cardback-preview" aria-label={`${entry.name}: umdrehen`} onClick={() => setFlipped((prev) => ({ ...prev, [entry.id]: !faceDown }))}>
              <GameCard size="sm" faceDown={faceDown} title={entry.name} cardBackProps={{ design: entry.id, crest }} illustration={<span>✨</span>} bodyText={<span>{entry.name}</span>} />
            </button>
            <span className="kns-row-text">
              <span className="kns-row-label">
                {entry.name}
                {!unlocked && ' 🔒'}
              </span>
              <span className="kns-row-hint">{entry.description}</span>
              <span className="kns-row-hint">{progressLabel}</span>
            </span>
            <span className="kns-row-control">
              {selected ? (
                <span className="kns-row-value">✓ Ausgewählt</span>
              ) : (
                <KnsButton disabled={!unlocked} onClick={() => setActiveCardBack(entry.id)}>
                  {unlocked ? 'Auswählen' : 'Noch gesperrt'}
                </KnsButton>
              )}
            </span>
          </div>
        );
      })}
    </KnsSection>
  );
}

const BOT_HINTS_KEY = 'brett-und-blatt:botvorschlag';

/** Bot-Wertung: je Spiel Wertung, Partien und Siegquote je Stufe; Schalter für den Stufenvorschlag. */
export function ConsoleBotRating() {
  const [hints, setHints] = useState(() => {
    try {
      return window.localStorage.getItem(BOT_HINTS_KEY) !== 'aus';
    } catch {
      return true;
    }
  });
  const book = loadBook();
  const rows = [...new Set(Object.values(book.counts).flatMap((list) => Object.keys(list)))]
    .map((gameId) => ({ gameId, stats: levelStats(book, gameId) }))
    .filter(({ stats }) => stats.easy.played + stats.medium.played + stats.hard.played > 0)
    .sort((a, b) => (findGame(a.gameId)?.name ?? a.gameId).localeCompare(findGame(b.gameId)?.name ?? b.gameId, 'de'));
  return (
    <KnsSection title={t('botrating.title')} hint={t('botrating.intro')}>
      {rows.length === 0 && <KnsBanner>{t('botrating.empty')}</KnsBanner>}
      {rows.map(({ gameId, stats }) => {
        const info = findGame(gameId);
        const rating = ratingOf(stats);
        const form = formOf(book, gameId);
        const head = [info?.players.max === 2 ? (rating.rating !== null ? t('botrating.rating', { n: rating.rating }) : t('botrating.few')) : null, t('botrating.games', { n: rating.games })].filter(Boolean).join(' · ');
        const detail = [
          ...(['easy', 'medium', 'hard'] as const).filter((level) => stats[level].played > 0).map((level) => `${levelLabel(level)}: ${t('botrating.rate', { p: Math.round((winRate(stats[level]) ?? 0) * 100) })} (${stats[level].played})`),
          form.games > 0 ? t(formKey(form.points), { points: formPointsText(form.points), games: form.games }) : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return <KnsInfoRow key={gameId} label={`${info?.emoji ?? ''} ${info?.name ?? gameId}`} hint={detail} value={head} />;
      })}
      <KnsToggleRow
        label={t('botrating.suggest')}
        checked={hints}
        onChange={(on) => {
          setHints(on);
          try {
            if (on) window.localStorage.removeItem(BOT_HINTS_KEY);
            else window.localStorage.setItem(BOT_HINTS_KEY, 'aus');
          } catch {
            // Speicher gesperrt
          }
        }}
      />
    </KnsSection>
  );
}
