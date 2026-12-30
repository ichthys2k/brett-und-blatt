import { reportStorageFull } from './storageFull';
import { parseStored } from './damagedBackup';
import type { SessionSnapshot } from '@brett-und-blatt/engine';
import { sanitizeKeyring, type BlockKeyring, type PlayLogin } from '@brett-und-blatt/ui/sync';

/*
 * Speicher im Browser. Er ist nur eine Bequemlichkeit (Partie fortsetzen,
 * letzte Einstellungen) und darf jederzeit leer sein oder fehlen – etwa im
 * privaten Fenster. Darum ist jeder Zugriff abgesichert.
 */
const ACTIVE_KEY = 'brett-und-blatt:laufende-partie';
const setupKey = (gameId: string) => `brett-und-blatt:einstellungen:${gameId}`;
const PROFILE_KEY = 'brett-und-blatt:profil';
const TOURNAMENTS_KEY = 'brett-und-blatt:turniere';
/** Zuletzt gewählte Bilder der Porträtgalerie (#801), nur auf diesem Gerät. */
const RECENT_AVATARS_KEY = 'brett-und-blatt:bilder-zuletzt';

export interface KnownTournament {
  code: string;
  name: string;
  /** Wann zuletzt gemerkt (ms); ein jüngerer Eintrag schlägt einen älteren Löschvermerk im Ausweis. */
  at?: number;
  /** Nur lokal bekannt, sobald die Turnierseite offen war: dieses Gerät leitet das Turnier. */
  leader?: boolean;
  /** Nur lokal bekannt: Stand des Turniers beim letzten Öffnen. */
  phase?: 'signup' | 'running' | 'finished';
  /** Nur lokal: ins Archiv gelegt, steht nicht mehr oben in der Liste. */
  archived?: boolean;
}

/** Gemerkte Einstellungen eines Turniers (Stufe 5): neue Turniere lassen sich daraus mit einem Tipp anlegen. */
export interface TournamentTemplate {
  name: string;
  settings: Record<string, unknown>;
}
const TEMPLATES_KEY = 'brett-und-blatt:turniervorlagen';

/** Löschvermerk für den Abgleich über den Ausweis. */
export interface RemovedTournament {
  code: string;
  at: number;
}
const REMOVED_KEY = 'brett-und-blatt:turniere-entfernt';
const DEVICE_KEY = 'brett-und-blatt:geraet';
const PLAYER_CODE_KEY = 'brett-und-blatt:spielercode';
const RESCUE_KEY = 'brett-und-blatt:rettung';
const PARTIAL_KEY = 'brett-und-blatt:pass-teilweise';
const ACCOUNT_OFFER_KEY = 'brett-und-blatt:konto-angebot';
const START_NAME_KEY = 'brett-und-blatt:startname';
const SECOND_DEVICE_KEY = 'brett-und-blatt:zweites-geraet';
const CREST_KEY = 'brett-und-blatt:wappen';
const LOCK_KEY = 'brett-und-blatt:schloss';
const PASS_KEY_KEY = 'brett-und-blatt:passschluessel';

export interface Profile {
  name: string;
  avatar: string;
  /** Wann Name oder Bild zuletzt selbst geändert wurden (ms); der jüngere Stand gilt auf allen Geräten. */
  at?: number;
}

/** Ersatz, falls der Speicher gesperrt ist: gilt dann nur, bis die Seite neu lädt. */
let fallbackDevice: string | null = null;

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (parseStored(key, raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Speicher voll oder gesperrt – der Wert geht verloren, das wird gemeldet.
    reportStorageFull();
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignorieren
  }
}

export const storage = {
  loadActive: () => {
    const snapshot = read<SessionSnapshot>(ACTIVE_KEY);
    return snapshot?.version === 1 ? snapshot : null;
  },
  saveActive: (snapshot: SessionSnapshot) => write(ACTIVE_KEY, snapshot),
  clearActive: () => remove(ACTIVE_KEY),
  loadSetup: <T>(gameId: string) => read<T>(setupKey(gameId)),
  saveSetup: (gameId: string, setup: unknown) => write(setupKey(gameId), setup),
  loadProfile: () => {
    const profile = read<Profile>(PROFILE_KEY);
    return profile && typeof profile.name === 'string' && typeof profile.avatar === 'string' ? profile : null;
  },
  saveProfile: (profile: Profile) => write(PROFILE_KEY, profile),
  /** Zuletzt gewählte Bilder, neuestes zuerst (höchstens sechs). */
  loadRecentAvatars: (): string[] => {
    const list = read<unknown>(RECENT_AVATARS_KEY);
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, 6) : [];
  },
  rememberAvatar: (avatar: string) => write(RECENT_AVATARS_KEY, [avatar, ...storage.loadRecentAvatars().filter((item) => item !== avatar)].slice(0, 6)),
  /** Turniere, die dieses Gerät kennt – nur eine Merkliste für die Seite „Online spielen“. */
  loadTournaments: (): KnownTournament[] => {
    const list = read<KnownTournament[]>(TOURNAMENTS_KEY);
    return Array.isArray(list) ? list : [];
  },
  rememberTournament: (entry: KnownTournament) => {
    const others = storage.loadTournaments().filter((item) => item.code !== entry.code);
    write(TOURNAMENTS_KEY, [{ ...entry, at: entry.at ?? Date.now() }, ...others].slice(0, 20));
    // Wer ein Turnier bewusst wieder öffnet, will es auch wiederhaben.
    if (entry.at === undefined) write(REMOVED_KEY, storage.loadRemovedTournaments().filter((item) => item.code !== entry.code));
  },
  /** Ergänzt Angaben zu einem gemerkten Turnier, ohne die Reihenfolge oder den Zeitpunkt zu ändern. */
  updateTournament: (code: string, patch: Partial<Pick<KnownTournament, 'name' | 'leader' | 'phase' | 'archived'>>) => {
    const list = storage.loadTournaments();
    const index = list.findIndex((item) => item.code === code);
    if (index < 0) return false;
    const current = list[index]!;
    if (Object.entries(patch).every(([key, value]) => current[key as keyof KnownTournament] === value)) return false;
    list[index] = { ...current, ...patch };
    write(TOURNAMENTS_KEY, list);
    return true;
  },
  /** Aus der Merkliste nehmen und vermerken, damit der Ausweis es nicht zurückbringt. */
  forgetTournament: (code: string) => {
    write(TOURNAMENTS_KEY, storage.loadTournaments().filter((item) => item.code !== code));
    storage.saveRemovedTournaments([{ code, at: Date.now() }, ...storage.loadRemovedTournaments().filter((item) => item.code !== code)]);
  },
  loadTemplates: (): TournamentTemplate[] => {
    const list = read<TournamentTemplate[]>(TEMPLATES_KEY);
    return Array.isArray(list) ? list.filter((item) => typeof item?.name === 'string' && item.settings && typeof item.settings === 'object') : [];
  },
  saveTemplate: (template: TournamentTemplate) => {
    const others = storage.loadTemplates().filter((item) => item.name !== template.name);
    write(TEMPLATES_KEY, [template, ...others].slice(0, 12));
  },
  deleteTemplate: (name: string) => write(TEMPLATES_KEY, storage.loadTemplates().filter((item) => item.name !== name)),
  loadRemovedTournaments: (): RemovedTournament[] => {
    const list = read<RemovedTournament[]>(REMOVED_KEY);
    return Array.isArray(list) ? list.filter((item) => typeof item?.code === 'string' && typeof item.at === 'number') : [];
  },
  saveRemovedTournaments: (list: RemovedTournament[]) => write(REMOVED_KEY, list.slice(0, 50)),
  /**
   * Geheime, zufällige Kennung dieses Geräts. Mit ihr erkennt ein Online-Raum,
   * wer zurückkommt – sie verlässt das Gerät nur in Richtung Spieleserver.
   */
  deviceToken: (): string => {
    const saved = read<string>(DEVICE_KEY);
    if (typeof saved === 'string' && saved.length >= 32) return saved;
    const token = fallbackDevice ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    fallbackDevice = token;
    write(DEVICE_KEY, token);
    return token;
  },
  /** Übernimmt die Kennung eines Spielerausweises von einem anderen Gerät. */
  setDeviceToken: (token: string) => {
    fallbackDevice = token;
    write(DEVICE_KEY, token);
  },
  /** Abmelden auf einem geteilten Gerät: Kennung, Spitzname und Spielercode vergessen. */
  forgetPlayer: () => {
    fallbackDevice = null;
    remove(DEVICE_KEY);
    remove(PROFILE_KEY);
    remove(PLAYER_CODE_KEY);
    remove(PASS_KEY_KEY);
    remove(LOCK_KEY);
    remove(CREST_KEY);
    remove('brett-und-blatt:spielfigur');
    remove('brett-und-blatt:reaktionsrad');
    remove('brett-und-blatt:figur-ruhig');
    remove('brett-und-blatt:profilbild');
    remove('brett-und-blatt:kartenruecken');
    remove(RESCUE_KEY);
    remove(PARTIAL_KEY);
    remove(ACCOUNT_OFFER_KEY);
    remove(START_NAME_KEY);
    remove(SECOND_DEVICE_KEY);
    remove(TOURNAMENTS_KEY);
  },
  loadPlayerCode: () => {
    const code = read<string>(PLAYER_CODE_KEY);
    return typeof code === 'string' ? code : null;
  },
  /** Hat der Pass seine Rettungskarte gedruckt oder sicher weggelegt? (#150-Vorarbeit: Hinweis „Rettungskarte sichern“) */
  loadRescue: (): 'gedruckt' | 'gesichert' | null => {
    const value = read<string>(RESCUE_KEY);
    return value === 'gedruckt' || value === 'gesichert' ? value : null;
  },
  saveRescue: (value: 'gedruckt' | 'gesichert' | null) => (value ? write(RESCUE_KEY, value) : remove(RESCUE_KEY)),
  /**
   * Wurde der Pass nur über den Spielercode ohne PIN übernommen (#730)? Dann kamen Name, Bild und Kennung mit,
   * aber nicht der Passschlüssel – Stempel, Pokale und Einstellungen liegen noch auf dem anderen Gerät.
   */
  loadPassPartial: (): boolean => read<boolean>(PARTIAL_KEY) === true,
  savePassPartial: (partial: boolean) => (partial ? write(PARTIAL_KEY, true) : remove(PARTIAL_KEY)),
  /** Angebot „Mit deinem Schulkonto verknüpfen?“ nach der ersten Anmeldung (#731); Bedeutung in `lib/accountOffer.ts`. */
  /** Der Name, den Brett & Blatt beim ersten Spielstart vorgeschlagen hat (#1081); solange das Profil so heißt, fragt die Startseite nach einem eigenen. */
  loadStartName: (): string | null => {
    const value = read<unknown>(START_NAME_KEY);
    return typeof value === 'string' && value ? value : null;
  },
  saveStartName: (name: string | null) => (name ? write(START_NAME_KEY, name) : remove(START_NAME_KEY)),
  loadAccountOffer: (): unknown => read<unknown>(ACCOUNT_OFFER_KEY),
  saveAccountOffer: (value: unknown) => (value ? write(ACCOUNT_OFFER_KEY, value) : remove(ACCOUNT_OFFER_KEY)),
  /** Liegt der Pass schon auf einem zweiten Gerät (per QR-Code geschickt, #736)? Ein Kästchen in „Geräte & Sicherheit“. */
  loadSecondDevice: (): boolean => read<boolean>(SECOND_DEVICE_KEY) === true,
  saveSecondDevice: () => write(SECOND_DEVICE_KEY, true),
  /** Wappen des Passes als Beschreibung (#147); die Bedeutung steht in der Engine (`player-crest.ts`). */
  loadCrestText: (): string | null => {
    const text = read<string>(CREST_KEY);
    return typeof text === 'string' ? text : null;
  },
  saveCrestText: (text: string | null) => (text ? write(CREST_KEY, text) : remove(CREST_KEY)),
  /** Beweis und Schlüssel des PIN-Schlosses (#138): Das Gerät behält sie, um den Ausweis ohne neue Eingabe zu beschreiben. Die PIN selbst wird nie gespeichert. */
  loadLockSecrets: (): { auth: string; wrap: string } | null => {
    const value = read<{ auth?: unknown; wrap?: unknown }>(LOCK_KEY);
    return value && typeof value.auth === 'string' && typeof value.wrap === 'string' ? { auth: value.auth, wrap: value.wrap } : null;
  },
  saveLockSecrets: (secrets: { auth: string; wrap: string } | null) => (secrets ? write(LOCK_KEY, secrets) : remove(LOCK_KEY)),
  /** Passschlüssel des Spielerpasses (#137), nur auf diesem Gerät und hinter dem Ausweis. */
  loadPassKey: () => {
    const key = read<string>(PASS_KEY_KEY);
    return typeof key === 'string' ? key : null;
  },
  savePassKey: (key: string | null) => (key ? write(PASS_KEY_KEY, key) : remove(PASS_KEY_KEY)),
  /** Schlüssel der Bereiche zum Spielen, wenn der Pass nur mit Spielname und Bildern geöffnet wurde (kein Passschlüssel). */
  loadPlayKeys: (): BlockKeyring | null => sanitizeKeyring(read('brett-und-blatt:spiel-schluessel')),
  /** Spielname dieses Passes samt Beweis des Schlosses; die Bilder selbst werden nie gespeichert. */
  loadPlayLogin: (): { name: string; login: PlayLogin; sealed: string } | null => {
    const value = read<{ name?: unknown; login?: { playName?: unknown; device?: unknown; gen?: unknown; secrets?: { auth?: unknown; wrap?: unknown } }; sealed?: unknown }>('brett-und-blatt:spielname');
    const login = value?.login;
    return value && typeof value.name === 'string' && typeof login?.playName === 'string' && typeof login.secrets?.auth === 'string' && typeof login.secrets.wrap === 'string'
      ? { name: value.name, login: { playName: login.playName, secrets: { auth: login.secrets.auth, wrap: login.secrets.wrap }, ...(typeof login.device === 'string' ? { device: login.device } : {}), ...(typeof login.gen === 'string' ? { gen: login.gen } : {}) }, sealed: typeof value.sealed === 'string' ? value.sealed : '' }
      : null;
  },
  savePlayLogin: (value: { name: string; login: PlayLogin; sealed: string } | null) => (value ? write('brett-und-blatt:spielname', value) : remove('brett-und-blatt:spielname')),
  /** Geräte-Geheimnis je Spielname: Dieses Gerät gilt beim nächsten Anmelden als bekannt. Gehört zum Gerät, nicht zum Pass. */
  loadPlayDevice: (name: string): string | null => {
    const value = read<string>(`brett-und-blatt:spielgeraet:${name}`);
    return typeof value === 'string' ? value : null;
  },
  savePlayDevice: (name: string, device: string) => write(`brett-und-blatt:spielgeraet:${name}`, device),
  /** Mit Google oder Microsoft verknüpfte Konten dieses Passes (nur Anbieter und Zeitpunkt, kein Name, keine E-Mail). */
  loadLinkedAccounts: (): { provider: 'google' | 'microsoft'; at: number }[] => {
    const list = read<unknown>('brett-und-blatt:konten');
    return Array.isArray(list) ? list.filter((item): item is { provider: 'google' | 'microsoft'; at: number } => !!item && (item.provider === 'google' || item.provider === 'microsoft') && typeof item.at === 'number') : [];
  },
  saveLinkedAccounts: (list: { provider: 'google' | 'microsoft'; at: number }[]) => (list.length > 0 ? write('brett-und-blatt:konten', list) : remove('brett-und-blatt:konten')),
  savePlayerCode: (code: string | null) => (code ? write(PLAYER_CODE_KEY, code) : remove(PLAYER_CODE_KEY)),
};
