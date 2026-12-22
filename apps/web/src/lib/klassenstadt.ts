import { GAME_SERVER, TooManyAttemptsError } from './online';
import { loadClasses, type KnownClass } from './classes';
import { storage } from './storage';

/*
 * Klassenstadt: jede Klasse hat eine feste, geschlossene Stadt in Mutschelbach. Der Server vergibt den Raumcode beim ersten
 * Betreten und merkt ihn in der Klasse (`POST /klassenstadt`); er prüft die Mitgliedschaft über die Gerätekennung, auch bei
 * jedem Verbindungsaufbau im Raum. Hier liegt nur die Anfrage; nichts davon wird im Gerät gespeichert.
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
  return ((await response.json()) as { code: string }).code;
}

/** Die Klassen dieses Geräts, jüngste zuerst (für den Knopf „Zu deiner Klassenstadt“). */
export function klassenFuerStadt(): KnownClass[] {
  return loadClasses().sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}
