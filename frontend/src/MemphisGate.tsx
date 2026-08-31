/**
 * MemphisGate — the sign-in strip for a Memphis-authenticated app.
 *
 * Signed out: a name field plus a "Sign in with passkey" button. The
 * same control registers a new name or signs into an existing one —
 * Memphis decides by looking the name up first.
 *
 * Signed in: the identity and a sign-out button.
 *
 * (Logic is the thebes-deploy vendored flow; markup restyled with
 * Tailwind to match the game.)
 */
import { useState } from "react";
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
  const { t } = useLang();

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
            {auth.busy ? (
              <>
                <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                {t('gate.waitingPasskey')}
              </>
            ) : (
              t('gate.createWithPasskey')
            )}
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
      <p className="text-xs text-muted-foreground">
        {t('gate.namesNote')}
      </p>
    </div>
  );
}
