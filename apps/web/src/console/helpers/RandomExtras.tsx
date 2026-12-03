import { askAlert, askConfirm, askText, KnsActionRow, KnsButton, KnsChoiceRow, KnsField, KnsInfoRow, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadHelperState, parseEntryList, randomInt, saveHelperState } from '../../lib/helpers';
import {
  entryChance,
  exportTableAsAnkiText,
  importTableFromAnkiText,
  parseTable,
  rollTable,
  TABLE_PRESETS,
  wheelRotation,
  type RandomTable,
} from '../../lib/randomTables';
import { sound } from '../../lib/sound';

/*
 * Zufallstabellen und Glücksrad im Helfer „Münze & Zufall“ (#814). Logik in `lib/randomTables.ts`;
 * gespeichert unter `helfer:zufall-tabellen` und `helfer:zufall-rad`.
 */

const MAIN = { 'data-kns-autofocus': '' } as const;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- Zufallstabellen

interface StoredTables {
  tables: RandomTable[];
  current: string;
}

function loadTables(): StoredTables {
  const raw = loadHelperState<Partial<StoredTables>>('zufall-tabellen', {});
  const tables = Array.isArray(raw.tables) ? raw.tables.filter((t) => t && typeof t.text === 'string' && typeof t.id === 'string').slice(0, 40) : TABLE_PRESETS.map((t) => ({ ...t }));
  return { tables, current: typeof raw.current === 'string' && tables.some((t) => t.id === raw.current) ? raw.current : (tables[0]?.id ?? '') };
}

export function RandomTableTool() {
  const [stored, setStored] = useState<StoredTables>(loadTables);
  const [result, setResult] = useState<{ roll: number; text: string; die: number } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement | null>(null);
  useEffect(() => saveHelperState('zufall-tabellen', stored), [stored]);
  const current = stored.tables.find((t) => t.id === stored.current) ?? stored.tables[0];
  const parsed = useMemo(() => (current ? parseTable(current.text) : null), [current]);

  const roll = () => {
    if (!parsed?.ok) return;
    const { roll: n, entry } = rollTable(parsed.table);
    setResult({ roll: n, text: entry.text, die: parsed.table.die });
    setRecent((prev) => [entry.text, ...prev].slice(0, 6));
    sound.play('wuerfel-einzeln');
  };
  const update = (patch: Partial<RandomTable>) => current && setStored((s) => ({ ...s, tables: s.tables.map((t) => (t.id === current.id ? { ...t, ...patch } : t)) }));
  const create = async () => {
    const name = await askText({ title: 'Neue Tabelle', text: 'Wie soll die Tabelle heißen?', action: 'Anlegen' }, '');
    if (!name?.trim()) return;
    const id = `t${Date.now().toString(36)}`;
    setStored((s) => ({ tables: [...s.tables, { id, name: name.trim().slice(0, 40), text: '1-3: …\n4-5: …\n6: …' }].slice(0, 40), current: id }));
    setResult(null);
  };
  const remove = async () => {
    if (!current || !(await askConfirm({ title: `„${current.name}“ löschen?`, action: 'Löschen', danger: true }))) return;
    setStored((s) => {
      const tables = s.tables.filter((t) => t.id !== current.id);
      return { tables, current: tables[0]?.id ?? '' };
    });
    setResult(null);
  };
  const exportAnki = () => {
    if (!current || !parsed?.ok) return;
    const text = exportTableAsAnkiText(current);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${current.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '') || 'zufallstabelle'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importAnki = async (file: File | undefined) => {
    if (!file) return;
    const imported = importTableFromAnkiText(await file.text());
    if (!imported.ok) {
      await askAlert({ title: 'Import fehlgeschlagen', text: imported.error });
      return;
    }
    const id = stored.tables.some((t) => t.id === imported.table.id) ? `imp-${Date.now().toString(36)}` : imported.table.id;
    const nextTable = { ...imported.table, id };
    setStored((s) => ({ tables: [...s.tables, nextTable].slice(0, 40), current: id }));
    setResult(null);
    setRecent([]);
  };

  return (
    <>
      <div className="kns-tool-stage" aria-live="polite">
        <span className="kns-tool-big kns-tool-word" data-long={result && result.text.length > 14 ? '' : undefined}>
          {result ? result.text : '📜'}
        </span>
        <p className="kns-row-hint">{result ? `${result.roll} auf W${result.die}` : parsed?.ok ? `${current?.name}: W${parsed.table.die}` : 'Tabelle wählen oder anlegen'}</p>
        {recent.length > 1 && <p className="kns-row-hint">Zuvor: {recent.slice(1).join(' · ')}</p>}
      </div>
      <div className="kns-tool-actions">
        <KnsButton variant="primary" size="l" {...MAIN} disabled={!parsed?.ok} onClick={roll}>
          📜 Auf der Tabelle würfeln
        </KnsButton>
      </div>
      <KnsSection title="Tabelle">
        {stored.tables.length > 0 && (
          <KnsChoiceRow
            label="Tabelle"
            mode="dialog"
            value={current?.id ?? ''}
            onChange={(id) => (setStored((s) => ({ ...s, current: id })), setResult(null), setRecent([]))}
            choices={stored.tables.map((t) => ({ value: t.id, label: t.name }))}
          />
        )}
        <KnsActionRow label="Neue Tabelle" action="➕" onAction={() => void create()} />
        {current && parsed?.ok && <KnsActionRow label="Als Anki-Text exportieren" hint="Tab-getrennte .txt-Datei" action="📤" onAction={exportAnki} />}
        <KnsActionRow
          label="Aus Anki-Text importieren"
          hint=".txt-Datei laden"
          action="📥"
          onAction={() => fileInput.current?.click()}
        />
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.tsv,text/plain"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void importAnki(file);
          }}
        />
        {current && <KnsActionRow label="Diese Tabelle löschen" action="🗑️" variant="danger" onAction={() => void remove()} />}
        <KnsActionRow
          label="Vorlagen wieder hinzufügen"
          hint="Beute, Wetter, Begegnung im Wald, Namen für die Taverne"
          action="♻️"
          onAction={() => setStored((s) => ({ ...s, tables: [...s.tables.filter((t) => !TABLE_PRESETS.some((p) => p.id === t.id)), ...TABLE_PRESETS.map((t) => ({ ...t }))] }))}
        />
      </KnsSection>
      {current && (
        <KnsSection title="Einträge" hint={parsed && !parsed.ok ? `⚠️ ${parsed.error}` : 'Eine Zeile je Eintrag: „1-3: Goblins“ (Würfelbereich), „3x Goblins“ (Gewicht) oder nur „Goblins“.'}>
          <div className="kns-row kns-row-wide">
            <KnsField label="Name">
              <input value={current.name} maxLength={40} onChange={(e) => update({ name: e.target.value })} />
            </KnsField>
          </div>
          <div className="kns-row kns-row-wide">
            <KnsField label="Zeilen">
              <textarea rows={7} value={current.text} onChange={(e) => update({ text: e.target.value })} />
            </KnsField>
          </div>
          {parsed?.ok &&
            parsed.table.entries.slice(0, 30).map((e, i) => (
              <KnsInfoRow key={i} label={e.text} value={`${e.from === e.to ? e.from : `${e.from}–${e.to}`} · ${entryChance(parsed.table, e)} %`} />
            ))}
        </KnsSection>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Glücksrad

interface StoredWheel {
  raw: string;
  removeWinner: boolean;
}

const WHEEL_DEFAULT: StoredWheel = { raw: 'Anna\nBen\nClara\nDavid\nEmil\nFrida', removeWinner: false };
const WHEEL_COLORS = ['#b3202e', '#2f5d3a', '#c9922a', '#2c5f8a', '#7a3f8f', '#a8552b', '#3f7f78', '#8a6d1f'];
const SPIN_MS = 3600;

function sectorPath(i: number, n: number, r: number): string {
  if (n === 1) return `M 0 ${-r} A ${r} ${r} 0 1 1 -0.01 ${-r} Z`;
  const a0 = ((i / n) * 2 - 0.5) * Math.PI;
  const a1 = (((i + 1) / n) * 2 - 0.5) * Math.PI;
  const large = 1 / n > 0.5 ? 1 : 0;
  return `M 0 0 L ${r * Math.cos(a0)} ${r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
}

export function WheelTool() {
  const [stored, setStored] = useState<StoredWheel>(() => ({ ...WHEEL_DEFAULT, ...loadHelperState<Partial<StoredWheel>>('zufall-rad', {}) }));
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => saveHelperState('zufall-rad', stored), [stored]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const entries = useMemo(() => parseEntryList(stored.raw).slice(0, 24), [stored.raw]);
  const calm = useMemo(reducedMotion, []);
  const n = entries.length;

  const spin = () => {
    if (n < 2 || spinning) return;
    const index = randomInt(0, n - 1);
    const picked = entries[index]!;
    setWinner(null);
    setSpinning(true);
    setRotation((prev) => wheelRotation(prev, index, n, calm ? 1 : 5, Math.random() - 0.5));
    sound.play('wuerfel-einzeln');
    timer.current = window.setTimeout(
      () => {
        setSpinning(false);
        setWinner(picked);
        sound.play('karte-ziehen');
        if (stored.removeWinner) {
          const rest = entries.filter((_, i) => i !== index);
          setStored((s) => ({ ...s, raw: rest.join('\n') }));
          setRotation(0);
        }
      },
      calm ? 0 : SPIN_MS,
    );
  };

  const r = 100;
  return (
    <>
      <div className="kns-tool-stage">
        <div className="kns-tool-wheel">
          <span className="kns-tool-wheel-pointer" aria-hidden="true">
            ▼
          </span>
          <svg viewBox="-104 -104 208 208" aria-hidden="true" style={{ transform: `rotate(${rotation}deg)`, transition: spinning && !calm ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.7, 0.18, 1)` : 'none' }}>
            {entries.map((e, i) => {
              const mid = ((i + 0.5) / n) * 360;
              return (
                <g key={i}>
                  <path d={sectorPath(i, n, r)} fill={WHEEL_COLORS[i % WHEEL_COLORS.length]} stroke="#fff8ea" strokeWidth={1.5} />
                  <text transform={`rotate(${mid}) translate(0 ${-r * 0.58}) rotate(-90)`} textAnchor="middle" dominantBaseline="middle" fill="#fff8ea" fontSize={n > 12 ? 7 : n > 8 ? 9 : 11} fontWeight={700}>
                    {e.length > 14 ? `${e.slice(0, 13)}…` : e}
                  </text>
                </g>
              );
            })}
            <circle r={12} fill="#fff8ea" stroke="#3b2a18" strokeWidth={2} />
          </svg>
        </div>
        <p className="kns-tool-result" aria-live="polite">
          {winner ? `🎉 ${winner}` : spinning ? 'Das Rad dreht sich …' : n < 2 ? 'Mindestens zwei Einträge.' : 'Dreh am Rad!'}
        </p>
      </div>
      <div className="kns-tool-actions">
        <KnsButton variant="primary" size="l" {...MAIN} disabled={n < 2 || spinning} onClick={spin}>
          🎡 Drehen
        </KnsButton>
      </div>
      <KnsSection title="Felder">
        <div className="kns-row kns-row-wide">
          <KnsField label="Einträge" hint="Einer pro Zeile oder mit Komma getrennt (höchstens 24)">
            <textarea rows={5} value={stored.raw} disabled={spinning} onChange={(e) => setStored((s) => ({ ...s, raw: e.target.value }))} />
          </KnsField>
        </div>
        <KnsToggleRow label="Gezogenes entfernen" hint="Der Gewinner verlässt das Rad (z. B. Reihenfolge auslosen)." checked={stored.removeWinner} onChange={(removeWinner) => setStored((s) => ({ ...s, removeWinner }))} />
      </KnsSection>
    </>
  );
}
