import { GAME_SERVER, TooManyAttemptsError } from './online';
import { loadClasses, type KnownClass } from './classes';
import { storage } from './storage';

/*
 * Klassenstadt: jede Klasse hat eine feste, geschlossene Stadt in Mutschelbach. Der Server vergibt den Raumcode beim ersten
 * Betreten und merkt ihn in der Klasse (`POST /klassenstadt`); er prüft die Mitgliedschaft über die Gerätekennung, auch bei
 * jedem Verbindungsaufbau im Raum. Hier liegt nur die Anfrage; nichts davon wird im Gerät gespeichert.
 * Die Stadt zeigt auch die Tische, die auf der Klassenseite geöffnet wurden (und umgekehrt, `lib/useKlassenTische.ts`).
 */

/** Fehler „du gehörst nicht (mehr) zu dieser Klasse“. */
export class KlassenstadtDeniedError extends Error {
  constructor() {
    super('Du gehörst nicht zu dieser Klasse.');
  }
}

/** Raumcode der Klassenstadt von `classCode`; legt den Raum bei Bedarf an. */
export async function enterKlassenstadt(classCode: string): Promise<string> {
  if (!GAME_SERVER) throw new Error('Kein Spieleserver');
  const response = await fetch(`${GAME_SERVER}/klassenstadt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classCode, token: storage.deviceToken() }),
  });
  if (response.status === 429) throw new TooManyAttemptsError();
  if (response.status === 403) throw new KlassenstadtDeniedError();
  if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`);
  const { code } = (await response.json()) as { code: string };
  stadtDerKlasse.set(code, classCode);
  return code;
}

/** Zu welcher Klasse eine Stadt gehört, nur im Arbeitsspeicher dieser Sitzung. */
const stadtDerKlasse = new Map<string, string>();

/** Klasse der Klassenstadt `room`; nach einem Neuladen fragt das Gerät bei seinen Klassen nach. `null`: keine davon. */
export async function klasseDerStadt(room: string): Promise<string | null> {
  for (const klasse of klassenFuerStadt()) {
    if (stadtDerKlasse.has(room)) break;
    await enterKlassenstadt(klasse.code).catch(() => null);
  }
  return stadtDerKlasse.get(room) ?? null;
}

/** Die Klassen dieses Geräts, jüngste zuerst (für den Knopf „Zu deiner Klassenstadt“). */
/** Text in der Klassenstadt für „Ruhe bitte“ (für alle, solange sie an ist). */
export const QUIET_TEXT = 'Ruhe bitte: Die Leitung hat Schnellsätze, Emotes und Gesten für alle ausgeschaltet.';

export function klassenFuerStadt(): KnownClass[] {
  return loadClasses().sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}
