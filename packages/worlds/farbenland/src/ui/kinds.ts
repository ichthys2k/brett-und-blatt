import { symbolIcon, type HudIcon } from '@brett-und-blatt/hud/light';
import { BUILDINGS, UNITS, UPGRADE_DEFS } from '../data';
import { ACTOR_KINDS, BUILDING_KINDS, UNIT_KINDS, UPGRADES, type BuildingKind, type Duty, type LandActorKind, type UnitKind, type UpgradeId } from '../types';

/* Namen, Symbole und Einordnung der Arten für die Ansicht. */

export const UNIT_ICONS: Readonly<Record<UnitKind, HudIcon>> = {
  bauer: symbolIcon('bauer'),
  laeufer: symbolIcon('laeufer'),
  bube: symbolIcon('bube'),
  springer: symbolIcon('springer'),
  turmwagen: symbolIcon('turm'),
  dame: symbolIcon('dame'),
};
export const BUILDING_ICONS: Readonly<Record<BuildingKind, HudIcon>> = {
  haus: symbolIcon('haus'),
  huette: symbolIcon('huette'),
  muehle: symbolIcon('muehle'),
  werkstatt: symbolIcon('werkstatt'),
  brunnen: symbolIcon('brunnen'),
  burg: symbolIcon('burg'),
};
export const UPGRADE_ICONS: Readonly<Record<UpgradeId, HudIcon>> = { pinsel: symbolIcon('pinsel'), schuhe: symbolIcon('schuhe'), handtuch: symbolIcon('trocken') };

export const kindName = (kind: number): LandActorKind | undefined => ACTOR_KINDS[kind];
export const unitOf = (kind: number): UnitKind | null => (kind >= 0 && kind < UNIT_KINDS.length ? UNIT_KINDS[kind]! : null);
export const buildingOf = (kind: number): BuildingKind | null => BUILDING_KINDS[kind - UNIT_KINDS.length] ?? null;
export const isResource = (kind: number): boolean => kind >= UNIT_KINDS.length + BUILDING_KINDS.length;

export function actorLabel(kind: number): string {
  const u = unitOf(kind);
  if (u) return UNITS[u].name;
  const b = buildingOf(kind);
  if (b) return BUILDINGS[b].name;
  return kindName(kind) === 'farbblume' ? 'Farbblume' : 'Baum';
}

/** Reihenfolge, in der eine gemischte Auswahl ihre Befehle zeigt: die mit den meisten Möglichkeiten zuerst. */
export const LEAD_ORDER: readonly UnitKind[] = ['dame', 'turmwagen', 'springer', 'bube', 'laeufer', 'bauer'];

export const DUTY_TEXT: Readonly<Record<Duty, string>> = {
  frei: 'hat nichts zu tun',
  gehen: 'unterwegs',
  vor: 'rückt vor',
  sammeln: 'sammelt',
  abgeben: 'bringt Vorräte heim',
  bauen: 'baut',
  nass: 'wirft Wasser',
  faerben: 'färbt um',
  heim: 'läuft heim',
  halten: 'hält die Stellung',
  streife: 'auf Streife',
};

export interface QueueJob {
  kind: 'unit' | 'upgrade';
  name: string;
  icon: HudIcon;
}
/** Eintrag einer Reihe aus `LandFrame.q`: 0–5 Figuren, 10–12 Verbesserungen. */
export function queueJob(code: number): QueueJob {
  const up = UPGRADES[code - 10];
  if (code >= 10 && up) return { kind: 'upgrade', name: UPGRADE_DEFS[up].name, icon: UPGRADE_ICONS[up] };
  const u = UNIT_KINDS[code] ?? 'bauer';
  return { kind: 'unit', name: UNITS[u].name, icon: UNIT_ICONS[u] };
}

/** „Es fehlen 20 Farbe und 10 Holz“ oder `null`, wenn die Vorräte reichen. */
export function missingText(cost: { color: number; wood: number }, have: { color: number; wood: number }): string | null {
  const parts: string[] = [];
  if (cost.color > have.color) parts.push(`${Math.ceil(cost.color - have.color)} Farbe`);
  if (cost.wood > have.wood) parts.push(`${Math.ceil(cost.wood - have.wood)} Holz`);
  return parts.length > 0 ? `Es fehlen ${parts.join(' und ')}` : null;
}

export const costOf = (d: { color: number; wood: number }): Record<string, number> => ({ ...(d.color ? { Farbe: d.color } : {}), ...(d.wood ? { Holz: d.wood } : {}) });
