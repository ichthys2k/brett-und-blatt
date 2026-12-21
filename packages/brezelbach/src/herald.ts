import type { GuildId } from './buildings';
import { DAILY_CAP_SECONDS, MIN_PRETZELS_PER_MINUTE } from './reward';
import { bookHerald, gamesOfDay, heraldDone, production, secondsOn, type BrezelbachState } from './state';

/*
 * Der Ausrufer (#844, Plan Abschnitt 4): Jeden Tag verkündet er eine Hofnachricht als Tagesauftrag, der Vielfalt
 * belohnt. Der Auftrag folgt allein aus dem Datum – auf jedem Gerät derselbe, ohne Server. Ob er erfüllt ist, ergibt
 * sich aus dem Tagesbuch (gespielte Partien je Spiel). Wer nicht kommt, verpasst nichts Bleibendes: keine Serie, keine
 * Strafe, der Auftrag von gestern ist einfach weg.
 */

export type OrderRule =
  /** So viele Partien am Tag. */
  | { kind: 'plays'; n: number }
  /** So viele verschiedene Spiele am Tag. */
  | { kind: 'distinct'; n: number }
  /** Partien aus der Rubrik einer Zunft. */
  | { kind: 'guild'; guild: GuildId; n: number }
  /** Partien aus so vielen verschiedenen Zunft-Rubriken. */
  | { kind: 'guilds'; n: number };

export interface HeraldOrder {
  id: string;
  /** Ausruf des Ausrufers. */
  text: string;
  /** Kurz, was zu tun ist. */
  task: string;
  rule: OrderRule;
}

/** Festbrezeln: so viele Minuten der eigenen Produktion (mindestens `MIN_PRETZELS_PER_MINUTE` je Minute). */
export const HERALD_REWARD_SECONDS = 10 * 60;

export const HERALD_ORDERS: readonly HeraldOrder[] = [
  { id: 'gaense', text: 'Hört, hört! Die Gänse feiern Hochzeit – wer heute drei verschiedene Spiele spielt, bekommt eine Festmutschel.', task: 'Spiele drei verschiedene Spiele.', rule: { kind: 'distinct', n: 3 } },
  { id: 'uracher', text: 'Die Uracher Sage erzählt: Ein Bäcker sollte ein Gebäck erfinden, durch das die Sonne dreimal scheint. Versuch es mit drei verschiedenen Spielen!', task: 'Spiele drei verschiedene Spiele (nach der Uracher Mutschelsage).', rule: { kind: 'distinct', n: 3 } },
  { id: 'marktschrei', text: 'Hört, hört! Heute ist Markttag – spielt zwei verschiedene Spiele, dann gibt es eine Festmutschel!', task: 'Spiele zwei verschiedene Spiele.', rule: { kind: 'distinct', n: 2 } },
  { id: 'fuenf', text: 'Der Wirt lädt zum Spielabend: Fünf Partien heute, und die Festmutschel gehört dir!', task: 'Spiele fünf Partien.', rule: { kind: 'plays', n: 5 } },
  { id: 'drei', text: 'Kleiner Zeitvertreib gefällig? Drei Partien heute bringen eine Festmutschel.', task: 'Spiele drei Partien.', rule: { kind: 'plays', n: 3 } },
  { id: 'zwei', text: 'Eine Partie in Ehren … und noch eine! Zwei Partien heute, dann backt der Ofen eine Festmutschel extra.', task: 'Spiele zwei Partien.', rule: { kind: 'plays', n: 2 } },
  { id: 'mueller', text: 'Die Müller und Salzsieder rufen zum Denksport: Eine Partie Strategie & Brett bringt heute die Festmutschel.', task: 'Spiele ein Spiel aus Strategie & Brett.', rule: { kind: 'guild', guild: 'miller', n: 1 } },
  { id: 'kraemer', text: 'Die Krämerin Fuchs wiegt und rechnet: Eine Partie Mathe, und die Festmutschel ist verdient!', task: 'Spiele ein Mathe-Spiel.', rule: { kind: 'guild', guild: 'merchant', n: 1 } },
  { id: 'wirtsleute', text: 'In der Taverne wird gemischt und gegeben! Eine Partie Karten oder Familienspiel, dann gibt es die Festmutschel.', task: 'Spiele ein Karten- oder Familienspiel.', rule: { kind: 'guild', guild: 'innkeeper', n: 1 } },
  { id: 'kloster', text: 'Der Abt läutet die Glocke: Eine Runde Bibel-Quiz bringt heute eine Festmutschel.', task: 'Spiele das Bibel-Quiz.', rule: { kind: 'guild', guild: 'monastery', n: 1 } },
  { id: 'hof', text: 'König Nobel will unterhalten werden! Eine Partie Narrenhof oder Drachenspiel, und die Hofmutschel ist dein.', task: 'Spiele Narrenhof oder Drachenspiel.', rule: { kind: 'guild', guild: 'court', n: 1 } },
  { id: 'zwei-rubriken', text: 'Heute ist Rubriken-Tag! Spiele aus zwei verschiedenen Rubriken, und der Ausrufer spendiert eine Festmutschel.', task: 'Spiele Spiele aus zwei verschiedenen Rubriken.', rule: { kind: 'guilds', n: 2 } },
  { id: 'drei-rubriken', text: 'Hört, hört! Wer heute in drei Rubriken spielt, ist der Held des Marktplatzes – mit Festmutschel.', task: 'Spiele Spiele aus drei verschiedenen Rubriken.', rule: { kind: 'guilds', n: 3 } },
  { id: 'vier', text: 'Der Wind trägt den Duft von frischem Teig: Vier Partien heute lohnen sich mit einer Festmutschel.', task: 'Spiele vier Partien.', rule: { kind: 'plays', n: 4 } },
  { id: 'vier-spiele', text: 'Vier Spiele, vier Winde! Wer heute vier verschiedene Spiele spielt, bekommt eine Festmutschel vom Ausrufer.', task: 'Spiele vier verschiedene Spiele.', rule: { kind: 'distinct', n: 4 } },
  { id: 'brett-und-blatt', text: 'Brett und Blatt gehören zusammen! Spiele heute ein Brettspiel und ein Kartenspiel – die Festmutschel wartet.', task: 'Spiele ein Spiel aus Strategie & Brett und eines aus Karten & Stich oder Familie.', rule: { kind: 'guilds', n: 2 } },
  { id: 'rechnen-und-denken', text: 'Kopf an, Teig fertig! Eine Mathe-Partie bringt heute eine Festmutschel.', task: 'Spiele ein Mathe-Spiel.', rule: { kind: 'guild', guild: 'merchant', n: 1 } },
  { id: 'kartentisch', text: 'Der Kartentisch ist gedeckt: Eine Partie Karten oder Familienspiel – und eine Festmutschel dazu!', task: 'Spiele ein Karten- oder Familienspiel.', rule: { kind: 'guild', guild: 'innkeeper', n: 1 } },
  { id: 'denkrunde', text: 'Zeit für eine Denkrunde! Eine Partie Strategie & Brett belohnt der Ausrufer mit einer Festmutschel.', task: 'Spiele ein Spiel aus Strategie & Brett.', rule: { kind: 'guild', guild: 'miller', n: 1 } },
  { id: 'sechs', text: 'Heute ist Festtag in Mutschelland! Sechs Partien, und der Ausrufer verteilt Festmutscheln.', task: 'Spiele sechs Partien.', rule: { kind: 'plays', n: 6 } },
];

/**
 * Weihnachtsaufträge (W7, #892): In der Weihnachtsbäckerei verkündet der Ausrufer eigene Aufträge. Die Texte sind
 * kulturell gehalten (Winter, Backen, Markt), ohne religiöse Aussagen; die Regeln sind dieselben wie sonst.
 */
export const WINTER_ORDERS: readonly HeraldOrder[] = [
  { id: 'winter-plaetzchen', text: 'Der Duft von Zimt zieht durchs Dorf! Zwei Partien heute, dann schickt die Bäckerin eine Festmutschel.', task: 'Spiele zwei Partien.', rule: { kind: 'plays', n: 2 } },
  { id: 'winter-schnee', text: 'Der Schnee liegt kniehoch! Wer heute drei verschiedene Spiele spielt, bekommt eine Festmutschel zum Aufwärmen.', task: 'Spiele drei verschiedene Spiele.', rule: { kind: 'distinct', n: 3 } },
  { id: 'winter-kamin', text: 'Am Kamin ist noch ein Platz frei: Eine Partie Strategie & Brett, dann wärmt dich die Festmutschel.', task: 'Spiele ein Spiel aus Strategie & Brett.', rule: { kind: 'guild', guild: 'miller', n: 1 } },
  { id: 'winter-gewuerze', text: 'Die Krämerin wiegt Zimt und Nelken ab und braucht jemanden zum Rechnen: Eine Mathe-Partie bringt heute die Festmutschel.', task: 'Spiele ein Mathe-Spiel.', rule: { kind: 'guild', guild: 'merchant', n: 1 } },
  { id: 'winter-taverne', text: 'In der Taverne glüht der Ofen und die Karten liegen bereit! Eine Partie Karten oder Familienspiel, und die Festmutschel gehört dir.', task: 'Spiele ein Karten- oder Familienspiel.', rule: { kind: 'guild', guild: 'innkeeper', n: 1 } },
  { id: 'winter-kloster', text: 'Im Kloster brennt das Licht bis spät in die Nacht: Eine Lernrunde oder ein Quiz bringt heute eine Festmutschel.', task: 'Spiele eine Lernrunde oder das Bibel-Quiz.', rule: { kind: 'guild', guild: 'monastery', n: 1 } },
  { id: 'winter-hof', text: 'König Nobel gibt einen Winterball und sucht Unterhaltung! Eine Partie Narrenhof oder Drachenspiel, und der Hof schickt eine Festmutschel.', task: 'Spiele Narrenhof oder Drachenspiel.', rule: { kind: 'guild', guild: 'court', n: 1 } },
  { id: 'winter-schlitten', text: 'Auf dem Schlitten geht es den Berg hinunter, und danach vier Partien am warmen Ofen – dafür gibt es eine Festmutschel.', task: 'Spiele vier Partien.', rule: { kind: 'plays', n: 4 } },
  { id: 'winter-sterne', text: 'Der Himmel ist klar und die Rubriken sind es auch: Spiele aus zwei verschiedenen Rubriken, und der Ausrufer spendiert eine Festmutschel.', task: 'Spiele Spiele aus zwei verschiedenen Rubriken.', rule: { kind: 'guilds', n: 2 } },
  { id: 'winter-markt', text: 'Der Wintermarkt hat geöffnet! Drei Partien heute, dann gibt es Festmutscheln für alle, die dabei waren.', task: 'Spiele drei Partien.', rule: { kind: 'plays', n: 3 } },
];

/**
 * Der Mutscheltag (#2081): In Reutlingen würfelt man am ersten Donnerstag nach Dreikönig (7. bis 13. Januar) in Gaststätten
 * und Wohnungen um Mutscheln. Am Mutscheltag hat der Ausrufer deshalb immer denselben Auftrag.
 */
export const MUTSCHELTAG_ORDER: HeraldOrder = {
  id: 'mutscheltag',
  text: 'Heute ist Mutscheltag! In Mutschelland wird um Mutscheln gewürfelt. Zwei Partien Karten oder Familienspiel, und die Festmutschel gehört dir!',
  task: 'Spiele zwei Karten- oder Familienspiele.',
  rule: { kind: 'guild', guild: 'innkeeper', n: 2 },
};

/** Ist `day` (`JJJJ-MM-TT`) ein Mutscheltag, also ein Donnerstag zwischen dem 7. und 13. Januar? */
export function isMutscheltag(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month !== 1 || date < 7 || date > 13) return false;
  return new Date(year, 0, date).getDay() === 4;
}

/**
 * Der Auftrag eines Tages (`JJJJ-MM-TT`): allein aus dem Datum, sonst nichts. In der Weihnachtsbäckerei (`event`)
 * aus den Weihnachtsaufträgen, sonst aus den gewöhnlichen.
 */
export function orderOfDay(day: string, event?: 'weihnacht' | null): HeraldOrder {
  if (isMutscheltag(day)) return MUTSCHELTAG_ORDER;
  let hash = 2166136261;
  for (let i = 0; i < day.length; i += 1) hash = Math.imul(hash ^ day.charCodeAt(i), 16777619) >>> 0;
  const pool = event === 'weihnacht' ? WINTER_ORDERS : HERALD_ORDERS;
  return pool[hash % pool.length]!;
}

export interface OrderProgress {
  done: number;
  need: number;
  complete: boolean;
}

/** Wie weit ist der Auftrag am Tag? `guildOf` ordnet ein Spiel seiner Zunft zu (Rubrik). */
export function orderProgress(state: BrezelbachState, order: HeraldOrder, day: string, guildOf: (gameId: string) => GuildId): OrderProgress {
  const games = gamesOfDay(state, day);
  const ids = Object.keys(games);
  const rule = order.rule;
  let done = 0;
  switch (rule.kind) {
    case 'plays':
      done = ids.reduce((sum, id) => sum + games[id]!, 0);
      break;
    case 'distinct':
      done = ids.length;
      break;
    case 'guild':
      done = ids.filter((id) => guildOf(id) === rule.guild).reduce((sum, id) => sum + games[id]!, 0);
      break;
    case 'guilds':
      done = new Set(ids.map(guildOf)).size;
      break;
  }
  return { done: Math.min(done, rule.n), need: rule.n, complete: done >= rule.n };
}

export interface HeraldReward {
  /** Gutgeschriebene Backzeit (Sekunden), nach der Tagesration. */
  seconds: number;
  pretzels: number;
  order: HeraldOrder;
}

/**
 * Hat der Tagesauftrag gerade seine Festbrezel verdient? Ist er erfüllt und noch nicht abgeholt, bucht die Funktion sie
 * einmal; sonst bleibt der Stand unverändert. Die Festbrezeln zählen zur Tagesration (nie darüber hinaus).
 */
export function claimHerald(
  state: BrezelbachState,
  deviceId: string,
  now: number,
  day: string,
  guildOf: (gameId: string) => GuildId,
  event?: 'weihnacht' | null,
): { state: BrezelbachState; reward: HeraldReward | null } {
  if (heraldDone(state, day)) return { state, reward: null };
  const order = orderOfDay(day, event);
  if (!orderProgress(state, order, day, guildOf).complete) return { state, reward: null };
  const seconds = Math.max(0, Math.min(HERALD_REWARD_SECONDS, DAILY_CAP_SECONDS - secondsOn(state, day)));
  const pretzels = seconds > 0 ? Math.max(production(state, now) * seconds, (MIN_PRETZELS_PER_MINUTE * seconds) / 60) : 0;
  return { state: bookHerald(state, deviceId, day, seconds, pretzels), reward: { seconds, pretzels, order } };
}
