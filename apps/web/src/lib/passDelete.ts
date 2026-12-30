import { leaveAllFriendWorlds } from './friendWorlds';
import { leaveAllShared } from './sharedWorlds';
import { currentSyncCode, deletePassBackups, parsePassKey, removePassLock } from '@brett-und-blatt/ui/sync';
import { useSyncExternalStore } from 'react';
import { listArchiveShares, stopArchiveShare } from './archiveShare';
import { classAct, forgetClass, loadClasses } from './classes';
import { loadChildPasses } from './classPasses';
import { forgetListedChildren } from './classPassesList';
import { loadFriends, removeFriend } from './friends';
import { disableFriendPush, friendPushWish } from './friendsPush';
import { activeFriends } from './friendsCore';
import { disconnectMailbox, loadMailboxLink } from './mailbox';
import { askMailbox, cardLink } from './mailboxCore';
import { isOfflineCode } from './offlineTournament';
import { forgetOrg, loadOrgs, orgAct, withdrawOrgRequests } from './orgServer';
import { sharedPackIds, stopPackShare } from './packShare';
import { party } from './party';
import { currentShareLink, stopShare } from './passShare';
import { passBook } from './passes';
import { runSteps, type DeletionStep } from './passDeleteCore';
import { markPassDeleted } from './passDeletedFlag';
import { deletionPending, loadDeletion, saveDeletion, type StepResult } from './passDeleteState';
import { currentPassInfo, leavePass, passServer } from './playerPass';
import { ownPublicPacksFromServer, withdrawPublicPack } from './publicLibrary';
import { disablePush } from './push';
import { removePassCompletely } from './passRemove';
import { forgetMeInSeries, knownSeries } from './seriesServer';
import { GAME_SERVER } from './server';
import { removePlayName } from './playName';
import { storage } from './storage';
import { publicRank } from './tafelRankServer';
import { fetchTournamentView, forgetInTournament } from './tournament';
import { aktuellerWeltbauLink, beendeWeltbauTeilen } from './weltbauTeilen';
import { pullWorldKeys } from './worldKeysSync';
import { deleteAllPassWorlds } from './worldSlots';
import { sharedSheetIds, stopWorksheetShare } from './worksheetShare';

/*
 * „Pass überall löschen“ (#2574): erst alles, wofür der Server den Pass erkennen muss, dann die verschlüsselten Sicherungen,
 * zuletzt die Daten auf diesem Gerät. Jeder Schritt lässt sich wiederholen; ohne Netz bleiben die offenen gemerkt
 * (`passDeleteState.ts`) und laufen später weiter. Passkey- und Konto-Schloss brauchen eine Handlung der Person und stehen
 * deshalb als eigene Knöpfe in der Übersicht.
 */

const OFFLINE = 'Keine Verbindung zum Spieleserver.';

const must = (ok: boolean, message = OFFLINE) => {
  if (!ok) throw new Error(message);
};

const profile = () => storage.loadProfile() ?? { name: 'Gast', avatar: '🙂' };
const onlineTournaments = () => storage.loadTournaments().filter((t) => !isOfflineCode(t.code));
/** Der geteilte Bau gehört zum Gerät: nur beenden, wenn kein zweiter Pass hier liegt. */
const ownsDeviceShares = () => passBook.list().filter((entry) => !entry.guest).length <= 1;

/** Antwort auf ein Verlassen oder Auflösen: erledigt, wenn es geklappt hat oder es nichts (mehr) zu verlassen gibt. */
const gone = (reply: { ok: boolean; status?: number }) => reply.ok || reply.status === 200 || reply.status === 404;

async function leaveClasses(): Promise<void> {
  const problems: string[] = [];
  for (const item of loadClasses()) {
    const seen = await classAct(item.code, 'view');
    if (!seen.ok && seen.status !== 404) {
      problems.push(`${item.name}: ${seen.error || OFFLINE}`);
      continue;
    }
    if (seen.ok && (seen.view.me || seen.view.waiting)) {
      const alone = seen.view.lead && seen.view.members.length === 1;
      const reply = await classAct(item.code, alone ? 'dissolve' : 'leave');
      if (!gone(reply)) {
        problems.push(`${item.name}: ${reply.ok ? OFFLINE : reply.error}`);
        continue;
      }
    }
    forgetClass(item.code);
  }
  must(problems.length === 0, problems.join(' '));
}

async function leaveOrgs(): Promise<void> {
  const problems: string[] = [];
  for (const item of loadOrgs()) {
    const seen = await orgAct(item.code, 'view');
    if (!seen.ok && seen.status !== 404) {
      problems.push(`${item.name}: ${seen.error || OFFLINE}`);
      continue;
    }
    if (seen.ok && seen.view.me) {
      const alone = seen.view.members.length === 1 && seen.view.me.roles.includes('operator');
      const reply = await orgAct(item.code, alone ? 'dissolve' : 'leave');
      if (!gone(reply)) {
        problems.push(`${item.name}: ${reply.ok ? OFFLINE : reply.error}`);
        continue;
      }
    }
    forgetOrg(item.code);
  }
  must(problems.length === 0, problems.join(' '));
}

/** Serien, die dieses Gerät kennt, samt denen aus den eigenen Turnieren. */
async function forgetSeriesAndTournaments(seriesCodes: Set<string>): Promise<void> {
  const failed: string[] = [];
  for (const item of onlineTournaments()) {
    const view = await fetchTournamentView(item.code, profile());
    if (view?.series) seriesCodes.add(view.series);
    if (!(await forgetInTournament(item.code, profile()))) failed.push(item.name || item.code);
  }
  must(failed.length === 0, `Nicht erreicht: ${failed.join(', ')}.`);
}

function steps(): DeletionStep[] {
  const seriesCodes = new Set(knownSeries().map((s) => s.code));
  const all: DeletionStep[] = [
    {
      id: 'benachrichtigungen',
      label: 'Party verlassen und Mitteilungen abbestellen',
      run: async () => {
        party.leave();
        // Ohne Service Worker gibt es kein Abo – und `serviceWorker.ready` (in den beiden Aufrufen) käme nie zurück.
        if (!(await navigator.serviceWorker?.getRegistration())) return;
        if (friendPushWish()) must(await disableFriendPush(loadFriends()));
        await disablePush();
      },
    },
    {
      id: 'freunde',
      label: 'Freundschaften beenden',
      run: async () => {
        let ok = true;
        for (const friend of loadFriends()) ok = (await removeFriend(friend.id)) && ok;
        must(ok);
      },
    },
    { id: 'klassen', label: 'Klassen verlassen', run: leaveClasses },
    { id: 'gruppen', label: 'Schulen und Vereine verlassen', run: leaveOrgs },
    { id: 'antraege', label: 'Anträge zurückziehen', run: async () => must(await withdrawOrgRequests()) },
    { id: 'turniere', label: 'Namen in Turnieren ersetzen', run: () => forgetSeriesAndTournaments(seriesCodes) },
    {
      id: 'serien',
      label: 'Namen in Serien ersetzen',
      needsAll: false,
      run: async () => {
        let ok = true;
        for (const code of seriesCodes) ok = (await forgetMeInSeries(code)) && ok;
        must(ok);
      },
    },
    {
      id: 'bibliothek',
      label: 'Eigene Pakete aus der öffentlichen Bibliothek zurückziehen',
      run: async () => {
        if (!GAME_SERVER) return;
        for (const pack of await ownPublicPacksFromServer()) await withdrawPublicPack(pack.id);
      },
    },
    {
      id: 'links',
      label: 'Geteilte Links beenden',
      run: async () => {
        if (currentShareLink()) await stopShare();
        for (const id of sharedPackIds()) await stopPackShare(id);
        for (const id of Object.keys(listArchiveShares())) await stopArchiveShare(id);
        for (const id of sharedSheetIds()) await stopWorksheetShare(id);
        if (ownsDeviceShares() && aktuellerWeltbauLink()) await beendeWeltbauTeilen();
      },
    },
    { id: 'rangliste', label: 'Aus der öffentlichen Rangliste austragen', run: async () => must(!GAME_SERVER || (await publicRank('forget')) !== null) },
    { id: 'welten-geteilt', label: 'Geteilte Welten verlassen', run: async () => must(await leaveAllShared()) },
    { id: 'freundeswelten', label: 'Private Welten mit Freunden verlassen', run: async () => must(await leaveAllFriendWorlds()) },
    {
      id: 'welten',
      label: 'Gespeicherte Welten löschen',
      run: async () => {
        await pullWorldKeys();
        const reply = await deleteAllPassWorlds();
        must(!reply || reply.ok);
      },
    },
    {
      id: 'briefkasten',
      label: 'Briefkasten von zu Hause lösen',
      run: async () => {
        if (loadMailboxLink()) must((await disconnectMailbox()) === 'done');
        const syncCode = currentSyncCode();
        if (!syncCode || !GAME_SERVER) return;
        // Der Briefkasten aus der Rettungskarte wird auch beim Server gelöscht, nicht nur auf diesem Gerät abgeschaltet.
        const card = await cardLink(syncCode, Date.now());
        const answer = await askMailbox(GAME_SERVER, card.id, 'loesen', card.key, (...args) => fetch(...args));
        // `off`: Der Server bietet keinen Briefkasten an – dann gibt es dort auch nichts zu löschen.
        must(answer.kind === 'ok' || answer.kind === 'none' || answer.kind === 'key' || answer.kind === 'off');
      },
    },
    {
      id: 'pin',
      label: 'PIN-Schloss entfernen',
      run: async () => {
        const code = storage.loadPlayerCode();
        if (!code) return;
        const auth = storage.loadLockSecrets()?.auth;
        const syncCode = currentSyncCode();
        if (!auth && !syncCode) return 'Dieses Gerät kann ein PIN-Schloss nicht öffnen. Falls es eines gibt, verfällt es ohne Nutzung von selbst.';
        try {
          await removePassLock(passServer, code, auth ? { auth } : { syncCode: syncCode! });
        } catch (error) {
          if (!auth || !syncCode) throw error;
          await removePassLock(passServer, code, { syncCode });
        }
      },
    },
    {
      id: 'spielname',
      label: 'Anmeldung mit Spielname entfernen',
      run: async () => {
        if (storage.loadPlayLogin() && currentSyncCode()) await removePlayName();
      },
    },
    {
      id: 'sicherungen',
      label: 'Verschlüsselte Sicherungen löschen',
      needsAll: true,
      run: async () => {
        const result = await deletePassBackups(passServer, { syncCode: currentSyncCode(), passKey: parsePassKey(storage.loadPassKey()), playerCode: storage.loadPlayerCode() });
        must(result.failed.length === 0, result.failed[0]?.message ?? OFFLINE);
      },
    },
  ];
  // Ohne Spieleserver gibt es dort nichts zu löschen.
  return GAME_SERVER ? all : [];
}

// ---------------------------------------------------------------- Stand für die Oberfläche

export interface DeletionView {
  running: boolean;
  /** Gibt es eine angefangene Löschung? */
  pending: boolean;
  results: StepResult[];
}

let view: DeletionView | null = null;
let running = false;
const listeners = new Set<() => void>();
const current = (): DeletionView => (view ??= { running, pending: deletionPending(), results: loadDeletion()?.results ?? [] });
function changed(): void {
  view = null;
  for (const listener of listeners) listener();
}

export function useDeletion(): DeletionView {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    current,
    current,
  );
}

/** Daten dieses Passes vom Gerät entfernen; lädt die Seite neu. */
async function removeLocal(results: StepResult[]): Promise<void> {
  markPassDeleted(results.flatMap((r) => r.message ?? []));
  forgetListedChildren(loadChildPasses());
  const id = passBook.touch(currentPassInfo());
  saveDeletion(null);
  if (id) await removePassCompletely(id);
  else {
    leavePass();
    window.location.reload();
  }
}

/** Beginnt die Löschung oder setzt sie fort. Ist alles erledigt, verschwindet der Pass auch von diesem Gerät. */
export async function runDeletion(): Promise<void> {
  if (running) return;
  running = true;
  const state = loadDeletion() ?? { startedAt: Date.now(), results: [] };
  saveDeletion(state);
  changed();
  try {
    const results = await runSteps(steps(), state.results, (next) => {
      saveDeletion({ ...state, results: next });
      changed();
    });
    if (results.every((r) => r.status === 'ok')) await removeLocal(results);
  } finally {
    running = false;
    changed();
  }
}

/** Abbrechen: Was schon gelöscht ist, bleibt gelöscht; der Pass bleibt auf dem Gerät. */
export function cancelDeletion(): void {
  if (running) return;
  saveDeletion(null);
  changed();
}

// ---------------------------------------------------------------- Übersicht vorher

export interface DeletionOverview {
  friends: number;
  classes: number;
  orgs: number;
  tournaments: number;
  childPasses: number;
  /** Was vorher von Hand geklärt werden muss; solange etwas dasteht, wird nicht gelöscht. */
  blockers: string[];
  /** Der Server war nicht für alles erreichbar; offene Schritte laufen später weiter. */
  offline: boolean;
}

export async function deletionOverview(): Promise<DeletionOverview> {
  const blockers: string[] = [];
  let offline = false;
  if (GAME_SERVER) {
    for (const item of loadClasses()) {
      const seen = await classAct(item.code, 'view');
      if (!seen.ok) offline ||= seen.status === 0;
      else if (seen.view.lead && seen.view.members.length > 1 && seen.view.members.filter((m) => m.lead).length === 1)
        blockers.push(`Du leitest die Klasse „${seen.view.name}“ allein. Ernenne zuerst eine weitere Leitung oder löse die Klasse auf.`);
    }
    for (const item of loadOrgs()) {
      const seen = await orgAct(item.code, 'view');
      if (!seen.ok) offline ||= seen.status === 0;
      else if (seen.view.me?.roles.includes('operator') && seen.view.members.length > 1 && seen.view.members.filter((m) => m.roles.includes('operator')).length === 1)
        blockers.push(`Du bist in „${seen.view.name}“ der einzige Betreiber. Ernenne zuerst jemand anderen oder löse die Gruppe auf.`);
    }
    for (const item of onlineTournaments()) {
      if (item.phase === 'finished') continue;
      const tournament = await fetchTournamentView(item.code, profile());
      if (tournament?.mayDelete && tournament.phase !== 'finished') blockers.push(`Du leitest das laufende Turnier „${tournament.settings.name}“. Übergib oder lösche es zuerst.`);
    }
  }
  return {
    friends: activeFriends(loadFriends()).length,
    classes: loadClasses().length,
    orgs: loadOrgs().length,
    tournaments: onlineTournaments().length,
    childPasses: loadChildPasses().length,
    blockers,
    offline,
  };
}
