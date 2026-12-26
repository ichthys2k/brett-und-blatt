import { csvSafe } from '@brett-und-blatt/engine';
/*
 * Klassenausweise (Vorhaben #135, Schritt #152) – reiner Kern: Start-PIN, Eintragsliste und deren Zusammenführen.
 * Die Liste liegt im Pass-Block `klassen` der Lehrkraft; der Block ist mit dem Passschlüssel der Lehrkraft verschlüsselt und
 * ist damit das „Lehrkraft-Schloss“: Wer den Pass der Lehrkraft öffnen kann, kann auch die PIN der Kinder zurücksetzen.
 */

export interface ChildPass {
  /** Klasse, zu der der Ausweis gehört. */
  classCode: string;
  name: string;
  avatar: string;
  /** Spielercode des Kindes (vier Emoji). */
  playerCode: string;
  /** Rettungscode des Kindes (für das Zurücksetzen der PIN); nie auf der Karte. */
  syncCode: string;
  /** Passschlüssel des Kindes. */
  passKey: string;
  /** Geräte-Kennung des Kindes. */
  token: string;
  /** Start-PIN des Spielercode-Schlosses (aus #152); seit #733 nicht mehr auf der Karte, die Kinder nutzen die vier Emoji. */
  pin: string;
  /** Klassen-Login (#733): Anmeldekennung in der Klasse (16 Hex-Zeichen). */
  login?: string;
  /** Klassen-Login (#733): die vier Emoji des Kindes. */
  emoji?: string;
  /**
   * Pseudonym für Noten (#747), z. B. `K-4F7Q`: zufällig, dauerhaft, eindeutig in der Klasse, ohne Bezug zu Bildern,
   * Rettungscode oder Kennung. Öffnet nichts und darf deshalb in Notentabellen stehen.
   */
  alias?: string;
  /**
   * Gelöschter Ausweis: nur noch Klasse, Spielercode und Zeitpunkt, alle anderen Felder leer. Der Vermerk bleibt in der Liste,
   * damit das Zusammenführen (anderes Gerät, Mitleitung) den Ausweis nicht wieder zurückbringt.
   */
  gone?: boolean;
  at: number;
}

/** Der Vermerk zu einem gelöschten Ausweis: ohne Name, Schlüssel und Geheimnisse. */
export function childPassTombstone(child: Pick<ChildPass, 'classCode' | 'playerCode' | 'at'>, now: number): ChildPass {
  return { classCode: child.classCode, name: '', avatar: '', playerCode: child.playerCode, syncCode: '', passKey: '', token: '', pin: '', gone: true, at: Math.max(now, child.at + 1) };
}

/** Zeichen der Pseudonyme: Großbuchstaben und Ziffern ohne Verwechsler (kein 0/O, 1/I/L). */
export const ALIAS_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ALIAS_PATTERN = /^K-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/;

/** Neues Pseudonym, das in `taken` noch nicht vorkommt. */
export function randomAlias(taken: ReadonlySet<string>, randomInt: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const alias = `K-${Array.from({ length: 4 }, () => ALIAS_ALPHABET[randomInt(ALIAS_ALPHABET.length)]).join('')}`;
    if (!taken.has(alias)) return alias;
  }
  throw new Error('Kein freies Pseudonym gefunden.');
}

/** Gibt jedem Kind der Klasse ohne Pseudonym eines (#747). Liefert die geänderten Einträge (mit neuem `at`). */
export function assignAliases(list: ChildPasses, classCode: string, now: number, randomInt?: (n: number) => number): ChildPass[] {
  const taken = new Set(list.filter((c) => c.classCode === classCode && c.alias).map((c) => c.alias!));
  const changed: ChildPass[] = [];
  for (const child of list) {
    if (child.classCode !== classCode || child.alias) continue;
    const alias = randomAlias(taken, randomInt);
    taken.add(alias);
    changed.push({ ...child, alias, at: now });
  }
  return changed;
}

const csvCell = (raw: string) => {
  const value = csvSafe(raw);
  return /[;"\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
};

/**
 * Die zwei Dateien für Noten (#747), Semikolon wie in deutschem Excel, mit BOM für Umlaute: Zuordnung (Pseudonym; Spitzname)
 * – bleibt beim Menschen – und nur Pseudonyme als Vorlage für die Notentabelle. Sortiert nach Pseudonym, damit die Reihenfolge
 * nichts über die Namen verrät.
 */
export function aliasFiles(list: ChildPasses, classCode: string): { mapping: string; aliases: string } {
  const rows = list.filter((c) => c.classCode === classCode && c.alias).sort((a, b) => a.alias!.localeCompare(b.alias!));
  const bom = '\uFEFF';
  return {
    mapping: `${bom}Pseudonym;Spitzname\r\n${rows.map((c) => `${c.alias};${csvCell(c.name)}`).join('\r\n')}\r\n`,
    aliases: `${bom}Pseudonym\r\n${rows.map((c) => c.alias).join('\r\n')}\r\n`,
  };
}

/** Vier Emoji aus den 16 Bildern des Spielercodes; ohne Dopplung mit `taken` (andere Kinder derselben Klasse). */
export function randomLoginEmoji(emojis: readonly string[], taken: ReadonlySet<string>, randomInt: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const value = Array.from({ length: 4 }, () => emojis[randomInt(emojis.length)]!).join('');
    if (!taken.has(value)) return value;
  }
  return Array.from({ length: 4 }, () => emojis[randomInt(emojis.length)]!).join('');
}

/** Sind das genau vier Emoji aus `emojis`? */
export function isLoginEmoji(value: unknown, emojis: readonly string[]): value is string {
  if (typeof value !== 'string') return false;
  const known = new Set(emojis);
  const parts = Array.from(value.normalize('NFC').replace(/[\s︎️‍]/g, ''));
  return parts.length === 4 && parts.every((p) => known.has(p));
}

/** Name des Klassen-Schlosses eines Kindes (#733): Kennung und Geheimzahl werden daraus wie beim Spielercode abgeleitet. */
export const classLockName = (classCode: string, login: string) => `klasse:${classCode}:${login}`;
export type ChildPasses = ChildPass[];

/** So viele Klassenausweise lassen sich je Pass anlegen: Mehr passen nicht verlässlich in den Block der Sicherung. */
export const CHILD_PASSES_MAX = 120;
/**
 * Obergrenze beim Lesen einer Liste. Bewusst weit über `CHILD_PASSES_MAX`: Führen zwei Geräte oder Leitungen ihre Listen
 * zusammen, darf dabei kein Ausweis wegfallen – jeder trägt die einzige Kopie von Rettungscode und Passschlüssel eines Kindes.
 */
const CHILD_PASSES_READ_MAX = 1000;

/**
 * Prüft vor dem Anlegen, ob `wanted` weitere Ausweise Platz haben. Null: ja. Sonst die Meldung für die Leitung –
 * dann wird kein Kind angelegt, dessen Ausweis sich hier nicht aufbewahren ließe.
 */
export function childPassRoomProblem(existing: number, wanted: number): string | null {
  if (existing + wanted <= CHILD_PASSES_MAX) return null;
  const free = Math.max(0, CHILD_PASSES_MAX - existing);
  const room = free === 0 ? 'Es ist kein Platz mehr frei.' : free === 1 ? 'Es ist noch Platz für einen weiteren.' : `Es ist noch Platz für ${free} weitere.`;
  return `Dieser Pass kann höchstens ${CHILD_PASSES_MAX} Klassenausweise aufbewahren, ${existing} sind es schon. ${room} Es wurde kein Ausweis angelegt.`;
}

/** Sechs Ziffern, gleichmäßig verteilt. */
export function randomPin(randomInt: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n): string {
  return Array.from({ length: 6 }, () => String(randomInt(10))).join('');
}

const text = (value: unknown, max: number): string | null => (typeof value === 'string' && value.length > 0 && value.length <= max ? value : null);

export function sanitizeChildPasses(value: unknown): ChildPasses {
  if (!Array.isArray(value)) return [];
  return value.slice(0, CHILD_PASSES_READ_MAX).flatMap((item) => {
    const v = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const classCode = text(v.classCode, 40);
    const name = text(v.name, 30);
    const avatar = text(v.avatar, 16);
    const playerCode = text(v.playerCode, 40);
    const syncCode = text(v.syncCode, 40);
    const passKey = text(v.passKey, 64);
    const token = text(v.token, 128);
    const pin = typeof v.pin === 'string' && /^\d{6}$/.test(v.pin) ? v.pin : null;
    const at = typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : 0;
    const login = typeof v.login === 'string' && /^[0-9a-f]{16}$/.test(v.login) ? v.login : null;
    const emoji = typeof v.emoji === 'string' && v.emoji.length <= 40 ? v.emoji : null;
    const alias = typeof v.alias === 'string' && ALIAS_PATTERN.test(v.alias) ? v.alias : null;
    if (v.gone === true) return classCode && playerCode ? [childPassTombstone({ classCode, playerCode, at: 0 }, at)] : [];
    return classCode && name && avatar && playerCode && syncCode && passKey && token && pin ? [{ classCode, name, avatar, playerCode, syncCode, passKey, token, pin, ...(login && emoji ? { login, emoji } : {}), ...(alias ? { alias } : {}), at }] : [];
  });
}

/** Je Spielercode gilt der jüngere Eintrag; nichts geht verloren, was nur eine Seite kennt – die Liste wird hier nie gekürzt. */
export function mergeChildPasses(remote: ChildPasses, local: ChildPasses): ChildPasses {
  const byCode = new Map<string, ChildPass>();
  for (const item of [...remote, ...local]) {
    const known = byCode.get(item.playerCode);
    const newer = !known || item.at > known.at ? item : known;
    // Das Pseudonym (#747) bleibt, auch wenn die jüngere Seite es (noch) nicht kennt; zwei verschiedene: das kleinere, überall gleich.
    const aliases = [known?.alias, item.alias].filter((a): a is string => Boolean(a)).sort();
    byCode.set(item.playerCode, aliases[0] && !newer.gone ? { ...newer, alias: aliases[0] } : newer);
  }
  return [...byCode.values()];
}

export const sameChildPasses = (a: ChildPasses, b: ChildPasses): boolean => {
  const key = (list: ChildPasses) => JSON.stringify([...list].sort((x, y) => x.playerCode.localeCompare(y.playerCode)));
  return key(a) === key(b);
};

import { AVATARS } from '@brett-und-blatt/online';

const AVATAR_SET = new Set<string>(AVATARS);

export interface ParsedChildName {
  name: string;
  avatar?: string;
}

/** Liest eine Zeile der Namensliste: erkennt Namen und optionales Tierbild (z. B. "Mia 🦊" oder "Mia;🦊"). Unbekannte Bilder werden verworfen. */
export function parseNameLine(rawLine: string): ParsedChildName | null {
  const line = rawLine.trim();
  if (!line) return null;

  let namePart = line;
  let avatarCandidate: string | null = null;

  const delimiterMatch = /^(.*?)[;\t,]\s*(.*)$/.exec(line);
  if (delimiterMatch) {
    const left = delimiterMatch[1]!.trim();
    const right = delimiterMatch[2]!.trim();
    if (AVATAR_SET.has(right)) {
      namePart = left;
      avatarCandidate = right;
    } else if (AVATAR_SET.has(left)) {
      namePart = right;
      avatarCandidate = left;
    } else {
      if (/^\p{Extended_Pictographic}+$/u.test(right)) {
        namePart = left;
      } else if (/^\p{Extended_Pictographic}+$/u.test(left)) {
        namePart = right;
      } else {
        namePart = left;
      }
    }
  } else {
    const tokens = line.split(/\s+/);
    if (tokens.length >= 2) {
      const first = tokens[0]!;
      const last = tokens[tokens.length - 1]!;
      if (AVATAR_SET.has(last)) {
        avatarCandidate = last;
        namePart = tokens.slice(0, -1).join(' ');
      } else if (AVATAR_SET.has(first)) {
        avatarCandidate = first;
        namePart = tokens.slice(1).join(' ');
      } else if (/^\p{Extended_Pictographic}+$/u.test(last)) {
        namePart = tokens.slice(0, -1).join(' ');
      } else if (/^\p{Extended_Pictographic}+$/u.test(first)) {
        namePart = tokens.slice(1).join(' ');
      }
    }
  }

  const name = namePart.replace(/\s+/g, ' ').slice(0, 16).trim();
  if (!name) return null;

  return avatarCandidate && AVATAR_SET.has(avatarCandidate) ? { name, avatar: avatarCandidate } : { name };
}

/** Namen aus einem Textfeld: eine Zeile je Kind, leere und doppelte Zeilen fallen weg. */
export function parseNames(input: string, max = 60): ParsedChildName[] {
  const seen = new Set<string>();
  const out: ParsedChildName[] = [];
  for (const line of input.split(/\r?\n/)) {
    const parsed = parseNameLine(line);
    if (parsed && !seen.has(parsed.name.toLowerCase())) {
      seen.add(parsed.name.toLowerCase());
      out.push(parsed);
    }
  }
  return out.slice(0, max);
}

/**
 * Dubletten-Prüfung (#152): Zieht einen Spielercode und prüft, ob bereits ein Schloss mit PIN/Passwort existiert.
 * Kollidiert der Code, wird er verworfen und ein neuer Versuch unternommen.
 */
export async function pickFreePlayerCode(
  createCandidate: () => Promise<string>,
  checkHasLock: (code: string) => Promise<boolean>,
  revokeCandidate: (code: string) => Promise<void>,
  maxAttempts = 5,
): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = await createCandidate();
    if (await checkHasLock(candidate)) {
      await revokeCandidate(candidate).catch(() => undefined);
      continue;
    }
    return candidate;
  }
  throw new Error('Kein freier Spielercode gefunden. Noch einmal versuchen.');
}

