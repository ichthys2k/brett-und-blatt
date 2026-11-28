import { BUILDINGS, SCENE_ASPECT, STABLE_PLACE, buildingRate, nativityScene, formatRate, rankLayerMotif, seasonFor, villageScene, type BrezelbachState, type BuildingId } from '@brett-und-blatt/brezelbach';
import { useMemo, useState } from 'react';
import { useSeasonEvent } from '../../lib/useSeasonEvent';
import { useStory } from '../../lib/useStory';
import { buildingImageUrl, buildingSnowUrl, festiveLayerUrl, nativityUrl, villageBackdropUrl, villageRankUrl } from './art';

/*
 * Das sichtbare Dorf (#864): eine gemalte Landschaft je Jahreszeit, darauf die gekauften Gebäude an festen Plätzen
 * (`villageScene`). Die Szene ist Schmuck; die Liste „Gebäude“ darunter ist die Textfassung. Tippen (oder Controller-A) auf ein
 * Gebäude zeigt unter der Szene Name, Zahl und Ertrag, kauft aber nichts.
 */
/** Stelle eines Bildes in der Szene: `x` Mitte, `y` Standlinie, `size` Breite (Prozent), wie bei den Gebäuden. */
const spot = (x: number, y: number, size: number, z: number) => {
  const height = size * SCENE_ASPECT;
  return { left: `${x - size / 2}%`, top: `${y - height}%`, width: `${size}%`, height: `${height}%`, zIndex: z };
};

/**
 * Der Stall der Weihnachtsgeschichte (W8 Nachtrag, 28.11.2026): ein besonderer Bau am rechten Rand, nicht kaufbar und nur
 * in der Saison (und wenn die Weihnachtsgeschichte läuft). Leer und mit dunklem Stern im Advent, Maria und Josef kommen von
 * Tag zu Tag näher; ab Heiligabend steht die Krippe im Stall, der Stern leuchtet, Engel und Hirten erscheinen; die Könige
 * ziehen heran und knien an Dreikönig. Reiner Schmuck: nicht anklickbar, für Vorlesegeräte versteckt (der Text steht im Abschnitt
 * „Die Weihnachtsgeschichte“).
 */
function Nativity() {
  const story = useStory();
  if (!story) return null;
  const nat = nativityScene(story);
  const stable = nativityUrl(nat.stable === 'krippe' ? 'stall-krippe' : 'stall-leer');
  const star = nativityUrl('stern-bethlehem');
  const angel = nativityUrl('krippe-engel');
  const lamb = nativityUrl('krippe-hirte-lamm');
  const walker = nat.walker ? nativityUrl(nat.walker.kind === 'pilger' ? 'weg-pilger' : 'weg-koenige') : undefined;
  const { x, y, size } = STABLE_PLACE;
  return (
    <div className="bzb-nat" aria-hidden="true">
      {stable && <img className="bzb-nat-img" style={spot(x, y, size, 94)} src={stable} alt="" decoding="async" draggable={false} />}
      {star && <img className={`bzb-nat-img bzb-nat-star${nat.starLit ? ' bzb-nat-star-lit' : ''}`} style={spot(x + 2, y - size * SCENE_ASPECT * 0.8, 9.5, 95)} src={star} alt="" decoding="async" draggable={false} />}
      {nat.angel && angel && <img className="bzb-nat-img bzb-nat-angel" style={spot(x - 11, y - size * SCENE_ASPECT * 0.45, 6.5, 96)} src={angel} alt="" decoding="async" draggable={false} />}
      {nat.shepherds && lamb && <img className="bzb-nat-img" style={spot(x - 11, y + 2, 6, 97)} src={lamb} alt="" decoding="async" draggable={false} />}
      {nat.walker && walker && <img className="bzb-nat-img bzb-nat-walker" style={spot(nat.walker.x, nat.walker.y, nat.walker.size, 99)} src={walker} alt="" decoding="async" draggable={false} />}
    </div>
  );
}

export function VillageScene({ state }: { state: BrezelbachState }) {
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
        {rankLayer && <img className="bzb-scene-rank" src={rankLayer} alt="" decoding="async" draggable={false} />}
        <Nativity />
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
              aria-label={`${building.name}, ${item.count} Stück`}
              aria-pressed={selected === item.id}
              onClick={() => setSelected(selected === item.id ? null : item.id)}
            >
              {src ? <img src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-scene-emoji">{building.emoji}</span>}
              {lights && <img className="bzb-scene-lights" src={lights} alt="" decoding="async" draggable={false} />}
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

