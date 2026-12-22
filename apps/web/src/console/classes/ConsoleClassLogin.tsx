import { parseClassCode, parseOrgCode } from '@brett-und-blatt/online';
import { parseCode, type PlayerPass } from '@brett-und-blatt/ui/sync';
import { isPassError } from '../../lib/playerPass';
import { KnsActionRow, KnsBanner, KnsButton, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { CLASSES_KEY } from '../../lib/classFlags';
import { LOGIN_EMOJIS, loadSchoolClasses, adoptClassPass, adoptRescuedPass, askTeacher, openRescue, forgetDeviceClass, loadDeviceClasses, loadLoginFaces, openClassLogin, rememberDeviceClass, type LoginFace } from '../../lib/classLogin';
import { hideRescueCode, navigate, paths } from '../../lib/router';
import { ConsoleEmojiKeypad, ConsoleQrScanner } from '../ConsoleCodeEntry';
import { ConsoleFrame } from '../ConsoleFrame';
import { PairingFlow } from '../pass/ConsolePairing';
import { startPairing, type PairingSession } from '../../lib/pairing';

/*
 * Klassen-Login (#733): `#/anmelden` zeigt die Klassen, die sich dieses Gerät merkt, und nimmt einen Klassencode an;
 * `#/anmelden/<Code>` zeigt die Gesichter der Klasse, danach die Emoji-Tastatur. Abläufe in `lib/classLogin.ts`.
 */

/** Liest einen Klassencode aus einem gescannten QR-Code (Anmelde- oder Klassenlink) oder Text. */
function classCodeFrom(raw: string): string | null {
  const fromLogin = /#\/anmelden\/([^/?#\s]+)/.exec(raw)?.[1];
  return parseClassCode(fromLogin ? decodeURIComponent(fromLogin) : raw);
}

/** Klasse wählen: gemerkte Klassen, Klassencode eintippen oder scannen. */
function ChooseClass() {
  const classes = loadDeviceClasses();
  const [round, setRound] = useState(0);
  return (
    <KnsPage title={t('classLogin.title')} subtitle={t('classLogin.chooseSub')}>
      {classes.length > 0 && (
        <KnsSection title={t('classLogin.remembered')}>
          {classes.map((item) => (
            <KnsLinkRow key={item.code} label={`${item.school ? '🏛️' : '🏫'} ${item.name}`} href={item.school ? paths.schoolLogin(item.code) : paths.classLogin(item.code)} />
          ))}
        </KnsSection>
      )}
      <KnsSection title={t('classLogin.enterCode')} hint={t('classLogin.enterCodeHint')}>
        <ConsoleEmojiKeypad key={round} length={6} onComplete={(code) => (parseClassCode(code) ? navigate(paths.classLogin(code)) : setRound((r) => r + 1))} />
        <ConsoleQrScanner accept={classCodeFrom} onFound={(code) => navigate(paths.classLogin(code))} />
      </KnsSection>
      <RescueEntry />
      <KnsSection>
        <KnsLinkRow label={t('classLogin.otherWays')} href={paths.passFetch} />
      </KnsSection>
    </KnsPage>
  );
}

/** Gesicht antippen, dann die vier Emoji. */
function ClassFaces({ code }: { code: string }) {
  const [faces, setFaces] = useState<{ name: string; members: LoginFace[] } | null>(null);
  const [missing, setMissing] = useState(false);
  const [chosen, setChosen] = useState<LoginFace | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadLoginFaces(code).then((result) => {
      if (!alive) return;
      if (!result) return setMissing(true);
      setFaces(result);
      rememberDeviceClass(code, result.name);
    });
    return () => {
      alive = false;
    };
  }, [code]);

  const [asking, setAsking] = useState<PairingSession | null>(null);
  const ask = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const session = await startPairing('receive');
      await askTeacher(code, chosen.login, session.code);
      setAsking(session);
    } catch (failure) {
      setError(isPassError(failure) || failure instanceof Error ? failure.message : t('classLogin.failed'));
    } finally {
      setBusy(false);
    }
  };

  const open = async (emoji: string) => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const pass = await openClassLogin(code, chosen.login, emoji);
      if (!adoptClassPass(pass, { [CLASSES_KEY]: JSON.stringify([{ code, name: faces?.name ?? '', at: Date.now() }]) })) throw new Error(t('classLogin.full'));
    } catch (failure) {
      setError(isPassError(failure) ? failure.message : failure instanceof Error && failure.message ? failure.message : t('classLogin.failed'));
      setRound((r) => r + 1);
      setBusy(false);
    }
  };

  if (missing)
    return (
      <KnsPage title={t('classLogin.title')}>
        <KnsEmpty icon="🏫" title={t('classLogin.missing')} action={<KnsButton onClick={() => navigate(paths.classLoginStart)}>{t('classLogin.back')}</KnsButton>} />
      </KnsPage>
    );
  if (!faces) return <KnsPage title={t('classLogin.title')}><KnsEmpty icon="⏳" title={t('classLogin.loading')} /></KnsPage>;

  if (chosen && asking)
    return (
      <KnsPage title={`${chosen.avatar} ${chosen.name}`} subtitle={t('teacherConfirm.waitSub')}>
        <PairingFlow session={asking} waiting={t('teacherConfirm.waiting')} />
        <KnsSection>
          <KnsActionRow label={t('classLogin.notMe')} action="↩" onAction={() => (setAsking(null), setChosen(null))} />
        </KnsSection>
      </KnsPage>
    );

  if (chosen)
    return (
      <KnsPage title={`${chosen.avatar} ${chosen.name}`} subtitle={t('classLogin.typeEmoji')}>
        <KnsSection>
          <ConsoleEmojiKeypad key={round} length={4} emojis={LOGIN_EMOJIS} onComplete={(emoji) => void open(emoji)} />
          {busy && <KnsBanner>{t('classLogin.opening')}</KnsBanner>}
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
          <KnsActionRow label={t('teacherConfirm.ask')} hint={t('teacherConfirm.askHint')} action="🎓" disabled={busy} onAction={() => void ask()} />
          <KnsActionRow label={t('classLogin.notMe')} action="↩" disabled={busy} onAction={() => (setChosen(null), setError(null))} />
        </KnsSection>
      </KnsPage>
    );

  return (
    <KnsPage title={`🏫 ${faces.name}`} subtitle={t('classLogin.whoAreYou')}>
      {faces.members.length === 0 ? (
        <KnsEmpty icon="🙂" title={t('classLogin.noFaces')} />
      ) : (
        <KnsSection>
          <KnsList>
            {faces.members.map((face) => (
              <KnsListItem key={face.login} leading={<Avatar value={face.avatar} />} title={face.name} label={face.name} onActivate={() => setChosen(face)} />
            ))}
          </KnsList>
        </KnsSection>
      )}
      <KnsSection>
        <KnsActionRow
          label={t('classLogin.forget')}
          action="✕"
          onAction={() => {
            forgetDeviceClass(code);
            navigate(paths.classLoginStart);
          }}
        />
      </KnsSection>
    </KnsPage>
  );
}

export function ConsoleClassLogin({ code: raw, school }: { code?: string; school?: string }) {
  const code = raw ? parseClassCode(raw) : null;
  const org = school ? parseOrgCode(school) : null;
  return <ConsoleFrame tab="me">{org ? <SchoolClasses org={org} /> : code ? <ClassFaces code={code} /> : <ChooseClass />}</ConsoleFrame>;
}

/** Schulgerät (#744): Klassen der Schule; das Gerät merkt sich die Schule. Danach wie gewohnt Gesicht und Bilder. */
function SchoolClasses({ org }: { org: string }) {
  const [school, setSchool] = useState<{ name: string; classes: { code: string; name: string }[] } | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadSchoolClasses(org).then((result) => {
      if (!alive) return;
      if (!result) return setMissing(true);
      setSchool(result);
      rememberDeviceClass(org, result.name, true);
    });
    return () => {
      alive = false;
    };
  }, [org]);
  if (missing)
    return (
      <KnsPage title={t('classLogin.title')}>
        <KnsEmpty icon="🏛️" title={t('schoolLogin.missing')} action={<KnsButton onClick={() => navigate(paths.classLoginStart)}>{t('classLogin.back')}</KnsButton>} />
      </KnsPage>
    );
  if (!school) return <KnsPage title={t('classLogin.title')}><KnsEmpty icon="⏳" title={t('classLogin.loading')} /></KnsPage>;
  return (
    <KnsPage title={`🏛️ ${school.name}`} subtitle={t('schoolLogin.choose')}>
      {school.classes.length === 0 ? (
        <KnsEmpty icon="🏫" title={t('schoolLogin.none')} />
      ) : (
        <KnsSection>
          {school.classes.map((c) => (
            <KnsLinkRow key={c.code} label={`🏫 ${c.name}`} href={paths.classLogin(c.code)} />
          ))}
        </KnsSection>
      )}
      <KnsSection>
        <KnsActionRow
          label={t('schoolLogin.forget')}
          action="✕"
          onAction={() => {
            forgetDeviceClass(org);
            navigate(paths.classLoginStart);
          }}
        />
      </KnsSection>
    </KnsPage>
  );
}

/** Liest einen Rettungscode aus einem gescannten QR-Code (`#/rettung/<Code>` oder alter Link mit `sicherung=`) oder Text. */
export function rescueCodeFrom(raw: string): string | null {
  const fromLink = /#\/rettung\/([^/?#\s]+)/.exec(raw)?.[1];
  return parseCode(fromLink ? decodeURIComponent(fromLink) : raw);
}

/** „🆘 Ich habe eine Karte“: Rettungscode eintippen oder den QR-Code der Karte mit der Kamera dieses Geräts scannen. */
export function RescueEntry() {
  const [text, setText] = useState('');
  const code = rescueCodeFrom(text);
  return (
    <KnsSection title={t('rescueLogin.title')} hint={t('rescueLogin.hint')}>
      <KnsTextRow label={t('rescueLogin.field')} hint="XXXX-XXXX-XXXX-XXXX" autoComplete="off" value={text} onChange={setText} />
      <KnsActionRow label={t('rescueLogin.open')} action="➡️" variant="primary" disabled={!code} onAction={() => code && navigate(paths.rescueOpen(code))} />
      <ConsoleQrScanner accept={rescueCodeFrom} onFound={(found) => navigate(paths.rescueOpen(found))} />
    </KnsSection>
  );
}

/** Eingelöste Rettungs- bzw. Klassenkarte (`#/rettung/<Code>`, #734): Pass zeigen, dann auf diesem Gerät öffnen. */
export function ConsoleRescueOpen({ code: raw }: { code: string }) {
  const [found, setFound] = useState<{ code: string; pass: PlayerPass } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    // Der Rettungscode öffnet den ganzen Pass: sofort aus Adresszeile und Verlauf nehmen (WEB-S-5), der Wert steckt im Prop.
    hideRescueCode(raw);
    openRescue(raw)
      .then((result) => alive && setFound(result))
      .catch((failure) => alive && setError(isPassError(failure) ? failure.message : t('classLogin.failed')));
    return () => {
      alive = false;
    };
  }, [raw]);
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('rescueLogin.pageTitle')}>
        {!found && !error && <KnsEmpty icon="⏳" title={t('classLogin.loading')} />}
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        {found && (
          <KnsSection title={`${found.pass.avatar} ${found.pass.name || t('passes.noName')}`} hint={t('rescueLogin.confirm')}>
            <KnsActionRow
              label={t('rescueLogin.openHere')}
              action="🔓"
              variant="primary"
              disabled={busy}
              onAction={() => {
                setBusy(true);
                if (!adoptRescuedPass(found.code, found.pass)) {
                  setError(t('classLogin.full'));
                  setBusy(false);
                }
              }}
            />
          </KnsSection>
        )}
        <KnsSection>
          <KnsLinkRow label={t('pairing.back')} href={paths.pass} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}
