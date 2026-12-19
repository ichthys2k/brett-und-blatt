import { KnsButton, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { AmountBar } from './AmountBar';
import { HudIconView } from './HudIconView';
import { MAX_CRAFT_TIMES, craftEta, defOf, recipeSeconds, type CraftQueue, type ItemDef, type ItemId, type RecipeDef } from './light';

/*
 * Rezeptbuch (Abschnitt 5, H4 #1807): Liste der Rezepte aus `KnsList`, je Zeile Ergebnis, Zutaten mit „habe/brauche“ und
 * der Grund, wenn es noch nicht geht („Es fehlen 2 Holz“, „Nur an der Werkbank“). Wählen, dann „Herstellen“ – mit der
 * Mengenleiste (`AmountBar`) für mehrere auf einmal. Rezepte mit Herstellungszeit laufen in der Warteschlange; jeder Auftrag
 * zeigt seinen Fortschritt und lässt sich abbrechen (die Zutaten kommen zurück). Kein Countdown, nichts verfällt.
 *
 * Bedienung überall gleich: Maus und Finger tippen, die Tastatur nimmt Tab/Enter, der Controller bewegt den Fokus mit dem
 * Steuerkreuz und drückt mit A (das Fenster drum herum ist ein `KnsDialog`).
 */

export interface RecipeBookProps {
  recipes: readonly RecipeDef[];
  items: readonly ItemDef[];
  /** Vorrat je Gegenstand in den Behältern, aus denen hergestellt wird. */
  have: (item: ItemId) => number;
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
    .map(({ n, lack }) => `${lack} ${lack === 1 ? (defOf(items, n.item)?.name ?? n.item) : (defOf(items, n.item)?.plural ?? defOf(items, n.item)?.name ?? n.item)}`);
  return missing.length > 0 ? `Es fehlen ${missing.join(' und ')}` : null;
}

function nameOf(items: readonly ItemDef[], item: ItemId, count: number): string {
  const def = defOf(items, item);
  return count === 1 ? (def?.name ?? item) : (def?.plural ?? def?.name ?? item);
}

export function RecipeBook({ recipes, items, have, stations = [], near = [], onCraft, queue, onCancel, title = 'Herstellen', blockerOf }: RecipeBookProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [times, setTimes] = useState(1);
  const recipe = recipes.find((r) => r.id === chosen) ?? null;
  const max = recipe ? craftableTimes(recipe, have) : 0;
  const reasonOf = (r: RecipeDef) => (blockerOf ? blockerOf(r) : recipeBlocker(r, items, have, stations, near));
  const blocker = recipe ? reasonOf(recipe) : null;
  useEffect(() => {
    if (times > Math.max(1, max)) setTimes(Math.max(1, max));
  }, [max, times]);

  const rows = useMemo(
    () =>
      recipes.map((r) => {
        const out = r.makes[0];
        const block = reasonOf(r);
        const needs = r.needs.map((n) => `${n.count} ${nameOf(items, n.item, n.count)} (${have(n.item)} da)`).join(', ');
        const extra = [recipeSeconds(r) > 0 ? `dauert ${recipeSeconds(r)} s` : '', r.station ? `an der Station ${stations.find((s) => s.id === r.station)?.label ?? r.station}` : ''].filter(Boolean).join(', ');
        return { r, out, block, needs, extra };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipes, items, have, stations, near, blockerOf],
  );

  return (
    <section className="hud-recipes" aria-label={title} data-hud-recipes="">
      <h3 className="hud-recipes-title">{title}</h3>
      <KnsList className="hud-recipe-list">
        {rows.map(({ r, out, block, needs, extra }) => (
          <KnsListItem
            key={r.id}
            className={`hud-recipe${r.id === chosen ? ' hud-recipe-chosen' : ''}${block ? ' hud-recipe-blocked' : ''}`}
            focusId={`rezept:${r.id}`}
            leading={<HudIconView icon={out ? defOf(items, out.item)?.icon : null} />}
            title={`${out ? `${out.count}× ` : ''}${r.name}`}
            meta={`${needs}${extra ? ` · ${extra}` : ''}`}
            trailing={<span className={`hud-recipe-state${block ? ' hud-recipe-state-block' : ''}`}>{block ? 'Fehlt noch' : r.id === chosen ? 'Gewählt' : 'Geht'}</span>}
            label={`${r.name}: ${needs}${extra ? `, ${extra}` : ''}. ${block ?? 'Geht.'}`}
            onActivate={() => {
              setChosen(r.id);
              setTimes(1);
            }}
          />
        ))}
      </KnsList>
      {recipe && (
        <div className="hud-recipe-detail" role="group" aria-label={`${recipe.name} herstellen`} data-hud-recipe={recipe.id}>
          <p className="hud-recipe-detail-text">{blocker ? `${recipe.name}: ${blocker}.` : `${recipe.name}: ${times}× herstellen.`}</p>
          {!blocker && <AmountBar max={max} value={times} onChange={setTimes} />}
          <KnsButton
            variant="primary"
            data-hud-craft={recipe.id}
            disabled={Boolean(blocker) || max < 1}
            aria-label={blocker ? `Herstellen geht nicht: ${blocker}` : `${recipe.name} ${times}× herstellen`}
            onClick={() => onCraft(recipe, Math.max(1, Math.min(times, max)))}
          >
            Herstellen
          </KnsButton>
        </div>
      )}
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
