import { DUNGEON_NAMES, dungeonSiegBlock, dungeonZelle, hashVoxelSeed, type DungeonPlan, type DungeonRaum, type DungeonThema, type Vec3, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import type { ItemKey } from './hud';

/*
 * Dungeons in tiefen Welten (#2230, Etappe 6): wo man gerade ist, was geschützt ist, Siegel, Truhe und Texte – ohne three, React
 * und DOM. Der Sieg steht als ein einziger Block in der Welt: Das rote Siegel über der Truhe wird zum Leuchtstein. So wissen
 * alle Geräte, auch wer später kommt, dass der Dungeon offen ist, ohne eigenes Ereignis und ohne neues Feld im Speicher.
 */

export type DungeonOrt = 'treppe' | 'raum1' | 'raum2' | 'rast' | 'arena' | 'gang';
type Pos = readonly [number, number, number];

export const inRaum = (r: DungeonRaum, x: number, z: number, rand = 0): boolean => x >= r.min[0] + rand && x <= r.max[0] + 1 - rand && z >= r.min[1] + rand && z <= r.max[1] + 1 - rand;

/** In welchem Dungeon und welchem Raum steht jemand (Lage der Füße)? */
export function dungeonOrt(gen: number, pos: Pos, seedHash: number): { plan: DungeonPlan; ort: DungeonOrt } | null {
  if (gen !== 3) return null;
  const plan = dungeonZelle(Math.floor(pos[0]), Math.floor(pos[1] + 0.2), Math.floor(pos[2]), seedHash)?.plan;
  if (!plan) return null;
  const [x, , z] = pos;
  if (inRaum(plan.treppe, x, z)) return { plan, ort: 'treppe' };
  if (pos[1] > plan.y + 8) return null;
  const ort = inRaum(plan.arena, x, z) ? 'arena' : inRaum(plan.rast, x, z) ? 'rast' : inRaum(plan.raeume[0], x, z) ? 'raum1' : inRaum(plan.raeume[1], x, z) ? 'raum2' : 'gang';
  return { plan, ort };
}

/** Ist der Boss dieses Dungeons schon besiegt? `false`, solange das Siegel steht oder die Stelle nicht geladen ist. */
export const dungeonOffen = (grid: Pick<VoxelWorldGrid, 'getBlock'>, plan: DungeonPlan): boolean => grid.getBlock(...(plan.siegel as [number, number, number])) === dungeonSiegBlock();

/** Bis zum Sieg bleibt stehen, was der Bauplan vorsieht; freie Zellen in den Räumen darf man bebauen (etwa mit Lichtern). */
export function dungeonGeschuetzt(grid: Pick<VoxelWorldGrid, 'getBlock' | 'gen' | 'seed'>, x: number, y: number, z: number, seedHash = hashVoxelSeed(grid.seed)): boolean {
  if (grid.gen !== 3) return false;
  const zelle = dungeonZelle(x, y, z, seedHash);
  if (zelle === null || zelle.block === 0) return false;
  // Das Siegel bleibt auch nach dem Sieg: An ihm lesen alle Geräte, dass der Dungeon offen ist.
  const { siegel } = zelle.plan;
  return (siegel[0] === x && siegel[1] === y && siegel[2] === z) || !dungeonOffen(grid, zelle.plan);
}
export const DUNGEON_SCHUTZ = 'Diese Mauern halten, bis das Rätsel im letzten Raum gelöst ist. Danach darfst du hier bauen.';

/** Truhe eines Dungeons an dieser Stelle? */
export function dungeonTruhe(gen: number | undefined, pos: Pos, seedHash: number): DungeonPlan | null {
  if (gen !== 3) return null;
  const plan = dungeonZelle(pos[0], pos[1], pos[2], seedHash)?.plan;
  return plan && plan.truhe.every((v, i) => v === pos[i]) ? plan : null;
}

/** Feste Belohnung, für jede Person dieselbe und einmal: ein Andenken und etwas zum Weiterspielen. */
export const DUNGEON_INHALT: Readonly<Record<DungeonThema, readonly { item: ItemKey; count: number }[]>> = {
  backstube: [{ item: 'andenken-ofen', count: 1 }, { item: 'schlaegel-erz', count: 1 }, { item: 'gebaeck', count: 6 }],
  wuerfelkeller: [{ item: 'andenken-wuerfel', count: 1 }, { item: 'bogen-erz', count: 1 }, { item: 'pfeil', count: 20 }],
  schachgewoelbe: [{ item: 'andenken-krone', count: 1 }, { item: 'schutzschild-erz', count: 1 }, { item: 'leuchtstein', count: 8 }],
};

export const BOSS_NAMES: Readonly<Record<DungeonThema, string>> = { backstube: 'Ofenkoloss', wuerfelkeller: 'Meister Sechs', schachgewoelbe: 'Schattendame' };

/** Hinweis beim Betreten des letzten Raums. */
export const BOSS_HINWEIS: Readonly<Record<DungeonThema, string>> = {
  backstube: 'Der Ofenkoloss glüht! Locke ihn an alle vier Wasserbecken. Sind alle Klappen nass, kannst du ihn auflösen.',
  wuerfelkeller: 'Meister Sechs macht bei jeder Augenzahl etwas anderes. Bei der Eins verschnauft er.',
  schachgewoelbe: 'Die Schattendame zieht über die Felder. Im Licht siehst du ihren Weg, und nur dort trifft man sie voll. Stell Lichter auf!',
};
/** Im friedlichen Modus sind die Bosse Gastgeber. */
export const BOSS_GRUSS: Readonly<Record<DungeonThema, string>> = {
  backstube: 'Der Ofenkoloss freut sich über Besuch: „Willkommen in meiner Backstube, wärm dich auf!“',
  wuerfelkeller: 'Meister Sechs würfelt dir zu: „Schön, dass du da bist! Zähl mal meine Augen.“',
  schachgewoelbe: 'Die Schattendame verneigt sich: „Willkommen auf meinem Brett. Schau, wohin ich ziehe.“',
};
export const TRUHE_ZU = 'Die Truhe ist noch versiegelt.';
export const truheZu = (thema: DungeonThema, ueberleben: boolean): string =>
  `${TRUHE_ZU} ${ueberleben ? `Sie geht auf, wenn sich ${thema === 'schachgewoelbe' ? 'die Schattendame' : thema === 'backstube' ? 'der Ofenkoloss' : 'Meister Sechs'} auflöst.` : 'Sie geht im Modus „Überleben“ auf.'}`;
export const SIEG_TEXT = 'Geschafft! Das Siegel leuchtet, die Truhe ist für alle offen, und hier darf jetzt gebaut werden.';
export const schildHinweis = (thema: DungeonThema): string => `Achtung: ${DUNGEON_NAMES[thema]}! Unten warten knifflige Wesen, ein Rastplatz und ${thema === 'schachgewoelbe' ? 'die Schattendame' : thema === 'backstube' ? 'der Ofenkoloss' : 'Meister Sechs'}. Am besten geht ihr zusammen.`;

const ORT_TEXT: Readonly<Partial<Record<DungeonOrt, string>>> = { rast: 'Rastplatz', arena: 'Letzter Raum' };
/** Text der Ortsanzeige. */
export const dungeonOrtText = (o: { plan: DungeonPlan; ort: DungeonOrt }): string => (ORT_TEXT[o.ort] ? `${DUNGEON_NAMES[o.plan.thema]}: ${ORT_TEXT[o.ort]}` : DUNGEON_NAMES[o.plan.thema]);

/** Mitte des Rastplatzes (Füße): dort kommt Mut schnell zurück, und dort wacht auf, wen der Mut im Dungeon verlässt. */
export const rastMitte = (plan: DungeonPlan): Vec3 => [(plan.rast.min[0] + plan.rast.max[0] + 1) / 2, plan.y, (plan.rast.min[1] + plan.rast.max[1] + 1) / 2];
