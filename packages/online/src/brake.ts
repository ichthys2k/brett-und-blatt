/**
 * Gemeinsame Bremse des Spieleservers (#321): Fehlversuche bei kurzen Codes und das Anlegen von Räumen,
 * Turnieren, Klassen und Serien werden je Absender gezählt – in zwei festen Zeitfenstern, einer Minute und
 * einer Stunde. Wer eine Grenze erreicht, bekommt bis zum Ende des Fensters `429` mit `Retry-After`.
 *
 * Schulklassen sitzen oft zu dreißig hinter einer Adresse. Deshalb zählt bei Codes nur, was ins Leere geht
 * (ein vertippter Code), nicht jeder Beitritt; die Grenzen sind so gewählt, dass eine Klasse beim normalen
 * Spielen nicht anstößt, ein Skript aber nur langsam vorankommt.
 *
 * Reine Logik ohne Anbieterbindung; das Durable Object `AttemptLimiter` im Server hält nur den Zustand.
 */

/** Was gezählt wird. */
export type BrakeKind =
  /** Fehlversuche bei Spielercodes, Schlössern, Klassen- und Gruppencodes (früher allein `AttemptLimiter`). */
  | 'code'
  /** Raumcodes, die es nicht gibt (Abfrage und Beitritt). */
  | 'room'
  /** Neue Räume (`POST /rooms`). */
  | 'createRoom'
  /** Neue Turniere, Klassen und Serien. */
  | 'create'
  /** TURN-Zugangsdaten (`GET /rtc/ice`, Audit SRV-B-09): jeder Abruf kostet einen Aufruf bei Cloudflare. */
  | 'ice'
  /**
   * Anonym angelegter Speicher (Audit SRV-A-5): neue Sicherungen, geteilte Pässe, Freundes-Fächer, Kopplungen und
   * Briefkästen. Gezählt wird nur das Neuanlegen, nicht das Schreiben auf eine bestehende Kennung.
   */
  | 'upload'
  /** Neue geteilte Pakete (`/pakete/…`, bis 52 MB in R2) – deutlich knapper als `upload`. */
  | 'uploadPackage'
  /** Neue Welt-Kisten (`/welten/…`, bis 3 MB je Kennung): groß und lange haltbar, deshalb knapper als `upload`. */
  | 'worldBox'
  /** Neue PIN-Schlösser (`/schloss/…/anlegen`). */
  | 'lock'
  /** Technische Fehlermeldungen der App (`POST /fehler`); jedes Gerät schickt von sich aus höchstens fünf je Stunde. */
  | 'error';

export interface BrakeRule {
  /** Höchstens so viele je Minute. */
  perMinute: number;
  /** Höchstens so viele je Stunde. */
  perHour: number;
  /** Höchstens so viele je Tag (optional, SRV-B-08). */
  perDay?: number;
}

export const BRAKE_MINUTE_MS = 60 * 1000;
export const BRAKE_HOUR_MS = 60 * 60 * 1000;
export const BRAKE_DAY_MS = 24 * BRAKE_HOUR_MS;

/**
 * Grenzen je Absender. Rechnung für die Raumcodes (16⁴ = 65 536): Mit 120 Fehlversuchen je Stunde braucht ein
 * Absender für einen von fünf gleichzeitig offenen privaten Räumen im Mittel über 100 Stunden – länger, als
 * ein Raum lebt. Wer *irgendeinen* Raum sucht, trifft bei N offenen Räumen etwa jeden 65 536/N-ten Versuch
 * (SRV-B-08); deshalb zusätzlich höchstens 300 Fehlversuche je Tag: bei 500 offenen Räumen rund zwei Treffer
 * am Tag statt zwanzig. Die Spielercodes behalten ihre 60 je Stunde (#112).
 */
export const BRAKE_RULES: Readonly<Record<BrakeKind, BrakeRule>> = {
  code: { perMinute: 15, perHour: 60 },
  room: { perMinute: 60, perHour: 120, perDay: 300 },
  createRoom: { perMinute: 120, perHour: 600 },
  create: { perMinute: 10, perHour: 30 },
  // Eine Klasse holt beim Betreten einer 3D-Welt oder des Sprachchats gleichzeitig je Kind einmal Zugangsdaten (6c, 22.12.2026).
  ice: { perMinute: 120, perHour: 400 },
  // Eine Schulklasse legt beim ersten Abgleich je Kind mehrere Sicherungen und Freundes-Fächer an; das muss hindurchpassen,
  // und zwar auch, wenn alle 30 bis 40 Kinder hinter derselben Schuladresse im selben Moment beitreten (6c-Test 21.12.2026:
  // bei 60 je Minute bekamen die letzten Kinder `429`).
  upload: { perMinute: 300, perHour: 2000 },
  uploadPackage: { perMinute: 5, perHour: 30 },
  // Eine Klasse speichert ihre erste Welt oft in derselben Stunde hinter einer Adresse; mehr als eine Kiste je Kind braucht sie nicht.
  worldBox: { perMinute: 60, perHour: 150 },
  // Klassenausweise legen bis zu 40 Schlösser auf einmal an, eine Klasse mit eigenen Pässen eines je Kind.
  lock: { perMinute: 120, perHour: 400 },
  // Stürzt die App in einer ganzen Klasse zugleich ab, reichen die ersten Meldungen, um den Fehler zu finden.
  error: { perMinute: 30, perHour: 150 },
};

/**
 * Obergrenzen für alle Absender zusammen (beim Anlegen und bei TURN-Zugangsdaten): Sie schützen das Tageskontingent der Durable
 * Objects, wenn jemand über viele Adressen anlegt. Ist eine erreicht, bleibt der Online-Bereich für laufende
 * Partien heil; nur Neues muss bis zur nächsten Stunde warten.
 */
export const BRAKE_GLOBAL_RULES: Readonly<Partial<Record<BrakeKind, BrakeRule>>> = {
  createRoom: { perMinute: 200, perHour: 1500 },
  create: { perMinute: 50, perHour: 300 },
  upload: { perMinute: 1200, perHour: 12000 },
  uploadPackage: { perMinute: 30, perHour: 300 },
  ice: { perMinute: 600, perHour: 4000 },
  worldBox: { perMinute: 300, perHour: 1500 },
  lock: { perMinute: 600, perHour: 4000 },
  error: { perMinute: 120, perHour: 2000 },
};

/**
 * Sockel je Absender: So viele in der laufenden Stunde gehen auch dann noch durch, wenn die Grenze für alle zusammen
 * erreicht ist. Wer nur gelegentlich etwas anlegt, bleibt so arbeitsfähig, während die Gesamtgrenze die Vielnutzer bremst.
 */
export const BRAKE_GLOBAL_FLOOR = 5;

/** Wie viel dieser Absender in der laufenden Stunde schon gezählt hat. */
export function brakeHourCount(state: BrakeState | null, now: number): number {
  return state && now < state.hourSince + BRAKE_HOUR_MS ? state.hourCount : 0;
}

/** Gilt die erreichte Gesamtgrenze für einen Absender mit diesem Stundenstand (nach dem Zählen des laufenden Ereignisses)? */
export function brakeGlobalApplies(ownHourCount: number): boolean {
  return ownHourCount > BRAKE_GLOBAL_FLOOR;
}

/** Schlüssel für die gemeinsame Zählung aller Absender. */
export const BRAKE_GLOBAL_SENDER = '*';

export interface BrakeState {
  minuteSince: number;
  minuteCount: number;
  hourSince: number;
  hourCount: number;
  /** Tagesfenster (SRV-B-08); fehlt in älteren Zuständen. */
  daySince?: number;
  dayCount?: number;
}

/** Sekunden, bis wieder etwas geht; 0 heißt frei. */
export function brakeWait(state: BrakeState | null, rule: BrakeRule, now: number): number {
  if (!state) return 0;
  let until = 0;
  if (rule.perDay !== undefined && state.daySince !== undefined && now < state.daySince + BRAKE_DAY_MS && (state.dayCount ?? 0) >= rule.perDay) until = state.daySince + BRAKE_DAY_MS;
  else if (now < state.hourSince + BRAKE_HOUR_MS && state.hourCount >= rule.perHour) until = state.hourSince + BRAKE_HOUR_MS;
  else if (now < state.minuteSince + BRAKE_MINUTE_MS && state.minuteCount >= rule.perMinute) until = state.minuteSince + BRAKE_MINUTE_MS;
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

/** Zustand nach einem weiteren gezählten Ereignis; abgelaufene Fenster beginnen neu. */
export function brakeCount(state: BrakeState | null, now: number): BrakeState {
  const minuteFresh = !state || now >= state.minuteSince + BRAKE_MINUTE_MS;
  const hourFresh = !state || now >= state.hourSince + BRAKE_HOUR_MS;
  const dayFresh = !state || state.daySince === undefined || now >= state.daySince + BRAKE_DAY_MS;
  return {
    minuteSince: minuteFresh ? now : state.minuteSince,
    minuteCount: minuteFresh ? 1 : state.minuteCount + 1,
    hourSince: hourFresh ? now : state.hourSince,
    hourCount: hourFresh ? 1 : state.hourCount + 1,
    daySince: dayFresh ? now : state.daySince!,
    dayCount: dayFresh ? 1 : (state.dayCount ?? 0) + 1,
  };
}

/**
 * Absender für die Zählung: IPv4-Adressen einzeln, IPv6-Adressen zusammengefasst auf ihr /56-Netz – ein
 * Anschluss verfügt dort über Trillionen Adressen. Viele Anbieter geben einem Anschluss ein /56 (256 /64-Netze);
 * früher zählte je /64, dann kam ein Skript mit einem /56 256-mal so schnell voran (Audit SRV-A-4).
 */
export function senderKey(ip: string | null | undefined): string {
  const raw = (ip ?? '').trim();
  if (!raw) return 'unbekannt';
  if (!raw.includes(':')) return raw;
  const prefix = ipv6Prefix56(raw);
  return prefix ? `${prefix}::/56` : raw.toLowerCase();
}

/** Die ersten 56 Bit einer IPv6-Adresse (vier Gruppen, die vierte ohne ihr letztes Byte) ohne führende Nullen, oder null. */
function ipv6Prefix56(address: string): string | null {
  const plain = address.replace(/%.*$/, '').toLowerCase();
  const halves = plain.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  // Eine eingebettete IPv4-Adresse am Ende zählt als zwei Gruppen; für das /56-Netz ist sie ohne Belang.
  const width = (parts: string[]) => parts.reduce((n, p) => n + (p.includes('.') ? 2 : 1), 0);
  const missing = 8 - width(head) - width(tail);
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  const first = groups.slice(0, 4);
  if (first.length < 4 || !first.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  first[3] = (parseInt(first[3]!, 16) & 0xff00).toString(16);
  return first.map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
