import type { TafelButton, TafelModel, TafelRow } from '@brett-und-blatt/hud/light';

/*
 * Tafeln für Basteln, Ofen und Kisten in VR: dieselben Daten und Handlungen wie die Fenster am Bildschirm, nur als
 * `TafelModel` beschrieben (ein Zeichenaufruf). Rein, ohne three und React; die Bühne führt die gemeldeten Kennungen aus.
 */

/** Einträge je Seite (vier Reihen zu drei Knöpfen bzw. drei Reihen bei Kisten). */
export const RECIPES_PER_PAGE = 12;
export const SLOTS_PER_PAGE = 9;
const PER_ROW = 3;

export function pageOf<T>(all: readonly T[], page: number, size: number): { items: readonly T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(all.length / size));
  const p = Math.max(0, Math.min(pages - 1, page));
  return { items: all.slice(p * size, (p + 1) * size), page: p, pages };
}

function grid(buttons: readonly TafelButton[]): TafelRow[] {
  const rows: TafelRow[] = [];
  for (let i = 0; i < buttons.length; i += PER_ROW) rows.push({ kind: 'buttons', buttons: buttons.slice(i, i + PER_ROW) });
  return rows;
}

/** Blätterzeile; ohne zweite Seite gibt es sie nicht. Kennungen `<prefix>:<Seite>`. */
function pager(prefix: string, page: number, pages: number): TafelRow[] {
  if (pages < 2) return [];
  return [
    {
      kind: 'chips',
      chips: [
        { id: `${prefix}:${page - 1}`, label: '◀ Zurück', disabled: page <= 0 },
        { id: '', label: `Seite ${page + 1} von ${pages}`, disabled: true },
        { id: `${prefix}:${page + 1}`, label: 'Weiter ▶', disabled: page >= pages - 1 },
      ],
    },
  ];
}

const close: TafelButton = { id: 'close', label: 'Schließen', tone: 'quiet' };
const noteRows = (note: string | null | undefined): TafelRow[] => (note ? [{ kind: 'text', text: note, tone: 'accent', size: 'small' }] : []);

export interface VrRecipe {
  id: string;
  /** Name mit Ergebnisanzahl, z. B. „Planken ×2“. */
  label: string;
  /** „1 Holz (du hast 12)“. */
  need: string;
  /** Warum es gerade nicht geht, sonst `null`. */
  blocker: string | null;
}

/** Rezeptknöpfe samt Kopf zum gewählten Rezept. */
function recipeRows(recipes: readonly VrRecipe[], page: number, selected: string | null, verb: string): TafelRow[] {
  const view = pageOf(recipes, page, RECIPES_PER_PAGE);
  const chosen = recipes.find((r) => r.id === selected) ?? null;
  const detail: TafelRow[] = chosen
    ? [
        { kind: 'text', text: `${chosen.label}: braucht ${chosen.need}`, size: 'small' },
        ...(chosen.blocker ? [{ kind: 'text' as const, text: chosen.blocker, tone: 'muted' as const, size: 'small' as const }] : []),
        {
          kind: 'buttons',
          buttons: [
            { id: 'make:1', label: verb, tone: 'primary', disabled: chosen.blocker !== null },
            { id: 'make:5', label: `${verb} ×5`, disabled: chosen.blocker !== null },
          ],
        },
      ]
    : [{ kind: 'text', text: 'Wähle ein Rezept. ✓ heißt: geht jetzt.', tone: 'muted', size: 'small' }];
  return [
    ...detail,
    { kind: 'gap' },
    ...grid(view.items.map((r) => ({ id: `r:${r.id}`, label: r.blocker ? r.label : `✓ ${r.label}`, active: r.id === selected }))),
    ...pager('pg', view.page, view.pages),
  ];
}

export function craftTafel(o: {
  title: string;
  note?: string | null;
  recipes: readonly VrRecipe[];
  page: number;
  selected: string | null;
  onlyReady: boolean;
  /** Werkzeuge pflegen und Ausbau der Werkbank. */
  extras?: readonly TafelButton[];
}): TafelModel {
  const shown = o.onlyReady ? o.recipes.filter((r) => !r.blocker || r.id === o.selected) : o.recipes;
  return {
    id: 'vr-basteln',
    title: o.title,
    rows: [
      ...noteRows(o.note),
      ...recipeRows(shown, o.page, o.selected, 'Herstellen'),
      ...grid(o.extras ?? []),
      { kind: 'buttons', buttons: [{ id: 'filter', label: 'Nur was geht', active: o.onlyReady }, close] },
    ],
  };
}

export function ovenTafel(o: {
  title: string;
  note?: string | null;
  recipes: readonly VrRecipe[];
  page: number;
  selected: string | null;
  /** „2× Glas“; leer, wenn nichts abzuholen ist. */
  done: string;
  /** Laufende Aufträge: Nummer wie in der Warteschlange, Text mit Restzeit. */
  queue: readonly { n: number; label: string }[];
  locked?: string | null;
}): TafelModel {
  return {
    id: 'vr-ofen',
    title: o.title,
    rows: [
      ...noteRows(o.locked ?? o.note),
      ...(o.done ? [{ kind: 'buttons' as const, buttons: [{ id: 'collect', label: `Abholen (${o.done})`, tone: 'primary' as const, disabled: Boolean(o.locked) }] }] : []),
      ...(o.queue.length > 0
        ? [{ kind: 'text' as const, text: 'Im Ofen (antippen bricht ab):', tone: 'muted' as const, size: 'small' as const }, ...grid(o.queue.map((q) => ({ id: `cancel:${q.n}`, label: q.label, disabled: Boolean(o.locked) })))]
        : []),
      ...recipeRows(o.recipes, o.page, o.selected, 'Hineinlegen'),
      { kind: 'buttons', buttons: [close] },
    ],
  };
}

export interface VrStack {
  /** Platz im Behälter. */
  index: number;
  label: string;
}

export function chestTafel(o: {
  title: string;
  note?: string | null;
  chest: readonly VrStack[];
  bag: readonly VrStack[];
  chestPage: number;
  bagPage: number;
}): TafelModel {
  const chest = pageOf(o.chest, o.chestPage, SLOTS_PER_PAGE);
  const bag = pageOf(o.bag, o.bagPage, SLOTS_PER_PAGE);
  return {
    id: 'vr-kiste',
    title: o.title,
    rows: [
      ...noteRows(o.note),
      { kind: 'text', text: o.chest.length > 0 ? 'In der Kiste (antippen nimmt heraus):' : 'Die Kiste ist leer.', tone: 'muted', size: 'small' },
      ...grid(chest.items.map((s) => ({ id: `take:${s.index}`, label: s.label }))),
      ...pager('cp', chest.page, chest.pages),
      { kind: 'gap' },
      { kind: 'text', text: o.bag.length > 0 ? 'Im Beutel (antippen legt hinein):' : 'Dein Beutel ist leer.', tone: 'muted', size: 'small' },
      ...grid(bag.items.map((s) => ({ id: `put:${s.index}`, label: s.label }))),
      ...pager('bp', bag.page, bag.pages),
      { kind: 'buttons', buttons: [{ id: 'all', label: 'Alles nehmen', disabled: o.chest.length === 0 }, close] },
    ],
  };
}
