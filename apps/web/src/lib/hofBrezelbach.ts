import { HOF_BOOST_CAP, setHofBoost, setHofMarks, type BuildingId } from '@brett-und-blatt/brezelbach';
import { RECIPES, hofBoosts, hofMarks, spendStock, type BasePlantId } from '@brett-und-blatt/hof';
import { updateBrezelbach } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { loadHof, updateHof } from './hofStore';

/*
 * Die Verbindung vom Hof zu Brezelbach (#988, H4 ff.): Die Seiten tragen dauerhafte Prozent (aus gekochten Rezepten), Marken
 * für die Stempel und eingebrachte Erntegaben von einem Spielstand in den anderen. Beide Pakete kennen einander nicht.
 */

/** Trägt Prozent und Marken des Hofs in den Brezelbach-Stand ein (nur steigend; ohne Änderung wird nichts geschrieben). */
export function syncHofToBrezelbach(): void {
  const hof = loadHof();
  const boosts = hofBoosts(hof);
  const marks = hofMarks(hof, RECIPES.length);
  const device = deviceCounterId();
  updateBrezelbach((s) => {
    let next = Object.entries(boosts).reduce((acc, [building, percent]) => setHofBoost(acc, device, building as BuildingId, Math.min(HOF_BOOST_CAP, percent)), s);
    next = setHofMarks(next, device, marks);
    return next;
  });
}

/** Verbraucht eine Ernte im Hof für eine Erntegabe in Brezelbach; `false`, wenn der Hof nichts mehr hat. */
export function takeHofHarvest(plant: BasePlantId): boolean {
  const before = loadHof();
  const after = spendStock(before, deviceCounterId(), plant, 1);
  if (after === before) return false;
  updateHof(() => after);
  return true;
}
