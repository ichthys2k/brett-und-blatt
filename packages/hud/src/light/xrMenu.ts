/*
 * Gemeinsames VR-Menü aller 3D-Welten: reine Inhalte der Tafeln als `TafelModel` (gezeichnet von `OrtTafel3D`).
 * Seiten: Menü (VR verlassen, Komfort, Karte), Personen (stumm, ausblenden, melden mit Rückfrage – dieselben Rückrufe
 * wie das Leuteband, keine neuen Kommunikationswege), Tasten und das Ergebnis eines Laufs. Ohne three, React und DOM.
 */
import type { TafelModel, TafelRow } from './tafel';
import type { PeoplePerson } from './worldMenu';

export type XrMenuPage = { page: 'main' } | { page: 'keys' } | { page: 'people'; offset: number } | { page: 'report'; id: string; offset: number };

export interface XrMenuInput {
  comfort: readonly { id: string; label: string; checked: boolean; disabled?: boolean }[];
  /** `null`: die Welt meldet kein Leuteband. */
  people: readonly PeoplePerson[] | null;
  can: { mute: boolean; hide: boolean; report: boolean };
  /** Karte als VR-Tafel: an/aus; `null` = keine. */
  map: boolean | null;
  keys: readonly string[];
}

/** Personen je Seite (die Tafel bleibt im Blickfeld). */
export const XR_PEOPLE_PER_PAGE = 3;

/** Die anderen im Raum (ohne mich). */
export const xrOthers = (people: readonly PeoplePerson[]): PeoplePerson[] => people.filter((p) => !p.you);

/** Kurze Namen für die Knöpfe (die Beschriftungen des Weltmenüs sind für die Tafel zu lang). */
const XR_SHORT_LABELS: Readonly<Record<string, string>> = {
  'vr-ego': 'Durchlaufen',
  'vr-ego-comfort': 'Drehschritte',
  'vr-arme': 'Arme',
  'vr-teleport': 'Teleport',
  'vr-weich': 'Weich drehen',
  'vr-abdunkeln': 'Abdunkeln',
};

const back: TafelRow = { kind: 'buttons', buttons: [{ id: 'menu:main', label: 'Zurück' }, { id: 'menu:close', label: 'Schließen' }] };

/** Status in Worten (Farbe ist nie das einzige Merkmal). */
function personState(p: PeoplePerson): string {
  const out = [p.speaking ? 'spricht' : '', p.muted ? 'stumm' : '', p.hidden ? 'ausgeblendet' : '', p.reported ? 'gemeldet' : ''].filter(Boolean);
  return out.length ? `${p.name} (${out.join(', ')})` : p.name;
}

export function xrMenuTafel(at: XrMenuPage, input: XrMenuInput): TafelModel {
  const others = xrOthers(input.people ?? []);
  if (at.page === 'keys') {
    return { id: 'vr-menue', title: 'Tasten', rows: [...input.keys.map((text): TafelRow => ({ kind: 'text', text })), { kind: 'gap' }, back] };
  }
  if (at.page === 'report') {
    const person = others.find((p) => p.id === at.id);
    if (person && input.can.report && person.canReport && !person.reported) {
      return {
        id: 'vr-menue',
        title: `${person.name} melden?`,
        rows: [
          { kind: 'text', text: `${person.name} ist dann für alle stumm, bis die Tischleitung wieder freigibt.` },
          { kind: 'gap' },
          { kind: 'buttons', buttons: [{ id: 'report:yes', label: 'Ja, melden', tone: 'primary' }, { id: 'menu:people', label: 'Abbrechen' }] },
        ],
      };
    }
  }
  if (at.page === 'people' || at.page === 'report') {
    const pages = Math.max(1, Math.ceil(others.length / XR_PEOPLE_PER_PAGE));
    const page = Math.min(pages - 1, Math.max(0, at.offset));
    const rows: TafelRow[] = others.length === 0 ? [{ kind: 'text', text: 'Außer dir ist gerade niemand da.' }] : [];
    for (const p of others.slice(page * XR_PEOPLE_PER_PAGE, (page + 1) * XR_PEOPLE_PER_PAGE)) {
      rows.push({ kind: 'text', text: personState(p) });
      const buttons = [
        ...(input.can.mute && p.canMute ? [{ id: `mute:${p.id}`, label: p.muted ? 'Wieder hören' : 'Stumm' }] : []),
        ...(input.can.hide && p.canHide ? [{ id: `hide:${p.id}`, label: p.hidden ? 'Einblenden' : 'Ausblenden' }] : []),
        ...(input.can.report && p.canReport ? [{ id: `report:${p.id}`, label: p.reported ? 'Gemeldet' : 'Melden', disabled: Boolean(p.reported) }] : []),
      ];
      if (buttons.length > 0) rows.push({ kind: 'buttons', buttons });
    }
    if (pages > 1) rows.push({ kind: 'buttons', buttons: [{ id: 'people:prev', label: 'Vorige', disabled: page === 0 }, { id: 'people:next', label: `Weitere (${page + 1}/${pages})`, disabled: page === pages - 1 }] });
    rows.push({ kind: 'gap' }, back);
    return { id: 'vr-menue', title: 'Personen', rows };
  }
  const rows: TafelRow[] = [];
  const toggles = [
    ...input.comfort.map((c) => ({ id: `set:${c.id}`, label: `${XR_SHORT_LABELS[c.id] ?? c.label.replace(/^VR: /, '')}: ${c.checked ? 'an' : 'aus'}`, active: c.checked, ...(c.disabled ? { disabled: true } : {}) })),
    ...(input.map === null ? [] : [{ id: 'menu:map', label: `Karte: ${input.map ? 'an' : 'aus'}`, active: input.map }]),
  ];
  for (let i = 0; i < toggles.length; i += 2) rows.push({ kind: 'buttons', buttons: toggles.slice(i, i + 2) });
  if (rows.length > 0) rows.push({ kind: 'gap' });
  rows.push({
    kind: 'buttons',
    buttons: [
      ...(input.people ? [{ id: 'menu:people', label: others.length > 0 ? `Personen (${others.length})` : 'Personen' }] : []),
      { id: 'menu:keys', label: 'Tasten' },
    ],
  });
  rows.push({ kind: 'buttons', buttons: [{ id: 'menu:close', label: 'Schließen', tone: 'primary' }, { id: 'menu:leave', label: 'VR verlassen' }] });
  return { id: 'vr-menue', title: 'Menü', rows };
}

export function xrResultTafel(result: { title: string; lines: readonly string[]; actions: readonly { id: string; label: string; primary?: boolean }[] }): TafelModel {
  const rows: TafelRow[] = result.lines.map((text): TafelRow => ({ kind: 'text', text }));
  rows.push({ kind: 'gap' });
  for (let i = 0; i < result.actions.length; i += 2) {
    rows.push({ kind: 'buttons', buttons: result.actions.slice(i, i + 2).map((a) => ({ id: `result:${a.id}`, label: a.label, ...(a.primary ? { tone: 'primary' as const } : {}) })) });
  }
  return { id: 'vr-ergebnis', title: result.title, rows };
}

const XR_KEY_NAMES: Readonly<Record<string, string>> = {
  'xr:right-trigger': 'Abzug rechts',
  'xr:left-trigger': 'Abzug links',
  'xr:right-grip': 'Griff rechts',
  'xr:left-grip': 'Griff links',
  'xr:right-stick-press': 'Rechten Stick drücken',
  'xr:left-stick-press': 'Linken Stick drücken',
  'xr:a': 'A',
  'xr:b': 'B',
  'xr:x': 'X',
  'xr:y': 'Y',
};

/** Kurze Tastenhilfe aus der Belegung der Welt (`bindingsFor(spec, mode, 'xr-controller')`). */
export function xrKeyLines(bindings: readonly { input: string; action: string }[], actions: readonly { id: string; label: string }[], ego: boolean): string[] {
  const out = ['Strahl und Abzug: Tafeln bedienen', ego ? 'Linker Stick: gehen, rechter Stick: drehen' : 'Linker Stick: Figur bewegen'];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const b of bindings) {
    const name = XR_KEY_NAMES[b.input];
    const label = actions.find((a) => a.id === b.action)?.label;
    if (!name || !label || seen.has(b.input)) continue;
    seen.add(b.input);
    keys.push(`${name}: ${label}`);
  }
  for (let i = 0; i < keys.length && out.length < 8; i += 2) out.push(keys.slice(i, i + 2).join('   ·   '));
  out.push('Menü: Knopf neben der linken Hand');
  return out;
}
