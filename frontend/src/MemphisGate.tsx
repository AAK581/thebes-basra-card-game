/**
 * MemphisGate — the sign-in strip for a Memphis-authenticated app.
 *
 * Signed out: a name field plus a "Sign in with passkey" button. An existing
 * name signs in; a new one asks before creating it. Creating shows a 12-word
 * recovery phrase to write down first, then registers this device's passkey
 * and that phrase together (Memphis refuses a one-factor identity). A device
 * that lost its passkey can sign in with the name and the phrase instead.
 *
 * Signed in: the identity and a sign-out button.
 *
 * (Logic is the thebes-deploy vendored flow; markup restyled with
 * Tailwind to match the game.)
 */
import { useEffect, useState } from "react";
import { KeyRound, LogOut, Loader2, UserPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_USERNAME } from "./lib/profile";
import { useLang } from "./lib/i18n";
import type { MemphisAuth } from "./useMemphis";
import type { Profile } from "./useProfile";

function UsernameEditor({ profile }: { profile: Profile }) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLang();

  const hasName = profile.username !== null;

  if (profile.loading) {
    return <p className="text-sm text-muted-foreground">{t('gate.loadingUsername')}</p>;
  }

  if (hasName && !editing) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border p-3">
        <p className="text-sm">
          {t('gate.playingAs')} <strong className="text-foreground">{profile.username}</strong>
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setDraft(profile.username ?? "");
            setEditing(true);
          }}
        >
          <UserPen className="me-1.5 h-4 w-4" />
          {t('gate.change')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm text-muted-foreground">
        {hasName ? t('gate.changeUsername') : t('gate.chooseUsername')}
      </p>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim() || saving) return;
          setSaving(true);
          setError(null);
          profile
            .save(draft)
            .then(() => setEditing(false))
            .catch((err) => setError(String(err instanceof Error ? err.message : err)))
            .finally(() => setSaving(false));
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_USERNAME}
          placeholder={t('gate.usernamePlaceholder')}
          aria-label="username"
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" size="sm" disabled={saving || !draft.trim()} className="flex-shrink-0">
          {saving ? (
            <>
              <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
              {t('gate.saving')}
            </>
          ) : (
            t('gate.save')
          )}
        </Button>
        {hasName && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)} className="flex-shrink-0">
            {t('gate.cancel')}
          </Button>
        )}
      </form>
      <p className="text-xs text-muted-foreground">{t('gate.usernameLen')}</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export default function MemphisGate({ auth, profile }: { auth: MemphisAuth; profile: Profile }) {
  const [name, setName] = useState("");
  const [wroteItDown, setWroteItDown] = useState(false);
  const [usePhrase, setUsePhrase] = useState(false);
  const [phraseInput, setPhraseInput] = useState("");
  const { t } = useLang();

  // A fresh phrase must be acknowledged afresh.
  useEffect(() => setWroteItDown(false), [auth.createPhrase]);

  if (auth.signedIn) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          {t('gate.signedInAs')} <strong className="text-foreground">{auth.displayName}</strong>
          {auth.session?.display_tag && (
            <span className="text-muted-foreground" dir="ltr"> #{auth.session.display_tag}</span>
          )}
        </p>
        <UsernameEditor profile={profile} />
        <Button variant="outline" size="sm" onClick={() => void auth.signOut()} disabled={auth.busy}>
          <LogOut className="me-1.5 h-4 w-4" />
          {auth.busy ? t('gate.signingOut') : t('gate.signOut')}
        </Button>
      </div>
    );
  }

  // The recovery phrase comes FIRST: no identity exists until the person has
  // written it down. The words live only in the hook's state and leave it the
  // moment the identity is created or the attempt is cancelled.
  if (auth.pendingCreate && auth.createPhrase) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-semibold">{t('gate.phraseTitle')}</p>
        <p className="text-sm text-muted-foreground">
          {t('gate.phraseFor')} <strong className="text-foreground" dir="ltr">{auth.pendingCreate}</strong>
        </p>
        <p className="text-xs text-muted-foreground">{t('gate.phraseNote')}</p>
        <ol
          dir="ltr"
          className="grid list-decimal grid-cols-2 gap-x-6 gap-y-1 rounded-md border bg-muted/40 py-3 pe-3 ps-8 font-mono text-sm sm:grid-cols-3"
        >
          {auth.createPhrase.split(/\s+/).map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ol>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={wroteItDown}
            onChange={(e) => setWroteItDown(e.target.checked)}
            disabled={auth.busy}
            className="h-4 w-4"
          />
          {t('gate.wroteItDown')}
        </label>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void auth.finishCreate()} disabled={auth.busy || !wroteItDown}>
            {auth.busy ? (
              <>
                <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                {t('gate.waitingPasskey')}
              </>
            ) : (
              <>
                <KeyRound className="me-1.5 h-4 w-4" />
                {t('gate.continueCreate')}
              </>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={auth.cancelCreate} disabled={auth.busy}>
            {t('gate.cancel')}
          </Button>
        </div>
        {auth.busy && auth.progress && <p className="text-xs text-muted-foreground">{auth.progress}</p>}
        {auth.error && <p className="text-sm text-destructive">{auth.error}</p>}
      </div>
    );
  }

  // A name with no identity yet is not an error — confirm, then register.
  // The two steps exist so a mistyped name cannot silently mint a second
  // identity (and a second passkey) for you.
  if (auth.pendingCreate) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {t('gate.noIdentityPre')} <strong className="text-foreground">{auth.pendingCreate}</strong>{' '}
          {t('gate.noIdentityPost')}
        </p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void auth.confirmCreate()} disabled={auth.busy}>
            {t('gate.createIt')}
          </Button>
          <Button variant="outline" size="sm" onClick={auth.cancelCreate} disabled={auth.busy}>
            {t('gate.differentName')}
          </Button>
        </div>
        {auth.error && <p className="text-sm text-destructive">{auth.error}</p>}
        <p className="text-xs text-muted-foreground">
          {t('gate.createNote')}
        </p>
      </div>
    );
  }

  if (usePhrase) {
    const n = name.trim();
    const words = phraseInput.trim().split(/\s+/).filter(Boolean).length;
    return (
      <div className="space-y-2">
        <p className="text-sm font-semibold">{t('gate.phraseSignInTitle')}</p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!n || words !== 12) return;
            const full = n.endsWith(".thebes") ? n : `${n}.thebes`;
            void auth
              .signInWithPhrase(full, phraseInput)
              .then(() => {
                setPhraseInput("");
                setUsePhrase(false);
              })
              .catch(() => {});
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="yourname.thebes"
            dir="ltr"
            aria-label="Memphis name"
            autoComplete="username"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <textarea
            value={phraseInput}
            onChange={(e) => setPhraseInput(e.target.value)}
            placeholder={t('gate.phrasePlaceholder')}
            dir="ltr"
            aria-label="Recovery phrase"
            rows={3}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={auth.busy || !n || words !== 12}>
              {auth.busy ? t('gate.signingIn') : t('gate.signIn')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPhraseInput("");
                setUsePhrase(false);
              }}
              disabled={auth.busy}
            >
              {t('gate.backToPasskey')}
            </Button>
          </div>
        </form>
        {auth.busy && auth.progress && <p className="text-xs text-muted-foreground">{auth.progress}</p>}
        {auth.error && <p className="text-sm text-destructive">{auth.error}</p>}
        <p className="text-xs text-muted-foreground">{t('gate.phraseSignInNote')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          // The client requires the `.thebes` suffix; append it rather than
          // making the user learn that from a thrown error.
          const full = n.endsWith(".thebes") ? n : `${n}.thebes`;
          void auth.signIn(full).catch(() => {});
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="yourname.thebes"
          dir="ltr"
          aria-label="Memphis name"
          autoComplete="username webauthn"
          className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" size="sm" disabled={auth.busy || !name.trim()}>
          <KeyRound className="me-1.5 h-4 w-4" />
          {auth.busy ? t('gate.checking') : t('gate.signIn')}
        </Button>
      </form>
      {auth.error && <p className="text-sm text-destructive">{auth.error}</p>}
      <button
        type="button"
        onClick={() => setUsePhrase(true)}
        disabled={auth.busy}
        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
      >
        {t('gate.lostDevice')}
      </button>
      <p className="text-xs text-muted-foreground">
        {t('gate.namesNote')}
      </p>
    </div>
  );
}
