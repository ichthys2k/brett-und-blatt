import '../../lib/kulissenBoden';
import { resolveOptions, settleSystemMoves, describeMoves, type Actor } from '@brett-und-blatt/engine';
import { BACKDROPS, BACKDROP_ASSIGNMENT, BACKDROP_SAMPLE_GAMES, TABLE_KIND_NAMES, type TableKind } from '@brett-und-blatt/tisch3d';
import { KnsButton, KnsChoiceRow, KnsEmpty, KnsInfoRow, KnsPage, KnsSection, KnsSplit } from '@brett-und-blatt/ui';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type { SceneStats } from '../../components/table3d/Table3D';
import { findGame, loadGame, type LoadedGame } from '../../lib/registry';
import { navigate, paths } from '../../lib/router';
import { ladeEntwurf } from '../../lib/kulisseStore';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Schauseite der 3D-Kulissen (#1498 K3): jede Kulisse an echten Startaufstellungen der Beispielspiele ihrer
 * Tischarten, mit Kennzahlen der Szene (Zeichenaufrufe, Dreiecke, Punktlichter gegen das Budget). Erreichbar über
 * `#/kulissen`, in keinem Menü verlinkt; die Texte sind Werkzeugtexte für Entwurf und Abnahme und stehen deshalb
 * (wie bei `#/bausteine`) nicht in i18n.ts. Anleitung: docs/grafik/kulisse-entwerfen.md.
 */

const Table3D = lazy(() => import('../../components/table3d/Table3D'));

const ICONS: Record<string, string> = { marktplatz: '🏘️', schlicht: '🪵' };

/** Wo die Zuordnung eine Kulisse einsetzt: Tischarten und einzelne Spiele. */
export function backdropUsage(id: string): { kinds: TableKind[]; games: string[] } {
  const kinds = (Object.entries(BACKDROP_ASSIGNMENT.tischarten) as [TableKind, string][]).filter(([, b]) => b === id).map(([k]) => k);
  const games = Object.entries(BACKDROP_ASSIGNMENT.spiele)
    .filter(([, e]) => e.kulisse === id)
    .map(([g]) => g);
  return { kinds, games };
}

const gameName = (id: string) => findGame(id)?.name ?? id;

export function ConsoleBackdrops() {
  // Ein gespeicherter Entwurf steht als „Eigene Kulisse“ bereit.
  useState(ladeEntwurf);
  const ids = Object.keys(BACKDROPS);
  const [id, setId] = useState(ids.includes('marktplatz') ? 'marktplatz' : ids[0]!);
  const backdrop = BACKDROPS[id]!;
  const [kindWish, setKind] = useState<TableKind>(backdrop.kinds[0]!);
  const kind = backdrop.kinds.includes(kindWish) ? kindWish : backdrop.kinds[0]!;
  const samples = BACKDROP_SAMPLE_GAMES[kind];
  const [gameWish, setGame] = useState(samples[0] ?? '');
  const game = samples.includes(gameWish) ? gameWish : (samples[0] ?? '');
  const [stats, setStats] = useState<SceneStats | null>(null);
  const usage = backdropUsage(id);
  const lights = stats?.pointLights ?? 0;
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Kulissen" subtitle="Schauseite der 3D-Kulissen (#1498)">
        <KnsButton onClick={() => (navigate(paths.backdropBuild))}>Eigene Kulisse bauen</KnsButton>
        <KnsSplit nav={ids.map((b) => ({ id: b, label: BACKDROPS[b]!.name, icon: ICONS[b] ?? '🎭' }))} current={id} onSelect={setId} label="Kulissen">
          <KnsSection title={backdrop.name} hint={backdrop.description}>
            <KnsInfoRow label="Kennung" value={backdrop.id} />
            <KnsInfoRow label="Tischarten" value={backdrop.kinds.map((k) => TABLE_KIND_NAMES[k]).join(', ')} />
            <KnsInfoRow label="Standard für" hint="Zeile in zuordnung.json → tischarten" value={usage.kinds.map((k) => TABLE_KIND_NAMES[k]).join(', ') || '–'} />
            <KnsInfoRow label="Eigens für" hint="Zeile in zuordnung.json → spiele" value={usage.games.map(gameName).join(', ') || '–'} />
            <KnsInfoRow label="VR" value={backdrop.vrMaxRadius === undefined ? 'nein' : Number.isFinite(backdrop.vrMaxRadius) ? `bis ${backdrop.vrMaxRadius.toFixed(2).replace(".", ",")} m Radius` : 'ja'} />
          </KnsSection>
          <KnsSection title="Probetisch" hint="Startaufstellung eines Beispielspiels; Züge sind erlaubt, beide Seiten zieht man selbst.">
            <KnsChoiceRow label="Tischart" value={kind} choices={backdrop.kinds.map((k) => ({ value: k, label: TABLE_KIND_NAMES[k] }))} onChange={(k) => setKind(k)} />
            {samples.length > 0 && <KnsChoiceRow label="Beispielspiel" value={game} choices={samples.map((g) => ({ value: g, label: gameName(g) }))} onChange={setGame} />}
            <KnsInfoRow
              label="Szene"
              hint={`Budget: höchstens ${backdrop.budget.pointLights} Punktlichter`}
              value={stats ? `${stats.drawCalls} Zeichenaufrufe · ${Math.round(stats.triangles / 1000)} Tsd. Dreiecke · ${lights} Punktlichter${lights > backdrop.budget.pointLights ? ' ⚠️' : ''}` : '…'}
            />
          </KnsSection>
          <div className="kns-backdrops-stage" data-backdrop-sample={game}>
            {game ? <SampleTable key={`${id}:${game}`} gameId={game} backdropId={id} onStats={setStats} /> : <KnsEmpty icon="🎭" title="Kein Beispielspiel" />}
          </div>
        </KnsSplit>
      </KnsPage>
    </ConsoleFrame>
  );
}

interface Sample {
  loaded: LoadedGame;
  state: unknown;
}

/** Ein Beispielspiel in seiner Startaufstellung; Züge spielt man für den Platz am Zug selbst. */
export function SampleTable({ gameId, backdropId, onStats }: { gameId: string; backdropId: string; onStats: (s: SceneStats) => void }) {
  const [sample, setSample] = useState<Sample | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadGame(gameId)
      .then((loaded) => {
        const options = resolveOptions(loaded.module, {});
        const state = settleSystemMoves(loaded.module, loaded.module.setup(loaded.module.info.players.min, options, 'kulisse'));
        if (alive) setSample({ loaded, state });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [gameId]);
  const actor = useMemo<number | null>(() => {
    if (!sample) return null;
    const a = sample.loaded.module.currentPlayers(sample.state).find((p: Actor) => p !== 'system');
    return typeof a === 'number' ? a : 0;
  }, [sample]);
  const view = useMemo(() => (sample && actor !== null ? sample.loaded.module.playerView(sample.state, actor) : null), [sample, actor]);
  const moves = useMemo(() => (sample && actor !== null && !sample.loaded.module.result(sample.state) ? sample.loaded.module.legalMoves(sample.state, actor) : []), [sample, actor]);
  const labels = useMemo(() => (sample && view !== null ? (describeMoves(sample.loaded.module, view, moves) ?? []) : []), [sample, view, moves]);
  const onMove = useCallback(
    (move: unknown) => {
      if (!sample || actor === null) return;
      const next = settleSystemMoves(sample.loaded.module, sample.loaded.module.applyMove(sample.state, actor, move).state);
      setSample({ ...sample, state: next });
    },
    [sample, actor],
  );
  if (failed) return <KnsEmpty icon="⚠️" title="Beispielspiel ließ sich nicht laden" />;
  if (!sample || view === null) return <p className="bub-3d-loading">3D-Tisch wird geladen …</p>;
  return (
    <Suspense fallback={<p className="bub-3d-loading">3D-Tisch wird geladen …</p>}>
      <Table3D gameId={gameId} view={view} legalMoves={moves} seat={actor} onMove={onMove} labels={labels} backdropChoice={backdropId} onStats={onStats} />
    </Suspense>
  );
}
