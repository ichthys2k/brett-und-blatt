import type { AlbumItem } from '@brett-und-blatt/ui';
import { GameCard, KnsBanner, KnsButton, KnsDialog, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { ALBUM_GAMES, ALBUM_KEY, foundCount, sanitizeAlbum, type Album } from '../../lib/album';
import { formKey, formOf, formPointsText, levelStats, ratingOf, winRate } from '../../lib/botRating';
import { CARD_BACK_CATALOG, currentUnlockState, setActiveCardBack, useActiveCardBack } from '../../lib/cardBacks';
import { loadBook } from '../../lib/chronikStore';
import { levelLabel } from '../../lib/format';
import { totals } from '../../lib/partiebuch';
import { passBook } from '../../lib/passes';
import { findGame, games, loadGame } from '../../lib/registry';
import { currentProgress, setRewardsHidden, useRewardsHidden } from '../../lib/rewards';
import { levelOf, LEVELS, nextLevelGaps } from '../../lib/stufen';
import { CRIB_FIGURES, RESIDENTS, TREATS } from '@brett-und-blatt/brezelbach';
import { festAlbumItems } from '../../lib/brezelbachAlbum';
import { stammtischAlbumItems } from '../../lib/stammtischAlbum';
import { ALBUM_CHAPTER_STAMMTISCH } from '@brett-und-blatt/ui';

/** Album-Kapitel der Bewohner von Brezelbach (#836). */
const BREZELBACH_CHAPTER = 'brezelbach';
import { ConsoleLoading } from '../ConsoleState';

/*
 * Belohnungen des Passes in der Konsole (#644): Stufe, Album, Kartenrücken und Bot-Wertung aus `Kns…`-Teilen.
 * Stempel und Pokale zeigt das Stickerbuch (`console/stickerbook/`).
 */

const day = (at: number | null) => (at ? new Date(at).toLocaleDateString('de-DE', { dateStyle: 'medium' }) : null);

/** Stufe und Titel; was bis zur nächsten Stufe fehlt; „Belohnungen nicht anzeigen“. */
export function ConsoleLevel() {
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

export function AlbumChapter({ gameId, album, onClose }: { gameId: string; album: Album; onClose: () => void }) {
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
              <GameCard size="sm" faceDown={faceDown} title={entry.name} cardBackProps={{ design: entry.id }} illustration={<span>✨</span>} bodyText={<span>{entry.name}</span>} />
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
