import { EMPTY_PICTURES } from './pictures';
import { EXTERNAL_GAMES } from '../lib/externalGames';
import { KnsButton, KnsDialog, KnsEmpty, KnsGrid, KnsTile, knsLayout, knsLibrarySide, useInputIntent, useViewportSize } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { controllerGrade } from '../lib/controllerGrade';
import { useFavorites } from '../lib/favorites';
import { FILTER_TABS, PLAYER_COUNTS, libraryGames, loadPlayerCount, parseFilter, releaseDateText, savePlayerCount, type FilterId } from '../lib/gameCatalog';
import { DIRECT_GAMES } from '../lib/directGames';
import { mathPresetsFor } from '../lib/mathPresets';
import { games } from '../lib/registry';
import { paths } from '../lib/router';
import { useGameShots } from '../lib/gameShots';
import { filterWorlds, featuredWorlds } from '../lib/worlds';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConsoleFrame } from './ConsoleFrame';
import { rootFontScale } from './useKnsLayout';
import { WorldTile } from './dreiD/ConsoleThreeD';
import { GameTile } from './GameTile';
import { isNewcomer } from '../lib/newcomer';
import { StadtEinstieg } from './stadt/StadtEinstieg';
import { useFavoriteKey } from './useFavoriteKey';
import { useInitialFocus } from './useInitialFocus';

/** Bibliothek der Konsole (#607, K5): alle Spiele als Raster, mit Rubrik, Spielerzahl und Suche. */
export function ConsoleLibrary({ initialFilter, initialPlayers }: { initialFilter?: string; initialPlayers?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<FilterId>(() => parseFilter(initialFilter));
  const [players, setPlayersState] = useState<number | null>(() => initialPlayers ?? loadPlayerCount());
  const [query, setQuery] = useState('');
  const { favorites, toggle } = useFavorites();
  const [filterOpen, setFilterOpen] = useState(false);
  const viewport = useViewportSize();
  const portrait = knsLayout(viewport.width, viewport.height, rootFontScale()) === 'portrait';
  // Breitbild: Filter als Spalte rechts, damit die Kachelliste die ganze Höhe bekommt.
  const side = knsLibrarySide(viewport.width, viewport.height, rootFontScale());
  useFavoriteKey(favorites, toggle);
  useInitialFocus(ref, 'bibliothek');

  useEffect(() => setFilter(parseFilter(initialFilter)), [initialFilter]);
  useEffect(() => {
    if (initialPlayers !== undefined) setPlayersState(initialPlayers);
  }, [initialPlayers]);

  const setPlayers = (count: number | null) => {
    setPlayersState(count);
    savePlayerCount(count);
  };

  // X fokussiert die Suche; A öffnet dort die Bildschirmtastatur.
  useInputIntent((intent) => {
    if (intent !== 'inspect') return false;
    searchRef.current?.focus();
    return true;
  }, 5);

  const list = filter === 'worlds' && !query.trim() ? [] : libraryGames({ all: games, favorites, filter, players, query });
  const threeDImage = useGameShots('mutschelbach')[0]?.src;
  const showWorlds = filter === 'worlds' || filter === 'all' || filter === 'newest' || query.trim().length > 0;
  const worldsList = showWorlds ? filterWorlds(featuredWorlds, players, query) : [];
  // Eigenständige 3D-Spiele (Figurenzauber) haben eine eigene Kachel; bei denselben Filtern wie die Welten.
  const directList = showWorlds ? filterWorlds(DIRECT_GAMES, players, query) : [];
  const totalCount = list.length + worldsList.length + directList.length;
  const presets = filter === 'math' && !query.trim() ? mathPresetsFor(games, players) : [];
  const reset = () => {
    setFilter('all');
    setPlayers(null);
    setQuery('');
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('.kns-tile')?.focus());
  };

  const searchField = (
    <span className="kns-search-wrap">
      <input
        ref={searchRef}
        type="search"
        className="kns-search"
        value={query}
        placeholder={t('console.search')}
        aria-label={t('console.search')}
        onChange={(event) => setQuery(event.target.value)}
      />
      {query && (
        <button type="button" className="kns-chip kns-chip-small" aria-label={t('console.search.clear')} onClick={() => setQuery('')}>
          ✕
        </button>
      )}
    </span>
  );

  const playerButtons = [null, ...PLAYER_COUNTS].map((count) => (
    <button
      key={count ?? 'any'}
      type="button"
      className="kns-chip kns-chip-small"
      aria-pressed={players === count}
      aria-label={count === null ? t('console.players.any') : t('console.players.n', { count })}
      data-kns-id={`players:${count ?? 'any'}`}
      onClick={() => setPlayers(count)}
    >
      {count ?? t('console.players.any')}
    </button>
  ));

  return (
    <ConsoleFrame
      tab="play"
      prompts={[
        { key: 'A', label: t('console.prompt.open') },
        { key: 'X', label: t('console.prompt.search') },
        { key: 'Y', label: t('console.prompt.favorite') },
        { key: 'LB/RB', label: t('console.prompt.tabs') },
      ]}
    >
      {!isNewcomer() && <StadtEinstieg idPrefix="bibliothek" />}
      <div ref={ref} className={side ? 'kns-library-side' : undefined}>
        <div className={side ? 'kns-filters kns-filters-side' : 'kns-filters'}>
          {side ? (
            <>
              {searchField}
              <p className="kns-count" aria-live="polite">
                {totalCount === 1 ? t('console.count.one') : t('console.count', { count: totalCount })}
              </p>
              <div className="kns-chips kns-chips-column" role="group" aria-label={t('console.categories')}>
                {FILTER_TABS.map((tab) => (
                  <button key={tab.id} type="button" className="kns-chip" aria-pressed={filter === tab.id} data-kns-id={`filter:${tab.id}`} onClick={() => setFilter(tab.id)}>
                    <span aria-hidden="true"><CategoryIcon id={tab.id} icon={tab.icon} /> </span>
                    {tab.label}
                  </button>
                ))}
              </div>
              <p className="kns-filters-label">{t('console.players')}</p>
              <div className="kns-chips" role="group" aria-label={t('console.players')}>
                {playerButtons}
              </div>
            </>
          ) : portrait ? (
            <>
              {searchField}
              <div className="kns-chips kns-chips-scroll" role="group" aria-label={t('console.categories')}>
                {FILTER_TABS.map((tab) => (
                  <button key={tab.id} type="button" className="kns-chip" aria-pressed={filter === tab.id} data-kns-id={`filter:${tab.id}`} onClick={() => setFilter(tab.id)}>
                    <span aria-hidden="true"><CategoryIcon id={tab.id} icon={tab.icon} /> </span>
                    {tab.label}
                  </button>
                ))}
                <button type="button" className="kns-chip" aria-haspopup="dialog" data-kns-id="filter:players" onClick={() => setFilterOpen(true)}>
                  <span aria-hidden="true">👥 </span>
                  {players === null ? t('console.filter') : t('console.players.n', { count: players })}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="kns-chips" role="group" aria-label={t('console.categories')}>
                {FILTER_TABS.map((tab) => (
                  <button key={tab.id} type="button" className="kns-chip" aria-pressed={filter === tab.id} data-kns-id={`filter:${tab.id}`} onClick={() => setFilter(tab.id)}>
                    <span aria-hidden="true"><CategoryIcon id={tab.id} icon={tab.icon} /> </span>
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="kns-chips" role="group" aria-label={t('console.players')}>
                {playerButtons}
                {searchField}
              </div>
            </>
          )}
          {!side && (
            <p className="kns-count" aria-live="polite">
              {totalCount === 1 ? t('console.count.one') : t('console.count', { count: totalCount })}
            </p>
          )}
        </div>

        <div className="kns-library-list">
        {totalCount === 0 && presets.length === 0 ? (
          <KnsEmpty
            image={EMPTY_PICTURES.nichtsGefunden}
            title={t('console.empty')}
            action={
              <KnsButton variant="primary" onClick={reset}>
                {t('console.reset')}
              </KnsButton>
            }
          />
        ) : (
          <KnsGrid>
            {worldsList.length > 0 && (
              <li key="threeD">
                <KnsTile
                  href={paths.threeD}
                  variant="link"
                  image={threeDImage}
                  art={threeDImage ? '' : '🌍'}
                  title="3D-Welten"
                  meta="Stadt, Abenteuer und Experimente · online mitspielen"
                  data-kns-id="threeD"
                  data-kns-autofocus=""
                  aria-label="3D-Welten. Stadt Mutschelbach, alle 3D-Spiele und Experimente, mit offenen Online-Runden"
                />
              </li>
            )}
            {directList.map((game, index) => (
              <li key={game.id}>
                <WorldTile game={game} idPrefix="bibliothek" autoFocus={worldsList.length === 0 && list.length === 0 && index === 0} />
              </li>
            ))}
            {list.map((info, index) => (
              <li key={info.id}>
                <GameTile info={info} href={paths.setup(info.id)} favorite={favorites.includes(info.id)} grade={controllerGrade(info.id)} released={filter === 'newest' && !query.trim() ? releaseDateText(info.id) : undefined} autoFocus={worldsList.length === 0 && index === 0} />
              </li>
            ))}
            {presets.map((preset) => (
              <li key={preset.id}>
                <KnsTile
                  href={paths.setup(preset.gameId, preset.params)}
                  variant="link"
                  art={preset.emoji}
                  title={preset.title}
                  meta={preset.badge}
                  data-kns-id={`preset:${preset.id}`}
                  aria-label={`${preset.title}. ${preset.badge}`}
                />
              </li>
            ))}
            {/* Weitere Spiele auf eigenen Seiten (neuer Tab), nur bei „Alle“ ohne Suche und Spielerzahl. */}
            {filter === 'all' && !query.trim() && players === null &&
              EXTERNAL_GAMES.map((game) => (
                <li key={game.id}>
                  <KnsTile
                    href={game.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="link"
                    art={game.emoji}
                    title={`${game.title} ↗`}
                    meta={game.badge}
                    data-kns-id={`extern:${game.id}`}
                    aria-label={`${game.title}: ${game.description} (${game.badge}, öffnet in neuem Tab)`}
                  />
                </li>
              ))}
          </KnsGrid>
        )}
        </div>
        {filterOpen && (
          <KnsDialog title={t('console.players')} size="s" onClose={() => setFilterOpen(false)}>
            <div className="kns-chips" role="group" aria-label={t('console.players')}>
              {[null, ...PLAYER_COUNTS].map((count) => (
                <button
                  key={count ?? 'any'}
                  type="button"
                  className="kns-chip kns-chip-small"
                  aria-pressed={players === count}
                  aria-label={count === null ? t('console.players.any') : t('console.players.n', { count })}
                  data-kns-id={`players:${count ?? 'any'}`}
                  data-bub-autofocus={players === count ? '' : undefined}
                  onClick={() => {
                    setPlayers(count);
                    setFilterOpen(false);
                  }}
                >
                  {count ?? t('console.players.any')}
                </button>
              ))}
            </div>
          </KnsDialog>
        )}
      </div>
    </ConsoleFrame>
  );
}
