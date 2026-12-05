import { emptyCollection, withoutScheduling, type AnkiCollection } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { aiGenerate } from '../../lib/ai/aiGenerate';
import { prepareAiImage, type AiImage } from '../../lib/ai/aiImage';
import { useFeature } from '../../lib/features';
import { platformGenerate, platformStatus, routeHint, routeId, routeLabel, routeLeft, type PlatformRoute } from '../../lib/ai/platform';
import { loadAiSettings, maskKey, modelOf, saveAiSettings, withProvider, type AiSettings } from '../../lib/ai/aiKeys';
import {
  AI_CONVERSIONS,
  AI_DEFAULT_MIX,
  AI_KIND_SPECS,
  AI_LEARN_KINDS,
  AI_MAX_CARDS,
  AI_TOPIC_MAX,
  addAiCards,
  arithmeticWarning,
  cardSummary,
  convertAiCard,
  learnJob,
  mixCounts,
  parseLearnAnswer,
  type AiCard,
  type AiLearnKind,
  type AiMix,
  type AiMode,
} from '../../lib/ai/learnGen';
import { AI_PROVIDERS, AI_PROVIDER_INFO, type AiProvider } from '../../lib/ai/providers';
import { exportApkg, importApkg } from '../../lib/ankiPackage';
import { savePack as saveApkgPack } from '../../lib/ankiStore';
import { loadCollection, saveCollection } from '../../lib/library';
import { paths } from '../../lib/router';

/*
 * Lernkarten mit KI erzeugen (#1053, Vorhaben #1051): Die Lehrkraft trägt ihren eigenen Schlüssel ein (im Spielerpass, auf Wunsch
 * Ende-zu-Ende verschlüsselt auf ihre anderen Geräte mitgenommen),
 * wählt Lernart, Thema, Stufe und Anzahl; der Browser fragt den Anbieter direkt. Jede Karte wird vor dem Speichern geprüft,
 * einzeln bearbeitet oder verworfen. Gespeichert wird in die eigene Sammlung; von dort geht es wie bisher in Spiele und Klassen.
 */

const plain = (html: string): string => html.replace(/<br>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const html = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

interface Draft {
  /** Die Karte, wie die KI sie geschrieben hat (samt eigenen Änderungen); Ausgangspunkt für den Formatwechsel. */
  origin: AiCard;
  card: AiCard;
  keep: boolean;
}

/** Bearbeitbare Felder: nur die, die die KI füllt (Stelle im Feld-Array und Beschriftung). */
function editableFields(kind: AiLearnKind): { index: number; label: string }[] {
  const spec = AI_KIND_SPECS[kind];
  return spec.fields.length === 0 ? [{ index: 0, label: 'Vorderseite' }, { index: 1, label: 'Rückseite' }] : spec.keys.map((k) => ({ index: spec.fields.indexOf(k.field!), label: k.field! }));
}

export function ConsoleAiCreate({ withNotetypes, onClose }: { withNotetypes: (col: AnkiCollection) => AnkiCollection; onClose: () => void }) {
  const [settings, setSettings] = useState<AiSettings>(loadAiSettings);
  const provider = settings.provider;
  const info = AI_PROVIDER_INFO[provider];
  const key = settings.keys[provider] ?? '';
  /** Plattform-KI (#1055, #1057): Wege über den Schlüssel von Brett & Blatt; `source` ist `own` oder eine Wege-Kennung. */
  const [routes, setRoutes] = useState<PlatformRoute[]>([]);
  const [budgetLeft, setBudgetLeft] = useState(true);
  const [source, setSource] = useState<string>('own');
  const route = routes.find((r) => routeId(r) === source) ?? null;
  useEffect(() => {
    let alive = true;
    void platformStatus().then((status) => {
      if (!alive || !status.available) return;
      setRoutes(status.routes);
      setBudgetLeft(status.budgetLeft);
      // Ohne eigenen Schlüssel ist der Plattform-Weg die Vorgabe.
      const first = status.routes.find((r) => routeLeft(r) > 0);
      if (first && !Object.keys(loadAiSettings().keys).length) setSource(routeId(first));
    });
    return () => {
      alive = false;
    };
  }, []);
  const [keyInput, setKeyInput] = useState('');
  const [editingKey, setEditingKey] = useState(false);
  const [modelInput, setModelInput] = useState(settings.models[provider] ?? '');
  const [mode, setMode] = useState<AiMode>('mix');
  const [mix, setMix] = useState<AiMix>({ ...AI_DEFAULT_MIX });
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('');
  const [count, setCount] = useState(15);
  /** Foto als Vorlage (#1054): verkleinert, ohne Metadaten; `preview` ist eine Objekt-Adresse für die Vorschau. */
  const [photo, setPhoto] = useState<{ image: AiImage; preview: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  // Fotos sind freigabepflichtig (#1359) und über die Klasse (Schüler) nie erlaubt.
  const photosOn = useFeature('fotos', route?.type === 'school' ? route.code : null);
  const photoAllowed = photosOn && route?.type !== 'class';
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.preview)), [photo]);
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const image = await prepareAiImage(file);
      const blob = await (await fetch(`data:${image.mediaType};base64,${image.data}`)).blob();
      setPhoto({ image, preview: URL.createObjectURL(blob) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };
  const mixEmpty = mode === 'mix' && !AI_LEARN_KINDS.some((k) => (mix[k] ?? 0) > 0);
  const ready = !mixEmpty && (route ? routeLeft(route) > 0 && budgetLeft : !!key) && (topic.trim() !== '' || (photo !== null && photoAllowed));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const [deckName, setDeckName] = useState('');
  const [saved, setSaved] = useState<{ text: string; hint: string; link?: string } | null>(null);
  /** Ziel (#1056): eigenes Anki-Paket (für Klassen und die Bibliothek der Schule) oder die eigene Sammlung (wandert im Pass mit). */
  const [target, setTarget] = useState<'pack' | 'own'>('pack');
  const [saving, setSaving] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  // Kommt per Pass-Abgleich ein Schlüssel von einem anderen Gerät, neu lesen.
  useEffect(() => {
    const reload = () => setSettings(loadAiSettings());
    window.addEventListener('bub-ki-schluessel', reload);
    return () => window.removeEventListener('bub-ki-schluessel', reload);
  }, []);

  const update = (next: AiSettings) => {
    setSettings(next);
    saveAiSettings(next);
  };
  const chooseProvider = (p: AiProvider) => {
    update({ ...settings, provider: p });
    setModelInput(settings.models[p] ?? '');
    setEditingKey(false);
    setKeyInput('');
    setError(null);
  };
  const storeKey = () => {
    const value = keyInput.trim();
    if (!info.keyPattern.test(value)) return setError(`Das sieht nicht wie ein Schlüssel von ${info.label.split(' – ')[0]} aus. Bitte vollständig einfügen.`);
    update(withProvider(settings, provider, { key: value }));
    setKeyInput('');
    setEditingKey(false);
    setError(null);
  };
  const removeKey = () => update(withProvider(settings, provider, { key: '' }));
  const storeModel = (value: string) => {
    setModelInput(value);
    update(withProvider(settings, provider, { model: value.trim() }));
  };

  const generate = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      let text: string;
      if (route) {
        const result = await platformGenerate(route, { kind: mode, ...(mode === 'mix' ? { mix } : {}), topic, level, count, ...(photo && photoAllowed ? { image: photo.image.data } : {}) }, controller.signal);
        text = result.text;
        setRoutes((all) => all.map((r) => (routeId(r) === routeId(route) ? { ...r, used: result.used } : r)));
      } else {
        const { system, user, schema } = learnJob({ mode, mix, topic, level, count, image: photo !== null && photoAllowed });
        text = await aiGenerate(provider, { model: modelOf(settings, provider), key, system, user, schema, ...(photo && photoAllowed ? { image: { mediaType: photo.image.mediaType, data: photo.image.data } } : {}) }, controller.signal);
      }
      const parsed = parseLearnAnswer(mode, text);
      if (parsed.cards.length === 0) throw new Error('Die KI hat keine brauchbaren Karten geliefert. Thema genauer fassen und noch einmal versuchen.');
      setDrafts(parsed.cards.map((card) => ({ origin: card, card, keep: true })));
      setSkipped(parsed.skipped);
      setDeckName((topic.trim() || 'Aus Foto').slice(0, 60));
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError((e as Error).message || 'Das hat nicht geklappt.');
    } finally {
      if (abort.current === controller) abort.current = null;
      setBusy(false);
    }
  };

  const kept = drafts?.filter((d) => d.keep) ?? [];
  const warnings = drafts?.filter((d) => d.keep && arithmeticWarning(d.card)).length ?? 0;
  const counts = mode === 'mix' && !mixEmpty ? mixCounts(count, mix) : {};
  /** Fügt die behaltenen Karten als neuen Stapel in `col` ein. */
  const addKept = (base: AnkiCollection, name: string) => addAiCards(withNotetypes(base), name, kept.map((d) => d.card));
  const save = async () => {
    if (!drafts || kept.length === 0) return;
    const name = (deckName.trim() || topic.trim() || 'KI-Stoff').slice(0, 60);
    const count = `${kept.length} ${kept.length === 1 ? 'Karte' : 'Karten'}`;
    setSaving(true);
    setError(null);
    try {
      if (target === 'own') {
        const result = addKept(loadCollection(), name);
        if (!result) return setError('Der Notiztyp fehlt in der Sammlung.');
        saveCollection(result.col);
        setSaved({ text: `${count} im Stapel „${result.deck}“ deiner Sammlung gespeichert.`, hint: 'Der Stapel steht in Spielen und in Klassenspielen zur Wahl und wandert mit deinem Pass. In eine Klasse legen lassen sich nur Anki-Pakete.' });
      } else {
        // Eigenes Anki-Paket: über das .apkg-Format, damit es sich wie ein eingelesenes Paket teilen lässt.
        const empty = emptyCollection();
        const result = addKept({ ...empty, notes: [], decks: empty.decks }, name);
        if (!result) return setError('Der Notiztyp fehlt.');
        const bytes = await exportApkg({ collection: result.col }, { scheduling: false, media: false });
        const id = await saveApkgPack(name, withoutScheduling(await importApkg(bytes)));
        setSaved({ text: `${count} als Paket „${name}“ gespeichert.`, hint: 'In einer Klasse unter „Lernen“ legst du es in die Klasse; in deiner Schule kannst du es in die Bibliothek stellen. Es steht auch in Spielen zur Wahl.', link: paths.learning(id) });
      }
      setDrafts(null);
    } catch {
      setError('Speichern hat nicht geklappt. Bitte noch einmal versuchen.');
    } finally {
      setSaving(false);
    }
  };

  const editDraft = editing !== null && drafts ? drafts[editing] : null;

  return (
    <KnsDialog
      title="✨ Mit KI erzeugen"
      size="l"
      onClose={onClose}
      actions={
        drafts ? (
          <>
            <KnsButton variant="quiet" onClick={() => setDrafts(null)}>
              Verwerfen
            </KnsButton>
            <KnsButton variant="primary" disabled={kept.length === 0 || saving} onClick={() => void save()}>
              {kept.length} übernehmen
            </KnsButton>
          </>
        ) : (
          <>
            {busy && (
              <KnsButton variant="quiet" onClick={() => abort.current?.abort()}>
                Abbrechen
              </KnsButton>
            )}
            <KnsButton variant="primary" disabled={busy || photoBusy || !ready} onClick={() => void generate()}>
              {busy ? 'Erzeuge …' : '✨ Erzeugen'}
            </KnsButton>
          </>
        )
      }
    >
      {saved && (
        <KnsSection>
          <KnsInfoRow label={`✓ ${saved.text}`} hint={saved.hint} value="" />
          {saved.link && <KnsLinkRow label="📦 Paket öffnen" href={saved.link} />}
        </KnsSection>
      )}
      {!drafts && (
        <>
          {routes.length > 0 && (
            <KnsSection title="Über Brett & Blatt oder mit eigenem Schlüssel?">
              <KnsChoiceRow
                label="Weg"
                value={source}
                choices={[...routes.map((r) => ({ value: routeId(r), label: `${routeLabel(r)} (noch ${routeLeft(r)})` })), { value: 'own', label: 'Eigener Schlüssel' }]}
                onChange={(value) => {
                  setSource(value);
                  setError(null);
                }}
                mode="dialog"
              />
              {route && (
                <KnsInfoRow
                  label={routeHint(route)}
                  hint={
                    budgetLeft
                      ? `Die Anfrage läuft über den Spieleserver von Brett & Blatt zu Anthropic (Claude Haiku); dabei sieht der Server Thema und Stufe${photoAllowed ? ' und ein gewähltes Foto' : ''}, speichert sie aber nicht.`
                      : 'Das KI-Budget von Brett & Blatt ist für diesen Monat aufgebraucht. Mit einem eigenen Schlüssel geht es weiter.'
                  }
                  value=""
                />
              )}
            </KnsSection>
          )}
          {!route && (
          <KnsSection title="KI-Anbieter" hint="Du nutzt dein eigenes Konto beim Anbieter; die Kosten (meist wenige Cent je Anfrage) laufen darüber. Der Schlüssel gehört zu deinem Spielerpass; Brett & Blatt kann ihn nicht lesen.">
            <KnsChoiceRow label="Anbieter" value={provider} choices={AI_PROVIDERS.map((p) => ({ value: p, label: AI_PROVIDER_INFO[p].label }))} onChange={chooseProvider} mode="dialog" />
            {key && !editingKey ? (
              <KnsActionRow label="Schlüssel" hint={maskKey(key)} action="Ändern" onAction={() => setEditingKey(true)} />
            ) : (
              <>
                <KnsTextRow label="Schlüssel einfügen" value={keyInput} onChange={setKeyInput} type="password" autoComplete="off" maxLength={300} />
                <KnsActionRow label="Schlüssel auf diesem Gerät speichern" action="💾 Speichern" variant="primary" disabled={!keyInput.trim()} onAction={storeKey} />
                <KnsLinkRow label="Wo bekomme ich einen Schlüssel?" hint={info.keyPage.replace(/^https:\/\//, '')} href={info.keyPage} external />
              </>
            )}
            {key && <KnsActionRow label={settings.sync ? 'Schlüssel löschen (auf allen Geräten des Passes)' : 'Schlüssel von diesem Gerät löschen'} action="🗑️ Löschen" onAction={removeKey} />}
            <KnsToggleRow
              label="Im Spielerpass mitnehmen"
              hint={settings.sync ? 'Schlüssel und Modell wandern Ende-zu-Ende verschlüsselt auf deine anderen Geräte mit diesem Pass.' : 'Aus: Die Schlüssel bleiben nur auf diesem Gerät.'}
              checked={settings.sync}
              onChange={(sync) => update({ ...settings, sync })}
            />
            <KnsTextRow label="Modell" hint={`Leer lassen für ${info.model}`} value={modelInput} onChange={storeModel} placeholder={info.model} maxLength={80} />
          </KnsSection>
          )}
          <KnsSection title="Was soll entstehen?" hint={`Thema, Stufe${photoAllowed ? ' und ein gewähltes Foto' : ''} gehen ${route ? 'über Brett & Blatt an Anthropic' : 'direkt an den gewählten Anbieter'}. Keine Namen oder Daten von Schülerinnen und Schülern eingeben.`}>
            <KnsChoiceRow<AiMode> label="Lernart" value={mode} choices={[{ value: 'mix', label: 'Gemischt (abwechslungsreich)' }, ...AI_LEARN_KINDS.map((k) => ({ value: k, label: AI_KIND_SPECS[k].label }))]} onChange={setMode} mode="dialog" />
            {mode === 'mix' &&
              AI_LEARN_KINDS.map((k) => (
                <KnsStepperRow
                  key={k}
                  label={`Anteil ${AI_KIND_SPECS[k].label} (%)`}
                  hint={counts[k] ? `etwa ${counts[k]} ${counts[k] === 1 ? 'Karte' : 'Karten'}` : 'keine'}
                  value={mix[k] ?? 0}
                  min={0}
                  max={100}
                  step={5}
                  onChange={(value) => setMix((m) => ({ ...m, [k]: value }))}
                />
              ))}
            <KnsTextRow label="Thema" hint={photo ? 'optional, wenn ein Foto dabei ist' : 'z. B. „Photosynthese“ oder „Lektion 12: Ablativ“'} value={topic} onChange={setTopic} maxLength={AI_TOPIC_MAX} />
            {!photoAllowed ? null : photo ? (
              <div className="kns-row kns-row-wide kns-ai-photo">
                <img src={photo.preview} alt="Gewähltes Foto als Vorlage" />
                <span className="kns-row-text">
                  <span className="kns-row-label">Foto als Vorlage</span>
                  <span className="kns-row-hint">
                    {photo.image.width} × {photo.image.height} Pixel, {Math.round(photo.image.bytes / 1024)} KB · Ort, Gerät und Aufnahmezeit sind entfernt.
                  </span>
                </span>
                <KnsButton variant="quiet" onClick={() => setPhoto(null)}>
                  Entfernen
                </KnsButton>
              </div>
            ) : (
              <KnsActionRow
                label="Foto als Vorlage"
                hint="Tafelbild, Arbeitsblatt oder Buchseite – ohne Gesichter und ohne Namen. Das Foto wird vorher verkleinert, Ort, Gerät und Aufnahmezeit werden entfernt."
                action={photoBusy ? 'Bereite vor …' : '📷 Foto wählen'}
                disabled={photoBusy}
                onAction={() => fileInput.current?.click()}
              />
            )}
            <input ref={fileInput} type="file" hidden accept="image/*" onChange={(event) => void pickPhoto(event.target.files?.[0])} />
            <KnsTextRow label="Klasse oder Stufe" hint="optional, z. B. „Klasse 7, Gymnasium“" value={level} onChange={setLevel} maxLength={60} />
            <KnsStepperRow label="Anzahl" value={count} min={5} max={AI_MAX_CARDS} step={5} onChange={setCount} />
          </KnsSection>
          {busy && <KnsBanner>Die KI schreibt die Karten … das dauert meist 10 bis 40 Sekunden.</KnsBanner>}
        </>
      )}
      {drafts && (
        <KnsSection title={`Prüfen: ${drafts.length} Karten`} hint={`KI-Karten können Fehler enthalten. Antippen nimmt eine Karte heraus oder wieder hinein, ✏️ bearbeitet sie.${skipped === 1 ? ' Eine unbrauchbare Karte wurde schon aussortiert.' : skipped > 1 ? ` ${skipped} unbrauchbare Karten wurden schon aussortiert.` : ''}`}>
          <KnsChoiceRow
            label="Speichern als"
            value={target}
            choices={[
              { value: 'pack', label: 'Eigenes Anki-Paket (für Klassen und Schulbibliothek)' },
              { value: 'own', label: 'Stapel in meiner Sammlung (wandert im Pass mit)' },
            ]}
            onChange={setTarget}
            mode="dialog"
          />
          <KnsTextRow label={target === 'pack' ? 'Name des Pakets' : 'Neuer Stapel'} value={deckName} onChange={setDeckName} maxLength={60} />
          {warnings > 0 && <KnsBanner>{`⚠️ ${warnings === 1 ? 'Bei einer Karte' : `Bei ${warnings} Karten`} passt die Rechnung nicht zur Antwort. Bitte prüfen (⚠️).`}</KnsBanner>}
          <div className="kns-tournament-list">
            <KnsList>
              {drafts.map((draft, index) => {
                const summary = cardSummary(draft.card.kind, draft.card.fields);
                const warning = arithmeticWarning(draft.card);
                return (
                  <KnsListItem
                    key={index}
                    leading={draft.keep ? (warning ? '⚠️' : '✅') : '⬜'}
                    title={summary.title}
                    meta={`${warning ? `${warning} · ` : ''}${AI_KIND_SPECS[draft.card.kind].label} · ${summary.detail}`}
                    onActivate={() => setDrafts(drafts.map((d, i) => (i === index ? { ...d, keep: !d.keep } : d)))}
                    actions={
                      <button type="button" className="kns-button kns-button-quiet" aria-label={`Karte ${index + 1} bearbeiten`} onClick={() => setEditing(index)}>
                        ✏️
                      </button>
                    }
                  />
                );
              })}
            </KnsList>
          </div>
        </KnsSection>
      )}
      {error && <KnsBanner>{error}</KnsBanner>}
      {editDraft && editing !== null && (
        <KnsDialog
          title={`Karte ${editing + 1} bearbeiten`}
          size="m"
          onClose={() => setEditing(null)}
          actions={
            <KnsButton variant="primary" onClick={() => setEditing(null)}>
              Fertig
            </KnsButton>
          }
        >
          <KnsSection hint={arithmeticWarning(editDraft.card) ?? undefined}>
            <KnsChoiceRow<AiLearnKind>
              label="Format"
              hint="Beim Wechsel können Zusätze wie falsche Antworten wegfallen; zurückwechseln holt sie wieder."
              value={editDraft.card.kind}
              choices={[editDraft.origin.kind, ...AI_CONVERSIONS[editDraft.origin.kind]].map((k) => ({ value: k, label: AI_KIND_SPECS[k].label }))}
              onChange={(to) =>
                setDrafts((all) => all && all.map((d, j) => (j === editing ? { ...d, card: convertAiCard(d.origin, to) ?? d.card } : d)))
              }
              mode="dialog"
            />
            {editableFields(editDraft.card.kind).map(({ index: i, label }) => (
              <KnsTextRow
                key={`${editDraft.card.kind}-${label}`}
                label={label}
                value={plain(editDraft.card.fields[i] ?? '')}
                maxLength={600}
                onChange={(value) =>
                  setDrafts((all) =>
                    all &&
                    all.map((d, j) => {
                      if (j !== editing) return d;
                      const card = { ...d.card, fields: d.card.fields.map((f, k) => (k === i ? html(value) : f)) };
                      // Eigene Änderungen gelten ab jetzt als Ausgangspunkt.
                      return { ...d, card, origin: card };
                    }),
                  )
                }
              />
            ))}
          </KnsSection>
        </KnsDialog>
      )}
    </KnsDialog>
  );
}
