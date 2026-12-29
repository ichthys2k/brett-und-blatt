import { geberVon } from '@brett-und-blatt/figur3d/geber';
import { JOBS } from '@brett-und-blatt/anliegen';
import { describe, expect, it } from 'vitest';
import { AUFTRAEGE, FEST_AUFTRAEGE } from '../src/auftragsDaten';

describe('Questgeber in Mutschelbach', () => {
  it('jeder Auftraggeber hat eine Figur im neuen Look', () => {
    for (const a of [...AUFTRAEGE, ...FEST_AUFTRAEGE]) expect(geberVon(a.geber.name), a.geber.name).not.toBeNull();
    for (const job of JOBS) expect(geberVon(job.giver), job.giver).not.toBeNull();
  });
});
