import { useHudSounds } from '../lib/hudSound';
import {
  AmountBar,
  CommandCard,
  ContainerWindow,
  Crosshair,
  EventFeed,
  GoalChip,
  Hotbar,
  InfoCard,
  QuestChip,
  CollectionBook,
  HudActionButton,
  HudRoot,
  KeyLegend,
  LayoutPicker,
  PeopleBand,
  WorldChip,
  RadialMenu,
  RecipeBook,
  StatusBars,
  TouchCluster,
  useEventFeed,
  useHudPrefs,
  WorldMenu,
} from '@brett-und-blatt/hud';
import {
  applyIntent,
  countOf,
  createContainer,
  createCraftQueue,
  hudSizeFactor,
  legendEntries,
  resolveHotbar,
  runCraftQueue,
  wearMeter,
  type Containers,
  type CraftQueue,
  type HudIntent,
  type HudSpec,
  type ItemId,
} from '@brett-und-blatt/hud/light';
import { KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { lazy, Suspense, useEffect, useState } from 'react';

const GalleryMiniIcons = lazy(() => import('./GalleryMiniIcons'));

/*
 * Abschnitt „HUD“ der Schauseite (#1804, H1): die React-Bausteine aus `@brett-und-blatt/hud` mit Beispieldaten. Wird erst
 * beim Öffnen des Reiters nachgeladen, damit das Startbündel nicht wächst. Die Texte sind Beispiele.
 * H2 (#1805): dazu Tastenleiste, Daumengruppe, Radialmenü und die Layout-Einstellung des Geräts.
 * H4 (#1807): Rezeptbuch mit Warteschlange (ein Rezept dauert ein paar Sekunden, eines braucht eine Station) und Befehlskarte.
 */

const SPEC: HudSpec = {
  world: 'schauseite',
  items: [
    { id: 'holz', name: 'Holz', category: 'stoffe', icon: { kind: 'swatch', color: '#9b6d3f' }, maxStack: 64 },
    { id: 'stein', name: 'Stein', category: 'stoffe', icon: { kind: 'swatch', color: '#8b9097' }, maxStack: 64 },
    { id: 'glas', name: 'Glas', category: 'stoffe', icon: { kind: 'swatch', color: '#9fd3e0' }, maxStack: 64 },
    { id: 'schaufel', name: 'Schaufel', category: 'werkzeug', icon: { kind: 'glyph', name: 'werkzeug' }, maxStack: 1 },
    { id: 'brief', name: 'Brief an Oma', category: 'auftrag', icon: { kind: 'glyph', name: 'brief-eingang' }, maxStack: 1, keep: true },
  ],
  categories: [
    { id: 'stoffe', label: 'Stoffe' },
    { id: 'werkzeug', label: 'Werkzeug' },
    { id: 'auftrag', label: 'Aufträge' },
  ],
  containers: [
    { id: 'beutel', label: 'Beutel', form: 'grid', size: 12, authority: 'local' },
    { id: 'kiste', label: 'Kiste', form: 'grid', size: 8, authority: 'local' },
  ],
  hotbars: [
    {
      id: 'leiste',
      label: 'Schnellleiste',
      slots: [
        { kind: 'real', ref: { container: 'beutel', index: 0 } },
        { kind: 'real', ref: { container: 'beutel', index: 1 } },
        { kind: 'real', ref: { container: 'beutel', index: 2 } },
        { kind: 'real', ref: { container: 'beutel', index: 3 } },
        { kind: 'action', action: 'bag' },
        null,
      ],
      editable: false,
    },
  ],
  actions: [
    { id: 'use', label: 'Benutzen', verb: 'Benutzen', icon: { kind: 'glyph', name: 'hand' }, group: 'use', worldInput: 'primary' },
    { id: 'bag', label: 'Beutel', verb: 'Beutel', icon: { kind: 'glyph', name: 'rucksack' }, group: 'inventory' },
    { id: 'mode', label: 'Bauen', verb: 'Bauen', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'build' },
  ],
  recipes: [
    { id: 'fenster', name: 'Fenster', needs: [{ item: 'glas', count: 2 }, { item: 'holz', count: 1 }], makes: [{ item: 'glas', count: 1 }] },
    { id: 'schaufel', name: 'Schaufel', needs: [{ item: 'holz', count: 2 }, { item: 'stein', count: 1 }], makes: [{ item: 'schaufel', count: 1 }], seconds: 4 },
    { id: 'mauer', name: 'Mauerstück', needs: [{ item: 'stein', count: 4 }], makes: [{ item: 'stein', count: 2 }], station: 'werkbank' },
  ],
  stations: [{ id: 'werkbank', label: 'Werkbank' }],
  bindings: [],
  modes: [{ id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: ['use'], pointer: 'locked', crosshair: 'dot', dpad: 'move' }],
  widgets: ['hotbar', 'bagButton', 'modeButton', 'goal', 'status', 'feed', 'crosshair'],
  transfer: [
    { from: 'beutel', to: ['kiste'] },
    { from: 'kiste', to: ['beutel'] },
  ],
  allowDrop: false,
};

const ME = { kind: 'player' as const, id: 'schau' };

function startContainers(): Containers {
  const beutel = createContainer(SPEC.containers[0]!, ME);
  const kiste = createContainer(SPEC.containers[1]!, ME);
  const fill = (slots: typeof beutel.slots, items: [ItemId, number][]) => items.forEach(([item, count], i) => (slots[i] = { item, count }));
  fill(beutel.slots, [['holz', 24], ['stein', 40], ['glas', 7], ['schaufel', 1], ['brief', 1]]);
  fill(kiste.slots, [['stein', 64], ['holz', 12]]);
  return { beutel, kiste };
}

export default function GalleryHud() {
  useHudSounds();
  const [containers, setContainers] = useState<Containers>(startContainers);
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(12);
  const feed = useEventFeed();
  const [seq, setSeq] = useState(1);
  const slots = resolveHotbar(SPEC.hotbars[0]!, containers, SPEC.items, SPEC.actions);
  const onIntent = (intent: HudIntent) => {
    const result = applyIntent(containers, SPEC.items, SPEC, { seq, by: ME.id, base: {}, intent }, { sound: true });
    setSeq((n) => n + 1);
    if (result.ok) setContainers(result.containers);
    else feed.push('Geht hier nicht.', 'warning');
  };
  const actionOf = (id: string) => SPEC.actions.find((a) => a.id === id)!;
  const [prefs, setPrefs] = useHudPrefs();
  const [radial, setRadial] = useState(false);
  const [queue, setQueue] = useState<CraftQueue>(createCraftQueue);
  const [cardPage, setCardPage] = useState('bauen');
  const [command, setCommand] = useState('mauer');
  // Warteschlange des Rezeptbuchs: jede Viertelsekunde weiterzählen, fertige Aufträge landen im Beutel.
  const { push } = feed;
  useEffect(() => {
    if (queue.jobs.length === 0) return;
    const t = window.setTimeout(() => {
      const r = runCraftQueue(containers, SPEC.items, SPEC, queue, 0.25);
      setQueue(r.queue);
      if (r.containers !== containers) setContainers(r.containers);
      for (const ev of r.events) if (ev.kind === 'crafted') push('Fertig hergestellt', 'success');
    }, 250);
    return () => window.clearTimeout(t);
  }, [queue, containers, push]);
  return (
    <>
      <KnsSection title="HudRoot" hint="Setzt die Bausteine nach placeWidgets in Zonen; Fenster liegen darüber. Ziffern 1–6 wählen, Umschalt-Klick im Fenster verschiebt.">
        <div className="p-4">
          <div style={{ position: 'relative', height: 420, borderRadius: 12, overflow: 'hidden', background: 'linear-gradient(#bfe3f2, #8fc48a)' }}>
            <HudRoot
              spec={SPEC}
              mode="laufen"
              touch={false}
              widgets={{
                hotbar: <Hotbar slots={slots} selected={selected} onSelect={setSelected} label="Schnellleiste" items={SPEC.items} categories={SPEC.categories} />,
                bagButton: <HudActionButton spec={SPEC} mode="laufen" action={actionOf('bag')} pressed={open} onPress={() => setOpen((o) => !o)} />,
                modeButton: <HudActionButton spec={SPEC} mode="laufen" action={actionOf('mode')} onPress={() => feed.push('Bauen gewählt')} />,
                goal: <GoalChip title="Brücke bauen" lines={[{ label: 'Holz', have: 24, need: 30 }, { label: 'Stein', have: 40, need: 20 }]} />,
                status: <StatusBars bars={[{ id: 'wasser', label: 'Wasser', value: 6, max: 10, tone: 'water' }]} />,
                feed: <EventFeed lines={feed.lines} />,
                crosshair: <Crosshair active label="Baum" />,
              }}
            >
              {open && (
                <ContainerWindow
                  title="Beutel und Kiste"
                  spec={SPEC}
                  containers={[
                    { container: containers.beutel!, label: 'Beutel' },
                    { container: containers.kiste!, label: 'Kiste' },
                  ]}
                  onIntent={onIntent}
                  onClose={() => setOpen(false)}
                  hotbar={{ slots, label: 'Schnellleiste', selected, onSelect: setSelected }}
                />
              )}
            </HudRoot>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <KnsButton onClick={() => setOpen(true)}>Beutel öffnen</KnsButton>
            <KnsButton onClick={() => feed.push('Stern gefunden', 'success')}>Meldung</KnsButton>
            <KnsButton onClick={() => feed.pin('tor', { text: 'Rätseltor in der Nähe', actions: [{ label: 'Rätsel lösen', onPress: () => feed.pin('tor', null) }] })}>
              Angeheftete Zeile
            </KnsButton>
          </div>
        </div>
      </KnsSection>
      <KnsSection title="RecipeBook" hint="Rezepte aus der HudSpec mit Zutaten aus dem Beutel; mit Herstellungszeit in die Warteschlange, Abbrechen gibt die Zutaten zurück.">
        <div className="p-4">
          <RecipeBook
            recipes={SPEC.recipes ?? []}
            items={SPEC.items}
            have={(item) => countOf([containers.beutel!], item)}
            {...(SPEC.stations ? { stations: SPEC.stations } : {})}
            near={[]}
            queue={queue}
            onCraft={(recipe, times) => {
              const result = applyIntent(containers, SPEC.items, SPEC, { seq, by: ME.id, base: {}, intent: { type: 'craft', recipe: recipe.id, times, from: ['beutel'], to: 'beutel' } }, { queue });
              setSeq((n) => n + 1);
              if (!result.ok) return feed.push('Geht gerade nicht.', 'warning');
              setContainers(result.containers);
              if (result.queue) setQueue(result.queue);
            }}
            onCancel={(job) => {
              const result = applyIntent(containers, SPEC.items, SPEC, { seq, by: ME.id, base: {}, intent: { type: 'cancelCraft', job } }, { queue });
              setSeq((n) => n + 1);
              if (result.ok) {
                setContainers(result.containers);
                if (result.queue) setQueue(result.queue);
              }
            }}
          />
        </div>
      </KnsSection>
      <KnsSection title="CommandCard" hint="Höchstens neun Befehle im Raster 3 × 3, Seiten zum Blättern; Ziffern 1–9 wählen, am Controller LB/RB.">
        <div className="p-4">
          <CommandCard
            label="Baukasten"
            pages={[
              { id: 'bauen', label: 'Bauen' },
              { id: 'werkzeug', label: 'Werkzeug' },
            ]}
            page={cardPage}
            onPage={setCardPage}
            commands={(cardPage === 'bauen'
              ? [
                  { action: 'mauer', label: 'Mauer', icon: { kind: 'glyph', name: 'mauer' } },
                  { action: 'zelt', label: 'Zelt', icon: { kind: 'glyph', name: 'zelt' }, note: '3 Sterne' },
                  { action: 'burg', label: 'Burg', icon: { kind: 'glyph', name: 'burg' }, disabled: true, reason: 'Kostet 9 Sterne, du hast 4' },
                ]
              : [
                  { action: 'drehen', label: 'Drehen', icon: { kind: 'glyph', name: 'neuladen' } },
                  { action: 'abreissen', label: 'Abreißen', icon: { kind: 'glyph', name: 'papierkorb' } },
                ]
            ).map((c) => ({ ...c, icon: c.icon as { kind: 'glyph'; name: string }, pressed: c.action === command }))}
            onCommand={(action) => {
              setCommand(action);
              feed.push(`Gewählt: ${action}`);
            }}
          />
        </div>
      </KnsSection>
      <KnsSection title="AmountBar" hint="Menge beim Verschieben: 1, Hälfte, Alle und Feinschritt; Mausrad ändert die Zahl.">
        <div className="p-4">
          <AmountBar max={24} value={amount} onChange={setAmount} />
        </div>
      </KnsSection>
      <KnsSection title="KeyLegend" hint="Höchstens fünf Tasten der zuletzt benutzten Eingabe; am Handy keine.">
        <div className="p-4 flex flex-col gap-2">
          <KeyLegend entries={legendEntries(SPEC, 'laufen', 'keyboard')} />
          <KeyLegend entries={legendEntries(SPEC, 'laufen', 'gamepad')} />
        </div>
      </KnsSection>
      <KnsSection title="TouchCluster und LayoutPicker" hint="Bis zu drei Daumenknöpfe in der Ecke (200 px); Größe und Linkshänder gelten für dieses Gerät.">
        <div className="p-4">
          <LayoutPicker value={prefs} onChange={setPrefs} />
          <div style={{ position: 'relative', height: 220, marginTop: 12, borderRadius: 12, background: 'linear-gradient(#bfe3f2, #8fc48a)' }}>
            <TouchCluster
              actions={[actionOf('use'), actionOf('bag'), actionOf('mode')]}
              mirrored={prefs.leftHanded}
              factor={hudSizeFactor(prefs.size)}
              onPress={(action, down) => {
                if (down) feed.push(`${action.label} gedrückt`);
              }}
            />
          </div>
        </div>
      </KnsSection>
      <KnsSection title="RadialMenu" hint="Vier bis acht Einträge im Kreis; Ziffern, Steuerkreuz und A wählen, B oder Esc schließt.">
        <div className="p-4">
          <KnsButton onClick={() => setRadial(true)}>Reaktionen öffnen</KnsButton>
          {radial && (
            <RadialMenu
              title="Reaktionen"
              items={['Winken', 'Jubeln', 'Klatschen', 'Tanzen', 'Verbeugen', 'Daumen hoch'].map((label, i) => ({ id: `r${i}`, label, disabled: i === 5, ...(i === 5 ? { note: 'noch gesperrt' } : {}) }))}
              onPick={(id) => {
                feed.push(`Gewählt: ${id}`);
                setRadial(false);
              }}
              onClose={() => setRadial(false)}
            />
          )}
        </div>
      </KnsSection>
      <KnsSection title="WorldMenu und PeopleBand" hint="Weltmenü-Knopf mit Zurück oben links (Esc und Start öffnen), Leuteband oben rechts: Party zuerst, dann Mitspieler; antippen klappt die Liste mit Stumm, Ausblenden und Melden auf (G1).">
        <div className="relative p-4" style={{ minHeight: 80 }} data-gallery-world-menu="">
          <WorldMenu
            title="Schauwelt"
            subtitle="Am Brunnen"
            hotkeys={false}
            onBack={() => feed.push('Zurück gewählt')}
            sections={[
              { id: 'view', items: [{ id: 'ego', label: 'Ego', pressed: true, onSelect: () => feed.push('Ego') }, { id: 'third', label: '3rd-Person', pressed: false, onSelect: () => feed.push('3rd-Person') }] },
              { id: 'room', items: [{ id: 'code', label: 'Tischcode', value: 'Apfel Birne Kirsche Pflaume' }, { id: 'leave', label: 'Tisch verlassen', onSelect: () => feed.push('Tisch verlassen') }] },
              { id: 'world', items: [{ id: 'wetter', label: 'Wetter und Teilchen', checked: true, onToggle: (on) => feed.push(on ? 'Wetter an' : 'Wetter aus') }] },
            ]}
            fixed
          />
          <PeopleBand
            fixed
            people={[
              { id: 'p1', name: 'Du', party: true, you: true },
              { id: 'p2', name: 'Lena', party: true, speaking: true, canMute: true, canReport: true },
              { id: 'r1', name: 'Tom', ready: true, canMute: true, canHide: true, canReport: true },
              { id: 'r2', name: 'Mia', muted: true, canMute: true, canHide: true, canReport: true },
            ]}
            onMute={(id, on) => feed.push(`${id} ${on ? 'stumm' : 'hörbar'}`)}
            onHide={(id, on) => feed.push(`${id} ${on ? 'ausgeblendet' : 'eingeblendet'}`)}
            onReport={(id) => feed.push(`${id} gemeldet`)}
            actions={[{ id: 'party', label: 'Party öffnen', onSelect: () => feed.push('Party öffnen') }]}
          />
        </div>
      </KnsSection>
      <KnsSection title="WorldChip" hint="Ortsanzeige oben links unter dem Menüknopf: Ortsname, Tageszeit und Wetter je als Symbol und Wort, optional ein Hinweis und der Knopf „Zurück an meinen Platz“ (G2).">
        <div className="flex flex-wrap gap-3 p-4" data-gallery-world-chip="">
          {(['morning', 'day', 'evening', 'night'] as const).map((id, i) => (
            <div key={id} style={{ width: 240, height: 56 }}>
              <WorldChip
                place={['Brunnen', 'Marktplatz', 'Taverne', 'Schwarzes Brett'][i]!}
                daypart={{ id, label: ['Morgen', 'Tag', 'Abend', 'Nacht'][i]! }}
                weather={i === 2 ? { id: 'rain', label: 'Regen' } : i === 3 ? { id: 'snow', label: 'Schnee' } : i === 1 ? { id: 'cloudy', label: 'Wolken' } : null}
                note={i === 0 ? 'Dorf 1 · 12/32' : null}
                {...(i === 0 ? { onHome: () => feed.push('Zurück an meinen Platz') } : {})}
              />
            </div>
          ))}
        </div>
      </KnsSection>
      <KnsSection title="InfoCard" hint="Infokarte zu dem, was man anschaut: Name mit Art, bis zu drei Angaben und – wenn etwas nicht geht – die Sperrgründe mit dem Wort „Geht nicht“ (G4). Nur Anzeige.">
        <div className="flex flex-wrap gap-3 p-4" data-gallery-info-card="">
          <div style={{ width: 260 }}>
            <InfoCard card={{ id: 'g1', kind: 'object', title: 'Dorfbrunnen', subtitle: 'Bauen · Natur', rows: [{ label: 'Größe', value: '2×2 Felder' }, { label: 'Kosten', value: '3 Sterne' }, { label: 'Deine Sterne', value: '10' }], ok: 'Passt hier.' }} />
          </div>
          <div style={{ width: 260 }}>
            <InfoCard card={{ id: 'g2', kind: 'object', title: 'Mutschel-Denkmal', subtitle: 'Bauen · Deko', rows: [{ label: 'Größe', value: '3×3 Felder' }, { label: 'Kosten', value: '8 Sterne' }], blocked: ['Das Feld ist schon belegt.', 'Es fehlen 5 Sterne.'] }} />
          </div>
          <div style={{ width: 260 }}>
            <InfoCard card={{ id: 'g3', kind: 'person', title: 'Meisterin Maja', rows: [{ label: 'Arbeit', value: 'Bäckerin' }] }} />
          </div>
        </div>
      </KnsSection>
      <KnsSection title="QuestChip" hint="Aktive Quest der Welt: Titel, nächstes Ziel mit „n von m“ und ein Balken; nichts zählt herunter, geschafft heißt nur „geschafft“ (G5). Nur Anzeige.">
        <div className="flex flex-wrap gap-3 p-4" data-gallery-quest-chip="">
          <div style={{ width: 300, height: 56, position: 'relative' }}>
            <QuestChip quest={{ id: 'g-q1', title: 'Ein Häuflein Klötzchen', giver: 'Baumeister Biber', goals: [{ id: 'a', text: 'Baue 20 Blöcke im Klötzchenland ab', n: 7, target: 20 }], more: 2 }} />
          </div>
          <div style={{ width: 300, height: 56, position: 'relative' }}>
            <QuestChip quest={{ id: 'g-q2', title: 'Das erste Haus', done: true, goals: [{ id: 'a', text: 'Baue 1 Gebäude', n: 1, target: 1 }] }} />
          </div>
        </div>
      </KnsSection>
      <KnsSection title="CollectionBook" hint="Sammelbuch als Fenster: Funde, Tiere oder Bauwerke mit Mini-Icon und dem Wort „Gefunden“ bzw. „Noch offen“ (G5). Steuerkreuz und A wie in jeder Liste.">
        <div className="p-4">
          <GalleryCollection />
        </div>
      </KnsSection>
      <KnsSection title="Abnutzungsbalken" hint="Zustand eines Werkzeugs in Stufen: volle Stufen heißen wie neu, das Wort der Stufe steht im Vorlesetext (G4). Nichts zerbricht, die Werkbank macht es kostenlos wie neu.">
        <div className="flex flex-wrap gap-3 p-4" data-gallery-wear="">
          {[0, 1, 2, 3].map((stage) => (
            <div key={stage} style={{ width: 220 }}>
              <Hotbar
                slots={[]}
                selected={0}
                onSelect={() => undefined}
                label="Werkzeug"
                held={{ label: 'Axt Stein', icon: { kind: 'swatch', color: '#8e949b' }, meter: wearMeter(stage, ['wie neu', 'gebraucht', 'abgenutzt', 'braucht Pflege']) }}
              />
            </div>
          ))}
        </div>
      </KnsSection>
      <Suspense fallback={null}>
        <GalleryMiniIcons />
      </Suspense>
    </>
  );
}

function GalleryCollection() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <KnsButton data-gallery-collection-open="" onClick={() => setOpen(true)}>
        Sammelbuch öffnen
      </KnsButton>
      {open && (
        <CollectionBook
          onClose={() => setOpen(false)}
          book={{
            title: 'Sammelbuch',
            sections: [
              { id: 'funde', title: 'Funde', entries: [{ id: 'holz', name: 'Holz', found: true, count: 12, icon: { kind: 'item', name: 'holz' } }, { id: 'sand', name: 'Sand', found: false, icon: { kind: 'item', name: 'sand' } }] },
              { id: 'tiere', title: 'Tiere', entries: [{ id: 'hase', name: 'Hase', found: true, icon: { kind: 'item', name: 'karotte' } }, { id: 'fuchs', name: 'Fuchs', found: false, icon: { kind: 'item', name: 'stern' } }] },
            ],
          }}
        />
      )}
    </>
  );
}
