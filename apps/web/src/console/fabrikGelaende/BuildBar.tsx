/*
 * Bauleiste der Fabrik mit Aufklebern: Häuser nach dem sortiert, was sie tun, mit Bild, Name und „was rein, was raus“, darunter
 * die Werkzeuge als große Bildknöpfe. Selten Gebrauchtes steckt hinter „Mehr“. Nur Darstellung; was ein Knopf tut, steht in
 * `HillBuild.tsx`.
 */
import { BUILDING, BUILDINGS, RECIPES, WARES, defaultRecipe, type BuildingKey } from '@brett-und-blatt/fabrik';
import { useState, type ReactNode } from 'react';
import type { Price } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { Sticker, isArt, type ArtName } from './sticker';

export const houseName = (type: number): string => (type === BUILDING['undershot-wheel'] ? 'Wasserrad' : BUILDINGS[type]!.name);
export const houseArt = (type: number): ArtName => {
  const key = BUILDINGS[type]!.key;
  return isArt(key) ? key : 'bauen';
};

interface Group { id: string; label: string; art: ArtName; houses: readonly BuildingKey[] }
export const HOUSE_GROUPS: readonly Group[] = [
  { id: 'holen', label: 'Holen', art: 'quarry', houses: ['quarry', 'clay-pit', 'gravel-bank', 'sand-pit', 'ore-mine', 'shale-quarry', 'salt-spring', 'trading-post', 'woodlot', 'field', 'well'] },
  { id: 'machen', label: 'Machen', art: 'sawmill', houses: ['stonemason', 'crusher', 'sawmill', 'mill', 'kneading-room', 'oven', 'carpentry', 'sleeper-works', 'wheelwright'] },
  { id: 'feuer', label: 'Feuer', art: 'smithy', houses: ['charcoal-pile', 'brickworks', 'lime-kiln', 'mortar-hut', 'pottery', 'kiln', 'ash-house', 'glassworks', 'copper-works', 'foundry', 'furnace', 'nail-forge', 'smithy', 'gear-forge', 'rolling-mill'] },
  { id: 'werken', label: 'Werken', art: 'loom', houses: ['rag-collector', 'paper-mill', 'print-shop', 'retort', 'ink-kitchen', 'tannery', 'book-press', 'flax-field', 'ropery', 'scaffold-works', 'pasture', 'spinning-room', 'loom', 'belt-maker', 'dye-works', 'joinery', 'lathe', 'sewing-room', 'game-packer'] },
  { id: 'hof', label: 'Hof', art: 'sheep-pen', houses: ['farm-field', 'field-plot', 'hen-run', 'sheep-pen', 'goat-pen', 'cow-pen', 'ranch', 'fence'] },
  { id: 'lagern', label: 'Lagern', art: 'store', houses: ['stack-yard', 'warehouse', 'store', 'landing', 'griffin-roost'] },
  { id: 'kraft', label: 'Antrieb', art: 'undershot-wheel', houses: ['undershot-wheel', 'shaft'] },
  { id: 'extra', label: 'Extra', art: 'target', houses: ['target', 'sorter', 'tip', 'earth-loader'] },
];
const groupOf = (type: number): string => HOUSE_GROUPS.find((g) => g.houses.includes(BUILDINGS[type]!.key as BuildingKey))?.id ?? HOUSE_GROUPS[0]!.id;

/** Was Häuser ohne Rezept tun. */
const DOES: Partial<Record<BuildingKey, string>> = {
  'stack-yard': 'Hier warten die Waren. Ein Träger bringt sie zu den Häusern daneben.',
  warehouse: 'Ein großes Lager mit Träger.',
  store: 'Eine einfache Kiste für Waren.',
  landing: 'Ein Steg am Fluss. Von Anleger zu Anleger fährt ein Kahn.',
  'undershot-wheel': 'Dreht sich im Wasser und macht Häuser schneller.',
  shaft: 'Bringt die Drehung vom Wasserrad weiter.',
  'farm-field': 'Erntet die Ackerstücke, die an ihm hängen: je mehr, desto schneller.',
  'field-plot': 'Acker zum Hinziehen. Leg ihn an einen bestellten Acker.',
  'hen-run': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Hühner ziehen ein.',
  'sheep-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Schafe ziehen ein.',
  'goat-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Ziegen ziehen ein.',
  'cow-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Kühe ziehen ein.',
  ranch: 'Gibt Häute. Mit Gehege und Rezept „Fleisch“ auch Fleisch.',
  fence: 'Zaun zum Hinziehen. Ein Gehege muss ringsum zu sein.',
  target: 'Hier werden fertige Waren abgegeben. Sie versorgen die Siedlung.',
  sorter: 'Schickt eine Ware geradeaus und den Rest zur Seite.',
  tip: 'Kippt die Erde auf die Halde.',
  'earth-loader': 'Lädt die Erde von der Halde auf eine Bahn.',
};

function Ware({ ware, n, always }: { ware: number; n: number; always?: boolean }) {
  const { key, name } = WARES[ware]!;
  return (
    <span className="hfa-ware">
      {isArt(key) && <Sticker art={key} size={28} />}
      <span>{n > 1 || always ? `${n} ` : ''}{name}</span>
    </span>
  );
}

/** Was ein Haus braucht und was herauskommt. */
function Recipe({ type, chosen }: { type: number; chosen?: number }) {
  const recipe = RECIPES[chosen ?? defaultRecipe(type)];
  const does = DOES[BUILDINGS[type]!.key as BuildingKey];
  return (
    <p className="hfa-rezept" data-testid="hill-rezept">
      {recipe ? (
        <>
          {does && recipe.herd ? <span>{does}</span> : null}
          {recipe.inputs.map(([ware, n]) => <Ware key={ware} ware={ware} n={n} />)}
          <span className="hfa-pfeil">{recipe.inputs.length > 0 ? 'wird zu' : 'holt'}</span>
          {recipe.outputs.map(([ware, n]) => <Ware key={ware} ware={ware} n={n} />)}
        </>
      ) : does}
    </p>
  );
}

/** Was das gewählte Haus kostet, als Bilder mit Zahl; dazu, was fehlt. Was da ist, steht im „Vorrat“ (`Supply.tsx`). */
export function PriceLine({ price, short, canUnload, onUnload }: {
  price: Price; short: string | null; canUnload: boolean; onUnload: () => void;
}) {
  const goods = (list: Price) => list.map(([ware, n]) => <Ware key={ware} ware={ware} n={n} always />);
  return (
    <div className="hfa-preis" data-testid="hill-preis">
      <div role="status">
        <p><b>Kostet:</b> {price.length === 0 ? 'nichts' : goods(price)}</p>
        {short && <p className="hfa-fehlt">{short}</p>}
      </div>
      {canUnload && (
        <button type="button" onClick={onUnload}>
          <Sticker art="beutel" size={30} />
          Beutel abladen
        </button>
      )}
    </div>
  );
}

export function HousePicker({ selected, recipe, onPick, offers, lacks, price, info }: {
  selected: number; onPick: (type: number) => void;
  /** Gewähltes Rezept, wenn das Haus mehrere hat. */
  recipe?: number;
  /** Gibt es dieses Haus auf diesem Platz? */
  offers: (type: number) => boolean;
  /** Reicht das Material für dieses Haus nicht? */
  lacks: (type: number) => boolean;
  price: ReactNode;
  /** Knopf „Info“ zum gewählten Haus, samt Karte. */
  info: ReactNode;
}) {
  const [open, setOpen] = useState(() => groupOf(selected));
  const [seen, setSeen] = useState(selected);
  // Wählt etwas anderes (Controller, Tasten) ein Haus, klappt seine Gruppe auf.
  if (seen !== selected) {
    setSeen(selected);
    setOpen(groupOf(selected));
  }
  const group = HOUSE_GROUPS.find((g) => g.id === open)!;
  return (
    <div className="hfa-bauhaus">
      <div className="hfa-wahl">
        <div className="hfa-gruppen" role="group" aria-label="Art wählen">
          {HOUSE_GROUPS.map((g) => (
            <button key={g.id} type="button" data-knopf={g.id} aria-pressed={g.id === open} onClick={() => setOpen(g.id)}>
              <Sticker art={g.art} size={26} />
              {g.label}
            </button>
          ))}
        </div>
        <div className="hfa-liste" role="group" aria-label="Haus wählen">
          {group.houses.filter((key) => offers(BUILDING[key])).map((key) => {
            const type = BUILDING[key];
            return (
              <button key={key} type="button" data-knopf={key} className="hfa-kachel" aria-pressed={type === selected} data-fehlt={lacks(type) ? '' : undefined} onClick={() => onPick(type)}>
                <Sticker art={houseArt(type)} size={44} />
                {houseName(type)}
                {lacks(type) && <span className="hfa-marke">fehlt</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="hfa-fusszeile">
        {price}
        {info}
      </div>
      <Recipe type={selected} chosen={recipe} />
    </div>
  );
}

export interface ToolButton { id: string; label: string; art: ArtName; pressed?: boolean; disabled?: boolean; focus?: boolean; onPress: () => void }

/** Die Werkzeuge; `more` erscheint erst nach „Mehr“ oder solange eins davon benutzt wird. */
export function ToolRow({ tools, more }: { tools: readonly ToolButton[]; more: readonly ToolButton[] }) {
  const [wanted, setWanted] = useState(false);
  const open = wanted || more.some((t) => t.pressed);
  const button = (t: ToolButton) => (
    <button key={t.id} type="button" data-knopf={t.id} className="hfa-werkzeug" aria-pressed={t.pressed} disabled={t.disabled} data-bub-autofocus={t.focus ? '' : undefined} onClick={t.onPress}>
      <Sticker art={t.art} size={36} />
      {t.label}
    </button>
  );
  return (
    <div className="hfa-werkzeuge" role="group" aria-label="Werkzeuge">
      {open && <div className="hfa-mehr">{more.map(button)}</div>}
      <div className="hfa-haupt">
        {tools.map(button)}
        <button type="button" className="hfa-werkzeug" aria-expanded={open} onClick={() => setWanted(!open)}>
          <Sticker art="mehr" size={36} />
          Mehr
        </button>
      </div>
    </div>
  );
}
