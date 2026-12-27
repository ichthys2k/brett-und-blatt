import { PARTY_MAX_MEMBERS, parseRoomCode, type PartyEmote, type PartyMember } from '@brett-und-blatt/online';
import { parsePlayerFigure } from '@brett-und-blatt/engine';
import { canUseWebGL, figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { askConfirm, KnsActionRow, KnsBanner, KnsChoiceRow, KnsSection, PaintedIcon, PlayerFigure } from '@brett-und-blatt/ui';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { fitsPlayers, supportsOnline } from '../lib/gameCatalog';
import { motionAllowed } from '../lib/motionAllowed';
import { party, usePartyState } from '../lib/party';
import { games } from '../lib/registry';
import { REACTION_PAINTED } from '../lib/reactionIcons';
import { paths } from '../lib/router';
import { saveOwnProfile } from '../lib/playerPass';
import { storage } from '../lib/storage';
import { ConsoleProfileForm } from './ConsoleProfileForm';
import { PartyInvite } from './PartyInvite';
import { useReactionChoices } from './welten/WorldReactions';
import { ConsoleEmojiKeypad } from './ConsoleCodeEntry';

const FigureStage = lazy(() => import('@brett-und-blatt/figur3d'));
const PartyWorld = lazy(() => import('@brett-und-blatt/figur3d').then((m) => ({ default: m.PartyWorld })));

/** Kulissen hinter der Bühne (nur Bild, jede Person wählt für sich). */
const BACKDROPS = ['wiese', 'dorf', 'nacht', 'strand'] as const;
type Backdrop = (typeof BACKDROPS)[number];
const BACKDROP_KEY = 'brett-und-blatt:party-kulisse';

function readBackdrop(): Backdrop {
  try {
    const saved = window.localStorage.getItem(BACKDROP_KEY);
    return (BACKDROPS as readonly string[]).includes(saved ?? '') ? (saved as Backdrop) : 'wiese';
  } catch {
    return 'wiese';
  }
}

/*
 * Abschnitt „Party“ auf „Meine Leute“: Party-Bühne (#1878): die Mitglieder groß nebeneinander wie in einer Heldenauswahl, darunter Sprache und der Weg ins
 * Spiel. Dieselbe Party wie in der Leiste (`lib/party.ts`); die Bühne ist nur eine zweite Ansicht auf sie.
 */
export function PartySection({ code }: { code?: string }) {
  const state = usePartyState();
  const [sharing, setSharing] = useState(false);
  const invited = code ? parseRoomCode(code) : null;
  // Einladungslink: wie beim Raum-Link zuerst ein Name, dann hinein.
  const [profile, setProfile] = useState(() => storage.loadProfile());
  useEffect(() => {
    if (!code || (invited && !profile)) return;
    void acceptInvite(invited);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, profile]);
  const view = state.view;
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const amLeader = view !== null && view.you === view.leader;
  const inParty = state.code !== null && view !== null;
  const slots = Array.from({ length: PARTY_MAX_MEMBERS }, (_, i) => view?.members[i] ?? null);
  const stage3d = motionAllowed() && canUseWebGL();
  const [backdrop, setBackdrop] = useState<Backdrop>(readBackdrop);
  // Dasselbe Rad wie in den Welten: eigene acht Reaktionen, Sperren und kurze Pause.
  const reactions = useReactionChoices((reaction) => party.emote(reaction.clip as PartyEmote));
  const me = view?.members.find((m) => m.id === view.you);
  const pickBackdrop = (next: Backdrop) => {
    setBackdrop(next);
    try {
      window.localStorage.setItem(BACKDROP_KEY, next);
    } catch {
      // Speicher gesperrt: gilt bis zum Neuladen.
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      await party.create();
    } finally {
      setBusy(false);
    }
  };

  if (invited && !profile) {
    return (
      <KnsSection title={`👥 ${t('party.title')} ${invited}`} hint={t('console.online.whoHint')}>
        <ConsoleProfileForm
          initial={null}
          submitLabel={t('party.offerYes')}
          onSave={(next) => {
            saveOwnProfile(next);
            setProfile(next);
          }}
        />
      </KnsSection>
    );
  }

  return (
    <div className="kns-people-part">
      <h2 className="kns-section-title">👥 {t('party.title')}</h2>
      {/* Ohne Party erklärt `party.noneHint` darunter dasselbe schon. */}
      {inParty && <p className="kns-page-sub">{t('party.stageSub')}</p>}
        {(state.status === 'gone' || state.status === 'full' || state.status === 'kicked') && (
          <KnsBanner tone="warning">{state.status === 'gone' ? t('party.gone') : state.status === 'full' ? t('party.full') : t('party.kicked')}</KnsBanner>
        )}
        {state.error && <KnsBanner tone="warning">{state.error}</KnsBanner>}
        {state.voice.error && <KnsBanner tone="warning">{state.voice.error}</KnsBanner>}
        {view?.silent ? (
          <KnsBanner tone="info" title={t('party.silentNow')}>
            {t('party.silentHint')}
          </KnsBanner>
        ) : (
          view?.quiet && <KnsBanner tone="info">{t('party.quietNow')}</KnsBanner>
        )}
        {inParty ? (
          <>
            <div className="bub-party-world" data-backdrop={backdrop} data-3d={stage3d ? '' : undefined}>
              {stage3d && (
                <Suspense fallback={null}>
                  <PartyWorld
                    className="bub-party-canvas"
                    backdrop={backdrop}
                    quality={figure3dQuality()}
                    label={t('party.members', { n: view.members.length, max: PARTY_MAX_MEMBERS })}
                    figures={slots.map((m, i) => {
                      const e = m && state.emote?.from === m.id ? state.emote : null;
                      return { slot: i, figure: m?.figure ?? null, clip: e?.emote ?? (m?.ready ? 'jubeln' : m && state.voice.speaking.includes(m.id) ? 'winken' : 'stehen'), play: e?.n ?? 0 };
                    })}
                  />
                </Suspense>
              )}
              <ol className="bub-party-stage" data-backdrop={backdrop} aria-label={t('party.members', { n: view.members.length, max: PARTY_MAX_MEMBERS })}>
                {slots.map((m, i) => (
                  <li key={m?.id ?? `frei-${i}`} className="bub-party-slot" data-speaking={m && state.voice.speaking.includes(m.id) ? '' : undefined} data-free={m ? undefined : ''} data-you={m?.id === view.you ? '' : undefined} data-ready={m?.ready ? '' : undefined}>
                    {m ? (
                      <Hero member={m} you={view.you} speaking={state.voice.speaking.includes(m.id)} stage3d={false} world={stage3d} emote={state.emote?.from === m.id ? state.emote : null} />
                    ) : (
                      <button type="button" className="bub-party-free" onClick={() => setSharing(true)} aria-label={t('party.inviteSlot', { code: state.code ?? '' })}>
                        <span aria-hidden="true">＋</span> {t('party.inviteShort')}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            <KnsSection title={t('party.actions')} hint={t('party.actionsHint')}>
              <KnsActionRow label={me?.ready ? t('party.notReady') : t('party.ready')} action={me?.ready ? '✓' : '→'} variant={me?.ready ? 'secondary' : 'primary'} onAction={() => party.setReady(!me?.ready)} />
              <div className="bub-party-emotes" role="group" aria-label={t('party.emotes')}>
                {reactions.choices.map((choice) => {
                  const painted = REACTION_PAINTED[choice.id];
                  return (
                    <button key={choice.id} type="button" className="bub-party-emote" disabled={choice.locked} onClick={() => reactions.pick(choice.id)} aria-label={choice.note ? `${choice.label}: ${choice.note}` : choice.label} title={choice.note ?? choice.label}>
                      {painted ? <PaintedIcon name={painted} size="1.6em" /> : null}
                      <span className="bub-party-emote-label">{choice.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="bub-party-backdrops" role="group" aria-label={t('party.backdrop')}>
                {BACKDROPS.map((b) => (
                  <button key={b} type="button" className="bub-party-backdrop-btn" data-backdrop={b} aria-pressed={backdrop === b} onClick={() => pickBackdrop(b)}>
                    {t(`party.backdrop.${b}`)}
                  </button>
                ))}
              </div>
            </KnsSection>
            <PartyGameRow gameId={view.game} members={view.members.length} leader={amLeader} />
            <KnsSection title={t('party.code')} hint={t('party.invite')}>
              <p className="bub-party-code bub-roomcode">{state.code}</p>
              <KnsActionRow label={t('party.shareLink')} action="🔗" onAction={() => setSharing(true)} />
            </KnsSection>
            {!view.silent && (
              <KnsSection title={t('party.voice')} hint={t('party.voiceHint')}>
                {!state.voice.joined ? (
                  <KnsActionRow label={t('voice.join')} action="→" variant="primary" onAction={() => party.joinVoice()} />
                ) : (
                  <>
                    <KnsActionRow label={state.voice.muted ? t('voice.unmute') : t('voice.mute')} action="→" onAction={() => party.setMuted(!state.voice.muted)} />
                    <KnsActionRow label={t('voice.leave')} action="→" onAction={() => party.leaveVoice()} />
                  </>
                )}
              </KnsSection>
            )}
            {amLeader && (
              <KnsSection hint={view.room ? t('party.inRoom') : t('party.playTogetherHint')}>
                {view.room ? (
                  <KnsActionRow label={t('party.toStage')} action="→" onAction={() => party.stage()} />
                ) : (
                  <KnsActionRow
                    label={t('party.playTogether')}
                    action="→"
                    variant="primary"
                    disabled={busy}
                    onAction={() => {
                      setBusy(true);
                      void party.go().finally(() => setBusy(false));
                    }}
                  />
                )}
              </KnsSection>
            )}
            {amLeader && !view.silent && (
              <KnsSection hint={t('party.quietHint')}>
                <KnsActionRow label={view.quiet ? t('party.quietOff') : t('party.quietOn')} action="→" onAction={() => party.setQuiet(!view.quiet)} />
              </KnsSection>
            )}
            <KnsSection>
              <KnsActionRow label={t('party.leave')} action="→" variant="danger" onAction={() => party.leave()} />
            </KnsSection>
          </>
        ) : (
          <KnsSection hint={t('party.noneHint', { max: PARTY_MAX_MEMBERS })}>
            <KnsActionRow label={busy ? t('party.creating') : t('party.create')} action="→" variant="primary" disabled={busy} onAction={() => void create()} />
            {!joining ? <KnsActionRow label={t('party.join')} action="⌨" onAction={() => setJoining(true)} /> : <ConsoleEmojiKeypad onComplete={(code) => party.join(code)} />}
          </KnsSection>
        )}
      {sharing && state.code && <PartyInvite code={state.code} onClose={() => setSharing(false)} />}
    </div>
  );
}

/** Der Party aus dem Link beitreten; wer schon in einer anderen ist, wird gefragt. Danach steht `#/party` in der Adresse. */
async function acceptInvite(code: string | null): Promise<void> {
  if (code) {
    const current = party.savedCode();
    const { status } = party.getState();
    const lost = status === 'gone' || status === 'full' || status === 'kicked';
    const switching = current !== null && current !== code && !lost;
    if (!switching || (await askConfirm({ title: t('party.switchTitle'), text: t('party.switchText'), action: t('party.offerYes') }))) {
      if (current !== code || lost || party.getState().code !== code) party.join(code);
    }
  }
  // Ersetzen, damit „Zurück“ und Neuladen nicht noch einmal beitreten.
  window.location.replace(paths.party);
}

/** Das Spiel der Party: die Leitung wählt (nur Spiele, die für alle da sind), alle anderen sehen die Wahl. */
function PartyGameRow({ gameId, members, leader }: { gameId: string | null; members: number; leader: boolean }) {
  const chosen = gameId ? games.find((g) => g.id === gameId) : undefined;
  const candidates = games.filter((g) => supportsOnline(g) && fitsPlayers(g, members));
  const label = chosen ? chosen.name : t('party.game.none');
  return (
    <KnsSection title={t('party.game')} hint={leader ? t('party.game.hint') : undefined}>
      {leader ? (
        <KnsChoiceRow<string>
          label={t('party.game.pick')}
          hint={chosen ? t('party.game.chosen', { name: label }) : t('party.game.fits', { n: members })}
          value={chosen?.id ?? ''}
          onChange={(id) => party.pick(id === '' ? null : id)}
          mode="dialog"
          choices={[{ value: '', label: t('party.game.clear') }, ...candidates.map((g) => ({ value: g.id, label: g.name }))]}
        />
      ) : (
        <p className="bub-party-gamechoice">{chosen ? t('party.game.chosen', { name: label }) : label}</p>
      )}
    </KnsSection>
  );
}

function Hero({ member, you, speaking, stage3d, world, emote }: { member: PartyMember; you: string; speaking: boolean; stage3d: boolean; world: boolean; emote: { emote: string; n: number } | null }) {
  const spec = member.figure ? parsePlayerFigure(member.figure) : null;
  const label = t('party.figureOf', { name: member.name });
  return (
    <>
      <div className="bub-party-hero" aria-hidden={spec ? undefined : true}>
        {member.leader && (
          <span className="bub-party-crown" role="img" aria-label={t('party.leader')}>
            ♛
          </span>
        )}
        {member.ready && (
          <span className="bub-party-lantern" role="img" aria-label={t('party.isReady')}>
            ✓
          </span>
        )}
        {spec && world ? null : spec ? (
          stage3d ? (
            <Suspense fallback={<PlayerFigure spec={spec} size={120} label={label} />}>
              <FigureStage spec={spec} quality={figure3dQuality()} label={label} clip={emote?.emote ?? (member.ready ? 'jubeln' : speaking ? 'winken' : 'stehen')} play={emote?.n ?? 0} className="bub-party-3d" />
            </Suspense>
          ) : (
            <PlayerFigure spec={spec} size={120} label={label} />
          )
        ) : (
          <span className="bub-party-portrait">
            <Avatar value={member.avatar} own={member.id === you} large />
          </span>
        )}
      </div>
      <span className="bub-party-name">
        {member.name}
        {member.id === you ? ` (${t('party.you')})` : ''}
        {member.leader ? ` · ${t('party.leader')}` : ''}
      </span>
      <span className="bub-party-status">
        {!member.connected ? t('party.offline') : speaking ? `🔊 ${t('party.speaking')}` : member.voiceMuted ? '🔇' : member.voice ? '🎙' : ''}
      </span>
    </>
  );
}
