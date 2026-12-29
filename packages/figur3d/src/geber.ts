/*
 * Wer die Questgeber sind (29.12.2026): je Figur ein Tier in Kleidung, mit denselben Farben wie auf den gemalten Bildern.
 * Ohne three.js, damit auch die Seiten die Kennungen kennen; gezeichnet wird in `stil/geber.ts`.
 */

export type GeberArt =
  | 'baer' | 'biber' | 'biene' | 'dachs' | 'ente' | 'eichhoernchen' | 'eule' | 'fuchs' | 'gans' | 'maus' | 'hase' | 'igel' | 'schildkroete'
  | 'maulwurf' | 'katze' | 'otter' | 'hund' | 'frosch' | 'rabe' | 'reiher' | 'spatz' | 'specht' | 'gams' | 'murmel';

export type Kleid = 'fell' | 'schuerze' | 'latz' | 'weste' | 'jacke' | 'pulli' | 'streifen' | 'umhang' | 'guertel' | 'kittel' | 'anzug';
export type Kopfzier = 'keine' | 'bauhelm' | 'kochmuetze' | 'strohhut' | 'filzhut' | 'schirmmuetze' | 'zylinder' | 'kapitaen' | 'kopftuch' | 'stirnband';
export type Geberding = 'keins' | 'loeffel' | 'holz' | 'giesskanne' | 'sack' | 'laterne' | 'angel' | 'korb' | 'fernglas' | 'schluessel' | 'messlatte' | 'briefe' | 'karte' | 'lineal' | 'glocke' | 'paddel' | 'paket' | 'kolben' | 'rolle' | 'stab' | 'lupe';

export interface Geber {
  art: GeberArt;
  fell: string;
  bauch: string;
  kleid: Kleid;
  farbe: string;
  hut: Kopfzier;
  hutFarbe: string;
  ding: Geberding;
  brille?: boolean;
  schal?: string;
  tasche?: string;
  /** Körpergröße gegenüber dem Biber (1). */
  groesse: number;
}

const g = (art: GeberArt, fell: string, bauch: string, kleid: Kleid, farbe: string, hut: Kopfzier, hutFarbe: string, ding: Geberding, groesse = 1, mehr: Partial<Geber> = {}): Geber => ({ art, fell, bauch, kleid, farbe, hut, hutFarbe, ding, groesse, ...mehr });

/** Kennungen wie bei den Aufnahmen und gemalten Bildern (`QUEST_FIGURES`). */
export const GEBER = {
  biber: g('biber', '#9a5a2c', '#d6a870', 'guertel', '#b9772e', 'bauhelm', '#f4c430', 'keins'),
  berta: g('biber', '#b2652a', '#e8c08a', 'latz', '#2f6fb0', 'keine', '', 'holz', 0.95),
  gans: g('gans', '#f7f5ee', '#ffffff', 'schuerze', '#f4f1e6', 'kochmuetze', '#ffffff', 'keins', 1.02),
  emmi: g('eichhoernchen', '#d8641e', '#f6dcae', 'fell', '#d8641e', 'keine', '', 'korb', 0.85),
  igel: g('igel', '#8a6a4a', '#e8d2b0', 'weste', '#8a6440', 'keine', '', 'keins', 0.85, { brille: true }),
  schafigel: g('igel', '#8a5e3a', '#e0b880', 'umhang', '#6e5a44', 'filzhut', '#7a5c3c', 'stab', 0.92),
  eule: g('eule', '#a9642c', '#e0b878', 'umhang', '#8a5526', 'keine', '', 'schluessel', 0.95),
  paula: g('eule', '#b88040', '#f4e4c0', 'fell', '#b88040', 'keine', '', 'paket', 0.95),
  uhu: g('eule', '#7c5a3c', '#d8b890', 'umhang', '#3f5f7a', 'keine', '', 'rolle', 1, { brille: true }),
  mimi: g('maus', '#a6a2ac', '#d8d5dc', 'fell', '#a6a2ac', 'keine', '', 'keins', 0.78, { schal: '#c9ccd4' }),
  haendlerin: g('maus', '#b87838', '#e8c898', 'fell', '#b87838', 'kopftuch', '#d89c4c', 'keins', 0.82, { schal: '#c8883c' }),
  dachs: g('dachs', '#57524f', '#d8d2cc', 'schuerze', '#c9bca4', 'schirmmuetze', '#8c857c', 'sack', 1.05),
  dora: g('dachs', '#2f2b2c', '#e4ded8', 'schuerze', '#7a4a28', 'keine', '', 'laterne'),
  ente: g('ente', '#f4c84a', '#fbe49a', 'fell', '#f4c84a', 'strohhut', '#d9b45a', 'fernglas', 0.85),
  emil: g('ente', '#8a6a4a', '#c8ab82', 'weste', '#6e7052', 'filzhut', '#6e7052', 'angel', 0.95),
  hase: g('hase', '#c8874a', '#f6e2c0', 'jacke', '#2f5e9e', 'schirmmuetze', '#2f5e9e', 'briefe', 1, { tasche: '#9a5a2c' }),
  hedda: g('hase', '#c0854e', '#eed4a8', 'pulli', '#7a5a34', 'stirnband', '#c0392b', 'keins', 1.02),
  otti: g('otter', '#8c5a32', '#d8b488', 'streifen', '#3f8fd0', 'keine', '', 'paddel'),
  oskar: g('otter', '#96602e', '#e4c290', 'weste', '#7f8a9a', 'strohhut', '#d6a850', 'sack', 0.95),
  fuchs: g('fuchs', '#e8741e', '#fbf3e4', 'weste', '#f0c020', 'bauhelm', '#f4c430', 'messlatte'),
  spatz: g('spatz', '#b9802e', '#f4d68a', 'fell', '#b9802e', 'keine', '', 'keins', 0.72, { tasche: '#8a5a2c' }),
  reiher: g('reiher', '#9fb0bc', '#dfe8ee', 'fell', '#9fb0bc', 'keine', '', 'rolle', 1.1, { schal: '#d07a2a' }),
  specht: g('specht', '#26262c', '#f4f1e6', 'weste', '#5f9e3a', 'keine', '', 'lupe', 0.85),
  mats: g('maulwurf', '#232228', '#35333c', 'fell', '#232228', 'keine', '', 'lineal', 0.9, { brille: true }),
  baerbel: g('baer', '#9a5526', '#d89c62', 'schuerze', '#f4ecdc', 'keine', '', 'loeffel', 1.18),
  biene: g('biene', '#f2bc1e', '#f8d860', 'fell', '#f2bc1e', 'strohhut', '#c99a4a', 'giesskanne', 0.82),
  minka: g('katze', '#b88448', '#ecd6ac', 'umhang', '#23385e', 'keine', '', 'glocke', 0.92),
  pepper: g('hund', '#d8882e', '#fbf6ec', 'fell', '#d8882e', 'schirmmuetze', '#c0342a', 'briefe', 0.95, { tasche: '#a5522a' }),
  senta: g('hund', '#a86c34', '#ecd4a8', 'jacke', '#4f6e3c', 'filzhut', '#6e5a36', 'fernglas', 1.02),
  kapitaenin: g('schildkroete', '#6f8c3a', '#cdd690', 'jacke', '#2a3a5e', 'kapitaen', '#2a3a5e', 'karte'),
  quak: g('frosch', '#86c440', '#e4f2a8', 'kittel', '#f6f4ee', 'keine', '', 'kolben', 0.95, { brille: true }),
  raven: g('rabe', '#22222a', '#3a3a46', 'anzug', '#2a2a34', 'zylinder', '#1c1c24', 'keins', 1.05),
  kolk: g('rabe', '#2b2b36', '#454552', 'jacke', '#8a3a2e', 'filzhut', '#5a4632', 'stab', 1.05),
  gams: g('gams', '#8a5e3a', '#eadcc0', 'jacke', '#3f6a58', 'filzhut', '#3f5a3a', 'stab'),
  fridolin: g('frosch', '#5aae4a', '#dcefa0', 'pulli', '#4a86c8', 'keine', '', 'fernglas', 0.85),
  marmot: g('murmel', '#a5743f', '#e8cc98', 'weste', '#3a6ea8', 'schirmmuetze', '#c0342a', 'rolle', 0.9),
} satisfies Record<string, Geber>;

export type GeberKey = keyof typeof GEBER;

export const isGeber = (key: unknown): key is GeberKey => typeof key === 'string' && Object.prototype.hasOwnProperty.call(GEBER, key);

/** Wie die Geber in Aufträgen, Kapiteln und Quests heißen. Wer hier fehlt, hat keine eigene Gestalt. */
export const GEBER_NAMEN: Readonly<Record<string, GeberKey>> = {
  'Baumeister Biber': 'biber', 'Biberin Berta': 'berta', 'Bäckerin Gans': 'gans', 'Emmi Eichhorn': 'emmi', 'Herr Igel': 'igel', 'Imker Igel': 'igel', 'Schäfer Igel': 'schafigel',
  'Küsterin Eule': 'eule', 'Schreiberin Eule': 'eule', 'Eule Paula': 'paula', 'Professorin Uhu': 'uhu', 'Maus Mimi': 'mimi', 'Händlerin Maus': 'haendlerin', 'Müller Dachs': 'dachs',
  'Dachs Dora': 'dora', 'Frau Ente': 'ente', 'Ente Emil': 'emil', 'Briefträger Hase': 'hase', 'Hase Hedda': 'hedda', 'Fährfrau Otti': 'otti', 'Otter Oskar': 'oskar',
  'Landvermesserin Fuchs': 'fuchs', 'Krämerin Fuchs': 'fuchs', 'Spatz Sprosse': 'spatz', 'Reiher Rudi': 'reiher', 'Specht Pauli': 'specht', 'Maulwurf Mats': 'mats',
  'Wirtin Bärbel': 'baerbel', 'Gärtnerin Biene': 'biene', 'Küsterin Minka': 'minka', 'Postman Pepper': 'pepper', 'Kapitänin Schildkröte': 'kapitaenin', 'Professor Quak': 'quak',
  'Mr. Raven': 'raven', 'Wegwartin Gams': 'gams', 'Bergführer Kolk': 'kolk', 'Wetterfrosch Fridolin': 'fridolin', 'Rangerin Senta': 'senta', 'Mr. Marmot': 'marmot',
};

export const geberVon = (name: string): GeberKey | null => GEBER_NAMEN[name] ?? null;

/** Wie weit das Maul beim Sprechen offen ist (0–1): Silben in unregelmäßigem Takt, mit kurzen Atempausen. */
export function maulAuf(ms: number): number {
  const t = ms / 1000;
  if (Math.sin(t * 1.7) > 0.93) return 0;
  return Math.min(1, Math.max(0, Math.sin(t * 19) * 0.65 + Math.sin(t * 7.3 + 1) * 0.45));
}

export type Geste = 'stehen' | 'winken' | 'zeigen' | 'nachdenken' | 'jubeln' | 'nicken' | 'schade' | 'staunen';

/** Die Geste, die zu einem Satz passt. */
export function gesteZu(text: string): Geste {
  if (/^\s*(hallo|hey|hi\b|guten|grüß|willkommen|hello|servus|moin|ahoi|oh, (du|wie schön))/i.test(text)) return 'winken';
  if (/\b(dort|drüben|da hinten|da vorn|schau|sieh|look|over there)\b/i.test(text)) return 'zeigen';
  if (/(danke|super|prima|toll|geschafft|hurra|wunderbar|great|perfekt|fertig)[^.?]*!/i.test(text)) return 'jubeln';
  if (/(oh nein|leider|ohje|oje|sorry|problem|kaputt|verloren|weg!)/i.test(text)) return 'schade';
  if (/\?/.test(text)) return 'nachdenken';
  if (/!/.test(text)) return 'staunen';
  return 'nicken';
}
