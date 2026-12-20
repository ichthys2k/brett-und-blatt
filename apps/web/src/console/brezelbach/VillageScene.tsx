import { BUILDINGS, SCENE_ASPECT, STABLE_PLACE, type Parade, buildingRate, levelOf, nativityScene, formatRate, rankLayerMotif, seasonFor, villageScene, type BrezelbachState, type BuildingId } from '@brett-und-blatt/brezelbach';
import { useMemo, useState } from 'react';
import { useSeasonEvent } from '../../lib/useSeasonEvent';
import { useStory } from '../../lib/useStory';
import { catArt } from './catArt';
import { buildingImageUrl, buildingSnowUrl, festBackdropUrl, festiveLayerUrl, nativityUrl, villageBackdropUrl, villageRankUrl, villageSignUrl } from './art';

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

export function VillageScene({
  state,
  name,
  cats = 0,
  eggs = [],
  onEgg,
  lanterns = 0,
  kite = 0,
  maibaum,
  spitze = false,
  onSpitze,
  parades = [],
  fest,
  keepsakes = [],
}: {
  state: BrezelbachState;
  name?: string;
  cats?: number;
  eggs?: readonly number[];
  onEgg?: (spot: number) => void;
  lanterns?: number;
  kite?: number;
  /** Der Maibaum des Maifestes (#956): hängende Schilder, vergoldete, fertig, Kranz. */
  maibaum?: { signs: number; gold: number; done: boolean; wreath: boolean };
  /** Die Spitze ist heute im Dorfbild versteckt (30. April). */
  spitze?: boolean;
  onSpitze?: () => void;
  /** Die Umzüge von heute (#957), reiner Schmuck. */
  parades?: readonly Parade[];
  /** Das laufende Fest, dessen Kulisse (#959) die Jahreszeit ersetzt; Weihnachten geht vor. */
  fest?: string;
  /** Lieblingsstücke vom Märchenstammtisch (#1069, F6), als kleine Vitrine im Dorf. */
  keepsakes?: readonly { id: string; name: string; emoji: string; image?: string }[];
}) {
  const scene = useMemo(() => villageScene(state), [state]);
  const [selected, setSelected] = useState<BuildingId | null>(null);
  // Weihnachtssaison (#887): verschneite Landschaft, verschneite Gebäude und Lichterkette.
  const festive = useSeasonEvent() === 'weihnacht';
  const backdrop = (festive ? villageBackdropUrl('weihnacht') : undefined) ?? (fest ? festBackdropUrl(fest) : undefined) ?? villageBackdropUrl(seasonFor(new Date()));
  const signImage = villageSignUrl();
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
          <span className={`bzb-scene-sign${signImage ? ' bzb-scene-sign-art' : ''}`} style={signImage ? { backgroundImage: `url(${signImage})` } : undefined} aria-hidden="true">
            {name}
          </span>
        )}
        {cats > 0 && (
          <span className="bzb-scene-cats" role="img" aria-label={cats === 1 ? 'Hinze der Kater sitzt im Dorf' : `Hinze und ${cats - 1} Kätzchen sitzen im Dorf`}>
            {Array.from({ length: Math.min(cats, 6) }, (_, i) => (
              <span key={i} aria-hidden="true">
                {catArt(i > 0)}
              </span>
            ))}
          </span>
        )}
        {keepsakes.length > 0 && (
          <span className="bzb-scene-keepsakes" role="img" aria-label={`Lieblingsstücke vom Märchenstammtisch im Dorf: ${keepsakes.map((k) => k.name).join(', ')}`}>
            {keepsakes.slice(0, 11).map((k) => (
              <span key={k.id} className="bzb-scene-keepsake" title={k.name} aria-hidden="true">
                {k.image ? <img src={k.image} alt="" decoding="async" draggable={false} /> : k.emoji}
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
        {parades.map((p, row) => (
          <span key={p.fest} className="bzb-scene-parade" style={{ bottom: `${3 + row * 9}%` }} role="img" aria-label={p.label}>
            {p.figures.map((f, i) => (
              <span key={i} aria-hidden="true">
                {f}
              </span>
            ))}
          </span>
        ))}
        {maibaum && maibaum.signs > 0 && (
          <span
            className="bzb-scene-maibaum"
            role="img"
            aria-label={`Maibaum mit ${maibaum.signs} Zunftschildern, ${maibaum.gold} davon vergoldet${maibaum.done ? ', fertig' : ''}${maibaum.wreath ? ', mit Kranz' : ''}`}
          >
            <span aria-hidden="true" className="bzb-maibaum-top">
              {maibaum.wreath ? '💐' : maibaum.done ? '🎀' : ''}
            </span>
            <span aria-hidden="true" className="bzb-maibaum-trunk">
              🌲
            </span>
            <span aria-hidden="true" className="bzb-maibaum-signs">
              {Array.from({ length: Math.min(maibaum.signs, 12) }, (_, i) => (i < maibaum.gold ? '🏅' : '🪧')).join('')}
            </span>
          </span>
        )}
        {spitze && (
          <button type="button" className="bzb-scene-egg bzb-scene-spitze" style={{ left: '38%', top: '30%' }} data-kns-id="spitze" aria-label="Die versteckte Spitze des Maibaums liegt im Dorf" onClick={() => onSpitze?.()}>
            <span aria-hidden="true">🎍</span>
          </button>
        )}
        {kite > 0 && (
          <span className="bzb-scene-kite" style={{ top: `${Math.max(6, 40 - kite * 6)}%` }} role="img" aria-label={`Dein Drache steigt hoch über Mutschelland (${kite} von 6 Teilen)`}>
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

