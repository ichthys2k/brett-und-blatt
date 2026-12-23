import { questContractChecks } from '@brett-und-blatt/quests';
import { describe, expect, it } from 'vitest';
import { activeQuestDefs } from '../src/lib/questCatalog';
import { STADT_QUEST } from '../src/lib/questSources';

describe('Quest zu den Aufträgen der Stadt (#2116)', () => {
  for (const check of questContractChecks([STADT_QUEST])) it(check.name, check.run);
  it('ist angemeldet', () => {
    expect(activeQuestDefs(0).some((q) => q.id === STADT_QUEST.id)).toBe(true);
  });
});
