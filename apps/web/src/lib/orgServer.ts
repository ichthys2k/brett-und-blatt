import type { OrgKind, OrgRequestMine, OrgView } from '@brett-und-blatt/online';
import { serializeCrest } from '@brett-und-blatt/engine';
import { currentCrest, hasCrest } from './crestStore';
import { GAME_SERVER } from './server';
import { markOrgApplied } from './orgNotice';
import { storage } from './storage';
import { createRoom } from './online';
import { requestPassSync } from '@brett-und-blatt/ui/sync';

/*
 * Organisationen im Browser (#217, #228): Antrag stellen und den eigenen Stand erfahren. Die Kennung des Passes
 * (`storage.deviceToken()`) weist den Antragsteller aus; sie geht nie in eine Anzeige.
 */

function identity(): { token: string; name: string; avatar: string; crest?: string } {
  const profile = storage.loadProfile();
  return { token: storage.deviceToken(), name: profile?.name ?? '', avatar: profile?.avatar ?? '', ...(hasCrest() ? { crest: serializeCrest(currentCrest()) } : {}) };
}

async function callDesk(body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${GAME_SERVER}/org-antrag`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

export async function submitOrgRequest(input: { orgName: string; kind: OrgKind; purpose: string }): Promise<{ id: string } | { error: string }> {
  if (!GAME_SERVER) return { error: 'Es gibt gerade keinen Spieleserver.' };
  try {
    const { status, body } = await callDesk({ action: 'submit', ...identity(), ...input });
    if (status === 201 && typeof body.id === 'string') {
      markOrgApplied(body.id);
      return { id: body.id };
    }
    if (status === 429) return { error: 'Zu viele Versuche. Bitte später noch einmal.' };
    return { error: typeof body.error === 'string' ? body.error : 'Das hat nicht geklappt. Bitte später noch einmal versuchen.' };
  } catch {
    return { error: 'Keine Verbindung zum Spieleserver.' };
  }
}

/** Die eigenen Anträge; leer ohne Server oder ohne Verbindung. */
export async function loadMyOrgRequests(): Promise<OrgRequestMine[]> {
  if (!GAME_SERVER) return [];
  try {
    const { status, body } = await callDesk({ action: 'status', token: storage.deviceToken() });
    return status === 200 && Array.isArray(body.requests) ? (body.requests as OrgRequestMine[]) : [];
  } catch {
    return [];
  }
}

/** Zieht alle eigenen Anträge zurück („Pass überall löschen“, #2574). `false`: nicht angekommen. */
export async function withdrawOrgRequests(): Promise<boolean> {
  if (!GAME_SERVER) return true;
  try {
    return (await callDesk({ action: 'withdraw', token: storage.deviceToken() })).status === 200;
  } catch {
    return false;
  }
}

/*
 * Meine Organisationen (Merkliste dieses Geräts) und Aktionen in einer Organisation (#229).
 */
export const ORGS_KEY = 'brett-und-blatt:organisationen';
export interface KnownOrg {
  code: string;
  name: string;
  /** Zeitpunkt der letzten Änderung; beim Abgleich über den Pass gewinnt der jüngere Eintrag (#816). */
  at?: number;
  /** Löschvermerk für den Abgleich: auf einem anderen Gerät verlassen. */
  removed?: boolean;
}
const MAX_ORGS = 30;
/** Alle Einträge samt Löschvermerken (für den Pass-Block „gruppenliste“). */
export function loadAllOrgEntries(): KnownOrg[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(ORGS_KEY) ?? '[]');
    return Array.isArray(list)
      ? list
          .filter((o): o is KnownOrg => typeof o?.code === 'string' && typeof o?.name === 'string')
          .map((o) => ({ code: o.code, name: o.name.slice(0, 40), ...(typeof o.at === 'number' ? { at: o.at } : {}), ...(o.removed ? { removed: true } : {}) }))
          .slice(0, MAX_ORGS)
      : [];
  } catch {
    return [];
  }
}
export function loadOrgs(): KnownOrg[] {
  return loadAllOrgEntries().filter((o) => !o.removed);
}
function saveOrgs(list: KnownOrg[]): void {
  try {
    window.localStorage.setItem(ORGS_KEY, JSON.stringify(list.slice(0, MAX_ORGS)));
  } catch {
    // ohne Speicher gibt es keine Merkliste; die Mitgliedschaft bleibt auf dem Server
  }
  requestPassSync();
}
export function rememberOrg(entry: { code: string; name: string }): void {
  const all = loadAllOrgEntries();
  const found = all.find((o) => o.code === entry.code);
  // Unverändert: kein neuer Zeitstempel, sonst stieße jeder Seitenaufruf einen Abgleich an.
  if (found && !found.removed && found.name === entry.name) return;
  saveOrgs([{ code: entry.code, name: entry.name, at: Date.now() }, ...all.filter((o) => o.code !== entry.code)]);
}
export function forgetOrg(code: string): void {
  const all = loadAllOrgEntries();
  const found = all.find((o) => o.code === code);
  saveOrgs([{ code, name: found?.name ?? '', removed: true, at: Date.now() }, ...all.filter((o) => o.code !== code)]);
}

export type OrgReply = { ok: true; view: OrgView; invite?: { id: string; code: string; expiresAt: number }; added?: boolean } | { ok: false; status: number; error: string; view?: OrgView };

/** Eine Aktion in einer Organisation; `view` fragt nur den Stand ab. Beim Einlösen und Ändern geht das Profil mit. */
export async function orgAct(code: string, action: string, extra: Record<string, unknown> = {}): Promise<OrgReply> {
  if (!GAME_SERVER) return { ok: false, status: 0, error: 'Es gibt gerade keinen Spieleserver.' };
  try {
    const response = await fetch(`${GAME_SERVER}/org/${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(action === 'redeem' || action === 'update' ? identity() : { token: storage.deviceToken() }), ...extra, action }),
    });
    const data = (await response.json().catch(() => ({}))) as { view?: OrgView; invite?: { id: string; code: string; expiresAt: number }; added?: boolean; error?: string };
    if (response.ok && data.view) return { ok: true, view: data.view, ...(data.invite ? { invite: data.invite } : {}), ...(typeof data.added === 'boolean' ? { added: data.added } : {}) };
    if (response.ok) return { ok: false, status: 200, error: '' };
    return { ok: false, status: response.status, error: data.error === 'rate' ? 'Zu viele Versuche. Bitte später noch einmal.' : (data.error ?? 'Fehler'), ...(data.view ? { view: data.view } : {}) };
  } catch {
    return { ok: false, status: 0, error: 'Keine Verbindung zum Spieleserver.' };
  }
}

/**
 * Öffnet einen Raum für einen Verein (#756): ein nicht öffentlicher Raum, dessen Code nur die Mitglieder auf der Vereinsseite sehen.
 * Gibt den Raumcode zurück oder eine Fehlermeldung.
 */
export async function openOrgRoom(code: string): Promise<{ room: string; warning?: string } | { error: string }> {
  let room: string;
  try {
    room = await createRoom({ isPublic: false, orgCode: code });
  } catch {
    return { error: 'Der Tisch ließ sich nicht eröffnen. Bitte später noch einmal versuchen.' };
  }
  const reply = await orgAct(code, 'announceRoom', { room });
  // Auch wenn die Meldung scheitert, ist der Raum offen – die Person kann ihn trotzdem betreten und den Code weitergeben.
  return reply.ok ? { room } : { room, warning: `Der Tisch ist eröffnet, steht aber nicht in der Liste des Vereins: ${reply.error}` };
}

/** Die Vereine dieses Geräts (Merkliste, #756), in denen es Mitglied ist, mit ihrem Namen; Schulen und Fremdes fallen weg. */
export async function loadMyClubs(): Promise<{ code: string; name: string }[]> {
  const found = await Promise.all(
    loadOrgs().map(async (o) => {
      const reply = await orgAct(o.code, 'view');
      return reply.ok && reply.view.kind === 'verein' && reply.view.status === 'active' && reply.view.me ? { code: o.code, name: reply.view.name } : null;
    }),
  );
  return found.filter((c): c is { code: string; name: string } => c !== null);
}
