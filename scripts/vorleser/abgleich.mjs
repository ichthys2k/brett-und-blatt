/**
 * Abgleich des Vorleser-Bestands (#1506): erwartete Sprechtext-Hashes gegen die vorhandenen
 * MP3-Namen (R2 oder lokaler Spiegel). Rechnet nur, ohne Netz und ohne Dateisystem – damit
 * die Prüfung selbst geprüft werden kann.
 */

/** Dateiname aus einem Objektschlüssel; nur `.mp3` zählt. */
function hashOfKey(key) {
  const name = key.split('/').pop() ?? key;
  // `<hash>-2.mp3` ist eine Neuaufnahme desselben Textes (`ersatz.json`) und zählt für den Hash mit.
  return name.endsWith('.mp3') ? name.slice(0, -4).replace(/-\d{1,3}$/, '') : null;
}

function stufenOf(entry) {
  if (!entry) return [];
  if (Array.isArray(entry)) return entry;
  return entry.stufen ?? [];
}

/**
 * @param {{ expected: Map<string, {stufen?: readonly string[]} | readonly string[]> | readonly ({hash: string, stufen?: readonly string[]})[], keys: Iterable<string> }} options
 */
export function compareInventory({ expected, keys }) {
  const wanted = new Map();
  if (expected instanceof Map) {
    for (const [hash, entry] of expected) wanted.set(hash, stufenOf(entry));
  } else {
    for (const entry of expected) wanted.set(entry.hash, stufenOf(entry));
  }

  const have = new Set();
  for (const key of keys) {
    const hash = hashOfKey(key);
    if (hash) have.add(hash);
  }

  const missing = [...wanted.keys()].filter((hash) => !have.has(hash)).sort();
  const orphans = [...have].filter((hash) => !wanted.has(hash)).sort();

  const rows = new Map();
  for (const [hash, stufen] of wanted) {
    for (const stufe of stufen.length ? stufen : ['<ohne Stufe>']) {
      const row = rows.get(stufe) ?? { stufe, total: 0, missing: 0 };
      row.total++;
      if (!have.has(hash)) row.missing++;
      rows.set(stufe, row);
    }
  }

  return {
    total: wanted.size,
    present: wanted.size - missing.length,
    missing,
    orphans,
    perLevel: [...rows.values()].sort((a, b) => a.stufe.localeCompare(b.stufe, 'de')),
  };
}

/** Was im Manifest fehlt oder dort veraltet steht (Inhalt wurde geändert, Manifest nicht neu erzeugt). */
export function manifestDrift({ contentHashes, manifestHashes }) {
  const content = new Set(contentHashes);
  const manifest = new Set(manifestHashes);
  return {
    missingInManifest: [...content].filter((hash) => !manifest.has(hash)).sort(),
    staleInManifest: [...manifest].filter((hash) => !content.has(hash)).sort(),
  };
}

/** Lesbarer Bericht für die Konsole; lange Listen werden gekürzt. */
export function formatReport(result, { limit = 10, drift } = {}) {
  const n = (value) => value.toLocaleString('de-DE');
  const lines = [
    `Vorleser-Bestand: ${n(result.total)} Sprechtexte, ${n(result.present)} vorhanden, ${n(result.missing.length)} fehlend`,
  ];
  for (const row of result.perLevel) {
    lines.push(`  ${row.stufe.padEnd(11)} ${n(row.total).padStart(7)} Texte  ${n(row.missing).padStart(6)} fehlend`);
  }
  if (result.missing.length) {
    lines.push(`Fehlend (${n(result.missing.length)}): ${result.missing.slice(0, limit).join(', ')}${result.missing.length > limit ? ' …' : ''}`);
  }
  lines.push(`Waisen im Bucket (nicht im Inhalt): ${n(result.orphans.length)}`);
  if (result.orphans.length) {
    lines.push(`  ${result.orphans.slice(0, limit).join(', ')}${result.orphans.length > limit ? ' …' : ''}`);
  }
  if (drift) {
    lines.push(`Manifest: ${n(drift.missingInManifest.length)} Texte fehlen, ${n(drift.staleInManifest.length)} veraltet`);
    if (drift.missingInManifest.length) {
      lines.push(`  fehlt z. B. ${drift.missingInManifest.slice(0, limit).join(', ')}${drift.missingInManifest.length > limit ? ' …' : ''}`);
    }
    if (drift.staleInManifest.length) {
      lines.push(`  veraltet z. B. ${drift.staleInManifest.slice(0, limit).join(', ')}${drift.staleInManifest.length > limit ? ' …' : ''}`);
    }
  }
  return lines.join('\n');
}
