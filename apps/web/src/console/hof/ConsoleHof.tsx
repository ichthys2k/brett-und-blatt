import { STATION_HELPERS, stationMs, PLANTS, PRODUCTS, RECIPES, STATIONS, WATER_PER_DAY, collectStation, productStock, recipeCoverage, startStation, stationStatus, albumCount, canCook, cookRecipe, isCooked, albumHas, gardenAlbumHas, cross, crossPreview, dayKey, harvest, isUnlocked, plantById, plotAt, plotCount, plotStatus, plotsAdjacent, sow, stock, unlockedPlants, water, waterBalance, waterToday, type HofState, type PlantId } from '@brett-und-blatt/hof';
import type { ReactNode } from 'react';
import { HofArt } from './art';
import { arrivedResidents } from '@brett-und-blatt/brezelbach';
import { useBrezelbach } from '../../lib/brezelbachStore';
import { KnsButton, KnsList, KnsListItem, KnsPage, KnsSection, PaintedIcon } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { loadHof, updateHof, useHof } from '../../lib/hofStore';
import { syncHofToBrezelbach } from '../../lib/hofBrezelbach';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { paths } from '../../lib/router';
import './hof.css';

/*
 * Der Hof von Brezelbach (#988, Phase H2): Beete, auf denen Weizen, Honigblumen, Salzkraut, Äpfel und Kürbisse wachsen. Gießwasser
 * gibt es aus gespielten Partien (jede füllt die Gießkanne, höchstens bis zur Tagesration). Nichts verwelkt. Plan:
 * `docs/spiele/brezelbach-hof.md`.
 */

const formatWait = (ms: number): string => {
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${minutes} Min.`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
};

function plotText(state: HofState, index: number, now: number): { icon: ReactNode; label: string; short: string } {
  const status = plotStatus(state, index, now);
  const plot = plotAt(state, index);
  const plant = plantById(plot?.plant);
  const n = index + 1;
  if (status === 'empty' || !plant || !plot) return { icon: '🟫', label: `Beet ${n}: leer. Antippen sät die gewählte Pflanze.`, short: 'leer' };
  const left = Math.max(0, (plot.sownAt ?? now) + plant.growMs - now);
  const watered = `${plot.watered ?? 0} von ${plant.water} gegossen`;
  if (status === 'ready') return { icon: <HofArt id={plant.id} emoji={plant.emoji} />, label: `Beet ${n}: ${plant.name} ist reif. Antippen erntet.`, short: 'reif' };
  if (status === 'thirsty') return { icon: <HofArt id={plant.id} emoji={plant.emoji} />, label: `Beet ${n}: ${plant.name} ist groß genug, braucht aber noch Wasser (${watered}). Antippen gießt.`, short: 'durstig' };
  return { icon: '🌱', label: `Beet ${n}: ${plant.name} wächst, noch ${formatWait(left)}, ${watered}. Antippen gießt.`, short: formatWait(left) };
}

export function ConsoleHof() {
  const state = useHof();
  const helpers = arrivedResidents(useBrezelbach());
  const [now, setNow] = useState(() => Date.now());
  const [chosen, setChosen] = useState<PlantId>('weizen');
  const [message, setMessage] = useState('');
  const [crossing, setCrossing] = useState(false);
  const [first, setFirst] = useState<number | null>(null);
  useEffect(() => {
    // Beim Öffnen die Marken nachtragen (der Hof kann schon Ernte haben, bevor es Stempel dafür gab).
    syncHofToBrezelbach();
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);
  const balance = waterBalance(state);
  const today = waterToday(state, dayKey(now));
  const stored = stock(state);
  const products = productStock(state);

  const touch = (index: number) => {
    const at = Date.now();
    const current = loadHof();
    const status = plotStatus(current, index, at);
    let next = current;
    if (crossing) {
      if (status !== 'ready') {
        setMessage('Zum Kreuzen müssen beide Pflanzen reif sein.');
      } else if (first === null || first === index) {
        setFirst(first === index ? null : index);
        setMessage(first === index ? '' : 'Tippe jetzt ein reifes Nachbarbeet an.');
      } else if (!plotsAdjacent(first, index)) {
        setFirst(index);
        setMessage('Die Beete müssen nebeneinander liegen. Das neue Beet ist jetzt das erste.');
      } else {
        const result = crossPreview(current, first, index, at);
        if (!result) {
          setMessage('Diese beiden ergeben nichts: Kreuze zwei verschiedene Pflanzen.');
          setFirst(null);
        } else if (isUnlocked(current, result.id)) {
          // Eine bekannte Kreuzung brächte nichts und kostete beide Ernten: nicht kreuzen.
          setMessage(`${result.name} ${result.emoji} kennst du schon. Ernte die beiden Beete lieber, Kreuzen würde sie ohne Ernte leeren.`);
          setFirst(null);
          setCrossing(false);
        } else {
          updateHof((s) => cross(s, 'hof', first, index, at));
          syncHofToBrezelbach();
          sound.play('poker-call');
          passSyncSoon(3000);
          setMessage(`Gelungen: ${result.name} ${result.emoji} ist jetzt freigeschaltet und lässt sich säen.`);
          setFirst(null);
          setCrossing(false);
        }
      }
      setNow(at);
      return;
    }
    if (status === 'empty') {
      next = sow(current, 'hof', index, chosen, at);
      setMessage(next === current ? '' : `${plantById(chosen)!.name} gesät.`);
    } else if (status === 'ready') {
      const plant = plantById(plotAt(current, index)?.plant)!;
      next = harvest(current, 'hof', index, at);
      setMessage(next === current ? '' : `${plant.yield} × ${plant.name} geerntet.`);
    } else {
      next = water(current, 'hof', index, at);
      setMessage(next === current ? (waterBalance(current) < 1 ? 'Die Gießkanne ist leer. Spiel eine Partie, dann füllt sie sich.' : 'Dieses Beet hat genug Wasser.') : 'Gegossen.');
    }
    if (next !== current) {
      updateHof(() => next);
      syncHofToBrezelbach();
      sound.play('poker-call');
      passSyncSoon(3000);
    }
    setNow(at);
  };

  const stationAct = (id: (typeof STATIONS)[number]['id'], status: 'idle' | 'working' | 'done') => {
    const at = Date.now();
    const before = loadHof();
    const after = status === 'done' ? collectStation(before, 'hof', id, at, helpers) : startStation(before, 'hof', id, at, helpers);
    if (after === before) return;
    updateHof(() => after);
    sound.play('poker-call');
    passSyncSoon(3000);
    setMessage(status === 'done' ? 'Abgeholt.' : 'Auftrag gestartet.');
    setNow(at);
  };

  const cookIt = (recipeId: string) => {
    const before = loadHof();
    const after = cookRecipe(before, 'hof', recipeId);
    if (after === before) return;
    updateHof(() => after);
    // Die dauerhaften Prozent und die Marken für die Stempel wandern nach Brezelbach.
    syncHofToBrezelbach();
    sound.play('poker-call');
    passSyncSoon(3000);
    setMessage(`${RECIPES.find((r) => r.id === recipeId)!.name} gekocht: Das gilt jetzt dauerhaft in Mutschelland.`);
  };

  return (
    <KnsPage className="hof-page" title="Der Hof" subtitle="Beete, Wasser aus deinen Partien und Ernte für Mutschelland">
      <KnsSection title="Gießkanne" hint={`Jede gespielte Partie füllt die Gießkanne, höchstens ${WATER_PER_DAY} Wasser am Tag. Heute schon ${today}.`}>
        <p className="hof-status" role="status" aria-live="polite">
          💧 {balance} Wasser in der Gießkanne.
        </p>
      </KnsSection>

      <KnsSection title="Beete" hint="Wähle eine Pflanze, tippe ein leeres Beet an, gieß sie und ernte, wenn sie reif ist. Nichts verwelkt.">
        <div className="hof-pick" role="group" aria-label="Pflanze zum Säen wählen">
          {unlockedPlants(state).map((p) => (
            <KnsButton key={p.id} data-kns-id={`hof-plant:${p.id}`} aria-pressed={chosen === p.id} onClick={() => setChosen(p.id)} aria-label={`${p.name} wählen: wächst ${formatWait(p.growMs)}, braucht ${p.water} Wasser, bringt ${p.yield} Ernte`}>
              <HofArt id={p.id} emoji={p.emoji} /> {p.name}
            </KnsButton>
          ))}
        </div>
        <div className="hof-plots" role="group" aria-label="Beete">
          {Array.from({ length: plotCount(state) }, (_, i) => {
            const t = plotText(state, i, now);
            return (
              <button key={i} type="button" className={`hof-plot hof-plot-${plotStatus(state, i, now)}`} data-kns-id={`plot:${i}`} aria-label={t.label} onClick={() => touch(i)}>
                <span className="hof-plot-icon" aria-hidden="true">
                  {t.icon}
                </span>
                <span className="hof-plot-text" aria-hidden="true">
                  {t.short}
                </span>
              </button>
            );
          })}
        </div>
        <div className="hof-pick">
          <KnsButton data-kns-id="hof-cross" aria-pressed={crossing} onClick={() => { setCrossing((c) => !c); setFirst(null); setMessage(crossing ? '' : 'Kreuzen: Tippe zwei reife Beete nebeneinander an, zwei verschiedene Pflanzen. Beide Beete sind danach leer, ohne Ernte.'); }}>
            🧬 Kreuzen
          </KnsButton>
        </div>
        {Array.from({ length: plotCount(state) }, (_, a) => Array.from({ length: plotCount(state) }, (_, b) => [a, b] as const))
          .flat()
          .filter(([a, b]) => a < b)
          .map(([a, b]) => ({ a, b, result: crossPreview(state, a, b, now) }))
          .filter((x) => x.result)
          .map((x) => (
            <p key={`${x.a}-${x.b}`} className="hof-status">
              Beet {x.a + 1} und Beet {x.b + 1} ergeben beim Kreuzen: <HofArt id={x.result!.id} emoji={x.result!.emoji} /> {x.result!.name}
              {isUnlocked(state, x.result!.id) ? ' (schon freigeschaltet)' : ''}.
            </p>
          ))}
        <p className="hof-status" role="status" aria-live="polite">
          {message || 'Tippe ein Beet an.'}
        </p>
      </KnsSection>

      <KnsSection title="Pflanzen-Album" hint={`${albumCount(state)} von ${PLANTS.length} Pflanzen je geerntet oder im Klostergarten gezogen (🏛). Die Kreuzungen stehen hier offen: Nichts ist Glückssache.`}>
        <KnsList>
          {PLANTS.map((p) => {
            const have = albumHas(state, p.id);
            const parents = p.parents?.map((id) => plantById(id)!.name).join(' + ');
            return (
              <KnsListItem
                key={p.id}
                focusId={`album:${p.id}`}
                leading={have ? <HofArt id={p.id} emoji={p.emoji} /> : '❔'}
                title={have ? p.name : p.parents ? 'Noch nicht geerntet' : p.name}
                meta={p.parents ? `Kreuzung aus ${parents}${isUnlocked(state, p.id) ? ', freigeschaltet' : ''}` : 'Grundpflanze'}
                trailing={have ? (gardenAlbumHas(state, p.id) ? '🏛 ✅' : '✅') : ''}
                label={`${p.name}: ${have ? (gardenAlbumHas(state, p.id) ? 'im Album, auch im Klostergarten gezogen' : 'im Album') : 'noch nicht geerntet'}${p.parents ? `, Kreuzung aus ${parents}` : ''}`}
              />
            );
          })}
        </KnsList>
      </KnsSection>

      <KnsSection title="Stationen" hint={`Die Stationen machen aus Ernte Mehl, Honig und Eier. Ein Auftrag dauert seine Zeit und wartet danach beliebig lange. Mehl, Honig und Eier ersetzen beim Kochen fehlende Ernte. Im Lager:`}>
        <p className="kns-hint">
          {PRODUCTS.map((p) => (
            <span key={p.id} style={{ marginInlineEnd: '1em' }}>
              <PaintedIcon name={`produkt-${p.id}`} label={p.name} /> {products[p.id]}
            </span>
          ))}
        </p>
        <KnsList>
          {STATIONS.map((st) => {
            const status = stationStatus(state, st.id, now, helpers);
            const ms = stationMs(st.id, helpers);
            const helper = STATION_HELPERS[st.id];
            const helped = helpers.includes(helper.resident);
            const plant = PLANTS.find((p) => p.id === st.plant)!;
            const product = PRODUCTS.find((p) => p.id === st.product)!;
            const job = state.stations?.[st.id];
            const left = status === 'working' ? Math.max(0, (job?.startedAt ?? now) + ms - now) : 0;
            const can = status === 'idle' && stored[st.plant] >= st.amount;
            return (
              <KnsListItem
                key={st.id}
                focusId={`station:${st.id}`}
                leading={<HofArt id={st.id} emoji={st.emoji} />}
                title={st.name}
                meta={`${st.amount} × ${plant.name} werden zu ${st.out} × ${product.name} (${formatWait(ms)}${helped ? `, ${helper.name} hilft` : ''}). ${product.text}${helped ? '' : ` Mit ${helper.name} im Dorf geht es doppelt so schnell.`}`}
                trailing={status === 'done' ? <><PaintedIcon name={`produkt-${product.id}`} /> abholen</> : status === 'working' ? `noch ${formatWait(left)}` : can ? 'starten' : `${stored[st.plant]} von ${st.amount}`}
                disabled={status === 'working' || (status === 'idle' && !can)}
                onActivate={() => stationAct(st.id, status)}
                label={status === 'done' ? `${st.name}: fertig, ${st.out} ${product.name} abholen` : status === 'working' ? `${st.name}: arbeitet noch ${formatWait(left)}` : can ? `${st.name}: Auftrag starten, ${st.amount} ${plant.name} werden zu ${st.out} ${product.name}` : `${st.name}: es fehlen ${plant.name} (${stored[st.plant]} von ${st.amount})`}
              />
            );
          })}
        </KnsList>
      </KnsSection>

      <KnsSection title="Rezepte" hint="Aus der Ernte kochst du Rezepte. Jedes lässt eine Gebäudeart in Mutschelland dauerhaft mehr backen und gilt für immer. Die Ernte wird dabei verbraucht.">
        <KnsList>
          {RECIPES.map((r) => {
            const done = isCooked(state, r.id);
            const can = canCook(state, r.id);
            const plant = PLANTS.find((p) => p.id === r.plant)!;
            return (
              <KnsListItem
                key={r.id}
                focusId={`recipe:${r.id}`}
                leading={<HofArt id={plant.id} emoji={plant.emoji} />}
                title={r.name}
                meta={`${r.text} Kostet ${r.amount} × ${plant.name}.`}
                trailing={done ? '✅ gekocht' : can ? 'kochen' : `${recipeCoverage(state, r.id)} von ${r.amount}`}
                disabled={done || !can}
                onActivate={() => cookIt(r.id)}
                label={done ? `${r.name}: schon gekocht. ${r.text}` : `${r.name} kochen für ${r.amount} ${plant.name}: ${r.text}${can ? '' : ` Noch zu wenig Ernte (${recipeCoverage(state, r.id)} von ${r.amount}).`}`}
              />
            );
          })}
        </KnsList>
      </KnsSection>

      <KnsSection title="Vorrat" hint="Die Ernte gehört dir. Im Abschnitt „Rezepte“ wird sie zu Zutaten für Mutschelland.">
        <KnsList>
          {PLANTS.filter((p) => !p.parents || stored[p.id] > 0).map((p) => (
            <KnsListItem key={p.id} focusId={`stock:${p.id}`} leading={<HofArt id={p.id} emoji={p.emoji} />} title={p.name} meta={`Wächst ${formatWait(p.growMs)}, braucht ${p.water} Wasser, bringt ${p.yield}.`} trailing={String(stored[p.id])} label={`${p.name}: ${stored[p.id]} im Vorrat`} />
          ))}
        </KnsList>
      </KnsSection>
      <KnsButton data-kns-id="hof-back" onClick={() => (window.location.hash = paths.brezelbach)}>
        Zurück zu Mutschelland
      </KnsButton>
    </KnsPage>
  );
}
