import type { CrestProgress, Unlock } from './player-crest';

/*
 * Spielfigur eines Passes (#1579): das Kind selbst und sein Tierbegleiter, beide aus Teilen an einem Skelett gebaut,
 * beide animierbar und anziehbar. Gespeichert und übertragen wird nur ein kurzer Text in fester Reihenfolge, z. B.
 * `haut:2;haare:zoepfe.2;augen:gross;mund:lachen;brille:rund.5;hut:zauberhut.6;oben:pulli.3;unten:hose.5;
 * schuhe:turnschuh.0;extra:schal.1;tier:fuchs;fell:0;muster:keins;thut:keine.0;tbrille:keine.0;thals:schal.1;raum:0`.
 * Ein Teil ist `<form>.<farbe>`, die Farbe ein Platz in der festen Palette.
 *
 * Dieses Modul ist rein und ohne Browser: Die Oberfläche (`packages/ui/src/figure`), die Web-App, später der
 * Familienbildschirm und andere Zeichner (Sprite-Blatt, 3D) lesen dieselbe Beschreibung. Was nicht erlaubt ist, fällt
 * beim Lesen auf die Vorgabe zurück – nie wird fremder Text gezeichnet. Skelett und Bewegungen sind ebenfalls Daten,
 * damit jedes Spiel und jeder Zeichner dieselben Clips abspielen kann.
 */

// ---------------------------------------------------------------- Farben

/** Hauttöne von hell bis dunkel; nie gesperrt. */
export const FIGURE_SKIN = ['#fde0c8', '#f6c9a2', '#e8b48a', '#d39a6a', '#b9784a', '#935a35', '#6f4226', '#4b2c19'] as const;
/** Haarfarben; nie gesperrt. */
export const FIGURE_HAIR_COLORS = ['#1f1a17', '#4a2e1e', '#7a4a28', '#c58b3a', '#e9c56b', '#b5462a', '#9aa0a6', '#3b6fd8', '#e46aa8', '#2f9e6b'] as const;
/** Kleider- und Zubehörfarben; nie gesperrt. Seit 14.12.2026 hinten die Tavernenfarben der Stilbibel (Gold, Weinrot, Tannengrün, Nachtblau, Samtviolett). */
export const FIGURE_COLORS = ['#e2574c', '#f29c38', '#f2c84b', '#5cb85c', '#2f9e8f', '#3b82d8', '#6a5acd', '#d466a8', '#f4f1e6', '#8a5a3b', '#9aa3ad', '#2b2622', '#c9a227', '#7a1f2b', '#2f5d3a', '#1f2f5a', '#4b2a5a'] as const;
/** Fellfarben der Tierbegleiter; `-1` heißt „wie die Art“ (Fuchs orange, Bär braun …). */
export const FIGURE_FUR = ['#e8823a', '#8a5a3b', '#d8cfc4', '#8f969e', '#2b2622', '#f2c84b', '#f4f1e6', '#c0603a', '#6a5acd', '#e46aa8'] as const;

// ---------------------------------------------------------------- Teile

// Seit 14.12.2026 von kindlich bis Teenager (Wunsch: „kindgemäß, aber mit Coolness-Faktor“, passend zur Stilbibel):
// Statur, Brauen, lässige Blicke und Frisuren, dazu Märchen- und Fantasy-Teile aus Narrenhof und Drachenspiel statt
// moderner Kleidung (Stilbibel: keine modernen Kleider und Gegenstände). Neue Formen nur hinten anhängen.
export const FIGURE_HAIR = ['kurz', 'lang', 'zoepfe', 'locken', 'igel', 'dutt', 'keine', 'seitlich', 'undercut', 'zopf', 'wuschel', 'stoppel'] as const;
export const FIGURE_EYES = ['gross', 'punkt', 'froh', 'zwinker', 'sterne', 'laessig', 'entschlossen', 'seitenblick'] as const;
/** Augenbrauen in Haarfarbe; `keine` ist die Vorgabe (so sahen alle Figuren vor den Brauen aus). */
export const FIGURE_BROWS = ['keine', 'sanft', 'wild', 'skeptisch'] as const;
export const FIGURE_MOUTHS = ['lachen', 'laecheln', 'grinsen', 'staunen', 'zunge', 'schief', 'gerade', 'zahnluecke'] as const;
/** Statur: `klein` (ganz kindlich, noch größerer Kopf), `kind` (Vorgabe) oder `gross` (Teenager: kleinerer Kopf, ohne Pausbacken). */
export const FIGURE_BUILDS = ['kind', 'gross', 'klein'] as const;
/** Ohren: rund oder spitz wie bei Elfen. */
export const FIGURE_EARS = ['rund', 'spitz'] as const;
export const FIGURE_GLASSES = ['keine', 'rund', 'eckig', 'stern', 'herz', 'sonne', 'maske', 'augenklappe', 'monokel'] as const;
export const FIGURE_HATS = ['keine', 'zauberhut', 'muetze', 'kappe', 'schleife', 'blumen', 'pirat', 'krone', 'helm', 'barett', 'kapuze', 'narrenkappe', 'bandana', 'hoerner', 'stirnreif'] as const;
export const FIGURE_TOPS = ['tshirt', 'pulli', 'ringel', 'kleid', 'ruestung', 'lederwams', 'kapuzenmantel', 'wappenrock', 'narrenwams', 'magierrobe'] as const;
export const FIGURE_BOTTOMS = ['hose', 'kurz', 'rock', 'latz', 'reithose', 'pluderhose', 'narrenbeine'] as const;
export const FIGURE_SHOES = ['turnschuh', 'stiefel', 'keine', 'stulpenstiefel', 'schnabelschuhe'] as const;
export const FIGURE_EXTRAS = ['keine', 'schal', 'rucksack', 'umhang', 'fluegel', 'amulett', 'halskrause', 'drachenfluegel', 'laute', 'zauberstab', 'marotte'] as const;
/** Arten der Tierbegleiter (Grundform Vierbeiner); `keins` = ohne Begleiter. */
export const FIGURE_PETS = ['fuchs', 'baer', 'hase', 'katze', 'keins', 'drache'] as const;
export const FIGURE_PATTERNS = ['keins', 'punkte', 'streifen', 'bauch'] as const;
export const FIGURE_NECKS = ['keine', 'schal', 'halsband', 'fliege', 'amulett', 'halskrause'] as const;

export type FigureHair = (typeof FIGURE_HAIR)[number];
export type FigureEyes = (typeof FIGURE_EYES)[number];
export type FigureMouth = (typeof FIGURE_MOUTHS)[number];
export type FigureBrows = (typeof FIGURE_BROWS)[number];
export type FigureBuild = (typeof FIGURE_BUILDS)[number];
export type FigureEars = (typeof FIGURE_EARS)[number];
export type FigureGlasses = (typeof FIGURE_GLASSES)[number];
export type FigureHat = (typeof FIGURE_HATS)[number];
export type FigureTop = (typeof FIGURE_TOPS)[number];
export type FigureBottom = (typeof FIGURE_BOTTOMS)[number];
export type FigureShoes = (typeof FIGURE_SHOES)[number];
export type FigureExtra = (typeof FIGURE_EXTRAS)[number];
export type FigurePetKind = (typeof FIGURE_PETS)[number];
export type FigurePattern = (typeof FIGURE_PATTERNS)[number];
export type FigureNeck = (typeof FIGURE_NECKS)[number];

/** Ein Teil mit Form und Farbe (Platz in der Palette des Platzes). */
export interface FigurePart<F extends string> {
  form: F;
  color: number;
}

export interface FigurePet {
  kind: FigurePetKind;
  /** Platz in `FIGURE_FUR`, `-1` = Farbe der Art. */
  fur: number;
  pattern: FigurePattern;
  hat: FigurePart<FigureHat>;
  glasses: FigurePart<FigureGlasses>;
  neck: FigurePart<FigureNeck>;
}

export interface FigureSpec {
  skin: number;
  hair: FigurePart<FigureHair>;
  eyes: FigureEyes;
  brows: FigureBrows;
  mouth: FigureMouth;
  build: FigureBuild;
  ears: FigureEars;
  glasses: FigurePart<FigureGlasses>;
  hat: FigurePart<FigureHat>;
  top: FigurePart<FigureTop>;
  bottom: FigurePart<FigureBottom>;
  shoes: FigurePart<FigureShoes>;
  extra: FigurePart<FigureExtra>;
  pet: FigurePet;
  /** Soll die Figur im Spieleraum neben dem Namen erscheinen? Vorgabe aus. */
  inRoom: boolean;
}

export const DEFAULT_FIGURE: FigureSpec = {
  skin: 1,
  hair: { form: 'kurz', color: 2 },
  eyes: 'gross',
  brows: 'keine',
  mouth: 'laecheln',
  build: 'kind',
  ears: 'rund',
  glasses: { form: 'keine', color: 5 },
  hat: { form: 'keine', color: 5 },
  top: { form: 'tshirt', color: 5 },
  bottom: { form: 'hose', color: 11 },
  shoes: { form: 'turnschuh', color: 0 },
  extra: { form: 'keine', color: 0 },
  pet: { kind: 'fuchs', fur: -1, pattern: 'keins', hat: { form: 'keine', color: 6 }, glasses: { form: 'keine', color: 5 }, neck: { form: 'keine', color: 0 } },
  inRoom: false,
};

/** Deutsche Namen aller Formen, für Vorlesen, `aria-label` und Hinweise. */
export const FIGURE_LABELS: Readonly<Record<string, string>> = {
  kurz: 'kurze Haare', lang: 'lange Haare', zoepfe: 'Zöpfe', locken: 'Locken', igel: 'Igelfrisur', dutt: 'Dutt',
  gross: 'große Augen', punkt: 'Punktaugen', froh: 'fröhliche Augen', zwinker: 'zwinkern', sterne: 'Sternaugen',
  lachen: 'lachen', laecheln: 'lächeln', grinsen: 'grinsen', staunen: 'staunen', zunge: 'Zunge zeigen',
  keine: 'nichts', rund: 'runde Brille', eckig: 'eckige Brille', stern: 'Sternbrille', herz: 'Herzbrille', sonne: 'Sonnenbrille',
  zauberhut: 'Zauberhut', muetze: 'Mütze', kappe: 'Kappe', schleife: 'Schleife', blumen: 'Blumenkranz', pirat: 'Piratenhut', krone: 'Krone', helm: 'Ritterhelm',
  tshirt: 'T-Shirt', pulli: 'Pulli', ringel: 'Ringelshirt', kleid: 'Kleid', ruestung: 'Rüstung',
  hose: 'lange Hose', rock: 'Rock', latz: 'Latzhose',
  turnschuh: 'Turnschuhe', stiefel: 'Stiefel',
  schal: 'Schal', rucksack: 'Rucksack', umhang: 'Umhang', fluegel: 'Flügel',
  fuchs: 'Fuchs', baer: 'Bär', hase: 'Hase', katze: 'Katze', keins: 'kein Tier',
  punkte: 'Punkte', streifen: 'Streifen', bauch: 'heller Bauch',
  halsband: 'Halsband', fliege: 'Fliege',
  seitlich: 'Seitenscheitel', undercut: 'Undercut', zopf: 'hoher Zopf', wuschel: 'Wuschelkopf', stoppel: 'Stoppelschnitt',
  laessig: 'lässiger Blick', entschlossen: 'entschlossener Blick', seitenblick: 'Seitenblick',
  sanft: 'sanfte Brauen', wild: 'wilde Brauen', skeptisch: 'eine Braue hoch',
  schief: 'schiefes Grinsen', gerade: 'cool bleiben', zahnluecke: 'Zahnlücke',
  maske: 'Narrenmaske', augenklappe: 'Augenklappe', monokel: 'Monokel',
  barett: 'Barett mit Feder', kapuze: 'Kapuze', narrenkappe: 'Narrenkappe', bandana: 'Kopftuch', hoerner: 'Drachenhörner', stirnreif: 'Stirnreif',
  lederwams: 'Lederwams', kapuzenmantel: 'Waldläufermantel', wappenrock: 'Wappenrock', narrenwams: 'Narrenwams', magierrobe: 'Zauberrobe',
  reithose: 'Reithose', pluderhose: 'Pluderhose', narrenbeine: 'Narrenstrümpfe',
  stulpenstiefel: 'Stulpenstiefel', schnabelschuhe: 'Schnabelschuhe',
  amulett: 'Amulett', halskrause: 'Halskrause', drachenfluegel: 'Drachenflügel', laute: 'Laute', zauberstab: 'Zauberstab', marotte: 'Narrenzepter',
  drache: 'Drache',
};
/** Namen, die je Platz anders lauten („kurz“ heißt bei der Hose „kurze Hose“, „groß“ bei der Statur nicht „große Augen“). */
const SLOT_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  statur: { klein: 'klein', kind: 'mittel', gross: 'groß' },
  ohren: { rund: 'runde Ohren', spitz: 'Elfenohren' },
  unten: { kurz: 'kurze Hose' },
  muster: { keins: 'kein Muster' },
};
export const figureLabel = (slot: string, form: string): string => SLOT_LABELS[slot]?.[form] ?? FIGURE_LABELS[form] ?? form;

// ---------------------------------------------------------------- Plätze (Reihenfolge des Textes)

type PartSlot = { key: string; forms: readonly string[]; colors: number; get: (s: FigureSpec) => FigurePart<string>; set: (s: FigureSpec, part: FigurePart<string>) => void };
const part = (key: string, forms: readonly string[], colors: number, get: PartSlot['get'], set: PartSlot['set']): PartSlot => ({ key, forms, colors, get, set });

const PART_SLOTS: readonly PartSlot[] = [
  part('haare', FIGURE_HAIR, FIGURE_HAIR_COLORS.length, (s) => s.hair, (s, p) => (s.hair = p as FigureSpec['hair'])),
  part('brille', FIGURE_GLASSES, FIGURE_COLORS.length, (s) => s.glasses, (s, p) => (s.glasses = p as FigureSpec['glasses'])),
  part('hut', FIGURE_HATS, FIGURE_COLORS.length, (s) => s.hat, (s, p) => (s.hat = p as FigureSpec['hat'])),
  part('oben', FIGURE_TOPS, FIGURE_COLORS.length, (s) => s.top, (s, p) => (s.top = p as FigureSpec['top'])),
  part('unten', FIGURE_BOTTOMS, FIGURE_COLORS.length, (s) => s.bottom, (s, p) => (s.bottom = p as FigureSpec['bottom'])),
  part('schuhe', FIGURE_SHOES, FIGURE_COLORS.length, (s) => s.shoes, (s, p) => (s.shoes = p as FigureSpec['shoes'])),
  part('extra', FIGURE_EXTRAS, FIGURE_COLORS.length, (s) => s.extra, (s, p) => (s.extra = p as FigureSpec['extra'])),
  part('thut', FIGURE_HATS, FIGURE_COLORS.length, (s) => s.pet.hat, (s, p) => (s.pet.hat = p as FigurePet['hat'])),
  part('tbrille', FIGURE_GLASSES, FIGURE_COLORS.length, (s) => s.pet.glasses, (s, p) => (s.pet.glasses = p as FigurePet['glasses'])),
  part('thals', FIGURE_NECKS, FIGURE_COLORS.length, (s) => s.pet.neck, (s, p) => (s.pet.neck = p as FigurePet['neck'])),
];

const MAX_TEXT = 320;
const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null => (typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : null);
const index = (value: unknown, size: number, min = 0): number | null => {
  if (typeof value !== 'string' || !/^-?\d{1,2}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n < size ? n : null;
};
const cloneSpec = (spec: FigureSpec): FigureSpec => ({
  ...spec,
  hair: { ...spec.hair }, glasses: { ...spec.glasses }, hat: { ...spec.hat }, top: { ...spec.top }, bottom: { ...spec.bottom }, shoes: { ...spec.shoes }, extra: { ...spec.extra },
  pet: { ...spec.pet, hat: { ...spec.pet.hat }, glasses: { ...spec.pet.glasses }, neck: { ...spec.pet.neck } },
});

/** Liest eine Beschreibung. Fehlendes und Ungültiges fällt auf die Vorgabe zurück; `null`, wenn gar nichts Brauchbares da ist. */
export function parsePlayerFigure(text: unknown): FigureSpec | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_TEXT) return null;
  const parts = new Map<string, string>();
  for (const piece of text.split(';')) {
    const at = piece.indexOf(':');
    if (at > 0) parts.set(piece.slice(0, at), piece.slice(at + 1));
  }
  if (parts.size === 0) return null;
  const spec = cloneSpec(DEFAULT_FIGURE);
  spec.skin = index(parts.get('haut'), FIGURE_SKIN.length) ?? spec.skin;
  spec.eyes = oneOf(FIGURE_EYES, parts.get('augen')) ?? spec.eyes;
  spec.mouth = oneOf(FIGURE_MOUTHS, parts.get('mund')) ?? spec.mouth;
  spec.brows = oneOf(FIGURE_BROWS, parts.get('brauen')) ?? spec.brows;
  spec.build = oneOf(FIGURE_BUILDS, parts.get('statur')) ?? spec.build;
  spec.ears = oneOf(FIGURE_EARS, parts.get('ohren')) ?? spec.ears;
  for (const slot of PART_SLOTS) {
    const raw = parts.get(slot.key);
    if (!raw) continue;
    const [form, color] = raw.split('.');
    const fallback = slot.get(spec);
    slot.set(spec, { form: oneOf(slot.forms, form) ?? fallback.form, color: index(color, slot.colors) ?? fallback.color });
  }
  spec.pet.kind = oneOf(FIGURE_PETS, parts.get('tier')) ?? spec.pet.kind;
  spec.pet.fur = index(parts.get('fell'), FIGURE_FUR.length, -1) ?? spec.pet.fur;
  spec.pet.pattern = oneOf(FIGURE_PATTERNS, parts.get('muster')) ?? spec.pet.pattern;
  spec.inRoom = parts.get('raum') === '1';
  return spec;
}

/** Die kurze Beschreibung in Normalform (immer gültig, feste Reihenfolge). */
export function serializePlayerFigure(spec: FigureSpec): string {
  const clean = parsePlayerFigure(rawText(spec)) ?? DEFAULT_FIGURE;
  return rawText(clean);
}

function rawText(spec: FigureSpec): string {
  const p = (slot: PartSlot) => `${slot.key}:${slot.get(spec).form}.${slot.get(spec).color}`;
  const [hair, glasses, hat, top, bottom, shoes, extra, petHat, petGlasses, petNeck] = PART_SLOTS.map(p);
  return [`haut:${spec.skin}`, hair, `augen:${spec.eyes}`, `mund:${spec.mouth}`, glasses, hat, top, bottom, shoes, extra, `tier:${spec.pet.kind}`, `fell:${spec.pet.fur}`, `muster:${spec.pet.pattern}`, petHat, petGlasses, petNeck, `raum:${spec.inRoom ? 1 : 0}`, `brauen:${spec.brows}`, `statur:${spec.build}`, `ohren:${spec.ears}`].join(';');
}

/** Für Raum, Briefkasten und Ausweise: gültige Beschreibung in Normalform, sonst `undefined`. */
export function cleanPlayerFigure(text: unknown): string | undefined {
  const spec = parsePlayerFigure(text);
  return spec ? serializePlayerFigure(spec) : undefined;
}

// ---------------------------------------------------------------- Freischalten

/**
 * Was das Kind selbst ausmacht (Haut, Haare, Augen, Brauen, Mund, Statur, Ohren, Grundkleider, alle Farben, Tierart, Fell) ist immer frei.
 * Zubehör kommt mit dem Spielen; einmal frei, bleibt es frei, weil die Zähler nur wachsen. Kein Laden, kein Zufall.
 * Schlüssel `<platz>:<form>`; Hut, Brille und Halsteil gelten für Kind und Tier gleich.
 */
const NEED: Readonly<Record<string, { stat: keyof CrestProgress; min: number; text: string } | undefined>> = {
  'hut:pirat': { stat: 'played', min: 5, text: 'Partien' },
  'hut:krone': { stat: 'trophies', min: 5, text: 'Pokale' },
  'hut:helm': { stat: 'stamps', min: 10, text: 'Stempel' },
  'brille:stern': { stat: 'wins', min: 3, text: 'Siege' },
  'brille:herz': { stat: 'stamps', min: 3, text: 'Stempel' },
  'oben:ruestung': { stat: 'stamps', min: 5, text: 'Stempel' },
  'extra:umhang': { stat: 'played', min: 10, text: 'Partien' },
  'extra:fluegel': { stat: 'categoriesComplete', min: 1, text: 'komplette Rubrik' },
  'hut:hoerner': { stat: 'wins', min: 5, text: 'Siege' },
  'hut:stirnreif': { stat: 'stamps', min: 8, text: 'Stempel' },
  'extra:drachenfluegel': { stat: 'wins', min: 10, text: 'Siege' },
  'extra:zauberstab': { stat: 'played', min: 15, text: 'Partien' },
  'oben:magierrobe': { stat: 'trophies', min: 2, text: 'Pokale' },
};
const ALIAS: Readonly<Record<string, string>> = { thut: 'hut', tbrille: 'brille', thals: 'extra' };

/** Die Freischaltbedingungen als Daten, für den Freischalt-Baustein der Web-App. */
export function figureNeeds(): readonly { id: string; stat: keyof CrestProgress; min: number; text: string }[] {
  return Object.entries(NEED).flatMap(([id, need]) => (need ? [{ id, ...need }] : []));
}

/** Ist eine Form an einem Platz frei? Platz wie im Text (`hut`, `thut`, `extra` …). */
export function figureUnlock(slot: string, form: string, progress: CrestProgress): Unlock {
  const need = NEED[`${ALIAS[slot] ?? slot}:${form}`];
  if (!need) return { ok: true, hint: '' };
  const have = progress[need.stat];
  if (have >= need.min) return { ok: true, hint: '' };
  return { ok: false, hint: `${need.min} ${need.text} (du hast ${have})` };
}

/** Wirft alles noch nicht Freigeschaltete aus einer Figur (Vorgabe statt Teil). */
export function clampFigure(spec: FigureSpec, progress: CrestProgress): FigureSpec {
  const out = cloneSpec(spec);
  for (const slot of PART_SLOTS) {
    const current = slot.get(out);
    if (!figureUnlock(slot.key, current.form, progress).ok) slot.set(out, { ...current, form: slot.get(DEFAULT_FIGURE).form });
  }
  return out;
}

/** Platz-Kennungen mit Formen und Farbzahl, für Baukasten und Zufall. */
export const FIGURE_PART_SLOTS: readonly { key: string; forms: readonly string[]; colors: number }[] = PART_SLOTS.map(({ key, forms, colors }) => ({ key, forms, colors }));

/** Liest bzw. setzt einen Platz (`haut`, `augen`, `mund`, `tier`, `fell`, `muster` oder ein Teil wie `hut`). */
export function figureValue(spec: FigureSpec, slot: string): { form: string; color: number } {
  if (slot === 'haut') return { form: String(spec.skin), color: spec.skin };
  if (slot === 'augen') return { form: spec.eyes, color: 0 };
  if (slot === 'mund') return { form: spec.mouth, color: 0 };
  if (slot === 'brauen') return { form: spec.brows, color: 0 };
  if (slot === 'statur') return { form: spec.build, color: 0 };
  if (slot === 'ohren') return { form: spec.ears, color: 0 };
  if (slot === 'tier') return { form: spec.pet.kind, color: spec.pet.fur };
  if (slot === 'muster') return { form: spec.pet.pattern, color: 0 };
  const found = PART_SLOTS.find((item) => item.key === slot);
  return found ? found.get(spec) : { form: '', color: 0 };
}

/** Neue Figur mit geändertem Platz; Unbekanntes bleibt unverändert. */
export function withFigureValue(spec: FigureSpec, slot: string, form: string | null, color: number | null): FigureSpec {
  const out = cloneSpec(spec);
  if (slot === 'haut') out.skin = index(String(color ?? form), FIGURE_SKIN.length) ?? out.skin;
  else if (slot === 'augen') out.eyes = oneOf(FIGURE_EYES, form) ?? out.eyes;
  else if (slot === 'mund') out.mouth = oneOf(FIGURE_MOUTHS, form) ?? out.mouth;
  else if (slot === 'brauen') out.brows = oneOf(FIGURE_BROWS, form) ?? out.brows;
  else if (slot === 'statur') out.build = oneOf(FIGURE_BUILDS, form) ?? out.build;
  else if (slot === 'ohren') out.ears = oneOf(FIGURE_EARS, form) ?? out.ears;
  else if (slot === 'tier') {
    const kind = oneOf(FIGURE_PETS, form);
    if (kind && kind !== out.pet.kind) out.pet = { ...out.pet, kind, fur: -1 };
    if (color !== null) out.pet.fur = index(String(color), FIGURE_FUR.length, -1) ?? out.pet.fur;
  } else if (slot === 'muster') out.pet.pattern = oneOf(FIGURE_PATTERNS, form) ?? out.pet.pattern;
  else {
    const found = PART_SLOTS.find((item) => item.key === slot);
    if (found) {
      const current = found.get(out);
      found.set(out, { form: oneOf(found.forms, form) ?? current.form, color: color === null ? current.color : index(String(color), found.colors) ?? current.color });
    }
  }
  return out;
}

/** Partnerlook: Das Tier trägt Hut und Brille des Kindes, dazu Schal, Amulett oder Halskrause, wenn das Kind so etwas trägt. */
export function partnerLook(spec: FigureSpec): FigureSpec {
  const out = cloneSpec(spec);
  out.pet.hat = { ...spec.hat };
  out.pet.glasses = { ...spec.glasses };
  out.pet.neck = (FIGURE_NECKS as readonly string[]).includes(spec.extra.form) && spec.extra.form !== 'keine' ? { form: spec.extra.form as FigureNeck, color: spec.extra.color } : { ...out.pet.neck };
  return out;
}

/** Würfelt eine freie Figur. `random` liefert Zahlen in [0, 1) – `Math.random` oder ein Seed-Rng. */
export function randomFigure(random: () => number, progress?: CrestProgress, base: FigureSpec = DEFAULT_FIGURE): FigureSpec {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length) % list.length]!;
  const free = (slot: string, forms: readonly string[]) => forms.filter((form) => !progress || figureUnlock(slot, form, progress).ok);
  let out = cloneSpec(base);
  out.skin = Math.floor(random() * FIGURE_SKIN.length);
  out.eyes = pick(FIGURE_EYES);
  out.mouth = pick(FIGURE_MOUTHS.filter((mouth) => mouth !== 'zunge'));
  out.brows = pick(FIGURE_BROWS);
  out.build = pick(FIGURE_BUILDS);
  out.ears = random() < 0.2 ? 'spitz' : 'rund';
  for (const slot of PART_SLOTS) {
    // Zubehör nur manchmal, damit die Figuren nicht überladen sind.
    const sometimes = ['brille', 'hut', 'extra', 'tbrille', 'thut', 'thals'].includes(slot.key) && random() < 0.5;
    const forms = free(slot.key, slot.forms);
    slot.set(out, { form: sometimes ? slot.get(DEFAULT_FIGURE).form : pick(forms), color: Math.floor(random() * slot.colors) });
  }
  out = withFigureValue(out, 'tier', pick(FIGURE_PETS.filter((kind) => kind !== 'keins')), null);
  out.pet.fur = random() < 0.5 ? -1 : Math.floor(random() * FIGURE_FUR.length);
  out.pet.pattern = pick(FIGURE_PATTERNS);
  return out;
}

/** Eine feste Figur aus einem Text (Name eines Gastes oder Bots): gleicher Text, gleiche Figur. */
export function figureFromSeed(seed: string): FigureSpec {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return randomFigure(() => {
    h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    return (h >>> 8) / 16777216;
  });
}

// ---------------------------------------------------------------- Skelett und Bewegungen

/**
 * Gelenke der Figur. Mensch und Tier haben dieselben Namen: Beim Tier sind `armL`/`armR` die Vorderpfoten und
 * `legL`/`legR` die Hinterpfoten. So spielt ein Clip für beide.
 */
export const FIGURE_BONES = ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'tail'] as const;
export type FigureBone = (typeof FIGURE_BONES)[number];

/** Drehpunkte im Koordinatensystem der Zeichnung (Kind 0–200, Tier um x = 214). */
export const FIGURE_PIVOTS: Readonly<Record<'person' | 'pet', Readonly<Partial<Record<FigureBone, readonly [number, number]>>>>> = {
  person: { body: [100, 252], head: [100, 138], armL: [61, 146], armR: [139, 146], legL: [87, 200], legR: [113, 200] },
  pet: { body: [214, 252], head: [214, 216], armL: [203, 229], armR: [225, 229], legL: [204, 246], legR: [224, 246], tail: [232, 240] },
};

/** Ein Schlüsselbild: Zeitpunkt 0–1, Drehung in Grad (positiv = im Uhrzeigersinn), Versatz und Streckung. */
export interface FigureKey {
  at: number;
  rot?: number;
  x?: number;
  y?: number;
  sx?: number;
  sy?: number;
}

export interface FigureClip {
  id: string;
  /** Kurzer Name zum Vorlesen. */
  label: string;
  /** Dauer eines Durchlaufs in ms. */
  ms: number;
  /** Wie oft; `Infinity` = Schleife (Stehen). */
  loops: number;
  tracks: Partial<Record<FigureBone, readonly FigureKey[]>>;
}

const k = (at: number, rest: Omit<FigureKey, 'at'> = {}): FigureKey => ({ at, ...rest });
const hop = (height: number): FigureKey[] => [k(0), k(0.15, { sx: 1.06, sy: 0.92 }), k(0.5, { y: -height, sx: 0.96, sy: 1.05 }), k(0.85, { sx: 1.04, sy: 0.95 }), k(1)];
const swing = (deg: number): FigureKey[] => [k(0, { rot: deg }), k(0.5, { rot: -deg }), k(1, { rot: deg })];

/**
 * Die Bewegungen. Kinderregeln: nichts fällt um oder tut weh, keine Schadens-Animation. Wer bei einem Spiel
 * rausfliegt, bekommt `heimlaufen` (winkt und läuft fröhlich).
 */
export const FIGURE_CLIPS: readonly FigureClip[] = [
  { id: 'stehen', label: 'stehen', ms: 3200, loops: Infinity, tracks: { head: [k(0), k(0.5, { rot: 2.5 }), k(1)], body: [k(0), k(0.5, { sx: 1.01, sy: 0.99 }), k(1)], tail: swing(8) } },
  { id: 'winken', label: 'winken', ms: 1600, loops: 1, tracks: { armR: [k(0), k(0.2, { rot: -150 }), k(0.4, { rot: -115 }), k(0.6, { rot: -150 }), k(0.8, { rot: -115 }), k(1)], head: [k(0), k(0.3, { rot: -6 }), k(0.7, { rot: -6 }), k(1)] } },
  { id: 'huepfen', label: 'hüpfen', ms: 550, loops: 2, tracks: { body: hop(34) } },
  { id: 'jubeln', label: 'jubeln', ms: 1200, loops: 1, tracks: { armR: [k(0), k(0.25, { rot: -165 }), k(0.5, { rot: -140 }), k(0.75, { rot: -165 }), k(1)], armL: [k(0), k(0.25, { rot: 165 }), k(0.5, { rot: 140 }), k(0.75, { rot: 165 }), k(1)], body: [...hop(30).map((key) => ({ ...key, at: key.at / 2 })), ...hop(30).slice(1).map((key) => ({ ...key, at: 0.5 + key.at / 2 }))], tail: swing(25) } },
  { id: 'laufen', label: 'laufen', ms: 500, loops: 4, tracks: { body: [k(0), k(0.25, { y: -6, rot: -3 }), k(0.5), k(0.75, { y: -6, rot: 3 }), k(1)], armR: swing(28), armL: swing(-28), legL: swing(-18), legR: swing(18), tail: swing(15) } },
  { id: 'staunen', label: 'staunen', ms: 1400, loops: 1, tracks: { head: [k(0), k(0.2, { y: -8, rot: -4 }), k(0.5, { y: -6, rot: 3 }), k(1)], body: [k(0), k(0.15, { sx: 0.96, sy: 1.05 }), k(1)] } },
  { id: 'nicken', label: 'nicken', ms: 900, loops: 1, tracks: { head: [k(0), k(0.25, { rot: 0, y: 5 }), k(0.5), k(0.75, { y: 5 }), k(1)] } },
  { id: 'schauen', label: 'unter etwas schauen', ms: 1800, loops: 1, tracks: { body: [k(0), k(0.3, { rot: 14 }), k(0.7, { rot: 14 }), k(1)], head: [k(0), k(0.3, { rot: 10 }), k(0.7, { rot: 10 }), k(1)], armR: [k(0), k(0.3, { rot: -40 }), k(0.7, { rot: -40 }), k(1)] } },
  { id: 'heimlaufen', label: 'nach Hause laufen', ms: 2000, loops: 1, tracks: { armR: [k(0), k(0.15, { rot: -150 }), k(0.3, { rot: -115 }), k(0.45, { rot: 0 }), k(0.6, { rot: 28 }), k(0.8, { rot: -28 }), k(1)], body: [k(0), k(0.45), k(0.6, { y: -6 }), k(0.8, { y: 0 }), k(1, { y: -6 })] } },
];

export const figureClip = (id: string): FigureClip | undefined => FIGURE_CLIPS.find((clip) => clip.id === id);
