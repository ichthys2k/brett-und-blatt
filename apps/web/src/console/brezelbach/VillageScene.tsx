import { BUILDINGS, SCENE_ASPECT, buildingRate, levelOf, formatRate, rankLayerMotif, seasonFor, villageScene, type BrezelbachState, type BuildingId } from '@brett-und-blatt/brezelbach';
import { useMemo, useState } from 'react';
import { useSeasonEvent } from '../../lib/useSeasonEvent';
import { buildingImageUrl, buildingSnowUrl, festiveLayerUrl, villageBackdropUrl, villageRankUrl } from './art';

/*
 * Das sichtbare Dorf (#864): eine gemalte Landschaft je Jahreszeit, darauf die gekauften Gebäude an festen Plätzen
 * (`villageScene`). Die Szene ist Schmuck; die Liste „Gebäude“ darunter ist die Textfassung. Tippen (oder Controller-A) auf ein
 * Gebäude zeigt unter der Szene Name, Zahl und Ertrag, kauft aber nichts.
 */
/** Acht feste Plätze für die versteckten Ostereier (Prozent der Szene: Mitte x, Mitte y). */
const EGG_SPOTS: readonly { x: number; y: number }[] = [
  { x: 12, y: 24 },
  { x: 30, y: 38 },
  { x: 47, y: 26 },
  { x: 66, y: 36 },
  { x: 86, y: 28 },
  { x: 22, y: 60 },
  { x: 56, y: 58 },
  { x: 80, y: 62 },
];

export function VillageScene({ state, name, cats = 0, eggs = [], onEgg, lanterns = 0, kite = 0 }: { state: BrezelbachState; name?: string; cats?: number; eggs?: readonly number[]; onEgg?: (spot: number) => void; lanterns?: number; kite?: number }) {
  const scene = useMemo(() => villageScene(state), [state]);
  const [selected, setSelected] = useState<BuildingId | null>(null);
  // Weihnachtssaison (#887): verschneite Landschaft, verschneite Gebäude und Lichterkette.
  const festive = useSeasonEvent() === 'weihnacht';
  const backdrop = (festive ? villageBackdropUrl('weihnacht') : undefined) ?? villageBackdropUrl(seasonFor(new Date()));
  const lights = festive ? festiveLayerUrl('lichterkette') : undefined;
  // Stadtrecht (#873): der Stadtrand der aktuellen Stufe liegt am Horizont hinter den Gebäuden.
  const motif = rankLayerMotif(state);
  const rankLayer = motif ? villageRankUrl(motif) : undefined;
  if (scene.length === 0) return null;
  const chosen = scene.find((item) => item.id === selected);
  const info = chosen ? BUILDINGS.find((b) => b.id === chosen.id) : undefined;
  return (
    <div className="bzb-scene-wrap">
      <div className="bzb-scene" style={{ aspectRatio: String(SCENE_ASPECT) }} role="group" aria-label="Dein Dorf">
        {backdrop ? <img className="bzb-scene-backdrop" src={backdrop} alt="" decoding="async" draggable={false} /> : <span className="bzb-scene-backdrop bzb-scene-plain" aria-hidden="true" />}
        {name && (
          <span className="bzb-scene-sign" aria-hidden="true">
            {name}
          </span>
        )}
        {cats > 0 && (
          <span className="bzb-scene-cats" role="img" aria-label={cats === 1 ? 'Hinze der Kater sitzt im Dorf' : `Hinze und ${cats - 1} Kätzchen sitzen im Dorf`}>
            {Array.from({ length: Math.min(cats, 6) }, (_, i) => (
              <span key={i} aria-hidden="true">
                {i === 0 ? '🐈' : '🐱'}
              </span>
            ))}
          </span>
        )}
        {lanterns > 0 && (
          <span className="bzb-scene-lanterns" role="img" aria-label={`${lanterns} Laternen vom Martinstag leuchten im Dorf`}>
            {Array.from({ length: Math.min(lanterns, 7) }, (_, i) => (
              <span key={i} aria-hidden="true">
                🏮
              </span>
            ))}
          </span>
        )}
        {kite > 0 && (
          <span className="bzb-scene-kite" style={{ top: `${Math.max(6, 40 - kite * 6)}%` }} role="img" aria-label={`Dein Drache steigt hoch über Brezelbach (${kite} von 6 Teilen)`}>
            🪁
          </span>
        )}
        {eggs.map((spot) => (
          <button
            key={`egg-${spot}`}
            type="button"
            className="bzb-scene-egg"
            style={{ left: `${EGG_SPOTS[spot]!.x}%`, top: `${EGG_SPOTS[spot]!.y}%` }}
            data-kns-id={`egg:${spot}`}
            aria-label="Ein Osterei liegt versteckt im Dorf"
            onClick={() => onEgg?.(spot)}
          >
            <span aria-hidden="true">🥚</span>
          </button>
        ))}
        {rankLayer && <img className="bzb-scene-rank" src={rankLayer} alt="" decoding="async" draggable={false} />}
        {scene.map((item) => {
          const building = BUILDINGS.find((b) => b.id === item.id)!;
          // In der Weihnachtssaison steht die verschneite Fassung des Gebäudes da (Schnee auf den Dächern).
          const src = (festive ? buildingSnowUrl(item.id) : undefined) ?? buildingImageUrl(item.id);
          const height = item.size * SCENE_ASPECT;
          return (
            <button
              key={item.id}
              type="button"
              className={`bzb-scene-building${selected === item.id ? ' bzb-scene-building-on' : ''}`}
              style={{ left: `${item.x - item.size / 2}%`, top: `${item.y - height}%`, width: `${item.size}%`, height: `${height}%`, zIndex: Math.round(item.y) }}
              data-kns-id={`scene:${item.id}`}
              aria-label={`${building.name}, ${item.count} Stück${levelOf(state, item.id) > 0 ? `, Stufe ${levelOf(state, item.id)}` : ''}`}
              aria-pressed={selected === item.id}
              onClick={() => setSelected(selected === item.id ? null : item.id)}
            >
              {src ? <img src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-scene-emoji">{building.emoji}</span>}
              {lights && <img className="bzb-scene-lights" src={lights} alt="" decoding="async" draggable={false} />}
              {levelOf(state, item.id) > 0 && (
                <span className="bzb-scene-level" aria-hidden="true">
                  ★{levelOf(state, item.id)}
                </span>
              )}
              {item.count > 1 && (
                <span className="bzb-scene-count" aria-hidden="true">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="bzb-scene-info" role="status" aria-live="polite">
        {chosen && info ? `${info.name} · ${chosen.count} Stück · backt ${formatRate(buildingRate(state, info.id) * chosen.count)}` : 'Tipp auf ein Gebäude, um mehr zu erfahren.'}
      </p>
    </div>
  );
}

