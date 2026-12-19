import { customProblem, customQuestDef, type CustomQuest } from './custom';
import type { QuestDef } from './types';

/*
 * Quests von zu Hause (Q3, #1655): Eltern vergeben sie am Familienbildschirm; sie kommen unterschrieben über den Briefkasten
 * (`packages/online/src/mailboxQuest.ts`) und sind wie eigene Quests aus Vorlagen gebaut, tragen aber `source: 'family'`, die
 * Kennzeichnung „Von zu Hause“ und eine Kennung `heim:<id>`. Es gelten dieselben Grenzen wie für eigene Quests (höchstens ein
 * Stempel aus der Liste oder 5/10/15 Minuten Backzeit, nie Zufall, nie Druck).
 */

export const HOME_QUEST_PREFIX = 'heim';

/** Wie das Angebot im Briefkasten (`MailboxQuest`) aussieht, soweit die Quest-Logik es braucht. */
export interface HomeQuestOffer {
  id: string;
  tpl: string;
  n: number;
  title: string;
  text: string;
  from: string;
  /** Leer, `stempel:<Name>` oder `backzeit:<Minuten>`. */
  reward: string;
  coop: boolean;
}

/** Das Angebot als eigene Quest von zu Hause; `null`, wenn die Prüfung für eigene Quests es ablehnt. */
export function homeQuestFromOffer(offer: HomeQuestOffer): CustomQuest | null {
  let reward: CustomQuest['reward'];
  if (offer.reward.startsWith('stempel:')) reward = { kind: 'stamp', name: offer.reward.slice('stempel:'.length) };
  else if (offer.reward.startsWith('backzeit:')) reward = { kind: 'backzeit', minutes: Number(offer.reward.slice('backzeit:'.length)) };
  else if (offer.reward !== '') return null;
  const quest: CustomQuest = {
    v: 1,
    id: offer.id,
    tpl: offer.tpl,
    n: offer.n,
    title: offer.title,
    ...(offer.text ? { text: offer.text } : {}),
    by: 'family',
    ...(offer.from ? { from: offer.from } : {}),
    ...(reward ? { reward } : {}),
    ...(offer.coop ? { coop: 'family' as const } : {}),
  };
  return customProblem(quest) === null ? quest : null;
}

/** Die Quest-Definition: Kennung `heim:<id>`, Quelle `family`, verbindlich gekennzeichnet. */
export function homeQuestDef(quest: CustomQuest): QuestDef {
  return { ...customQuestDef(quest, HOME_QUEST_PREFIX), source: 'family' };
}

/** Die Kennung der eigenen Quest, aus der Kennung der Definition (`heim:abc` → `abc`); sonst `null`. */
export const homeQuestIdOf = (defId: string): string | null => (defId.startsWith(`${HOME_QUEST_PREFIX}:`) ? defId.slice(HOME_QUEST_PREFIX.length + 1) : null);
