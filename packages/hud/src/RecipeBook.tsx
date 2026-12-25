import { KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AmountBar } from './AmountBar';
import { HudIconView } from './HudIconView';
import { neighbour } from './InventoryGrid';
import { MAX_CRAFT_TIMES, craftEta, defOf, recipeSeconds, type CraftQueue, type HudIcon, type ItemDef, type ItemId, type RecipeDef } from './light';

/*
 * Rezeptbuch (Abschnitt 5, H4 #1807; Plan „Inventar und Crafting“, Etappe 3): Rezepte als Bildkacheln, darüber das gewählte
 * Rezept groß mit den Zutaten als Plätzen („habe / brauche“), Menge und „Herstellen“ (gedrückt halten: eins nach dem
 * anderen). Haken an der Kachel: geht jetzt. Rezepte lassen sich anheften, wenn die Welt das anbietet. Rezepte mit
 * Herstellungszeit laufen in der Warteschlange; jeder Auftrag zeigt seinen Fortschritt und lässt sich abbrechen.
 *
 * Bedienung überall gleich: Maus und Finger tippen, Tastatur und Controller gehen mit Pfeilen bzw. Steuerkreuz durch die
 * Kacheln (das Fenster drum herum ist ein `KnsDialog`).
 */

export interface RecipeBookProps {
  recipes: readonly RecipeDef[];
  items: readonly ItemDef[];
  /** Vorrat je Gegenstand in den Behältern, aus denen hergestellt wird. */
  have: (item: ItemId) => number;
  /** Anteil von `have`, der in Kisten liegt; solche Zutaten bekommen eine kleine Kiste als Zeichen. */
  inChest?: (item: ItemId) => number;
  /** Namen der Stationen (`HudSpec.stations`) und welche in Reichweite sind. */
  stations?: readonly { id: string; label: string }[];
  near?: readonly string[];
  onCraft: (recipe: RecipeDef, times: number) => void;
  /** Warteschlange (nur bei Rezepten mit `seconds`). */
  queue?: CraftQueue | null;
  onCancel?: (job: number) => void;
  title?: string;
  /** Eigener Grund je Rezept (statt `recipeBlocker`), z. B. „Du brauchst: …“; `null`, wenn es geht. */
  blockerOf?: (recipe: RecipeDef) => string | null;
  /** Angeheftetes Rezept (Kennung) und Umschalter; ohne `onPin` gibt es das Anheften nicht. */
  pinned?: string | null;
  onPin?: (recipe: string | null) => void;
}

/** Wie oft ein Rezept mit dem Vorrat geht (0 = gar nicht). */
export function craftableTimes(recipe: RecipeDef, have: (item: ItemId) => number): number {
  let n = MAX_CRAFT_TIMES;
  for (const need of recipe.needs) n = Math.min(n, Math.floor(have(need.item) / need.count));
  return Math.max(0, n);
}

/** Grund, warum ein Rezept gerade nicht geht (für Anzeige und Vorleser); `null`, wenn es geht. */
export function recipeBlocker(recipe: RecipeDef, items: readonly ItemDef[], have: (item: ItemId) => number, stations: readonly { id: string; label: string }[] = [], near: readonly string[] = []): string | null {
  if (recipe.station && !near.includes(recipe.station)) return `Nur an der Station ${stations.find((s) => s.id === recipe.station)?.label ?? recipe.station}`;
  const missing = recipe.needs
    .map((n) => ({ n, lack: n.count - have(n.item) }))
    .filter((x) => x.lack > 0)
    .map(({ n, lack }) => `${lack} ${nameOf(items, n.item, lack)}`);
  return missing.length > 0 ? `Es fehlen ${missing.join(' und ')}` : null;
}

function nameOf(items: readonly ItemDef[], item: ItemId, count: number): string {
  const def = defOf(items, item);
  return count === 1 ? (def?.name ?? item) : (def?.plural ?? def?.name ?? item);
}

/** Abstand zweier Bilder der sich drehenden Vorschau (ms). */
const TURN_EVERY_MS = 125;

/** Ergebnis eines Rezepts: dreht sich, wenn das Symbol Drehbilder hat und Bewegung erwünscht ist. */
function TurningIcon({ icon }: { icon: HudIcon | undefined }) {
  const turn = icon?.kind === 'image' ? icon.turn : undefined;
  const src = icon?.kind === 'image' ? icon.src : null;
  const [frame, setFrame] = useState<string | null>(null);
  useEffect(() => {
    setFrame(null);
    if (!turn || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const frames = turn();
    if (frames.length < 2) return undefined;
    let i = 0;
    const timer = window.setInterval(() => {
      i = (i + 1) % frames.length;
      setFrame(frames[i]!);
    }, TURN_EVERY_MS);
    return () => window.clearInterval(timer);
    // `src` steht für den Gegenstand: `turn` ist bei jedem Zeichnen eine neue Funktion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  return <HudIconView icon={frame && icon?.kind === 'image' ? { ...icon, src: frame } : icon} />;
}

/** Erst nach dieser Haltezeit (ms) beginnt das Nacheinander-Herstellen. */
const HOLD_DELAY_MS = 450;
const HOLD_EVERY_MS = 280;

export function RecipeBook({ recipes, items, have, inChest, stations = [], near = [], onCraft, queue, onCancel, title = 'Herstellen', blockerOf, pinned = null, onPin }: RecipeBookProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [times, setTimes] = useState(1);
  const [onlyNow, setOnlyNow] = useState(false);
  const [made, setMade] = useState(0);
  const reasonOf = (r: RecipeDef) => (blockerOf ? blockerOf(r) : recipeBlocker(r, items, have, stations, near));
  const shown = useMemo(
    () => recipes.filter((r) => !onlyNow || !reasonOf(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipes, onlyNow, have, near, blockerOf],
  );
  const recipe = recipes.find((r) => r.id === chosen) ?? null;
  const max = recipe ? craftableTimes(recipe, have) : 0;
  const blocker = recipe ? reasonOf(recipe) : null;
  useEffect(() => {
    if (times > Math.max(1, max)) setTimes(Math.max(1, max));
  }, [max, times]);

  // Das gewählte Rezept steht oben in der Spalte: dorthin rollen. Wer mit Steuerkreuz oder Tasten gewählt hat, landet
  // gleich auf „Herstellen“ und muss nicht erst durch alle Kacheln zurück.
  const detail = useRef<HTMLDivElement>(null);
  const toCraft = useRef(false);
  useEffect(() => {
    detail.current?.scrollIntoView({ block: 'nearest' });
    if (toCraft.current) detail.current?.querySelector<HTMLButtonElement>('[data-hud-craft]:not(:disabled)')?.focus();
    toCraft.current = false;
  }, [chosen]);

  // Gedrückt halten: eins nach dem anderen, bis losgelassen wird oder etwas fehlt.
  const live = useRef({ recipe, blocker, onCraft });
  live.current = { recipe, blocker, onCraft };
  const hold = useRef<{ timer: number; repeated: boolean } | null>(null);
  const stop = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
  };
  useEffect(() => stop, []);
  const step = () => {
    const now = live.current;
    if (!hold.current || !now.recipe || now.blocker) return;
    hold.current.repeated = true;
    now.onCraft(now.recipe, 1);
    setMade((n) => n + 1);
    hold.current.timer = window.setTimeout(step, HOLD_EVERY_MS);
  };
  const press = () => {
    stop();
    hold.current = { timer: window.setTimeout(step, HOLD_DELAY_MS), repeated: false };
  };

  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!event.key.startsWith('Arrow')) return;
    const next = neighbour(event.currentTarget, event.key, '.hud-tile');
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  const out = recipe?.makes[0];
  return (
    <section className="hud-recipes" aria-label={title} data-hud-recipes="">
      <div className="hud-recipes-head">
        <h3 className="hud-recipes-title">{title}</h3>
        <button type="button" className="hud-tab" aria-pressed={onlyNow} onClick={() => setOnlyNow((on) => !on)}>
          Geht jetzt
        </button>
      </div>
      {recipe && out && (
        <div ref={detail} className="hud-recipe-detail" role="group" aria-label={`${recipe.name} herstellen`} data-hud-recipe={recipe.id}>
          <div className="hud-recipe-flow">
            <ul className="hud-needs" aria-label="Zutaten">
              {recipe.needs.map((n) => {
                // Der Beutel zählt zuerst: aus der Kiste kommt nur, was dort für die gewählte Menge fehlt.
                const stored = inChest?.(n.item) ?? 0;
                const chest = stored > 0 && have(n.item) - stored < n.count * Math.max(1, times);
                return (
                  <li key={n.item} className={`hud-need${have(n.item) >= n.count ? '' : ' hud-need-short'}`} title={nameOf(items, n.item, n.count)}>
                    <HudIconView key={made} icon={defOf(items, n.item)?.icon} />
                    <span className="hud-need-count">
                      {have(n.item)}/{n.count}
                    </span>
                    <span className="hud-need-name">{nameOf(items, n.item, n.count)}</span>
                    {chest && (
                      <span className="hud-need-chest" data-hud-from-chest="">
                        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                          <path d="M2 7V5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2M2 7h12v7H2zM8 6v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                        </svg>
                        <span className="hud-need-chest-text">aus der Kiste</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <span className="hud-recipe-arrow" aria-hidden="true">
              →
            </span>
            <div className="hud-recipe-result">
              <TurningIcon key={made} icon={defOf(items, out.item)?.icon} />
              <strong>
                {out.count}× {recipe.name}
              </strong>
            </div>
          </div>
          {blocker && <p className="hud-recipe-detail-text">{blocker}.</p>}
          {recipeSeconds(recipe) > 0 && <p className="hud-recipe-detail-text">Dauert {recipeSeconds(recipe)} s.</p>}
          {!blocker && <AmountBar max={max} value={times} onChange={setTimes} />}
          <div className="hud-recipe-actions">
            <KnsButton
              variant="primary"
              data-hud-craft={recipe.id}
              disabled={Boolean(blocker) || max < 1}
              aria-label={blocker ? `Herstellen geht nicht: ${blocker}` : `${recipe.name} ${times}× herstellen`}
              onPointerDown={press}
              onPointerUp={stop}
              onPointerLeave={stop}
              onPointerCancel={stop}
              onContextMenu={(event) => event.preventDefault()}
              onClick={() => {
                // Nach dem Halten zählt das Loslassen nicht noch einmal.
                const repeated = hold.current?.repeated;
                hold.current = null;
                if (repeated) return;
                onCraft(recipe, Math.max(1, Math.min(times, max)));
                setMade((n) => n + 1);
              }}
            >
              Herstellen
            </KnsButton>
            {onPin && (
              <KnsButton aria-pressed={pinned === recipe.id} onClick={() => onPin(pinned === recipe.id ? null : recipe.id)}>
                {pinned === recipe.id ? 'Lösen' : 'Anheften'}
              </KnsButton>
            )}
          </div>
        </div>
      )}
      <div className="hud-tiles" role="group" aria-label="Rezepte">
        {shown.map((r) => {
          const made1 = r.makes[0];
          const block = reasonOf(r);
          const needs = r.needs
            .map((n) => {
              const stored = inChest?.(n.item) ?? 0;
              return `${n.count} ${nameOf(items, n.item, n.count)} (${have(n.item)} da${stored > 0 ? `, davon ${stored} in der Kiste` : ''})`;
            })
            .join(', ');
          return (
            <button
              key={r.id}
              type="button"
              className={`hud-tile${block ? ' hud-tile-blocked' : ''}`}
              aria-pressed={r.id === chosen}
              aria-label={`${r.name}: ${needs}. ${block ?? 'Geht.'}`}
              data-hud-rezept={r.id}
              onKeyDown={keyDown}
              onClick={(event) => {
                // `detail` 0: nicht mit Zeiger oder Finger ausgelöst.
                toCraft.current = event.detail === 0 && r.id !== chosen;
                setChosen(r.id);
                setTimes(1);
              }}
            >
              <HudIconView icon={made1 ? defOf(items, made1.item)?.icon : null} />
              <span className="hud-tile-name">{r.name}</span>
              {!block && (
                <span className="hud-tile-ok" aria-hidden="true">
                  ✓
                </span>
              )}
              {pinned === r.id && <span className="hud-tile-pin" aria-hidden="true" />}
            </button>
          );
        })}
        {shown.length === 0 && <p className="hud-recipe-detail-text">Gerade geht nichts. Sammle noch etwas.</p>}
      </div>
      {queue && queue.jobs.length > 0 && (
        <div className="hud-queue" role="group" aria-label="Warteschlange">
          <h4 className="hud-queue-title">In Arbeit</h4>
          <ol className="hud-queue-list">
            {queue.jobs.map((job, i) => {
              const r = recipes.find((x) => x.id === job.recipe);
              const done = job.total > 0 ? Math.round(((job.total - job.left) / job.total) * 100) : 100;
              const state = job.left <= 0 ? 'wartet auf Platz' : i === 0 ? 'läuft' : 'wartet';
              const eta = craftEta(queue, job.id);
              return (
                <li key={job.id} className="hud-queue-job" data-hud-job={job.id}>
                  <span className="hud-queue-name">
                    {job.times}× {r?.name ?? job.recipe}
                  </span>
                  <span className="hud-queue-bar" role="progressbar" aria-label={`${r?.name ?? job.recipe}, ${state}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}>
                    <span className="hud-queue-fill" style={{ width: `${done}%` }} />
                  </span>
                  <span className="hud-queue-state">{i === 0 && eta !== null && job.left > 0 ? `${state}, etwa ${Math.ceil(eta)} s` : state}</span>
                  {onCancel && (
                    <KnsButton variant="quiet" data-hud-cancel={job.id} onClick={() => onCancel(job.id)} aria-label={`${r?.name ?? job.recipe} abbrechen, Zutaten zurück`}>
                      Abbrechen
                    </KnsButton>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
