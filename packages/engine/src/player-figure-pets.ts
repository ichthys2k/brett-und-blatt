/*
 * Tierbegleiter = Passtier (#1587, Wunsch vom 14.12.2026: „Das Begleittier soll immer das Tier im Pass sein“).
 *
 * Jedes der 76 Passbilder (`AVATARS` in `packages/online/src/avatars.ts`) bekommt hier eine Bauanleitung für den
 * Begleiter: Grundform (Bauplan), Farben, Ohren, Schnauze, Schwanz, Zeichnung und Besonderheiten. Der 2D-Zeichner
 * (`packages/ui/src/figure/figureSvg.ts`) und das Klötzchen-Modell (`player-figure-blocks.ts`) lesen dieselben Daten,
 * damit Fuchs, Krake und Pfau in beiden Ansichten dasselbe Tier sind. Die Kennungen sind ASCII und landen im Figurtext
 * (`tier:<kennung>`); neue Tiere nur hinten anhängen, Kennungen nie umbenennen.
 *
 * Dieses Modul hängt bewusst nicht von `player-figure.ts` ab (das liest die Kennungen von hier).
 */

/** Grundform des Körpers; bestimmt, welche Knochen Beine, Flügel, Flossen oder Scheren tragen. */
export type PetPlan = 'vierbeiner' | 'vogel' | 'schwimmer' | 'krabbler' | 'kriecher';
export type PetEars = 'spitz' | 'rund' | 'lang' | 'klein' | 'haengend' | 'segel' | 'keine';
export type PetSnout = 'spitz' | 'kurz' | 'breit' | 'lang' | 'scheibe' | 'schnabel' | 'ruessel' | 'keine';
export type PetTail = 'busch' | 'duenn' | 'ringel' | 'stummel' | 'bommel' | 'quaste' | 'dick' | 'feder' | 'rad' | 'flosse' | 'stachel' | 'keine';
export type PetMark = 'keine' | 'streifen' | 'punkte' | 'maske' | 'panda' | 'sattel' | 'ruecken';
export type PetExtra =
  | 'horn'
  | 'nasenhorn'
  | 'hoerner'
  | 'kringelhoerner'
  | 'geweih'
  | 'knubbel'
  | 'maehne'
  | 'kamm'
  | 'hoecker'
  | 'hoecker2'
  | 'panzer'
  | 'hahnenkamm'
  | 'kehllappen'
  | 'fuehler'
  | 'stielaugen'
  | 'scheren'
  | 'tentakel'
  | 'stacheln'
  | 'fluegel'
  | 'falterfluegel'
  | 'hals'
  | 'beutel'
  | 'wolle'
  | 'glupsch'
  | 'finne'
  | 'zaehne'
  | 'zacken'
  | 'fontaene'
  | 'bart';

export interface PassPet {
  /** ASCII-Kennung im Figurtext. */
  id: string;
  /** Deutscher Name für Vorlesen und Hinweise. */
  label: string;
  /** Passbilder, die dieses Tier als Begleiter haben (das erste ist das Bild in Listen). */
  emoji: readonly string[];
  plan: PetPlan;
  /** Fellfarbe der Art (überschreibbar mit `fell:`). */
  fur: string;
  /** Bauch, Schnauze, Ohr-Innenseite. */
  belly: string;
  /** Zeichnung, Mähne, Kamm, Hörner. */
  accent: string;
  /** Eigene Kopffarbe (Stockente); sonst wie das Fell. */
  head?: string;
  /** Größe gegenüber dem Fuchs (1). */
  size: number;
  ears: PetEars;
  snout: PetSnout;
  tail: PetTail;
  mark: PetMark;
  extras: readonly PetExtra[];
}

const INK = '#2b2622';
const WHITE = '#f4f1e6';

type Row = [id: string, label: string, emoji: string, plan: PetPlan, fur: string, belly: string, accent: string, size: number, ears: PetEars, snout: PetSnout, tail: PetTail, mark: PetMark, extras?: readonly PetExtra[], head?: string];

// Reihenfolge = Reihenfolge der Kennungen im Figurtext; die ersten fünf waren die Arten vor dem 14.12.2026.
const ROWS: readonly Row[] = [
  ['fuchs', 'Fuchs', '🦊', 'vierbeiner', '#e8823a', '#fff7ec', INK, 1, 'spitz', 'spitz', 'busch', 'keine'],
  ['baer', 'Bär', '🐻', 'vierbeiner', '#8a5a3b', '#d9b38c', INK, 1.15, 'rund', 'breit', 'stummel', 'keine'],
  ['hase', 'Hase', '🐰 🐇', 'vierbeiner', '#d8cfc4', '#fbf6ee', '#e9a7b4', 0.9, 'lang', 'kurz', 'bommel', 'keine'],
  ['katze', 'Katze', '🐱 🐈', 'vierbeiner', '#e0a050', '#fbeedd', '#b0642a', 0.9, 'spitz', 'kurz', 'duenn', 'streifen'],
  ['drache', 'Drache', '', 'vierbeiner', '#4f9a5a', '#cfe8b0', '#f2c84b', 1.1, 'keine', 'breit', 'dick', 'keine', ['hoerner', 'fluegel', 'zacken']],
  ['hund', 'Hund', '🐶 🐕', 'vierbeiner', '#c98a4b', '#f4e4cc', '#7a4a28', 1, 'haengend', 'kurz', 'duenn', 'keine'],
  ['fuehrhund', 'Führhund', '🦮', 'vierbeiner', '#e6c27a', '#f8ecd2', '#8a5a3b', 1.05, 'haengend', 'kurz', 'duenn', 'sattel'],
  ['assistenzhund', 'Assistenzhund', '🐕‍🦺', 'vierbeiner', '#c98a4b', '#f4e4cc', '#d64a3a', 1.05, 'haengend', 'kurz', 'duenn', 'sattel'],
  ['pudel', 'Pudel', '🐩', 'vierbeiner', '#ece6f0', '#fbf8fc', '#e46aa8', 0.95, 'haengend', 'kurz', 'bommel', 'keine', ['wolle']],
  ['schwarzkatze', 'schwarze Katze', '🐈‍⬛', 'vierbeiner', '#3a3532', '#5a524c', '#f2c84b', 0.9, 'spitz', 'kurz', 'duenn', 'keine'],
  ['maus', 'Maus', '🐭 🐁', 'vierbeiner', '#b8b4ae', '#ece8e2', '#f0a0b0', 0.72, 'rund', 'spitz', 'duenn', 'keine'],
  ['ratte', 'Ratte', '🐀', 'vierbeiner', '#7d7670', '#bdb5ac', '#f0a0b0', 0.82, 'rund', 'spitz', 'duenn', 'keine'],
  ['hamster', 'Hamster', '🐹', 'vierbeiner', '#e8b070', '#fff7ec', '#f0a0b0', 0.72, 'klein', 'kurz', 'stummel', 'keine'],
  ['panda', 'Panda', '🐼', 'vierbeiner', WHITE, '#ffffff', INK, 1.15, 'rund', 'breit', 'stummel', 'panda'],
  ['koala', 'Koala', '🐨', 'vierbeiner', '#9aa0a6', '#e4e6e8', '#4a4440', 1, 'rund', 'breit', 'keine', 'keine'],
  ['tiger', 'Tiger', '🐯 🐅', 'vierbeiner', '#e8823a', '#fff7ec', INK, 1.1, 'rund', 'breit', 'duenn', 'streifen'],
  ['loewe', 'Löwe', '🦁', 'vierbeiner', '#e0a84a', '#f8e4b8', '#b0642a', 1.15, 'rund', 'breit', 'quaste', 'keine', ['maehne']],
  ['kuh', 'Kuh', '🐮 🐄', 'vierbeiner', WHITE, '#f5b5c0', INK, 1.15, 'klein', 'breit', 'quaste', 'punkte', ['hoerner']],
  ['ochse', 'Ochse', '🐂', 'vierbeiner', '#8a5a3b', '#d9b38c', '#efe3c8', 1.2, 'klein', 'breit', 'quaste', 'keine', ['hoerner']],
  ['bueffel', 'Wasserbüffel', '🐃', 'vierbeiner', '#4a4440', '#6e6660', '#cfc4b0', 1.2, 'klein', 'breit', 'quaste', 'keine', ['kringelhoerner']],
  ['schwein', 'Schwein', '🐷 🐖', 'vierbeiner', '#f2a7b5', '#f9cdd5', '#d9788a', 1, 'spitz', 'scheibe', 'ringel', 'keine'],
  ['affe', 'Affe', '🐵', 'vierbeiner', '#8a5a3b', '#e8c49a', '#5a3a26', 0.95, 'rund', 'kurz', 'duenn', 'keine'],
  ['gorilla', 'Gorilla', '🦍', 'vierbeiner', '#3a3532', '#6a625c', INK, 1.25, 'klein', 'breit', 'keine', 'keine'],
  ['orangutan', 'Orang-Utan', '🦧', 'vierbeiner', '#c0603a', '#e0a070', '#8a3a1e', 1.15, 'klein', 'breit', 'keine', 'keine'],
  ['leopard', 'Leopard', '🐆', 'vierbeiner', '#e8b04a', '#fbecc8', '#3a2a20', 1, 'rund', 'kurz', 'duenn', 'punkte'],
  ['zebra', 'Zebra', '🦓', 'vierbeiner', WHITE, '#ffffff', INK, 1.1, 'spitz', 'lang', 'quaste', 'streifen', ['kamm']],
  ['elefant', 'Elefant', '🐘', 'vierbeiner', '#9aa0a6', '#c4c8cc', '#efe3c8', 1.3, 'segel', 'ruessel', 'duenn', 'keine'],
  ['nilpferd', 'Nilpferd', '🦛', 'vierbeiner', '#8e7f9a', '#d8b8c8', '#5e5068', 1.25, 'klein', 'breit', 'stummel', 'keine'],
  ['nashorn', 'Nashorn', '🦏', 'vierbeiner', '#8f969e', '#b8bec4', '#efe3c8', 1.25, 'klein', 'breit', 'stummel', 'keine', ['nasenhorn']],
  ['kamel', 'Kamel', '🐪', 'vierbeiner', '#d6a865', '#ecd2a4', '#a87a3a', 1.15, 'klein', 'lang', 'quaste', 'keine', ['hoecker', 'hals']],
  ['trampeltier', 'Trampeltier', '🐫', 'vierbeiner', '#b88a52', '#dcc092', '#8a5a2a', 1.15, 'klein', 'lang', 'quaste', 'keine', ['hoecker2', 'hals']],
  ['giraffe', 'Giraffe', '🦒', 'vierbeiner', '#f2c84b', '#fbecc8', '#b0642a', 1.2, 'klein', 'lang', 'quaste', 'punkte', ['hals', 'knubbel']],
  ['kaenguru', 'Känguru', '🦘', 'vierbeiner', '#c0804a', '#ecc8a0', '#8a5028', 1.1, 'lang', 'lang', 'dick', 'keine', ['beutel']],
  ['schaf', 'Schaf', '🐑', 'vierbeiner', WHITE, '#3a3532', '#3a3532', 0.95, 'klein', 'kurz', 'stummel', 'keine', ['wolle']],
  ['widder', 'Widder', '🐏', 'vierbeiner', WHITE, '#d8cfc4', '#b0905a', 1, 'klein', 'kurz', 'stummel', 'keine', ['wolle', 'kringelhoerner']],
  ['lama', 'Lama', '🦙', 'vierbeiner', '#f0e4d0', '#fbf6ee', '#c9a46a', 1.1, 'spitz', 'lang', 'stummel', 'keine', ['wolle', 'hals']],
  ['ziege', 'Ziege', '🐐', 'vierbeiner', WHITE, '#ece4d8', '#8a7a6a', 1, 'klein', 'lang', 'stummel', 'keine', ['hoerner', 'bart']],
  ['hirsch', 'Hirsch', '🦌', 'vierbeiner', '#b07040', '#f4e4cc', '#efe3c8', 1.1, 'spitz', 'lang', 'stummel', 'punkte', ['geweih']],
  ['stinktier', 'Stinktier', '🦨', 'vierbeiner', '#2b2622', '#4a403a', '#ffffff', 0.9, 'klein', 'spitz', 'busch', 'ruecken'],
  ['dachs', 'Dachs', '🦡', 'vierbeiner', '#8f969e', '#d8dadc', INK, 0.95, 'klein', 'spitz', 'stummel', 'maske'],
  ['otter', 'Otter', '🦦', 'vierbeiner', '#8a5a3b', '#d8bfa0', '#5a3a26', 0.9, 'klein', 'kurz', 'dick', 'keine'],
  ['faultier', 'Faultier', '🦥', 'vierbeiner', '#a8916f', '#e4d6bc', '#4a3a2a', 1, 'keine', 'kurz', 'keine', 'maske'],
  ['eichhoernchen', 'Eichhörnchen', '🐿️', 'vierbeiner', '#c0603a', '#f4e4cc', '#8a3a1e', 0.8, 'spitz', 'kurz', 'busch', 'keine'],
  ['pferd', 'Pferd', '🐎', 'vierbeiner', '#8a5a3b', '#c4946a', '#3a2a20', 1.2, 'spitz', 'lang', 'quaste', 'keine', ['kamm']],
  ['einhorn', 'Einhorn', '🦄', 'vierbeiner', WHITE, '#ffffff', '#e46aa8', 1.15, 'spitz', 'lang', 'quaste', 'keine', ['kamm', 'horn']],
  ['waschbaer', 'Waschbär', '🦝', 'vierbeiner', '#8f969e', '#e4e6e8', INK, 0.95, 'spitz', 'spitz', 'busch', 'maske'],
  ['frosch', 'Frosch', '🐸', 'vierbeiner', '#6abf4b', '#d8efb0', '#3f8a35', 0.8, 'keine', 'keine', 'keine', 'keine', ['glupsch']],
  ['schildkroete', 'Schildkröte', '🐢', 'vierbeiner', '#7cc05a', '#e4f0b8', '#8a5a3b', 0.9, 'keine', 'kurz', 'stummel', 'keine', ['panzer']],
  ['krokodil', 'Krokodil', '🐊', 'vierbeiner', '#4f9a5a', '#cfe8b0', '#3a7044', 1.1, 'keine', 'lang', 'dick', 'keine', ['zaehne', 'zacken', 'glupsch']],
  ['ente', 'Ente', '🦆', 'vogel', '#b0906a', '#e8dcc8', '#f29c38', 0.85, 'keine', 'schnabel', 'feder', 'keine', [], '#2f7a4a'],
  ['hahn', 'Hahn', '🐓', 'vogel', WHITE, '#ffffff', '#d64a3a', 0.9, 'keine', 'schnabel', 'feder', 'keine', ['hahnenkamm', 'kehllappen']],
  ['truthahn', 'Truthahn', '🦃', 'vogel', '#8a5a3b', '#c4946a', '#d64a3a', 1, 'keine', 'schnabel', 'rad', 'keine', ['kehllappen']],
  ['pfau', 'Pfau', '🦚', 'vogel', '#2f6fb0', '#5a9ad0', '#3aa06a', 1, 'keine', 'schnabel', 'rad', 'keine', ['kamm']],
  ['papagei', 'Papagei', '🦜', 'vogel', '#d64a3a', '#f2c84b', '#3b82d8', 0.9, 'keine', 'schnabel', 'feder', 'keine'],
  ['schwan', 'Schwan', '🦢', 'vogel', WHITE, '#ffffff', '#f29c38', 1, 'keine', 'schnabel', 'feder', 'keine', ['hals']],
  ['flamingo', 'Flamingo', '🦩', 'vogel', '#f29ab0', '#fbd0dc', INK, 1.05, 'keine', 'schnabel', 'feder', 'keine', ['hals']],
  ['taube', 'Taube', '🕊️', 'vogel', WHITE, '#ffffff', '#f2c84b', 0.8, 'keine', 'schnabel', 'feder', 'keine'],
  ['krake', 'Krake', '🐙', 'krabbler', '#e46a6a', '#f8b0a8', '#b03a3a', 0.95, 'keine', 'keine', 'keine', 'punkte', ['tentakel']],
  ['tintenfisch', 'Tintenfisch', '🦑', 'krabbler', '#f0a07a', '#fbd8c4', '#c0603a', 0.95, 'keine', 'keine', 'keine', 'punkte', ['tentakel', 'finne']],
  ['garnele', 'Garnele', '🦐', 'schwimmer', '#f29070', '#fbc8b0', '#d0583a', 0.75, 'keine', 'spitz', 'flosse', 'streifen', ['fuehler']],
  ['krabbe', 'Krabbe', '🦀', 'krabbler', '#d64a3a', '#f29070', '#9a2a1e', 0.85, 'keine', 'keine', 'keine', 'keine', ['scheren', 'stielaugen']],
  ['kugelfisch', 'Kugelfisch', '🐡', 'schwimmer', '#e0c060', '#f8ecc0', '#a08030', 0.85, 'keine', 'kurz', 'flosse', 'punkte', ['stacheln']],
  ['tropenfisch', 'Tropenfisch', '🐠', 'schwimmer', '#3b82d8', '#a8d0f0', '#f2c84b', 0.8, 'keine', 'kurz', 'flosse', 'streifen', ['finne']],
  ['fisch', 'Fisch', '🐟', 'schwimmer', '#5a9ad0', '#d0e4f4', '#3a6aa0', 0.8, 'keine', 'kurz', 'flosse', 'keine', ['finne']],
  ['delfin', 'Delfin', '🐬', 'schwimmer', '#5a9ad0', '#d0e4f4', '#3a6aa0', 1.05, 'keine', 'lang', 'flosse', 'keine', ['finne']],
  ['wal', 'Wal', '🐳', 'schwimmer', '#3b6aa0', '#c4d8ec', '#8ac4f0', 1.3, 'keine', 'breit', 'flosse', 'keine', ['fontaene']],
  ['hai', 'Hai', '🦈', 'schwimmer', '#8f969e', '#e4e6e8', '#5e646a', 1.15, 'keine', 'spitz', 'flosse', 'keine', ['finne', 'zaehne']],
  ['biene', 'Biene', '🐝', 'krabbler', '#f2c84b', '#fbe49a', INK, 0.75, 'keine', 'keine', 'stachel', 'streifen', ['fluegel', 'fuehler']],
  ['raupe', 'Raupe', '🐛', 'kriecher', '#6abf4b', '#d8efb0', '#f2c84b', 0.8, 'keine', 'keine', 'keine', 'punkte', ['fuehler']],
  ['schmetterling', 'Schmetterling', '🦋', 'krabbler', '#3a3532', '#5a524c', '#3b82d8', 0.8, 'keine', 'keine', 'keine', 'keine', ['falterfluegel', 'fuehler']],
];

export const PASS_PETS: readonly PassPet[] = ROWS.map(([id, label, emoji, plan, fur, belly, accent, size, ears, snout, tail, mark, extras = [], head]) => ({
  id,
  label,
  emoji: emoji ? emoji.split(' ') : [],
  plan,
  fur,
  belly,
  accent,
  ...(head ? { head } : {}),
  size,
  ears,
  snout,
  tail,
  mark,
  extras,
}));

const BY_ID = new Map(PASS_PETS.map((pet) => [pet.id, pet]));
const BY_EMOJI = new Map(PASS_PETS.flatMap((pet) => pet.emoji.map((emoji) => [emoji, pet] as const)));

/** Kennungen aller Begleiter (ohne `keins`). */
export const PASS_PET_IDS: readonly string[] = PASS_PETS.map((pet) => pet.id);

/** Bauanleitung einer Art; Unbekanntes wird zum Fuchs. */
export const passPet = (id: string): PassPet => BY_ID.get(id) ?? BY_ID.get('fuchs')!;

/** Der Begleiter zu einem Passbild (`null`, wenn das Bild kein Tier ist). Variationszeichen zählen nicht. */
export function petIdForAvatar(avatar: string | null | undefined): string | null {
  if (!avatar) return null;
  return BY_EMOJI.get(avatar)?.id ?? BY_EMOJI.get(avatar.replace(/️/g, ''))?.id ?? BY_EMOJI.get(`${avatar}️`)?.id ?? null;
}

export const petHas = (pet: PassPet, extra: PetExtra): boolean => pet.extras.includes(extra);
